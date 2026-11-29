"""The plain-English converter: what it rewrites, what it must NOT touch, and that it never lets a safety check slip.

Each golden case below was read by a person; the ones marked (bug) are mistakes found on real text and fixed."""
import re

import pytest

from src.nlp import inflect, plain
from src.serve import samples

spacy = pytest.importorskip("spacy")


def P(text: str, **kw) -> str:
    r = plain.simplify(text, **kw)
    assert r.safe, (text, r.note)
    return r.text


# ------------------------------------------------------------------------------------------------ rewriting
GOLDEN = [
    ("All prices are inclusive of GST.", "All prices include GST."),
    ("The fee is exclusive of taxes.", "The fee does not include taxes."),
    ("The Company may terminate this Agreement upon thirty (30) days' prior written notice, provided that the Customer has paid all fees due.",
     "The Company may end this Agreement on 30 days' prior written notice, as long as the Customer has paid all fees due."),
    ("Neither party may assign this Agreement or any rights hereunder without the prior written consent of the other party.",
     "Neither party may transfer this Agreement or any rights under this document without the prior written consent of the other party."),
    ("IN NO EVENT SHALL THE COMPANY BE LIABLE FOR ANY INDIRECT, INCIDENTAL OR CONSEQUENTIAL DAMAGES WHATSOEVER.",
     "The company will never be responsible for any indirect, incidental or consequential damages at all."),
    ("The Licensee shall pay Rupees Ten Thousand only (Rs. 10,000/-) within seven (7) days from the date of invoice.",
     "The Licensee must pay Rs. 10,000 within 7 days from the date of invoice."),
    ("Any dispute arising out of or in connection with this Agreement shall be subject to the exclusive jurisdiction of the courts at Bengaluru.",
     "Any dispute arising from or linked to this Agreement can only be heard by the courts at Bengaluru."),
    ("The Company may modify these Terms at its sole discretion.", "The Company may change these Terms as it decides."),
    ("The Contractor shall complete the Work within the time stated in the Contract.", "The Contractor must complete the Work within the time stated in the Contract."),
    ("These Terms shall apply to all users of the Platform.", "These Terms will apply to all users of the Platform."),  # a rule about things: "will", not "must"
    ("The Employee shall not disclose any Confidential Information.", "The Employee must not reveal any Confidential Information."),
    ("Bazaarwala Retail Private Limited (hereinafter referred to as \"the Company\") provides the Platform.", "Bazaarwala Retail Private Limited provides the Platform."),
    ("Any dispute shall be referred to a sole arbitrator.", "Any dispute will go to a single arbitrator."),
    ("Notwithstanding anything to the contrary contained herein, the Company shall not be liable for any loss.",
     "Even if anything else in this document says otherwise, the Company will not be responsible for any loss."),  # "shall not be liable" states a fact: "will not", never "must not"
    ("The Seller shall refund the amount in the event that the goods are defective.", "The Seller must refund the amount if the goods are defective."),
    ("Whereas the Company is engaged in the business of retail, the parties agree as follows.", "Since the Company is engaged in the business of retail, the parties agree as follows."),
    ("The security deposit shall be forfeited if the tenant vacates prior to the expiry of the lock-in period.",
     "The security deposit will be lost if the tenant vacates before the end of the lock-in period (the minimum time you must stay)."),
    ("(a) the Customer shall pay all charges; (b) the Customer shall keep the equipment safe; and (c) the Customer shall not sublet the premises.",
     "(a) the Customer must pay all charges;\n(b) the Customer must keep the equipment safe; and\n(c) the Customer must not sublet the premises."),
    ("Any provision held invalid or rendered unenforceable shall be severed.", "Any provision held invalid or rendered unenforceable will be severed."),  # (bug) "rendered" is not "given"
]


@pytest.mark.parametrize("src,want", GOLDEN)
def test_golden_rewrites(src, want):
    assert P(src) == want


UNCHANGED = [
    "We may cancel any order at any time without assigning a reason.",  # (bug) "assign a reason" is not "transfer"; also "transfering" was misspelled
    "The Initial Term of this Agreement is one year, and the Company may extend the Initial Term.",  # (bug) a defined term was rewritten to "First Term"
    "This clause may be referred to as the Dispute Clause.",  # a name, not a dispute going somewhere
    "Thank you for using our service.",
    "",
    "   ",
]


