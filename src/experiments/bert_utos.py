"""Fine-tune (Legal-)BERT on Unfair-ToS. One run = one (arch, loss, lr, seed).

  python -m src.experiments.bert_utos --arch legalbert --loss bce_pw --lr 2e-5 --seed 42
  python -m src.experiments.bert_utos --sweep          # lr x loss on seed 42 (legalbert)
  python -m src.experiments.bert_utos --final          # 5 seeds, best config, legalbert + bert
"""
from __future__ import annotations

import argparse
import json

import numpy as np

from src.data.labels import UTOS_LABELS
from src.eval.report import at_default_threshold, evaluate_probs, strip_boot
from src.experiments.common import read_table, save_preds, utos, write_table
from src.models.bert import BertSystem, TrainCfg, train_utos
from src.utils.manifest import RunManifest
from src.utils.paths import ARTIFACTS

SEEDS = (42, 43, 44, 45, 46)


def run_dir(cfg: TrainCfg):
    return ARTIFACTS / "bert_utos" / f"{cfg.arch}-{cfg.loss}-lr{cfg.lr:g}-s{cfg.seed}"


def run_id(cfg: TrainCfg) -> str:
    return f"{cfg.arch}-{cfg.loss}-lr{cfg.lr:g}-s{cfg.seed}-utos"


def run_one(cfg: TrainCfg, d=None, force: bool = False, log=print) -> dict:
    d = d or utos()
    out = run_dir(cfg)
    rid = run_id(cfg)
    if (out / "meta.json").exists() and not force:
        log(f"[skip] {rid} exists")
        return json.loads((out / "meta.json").read_text())
    log(f"=== {rid}")
    man = RunManifest(rid, {"train_cfg": cfg.__dict__, "dataset": "unfair_tos"})
    meta = train_utos(cfg, d["train"]["texts"], d["train"]["Y"], d["dev"]["texts"], d["dev"]["Y"], out,
                      eval_sets={"test": d["test"]["texts"]}, log=log)
    man.update(seeds=meta["seeds"], model_version=meta.get("model_version"))
    # operating points + evaluation (thresholds from DEV only)
    sysm = BertSystem(out)
    sysm.set_operating(d["dev"]["Y"])
    Pdev = sysm.proba_from_logits(np.load(out / "dev_logits.npy"))
    Ptest = sysm.proba_from_logits(np.load(out / "test_logits.npy"))
    thr = sysm.threshold_vector("balanced")
    res = evaluate_probs(Ptest, d["test"]["Y"], thr, UTOS_LABELS, d["test"]["clusters"], B=300)
    res["at_0.5"] = at_default_threshold(Ptest, d["test"]["Y"], UTOS_LABELS)
    # raw (uncalibrated) sigmoid at 0.5 - what most papers report
    raw = 1 / (1 + np.exp(-np.load(out / "test_logits.npy")))
    res["raw_sigmoid_at_0.5"] = at_default_threshold(raw, d["test"]["Y"], UTOS_LABELS)
    meta["test"] = strip_boot(res)
    (out / "meta.json").write_text(json.dumps(meta, indent=1, default=str), encoding="utf-8")
    save_preds(rid, P_dev=Pdev, P_test=Ptest, thr=np.stack([sysm.threshold_vector(p) for p in ("balanced", "thorough", "strict")]))
    man.metrics(macro_f1=res["macro_f1"], micro_f1_8=res["micro_f1_8"], micro_f1_empty=res["micro_f1_empty"], best_epoch=meta["best_epoch"])
    man.write()
    log(f"    TEST macro-F1 {res['macro_f1']:.4f} (@0.5 raw {res['raw_sigmoid_at_0.5']['macro_f1']:.4f})  micro+empty {res['micro_f1_empty']:.4f}  AUPRC {res['macro_auprc']:.4f}  ECE {res['ece']:.4f}")
    del sysm
    import torch
    torch.cuda.empty_cache()
    return meta


def sweep(d, log=print) -> dict:
    rows = []
    for loss in ("bce_pw", "focal"):
        for lr in (2e-5, 3e-5, 5e-5):
            cfg = TrainCfg(arch="legalbert", loss=loss, lr=lr, seed=42)
            m = run_one(cfg, d, log=log)
            rows.append({"loss": loss, "lr": lr, "best_dev_macro_f1": m["best_dev_macro_f1"], "best_epoch": m["best_epoch"],
                         "test_macro_f1": m.get("test", {}).get("macro_f1")})
    best = max(rows, key=lambda r: r["best_dev_macro_f1"])  # selection on DEV, never test
    write_table("utos_bert_sweep", {"rows": rows, "selected": best, "criterion": "best dev macro-F1 (tuned thresholds), seed 42, legalbert"})
    log(f"selected: {best}")
    return best


# Legal-BERT is the primary model -> 5 seeds. Vanilla BERT-base is the domain-pretraining ABLATION; under
# compute pressure the plan allows dropping to 3 seeds ("Compute runs short"), and the table reports the
# seed count of every row, so this reduction is visible rather than hidden.
SEEDS_BY_ARCH = {"legalbert": SEEDS, "bert": SEEDS[:3]}


def final(d, best: dict | None = None, seeds_by_arch=SEEDS_BY_ARCH, log=print, quick: bool = False) -> None:
    best = best or (read_table("utos_bert_sweep") or {}).get("selected")
    assert best, "run --sweep first"
    for arch, seeds in seeds_by_arch.items():
        for s in seeds:
            run_one(TrainCfg(arch=arch, loss=best["loss"], lr=best["lr"], seed=s, **QUICK_KW if quick else {}), d, log=log)


# --quick: a condensed schedule for modest hardware - at most 6 epochs, early stop after 2 flat epochs. The dev-selected epoch of the
# full runs was 5-10, so this costs a little macro-F1 but roughly halves the time; the manifest records the config either way.
QUICK_KW = {"epochs": 6, "patience": 2}


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--arch", default="legalbert", choices=["legalbert", "bert", "legalbert_small"])
    ap.add_argument("--loss", default="bce_pw", choices=["bce_pw", "focal"])
    ap.add_argument("--lr", type=float, default=2e-5)
    ap.add_argument("--seed", type=int, default=42)
    ap.add_argument("--epochs", type=int, default=20)
    ap.add_argument("--sweep", action="store_true")
    ap.add_argument("--final", action="store_true")
    ap.add_argument("--force", action="store_true")
    ap.add_argument("--quick", action="store_true", help="condensed schedule: <=6 epochs, patience 2")
    ap.add_argument("--seeds", type=int, default=None, help="with --final: seeds per architecture (default 5 Legal-BERT / 3 BERT-base)")
    a = ap.parse_args()
    d = utos()
    if a.sweep:
        sweep(d)
    elif a.final:
        by = {arch: s[: a.seeds] for arch, s in SEEDS_BY_ARCH.items()} if a.seeds else SEEDS_BY_ARCH
        final(d, seeds_by_arch=by, quick=a.quick)
    else:
        kw = QUICK_KW if a.quick else {"epochs": a.epochs}
        run_one(TrainCfg(arch=a.arch, loss=a.loss, lr=a.lr, seed=a.seed, **kw), d, force=a.force)


if __name__ == "__main__":
    main()
