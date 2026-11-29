"""Seed everything and make GPU work as deterministic as the hardware allows."""
from __future__ import annotations

import os
import random

# must be set before the first CUDA call for deterministic cuBLAS
os.environ.setdefault("CUBLAS_WORKSPACE_CONFIG", ":4096:8")


def seed_everything(seed: int) -> dict[str, int]:
    os.environ["PYTHONHASHSEED"] = str(seed)  # only affects subprocesses; recorded in the manifest
    random.seed(seed)
    import numpy as np

    np.random.seed(seed)
    seeds = {"python": seed, "numpy": seed, "PYTHONHASHSEED": seed}
    try:
        import torch

        torch.manual_seed(seed)
        torch.cuda.manual_seed_all(seed)
        torch.backends.cudnn.deterministic = True
        torch.backends.cudnn.benchmark = False
        torch.use_deterministic_algorithms(True, warn_only=True)
        seeds["torch"] = seed
    except ImportError:
        pass
    return seeds
