"""IG: completeness axiom + agreement with Captum's LayerIntegratedGradients; offset round trip."""
import numpy as np
import pytest

torch = pytest.importorskip("torch")
from sklearn.feature_extraction.text import strip_accents_unicode
from transformers import AutoModelForSequenceClassification, AutoTokenizer

from src.models.bert import CHECKPOINTS, attention_rollout, integrated_gradients, moving_average

CK = CHECKPOINTS["legalbert_small"]
TEXT = "We may terminate your account at any time, without prior notice."


@pytest.fixture(scope="module")
def mt():
    torch.manual_seed(0)
    tok = AutoTokenizer.from_pretrained(CK)
    model = AutoModelForSequenceClassification.from_pretrained(CK, num_labels=8, attn_implementation="eager").eval()
    return tok, model


def _setup(tok, text):
    enc = tok(text, return_tensors="pt")
    ids = enc["input_ids"]
    base = torch.full_like(ids, tok.pad_token_id)
    base[0, 0], base[0, -1] = ids[0, 0], ids[0, -1]
    return ids, enc["attention_mask"], base


def test_completeness_axiom(mt):
    tok, model = mt
    ids, mask, base = _setup(tok, TEXT)
    attr = integrated_gradients(model, ids, mask, base, target=3, steps=50)
    with torch.no_grad():
        fx = model(input_ids=ids, attention_mask=mask).logits[0, 3]
        fb = model(input_ids=base, attention_mask=mask).logits[0, 3]
    assert abs(float(attr.sum()) - float(fx - fb)) < 0.05 * max(abs(float(fx - fb)), 1e-3) + 1e-3


def test_matches_captum_layer_ig(mt):
    captum = pytest.importorskip("captum.attr")
    tok, model = mt
    ids, mask, base = _setup(tok, TEXT)
    mine = integrated_gradients(model, ids, mask, base, target=3, steps=50).detach().numpy()
    lig = captum.LayerIntegratedGradients(lambda i, m: model(input_ids=i, attention_mask=m).logits[:, 3], model.get_input_embeddings())
    theirs = lig.attribute(ids, baselines=base, additional_forward_args=(mask,), n_steps=50).sum(-1)[0].detach().numpy()
    cos = float(mine @ theirs / (np.linalg.norm(mine) * np.linalg.norm(theirs) + 1e-12))
    assert cos > 0.99, cos


def test_rollout_rows_sum_to_one_and_smoothing_is_length_preserving(mt):
    tok, model = mt
    enc = tok(TEXT, return_tensors="pt")
    with torch.no_grad():
        att = model(**enc, output_attentions=True).attentions
    r = attention_rollout(att)
    assert abs(float(r.sum()) - 1.0) < 1e-4
    assert len(moving_average(np.arange(7.0), 3)) == 7


@pytest.mark.parametrize("text", [TEXT, "Café résumé — naïve “quotes” and 30-day (a) terms;", "WE MAY TERMINATE.  Double  spaces\tand\ttabs"])
def test_wordpiece_offsets_round_trip(mt, text):
    tok, _ = mt
    enc = tok(text, return_offsets_mapping=True)
    toks = tok.convert_ids_to_tokens(enc["input_ids"])
    for t, (s, e) in zip(toks, enc["offset_mapping"]):
        if e <= s:
            continue
        assert 0 <= s < e <= len(text)
        piece = t[2:] if t.startswith("##") else t
        if piece != "[UNK]":
            assert strip_accents_unicode(text[s:e].lower()).replace(" ", "") == piece, (t, text[s:e])
