"""TF-IDF analysers must equal sklearn's built-ins; rationales must be EXACT (coef * x)."""
import random
import string
from collections import Counter

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from src.evidence.select import budget_window, mass_evidence, remove_spans, words
from src.models.tfidf import TfidfSystem, char_analyzer, char_analyzer_offsets, word_analyzer, word_analyzer_offsets


def _rand_text(rnd, n=12):
    vocab = ["indemnify", "Indemnification", "terminate", "Café", "re-sign", "30", "A.", "you", "(a)", "x", "naïve", "ACME's", "liable;", "ß"]
    return " ".join(rnd.choice(vocab + [rnd.choice(string.ascii_lowercase) * rnd.randint(2, 7)]) for _ in range(n))


def test_word_analyzer_matches_sklearn():
    rnd = random.Random(1)
    ref = TfidfVectorizer(ngram_range=(1, 2), strip_accents="unicode", lowercase=True).build_analyzer()
    for _ in range(60):
        t = _rand_text(rnd)
        assert Counter(word_analyzer(t)) == Counter(ref(t)), t


def test_char_wb_analyzer_matches_sklearn_on_punctuation_split_text():
    import re

    rnd = random.Random(2)
    ref = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), strip_accents="unicode", lowercase=True).build_analyzer()
    for _ in range(60):
        t = _rand_text(rnd)
        presplit = " ".join(re.findall(r"\w+|[^\w\s]", t))  # what sklearn sees if punctuation is its own token
        assert Counter(char_analyzer(t)) == Counter(ref(presplit)), t


def test_punctuation_spacing_does_not_change_features():
    """LexGLUE text ('time , change .') and real text ('time, change.') must featurise identically."""
    spaced = "we may , from time to time , change these terms of use ."
    normal = "We may, from time to time, change these terms of use."
    assert Counter(char_analyzer(spaced)) == Counter(char_analyzer(normal))
    assert Counter(word_analyzer(spaced)) == Counter(word_analyzer(normal))


def test_offsets_point_inside_the_text():
    t = "We may terminate your account at any time."
    for feat, s, e in word_analyzer_offsets(t) + char_analyzer_offsets(t):
        assert 0 <= s < e <= len(t)
    f = {f: (s, e) for f, s, e in word_analyzer_offsets(t)}
    assert t[slice(*f["terminate your"])].lower() == "terminate your"


def test_attribution_is_exactly_the_model():
    rnd = np.random.default_rng(0)
    pos = ["we may terminate your account at any time without notice", "provider may terminate access at its sole discretion",
           "we reserve the right to terminate or suspend your account", "your account may be terminated at any time"]
    neg = ["the weather is nice today", "this service is provided in english", "you can contact support by email",
           "payments are processed monthly", "our office is located downtown", "all prices include tax"]
    texts = (pos * 3) + (neg * 3)
    Y = np.array([[1]] * 12 + [[0]] * 18)
    sysm = TfidfSystem(["Unilateral termination"], seed=0)
    sysm.fit(texts, Y, texts, Y, c_grid=(1, 10), variants=("lr",), verbose=False)
    for t in ("we may terminate your account at any time", "the weather is nice"):
        occ, b = sysm.occurrence_contributions(t, 0)
        total = sum(c for _, _, c in occ) + b
        assert abs(total - sysm.decision([t])[0, 0]) < 1e-9, (total, sysm.decision([t])[0, 0])


def test_budget_window_and_mass_evidence_geometry():
    text = "aaa bbb ccc ddd eee fff ggg hhh iii jjj"
    ws = words(text)
    sc = np.zeros(len(ws))
    sc[3:5] = [1.0, 2.0]  # "ddd eee" carry the signal
    s, e = budget_window(ws, sc, 20)
    assert text[s:e] == "ddd eee"
    runs = mass_evidence(ws, sc, mass=0.9)
    assert len(runs) == 1 and text[runs[0][0] : runs[0][1]] == "ddd eee"
    assert remove_spans(text, [(s, e)]) == "aaa bbb ccc fff ggg hhh iii jjj"
