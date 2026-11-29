"""The study protocol, end to end on SYNTHETIC labels in a temp dir (real study data is never touched)."""
import json
import re
import shutil

import numpy as np
import pytest

from src.study import analysis, fresh, sampling, store


@pytest.fixture()
def study(tmp_path, monkeypatch):
    d = tmp_path / "study"
    d.mkdir()
    shutil.copy(store.STUDY / "codebook.md", d / "codebook.md")
    monkeypatch.setattr(store, "STUDY", d)
    monkeypatch.setattr(store, "LABELS", d / "labels")
    return d


def _make_sample(study, n_per_sys=8):
    """Hand-build a plan + blinded items + key (the sampler itself needs real predictions)."""
    rng = np.random.default_rng(0)
    ids, items, key = [], [], {}
    for s in ("tfidf", "legalbert-qa", "llm"):
        for i in range(n_per_sys):
            iid = f"{s[:2]}{i:02d}"
            ids.append(iid)
            items.append({"id": iid, "context": "The Supplier shall not be liable for indirect loss.", "evidence": [[4, 40]], "label": "Cap on liability", "explanation": "x"})
            key[iid] = {"system": s, "stratum": ["tp", "fp", "rare"][i % 3], "tp": i % 3 == 0, "score": 0.5, "doc_id": "d", "label": "Cap On Liability",
                        "auto": {"comp": float(rng.random()), "suff": float(rng.random())}, "auto_valid": True}
    rng.shuffle(ids)
    pilot, overlap, rest = ids[:6], ids[6:12], ids[12:]
    plan = {"seed": 1, "pilot": pilot, "overlap": overlap, "solo": {"annotator1": rest[0::2], "annotator2": rest[1::2]}, "n_main": 18}
    store._write(study / "items_blinded.json", items)
    store._write(study / "key.json", key)
    store._write(study / "plan.json", plan)
    return plan


def _lab(item, f="faithful", rel=2, use=4, err=None, claim=""):
    return {"item_id": item, "span_validity": True, "span_relevance": rel, "faithfulness": f, "usefulness": use,
            "first_unsupported_claim": claim, "error_category": err}


def test_codebook_freeze_and_tamper_detection(study):
    st = store.codebook_state()
    assert not st["frozen"]
    store.freeze_codebook()
    assert store.codebook_state()["frozen"] and not store.codebook_state()["modified_since_freeze"]
    with pytest.raises(ValueError):
        store.freeze_codebook()  # cannot be re-frozen silently
    (study / "codebook.md").write_text(store.codebook_text() + "\nA sneaky edit after seeing results.", encoding="utf-8")
    assert store.codebook_state()["modified_since_freeze"]


def test_validation_requires_claim_and_category_when_not_faithful(study):
    _make_sample(study)
    with pytest.raises(ValueError):
        store.validate_label(_lab("x", f="unsupported"))
    store.validate_label(_lab("x", f="unsupported", err="invented_detail", claim="within 45 days"))


def test_blinding_the_annotator_view_has_no_system_information(study):
    _make_sample(study)
    for it in store.items().values():
        assert set(it) == {"id", "context", "evidence", "label", "explanation"}
    nxt = store.next_item("annotator1")
    assert "system" not in json.dumps(nxt) and "stratum" not in json.dumps(nxt)


def test_pilot_gate_locks_main_round_until_agreement_is_good(study):
    plan = _make_sample(study)
    # annotator 1 finishes the pilot; the next item is still pilot for annotator 2, but main is locked
    for i in plan["pilot"]:
        store.save_label("annotator1", _lab(i))
    nxt = store.next_item("annotator1")
    assert nxt["locked"] is True
    with pytest.raises(PermissionError):
        store.save_label("annotator1", _lab(plan["overlap"][0]))
    # annotator 2 disagrees a lot -> low alpha -> still locked
    rng = np.random.default_rng(3)
    for i in plan["pilot"]:
        f = ["faithful", "partial", "unsupported", "contradictory"][int(rng.integers(0, 4))]
        store.save_label("annotator2", _lab(i, f=f, err=None if f == "faithful" else "polarity_error", claim="" if f == "faithful" else "x"))
    g = store.pilot_gate()
    assert g["n"] == 6 and not g["passed"] or g["alpha"] is not None
    if not g["passed"]:
        with pytest.raises(ValueError):
            store.override_gate("no")  # a reason is mandatory
        store.override_gate("Pilot too small for a stable alpha; proceeding with documented override.")
        assert store.next_item("annotator1")["locked"] is False


