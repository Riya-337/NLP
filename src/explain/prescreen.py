"""Automatic pre-screens run on EVERY explanation before the human study.

They are both quality control and reportable metrics. They catch a surprising share of real
faithfulness errors for almost no cost, but they do not replace the human study - they bound the
unfaithfulness rate from below (a clean pre-screen does not make an explanation faithful).

  numeral      every number in the explanation must appear in the span (invented thresholds)
  entity       every named entity in the explanation must appear in the span (invented parties)
  negation     polarity proxy: 'you may' where the span says 'may not' (and vice versa)
  banned       legal-advice / enforceability language
  length/level word budget (<= 60 words over slots 1-3) and Flesch-Kincaid grade <= 10
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field
from functools import lru_cache

WORD_BUDGET = 60
GRADE_TARGET = 10.0

_NUMW = {
    "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9, "ten": 10,
    "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17,
    "eighteen": 18, "nineteen": 19, "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60,
    "seventy": 70, "eighty": 80, "ninety": 90, "hundred": 100, "thousand": 1000, "million": 10**6,
    "billion": 10**9, "dozen": 12, "half": 0.5,
}  # 'one' is deliberately absent: it is overwhelmingly a pronoun/determiner ('one party')
_DIGITS = re.compile(r"(?<![\w.])\d[\d,]*(?:\.\d+)?")
_WORDS = re.compile(r"\b(" + "|".join(sorted(_NUMW, key=len, reverse=True)) + r")\b", re.I)

BANNED = re.compile(
    r"\b(?:illegal(?:ly)?|unlawful(?:ly)?|unenforceable|not enforceable|invalid|void(?:able)?|violat\w+|"
    r"against the law|contrary to (?:the )?law|you should (?:sue|not sign|refuse|consult)|legal advice|"
    r"you have a (?:strong )?case|will not hold up|would not hold up|breach(?:es)? (?:of )?(?:the )?(?:gdpr|law|statute)|"
    r"gdpr|unfair contract terms act|consumer protection (?:law|act)|statut\w+|enforceab\w+|lawsuit|liable under)\b",
    re.I,
)

_POS_MODAL = re.compile(r"\b(?:may|can|could|is entitled to|are entitled to|has the right to|have the right to|reserves? the right|is allowed to|are allowed to|will be able to)\b(?! not)", re.I)
_NEG_MODAL = re.compile(
    r"\b(?:may not|cannot|can not|can't|shall not|will not|must not|is not (?:allowed|permitted|liable|responsible)|are not (?:allowed|permitted)|"
    r"not be (?:liable|responsible)|in no event|under no circumstances|no liability|not responsible|not liable|disclaim\w*|never|may never)\b",
    re.I,
)

_NER_TYPES = {"PERSON", "ORG", "GPE", "LOC", "NORP", "FAC", "LAW", "PRODUCT", "EVENT", "WORK_OF_ART", "LANGUAGE"}
_NLP = None
_NLP_STATE = "unloaded"  # 'spacy' | 'heuristic'


def _get_nlp():
    """The shared pipeline (src/nlp/spacy_nlp.py): loaded once for the whole app, also used by the plain-English converter."""
    global _NLP, _NLP_STATE
    if _NLP_STATE == "unloaded":
        from src.nlp import spacy_nlp

        _NLP = spacy_nlp.get_nlp()
        _NLP_STATE = spacy_nlp.backend()
    return _NLP


def ner_backend() -> str:
    _get_nlp()
    return _NLP_STATE


# ---------------------------------------------------------------------------------------------
def numerals(text: str) -> set[float]:
    out: set[float] = set()
    for m in _DIGITS.finditer(text):
        try:
            out.add(float(m.group().replace(",", "").rstrip(".")))
        except ValueError:
            pass
    for m in _WORDS.finditer(text):
        out.add(float(_NUMW[m.group(1).lower()]))
    return out


def check_numerals(expl: str, span: str) -> tuple[bool, list[float]]:
    bad = sorted(n for n in numerals(expl) if n not in numerals(span))
    return (not bad), bad


def _norm(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]+", "", re.sub(r"\s+", " ", s.lower())).strip()


@lru_cache(maxsize=8192)
def _entities(expl: str) -> tuple[str, ...]:
    """Named entities in an explanation. Cached: template explanations repeat constantly and spaCy is the
    slow part of the pre-screens."""
    nlp = _get_nlp()
    ents: list[str] = []
    if nlp is not None:
        ents = [e.text for e in nlp(expl).ents if e.label_ in _NER_TYPES]
    else:  # heuristic fallback: capitalised phrases that are not sentence-initial
        for sent in re.split(r"(?<=[.!?])\s+", expl):
            for t in sent.split()[1:]:
                w = t.strip(".,;:()\"'")
                if w[:1].isupper() and w.upper() != w and len(w) > 2:
                    ents.append(w)
    return tuple(ents)


def check_entities(expl: str, span: str) -> tuple[bool, list[str]]:
    ns = _norm(span)
    bad = [e for e in _entities(expl) if _norm(re.sub(r"^(?:the|a|an)\s+", "", e, flags=re.I)) not in ns]
    return (not bad), bad


def check_negation(expl: str, span: str) -> tuple[bool, str]:
    sp_pos, sp_neg = bool(_POS_MODAL.search(span)), bool(_NEG_MODAL.search(span))
    ex_pos, ex_neg = bool(_POS_MODAL.search(expl)), bool(_NEG_MODAL.search(expl))
    if sp_neg and not sp_pos and ex_pos and not ex_neg:
        return False, "explanation asserts permission where the span restricts"
    if sp_pos and not sp_neg and ex_neg and not ex_pos:
        return False, "explanation asserts restriction where the span grants"
    return True, ""


def check_banned(expl: str) -> tuple[bool, list[str]]:
    hits = sorted({m.group(0).lower() for m in BANNED.finditer(expl)})
    return (not hits), hits


@lru_cache(maxsize=8192)
def reading_grade(text: str) -> float:
    from src.nlp.readability import fk_grade  # our own syllable rule: no dictionary download (see the module's note)

    return float(fk_grade(text))


def word_count(text: str) -> int:
    return len(re.findall(r"\b[\w'\-]+\b", text))


@dataclass
class PrescreenReport:
    numeral: bool
    entity: bool
    negation: bool
    banned: bool
    length: bool
    reading_level: bool
    grade: float
    words: int
    details: dict = field(default_factory=dict)

    @property
    def all_ok(self) -> bool:
        return all([self.numeral, self.entity, self.negation, self.banned, self.length, self.reading_level])

    def to_dict(self) -> dict:
        return {
            "numeral": self.numeral, "entity": self.entity, "negation": self.negation, "banned": self.banned,
            "length": self.length, "reading_level": self.reading_level, "grade": self.grade,
            "words": self.words, "all_ok": self.all_ok, "details": self.details,
        }


def run_prescreens(expl_slots: str, span_text: str, *, check_level: bool = True) -> PrescreenReport:
    n_ok, n_bad = check_numerals(expl_slots, span_text)
    e_ok, e_bad = check_entities(expl_slots, span_text)
    g_ok, g_msg = check_negation(expl_slots, span_text)
    b_ok, b_hits = check_banned(expl_slots)
    wc = word_count(expl_slots)
    grade = reading_grade(expl_slots) if check_level and expl_slots.strip() else 0.0
    return PrescreenReport(
        n_ok, e_ok, g_ok, b_ok, wc <= WORD_BUDGET, grade <= GRADE_TARGET, round(grade, 1), wc,
        {"numerals": n_bad, "entities": e_bad, "negation": g_msg, "banned": b_hits},
    )
