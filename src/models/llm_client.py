"""LLM backends behind one interface, with a deterministic SHA-256 response cache.

  AnthropicClient  - hosted Claude models (needs ANTHROPIC_API_KEY)
  LocalHFClient    - an open-weights chat model on the local GPU (no key, no network at run time)
  CachedClient     - wraps either; key = sha256(system, user, model, params, run_idx) so reruns are
                     free and exactly reproducible, while run_idx lets "three runs anyway" be real
                     independent samples rather than three cache hits.

Every response carries token counts and wall-clock so the cost ledger is a by-product of running.
"""
from __future__ import annotations

import hashlib
import json
import os
import time
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Protocol, Sequence

import yaml

from src.utils.paths import CONFIGS, LLM_CACHE


@dataclass
class LLMResponse:
    text: str
    tokens_in: int
    tokens_out: int
    latency_s: float
    model: str
    cached: bool = False


@dataclass
class Req:
    system: str
    user: str
    max_tokens: int = 400
    temperature: float = 0.0
    run_idx: int = 0
    prefill: str = ""  # forced start of the assistant turn (local models only)


class LLMClient(Protocol):
    model: str

    def complete_many(self, reqs: Sequence[Req]) -> list[LLMResponse]: ...


def cache_key(req: Req, model: str) -> str:
    blob = json.dumps(
        {"system": req.system, "user": req.user, "model": model, "max_tokens": req.max_tokens,
         "temperature": req.temperature, "run_idx": req.run_idx, "prefill": req.prefill},
        sort_keys=True, ensure_ascii=False,
    )
    return hashlib.sha256(blob.encode("utf-8")).hexdigest()


class CachedClient:
    def __init__(self, inner: LLMClient, cache_dir: Path | None = None):
        self.inner = inner
        self.model = inner.model
        self.dir = Path(cache_dir) if cache_dir else LLM_CACHE
        self.dir.mkdir(parents=True, exist_ok=True)
        self.hits = self.misses = 0

    def _path(self, key: str) -> Path:
        d = self.dir / key[:2]
        d.mkdir(exist_ok=True)
        return d / f"{key}.json"

    def complete_many(self, reqs: Sequence[Req]) -> list[LLMResponse]:
        out: list[LLMResponse | None] = [None] * len(reqs)
        todo: list[int] = []
        for i, r in enumerate(reqs):
            p = self._path(cache_key(r, self.model))
            if p.exists():
                d = json.loads(p.read_text(encoding="utf-8"))
                out[i] = LLMResponse(**{**d, "cached": True})
                self.hits += 1
            else:
                todo.append(i)
        chunk = 10 if hasattr(self.inner, "lm") else max(len(todo), 1)  # local model: save as we go, so a stopped run loses little
        for c in range(0, len(todo), chunk):
            part = todo[c : c + chunk]
            fresh = self.inner.complete_many([reqs[i] for i in part])
            for i, resp in zip(part, fresh):
                out[i] = resp
                self._path(cache_key(reqs[i], self.model)).write_text(json.dumps(asdict(resp), ensure_ascii=False), encoding="utf-8")
                self.misses += 1
        return out  # type: ignore[return-value]


# ---------------------------------------------------------------------------------------------
class AnthropicClient:
    def __init__(self, model: str = "claude-haiku-5-5", max_retries: int = 4):
        import anthropic

        if not os.environ.get("ANTHROPIC_API_KEY"):
            raise RuntimeError("ANTHROPIC_API_KEY is not set")
        self.client = anthropic.Anthropic(max_retries=max_retries)
        self.model = model

    def complete_many(self, reqs: Sequence[Req]) -> list[LLMResponse]:
        from concurrent.futures import ThreadPoolExecutor

        def one(r: Req) -> LLMResponse:
            t0 = time.time()
            m = self.client.messages.create(
                model=self.model, max_tokens=r.max_tokens, temperature=r.temperature,
                system=r.system, messages=[{"role": "user", "content": r.user}],
            )
            txt = "".join(b.text for b in m.content if getattr(b, "type", "") == "text")
            return LLMResponse(txt, m.usage.input_tokens, m.usage.output_tokens, time.time() - t0, getattr(m, "model", self.model))

        with ThreadPoolExecutor(max_workers=8) as ex:
            return list(ex.map(one, reqs))


def _device() -> str:
    import torch

    return "cuda" if torch.cuda.is_available() else ("mps" if torch.backends.mps.is_available() else "cpu")


class LocalHFClient:
    """Greedy-decoding local chat model. Batched with left padding for throughput."""

    def __init__(self, model: str = "Qwen/Qwen2.5-3B-Instruct", batch_size: int = 12, dtype: str = "bfloat16"):
        import torch
        from transformers import AutoModelForCausalLM, AutoTokenizer

        self.model = model
        self.bs = batch_size
        self.tok = AutoTokenizer.from_pretrained(model, padding_side="left")
        if self.tok.pad_token is None:
            self.tok.pad_token = self.tok.eos_token
        self.lm = AutoModelForCausalLM.from_pretrained(model, torch_dtype=getattr(torch, dtype)).to(_device()).eval()
        self.version = getattr(self.lm.config, "_commit_hash", None)

    def _prompt(self, r: Req) -> str:
        msgs = [{"role": "system", "content": r.system}, {"role": "user", "content": r.user}]
        return self.tok.apply_chat_template(msgs, tokenize=False, add_generation_prompt=True) + r.prefill

    def complete_many(self, reqs: Sequence[Req]) -> list[LLMResponse]:
        import torch

        prompts = [self._prompt(r) for r in reqs]
        order = sorted(range(len(reqs)), key=lambda i: len(prompts[i]))
        out: list[LLMResponse | None] = [None] * len(reqs)
        for b in range(0, len(order), self.bs):
            idx = order[b : b + self.bs]
            enc = self.tok([prompts[i] for i in idx], return_tensors="pt", padding=True).to(self.lm.device)
            t0 = time.time()
            with torch.no_grad():
                gen = self.lm.generate(
                    **enc, max_new_tokens=max(reqs[i].max_tokens for i in idx), do_sample=False, temperature=None, top_p=None, top_k=None,
                    pad_token_id=self.tok.pad_token_id,
                )
            dt = (time.time() - t0) / len(idx)
            if self.lm.device.type == "mps":  # the MPS allocator otherwise keeps every batch's KV cache (9+ GB on an 8 GB Mac)
                torch.mps.empty_cache()
            for k, i in enumerate(idx):
                new = gen[k, enc["input_ids"].shape[1] :]
                n_out = int((new != self.tok.pad_token_id).sum())
                txt = self.tok.decode(new, skip_special_tokens=True)
                n_in = int(enc["attention_mask"][k].sum())
                out[i] = LLMResponse(reqs[i].prefill + txt, n_in, n_out, dt, self.model)
        return out  # type: ignore[return-value]


def load_prices() -> dict:
    p = CONFIGS / "prices.yaml"
    return (yaml.safe_load(p.read_text()) or {}) if p.exists() else {}


def cost_usd(model: str, tokens_in: int, tokens_out: int) -> float | None:
    """USD from configs/prices.yaml (per million tokens); None when no price is configured -
    we never invent prices. Local models report None and are costed in GPU-seconds instead."""
    pr = load_prices().get(model)
    if not pr:
        return None
    return tokens_in / 1e6 * pr["input"] + tokens_out / 1e6 * pr["output"]
