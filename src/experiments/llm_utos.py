"""System C on Unfair-ToS (sentence level): conditions C1 zero-shot | C2 few-shot (8 retrieved) | C3 C2 + verify.

  python -m src.experiments.llm_utos --condition C1 --run 0
  python -m src.experiments.llm_utos --condition C2 --run 0 --n 400      # subset
  python -m src.experiments.llm_utos --all                               # C1,C2,C3 x run 0 (full test) + runs 1,2 on a subset

Backend: Anthropic API if ANTHROPIC_API_KEY is set, otherwise the local open-weights model
(default Qwen/Qwen2.5-3B-Instruct). The model string and backend are recorded in the manifest and
every table - a result from a 3B local model is NOT a result about frontier LLMs, and says so.

Decision rule: a label is predicted iff the model emits a finding for it; its verbalised
confidence is used for AUPRC/ECE (documented as NOT a probability in the encoders' sense).
Run `r` shuffles the category order (position/order-effect control).
"""
from __future__ import annotations

import argparse
import json
import os
import time

import numpy as np

from src.data.labels import UTOS_LABELS
from src.eval.report import evaluate_probs, strip_boot
from src.experiments.common import save_preds, utos, write_table
from src.models.llm import LLMSystem
from src.models.llm_client import AnthropicClient, CachedClient, LocalHFClient
from src.models.llm_fewshot import make_demo_fn
from src.models.tfidf import TfidfSystem
from src.utils.manifest import RunManifest
from src.utils.paths import ARTIFACTS, RUNS

LOCAL_MODEL = os.environ.get("CRISK_LOCAL_LLM", "Qwen/Qwen2.5-3B-Instruct")
ANTHROPIC_MODEL = os.environ.get("CRISK_ANTHROPIC_MODEL", "claude-haiku-5-5")


def make_client() -> CachedClient:
    if os.environ.get("ANTHROPIC_API_KEY"):
        return CachedClient(AnthropicClient(ANTHROPIC_MODEL))
    return CachedClient(LocalHFClient(LOCAL_MODEL, batch_size=int(os.environ.get("CRISK_LLM_BS", "12"))))


def run(condition: str, run_idx: int, n: int | None, client: CachedClient, d=None, tfidf: TfidfSystem | None = None, split: str = "test", k: int = 8) -> dict:
    d = d or utos()
    tag = f"llm-{condition}-r{run_idx}" + (f"-n{n}" if n else "") + (f"-k{k}" if condition in ("C2", "C3") and k != 8 else "")
    rid = f"{tag}-utos"
    ex = d[split]["ex"]
    idx = list(range(len(ex)))
    if n and n < len(ex):  # stratified-ish subset: all positives first would bias; take an evenly spaced, seeded sample
        idx = sorted(np.random.default_rng(0).choice(len(ex), n, replace=False).tolist())
    texts = [d[split]["texts"][i] for i in idx]
    Y = d[split]["Y"][idx]
    clusters = d[split]["clusters"][idx]
    units = [ex[i].span for i in idx]
    raw = {u.doc_id: u.text for u in units}
    man = RunManifest(rid, {"condition": condition, "run_idx": run_idx, "n": len(idx), "split": split, "model": client.model}, seeds={"run_idx": run_idx}, model_version=client.model)
    tfidf = tfidf or TfidfSystem.load(ARTIFACTS / "tfidf_utos" / "model.joblib")
    demo_fn = make_demo_fn(d["train"]["texts"], d["train"]["Y"], tfidf, k=k) if condition in ("C2", "C3") else None
    sysm = LLMSystem(client, UTOS_LABELS, condition=condition, demo_fn=demo_fn, run_idx=run_idx, kind="sentence")
    t0 = time.time()
    results = sysm.run_texts(texts)
    wall = time.time() - t0
    preds = sysm.predict(units, raw, results=results)
    P = sysm.score_matrix(units, results)
    res = evaluate_probs(P, Y, 1e-9, UTOS_LABELS, clusters, B=300)  # flagged <=> the model emitted that label
    led = sysm.ledger_summary(len(idx))
    parsed_bad = sysm.stats["parse_fail"] / max(len(idx), 1)
    out = {
        "run_id": rid, "condition": condition, "run_idx": run_idx, "n": len(idx), "split": split, "model": client.model, "k_demos": k if condition in ("C2", "C3") else 0,
        "backend": "anthropic" if isinstance(client.inner, AnthropicClient) else "local", "json_prefill": bool(sysm.prefill),
        "metrics": strip_boot(res), "ledger": led, "parse_failure_rate": parsed_bad,
        "cache": {"hits": client.hits, "misses": client.misses}, "wall_seconds_this_process": round(wall, 1),
        "note": "LLM confidence is verbalised, not a calibrated probability; ties at 0 make AUPRC a step function.",
    }
    write_table(f"utos_llm_{tag}", out)
    save_preds(rid, P_test=P, idx=np.array(idx))
    fl = RUNS / rid
    fl.mkdir(parents=True, exist_ok=True)
    with open(fl / "flagged.jsonl", "w", encoding="utf-8") as f:
        for p in preds:
            f.write(json.dumps({**p.to_dict(), "extras": {k: v for k, v in p.extras.items()}}, ensure_ascii=False, default=str) + "\n")
    man.metrics(macro_f1=res["macro_f1"], micro_f1_empty=res["micro_f1_empty"], grounding=led["grounding"], parse_failure_rate=parsed_bad)
    man.write()
    g = led["grounding"]
    print(f"[{rid}] macro-F1 {res['macro_f1']:.4f}  micro+empty {res['micro_f1_empty']:.4f}  AUPRC {res['macro_auprc']:.4f} | quotes: exact {g['exact']:.2%} norm {g['normalised']:.2%} fuzzy {g['fuzzy']:.2%} FAILED {g['failed']:.2%} | parse fail {parsed_bad:.2%} | {led['seconds_per_1k_units']:.0f} s/1k units")
    return out


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--condition", default="C1", choices=["C1", "C2", "C3"])
    ap.add_argument("--run", type=int, default=0)
    ap.add_argument("--n", type=int, default=None)
    ap.add_argument("--all", action="store_true")
    ap.add_argument("--subset", type=int, default=300, help="size of the subset used for repeat runs / the k sweep")
    ap.add_argument("--ksweep", action="store_true", help="few-shot k in {0,2,4,8,16} on the subset (k=0 is C1)")
    a = ap.parse_args()
    d = utos()
    client = make_client()
    tf = TfidfSystem.load(ARTIFACTS / "tfidf_utos" / "model.joblib")
    if a.ksweep:
        run("C1", 0, a.subset, client, d, tf)
        for k in (2, 4, 8, 16):
            run("C2", 0, a.subset, client, d, tf, k=k)
    elif a.all:
        # Ordered by value, each run saved on completion (a stopped job loses nothing):
        for c in ("C1", "C2", "C3"):  # C3 re-uses C2's generation prompts from the cache; only the verify pass is new
            run(c, 0, None, client, d, tf)
        for c in ("C1", "C2"):  # run-0 reference on the repeat subset costs nothing (same prompts -> cache)
            run(c, 0, a.subset, client, d, tf)
        for r in (1, 2):  # repeat runs: shuffled category order, same subset
            for c in ("C1", "C2"):
                run(c, r, a.subset, client, d, tf)
    else:
        run(a.condition, a.run, a.n, client, d, tf)


if __name__ == "__main__":
    main()
