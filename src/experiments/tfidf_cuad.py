"""System A on CUAD: a per-category binary classifier over segmented units, trained with fixed-ratio
negative sampling from the same documents as the positives. Expected to be weak - reported
honestly as evidence that span extraction needs contextual representations."""
from __future__ import annotations

import argparse
import time

import numpy as np

from src.data.cuad_units import build_table, ceilings
from src.data.labels import CUAD_RISK_SUBSET
from src.data.sampling import sample_negatives
from src.eval import detection as D
from src.eval.report import evaluate_probs, strip_boot
from src.experiments.common import save_preds, write_table
from src.models.tfidf import TfidfSystem
from src.utils.manifest import RunManifest
from src.utils.paths import ARTIFACTS, ensure_dirs


def main(neg_ratio: float | None = 10.0, tag: str = "") -> dict:
    ensure_dirs()
    t0 = time.time()
    man = RunManifest(f"tfidf-cuad{tag}", {"system": "tfidf", "dataset": "cuad", "neg_ratio": neg_ratio})
    table = build_table(write_interim=True)
    cats = table.categories
    ceil = ceilings(table)
    write_table("cuad_segmentation_ceiling", ceil)
    c50 = ceil["rule_50"]
    print(f"segmentation ceiling (50% rule): recovery {c50['all_33_categories']['recovery']:.3f}  oracle IoU {c50['all_33_categories']['oracle_iou']:.3f}  | risk-12 recovery {c50['risk_12_categories']['recovery']:.3f}")
    tr_t, tr_s, tr_doc, Ytr = table.flat("train")
    dv_t, dv_s, dv_doc, Ydv = table.flat("dev")
    te_t, te_s, te_doc, Yte = table.flat("test")
    print(f"units: train {len(tr_t)}  dev {len(dv_t)}  test {len(te_t)}   [{time.time()-t0:.0f}s]")

    # negative sampling per category (ratio is a hyper-parameter; negatives only from positive docs)
    mask = np.zeros_like(Ytr, dtype=bool)
    for j, c in enumerate(cats):
        mask[:, j] = sample_negatives(tr_doc, Ytr[:, j], neg_ratio, seed=42, category=c)
    print(f"training rows used: {int(mask.any(1).sum())} / {len(tr_t)}  (positives {int(Ytr.sum())})")

    sysm = TfidfSystem(cats, seed=42)
    sysm.fit(tr_t, Ytr.astype(int), dv_t, Ydv.astype(int), train_mask=mask, variants=("lr",), c_grid=(0.1, 1, 10, 100))
    sysm.save(ARTIFACTS / f"tfidf_cuad{tag}.joblib")
    print(f"fit done [{time.time()-t0:.0f}s]")

    S = sysm.decision(te_t)
    P = sysm.proba_from_decision(S)
    Sdv = sysm.decision(dv_t)
    Pdv = sysm.proba_from_decision(Sdv)
    thr = sysm.threshold_vector("balanced")

    # document-level bootstrap (real document ids here)
    clusters = np.unique(te_doc, return_inverse=True)[1]
    res = evaluate_probs(P, Yte.astype(int), thr, cats, clusters, B=300)

    # span-level AUPR in the CUAD spirit (units as candidate spans; strict word-Jaccard >= .5)
    span_rows = {}
    for j, c in enumerate(cats):
        gold = {}
        for did, doc in table.docs.items():
            if doc.split == "test":
                gold[did] = [(g.span.start, g.span.end, g.span.text) for g in doc.gold if g.label == c]
        top = np.argsort(-P[:, j])[:4000]
        cands = [D.Cand(te_doc[i], te_s[i].start, te_s[i].end, te_s[i].text, float(P[i, j])) for i in top]
        pr, rc, _, ng = D.span_pr_curve(cands, gold)
        span_rows[c] = {"aupr_span": D.aupr(pr, rc) if ng else float("nan"), "p_at_80r": D.precision_at_recall(pr, rc, .8) if ng else float("nan"), "n_gold": ng}
    sub = [span_rows[c] for c in CUAD_RISK_SUBSET if span_rows[c]["n_gold"]]
    out = {
        "system": "tfidf", "neg_ratio": neg_ratio, "fit": sysm.fit_report, "ceiling_rule50": c50["all_33_categories"],
        "unit_level": strip_boot(res), "span_level": span_rows,
        "span_level_risk12_mean_aupr": float(np.nanmean([r["aupr_span"] for r in sub])),
        "span_level_mean_aupr": float(np.nanmean([r["aupr_span"] for r in span_rows.values() if r["n_gold"]])),
        "operating": sysm.operating,
    }
    save_preds(f"tfidf-cuad{tag}", P_test=P, P_dev=Pdv, thr=np.stack([sysm.threshold_vector(p) for p in ("balanced", "thorough", "strict")]))
    write_table(f"cuad_tfidf{tag}", out)
    r12 = [r for r in res["per_label"] if r["label"] in CUAD_RISK_SUBSET]
    print(f"UNIT-LEVEL test: macro AUPRC {res['macro_auprc']:.4f} {res['ci']['macro_auprc']}  macro-F1 {res['macro_f1']:.4f}  | risk-12 mean AUPRC {np.nanmean([r['auprc'] for r in r12]):.4f}")
    print(f"SPAN-LEVEL (IoU>=.5, units as spans): mean AUPR all {out['span_level_mean_aupr']:.4f}  risk-12 {out['span_level_risk12_mean_aupr']:.4f}")
    for r in sorted(res["per_label"], key=lambda r: -r["support"])[:12]:
        print(f"   {r['label']:<34} F1 {r['f1']:.3f}  AUPRC {r['auprc']:.3f}  support(units)={r['support']}")
    man.metrics(unit_macro_auprc=res["macro_auprc"], span_mean_aupr=out["span_level_mean_aupr"])
    man.write()
    print(f"total {time.time()-t0:.0f}s")
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--neg-ratio", type=float, default=10.0)
    ap.add_argument("--tag", default="")
    a = ap.parse_args()
    main(a.neg_ratio, a.tag)
