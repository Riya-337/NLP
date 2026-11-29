"""Collect FLAGGED predictions (with evidence + explanation) for the human-study sampler.  CPU only, minutes.

  python -m src.experiments.collect_utos_preds [--systems tfidf legalbert] [--device cpu] [--seed 0]

Pool = the public Unfair-ToS TEST sentences (with the neighbouring sentences as context) plus every unit of
your Indian sample that annotator 1 has labelled (so the study also covers Indian text). `tp` = the flagged
label is in the gold labels of that unit.

To stay light, every unit is scored once (a plain forward pass), a stratified candidate set is drawn from the
flagged (unit, label) pairs, and only those candidates get the expensive part - Integrated-Gradients
evidence, the explanation and the automatic comprehensiveness/sufficiency score. The final study sample is
drawn from these candidates by `src.study.sampling.build`.

Writes reports/runs/<system>/utos_flagged.jsonl. Nothing is trained and nothing in data/annotations/ is touched
(the Indian sample is only read).
"""
from __future__ import annotations

import argparse
import json
from collections import defaultdict

import numpy as np

from src.data.labels import UTOS_LABELS
from src.evidence import ground as G
from src.eval import faithfulness as F
from src.experiments.common import utos
from src.explain.generate import explain_prediction
from src.schema import Span
from src.study import sampling
from src.utils.paths import ARTIFACTS
from src.utils.proc import lower_priority

# candidates per system, ~2x what the study needs so the sampler has room for its per-document caps and the pilot
CANDIDATES = {"tp": 26, "fp": 16, "rare": 8}
SNAP_CHARS = 300


def public_units() -> list[dict]:
    """Unfair-ToS test sentences; the sentence before and after (same block) become the displayed context."""
    t = utos()["test"]
    ex, Y = t["ex"], t["Y"]
    out = []
    for i, e in enumerate(ex):
        prev = ex[i - 1].text.strip() if i > 0 and ex[i - 1].cluster == e.cluster else ""
        nxt = ex[i + 1].text.strip() if i + 1 < len(ex) and ex[i + 1].cluster == e.cluster else ""
        out.append({"uid": e.doc_id, "doc_id": e.doc_id, "group": f"utos-c{e.cluster}", "data": "unfair-tos", "text": e.text, "doc_text": e.text,
                    "start": 0, "end": len(e.text), "prev": prev, "next": nxt, "y": Y[i]})
    return out


def indian_units() -> list[dict]:
    """Labelled units of the Indian sample (annotator 1). Read-only."""
    from src.study import fresh

    docs = {d["id"]: d for d in fresh.docs()}
    out = []
    for u in fresh.export_units():
        d = docs[u["doc_id"]]
        y = np.zeros(len(UTOS_LABELS), int)
        y[list(u["labels"])] = 1
        out.append({"uid": f"{u['doc_id']}:{u['start']}", "doc_id": u["doc_id"], "group": u["doc_id"], "data": "indian-sample", "kind": u["kind"], "region": u["region"],
                    "text": d["text"][u["start"] : u["end"]], "doc_text": d["text"], "start": u["start"], "end": u["end"], "prev": "", "next": "", "y": y})
    return out


def context_for(u: dict, evidence: list[tuple[int, int]]) -> tuple[str, list[list[int]]]:
    """Blinded context string and the evidence spans relative to it. `evidence` is in the unit's document coordinates."""
    if u["data"] == "unfair-tos":
        txt = u["text"]
        lead = len(txt) - len(txt.lstrip())
        parts, base = [], 0
        if u["prev"]:
            parts.append(u["prev"])
            base = len(u["prev"]) + 1
        parts.append(txt.strip())
        if u["next"]:
            parts.append(u["next"])
        return " ".join(parts), [[base + a - lead, base + b - lead] for a, b in evidence]
    text = u["doc_text"]
    a = text.rfind("\n", 0, max(0, u["start"] - SNAP_CHARS)) + 1  # snap to a line start so the context begins cleanly
    b = text.find("\n", min(len(text), u["end"] + SNAP_CHARS))
    b = len(text) if b < 0 else b
    return text[a:b], [[x - a, y - a] for x, y in evidence]


