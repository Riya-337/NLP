"""Offline English -> Indian-language machine translation, built to be light.

Why this exists: the explanations, label names and law pointers are hand-written in Hindi (src/i18n), but a reader
also wants the CONTRACT's own wording - the quote, or the whole clause - in a language they read comfortably.
That needs real machine translation.

Design (the constraints are the point):
  * one small bilingual Marian model per language (Helsinki-NLP/opus-mt-en-hi, ~300 MB on disk, ~75 M parameters), CPU only;
  * loaded on the first request, never at start-up, in its OWN process (MTProcess / src/mt/worker.py) that the registry ends
    after CRISK_IDLE_UNLOAD_S idle seconds. A process, not just `del model`: measured, freeing the model inside the server
    left its memory at 962 MB before and after, because Python/PyTorch do not return freed memory to the OS; ending the process
    does. Only ONE translation process exists at a time, and the server itself never imports torch for this.
    (Also measured, src/experiments/mt_eval.py: dynamic int8 quantisation is ~25% faster but did NOT lower memory - the PyTorch
    runtime and the fp32 embedding table dominate - and costs ~0.6 chrF, so fp32 is the default and int8 is an option.)
  * weights live in the Hugging-Face cache (outside the repository: nothing here is ever committed);
  * input is split with the same legal-aware sentence segmenter as everything else, translated in small batches,
    capped at MAX_CHARS per request, and every result is cached on disk (sha-256 of model + text);
  * a numeral guard compares the numbers in the source with the numbers in the output and reports any that did not
    survive - machine translation mangling an amount or a notice period is the dangerous failure here;
  * the result is ALWAYS labelled machine translation; the English wording is what the contract says.
"""
from __future__ import annotations

import hashlib
import json
import os
import queue
import re
import subprocess
import sys
import threading
import time
from dataclasses import dataclass, field
from pathlib import Path

from src.utils.paths import ARTIFACTS, HOME, ROOT

MAX_CHARS = 2000
MARK = "मूल पाठ में"  # "in the original text": introduces a figure the model dropped and we put back
CACHE_DIR = ARTIFACTS / "mt_cache"
# Plain model folders (no Hugging-Face cache symlinks, which Windows only allows with special privileges), kept outside the
# repository next to the other heavy material: <CRISK_HOME>/mt/<code>, else artifacts/mt/<code>. Both are git-ignored.
MODELS_DIR = (HOME / "mt") if HOME is not None else (ARTIFACTS / "mt")


@dataclass(frozen=True)
class Spec:
    """One downloadable translation MODEL. A bilingual Marian model serves one language; NLLB-200 serves many (`targets`)."""

    code: str
    name: str
    native: str
    repo: str
    approx_mb: int
    licence: str = "CC-BY-4.0"
    key: str = ""  # folder under MODELS_DIR (defaults to `code`)
    backend: str = "marian"  # "marian" | "nllb"
    mode: str = "fp32"  # numeric precision it is run in: fp32 | int8 | bf16 (chosen by measurement, see mt_eval)
    targets: dict = field(default_factory=dict)  # language code -> the model's own target code ("" for a bilingual model)
    memory_mb: int = 0  # measured process memory while it is translating (whole worker, runtime included); shown to the user
    protect: bool = True  # mask amounts/dates/Acts/places and force legal terms BEFORE translating (measured: helps the small model, not NLLB)


# Display names of the languages the app offers. Hindi ONLY, on purpose: it is the one language the project can check
# (hand-written Hindi, expert Hindi legal text from MILPaC, a measured chrF). NLLB-200 can also write Marathi, Bengali, Tamil,
# Telugu, Gujarati, Kannada, Malayalam, Punjabi and Urdu, but nothing here could verify those, so they are not offered:
# a legal translation that cannot be checked is worse than none. To add one, add it here and to `_NLLB_TARGETS`
# (the NLLB codes are mar_Deva, ben_Beng, tam_Taml, tel_Telu, guj_Gujr, kan_Knda, mal_Mlym, pan_Guru, urd_Arab) AND test it.
LANG_INFO = {"hi": ("Hindi", "हिन्दी")}
_NLLB_TARGETS = {"hi": "hin_Deva"}