def test_agreement_adjudication_and_results_round_trip(study):
    plan = _make_sample(study)
    store.override_gate("synthetic test override for the whole protocol")
    for i in plan["pilot"]:
        store.save_label("annotator1", _lab(i)); store.save_label("annotator2", _lab(i))
    for n, i in enumerate(plan["overlap"]):
        a = _lab(i)
        b = _lab(i) if n % 2 == 0 else _lab(i, f="partial", err="over_generalisation", claim="always")
        store.save_label("annotator1", a); store.save_label("annotator2", b)
    for ann in store.ANNOTATORS:
        for i in plan["solo"][ann]:
            store.save_label(ann, _lab(i, f="unsupported", err="invented_detail", claim="45 days", use=5))
    ag = store.agreement()
    assert ag["overlap_pre_adjudication"]["n"] == 6 and 0 <= ag["overlap_pre_adjudication"]["faithfulness"]["percent_agreement"] <= 1
    dis = store.disagreements()
    assert len(dis) == 3
    for d in dis:
        store.adjudicate(d["item"]["id"], _lab(d["item"]["id"], f="partial", err="over_generalisation", claim="always"), "annotators' lower rating wins")
    res = analysis.results()
    assert res["n_items"] == 18 and set(res["per_system"]) == {"tfidf", "legalbert-qa", "llm"}
    s = res["per_system"]["llm"]
    assert 0 <= s["faithful"] <= 1 and s["faithful_ci"][0] <= s["faithful"] <= s["faithful_ci"][1]
    assert res["error_taxonomy"]["invented_detail"]["counts"]
    assert "overlap_post_adjudication_vs_final" in res["agreement"]
    assert res["spearman_human_vs_comp"]["n"] >= 4
    # fluent-but-unfaithful dissociation is measured
    assert res["per_system"]["tfidf"]["fluent_but_unfaithful"] > 0


def test_sampler_strata_are_exclusive_and_seeded():
    # strata logic in isolation
    rare = {"Uncapped Liability"}
    assert sampling._stratum({"label": "Uncapped Liability", "tp": True}, rare) == "rare"
    assert sampling._stratum({"label": "Cap On Liability", "tp": True}, rare) == "tp"
    assert sampling._stratum({"label": "Cap On Liability", "tp": False}, rare) == "fp"
    rows = [{"doc_id": f"d{i%5}", "label": "x"} for i in range(40)]
    a = sampling._pick(rows, 8, np.random.default_rng(1))
    b = sampling._pick(rows, 8, np.random.default_rng(1))
    assert a == b and len(a) == 8
    from collections import Counter
    assert max(Counter(r["doc_id"] for r in a).values()) <= 2  # per-document cap


def test_fresh_sample_roundtrip_and_agreement(tmp_path, monkeypatch):
    monkeypatch.setattr(fresh, "FRESH", tmp_path / "fresh")
    tos = ("1. Terms\n\nWe may terminate your account at any time without notice. Any dispute will be resolved by binding arbitration. "
           "You agree to be bound by these terms by using the service. These terms are governed by the laws of California. ") * 6
    d = fresh.add_doc("Example ToS", tos, "https://example.invalid", "2026-02-01")
    assert d["n_units"] >= 4
    with pytest.raises(ValueError):
        fresh.add_doc("again", tos)  # duplicates are refused
    us = fresh.units(d["id"])
    for k, u in enumerate(us[:12]):
        lab = [1] if k % 3 == 0 else []
        fresh.save_label("annotator1", d["id"], u["i"], lab)
        fresh.save_label("annotator2", d["id"], u["i"], lab if k % 4 else [])
    ag = fresh.agreement()
    assert ag["n_units_both"] == min(12, len(us)) and "per_label" in ag
    ex = fresh.export_units()
    assert ex and all("text" in r and "labels" in r for r in ex)
    assert fresh.progress()["docs"][0]["annotator1"] == min(12, len(us))


# ------------------------------------------------------------------ scaled-down sampler + Indian sample
def _pool_rows(system: str) -> list[dict]:
    rows = []
    for i in range(120):
        ctx = f"Sentence {i}. We are not liable for any loss. Next."
        a = ctx.index("not liable")
        rows.append({"system": system, "doc_id": f"g{i % 15}", "uid": f"{system}-{i}", "data": "indian-sample" if i % 3 == 0 else "unfair-tos",
                     "label": "Arbitration" if i % 10 == 0 else "Limitation of liability", "score": 0.6, "tp": i % 2 == 0, "context": ctx,
                     "evidence": [[a, a + 10]], "evidence_text": ["not liable"], "explanation": "x", "auto": {"comp": 0.1, "suff": 0.2}})
    return rows


