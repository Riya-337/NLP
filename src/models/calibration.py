"""Calibration + operating-point utilities shared by every system.

  PlattCalibrator   per-label sigmoid(a*s + b) fitted on DEV decision scores. Monotone, so it
                    changes neither AUPRC nor the ranking - only what "0.9" means.
  threshold tuning  best-F1 threshold (the plan's per-label tuning), a recall-targeted one
                    (the CUAD "precision @ 80% recall" operating point) and a precision-targeted
                    one. Together they become the UI's three reviewer presets.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy.special import expit
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import precision_recall_curve


@dataclass
class PlattCalibrator:
    a: float = 1.0
    b: float = 0.0
    fitted: bool = False

    def fit(self, scores: np.ndarray, y: np.ndarray) -> "PlattCalibrator":
        y = np.asarray(y).astype(int)
        if y.sum() < 3 or (1 - y).sum() < 3:
            return self  # identity: too little signal to fit two parameters honestly
        lr = LogisticRegression(C=10.0, solver="lbfgs", max_iter=500)
        lr.fit(np.asarray(scores, dtype=float).reshape(-1, 1), y)
        self.a, self.b, self.fitted = float(lr.coef_[0, 0]), float(lr.intercept_[0]), True
        return self

    def __call__(self, scores: np.ndarray) -> np.ndarray:
        return expit(self.a * np.asarray(scores, dtype=float) + self.b)


def best_f1_threshold(y: np.ndarray, p: np.ndarray) -> tuple[float, float]:
    """-> (threshold, f1). Threshold is placed between adjacent scores for stability."""
    y = np.asarray(y).astype(int)
    if y.sum() == 0:
        return 1.0 + 1e-9, 0.0
    prec, rec, thr = precision_recall_curve(y, p)
    f1 = 2 * prec * rec / np.clip(prec + rec, 1e-12, None)
    f1 = f1[:-1]  # last point has no threshold
    if len(f1) == 0:
        return 0.5, 0.0
    i = int(np.argmax(f1))
    t = float(thr[i])
    below = p[p < t]
    if len(below):  # midpoint to the next lower score -> less brittle on unseen data
        t = float((t + below.max()) / 2)
    return t, float(f1[i])


def recall_target_threshold(y: np.ndarray, p: np.ndarray, target: float = 0.8) -> tuple[float, float, float]:
    """Highest threshold whose recall >= target -> (threshold, precision, recall)."""
    y = np.asarray(y).astype(int)
    if y.sum() == 0:
        return 1.0 + 1e-9, 0.0, 0.0
    prec, rec, thr = precision_recall_curve(y, p)
    ok = np.where(rec[:-1] >= target)[0]
    if len(ok) == 0:
        i = 0
    else:
        i = int(ok[-1])
    return float(thr[i]), float(prec[i]), float(rec[i])


def precision_target_threshold(y: np.ndarray, p: np.ndarray, target: float = 0.8) -> tuple[float, float, float]:
    """Lowest threshold whose precision >= target -> (threshold, precision, recall)."""
    y = np.asarray(y).astype(int)
    if y.sum() == 0:
        return 1.0 + 1e-9, 0.0, 0.0
    prec, rec, thr = precision_recall_curve(y, p)
    ok = np.where(prec[:-1] >= target)[0]
    if len(ok) == 0:
        i = int(np.argmax(prec[:-1]))
    else:
        i = int(ok[0])
    return float(thr[i]), float(prec[i]), float(rec[i])


def _pr_at(y: np.ndarray, p: np.ndarray, t: float) -> dict[str, float]:
    pred = p >= t
    yy = np.asarray(y).astype(bool)
    tp = int((pred & yy).sum())
    return {
        "threshold": float(t),
        "precision": tp / max(int(pred.sum()), 1),
        "recall": tp / max(int(yy.sum()), 1),
        "n_flagged": int(pred.sum()),
        "n_pos": int(yy.sum()),  # dev positives behind these numbers: tiny => treat as indicative only
    }


def operating_points(y: np.ndarray, p: np.ndarray) -> dict[str, dict[str, float]]:
    """The three reviewer presets for one label, with their DEV precision/recall.

    Presets are NESTED by construction (thorough threshold <= balanced <= strict) so the UI's
    "Thorough" always flags a superset of "Balanced", which flags a superset of "Strict"."""
    y, p = np.asarray(y), np.asarray(p)
    t_bal, _ = best_f1_threshold(y, p)
    t_thr = min(recall_target_threshold(y, p, 0.8)[0], t_bal)  # recall-oriented: never above the F1 point
    t_str = max(precision_target_threshold(y, p, 0.8)[0], t_bal)  # precision-oriented: never below it
    return {"balanced": _pr_at(y, p, t_bal), "thorough": _pr_at(y, p, t_thr), "strict": _pr_at(y, p, t_str)}
