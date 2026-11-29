"""Document analysis pipeline for the API: text -> units -> per-system grounded findings.

Everything the client receives is in character offsets into the NORMALISED document text, and
every evidence span has been through `Span.check` on the server (and is re-checked in the
browser). Findings carry: calibrated probability, the confidence tier (which reviewer presets
flag them), all evidence-length variants, the 4-slot explanation and its automatic pre-screens.
"""
from __future__ import annotations

import time
from typing import Iterator, Sequence

import numpy as np

from src.data.labels import CUAD_RISK_SUBSET, UTOS_LABELS, definition_of, display_name, family_of
from src.data.segment import Unit, segment
from src.evidence import ground as G
from src import i18n
from src.explain import prescreen
from src.explain.generate import Explanation, explain_prediction
from src.schema import Prediction, Span
from src.serve import ingest
from src.serve.registry import REGISTRY, Registry

SYSTEM_NAMES = {"tfidf": "TF-IDF + logistic regression", "legalbert": "Legal-BERT (fine-tuned)", "llm": "Prompted LLM", "india": "India checks (rule-based)"}


def _skip(u: Unit) -> bool:
    return u.kind == "heading" or len(u.text.split()) < 4


def _tier(score: float, ops: dict | None) -> str:
    if not ops:
        return "balanced"
    if score >= ops["strict"]["threshold"]:
        return "strict"
    if score >= ops["balanced"]["threshold"]:
        return "balanced"
    return "thorough"


def _expl_dict(ex: Explanation | None) -> dict | None:
    return ex.to_dict() if ex is not None else None


def finding(pred: Prediction, uid: int, ops: dict | None, k: int = 0, ex: Explanation | None = None, expl_dict: dict | None = None) -> dict:
    ev = [{"start": e.start, "end": e.end, "tier": (pred.evidence_tiers[i] if i < len(pred.evidence_tiers) else 1)} for i, e in enumerate(pred.evidence)]
    budgets = {}
    for kk, spans in (pred.extras.get("evidence_budgets") or {}).items():
        budgets[str(kk)] = [[s.start, s.end] for s in spans]
    fam = family_of(pred.label)
    d = {
        "id": f"{pred.system}|{uid}|{pred.label}|{k}",
        "system": pred.system,
        "label": pred.label,
        "display": display_name(pred.label),
        "family": fam,
        "score": round(float(pred.score), 4),
        "tier": pred.extras.get("tier") or _tier(float(pred.score), ops),
        "unit": {"i": uid, "start": pred.span.start, "end": pred.span.end},
        "evidence": ev,
        "evidence_budgets": budgets,
        "explanation": expl_dict if expl_dict is not None else _expl_dict(ex),
        "definition": definition_of(pred.label),
        "i18n": i18n.label_i18n(pred.label),
    }
    if ops:
        d["thresholds"] = {p: round(ops[p]["threshold"], 4) for p in ("strict", "balanced", "thorough")}
        d["dev_precision"] = {p: round(ops[p]["precision"], 3) for p in ("strict", "balanced", "thorough")}
    for key in ("claimed_quote", "grounded", "similarity", "risk_level", "qa_score"):
        if key in pred.extras:
            d[key] = pred.extras[key]
    return d


def preset_summary(sysm, labels: Sequence[str]) -> dict:
    """Macro precision/recall of each reviewer preset on DEV, for the UI's one-line promise."""
    out = {}
    for p in ("strict", "balanced", "thorough"):
        pr = [sysm.operating[l][p]["precision"] for l in labels if l in sysm.operating]
        rc = [sysm.operating[l][p]["recall"] for l in labels if l in sysm.operating]
        out[p] = {"precision": float(np.mean(pr)) if pr else None, "recall": float(np.mean(rc)) if rc else None}
    return out


# ---------------------------------------------------------------------------------------------
def _run_india(units: list[Unit], text: str) -> list[dict]:
    """India cues as findings: the evidence IS the regex match, so it is exact by construction (tier 1)."""
    import bisect

    from src.india import cues as india_cues
    from src.india import lens as india_lens

    starts = [u.start for u in units]
    out, seen = [], {}
    for c in india_cues.find_cues(text):
        u = units[max(0, bisect.bisect_right(starts, c["start"]) - 1)]
        if u.kind == "heading":  # "7. FORCE MAJEURE" is a title; the clause underneath carries the cue
            continue
        Span("doc", c["start"], c["end"], text[c["start"] : c["end"]]).check(text)
        k = seen.get((u.idx, c["cue"]), 0)
        seen[(u.idx, c["cue"])] = k + 1
        out.append({
            "id": f"india|{u.idx}|{c['cue']}|{k}", "system": "india", "label": c["cue"], "display": c["title"], "family": c["family"],
            "score": 1.0, "tier": "strict", "unit": {"i": u.idx, "start": u.start, "end": u.end},
            "evidence": [{"start": c["start"], "end": c["end"], "tier": 1}], "evidence_budgets": {},
            "explanation": None, "definition": c["note"], "india_cue": True, "lens": [e for e in c["lens"] if india_lens.by_id(e)],
            "i18n": {lang: {"display": tr["title"], "definition": tr["note"]} for lang, tr in (i18n.india()["cues"].get(c["cue"]) or {}).items()},
        })
    return out