MODELS: dict[str, Spec] = {
    "marian-hi": Spec("hi", "Hindi (small model)", "हिन्दी", "Helsinki-NLP/opus-mt-en-hi", 306, "CC-BY-4.0", key="marian-hi", backend="marian", memory_mb=950, targets={"hi": ""}),
    # NLLB-200 distilled 600M (the "Better" Hindi model). Weights are CC-BY-NC-4.0 (non-commercial: fine for a college project,
    # NOT for a product). ~2.5 GB download, run from a packed int8 copy of 1.7 GB; see scripts/download_mt.py.
    "nllb": Spec("nllb", "NLLB-200 (600M)", "", "facebook/nllb-200-distilled-600M", 2460, "CC-BY-NC-4.0", key="nllb", backend="nllb", mode="int8", memory_mb=1900, protect=False, targets=_NLLB_TARGETS),
}
# first INSTALLED model that supports a language wins (better model first)
PREFERENCE = ["nllb", "marian-hi"]
# Compatibility view used by the tests and the evaluation: language -> its small bilingual model. Add a bilingual model by adding it here.
SPECS: dict[str, Spec] = {"hi": MODELS["marian-hi"]}


class MTUnavailable(RuntimeError):
    """The model is not downloaded (or translation is switched off). The message says what to do."""


def available_mb() -> float | None:
    """Free physical memory right now, including the file cache the system can drop (Windows GlobalMemoryStatusEx / Linux MemAvailable)."""
    try:
        if os.name == "nt":
            import ctypes
            from ctypes import wintypes

            class _M(ctypes.Structure):
                _fields_ = [("l", wintypes.DWORD), ("load", wintypes.DWORD), ("tp", ctypes.c_ulonglong), ("ap", ctypes.c_ulonglong), ("a", ctypes.c_ulonglong * 5)]

            m = _M()
            m.l = ctypes.sizeof(_M)
            ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(m))
            return m.ap / 1e6
        for line in open("/proc/meminfo", encoding="utf-8"):
            if line.startswith("MemAvailable:"):
                return int(line.split()[1]) / 1024
    except Exception:  # noqa: BLE001 - a guard must never be the thing that breaks translation
        return None
    return None


def memory_needed_mb(spec: "Spec") -> float:
    """What the user's machine must have free to start this model without paging everything else out. CRISK_MT_MIN_FREE_MB overrides (0 = no guard)."""
    env = os.environ.get("CRISK_MT_MIN_FREE_MB")
    if env is not None:
        return float(env)
    return 0.65 * spec.memory_mb + 200 if spec.memory_mb else 0.0


def model_dir(spec: Spec) -> Path:
    return MODELS_DIR / (spec.key or spec.code)


def is_cached(spec: Spec) -> bool:
    d = model_dir(spec)
    # a model run in int8 is only "installed" once its packed int8 copy exists (see pack_int8): the worker loads THAT, never the fp32 weights
    weights = (d / "model.int8.pt").exists() if spec.mode == "int8" and spec.backend == "nllb" else any((d / f).exists() for f in ("pytorch_model.bin", "model.safetensors"))
    tok = (d / "sentencepiece.bpe.model").exists() if spec.backend == "nllb" else (d / "source.spm").exists() or spec.backend not in ("marian", "nllb")
    return (d / "config.json").exists() and weights and tok


def candidates(lang: str) -> list[Spec]:
    out = [MODELS[k] for k in PREFERENCE if lang in MODELS[k].targets]
    legacy = SPECS.get(lang)
    if legacy is not None and all(legacy.repo != c.repo for c in out):
        out.append(legacy)
    return out


