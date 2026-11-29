"""Collect FLAGGED predictions (with evidence + explanation) on CUAD test for the human study sampler.

  python -m src.experiments.collect_cuad_preds --systems tfidf legalbert-qa llm

Writes reports/runs/<system>/cuad_test_flagged.jsonl. `tp` = the flagged span overlaps a gold span of the SAME
category (>= 50% of the prediction or >= 50% of the gold). `auto` holds the automatic comprehensiveness /
sufficiency AOPC where the system exposes label probabilities (TF-IDF), used for the human-vs-automatic
correlation.
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict

import numpy as np

from src.data.cuad_units import build_table
from src.data.labels import CUAD_RISK_SUBSET
from src.eval import faithfulness as F
from src.explain.generate import explain_prediction
from src.models.tfidf import TfidfSystem
from src.study.sampling import flagged_path
from src.utils.paths import ARTIFACTS


def _tp(start: int, end: int, gold: list[tuple[int, int]]) -> bool:
    for gs, ge in gold:
        ov = min(end, ge) - max(start, gs)
        if ov > 0 and (ov >= 0.5 * (end - start) or ov >= 0.5 * (ge - gs)):
            return True
    return False


def _write(system: str, rows: list[dict]) -> None:
    p = flagged_path(system)
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text("\n".join(json.dumps(r, ensure_ascii=False) for r in rows), encoding="utf-8")
    print(f"{system}: {len(rows)} flagged predictions -> {p}")


def tfidf_rows(table) -> list[dict]:
    sysm = TfidfSystem.load(ARTIFACTS / "tfidf_cuad.joblib")
    docs = {d: table.docs[d] for d in table.docs if table.docs[d].split == "test"}
    rows = []
    for did, doc in docs.items():
        units = [u for u in table.units[did] if u.kind != "heading" and len(u.text.split()) >= 4]
        preds = [p for p in sysm.predict([u.span for u in units], {did: doc.text}, preset="balanced") if p.label in CUAD_RISK_SUBSET]
        if not preds:
            continue
        block = {(u.start, u.end): u.block for u in units}
        gold = defaultdict(list)
        for g in doc.gold:
            gold[g.label].append((g.span.start, g.span.end))
        res = F.comp_suff(sysm.proba, sysm.labels, preds)
        comp, suff = F.per_item_aopc(res, len(preds))
        for i, p in enumerate(preds):
            _, ex = explain_prediction(p)
            rows.append({"system": "tfidf", "doc_id": did, "label": p.label, "score": p.score, "unit": [p.span.start, p.span.end], "block": list(block[(p.span.start, p.span.end)]),
                         "evidence": [[e.start, e.end] for e in p.evidence], "explanation": ex.text, "tp": _tp(p.span.start, p.span.end, gold[p.label]),
                         "auto": {"comp": float(comp[i]), "suff": float(suff[i])} if not np.isnan(comp[i]) else {}})
    return rows


def qa_rows(table, run_dir) -> list[dict]:
    from src.experiments.bert_cuad import load_cands
    from src.models.bert_qa import QASystem

    qa = QASystem(run_dir)
    docs = {d: table.docs[d] for d in table.docs if table.docs[d].split == "test"}
    cm = load_cands(run_dir / "test_cands.json", docs)
    rows = []
    for (did, cat), cs in cm.items():
        ops = qa.operating.get(cat)
        if not ops:
            continue
        doc = docs[did]
        units = table.units[did]
        gold = [(g.span.start, g.span.end) for g in doc.gold if g.label == cat]
        for c in cs:
            if c.score < ops["balanced"]["threshold"]:
                continue
            # block of the unit holding the start of the answer
            u = next((u for u in units if u.start <= c.start < u.end), None) or min(units, key=lambda u: abs(u.start - c.start))
            from src.schema import Prediction, Span

            ev = Span(did, c.start, c.end, doc.text[c.start : c.end])
            p = Prediction(u.span, cat, qa.probability(cat, c.score), (ev,), None, "legalbert-qa", "qa", True, (1,))
            _, ex = explain_prediction(p)
            rows.append({"system": "legalbert-qa", "doc_id": did, "label": cat, "score": p.score, "unit": [u.start, u.end], "block": list(u.block),
                         "evidence": [[c.start, c.end]], "explanation": ex.text, "tp": _tp(c.start, c.end, gold), "auto": {}})
    return rows


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--systems", nargs="+", default=["tfidf", "legalbert-qa"])
    ap.add_argument("--qa-dir", default=None)
    a = ap.parse_args()
    table = build_table()
    if "tfidf" in a.systems:
        _write("tfidf", tfidf_rows(table))
    if "legalbert-qa" in a.systems:
        d = ARTIFACTS / "bert_cuad"
        run_dir = (ARTIFACTS / a.qa_dir) if a.qa_dir else sorted(p for p in d.iterdir() if p.name.startswith("legalbert-") and (p / "test_cands.json").exists())[-1]
        _write("legalbert-qa", qa_rows(table, run_dir))


if __name__ == "__main__":
    main()
