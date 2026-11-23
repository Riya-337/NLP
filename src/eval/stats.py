"""Statistics that make the comparison defensible.

* Cluster bootstrap - resamples whole DOCUMENTS (or, where a dataset has no document ids,
  contiguous sentence blocks), never individual examples: clauses within a document are
  correlated, so example-level resampling gives intervals that are too narrow.
* Paired bootstrap - every system is scored on the SAME resampled document sets, so
  "A beats B" is the fraction of resamples where A wins, not an eyeballed overlap of CIs.
* Holm-Bonferroni for per-label families; exact McNemar for single-label decisions.
"""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np
from scipy import stats as sps


class ClusterBootstrap:
    def __init__(self, clusters, B: int = 1000, seed: int = 0, chunk: int = 50):
        clusters = np.asarray(clusters)
        uniq, inv = np.unique(clusters, return_inverse=True)
        self.n_clusters, self.inv, self.B, self.chunk = len(uniq), inv, B, chunk
        rng = np.random.default_rng(seed)
        draws = rng.integers(0, self.n_clusters, size=(B, self.n_clusters))
        self.Wc = np.stack([np.bincount(d, minlength=self.n_clusters) for d in draws]).astype(np.int32)  # (B, nC)

    # ------------------------------------------------------------------ count based metrics
    def _cluster_counts(self, values: np.ndarray) -> np.ndarray:
        """values: (n, k) -> (nC, k) per-cluster sums."""
        out = np.zeros((self.n_clusters, values.shape[1]))
        np.add.at(out, self.inv, values)
        return out

    def prf(self, Y: np.ndarray, pred: np.ndarray) -> dict[str, np.ndarray]:
        """Resampled per-label F1 (B,L), macro-F1 (B,), micro-F1 (B,). Labels with no positives
        in a resample are excluded from that resample's macro average (instead of scoring 0)."""
        Y, pred = np.asarray(Y).astype(bool), np.asarray(pred).astype(bool)
        tp = self._cluster_counts((Y & pred).astype(float))
        fp = self._cluster_counts((~Y & pred).astype(float))
        fn = self._cluster_counts((Y & ~pred).astype(float))
        TP, FP, FN = self.Wc @ tp, self.Wc @ fp, self.Wc @ fn
        denom = 2 * TP + FP + FN
        f1 = np.divide(2 * TP, denom, out=np.zeros_like(denom), where=denom > 0)
        support = self.Wc @ self._cluster_counts(Y.astype(float))
        masked = np.where(support > 0, f1, np.nan)
        micro = 2 * TP.sum(1) / np.clip(2 * TP.sum(1) + FP.sum(1) + FN.sum(1), 1e-12, None)
        return {"f1": f1, "macro": np.nanmean(masked, axis=1), "micro": micro}

    def prf_with_empty(self, Y: np.ndarray, pred: np.ndarray) -> dict[str, np.ndarray]:
        """The same, with the 'no label' class added as an extra column (LexGLUE-style micro)."""
        Y, pred = np.asarray(Y).astype(bool), np.asarray(pred).astype(bool)
        Y2 = np.concatenate([Y, ~Y.any(1, keepdims=True)], axis=1)
        P2 = np.concatenate([pred, ~pred.any(1, keepdims=True)], axis=1)
        return self.prf(Y2, P2)

    # ------------------------------------------------------------------ AP (threshold free)
    def ap(self, y: np.ndarray, score: np.ndarray) -> np.ndarray:
        """Resampled average precision -> (B,). Weighted AP with tie grouping (== sklearn)."""
        y = np.asarray(y).astype(float)
        order = np.argsort(-np.asarray(score), kind="stable")
        s_sorted, y_sorted = np.asarray(score)[order], y[order]
        ends = np.r_[np.where(np.diff(s_sorted) != 0)[0], len(s_sorted) - 1]
        inv_sorted = self.inv[order]
        res = np.full(self.B, np.nan)
        for lo in range(0, self.B, self.chunk):
            Wi = self.Wc[lo : lo + self.chunk][:, inv_sorted].astype(np.float32)  # (b, n)
            tp = np.cumsum(Wi * y_sorted, axis=1)[:, ends]
            fp = np.cumsum(Wi * (1 - y_sorted), axis=1)[:, ends]
            tot = tp[:, -1:]
            prec = np.divide(tp, tp + fp, out=np.zeros_like(tp), where=(tp + fp) > 0)
            rec = np.divide(tp, tot, out=np.zeros_like(tp), where=tot > 0)
            drec = np.diff(np.concatenate([np.zeros((rec.shape[0], 1)), rec], axis=1), axis=1)
            ap = (drec * prec).sum(1)
            ap[tot[:, 0] == 0] = np.nan
            res[lo : lo + self.chunk] = ap
        return res

    def mean_of_items(self, v: np.ndarray) -> np.ndarray:
        """Resampled mean of a per-item quantity (IoU, correctness, ...) -> (B,). NaNs are skipped."""
        v = np.asarray(v, dtype=float)
        num = self.Wc @ self._cluster_counts(np.nan_to_num(v)[:, None])[:, 0]
        den = self.Wc @ self._cluster_counts((~np.isnan(v)).astype(float)[:, None])[:, 0]
        return np.divide(num, den, out=np.full(self.B, np.nan), where=den > 0)