def best(lang: str, engine: str | None = None) -> Spec | None:
    """The best INSTALLED model for `lang`, else the best one it could be (so the message can say what to download).
    `engine` forces a particular model (e.g. the light one) when the caller prefers less memory over quality."""
    c = candidates(lang)
    if engine:
        c = [s for s in c if (s.key or s.code) == engine]
    return next((s for s in c if is_cached(s)), c[0] if c else None)


def supported_languages() -> list[str]:
    langs = {l for m in MODELS.values() for l in m.targets} | set(SPECS)
    return [l for l in LANG_INFO if l in langs] + sorted(langs - set(LANG_INFO))


def by_key(key: str, code: str | None = None) -> Spec:
    if key in MODELS:
        return MODELS[key]
    for s in SPECS.values():
        if (s.key or s.code) == key or s.code == (code or key):
            return s
    raise KeyError(key)


def status() -> list[dict]:
    out = []
    for lang in supported_languages():
        s = best(lang)
        name, native = LANG_INFO.get(lang, (s.name, s.native))
        out.append({"code": lang, "name": name, "native": native, "engine": s.key or s.code, "model": s.repo, "size_mb": s.approx_mb, "licence": s.licence, "available": is_cached(s),
                    "memory_mb": s.memory_mb,
                    "engines": [{"key": c.key or c.code, "model": c.repo, "size_mb": c.approx_mb, "memory_mb": c.memory_mb, "licence": c.licence, "available": is_cached(c)} for c in candidates(lang)]})
    return out


def models_status() -> list[dict]:
    return [{"key": k, "model": m.repo, "size_mb": m.approx_mb, "licence": m.licence, "installed": is_cached(m), "languages": sorted(m.targets)} for k, m in MODELS.items()]


# --------------------------------------------------------------------------------------------- numeral guard
_DEVANAGARI = str.maketrans("०१२३४५६७८९", "0123456789")
_NUM = re.compile(r"\d+(?:[.,]\d+)*")


def numbers(text: str) -> set[str]:
    """Numbers in a text, with Devanagari digits folded to ASCII and thousands separators removed."""
    return {n.replace(",", "").rstrip(".") for n in _NUM.findall(text.translate(_DEVANAGARI))}


def missing_numbers(source: str, output: str) -> list[str]:
    return sorted(numbers(source) - numbers(output))


# ------------------------------------------------------------------- protect what a small model must not touch
# Amounts, dates, statute names and place names are masked with placeholders (X1, X2, ...) before translation and put back
# verbatim afterwards; a few legal terms are forced to their Hindi equivalents the same way. Small MT models routinely
# mangle exactly these ("Rs. 1,000" -> "100", "Arbitration and Conciliation Act" -> nonsense), and in a contract that is
# the dangerous failure. A placeholder the model drops is reported, never silently patched over.
_CITIES = ("Mumbai|Delhi|New Delhi|Bengaluru|Bangalore|Chennai|Kolkata|Hyderabad|Pune|Gurugram|Gurgaon|Noida|Ahmedabad|Jaipur|Lucknow|Chandigarh|Kochi|"
           "Bhubaneswar|Patna|Indore|Nagpur|Thane|Bhopal|Surat|Visakhapatnam|Coimbatore|New York|California|Delaware|Texas|England|Singapore|Hong Kong|Dubai|"
           "Ireland|Netherlands|Switzerland|Massachusetts|Washington|Florida|Illinois|Scotland|Germany|France|India")
