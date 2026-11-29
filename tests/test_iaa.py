"""Krippendorff alpha validated on the worked example in Krippendorff (2011)."""
import numpy as np

from src.study import iaa

N = None
# The canonical reliability data: 4 observers x 12 units (41 values), as in Krippendorff (2011)
# and R's `irr::kripp.alpha` example. Published: nominal .743, interval .849, ordinal .815.
UNITS = [
    (1, 1, N, 1), (2, 2, 3, 2), (3, 3, 3, 3), (3, 3, 3, 3), (2, 2, 2, 2), (1, 2, 3, 4),
    (4, 4, 4, 4), (1, 1, 2, 1), (2, 2, 2, 2), (N, 5, 5, 5), (N, N, 1, 1), (N, N, 3, N),
]


def test_krippendorff_nominal_and_interval_match_published():
    assert round(iaa.krippendorff_alpha(UNITS, "nominal"), 3) == 0.743
    assert round(iaa.krippendorff_alpha(UNITS, "interval"), 3) == 0.849


def test_krippendorff_ordinal_matches_published():
    assert round(iaa.krippendorff_alpha(UNITS, "ordinal"), 3) == 0.815


def test_perfect_and_chance_agreement():
    perfect = [[1, 1], [2, 2], [3, 3], [1, 1]]
    assert iaa.krippendorff_alpha(perfect, "nominal") == 1.0
    rng = np.random.default_rng(0)
    rand = [[int(rng.integers(0, 4)), int(rng.integers(0, 4))] for _ in range(4000)]
    assert abs(iaa.krippendorff_alpha(rand, "nominal")) < 0.05


def test_cohen_kappa_against_hand_computation():
    a = [1, 1, 0, 0, 1, 0, 1, 1, 0, 0]
    b = [1, 0, 0, 0, 1, 0, 1, 1, 1, 0]
    # po = 0.8 ; pa(1)=0.5 pb(1)=0.5 -> pe = 0.5 ; kappa = (0.8 - 0.5) / 0.5 = 0.6
    assert abs(iaa.cohen_kappa(a, b) - 0.6) < 1e-12
    assert abs(iaa.percent_agreement(a, b) - 0.8) < 1e-12


def test_spearman_bootstrap_detects_monotone_relation():
    x = np.arange(60, dtype=float)
    r = iaa.spearman_bootstrap(x, x**2 + np.random.default_rng(0).normal(0, 5, 60))
    assert r["rho"] > 0.95 and r["ci"][0] > 0.9
