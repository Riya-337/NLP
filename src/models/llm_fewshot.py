"""Few-shot demonstrations for C2/C3: 8 examples retrieved from TRAIN by TF-IDF similarity.

The Unfair-ToS training data has no gold rationale, so a positive demonstration's
`verbatim_quote` is the TF-IDF model's own rationale for that training sentence (exact
coef*x attribution at the 30% budget) and its explanation comes from the deterministic template
generator. Both are derived from TRAIN only - no test leakage - and the choice is documented.
"""
from __future__ import annotations

import json
from typing import Callable, Sequence

import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer

from src.data.labels import UTOS_LABELS
from src.explain.generate import explain_text
from src.models.tfidf import TfidfSystem


def make_demo_fn(train_texts: Sequence[str], train_Y: np.ndarray, tfidf: TfidfSystem, k: int = 8, max_quote_words: int = 14) -> Callable[[str], list[tuple[str, str]]]:
    vec = TfidfVectorizer(ngram_range=(1, 2), min_df=1, sublinear_tf=True, lowercase=True)
    X = vec.fit_transform(train_texts)
    cache: dict[int, str] = {}

    def answer(i: int) -> str:
        if i in cache:
            return cache[i]
        labs = np.where(train_Y[i] == 1)[0]
        if len(labs) == 0:
            cache[i] = json.dumps({"findings": []})
            return cache[i]
        findings = []
        t = train_texts[i]
        for j in labs:
            ev = tfidf.evidence_for(t, int(j))["budgets"][30]
            quote = t[ev[0][0] : ev[0][1]] if ev else t
            if len(quote.split()) > max_quote_words:
                quote = " ".join(quote.split()[:max_quote_words])
            ex = explain_text(UTOS_LABELS[int(j)], quote, checks=False)
            findings.append({"label": UTOS_LABELS[int(j)], "verbatim_quote": quote, "risk_level": "medium", "explanation": ex.text, "confidence": 0.9})
        cache[i] = json.dumps({"findings": findings}, ensure_ascii=False)
        return cache[i]

    def demos(text: str) -> list[tuple[str, str]]:
        sims = (X @ vec.transform([text]).T).toarray().ravel()
        idx = [int(i) for i in np.argsort(-sims) if train_texts[int(i)] != text][:k]
        return [(train_texts[i], answer(i)) for i in reversed(idx)]  # most similar last, nearest the query

    return demos