_MONTH = "January|February|March|April|May|June|July|August|September|October|November|December"
_PROTECT = [re.compile(p, re.I if i >= 1 else 0) for i, p in enumerate([
    r"(?:[A-Z][\w&'-]*,?\s+(?:(?:and|of|the|&)\s+)?){1,6}Act(?:,?\s*(?:of\s+)?(?:19|20)\d\d)?\b",  # Arbitration and Conciliation Act, 1996  (case-sensitive)
    r"(?:₹|Rs\.?|INR|\$|€|£)\s?\d[\d,]*(?:\.\d+)?(?:\s?(?:lakhs?|crores?|million|thousand|billion))?|\b\d[\d,]*(?:\.\d+)?\s?(?:lakhs?|crores?|rupees)\b",
    rf"\b\d{{1,2}}(?:st|nd|rd|th)?\s+(?:{_MONTH})\s+(?:19|20)\d\d\b|\b(?:{_MONTH})\s+\d{{1,2}},?\s+(?:19|20)\d\d\b",
    rf"\b(?:{_CITIES})\b",
    r"\b\d+(?:[.,]\d+)*%?",
])]


def _terms() -> list[tuple[re.Pattern, str]]:
    p = Path(__file__).resolve().parents[2] / "data" / "i18n" / "terms_hi.json"
    return [(re.compile(rf"\b(?:{t['pattern']})\b", re.I), t["hi"]) for t in json.loads(p.read_text(encoding="utf-8"))["terms"]] if p.exists() else []


_TERMS_CACHE: list | None = None


def protect(text: str, *, terms: bool = True) -> tuple[str, dict[str, tuple[str, str]]]:
    """-> (masked text, {placeholder: (replacement, kind)}) with kind 'span' (amount, date, Act, place, number: restored verbatim)
    or 'term' (legal term: restored as its Hindi equivalent). Earlier patterns win over later ones for overlapping text."""
    global _TERMS_CACHE
    spans: list[tuple[int, int, str, str]] = []

    def free(a: int, b: int) -> bool:
        return all(b <= s or a >= e for s, e, _, _ in spans)

    for rx in _PROTECT:
        for m in rx.finditer(text):
            if free(m.start(), m.end()):
                spans.append((m.start(), m.end(), m.group(0).strip(), "span"))
    if terms:
        _TERMS_CACHE = _TERMS_CACHE if _TERMS_CACHE is not None else _terms()
        for rx, hi in _TERMS_CACHE:
            for m in rx.finditer(text):
                if free(m.start(), m.end()):
                    spans.append((m.start(), m.end(), hi, "term"))
    spans.sort()
    out, last, mapping = [], 0, {}
    for i, (a, b, rep, kind) in enumerate(spans, 1):
        tok = f"X{i}"
        out.append(text[last:a] + tok)
        mapping[tok] = (rep, kind)
        last = b
    out.append(text[last:])
    return "".join(out), mapping


def restore(translated: str, mapping: dict[str, tuple[str, str]]) -> tuple[str, list[str], list[str]]:
    """Put the originals back. -> (text, facts_that_had_to_be_appended, terms_the_model_dropped).

    A dropped 'span' (an amount, date, Act, place or number) is appended verbatim in a bracketed Hindi note rather than lost:
    the reader must never lose the figure. A dropped legal 'term' is only reported (the sentence still reads without it)."""
    # the model often transliterates the marker ("X1" -> "एक्स1", "एक्स १"): fold those back to plain "X<n>" first
    translated = re.sub(r"(?<![A-Za-z])(?:एक्स|एक्‍?स|X)\s?([0-9०-९]+)", lambda m: "X" + m.group(1).translate(_DEVANAGARI), translated)
    appended, dropped_terms = [], []
    for tok in sorted(mapping, key=lambda t: -int(t[1:])):  # X12 before X1
        rep, kind = mapping[tok]
        rx = re.compile(rf"(?<![A-Za-z0-9]){tok[0]}\s?{tok[1:]}(?!\d)")
        if rx.search(translated):
            translated = rx.sub(lambda _m, r=rep: r, translated)
        elif kind == "span":
            appended.append(rep)
        else:
            dropped_terms.append(rep)
    # a marker the model invented (there is no such placeholder) is noise, not content
    translated = re.sub(r"(?<![A-Za-z0-9])X[0-9]+(?![0-9])", "", translated)
    translated = re.sub(r"[ 	]{2,}", " ", translated).strip()
    if appended:
        translated = translated.rstrip() + " [" + MARK + ": " + "; ".join(reversed(appended)) + "]"
    return translated, list(reversed(appended)), dropped_terms


