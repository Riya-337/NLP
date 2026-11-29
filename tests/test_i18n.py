"""Simple English and Hindi: complete, faithful to the span's facts, readable, and never a verdict."""
import json
import re

import pytest

from src import i18n
from src.explain import prescreen
from src.explain.facts import Facts
from src.explain.generate import explain_text
from src.explain.templates import TEMPLATES
from src.i18n import hindi, simple
from src.india import lens

from src.i18n.probes import SPANS
LANGS = ("simple", "hi")
DEVANAGARI = re.compile(r"[ऀ-ॿ]")


def test_every_template_exists_in_every_language():
    assert set(TEMPLATES) == set(simple.TEMPLATES) == set(hindi.TEMPLATES) == set(SPANS)


def test_names_definitions_and_families_cover_the_ui_labels():
    from src.data.labels import CUAD_RISK_SUBSET, FAMILIES, UTOS_LABELS

    for lang in LANGS:
        for l in [*UTOS_LABELS, *CUAD_RISK_SUBSET]:
            assert i18n.names.LABELS[lang].get(l), (lang, l)
        for l in UTOS_LABELS:
            assert i18n.names.DEFS[lang].get(l), (lang, l)
        assert set(i18n.names.FAMILIES[lang]) == set(FAMILIES)
    # a label without a translation falls back to English, never to nothing
    assert i18n.label_name("hi", "Warranty Duration") == "Warranty duration"


@pytest.mark.parametrize("label", sorted(SPANS))
def test_slots_are_complete_clean_and_use_only_numbers_from_the_span(label):
    span = SPANS[label]
    ex = explain_text(label, span)
    assert set(ex.i18n) == set(LANGS)
    for lang in LANGS:
        s = ex.i18n[lang]
        for slot in ("says", "why", "look"):
            t = s[slot]
            assert t.strip() and "{" not in t and "}" not in t and "None" not in t and "  " not in t, (lang, slot, t)
            assert not re.search(r"(?<!\.)\.\.(?!\.)", t) and "।।" not in t, (lang, slot, t)
        ok, bad = prescreen.check_numerals(" ".join(s.values()), span)
        assert ok, (lang, label, bad, s)
    assert not DEVANAGARI.search(ex.text)  # the English explanation is untouched by the other languages
    assert not DEVANAGARI.search(" ".join(ex.i18n["simple"].values()))
    assert DEVANAGARI.search(ex.i18n["hi"]["says"])


def test_simple_english_is_actually_simpler():
    grades_en, grades_si = [], []
    for label, span in SPANS.items():
        ex = explain_text(label, span)
        grades_en.append(prescreen.reading_grade(ex.text))
        grades_si.append(prescreen.reading_grade(" ".join(ex.i18n["simple"].values())))
    assert sum(grades_si) / len(grades_si) <= 8.0, grades_si
    assert sum(grades_si) < sum(grades_en)


def test_simple_english_is_clearly_more_casual_not_just_a_little_easier():
    """The reader must SEE the difference: a gap of at least 2 school grades, shorter sentences, and a last slot that asks questions."""
    from src.nlp import readability

    en, si = [], []
    for label, span in SPANS.items():
        ex = explain_text(label, span)
        s = ex.i18n["simple"]
        en.append(readability.metrics(ex.text))
        si.append(readability.metrics(" ".join(s.values())))
        assert "Ask" in s["look"], (label, s["look"])  # "Ask: ..." / "... Ask how to use it.": the last slot tells the reader what to ask
    mean = lambda rows, k: sum(r[k] for r in rows) / len(rows)  # noqa: E731
    assert mean(si, "fk_grade") <= mean(en, "fk_grade") - 2.0, (mean(en, "fk_grade"), mean(si, "fk_grade"))
    assert mean(si, "fk_grade") <= 4.5
    assert mean(si, "avg_sentence") < mean(en, "avg_sentence") - 1.5
    assert mean(si, "flesch") > mean(en, "flesch") + 8


def test_every_label_has_a_one_line_gist_in_all_three_languages():
    for label in TEMPLATES:
        g = {lang: i18n.label_gist(lang, label) for lang in ("en", "simple", "hi")}
        assert all(g.values()), (label, g)
        assert DEVANAGARI.search(g["hi"]) and not DEVANAGARI.search(g["en"] + g["simple"])
        assert len(g["simple"].split()) <= 16 and g["simple"] != g["en"]
        assert not re.search(r"\d", " ".join(g.values()))  # facts come from the contract, never from a canned line
    assert i18n.label_i18n("Arbitration")["en"]["gist"] and i18n.label_i18n("Arbitration")["hi"]["gist"]
    assert i18n.label_gist("hi", "Warranty Duration") == ""  # no gist for a label we have none for: the screen then shows nothing, not a guess


