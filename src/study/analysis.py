"""Unblinded study results. Only called when the study is finished (or for a dry run).

Reports, per system: faithfulness rate with a bootstrap CI (the plan's grouped bar chart), the
TP / FP / rare-label breakdown (unfaithfulness concentrating in false positives is the
practically important result), usefulness, the fluent-but-unfaithful dissociation, the error
taxonomy, agreement figures, validator check and the Spearman correlation between human
faithfulness and the automatic comprehensiveness/sufficiency scores.
"""
from __future__ import annotations

from collections import Counter, defaultdict

import numpy as np

from src.study import iaa, store
from src.study.store import FAITH


def _boot_prop(x: np.ndarray, B: int = 2000, seed: int = 0) -> list[float]:
    if len(x) == 0:
        return [float("nan")] * 2
    rng = np.random.default_rng(seed)
    m = [x[rng.integers(0, len(x), len(x))].mean() for _ in range(B)]
    return [float(np.quantile(m, 0.025)), float(np.quantile(m, 0.975))]


def _summ(rows: list[dict]) -> dict:
    if not rows:
        return {"n": 0}
    f = np.array([r["faithfulness"] == "faithful" for r in rows], float)
    pf = np.array([r["faithfulness"] in ("faithful", "partial") for r in rows], float)
    u = np.array([r["usefulness"] for r in rows], float)
    fluent_wrong = np.array([(r["usefulness"] >= 4) and r["faithfulness"] != "faithful" for r in rows], float)
    return {
        "n": len(rows),
        "faithful": float(f.mean()), "faithful_ci": _boot_prop(f),
        "at_least_partial": float(pf.mean()), "at_least_partial_ci": _boot_prop(pf),
        "distribution": {k: int(sum(r["faithfulness"] == k for r in rows)) for k in FAITH},
        "usefulness_mean": float(u.mean()), "usefulness_ci": _boot_prop(u),
        "fluent_but_unfaithful": float(fluent_wrong.mean()), "fluent_but_unfaithful_ci": _boot_prop(fluent_wrong),
        "span_relevance_mean": float(np.mean([r["span_relevance"] for r in rows])),
    }


def results() -> dict:
    p = store.plan()
    if not p:
        return {"error": "no study sample"}
    key = store.key()
    fin = store.final_labels()
    rows = []
    for iid, lab in fin.items():
        k = key[iid]
        rows.append({**lab, "system": k["system"], "stratum": k["stratum"], "tp": k["tp"], "auto": k.get("auto") or {}, "label_name": k["label"], "auto_valid": k["auto_valid"],
                     "data": k.get("data", "cuad")})
    systems = sorted({r["system"] for r in rows})
    datas = sorted({r["data"] for r in rows})
    out: dict = {
        "n_items": len(rows),
        "sources": dict(Counter(r["source"] for r in rows)),
        "per_system": {s: _summ([r for r in rows if r["system"] == s]) for s in systems},
        # does the explanation hold up as well on Indian text as on the public benchmark? (small n: descriptive)
        "per_data": {d: _summ([r for r in rows if r["data"] == d]) for d in datas},
        "per_system_stratum": {s: {st: _summ([r for r in rows if r["system"] == s and r["stratum"] == st]) for st in ("tp", "fp", "rare")} for s in systems},
        "agreement": store.agreement(),
    }
    # error taxonomy
    tax = defaultdict(lambda: defaultdict(list))
    for r in rows:
        if r["faithfulness"] != "faithful":
            tax[r["error_category"]][r["system"]].append(r["first_unsupported_claim"])
    out["error_taxonomy"] = {c: {"counts": {s: len(v) for s, v in d.items()}, "examples": {s: v[:2] for s, v in d.items()}} for c, d in tax.items()}
    # validator check (axis 1 vs the automatic verdict)
    both = [(bool(r["span_validity"]), bool(r["auto_valid"])) for r in rows]
    out["validator_check"] = {"agreement": float(np.mean([a == b for a, b in both])) if both else None, "n": len(both)}
    # human vs automatic faithfulness
    score = {"faithful": 3, "partial": 2, "unsupported": 1, "contradictory": 0}
    for name in ("comp", "suff"):
        xs = [score[r["faithfulness"]] for r in rows if name in r["auto"]]
        ys = [(r["auto"][name] if name == "comp" else -r["auto"][name]) for r in rows if name in r["auto"]]
        out[f"spearman_human_vs_{name}"] = iaa.spearman_bootstrap(xs, ys) if len(xs) >= 4 else {"n": len(xs)}
    return out
