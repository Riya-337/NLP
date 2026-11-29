"""chrF for machine-translation evaluation (Popovic 2015): character n-gram F-score, n = 1..6, beta = 2 (recall counts
twice as much as precision), whitespace ignored. Implemented here to avoid a dependency; it follows the original
definition (corpus-level: n-gram statistics are summed over all sentences before the F-score is taken) and is NOT
guaranteed byte-identical to sacreBLEU's chrF. Character n-grams suit Devanagari, which has no reliable word tokenisation.
"""
from __future__ import annotations

from collections import Counter
from typing import Sequence


def _ngrams(s: str, n: int) -> Counter:
    s = "".join(s.split())
    return Counter(s[i : i + n] for i in range(len(s) - n + 1)) if len(s) >= n else Counter()


def chrf(hyps: Sequence[str], refs: Sequence[str], max_n: int = 6, beta: float = 2.0) -> float:
    """Corpus-level chrF in [0, 100]."""
    assert len(hyps) == len(refs)
    match = [0] * max_n
    hyp_tot = [0] * max_n
    ref_tot = [0] * max_n
    for h, r in zip(hyps, refs):
        for n in range(1, max_n + 1):
            hg, rg = _ngrams(h, n), _ngrams(r, n)
            match[n - 1] += sum((hg & rg).values())
            hyp_tot[n - 1] += sum(hg.values())
            ref_tot[n - 1] += sum(rg.values())
    prec = [m / t if t else 0.0 for m, t in zip(match, hyp_tot)]
    rec = [m / t if t else 0.0 for m, t in zip(match, ref_tot)]
    p, r = sum(prec) / max_n, sum(rec) / max_n
    if p + r == 0:
        return 0.0
    return 100.0 * (1 + beta**2) * p * r / (beta**2 * p + r)
