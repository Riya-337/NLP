"""Unclear wording: phrases that can be read two ways, or that leave the real limit open.

This is a lexicon-based check (data/nlp/vague.json): 23 families of wording such as "reasonable", "from time to time", "sole
discretion", "including but not limited to", "and/or", "may not", with the reason it is unclear and what to ask, in English,
Simple English and Hindi. It reports WHERE the wording is (character offsets) so the screen can underline it.

It never says a clause is unfair or unlawful. It points at words and says what to ask.
"""
from __future__ import annotations

import json
import re
from dataclasses import dataclass
from functools import lru_cache

from src.utils.paths import DATA

DATA_FILE = DATA / "nlp" / "vague.json"


@dataclass(frozen=True)
class Span:
    id: str
    kind: str
    start: int
    end: int

    def as_dict(self) -> dict:
        return {"id": self.id, "kind": self.kind, "start": self.start, "end": self.end}


@lru_cache(maxsize=1)
def lexicon() -> dict:
    return json.loads(DATA_FILE.read_text(encoding="utf-8"))


@lru_cache(maxsize=1)
def _compiled() -> list[tuple[str, str, re.Pattern]]:
    return [(it["id"], it["kind"], re.compile(it["pattern"], re.I)) for it in lexicon()["items"]]


def detect(text: str) -> list[Span]:
    """Every unclear phrase in `text`, left to right. Where two phrases overlap the earlier / longer one wins."""
    found: list[Span] = []
    for iid, kind, rx in _compiled():
        for m in rx.finditer(text):
            if m.end() > m.start():
                found.append(Span(iid, kind, m.start(), m.end()))
    found.sort(key=lambda s: (s.start, -(s.end - s.start)))
    out: list[Span] = []
    last_end = -1
    for s in found:
        if s.start >= last_end:
            out.append(s)
            last_end = s.end
    return out
