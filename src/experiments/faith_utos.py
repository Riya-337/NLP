"""Evaluation 2 (automatic part) on Unfair-ToS test: for each system's FLAGGED predictions

  * comprehensiveness / sufficiency at matched budgets k in {10,20,30,50}% (+ AOPC) with a
    random-rationale control and document-cluster bootstrap CIs
  * evidence-length distributions
  * explanation pre-screens: numeral / entity / negation / banned-phrase / length / reading level
  * the explanation-context ablation: generator sees only the span vs the whole sentence

  python -m src.experiments.faith_utos [--bert-dir artifacts/bert_utos/<run>]

Compared on each system's own flagged predictions AND on the true-positive subset (the fairer
comparison, since systems flag different sets of sentences).
"""
from __future__ import annotations

import argparse
from collections import Counter
from pathlib import Path

import numpy as np

from src.data.labels import UTOS_LABELS
from src.eval import faithfulness as F
from src.eval.stats import ClusterBootstrap, ci
from src.evidence.select import BUDGETS
from src.experiments.common import read_table, utos, write_table
from src.explain.generate import explain_prediction
from src.models.bert import BertSystem
from src.models.tfidf import TfidfSystem
from src.utils.paths import ARTIFACTS

SYS_KEYS = ("comp", "suff", "comp_rand", "suff_rand")


def curves(res: dict, preds, gold, clusters_of_pred, B: int = 500, tp_only: bool = False) -> dict:
    out = {"budgets": {}, "n_preds": len(preds)}
    keep_all = [(p.span.doc_id, p.label) in gold for p in preds] if tp_only else [True] * len(preds)
    for k in BUDGETS:
        r = res["rows"][k]
        sel = np.array([i for i in r["idx"] if keep_all[int(i)]], dtype=int)
        if len(sel) == 0:
            continue
        mask = np.array([keep_all[int(i)] for i in r["idx"]], dtype=bool)
        cl = np.array([clusters_of_pred[int(i)] for i in r["idx"]])[mask]
        bs = ClusterBootstrap(cl, B=B, seed=k)
        row = {"n": int(mask.sum()), "len_words_mean": float(r["len_words"][mask].mean())}
        for key in SYS_KEYS:
            v = r[key][mask]
            row[key] = float(v.mean())
            row[f"{key}_ci"] = list(ci(bs.mean_of_items(v)))
        out["budgets"][k] = row
    ks = list(out["budgets"])
    for key in SYS_KEYS:
        out[f"aopc_{key}"] = float(np.mean([out["budgets"][k][key] for k in ks])) if ks else float("nan")
    return out


def prescreen_stats(preds, mode: str) -> dict:
    n = max(len(preds), 1)
    viol = Counter()
    grades, unsupported, vs_disp = [], 0, Counter()
    for p in preds:
        _, ex = explain_prediction(p, mode=mode)
        r = ex.report
        for k in ("numeral", "entity", "negation", "banned", "length", "reading_level"):
            viol[k] += (not getattr(r, k))
        grades.append(r.grade)
        unsupported += (not ex.supported)
        if mode == "unit":
            d = r.details.get("vs_displayed", {})
            for k in ("numeral", "entity", "negation"):
                vs_disp[k] += (not d.get(k, True))
    out = {"n": len(preds), "violation_rate": {k: viol[k] / n for k in ("numeral", "entity", "negation", "banned", "length", "reading_level")},
           "any_violation": None, "hedged_rate": unsupported / n,
           "grade_mean": float(np.mean(grades)) if grades else float("nan"), "grade_q": [float(x) for x in np.quantile(grades, [0.1, 0.5, 0.9])] if grades else []}
    if mode == "unit":
        out["unsupported_by_displayed_span"] = {k: vs_disp[k] / n for k in ("numeral", "entity", "negation")}
    return out


def main(bert_dir: Path | None = None) -> dict:
    from src.utils.proc import lower_priority

    lower_priority()
    d = utos()
    ex = d["test"]["ex"]
    units = [e.span for e in ex]
    raw = {e.doc_id: e.text for e in ex}
    gold = {(e.doc_id, UTOS_LABELS[l]) for e in ex for l in e.labels}
    cl = {e.doc_id: e.cluster for e in ex}
    tfidf = TfidfSystem.load(ARTIFACTS / "tfidf_utos" / "model.joblib")
    sweep = read_table("utos_bert_sweep")
    if bert_dir is None:
        sel = (sweep or {}).get("selected")
        bert_dir = ARTIFACTS / "bert_utos" / (f"legalbert-{sel['loss']}-lr{sel['lr']:g}-s42" if sel else "legalbert-bce_pw-lr2e-05-s42")
    bert = BertSystem(bert_dir, name="legalbert")
    systems = {
        "tfidf": (tfidf, lambda: tfidf.predict(units, raw, preset="balanced")),
        "legalbert-ig": (bert, lambda: bert.predict(units, raw, preset="balanced", method="ig")),
        "legalbert-rollout": (bert, lambda: bert.predict(units, raw, preset="balanced", method="rollout")),
    }
    res_all, preds_by = {}, {}
    for name, (sysm, fn) in systems.items():
        print(f"== {name}: predicting + rationales ...", flush=True)
        preds = fn()
        preds_by[name] = preds
        res = F.comp_suff(sysm.proba, UTOS_LABELS, preds, seed=0)
        cp = [cl[p.span.doc_id] for p in preds]
        n_tp = sum((p.span.doc_id, p.label) in gold for p in preds)
        res_all[name] = {
            "n_flagged": len(preds), "n_true_positive": n_tp, "precision_at_balanced": n_tp / max(len(preds), 1),
            "all_flagged": curves(res, preds, gold, cp), "true_positives": curves(res, preds, gold, cp, tp_only=True),
            "evidence_length": F.length_stats(preds),
            "explanations_span_mode": prescreen_stats(preds, "span"),
            "explanations_unit_mode": prescreen_stats(preds, "unit"),
        }
        a = res_all[name]["true_positives"]
        print(f"   TP n={n_tp}  AOPC comp {a['aopc_comp']:.3f} (random {a['aopc_comp_rand']:.3f})  suff {a['aopc_suff']:.3f} (random {a['aopc_suff_rand']:.3f})", flush=True)
    out = {"split": "test", "bert_dir": bert_dir.name, "budgets": list(BUDGETS), "systems": res_all,
           "caveat": "comp/suff are optimisable proxies (Hsia et al. 2024); read them with the human study."}
    write_table("utos_faithfulness", out)
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--bert-dir", type=Path, default=None)
    main(ap.parse_args().bert_dir)
