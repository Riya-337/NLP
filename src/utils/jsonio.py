"""Strict-JSON helpers: NaN/inf become null (browsers' JSON.parse rejects NaN), numpy types become Python."""
from __future__ import annotations

import math
from typing import Any


def clean(o: Any) -> Any:
    if isinstance(o, dict):
        return {str(k): clean(v) for k, v in o.items()}
    if isinstance(o, (list, tuple, set)):
        return [clean(v) for v in o]
    if hasattr(o, "tolist"):  # numpy arrays and scalars
        return clean(o.tolist())
    if isinstance(o, float):
        return o if math.isfinite(o) else None
    return o
