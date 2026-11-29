"""Comprehensiveness / sufficiency behave sensibly on a model where ground truth is known."""
import numpy as np

from src.eval import faithfulness as F
from src.schema import Prediction, Span


def _toy_proba(texts):
    # a 'model' that fires iff the word 'terminate' is present
    return np.array([[1.0 if "terminate" in t else 0.0] for t in texts])


def _pred(text, ev_span_text):
    s = text.index(ev_span_text)
    unit = Span("d", 0, len(text), text)
    ev = Span("d", s, s + len(ev_span_text), ev_span_text)
    budgets = {k: [ev] for k in (10, 20, 30, 50)}
    return Prediction(unit, "L", 1.0, (ev,), None, "t", "r", True, (1,), {"evidence_budgets": budgets})


def test_faithful_rationale_has_high_comp_low_suff_and_beats_random():
    text = "aaa bbb ccc we may terminate your account ddd eee fff ggg hhh iii jjj kkk lll mmm"
    preds = [_pred(text, "terminate")]
    res = F.comp_suff(_toy_proba, ["L"], preds, seed=0)
    s = F.summarise(res)
    assert s["aopc_comp"] == 1.0 and s["aopc_suff"] == 0.0  # removing it kills the signal; it alone suffices
    assert s["aopc_comp_random"] < 1.0  # a random window of the same size usually misses the cue


def test_unfaithful_rationale_is_detected():
    text = "aaa bbb ccc we may terminate your account ddd eee fff"
    preds = [_pred(text, "aaa bbb")]
    s = F.summarise(F.comp_suff(_toy_proba, ["L"], preds))
    assert s["aopc_comp"] == 0.0 and s["aopc_suff"] == 1.0


def test_per_item_aopc_and_length_stats():
    text = "aaa bbb ccc we may terminate your account"
    preds = [_pred(text, "terminate"), _pred(text, "aaa")]
    res = F.comp_suff(_toy_proba, ["L"], preds)
    comp, suff = F.per_item_aopc(res, len(preds))
    assert comp[0] == 1.0 and comp[1] == 0.0
    assert F.length_stats(preds)["words_mean"] == 1.0
