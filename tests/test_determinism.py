"""Test 6 (plan): the same config and seed produce byte-identical predictions."""
import shutil

import numpy as np
import pytest

torch = pytest.importorskip("torch")
from src.utils.paths import ARTIFACTS, RAW

pytestmark = pytest.mark.skipif(not (RAW / "unfair_tos" / "train.parquet").exists(), reason="data not downloaded")


def _tiny_run(tag: str, seed: int):
    from src.experiments.common import utos
    from src.models.bert import TrainCfg, train_utos

    d = utos()
    n = 192
    out = ARTIFACTS / "_determinism" / tag
    if out.exists():
        shutil.rmtree(out)
    cfg = TrainCfg(arch="legalbert_small", epochs=1, seed=seed, batch=16, accum=1)
    train_utos(cfg, d["train"]["texts"][:n], d["train"]["Y"][:n], d["dev"]["texts"][:64], d["dev"]["Y"][:64], out, log=lambda *_: None)
    return np.load(out / "dev_logits.npy")


def test_same_seed_is_byte_identical_and_different_seed_differs():
    a = _tiny_run("a", 5)
    b = _tiny_run("b", 5)
    c = _tiny_run("c", 6)
    assert a.tobytes() == b.tobytes(), "unseeded randomness somewhere in training"
    assert a.tobytes() != c.tobytes(), "seed has no effect"
    shutil.rmtree(ARTIFACTS / "_determinism", ignore_errors=True)
