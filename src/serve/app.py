"""FastAPI app: analysis stream, counterfactual probe, quote checker, results, study and fresh-sample
annotation, plus the built frontend.

  python -m src.serve.app            # http://127.0.0.1:8000
"""
from __future__ import annotations

import json
import os
import threading
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from src.data.labels import CUAD_FAMILY, CUAD_RISK_SUBSET, FAMILIES, UTOS_DEFS, UTOS_FAMILY, UTOS_LABELS, definition_of, display_name
from src.evidence import ground as G
from src import i18n
from src.serve import ingest, pipeline, samples
from src.serve.registry import REGISTRY
from src.utils.jsonio import clean
from src.utils.paths import FRONTEND_DIST, TABLES
from src.utils.proc import lower_priority

def _warm_up() -> None:
    """Load the cheap models in the background so the first analysis isn't the slow one. The GPU models
    (Legal-BERT, QA, LLM) stay lazy: they are only loaded when a request asks for them."""
    try:
        from src.explain import prescreen

        REGISTRY.domain()
        prescreen.ner_backend()
        st = REGISTRY.status()
        if st["consumer"]["tfidf"]["available"]:
            REGISTRY.tfidf_utos()
        if st["commercial"]["tfidf"]["available"]:
            REGISTRY.tfidf_cuad()
    except Exception as e:  # warm-up must never take the server down
        print("warm-up skipped:", e)


@asynccontextmanager
async def lifespan(_: FastAPI):
    lower_priority()  # reviewing a contract must never starve whatever else you are doing
    REGISTRY.start_reaper()
    threading.Thread(target=_warm_up, daemon=True, name="warmup").start()
    yield


app = FastAPI(title="Clause Risk Lab", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"], allow_methods=["*"], allow_headers=["*"])


# ------------------------------------------------------------------------------------------ meta
@app.get("/api/health")
def health():
    return {"ok": True}


@app.get("/api/meta")
def meta():
    labels = {}
    for l in UTOS_LABELS:
        labels[l] = {"display": display_name(l), "family": UTOS_FAMILY[l], "definition": UTOS_DEFS[l], "profile": "consumer", "i18n": i18n.label_i18n(l)}
    for l in CUAD_FAMILY:
        labels[l] = {"display": display_name(l), "family": CUAD_FAMILY[l], "definition": definition_of(l), "profile": "commercial", "risk_subset": l in CUAD_RISK_SUBSET,
                     "i18n": i18n.label_i18n(l)}
    fam_tr = i18n.family_i18n()
    return {
        "families": {fid: {**f, "i18n": fam_tr.get(fid, {})} for fid, f in FAMILIES.items()},
        "languages": i18n.LANGUAGES,
        "labels": labels,
        "systems": {**REGISTRY.status(), "names": pipeline.SYSTEM_NAMES},
        "disclaimer": "This tool flags patterns that may disadvantage a party. It is not legal advice and does not assess whether any clause is lawful or enforceable.",
    }


@app.get("/api/samples")
def get_samples():
    return {"consumer": samples.CONSUMER, "commercial": samples.COMMERCIAL, "india_consumer": samples.INDIA_CONSUMER, "india_government": samples.INDIA_GOVERNMENT}


@app.get("/api/india/lens")
def india_lens():
    """The curated Indian-law review pointers (static; see src/india/lens.py for the rules they follow)."""
    from src.india import lens

    problems = lens.validate() + lens.validate_i18n()
    if problems:
        raise HTTPException(500, f"lens.json is invalid: {problems}")
    data = lens.load()
    tr = i18n.india()
    entries = [{**e, "i18n": tr["lens"].get(e["id"], {})} for e in data["entries"]]
    return {**data, "entries": entries, "i18n": tr["lens_meta"]}


@app.get("/api/mt/status")
def mt_status():
    """Which offline translation models are installed (nothing is loaded by asking)."""
    from src.mt import engine as mt

    return {"enabled": os.environ.get("CRISK_ENABLE_MT", "1") != "0", "max_chars": mt.MAX_CHARS, "languages": mt.status(), "models": mt.models_status(),
            "note": "Machine translation. The English wording is what the contract says."}


class TranslateReq(BaseModel):
    text: str = Field(min_length=1, max_length=4000)
    target: str = "hi"
    engine: str | None = None  # force a model, e.g. "marian-hi" (the light one); default: the best installed for the language


@app.post("/api/translate")
def translate(req: TranslateReq):
    """Offline English -> Indian-language machine translation of ONE quote or clause (see src/mt/engine.py). Loads the model on
    first use; releases it when idle."""
    from src.mt import engine as mt

    try:
        eng = REGISTRY.mt(req.target, req.engine)
        out = mt.translate_text(eng, req.text, lang=req.target)
        wanted = mt.best(req.target, req.engine)
        used = getattr(eng.spec, "key", None) or eng.spec.code
        if wanted is not None and (wanted.key or wanted.code) != used:
            out["note"] = "lighter-model-used-because-memory-is-low"  # the UI says so: the result comes from the smaller, weaker model
        return out
    except mt.MTUnavailable as e:
        raise HTTPException(503, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))


