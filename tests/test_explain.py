"""Explanation guardrails: grounded by construction, and the pre-screens must CATCH violations."""
import pytest

from src.data.labels import CUAD_RISK_SUBSET, UTOS_LABELS
from src.explain import prescreen as P
from src.explain.facts import Facts
from src.explain.generate import explain_text
from src.explain.templates import TEMPLATES

SPANS = {
    "Limitation of liability": "IN NO EVENT SHALL THE COMPANY BE LIABLE FOR ANY INDIRECT OR CONSEQUENTIAL DAMAGES, EVEN IF NEGLIGENT. Liability shall not exceed $100.",
    "Unilateral termination": "We may suspend or terminate your account at any time, for any reason, without prior notice.",
    "Unilateral change": "We may modify these terms at any time in our sole discretion. Your continued use of the service means you accept the changes.",
    "Content removal": "we may remove or delete any content you post at any time without notice .",
    "Contract by using": "by using the service you agree to be bound by these terms .",
    "Choice of law": "these terms are governed by the laws of the state of california , u.s.a. , excluding its conflict of laws rules .",
    "Jurisdiction": "you agree to the exclusive jurisdiction of the courts located within salt lake county , utah .",
    "Arbitration": "Any dispute shall be resolved by binding arbitration under AAA rules, and you waive any right to a class action. You may opt out within 30 days.",
}


@pytest.mark.parametrize("label", list(SPANS))
def test_every_utos_template_passes_all_prescreens_by_construction(label):
    ex = explain_text(label, SPANS[label])
    r = ex.report
    assert r.all_ok, (label, ex.text, r.details)
    assert r.words <= 60 and r.grade <= 10


def test_all_templates_exist_and_stay_in_budget_on_empty_facts():
    for lab in UTOS_LABELS + CUAD_RISK_SUBSET:
        assert lab in TEMPLATES, lab
        ex = explain_text(lab, "x y z")
        assert ex.report.words <= 60 and not ex.report.details["banned"], lab


def test_template_hedges_when_the_span_does_not_show_the_claim():
    # a false positive: the label says 'content removal' but the span is about terminating an account
    ex = explain_text("Content removal", "we may terminate your account if we believe in our discretion that you violated these terms")
    assert ex.supported is False
    assert "remove" not in ex.says.lower() and "content" not in ex.text.lower().replace("content removal", "")
    assert ex.report.all_ok
    # the same label on a span that does show it makes the specific claim
    ok = explain_text("Content removal", "we may remove or delete any content you post at any time without notice")
    assert ok.supported is True and "remove" in ok.says


def test_adaptive_evidence_has_no_filler_only_spans_and_reads_as_phrases():
    import numpy as np

    from src.evidence.select import evidence_variants, words

    text = "TO THE EXTENT PERMITTED BY LAW IN NO EVENT SHALL ACME BE LIABLE FOR ANY INDIRECT DAMAGES OR LOSS"
    ws = words(text)
    sc = np.zeros(len(ws))
    for w in ("EVENT", "LIABLE", "INDIRECT"):
        sc[[text[a:b] for a, b in ws].index(w)] = 1.0
    sc[[text[a:b] for a, b in ws].index("THE")] = 0.6  # a stray function word with weight
    for s, e in evidence_variants(text, sc, wspans=ws)["adaptive"]:
        frag = text[s:e]
        assert len(frag.split()) >= 3, frag
        assert frag.split()[0].lower() not in {"the", "to", "of", "by"} and frag.split()[-1].lower() not in {"the", "to", "of", "by"}, frag


def test_place_and_period_come_verbatim_from_the_span():
    assert Facts(SPANS["Choice of law"]).place() == "California"
    assert Facts(SPANS["Jurisdiction"]).place() == "Salt Lake County"
    assert "30 days" in explain_text("Arbitration", SPANS["Arbitration"]).look
    assert "100" in explain_text("Limitation of liability", SPANS["Limitation of liability"]).says


def test_numeral_check_catches_invented_numbers():
    span = "You may cancel on thirty (30) days written notice."
    ok, bad = P.check_numerals("You can cancel with 30 days notice.", span)
    assert ok and not bad
    ok, bad = P.check_numerals("You can cancel with 45 days notice.", span)
    assert not ok and bad == [45.0]
    assert P.check_numerals("One party may cancel.", "A party may cancel.")[0]  # 'one' is not a quantity


def test_negation_check_catches_flipped_polarity():
    assert not P.check_negation("The provider may share your data.", "The provider may not share your data.")[0]
    assert not P.check_negation("The provider cannot change prices.", "The provider may change prices at any time.")[0]
    assert P.check_negation("The provider is not responsible for losses.", "In no event shall the provider be liable.")[0]


def test_banned_phrases_are_caught():
    for bad in ("This clause is illegal.", "It is unenforceable in most places.", "You should sue.", "This violates the GDPR."):
        assert not P.check_banned(bad)[0], bad
    assert P.check_banned("The provider can change the terms at any time.")[0]


def test_entity_check_catches_invented_parties_and_places():
    pytest.importorskip("spacy")
    span = "These terms are governed by the laws of the state of Delaware."
    assert P.check_entities("The terms are governed by the laws of Delaware.", span)[0]
    ok, bad = P.check_entities("The terms are governed by the laws of Texas.", span)
    assert not ok and any("Texas" in b for b in bad)


def test_context_ablation_reports_support_against_displayed_span():
    pass

    from src.explain.generate import explain_prediction
    from src.schema import Prediction, Span

    unit = "We may terminate your account without notice, and any dispute is decided in the courts of Ohio."
    ev = Span("d", 0, 40, unit[:40])
    pred = Prediction(Span("d", 0, len(unit), unit), "Jurisdiction", 0.9, (ev,), None, "tfidf", "r")
    _, e_span = explain_prediction(pred, mode="span")
    _, e_unit = explain_prediction(pred, mode="unit")
    assert "Ohio" not in e_span.text  # span mode cannot see beyond the evidence
    assert "Ohio" in e_unit.text  # unit mode can ...
    assert e_unit.report.details["vs_displayed"]["entity"] is False  # ... and the ablation flags it as unsupported by what is shown
