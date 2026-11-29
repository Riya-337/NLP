"""Study + fresh-sample endpoints. The annotator-facing routes only ever return blinded fields."""
from __future__ import annotations

import csv
import io

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse, PlainTextResponse
from pydantic import BaseModel, Field

from src.data.labels import UTOS_DEFS, UTOS_LABELS
from src.study import analysis, fresh, store
from src.utils.jsonio import clean


class CleanJSONResponse(JSONResponse):
    """Agreement and correlation statistics are sometimes undefined (a constant rating, too few pairs) and come out as NaN.
    Strict JSON has no NaN, so the plain response would fail with a 500 and the screen would show nothing; send null instead."""

    def render(self, content) -> bytes:
        return super().render(clean(content))


router = APIRouter(default_response_class=CleanJSONResponse)


def _ann(a: str) -> str:
    if a not in store.ANNOTATORS:
        raise HTTPException(400, f"annotator must be one of {store.ANNOTATORS}")
    return a


# --------------------------------------------------------------------------------------- study
@router.get("/study/state")
def study_state():
    p = store.plan()
    return {
        "codebook": store.codebook_state(),
        "built": p is not None,
        "plan": None if not p else {k: p[k] for k in ("seed", "created", "systems", "per_system_strata", "shortfalls", "n_main")} | {
            "pool": p.get("pool", "cuad"), "n_by_data": p.get("n_by_data", {}),
            "n_pilot": len(p["pilot"]), "n_overlap": len(p["overlap"]), "n_solo": {k: len(v) for k, v in p["solo"].items()}},
        "gate": store.pilot_gate() if p else None,
        "progress": {a: store.progress(a) for a in store.ANNOTATORS} if p else None,
        "faith_levels": store.FAITH, "error_categories": store.ERR_CATS,
    }


@router.get("/study/codebook")
def study_codebook():
    return {"markdown": store.codebook_text(), **store.codebook_state()}


@router.post("/study/freeze")
def study_freeze():
    try:
        return store.freeze_codebook()
    except ValueError as e:
        raise HTTPException(409, str(e))


@router.post("/study/build")
def study_build(seed: int = 20260528):
    from src.study import sampling

    if not store.codebook_state()["frozen"]:
        raise HTTPException(409, "freeze the codebook before drawing the sample (the protocol must precede the data)")
    try:
        return sampling.build(seed=seed)
    except ValueError as e:
        raise HTTPException(409, str(e))


@router.get("/study/next")
def study_next(annotator: str):
    _ann(annotator)
    if not store.plan():
        raise HTTPException(409, "no study sample has been built")
    return store.next_item(annotator)


@router.get("/study/item/{item_id}")
def study_item(item_id: str, annotator: str):
    _ann(annotator)
    it = store.items().get(item_id)
    if not it or item_id not in store.order_for(annotator):
        raise HTTPException(404, "unknown item")
    return {"item": it, "label": store.labels_for(annotator).get(item_id), "phase": store.phase_of(item_id)}


class LabelIn(BaseModel):
    annotator: str
    item_id: str
    span_validity: bool
    span_relevance: int = Field(ge=0, le=2)
    faithfulness: str
    usefulness: int = Field(ge=1, le=5)
    first_unsupported_claim: str = ""
    error_category: str | None = None


@router.post("/study/label")
def study_label(body: LabelIn):
    _ann(body.annotator)
    rec = body.model_dump()
    rec.pop("annotator")
    try:
        store.save_label(body.annotator, rec)
    except PermissionError as e:
        raise HTTPException(423, str(e))
    except ValueError as e:
        raise HTTPException(400, str(e))
    return store.next_item(body.annotator)


@router.get("/study/history")
def study_history(annotator: str):
    """Items this annotator has labelled, in assigned order, so they can go back and edit."""
    _ann(annotator)
    done = store.labels_for(annotator)
    return {"items": [{"id": i, "phase": store.phase_of(i), "faithfulness": done[i]["faithfulness"]} for i in store.order_for(annotator) if i in done]}


@router.get("/study/agreement")
def study_agreement():
    return store.agreement()


@router.get("/study/adjudication")
def study_adjudication():
    return {"disagreements": store.disagreements(), "n_adjudicated": len(store.adjudicated())}


