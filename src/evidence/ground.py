"""The evidence grounding layer: turn whatever a system produces into a Span that provably
exists in the source document, and record HOW it matched.

Tiers
  1  exact            claimed string (or its .strip()) is a verbatim substring
  2  normalised       equal after whitespace-collapse, quote/dash folding, NFKC and case-folding;
                      offsets are mapped back to the RAW text through the normalisation
  3  fuzzy            best window by rapidfuzz partial_ratio >= threshold, snapped to word
                      boundaries (a *repair*; always flagged to the caller)
  -  failed           None. The failure counter for the system is incremented.

`ground()` never returns an approximation silently: use `ground_detailed()` to see the tier
and similarity, or pass a `GroundingLedger` to accumulate the per-system tier distribution
(which is a reported result table, not debug output).
"""
from __future__ import annotations

import bisect
import re
import threading
import unicodedata
from collections import defaultdict
from dataclasses import dataclass, field

from rapidfuzz import fuzz

from src.schema import Span

TIER_EXACT, TIER_NORMALISED, TIER_FUZZY = 1, 2, 3
TIER_NAMES = {1: "exact", 2: "normalised", 3: "fuzzy", 0: "failed"}
FUZZY_MIN_CHARS = 12
_QUOTES = {"‘": "'", "’": "'", "‚": "'", "‛": "'", "“": '"', "”": '"', "„": '"', "″": '"', "′": "'"}
_DASHES = {c: "-" for c in "‐‑‒–—―−"}
_FOLD = {**_QUOTES, **_DASHES, " ": " ", "​": ""}


@dataclass(frozen=True)
class GroundResult:
    span: Span | None
    tier: int  # 1,2,3 or 0 for failure
    similarity: float  # 100.0 for tiers 1-2; partial_ratio for tier 3; best-seen for failures
    claimed: str

    @property
    def ok(self) -> bool:
        return self.span is not None

    @property
    def tier_name(self) -> str:
        return TIER_NAMES[self.tier]


@dataclass
class GroundingLedger:
    """Per-system tier distribution. Thread-safe; serialisable."""

    counts: dict[str, dict[int, int]] = field(default_factory=lambda: defaultdict(lambda: defaultdict(int)))
    _lock: threading.Lock = field(default_factory=threading.Lock, repr=False)

    def record(self, system: str, tier: int) -> None:
        with self._lock:
            self.counts[system][tier] += 1

    def summary(self, system: str) -> dict[str, float]:
        c = self.counts.get(system, {})
        n = sum(c.values()) or 1
        return {
            "n": sum(c.values()),
            **{TIER_NAMES[t]: c.get(t, 0) / n for t in (1, 2, 3, 0)},
            "repair_rate": (c.get(2, 0) + c.get(3, 0)) / n,
            "failure_rate": c.get(0, 0) / n,
        }

    def to_dict(self) -> dict:
        return {s: self.summary(s) for s in self.counts}


# ---------------------------------------------------------------------------------------------
def _normalise(text: str) -> tuple[str, list[int]]:
    """-> (normalised string, idx_map) where idx_map[i] is the RAW offset of normalised char i."""
    out: list[str] = []
    idx: list[int] = []
    prev_space = True  # also trims leading whitespace
    for i, ch in enumerate(text):
        ch = _FOLD.get(ch, ch)
        if ch == "":
            continue
        for c in unicodedata.normalize("NFKC", ch):
            c = c.casefold() if c.isalpha() else c
            for cc in c:  # casefold can expand (ß -> ss)
                if cc.isspace():
                    if prev_space:
                        continue
                    out.append(" ")
                    idx.append(i)
                    prev_space = True
                else:
                    out.append(cc)
                    idx.append(i)
                    prev_space = False
    while out and out[-1] == " ":
        out.pop()
        idx.pop()
    return "".join(out), idx


def _nearest(starts: list[int], hint: int | None) -> int:
    if hint is None or len(starts) == 1:
        return starts[0]
    return min(starts, key=lambda s: abs(s - hint))


def _find_all(hay: str, needle: str, limit: int = 2000) -> list[int]:
    res, p = [], hay.find(needle)
    while p != -1 and len(res) < limit:
        res.append(p)
        p = hay.find(needle, p + 1)
    return res


