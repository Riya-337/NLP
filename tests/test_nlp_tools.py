"""Reading level (incl. the syllable rule), unclear-wording detection, the /api/simplify endpoint, and an independent check of our chrF."""
import pytest

from src.nlp import ambiguity, plain, readability


# ------------------------------------------------------------------------------------------------ readability
def test_easy_text_scores_easier_than_legal_text():
    easy = "You can leave at any time. We will give your money back. Just tell us."
    hard = ("Notwithstanding anything to the contrary contained herein, the Licensee shall indemnify and hold harmless the Licensor against all claims, "
            "liabilities and expenses arising out of or in connection with any breach of the aforesaid obligations.")
    e, h = readability.metrics(easy), readability.metrics(hard)
    assert e["fk_grade"] < 6 < 14 < h["fk_grade"]
    assert e["flesch"] > 80 > 20 > h["flesch"]
    assert h["legalese"] > 5 and e["legalese"] == 0
    assert readability.band(e["fk_grade"]) == "easy" and readability.band(h["fk_grade"]) == "very hard"


def test_abbreviations_do_not_inflate_the_sentence_count():
    """Rs. / Pvt. / No. are not sentence ends: our legal-aware splitter keeps it at 1 sentence (a plain full-stop splitter would say 4)."""
    m = readability.metrics("Rs. 500 is payable to Bazaarwala Pvt. Ltd. under Sl. No. 4 of the schedule.")
    assert m["sentences"] == 1


def test_empty_text_has_zero_metrics():
    m = readability.metrics("")
    assert m["words"] == 0 and m["fk_grade"] == 0.0


def test_text_without_capital_letters_is_not_one_giant_sentence():
    """Scraped terms are often all lower case: the segmenter keys on capitals, so the count falls back to full stops."""
    m = readability.metrics("you can leave at any time. we will give your money back. just tell us.")
    assert m["sentences"] == 3 and m["fk_grade"] < 4


def test_syllable_rule_on_the_words_that_matter_in_contracts():
    """The rule replaces textstat's dictionary lookup (see src/experiments/syllable_check.py): common cases must come out right."""
    expected = {
        "any": 2, "anyone": 3, "agreement": 3, "terminate": 3, "payment": 2, "liability": 5, "individual": 5,   # vowel groups, "any-", "-ia-"
        "services": 3, "changes": 2, "rules": 1, "tables": 2, "table": 2, "mobile": 2, "makes": 1,             # "-es" and "-le" endings
        "wanted": 2, "asked": 1, "agreed": 2, "social": 2, "violation": 4, "creation": 3, "year": 1, "Rs.": 1,  # "-ed", "-cial", "-tion", a leading y
        "500": 0, "": 0,
    }
    for word, n in expected.items():
        assert readability.syllables(word) == n, word


def test_plain_version_has_less_legal_wording():
    src = "Pursuant to the terms hereof, the Licensee shall forthwith notify the Licensor prior to the commencement of any such activity."
    out = plain.simplify(src).text
    assert readability.metrics(out)["legalese"] < readability.metrics(src)["legalese"]


# ------------------------------------------------------------------------------------------------ unclear wording
def test_unclear_phrases_are_found_with_exact_offsets():
    t = "The Company may, in its sole discretion and from time to time, change these Terms, including but not limited to fees, on reasonable notice."
    found = ambiguity.detect(t)
    ids = [s.id for s in found]
    assert ids == ["discretion", "from-time-to-time", "not-limited", "reasonable-notice"]  # "reasonable" inside "reasonable notice" is not reported twice
    for s in found:
        assert t[s.start:s.end].lower() in ("sole discretion", "from time to time", "including but not limited to", "reasonable notice")


def test_overlapping_matches_keep_the_earlier_longer_one_and_never_overlap():
    for t in ("without prior notice and at any time", "reasonable efforts to give reasonable notice, and/or etc."):
        spans = ambiguity.detect(t)
        assert all(a.end <= b.start for a, b in zip(spans, spans[1:]))


def test_clear_text_has_nothing_flagged():
    assert ambiguity.detect("You must pay Rs. 500 within 7 days. The courts at Pune decide disputes.") == []


def test_every_entry_explains_itself_in_three_languages():
    lx = ambiguity.lexicon()
    assert len(lx["items"]) >= 20
    for it in lx["items"]:
        assert it["kind"] in lx["kinds"], it["id"]
        for field in ("why", "ask"):
            assert {"en", "simple", "hi"} <= set(it[field]), (it["id"], field)
            assert all(it[field][k].strip() for k in ("en", "simple", "hi"))
            assert any("ऀ" <= ch <= "ॿ" for ch in it[field]["hi"]), (it["id"], "hindi text must be Devanagari")
    for k, v in lx["kinds"].items():
        assert {"en", "simple", "hi"} <= set(v), k


