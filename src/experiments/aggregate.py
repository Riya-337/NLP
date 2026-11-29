"""Aggregate every run into reports/tables/summary.json (what the Results page and the write-up read).

Statistics (plan): every trained model is reported over its seeds (mean +- std); CIs come from a
document-cluster bootstrap in which the metric of the SEED-AVERAGED system is recomputed on each
resample; "A beats B" is the fraction of those SAME resamples where A wins (paired), never an
eyeballed overlap; per-label claims are Holm-Bonferroni corrected.
"""
from __future__ import annotations

import glob
import json
import re
import time
from pathlib import Path

import numpy as np

from src.data.labels import UTOS_LABELS
from src.eval import detection as D
from src.eval import stats as S
from src.experiments.common import load_preds, read_table, utos, write_table
from src.utils.paths import RUNS, TABLES

B = 1000
PUBLISHED = [
    {"name": "TF-IDF + SVM (LexGLUE paper)", "micro": 95.4, "macro": 78.8, "convention": "micro incl. empty class"},
    {"name": "Legal-BERT (LexGLUE paper)", "micro": 96.0, "macro": 83.0, "convention": "micro incl. empty class"},
]
NAMES = {"tfidf": "TF-IDF + LR", "bert": "BERT-base", "legalbert": "Legal-BERT", "llm-C1": "LLM C1 zero-shot", "llm-C2": "LLM C2 few-shot", "llm-C3": "LLM C3 few-shot+verify"}


def _seed_runs(prefix_re: str) -> list[str]:
    return sorted(p.name for p in RUNS.glob("*") if re.fullmatch(prefix_re, p.name) and (p / "preds.npz").exists())


def _sys_runs(best: dict | None) -> dict[str, list[str]]:
    out: dict[str, list[str]] = {}
    if (RUNS / "tfidf-utos" / "preds.npz").exists():
        out["tfidf"] = ["tfidf-utos"]
    if best:
        for arch in ("legalbert", "bert"):
            rs = _seed_runs(rf"{arch}-{best['loss']}-lr{best['lr']:g}-s\d+-utos")
            if rs:
                out[arch] = rs
    for c in ("C1", "C2", "C3"):
        rs = [r for r in _seed_runs(rf"llm-{c}-r0-utos")]  # full-test run 0 only
        if rs:
            out[f"llm-{c}"] = rs
    return out


