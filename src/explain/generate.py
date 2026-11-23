"""Plain-language explanation generator (template + span facts).

Four slots, in order, <= 60 words over slots 1-3:
  1 What it says   2 Why it disadvantages you   3 What to look for   4 Source (verbatim, never paraphrased)

Guardrails by construction: the generator sees ONLY the evidence span (or, in the context
ablation, the unit) and the label definition - not the rest of the document, the gold label or
the model's confidence; quantities and names are inserted verbatim from the span; there is no
free text from which legal advice could leak. Every explanation is then run through the
automatic pre-screens.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field, replace
from typing import Mapping

from src.data.labels import definition_of, display_name
from src.explain import prescreen
from src.explain.facts import Facts
from src.explain.templates import REQUIRES, TEMPLATES, generic, hedged
from src.schema import Prediction

SLOT_ORDER = ("says", "why", "look")


@dataclass
class Explanation:
    label: str
    says: str
    why: str
    look: str
    source: str  # verbatim evidence text (slot 4)
    generator: str  # "template" | "llm"
    context_mode: str  # "span" | "unit"
    report: prescreen.PrescreenReport | None = None
    supported: bool = True  # False = the span lacks the facts the template needs, so it hedged
    i18n: dict = field(default_factory=dict)  # {"simple"|"hi": {says, why, look}} - same claims, other wording; facts inserted verbatim

    @property
    def text(self) -> str:
        return " ".join(p.strip() for p in (self.says, self.why, self.look) if p.strip())

    def to_dict(self) -> dict:
        return {
            "label": self.label, "says": self.says, "why": self.why, "look": self.look,
            "source": self.source, "generator": self.generator, "context_mode": self.context_mode,
            "supported": self.supported, "i18n": self.i18n,
            "words": prescreen.word_count(self.text),
            "checks": self.report.to_dict() if self.report else None,
        }


def _shorten(slots: list[str]) -> list[str]:
    """Enforce the word budget by trimming the least essential material first."""
    def wc() -> int:
        return prescreen.word_count(" ".join(slots))

    if wc() <= prescreen.WORD_BUDGET:
        return slots
    first = re.split(r"(?<=[.])\s+", slots[2])[0]  # 'What to look for' -> its first sentence
    slots[2] = first
    if wc() <= prescreen.WORD_BUDGET:
        return slots
    slots[1] = re.split(r"[,;]| and ", slots[1])[0].rstrip(".") + "."
    if wc() <= prescreen.WORD_BUDGET:
        return slots
    slots[0] = re.split(r"[,;]", slots[0])[0].rstrip(".") + "."
    return slots


def explain_text(label: str, handed_text: str, *, source: str | None = None, context_mode: str = "span", checks: bool = True) -> Explanation:
    """`handed_text` is exactly what the generator is allowed to see (span or unit)."""
    facts = Facts(handed_text)
    tpl = TEMPLATES.get(label)
    need = REQUIRES.get(label)
    supported = True
    if tpl is None:
        says, why, look = generic(label, definition_of(label))
    elif need and not facts.has(*need):
        says, why, look = hedged(display_name(label))  # the span does not show what the template would claim
        supported = False
    else:
        says, why, look = tpl(facts)
    says, why, look = _shorten([says, why, look])
    ex = Explanation(label, says, why, look, source if source is not None else handed_text, "template", context_mode)
    ex.supported = supported
    from src.i18n import all_slots  # lazy: src.i18n imports this package's facts module

    ex.i18n = all_slots(label, handed_text, supported=supported, has_template=tpl is not None)
    if checks:
        # faithfulness pre-screens are always evaluated against what the generator saw
        ex.report = prescreen.run_prescreens(ex.text, handed_text)
    return ex


def evidence_text(pred: Prediction) -> str:
    return " … ".join(" ".join(e.text.split()) for e in pred.evidence) if pred.evidence else " ".join(pred.span.text.split())


def explain_prediction(pred: Prediction, *, mode: str = "span", checks: bool = True) -> tuple[Prediction, Explanation]:
    """Attach a template explanation to a Prediction. mode='unit' is the context ablation:
    the generator sees the whole unit instead of only the evidence span."""
    shown = evidence_text(pred)
    handed = shown if mode == "span" else " ".join(pred.span.text.split())
    ex = explain_text(pred.label, handed, source=shown, context_mode=mode, checks=checks)
    if mode == "unit" and checks:
        # in the ablation, ALSO measure how much of the explanation is supported by what is displayed
        ex.report.details["vs_displayed"] = prescreen.run_prescreens(ex.text, shown, check_level=False).to_dict()
    extras: Mapping = {**pred.extras, "explanation": ex.to_dict()}
    return replace(pred, explanation=ex.text, extras=extras), ex
