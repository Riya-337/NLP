"""Lazy, thread-safe model registry for the API. Nothing heavy is loaded until a request needs it,
and availability is decided from files on disk so the UI can say *why* a system is unavailable."""
from __future__ import annotations

import json
import os
import threading
import time
from pathlib import Path

from src.data.labels import CUAD_CLAUSE_CATEGORIES, CUAD_RISK_SUBSET, UTOS_LABELS
from src.utils.paths import ARTIFACTS

LOCAL_LLM = os.environ.get("CRISK_LOCAL_LLM", "Qwen/Qwen2.5-3B-Instruct")
ANTHROPIC_MODEL = os.environ.get("CRISK_ANTHROPIC_MODEL", "claude-haiku-5-5")

# ---- keep the app light ------------------------------------------------------------------------------------
# CRISK_DEVICE=cpu     run Legal-BERT inference on the CPU: no GPU memory at all, but SLOW and CPU-heavy. Measured on this project's
#                      laptop for a 330-word page with its evidence: ~17 s on 4 CPU threads vs ~1.2 s on the GPU, which peaks at
#                      ~2.5 GB of video memory and gives it back after the idle limit below. The default ("auto") uses the GPU
#                      only when Legal-BERT is asked for (the TF-IDF default never touches torch); pick "cpu" if the GPU is busy.
# CRISK_THREADS=4      cap torch's CPU threads so analysis never saturates the machine
# CRISK_IDLE_UNLOAD_S  GPU/transformer models are released after this many idle seconds (default 120)
# CRISK_ENABLE_LLM=1   the prompted LLM (a ~6 GB local model) is OFF unless you opt in; the API backend needs no GPU
DEVICE_PREF = os.environ.get("CRISK_DEVICE", "auto")
THREADS = int(os.environ.get("CRISK_THREADS", "4"))
IDLE_UNLOAD_S = float(os.environ.get("CRISK_IDLE_UNLOAD_S", "120"))
ENABLE_LLM = os.environ.get("CRISK_ENABLE_LLM") == "1"
_HEAVY = ("bert_utos", "qa:", "llm_client", "mt:")


def _best_dir(root: Path, arch: str, key: str = "best_dev_macro_f1") -> Path | None:
    best, score = None, -1.0
    if not root.exists():
        return None
    for d in root.iterdir():
        m = d / "meta.json"
        if not m.exists() or not (d / "model").exists() or not (d / "operating.json").exists():
            continue
        meta = json.loads(m.read_text(encoding="utf-8"))
        if meta.get("cfg", {}).get("arch") != arch:
            continue
        if meta.get(key, 0) > score:
            best, score = d, meta.get(key, 0)
    return best


def _hf_cached(model: str) -> bool:
    hub = Path(os.environ.get("HF_HOME", "")) / "hub" / ("models--" + model.replace("/", "--"))
    return hub.exists()


