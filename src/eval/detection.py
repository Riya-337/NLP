"""Detection metrics. Macro-F1 and per-label support lead every table.

Empty-class conventions (the plan's warning: published Unfair-ToS numbers differ because of this):
  * `micro_f1_8`      micro over the 8 unfairness types only (true negatives never count)
  * `micro_f1_empty`  micro with the 'no label' class as a 9th column ("LexGLUE-style", ~95)
  * `macro_f1`        macro over the 8 types (primary, discriminating)
  * `macro_f1_empty`  macro including the 'fair' class
Never compare numbers across conventions.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from sklearn.metrics import average_precision_score, f1_score, precision_recall_fscore_support


def binarise(P: np.ndarray, thresholds: np.ndarray | float) -> np.ndarray:
    return (np.asarray(P) >= np.asarray(thresholds)).astype(int)


def per_label_prf(Y: np.ndarray, pred: np.ndarray, labels: list[str]) -> list[dict]:
    p, r, f, s = precision_recall_fscore_support(Y, pred, average=None, zero_division=0)
    return [
        {"label": l, "precision": float(p[i]), "recall": float(r[i]), "f1": float(f[i]), "support": int(Y[:, i].sum())}
        for i, l in enumerate(labels)
    ]


def detection_summary(Y: np.ndarray, P: np.ndarray, thresholds, labels: list[str]) -> dict:
    Y, P = np.asarray(Y).astype(int), np.asarray(P)
    pred = binarise(P, thresholds)
    pl = per_label_prf(Y, pred, labels)
    Y9 = np.concatenate([Y, (Y.sum(1, keepdims=True) == 0).astype(int)], axis=1)
    P9 = np.concatenate([pred, (pred.sum(1, keepdims=True) == 0).astype(int)], axis=1)
    supported = [i for i in range(Y.shape[1]) if Y[:, i].sum() > 0]
    ap = [average_precision_score(Y[:, i], P[:, i]) if Y[:, i].sum() > 0 else float("nan") for i in range(Y.shape[1])]
    return {
        "macro_f1": float(np.mean([pl[i]["f1"] for i in supported])),
        "micro_f1_8": float(f1_score(Y, pred, average="micro", zero_division=0)),
        "micro_f1_empty": float(f1_score(Y9, P9, average="micro", zero_division=0)),
        "macro_f1_empty": float(f1_score(Y9, P9, average="macro", zero_division=0)),
        "macro_auprc": float(np.nanmean(ap)),
        "per_label": [{**d, "auprc": float(a)} for d, a in zip(pl, ap)],
        "n": int(len(Y)),
        "n_flagged": int(pred.sum()),
    }


# ---------------------------------------------------------------------------------------------
# calibration
# ---------------------------------------------------------------------------------------------
def reliability(y: np.ndarray, p: np.ndarray, bins: int = 10) -> dict:
    y, p = np.asarray(y).ravel().astype(float), np.asarray(p).ravel().astype(float)
    edges = np.linspace(0, 1, bins + 1)
    idx = np.clip(np.digitize(p, edges[1:-1]), 0, bins - 1)
    rows, ece = [], 0.0
    for b in range(bins):
        m = idx == b
        n = int(m.sum())
        if n == 0:
            rows.append({"bin": b, "lo": float(edges[b]), "hi": float(edges[b + 1]), "n": 0, "conf": None, "acc": None})
            continue
        conf, acc = float(p[m].mean()), float(y[m].mean())
        ece += n / len(p) * abs(conf - acc)
        rows.append({"bin": b, "lo": float(edges[b]), "hi": float(edges[b + 1]), "n": n, "conf": conf, "acc": acc})
    return {"ece": float(ece), "bins": rows, "n": int(len(p))}


def ece(y: np.ndarray, p: np.ndarray, bins: int = 15) -> float:
    return reliability(y, p, bins)["ece"]


# ---------------------------------------------------------------------------------------------
# CUAD span-level AUPR and Precision @ 80% Recall
# ---------------------------------------------------------------------------------------------
def token_jaccard(a: str, b: str) -> float:
    """Jaccard over word sets - the CUAD evaluation's notion of 'same span'."""
    import re

    ta = set(re.findall(r"\w+", a.lower()))
    tb = set(re.findall(r"\w+", b.lower()))
    if not ta and not tb:
        return 1.0
    return len(ta & tb) / max(len(ta | tb), 1)


@dataclass
class Cand:
    doc_id: str
    start: int
    end: int
    text: str
    score: float


def match_flags(cands: list[Cand], gold: dict[str, list[tuple[int, int, str]]], iou: float = 0.5):
    """Rank candidates by score; a candidate is a hit if it matches a not-yet-matched gold span of
    its document with word-Jaccard >= `iou`. -> (rank order, hit flag per rank)."""
    order = sorted(range(len(cands)), key=lambda i: -cands[i].score)
    matched = {d: [False] * len(g) for d, g in gold.items()}
    hits = []
    for i in order:
        c = cands[i]
        hit = False
        for gi, (gs, ge, gt) in enumerate(gold.get(c.doc_id, [])):
            if matched[c.doc_id][gi]:
                continue
            if token_jaccard(c.text, gt) >= iou:
                matched[c.doc_id][gi] = True
                hit = True
                break
        hits.append(hit)
    return order, hits


def span_pr_curve(cands: list[Cand], gold: dict[str, list[tuple[int, int, str]]], iou: float = 0.5, return_hits: bool = False):
    """Precision/recall over ranked candidate spans for ONE category.

    Candidates are ranked by score across all documents; a candidate is a TP if it matches a
    not-yet-matched gold span of its document with word-Jaccard >= `iou`, else a FP. Recall's
    denominator is the number of gold spans. (A span-level re-implementation in the spirit of the
    official CUAD AUPR; numbers are NOT byte-comparable with the published 42.6%.)
    """
    order, hits = match_flags(cands, gold, iou)
    n_gold = sum(len(g) for g in gold.values())
    tp = fp = 0
    prec, rec, thr = [], [], []
    for i, hit in zip(order, hits):
        tp += hit
        fp += not hit
        prec.append(tp / (tp + fp))
        rec.append(tp / max(n_gold, 1))
        thr.append(cands[i].score)
    out = (np.array(prec), np.array(rec), np.array(thr), n_gold)
    return (*out, order, hits) if return_hits else out


def aupr(prec: np.ndarray, rec: np.ndarray) -> float:
    if len(prec) == 0:
        return 0.0
    drec = np.diff(np.concatenate([[0.0], rec]))
    return float((drec * prec).sum())


def precision_at_recall(prec: np.ndarray, rec: np.ndarray, target: float = 0.8) -> float:
    ok = np.where(rec >= target)[0]
    return float(prec[ok].max()) if len(ok) else 0.0