def test_no_legal_verdict_words_in_any_language():
    banned = re.compile(r"\b(illegal|unlawful|invalid|unenforceable|not enforceable|you should sue|void)\b", re.I)
    for label, span in SPANS.items():
        ex = explain_text(label, span)
        assert not banned.search(" ".join(ex.i18n["simple"].values())), label
        assert not lens.BANNED_HI.search(" ".join(ex.i18n["hi"].values())), label


def test_hedged_and_generic_paths_are_translated_too():
    ex = explain_text("Arbitration", "We value your privacy and want you to enjoy the service.")  # span lacks the facts
    assert not ex.supported
    assert "मध्यस्थता" in ex.i18n["hi"]["says"] and "Private arbitration" in ex.i18n["simple"]["says"]
    gen = explain_text("Warranty Duration", "The warranty lasts twelve months.")  # no template for this label
    assert gen.i18n["hi"]["says"].startswith("ये शब्द") and gen.i18n["simple"]["says"].startswith("These words")


def test_hindi_periods_are_localised_only_when_unambiguous():
    assert hindi._period("30 days") == "30 दिन" and hindi._period("two (2) years") == "2 साल"
    assert hindi._period("thirty days") == "thirty days"  # not a plain number + unit: left exactly as written in the contract
    assert hindi._dmg("indirect, incidental") == "अप्रत्यक्ष, आकस्मिक"


def test_rupee_amounts_are_recognised_without_the_trailing_full_stop():
    assert Facts("liability shall not exceed Rs. 1,000.").money() == "Rs. 1,000"
    assert Facts("a fee of ₹ 5,000 applies").money() == "₹ 5,000"
    assert Facts("up to INR 50 lakh in total").money() == "INR 50 lakh"
    assert Facts("pay 2 crore rupees").money() == "2 crore"
    assert Facts("capped at $100.").money() == "$100"
    ex = explain_text("Limitation of liability", SPANS["Limitation of liability"])
    assert "Rs. 1,000" in ex.says and ex.report.numeral
    assert "Rs. 1,000" in ex.i18n["hi"]["says"] and "Rs. 1,000" in ex.i18n["simple"]["says"]


def test_india_lens_and_cue_translations_are_complete_and_honest():
    assert lens.validate_i18n() == []
    assert lens.validate_i18n({"lens": {}, "cues": {}, "lens_meta": {}})  # the validator really fails on a missing translation
    real = i18n.india()
    bad = {**real, "lens": {**real["lens"], "stamp": {"hi": {"title": "x", "gist": "यह अवैध है", "elsewhere": "x", "check": "x"}, "simple": real["lens"]["stamp"]["simple"]}}}
    assert any("verdict" in p for p in lens.validate_i18n(bad))


def test_glossary_is_well_formed_and_longest_phrase_wins():
    terms = i18n.glossary()
    assert len(terms) >= 25 and len({t["id"] for t in terms}) == len(terms)
    for t in terms:
        assert t["simple"].strip() and DEVANAGARI.search(t["hi"])
        re.compile(t["pattern"])  # must compile (the browser compiles the same strings)
    ids = [t["id"] for t in terms]
    assert ids.index("limitation-of-liability") < ids.index("liability") and ids.index("arbitration") < ids.index("notice")

    def hit(s: str) -> str:
        return next(t["id"] for t in terms if re.search(rf"\b(?:{t['pattern']})\b", s, re.I))

    assert hit("the arbitrator appointed") == "arbitration" and hit("limitation of liability") == "limitation-of-liability"


def test_api_exposes_languages_translations_and_glossary():
    from fastapi.testclient import TestClient

    from src.serve.app import app

    c = TestClient(app)
    meta = c.get("/api/meta").json()
    assert [l["code"] for l in meta["languages"]] == ["en", "simple", "hi"]
    assert meta["labels"]["Arbitration"]["i18n"]["hi"]["display"].startswith("मध्यस्थता")
    assert meta["families"]["dispute_capture"]["i18n"]["simple"]["name"]
    lens_json = c.get("/api/india/lens").json()
    assert all(set(e["i18n"]) == {"simple", "hi"} for e in lens_json["entries"]) and lens_json["i18n"]["hi"]["status"]["to-verify"]
    assert len(c.get("/api/glossary").json()["terms"]) >= 25
    text = "Disputes shall be referred to a sole arbitrator appointed by the Company under the Arbitration and Conciliation Act, 1996. " * 2
    events = [json.loads(l) for l in c.post("/api/analyze", json={"text": text, "systems": ["india"]}).iter_lines() if l]
    cues = [f for e in events if e["type"] == "findings" for f in e["findings"]]
    assert cues and all(f["i18n"]["hi"]["display"] and f["i18n"]["simple"]["definition"] for f in cues)