@pytest.mark.parametrize("src", UNCHANGED)
def test_text_that_needs_no_change_comes_back_exactly(src):
    r = plain.simplify(src)
    assert r.text == src and not r.changed and r.safe


def test_a_condition_is_never_cut_away_from_its_sentence():
    """(bug) 'if the request is made within 14 days AND the title has been played less than 2 hours': splitting at 'and' lost the 'if'."""
    src = "Valve will upon request issue a refund for any reason if the request is made within fourteen days of purchase and the title has been played for less than two hours."
    out = P(src)
    assert out.count(".") == 1 and "if the request is made" in out and out.endswith("two hours.")


def test_two_full_clauses_are_split_into_two_sentences():
    src = "The Company may suspend your account at any time without notice, and you will not be entitled to a refund of any amount paid in advance by you for the services."
    out = P(src)
    assert out == "The Company may suspend your account at any time without notice. You will not have the right to a refund of any amount paid in advance by you for the services."


def test_the_pieces_of_a_quote_are_simplified_one_by_one_and_stay_joined():
    r = plain.simplify("shall be referred to a sole arbitrator … pursuant to the Act")
    assert r.text == "will go to a single arbitrator … under the Act"


def test_glosses_are_added_once_not_on_every_mention():
    out = P("You shall indemnify the Company. The Company shall not indemnify you. Indemnify means pay.")
    assert out.count("(pay back the losses of)") == 1


def test_context_restores_capitals_in_shouted_text():
    doc = "These Terms bind Bazaarwala Retail. IN NO EVENT SHALL BAZAARWALA RETAIL BE LIABLE FOR ANY LOSS WHATSOEVER."
    assert "Bazaarwala Retail" in P("IN NO EVENT SHALL BAZAARWALA RETAIL BE LIABLE FOR ANY LOSS WHATSOEVER.", context=doc)


def test_numbered_headings_and_short_titles_are_left_alone():
    assert P("1. Acceptance") == "1. Acceptance"
    assert P("TERMS OF USE") == "TERMS OF USE"
    assert P("Limitation of Liability") == "Limitation of Liability"


def test_hard_wrapped_lines_are_joined_and_list_items_keep_their_own_line():
    out = P("The Company may terminate this\nAgreement upon notice.\n(a) pay the fee\n(b) return the goods")
    assert out.splitlines()[0] == "The Company may end this Agreement on notice."
    assert out.splitlines()[1:] == ["(a) pay the fee", "(b) return the goods"]


# ------------------------------------------------------------------------------------------------ safety
def test_numbers_are_never_added_lost_or_changed_on_any_sample_paragraph():
    for name in ("INDIA_CONSUMER", "INDIA_GOVERNMENT", "CONSUMER", "COMMERCIAL"):
        for par in re.split(r"\n\s*\n", getattr(samples, name)):
            r = plain.simplify(par)
            assert plain.numbers_in(par) == plain.numbers_in(r.text), (par, r.text)
            assert r.safe  # none of the project's own sample paragraphs may trip a safety check


def test_every_word_list_row_declares_its_negation_effect_correctly():
    """A substitution may add or remove a negation word only if its row says so ('neg:1' / 'neg:-1'): the runtime check relies on it."""
    phrases, words = plain.lexicon()
    bad = [(k, e.repl) for table in (phrases, words) for k, e in table.items() if plain.neg_count(k) + e.neg != plain.neg_count(e.repl)]
    assert not bad, bad[:10]


def test_word_list_is_sourced_and_well_formed():
    phrases, words = plain.lexicon()
    assert len(phrases) > 150 and len(words) > 150
    for table in (phrases, words):
        for k, e in table.items():
            assert e.src in ("gsa", "curated"), (k, e)
            assert k == k.lower() and "  " not in k
            assert not re.search("[-]", e.repl)  # no stand-in characters leak into replacements
    assert phrases["utilize"] if "utilize" in phrases else words["utilize"].repl == "use"
    assert words["terminated"].repl == "ended" and words["terminates"].repl == "ends" and words["terminating"].repl == "ending"
    assert words["waived"].repl == "gave up" and words["waived"].alt == "given up" and words["forfeited"].repl == "lost"


