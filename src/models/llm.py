"""System C - prompted LLM: detection, evidence and explanation in ONE pass.

That is its advantage and its main risk: an explanation can be fluent while the citation is
wrong, and nothing in the output signals which. So nothing the model says is trusted:

  * structured JSON output, never parsed prose;
  * every `verbatim_quote` goes through the grounding cascade (exact -> normalised -> fuzzy);
    tier distribution, repair rate and outright failure rate are reported as headline results;
  * offsets are never requested from the model - they are derived from the validated quote
    (str.find, occurrence nearest the optional hint);
  * the quote-length budget the model was given is checked after the fact.

Conditions: C1 zero-shot (taxonomy + one-sentence definitions) | C2 + 8 TF-IDF-retrieved
demonstrations | C3 = C2 + a verification pass that re-reads each finding against its quote
alone and drops unsupported ones.
"""
from __future__ import annotations

import json
import os
import random
import re
from dataclasses import dataclass, field
from typing import Mapping, Sequence

import numpy as np

from src.data.labels import CUAD_SHORT_DEFS, UTOS_DEFS, definition_of
from src.evidence import ground as G
from src.models.llm_client import CachedClient, LLMResponse, Req, cost_usd
from src.schema import Prediction, Span

SYSTEM_PROMPT = (
    "You are a careful contract-review assistant. You flag clauses that may disadvantage the weaker party "
    "and you justify every flag with an exact quote from the text. You never give legal advice and never "
    "say whether a clause is legal or enforceable. You answer with JSON only."
)

OUTPUT_CONTRACT = (
    'Return only JSON of this shape:\n'
    '{"findings": [{"label": "<one category name>", "verbatim_quote": "<exact copy of the wording>", '
    '"quote_start_hint": <approximate character position of the quote, integer>, '
    '"risk_level": "high|medium|low", "explanation": "<plain language, max 40 words>", "confidence": <0..1>}]}'
)


@dataclass
class Finding:
    label: str
    quote: str
    hint: int | None
    risk_level: str
    explanation: str
    confidence: float
    raw: dict = field(default_factory=dict)


@dataclass
class UnitResult:
    findings: list[Finding]
    parse_ok: bool
    tokens_in: int = 0
    tokens_out: int = 0
    latency_s: float = 0.0
    n_calls: int = 0


# ---------------------------------------------------------------------------------------------
# prompt construction
# ---------------------------------------------------------------------------------------------
def taxonomy_block(labels: Sequence[str], defs: Mapping[str, str]) -> str:
    return "\n".join(f"- {l}: {defs.get(l) or definition_of(l)}" for l in labels)


def build_user_prompt(
    text: str,
    labels: Sequence[str],
    defs: Mapping[str, str],
    *,
    kind: str = "sentence",
    max_quote_words: int = 14,
    demos: Sequence[tuple[str, str]] = (),
    run_idx: int = 0,
) -> str:
    order = list(labels)
    random.Random(run_idx).shuffle(order)  # position/order effect control: shuffled per run
    what = "sentence from a consumer Terms of Service" if kind == "sentence" else "passage of a commercial contract"
    parts = [
        f"TASK\nRead the {what}. Decide which, if any, of the categories below it contains. "
        "It may contain several categories, or none.\n",
        "CATEGORIES\n" + taxonomy_block(order, defs) + "\n",
        "RULES\n"
        "- Use only the text below; no outside knowledge.\n"
        f'- "verbatim_quote" must be copied EXACTLY (same characters) from the text and be at most {max_quote_words} words: '
        "the shortest wording that makes it belong to the category.\n"
        '- "explanation": plain language, using only what the quote says; never mention legality or enforceability.\n'
        '- "confidence": how sure you are that the category applies.\n'
        '- If no category applies, return {"findings": []}.\n',
        OUTPUT_CONTRACT + "\n",
    ]
    if demos:
        ex = "\n\n".join(f'TEXT\n"""\n{t}\n"""\nANSWER\n{a}' for t, a in demos)
        parts.append("EXAMPLES\n" + ex + "\n")
    parts.append(f'TEXT\n"""\n{text}\n"""\nANSWER')
    return "\n".join(parts)


def verify_prompt(quote: str, label: str, definition: str) -> str:
    return (
        "Below is a quote from a contract and a category definition. Using ONLY the quote, decide whether the quote "
        "contains wording of that category.\n\n"
        f"CATEGORY: {label}\nDEFINITION: {definition}\n\nQUOTE\n\"\"\"\n{quote}\n\"\"\"\n\n"
        'Return only JSON: {"supported": true|false, "reason": "<one short sentence>"}'
    )


