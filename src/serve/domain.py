"""Which training corpus does this document resemble?

Not a claim about legal document type - a *style/vocabulary similarity* check against the two
corpora the models were trained on (LexGLUE consumer ToS vs CUAD commercial contracts). Its job
is the out-of-domain warning: the plan's cross-dataset-transfer note expects a large drop when a
model sees the other corpus, so the UI says so instead of presenting confident output.
"""
from __future__ import annotations

import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

from src.data.segment import Unit
from src.utils.paths import ARTIFACTS

_PATH = ARTIFACTS / "domain_clf.joblib"


def _train():
    from src.data.cuad_units import build_table
    from src.data.unfair_tos import load_unfair_tos

    ut = load_unfair_tos()["train"]
    rng = np.random.default_rng(0)
    consumer = [e.text for e in ut]
    table = build_table()
    pool = [u.text for d in table.docs if table.docs[d].split == "train" for u in table.units[d] if u.kind == "sentence" and len(u.text.split()) >= 6]
    commercial = [pool[i] for i in rng.choice(len(pool), size=len(consumer), replace=False)]
    X = consumer + commercial
    y = np.array([0] * len(consumer) + [1] * len(commercial))
    vec = TfidfVectorizer(ngram_range=(1, 2), min_df=3, sublinear_tf=True, lowercase=True, token_pattern=r"(?u)\b[a-z][a-z]+\b", max_features=60_000)
    Xv = vec.fit_transform(X)
    clf = LogisticRegression(C=2.0, max_iter=500).fit(Xv, y)
    joblib.dump({"vec": vec, "clf": clf}, _PATH, compress=3)
    return vec, clf


class DomainDetector:
    def __init__(self):
        if _PATH.exists():
            d = joblib.load(_PATH)
            self.vec, self.clf = d["vec"], d["clf"]
        else:
            self.vec, self.clf = _train()

    def detect(self, units: list[Unit]) -> dict:
        texts = [u.text for u in units if u.kind != "heading" and len(u.text.split()) >= 6]
        if not texts:
            return {"profile": "consumer", "p_commercial": 0.5, "confidence": 0.0, "n_units": 0}
        p = self.clf.predict_proba(self.vec.transform(texts))[:, 1]
        pc = float(np.mean(p))
        share = float(np.mean(p > 0.5))
        return {
            "profile": "commercial" if pc >= 0.5 else "consumer",
            "p_commercial": pc,
            "share_commercial_like": share,
            "confidence": float(abs(pc - 0.5) * 2),
            "n_units": len(texts),
        }