def test_a_rewrite_that_fails_a_check_is_dropped_and_the_original_returned(monkeypatch):
    """Simulate a bug in a rule that would silently drop a figure: the paragraph must come back unchanged and flagged, never altered."""
    src = "The Company shall pay 500 rupees within 30 days."
    real = plain.PlainEngine._lexical

    def broken(self, s, ctx):
        return real(self, s, ctx).replace("500", "5")

    monkeypatch.setattr(plain.PlainEngine, "_lexical", broken)
    r = plain.simplify(src)
    assert r.text == src and not r.safe and "number" in (r.note or "")


def test_the_past_participle_is_used_after_has_is_been():
    assert P("The Company has waived the fee.") == "The Company has given up the fee."
    assert P("The fee is waived if you pay early.") == "The fee is given up if you pay early."
    assert P("The Company waived the fee.") == "The Company gave up the fee."  # a simple past stays a simple past


def test_a_rule_that_loses_a_negation_is_caught(monkeypatch):
    src = "The Company shall not disclose your data."
    real = plain.PlainEngine._tidy  # runs after the stand-in characters are restored, so the word "not" is visible here
    monkeypatch.setattr(plain.PlainEngine, "_tidy", lambda self, s, ctx, up: real(self, s, ctx, up).replace(" not", ""))
    r = plain.simplify(src)
    assert r.text == src and not r.safe and "negation" in (r.note or "")


def test_a_rule_that_loses_a_name_is_caught(monkeypatch):
    src = "The Company shall pay Bazaarwala within 30 days."
    real = plain.PlainEngine._lexical
    monkeypatch.setattr(plain.PlainEngine, "_lexical", lambda self, s, ctx: real(self, s, ctx).replace("Bazaarwala", "them"))
    r = plain.simplify(src)
    assert r.text == src and not r.safe and "name" in (r.note or "")


def test_changes_are_reported_one_by_one():
    r = plain.simplify("The Company may terminate this Agreement upon thirty (30) days' notice.")
    kinds = {c.kind for c in r.changes}
    assert {"word", "number"} <= kinds
    assert any(c.before.lower() == "terminate" and c.after == "end" for c in r.changes)


def test_simplifying_twice_changes_nothing_more():
    for src, want in GOLDEN:
        if "(" in want and "minimum time" in want:  # glosses are by design added once per text
            continue
        assert P(want) == want, want


def test_numbers_in_words_and_figures_are_only_merged_when_they_agree():
    assert P("within thirty (30) days") == "within 30 days"
    assert P("within thirty (45) days") == "within thirty (45) days"  # they disagree: leave both, a person must look
    assert plain.words_to_int("two lakh fifty thousand") == 250000
    assert plain.words_to_int("one hundred and twenty-five") == 125
    assert plain.words_to_int("five crore") == 50_000_000
    assert plain.words_to_int("and") is None and plain.words_to_int("banana") is None


def test_inflector_makes_the_forms_the_word_list_needs():
    assert inflect.verb_forms("terminate") == ("terminate", "terminates", "terminated", "terminated", "terminating")
    assert inflect.verb_forms("stop")[2:] == ("stopped", "stopped", "stopping")
    assert inflect.verb_forms("carry out") == ("carry out", "carries out", "carried out", "carried out", "carrying out")
    assert inflect.verb_forms("give up")[2:] == ("gave up", "given up", "giving up")
    assert inflect.verb_forms("transfer")[2:] == ("transferred", "transferred", "transferring")  # (bug) "transfering"
    assert inflect.noun_forms("duty") == ("duty", "duties") and inflect.noun_forms("box") == ("box", "boxes")
    assert {a: b for a, b, _ in inflect.pair_verb("modify", "change")}["modified"] == "changed"
    assert inflect.pair_verb("waive", "give up")[2] == ("waived", "gave up", "given up")


def test_speed_is_fine_for_a_whole_page():
    import time

    page = " ".join(getattr(samples, "INDIA_GOVERNMENT").split("\n\n") * 6)
    t0 = time.time()
    plain.simplify(page)
    assert time.time() - t0 < 6  # spaCy is already loaded by the earlier tests
