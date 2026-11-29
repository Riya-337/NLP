"""Reading level of a piece of text: how hard it is to read, so "English" and "Simple English" can be compared with numbers.

  fk_grade        Flesch-Kincaid grade: roughly the school year needed to follow the text
  flesch          Flesch reading ease: 100 = very easy, below 30 = very hard
  avg_sentence    average words per sentence (sentence boundaries come from our legal-aware segmenter, so "Rs. 500" or
                  "Pvt. Ltd." does not count as a sentence end - the usual libraries' splitters get that wrong)
  hard_pct        share of words with three or more syllables (the "complex words" of the Gunning fog index)
  legalese        legal / archaic wording per 100 words, counted with the same word list the converter uses

Syllables are counted by a short rule (vowel groups, minus silent endings), not by a dictionary. Why: the usual library
(textstat) looks words up in NLTK's CMU dictionary, which it DOWNLOADS the first time it runs and keeps in memory - a hidden
download and extra RAM for a number that only needs to be roughly right. Checked word by word on the 3,700+ distinct words of
this project's own texts (src/experiments/syllable_check.py, result in reports/tables/syllable_check.json): the same count as
textstat for 90% of words (96% of running text), within one syllable for 99%, and no systematic shift in the grade. The grade
is an indicator of how heavy the wording is, not a measurement of whether someone understands the clause.
"""
from __future__ import annotations

import re

from src.data.segment import sentence_spans

_WORD = re.compile(r"[A-Za-z][A-Za-z'’-]*")
_VOWELS = re.compile(r"[aeiouy]{1,2}")
_SYLLABIC_ES = re.compile(r"(?:[sxzcg]|ch|sh)es$")  # services, changes, boxes, watches: the "es" is a syllable of its own
_CONSONANT_LES = re.compile(r"[^aeiouy]les$")  # tables, articles: "les" is a syllable (but "rules" and "files" are not)
_CONSONANT_LE = re.compile(r"[^aeiouy]le$")  # table, article (but not "rule", "mobile")
_CONSONANT_ES = re.compile(r"[^aeiouy]es$")
# two vowels in a row that are really two syllables (li-a-bility, vi-o-late, vir-tu-al), unlike the single sounds of
# "-tion", "-cial", "-cian", "-cious", "-nia" and "qua-" / "gua-"
_TWO_VOWELS = re.compile(r"(?<![ctsgxn])(?:ia|io|iu|eo)|(?<=[ctsgx])(?:ia|io|iu)(?![lnus])|(?<![qg])ua")
_WHOLE_WORDS = {"any": 2, "via": 2, "being": 2, "people": 2}


def syllables(word: str) -> int:
    """Number of syllables in an English word (at least 1 for any word with a letter, 0 otherwise)."""
    w = re.sub(r"[^a-z]", "", word.lower())
    if not w:
        return 0
    if w in _WHOLE_WORDS:
        return _WHOLE_WORDS[w]
    if w.startswith("any") and len(w) > 3:  # anyone, anything, anybody
        return 2 + syllables(w[3:])
    if len(w) <= 3:
        return 1
    extra = 1 if w.startswith("creat") else 0  # cre-ate, cre-ation
    if w.endswith(("ted", "ded")):  # wanted, needed: the "ed" is a syllable of its own (elsewhere - asked, signed - it is silent)
        pass
    elif w.endswith("ed"):
        w = w[:-2]
    elif w.endswith("es"):
        if not (_SYLLABIC_ES.search(w) or _CONSONANT_LES.search(w)):
            w = w[:-2] if _CONSONANT_ES.search(w) else w[:-1]
    elif w.endswith("e") and not _CONSONANT_LE.search(w):  # a silent final e
        w = w[:-1]
    w = re.sub(r"^y", "", w)  # a leading y is a consonant (year, your)
    return max(1, len(_VOWELS.findall(w)) + len(_TWO_VOWELS.findall(w)) + extra)


_END = re.compile(r"[.!?]+(?:\s|$)")


def _sentence_count(text: str) -> int:
    # Our segmenter finds a sentence start by its capital letter (that is how it tells "Rs. 500" from a real full stop), so a text
    # with no capitals at all (some scraped terms, a pasted chat message) would count as ONE huge sentence: count its full stops instead.
    no_capitals = not re.search(r"[A-Z]", text)
    n = 0
    for par in re.split(r"\n[ \t\r]*\n+|\n", text):
        if par.strip():
            n += max(1, len(_END.findall(par)) if no_capitals else len(sentence_spans(par)))
    return max(1, n)


def _counts(text: str) -> tuple[int, int, list[int]]:
    words = _WORD.findall(text)
    return len(words), (_sentence_count(text) if words else 0), [syllables(w) for w in words]


def fk_grade(text: str) -> float:
    """Flesch-Kincaid grade of a text (0.0 for a text with no words)."""
    n, sentences, syll = _counts(text)
    return 0.39 * n / sentences + 11.8 * sum(syll) / n - 15.59 if n else 0.0


def metrics(text: str) -> dict:
    n, sentences, syll = _counts(text)
    if n == 0:
        return {"words": 0, "sentences": 0, "avg_sentence": 0.0, "fk_grade": 0.0, "flesch": 0.0, "hard_pct": 0.0, "legalese": 0.0}
    wps, spw = n / sentences, sum(syll) / n
    from src.nlp.plain import engine

    return {
        "words": n,
        "sentences": sentences,
        "avg_sentence": round(wps, 1),
        "fk_grade": round(0.39 * wps + 11.8 * spw - 15.59, 1),
        "flesch": round(206.835 - 1.015 * wps - 84.6 * spw, 1),
        "hard_pct": round(100 * sum(1 for s in syll if s >= 3) / n, 1),
        "legalese": round(100 * engine().count_legalese(text) / n, 1),
    }


def band(grade: float) -> str:
    """A word for the grade: 'easy' (up to 6), 'plain' (7-9), 'hard' (10-12), 'very hard' (13 and above)."""
    return "easy" if grade <= 6 else "plain" if grade <= 9 else "hard" if grade <= 12 else "very hard"
