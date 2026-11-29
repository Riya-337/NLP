"""Offline machine translation: protection, numeral guard, caching, limits, lazy one-at-a-time loading, API.
Almost everything uses a fake engine, so no model is needed (and none is loaded); the real-model tests skip themselves when a model is missing."""
import os
from types import SimpleNamespace

import pytest

from src.eval.mt_metrics import chrf
from src.mt import engine as E


class FakeEngine:
    """Stands in for MTEngine: 'translates' by upper-casing, optionally dropping the first placeholder."""

    def __init__(self, drop_first_placeholder=False, protect=True, garble_digits=False):
        self.spec = SimpleNamespace(repo="fake/model", code="xx", protect=protect)
        self.garble_digits = garble_digits
        self.quantized = False
        self.calls = 0
        self.drop = drop_first_placeholder
        self.closed = False
        self.up = True

    def alive(self):
        return self.up

    def close(self):
        self.closed = True

    def translate_sentences(self, sents, **kw):
        self.calls += 1
        out = [s.upper() for s in sents]
        if self.garble_digits:  # a model that mangles digits unless they are masked
            out = [o.replace("500", "50") if "X" not in o else o for o in out]
        if self.drop:
            out = [o.replace("X1", "", 1) for o in out]
        return out


@pytest.fixture(autouse=True)
def _no_memory_guard(monkeypatch):
    """The memory guard looks at the REAL machine; tests that are not about it must not depend on how busy the machine is right now."""
    monkeypatch.setenv("CRISK_MT_MIN_FREE_MB", "0")


@pytest.fixture()
def cache_dir(tmp_path, monkeypatch):
    monkeypatch.setattr(E, "CACHE_DIR", tmp_path / "mt_cache")
    return tmp_path / "mt_cache"


def test_chrf_basics():
    assert chrf(["abcdef"], ["abcdef"]) == 100.0
    assert chrf(["xyzxyz"], ["abcdef"]) == 0.0
    assert 0 < chrf(["abcdex"], ["abcdef"]) < 100
    assert chrf(["अनुबंध समाप्त"], ["अनुबंध समाप्त"]) == 100.0  # Devanagari works at character level
    assert chrf(["abc def"], ["abcdef"]) == chrf(["abcdef"], ["abcdef"])  # whitespace is ignored


def test_protect_masks_amounts_acts_places_numbers_and_forces_terms():
    t = "Liability shall not exceed Rs. 1,000 under the Arbitration and Conciliation Act, 1996; the seat of arbitration shall be Bengaluru, with 30 days notice."
    masked, mp = E.protect(t)
    reps = {v[0]: v[1] for v in mp.values()}
    assert reps["Rs. 1,000"] == reps["Arbitration and Conciliation Act, 1996"] == reps["Bengaluru"] == reps["30"] == "span"
    assert reps["मध्यस्थता"] == reps["दायित्व"] == "term"  # legal terms forced to their Hindi equivalents (दायित्व: the word expert legal Hindi uses, see hindi_terms_check)
    assert "Rs." not in masked and "Bengaluru" not in masked and "1996" not in masked
    # nothing is protected twice: the amount's digits are not also masked as a bare number
    assert len(set(mp)) == len(mp)
    plain, mp2 = E.protect(t, terms=False)
    assert all(kind == "span" for _, kind in mp2.values())


def test_restore_puts_originals_back_even_when_the_model_transliterates_the_marker():
    masked, mp = E.protect("Pay Rs. 500 within 30 days in Mumbai.")
    toks = sorted(mp)
    garbled = " ".join(f"एक्स {t[1:]}" if i % 2 else t for i, t in enumerate(toks))  # "एक्स 2" / "X1"
    text, appended, dropped = E.restore(garbled, mp)
    assert appended == [] and dropped == [] and "Rs. 500" in text and "Mumbai" in text and "30" in text
    # a model that drops every marker: each dropped FACT is put back verbatim in a bracketed note, none is invented
    text2, appended2, _ = E.restore("कुछ भी नहीं", mp)
    assert sorted(appended2) == sorted(v for v, k in mp.values() if k == "span") and f"[{E.MARK}:" in text2
    assert all(v in text2 for v in appended2)
    # X1 must not be confused with X12; dropped legal terms are reported, not appended
    big = {f"X{i}": (f"v{i}", "span" if i == 5 else "term") for i in range(1, 13)}
    out, appended3, dropped3 = E.restore("X12 and X1", big)
    assert out.startswith("v12 and v1") and appended3 == ["v5"] and len(dropped3) == 9