class AdjIn(LabelIn):
    rule: str


@router.post("/study/adjudicate")
def study_adjudicate(body: AdjIn):
    rec = body.model_dump()
    rule = rec.pop("rule")
    rec.pop("annotator", None)
    iid = rec["item_id"]
    try:
        return store.adjudicate(iid, rec, rule)
    except ValueError as e:
        raise HTTPException(400, str(e))


class OverrideIn(BaseModel):
    reason: str


@router.post("/study/override-gate")
def study_override(body: OverrideIn):
    try:
        return store.override_gate(body.reason)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.get("/study/results")
def study_results():
    return analysis.results()


@router.get("/study/export.csv", response_class=PlainTextResponse)
def study_export():
    fin, key = store.final_labels(), store.key()
    buf = io.StringIO()
    cols = ["item_id", "system", "stratum", "tp", "label", "score", "span_validity", "span_relevance", "faithfulness", "usefulness", "error_category", "first_unsupported_claim", "source"]
    w = csv.DictWriter(buf, fieldnames=cols)
    w.writeheader()
    for iid, l in fin.items():
        k = key[iid]
        w.writerow({"item_id": iid, "system": k["system"], "stratum": k["stratum"], "tp": k["tp"], "label": k["label"], "score": k["score"], **{c: l.get(c) for c in cols[6:]}})
    return buf.getvalue()


# ----------------------------------------------------------------------------- fresh sample
@router.get("/fresh/meta")
def fresh_meta():
    from src import i18n

    # each category also comes with its name, definition and one-line gist in Simple English and Hindi (the same wording the review screen uses)
    return {"labels": [{"i": i, "name": n, "definition": UTOS_DEFS[n], "i18n": i18n.label_i18n(n)} for i, n in enumerate(UTOS_LABELS)]}


@router.get("/fresh/docs")
def fresh_docs():
    return fresh.progress()


class DocIn(BaseModel):
    name: str
    text: str
    source_url: str = ""
    published: str = ""
    kind: str = "consumer-tos"  # consumer-tos | government-contract | other-contract
    region: str = "india"  # india | other


@router.post("/fresh/docs")
def fresh_add(body: DocIn):
    try:
        return fresh.add_doc(body.name, body.text, body.source_url, body.published, body.kind, body.region)
    except ValueError as e:
        raise HTTPException(400, str(e))


@router.delete("/fresh/docs/{doc_id}")
def fresh_remove(doc_id: str):
    if store.plan():  # the study items were drawn from these documents: removing one now would change what the study stands on
        raise HTTPException(409, "the study items have already been picked using the Indian documents, so a document can no longer be removed")
    try:
        return fresh.remove_doc(doc_id)
    except KeyError:
        raise HTTPException(404, "unknown document")


@router.get("/fresh/docs/{doc_id}")
def fresh_doc(doc_id: str, annotator: str):
    _ann(annotator)
    try:
        d = fresh.get(doc_id)
    except KeyError:
        raise HTTPException(404, "unknown document")
    return {"id": d["id"], "name": d["name"], "text": d["text"], "units": fresh.units(doc_id), "labels": fresh.doc_labels(doc_id, annotator)}


class FreshLabel(BaseModel):
    annotator: str
    doc_id: str
    unit: int
    labels: list[int]


@router.post("/fresh/label")
def fresh_label(body: FreshLabel):
    _ann(body.annotator)
    try:
        return fresh.save_label(body.annotator, body.doc_id, body.unit, body.labels)
    except (ValueError, KeyError) as e:
        raise HTTPException(400, str(e))


@router.get("/fresh/agreement")
def fresh_agreement():
    return fresh.agreement()


@router.get("/fresh/export")
def fresh_export():
    return {"units": fresh.export_units()}


@router.get("/fresh/compare")
def fresh_compare(system: str = "tfidf", annotator: str = "annotator1", preset: str = "thorough"):
    """The checker's flags against the marks one person made, worked out now (see src/study/compare.py)."""
    from src.study import compare

    try:
        return compare.compare(system, annotator, preset)
    except ValueError as e:
        raise HTTPException(400, str(e))
