"""Annotation store for the manual faithfulness study.

Design rules (from the plan):
  * protocol frozen before data: the codebook is SHA-256 locked; the app flags a changed hash
  * blinding: the annotator-facing API only ever sees `items_blinded.json`; `key.json` (system,
    stratum, gold status) never leaves the server until results are requested
  * pilot gate: main-round items stay locked until pilot Krippendorff alpha on axis 3 >= 0.6
    (or an explicit, logged override)
  * forced completion: no skipping; labels are append-only so nothing is silently overwritten
"""
from __future__ import annotations

import hashlib
import json
import threading
import time
from pathlib import Path


from src.study import iaa
from src.utils.paths import ANNOTATIONS

STUDY = ANNOTATIONS / "study"
LABELS = STUDY / "labels"
ANNOTATORS = ("annotator1", "annotator2")
FAITH = ["faithful", "partial", "unsupported", "contradictory"]
ERR_CATS = ["invented_detail", "polarity_error", "over_generalisation", "label_leakage", "clipped_or_padded_span", "other"]
PILOT_ALPHA_GATE = 0.6
_LOCK = threading.RLock()


def _read(path: Path, default=None):
    return json.loads(path.read_text(encoding="utf-8")) if path.exists() else default


def _write(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, indent=1, ensure_ascii=False), encoding="utf-8")


# ---------------------------------------------------------------------------------- codebook lock
def codebook_text() -> str:
    return (STUDY / "codebook.md").read_text(encoding="utf-8")


def codebook_hash() -> str:
    return hashlib.sha256(codebook_text().encode("utf-8")).hexdigest()


def codebook_state() -> dict:
    lock = _read(STUDY / "codebook.lock.json")
    h = codebook_hash()
    return {"hash": h, "frozen": lock is not None, "frozen_at": lock and lock["frozen_at"], "frozen_hash": lock and lock["hash"],
            "modified_since_freeze": bool(lock and lock["hash"] != h), "version": lock and lock.get("version")}


