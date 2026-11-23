"""Shared helpers for experiment scripts."""
from __future__ import annotations

import json
from pathlib import Path

import numpy as np

from src.data.unfair_tos import label_matrix, load_unfair_tos
from src.models.base import PRESETS
from src.utils.jsonio import clean
from src.utils.paths import RUNS, TABLES, ensure_dirs


def utos():
    """-> (texts, Y, clusters) per split."""
    ensure_dirs()
    d = load_unfair_tos()
    out = {}
    for s, ex in d.items():
        out[s] = {
            "ex": ex,
            "texts": [e.text for e in ex],
            "Y": label_matrix(ex),
            "clusters": np.array([e.cluster for e in ex]),
        }
    return out


def save_preds(run_id: str, **arrays) -> Path:
    p = RUNS / run_id
    p.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(p / "preds.npz", **arrays)
    return p / "preds.npz"


def load_preds(run_id: str) -> dict:
    z = np.load(RUNS / run_id / "preds.npz", allow_pickle=True)
    return {k: z[k] for k in z.files}


def write_table(name: str, obj) -> Path:
    TABLES.mkdir(parents=True, exist_ok=True)
    p = TABLES / f"{name}.json"
    p.write_text(json.dumps(clean(obj), indent=1, default=str, allow_nan=False), encoding="utf-8")
    return p


def read_table(name: str):
    p = TABLES / f"{name}.json"
    return json.loads(p.read_text(encoding="utf-8")) if p.exists() else None


def threshold_dict(operating: dict, labels: list[str]) -> dict[str, list[float]]:
    return {pr: [operating[l][pr]["threshold"] for l in labels] for pr in PRESETS}
