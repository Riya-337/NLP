"""Recompute the reviewer presets (balanced / thorough / strict) from STORED DEV predictions - no retraining.

Needed when the operating-point definition changes (e.g. presets made nested). Touches only the
`operating` metadata of each model; weights, calibration and test predictions are untouched.
"""
from __future__ import annotations


import numpy as np

from src.data.cuad_units import build_table
from src.experiments.common import load_preds, save_preds, utos
from src.models.bert import BertSystem
from src.models.calibration import operating_points
from src.models.tfidf import TfidfSystem
from src.utils.paths import ARTIFACTS, RUNS


def _ops(Y, P, labels):
    return {l: operating_points(Y[:, j], P[:, j]) for j, l in enumerate(labels)}


def main() -> None:
    d = utos()
    Ydev = d["dev"]["Y"]
    # TF-IDF / Unfair-ToS
    p = ARTIFACTS / "tfidf_utos" / "model.joblib"
    if p.exists():
        m = TfidfSystem.load(p)
        m.operating = _ops(Ydev, load_preds("tfidf-utos")["P_dev"], m.labels)
        m.save(p)
        z = load_preds("tfidf-utos")
        save_preds("tfidf-utos", **{**z, "thr": np.stack([m.threshold_vector(x) for x in ("balanced", "thorough", "strict")])})
        print("refreshed tfidf-utos")
    # TF-IDF / CUAD
    p = ARTIFACTS / "tfidf_cuad.joblib"
    if p.exists():
        table = build_table()
        _, _, _, Y = table.flat("dev")
        m = TfidfSystem.load(p)
        z = load_preds("tfidf-cuad")
        m.operating = _ops(Y, z["P_dev"], m.labels)
        m.save(p)
        save_preds("tfidf-cuad", **{**z, "thr": np.stack([m.threshold_vector(x) for x in ("balanced", "thorough", "strict")])})
        print("refreshed tfidf-cuad")
    # BERT runs
    root = ARTIFACTS / "bert_utos"
    for r in sorted(root.glob("*")) if root.exists() else []:
        if (r / "dev_logits.npy").exists() and (r / "meta.json").exists():
            s = BertSystem(r)
            s.set_operating(Ydev)
            rid = f"{r.name}-utos"
            if (RUNS / rid / "preds.npz").exists():
                z = load_preds(rid)
                save_preds(rid, **{**z, "thr": np.stack([s.threshold_vector(x) for x in ("balanced", "thorough", "strict")])})
            print("refreshed", r.name)
            del s


if __name__ == "__main__":
    main()