def test_restore_removes_markers_the_model_invented():
    masked, mp = E.protect("Pay Rs. 500 in Mumbai.")
    text, appended, _ = E.restore("X1 में X2 को भुगतान X22 करें", mp)
    assert "X22" not in text and "Rs. 500" in text and "Mumbai" in text and appended == []


def test_numeral_guard_handles_devanagari_digits_and_separators():
    assert E.numbers("Rs. 1,000 and 30 days; 2.5%") == {"1000", "30", "2.5"}
    assert E.missing_numbers("fee of Rs. 1,000 within 30 days", "३० दिनों में 1000 रुपये") == []
    assert E.missing_numbers("fee of Rs. 1,000 within 30 days", "३० दिनों में") == ["1000"]


def test_sentence_splitting_keeps_legal_abbreviations_together():
    s = E.split_sentences("Acme Inc. shall pay under Section No. 5. The seat shall be Mumbai.")
    assert len(s) == 2 and s[0].startswith("Acme Inc. shall pay")


def test_translate_text_caches_limits_and_warns(cache_dir):
    eng = FakeEngine()
    r1 = E.translate_text(eng, "You may leave within 30 days. Pay Rs. 500.")
    assert r1["translation"] and r1["cached"] is False and r1["sentences"] == 2 and r1["model"] == "fake/model"
    assert "Rs. 500" in r1["translation"] and "30" in r1["translation"]  # masked spans come back verbatim (the fake upper-cases the rest)
    calls = eng.calls
    r2 = E.translate_text(eng, "You may leave within 30 days. Pay Rs. 500.")
    assert r2["cached"] is True and eng.calls == calls and r2["translation"] == r1["translation"]
    with pytest.raises(ValueError):
        E.translate_text(eng, "   ")
    with pytest.raises(ValueError, match="limit"):
        E.translate_text(eng, "word " * (E.MAX_CHARS // 4))
    bad = E.translate_text(FakeEngine(drop_first_placeholder=True), "Pay within 45 days.", use_cache=False)
    assert bad["appended_facts"] == ["45"] and f"[{E.MARK}: 45]" in bad["translation"] and bad["missing_numbers"] == []  # the dropped number is put back and reported


def test_registry_loads_lazily_keeps_one_model_ends_workers_and_refuses_unknown_or_disabled(monkeypatch):
    from src.serve.registry import Registry

    made = []

    class Spy(FakeEngine):
        def __init__(self, spec, **kw):
            super().__init__()
            self.code = spec.code
            made.append(self)

    monkeypatch.setattr(E, "MTProcess", Spy)
    monkeypatch.setitem(E.SPECS, "xx", E.Spec("xx", "Test", "Test", "fake/xx", 1))
    reg = Registry()
    assert made == []  # constructing the registry starts nothing
    a = reg.mt("hi")
    assert reg.mt("hi") is a and len(made) == 1  # one worker, reused
    reg.mt("xx")
    assert a.closed and [k for k in reg._objs if k.startswith("mt:")] == ["mt:xx"]  # opening another language ENDED the first worker
    b = reg._objs["mt:xx"]
    b.up = False  # the worker died (timeout/crash): the next request starts a fresh one instead of failing forever
    c = reg.mt("xx")
    assert c is not b and b.closed and len(made) == 3
    with pytest.raises(E.MTUnavailable, match="No offline translation"):
        reg.mt("zz")
    monkeypatch.setenv("CRISK_ENABLE_MT", "0")
    with pytest.raises(E.MTUnavailable, match="switched off"):
        reg.mt("hi")


def test_idle_release_ends_the_worker_process():
    """The reaper must END the worker (a process exit is what returns memory to the OS; dropping a Python reference does not)."""
    from src.serve.registry import Registry

    f = FakeEngine()
    Registry._close(f)
    assert f.closed
    Registry._close(object())  # objects without close() (TF-IDF, BERT) are left alone, not an error


def test_registry_reaper_treats_mt_as_heavy():
    from src.serve import registry

    assert any("mt:".startswith(h) or h == "mt:" for h in registry._HEAVY)  # idle models are released like Legal-BERT


def test_missing_model_gives_an_actionable_message(monkeypatch, tmp_path):
    monkeypatch.setattr(E, "MODELS_DIR", tmp_path)
    with pytest.raises(E.MTUnavailable, match="download_mt.py marian-hi"):
        E.MTEngine(E.SPECS["hi"])


def test_api_status_translate_errors_and_validation(monkeypatch, cache_dir):
    from fastapi.testclient import TestClient

    from src.serve import app as appmod

    c = TestClient(appmod.app)
    st = c.get("/api/mt/status").json()
    assert st["enabled"] and st["max_chars"] == E.MAX_CHARS and st["languages"][0]["code"] == "hi" and "available" in st["languages"][0]
    assert c.post("/api/translate", json={"text": "hello world", "target": "zz"}).status_code == 503
    refused = c.post("/api/translate", json={"text": "hello world", "target": "ta"})  # Tamil was removed: Hindi is the only language offered
    assert refused.status_code == 503 and "Available: hi" in refused.text
    assert c.post("/api/translate", json={"text": "", "target": "hi"}).status_code == 422
    monkeypatch.setattr(appmod.REGISTRY, "mt", lambda lang, engine=None: FakeEngine())
    assert c.post("/api/translate", json={"text": "word " * 700, "target": "hi"}).status_code == 400  # over the limit, model never asked
    ok = c.post("/api/translate", json={"text": "Pay Rs. 500 in 10 days.", "target": "hi"})
    assert ok.status_code == 200 and "Rs. 500" in ok.json()["translation"]


@pytest.mark.skipif(not E.is_cached(E.SPECS["hi"]), reason="Hindi model not downloaded (python scripts/download_mt.py hi)")
def test_real_hindi_model_end_to_end_keeps_amounts_and_places(cache_dir):
    eng = E.MTEngine(E.SPECS["hi"], threads=2)
    r = E.translate_text(eng, "The seat of arbitration shall be Bengaluru and liability shall not exceed Rs. 1,000.", use_cache=False)
    assert any("ऀ" <= ch <= "ॿ" for ch in r["translation"])  # Hindi came out
    assert "Rs. 1,000" in r["translation"] and "Bengaluru" in r["translation"], r  # the protected spans survived verbatim
    assert r["missing_numbers"] == []  # nothing numeric was lost (anything the model dropped was appended and listed in appended_facts)


@pytest.mark.skipif(not E.is_cached(E.SPECS["hi"]), reason="Hindi model not downloaded (python scripts/download_mt.py hi)")
def test_worker_process_translates_and_gives_its_memory_back(cache_dir):
    """The real thing, end to end: spawn the worker, translate, end it. After close() the process is gone."""
    p = E.MTProcess(E.SPECS["hi"], threads=2)
    try:
        assert p.alive()
        r = E.translate_text(p, "The seat of arbitration shall be Bengaluru and liability shall not exceed Rs. 1,000.", use_cache=False)
        assert any("\u0900" <= ch <= "\u097f" for ch in r["translation"]) and "Bengaluru" in r["translation"] and "Rs. 1,000" in r["translation"]
        pid = p._p.pid
    finally:
        p.close()
    assert not p.alive() and p._p.returncode is not None, pid
    with pytest.raises(E.MTUnavailable):
        p.translate_sentences(["hello"])


# ------------------------------------------------------------------------------------ several models; Hindi is the one language offered
@pytest.fixture
def second_language(monkeypatch):
    """The app offers Hindi only (see LANG_INFO), but the engine itself is language-generic: add Tamil, which NLLB can write, to test that machinery."""
    monkeypatch.setitem(E.LANG_INFO, "ta", ("Tamil", "தமிழ்"))
    monkeypatch.setitem(E.MODELS["nllb"].targets, "ta", "tam_Taml")


def test_best_model_is_the_better_installed_one_else_the_one_to_download(monkeypatch):
    nllb, marian = E.MODELS["nllb"], E.MODELS["marian-hi"]
    monkeypatch.setattr(E, "is_cached", lambda s: s.key in installed)
    installed = {"nllb", "marian-hi"}
    assert E.best("hi") is nllb  # NLLB preferred where installed
    installed = {"marian-hi"}
    assert E.best("hi") is marian  # fall back to the small model
    installed = set()
    assert E.best("hi") is nllb and E.best("zz") is None


def test_only_hindi_is_offered_and_both_models_serve_it():
    """Tamil and the other eight NLLB languages were removed: nothing in this project can check them, so they are not offered."""
    assert set(E.LANG_INFO) == set(E.MODELS["nllb"].targets) == set(E.MODELS["marian-hi"].targets) == {"hi"}
    assert E.supported_languages() == ["hi"]
    assert E.best("ta") is None and E.best("mr") is None
    assert E.MODELS["nllb"].licence == "CC-BY-NC-4.0"  # non-commercial: stated, never hidden


def test_status_lists_the_language_with_its_engine_and_availability(monkeypatch):
    monkeypatch.setattr(E, "is_cached", lambda s: s.key == "marian-hi")
    st = {r["code"]: r for r in E.status()}
    assert set(st) == {"hi"}
    assert st["hi"]["available"] and st["hi"]["engine"] == "marian-hi"
    assert {m["key"]: m["installed"] for m in E.models_status()} == {"nllb": False, "marian-hi": True}


def test_status_of_a_language_only_the_big_model_covers(monkeypatch, second_language):
    monkeypatch.setattr(E, "is_cached", lambda s: s.key == "marian-hi")
    ta = {r["code"]: r for r in E.status()}["ta"]
    assert not ta["available"] and ta["engine"] == "nllb" and ta["size_mb"] > 2000


def test_language_is_passed_through_and_forced_terms_are_hindi_only(cache_dir, second_language):
    seen = {}

    class Spy(FakeEngine):
        def translate_sentences(self, sents, **kw):
            seen["lang"], seen["sents"] = kw.get("lang"), list(sents)
            return [s.upper() for s in sents]

    text = "Disputes go to arbitration in Chennai."
    E.translate_text(Spy(), text, lang="hi", use_cache=False)
    assert seen["lang"] == "hi" and "arbitration" not in seen["sents"][0]  # the Hindi term is forced: masked before translation
    E.translate_text(Spy(), text, lang="ta", use_cache=False)
    assert seen["lang"] == "ta" and "arbitration" in seen["sents"][0].lower() and "Chennai" not in seen["sents"][0]  # places are protected in every language, terms are not
    # the cache is per language: the same text in two languages never collides
    a = E.translate_text(Spy(), "Pay within 10 days.", lang="hi")
    b = E.translate_text(Spy(), "Pay within 10 days.", lang="ta")
    assert a["cached"] is False and b["cached"] is False and b["language"] == "ta"


def test_engine_can_be_forced_to_the_light_model(monkeypatch, second_language):
    from src.serve.registry import Registry

    monkeypatch.setattr(E, "is_cached", lambda s: True)
    assert E.best("hi").key == "nllb" and E.best("hi", "marian-hi").key == "marian-hi"
    assert E.best("ta", "marian-hi") is None  # the light model does not cover Tamil
    st = {r["code"]: r for r in E.status()}
    hi = st["hi"]["engines"]
    assert [e["key"] for e in hi] == ["nllb", "marian-hi"] and hi[0]["memory_mb"] > hi[1]["memory_mb"] > 0  # the user can see what each costs
    assert [e["key"] for e in st["ta"]["engines"]] == ["nllb"]

    made = []

    class Spy(FakeEngine):
        def __init__(self, spec, **kw):
            super().__init__()
            made.append(spec.key)

    monkeypatch.setattr(E, "MTProcess", Spy)
    reg = Registry()
    reg.mt("hi", "marian-hi")
    reg.mt("hi")  # the better one: the light worker is ended first, one model at a time
    reg.mt("ta")  # same worker as Hindi: NLLB serves all its languages
    assert made == ["marian-hi", "nllb"] and [k for k in reg._objs if k.startswith("mt:")] == ["mt:nllb"]


def test_a_model_without_masking_is_retried_with_masking_when_a_figure_changes(cache_dir):
    """NLLB runs unmasked (measured: masking lowers its chrF); the numeral guard is the safety net, not a hope."""
    bare = FakeEngine(protect=False, garble_digits=True)
    r = E.translate_text(bare, "Pay Rs. 500 on time.", use_cache=False)
    assert r["protection"] == "retried" and "Rs. 500" in r["translation"] and r["missing_numbers"] == []
    clean = FakeEngine(protect=False)
    r2 = E.translate_text(clean, "Pay Rs. 500 on time.", use_cache=False)
    assert r2["protection"] == "off" and r2["missing_numbers"] == []  # no needless second pass
    masked = E.translate_text(FakeEngine(protect=True), "Pay Rs. 500 on time.", use_cache=False)
    assert masked["protection"] == "on"
    assert E.MODELS["nllb"].protect is False and E.MODELS["marian-hi"].protect is True
    # the retry is cached too: the same text is not translated twice
    first = E.translate_text(bare, "Pay Rs. 500 within 10 days.")
    calls = bare.calls
    again = E.translate_text(bare, "Pay Rs. 500 within 10 days.")
    assert again["cached"] and bare.calls == calls and again["protection"] == first["protection"] == "retried"


@pytest.mark.skipif(os.environ.get("CRISK_TEST_NLLB") != "1" or not E.is_cached(E.MODELS["nllb"]),
                    reason="heavy (~2 GB while it runs): set CRISK_TEST_NLLB=1 with NLLB installed (python scripts/download_mt.py nllb)")
def test_real_nllb_worker_translates_hindi_with_figures_intact(cache_dir):
    p = E.MTProcess(E.MODELS["nllb"], threads=2)
    try:
        text = "The seat of arbitration shall be Bengaluru and liability shall not exceed Rs. 1,000 within 30 days."
        hi = E.translate_text(p, text, lang="hi", use_cache=False)
        assert any("ऀ" <= c <= "ॿ" for c in hi["translation"])
        assert hi["missing_numbers"] == [] and hi["model"].endswith("nllb-200-distilled-600M")
        assert "Rs. 1,000" in hi["translation"] or "1,000" in hi["translation"]
    finally:
        p.close()
    assert not p.alive()


# ------------------------------------------------------------------------------------------------- memory guard
def _spy_registry(monkeypatch):
    from src.serve.registry import Registry

    made = []

    class Spy(FakeEngine):
        def __init__(self, spec, **kw):
            super().__init__()
            self.spec = spec
            made.append(spec.key)

    monkeypatch.setattr(E, "MTProcess", Spy)
    monkeypatch.setattr(E, "is_cached", lambda s: True)
    return Registry(), made


def test_memory_guard_falls_back_to_the_lighter_model_when_the_big_one_does_not_fit(monkeypatch):
    monkeypatch.delenv("CRISK_MT_MIN_FREE_MB", raising=False)
    reg, made = _spy_registry(monkeypatch)
    nllb, marian = E.MODELS["nllb"], E.MODELS["marian-hi"]
    assert E.memory_needed_mb(nllb) > E.memory_needed_mb(marian) > 0
    monkeypatch.setattr(E, "available_mb", lambda: 5000)
    reg.mt("hi")
    assert made == ["nllb"]  # plenty of room: the better model
    reg2, made2 = _spy_registry(monkeypatch)
    monkeypatch.setattr(E, "available_mb", lambda: (E.memory_needed_mb(nllb) + E.memory_needed_mb(marian)) / 2)  # fits Marian, not NLLB
    eng = reg2.mt("hi")
    assert made2 == ["marian-hi"] and eng.spec.key == "marian-hi"


def test_memory_guard_refuses_clearly_when_nothing_fits_and_when_a_model_was_forced(monkeypatch, second_language):
    monkeypatch.delenv("CRISK_MT_MIN_FREE_MB", raising=False)
    reg, made = _spy_registry(monkeypatch)
    monkeypatch.setattr(E, "available_mb", lambda: 300)
    with pytest.raises(E.MTUnavailable, match=r"Not enough free memory.*300 MB available") as e:
        reg.mt("hi")
    assert "Light model" not in str(e.value)  # even the Light model would not fit: do not point at it
    with pytest.raises(E.MTUnavailable, match="Not enough free memory") as e:
        reg.mt("ta")
    assert "Light model" not in str(e.value)  # Tamil has no lighter model at all
    monkeypatch.setattr(E, "available_mb", lambda: E.memory_needed_mb(E.MODELS["marian-hi"]) - 10)  # even the Light model does not fit
    with pytest.raises(E.MTUnavailable, match="Not enough free memory") as e:
        reg.mt("hi", "marian-hi")  # a forced model is never swapped for another one
    assert "Light model" not in str(e.value)  # ...and the message does not suggest the choice that was already made
    # forced to the heavy model while the light one would fit: say so
    monkeypatch.setattr(E, "available_mb", lambda: (E.memory_needed_mb(E.MODELS["nllb"]) + E.memory_needed_mb(E.MODELS["marian-hi"])) / 2)
    with pytest.raises(E.MTUnavailable, match="Light model needs less memory") as e:
        reg.mt("hi", "nllb")
    assert made == []  # a refused request starts nothing


def test_memory_guard_does_not_apply_to_a_worker_that_is_already_running_and_can_be_switched_off(monkeypatch):
    reg, made = _spy_registry(monkeypatch)
    monkeypatch.setenv("CRISK_MT_MIN_FREE_MB", "0")  # 0 = no guard
    monkeypatch.setattr(E, "available_mb", lambda: 1)
    reg.mt("hi")
    assert made == ["nllb"]
    monkeypatch.delenv("CRISK_MT_MIN_FREE_MB")
    reg.mt("hi")  # already resident: no new process, so no memory check
    assert made == ["nllb"]
    monkeypatch.setattr(E, "available_mb", lambda: None)  # unknown memory never blocks translation
    reg3, made3 = _spy_registry(monkeypatch)
    reg3.mt("hi")
    assert made3 == ["nllb"]


def test_api_reports_when_a_lighter_model_answered(monkeypatch, cache_dir):
    from fastapi.testclient import TestClient

    from src.serve import app as appmod

    light = FakeEngine()
    light.spec = E.MODELS["marian-hi"]
    monkeypatch.setattr(appmod.REGISTRY, "mt", lambda lang, engine=None: light)
    monkeypatch.setattr(E, "is_cached", lambda s: True)
    r = TestClient(appmod.app).post("/api/translate", json={"text": "Pay Rs. 500 in 10 days.", "target": "hi"}).json()
    assert r["note"] == "lighter-model-used-because-memory-is-low"  # the best model for Hindi is NLLB, the answer came from Marian
    forced = TestClient(appmod.app).post("/api/translate", json={"text": "Pay Rs. 500 in 10 days.", "target": "hi", "engine": "marian-hi"}).json()
    assert "note" not in forced  # the user asked for Light: nothing to apologise for


def test_memory_guard_counts_the_worker_that_is_about_to_be_ended_as_free(monkeypatch):
    """Switching Light -> Better ends the Light worker first, so its memory must count as available for the check."""
    monkeypatch.delenv("CRISK_MT_MIN_FREE_MB", raising=False)
    reg, made = _spy_registry(monkeypatch)
    nllb, marian = E.MODELS["nllb"], E.MODELS["marian-hi"]
    monkeypatch.setattr(E, "available_mb", lambda: E.memory_needed_mb(marian) + 1)
    reg.mt("hi", "marian-hi")
    assert made == ["marian-hi"]
    # after Marian is running, the machine has only a little free; NLLB needs more than that, but not more than free + Marian's memory
    monkeypatch.setattr(E, "available_mb", lambda: E.memory_needed_mb(nllb) - marian.memory_mb + 50)
    reg.mt("hi", "nllb")
    assert made == ["marian-hi", "nllb"]
