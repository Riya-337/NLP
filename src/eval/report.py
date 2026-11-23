"""Turn (probabilities, thresholds, gold) into a full result record with cluster-bootstrap CIs.

One function is used for every system on every split, so tables are comparable by construction.
"""
from __future__ import annotations

import numpy as np

from src.eval import detection as D
from src.eval import stats as S


def evaluate_probs(
    P: np.ndarray,
    Y: np.ndarray,
    thresholds: np.ndarray | float,
    labels: list[str],
    clusters: np.ndarray,
    *,
    B: int = 1000,
    seed: int = 0,
    bs: S.ClusterBootstrap | None = None,
) -> dict:
    Y = np.asarray(Y).astype(int)
    pred = D.binarise(P, thresholds)
    summ = D.detection_summary(Y, P, thresholds, labels)
    bs = bs or S.ClusterBootstrap(clusters, B=B, seed=seed)
    r = bs.prf(Y, pred)
    r9 = bs.prf_with_empty(Y, pred)
    aps = np.stack([bs.ap(Y[:, j], P[:, j]) if Y[:, j].sum() else np.full(bs.B, np.nan) for j in range(len(labels))], axis=1)
    macro_ap = np.nanmean(aps, axis=1)
    summ["ci"] = {
        "macro_f1": S.ci(r["macro"]),
        "micro_f1_8": S.ci(r["micro"]),
        "micro_f1_empty": S.ci(r9["micro"]),
        "macro_auprc": S.ci(macro_ap),
    }
    for j, row in enumerate(summ["per_label"]):
        row["f1_ci"] = S.ci(r["f1"][:, j])
        row["auprc_ci"] = S.ci(aps[:, j])
    rel = D.reliability(Y, P)
    summ["ece"] = rel["ece"]
    summ["reliability"] = rel["bins"]
    summ["_boot"] = {"macro": r["macro"], "micro": r["micro"], "macro_auprc": macro_ap, "f1": r["f1"], "ap": aps}
    return summ


def strip_boot(d: dict) -> dict:
    return {k: v for k, v in d.items() if k != "_boot"}


def at_default_threshold(P, Y, labels) -> dict:
    s = D.detection_summary(np.asarray(Y).astype(int), P, 0.5, labels)
    return {k: s[k] for k in ("macro_f1", "micro_f1_8", "micro_f1_empty", "macro_f1_empty")}
