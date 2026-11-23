"""Test 1 (plan): offset round-trip - written before the segmenter was trusted."""
import random

import pytest

from src.data.segment import segment
from src.schema import Span

CONTRACT = """\
MASTER SERVICES AGREEMENT

This Agreement is made between Acme Corp., a Delaware corporation ("Acme"), and Beta Inc. ("Customer").

1. DEFINITIONS

1.1 "Services" means the services described in Exhibit A. See Sec. 4 and Art. 7 for details; the U.S. Dollar
amount in No. 12 applies.

2. LIMITATION OF LIABILITY

IN NO EVENT SHALL ACME BE LIABLE FOR ANY INDIRECT, INCIDENTAL OR CONSEQUENTIAL DAMAGES. ACME'S TOTAL LIABILITY SHALL NOT EXCEED THE FEES PAID IN THE PRIOR TWELVE (12) MONTHS.

3. TERMINATION

(a) Either party may terminate this Agreement on thirty (30) days' written notice; (b) Customer may not terminate for convenience during the Initial Term; (c) Acme may terminate immediately for breach.
"""


def test_roundtrip_every_unit():
    units = segment("doc", CONTRACT)
    assert units
    for u in units:
        u.span.check(CONTRACT)
        assert u.text == u.text.strip() and u.text


def test_every_nonspace_char_is_covered():
    units = segment("doc", CONTRACT)
    cov = [False] * len(CONTRACT)
    for u in units:
        for i in range(u.start, u.end):
            cov[i] = True
    missed = [i for i, ch in enumerate(CONTRACT) if not ch.isspace() and not cov[i]]
    assert not missed, f"uncovered chars: {CONTRACT[missed[0]:missed[0]+40]!r}"


def test_legal_abbreviations_do_not_split():
    units = [u.text for u in segment("doc", CONTRACT)]
    joined = " || ".join(units)
    assert any("Acme Corp., a Delaware corporation" in u for u in units), joined
    assert any("See Sec. 4 and Art. 7" in u for u in units), joined
    assert any("No. 12 applies" in u for u in units), joined


def test_numbers_and_exhibit_letters_can_end_a_sentence():
    raw = (
        "Total liability shall not exceed $100. Another sentence follows right here. "
        "All fees and charges are listed in Exhibit A. The Company may audit the records."
    )
    assert [u.text for u in segment("d", raw)] == [
        "Total liability shall not exceed $100.",
        "Another sentence follows right here.",
        "All fees and charges are listed in Exhibit A.",
        "The Company may audit the records.",
    ]


def test_leading_enumerator_is_not_a_sentence():
    units = [u.text for u in segment("d", "2.1. The Supplier shall deliver the goods on time. 3.2. Payment is due within thirty days.")]
    assert not any(t in ("2.1.", "3.2.") for t in units), units


def test_headings_and_sentences():
    units = segment("doc", CONTRACT)
    kinds = {u.text: u.kind for u in units}
    assert kinds["MASTER SERVICES AGREEMENT"] == "heading"
    assert kinds["2. LIMITATION OF LIABILITY"] == "heading"
    liab = [u for u in units if u.text.startswith("IN NO EVENT")]
    assert len(liab) == 1 and liab[0].kind == "sentence"


def test_long_run_falls_back_to_windows_with_overlap():
    raw = "word " * 1200  # 6,000 chars, no punctuation at all
    units = segment("doc", raw)
    assert len(units) > 5 and all(u.kind == "window" for u in units)
    for a, b in zip(units, units[1:]):
        assert b.start < a.end, "windows must overlap"
    for u in units:
        u.span.check(raw)
        assert len(u.text) <= 520


def test_span_check_catches_drift():
    s = Span("d", 0, 5, "hello")
    s.check("hello world")
    with pytest.raises(AssertionError):
        s.check("jello world")


def test_random_roundtrip_on_cuad_if_present():
    from src.utils.paths import RAW

    if not (RAW / "cuad" / "CUADv1.json").exists():
        pytest.skip("CUAD not downloaded")
    from src.data.cuad import load_cuad

    docs = load_cuad()
    rnd = random.Random(0)
    pool = []
    for d in rnd.sample(sorted(docs), 40):
        pool.extend(segment(d, docs[d].text))
    for u in rnd.sample(pool, 1000):  # the plan's "1,000 random units"
        u.span.check(docs[u.span.doc_id].text)


def test_indian_abbreviations_do_not_end_a_sentence():
    """'Rs. 1,000' was cut in half (Rs. | 1,000 ...), which also corrupted the amount in explanations and translations."""
    from src.data.segment import _sentences

    t = "Liability shall not exceed Rs. 1,000 or the amount paid. Acme Pvt. Ltd. shall pay Smt. Devi Rs. 5,000 under Sl. No. 4. The seat is Delhi."
    parts = [t[a:b] for a, b in _sentences(t, 0, len(t))]
    assert parts == ["Liability shall not exceed Rs. 1,000 or the amount paid.", "Acme Pvt. Ltd. shall pay Smt. Devi Rs. 5,000 under Sl. No. 4.", "The seat is Delhi."]