# ------------------------------------------------------------------------------------------------- cache
class _Cache:
    def __init__(self, path: Path):
        self.path, self._d, self._lock, self._loaded = path, {}, threading.Lock(), False

    def _load(self):
        if not self._loaded:
            if self.path.exists():
                for line in self.path.read_text(encoding="utf-8").splitlines():
                    try:
                        r = json.loads(line)
                        self._d[r["k"]] = r["v"]
                    except (ValueError, KeyError):
                        continue
            self._loaded = True

    def get(self, k: str) -> dict | None:
        with self._lock:
            self._load()
            return self._d.get(k)

    def put(self, k: str, v: dict) -> None:
        with self._lock:
            self._load()
            self._d[k] = v
            self.path.parent.mkdir(parents=True, exist_ok=True)
            with open(self.path, "a", encoding="utf-8") as f:
                f.write(json.dumps({"k": k, "v": v}, ensure_ascii=False) + "\n")


# ------------------------------------------------------------------------------------------------ engine
class MTEngine:
    """One loaded translation model. Use through `translate_text` (sentence splitting, cache, numeral guard)."""

    def __init__(self, spec: Spec, *, quantize: bool | None = None, mode: str | None = None, threads: int = 4):
        if not is_cached(spec):
            raise MTUnavailable(f"The {spec.name} translation model ({spec.approx_mb} MB) is not downloaded. Run:  python scripts/download_mt.py {spec.key or spec.code}")
        import torch

        torch.set_num_threads(max(1, threads))
        mode = mode or ("int8" if quantize else ("fp32" if quantize is False else spec.mode))
        self.spec, self.mode, self.quantized = spec, mode, mode == "int8"
        d = str(model_dir(spec))
        if spec.backend == "nllb":
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

            self.tok = AutoTokenizer.from_pretrained(d, src_lang="eng_Latn")
            packed = model_dir(spec) / "model.int8.pt"
            if mode == "int8":
                if not packed.exists():
                    raise MTUnavailable(f"The packed int8 copy of {spec.name} is missing. Run:  python scripts/download_mt.py {spec.key}")
                # a model THIS machine quantised once (pack_int8); mmap keeps the big fp32 embedding table on disk, so only the rows used are read
                model = torch.load(packed, map_location="cpu", mmap=True, weights_only=False)
            else:
                model = AutoModelForSeq2SeqLM.from_pretrained(d, low_cpu_mem_usage=True, torch_dtype=torch.bfloat16 if mode == "bf16" else torch.float32)
        else:
            from transformers import MarianMTModel, MarianTokenizer

            self.tok = MarianTokenizer.from_pretrained(d)
            model = MarianMTModel.from_pretrained(d, low_cpu_mem_usage=True)
            if mode == "int8":
                model = torch.quantization.quantize_dynamic(model, {torch.nn.Linear}, dtype=torch.qint8, inplace=True)
        self.model = model.eval()
        self.lock = threading.Lock()  # one translation at a time: bounded memory, bounded CPU

    def translate_sentences(self, sents: list[str], *, lang: str | None = None, beams: int = 3, batch: int = 6, max_new: int = 256) -> list[str]:
        import torch

        gen_kw: dict = {}
        if self.spec.backend == "nllb":
            tgt = self.spec.targets.get(lang or "")
            if not tgt:
                raise ValueError(f"{self.spec.name} cannot translate into '{lang}'")
            gen_kw["forced_bos_token_id"] = self.tok.convert_tokens_to_ids(tgt)
        out: list[str] = []
        with self.lock, torch.inference_mode():
            for i in range(0, len(sents), batch):
                enc = self.tok(sents[i : i + batch], return_tensors="pt", padding=True, truncation=True, max_length=256)
                gen = self.model.generate(**enc, num_beams=beams, max_new_tokens=max_new, no_repeat_ngram_size=4, early_stopping=True, **gen_kw)
                out += self.tok.batch_decode(gen, skip_special_tokens=True)
        return out


