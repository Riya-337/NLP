"""The Indian test set: every system on the public Unfair-ToS test split vs on YOUR annotated Indian documents.

  python -m src.experiments.fresh_eval [--llm]

Reads the annotated units (annotator 1) from data/annotations/fresh (consumer ToS of Indian platforms and, if
you add them, government model contracts - all labelled with the same eight clause types, which also occur in
contracts). The documents are held out entirely - never used for tuning.

The gap between the public-split and Indian-sample macro-F1 answers the India question this project can
actually answer: how much does a detector trained on US/EU text lose on Indian text? (For an LLM the same gap
also mixes in memorisation of the public sets; that is why --llm reports both.) Per-kind results are on very
few documents: read them as descriptive.
"""
from __future__ import annotations

import argparse

import numpy as np

from src.data.labels import UTOS_LABELS
from src.eval import detection as D
from src.eval import stats as S
from src.experiments.common import read_table, utos, write_table
from src.models.bert import BertSystem
from src.models.tfidf import TfidfSystem
from src.schema import Span
from src.study import fresh
from src.utils.paths import ARTIFACTS


def _metrics(Y, pred_or_P, thr, clusters, B=500):
    P = pred_or_P
    summ = D.detection_summary(Y, P, thr, UTOS_LABELS)
    bs = S.ClusterBootstrap(clusters, B=B, seed=0)
    r = bs.prf(Y, D.binarise(P, thr))
    r9 = bs.prf_with_empty(Y, D.binarise(P, thr))
    return {"macro_f1": summ["macro_f1"], "macro_f1_ci": list(S.ci(r["macro"])), "micro_f1_empty": summ["micro_f1_empty"], "micro_f1_empty_ci": list(S.ci(r9["micro"])),
            "macro_auprc": summ["macro_auprc"], "n": summ["n"], "support": {l: int(Y[:, j].sum()) for j, l in enumerate(UTOS_LABELS)}}


def main(use_llm: bool = False) -> dict:
    units = fresh.export_units()
    if len(units) < 50:
        raise SystemExit(f"only {len(units)} labelled units - annotate more (about 10-15 Indian documents) before evaluating")
    Y = np.zeros((len(units), len(UTOS_LABELS)), dtype=int)
    for i, u in enumerate(units):
        for l in u["labels"]:
            Y[i, l] = 1
    texts = [u["text"] for u in units]
    spans = [Span(u["doc_id"], 0, len(u["text"]), u["text"]) for u in units]
    clusters = np.unique([u["doc_id"] for u in units], return_inverse=True)[1]
    d = utos()
    pub_Y, pub_cl = d["test"]["Y"], d["test"]["clusters"]
    out: dict = {"n_units": len(units), "n_docs": len({u["doc_id"] for u in units}), "support": {l: int(Y[:, j].sum()) for j, l in enumerate(UTOS_LABELS)}, "systems": {}}

    kinds = np.array([u.get("kind", "consumer-tos") for u in units])
    regions = np.array([u.get("region", "india") for u in units])
    out["by_document"] = {k: {"n_units": int((kinds == k).sum()), "n_docs": len({u["doc_id"] for u, kk in zip(units, kinds) if kk == k})} for k in sorted(set(kinds))}
    out["regions"] = {r: int((regions == r).sum()) for r in sorted(set(regions))}
    out["by_kind"] = {}

    def breakdown(name: str, P: np.ndarray, thr) -> None:
        """How the same model does on each kind of Indian document (small groups: counts shown, read as descriptive)."""
        for k in sorted(set(kinds)):
            idx = np.where(kinds == k)[0]
            if len(idx) < 20:
                continue
            cl = np.unique(clusters[idx], return_inverse=True)[1]
            m = _metrics(Y[idx], P[idx], thr, cl, B=300)
            m["n_docs"] = int(len(set(cl)))
            out["by_kind"].setdefault(k, {})[name] = m

    tf = TfidfSystem.load(ARTIFACTS / "tfidf_utos" / "model.joblib")
    thr = tf.threshold_vector("balanced")
    P_tf = tf.proba(texts)
    out["systems"]["tfidf"] = {"public": _metrics(pub_Y, tf.proba(d["test"]["texts"]), thr, pub_cl), "fresh": _metrics(Y, P_tf, thr, clusters)}
    breakdown("tfidf", P_tf, thr)

    sweep = (read_table("utos_bert_sweep") or {}).get("selected")
    if sweep:
        bs = BertSystem(ARTIFACTS / "bert_utos" / f"legalbert-{sweep['loss']}-lr{sweep['lr']:g}-s42")
        bthr = bs.threshold_vector("balanced")
        P_bs = bs.proba(texts)
        out["systems"]["legalbert"] = {"public": _metrics(pub_Y, bs.proba(d["test"]["texts"]), bthr, pub_cl), "fresh": _metrics(Y, P_bs, bthr, clusters)}
        breakdown("legalbert", P_bs, bthr)

    if use_llm:
        from src.experiments.llm_utos import make_client
        from src.models.llm import LLMSystem
        from src.models.llm_fewshot import make_demo_fn

        client = make_client()
        demo = make_demo_fn(d["train"]["texts"], d["train"]["Y"], tf)
        for c in ("C1", "C2", "C3"):
            sysm = LLMSystem(client, UTOS_LABELS, condition=c, demo_fn=demo, kind="sentence")
            res = sysm.run_texts(texts)
            P = sysm.score_matrix(spans, res)
            pub = read_table(f"utos_llm_llm-{c}-r0")
            pub_m = {"macro_f1": pub["metrics"]["macro_f1"], "micro_f1_empty": pub["metrics"]["micro_f1_empty"], "macro_auprc": pub["metrics"]["macro_auprc"]} if pub else None
            out["systems"][f"llm-{c}"] = {"public": pub_m, "fresh": _metrics(Y, P, 1e-9, clusters), "grounding_fresh": sysm.ledger_summary(len(texts))["grounding"]}
    gap = {}
    for k, v in out["systems"].items():
        pub = v["public"]
        if pub:
            gap[k] = {"public_macro_f1": pub["macro_f1"], "fresh_macro_f1": v["fresh"]["macro_f1"], "drop": pub["macro_f1"] - v["fresh"]["macro_f1"]}
    out["gap"] = gap
    write_table("fresh_eval", out)
    for k, g in gap.items():
        print(f"{k:<10} public {g['public_macro_f1']:.3f}  fresh {g['fresh_macro_f1']:.3f}  drop {g['drop']:+.3f}")
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--llm", action="store_true")
    main(ap.parse_args().llm)
