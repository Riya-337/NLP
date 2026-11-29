"""System A - TF-IDF + linear model, with EXACT rationales.

For a linear model over sparse features the contribution of feature j is exactly
coef[label, j] * x[j]; attribution is not an approximation, it is the model. The vectorisers use
custom analysers that yield (ngram, start, end) so each contributing n-gram maps back to its
characters in the unit - the same analyser is used for training, so the two can never drift.

Spec (plan): word 1-2gram (min_df=2) + char_wb 3-5gram (min_df=3), sublinear tf, one logistic
regression per label (class_weight="balanced", liblinear), C swept per label on dev, then a
per-label decision threshold tuned on dev. An SGD modified_huber variant is fitted too and the
better one (dev macro-F1, tuned thresholds) is kept; the choice is recorded.
"""
from __future__ import annotations

import re
import time
from collections import Counter
from functools import partial
from typing import Mapping, Sequence

import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer, strip_accents_unicode
from sklearn.linear_model import LogisticRegression, SGDClassifier
from sklearn.metrics import average_precision_score
from sklearn.pipeline import FeatureUnion

from src.evidence import ground as G
from src.evidence.select import chars_to_word_scores, evidence_variants, words
from src.models.base import make_run_id, thresholds_for
from src.models.calibration import PlattCalibrator, best_f1_threshold, operating_points
from src.schema import Prediction, Span

_TOKEN = re.compile(r"(?u)\b\w\w+\b")
_WS = re.compile(r"\s+")
C_GRID = (0.01, 0.1, 1, 10, 100)


# ---------------------------------------------------------------------------------------------
# offset-aware analysers (must reproduce sklearn's built-in word / char_wb analysers exactly)
# ---------------------------------------------------------------------------------------------
def word_analyzer_offsets(text: str, ngram: tuple[int, int] = (1, 2)) -> list[tuple[str, int, int]]:
    toks = [(strip_accents_unicode(m.group().lower()), m.start(), m.end()) for m in _TOKEN.finditer(text)]
    out = []
    lo, hi = ngram
    for n in range(lo, hi + 1):
        for i in range(0, len(toks) - n + 1):
            feat = " ".join(t for t, _, _ in toks[i : i + n])
            out.append((feat, toks[i][1], toks[i + n - 1][2]))
    return out


_CHAR_TOKEN = re.compile(r"\w+|[^\w\s]")


def char_analyzer_offsets(text: str, ngram: tuple[int, int] = (3, 5)) -> list[tuple[str, int, int]]:
    """char_wb n-grams over *punctuation-split* tokens. LexGLUE's Unfair-ToS text is lower-cased
    with punctuation already separated by spaces ('time , change'); real contracts are not. Splitting
    punctuation into its own tokens makes the features identical for both, so what the model learned
    on LexGLUE transfers to pasted documents."""
    out = []
    lo, hi = ngram
    for m in _CHAR_TOKEN.finditer(text):
        ws, we = m.start(), m.end()
        w_raw = m.group()
        w = strip_accents_unicode(w_raw.lower())
        same_len = len(w) == len(w_raw)
        pw = " " + w + " "
        w_len = len(pw)
        for n in range(lo, hi + 1):
            offset = 0
            cand = [(pw[offset : offset + n], offset)]
            while offset + n < w_len:
                offset += 1
                cand.append((pw[offset : offset + n], offset))
            for g, off in cand:
                if same_len:  # padded position p maps to raw char ws + p - 1 (clipped to the word)
                    s = min(max(ws + off - 1, ws), we)
                    e = max(min(ws + off - 1 + n, we), s)
                    if e == s:
                        e = min(s + 1, we)
                else:
                    s, e = ws, we
                out.append((g, s, e))
            if offset == 0:
                break
    return out


def word_analyzer(text: str, ngram=(1, 2)) -> list[str]:
    return [f for f, _, _ in word_analyzer_offsets(text, ngram)]


def char_analyzer(text: str, ngram=(3, 5)) -> list[str]:
    return [f for f, _, _ in char_analyzer_offsets(text, ngram)]


def _vectorizers(word_ngram=(1, 2), char_ngram=(3, 5)) -> FeatureUnion:
    return FeatureUnion(
        [
            ("word", TfidfVectorizer(analyzer=partial(word_analyzer, ngram=word_ngram), min_df=2, sublinear_tf=True)),
            ("char", TfidfVectorizer(analyzer=partial(char_analyzer, ngram=char_ngram), min_df=3, sublinear_tf=True)),
        ]
    )