def freeze_codebook(version: str = "1.0") -> dict:
    with _LOCK:
        if (STUDY / "codebook.lock.json").exists():
            raise ValueError("codebook is already frozen; bump the version file deliberately instead of re-freezing")
        _write(STUDY / "codebook.lock.json", {"hash": codebook_hash(), "frozen_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "version": version})
    return codebook_state()


# ------------------------------------------------------------------------------------- the plan
def plan() -> dict | None:
    return _read(STUDY / "plan.json")


def items() -> dict[str, dict]:
    return {i["id"]: i for i in (_read(STUDY / "items_blinded.json", []))}


def key() -> dict[str, dict]:
    return _read(STUDY / "key.json", {})


def order_for(annotator: str) -> list[str]:
    p = plan()
    if not p:
        return []
    solo = p["solo"].get(annotator, [])
    return list(p["pilot"]) + list(p["overlap"]) + list(solo)


def phase_of(item_id: str) -> str:
    p = plan()
    if item_id in p["pilot"]:
        return "pilot"
    return "overlap" if item_id in p["overlap"] else "solo"


# ------------------------------------------------------------------------------------ labels
def _label_path(annotator: str) -> Path:
    assert annotator in ANNOTATORS, annotator
    return LABELS / f"{annotator}.jsonl"


def labels_for(annotator: str) -> dict[str, dict]:
    """Latest record per item (append-only file, last wins)."""
    out: dict[str, dict] = {}
    p = _label_path(annotator)
    if p.exists():
        for line in p.read_text(encoding="utf-8").splitlines():
            if line.strip():
                r = json.loads(line)
                out[r["item_id"]] = r
    return out


def validate_label(rec: dict) -> None:
    if rec.get("span_validity") not in (True, False):
        raise ValueError("axis 1 (span validity) is required")
    if rec.get("span_relevance") not in (0, 1, 2):
        raise ValueError("axis 2 (span relevance) must be 0, 1 or 2")
    if rec.get("faithfulness") not in FAITH:
        raise ValueError(f"axis 3 must be one of {FAITH}")
    if rec.get("usefulness") not in (1, 2, 3, 4, 5):
        raise ValueError("axis 4 (usefulness) must be 1-5")
    if rec["faithfulness"] != "faithful":
        if not (rec.get("first_unsupported_claim") or "").strip():
            raise ValueError("quote the first unsupported claim (required unless Faithful)")
        if rec.get("error_category") not in ERR_CATS:
            raise ValueError("choose an error category (required unless Faithful)")


def save_label(annotator: str, rec: dict) -> dict:
    p = plan()
    if not p:
        raise ValueError("no study sample has been built yet")
    iid = rec["item_id"]
    if iid not in order_for(annotator):
        raise ValueError("item is not assigned to this annotator")
    if phase_of(iid) != "pilot":
        g = pilot_gate()
        if not g["passed"] and not g["override"]:
            raise PermissionError("main round is locked until the pilot gate passes (alpha >= 0.6) or is overridden")
    validate_label(rec)
    rec = {**rec, "annotator": annotator, "phase": phase_of(iid), "t": time.strftime("%Y-%m-%dT%H:%M:%S")}
    with _LOCK:
        LABELS.mkdir(parents=True, exist_ok=True)
        with open(_label_path(annotator), "a", encoding="utf-8") as f:
            f.write(json.dumps(rec, ensure_ascii=False) + "\n")
    return rec


def next_item(annotator: str) -> dict:
    done = labels_for(annotator)
    order = order_for(annotator)
    g = pilot_gate()
    for iid in order:
        if iid in done:
            continue
        if phase_of(iid) != "pilot" and not g["passed"] and not g["override"]:
            return {"done": False, "locked": True, "gate": g, "progress": progress(annotator)}
        return {"done": False, "locked": False, "item": items()[iid], "phase": phase_of(iid), "progress": progress(annotator)}
    return {"done": True, "progress": progress(annotator)}


def progress(annotator: str) -> dict:
    done = labels_for(annotator)
    order = order_for(annotator)
    p = plan() or {"pilot": [], "overlap": []}
    by = {"pilot": [0, len(p["pilot"])], "overlap": [0, len(p["overlap"])], "solo": [0, len(order) - len(p["pilot"]) - len(p["overlap"])]}
    for iid in order:
        if iid in done:
            by[phase_of(iid)][0] += 1
    return {"done": len(done), "total": len(order), "by_phase": {k: {"done": v[0], "total": v[1]} for k, v in by.items()}}


# ---------------------------------------------------------------------------------- agreement
def _both(phase_ids: list[str]) -> list[tuple[dict, dict]]:
    a, b = labels_for("annotator1"), labels_for("annotator2")
    return [(a[i], b[i]) for i in phase_ids if i in a and i in b]


def _axis_values(pairs, axis: str):
    conv = {"faithfulness": lambda v: FAITH.index(v), "span_validity": lambda v: int(v)}.get(axis, lambda v: v)
    return [(conv(x[axis]), conv(y[axis])) for x, y in pairs]


def agreement_for(pairs: list[tuple[dict, dict]]) -> dict:
    n = len(pairs)
    out: dict = {"n": n}
    if n < 3:
        return out
    for axis, level in (("faithfulness", "ordinal"), ("span_relevance", "ordinal"), ("usefulness", "ordinal")):
        vals = _axis_values(pairs, axis)
        a = iaa.krippendorff_alpha([list(v) for v in vals], level)
        lo, hi = iaa.bootstrap_alpha([list(v) for v in vals], level, B=500)
        out[axis] = {"alpha": a, "ci": [lo, hi], "percent_agreement": iaa.percent_agreement([v[0] for v in vals], [v[1] for v in vals]), "level": level}
    v = _axis_values(pairs, "span_validity")
    out["span_validity"] = {"kappa": iaa.cohen_kappa([x for x, _ in v], [y for _, y in v]), "percent_agreement": iaa.percent_agreement([x for x, _ in v], [y for _, y in v])}
    fb = [(int(x["faithfulness"] == "faithful"), int(y["faithfulness"] == "faithful")) for x, y in pairs]
    out["faithful_binary"] = {"kappa": iaa.cohen_kappa([x for x, _ in fb], [y for _, y in fb]), "alpha": iaa.krippendorff_alpha([list(v) for v in fb], "nominal")}
    return out


def pilot_gate() -> dict:
    p = plan()
    ov = _read(STUDY / "pilot_override.json")
    if not p:
        return {"passed": False, "alpha": None, "n": 0, "override": False, "needed": len(p["pilot"]) if p else 0}
    pairs = _both(p["pilot"])
    full = len(pairs) == len(p["pilot"])
    ag = agreement_for(pairs) if full else {"n": len(pairs)}
    alpha = ag.get("faithfulness", {}).get("alpha")
    return {"passed": bool(full and alpha is not None and alpha >= PILOT_ALPHA_GATE), "alpha": alpha, "n": len(pairs), "needed": len(p["pilot"]),
            "threshold": PILOT_ALPHA_GATE, "override": ov is not None, "override_reason": ov and ov.get("reason")}


def override_gate(reason: str) -> dict:
    if len(reason.strip()) < 10:
        raise ValueError("give a real reason (it is recorded in the study log)")
    _write(STUDY / "pilot_override.json", {"reason": reason.strip(), "t": time.strftime("%Y-%m-%dT%H:%M:%S")})
    return pilot_gate()


def agreement() -> dict:
    p = plan()
    if not p:
        return {}
    adj = adjudicated()
    res = {
        "pilot": agreement_for(_both(p["pilot"])),
        "overlap_pre_adjudication": agreement_for(_both(p["overlap"])),
        "gate": pilot_gate(),
    }
    if adj:
        # post-adjudication agreement = each annotator's labels vs the adjudicated labels
        post = []
        for ann in ANNOTATORS:
            L = labels_for(ann)
            pairs = [(L[i], adj[i]) for i in p["overlap"] if i in L and i in adj]
            post.append(agreement_for(pairs))
        res["overlap_post_adjudication_vs_final"] = {"annotator1": post[0], "annotator2": post[1]}
    return res


# ------------------------------------------------------------------------------- adjudication
def adjudicated() -> dict[str, dict]:
    return {r["item_id"]: r for r in _read(STUDY / "adjudicated.json", [])}


def disagreements() -> list[dict]:
    p = plan()
    if not p:
        return []
    out = []
    adj = adjudicated()
    for a, b in _both(p["overlap"]):
        diffs = [ax for ax in ("span_validity", "span_relevance", "faithfulness", "usefulness") if a[ax] != b[ax]]
        if not diffs:
            continue
        iid = a["item_id"]
        out.append({"item": items()[iid], "a": a, "b": b, "axes": diffs, "adjudicated": adj.get(iid)})
    return out


def adjudicate(item_id: str, final: dict, rule: str) -> dict:
    validate_label(final)
    if len(rule.strip()) < 5:
        raise ValueError("record the adjudication rule used")
    with _LOCK:
        cur = list(adjudicated().values())
        cur = [r for r in cur if r["item_id"] != item_id]
        cur.append({**final, "item_id": item_id, "rule": rule.strip(), "t": time.strftime("%Y-%m-%dT%H:%M:%S")})
        _write(STUDY / "adjudicated.json", cur)
    return {"ok": True, "n": len(cur)}


def final_labels() -> dict[str, dict]:
    """One final record per item: adjudicated if present, else the single/first annotator's label
    (overlap items without adjudication fall back to annotator1 and are flagged)."""
    p = plan()
    adj = adjudicated()
    L1, L2 = labels_for("annotator1"), labels_for("annotator2")
    out = {}
    for iid in p["overlap"] + p["solo"].get("annotator1", []) + p["solo"].get("annotator2", []):
        if iid in adj:
            out[iid] = {**adj[iid], "source": "adjudicated"}
        elif iid in L1 and iid in L2 and iid in p["overlap"]:
            a, b = L1[iid], L2[iid]
            out[iid] = {**a, "source": "annotator1_unadjudicated" if (a["faithfulness"] != b["faithfulness"]) else "agreed"}
        elif iid in L1:
            out[iid] = {**L1[iid], "source": "annotator1"}
        elif iid in L2:
            out[iid] = {**L2[iid], "source": "annotator2"}
    return out
