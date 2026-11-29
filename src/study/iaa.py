"""Inter-annotator agreement: Krippendorff's alpha (nominal / ordinal / interval), Cohen's kappa,
and bootstrap CIs. Implemented from the coincidence-matrix definition and validated against the
worked example in Krippendorff (2011), "Computing Krippendorff's Alpha-Reliability"
(see tests/test_iaa.py). Missing ratings are None / NaN.
"""
from __future__ import annotations

from collections import Counter, defaultdict
from typing import Hashable, Sequence

import numpy as np


def _clean(units: Sequence[Sequence]) -> list[list]:
    out = []
    for u in units:
        vals = [v for v in u if v is not None and not (isinstance(v, float) and np.isnan(v))]
        if len(vals) >= 2:  # only pairable units contribute
            out.append(vals)
    return out


def _delta2(level: str, c, k, n_c: dict) -> float:
    if c == k:
        return 0.0
    if level == "nominal":
        return 1.0
    if level == "interval":
        return float((c - k) ** 2)
    if level == "ratio":
        return float(((c - k) / (c + k)) ** 2)
    if level == "ordinal":
        lo, hi = (c, k) if c < k else (k, c)
        between = sum(cnt for g, cnt in n_c.items() if lo <= g <= hi)
        return float((between - (n_c[c] + n_c[k]) / 2.0) ** 2)
    raise ValueError(level)


def krippendorff_alpha(units: Sequence[Sequence], level: str = "nominal") -> float:
    """units: one row per item, one entry per annotator (None = missing)."""
    data = _clean(units)
    if not data:
        return float("nan")
    o: dict[tuple, float] = defaultdict(float)
    for vals in data:
        m = len(vals)
        for i in range(m):
            for j in range(m):
                if i != j:
                    o[(vals[i], vals[j])] += 1.0 / (m - 1)
    n_c: dict = defaultdict(float)
    for (c, _), v in o.items():
        n_c[c] += v
    n = sum(n_c.values())
    cats = sorted(n_c)
    if len(cats) < 2:
        return 1.0  # no variation at all: perfect (degenerate) agreement
    d_o = sum(v * _delta2(level, c, k, n_c) for (c, k), v in o.items())
    d_e = sum(n_c[c] * n_c[k] * _delta2(level, c, k, n_c) for c in cats for k in cats)
    return float(1.0 - (n - 1) * d_o / d_e) if d_e > 0 else 1.0


def cohen_kappa(a: Sequence[Hashable], b: Sequence[Hashable]) -> float:
    pairs = [(x, y) for x, y in zip(a, b) if x is not None and y is not None]
    n = len(pairs)
    if n == 0:
        return float("nan")
    po = sum(x == y for x, y in pairs) / n
    ca, cb = Counter(x for x, _ in pairs), Counter(y for _, y in pairs)
    pe = sum(ca[c] * cb[c] for c in set(ca) | set(cb)) / (n * n)
    return float((po - pe) / (1 - pe)) if pe < 1 else 1.0


def percent_agreement(a: Sequence, b: Sequence) -> float:
    pairs = [(x, y) for x, y in zip(a, b) if x is not None and y is not None]
    return float(np.mean([x == y for x, y in pairs])) if pairs else float("nan")


def bootstrap_alpha(units: Sequence[Sequence], level: str, B: int = 1000, seed: int = 0) -> tuple[float, float]:
    data = _clean(units)
    if len(data) < 3:
        return float("nan"), float("nan")
    rng = np.random.default_rng(seed)
    vals = []
    for _ in range(B):
        idx = rng.integers(0, len(data), len(data))
        a = krippendorff_alpha([data[i] for i in idx], level)
        if not np.isnan(a):
            vals.append(a)
    return (float(np.quantile(vals, 0.025)), float(np.quantile(vals, 0.975))) if vals else (float("nan"), float("nan"))


def spearman_bootstrap(x: Sequence[float], y: Sequence[float], B: int = 2000, seed: int = 0) -> dict:
    """Spearman rho with a percentile bootstrap CI (the human-vs-automatic faithfulness analysis)."""
    from scipy.stats import spearmanr

    x, y = np.asarray(x, dtype=float), np.asarray(y, dtype=float)
    ok = ~(np.isnan(x) | np.isnan(y))
    x, y = x[ok], y[ok]
    if len(x) < 4:
        return {"rho": float("nan"), "ci": [float("nan")] * 2, "n": int(len(x)), "p": float("nan")}
    rho, p = spearmanr(x, y)
    rng = np.random.default_rng(seed)
    boots = []
    for _ in range(B):
        i = rng.integers(0, len(x), len(x))
        if np.ptp(x[i]) == 0 or np.ptp(y[i]) == 0:
            continue
        boots.append(spearmanr(x[i], y[i])[0])
    lo, hi = (np.quantile(boots, [0.025, 0.975]) if boots else (np.nan, np.nan))
    return {"rho": float(rho), "ci": [float(lo), float(hi)], "n": int(len(x)), "p": float(p)}
