"""How good - and how heavy - is the offline English->Hindi machine translation? CPU only, minutes.

  python -m src.experiments.mt_eval [--model marian-hi|nllb] [--modes fp32,int8,bf16] [--limit 80]

Test set: sentence pairs from this project's OWN text - the explanation templates rendered from probe spans, the Indian-law
pointers, the India cues, the label definitions and the glossary - English source, hand-written Hindi reference (src/i18n).
Caveats, stated up front: the references were written by the project author, not a native speaker, so chrF measures
agreement with that wording (a weak proxy, not translation quality as a human would judge it); the set is small and
in-domain; nothing here is tuned on it.

Reported for the chosen model:
  raw / protected   the bare model vs the app's pipeline (amounts, dates, Acts, places masked; legal terms forced; dropped
                    figures put back): chrF, share of sentences with a lost number, share where a fact had to be put back, speed
  modes             fp32 / int8 / bf16 on the first 40 pairs, EACH IN A FRESH PROCESS so memory numbers never share a heap:
                    chrF, seconds per sentence, process memory after loading and after translating, load time
"""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import time

import numpy as np

from src.eval.mt_metrics import chrf
from src.experiments.common import write_table
from src.mt import engine as E
from src.utils.proc import lower_priority, rss_mb

SUB_N = 40


def build_pairs() -> list[dict]:
    from src.data.labels import UTOS_DEFS
    from src.explain.generate import explain_text
    from src.i18n import glossary, india, names
    from src.i18n.probes import SPANS
    from src.india import lens
    from src.india.cues import CUES

    P: list[dict] = []
    for label, span in SPANS.items():
        ex = explain_text(label, span)
        hi = ex.i18n["hi"]
        for slot in ("says", "why", "look"):
            en = getattr(ex, slot)
            if en.strip() and hi[slot].strip():
                P.append({"src": "template", "en": en, "ref": hi[slot]})
    tr = india()
    for e in lens.load()["entries"]:
        for k in ("title", "gist", "elsewhere", "check"):
            P.append({"src": "lens", "en": e[k], "ref": tr["lens"][e["id"]]["hi"][k]})
    for c in CUES:
        P.append({"src": "cue", "en": c.note, "ref": tr["cues"][c.id]["hi"]["note"]})
    for l, d in UTOS_DEFS.items():
        P.append({"src": "definition", "en": d, "ref": names.DEFS["hi"][l]})
    for t in glossary():
        P.append({"src": "glossary", "en": t["simple"], "ref": t["hi"]})
    return [p for p in P if len(p["en"]) <= E.MAX_CHARS]


def run(engine, pairs: list[dict], protect: bool, lang: str = "hi") -> dict:
    hyps, t0, miss, appended, sents = [], time.time(), 0, 0, 0
    for p in pairs:
        r = E.translate_text(engine, p["en"], lang=lang, use_cache=False, protect_spans=protect)
        hyps.append(r["translation"])
        miss += bool(r["missing_numbers"])
        appended += bool(r["appended_facts"])
        sents += r["sentences"]
    refs = [p["ref"] for p in pairs]
    by = {}
    for s in sorted({p["src"] for p in pairs}):
        idx = [i for i, p in enumerate(pairs) if p["src"] == s]
        by[s] = {"n": len(idx), "chrf": round(chrf([hyps[i] for i in idx], [refs[i] for i in idx]), 1)}
    return {"n": len(pairs), "chrf": round(chrf(hyps, refs), 1), "numbers_lost_rate": round(miss / len(pairs), 3), "facts_appended_rate": round(appended / len(pairs), 3),
            "sec_per_sentence": round((time.time() - t0) / max(sents, 1), 2), "by_source": by, "examples": [{"en": p["en"], "ref": p["ref"], "hyp": h} for p, h in list(zip(pairs, hyps))[:6]]}


def measure_mode(model_key: str, mode: str) -> dict:
    """Run in a FRESH process: load the model in `mode`, translate the first SUB_N pairs, report quality, speed and process memory."""
    spec = E.MODELS[model_key]
    pairs = build_pairs()[:SUB_N]
    base = rss_mb()
    t0 = time.time()
    eng = E.MTEngine(spec, mode=mode, threads=4)
    load_s, loaded = time.time() - t0, rss_mb()
    r = run(eng, pairs, True)
    return {"mode": mode, "chrf": r["chrf"], "sec_per_sentence": r["sec_per_sentence"], "baseline_mb": round(base), "after_load_mb": round(loaded), "after_translate_mb": round(rss_mb()),
            "load_seconds": round(load_s, 1), "numbers_lost_rate": r["numbers_lost_rate"]}


def main(model_key: str, modes: list[str], limit: int | None = None) -> dict:
    lower_priority()
    spec = E.MODELS[model_key]
    pairs = build_pairs()
    if limit and limit < len(pairs):
        rng = np.random.default_rng(0)
        pairs = [pairs[i] for i in sorted(rng.choice(len(pairs), limit, replace=False))]
    out: dict = {"language": "hi", "model": spec.repo, "model_key": model_key, "default_mode": spec.mode, "n_pairs": len(pairs), "licence": spec.licence,
                 "reference": "hand-written Hindi by the project author (not native-speaker reviewed)", "configs": {}}
    t0 = time.time()
    eng = E.MTEngine(spec, threads=4)
    print(f"{spec.repo}: {len(pairs)} pairs; default mode {spec.mode}, loaded in {round(time.time() - t0, 1)}s")
    for name, prot in (("raw", False), ("protected", True)):
        out["configs"][name] = run(eng, pairs, prot)
        c = out["configs"][name]
        print(f"{name:<10} chrF {c['chrf']:>5}  numbers lost in {c['numbers_lost_rate']:.1%} of sentences  facts appended {c['facts_appended_rate']:.1%}  {c['sec_per_sentence']}s/sentence")
    del eng
    out["modes"] = {}
    for mode in modes:
        r = subprocess.run([sys.executable, "-m", "src.experiments.mt_eval", "--model", model_key, "--measure", mode], capture_output=True, text=True)
        line = [l for l in r.stdout.splitlines() if l.startswith("{")]
        out["modes"][mode] = json.loads(line[-1]) if line else {"error": (r.stderr or r.stdout)[-300:]}
        print(f"mode {mode:<5}", json.dumps(out["modes"][mode]))
    write_table(f"mt_eval_{model_key.replace('-', '_')}", out)
    return out


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--model", default="marian-hi", choices=list(E.MODELS))
    ap.add_argument("--modes", default="fp32,int8", help="comma-separated precisions to compare, each in a fresh process")
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--measure", choices=["fp32", "int8", "bf16"], help="(internal) measure one mode and exit")
    a = ap.parse_args()
    if a.measure:
        print(json.dumps(measure_mode(a.model, a.measure)))
    else:
        main(a.model, [m for m in a.modes.split(",") if m], a.limit)
