"""Unfair-ToS (LexGLUE) loader. Official split verbatim; each sentence is its own 'document'
so a unit's offsets are into that sentence. LexGLUE publishes no document ids, so bootstrap
clusters are contiguous blocks of sentences (an explicit, reported approximation of
document-level resampling - see eval/stats.py)."""
from __future__ import annotations

from dataclasses import dataclass

import numpy as np

from src.data import splits as splits_mod
from src.data.labels import UTOS_LABELS
from src.schema import Span
from src.utils.paths import RAW

CLUSTER_BLOCK = 25
SPLIT_FILES = {"train": "train.parquet", "dev": "validation.parquet", "test": "test.parquet"}


@dataclass(frozen=True)
class UtosExample:
    doc_id: str
    text: str
    labels: tuple[int, ...]
    split: str
    cluster: int

    @property
    def span(self) -> Span:
        return Span(self.doc_id, 0, len(self.text), self.text)

    def y(self) -> np.ndarray:
        v = np.zeros(len(UTOS_LABELS), dtype=np.int8)
        for i in self.labels:
            v[i] = 1
        return v


def load_unfair_tos() -> dict[str, list[UtosExample]]:
    import pandas as pd

    out: dict[str, list[UtosExample]] = {}
    for split, fn in SPLIT_FILES.items():
        df = pd.read_parquet(RAW / "unfair_tos" / fn)
        out[split] = [
            UtosExample(f"utos-{split}-{i:05d}", str(r.text), tuple(sorted(int(x) for x in r.labels)), split, i // CLUSTER_BLOCK)
            for i, r in enumerate(df.itertuples(index=False))
        ]
    splits_mod.utos_splits({s: [e.doc_id for e in ex] for s, ex in out.items()})
    return out


def label_matrix(examples: list[UtosExample]) -> np.ndarray:
    return np.stack([e.y() for e in examples]).astype(np.int8)


def raw_docs(examples: list[UtosExample]) -> dict[str, str]:
    return {e.doc_id: e.text for e in examples}
