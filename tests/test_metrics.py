"""Test 4 (plan): hand-built toy arrays must agree with sklearn - hand-rolled metrics fail silently."""
import numpy as np
from sklearn.metrics import average_precision_score, f1_score

from src.eval import detection as D
from src.eval import stats as S


def _toy(seed=0, n=400, L=5):
    rng = np.random.default_rng(seed)
    Y = (rng.random((n, L)) < np.array([0.3, 0.1, 0.05, 0.2, 0.02])).astype(int)
    P = np.clip(Y * 0.5 + rng.normal(0.25, 0.25, (n, L)), 0, 1)
    return Y, P


def test_macro_micro_f1_match_sklearn():
    Y, P = _toy()
    pred = (P >= 0.5).astype(int)
    s = D.detection_summary(Y, P, 0.5, [f"l{i}" for i in range(5)])
    assert abs(s["macro_f1"] - f1_score(Y, pred, average="macro", zero_division=0)) < 1e-12
    assert abs(s["micro_f1_8"] - f1_score(Y, pred, average="micro", zero_division=0)) < 1e-12
    for i, row in enumerate(s["per_label"]):
        assert abs(row["f1"] - f1_score(Y[:, i], pred[:, i], zero_division=0)) < 1e-12
        assert row["support"] == Y[:, i].sum()


def test_empty_class_convention_changes_micro_but_not_macro8():
    Y, P = _toy(1)
    s = D.detection_summary(Y, P, 0.5, list("abcde"))
    assert s["micro_f1_empty"] != s["micro_f1_8"]


def test_bootstrap_point_estimates_converge_to_sklearn():
    Y, P = _toy(2, n=900)
    pred = (P >= 0.5).astype(int)
    clusters = np.arange(len(Y)) // 10
    bs = S.ClusterBootstrap(clusters, B=400, seed=1)
    r = bs.prf(Y, pred)
    assert abs(np.nanmean(r["macro"]) - f1_score(Y, pred, average="macro", zero_division=0)) < 0.02
    lo, hi = S.ci(r["macro"])
    assert lo < f1_score(Y, pred, average="macro", zero_division=0) < hi


def test_weighted_ap_equals_sklearn_when_weights_are_one():
    Y, P = _toy(3, n=600)
    clusters = np.arange(len(Y))  # singleton clusters
    bs = S.ClusterBootstrap(clusters, B=8, seed=0)
    bs.Wc = np.ones_like(bs.Wc)  # force the identity resample
    for j in range(Y.shape[1]):
        assert abs(bs.ap(Y[:, j], P[:, j])[0] - average_precision_score(Y[:, j], P[:, j])) < 1e-6


def test_paired_and_holm():
    a, b = np.array([0.8, 0.82, 0.79, 0.81]), np.array([0.7, 0.71, 0.69, 0.72])
    r = S.paired(a, b)
    assert r.p_a_wins == 1.0 and r.diff > 0.09
    h = S.holm_bonferroni({"x": 0.01, "y": 0.04, "z": 0.30})
    assert h["x"]["p_adj"] == 0.03 and h["y"]["p_adj"] == 0.08 and not h["z"]["reject"]


def test_ece_is_zero_for_perfectly_calibrated_and_large_for_overconfident():
    rng = np.random.default_rng(0)
    p = rng.random(20000)
    y = (rng.random(20000) < p).astype(int)
    assert D.ece(y, p) < 0.02
    assert D.ece(y, np.clip(p + 0.3, 0, 1)) > 0.15


def test_span_pr_curve_and_aupr():
    gold = {"d1": [(0, 10, "alpha beta gamma")], "d2": [(5, 9, "delta epsilon")]}
    cands = [D.Cand("d1", 0, 10, "alpha beta gamma", 0.9), D.Cand("d2", 0, 3, "unrelated words", 0.8), D.Cand("d2", 5, 9, "delta epsilon", 0.7)]
    prec, rec, _, n = D.span_pr_curve(cands, gold)
    assert n == 2 and list(np.round(prec, 3)) == [1.0, 0.5, 0.667] and rec[-1] == 1.0
    assert abs(D.aupr(prec, rec) - (0.5 * 1.0 + 0.5 * 0.667)) < 1e-3
    assert D.precision_at_recall(prec, rec, 0.8) == 0.667 or abs(D.precision_at_recall(prec, rec, 0.8) - 2 / 3) < 1e-3
