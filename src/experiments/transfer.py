"""Cross-dataset transfer (the plan's stretch item), TF-IDF version: how narrow are these models?

Train on one corpus's liability / termination category, evaluate ZERO-SHOT on the corresponding label of the
other corpus - both directions - and compare with the in-domain result of the same model family.

  Unfair-ToS "Limitation of liability"  <->  CUAD "Cap On Liability" + "Uncapped Liability"
  Unfair-ToS "Unilateral termination"   <->  CUAD "Termination For Convenience"

B2B contract drafting and consumer ToS differ a lot, so a large drop is expected - and informative.
AUPRC depends on prevalence, so we also report the lift over a random scorer (= prevalence).
"""
from __future__ import annotations

import numpy as np
from sklearn.metrics import average_precision_score

from src.data.cuad_units import build_table
from src.data.labels import CUAD_CLAUSE_CATEGORIES, UTOS_LABELS
from src.data.sampling import sample_negatives
from src.experiments.common import utos, write_table
from src.models.tfidf import TfidfSystem

PAIRS = [
    ("Limitation of liability", ["Cap On Liability", "Uncapped Liability"]),
    ("Unilateral termination", ["Termination For Convenience"]),
]


def _ap(y, s):
    return float(average_precision_score(y, s)) if y.sum() else float("nan")


def _fit_single(texts, y, dev_texts, y_dev, mask=None) -> TfidfSystem:
    m = TfidfSystem(["target"], seed=42)
    m.fit(texts, y.reshape(-1, 1).astype(int), dev_texts, y_dev.reshape(-1, 1).astype(int),
          train_mask=None if mask is None else mask.reshape(-1, 1), variants=("lr",), c_grid=(0.1, 1, 10), verbose=False)
    return m


def main() -> dict:
    d = utos()
    table = build_table()
    tr_t, _, tr_doc, Ytr = table.flat("train")
    dv_t, _, _, Ydv = table.flat("dev")
    te_t, _, _, Yte = table.flat("test")
    cidx = {c: CUAD_CLAUSE_CATEGORIES.index(c) for c in CUAD_CLAUSE_CATEGORIES}
    rows = []
    for ulab, ccats in PAIRS:
        uj = UTOS_LABELS.index(ulab)
        cy = lambda Y: np.any(np.stack([Y[:, cidx[c]] for c in ccats], 1), axis=1)
        y_ctr, y_cdv, y_cte = cy(Ytr), cy(Ydv), cy(Yte)
        y_utr, y_udv, y_ute = d["train"]["Y"][:, uj], d["dev"]["Y"][:, uj], d["test"]["Y"][:, uj]

        # in-domain references
        keep = sample_negatives(tr_doc, y_ctr, 10, seed=42, category=ulab)
        m_c = _fit_single([t for t, k in zip(tr_t, keep) if k], y_ctr[keep], dv_t, y_cdv)
        m_u = _fit_single(d["train"]["texts"], y_utr, d["dev"]["texts"], y_udv)
        in_c = _ap(y_cte, m_c.score([type("S", (), {"text": t}) for t in te_t])[:, 0])
        in_u = _ap(y_ute, m_u.score([type("S", (), {"text": t}) for t in d["test"]["texts"]])[:, 0])
        # zero-shot transfer
        c2u = _ap(y_ute, m_c.score([type("S", (), {"text": t}) for t in d["test"]["texts"]])[:, 0])
        u2c = _ap(y_cte, m_u.score([type("S", (), {"text": t}) for t in te_t])[:, 0])
        prev_u, prev_c = float(y_ute.mean()), float(y_cte.mean())
        rows.append({"unfair_label": ulab, "cuad_categories": ccats,
                     "cuad_to_utos": {"transfer_auprc": c2u, "in_domain_auprc": in_u, "prevalence": prev_u, "lift_transfer": c2u / prev_u, "lift_in_domain": in_u / prev_u},
                     "utos_to_cuad": {"transfer_auprc": u2c, "in_domain_auprc": in_c, "prevalence": prev_c, "lift_transfer": u2c / prev_c, "lift_in_domain": in_c / prev_c}})
        print(f"{ulab:<26} CUAD->UToS AUPRC {c2u:.3f} (in-domain {in_u:.3f}, prev {prev_u:.3f}) | UToS->CUAD {u2c:.3f} (in-domain {in_c:.3f}, prev {prev_c:.3f})")
    out = {"system": "tfidf", "pairs": rows,
           "note": "zero-shot, TF-IDF + logistic regression; unit-level AUPRC; lift = AUPRC / prevalence (random scorer = 1)."}
    write_table("transfer_tfidf", out)
    return out


if __name__ == "__main__":
    main()