def test_pick_mixed_reserves_india_share_and_tops_up():
    pool = _pool_rows("tfidf")
    got = sampling.pick_mixed([r for r in pool if r["label"] != "Arbitration"], 10, np.random.default_rng(0))
    assert len(got) == 10 and sum(r["data"] == "indian-sample" for r in got) >= 4  # ceil(0.4 * 10)
    only_public = [r for r in pool if r["data"] == "unfair-tos"]
    assert len(sampling.pick_mixed(only_public, 10, np.random.default_rng(0))) == 10  # no Indian rows -> all from the public pool
    only_india = [r for r in pool if r["data"] == "indian-sample"]
    assert len(sampling.pick_mixed(only_india, 12, np.random.default_rng(0), per_doc_cap=3)) == 12  # tops up from the same pool


def test_sampler_builds_the_scaled_down_study(study, monkeypatch):
    monkeypatch.setattr(sampling, "load_flagged", lambda s, pool="utos": _pool_rows(s))
    monkeypatch.setattr(sampling, "rare_labels", lambda pool="cuad": {"Arbitration"})
    plan = sampling.build(seed=7)
    assert plan["n_main"] == 50 and plan["n_pilot"] == 10 and plan["n_overlap"] == 20 and plan["n_solo"] == {"annotator1": 15, "annotator2": 15}
    key, items = store.key(), store.items()
    assert len(items) == 60 and all(set(i) == {"id", "context", "evidence", "label", "explanation"} for i in items.values())
    p = store.plan()
    main = [i for i in key if i not in set(p["pilot"])]
    for s in ("tfidf", "legalbert"):
        strata = [key[i]["stratum"] for i in main if key[i]["system"] == s]
        assert (strata.count("tp"), strata.count("fp"), strata.count("rare")) == (13, 8, 4)
    assert all(k["auto_valid"] for k in key.values())  # evidence text matches the displayed context
    assert plan["n_by_data"].get("indian-sample", 0) >= 15 and plan["pool"] == "utos"
    # both annotators see every pilot and overlap item; solo items are disjoint
    assert set(p["solo"]["annotator1"]).isdisjoint(p["solo"]["annotator2"]) and not set(p["overlap"]) & set(p["pilot"])
    with pytest.raises(ValueError):
        sampling.build(seed=7)  # an existing sample is never silently rebuilt


def test_sampler_refuses_when_there_are_no_predictions(study, monkeypatch):
    monkeypatch.setattr(sampling, "load_flagged", lambda s, pool="utos": [])
    with pytest.raises(ValueError, match="collect_utos_preds"):
        sampling.build()


def test_collector_context_for_public_and_indian_units():
    from src.experiments.collect_utos_preds import context_for

    pub = {"data": "unfair-tos", "text": " we may terminate you . \n", "prev": "intro sentence .", "next": "next one ."}
    i = pub["text"].index("terminate")
    ctx, ev = context_for(pub, [(i, i + 9)])
    assert ctx == "intro sentence . we may terminate you . next one ." and ctx[ev[0][0] : ev[0][1]] == "terminate"
    doc = "Heading\n\n" + "Filler sentence about nothing in particular. " * 20 + "\nYou waive all claims against us.\n" + "More filler text here. " * 20
    s = doc.index("You waive")
    ind = {"data": "indian-sample", "doc_text": doc, "start": s, "end": s + len("You waive all claims against us.")}
    ctx, ev = context_for(ind, [(s + 4, s + 9)])
    assert ctx[ev[0][0] : ev[0][1]] == "waive" and "You waive all claims" in ctx and not ctx.startswith(" ")


def test_indian_sample_kinds_regions_and_export(tmp_path, monkeypatch):
    monkeypatch.setattr(fresh, "FRESH", tmp_path / "fresh")
    gcc = ("1. Payment\n\nThe Contractor shall be paid within 60 days of the Engineer's certificate. The Employer may withhold any sum it considers due. "
           "Any dispute shall be referred to the Dispute Review Board and thereafter to arbitration under the Arbitration and Conciliation Act, 1996. ") * 6
    d = fresh.add_doc("Model GCC", gcc, "https://example.invalid/gcc", "2025-06-01", kind="government-contract", region="india")
    assert d["kind"] == "government-contract" and d["region"] == "india"
    for bad in ({"kind": "tweet"}, {"region": "mars"}):
        with pytest.raises(ValueError):
            fresh.add_doc("x", gcc + " different", **bad)
    for u in fresh.units(d["id"])[:6]:
        fresh.save_label("annotator1", d["id"], u["i"], [5])
    prog = fresh.progress()
    assert prog["docs_by_kind"] == {"government-contract": 1} and prog["docs"][0]["region"] == "india"
    ex = fresh.export_units()
    assert ex and all(r["kind"] == "government-contract" and r["region"] == "india" for r in ex)
    # legacy records without kind/region still load as Indian consumer ToS
    docs = fresh.docs()
    for r in docs:
        r.pop("kind"); r.pop("region")
    (tmp_path / "fresh" / "docs.json").write_text(json.dumps(docs), encoding="utf-8")
    assert fresh.progress()["docs"][0]["kind"] == "consumer-tos"


