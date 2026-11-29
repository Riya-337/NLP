"""Live comparison of the checker with the marks you made on the Indian documents.

The offline experiment (`python -m src.experiments.fresh_eval`) saves its numbers to a file. This module answers the
same question on the spot, from whatever is marked right now: it reads the sentences one person marked, runs the
checker on exactly those sentences, and counts where the two agree. Nothing is stored, so the numbers move as the marks do.

A flag counts when the checker's score for a category reaches that category's threshold for the chosen setting:
  thorough  the setting the Review page uses (finds more, flags more by mistake)
  balanced  the setting tuned for the best F1 on the public validation data
"""
from __future__ import annotations

import hashlib
import threading

import numpy as np

from src.data.labels import UTOS_LABELS
from src.study import fresh

SYSTEMS = ("tfidf", "legalbert")
PRESETS = ("balanced", "thorough")
_CACHE: dict[tuple[str, str], np.ndarray] = {}  # (system, hash of the texts) -> scores; the scores do not depend on the setting
_LOCK = threading.Lock()
_LIST_CAP = 8  # sentences shown in each "where we differ" list


def _ratio(num: int, den: int) -> float | None:
    return None if den == 0 else num / den


def _f1(both: int, marked: int, flagged: int) -> float | None:
    return None if marked + flagged == 0 else 2 * both / (marked + flagged)


def _scores(system: str, texts: list[str], registry):
    """-> (score matrix n x 8, the system). Legal-BERT scores are kept for a moment so changing the setting does not run it again."""
    sm = registry.tfidf_utos() if system == "tfidf" else registry.bert_utos()
    key = (system, hashlib.sha1("\n".join(texts).encode("utf-8")).hexdigest())
    with _LOCK:
        P = _CACHE.get(key)
    if P is None:
        if system == "legalbert":
            with registry.gpu_lock:
                P = np.asarray(sm.proba(texts))
        else:
            P = np.asarray(sm.proba(texts))
        with _LOCK:
            if len(_CACHE) >= 4:
                _CACHE.pop(next(iter(_CACHE)))
            _CACHE[key] = P
    return P, sm


def compare(system: str = "tfidf", annotator: str = "annotator1", preset: str = "thorough", registry=None) -> dict:
    if system not in SYSTEMS:
        raise ValueError(f"system must be one of {SYSTEMS}")
    if preset not in PRESETS:
        raise ValueError(f"preset must be one of {PRESETS}")
    if annotator not in fresh.ANNOTATORS:
        raise ValueError(f"annotator must be one of {fresh.ANNOTATORS}")
    if registry is None:
        from src.serve.registry import REGISTRY as registry
    st = registry.status()["consumer"][system]
    base = {"system": system, "preset": preset, "annotator": annotator}
    if not st["available"]:
        return base | {"available": False, "reason": st.get("reason") or "unavailable"}

    units = fresh.export_units(annotator)
    docs = {u["doc_id"]: u.get("region", "india") for u in units}
    out = base | {"available": True, "n_units": len(units), "n_docs": len(docs), "n_india_docs": sum(1 for r in docs.values() if r == "india")}
    if not units:
        return out

    n, L = len(units), len(UTOS_LABELS)
    Y = np.zeros((n, L), dtype=bool)
    for i, u in enumerate(units):
        for j in u["labels"]:
            Y[i, j] = True
    P, sm = _scores(system, [u["text"] for u in units], registry)
    thr = np.asarray(sm.threshold_vector(preset))
    F = P >= thr  # what the checker flags

    per_label = {}
    for j, name in enumerate(UTOS_LABELS):
        marked, flagged, both = int(Y[:, j].sum()), int(F[:, j].sum()), int((Y[:, j] & F[:, j]).sum())
        per_label[name] = {"marked": marked, "flagged": flagged, "both": both, "missed": marked - both, "extra": flagged - both,
                           "precision": _ratio(both, flagged), "recall": _ratio(both, marked), "f1": _f1(both, marked, flagged)}
    scored = [v["f1"] for v in per_label.values() if v["marked"] > 0 and v["f1"] is not None]

    ya, fa = Y.any(axis=1), F.any(axis=1)  # "is there any unfair term in this sentence?"
    tp, fp, fn = int((ya & fa).sum()), int((~ya & fa).sum()), int((ya & ~fa).sum())
    out["any"] = {"marked": int(ya.sum()), "flagged": int(fa.sum()), "both": tp, "missed": fn, "extra": fp, "agree": _ratio(tp + int((~ya & ~fa).sum()), n),
                  "precision": _ratio(tp, tp + fp), "recall": _ratio(tp, tp + fn), "f1": _f1(tp, tp + fn, tp + fp)}
    out["per_label"] = per_label
    out["macro_f1"] = float(np.mean(scored)) if scored else None
    out["n_labels_scored"] = len(scored)

    def names(row):
        return [UTOS_LABELS[j] for j in np.flatnonzero(row)]

    def entry(i: int, shown_labels: np.ndarray) -> dict:
        u = units[i]
        return {"doc": u["doc"], "text": u["text"][:260], "marked": names(Y[i]), "flagged": names(F[i]),
                "score": float(max(P[i, j] for j in np.flatnonzero(shown_labels)))}

    missed = [i for i in range(n) if (Y[i] & ~F[i]).any()]
    extra = [i for i in range(n) if (F[i] & ~Y[i]).any()]
    out["missed"] = [entry(i, Y[i] & ~F[i]) for i in sorted(missed, key=lambda i: -max(P[i, j] for j in np.flatnonzero(Y[i] & ~F[i])))[:_LIST_CAP]]  # near misses first
    out["extra"] = [entry(i, F[i] & ~Y[i]) for i in sorted(extra, key=lambda i: -max(P[i, j] for j in np.flatnonzero(F[i] & ~Y[i])))[:_LIST_CAP]]  # most confident first
    out["n_missed"], out["n_extra"] = len(missed), len(extra)
    return out
