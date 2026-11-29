"""Turn per-word attribution scores into evidence spans.

Two selectors, used for different purposes and kept apart on purpose:

  budget_window  - ONE contiguous window of ceil(k * n_words) words with maximal attribution mass.
                   Used for the matched-budget faithfulness curves (k in {10,20,30,50}%), so
                   systems that would naturally produce different-length rationales are
                   compared at equal length.
  mass_evidence  - the smallest set of top words covering `mass` of the positive attribution,
                   merged into <= 3 runs. Adaptive length; this is what the UI shows by default.

All offsets here are relative to the text passed in; callers add the unit's start offset.
"""
from __future__ import annotations

import math
import re
from typing import Sequence

import numpy as np

BUDGETS = (10, 20, 30, 50)
_WORD = re.compile(r"\S+")


def words(text: str) -> list[tuple[int, int]]:
    return [(m.start(), m.end()) for m in _WORD.finditer(text)]


def chars_to_word_scores(char_scores: np.ndarray, wspans: Sequence[tuple[int, int]]) -> np.ndarray:
    """Mean positive attribution per character inside each word."""
    cs = np.clip(char_scores, 0, None)
    return np.array([cs[s:e].mean() if e > s else 0.0 for s, e in wspans], dtype=float)


def budget_window(wspans: Sequence[tuple[int, int]], wscores: np.ndarray, k_pct: float) -> tuple[int, int] | None:
    n = len(wspans)
    if n == 0:
        return None
    w = max(1, int(math.ceil(n * k_pct / 100.0)))
    sc = np.clip(np.asarray(wscores, dtype=float), 0, None)
    csum = np.concatenate([[0.0], np.cumsum(sc)])
    best_i, best = 0, -1.0
    for i in range(0, n - w + 1):
        m = csum[i + w] - csum[i]
        if m > best + 1e-12:
            best, best_i = m, i
    return wspans[best_i][0], wspans[best_i + w - 1][1]


_FUNCTION_WORDS = {
    "the", "a", "an", "of", "to", "in", "on", "or", "and", "by", "for", "that", "this", "as", "at", "with",
    "is", "are", "be", "it", "its", "from", "which", "such", "any", "all", "your", "you",
}


def _is_filler(tok: str) -> bool:
    t = tok.strip(".,;:!?()[]\"'").lower()
    return t == "" or t in _FUNCTION_WORDS


def mass_evidence(
    wspans: Sequence[tuple[int, int]],
    wscores: np.ndarray,
    mass: float = 0.5,
    max_spans: int = 3,
    bridge: int = 2,
    max_frac: float = 0.6,
    min_words: int = 1,
    text: str | None = None,
) -> list[tuple[int, int]]:
    """Adaptive-length evidence: smallest set of (smoothed) top words covering `mass` of the positive
    attribution, bridged into phrase-like runs (<= max_spans), padded to `min_words`, with leading and
    trailing function words trimmed (needs `text`)."""
    n = len(wspans)
    sc = np.clip(np.asarray(wscores, dtype=float), 0, None)
    total = sc.sum()
    if n == 0 or total <= 0:
        return []
    k = 3 if n >= 6 else 1
    sm = np.convolve(np.pad(sc, (k // 2, k // 2), mode="edge"), np.ones(k) / k, mode="valid") if k > 1 else sc
    cap = max(1, int(math.ceil(n * max_frac)))
    chosen, acc = [], 0.0
    for i in np.argsort(-sm)[:cap]:
        chosen.append(int(i))
        acc += sc[i]
        if acc >= mass * total:
            break
    flag = np.zeros(n, dtype=bool)
    flag[chosen] = True
    i = 0  # bridge short gaps so the highlight reads as a phrase, not confetti
    while i < n:
        if not flag[i]:
            j = i
            while j < n and not flag[j]:
                j += 1
            if 0 < i and j < n and (j - i) <= bridge:
                flag[i:j] = True
            i = j
        else:
            i += 1

    def runs_of(f: np.ndarray) -> list[list[float]]:
        out, a = [], 0
        while a < n:
            if f[a]:
                b = a
                while b < n and f[b]:
                    b += 1
                out.append([a, b - 1, float(sc[a:b].sum())])
                a = b
            else:
                a += 1
        return out

    runs = sorted(runs_of(flag), key=lambda r: -r[2])[:max_spans]
    wtxt = (lambda i: text[wspans[i][0] : wspans[i][1]]) if text is not None else (lambda i: "x")
    if len(runs) > 1:  # a run made only of function words ('the', 'or') is noise, not evidence
        content = [r for r in runs if not all(_is_filler(wtxt(i)) for i in range(int(r[0]), int(r[1]) + 1))]
        runs = content or runs[:1]
    flag = np.zeros(n, dtype=bool)
    for a, b, _ in runs:
        flag[int(a) : int(b) + 1] = True
    # make every run read like a phrase: pad each run to >= min_run words (absorb the stronger neighbour)
    min_run = min(max(min_words, 1), 4) if min_words > 1 else 1
    changed = True
    while changed:
        changed = False
        for r in runs_of(flag):
            a, b = int(r[0]), int(r[1])
            if b - a + 1 >= min_run:
                continue
            left, right = a - 1, b + 1
            opts = [c for c in (left, right) if 0 <= c < n and not flag[c]]
            if opts:
                flag[max(opts, key=lambda c: sc[c])] = True
                changed = True
                break
    # merge runs separated by <= 2 words, then pad the whole highlight to min_words
    rl = runs_of(flag)
    for r1, r2 in zip(rl, rl[1:]):
        if int(r2[0]) - int(r1[1]) - 1 <= 2:
            flag[int(r1[1]) + 1 : int(r2[0])] = True
    while flag.sum() < min(min_words, n):
        cands = [c for r in runs_of(flag) for c in (int(r[0]) - 1, int(r[1]) + 1) if 0 <= c < n and not flag[c]]
        if not cands:
            break
        flag[max(cands, key=lambda c: sc[c])] = True
    out = []
    for a, b, _ in sorted(runs_of(flag)):
        a, b = int(a), int(b)
        if text is not None:
            lo, hi = a, b
            while lo < hi and _is_filler(wtxt(lo)):
                lo += 1
            while hi > lo and _is_filler(wtxt(hi)):
                hi -= 1
            if not _is_filler(text[wspans[lo][0] : wspans[hi][1]]):
                a, b = lo, hi
        out.append((wspans[a][0], wspans[b][1]))
    return out


def evidence_variants(
    text: str, wscores: np.ndarray, *, wspans: Sequence[tuple[int, int]] | None = None
) -> dict:
    """All evidence variants for one unit: adaptive (default) + one window per budget."""
    wspans = list(wspans) if wspans is not None else words(text)
    out = {"adaptive": mass_evidence(wspans, wscores, mass=0.6, max_frac=0.7, min_words=4, text=text), "budgets": {}}
    for k in BUDGETS:
        w = budget_window(wspans, wscores, k)
        out["budgets"][k] = [w] if w else []
    return out


def remove_spans(text: str, spans: Sequence[tuple[int, int]]) -> str:
    """x \\ r : the text with the rationale deleted (comprehensiveness input)."""
    out, p = [], 0
    for s, e in sorted(spans):
        out.append(text[p:s])
        p = max(p, e)
    out.append(text[p:])
    return re.sub(r"\s+", " ", "".join(out)).strip()


def keep_spans(text: str, spans: Sequence[tuple[int, int]]) -> str:
    """r alone (sufficiency input)."""
    return " ".join(text[s:e] for s, e in sorted(spans))
