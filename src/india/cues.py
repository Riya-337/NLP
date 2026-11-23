"""India-aware CUES: deterministic, rule-based checks whose evidence is the regex match itself.

They are not model predictions. Each one highlights a drafting feature an Indian reviewer would look at first
(seat of arbitration, which courts, who appoints the arbitrator, foreign governing law, stamp duty, GST, ...),
and points at the matching lens entry. Because the evidence is the exact matched text, groundedness holds by
construction and there is nothing to explain away - "the contract says X here" is all they claim.
"""
from __future__ import annotations

import re
from dataclasses import dataclass

CITIES = (
    "Mumbai|Delhi|New Delhi|Bengaluru|Bangalore|Chennai|Kolkata|Hyderabad|Pune|Gurugram|Gurgaon|Noida|Ahmedabad|"
    "Jaipur|Lucknow|Chandigarh|Kochi|Bhubaneswar|Patna|Indore|Nagpur|Thane|Bhopal|Surat|Visakhapatnam|Coimbatore"
)
FOREIGN = (
    "New York|California|Delaware|Texas|England|English|Singapore|Hong Kong|Dubai|Ireland|Netherlands|Switzerland|"
    "Massachusetts|Washington|Florida|Illinois|Scotland|Germany|France"
)
_FLAGS = re.I


@dataclass(frozen=True)
class Cue:
    id: str
    title: str
    family: str
    lens: tuple[str, ...]
    note: str
    pattern: re.Pattern


def _p(s: str) -> re.Pattern:
    return re.compile(s, _FLAGS)


CUES: tuple[Cue, ...] = (
    Cue("gov_law_india", "Governing law: India", "dispute_capture", ("ica-28",),
        "The contract is governed by Indian law.",
        _p(r"(?:governed\s+(?:by|under)|construed\s+(?:in\s+accordance\s+with|under)|subject\s+to)[^.;]{0,80}?\blaws?\s+(?:of|in\s+force\s+in)\s+India\b")),
    Cue("gov_law_foreign", "Foreign governing law", "dispute_capture", ("ica-28",),
        "The contract is governed by a non-Indian law. Check how that interacts with Indian courts and the parties' location.",
        _p(rf"(?:governed\s+(?:by|under)|construed\s+(?:in\s+accordance\s+with|under))[^.;]{{0,80}}?\blaws?\s+of\s+(?:the\s+)?(?:State\s+of\s+|Republic\s+of\s+|Commonwealth\s+of\s+)?(?:{FOREIGN})\b")),
    Cue("courts_india", "Exclusive courts named", "dispute_capture", ("ica-28", "cpa-forum"),
        "Disputes are sent to the courts of a named Indian place. Check whether that court would otherwise have jurisdiction, and, for a consumer, where they could file.",
        _p(rf"(?:(?:exclusive|sole)\s+)?jurisdiction\s+of\s+(?:the\s+)?(?:competent\s+)?courts?\s+(?:at|in|of)\s+(?:{CITIES})\b"
           rf"|courts?\s+(?:at|in|of)\s+(?:{CITIES})\b[^.;]{{0,50}}?\b(?:exclusive|sole)\s+jurisdiction")),
    Cue("arb_act", "Arbitration under the 1996 Act", "dispute_capture", ("arb-act",),
        "The clause invokes the Arbitration and Conciliation Act, 1996.",
        _p(r"Arbitration\s+(?:and|&)\s+Conciliation\s+Act,?\s*(?:of\s+)?1996")),
    Cue("arb_seat", "Seat / venue of arbitration", "dispute_capture", ("arb-act",),
        "The clause names where arbitration takes place. The seat matters for which courts supervise the arbitration.",
        _p(rf"(?:seat|place|venue)\s+of\s+(?:the\s+)?arbitration[^.;]{{0,60}}?\b(?:{CITIES}|Singapore|London|Dubai|Paris|Hong Kong)\b")),
    Cue("arb_one_sided", "Arbitrator chosen by one party", "dispute_capture", ("arb-act",),
        "The arbitrator is appointed or nominated by one of the parties. Check how the appointment procedure works.",
        # fires for "appointed by <anyone>" EXCEPT neutral appointers (mutual agreement, the parties, a court, an institution)
        _p(r"(?:sole\s+)?arbitrator\b[^.;]{0,80}?\b(?:appointed|nominated|named|designated)\s+by\s+"
           r"(?!(?:mutual|the\s+parties|both|each|agreement|consent|the\s+(?:hon.ble\s+)?(?:high|supreme)\s+court|the\s+court|the\s+(?:indian\s+)?council|"
           r"the\s+(?:arbitration\s+)?institute|the\s+centre|the\s+chamber|an?\s+independent|the\s+arbitration|the\s+designated\s+institution))"
           r"(?:the\s+)?[\w.&'-]+(?:\s+(?:of\s+(?:the\s+)?)?(?:Engineer|Engineer-in-Charge|Retail|Private|Limited|Department|Authority|Corporation|Company)\b)*")),
    Cue("stamp_duty", "Stamp duty", "rights_transfer", ("stamp",),
        "The agreement mentions stamp duty or stamping.", _p(r"\bstamp\s+dut(?:y|ies)\b|\bstamping\b|\bstamp\s+paper\b")),
    Cue("gst", "GST / taxes", "obligation_expansion", (),
        "Indirect tax (GST) is mentioned. Who bears it, and is it included in the price?", _p(r"\bGST\b|goods\s+and\s+services\s+tax|\bTDS\b|tax\s+deducted\s+at\s+source")),
    Cue("indemnity", "Indemnity", "liability_shifting", (),
        "One party agrees to make good the other's losses. Check scope, caps and carve-outs.", _p(r"\bindemnif(?:y|ies|ied|ication)\b|\bhold\s+harmless\b")),
    Cue("force_majeure", "Force majeure", "exit_restriction", (),
        "Events beyond control that excuse performance. Check what is listed and what notice is needed.", _p(r"\bforce\s+majeure\b")),
    Cue("liq_delay", "Compensation for delay", "liability_shifting", ("ica-74",),
        "A stated sum is payable for delay or breach. Check whether it is a ceiling and whether it looks proportionate.",
        _p(r"(?:liquidated\s+damages|compensation\s+for\s+delay|(?:penalty|damages)\s+(?:at\s+the\s+rate\s+of|of)\s+(?:Rs\.?|INR|₹)\s*[\d,]+)")),
    Cue("indian_statute", "Indian statute referenced", "unilateral_power", (),
        "The text refers to an Indian statute; read the cited provision.",
        _p(r"Indian\s+Contract\s+Act|Information\s+Technology\s+Act|Digital\s+Personal\s+Data\s+Protection\s+Act|Consumer\s+Protection\s+Act|Companies\s+Act,?\s*20\d\d|Indian\s+Stamp\s+Act")),
)


def find_cues(text: str, max_per_cue: int = 6) -> list[dict]:
    """-> [{cue, title, family, lens, note, start, end}] with exact offsets into `text`."""
    out: list[dict] = []
    for c in CUES:
        n = 0
        for m in c.pattern.finditer(text):
            s, e = m.start(), m.end()
            # trim leading/trailing whitespace the pattern may have swallowed
            while s < e and text[s].isspace():
                s += 1
            while e > s and text[e - 1].isspace():
                e -= 1
            if e <= s:
                continue
            out.append({"cue": c.id, "title": c.title, "family": c.family, "lens": list(c.lens), "note": c.note, "start": s, "end": e})
            n += 1
            if n >= max_per_cue:
                break
    out.sort(key=lambda d: d["start"])
    return out
