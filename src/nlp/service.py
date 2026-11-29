"""What the API returns for a piece of the contract's own wording: its plain-English version, how much easier it is to read,
and the unclear phrases in it. Used by POST /api/simplify.
"""
from __future__ import annotations

from src.nlp import ambiguity, plain, readability

MIN_WORDS_FOR_METRICS = 12  # a reading grade on a few words is noise


def process(texts: list[str], context: str = "") -> list[dict]:
    out = []
    for t in texts:
        res = plain.simplify(t, context=context)
        item = res.as_dict()
        item["ambiguities"] = [s.as_dict() for s in ambiguity.detect(t)]
        if len(t.split()) >= MIN_WORDS_FOR_METRICS:
            before = readability.metrics(t)
            after = readability.metrics(res.text) if res.changed else before
            item["metrics"] = {"before": before, "after": after}
        else:
            item["metrics"] = None
        out.append(item)
    return out