def _snap_to_words(raw: str, s: int, e: int) -> tuple[int, int]:
    while s > 0 and not raw[s - 1].isspace() and raw[s].isalnum() and raw[s - 1].isalnum():
        s -= 1
    while e < len(raw) and raw[e - 1].isalnum() and raw[e].isalnum():
        e += 1
    return s, e


def ground_detailed(
    doc_text: str,
    claimed: str,
    hint: int | None = None,
    *,
    doc_id: str = "doc",
    fuzzy_threshold: float = 90.0,
    norm_cache: dict | None = None,
) -> GroundResult:
    """Full cascade. `norm_cache` lets callers reuse the (expensive) normalised document
    across many quotes: pass the same dict for the same doc_text."""
    c = claimed.strip()
    if not c:
        return GroundResult(None, 0, 0.0, claimed)

    # tier 1 ------------------------------------------------------------------------------
    starts = _find_all(doc_text, c)
    if starts:
        s = _nearest(starts, hint)
        return GroundResult(Span(doc_id, s, s + len(c), doc_text[s : s + len(c)]), TIER_EXACT, 100.0, claimed)

    # tier 2 ------------------------------------------------------------------------------
    if norm_cache is not None and "doc" in norm_cache:
        ndoc, idx = norm_cache["doc"], norm_cache["idx"]
    else:
        ndoc, idx = _normalise(doc_text)
        if norm_cache is not None:
            norm_cache.update(doc=ndoc, idx=idx)
    nclaim, _ = _normalise(c)
    if nclaim:
        nstarts = _find_all(ndoc, nclaim)
        if nstarts:
            nh = bisect.bisect_left(idx, hint) if hint is not None else None
            ns = _nearest(nstarts, nh)
            rs = idx[ns]
            re_ = idx[ns + len(nclaim) - 1] + 1
            return GroundResult(Span(doc_id, rs, re_, doc_text[rs:re_]), TIER_NORMALISED, 100.0, claimed)

    # tier 3 ------------------------------------------------------------------------------
    if len(nclaim) >= FUZZY_MIN_CHARS:
        best = None
        if hint is not None:  # cheap local pass first
            nh = bisect.bisect_left(idx, hint)
            lo, hi = max(0, nh - 4000), min(len(ndoc), nh + 4000 + len(nclaim))
            al = fuzz.partial_ratio_alignment(nclaim, ndoc[lo:hi], score_cutoff=fuzzy_threshold)
            if al is not None:
                best = (al.score, lo + al.dest_start, lo + al.dest_end)
        if best is None:
            al = fuzz.partial_ratio_alignment(nclaim, ndoc, score_cutoff=fuzzy_threshold)
            if al is not None:
                best = (al.score, al.dest_start, al.dest_end)
        if best is not None and best[2] > best[1]:
            score, ns, ne = best
            rs, re_ = idx[ns], idx[ne - 1] + 1
            rs, re_ = _snap_to_words(doc_text, rs, re_)
            return GroundResult(Span(doc_id, rs, re_, doc_text[rs:re_]), TIER_FUZZY, float(score), claimed)
    return GroundResult(None, 0, 0.0, claimed)


def ground(
    doc_text: str,
    claimed: str,
    hint: int | None = None,
    *,
    doc_id: str = "doc",
    ledger: GroundingLedger | None = None,
    system: str | None = None,
    fuzzy_threshold: float = 90.0,
    norm_cache: dict | None = None,
) -> Span | None:
    """Returns an exact Span or None. Never returns an approximation silently: tiers 2/3 are
    recorded in `ledger` (when given) and available through `ground_detailed`."""
    r = ground_detailed(doc_text, claimed, hint, doc_id=doc_id, fuzzy_threshold=fuzzy_threshold, norm_cache=norm_cache)
    if ledger is not None and system is not None:
        ledger.record(system, r.tier)
    if r.span is not None:
        r.span.check(doc_text)
    return r.span


def direct(doc_text: str, doc_id: str, start: int, end: int, ledger: GroundingLedger | None = None, system: str | None = None) -> Span:
    """Evidence that is already in characters (TF-IDF, offset-mapped BERT): tier 1 by construction.
    Still runs the round-trip assertion and records the tier so the table is complete."""
    s = Span(doc_id, start, end, doc_text[start:end])
    s.check(doc_text)
    if ledger is not None and system is not None:
        ledger.record(system, TIER_EXACT)
    return s


_WS = re.compile(r"\s+")


def collapse_ws(s: str) -> str:
    return _WS.sub(" ", s).strip()
