"""Build the blinded study sample from flagged predictions.

Scaled-down design (college project, two annotators, one afternoon each): 50 main items = 25 per system for
TF-IDF vs Legal-BERT, stratified per system as 13 true positives / 8 false positives / 4 rare-label, plus
10 pilot items drawn the same way and discarded from the main sample. 20 of the 50 main items are labelled
by both annotators (the agreement overlap); the other 30 are split between them. Strata are exclusive (a
rare label is sampled as rare, whether TP or FP). A fixed seed is recorded. Identity, confidence and gold
status are stripped; the key stays server-side.

Pools (reports/runs/<system>/<pool>_flagged.jsonl, one JSON per flagged prediction):
  "utos"  - Unfair-ToS test sentences plus the labelled units of the Indian sample
            (python -m src.experiments.collect_utos_preds). Rows carry their own blinded `context` and
            `evidence` spans relative to it, and `data` = "unfair-tos" | "indian-sample".
  "cuad"  - the original CUAD-test pool (collect_cuad_preds); rows point into the CUAD document text.
When Indian-sample rows exist, about INDIA_SHARE of every stratum is drawn from them, so the study says
something about Indian text and not only about the public benchmark.
"""
from __future__ import annotations

import hashlib
import json
import time
from collections import Counter, defaultdict
from pathlib import Path

import numpy as np

from src.data.labels import display_name
from src.study import store
from src.utils.paths import RUNS

N_PER_SYSTEM = {"tp": 13, "fp": 8, "rare": 4}
PILOT_N = 10
OVERLAP_N = 20
RARE_TRAIN_SUPPORT = 100  # CUAD
RARE_TRAIN_SUPPORT_UTOS = 50  # Unfair-ToS has only 8 labels; < 50 train positives = choice of law, jurisdiction, arbitration
INDIA_SHARE = 0.4
CONTEXT_CHARS = 1600
DEFAULT_SYSTEMS = ("tfidf", "legalbert")
POOL_FILES = {"utos": "utos_flagged.jsonl", "cuad": "cuad_test_flagged.jsonl"}


def flagged_path(system: str, pool: str = "cuad") -> Path:
    return RUNS / system / POOL_FILES[pool]


def load_flagged(system: str, pool: str = "utos") -> list[dict]:
    p = flagged_path(system, pool)
    return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l.strip()] if p.exists() else []


def train_support(pool: str = "cuad") -> dict[str, int]:
    if pool == "utos":
        from src.data.labels import UTOS_LABELS
        from src.data.unfair_tos import label_matrix, load_unfair_tos

        Y = label_matrix(load_unfair_tos()["train"])
        return {l: int(Y[:, j].sum()) for j, l in enumerate(UTOS_LABELS)}
    from src.data.cuad import load_cuad

    c: dict[str, int] = defaultdict(int)
    for d in load_cuad().values():
        if d.split == "train":
            for g in d.gold:
                c[g.label] += 1
    return dict(c)


def rare_labels(pool: str = "cuad") -> set[str]:
    cut = RARE_TRAIN_SUPPORT_UTOS if pool == "utos" else RARE_TRAIN_SUPPORT
    return {l for l, n in train_support(pool).items() if n < cut}


def _stratum(r: dict, rare: set[str]) -> str:
    if r["label"] in rare:
        return "rare"
    return "tp" if r["tp"] else "fp"


def _pick(pool: list[dict], n: int, rng: np.random.Generator, per_doc_cap: int = 2, seen: dict | None = None) -> list[dict]:
    """Seeded draw of up to n rows, at most `per_doc_cap` per document (`seen` carries counts between calls)."""
    per_doc = seen if seen is not None else defaultdict(int)
    out = []
    for i in rng.permutation(len(pool)):
        r = pool[i]
        if per_doc[r["doc_id"]] >= per_doc_cap:
            continue
        per_doc[r["doc_id"]] += 1
        out.append(r)
        if len(out) == n:
            break
    return out


def pick_mixed(pool: list[dict], n: int, rng: np.random.Generator, per_doc_cap: int = 2, india_share: float = INDIA_SHARE) -> list[dict]:
    """Like _pick, but reserve ~india_share of the draw for Indian-sample rows when there are any,
    then top up from whatever pool still has rows."""
    india = [r for r in pool if r.get("data") == "indian-sample"]
    other = [r for r in pool if r.get("data") != "indian-sample"]
    seen: dict = defaultdict(int)
    out = _pick(india, min(len(india), int(np.ceil(n * india_share))), rng, per_doc_cap, seen) if india else []
    out += _pick(other, n - len(out), rng, per_doc_cap, seen)
    if len(out) < n:
        used = {id(r) for r in out}
        out += _pick([r for r in pool if id(r) not in used], n - len(out), rng, per_doc_cap, seen)
    return out


