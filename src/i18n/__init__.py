"""Reading-level and language options for explanations: Simple English and Hindi.

These are NOT machine translation of the contract. They are hand-written parallel versions of the fixed
explanation templates, the label names and the Indian-law pointers, filled with facts that are copied verbatim
from the evidence span. The contract's own words are never altered or translated by the server.
"""
from __future__ import annotations

import json
from functools import lru_cache

from src.data.labels import FAMILIES, definition_of, display_name
from src.explain.facts import Facts
from src.i18n import hindi, names, simple
from src.utils.paths import DATA

LANGS = ("simple", "hi")
LANGUAGES = [
    {"code": "en", "name": "English", "native": "English", "mode": "full"},
    {"code": "simple", "name": "Simple English", "native": "Simple English", "mode": "full"},
    {"code": "hi", "name": "Hindi", "native": "हिन्दी", "mode": "full"},
]
_MOD = {"simple": simple, "hi": hindi}
I18N_DIR = DATA / "i18n"
INDIA_I18N = DATA / "india" / "i18n.json"


def label_name(lang: str, label: str) -> str:
    return names.LABELS.get(lang, {}).get(label) or display_name(label)


def label_definition(lang: str, label: str) -> str:
    return names.DEFS.get(lang, {}).get(label) or definition_of(label)


def slots(lang: str, label: str, handed_text: str, *, supported: bool, needs_generic: bool) -> tuple[str, str, str]:
    """The three explanation slots in `lang`, mirroring explain.generate.explain_text's branching exactly."""
    mod = _MOD[lang]
    if needs_generic:
        return mod.generic(label, label_definition(lang, label))
    if not supported:
        return mod.hedged(label_name(lang, label))
    return mod.TEMPLATES[label](Facts(handed_text))


def all_slots(label: str, handed_text: str, *, supported: bool, has_template: bool) -> dict[str, dict[str, str]]:
    out = {}
    for lang in LANGS:
        mod = _MOD[lang]
        generic = not has_template or label not in mod.TEMPLATES
        s = slots(lang, label, handed_text, supported=supported, needs_generic=generic)
        out[lang] = {"says": s[0], "why": s[1], "look": s[2]}
    return out


def label_gist(lang: str, label: str) -> str:
    """One plain sentence about what this kind of clause means ('' when we have none for the label)."""
    return names.GIST.get(lang, {}).get(label, "")


def label_i18n(label: str) -> dict[str, dict[str, str]]:
    """Name, definition and one-line gist of a label in every language; English ('en') carries only the gist (its name and definition are the finding's own)."""
    out = {lang: {"display": label_name(lang, label), "definition": label_definition(lang, label), "gist": label_gist(lang, label)} for lang in LANGS}
    out["en"] = {"gist": label_gist("en", label)}
    return out


def family_i18n() -> dict[str, dict[str, dict[str, str]]]:
    return {fid: {lang: names.FAMILIES[lang][fid] for lang in LANGS} for fid in FAMILIES}


@lru_cache(maxsize=1)
def india() -> dict:
    """{lens: {entry id: {lang: {...}}}, cues: {cue id: {lang: {title, note}}}, lens_meta: {lang: {...}}}"""
    return json.loads(INDIA_I18N.read_text(encoding="utf-8")) if INDIA_I18N.exists() else {"lens": {}, "cues": {}, "lens_meta": {}}


@lru_cache(maxsize=1)
def glossary() -> list[dict]:
    p = I18N_DIR / "glossary.json"
    return json.loads(p.read_text(encoding="utf-8"))["terms"] if p.exists() else []
