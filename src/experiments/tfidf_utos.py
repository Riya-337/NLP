"""System A on Unfair-ToS: official split verbatim, per-label C sweep, per-label threshold
tuning on dev, LR vs SGD(modified_huber) chosen on dev. Saves model, predictions and results."""
from __future__ import annotations

import numpy as np

from src.data.labels import UTOS_LABELS
from src.eval.report import at_default_threshold, evaluate_probs, strip_boot
from src.experiments.common import save_preds, utos, write_table
from src.models.tfidf import TfidfSystem
from src.utils.manifest import RunManifest
from src.utils.paths import ARTIFACTS


def main() -> dict:
    d = utos()
    man = RunManifest("tfidf-utos", {"system": "tfidf", "dataset": "unfair_tos"}, seeds={"python": 42, "numpy": 42})
    sysm = TfidfSystem(UTOS_LABELS, seed=42)
    print("fitting TF-IDF on Unfair-ToS ...")
    sysm.fit(d["train"]["texts"], d["train"]["Y"], d["dev"]["texts"], d["dev"]["Y"])
    out = ARTIFACTS / "tfidf_utos"
    out.mkdir(parents=True, exist_ok=True)
    sysm.save(out / "model.joblib")

    res = {"system": "tfidf", "fit": sysm.fit_report}
    preds = {}
    for split in ("dev", "test"):
        S = sysm.decision(d[split]["texts"])
        P = sysm.proba_from_decision(S)
        preds[f"P_{split}"], preds[f"S_{split}"] = P, S
    thr = sysm.threshold_vector("balanced")
    res["test"] = {
        "tuned": evaluate_probs(preds["P_test"], d["test"]["Y"], thr, UTOS_LABELS, d["test"]["clusters"]),
        "at_0.5": at_default_threshold(preds["P_test"], d["test"]["Y"], UTOS_LABELS),
    }
    res["dev"] = {"tuned": strip_boot(evaluate_probs(preds["P_dev"], d["dev"]["Y"], thr, UTOS_LABELS, d["dev"]["clusters"], B=200))}
    res["operating"] = sysm.operating
    save_preds("tfidf-utos", **preds, thr=np.stack([sysm.threshold_vector(p) for p in ("balanced", "thorough", "strict")]))
    t = res["test"]["tuned"]
    print(f"TEST  macro-F1 {t['macro_f1']:.4f} {t['ci']['macro_f1']}  micro(8) {t['micro_f1_8']:.4f}  micro(+empty) {t['micro_f1_empty']:.4f}  AUPRC {t['macro_auprc']:.4f}  ECE {t['ece']:.4f}")
    print("      @0.5:", {k: round(v, 4) for k, v in res["test"]["at_0.5"].items()})
    for row in t["per_label"]:
        print(f"   {row['label']:<26} P {row['precision']:.3f} R {row['recall']:.3f} F1 {row['f1']:.3f}  AUPRC {row['auprc']:.3f}  n={row['support']}")
    res["test"]["tuned"] = strip_boot(t)
    write_table("utos_tfidf", res)
    man.metrics(macro_f1=t["macro_f1"], micro_f1_8=t["micro_f1_8"], micro_f1_empty=t["micro_f1_empty"])
    man.write()
    return res


if __name__ == "__main__":
    main()