class Registry:
    def __init__(self):
        self._lock = threading.RLock()
        self._objs: dict[str, object] = {}
        self._used: dict[str, float] = {}
        self._reaper: threading.Thread | None = None
        self.gpu_lock = threading.Lock()  # one inference at a time on the single GPU

    # ------------------------------------------------------------------ availability
    def status(self) -> dict:
        bert = _best_dir(ARTIFACTS / "bert_utos", "legalbert")
        qa = None
        if (ARTIFACTS / "bert_cuad").exists():
            for d in sorted((ARTIFACTS / "bert_cuad").iterdir()):
                if (d / "operating.json").exists() and (d / "model").exists() and d.name.startswith("legalbert-"):
                    qa = d
        if os.environ.get("ANTHROPIC_API_KEY"):
            llm_backend, llm_reason = "anthropic", None  # remote: no local CPU/GPU cost
        elif not _hf_cached(LOCAL_LLM):
            llm_backend, llm_reason = None, "No ANTHROPIC_API_KEY and no local model downloaded (python scripts/download_llm.py)."
        elif not ENABLE_LLM:
            llm_backend, llm_reason = None, "Off to keep the app light: the local LLM is a ~6 GB model. Set CRISK_ENABLE_LLM=1 to allow it."
        else:
            llm_backend, llm_reason = "local", None
        s = {
            "consumer": {
                "tfidf": {"available": (ARTIFACTS / "tfidf_utos" / "model.joblib").exists(), "labels": UTOS_LABELS},
                "legalbert": {"available": bert is not None, "labels": UTOS_LABELS, "checkpoint": bert.name if bert else None,
                              "reason": None if bert else "No fine-tuned Legal-BERT checkpoint yet - run the training queue."},
                "llm": {"available": llm_backend is not None, "backend": llm_backend, "labels": UTOS_LABELS,
                        "model": ANTHROPIC_MODEL if llm_backend == "anthropic" else LOCAL_LLM, "reason": llm_reason},
            },
            "commercial": {
                "tfidf": {"available": (ARTIFACTS / "tfidf_cuad.joblib").exists(), "labels": CUAD_CLAUSE_CATEGORIES},
                "legalbert": {"available": qa is not None, "labels": CUAD_RISK_SUBSET, "checkpoint": qa.name if qa else None,
                              "reason": None if qa else "CUAD QA model not trained yet."},
                "llm": {"available": llm_backend is not None, "backend": llm_backend, "labels": CUAD_RISK_SUBSET,
                        "model": ANTHROPIC_MODEL if llm_backend == "anthropic" else LOCAL_LLM, "reason": llm_reason},
            },
        }
        return s

    # ------------------------------------------------------------------ loaders
    def _get(self, key: str, make):
        with self._lock:
            if key not in self._objs:
                if key.startswith(_HEAVY) and not key.startswith("mt:"):  # the translation worker is its own process: no torch in the server
                    self._limit_threads()
                self._objs[key] = make()
            self._used[key] = time.time()
            return self._objs[key]

    @staticmethod
    def _limit_threads() -> None:
        try:
            import torch

            torch.set_num_threads(max(1, THREADS))
        except Exception:
            pass

    def mt(self, lang: str, engine: str | None = None):
        """The offline translation model for `lang`, loaded on first use and released when idle. Only one is resident at a
        time (opening another language releases the previous one)."""
        from src.mt import engine as mt

        if os.environ.get("CRISK_ENABLE_MT", "1") == "0":
            raise mt.MTUnavailable("Offline translation is switched off (CRISK_ENABLE_MT=0).")
        spec = mt.best(lang, engine)
        if spec is None:
            raise mt.MTUnavailable(f"No offline translation model for '{lang}'. Available: {', '.join(mt.supported_languages())}.")
        key = f"mt:{spec.key or spec.code}"  # one worker per MODEL: NLLB serves all its languages from the same process
        with self._lock:
            if key not in self._objs:
                # a resident translation worker is about to be ended (one model at a time), so its memory counts as free
                reclaim = sum(getattr(getattr(o, "spec", None), "memory_mb", 0) or 0 for k, o in self._objs.items() if k.startswith("mt:") and k != key)
                spec = self._fits_in_memory(mt, lang, engine, spec, reclaim)  # never start a model the machine cannot hold
                key = f"mt:{spec.key or spec.code}"
            for k in [k for k in self._objs if k.startswith("mt:") and k != key]:
                self._close(self._objs.pop(k))
            cur = self._objs.get(key)
            if cur is not None and not cur.alive():  # the worker died (timeout, crash): start a fresh one
                self._close(self._objs.pop(key))
            return self._get(key, lambda: mt.MTProcess(spec, threads=THREADS))

    @staticmethod
    def _fits_in_memory(mt, lang: str, engine: str | None, spec, reclaim_mb: float = 0.0):
        """-> the model to start. The best one if it fits in free RAM; else (unless the caller forced a model) the lighter installed one that
        does; else a clear error. Starting a 2 GB model on a machine with 500 MB free would page everything else out for minutes."""
        free = mt.available_mb()
        if free is not None:
            free += reclaim_mb
        if free is None or free >= mt.memory_needed_mb(spec):
            return spec
        fitting = [a for a in mt.candidates(lang) if a is not spec and mt.is_cached(a) and a.memory_mb < spec.memory_mb and free >= mt.memory_needed_mb(a)]
        if engine is None and fitting:
            return fitting[0]
        # only point at the Light model when it exists for this language and would really fit
        hint = " The Light model needs less memory: choose it instead." if fitting else ""
        raise mt.MTUnavailable(
            f"Not enough free memory to start the translation model ({free:.0f} MB available, about {mt.memory_needed_mb(spec):.0f} MB needed). "
            f"Close some applications and try again.{hint}"
        )

    @staticmethod
    def _close(obj) -> None:
        """Ending a model's worker process is what gives its memory back to the OS (see src/mt/engine.py)."""
        close = getattr(obj, "close", None)
        if callable(close):
            try:
                close()
            except Exception:  # noqa: BLE001
                pass

    def start_reaper(self) -> None:
        """Release transformer models (and their GPU memory) after IDLE_UNLOAD_S idle seconds. TF-IDF stays resident:
        it is CPU-only, a few hundred MB, and what makes the first analysis fast."""
        if IDLE_UNLOAD_S <= 0 or self._reaper is not None:
            return

        def loop():
            while True:
                time.sleep(15)
                now = time.time()
                with self._lock:
                    stale = [k for k in self._objs if k.startswith(_HEAVY) and now - self._used.get(k, now) > IDLE_UNLOAD_S]
                    for k in stale:
                        self._close(self._objs.pop(k))
                if stale:
                    import gc

                    gc.collect()
                    try:
                        import sys

                        torch = sys.modules.get("torch")  # never IMPORT torch just to clean up after a model that never used it
                        if torch is not None and torch.cuda.is_available():
                            torch.cuda.empty_cache()
                    except Exception:
                        pass

        self._reaper = threading.Thread(target=loop, daemon=True, name="model-reaper")
        self._reaper.start()

    def tfidf_utos(self):
        from src.models.tfidf import TfidfSystem

        return self._get("tfidf_utos", lambda: TfidfSystem.load(ARTIFACTS / "tfidf_utos" / "model.joblib"))

    def tfidf_cuad(self):
        from src.models.tfidf import TfidfSystem

        return self._get("tfidf_cuad", lambda: TfidfSystem.load(ARTIFACTS / "tfidf_cuad.joblib"))

    def bert_utos(self):
        from src.models.bert import BertSystem

        d = _best_dir(ARTIFACTS / "bert_utos", "legalbert")
        if d is None:
            raise RuntimeError("no Legal-BERT checkpoint")
        return self._get(f"bert_utos:{d.name}", lambda: BertSystem(d, name="legalbert", device="cpu" if DEVICE_PREF == "cpu" else None))

    def bert_cuad(self):
        from src.models.bert_qa import QASystem

        st = self.status()["commercial"]["legalbert"]
        if not st["available"]:
            raise RuntimeError(st["reason"])
        return self._get(f"qa:{st['checkpoint']}", lambda: QASystem(ARTIFACTS / "bert_cuad" / st["checkpoint"], device="cpu" if DEVICE_PREF == "cpu" else None))

    def domain(self):
        from src.serve.domain import DomainDetector

        return self._get("domain", DomainDetector)

    def llm_client(self):
        from src.models.llm_client import AnthropicClient, CachedClient, LocalHFClient

        def make():
            st = self.status()["consumer"]["llm"]
            if not st["available"]:
                raise RuntimeError(st["reason"])
            inner = AnthropicClient(ANTHROPIC_MODEL) if st["backend"] == "anthropic" else LocalHFClient(LOCAL_LLM)
            return CachedClient(inner)

        return self._get("llm_client", make)


REGISTRY = Registry()