def test_every_pattern_is_found_in_a_sentence_it_was_written_for():
    probes = {
        "reasonable": "a reasonable time", "standard-words": "an adequate remedy is not given", "material": "a material breach", "efforts": "best efforts",
        "subject-to": "subject to the Act", "prompt": "will promptly refund", "reasonable-notice": "due notice", "from-time-to-time": "from time to time",
        "any-time": "at any time", "without-notice": "without prior notice", "discretion": "sole discretion", "any-reason": "for any reason",
        "not-limited": "including without limitation", "and-or": "email and/or phone", "etc": "fees, taxes etc.", "any-other": "any other reason",
        "applicable-law": "applicable laws", "third-parties": "third parties", "as-applicable": "as applicable", "may-not": "you may not copy",
        "should": "you should read", "not-unreasonably": "not unreasonably withheld", "deemed": "deemed accepted",
    }
    ids = {it["id"] for it in ambiguity.lexicon()["items"]}
    assert ids == set(probes), ids ^ set(probes)
    for iid, text in probes.items():
        assert iid in [s.id for s in ambiguity.detect(text)], (iid, text)


# ------------------------------------------------------------------------------------------------ API
@pytest.fixture(scope="module")
def client():
    from fastapi.testclient import TestClient

    from src.serve import app as appmod

    return TestClient(appmod.app)


def test_simplify_endpoint_returns_plain_text_levels_and_unclear_phrases(client):
    src = ("The Company shall indemnify the Customer against all losses arising out of any breach hereof, and may, in its sole discretion and from time to time, "
           "terminate this Agreement upon thirty (30) days' notice.")
    r = client.post("/api/simplify", json={"texts": [src, "Thank you."]})
    assert r.status_code == 200
    a, b = r.json()["results"]
    assert a["safe"] and a["changed"] and "30 days" in a["plain"] and "shall" not in a["plain"].lower() and "terminate" not in a["plain"].lower()
    assert a["metrics"]["after"]["legalese"] < a["metrics"]["before"]["legalese"]
    assert [x["id"] for x in a["ambiguities"]] == ["discretion", "from-time-to-time"]
    assert all(set(c) == {"kind", "before", "after"} for c in a["changes"])
    assert b["plain"] == "Thank you." and not b["changed"] and b["metrics"] is None  # too short for a reading grade


def test_simplify_endpoint_limits(client):
    assert client.post("/api/simplify", json={"texts": []}).status_code == 422
    assert client.post("/api/simplify", json={"texts": ["x" * 9000]}).status_code == 400
    assert client.post("/api/simplify", json={"texts": ["a"] * 201}).status_code == 422
    assert client.post("/api/simplify", json={}).status_code == 422


def test_vague_endpoint_serves_the_lexicon(client):
    d = client.get("/api/vague").json()
    assert {"kinds", "items"} <= set(d) and len(d["items"]) >= 20


# ------------------------------------------------------------------------------------------------ an independent reference for our chrF
def test_our_chrf_agrees_with_nltks_reference_implementation_sentence_by_sentence():
    """A second opinion on OUR chrF (sentence level, beta = 2, whitespace ignored). The expected values were computed once with
    NLTK 3.10.4 (nltk.translate.chrf_score.sentence_chrf); they are kept here as numbers so that NLTK itself does not have to be
    installed (it is not part of the app: it would add a hidden data download for nothing)."""
    from src.eval.mt_metrics import chrf

    nltk_values = [
        ("the cat sat on the mat", "the cat is sitting on the mat", 46.944),
        ("liability shall not exceed rs 500", "liability must not exceed rs 500 in any case", 56.982),
        ("कंपनी किसी भी समय खाता बंद कर सकती है", "कंपनी कभी भी आपका खाता बंद कर सकती है", 63.325),
        ("abcdef", "abcdef", 100.0),
        ("The Company may end this Agreement.", "The Company can terminate the Agreement.", 51.105),
        ("you must pay within 30 days", "payment is due in thirty days", 21.801),
    ]
    for hyp, ref, expected in nltk_values:
        assert chrf([hyp], [ref], beta=2.0) == pytest.approx(expected, abs=0.05), (hyp, ref)
