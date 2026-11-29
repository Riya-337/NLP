"""Train the Legal-BERT checkpoint the app serves, WITHOUT touching the reported results.

The reported Legal-BERT numbers (reports/tables/*, summary.json) come from the original GPU runs. On a new machine
the checkpoint is missing, so the app shows Legal-BERT as unavailable. This trains the dev-selected config once
(quick schedule) into artifacts/bert_utos/ and fits its operating points on DEV - but does not write
reports/runs/*/preds.npz or a manifest, so `aggregate` keeps reporting the original runs.

  python scripts/train_app_bert.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import src.utils.paths  # noqa: F401,E402  (sets HF_HOME)
from src.experiments.bert_utos import QUICK_KW, run_dir  # noqa: E402
from src.experiments.common import read_table, utos  # noqa: E402
from src.models.bert import DEVICE, BertSystem, TrainCfg, train_utos  # noqa: E402

best = read_table("utos_bert_sweep")["selected"]
cfg = TrainCfg(arch="legalbert", loss=best["loss"], lr=best["lr"], seed=42, **QUICK_KW)
out = run_dir(cfg)
print(f"device={DEVICE}  cfg={cfg}  -> {out}", flush=True)
d = utos()
meta = train_utos(cfg, d["train"]["texts"], d["train"]["Y"], d["dev"]["texts"], d["dev"]["Y"], out, eval_sets={"test": d["test"]["texts"]},
                  log=lambda s: print(s, flush=True))
BertSystem(out).set_operating(d["dev"]["Y"])
meta["note"] = "app checkpoint retrained on a new machine (quick schedule); not one of the reported runs"
(out / "meta.json").write_text(json.dumps(meta, indent=1, default=str), encoding="utf-8")
print("done: best dev macro-F1", round(meta["best_dev_macro_f1"], 4), "epoch", meta["best_epoch"], flush=True)
