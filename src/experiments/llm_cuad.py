"""System C on CUAD (commercial contracts): structured extraction over clause passages for the 12 risk
categories, on a seeded SUBSET of test contracts (LLM inference over 102 full contracts is the most
expensive thing in the project; the subset size is reported next to every number).

  python -m src.experiments.llm_cuad --docs 20

Span-level scoring: a grounded quote is a hit if it matches a not-yet-matched gold span of the same
category with word-Jaccard >= 0.5. Also writes reports/runs/llm/cuad_test_flagged.jsonl for the human
study sampler (explanation = the LLM's own; evidence = its grounded quote).
"""
from __future__ import annotations

import argparse
import time
from collections import defaultdict

import numpy as np

from src.data.cuad_units import build_table
from src.data.labels import CUAD_RISK_SUBSET
from src.eval import detection as D
from src.experiments.collect_cuad_preds import _tp, _write
from src.experiments.common import write_table
from src.experiments.llm_utos import make_client
from src.models.llm import LLMSystem
from src.schema import Span
from src.utils.manifest import RunManifest


def passages(units, chunk_chars: int = 2400):
    out, cur = [], None
    for u in units:
        if u.kind == "heading" and cur is not None and u.end - cur[0] <= chunk_chars:
            cur[1] = u.end
            continue
        if cur is None or u.end - cur[0] > chunk_chars:
            cur = [u.start, u.end]
            out.append(cur)
        else:
            cur[1] = u.end
    return out


def main(n_docs: int = 20, seed: int = 0, condition: str = "C1") -> dict:
    table = build_table()
    test = sorted(d for d in table.docs if table.docs[d].split == "test")
    pick = sorted(np.random.default_rng(seed).choice(test, size=min(n_docs, len(test)), replace=False).tolist())
    client = make_client()
    sysm = LLMSystem(client, CUAD_RISK_SUBSET, condition=condition, kind="passage", max_quote_words=40, max_new_tokens=700)
    man = RunManifest(f"llm-{condition}-cuad-n{len(pick)}", {"docs": pick, "model": client.model}, seeds={"subset_seed": seed}, model_version=client.model)
    t0 = time.time()
    rows, cands, gold = [], defaultdict(list), defaultdict(dict)
    n_pass = 0
    for did in pick:
        doc = table.docs[did]
        units = [u for u in table.units[did]]
        ps = passages(units)
        n_pass += len(ps)
        pspans = [Span(did, a, b, doc.text[a:b]) for a, b in ps]
        results = sysm.run_texts([p.text for p in pspans])
        preds = sysm.predict(pspans, {did: doc.text}, results=results)
        for c in CUAD_RISK_SUBSET:
            gold[c][did] = [(g.span.start, g.span.end, g.span.text) for g in doc.gold if g.label == c]
        for p in preds:
            if not p.evidence:
                continue  # un-groundable finding: counted in the ledger, cannot be a located span
            e = p.evidence[0]
            u = next((u for u in units if u.start <= e.start < u.end), units[0])
            g_same = [(g[0], g[1]) for g in gold[p.label][did]]
            cands[p.label].append(D.Cand(did, e.start, e.end, e.text, p.score))
            rows.append({"system": "llm", "doc_id": did, "label": p.label, "score": p.score, "unit": [u.start, u.end], "block": list(u.block),
                         "evidence": [[e.start, e.end]], "explanation": p.explanation, "tp": _tp(e.start, e.end, g_same), "auto": {},
                         "grounding_tier": p.evidence_tiers[0]})
    per = {}
    for c in CUAD_RISK_SUBSET:
        pr, rc, th, ng = D.span_pr_curve(cands[c], gold[c])  # operating point = everything the model emitted
        P = pr[-1] if len(pr) else 0.0
        R = rc[-1] if len(rc) else 0.0
        per[c] = {"n_gold": ng, "n_pred": len(cands[c]), "precision": float(P), "recall": float(R), "f1": float(2 * P * R / (P + R)) if P + R else 0.0}
    sup = [r for r in per.values() if r["n_gold"]]
    led = sysm.ledger_summary(max(n_pass, 1))
    out = {"condition": condition, "model": client.model, "n_docs": len(pick), "docs": pick, "n_passages": n_pass, "per_category": per,
           "macro_f1": float(np.mean([r["f1"] for r in sup])) if sup else float("nan"), "macro_precision": float(np.mean([r["precision"] for r in sup])) if sup else float("nan"),
           "macro_recall": float(np.mean([r["recall"] for r in sup])) if sup else float("nan"), "ledger": led, "wall_seconds": round(time.time() - t0, 1),
           "note": "span-level at word-Jaccard >= 0.5; verbalised confidence only, so no AUPR curve; subset of test contracts"}
    write_table(f"cuad_llm_{condition}", out)
    _write("llm", rows)
    g = led["grounding"]
    print(f"LLM {condition} on {len(pick)} contracts: macro P {out['macro_precision']:.3f} R {out['macro_recall']:.3f} F1 {out['macro_f1']:.3f} | quotes exact {g['exact']:.1%} repaired {g['normalised']+g['fuzzy']:.1%} failed {g['failed']:.1%}")
    man.metrics(macro_f1=out["macro_f1"], grounding=g)
    man.write()
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--docs", type=int, default=20)
    ap.add_argument("--condition", default="C1")
    a = ap.parse_args()
    main(a.docs, condition=a.condition)