def _trim_working_set() -> None:
    """Windows: hand this process's finished, file-backed pages back to the system (they go to the standby list, i.e. count as available
    again). Reading a 2.4 GB checkpoint through a memory map otherwise inflates the working set for no benefit - each weight is read once."""
    if os.name != "nt":
        return
    try:
        import ctypes

        k = ctypes.WinDLL("kernel32")
        k.GetCurrentProcess.restype = ctypes.c_void_p
        k.SetProcessWorkingSetSize.argtypes = [ctypes.c_void_p, ctypes.c_size_t, ctypes.c_size_t]
        k.SetProcessWorkingSetSize(k.GetCurrentProcess(), ctypes.c_size_t(-1).value, ctypes.c_size_t(-1).value)
    except Exception:  # noqa: BLE001 - an optimisation only
        pass


def pack_int8(spec: Spec) -> Path:
    """ONE-TIME conversion: fp32 NLLB -> a packed int8 file the worker loads directly.

    Memory-light by construction (an earlier version that loaded the whole fp32 model peaked at ~4.4 GB and was aborted by a watchdog):
    the checkpoint is memory-mapped (file-backed, never copied), the model skeleton is built on the `meta` device (no memory), and every
    Linear layer - including the 256k-row output projection - is quantised straight from the mapped weights into its own int8 module.
    Only the int8 results (~0.6 GB) live in memory; the fp32 embedding table stays mapped and is simply written out.
    """
    import torch
    from torch.ao.nn.quantized.dynamic import Linear as QLinear
    from torch.ao.quantization import default_dynamic_qconfig
    from transformers import AutoConfig, AutoModelForSeq2SeqLM

    d = model_dir(spec)
    cfg = AutoConfig.from_pretrained(str(d))
    sd = torch.load(d / "pytorch_model.bin", map_location="cpu", mmap=True, weights_only=True)
    with torch.device("meta"):
        model = AutoModelForSeq2SeqLM.from_config(cfg)
    qconfig = default_dynamic_qconfig
    done = 0
    for name, mod in list(model.named_modules()):
        if type(mod) is not torch.nn.Linear:
            continue
        done += 1
        if done % 6 == 0:
            _trim_working_set()
        w = sd.get(f"{name}.weight")
        if w is None and name == "lm_head":
            w = sd["model.shared.weight"]  # tied to the embeddings in the checkpoint
        lin = torch.nn.Linear(mod.in_features, mod.out_features, bias=mod.bias is not None, device="meta")
        lin.weight = torch.nn.Parameter(w, requires_grad=False)  # the memory-mapped tensor: no copy
        if mod.bias is not None:
            lin.bias = torch.nn.Parameter(sd[f"{name}.bias"], requires_grad=False)
        lin.qconfig = qconfig
        parent, _, child = name.rpartition(".")
        setattr(model.get_submodule(parent) if parent else model, child, QLinear.from_float(lin))
    for mname, m in model.named_modules():  # the rest (embeddings, layer norms): assign the memory-mapped tensors, no copy
        for pname, prm in list(m._parameters.items()):
            if prm is not None and prm.device.type == "meta":
                key = f"{mname}.{pname}" if mname else pname
                m._parameters[pname] = torch.nn.Parameter(sd[key], requires_grad=False)
    for m in model.modules():  # the sinusoidal position table is a computed, non-persistent buffer: rebuild it, it was created on `meta`
        if hasattr(m, "make_weights") and "weights" in m._buffers:
            m._buffers.pop("weights")
            m.make_weights(cfg.max_position_embeddings + m.offset, m.embedding_dim, m.padding_idx)
    left = [n for n, t in list(model.named_parameters()) + list(model.named_buffers()) if t.device.type == "meta"]
    if left:
        raise RuntimeError(f"unloaded tensors left after packing: {left[:5]}")
    model.eval()
    _trim_working_set()
    out = d / "model.int8.pt"
    tmp = out.with_suffix(".tmp")
    torch.save(model, tmp)
    _trim_working_set()
    tmp.replace(out)  # never leave a half-written file that would look like an installed model
    return out


