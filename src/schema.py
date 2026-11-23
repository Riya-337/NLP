"""The only types that cross module boundaries.

Every prediction carries character offsets into the RAW document text from the first line of
code onward. `Span.check(raw)` is the single assertion that catches offset bugs; it is run at
every boundary (segmentation, grounding, attribution, serving).
"""
from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any, Iterable, Mapping

MAX_EVIDENCE_SPANS = 3  # multi-span cap; a documented limitation of what the system can express


@dataclass(frozen=True)
class Span:
    doc_id: str
    start: int  # char offset into the RAW document text
    end: int
    text: str  # must satisfy raw_docs[doc_id][start:end] == text

    def __post_init__(self) -> None:
        if self.start < 0 or self.end < self.start:
            raise ValueError(f"bad span offsets {self.start}:{self.end}")

    def __len__(self) -> int:
        return self.end - self.start

    def check(self, raw: str) -> None:
        """The round-trip assertion. Raises AssertionError on any offset drift."""
        got = raw[self.start : self.end]
        assert got == self.text, (
            f"offset round-trip failed for {self.doc_id}[{self.start}:{self.end}]: "
            f"{got[:60]!r} != {self.text[:60]!r}"
        )

    def contains(self, other: "Span") -> bool:
        return self.doc_id == other.doc_id and self.start <= other.start and other.end <= self.end

    def overlap(self, other: "Span") -> int:
        if self.doc_id != other.doc_id:
            return 0
        return max(0, min(self.end, other.end) - max(self.start, other.start))

    def to_dict(self) -> dict[str, Any]:
        return {"doc_id": self.doc_id, "start": self.start, "end": self.end, "text": self.text}

    @staticmethod
    def from_doc(doc_id: str, raw: str, start: int, end: int) -> "Span":
        return Span(doc_id, start, end, raw[start:end])

    def sub(self, raw: str, start: int, end: int) -> "Span":
        """A sub-span given offsets relative to the document (not to this span)."""
        assert self.start <= start <= end <= self.end, "sub-span must lie inside its parent"
        return Span(self.doc_id, start, end, raw[start:end])


@dataclass(frozen=True)
class Prediction:
    """One (unit, label) decision.

    Extensions over the plan's sketch, all justified by what the evaluation needs:
      * `flagged`   - whether score >= the system's operating threshold (dense predictions are
                      kept so AUPRC/ECE can be computed; evidence is only produced when flagged)
      * `evidence`  - a tuple of up to three Spans (the plan's "multi-span evidence")
      * `evidence_tiers` - grounding tier per evidence span (1 exact, 2 whitespace, 3 fuzzy)
      * `extras`    - free-form diagnostics (per-budget evidence variants, raw probabilities, ...)
    """

    span: Span  # the clause unit that was classified
    label: str
    score: float
    evidence: tuple[Span, ...]  # sub-spans offered as the reason (empty if none)
    explanation: str | None
    system: str  # "tfidf" | "legalbert" | "bert" | "llm"
    run_id: str
    flagged: bool = True
    evidence_tiers: tuple[int, ...] = ()
    extras: Mapping[str, Any] = field(default_factory=dict, compare=False, hash=False)

    def __post_init__(self) -> None:
        if len(self.evidence) > MAX_EVIDENCE_SPANS:
            raise ValueError(f"at most {MAX_EVIDENCE_SPANS} evidence spans")

    def check(self, raw: str, *, contained: bool = True) -> None:
        """Evidence containment + round trip. `contained=False` for the LLM, whose evidence
        is allowed to be any sub-span of the document (not necessarily of the unit)."""
        self.span.check(raw)
        for e in self.evidence:
            e.check(raw)
            if contained:
                assert self.span.contains(e), "evidence must be a sub-span of its unit"

    def to_dict(self) -> dict[str, Any]:
        return {
            "span": self.span.to_dict(),
            "label": self.label,
            "score": self.score,
            "flagged": self.flagged,
            "evidence": [e.to_dict() for e in self.evidence],
            "evidence_tiers": list(self.evidence_tiers),
            "explanation": self.explanation,
            "system": self.system,
            "run_id": self.run_id,
        }


@dataclass(frozen=True)
class GoldSpan:
    span: Span
    label: str


def check_all(raw_docs: Mapping[str, str], spans: Iterable[Span]) -> None:
    for s in spans:
        s.check(raw_docs[s.doc_id])
