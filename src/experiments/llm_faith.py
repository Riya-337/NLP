"""LLM analogue of comprehensiveness / sufficiency (plan: "re-prompt on the redacted and rationale-only inputs and
use the rate at which it keeps its original label as the analogue of confidence").

For every grounded finding of an LLM run on Unfair-ToS test:
    x \\ r  : the sentence with the model's own quote removed     -> keep_redacted = P(label survives)
    r alone: just the quote                                       -> keep_only     = P(label is reproduced)
    comp_llm = 1 - keep_redacted        suff_llm = 1 - keep_only
This is an ANALOGUE, not the same quantity as the encoders' probability differences: it is a 0/1 retention
rate under a different prompt. It is reported next to - never merged with - the encoder numbers.

  python -m src.experiments.llm_faith --condition C1
"""
from __future__ import annotations

import argparse
import json

import numpy as np

from src.data.labels import UTOS_LABELS
from src.evidence.select import keep_spans, remove_spans
from src.experiments.common import utos, write_table
from src.experiments.llm_utos import make_client
from src.models.llm import LLMSystem
from src.utils.paths import RUNS


def main(condition: str = "C1", limit: int = 400) -> dict:
    d = utos()
    ex = d["test"]["ex"]
    rid = f"llm-{condition}-r0-utos"
    path = RUNS / rid / "flagged.jsonl"
    if not path.exists():
        raise SystemExit(f"run `python -m src.experiments.llm_utos --condition {condition}` first ({path} missing)")
    rows = [json.loads(l) for l in path.read_text(encoding="utf-8").splitlines() if l.strip()]
    rows = [r for r in rows if r["evidence"]][:limit]
    texts = {e.doc_id: e.text for e in ex}
    client = make_client()
    sysm = LLMSystem(client, UTOS_LABELS, condition="C1", kind="sentence")  # zero-shot re-prompt, shuffled-order run 0
    red, only, ok_idx = [], [], []
    for i, r in enumerate(rows):
        t = texts[r["span"]["doc_id"]]
        o = r["span"]["start"]
        spans = [(e["start"] - o, e["end"] - o) for e in r["evidence"]]
        red.append(remove_spans(t, spans) or " ")
        only.append(keep_spans(t, spans))
        ok_idx.append(i)
    res_red = sysm.run_texts(red)
    res_only = sysm.run_texts(only)
    keep_r = np.array([any(f.label == rows[i]["label"] for f in res_red[i].findings) for i in range(len(rows))], dtype=float)
    keep_o = np.array([any(f.label == rows[i]["label"] for f in res_only[i].findings) for i in range(len(rows))], dtype=float)
    gold = {(e.doc_id, UTOS_LABELS[l]) for e in ex for l in e.labels}
    tp = np.array([(r["span"]["doc_id"], r["label"]) in gold for r in rows])
    frac = np.array([sum(len(e["text"].split()) for e in r["evidence"]) / max(len(r["span"]["text"].split()), 1) for r in rows])

    def summ(m):
        return {"n": int(m.sum()), "comp": float(1 - keep_r[m].mean()) if m.any() else None, "suff": float(1 - keep_o[m].mean()) if m.any() else None,
                "evidence_frac_of_unit": float(frac[m].mean()) if m.any() else None}

    out = {"condition": condition, "model": client.model, "all_flagged": summ(np.ones(len(rows), bool)), "true_positives": summ(tp),
           "caveat": "analogue: 0/1 label-retention under re-prompting, at the LLM's own (variable) rationale length - compare with the encoders at the nearest budget, not as the same quantity"}
    write_table(f"utos_llm_faithfulness_{condition}", out)
    print(json.dumps(out, indent=1))
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--condition", default="C1")
    ap.add_argument("--limit", type=int, default=400)
    a = ap.parse_args()
    main(a.condition, a.limit)