def _context(text: str, ev: list[list[int]], block: list[int]) -> tuple[str, int, list[list[int]]]:
    """-> (context string, offset of context in doc, evidence spans relative to the context)."""
    lo = min(e[0] for e in ev)
    hi = max(e[1] for e in ev)
    a, b = min(block[0], lo), max(block[1], hi)
    if b - a > CONTEXT_CHARS:  # centre on the evidence
        mid = (lo + hi) // 2
        a, b = max(0, mid - CONTEXT_CHARS // 2), min(len(text), mid + CONTEXT_CHARS // 2)
        a, b = min(a, lo), max(b, hi)
    return text[a:b], a, [[e[0] - a, e[1] - a] for e in ev]


def _key_of(r: dict) -> tuple:
    return (r["doc_id"], r.get("uid", ""), r["label"], tuple(map(tuple, r["evidence"])))


def build(seed: int = 20260528, systems: tuple[str, ...] = DEFAULT_SYSTEMS, pool: str = "utos", overwrite: bool = False) -> dict:
    if store.plan() and not overwrite:
        raise ValueError("a study sample already exists; refusing to rebuild (labels may depend on it)")
    if any(store.LABELS.glob("*.jsonl")) if store.LABELS.exists() else False:
        raise ValueError("annotation labels already exist; refusing to rebuild the sample")
    if pool not in POOL_FILES:
        raise ValueError(f"pool must be one of {sorted(POOL_FILES)}")
    loaded = {s: [r for r in load_flagged(s, pool) if r["evidence"] and r.get("explanation")] for s in systems}
    if not any(loaded.values()):
        raise ValueError(f"no flagged predictions found for {list(systems)} - run `python -m src.experiments.collect_{'utos' if pool == 'utos' else 'cuad'}_preds` first")
    rare = rare_labels(pool)
    cuad_docs: dict = {}
    rng = np.random.default_rng(seed)
    main: list[dict] = []
    pilot: list[dict] = []
    shortfalls, available = {}, {}
    for s in systems:
        rows = loaded[s]
        available[s] = len(rows)
        if not rows:
            shortfalls[s] = "no predictions available - system skipped"
            continue
        strata: dict[str, list[dict]] = defaultdict(list)
        for r in rows:
            strata[_stratum(r, rare)].append(r)
        chosen: list[dict] = []
        for st, n in N_PER_SYSTEM.items():
            pk = pick_mixed(strata[st], n, rng)
            if len(pk) < n:
                shortfalls[f"{s}:{st}"] = f"only {len(pk)} of {n} available"
            chosen += [{**r, "stratum": st} for r in pk]
        taken = {_key_of(r) for r in chosen}
        rest = [r for r in rows if _key_of(r) not in taken]
        pk = pick_mixed(rest, -(-PILOT_N // len(systems)), rng)  # ceil: the same number per system
        pilot += [{**r, "stratum": _stratum(r, rare)} for r in pk]
        main += chosen
    rng.shuffle(main)
    rng.shuffle(pilot)
    pilot = pilot[:PILOT_N]

    def item(r: dict, tag: str) -> tuple[dict, dict]:
        if "context" in r:  # self-contained row (utos pool)
            ctx, off, ev = r["context"], 0, [list(e) for e in r["evidence"]]
            valid = all(0 <= a < b <= len(ctx) and ctx[a:b] == t for (a, b), t in zip(ev, r.get("evidence_text", [])))
        else:
            if not cuad_docs:
                from src.data.cuad import load_cuad

                cuad_docs.update(load_cuad())
            text = cuad_docs[r["doc_id"]].text
            ctx, off, ev = _context(text, r["evidence"], r["block"])
            valid = all(text[a:b] == ctx[a - off : b - off] for a, b in r["evidence"])
        iid = hashlib.sha1(f"{seed}|{tag}|{r['system']}|{r['doc_id']}|{r.get('uid', '')}|{r['label']}|{r['evidence'][0][0]}".encode()).hexdigest()[:10]
        blinded = {"id": iid, "context": ctx, "evidence": ev, "label": display_name(r["label"]), "explanation": r["explanation"]}
        k = {"system": r["system"], "stratum": r["stratum"], "tp": r["tp"], "score": r["score"], "doc_id": r["doc_id"], "label": r["label"],
             "data": r.get("data", "cuad"), "doc_offset": off, "evidence_abs": r["evidence"], "auto": r.get("auto") or {}, "auto_valid": bool(valid)}
        return blinded, k

    items_b, key = [], {}
    pilot_ids, main_ids = [], []
    for r in pilot:
        b, k = item(r, "pilot")
        items_b.append(b); key[b["id"]] = k; pilot_ids.append(b["id"])
    for r in main:
        b, k = item(r, "main")
        if b["id"] in key:
            continue
        items_b.append(b); key[b["id"]] = k; main_ids.append(b["id"])
    # overlap: stratified across systems, then solo split alternately
    by_sys = defaultdict(list)
    for i in main_ids:
        by_sys[key[i]["system"]].append(i)
    overlap = []
    per = OVERLAP_N // max(len(by_sys), 1)
    for s, ids in by_sys.items():
        overlap += [str(x) for x in rng.permutation(ids)[:per]]
    rest = [i for i in main_ids if i not in set(overlap)]
    rng.shuffle(rest)
    solo = {"annotator1": rest[0::2], "annotator2": rest[1::2]}
    order = list(rng.permutation(len(items_b)))
    items_b = [items_b[i] for i in order]  # presentation order carries no system information
    plan = {
        "seed": seed, "created": time.strftime("%Y-%m-%dT%H:%M:%S"), "pool": pool, "systems": list(systems), "available_predictions": available,
        "per_system_strata": N_PER_SYSTEM, "rare_labels": sorted(rare), "india_share": INDIA_SHARE,
        "n_by_data": dict(Counter(key[i]["data"] for i in main_ids)),
        "shortfalls": shortfalls, "pilot": pilot_ids, "overlap": overlap, "solo": solo, "n_main": len(main_ids), "codebook_hash": store.codebook_hash(),
    }
    store._write(store.STUDY / "items_blinded.json", items_b)
    store._write(store.STUDY / "key.json", key)
    store._write(store.STUDY / "plan.json", plan)
    return {k: v for k, v in plan.items() if k not in ("pilot", "overlap", "solo")} | {"n_pilot": len(pilot_ids), "n_overlap": len(overlap), "n_solo": {k: len(v) for k, v in solo.items()}}
