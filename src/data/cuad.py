"""CUAD v1 loader. Raw text is never modified; gold spans are verified against it on load."""
from __future__ import annotations

import json
from dataclasses import dataclass, field
from functools import lru_cache

from src.data import splits as splits_mod
from src.data.labels import CUAD_CATEGORIES, clean_question, cuad_category_from_id
from src.schema import GoldSpan, Span
from src.utils.paths import RAW

CUAD_DIR = RAW / "cuad"


@dataclass
class CuadDoc:
    doc_id: str
    text: str
    split: str  # train | dev | test
    gold: list[GoldSpan] = field(default_factory=list)

    def gold_for(self, category: str) -> list[GoldSpan]:
        return [g for g in self.gold if g.label == category]


@lru_cache(maxsize=1)
def _full() -> dict:
    with open(CUAD_DIR / "CUADv1.json", encoding="utf-8") as f:
        return json.load(f)


@lru_cache(maxsize=1)
def _official_titles() -> tuple[list[str], list[str]]:
    tr = json.load(open(CUAD_DIR / "train_separate_questions.json", encoding="utf-8"))
    te = json.load(open(CUAD_DIR / "test.json", encoding="utf-8"))
    return [d["title"] for d in tr["data"]], [d["title"] for d in te["data"]]


def load_cuad() -> dict[str, CuadDoc]:
    train_titles, test_titles = _official_titles()
    assign = splits_mod.cuad_splits(train_titles, test_titles)  # also asserts disjointness
    docs: dict[str, CuadDoc] = {}
    for d in _full()["data"]:
        title = d["title"]
        ctx = d["paragraphs"][0]["context"]
        doc = CuadDoc(title, ctx, assign[title])
        seen = set()
        for qa in d["paragraphs"][0]["qas"]:
            cat = cuad_category_from_id(qa["id"])
            for a in qa["answers"]:
                s, t = a["answer_start"], a["text"]
                if (cat, s, t) in seen:
                    continue
                seen.add((cat, s, t))
                span = Span(title, s, s + len(t), t)
                span.check(ctx)  # offsets must be valid against the RAW context
                doc.gold.append(GoldSpan(span, cat))
        docs[title] = doc
    return docs


@lru_cache(maxsize=1)
def category_questions() -> dict[str, str]:
    """Atticus category descriptions (question text incl. 'Details: ...'), cleaned of U+FFFD."""
    d = _full()["data"][0]["paragraphs"][0]["qas"]
    out = {cuad_category_from_id(q["id"]): clean_question(q["question"]) for q in d}
    assert set(out) == set(CUAD_CATEGORIES), "category set drifted"
    return out


def category_details() -> dict[str, str]:
    """Just the 'Details:' sentence (used as the plain description of each category)."""
    return {c: q.split("Details:", 1)[-1].strip() for c, q in category_questions().items()}
