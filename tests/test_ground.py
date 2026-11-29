"""Test 2 (plan): evidence containment + grounding tiers."""
from src.evidence.ground import GroundingLedger, ground, ground_detailed

DOC = (
    "TERMS OF SERVICE\n\nWe may suspend or terminate your account at any time,   for any reason or\n"
    "no reason, without prior notice.\n\nIN NO EVENT SHALL THE COMPANY BE LIABLE FOR ANY INDIRECT DAMAGES. "
    "These Terms are governed by the laws of the State of California.\n"
)


def test_tier1_exact_nearest_to_hint():
    doc = "alpha beta. gamma. alpha beta. delta"
    r1 = ground_detailed(doc, "alpha beta", hint=0)
    r2 = ground_detailed(doc, "alpha beta", hint=20)
    assert r1.tier == 1 and r1.span.start == 0
    assert r2.tier == 1 and r2.span.start == doc.index("alpha beta", 5) == 19
    r2.span.check(doc)


def test_tier2_whitespace_and_case_and_quotes():
    r = ground_detailed(DOC, "we may suspend or terminate your account at any time, for any reason or no reason")
    assert r.tier == 2 and r.span is not None
    r.span.check(DOC)
    assert "\n" in r.span.text  # offsets map back through the whitespace collapse
    r = ground_detailed("He said “hello world” loudly", 'said "hello world" loudly')
    assert r.tier == 2


def test_tier3_fuzzy_repair_is_flagged_and_snapped_to_words():
    # a near-verbatim quote with one typo ("accounts") and no comma: a REPAIR, not an exact match
    claimed = "We may suspend or terminate your accounts at any time for any reason or no reason, without prior notice"
    r = ground_detailed(DOC, claimed, hint=20)
    assert r.tier == 3 and r.span is not None and r.similarity >= 90
    r.span.check(DOC)
    assert r.span.text == r.span.text.strip()
    assert r.span.text.startswith("We may") and "account" in r.span.text  # snapped to word boundaries


def test_failure_returns_none_and_counts():
    led = GroundingLedger()
    assert ground(DOC, "The provider may charge a 50% late fee on every invoice", ledger=led, system="llm") is None
    assert ground(DOC, "governed by the laws of the State of California", ledger=led, system="llm") is not None
    s = led.summary("llm")
    assert s["n"] == 2 and s["failed"] == 0.5 and s["failure_rate"] == 0.5


def test_never_silently_approximates():
    # tier-3 results must be distinguishable from exact ones
    r = ground_detailed(DOC, "We may suspend or terminate your account at any moment, for any reason or no reason")
    assert r.tier in (2, 3, 0) and (r.tier != 1)
