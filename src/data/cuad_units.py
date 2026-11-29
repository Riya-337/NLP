"""CUAD -> unit table: segmentation + gold alignment + labels, per document.

The unit table is the bridge between character-span gold (CUAD) and unit-level systems
(TF-IDF, LLM). Alignment rule and segmentation ceiling: see data/align.py.
"""
from __future__ import annotations

import json
from dataclasses import dataclass

import numpy as np

from src.data.align import DocAlignment, align_doc, ceiling_report
from src.data.cuad import CuadDoc, load_cuad
from src.data.labels import CUAD_CLAUSE_CATEGORIES, CUAD_RISK_SUBSET
from src.data.segment import Unit, segment
from src.utils.paths import INTERIM


@dataclass
class CuadTable:
    docs: dict[str, CuadDoc]
    units: dict[str, list[Unit]]
    categories: list[str]
    Y: dict[str, np.ndarray]  # doc_id -> (n_units, C) bool
    alignments: dict[str, DocAlignment]

    def flat(self, split: str):
        """-> texts, spans, doc_of, Y (all units of all docs in `split`)."""
        texts, spans, doc_of, ys = [], [], [], []
        for did in sorted(self.docs):
            if self.docs[did].split != split:
                continue
            for u in self.units[did]:
                texts.append(u.text)
                spans.append(u.span)
                doc_of.append(did)
            ys.append(self.Y[did])
        return texts, spans, np.array(doc_of), (np.concatenate(ys) if ys else np.zeros((0, len(self.categories)), bool))


def build_table(categories: list[str] | None = None, *, min_gold_cover: float = 0.5, min_unit_inside: float = 0.5, write_interim: bool = False) -> CuadTable:
    cats = list(categories or CUAD_CLAUSE_CATEGORIES)
    docs = load_cuad()
    units, Y, als = {}, {}, {}
    for did, doc in docs.items():
        us = segment(did, doc.text)
        al = align_doc(us, doc.gold, min_gold_cover=min_gold_cover, min_unit_inside=min_unit_inside)
        m = np.zeros((len(us), len(cats)), dtype=bool)
        for j, c in enumerate(cats):
            for i in al.positives.get(c, ()):
                m[i, j] = True
        units[did], Y[did], als[did] = us, m, al
    if write_interim:
        INTERIM.mkdir(parents=True, exist_ok=True)
        with open(INTERIM / "cuad_units.jsonl", "w", encoding="utf-8") as f:
            for did in sorted(units):
                for u in units[did]:
                    f.write(json.dumps({"doc_id": did, "start": u.start, "end": u.end, "kind": u.kind, "block": list(u.block)}) + "\n")
    return CuadTable(docs, units, cats, Y, als)


def ceilings(table: CuadTable) -> dict:
    """Segmentation ceiling under the 50% rule and the looser 30% rule, overall and for the
    12-category risk subset (the plan's risk mitigation if recovery falls below 80%)."""
    out = {}
    for name, (gc, ui) in {"rule_50": (0.5, 0.5), "rule_30": (0.3, 0.3)}.items():
        als = [align_doc(table.units[d], table.docs[d].gold, min_gold_cover=gc, min_unit_inside=ui) for d in table.docs]
        out[name] = {
            "all_33_categories": ceiling_report(als, CUAD_CLAUSE_CATEGORIES)["overall"],
            "risk_12_categories": ceiling_report(als, CUAD_RISK_SUBSET)["overall"],
            "per_category": ceiling_report(als, CUAD_CLAUSE_CATEGORIES)["per_category"],
        }
    return out