def utos_section() -> dict | None:
    sweep = read_table("utos_bert_sweep")
    best = (sweep or {}).get("selected")
    runs = _sys_runs(best)
    if not runs:
        return None
    d = utos()
    Y = d["test"]["Y"].astype(int)
    bs = S.ClusterBootstrap(d["test"]["clusters"], B=B, seed=0)
    L = len(UTOS_LABELS)
    sysd, boots = {}, {}
    for sid, rids in runs.items():
        per_seed, resamples = [], {"macro": [], "micro": [], "micro_empty": [], "f1": [], "macro_ap": []}
        Pmean = 0
        for rid in rids:
            z = load_preds(rid)
            P = z["P_test"]
            if "idx" in z and len(z["idx"]) != len(Y):
                continue
            if sid.startswith("llm"):
                thr = 1e-9
            else:
                thr = z["thr"][0]
            pred = D.binarise(P, thr)
            summ = D.detection_summary(Y, P, thr, UTOS_LABELS)
            per_seed.append({"run": rid, "macro_f1": summ["macro_f1"], "micro_f1_8": summ["micro_f1_8"], "micro_f1_empty": summ["micro_f1_empty"],
                             "macro_auprc": summ["macro_auprc"], "per_label": summ["per_label"],
                             "macro_f1_at_0.5": D.detection_summary(Y, P, 0.5, UTOS_LABELS)["macro_f1"] if not sid.startswith("llm") else None,
                             "ece": D.ece(Y, P)})
            r, r9 = bs.prf(Y, pred), bs.prf_with_empty(Y, pred)
            aps = np.stack([bs.ap(Y[:, j], P[:, j]) for j in range(L)], axis=1)
            resamples["macro"].append(r["macro"]); resamples["micro"].append(r["micro"]); resamples["micro_empty"].append(r9["micro"])
            resamples["f1"].append(r["f1"]); resamples["macro_ap"].append(np.nanmean(aps, axis=1))
            Pmean = Pmean + P / len(rids)
        if not per_seed:
            continue
        ms = lambda k: S.mean_std([s[k] for s in per_seed])
        boots[sid] = {k: np.mean(v, axis=0) for k, v in resamples.items()}  # seed-averaged, per resample
        row = {"name": NAMES.get(sid, sid), "n_seeds": len(per_seed), "seeds": [s["run"] for s in per_seed]}
        for k, bk in (("macro_f1", "macro"), ("micro_f1_8", "micro"), ("micro_f1_empty", "micro_empty"), ("macro_auprc", "macro_ap")):
            m, sd = ms(k)
            row[k] = {"mean": m, "std": sd, "ci": list(S.ci(boots[sid][bk]))}
        row["ece"] = {"mean": ms("ece")[0], "std": ms("ece")[1]}
        row["macro_f1_at_0.5"] = ms("macro_f1_at_0.5")[0] if per_seed[0]["macro_f1_at_0.5"] is not None else None
        row["per_label"] = {}
        for j, lab in enumerate(UTOS_LABELS):
            f1s = [s["per_label"][j]["f1"] for s in per_seed]
            row["per_label"][lab] = {"f1": float(np.mean(f1s)), "f1_std": float(np.std(f1s, ddof=1)) if len(f1s) > 1 else 0.0,
                                     "f1_ci": list(S.ci(boots[sid]["f1"][:, j])), "support": per_seed[0]["per_label"][j]["support"],
                                     "precision": float(np.mean([s["per_label"][j]["precision"] for s in per_seed])),
                                     "recall": float(np.mean([s["per_label"][j]["recall"] for s in per_seed])),
                                     "auprc": float(np.nanmean([s["per_label"][j]["auprc"] for s in per_seed]))}
        row["reliability"] = D.reliability(Y, Pmean)
        sysd[sid] = row
    paired, per_label_p = [], {}
    ids = list(sysd)
    for a in ids:
        for b in ids:
            if a >= b:
                continue
            for mk, bk in (("macro_f1", "macro"), ("macro_auprc", "macro_ap")):
                r = S.paired(boots[a][bk], boots[b][bk]).to_dict()
                paired.append({"a": a, "b": b, "metric": mk, **r})
    if "legalbert" in boots and "tfidf" in boots:
        ps = {lab: S.paired(boots["legalbert"]["f1"][:, j], boots["tfidf"]["f1"][:, j]) for j, lab in enumerate(UTOS_LABELS)}
        hb = S.holm_bonferroni({k: v.p_value for k, v in ps.items()})
        per_label_p = {k: {**ps[k].to_dict(), "p_adj": hb[k]["p_adj"], "reject": hb[k]["reject"]} for k in ps}
    tuning = {sid: {"tuned": r["macro_f1"]["mean"], "at_0.5": r["macro_f1_at_0.5"]} for sid, r in sysd.items() if r.get("macro_f1_at_0.5") is not None}
    return {
        "n_test": int(len(Y)), "labels": UTOS_LABELS, "support": {l: int(Y[:, j].sum()) for j, l in enumerate(UTOS_LABELS)},
        "systems": sysd, "paired": paired, "per_label_legalbert_vs_tfidf": per_label_p, "published": PUBLISHED, "sweep": sweep,
        "tuning_ablation": tuning, "bootstrap": {"B": B, "cluster": "contiguous blocks of 25 sentences (LexGLUE has no document ids)"},
        "conventions": "macro_f1 = mean over the 8 types; micro_f1_empty adds the 'no label' class as a 9th column (the LexGLUE convention behind the published ~95-96); micro_f1_8 counts only the 8 types. Never compare across conventions.",
    }


def cuad_section() -> dict | None:
    out: dict = {}
    c = read_table("cuad_segmentation_ceiling")
    if c:
        out["ceiling"] = {"rule_50": {k: c["rule_50"][k] for k in ("all_33_categories", "risk_12_categories")}, "rule_30": {k: c["rule_30"][k] for k in ("all_33_categories", "risk_12_categories")}}
    t = read_table("cuad_tfidf")
    if t:
        u = t["unit_level"]
        out["tfidf"] = {"neg_ratio": t["neg_ratio"], "unit_macro_auprc": u["macro_auprc"], "unit_macro_auprc_ci": u["ci"]["macro_auprc"], "unit_macro_f1": u["macro_f1"], "unit_macro_f1_ci": u["ci"]["macro_f1"],
                        "span_mean_aupr": t["span_level_mean_aupr"], "span_risk12_mean_aupr": t["span_level_risk12_mean_aupr"],
                        "per_category": [{"category": r["label"], "f1": r["f1"], "auprc": r["auprc"], "support_units": r["support"]} for r in u["per_label"]]}
    qas = [p for p in sorted(glob.glob(str(TABLES / "cuad_qa_*.json"))) if "smoke" not in Path(p).name]
    if qas:
        out["qa"] = []
        for p in qas:
            q = json.loads(Path(p).read_text(encoding="utf-8"))
            out["qa"].append({"run_id": q["run_id"], "arch": q["cfg"]["arch"], "neg_ratio": q["cfg"]["neg_ratio"], "epochs": q["cfg"]["epochs"],
                              "dev_macro_aupr": q["dev"]["macro_aupr"], "test_macro_aupr": q["test"]["macro_aupr"], "test_macro_p_at_80r": q["test"]["macro_p_at_80r"],
                              "test_macro_best_f1": q["test"]["macro_best_f1"], "per_category": [{"category": c, **r} for c, r in q["test"]["per_category"].items() if r.get("n_gold")],
                              "curves": q["test"].get("curves", {}), "plausibility": q.get("plausibility_test"), "train": q.get("train")})
    out["published"] = {"roberta_base_aupr": 0.426, "note": "Official CUAD AUPR of RoBERTa-base (Hendrycks et al. 2021). Our span-level AUPR is a re-implementation and is NOT byte-comparable."}
    return out or None


