"""Simple English: the same claims as templates.py, in a casual, everyday voice.

How it differs from the English version (measured and tested in tests/test_i18n.py):
  * short sentences, everyday words, "you" and "the company" instead of "the provider" and abstract nouns;
  * the last slot asks questions ("Do they warn you first?") instead of listing things to "look for";
  * no legal-sounding words: "bound" -> "tied", "recover" -> "get back", "arbitration" is explained at once.

Same contract as the other templates: the structure of the claim is fixed here, the specifics (amounts, periods, places) come
from the evidence span through `Facts` and are inserted verbatim. Nothing legal is asserted; the wording stays at "may" and "could".
Target reading level: school grade <= 5 on average (tested).
"""
from __future__ import annotations

from typing import Callable

from src.explain.facts import Facts

Slots = tuple[str, str, str]


def _when(f: Facts) -> str:
    out = " at any time" if f.has("any_time") else ""
    if f.has("any_reason"):
        out += ", for any reason or no reason"
    elif f.has("discretion"):
        out += ", whenever it wants"
    return out


def limitation_of_liability(f: Facts) -> Slots:
    dmg, cap, neg = f.damages(), f.money() if f.has("cap") else None, f.has("negligence")
    if f.has("not_liable"):
        says = "The company says it is not to blame" + (f" for {dmg} losses" if dmg else " if you lose something or get hurt") + (", even when the mistake is its own." if neg else ".")
    elif f.has("as_is"):
        says = "The service comes \"as is\". The company does not promise that it works."
    else:
        says = "The company limits how much it has to pay you if something goes wrong."
    if cap:
        says = says.rstrip(".") + f", and the most it will pay is {cap}."
    elif f.has("cap"):
        says = says.rstrip(".") + ", and there is a top limit on what it will pay."
    why = "If you lose data or money because of the service, you may not get it back." if f.has("lost") else "If something goes wrong, you may get little or nothing back."
    look = "Ask: can they still be blamed for their own mistakes? Is the limit more than a tiny amount?"
    return says, why, look


def unilateral_termination(f: Facts) -> Slots:
    what = "close your account" if f.has("account") and not f.has("any_time") else "stop you using the service"
    says = f"The company says it can {what}{_when(f)}" + (", and it does not have to warn you first." if f.has("no_notice") else ".")
    why = "You could lose your account, and everything in it, with no warning." if f.has("no_notice", "any_reason", "discretion") else "You could lose your account if the company decides to stop it."
    period = f.period() if f.has("notice") else None
    look = (f"The text mentions {period}. Ask what that time is for. Also ask: do they give a reason? Can you appeal or get a refund?"
            if period else "Ask: do they warn you first? Do they give a reason? Can you appeal or get a refund?")
    return says, why, look


def unilateral_change(f: Facts) -> Slots:
    obj = (f.quote("terms_obj") or "the terms").lower()
    says = f"The company says it can change {obj}{_when(f)}"
    says += ", without telling you." if f.has("no_notice") else (", after giving some notice." if f.has("notice") else ".")
    why = ("The rules can change after you join. If you keep using the service, that may count as saying yes."
           if f.has("continued_use") else "The rules can change after you join, and you may not get a say.")
    period = f.period() if f.has("notice") else None
    look = (f"The text mentions {period}. " if period else "") + "Ask: do they warn you before a change? Can you cancel if you do not like it? Is there a limit on what can change?"
    return says, why, look


def content_removal(f: Facts) -> Slots:
    says = f"The company says it can remove your content{_when(f)}" + (", without telling you." if f.has("no_notice") else ".")
    why = "Things you posted or saved could disappear. The company decides alone." + ("" if f.has("appeal") else " The text does not mention a way to appeal.")
    look = "Ask: do they warn you? Do they give a reason? Can you appeal, or save your content first?"
    return says, why, look


def contract_by_using(f: Facts) -> Slots:
    return ("The text says that using the service counts as saying yes to the terms.",
            "You may be tied to the terms without ever clicking \"I agree\".",
            "Ask: is there a clear \"I agree\" step? Can you read the terms first? Can you say no and leave?")


def choice_of_law(f: Facts) -> Slots:
    place = f.place()
    says = f"The text says the laws of {place} will decide any dispute." if place else "The text says the laws of one named place will decide any dispute."
    return says, "That place's rules may be new to you, or worse for you than the law where you live.", "Ask: do your local consumer rights still count? Is that place where you live?"


def jurisdiction(f: Facts) -> Slots:
    place = f.place()
    says = (f"The text says disputes go to the courts of {place}" if place else "The text says disputes go to the courts of one named place") + (", and only those courts." if f.has("exclusive") else ".")
    return says, "You may have to travel there, or pay a lawyer there, to bring or fight a case.", "Ask: can you sue where you live? Are there small-claims or online options?"


def arbitration(f: Facts) -> Slots:
    says = "The text says disputes are decided by " + ("binding " if f.has("binding") else "") + "arbitration (a private decision-maker), not by a court"
    says += f", under {f.quote('arb_rules')} rules" if f.has("arb_rules") else ""
    says += ", and that you give up group cases." if f.has("class_waiver") else "."
    why = "You may give up the right to go to court or to join a group case. The arbitrator's rules and costs apply instead."
    period = f.period() if f.has("opt_out") else None
    look = (f"The text mentions a way to opt out{f' ({period})' if period else ''}. Ask how to use it. Also ask who pays the fees."
            if f.has("opt_out") else "Ask: can you opt out? Who pays the fees? Can you still use small-claims court?")
    return says, why, look


