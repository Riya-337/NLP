"""Simple English: the same claims as templates.py, in short sentences and everyday words.

Same contract as the other templates: the structure of the claim is fixed here, the specifics (amounts, periods,
places) come from the evidence span through `Facts` and are inserted verbatim. Nothing legal is asserted; the
wording stays at "may", "could" and "look for". Target reading level: school grade <= 8 (tested).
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
        says = "The company says it is not to blame" + (f" for {dmg} losses" if dmg else " if you lose something or are hurt") + (", even if the mistake is its own." if neg else ".")
    elif f.has("as_is"):
        says = "The service comes \"as is\". The company does not promise that it works well."
    else:
        says = "The company limits how much it has to pay if something goes wrong."
    if cap:
        says = says.rstrip(".") + f", and the most it will pay is {cap}."
    elif f.has("cap"):
        says = says.rstrip(".") + ", and there is a top limit on what it will pay."
    why = "If you lose data or money because of the service, you may not get it back." if f.has("lost") else "If something goes wrong, you may get little or nothing back."
    look = "Check that the company is still responsible for its own mistakes, and that the limit is not a tiny amount."
    return says, why, look


def unilateral_termination(f: Facts) -> Slots:
    what = "close your account" if f.has("account") and not f.has("any_time") else "stop your use of the service"
    says = f"The company says it can {what}{_when(f)}" + (", and it does not have to tell you first." if f.has("no_notice") else ".")
    why = "You could lose your account, and what is in it, with no warning." if f.has("no_notice", "any_reason", "discretion") else "You could lose your account if the company decides to stop it."
    period = f.period() if f.has("notice") else None
    look = (f"The text talks about {period}. Check what that time is for. Also look for clear reasons and a way to get a refund or ask for a review."
            if period else "Look for a warning period, clear reasons, and a way to ask for a review or a refund.")
    return says, why, look


def unilateral_change(f: Facts) -> Slots:
    obj = (f.quote("terms_obj") or "the terms").lower()
    says = f"The company says it can change {obj}{_when(f)}"
    says += ", without telling you first." if f.has("no_notice") else (", after it gives some notice." if f.has("notice") else ".")
    why = ("The rules can change after you join. If you keep using the service, that may count as saying yes."
           if f.has("continued_use") else "The rules can change after you join, and you may not get to say no.")
    period = f.period() if f.has("notice") else None
    look = (f"The text talks about {period}. " if period else "") + "Look for a warning before changes, a way to cancel after a change, and limits on what can change."
    return says, why, look


def content_removal(f: Facts) -> Slots:
    says = f"The company says it can remove your content{_when(f)}" + (", without telling you." if f.has("no_notice") else ".")
    why = "Things you posted or saved could vanish. The company decides alone." + ("" if f.has("appeal") else " The quoted words do not mention a way to appeal.")
    look = "Look for a warning, a reason, a way to appeal, and a chance to save your content first."
    return says, why, look


def contract_by_using(f: Facts) -> Slots:
    return ("The text says you agree to the terms just by using the service.",
            "You may be bound by the terms without clicking \"I agree\".",
            "Look for a clear \"I agree\" step, time to read the terms first, and a way to say no and stop using the service.")


def choice_of_law(f: Facts) -> Slots:
    place = f.place()
    says = f"The text says the laws of {place} will be used for any dispute." if place else "The text says the laws of one named place will be used for any dispute."
    return says, "The rules of that place may be new to you, or worse for you than the law where you live.", "Check that your local consumer rights are kept, and whether that place is where you live."


def jurisdiction(f: Facts) -> Slots:
    place = f.place()
    says = (f"The text says disputes go to the courts of {place}" if place else "The text says disputes go to the courts of one named place") + (", and only those courts." if f.has("exclusive") else ".")
    return says, "You may have to travel there, or pay lawyers there, to make or defend a claim.", "Look for your right to sue where you live, and for small-claims or online options."


def arbitration(f: Facts) -> Slots:
    says = "The text says disputes will be decided by " + ("binding " if f.has("binding") else "") + "arbitration (a private decision-maker), not in court"
    says += f", under {f.quote('arb_rules')} rules" if f.has("arb_rules") else ""
    says += ", and that you give up group cases." if f.has("class_waiver") else "."
    why = "You may give up the right to go to court or to join a group case. The arbitrator's rules and costs apply instead."
    period = f.period() if f.has("opt_out") else None
    look = (f"The text mentions a way to opt out{f' ({period})' if period else ''}. Check how to use it. Also see who pays the fees."
            if f.has("opt_out") else "Look for a time to opt out, who pays the fees, and whether small-claims court is still open.")
    return says, why, look


def cap_on_liability(f: Facts) -> Slots:
    cap = f.money()
    return ("The contract limits how much a side must pay if it breaks the deal" + (f", to {cap}." if cap else "."),
            "You may get back less than your real loss.",
            "Look for exceptions to the limit (like fraud) and whether it applies to both sides.")


def uncapped_liability(f: Facts) -> Slots:
    return ("The contract says one side's responsibility has no limit" + (f", even for {f.damages()} losses." if f.damages() else "."),
            "That side could owe the full amount of a claim, with no top limit.",
            "Check which side this covers, and whether the other side has a limit.")


def liquidated_damages(f: Facts) -> Slots:
    amt = f.money()
    return ("The contract sets a fixed payment" + (f" of {amt}" if amt else "") + " if a side breaks the deal or ends it early.",
            "A side may have to pay that fixed amount even if the real loss was smaller.",
            "Look for what triggers the payment and whether it applies to both sides.")


def termination_for_convenience(f: Facts) -> Slots:
    p = f.period() if f.has("notice") or f.has("period") else None
    return ("A side can end the contract without giving a reason" + (f", by giving {p} notice." if p else "."),
            "The deal can end early. You may be left with costs, or without a supplier or customer.",
            "Look for the notice time, whether both sides have this right, and what must be paid on exit.")


def change_of_control(f: Facts) -> Slots:
    return ("A sale, merger or change of owner of one side triggers rights under the contract" + (", such as needing consent." if f.has("consent") else "."),
            "A change on one side can let the other side end the deal or block it.",
            "Look for who has the right, the notice needed, and how long it lasts.")


def anti_assignment(f: Facts) -> Slots:
    return ("A side cannot pass the contract to someone else" + (" without consent." if f.has("consent") else " freely."),
            "You may be stuck with the contract, or need approval to sell or reorganise your business.",
            "Look for whether consent can be refused without good reason, and exceptions for group companies or a sale of the business.")


def ip_ownership_assignment(f: Facts) -> Slots:
    return ("Work or ideas created under the contract go to the other side.", "You may not own what you make or pay for.",
            "Look for exceptions for things you owned before, and for a licence back to you.")


def non_compete(f: Facts) -> Slots:
    p = f.period()
    return ("A side may not compete with the other" + (f" for {p}" if p else "") + (", in a set area." if f.has("geography") else "."),
            "You may not be free to work in your field or with others.",
            "Look at how long and how wide the ban is, and whether it ends with the contract.")


def exclusivity(f: Facts) -> Slots:
    return ("A side must deal only with the other side for these goods or services.", "You may be locked in and unable to use other suppliers or customers.",
            "Look for exceptions, minimum duties on the other side, and a way out if they fall short.")


def most_favored_nation(f: Facts) -> Slots:
    return ("One side is promised terms at least as good as anyone else gets.", "It can limit your freedom to give better deals to other customers.",
            "Look at which prices it covers, how it is checked, and the penalty for breaking it.")


def minimum_commitment(f: Facts) -> Slots:
    amt = f.money()
    return ("A side must buy or pay for at least a minimum amount" + (f" ({amt})" if amt else "") + ".", "You owe the minimum even if you need less.",
            "Look at what happens if you buy less, whether you can adjust, and what if the other side cannot deliver.")


def audit_rights(f: Facts) -> Slots:
    p = f.period() if f.has("notice") else None
    return ("A side may check the other's records or sites" + (f", with {p} notice." if p else "."),
            "The other side can look at your books, and what they find may lead to extra payments.",
            "Look at how often checks can happen, the notice given, how private the records stay, and who pays.")


TEMPLATES: dict[str, Callable[[Facts], Slots]] = {
    "Limitation of liability": limitation_of_liability, "Unilateral termination": unilateral_termination, "Unilateral change": unilateral_change,
    "Content removal": content_removal, "Contract by using": contract_by_using, "Choice of law": choice_of_law, "Jurisdiction": jurisdiction,
    "Arbitration": arbitration, "Cap On Liability": cap_on_liability, "Uncapped Liability": uncapped_liability, "Liquidated Damages": liquidated_damages,
    "Termination For Convenience": termination_for_convenience, "Change Of Control": change_of_control, "Anti-Assignment": anti_assignment,
    "Ip Ownership Assignment": ip_ownership_assignment, "Non-Compete": non_compete, "Exclusivity": exclusivity,
    "Most Favored Nation": most_favored_nation, "Minimum Commitment": minimum_commitment, "Audit Rights": audit_rights,
}


def hedged(display: str) -> Slots:
    return (f"Flagged as “{display}”, but these words alone do not clearly show it.", "If it does apply, it could favour the other side.",
            "Read the whole clause around this quote before you rely on the flag.")


def generic(label: str, definition: str) -> Slots:
    return (f"These words match this pattern: {definition}", "It may favour the other side.", "Read the whole clause and look for limits, exceptions and notice rules.")
