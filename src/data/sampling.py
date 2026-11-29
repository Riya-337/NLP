"""Negative sampling for CUAD. The ratio is a first-class hyperparameter.

Negatives are drawn from the SAME documents that contain positives for the category, otherwise
the model learns document style (which contract it is reading) instead of clause type.
"""
from __future__ import annotations

import zlib
from typing import Sequence

import numpy as np


def sample_negatives(
    doc_of: Sequence[str],
    positive: np.ndarray,  # bool, one per candidate
    ratio: float | None,  # negatives per positive; None = keep all
    seed: int,
    category: str = "",
) -> np.ndarray:
    """-> bool mask of items to KEEP (all positives + sampled negatives from positive docs)."""
    positive = np.asarray(positive, dtype=bool)
    keep = positive.copy()
    pos_docs = {d for d, p in zip(doc_of, positive) if p}
    pool = np.array([i for i, (d, p) in enumerate(zip(doc_of, positive)) if (not p) and d in pos_docs], dtype=int)
    n_pos = int(positive.sum())
    if ratio is None or len(pool) == 0 or n_pos == 0:
        keep[pool] = True
        return keep
    n_take = min(len(pool), int(round(ratio * n_pos)))
    rng = np.random.default_rng((seed * 1_000_003 + zlib.crc32(category.encode())) % (2**32))
    keep[rng.choice(pool, size=n_take, replace=False)] = True
    return keep