# ---------------------------------------------------------------------------------------------
# parsing
# ---------------------------------------------------------------------------------------------
def extract_json(text: str) -> dict | None:
    """First balanced {...} object in `text` that parses as JSON."""
    start = text.find("{")
    while start != -1:
        depth, in_str, esc = 0, False, False
        for i in range(start, len(text)):
            c = text[i]
            if in_str:
                if esc:
                    esc = False
                elif c == "\\":
                    esc = True
                elif c == '"':
                    in_str = False
            elif c == '"':
                in_str = True
            elif c == "{":
                depth += 1
            elif c == "}":
                depth -= 1
                if depth == 0:
                    try:
                        return json.loads(text[start : i + 1])
                    except json.JSONDecodeError:
                        break
        start = text.find("{", start + 1)
    # truncated output: close brackets and retry once
    t = text.rstrip()
    for tail in ("]}", "}]}", '"}]}', '"}] }'):
        try:
            return json.loads(t + tail)
        except json.JSONDecodeError:
            continue
    return None


def _norm_label(s: str, labels: Sequence[str]) -> str | None:
    key = re.sub(r"[^a-z0-9]+", "", str(s).lower())
    for l in labels:
        if re.sub(r"[^a-z0-9]+", "", l.lower()) == key:
            return l
    return None


def parse_findings(text: str, labels: Sequence[str]) -> tuple[list[Finding], bool]:
    obj = extract_json(text)
    if obj is None or not isinstance(obj, dict):
        return [], False
    raw = obj.get("findings")
    if not isinstance(raw, list):
        return [], False
    out = []
    for f in raw:
        if not isinstance(f, dict):
            continue
        lab = _norm_label(f.get("label", ""), labels)
        q = f.get("verbatim_quote") or f.get("quote") or ""
        if lab is None or not isinstance(q, str) or not q.strip():
            continue
        try:
            conf = float(f.get("confidence", 0.5))
        except (TypeError, ValueError):
            conf = 0.5
        h = f.get("quote_start_hint")
        out.append(Finding(lab, q, int(h) if isinstance(h, (int, float)) else None, str(f.get("risk_level", "medium")), str(f.get("explanation", "")), min(max(conf, 0.0), 1.0), f))
    return out, True


