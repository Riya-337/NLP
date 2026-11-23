"""Automatic faithfulness: ERASER comprehensiveness / sufficiency at MATCHED rationale budgets.

    comp = p(y|x) - p(y|x \\ r)      high  = removing the rationale hurts  (good)
    suff = p(y|x) - p(y|r)           low   = the rationale alone suffices  (good)

Systems that produce rationales of different lengths cannot be compared fairly (longer
rationales score better on sufficiency almost mechanically), so every system is forced to
rationales of k% of the unit's words for k in {10,20,30,50}; we report the curve and AOPC
(the mean over the sweep) - never a single point - plus evidence-length distributions and a
random-rationale control of identical length.

These are *optimisable proxies* (Hsia et al., 2024): a model can be trained to game them without
better explanations. They bound plausibility from one side and motivate the human study.
"""
from __future__ import annotations

from typing import Callable, Sequence

import numpy as np

from src.evidence.select import BUDGETS, keep_spans, remove_spans, words
from src.schema import Prediction


def _rel(pred: Prediction, spans) -> list[tuple[int, int]]:
    o = pred.span.start
    return [(s.start - o, s.end - o) for s in spans]


def _random_window(text: str, k_pct: float, rng: np.random.Generator) -> list[tuple[int, int]]:
    ws = words(text)
    n = len(ws)
    if n == 0:
        return []
    w = max(1, int(np.ceil(n * k_pct / 100.0)))
    i = int(rng.integers(0, n - w + 1))
    return [(ws[i][0], ws[i + w - 1][1])]


def comp_suff(
    proba: Callable[[Sequence[str]], np.ndarray],
    labels: Sequence[str],
    preds: Sequence[Prediction],
    budgets: Sequence[int] = BUDGETS,
    seed: int = 0,
    batch: int = 256,
) -> dict:
    """-> per-prediction arrays + summary. `preds` must carry extras['evidence_budgets']."""
    lab_idx = {l: i for i, l in enumerate(labels)}
    rng = np.random.default_rng(seed)
    texts, meta = [], []  # one scoring request per (pred, k, variant)
    for pi, p in enumerate(preds):
        t = p.span.text
        texts.append(t)
        meta.append((pi, None, "full"))
        for k in budgets:
            spans = p.extras["evidence_budgets"].get(k) or p.extras["evidence_budgets"].get(str(k)) or []
            rel = _rel(p, spans)
            if not rel:
                continue
            for variant, rr in (("model", rel), ("random", _random_window(t, k, rng))):
                texts.append(remove_spans(t, rr))
                meta.append((pi, k, f"rm_{variant}"))
                texts.append(keep_spans(t, rr))
                meta.append((pi, k, f"only_{variant}"))
    probs = np.zeros(len(texts))
    uniq: dict[str, int] = {}
    order = [uniq.setdefault(t, len(uniq)) for t in texts]
    ut = list(uniq)
    P = np.concatenate([proba(ut[i : i + batch]) for i in range(0, len(ut), batch)]) if ut else np.zeros((0, len(labels)))
    for ti, (pi, k, var) in enumerate(meta):
        probs[ti] = P[order[ti], lab_idx[preds[pi].label]]
    full = {pi: probs[ti] for ti, (pi, k, v) in enumerate(meta) if v == "full"}
    rows = {k: {"comp": [], "suff": [], "comp_rand": [], "suff_rand": [], "len_words": [], "len_frac": [], "idx": []} for k in budgets}
    cur: dict[tuple[int, int], dict] = {}
    for ti, (pi, k, var) in enumerate(meta):
        if var != "full":
            cur.setdefault((pi, k), {})[var] = probs[ti]
    for (pi, k), d in cur.items():
        pf = full[pi]
        r = rows[k]
        r["idx"].append(pi)
        r["comp"].append(pf - d["rm_model"])
        r["suff"].append(pf - d["only_model"])
        r["comp_rand"].append(pf - d["rm_random"])
        r["suff_rand"].append(pf - d["only_random"])
        spans = preds[pi].extras["evidence_budgets"].get(k) or preds[pi].extras["evidence_budgets"].get(str(k)) or []
        nw = sum(len(s.text.split()) for s in spans)
        r["len_words"].append(nw)
        r["len_frac"].append(nw / max(len(preds[pi].span.text.split()), 1))
    return {"rows": {k: {a: np.asarray(b) for a, b in v.items()} for k, v in rows.items()}, "p_full": full}


def summarise(res: dict, budgets: Sequence[int] = BUDGETS) -> dict:
    out = {"budgets": {}, "n": len(res["p_full"])}
    for k in budgets:
        r = res["rows"][k]
        if len(r["idx"]) == 0:
            continue
        out["budgets"][k] = {
            "comp": float(r["comp"].mean()), "suff": float(r["suff"].mean()),
            "comp_random": float(r["comp_rand"].mean()), "suff_random": float(r["suff_rand"].mean()),
            "n": int(len(r["idx"])), "len_words_mean": float(r["len_words"].mean()),
        }
    ks = list(out["budgets"])
    out["aopc_comp"] = float(np.mean([out["budgets"][k]["comp"] for k in ks])) if ks else float("nan")
    out["aopc_suff"] = float(np.mean([out["budgets"][k]["suff"] for k in ks])) if ks else float("nan")
    out["aopc_comp_random"] = float(np.mean([out["budgets"][k]["comp_random"] for k in ks])) if ks else float("nan")
    out["aopc_suff_random"] = float(np.mean([out["budgets"][k]["suff_random"] for k in ks])) if ks else float("nan")
    return out


def per_item_aopc(res: dict, n_preds: int, budgets: Sequence[int] = BUDGETS) -> tuple[np.ndarray, np.ndarray]:
    """Per-prediction AOPC of comp and suff (NaN if a prediction has no rationale) - used to
    correlate with the human faithfulness ratings."""
    comp = np.full(n_preds, np.nan)
    suff = np.full(n_preds, np.nan)
    acc_c: dict[int, list] = {}
    acc_s: dict[int, list] = {}
    for k in budgets:
        r = res["rows"][k]
        for i, c, s in zip(r["idx"], r["comp"], r["suff"]):
            acc_c.setdefault(int(i), []).append(c)
            acc_s.setdefault(int(i), []).append(s)
    for i in acc_c:
        comp[i], suff[i] = np.mean(acc_c[i]), np.mean(acc_s[i])
    return comp, suff


def length_stats(preds: Sequence[Prediction]) -> dict:
    """Evidence-length distribution of the adaptive (default) rationale."""
    w = np.array([sum(len(e.text.split()) for e in p.evidence) for p in preds if p.evidence], dtype=float)
    f = np.array([sum(len(e.text.split()) for e in p.evidence) / max(len(p.span.text.split()), 1) for p in preds if p.evidence], dtype=float)
    q = lambda a: [float(x) for x in np.quantile(a, [0.1, 0.5, 0.9])] if len(a) else [float("nan")] * 3
    return {"n": int(len(w)), "words_mean": float(w.mean()) if len(w) else float("nan"), "words_q10_50_90": q(w),
            "frac_of_unit_mean": float(f.mean()) if len(f) else float("nan"), "frac_q10_50_90": q(f)}
