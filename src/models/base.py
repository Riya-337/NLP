"""Common surface of the three systems.

Every system exposes the same signature - predict(units) -> list[Prediction] - so every
evaluation script is written once. `score()` additionally returns the dense calibrated
probability matrix that AUPRC / ECE / bootstrap need, without materialising millions of
Prediction objects.
"""
from __future__ import annotations

from typing import Mapping, Protocol, Sequence, runtime_checkable

import numpy as np

from src.schema import Prediction, Span

PRESETS = ("balanced", "thorough", "strict")


@runtime_checkable
class System(Protocol):
    name: str
    labels: list[str]

    def predict(
        self,
        units: Sequence[Span],
        raw_docs: Mapping[str, str] | None = None,
        *,
        preset: str = "balanced",
        with_evidence: bool = True,
        run_id: str | None = None,
    ) -> list[Prediction]: ...

    def score(self, units: Sequence[Span]) -> np.ndarray: ...


def make_run_id(system: str, tag: str = "", seed: int | None = None) -> str:
    parts = [system] + ([tag] if tag else []) + ([f"s{seed}"] if seed is not None else [])
    return "-".join(parts)


def thresholds_for(operating: dict[str, dict[str, dict[str, float]]], labels: list[str], preset: str) -> np.ndarray:
    return np.array([operating[l][preset]["threshold"] for l in labels], dtype=float)
