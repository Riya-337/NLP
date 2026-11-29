"""System B on CUAD: extractive QA over 512-token windows (step 256), 12 risk-relevant categories.

  python -m src.experiments.bert_cuad                       # train (if needed) + evaluate
  python -m src.experiments.bert_cuad --neg-ratio 5         # negative-sampling ablation
  python -m src.experiments.bert_cuad --arch bert           # domain-pretraining ablation

Operating points and the Platt calibration are fitted on DEV candidates only; TEST is touched
once, for reporting. Candidate scoring: s_start + s_end - (null_start + null_end); the null
threshold is the lever that moves AUPR, so the full precision/recall curve is saved.
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

import numpy as np
from sklearn.linear_model import LogisticRegression

from src.data.cuad import load_cuad
from src.eval import detection as D
from src.eval import spans as SP
from src.experiments.common import write_table
from src.models.bert_qa import QACand, QACfg, QASystem, train_qa
from src.utils.manifest import RunManifest
from src.utils.paths import ARTIFACTS


def run_dir(cfg: QACfg) -> Path:
    nr = "all" if cfg.neg_ratio is None else f"{cfg.neg_ratio:g}"
    return ARTIFACTS / "bert_cuad" / f"{cfg.arch}-nr{nr}-s{cfg.seed}"


def gold_by_doc(docs, cat: str) -> dict:
    return {d.doc_id: [(g.span.start, g.span.end, g.span.text) for g in d.gold if g.label == cat] for d in docs}


def to_cands(cand_map: dict, cat: str) -> list[D.Cand]:
    return [D.Cand(c.doc_id, c.start, c.end, c.text, c.score) for (did, ct), cs in cand_map.items() if ct == cat for c in cs]


def evaluate(cand_map: dict, docs, cats: list[str], thresholds: dict | None = None) -> dict:
    rows, curves = {}, {}
    for cat in cats:
        gold = gold_by_doc(docs, cat)
        cands = to_cands(cand_map, cat)
        pr, rc, th, ng, order, hits = D.span_pr_curve(cands, gold, return_hits=True)
        if ng == 0:
            rows[cat] = {"n_gold": 0}
            continue
        f1 = 2 * pr * rc / np.clip(pr + rc, 1e-12, None)
        row = {"n_gold": ng, "n_cands": len(cands), "aupr": D.aupr(pr, rc), "p_at_80r": D.precision_at_recall(pr, rc, 0.8),
               "best_f1": float(f1.max()) if len(f1) else 0.0, "max_recall": float(rc.max()) if len(rc) else 0.0}
        if thresholds and cat in thresholds:
            t = thresholds[cat]["balanced"]["threshold"]
            k = int((th >= t).sum())
            row["at_balanced"] = {"threshold": t, "precision": float(pr[k - 1]) if k else 0.0, "recall": float(rc[k - 1]) if k else 0.0,
                                  "f1": float(f1[k - 1]) if k else 0.0}
        rows[cat] = row
        step = max(1, len(pr) // 200)  # thinned curve for the UI/figures
        curves[cat] = {"precision": pr[::step].round(4).tolist(), "recall": rc[::step].round(4).tolist(), "score": th[::step].round(3).tolist()}
    ok = [r for r in rows.values() if r.get("n_gold")]
    return {
        "per_category": rows, "curves": curves,
        "macro_aupr": float(np.mean([r["aupr"] for r in ok])) if ok else float("nan"),
        "macro_p_at_80r": float(np.mean([r["p_at_80r"] for r in ok])) if ok else float("nan"),
        "macro_best_f1": float(np.mean([r["best_f1"] for r in ok])) if ok else float("nan"),
    }


def fit_operating(cand_map: dict, docs, cats: list[str]) -> tuple[dict, dict]:
    """Per-category presets (score space) + Platt calibration, from DEV candidates."""
    operating, calib = {}, {}
    for cat in cats:
        gold = gold_by_doc(docs, cat)
        cands = to_cands(cand_map, cat)
        pr, rc, th, ng, order, hits = D.span_pr_curve(cands, gold, return_hits=True)
        if ng == 0 or len(th) == 0:
            operating[cat] = {p: {"threshold": 1e9, "precision": 0.0, "recall": 0.0} for p in ("balanced", "thorough", "strict")}
            calib[cat] = {"a": 1.0, "b": 0.0}
            continue
        f1 = 2 * pr * rc / np.clip(pr + rc, 1e-12, None)
        i_bal = int(np.argmax(f1))
        ok_r = np.where(rc >= 0.8)[0]
        i_thr = int(ok_r[0]) if len(ok_r) else len(th) - 1  # first rank reaching 80% recall
        ok_p = np.where(pr >= 0.8)[0]
        i_str = int(ok_p[-1]) if len(ok_p) else int(np.argmax(pr))  # deepest rank still >= 80% precision
        # presets must be nested: strict >= balanced >= thorough in threshold
        t_bal, t_thr, t_str = th[i_bal], th[i_thr], th[i_str]
        t_thr = min(t_thr, t_bal)
        t_str = max(t_str, t_bal)
        operating[cat] = {
            "balanced": {"threshold": float(t_bal), "precision": float(pr[i_bal]), "recall": float(rc[i_bal])},
            "thorough": {"threshold": float(t_thr), "precision": float(pr[np.searchsorted(-th, -t_thr, side="right") - 1]), "recall": float(rc[np.searchsorted(-th, -t_thr, side="right") - 1])},
            "strict": {"threshold": float(t_str), "precision": float(pr[np.searchsorted(-th, -t_str, side="right") - 1]), "recall": float(rc[np.searchsorted(-th, -t_str, side="right") - 1])},
        }
        s = np.array([cands[i].score for i in order]).reshape(-1, 1)
        y = np.array(hits, dtype=int)
        if y.sum() >= 3 and (1 - y).sum() >= 3:
            lr = LogisticRegression(C=10.0, max_iter=500).fit(s, y)
            calib[cat] = {"a": float(lr.coef_[0, 0]), "b": float(lr.intercept_[0])}
        else:
            calib[cat] = {"a": 1.0, "b": 0.0}
    return operating, calib


def plausibility(cand_map: dict, docs_by_id: dict, cats: list[str], thresholds: dict) -> dict:
    """Token IoU of flagged candidates against the gold spans (of the same category) they overlap."""
    idxs: dict[str, SP.TokenIndex] = {}
    rows = []
    n_flagged = 0
    for (did, cat), cs in cand_map.items():
        t = thresholds.get(cat, {}).get("balanced", {}).get("threshold", 1e9)
        doc = docs_by_id[did]
        gold = [(g.span.start, g.span.end) for g in doc.gold if g.label == cat]
        for c in cs:
            if c.score < t:
                continue
            n_flagged += 1
            ov = [g for g in gold if min(g[1], c.end) > max(g[0], c.start)]
            if not ov:
                continue
            idx = idxs.setdefault(did, SP.TokenIndex(doc.text))
            rows.append(SP.span_iou(idx, [(c.start, c.end)], ov))
    out = SP.summarise(rows)
    out["n_flagged"] = n_flagged
    out["frac_flagged_overlapping_gold"] = len(rows) / max(n_flagged, 1)
    return out


def save_cands(path: Path, cand_map: dict) -> None:
    path.write_text(json.dumps([{"doc": d, "cat": c, "start": x.start, "end": x.end, "score": x.score} for (d, c), cs in cand_map.items() for x in cs]), encoding="utf-8")


def load_cands(path: Path, docs_by_id: dict) -> dict:
    out: dict = {}
    for r in json.loads(path.read_text(encoding="utf-8")):
        t = docs_by_id[r["doc"]].text
        out.setdefault((r["doc"], r["cat"]), []).append(QACand(r["cat"], r["doc"], r["start"], r["end"], r["score"], t[r["start"] : r["end"]]))
    return out


def main(cfg: QACfg, force_eval: bool = False, log=print, smoke: bool = False, test_docs: int | None = None, tag: str = "") -> dict:
    docs = load_cuad()
    by = {s: [d for d in docs.values() if d.split == s] for s in ("train", "dev", "test")}
    out = run_dir(cfg)
    rid = f"{cfg.arch}-qa-nr{'all' if cfg.neg_ratio is None else format(cfg.neg_ratio, 'g')}-s{cfg.seed}"
    if test_docs:  # condensed evaluation: a seeded subset of the 102 test contracts (reported as such)
        import numpy as _np

        keep = sorted(_np.random.default_rng(0).choice(len(by["test"]), size=min(test_docs, len(by["test"])), replace=False).tolist())
        by["test"] = [by["test"][i] for i in keep]
    if tag:
        out = out.with_name(out.name + tag)
        rid += tag
    if smoke:  # a few contracts, to verify the whole path end-to-end before committing hours of GPU time
        by = {"train": by["train"][:10], "dev": by["dev"][:3], "test": by["test"][:3]}
        out = ARTIFACTS / "bert_cuad" / f"_smoke-{cfg.arch}"
        rid += "-smoke"
        import shutil

        shutil.rmtree(out, ignore_errors=True)
    man = RunManifest(rid, {"qa_cfg": {**cfg.__dict__, "categories": list(cfg.categories)}, "dataset": "cuad"})
    if not (out / "meta.json").exists():
        log(f"=== training {rid}")
        meta = train_qa(cfg, by["train"], out, log=log)
        man.update(seeds=meta["seeds"])
    qa = QASystem(out)
    cats = qa.labels
    t0 = time.time()
    prog = lambda a, b: print(f"    {a}/{b} windows", flush=True) if a % 2400 < 24 else None
    res: dict = {}
    for split in ("dev", "test"):
        p = out / f"{split}_cands.json"
        byid = {d.doc_id: d for d in by[split]}
        if p.exists() and not force_eval:
            cm = load_cands(p, byid)
        else:
            log(f"scoring {split}: {len(by[split])} contracts x {len(cats)} questions")
            cm = qa.candidates([(d.doc_id, d.text) for d in by[split]], progress=prog)
            save_cands(p, cm)
        res[split] = cm
        log(f"  {split} candidates ready ({time.time()-t0:.0f}s)")
    operating, calib = fit_operating(res["dev"], by["dev"], cats)
    (out / "operating.json").write_text(json.dumps(operating, indent=1))
    (out / "calibration.json").write_text(json.dumps(calib, indent=1))
    dev_eval = evaluate(res["dev"], by["dev"], cats, operating)
    test_eval = evaluate(res["test"], by["test"], cats, operating)
    plaus = plausibility(res["test"], {d.doc_id: d for d in by["test"]}, cats, operating)
    result = {"run_id": rid, "cfg": {**cfg.__dict__, "categories": list(cfg.categories)}, "train": {k: qa.meta[k] for k in ("n_windows_all", "n_windows_kept", "n_positive", "train_seconds")},
              "dev": {k: v for k, v in dev_eval.items() if k != "curves"}, "test": test_eval, "plausibility_test": plaus, "operating": operating}
    write_table(f"cuad_qa_{rid}", result)
    man.metrics(test_macro_aupr=test_eval["macro_aupr"], test_macro_p_at_80r=test_eval["macro_p_at_80r"], dev_macro_aupr=dev_eval["macro_aupr"])
    man.write()
    log(f"DEV  macro AUPR {dev_eval['macro_aupr']:.4f}   TEST macro AUPR {test_eval['macro_aupr']:.4f}  P@80R {test_eval['macro_p_at_80r']:.4f}  best-F1 {test_eval['macro_best_f1']:.4f}")
    for c, r in test_eval["per_category"].items():
        if r.get("n_gold"):
            log(f"   {c:<28} AUPR {r['aupr']:.3f}  P@80R {r['p_at_80r']:.3f}  bestF1 {r['best_f1']:.3f}  gold={r['n_gold']}")
    log(f"plausibility (flagged candidates overlapping gold): {plaus}")
    return result


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--arch", default="legalbert", choices=["legalbert", "bert", "legalbert_small"])
    ap.add_argument("--neg-ratio", type=float, default=10.0)
    ap.add_argument("--all-negatives", action="store_true")
    ap.add_argument("--epochs", type=int, default=2)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--max-windows", type=int, default=None)
    ap.add_argument("--force-eval", action="store_true")
    ap.add_argument("--smoke", action="store_true")
    ap.add_argument("--batch", type=int, default=8)
    ap.add_argument("--accum", type=int, default=4)
    ap.add_argument("--condensed", action="store_true", help="modest-hardware preset: 1:3 negatives, <=6000 windows, 1 epoch, evaluate on 30 test contracts")
    a = ap.parse_args()
    if a.condensed:  # roughly 10-15 min of training + a few minutes of scoring instead of 1.5 h
        a.neg_ratio, a.max_windows, a.epochs = 3.0, 6000, 1
    main(QACfg(arch=a.arch, neg_ratio=None if a.all_negatives else a.neg_ratio, epochs=a.epochs, seed=a.seed, max_train_windows=a.max_windows, batch=a.batch, accum=a.accum),
         a.force_eval, smoke=a.smoke, test_docs=30 if a.condensed else None, tag="-condensed" if a.condensed else "")
