"""The India lens: curated, source-labelled Indian-law REVIEW POINTERS per clause type.

Design rules (they follow from the project's central claim):
  * The lens is STATIC and human-curated (data/india/lens.json). It is never generated from the span and never
    appears inside a generated explanation - the explanation may only claim what the span says, which is what makes
    its faithfulness measurable. Indian law is context the reviewer reads *next to* it.
  * Every entry says WHO it applies to (consumer / employee / b2b / government) and what is different elsewhere,
    because the same clause can be treated differently depending on who is bound and where.
  * Every entry carries a status: 'verified-secondary' / 'verified-definition' (checked against a cited secondary
    source) or 'to-verify' (general knowledge; must be checked on India Code before citing).
  * Pointers say where to look. They never say a clause is void, illegal or enforceable.
"""
from __future__ import annotations

import json
import re
from functools import lru_cache

from src.data.labels import CUAD_FAMILY, UTOS_LABELS
from src.utils.paths import DATA

LENS_PATH = DATA / "india" / "lens.json"
STATUSES = {"verified-secondary", "verified-definition", "to-verify"}
BANNED = re.compile(r"\b(illegal|unlawful|unenforceable|not enforceable|invalid|you should sue)\b", re.I)


@lru_cache(maxsize=1)
def load() -> dict:
    return json.loads(LENS_PATH.read_text(encoding="utf-8"))


def validate(lens: dict | None = None) -> list[str]:
    """-> list of problems (empty = valid). Used by tests and at server start."""
    lens = lens or load()
    known = set(UTOS_LABELS) | set(CUAD_FAMILY)
    groups = set(lens["groups"])
    problems: list[str] = []
    seen: set[str] = set()
    for e in lens["entries"]:
        i = e.get("id", "?")
        if i in seen:
            problems.append(f"{i}: duplicate id")
        seen.add(i)
        for k in ("title", "statute", "section", "gist", "applies_to", "elsewhere", "check", "status"):
            if not e.get(k):
                problems.append(f"{i}: missing {k}")
        if e.get("status") not in STATUSES:
            problems.append(f"{i}: bad status {e.get('status')!r}")
        if e.get("status", "").startswith("verified") and not e.get("source"):
            problems.append(f"{i}: a 'verified' entry needs a source URL")
        for l in e.get("labels", []):
            if l not in known:
                problems.append(f"{i}: unknown label {l!r}")
        for g in e.get("applies_to", []):
            if g not in groups:
                problems.append(f"{i}: unknown group {g!r}")
        text = " ".join(str(e.get(k, "")) for k in ("gist", "elsewhere", "check", "title"))
        if BANNED.search(text):
            problems.append(f"{i}: states a legality/enforceability verdict")
    return problems


# The same rule as BANNED, for the Hindi wording: no "illegal / unlawful / invalid / unenforceable" verdicts.
BANNED_HI = re.compile(r"अवैध|गैर-?क़?ानूनी|ग़ैर-?क़?ानूनी|ग़ैरक़ानूनी|अमान्य|लागू नहीं (?:करवाई|कराई) जा सकती|मुक़दमा कर")


def validate_i18n(tr: dict | None = None) -> list[str]:
    """Every lens entry and every India cue must have Simple English and Hindi text for each field, with no verdict wording."""
    from src import i18n

    tr = tr or i18n.india()
    problems: list[str] = []
    for e in load()["entries"]:
        for lang in i18n.LANGS:
            row = (tr["lens"].get(e["id"]) or {}).get(lang) or {}
            for k in ("title", "gist", "elsewhere", "check", "statute", "section"):
                if not row.get(k):
                    problems.append(f"{e['id']}[{lang}]: missing {k}")
            text = " ".join(row.values())
            if BANNED.search(text) or BANNED_HI.search(text):
                problems.append(f"{e['id']}[{lang}]: states a legality/enforceability verdict")
    from src.india.cues import CUES

    for c in CUES:
        for lang in i18n.LANGS:
            row = (tr["cues"].get(c.id) or {}).get(lang) or {}
            if not (row.get("title") and row.get("note")):
                problems.append(f"cue {c.id}[{lang}]: missing title or note")
    for lang in i18n.LANGS:
        meta = tr["lens_meta"].get(lang) or {}
        if not meta.get("disclaimer") or set(meta.get("groups", {})) != set(load()["groups"]):
            problems.append(f"lens_meta[{lang}]: disclaimer or groups incomplete")
        if set(meta.get("status", {})) != STATUSES:
            problems.append(f"lens_meta[{lang}]: status labels incomplete")
    return problems


def for_label(label: str) -> list[dict]:
    return [e for e in load()["entries"] if label in e["labels"]]


def by_id(entry_id: str) -> dict | None:
    return next((e for e in load()["entries"] if e["id"] == entry_id), None)