def test_study_api_sends_undefined_statistics_as_null_instead_of_failing(monkeypatch):
    """A constant rating makes a correlation NaN; strict JSON cannot carry NaN, which used to be an HTTP 500 and a blank Results screen."""
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from src.serve import study_api

    monkeypatch.setattr(study_api.analysis, "results", lambda: {"rho": float("nan"), "ci": [float("inf"), 0.2], "n": 4, "ok": True})
    monkeypatch.setattr(study_api.fresh, "agreement", lambda: {"per_label": {"Arbitration": {"kappa": float("nan"), "positives_a1": 0}}})
    app = FastAPI()
    app.include_router(study_api.router, prefix="/api")
    c = TestClient(app)
    r = c.get("/api/study/results")
    assert r.status_code == 200 and r.json() == {"rho": None, "ci": [None, 0.2], "n": 4, "ok": True}
    r = c.get("/api/fresh/agreement")
    assert r.status_code == 200 and r.json()["per_label"]["Arbitration"]["kappa"] is None


def _tos(place: str) -> str:
    return ("1. Terms\n\nWe may terminate your account at any time without notice. Any dispute will be resolved by binding arbitration. "
            f"You agree to be bound by these terms by using the service. These terms are governed by the laws of {place}. ") * 6


def test_a_wrongly_added_document_can_be_removed_with_its_marks_and_nothing_else(tmp_path, monkeypatch):
    monkeypatch.setattr(fresh, "FRESH", tmp_path / "fresh")
    wrong = fresh.add_doc("Template", _tos("California"), region="other")
    right = fresh.add_doc("Real terms", _tos("Karnataka"))
    for who in ("annotator1", "annotator2"):
        for d in (wrong, right):
            fresh.save_label(who, d["id"], fresh.units(d["id"])[0]["i"], [1])
    out = fresh.remove_doc(wrong["id"])
    assert out == {"removed": wrong["id"], "marks_removed": 2}
    assert [d["id"] for d in fresh.docs()] == [right["id"]]
    assert not fresh.doc_labels(wrong["id"], "annotator1") and not fresh.doc_labels(wrong["id"], "annotator2")
    assert len(fresh.doc_labels(right["id"], "annotator1")) == 1 and len(fresh.doc_labels(right["id"], "annotator2")) == 1  # untouched
    assert fresh.progress()["n_units_labelled_a1"] == 1
    with pytest.raises(KeyError):
        fresh.remove_doc(wrong["id"])
    fresh.add_doc("Template", _tos("California"), region="other")  # it can be added again, marks start empty
    assert len(fresh.docs()) == 2


def test_removing_a_document_is_refused_once_the_study_items_are_picked(tmp_path, monkeypatch):
    from fastapi import FastAPI
    from fastapi.testclient import TestClient

    from src.serve import study_api

    monkeypatch.setattr(fresh, "FRESH", tmp_path / "fresh")
    d = fresh.add_doc("Terms", _tos("Karnataka"))
    app = FastAPI()
    app.include_router(study_api.router, prefix="/api")
    c = TestClient(app)
    monkeypatch.setattr(study_api.store, "plan", lambda: {"seed": 1})
    r = c.delete(f"/api/fresh/docs/{d['id']}")
    assert r.status_code == 409 and "no longer be removed" in r.json()["detail"] and fresh.docs()
    monkeypatch.setattr(study_api.store, "plan", lambda: None)
    assert c.delete("/api/fresh/docs/nope").status_code == 404
    assert c.delete(f"/api/fresh/docs/{d['id']}").status_code == 200 and not fresh.docs()


def test_indian_sample_categories_come_with_plain_names_and_definitions_in_every_language():
    """The Indian-documents page shows the eight categories in Simple English and Hindi: each one needs a name and a definition in both."""
    from src.data.labels import UTOS_DEFS, UTOS_LABELS
    from src.serve import study_api

    labels = study_api.fresh_meta()["labels"]
    assert [x["name"] for x in labels] == UTOS_LABELS
    for x in labels:
        assert x["definition"] == UTOS_DEFS[x["name"]]
        for lang in ("simple", "hi"):
            tr = x["i18n"][lang]
            assert tr["display"].strip() and tr["definition"].strip() and tr["gist"].strip(), (x["name"], lang)
        assert re.search(r"[ऀ-ॿ]", x["i18n"]["hi"]["definition"]), x["name"]
        assert x["i18n"]["simple"]["definition"] != x["definition"], x["name"]  # plain words, not a copy of the legal definition


