"""Aligning CUAD gold spans to segmented units, and measuring the segmentation ceiling.

Rule (decided once, recorded here): a unit is POSITIVE for a category iff, for some gold span g,
    overlap(unit, g) >= 0.5 * len(g)        (the unit covers at least half the gold span), OR
    overlap(unit, g) >= 0.5 * len(unit)     (the unit lies mostly inside the gold span)
The second clause matters: a multi-sentence gold span is covered by several units, none of
which individually covers half of it, yet each is unambiguously inside it.

The segmentation ceiling is the best any unit-level system could possibly do:
  recovery   - fraction of gold spans with >= 1 positive unit
  oracle IoU - char-level IoU between the gold span and the union of its positive units
"""
from __future__ import annotations

import bisect
from collections import defaultdict
from dataclasses import dataclass

import numpy as np

from src.data.segment import Unit
from src.schema import GoldSpan

MIN_GOLD_COVER = 0.5
MIN_UNIT_INSIDE = 0.5


@dataclass
class DocAlignment:
    positives: dict[str, set[int]]  # category -> unit idx
    recovered: list[tuple[str, bool, float]]  # (category, recovered?, oracle char-IoU)


def _candidate_units(units: list[Unit], starts: list[int], pmax_end: list[int], g_start: int, g_end: int):
    i = bisect.bisect_right(pmax_end, g_start)  # first unit whose running-max end exceeds g_start
    while i < len(units) and starts[i] < g_end:
        yield i
        i += 1


def align_doc(
    units: list[Unit],
    gold: list[GoldSpan],
    *,
    min_gold_cover: float = MIN_GOLD_COVER,
    min_unit_inside: float = MIN_UNIT_INSIDE,
) -> DocAlignment:
    starts = [u.start for u in units]
    pmax, m = [], -1
    for u in units:
        m = max(m, u.end)
        pmax.append(m)
    positives: dict[str, set[int]] = defaultdict(set)
    rec: list[tuple[str, bool, float]] = []
    for g in gold:
        gs, ge = g.span.start, g.span.end
        glen = max(ge - gs, 1)
        pos_here: list[int] = []
        for i in _candidate_units(units, starts, pmax, gs, ge):
            u = units[i]
            ov = min(u.end, ge) - max(u.start, gs)
            if ov <= 0:
                continue
            if ov >= min_gold_cover * glen or ov >= min_unit_inside * (u.end - u.start):
                pos_here.append(i)
        positives[g.label].update(pos_here)
        if pos_here:
            # union of positive units, intersected with the gold span
            ivs = sorted((units[i].start, units[i].end) for i in pos_here)
            union_len = inter = 0
            cs, ce = ivs[0]
            merged = []
            for s, e in ivs[1:]:
                if s <= ce:
                    ce = max(ce, e)
                else:
                    merged.append((cs, ce))
                    cs, ce = s, e
            merged.append((cs, ce))
            for s, e in merged:
                union_len += e - s
                inter += max(0, min(e, ge) - max(s, gs))
            iou = inter / (union_len + glen - inter)
            rec.append((g.label, True, iou))
        else:
            rec.append((g.label, False, 0.0))
    return DocAlignment(dict(positives), rec)


def ceiling_report(alignments: list[DocAlignment], categories: list[str]) -> dict:
    per: dict[str, list[tuple[bool, float]]] = defaultdict(list)
    for al in alignments:
        for cat, ok, iou in al.recovered:
            per[cat].append((ok, iou))
    rows = {}
    for cat in categories:
        v = per.get(cat, [])
        rows[cat] = {
            "n_gold": len(v),
            "recovery": float(np.mean([a for a, _ in v])) if v else float("nan"),
            "oracle_iou": float(np.mean([b for _, b in v])) if v else float("nan"),
        }
    allv = [x for c in categories for x in per.get(c, [])]
    return {
        "overall": {
            "n_gold": len(allv),
            "recovery": float(np.mean([a for a, _ in allv])) if allv else float("nan"),
            "oracle_iou": float(np.mean([b for _, b in allv])) if allv else float("nan"),
        },
        "per_category": rows,
    }