def collect(name: str, sysm, units: list[dict], seed: int) -> list[dict]:
    texts = [u["text"] for u in units]
    P = sysm.proba(texts)
    thr = sysm.threshold_vector("balanced")
    Y = np.stack([u["y"] for u in units])
    rare = sampling.rare_labels("utos")
    pool: dict[str, list[dict]] = defaultdict(list)
    for i, j in zip(*np.where(P >= thr[None, :])):
        lab = UTOS_LABELS[j]
        r = {"i": int(i), "label": lab, "score": float(P[i, j]), "tp": bool(Y[i, j]), "doc_id": units[i]["group"], "data": units[i]["data"]}
        pool[sampling._stratum(r, rare)].append(r)
    rng = np.random.default_rng(seed)
    chosen = [r for st, n in CANDIDATES.items() for r in sampling.pick_mixed(pool[st], n, rng)]
    print(f"{name}: {sum(len(v) for v in pool.values())} flagged pairs "
          f"(tp {len(pool['tp'])}, fp {len(pool['fp'])}, rare {len(pool['rare'])}); computing evidence for {len(chosen)} candidates")

    by_unit: dict[int, set[str]] = defaultdict(set)
    for r in chosen:
        by_unit[r["i"]].add(r["label"])
    ledger, preds = G.GroundingLedger(), []
    for i, labs in sorted(by_unit.items()):
        u = units[i]
        span = Span(u["doc_id"], u["start"], u["end"], u["text"])
        preds += sysm.predict([span], {u["doc_id"]: u["doc_text"]}, preset="balanced", with_evidence=True, ledger=ledger, only_labels=labs)
    preds = [p for p in preds if p.evidence and "evidence_budgets" in p.extras]
    res = F.comp_suff(sysm.proba, sysm.labels, preds)
    comp, suff = F.per_item_aopc(res, len(preds))
    by_uid = {u["uid"]: u for u in units}
    stats = {(r["i"], r["label"]): r for r in chosen}
    uid_index = {u["uid"]: i for i, u in enumerate(units)}
    rows = []
    for k, p in enumerate(preds):
        # unit identity: public units use their own doc_id; Indian units are keyed doc_id:start
        u = by_uid.get(p.span.doc_id) or by_uid.get(f"{p.span.doc_id}:{p.span.start}")
        if u is None:
            continue
        i = uid_index[u["uid"]]
        _, ex = explain_prediction(p)
        ev_abs = [(e.start, e.end) for e in p.evidence]
        ctx, ev_rel = context_for(u, ev_abs)
        meta = stats[(i, p.label)]
        rows.append({"system": name, "doc_id": u["group"], "uid": u["uid"], "data": u["data"], "kind": u.get("kind"), "region": u.get("region"),
                     "label": p.label, "score": p.score, "tp": meta["tp"], "context": ctx, "evidence": ev_rel, "evidence_text": [e.text for e in p.evidence],
                     "explanation": ex.text, "auto": {"comp": float(comp[k]), "suff": float(suff[k])} if not np.isnan(comp[k]) else {}})
    return rows


def _write(system: str, rows: list[dict]) -> None:
    p = sampling.flagged_path(system, "utos")
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text("\n".join(json.dumps(r, ensure_ascii=False, default=str) for r in rows), encoding="utf-8")
    by = defaultdict(int)
    for r in rows:
        by[r["data"]] += 1
    print(f"{system}: {len(rows)} candidates {dict(by)} -> {p}")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--systems", nargs="+", default=["tfidf", "legalbert"], choices=["tfidf", "legalbert"])
    ap.add_argument("--device", default="cpu", choices=["cpu", "cuda"], help="cpu keeps the GPU free (default)")
    ap.add_argument("--seed", type=int, default=0)
    a = ap.parse_args()
    lower_priority()
    if a.device == "cpu":
        import torch

        torch.set_num_threads(2)
    units = public_units() + indian_units()
    n_in = sum(u["data"] == "indian-sample" for u in units)
    print(f"pool: {len(units) - n_in} public Unfair-ToS test sentences + {n_in} labelled Indian-sample units")
    if "tfidf" in a.systems:
        from src.models.tfidf import TfidfSystem

        _write("tfidf", collect("tfidf", TfidfSystem.load(ARTIFACTS / "tfidf_utos" / "model.joblib"), units, a.seed))
    if "legalbert" in a.systems:
        from src.models.bert import BertSystem
        from src.serve.registry import _best_dir

        d = _best_dir(ARTIFACTS / "bert_utos", "legalbert")
        if d is None:
            raise SystemExit("no Legal-BERT checkpoint under artifacts/bert_utos")
        _write("legalbert", collect("legalbert", BertSystem(d, name="legalbert", device=a.device), units, a.seed))


if __name__ == "__main__":
    main()
