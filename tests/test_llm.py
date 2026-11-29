"""System C machinery, tested with a fake client (no model, no network): the structured-output contract,
quote validation through the grounding cascade, the verification pass, determinism caching."""
import json

from src.data.labels import UTOS_LABELS
from src.models import llm as L
from src.models.llm_client import CachedClient, LLMResponse, Req, cache_key
from src.schema import Span

SENT = "We may terminate your account at any time without notice, and these terms are governed by the laws of California."
UNIT = Span("d1", 0, len(SENT), SENT)


class Fake:
    model = "fake-1"

    def __init__(self, answers):
        self.answers = answers  # list of text per call, cycled
        self.calls = 0
        self.prompts = []

    def complete_many(self, reqs):
        out = []
        for r in reqs:
            self.prompts.append(r.user)
            t = self.answers[self.calls % len(self.answers)]
            self.calls += 1
            out.append(LLMResponse(t, 100, 40, 0.01, self.model))
        return out


def findings(*fs):
    return json.dumps({"findings": list(fs)})


def f(label, quote, conf=0.9, expl="x"):
    return {"label": label, "verbatim_quote": quote, "risk_level": "high", "explanation": expl, "confidence": conf}


def run(answers, cond="C1", run_idx=0, tmp=None):
    client = CachedClient(Fake(answers), cache_dir=tmp)
    s = L.LLMSystem(client, UTOS_LABELS, condition=cond, run_idx=run_idx, prefill=False)
    res = s.run_texts([SENT])
    return s, client, res, s.predict([UNIT], {"d1": SENT}, results=res)


def test_exact_quote_is_tier1_and_offsets_roundtrip(tmp_path):
    s, c, res, preds = run([findings(f("Unilateral termination", "terminate your account at any time without notice"))], tmp=tmp_path)
    p = preds[0]
    assert p.evidence_tiers == (1,) and p.evidence[0].text == "terminate your account at any time without notice"
    p.evidence[0].check(SENT)
    assert s.ledger_summary(1)["grounding"]["exact"] == 1.0


def test_case_and_space_miscopy_is_a_repair_not_a_silent_pass(tmp_path):
    s, c, res, preds = run([findings(f("Unilateral termination", "WE MAY TERMINATE  YOUR ACCOUNT at any time"))], tmp=tmp_path)
    assert preds[0].evidence_tiers == (2,)
    assert s.ledger_summary(1)["grounding"]["repair_rate"] == 1.0


def test_hallucinated_quote_fails_grounding_and_is_counted(tmp_path):
    s, c, res, preds = run([findings(f("Limitation of liability", "the provider is never liable for anything whatsoever"))], tmp=tmp_path)
    assert preds[0].evidence == () and preds[0].extras["grounded"] is False
    g = s.ledger_summary(1)["grounding"]
    assert g["failure_rate"] == 1.0 and g["exact"] == 0.0


def test_bad_json_unknown_label_and_empty_findings_are_handled(tmp_path):
    s, c, res, preds = run(["I think this is unfair, no JSON here"], tmp=tmp_path)
    assert res[0].parse_ok is False and preds == [] and s.stats["parse_fail"] == 1
    fs, ok = L.parse_findings(findings(f("Not a real label", "x"), f("arbitration", "binding arbitration")), UTOS_LABELS)
    assert ok and [x.label for x in fs] == ["Arbitration"]  # unknown dropped, case-insensitive match
    assert L.parse_findings('{"findings": []}', UTOS_LABELS) == ([], True)


def test_extract_json_survives_prose_fences_and_truncation():
    wrapped = 'Sure! ```json\n{"findings": [{"label": "Arbitration", "verbatim_quote": "arbitration", "confidence": 0.8}]}\n``` hope that helps'
    assert L.extract_json(wrapped)["findings"][0]["label"] == "Arbitration"
    truncated = '{"findings": [{"label": "Arbitration", "verbatim_quote": "binding arbitration", "confidence": 0.8}'
    assert L.extract_json(truncated) is not None


def test_c3_verification_drops_unsupported_findings(tmp_path):
    keep = f("Unilateral termination", "terminate your account at any time")
    drop = f("Choice of law", "the laws of California")
    answers = [findings(keep, drop), '{"supported": true, "reason": "ok"}', '{"supported": false, "reason": "nope"}']
    s, c, res, preds = run(answers, cond="C3", tmp=tmp_path)
    assert [p.label for p in preds] == ["Unilateral termination"] and s.stats["verify_dropped"] == 1


def test_response_cache_makes_reruns_free_and_run_idx_is_a_separate_sample(tmp_path):
    ans = [findings(f("Unilateral termination", "terminate your account"))]
    s1, c1, *_ = run(ans, tmp=tmp_path)
    assert c1.misses == 1 and c1.hits == 0
    s2, c2, *_ = run(ans, tmp=tmp_path)  # same prompt, same params -> served from cache
    assert c2.hits == 1 and c2.inner.calls == 0
    s3, c3, *_ = run(ans, run_idx=1, tmp=tmp_path)  # run 1 shuffles the label order -> different prompt AND key
    assert c3.hits == 0 and c3.inner.calls == 1
    r0, r1 = Req("s", "u", run_idx=0), Req("s", "u", run_idx=1)
    assert cache_key(r0, "m") != cache_key(r1, "m") and cache_key(r0, "m") != cache_key(r0, "other-model")


def test_label_order_is_shuffled_per_run_but_stable_within_a_run():
    p0a = L.build_user_prompt("t", UTOS_LABELS, {}, run_idx=0)
    p0b = L.build_user_prompt("t", UTOS_LABELS, {}, run_idx=0)
    p1 = L.build_user_prompt("t", UTOS_LABELS, {}, run_idx=1)
    assert p0a == p0b and p0a != p1
    assert "at most 14 words" in p0a  # the quote-length budget is stated, and later verified


def test_over_budget_quotes_are_counted(tmp_path):
    long_quote = " ".join(SENT.split()[:15])
    s, *_ = run([findings(f("Unilateral termination", long_quote))], tmp=tmp_path)
    assert s.stats["over_budget"] == 1
