"""India lens + cues: data integrity (no legal verdicts, every 'verified' entry sourced) and exact-span cues."""
from src.india import cues, lens

TEXT = (
    "This Agreement shall be governed by and construed in accordance with the laws of India. "
    "The courts at Mumbai shall have exclusive jurisdiction. Disputes shall be referred to a sole arbitrator appointed by the Company "
    "under the Arbitration and Conciliation Act, 1996; the seat of arbitration shall be New Delhi. "
    "All amounts are exclusive of GST. The Supplier shall indemnify the Buyer. Stamp duty shall be borne by the Supplier. "
    "Liquidated damages at the rate of Rs. 5,000 per day apply to any delay."
)
FOREIGN = "This Agreement is governed by the laws of the State of New York."


def test_lens_is_valid_and_honest():
    assert lens.validate() == []
    e = lens.load()["entries"]
    assert any(x["status"] == "to-verify" for x in e)  # unverified material is labelled as such, never silently trusted
    for x in e:
        assert x["status"] != "verified-secondary" or x["source"].startswith("http")


def test_lens_covers_the_jurisdiction_sensitive_clause_types_and_says_who_it_applies_to():
    assert {x["id"] for x in lens.for_label("Non-Compete")} == {"ica-27"}
    assert {x["id"] for x in lens.for_label("Liquidated Damages")} == {"ica-74"}
    cpa = next(x for x in lens.for_label("Unilateral change") if x["id"] == "cpa-2-46")
    assert cpa["applies_to"] == ["consumer"] and "elsewhere" in cpa  # consumer-only, with the contrast stated


def test_cues_return_exact_spans_and_titles():
    found = {c["cue"]: c for c in cues.find_cues(TEXT)}
    for c in found.values():
        assert TEXT[c["start"] : c["end"]].strip() == TEXT[c["start"] : c["end"]]  # offsets round-trip, no stray whitespace
    assert {"gov_law_india", "courts_india", "arb_act", "arb_seat", "arb_one_sided", "gst", "indemnity", "stamp_duty", "liq_delay"} <= set(found)
    assert "Mumbai" in TEXT[found["courts_india"]["start"] : found["courts_india"]["end"]]
    assert TEXT[found["arb_one_sided"]["start"] : found["arb_one_sided"]["end"]].endswith("Company")


def test_foreign_law_is_distinguished_from_indian_law():
    f = {c["cue"] for c in cues.find_cues(FOREIGN)}
    assert "gov_law_foreign" in f and "gov_law_india" not in f
    assert "gov_law_india" in {c["cue"] for c in cues.find_cues(TEXT)}


def test_one_sided_arbitrator_appointment_fires_for_any_party_but_not_for_neutral_appointers():
    fires = lambda s: any(c["cue"] == "arb_one_sided" for c in cues.find_cues(s))
    assert fires("The dispute shall go to a sole arbitrator appointed by Bazaarwala Retail Private Limited.")
    assert fires("A sole arbitrator nominated by the Chief Engineer of the Department shall decide.")
    assert not fires("The sole arbitrator shall be appointed by mutual agreement of the parties.")
    assert not fires("The arbitrator shall be appointed by the High Court on the application of either party.")


def test_cues_do_not_fire_on_unrelated_text():
    assert cues.find_cues("The parties shall cooperate in good faith and meet quarterly to review progress.") == []


def test_every_cue_lens_reference_exists():
    ids = {x["id"] for x in lens.load()["entries"]}
    for c in cues.CUES:
        assert set(c.lens) <= ids, c.id