# ---------------------------------------------------------------------------------------------
class LLMSystem:
    """predict(units) with the same surface as the other systems. `condition` in C1|C2|C3."""

    def __init__(
        self,
        client: CachedClient,
        labels: Sequence[str],
        *,
        condition: str = "C1",
        defs: Mapping[str, str] | None = None,
        demo_fn=None,  # callable(text) -> list[(sentence, answer_json)] for C2/C3
        max_quote_words: int = 14,
        run_idx: int = 0,
        kind: str = "sentence",
        max_new_tokens: int = 320,
        prefill: bool = True,
    ):
        self.client = client
        self.labels = list(labels)
        self.condition = condition
        self.name = f"llm-{condition}"
        self.defs = dict(defs or {**UTOS_DEFS, **CUAD_SHORT_DEFS})
        self.demo_fn = demo_fn
        self.max_quote_words = max_quote_words
        self.run_idx = run_idx
        self.kind = kind
        self.max_new_tokens = max_new_tokens
        # The JSON prefill helps a 3B+ local model stay on format, but a 1.5B model just closes the list ('{}]}') every
        # time, so it can be switched off with CRISK_LLM_PREFILL=0 (the run's manifest records which was used).
        prefill = prefill and os.environ.get("CRISK_LLM_PREFILL", "1") != "0"
        self.prefill = '{"findings": [' if prefill and hasattr(client.inner, "lm") else ""
        self.ledger = G.GroundingLedger()
        self.stats = {"n_findings": 0, "over_budget": 0, "parse_fail": 0, "verify_dropped": 0, "tokens_in": 0, "tokens_out": 0, "wall_s": 0.0, "calls": 0}

    # ---------------------------------------------------------------- core
    def _requests(self, texts: Sequence[str]) -> list[Req]:
        reqs = []
        for t in texts:
            demos = self.demo_fn(t) if (self.demo_fn and self.condition in ("C2", "C3")) else ()
            user = build_user_prompt(t, self.labels, self.defs, kind=self.kind, max_quote_words=self.max_quote_words, demos=demos, run_idx=self.run_idx)
            reqs.append(Req(SYSTEM_PROMPT, user, self.max_new_tokens, 0.0, self.run_idx, self.prefill))
        return reqs

    def _account(self, rs: Sequence[LLMResponse]) -> tuple[int, int, float]:
        ti = sum(r.tokens_in for r in rs)
        to = sum(r.tokens_out for r in rs)
        lat = sum(r.latency_s for r in rs if not r.cached)
        self.stats["tokens_in"] += ti
        self.stats["tokens_out"] += to
        self.stats["wall_s"] += lat
        self.stats["calls"] += len(rs)
        return ti, to, lat

    def run_texts(self, texts: Sequence[str]) -> list[UnitResult]:
        resps = self.client.complete_many(self._requests(texts))
        self._account(resps)
        results = []
        for r in resps:
            fs, ok = parse_findings(r.text, self.labels)
            if not ok:
                self.stats["parse_fail"] += 1
            results.append(UnitResult(fs, ok, r.tokens_in, r.tokens_out, r.latency_s, 1))
        if self.condition == "C3":
            self._verify(texts, results)
        return results

    def _verify(self, texts: Sequence[str], results: list[UnitResult]) -> None:
        pending, reqs = [], []
        for ri, (t, res) in enumerate(zip(texts, results)):
            for fi, f in enumerate(res.findings):
                g = G.ground_detailed(t, f.quote, f.hint)
                if g.span is None:
                    continue  # un-groundable findings are dropped later anyway
                pending.append((ri, fi))
                reqs.append(Req(SYSTEM_PROMPT, verify_prompt(g.span.text, f.label, self.defs.get(f.label) or definition_of(f.label)), 80, 0.0, self.run_idx, '{"supported":' if self.prefill else ""))
        if not reqs:
            return
        resps = self.client.complete_many(reqs)
        self._account(resps)
        drop = set()
        for (ri, fi), r in zip(pending, resps):
            obj = extract_json(r.text)
            if not (isinstance(obj, dict) and obj.get("supported") in (True, "true", "True")):
                drop.add((ri, fi))
        for ri, res in enumerate(results):
            kept = [f for fi, f in enumerate(res.findings) if (ri, fi) not in drop]
            self.stats["verify_dropped"] += len(res.findings) - len(kept)
            res.findings = kept

    # ---------------------------------------------------------------- Prediction objects
    def predict(
        self,
        units: Sequence[Span],
        raw_docs: Mapping[str, str] | None = None,
        *,
        preset: str = "balanced",
        with_evidence: bool = True,
        run_id: str | None = None,
        results: Sequence[UnitResult] | None = None,
    ) -> list[Prediction]:
        results = results if results is not None else self.run_texts([u.text for u in units])
        run_id = run_id or f"{self.name}-r{self.run_idx}"
        preds: list[Prediction] = []
        for u, res in zip(units, results):
            norm_cache: dict = {}
            for f in res.findings:
                self.stats["n_findings"] += 1
                if len(f.quote.split()) > self.max_quote_words:  # the budget was stated in words, so check it exactly
                    self.stats["over_budget"] += 1
                g = G.ground_detailed(u.text, f.quote, f.hint, doc_id=u.doc_id, norm_cache=norm_cache)
                self.ledger.record(self.name, g.tier)
                ev: tuple[Span, ...] = ()
                tiers: tuple[int, ...] = ()
                if g.span is not None:
                    a = u.start + g.span.start
                    sp = Span(u.doc_id, a, a + len(g.span), g.span.text)
                    if raw_docs is not None:
                        sp.check(raw_docs[u.doc_id])
                    ev, tiers = (sp,), (g.tier,)
                preds.append(
                    Prediction(
                        u, f.label, f.confidence, ev, f.explanation or None, self.name, run_id, True, tiers,
                        {"claimed_quote": f.quote, "tier": g.tier, "similarity": g.similarity, "risk_level": f.risk_level, "grounded": g.span is not None},
                    )
                )
        return preds

    def score_matrix(self, units: Sequence[Span], results: Sequence[UnitResult]) -> np.ndarray:
        """Dense verbalised-confidence matrix (units x labels); 0 where the label was not output.
        NOT a probability in the same sense as the encoders' (documented in the write-up)."""
        P = np.zeros((len(units), len(self.labels)))
        idx = {l: j for j, l in enumerate(self.labels)}
        for i, res in enumerate(results):
            for f in res.findings:
                P[i, idx[f.label]] = max(P[i, idx[f.label]], f.confidence)
        return P

    def ledger_summary(self, n_units: int) -> dict:
        s = dict(self.stats)
        s["grounding"] = self.ledger.summary(self.name)
        s["tokens_per_unit"] = {"in": s["tokens_in"] / max(n_units, 1), "out": s["tokens_out"] / max(n_units, 1)}
        s["seconds_per_1k_units"] = s["wall_s"] / max(n_units, 1) * 1000
        s["usd"] = cost_usd(self.client.model, s["tokens_in"], s["tokens_out"])
        s["model"] = self.client.model
        return s
