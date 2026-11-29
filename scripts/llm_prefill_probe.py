"""Why the local 1.5B LLM scored macro-F1 0: the JSON prefill.

With the prefill '{"findings": [' (meant to keep a local model on format), Qwen2.5-1.5B-Instruct closed the list with
'{}]}' on all 200 clauses of the C1 subset, so it never flagged anything. Without the prefill it answers properly.
This script reads the cached answers of both runs (no model is loaded) and writes reports/tables/llm_prefill_probe.json.

  python scripts/llm_prefill_probe.py
"""
import json
import sys
from collections import Counter
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from src.data.labels import UTOS_LABELS  # noqa: E402
from src.experiments.common import utos, write_table  # noqa: E402
from src.models.llm import LLMSystem, parse_findings  # noqa: E402
from src.models.llm_client import CachedClient, cache_key  # noqa: E402

MODEL = "Qwen/Qwen2.5-1.5B-Instruct"
N = 200


class _Local:  # stands in for LocalHFClient: only the attributes LLMSystem looks at
    model = MODEL
    lm = None


d = utos()["test"]
idx = sorted(np.random.default_rng(0).choice(len(d["texts"]), N, replace=False).tolist())  # the same subset as llm_utos --n 200
texts = [d["texts"][i] for i in idx]
cache = CachedClient(_Local())
out = {"model": MODEL, "subset_n": N, "conditions": {}}
for name, pre in (("with_json_prefill", '{"findings": ['), ("without_prefill", "")):
    sysm = LLMSystem(cache, UTOS_LABELS, condition="C1", run_idx=0, kind="sentence")
    sysm.prefill = pre
    rows = []
    for i, t, r in zip(idx, texts, sysm._requests(texts)):
        p = cache._path(cache_key(r, MODEL))
        if not p.exists():
            continue
        text = json.loads(p.read_text(encoding="utf-8"))["text"]
        found, ok = parse_findings(text, UTOS_LABELS)
        gold = [UTOS_LABELS[j] for j in range(len(UTOS_LABELS)) if d["Y"][i][j]]
        pred = sorted({f.label for f in found})
        rows.append({"test_index": i, "gold": gold, "predicted": pred, "parsed": ok,
                     "quotes_exact": [f.quote in t for f in found], "raw_answer": text[:300]})
    n = len(rows)
    out["conditions"][name] = {
        "answered": n,
        "distinct_answers": len({r["raw_answer"] for r in rows}),
        "most_common_answer": Counter(r["raw_answer"] for r in rows).most_common(1)[0] if rows else None,
        "clauses_with_any_flag": sum(bool(r["predicted"]) for r in rows),
        "gold_positive_clauses": sum(bool(r["gold"]) for r in rows),
        "exact_label_match": sum(set(r["gold"]) == set(r["predicted"]) for r in rows),
        "quotes_found_verbatim": f"{sum(sum(r['quotes_exact']) for r in rows)}/{sum(len(r['quotes_exact']) for r in rows)}",
        "rows": rows,
    }
    c = out["conditions"][name]
    print(f"{name:18s} answered {n:3d}  any flag {c['clauses_with_any_flag']:3d}  gold positives {c['gold_positive_clauses']:3d}  "
          f"exact label set {c['exact_label_match']:3d}  verbatim quotes {c['quotes_found_verbatim']}")

# 6 POSITIVE test clauses run interactively on 2026-11-29 (first 6 positives of the test split), both prompts:
# the prefilled prompt answered '{"findings": [{}]}' for all 6; without it the first finding's label matched gold on 4 of 6.
out["positive_probe_6"] = {
    "with_json_prefill": "6/6 answered {\"findings\": [{}]} (no finding)",
    "without_prefill": [
        {"gold": "Arbitration", "first_label": "Arbitration"},
        {"gold": "Contract by using", "first_label": "Contract by using"},
        {"gold": "Unilateral change", "first_label": "Contract by using"},
        {"gold": "Contract by using", "first_label": "Contract by using"},
        {"gold": "Unilateral termination", "first_label": "Contract by using"},
        {"gold": "Unilateral termination", "first_label": "Unilateral termination"},
    ],
    "without_prefill_correct_first_label": "4/6",
}
write_table("llm_prefill_probe", out)
print("-> reports/tables/llm_prefill_probe.json")