class MTProcess:
    """The same interface as MTEngine (`spec`, `quantized`, `translate_sentences`), but the model lives in a worker process that
    `close()` ends - so its memory goes back to the operating system. Spawned at construction (the first Translate press)."""

    READY_TIMEOUT = 240  # seconds: interpreter + torch + model load
    REQUEST_TIMEOUT = 180

    def __init__(self, spec: Spec, *, threads: int = 4):
        if not is_cached(spec):
            raise MTUnavailable(f"The {spec.name} translation model ({spec.approx_mb} MB) is not downloaded. Run:  python scripts/download_mt.py {spec.key or spec.code}")
        self.spec, self.quantized = spec, spec.mode == "int8"
        self._lock, self._q = threading.Lock(), queue.Queue()
        self._p = subprocess.Popen(
            [sys.executable, "-m", "src.mt.worker", spec.key or spec.code, spec.code, str(max(1, threads))], stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.DEVNULL,
            text=True, encoding="utf-8", cwd=str(ROOT), env={**os.environ, "PYTHONIOENCODING": "utf-8"},
            creationflags=0x00004000 if os.name == "nt" else 0)  # BELOW_NORMAL priority: translating must never starve the machine
        threading.Thread(target=self._pump, daemon=True, name="mt-pump").start()
        r = self._get(self.READY_TIMEOUT)
        if not r.get("ready"):
            self.close()
            raise MTUnavailable(f"The translation worker did not start: {r.get('error', 'unknown error')}")
        self.load_seconds = r.get("load_s")

    def _pump(self) -> None:
        for line in self._p.stdout:  # type: ignore[union-attr]
            try:
                self._q.put(json.loads(line))
            except ValueError:
                continue
        self._q.put({"eof": True})

    def _get(self, timeout: float) -> dict:
        try:
            m = self._q.get(timeout=timeout)
        except queue.Empty:
            self.close()
            raise MTUnavailable("The translation worker did not answer in time and was stopped.")
        if m.get("eof"):
            raise MTUnavailable("The translation worker stopped unexpectedly (most often the machine ran out of memory). Close some applications, or choose the Light model.")
        return m

    def alive(self) -> bool:
        return self._p.poll() is None

    def translate_sentences(self, sents: list[str], *, lang: str | None = None, beams: int = 3, batch: int = 6, max_new: int = 256) -> list[str]:
        with self._lock:
            if not self.alive():
                raise MTUnavailable("The translation worker is not running.")
            self._p.stdin.write(json.dumps({"op": "tr", "sents": sents, "lang": lang, "beams": beams, "batch": batch, "max_new": max_new}, ensure_ascii=False) + "\n")  # type: ignore[union-attr]
            self._p.stdin.flush()  # type: ignore[union-attr]
            r = self._get(self.REQUEST_TIMEOUT)
        if not r.get("ok"):
            raise RuntimeError(r.get("error", "translation failed"))
        return r["out"]

    def close(self) -> None:
        """End the worker; the operating system takes all of its memory back."""
        try:
            if self._p.poll() is None:
                try:
                    self._p.stdin.write(json.dumps({"op": "quit"}) + "\n")  # type: ignore[union-attr]
                    self._p.stdin.flush()  # type: ignore[union-attr]
                    self._p.wait(timeout=5)
                except Exception:  # noqa: BLE001
                    self._p.kill()
        except Exception:  # noqa: BLE001
            pass

    def __del__(self) -> None:  # safety net if the owner forgets
        self.close()