# ---------------------------------------------------------------------------------------------
def _run_encoder(sysm, units: list[Unit], raw: dict[str, str], doc_id: str, label_filter: set[str] | None, mode: str, ledger: G.GroundingLedger) -> list[dict]:
    todo = [u for u in units if not _skip(u)]
    preds = sysm.predict([u.span for u in todo], raw, preset="thorough", with_evidence=True, ledger=ledger, only_labels=label_filter)
    uid = {(u.start, u.end): u.idx for u in units}
    out = []
    for p in preds:
        p2, ex = explain_prediction(p, mode=mode)
        out.append(finding(p2, uid[(p.span.start, p.span.end)], sysm.operating.get(p.label), ex=ex))
    return out


def _run_qa(qa, units: list[Unit], text: str, doc_id: str, mode: str, progress=None) -> list[dict]:
    preds = qa.predict_document(doc_id, text, units, preset="thorough", progress=progress)
    uid = {(u.start, u.end): u.idx for u in units}
    out, seen = [], {}
    for p in sorted(preds, key=lambda p: (p.span.start, -p.score)):
        k = seen.get((p.span.start, p.label), 0)
        seen[(p.span.start, p.label)] = k + 1
        p2, ex = explain_prediction(p, mode="span")  # QA evidence IS the span; the generator sees only it
        out.append(finding(p2, uid[(p.span.start, p.span.end)], p.extras.get("ops"), k=k, ex=ex))
    return out


def _run_llm(reg: Registry, units: list[Unit], text: str, doc_id: str, labels: list[str], kind: str, chunk_chars: int = 2400) -> tuple[list[dict], dict]:
    from src.models.llm import LLMSystem

    client = reg.llm_client()
    sysm = LLMSystem(client, labels, condition="C1", kind="sentence" if kind == "consumer" else "passage", max_quote_words=18)
    # passages = consecutive units grouped up to ~chunk_chars (units never split)
    passages, cur = [], None
    for u in units:
        if _skip(u):
            continue
        if cur is None or u.end - cur[0] > chunk_chars:
            cur = [u.start, u.end]
            passages.append(cur)
        else:
            cur[1] = u.end
    # each passage plays the role of the "unit" for prompting and quote grounding (one code path with the
    # experiments); findings are then mapped back to the clause that holds the quote
    pspans = [Span(doc_id, a, b, text[a:b]) for a, b in passages]
    results = sysm.run_texts([p.text for p in pspans])
    preds = sysm.predict(pspans, {doc_id: text}, results=results)
    out = []
    starts = [u.start for u in units]
    import bisect

    for p in preds:
        at = p.evidence[0].start if p.evidence else p.span.start
        u = units[max(0, bisect.bisect_right(starts, at) - 1)]
        tier = p.evidence_tiers[0] if p.evidence else 0
        quote = p.evidence[0].text if p.evidence else p.extras.get("claimed_quote", "")
        rep = prescreen.run_prescreens(p.explanation or "", quote, check_level=True).to_dict() if (p.explanation and p.evidence) else None
        expl = {"label": p.label, "says": p.explanation or "", "why": "", "look": "", "source": quote, "generator": "llm", "context_mode": "passage",
                "words": prescreen.word_count(p.explanation or ""), "checks": rep}
        f = finding(Prediction(u.span, p.label, p.score, p.evidence, p.explanation, p.system, p.run_id, True, p.evidence_tiers, p.extras), u.idx, None, expl_dict=expl)
        f["tier"] = "strict" if p.score >= 0.85 else "balanced" if p.score >= 0.6 else "thorough"
        f["grounding"] = {"tier": tier, "similarity": p.extras.get("similarity", 0.0), "claimed": p.extras.get("claimed_quote", "")}
        out.append(f)
    return out, sysm.ledger_summary(len(passages))


