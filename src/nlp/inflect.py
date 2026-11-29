"""A small English inflector: enough to expand a word list written in base forms ("terminate" -> "end") into every
surface form ("terminates" -> "ends", "terminated" -> "ended", "terminating" -> "ending").

Regular rules cover almost everything in the word list; the few irregular verbs we need on either side are in the
tables below. It is NOT a general-purpose inflector.
"""
from __future__ import annotations

# base -> (3rd person, past, past participle, -ing)
IRREGULAR_VERBS: dict[str, tuple[str, str, str, str]] = {
    "be": ("is", "was", "been", "being"),
    "break": ("breaks", "broke", "broken", "breaking"),
    "build": ("builds", "built", "built", "building"),
    "buy": ("buys", "bought", "bought", "buying"),
    "choose": ("chooses", "chose", "chosen", "choosing"),
    "cut": ("cuts", "cut", "cut", "cutting"),
    "do": ("does", "did", "done", "doing"),
    "find": ("finds", "found", "found", "finding"),
    "get": ("gets", "got", "got", "getting"),
    "give": ("gives", "gave", "given", "giving"),
    "go": ("goes", "went", "gone", "going"),
    "have": ("has", "had", "had", "having"),
    "hold": ("holds", "held", "held", "holding"),
    "hurt": ("hurts", "hurt", "hurt", "hurting"),
    "keep": ("keeps", "kept", "kept", "keeping"),
    "let": ("lets", "let", "let", "letting"),
    "lose": ("loses", "lost", "lost", "losing"),
    "make": ("makes", "made", "made", "making"),
    "meet": ("meets", "met", "met", "meeting"),
    "pay": ("pays", "paid", "paid", "paying"),
    "put": ("puts", "put", "put", "putting"),
    "say": ("says", "said", "said", "saying"),
    "see": ("sees", "saw", "seen", "seeing"),
    "send": ("sends", "sent", "sent", "sending"),
    "set": ("sets", "set", "set", "setting"),
    "show": ("shows", "showed", "shown", "showing"),
    "leave": ("leaves", "left", "left", "leaving"),
    "speed": ("speeds", "sped", "sped", "speeding"),
    "spend": ("spends", "spent", "spent", "spending"),
    "take": ("takes", "took", "taken", "taking"),
    "tell": ("tells", "told", "told", "telling"),
    "transfer": ("transfers", "transferred", "transferred", "transferring"),
    "think": ("thinks", "thought", "thought", "thinking"),
    "undertake": ("undertakes", "undertook", "undertaken", "undertaking"),
}

_VOWELS = "aeiou"


def _is_cvc(w: str) -> bool:
    """One-syllable consonant-vowel-consonant words double the last letter: stop -> stopped. (w, x, y never double.)"""
    if len(w) < 3 or w[-1] in "wxy" or w[-1] in _VOWELS:
        return False
    if w[-2] not in _VOWELS or w[-3] in _VOWELS:
        return False
    return sum(1 for ch in w if ch in _VOWELS) == 1  # keeps "open" -> "opened", "visit" -> "visited"


def _s(w: str) -> str:
    if w.endswith(("s", "x", "z", "ch", "sh", "o")):
        return w + "es"
    if w.endswith("y") and len(w) > 1 and w[-2] not in _VOWELS:
        return w[:-1] + "ies"
    return w + "s"


def _ed(w: str) -> str:
    if w.endswith("e"):
        return w + "d"
    if w.endswith("y") and len(w) > 1 and w[-2] not in _VOWELS:
        return w[:-1] + "ied"
    if _is_cvc(w):
        return w + w[-1] + "ed"
    return w + "ed"


def _ing(w: str) -> str:
    if w.endswith("ie"):
        return w[:-2] + "ying"
    if w.endswith("e") and not w.endswith(("ee", "oe", "ye")):
        return w[:-1] + "ing"
    if _is_cvc(w):
        return w + w[-1] + "ing"
    return w + "ing"


def verb_forms(base: str) -> tuple[str, str, str, str, str]:
    """-> (base, 3rd person, past, past participle, -ing). A multi-word verb ("carry out") inflects its first word."""
    head, _, rest = base.partition(" ")
    if head in IRREGULAR_VERBS:
        s, past, pp, ing = IRREGULAR_VERBS[head]
    else:
        s, past, pp, ing = _s(head), _ed(head), _ed(head), _ing(head)
    tail = f" {rest}" if rest else ""
    return (base, s + tail, past + tail, pp + tail, ing + tail)


def noun_forms(base: str) -> tuple[str, str]:
    """-> (singular, plural)."""
    if base.endswith(("s", "x", "z", "ch", "sh")):
        return base, base + "es"
    if base.endswith("y") and len(base) > 1 and base[-2] not in _VOWELS:
        return base, base[:-1] + "ies"
    return base, base + "s"


def pair_verb(source: str, target: str) -> list[tuple[str, str, str]]:
    """[(surface form of the source verb, matching form of the target verb, participle alternative)] for the five forms.

    A regular source verb has one surface form for both past and participle ("waived"), but the target may have two ("gave up" /
    "given up"). The first is used by default; the third item is the participle, to be used after has / is / been (see plain.py)."""
    sf, tf = verb_forms(source), verb_forms(target)
    out: list[tuple[str, str, str]] = []
    seen: set[str] = set()
    for i, (a, b) in enumerate(zip(sf, tf)):
        if a in seen:
            continue
        seen.add(a)
        alt = tf[3] if i == 2 and sf[2] == sf[3] and tf[2] != tf[3] else ""
        out.append((a, b, alt))
    return out


def pair_noun(source: str, target: str) -> list[tuple[str, str, str]]:
    return [(a, b, "") for a, b in zip(noun_forms(source), noun_forms(target))]