def split_sentences(text: str, max_chars: int = 350) -> list[str]:
    """The project's legal-aware sentence splitter (so 'Inc.', 'No. 5', '2.1' do not break a clause in the middle), then any
    very long sentence is cut at the last ';' or ',' before max_chars so the model never silently truncates it."""
    from src.data.segment import _merge_fragments, _sentences

    text = " ".join(text.split())
    spans = _merge_fragments(_sentences(text, 0, len(text)), 12)
    out: list[str] = []
    for a, b in spans or [(0, len(text))]:
        piece = text[a:b].strip()
        while len(piece) > max_chars:
            cut = max(piece.rfind("; ", 0, max_chars), piece.rfind(", ", 0, max_chars))
            cut = cut + 1 if cut > 60 else piece.rfind(" ", 0, max_chars)
            out.append(piece[:cut].strip())
            piece = piece[cut:].strip()
        if piece:
            out.append(piece)
    return out or [text]


def translate_text(engine: MTEngine, text: str, *, lang: str | None = None, use_cache: bool = True, beams: int = 3, protect_spans: bool | None = None) -> dict:
    """-> {translation, model, quantized, seconds, cached, sentences, missing_numbers, appended_facts, dropped_terms}.
    Raises ValueError on empty/too-long input."""
    lang = lang or engine.spec.code
    if protect_spans is None:
        protect_spans = getattr(engine.spec, "protect", True)
    text = " ".join(text.split())
    if not text:
        raise ValueError("nothing to translate")
    if len(text) > MAX_CHARS:
        raise ValueError(f"too long ({len(text)} characters; the limit is {MAX_CHARS}) - translate a quote or one clause at a time")
    key = hashlib.sha256(f"{engine.spec.repo}|{lang}|q{int(engine.quantized)}|b{beams}|p{int(protect_spans)}|{text}".encode()).hexdigest()
    cache = _Cache(CACHE_DIR / f"{lang}.jsonl")
    hit = cache.get(key) if use_cache else None
    if hit is not None and not {"t", "appended", "dropped"} <= set(hit):  # an entry from an older format: treat as a miss
        hit = None
    t0 = time.time()
    sents = split_sentences(text)
    appended: list[str] = []
    dropped: list[str] = []
    retried = False

    def translate_all(protected: bool) -> tuple[str, list[str], list[str]]:
        # the forced-term dictionary is Hindi-only; amounts, dates, Acts and places are protected for every language
        masked = [protect(x, terms=(lang == "hi")) if protected else (x, {}) for x in sents]
        outs = engine.translate_sentences([m for m, _ in masked], lang=lang, beams=beams)
        parts, app, drop = [], [], []
        for out, (_, mapping) in zip(outs, masked):
            o, a, d = restore(out, mapping) if mapping else (out, [], [])
            parts.append(o)
            app += a
            drop += d
        return " ".join(parts), app, drop

    if hit is not None:
        translated, appended, dropped = hit["t"], hit["appended"], hit["dropped"]
        retried = bool(hit.get("retried"))
    else:
        translated, appended, dropped = translate_all(protect_spans)
        if not protect_spans and missing_numbers(text, translated):
            # a model run without masking changed a figure: translate again WITH masking rather than show a wrong number
            translated, appended, dropped = translate_all(True)
            retried = True
        if use_cache:
            cache.put(key, {"t": translated, "appended": appended, "dropped": dropped, "retried": retried})
    return {"translation": translated, "language": lang, "model": engine.spec.repo, "quantized": engine.quantized, "seconds": round(time.time() - t0, 2), "cached": hit is not None,
            "sentences": len(sents), "missing_numbers": missing_numbers(text, translated), "appended_facts": appended, "dropped_terms": dropped,
            "protection": "retried" if retried else ("on" if protect_spans else "off")}