# ----------------------------------------------------------------------------------------------
def ci(samples: np.ndarray, alpha: float = 0.05) -> tuple[float, float]:
    s = np.asarray(samples, dtype=float)
    s = s[~np.isnan(s)]
    if len(s) == 0:
        return float("nan"), float("nan")
    return float(np.quantile(s, alpha / 2)), float(np.quantile(s, 1 - alpha / 2))


@dataclass
class PairedResult:
    diff: float  # mean(a - b) over resamples
    ci: tuple[float, float]
    p_a_wins: float  # fraction of resamples where a > b
    p_value: float  # two-sided bootstrap p for "no difference"

    def to_dict(self) -> dict:
        return {"diff": self.diff, "ci": list(self.ci), "p_a_wins": self.p_a_wins, "p_value": self.p_value}


def paired(a: np.ndarray, b: np.ndarray) -> PairedResult:
    """Paired bootstrap on two metric vectors computed from the SAME resamples."""
    d = np.asarray(a, dtype=float) - np.asarray(b, dtype=float)
    d = d[~np.isnan(d)]
    wins = float((d > 0).mean() + 0.5 * (d == 0).mean())
    p = 2 * min((d <= 0).mean(), (d >= 0).mean())
    return PairedResult(float(d.mean()), ci(d), wins, float(min(1.0, max(p, 1.0 / (len(d) + 1)))))


def holm_bonferroni(pvals: dict[str, float], alpha: float = 0.05) -> dict[str, dict[str, float | bool]]:
    """Step-down Holm correction. -> {name: {p, p_adj, reject}}"""
    items = sorted(pvals.items(), key=lambda kv: kv[1])
    m = len(items)
    out, running = {}, 0.0
    for i, (k, p) in enumerate(items):
        adj = min(1.0, (m - i) * p)
        running = max(running, adj)
        out[k] = {"p": p, "p_adj": running, "reject": bool(running < alpha)}
    return out


def mcnemar_exact(correct_a: np.ndarray, correct_b: np.ndarray) -> dict[str, float]:
    a, b = np.asarray(correct_a).astype(bool), np.asarray(correct_b).astype(bool)
    n01, n10 = int((~a & b).sum()), int((a & ~b).sum())
    n = n01 + n10
    p = 1.0 if n == 0 else float(sps.binomtest(min(n01, n10), n, 0.5).pvalue)
    return {"a_only": n10, "b_only": n01, "p": p}


def mean_std(xs) -> tuple[float, float]:
    xs = np.asarray(xs, dtype=float)
    return float(np.nanmean(xs)), float(np.nanstd(xs, ddof=1)) if len(xs) > 1 else 0.0