@app.get("/api/glossary")
def glossary():
    """Plain-word helper: legal terms with a one-line meaning in Simple English and Hindi (looked up client-side in the verbatim quote)."""
    return {"terms": i18n.glossary()}


@app.post("/api/extract")
async def extract(file: UploadFile = File(...)):
    data = await file.read()
    if len(data) > 25 * 1024 * 1024:
        raise HTTPException(413, "File too large (limit 25 MB)")
    try:
        text, info = ingest.extract(file.filename or "", data)
    except Exception as e:
        raise HTTPException(400, f"Could not read this file: {e}")
    return {"text": text, "info": info}


# -------------------------------------------------------------------------------------- analysis
class AnalyzeReq(BaseModel):
    text: str = Field(min_length=20, max_length=ingest.MAX_CHARS * 2)
    profile: Literal["auto", "consumer", "commercial"] = "auto"
    systems: list[Literal["tfidf", "legalbert", "llm", "india"]] = ["tfidf"]
    explain_mode: Literal["span", "unit"] = "span"
    label_scope: Literal["risk", "all"] = "risk"


@app.post("/api/analyze")
def analyze(req: AnalyzeReq):
    def gen():
        try:
            for ev in pipeline.analyze_events(req.text, profile=req.profile, systems=req.systems, explain_mode=req.explain_mode, label_scope=req.label_scope):
                yield json.dumps(ev, ensure_ascii=False) + "\n"
        except Exception as e:  # surface as a stream event instead of a broken connection
            yield json.dumps({"type": "fatal", "error": f"{type(e).__name__}: {e}"}) + "\n"

    return StreamingResponse(gen(), media_type="application/x-ndjson")


class ProbeReq(BaseModel):
    system: Literal["tfidf", "legalbert"]
    profile: Literal["consumer", "commercial"]
    label: str
    unit_text: str
    evidence: list[tuple[int, int]]  # offsets RELATIVE to unit_text


@app.post("/api/probe")
def probe(req: ProbeReq):
    for a, b in req.evidence:
        if not (0 <= a < b <= len(req.unit_text)):
            raise HTTPException(400, "evidence offsets outside the unit")
    try:
        return pipeline.probe(req.system, req.profile, req.label, req.unit_text, req.evidence)
    except ValueError as e:
        raise HTTPException(400, str(e))


class GroundReq(BaseModel):
    text: str
    quote: str
    hint: int | None = None


@app.post("/api/ground")
def ground(req: GroundReq):
    """The validator as a public tool: paste a quote, see whether (and how) it exists in the text."""
    r = G.ground_detailed(req.text, req.quote, req.hint)
    return {"ok": r.ok, "tier": r.tier, "tier_name": r.tier_name, "similarity": r.similarity,
            "span": r.span.to_dict() if r.span else None}


# -------------------------------------------------------------------------------------- results
@app.get("/api/results")
def results_index():
    names = sorted(p.stem for p in TABLES.glob("*.json")) if TABLES.exists() else []
    return {"tables": names}


@app.get("/api/results/{name}")
def results_get(name: str):
    p = TABLES / f"{name}.json"
    if not p.exists() or "/" in name or "\\" in name:
        raise HTTPException(404, "unknown table")
    return JSONResponse(clean(json.loads(p.read_text(encoding="utf-8"))))  # tolerates legacy tables that contain NaN


# ------------------------------------------------------------------------- study / fresh sample
try:  # registered when the study toolkit is present
    from src.serve.study_api import router as study_router

    app.include_router(study_router, prefix="/api")
except ImportError:
    pass


# ------------------------------------------------------------------------------------- frontend
if FRONTEND_DIST.exists():
    app.mount("/assets", StaticFiles(directory=FRONTEND_DIST / "assets"), name="assets")

    @app.get("/{path:path}")
    def spa(path: str):
        if path == "api" or path.startswith("api/"):  # a mistyped API call must fail as an API call, not come back as a web page with 200
            raise HTTPException(404, "unknown API route")
        f = FRONTEND_DIST / path
        if path and f.is_file() and f.resolve().is_relative_to(FRONTEND_DIST.resolve()):
            return FileResponse(f)
        return FileResponse(FRONTEND_DIST / "index.html")


def main():
    import uvicorn

    uvicorn.run("src.serve.app:app", host=os.environ.get("HOST", "127.0.0.1"), port=int(os.environ.get("PORT", "8000")), log_level="info")


if __name__ == "__main__":
    main()
