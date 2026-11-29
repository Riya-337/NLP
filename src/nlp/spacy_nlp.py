"""The one shared spaCy pipeline (en_core_web_sm: tagger, parser, lemmatizer, entities).

Loaded lazily and only once; the entity pre-screen of the explanations and the plain-English converter both use it, so
the model is in memory a single time (about 40 MB). If the model is not installed everything that uses it falls back
to rules and says so.
"""
from __future__ import annotations

import sys
import threading

_NLP = None
_STATE = "unloaded"  # "spacy" | "heuristic"
_LOCK = threading.Lock()


def _import_spacy():
    """Import spaCy WITHOUT PyTorch. spaCy's thinc library imports torch whenever it is installed, which costs about 360 MB of RAM
    (measured) although the small English model never uses it. torch is hidden for the length of the import (a None entry in
    sys.modules makes `import torch` fail, which thinc treats as "not installed"), then the entry is removed again so Legal-BERT
    can import the real torch later, if it is ever asked for."""
    hidden = "torch" not in sys.modules
    if hidden:
        sys.modules["torch"] = None  # type: ignore[assignment]
    try:
        import spacy

        return spacy
    finally:
        if hidden and sys.modules.get("torch", 0) is None:
            del sys.modules["torch"]


def preload() -> None:
    """Import spaCy now, once, at server start-up while nothing else is importing (so hiding torch cannot race with another import).
    The model itself is still loaded only when the first request needs it."""
    try:
        _import_spacy()
    except Exception:  # noqa: BLE001 - spaCy missing: everything that needs it falls back to rules
        pass


def get_nlp():
    global _NLP, _STATE
    if _STATE == "unloaded":
        with _LOCK:
            if _STATE == "unloaded":
                try:
                    spacy = _import_spacy()
                    _NLP = spacy.load("en_core_web_sm")
                    _STATE = "spacy"
                except Exception:  # noqa: BLE001 - missing package or model: keep working with rules
                    _NLP, _STATE = None, "heuristic"
    return _NLP


def backend() -> str:
    get_nlp()
    return _STATE
