"""Splits are written to disk once (data/splits/*.json, committed) and *loaded* afterwards -
never regenerated at runtime, because a library upgrade silently changes shuffles.
Disjointness is asserted every time a split is loaded.
"""
from __future__ import annotations

import json
import random

from src.utils.paths import SPLITS

CUAD_DEV_SIZE = 60
CUAD_DEV_SEED = 13


def _assert_disjoint(parts: dict[str, list[str]]) -> None:
    seen: dict[str, str] = {}
    for name, ids in parts.items():
        for i in ids:
            assert i not in seen, f"doc {i!r} appears in both {seen[i]} and {name}"
            seen[i] = name


def cuad_splits(train_titles: list[str], test_titles: list[str]) -> dict[str, str]:
    """doc_id -> 'train' | 'dev' | 'test'. Official 408/102; dev = 60 train contracts (by contract)."""
    path = SPLITS / "cuad.json"
    if not path.exists():
        SPLITS.mkdir(parents=True, exist_ok=True)
        pool = sorted(train_titles)
        dev = sorted(random.Random(CUAD_DEV_SEED).sample(pool, CUAD_DEV_SIZE))
        dev_set = set(dev)
        parts = {"train": [t for t in pool if t not in dev_set], "dev": dev, "test": sorted(test_titles)}
        _assert_disjoint(parts)
        path.write_text(json.dumps({"seed": CUAD_DEV_SEED, **parts}, indent=1), encoding="utf-8")
    data = json.loads(path.read_text(encoding="utf-8"))
    parts = {k: data[k] for k in ("train", "dev", "test")}
    _assert_disjoint(parts)
    assert set(parts["train"]) | set(parts["dev"]) == set(train_titles), "CUAD train/dev drifted from the official split"
    assert set(parts["test"]) == set(test_titles), "CUAD test drifted from the official split"
    return {doc: split for split, ids in parts.items() for doc in ids}


def utos_splits(ids_by_split: dict[str, list[str]]) -> dict[str, list[str]]:
    """Unfair-ToS uses the official 5532/2275/1607 split verbatim; we only pin the id lists."""
    path = SPLITS / "unfair_tos.json"
    if not path.exists():
        SPLITS.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(ids_by_split), encoding="utf-8")
    data = json.loads(path.read_text(encoding="utf-8"))
    _assert_disjoint(data)
    assert data == ids_by_split, "Unfair-ToS raw files changed since the split was pinned"
    return data