# ---------------------------------------------------------------------------------------------
def analyze_events(
    text: str,
    *,
    profile: str = "auto",
    systems: Sequence[str] = ("tfidf",),
    explain_mode: str = "span",
    label_scope: str = "risk",  # "risk" = the 12 risk-relevant CUAD categories (default) | "all" = all 33
    doc_id: str = "doc",
    registry: Registry = REGISTRY,
) -> Iterator[dict]:
    t0 = time.time()
    text = ingest.normalise(text)
    units = segment(doc_id, text)
    try:
        detect = registry.domain().detect(units)
    except (FileNotFoundError, OSError) as e:  # no trained detector and no raw data to train one: the rule cues still work
        detect = {"profile": "consumer", "p_commercial": 0.5, "confidence": 0.0, "n_units": 0, "unavailable": f"{type(e).__name__}: {e}"}
    used = detect["profile"] if profile == "auto" else profile
    status = registry.status()[used]
    yield {
        "type": "doc",
        "text": text,
        "units": [[u.start, u.end, u.kind[0], u.block[0], u.block[1]] for u in units],
        "detected": detect,
        "profile": used,
        "profile_source": "auto" if profile == "auto" else "user",
        "n_chars": len(text),
        "t_segment": round(time.time() - t0, 3),
    }
    raw = {doc_id: text}
    for name in systems:
        if name == "india":  # rule-based: always available, costs nothing
            ts = time.time()
            yield {"type": "findings", "system": "india", "findings": _run_india(units, text), "seconds": round(time.time() - ts, 3)}
            continue
        st = status.get(name)
        if not st or not st["available"]:
            yield {"type": "system_error", "system": name, "error": (st or {}).get("reason") or "unavailable"}
            continue
        yield {"type": "system_start", "system": name}
        ts = time.time()
        try:
            extra: dict = {}
            if name == "tfidf":
                sm = registry.tfidf_utos() if used == "consumer" else registry.tfidf_cuad()
                led = G.GroundingLedger()
                scope = set(CUAD_RISK_SUBSET) if (used == "commercial" and label_scope == "risk") else None
                fs = _run_encoder(sm, units, raw, doc_id, scope, explain_mode, led)
                extra = {"presets": preset_summary(sm, sm.labels), "grounding": led.summary("tfidf")}
            elif name == "legalbert":
                if used == "consumer":
                    sm = registry.bert_utos()
                    led = G.GroundingLedger()
                    with registry.gpu_lock:
                        fs = _run_encoder(sm, units, raw, doc_id, None, explain_mode, led)
                    extra = {"presets": preset_summary(sm, sm.labels), "grounding": led.summary(sm.name), "checkpoint": sm.dir.name}
                else:
                    qa = registry.bert_cuad()
                    with registry.gpu_lock:
                        fs = _run_qa(qa, units, text, doc_id, explain_mode)
                    extra = {"checkpoint": qa.dir.name}
            elif name == "llm":
                labels = UTOS_LABELS if used == "consumer" else CUAD_RISK_SUBSET
                with registry.gpu_lock:
                    fs, ledger = _run_llm(registry, units, text, doc_id, list(labels), used)
                extra = {"ledger": ledger, "grounding": ledger.get("grounding")}
            else:
                raise ValueError(name)
            yield {"type": "findings", "system": name, "findings": fs, "seconds": round(time.time() - ts, 2), **extra}
        except Exception as e:  # a failing system must not take the others down
            yield {"type": "system_error", "system": name, "error": f"{type(e).__name__}: {e}"}
    yield {"type": "done", "seconds": round(time.time() - t0, 2)}


# ---------------------------------------------------------------------------------------------
def probe(system: str, profile: str, label: str, unit_text: str, evidence: Sequence[tuple[int, int]], registry: Registry = REGISTRY) -> dict:
    """Counterfactual faithfulness probe on ONE finding: re-score the unit with the evidence removed
    (comprehensiveness) and with ONLY the evidence kept (sufficiency). Works with any user-chosen span."""
    from src.evidence.select import keep_spans, remove_spans

    if system == "tfidf":
        sm = registry.tfidf_utos() if profile == "consumer" else registry.tfidf_cuad()
    elif system == "legalbert" and profile == "consumer":
        sm = registry.bert_utos()
    else:
        raise ValueError("The probe needs a system that returns label probabilities for arbitrary text (TF-IDF, Legal-BERT on consumer terms).")
    j = sm.labels.index(label)
    without, only = remove_spans(unit_text, evidence), keep_spans(unit_text, evidence)
    with registry.gpu_lock:
        P = sm.proba([unit_text, without or " ", only or " "])[:, j]
    full, p_wo, p_on = float(P[0]), float(P[1]), float(P[2])
    thr = sm.operating[label]["balanced"]["threshold"]
    return {"p_full": full, "p_without": p_wo, "p_only": p_on, "comp": full - p_wo, "suff": full - p_on, "text_without": without, "text_only": only,
            "threshold": thr, "flag_survives_removal": p_wo >= thr, "flag_survives_only": p_on >= thr}
