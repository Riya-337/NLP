"""Filesystem layout. Heavy, regenerable material (venv, raw data, checkpoints, HF cache) can
live outside the repo (it sits in OneDrive); `data/raw` and `artifacts` are junctions to it.

`CRISK_HOME` overrides the location of the HF cache; everything else is repo-relative.
"""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]

DATA = ROOT / "data"
RAW = DATA / "raw"  # immutable after download
INTERIM = DATA / "interim"  # segmented units with offsets
PROCESSED = DATA / "processed"
SPLITS = DATA / "splits"  # committed JSON: doc_id -> split
ANNOTATIONS = Path(os.environ["CRISK_ANNOTATIONS"]) if os.environ.get("CRISK_ANNOTATIONS") else DATA / "annotations"  # override = sandbox for demos/tests
CONFIGS = ROOT / "configs"
REPORTS = ROOT / "reports"
FIGURES = REPORTS / "figures"
TABLES = REPORTS / "tables"
RUNS = REPORTS / "runs"
ARTIFACTS = ROOT / "artifacts"  # model checkpoints, caches (large)
LLM_CACHE = ARTIFACTS / "llm_cache"
FRONTEND_DIST = ROOT / "frontend" / "dist"


def _default_home() -> Path | None:
    env = os.environ.get("CRISK_HOME")
    if env:
        return Path(env)
    d = Path("D:/contract-risk")
    return d if d.exists() else None


HOME = _default_home()
if HOME is not None:
    # keep the multi-GB HF cache out of OneDrive
    os.environ.setdefault("HF_HOME", str(HOME / "hf_cache"))


def ensure_dirs() -> None:
    for p in (INTERIM, PROCESSED, SPLITS, ANNOTATIONS, FIGURES, TABLES, RUNS, ARTIFACTS, LLM_CACHE):
        p.mkdir(parents=True, exist_ok=True)
    RAW.mkdir(parents=True, exist_ok=True)