def cap_on_liability(f: Facts) -> Slots:
    cap = f.money()
    return ("The contract puts a top limit on what one side must pay if it breaks the deal" + (f": {cap}." if cap else "."),
            "You may get back less than you really lost.",
            "Ask: are there exceptions to the limit, like fraud? Does it apply to both sides?")


def uncapped_liability(f: Facts) -> Slots:
    return ("The contract says one side's responsibility has no top limit" + (f", even for {f.damages()} losses." if f.damages() else "."),
            "That side could owe the full amount of a claim, however big.",
            "Ask: which side does this cover? Does the other side have a limit too?")


def liquidated_damages(f: Facts) -> Slots:
    amt = f.money()
    return ("The contract sets a fixed payment" + (f" of {amt}" if amt else "") + " if a side breaks the deal or ends it early.",
            "A side may have to pay that exact amount, even if the real loss was smaller.",
            "Ask: what makes the payment due? Does it apply to both sides?")


def termination_for_convenience(f: Facts) -> Slots:
    p = f.period() if f.has("notice") or f.has("period") else None
    return ("One side can quit the contract without giving a reason" + (f", if it gives {p} notice." if p else "."),
            "The deal can end early. You could be left with costs, or with no supplier or customer.",
            "Ask: how much notice? Can both sides quit? What must be paid when it ends?")


def change_of_control(f: Facts) -> Slots:
    return ("If one side is sold, merged or changes owner, the other side gets special rights" + (", such as needing to say yes first." if f.has("consent") else "."),
            "A change on one side can let the other side end the deal or block it.",
            "Ask: who gets the right? How much notice is needed? How long does it last?")


def anti_assignment(f: Facts) -> Slots:
    return ("A side cannot hand this contract to someone else" + (" without the other side's yes." if f.has("consent") else " easily."),
            "You could be stuck with the contract, or need approval to sell or reorganise your business.",
            "Ask: can they refuse for no good reason? Are group companies or a sale of the business allowed?")


def ip_ownership_assignment(f: Facts) -> Slots:
    return ("Work or ideas made under the contract go to the other side.", "You may not own what you make or pay for.",
            "Ask: does it leave out things you owned before? Do you get a licence back?")


def non_compete(f: Facts) -> Slots:
    p = f.period()
    return ("A side may not compete with the other" + (f" for {p}" if p else "") + (", in a set area." if f.has("geography") else "."),
            "You may not be free to work in your field or with others.",
            "Ask: for how long, and how wide? Does it end when the contract ends?")


def exclusivity(f: Facts) -> Slots:
    return ("A side must deal only with the other side for these goods or services.", "You may be locked in and unable to use other suppliers or customers.",
            "Ask: are there exceptions? What must the other side do? Can you leave if they fall short?")


def most_favored_nation(f: Facts) -> Slots:
    return ("One side is promised terms at least as good as anyone else gets.", "It can stop you giving better deals to other customers.",
            "Ask: which prices does it cover? How is it checked? What is the penalty if you break it?")


def minimum_commitment(f: Facts) -> Slots:
    amt = f.money()
    return ("A side must buy or pay for at least a minimum amount" + (f" ({amt})" if amt else "") + ".", "You owe the minimum even if you need less.",
            "Ask: what if you buy less? Can you adjust it? What if the other side cannot deliver?")


def audit_rights(f: Facts) -> Slots:
    p = f.period() if f.has("notice") else None
    return ("A side may check the other side's records or sites" + (f", after {p} notice." if p else "."),
            "The other side can look at your books, and what they find may mean you pay more.",
            "Ask: how often can they check? How much notice? Do the records stay private? Who pays?")


TEMPLATES: dict[str, Callable[[Facts], Slots]] = {
    "Limitation of liability": limitation_of_liability, "Unilateral termination": unilateral_termination, "Unilateral change": unilateral_change,
    "Content removal": content_removal, "Contract by using": contract_by_using, "Choice of law": choice_of_law, "Jurisdiction": jurisdiction,
    "Arbitration": arbitration, "Cap On Liability": cap_on_liability, "Uncapped Liability": uncapped_liability, "Liquidated Damages": liquidated_damages,
    "Termination For Convenience": termination_for_convenience, "Change Of Control": change_of_control, "Anti-Assignment": anti_assignment,
    "Ip Ownership Assignment": ip_ownership_assignment, "Non-Compete": non_compete, "Exclusivity": exclusivity,
    "Most Favored Nation": most_favored_nation, "Minimum Commitment": minimum_commitment, "Audit Rights": audit_rights,
}


def hedged(display: str) -> Slots:
    return (f"The app marked this as “{display}”, but these words alone do not clearly show it.", "If it does apply, it could favour the other side.",
            "Read the whole clause around this quote before you trust the mark.")


def generic(label: str, definition: str) -> Slots:
    return (f"These words match this pattern: {definition}", "It may favour the other side.", "Read the whole clause. Ask about limits, exceptions and notice.")