def faith_section() -> dict | None:
    return read_table("utos_faithfulness")


def llm_section() -> dict | None:
    rows = []
    for p in sorted(glob.glob(str(TABLES / "utos_llm_*.json"))):
        t = json.loads(Path(p).read_text(encoding="utf-8"))
        m = t["metrics"]
        rows.append({"run_id": t["run_id"], "condition": t["condition"], "run_idx": t["run_idx"], "n": t["n"], "model": t["model"], "backend": t.get("backend"),
                     "macro_f1": m["macro_f1"], "macro_f1_ci": m["ci"]["macro_f1"], "micro_f1_empty": m["micro_f1_empty"], "macro_auprc": m["macro_auprc"], "ece": m["ece"],
                     "ledger": t["ledger"], "parse_failure_rate": t["parse_failure_rate"], "per_label": m["per_label"]})
    if not rows:
        return None
    # the LLM runs score a subset; compare the other systems on the SAME clauses (their full-test numbers are not comparable)
    Y = utos()["test"]["Y"].astype(int)
    best = (read_table("utos_bert_sweep") or {}).get("selected")
    refs = {"tfidf": "tfidf-utos"}
    if best:
        rs = _seed_runs(rf"legalbert-{best['loss']}-lr{best['lr']:g}-s\d+-utos")
        if rs:
            refs["legalbert"] = rs[0]
    for r in rows:
        if not (RUNS / r["run_id"] / "preds.npz").exists():  # the saved predictions are not in git: without them this run is shown as it is
            continue
        z = load_preds(r["run_id"])
        if "idx" not in z:
            continue
        idx = z["idx"]
        r["same_subset"] = {}
        for sid, rid in refs.items():
            if not (RUNS / rid / "preds.npz").exists():
                continue
            zz = load_preds(rid)
            summ = D.detection_summary(Y[idx], zz["P_test"][idx], zz["thr"][0], UTOS_LABELS)
            r["same_subset"][sid] = {"run": rid, "macro_f1": summ["macro_f1"], "micro_f1_empty": summ["micro_f1_empty"]}
        r["n_positive_clauses"] = int((Y[idx].sum(1) > 0).sum())
    # run-to-run variation on the repeat subset (same conditions, shuffled label order)
    var = {}
    for c in ("C1", "C2", "C3"):
        sub = [r for r in rows if r["condition"] == c and r["n"] < 1607]
        if len(sub) >= 2:
            f = [r["macro_f1"] for r in sub]
            var[c] = {"runs": len(sub), "macro_f1_mean": float(np.mean(f)), "macro_f1_std": float(np.std(f, ddof=1)), "values": f}
    fresh = read_table("fresh_eval")
    return {"rows": rows, "run_variation": var, "fresh": fresh}


def study_section() -> dict | None:
    """Unblinded human-study results, computed from the stored labels once any exist (also kept as tables/study_summary.json)."""
    from src.study import analysis, store

    if not store.plan() or not store.final_labels():
        return read_table("study_summary")
    res = analysis.results()
    write_table("study_summary", res)
    return res


def main() -> dict:
    out = {"generated": time.strftime("%Y-%m-%dT%H:%M:%S"), "utos": utos_section(), "cuad": cuad_section(), "faithfulness": faith_section(), "llm": llm_section(),
           "transfer": read_table("transfer_tfidf"), "indian_sample": read_table("fresh_eval"), "human_study": study_section()}
    write_table("summary", out)
    have = [k for k, v in out.items() if v and k != "generated"]
    print("summary.json written; sections:", have)
    return out


if __name__ == "__main__":
    main()
