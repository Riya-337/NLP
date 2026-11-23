"""Evidence quality against CUAD gold spans: PLAUSIBILITY (is it the span a lawyer would cite?).

Token-level IoU between the predicted evidence (union, if multi-span) and the union of gold spans
for that category that overlap the predicted unit; reported as mean IoU, exact match, and the
fraction at IoU >= 0.5. Always read against the segmentation ceiling (oracle IoU of the unit
union, ~0.92 on CUAD): a unit-level system cannot exceed it.
"""
from __future__ import annotations

import bisect
import re
from typing import Sequence

import numpy as np

_TOK = re.compile(r"\S+")


class TokenIndex:
    """Whitespace tokens of one document with O(log n) span -> token-range lookup."""

    def __init__(self, text: str):
        self.starts, self.ends = [], []
        for m in _TOK.finditer(text):
            self.starts.append(m.start())
            self.ends.append(m.end())

    def tokens(self, a: int, b: int) -> range:
        """Tokens that overlap [a, b)."""
        lo = bisect.bisect_right(self.ends, a)
        hi = bisect.bisect_left(self.starts, b)
        return range(lo, max(lo, hi))


def token_set(idx: TokenIndex, spans: Sequence[tuple[int, int]]) -> set[int]:
    out: set[int] = set()
    for a, b in spans:
        out.update(idx.tokens(a, b))
    return out


def span_iou(idx: TokenIndex, pred: Sequence[tuple[int, int]], gold: Sequence[tuple[int, int]]) -> dict:
    P, G = token_set(idx, pred), token_set(idx, gold)
    if not P and not G:
        return {"iou": 1.0, "exact": True, "p": 1.0, "r": 1.0}
    inter = len(P & G)
    union = len(P | G)
    return {
        "iou": inter / union if union else 0.0,
        "exact": P == G,
        "p": inter / len(P) if P else 0.0,
        "r": inter / len(G) if G else 0.0,
    }


def summarise(rows: Sequence[dict]) -> dict:
    if not rows:
        return {"n": 0}
    iou = np.array([r["iou"] for r in rows])
    return {
        "n": len(rows),
        "mean_iou": float(iou.mean()),
        "frac_iou_ge_0.5": float((iou >= 0.5).mean()),
        "exact_match": float(np.mean([r["exact"] for r in rows])),
        "mean_token_precision": float(np.mean([r["p"] for r in rows])),
        "mean_token_recall": float(np.mean([r["r"] for r in rows])),
    }