# ------------------------------------------------------------------ live comparison of the checker with the marks
class _StubSystem:
    """Stands in for the real checker: very sure about arbitration, a little unsure about liability."""

    def proba(self, texts):
        P = np.zeros((len(texts), 8))
        for i, t in enumerate(texts):
            if "arbitration" in t.lower():
                P[i, 7] = 0.9
            if "liable" in t.lower():
                P[i, 0] = 0.3
        return P

    def threshold_vector(self, preset):
        return np.full(8, 0.5 if preset == "balanced" else 0.2)


class _StubRegistry:
    import threading as _t

    gpu_lock = _t.Lock()

    def status(self):
        return {"consumer": {"tfidf": {"available": True}, "legalbert": {"available": False, "reason": "no checkpoint"}}}

    def tfidf_utos(self):
        return _StubSystem()


_SENTENCES = [
    "Any dispute under these terms shall be settled by arbitration in Mumbai.",
    "The company shall not be liable for any loss that the user suffers.",
    "The user may cancel the subscription at any time from the settings page.",
    "Payment is due within thirty days of the invoice date for every order.",
    "Customer support is available on weekdays between nine in the morning and six.",
    "The app stores the name and the phone number of the user to deliver orders.",
    "Delivery usually takes three to five working days after the order is placed.",
    "Refunds are paid to the original payment method within seven working days.",
]


def test_the_checker_is_compared_with_the_marks_as_they_stand_right_now(tmp_path, monkeypatch):
    from src.study import compare

    monkeypatch.setattr(fresh, "FRESH", tmp_path / "fresh")
    d = fresh.add_doc("Shop terms", " ".join(_SENTENCES))
    marks = {0: [7], 1: [0]}  # arbitration, limitation of liability; every other sentence is marked fair
    us = fresh.units(d["id"])
    assert len(us) == len(_SENTENCES)
    for k, u in enumerate(us):
        fresh.save_label("annotator1", d["id"], u["i"], marks.get(k, []))
    reg = _StubRegistry()

    wide = compare.compare("tfidf", "annotator1", "thorough", registry=reg)  # flags at 0.2: both categories are found
    assert wide["n_units"] == len(_SENTENCES) and wide["n_docs"] == 1
    assert wide["per_label"]["Arbitration"] | {} == {"marked": 1, "flagged": 1, "both": 1, "missed": 0, "extra": 0, "precision": 1.0, "recall": 1.0, "f1": 1.0}
    assert wide["per_label"]["Limitation of liability"]["both"] == 1 and wide["any"]["agree"] == 1.0 and wide["n_missed"] == 0 and wide["n_extra"] == 0

    tight = compare.compare("tfidf", "annotator1", "balanced", registry=reg)  # flags at 0.5: the unsure liability flag disappears
    assert tight["per_label"]["Limitation of liability"]["missed"] == 1 and tight["per_label"]["Limitation of liability"]["recall"] == 0.0
    assert tight["any"]["recall"] == 0.5 and tight["any"]["precision"] == 1.0 and tight["n_missed"] == 1
    assert tight["missed"][0]["marked"] == ["Limitation of liability"] and tight["missed"][0]["flagged"] == []
    assert tight["macro_f1"] == 0.5  # the two marked categories score 1.0 and 0.0

    fresh.save_label("annotator1", d["id"], us[4]["i"], [7])  # now one more mark the checker does not share
    again = compare.compare("tfidf", "annotator1", "thorough", registry=reg)
    assert again["per_label"]["Arbitration"]["missed"] == 1 and again["n_missed"] == 1  # the numbers moved with the marks

    other = compare.compare("tfidf", "annotator2", "thorough", registry=reg)
    assert other["available"] and other["n_units"] == 0  # nobody has marked anything as person 2
    assert compare.compare("legalbert", "annotator1", "thorough", registry=reg) == {"system": "legalbert", "preset": "thorough", "annotator": "annotator1", "available": False, "reason": "no checkpoint"}
    with pytest.raises(ValueError):
        compare.compare("tfidf", "annotator1", "reckless", registry=reg)
    with pytest.raises(ValueError):
        compare.compare("llm", "annotator1", "balanced", registry=reg)