# ---------------------------------------------------------------------------------------------
class TfidfSystem:
    name = "tfidf"

    def __init__(self, labels: Sequence[str], word_ngram=(1, 2), char_ngram=(3, 5), seed: int = 42):
        self.labels = list(labels)
        self.word_ngram, self.char_ngram, self.seed = word_ngram, char_ngram, seed
        self.features = _vectorizers(word_ngram, char_ngram)
        self.coef: np.ndarray | None = None  # (L, F)
        self.intercept: np.ndarray | None = None
        self.C: list[float] = []
        self.variant = "lr"
        self.calibrators: list[PlattCalibrator] = []
        self.operating: dict[str, dict[str, dict[str, float]]] = {}
        self.fit_report: dict = {}
        self._n_word = 0

    # -------------------------------------------------------------------------- training
    def _fit_linear(self, X, y, C, variant):
        if variant == "lr":
            m = LogisticRegression(C=C, class_weight="balanced", max_iter=2000, solver="liblinear")
        else:  # SGD modified_huber; alpha ~ 1/(C*n)
            m = SGDClassifier(loss="modified_huber", alpha=1.0 / (C * max(X.shape[0], 1)), class_weight="balanced",
                              max_iter=60, tol=None, random_state=self.seed)
        m.fit(X, y)
        return m.coef_.ravel().copy(), float(m.intercept_[0])

    def fit(
        self,
        texts: Sequence[str],
        Y: np.ndarray,
        dev_texts: Sequence[str],
        Y_dev: np.ndarray,
        train_mask: np.ndarray | None = None,
        c_grid: Sequence[float] = C_GRID,
        variants: Sequence[str] = ("lr", "sgd"),
        verbose: bool = True,
    ) -> "TfidfSystem":
        t0 = time.time()
        Y, Y_dev = np.asarray(Y), np.asarray(Y_dev)
        L = len(self.labels)
        mask = np.ones_like(Y, dtype=bool) if train_mask is None else np.asarray(train_mask, dtype=bool)
        used = mask.any(axis=1)
        Xtr = self.features.fit_transform([t for t, u in zip(texts, used) if u]).tocsr()
        row_of = np.cumsum(used) - 1  # original row -> row in Xtr
        Xdev = self.features.transform(list(dev_texts)).tocsr()
        self._n_word = len(self.features.transformer_list[0][1].vocabulary_)
        F = Xtr.shape[1]
        best = {}
        for variant in variants:
            coef = np.zeros((L, F))
            icpt = np.zeros(L)
            Cs = []
            for j in range(L):
                rows = row_of[np.where(mask[:, j] & used)[0]]
                yj = Y[np.where(mask[:, j] & used)[0], j]
                if yj.sum() == 0 or yj.sum() == len(yj):
                    Cs.append(float("nan"))
                    icpt[j] = -10.0
                    continue
                top = (-1.0, None, None, None)
                for C in c_grid:
                    w, b = self._fit_linear(Xtr[rows], yj, C, variant)
                    s = Xdev @ w + b
                    ap = average_precision_score(Y_dev[:, j], s) if Y_dev[:, j].sum() else 0.0
                    if ap > top[0]:
                        top = (ap, C, w, b)
                Cs.append(top[1])
                coef[j], icpt[j] = top[2], top[3]
            S = Xdev @ coef.T + icpt
            f1s = []
            for j in range(L):
                f1s.append(best_f1_threshold(Y_dev[:, j], S[:, j])[1] if Y_dev[:, j].sum() else 0.0)
            best[variant] = dict(coef=coef, icpt=icpt, C=Cs, dev_macro_f1=float(np.mean(f1s)))
            if verbose:
                print(f"  [{variant}] dev macro-F1 (tuned thr) = {best[variant]['dev_macro_f1']:.4f}  C={Cs}")
        self.variant = max(best, key=lambda v: best[v]["dev_macro_f1"])
        b = best[self.variant]
        self.coef, self.intercept, self.C = b["coef"], b["icpt"], b["C"]
        S = Xdev @ self.coef.T + self.intercept
        self.calibrators = [PlattCalibrator().fit(S[:, j], Y_dev[:, j]) for j in range(L)]
        P = np.stack([self.calibrators[j](S[:, j]) for j in range(L)], axis=1)
        self.operating = {lab: operating_points(Y_dev[:, j], P[:, j]) for j, lab in enumerate(self.labels)}
        self.fit_report = {
            "variant_chosen": self.variant,
            "variants_dev_macro_f1": {v: best[v]["dev_macro_f1"] for v in best},
            "C_per_label": dict(zip(self.labels, self.C)),
            "n_features": int(F),
            "fit_seconds": round(time.time() - t0, 1),
        }
        return self

    # -------------------------------------------------------------------------- inference
    def decision(self, texts: Sequence[str]) -> np.ndarray:
        X = self.features.transform(list(texts)).tocsr()
        return np.asarray(X @ self.coef.T) + self.intercept

    def proba_from_decision(self, S: np.ndarray) -> np.ndarray:
        return np.stack([self.calibrators[j](S[:, j]) for j in range(len(self.labels))], axis=1)

    def proba(self, texts: Sequence[str]) -> np.ndarray:
        return self.proba_from_decision(self.decision(texts))

    def score(self, units: Sequence[Span]) -> np.ndarray:
        return self.proba([u.text for u in units])

    def threshold_vector(self, preset: str = "balanced") -> np.ndarray:
        return thresholds_for(self.operating, self.labels, preset)

    # -------------------------------------------------------------------------- rationales
    def feature_row(self, text: str) -> dict[int, float]:
        """The unit's tf-idf vector as {column: value}. Computed once per unit and shared by all labels
        (and O(1) to index, unlike scipy's scalar sparse indexing which dominated the runtime)."""
        X = self.features.transform([text]).tocsr()
        return dict(zip(X.indices.tolist(), X.data.tolist()))

    def occurrence_contributions(self, text: str, j: int, row: dict[int, float] | None = None) -> tuple[list[tuple[int, int, float]], float]:
        """Exact per-occurrence contributions to the label-j logit. sum(contribs) + intercept
        equals decision_function (verified in tests)."""
        row = row if row is not None else self.feature_row(text)
        occ = []
        for (name, vec), analyzer, off in zip(
            self.features.transformer_list,
            (partial(word_analyzer_offsets, ngram=self.word_ngram), partial(char_analyzer_offsets, ngram=self.char_ngram)),
            (0, self._n_word),
        ):
            vocab = vec.vocabulary_
            hits = [(f, s, e) for f, s, e in analyzer(text) if f in vocab]
            counts = Counter(f for f, _, _ in hits)
            for f, s, e in hits:
                col = off + vocab[f]
                total = float(self.coef[j, col]) * row.get(col, 0.0)
                occ.append((s, e, total / counts[f]))
        return occ, float(self.intercept[j])

    def char_attribution(self, text: str, j: int, row: dict[int, float] | None = None) -> np.ndarray:
        """Score of each character = sum of contributions of n-grams covering it (plan step 3)."""
        occ, _ = self.occurrence_contributions(text, j, row)
        sc = np.zeros(len(text))
        for s, e, c in occ:
            sc[s:e] += c
        return sc

    def evidence_for(self, text: str, j: int, row: dict[int, float] | None = None) -> dict:
        sc = self.char_attribution(text, j, row)
        ws = words(text)
        return evidence_variants(text, chars_to_word_scores(sc, ws), wspans=ws)

    # -------------------------------------------------------------------------- predict
    def predict(
        self,
        units: Sequence[Span],
        raw_docs: Mapping[str, str] | None = None,
        *,
        preset: str = "balanced",
        with_evidence: bool = True,
        run_id: str | None = None,
        ledger: G.GroundingLedger | None = None,
        dense: bool = False,
        only_labels: set[str] | None = None,
    ) -> list[Prediction]:
        """`only_labels` restricts BOTH the output and the (expensive) evidence computation to those labels."""
        run_id = run_id or make_run_id(self.name, preset)
        P = self.score(units)
        thr = self.threshold_vector(preset)
        out: list[Prediction] = []
        for i, u in enumerate(units):
            row = None  # the unit's feature vector, computed lazily and shared by every label flagged on it
            for j, lab in enumerate(self.labels):
                if only_labels is not None and lab not in only_labels:
                    continue
                flagged = bool(P[i, j] >= thr[j])
                if not (flagged or dense):
                    continue
                ev: tuple[Span, ...] = ()
                extras: dict = {}
                tiers: tuple[int, ...] = ()
                if flagged and with_evidence:
                    row = row if row is not None else self.feature_row(u.text)
                    v = self.evidence_for(u.text, j, row)
                    doc = raw_docs[u.doc_id] if raw_docs else None

                    def mk(rs: int, re_: int) -> Span:
                        a, b = u.start + rs, u.start + re_
                        return G.direct(doc, u.doc_id, a, b, ledger, self.name) if doc is not None else Span(u.doc_id, a, b, u.text[rs:re_])

                    ev = tuple(mk(a, b) for a, b in v["adaptive"])
                    tiers = (1,) * len(ev)
                    extras["evidence_budgets"] = {k: [mk(a, b) for a, b in spans] for k, spans in v["budgets"].items()}
                out.append(Prediction(u, lab, float(P[i, j]), ev, None, self.name, run_id, flagged, tiers, extras))
        return out

    # -------------------------------------------------------------------------- io
    def save(self, path) -> None:
        joblib.dump(self, path, compress=3)

    @staticmethod
    def load(path) -> "TfidfSystem":
        return joblib.load(path)
