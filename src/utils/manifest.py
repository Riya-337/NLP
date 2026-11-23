"""Run manifests: reports/runs/<run_id>/manifest.json - git SHA, config, library versions, model
version string, all four seeds, wall-clock and metrics. Enough to reproduce or audit a number."""
from __future__ import annotations

import json
import platform
import subprocess
import time
from importlib import metadata
from pathlib import Path

from src.utils.paths import ROOT, RUNS

_LIBS = ["torch", "transformers", "scikit-learn", "numpy", "scipy", "pandas", "rapidfuzz", "spacy", "textstat", "tokenizers"]


def git_sha() -> str:
    try:
        return subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, stderr=subprocess.DEVNULL, text=True).strip()
    except Exception:
        return "n/a (not a git repository)"


def lib_versions() -> dict[str, str]:
    out = {}
    for lib in _LIBS:
        try:
            out[lib] = metadata.version(lib)
        except metadata.PackageNotFoundError:
            out[lib] = "not installed"
    out["python"] = platform.python_version()
    return out


class RunManifest:
    def __init__(self, run_id: str, config: dict, seeds: dict | None = None, model_version: str | None = None):
        self.run_id = run_id
        self.dir = RUNS / run_id
        self.dir.mkdir(parents=True, exist_ok=True)
        self.t0 = time.time()
        self.data = {
            "run_id": run_id,
            "git_sha": git_sha(),
            "config": config,
            "libs": lib_versions(),
            "model_version": model_version,
            "seeds": seeds or {},
            "started": time.strftime("%Y-%m-%dT%H:%M:%S"),
            "metrics": {},
        }

    def update(self, **kw) -> None:
        self.data.update(kw)

    def metrics(self, **kw) -> None:
        self.data["metrics"].update(kw)

    def write(self) -> Path:
        self.data["wall_clock_s"] = round(time.time() - self.t0, 1)
        p = self.dir / "manifest.json"
        p.write_text(json.dumps(self.data, indent=1, default=str), encoding="utf-8")
        return p
