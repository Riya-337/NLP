"""Per-label claim templates.

A template fixes the *structure* of slots 1-3 (what it says / why it disadvantages you / what to
look for); `Facts` supplies the specifics from the evidence span. So we control what can be
claimed, and the span controls the details. Quantities and names are only ever inserted
verbatim from the span, which makes the numeral/entity checks pass by construction.

Wording is plain on purpose (target Flesch-Kincaid grade <= 10) and never states legality or
enforceability - "may", "could" and "look for" instead of "is illegal" or "you should".
"""
from __future__ import annotations

from typing import Callable

from src.explain.facts import Facts

Slots = tuple[str, str, str]


def _j(*parts: str | None) -> str:
    return " ".join(p.strip() for p in parts if p and p.strip())


# ---------------------------------------------------------------------------------------------
# Unfair-ToS (consumer terms) - the reader is "you", the other side is "the provider"
# ---------------------------------------------------------------------------------------------
def limitation_of_liability(f: Facts) -> Slots:
    dmg, cap, neg = f.damages(), f.money() if f.has("cap") else None, f.has("negligence")
    if f.has("not_liable"):
        says = "The provider says it is not responsible"
        says += f" for {dmg} damages" if dmg else " for losses or harm"
        says += ", even if it is at fault." if neg else "."
    elif f.has("as_is"):
        says = "The service is offered as it is, with no promise that it works or is free of defects."
    else:
        says = "The provider limits what it has to pay if something goes wrong."
    if cap:
        says = says.rstrip(".") + f", and caps what it owes at {cap}."
    elif f.has("cap"):
        says = says.rstrip(".") + ", and puts a ceiling on what it owes."
    why = "If you are harmed, you may not be able to recover your loss, or only a small part of it."
    if f.has("lost"):
        why = "If you lose data or money because of the service, you may not be able to claim it back."
    look = "Look for exceptions for the provider's own negligence or misconduct, and for a cap that is not just a token amount."
    return says, why, look


def unilateral_termination(f: Facts) -> Slots:
    what = "close your account" if f.has("account") and not f.has("any_time") else "suspend or end your access"
    says = f"The provider says it can {what}"
    if f.has("any_time"):
        says += " at any time"
    if f.has("any_reason"):
        says += ", for any reason or none"
    elif f.has("discretion"):
        says += ", at its own discretion"
    says += ", without telling you first." if f.has("no_notice") else "."
    period = f.period() if f.has("notice") else None
    why = "You could lose access to the service, and anything tied to it, with little or no warning." if f.has("no_notice", "any_reason", "discretion") else "You could lose access to the service if the provider decides to end it."
    if period:
        look = f"The text mentions {period}; check what that period covers. Also look for stated reasons and a refund or appeal."
    else:
        look = "Look for a notice period, a list of specific reasons, and a way to appeal or get a refund."
    return says, why, look


def unilateral_change(f: Facts) -> Slots:
    obj = f.quote("terms_obj") or "the terms"
    says = f"The provider says it can change {obj.lower()}"
    if f.has("any_time"):
        says += " at any time"
    if f.has("discretion"):
        says += ", at its own discretion"
    if f.has("no_notice"):
        says += ", without telling you first."
    elif f.has("notice"):
        says += ", with some form of notice."
    else:
        says += "."
    if f.has("continued_use"):
        why = "The rules can shift after you sign up, and carrying on using the service may count as accepting them."
    else:
        why = "The rules you agreed to can shift after you sign up, and you may have no chance to object."
    period = f.period() if f.has("notice") else None
    look = (f"The text mentions {period}; check what it covers. " if period else "") + "Look for advance notice, a right to cancel after a change, and limits on what can change."
    return says, why, look.strip()


def content_removal(f: Facts) -> Slots:
    verb = (f.quote("remove") or "remove").lower()
    obj = (f.quote("content_obj") or "your content").lower()
    obj = obj if obj.startswith("your") else f"your {obj}"
    says = f"The provider says it can {verb} {obj}"
    if f.has("any_time"):
        says += " at any time"
    if f.has("any_reason"):
        says += ", for any reason or none"
    elif f.has("discretion"):
        says += ", at its own discretion"
    says += ", without notice." if f.has("no_notice") else "."
    why = "Things you posted or stored could disappear, and the provider decides alone."
    if not f.has("appeal"):
        why += " The quoted wording does not mention an appeal."
    look = "Look for a warning before removal, a stated reason, a way to appeal, and a chance to download your content."
    return says, why, look


def contract_by_using(f: Facts) -> Slots:
    act = (f.quote("by_using") or "by using the service").lower()
    says = f"The text says you agree to the terms {act}." if not act.startswith("if") else f"The text says you are bound by the terms depending on whether you {act[3:]}."
    why = "You can be bound by the terms without a separate step such as clicking \"I agree\"."
    look = "Look for a clear \"I agree\" step, a chance to read the terms first, and a way to refuse and stop using the service."
    return says, why, look


def choice_of_law(f: Facts) -> Slots:
    place = f.place()
    says = f"The text says the contract is governed by the laws of {place}." if place else "The text says the contract is governed by the law of a named place."
    why = "Any dispute is judged under that place's rules, which may be unfamiliar or less favourable than the law where you live."
    look = "Look for wording that keeps your local consumer rights, and check whether the chosen place is where you live."
    return says, why, look


def jurisdiction(f: Facts) -> Slots:
    place = f.place()
    says = f"The text says disputes must go to the courts of {place}" if place else "The text says disputes must go to the courts of a named place"
    says += ", and only those courts." if f.has("exclusive") else "."
    why = "You may have to travel to that place, or hire lawyers there, to bring or defend a claim."
    look = "Look for the right to sue where you live, and for small-claims or online options."
    return says, why, look


def arbitration(f: Facts) -> Slots:
    says = "The text says disputes must be settled by " + ("binding " if f.has("binding") else "") + "arbitration"
    says += ", under " + f.quote("arb_rules") + " rules" if f.has("arb_rules") else ""
    says += ", and that you give up class actions." if f.has("class_waiver") else "."
    why = "You may give up the right to go to court or to join a group case, and the arbitrator's rules and costs apply instead."
    period = f.period() if f.has("opt_out") else None
    if f.has("opt_out"):
        look = f"The text mentions an opt-out{f' ({period})' if period else ''}; check how to use it. Also look for who pays the fees."
    else:
        look = "Look for an opt-out window, who pays the fees, and whether small-claims court is still open."
    return says, why, look


# ---------------------------------------------------------------------------------------------
# CUAD (commercial contracts) - neutral: the reader is "a party"
# ---------------------------------------------------------------------------------------------
def cap_on_liability(f: Facts) -> Slots:
    cap = f.money()
    says = "The contract limits how much a party must pay if it breaches" + (f", to {cap}." if cap else ".")
    why = "The amount you can recover may be limited, even if your real loss is bigger."
    look = "Look for exceptions to the cap (such as fraud or confidentiality breaches) and whether it applies to both sides equally."
    return says, why, look


def uncapped_liability(f: Facts) -> Slots:
    says = "The contract says a party's liability has no cap" + (f", including {f.damages()} damages." if f.damages() else ".")
    why = "The responsible party could owe the full amount of a claim, with no ceiling."
    look = "Check which party this applies to, and whether the other side is capped."
    return says, why, look


def liquidated_damages(f: Facts) -> Slots:
    amt = f.money()
    says = "The contract sets a fixed payment" + (f" of {amt}" if amt else "") + " if a party breaches or ends the deal early."
    why = "A party may owe that set amount even if the actual loss was smaller."
    look = "Look for what triggers the payment and whether it applies to both sides."
    return says, why, look


def termination_for_convenience(f: Facts) -> Slots:
    p = f.period() if f.has("notice") or f.has("period") else None
    says = "A party may end the contract without needing a reason" + (f", by giving {p} notice." if p else ".")
    why = "The deal can end early, which may leave you with sunk costs or without a supplier or customer."
    look = "Look for the notice period, whether both sides have this right, and any payments due on exit."
    return says, why, look


def change_of_control(f: Facts) -> Slots:
    says = "A merger, sale or change of ownership of a party triggers rights under the contract" + (", such as needing consent." if f.has("consent") else ".")
    why = "A change on one side can let the other end the deal or block it."
    look = "Look for who holds the right, the notice needed, and how long it lasts."
    return says, why, look


def anti_assignment(f: Facts) -> Slots:
    says = "A party cannot hand the contract to someone else" + (" without consent." if f.has("consent") else " freely.")
    why = "You may be stuck with the contract, or need approval to sell or reorganise your business."
    look = "Look for whether consent can be unreasonably withheld, and exceptions for affiliates or a sale of the business."
    return says, why, look


def ip_ownership_assignment(f: Facts) -> Slots:
    says = "Work or intellectual property created under the contract is handed to the other party."
    why = "You may not own what you create or pay for."
    look = "Look for carve-outs for pre-existing IP and for a licence back to you."
    return says, why, look


def non_compete(f: Facts) -> Slots:
    p = f.period()
    says = "A party may not compete with the other" + (f" for {p}" if p else "") + ("." if not f.has("geography") else ", in a defined area.")
    why = "Your ability to work in your field or with others may be limited."
    look = "Look for how long and how wide the restriction is, and whether it ends with the contract."
    return says, why, look


def exclusivity(f: Facts) -> Slots:
    says = "A party must deal only with the other party for the goods or services covered."
    why = "You may be locked in and unable to use other suppliers or customers."
    look = "Look for exceptions, minimum duties on the other side, and a way out if they underdeliver."
    return says, why, look


def most_favored_nation(f: Facts) -> Slots:
    says = "One party is promised terms at least as good as anyone else gets."
    why = "It can limit your freedom to give better deals to other customers."
    look = "Look for which prices it covers, how it is checked, and the penalty if it is breached."
    return says, why, look


def minimum_commitment(f: Facts) -> Slots:
    amt = f.money()
    says = "A party must buy or pay for at least a minimum amount" + (f" ({amt})" if amt else "") + "."
    why = "You owe the minimum even if you need less."
    look = "Look for shortfall remedies, adjustment rights, and what happens if the other side cannot deliver."
    return says, why, look


def audit_rights(f: Facts) -> Slots:
    p = f.period() if f.has("notice") else None
    says = "A party may inspect or audit the other's records or sites" + (f", with {p} notice." if p else ".")
    why = "The other side can look into your books, and findings may lead to extra payments."
    look = "Look for how often audits can happen, the notice given, confidentiality, and who pays."
    return says, why, look


TEMPLATES: dict[str, Callable[[Facts], Slots]] = {
    "Limitation of liability": limitation_of_liability,
    "Unilateral termination": unilateral_termination,
    "Unilateral change": unilateral_change,
    "Content removal": content_removal,
    "Contract by using": contract_by_using,
    "Choice of law": choice_of_law,
    "Jurisdiction": jurisdiction,
    "Arbitration": arbitration,
    "Cap On Liability": cap_on_liability,
    "Uncapped Liability": uncapped_liability,
    "Liquidated Damages": liquidated_damages,
    "Termination For Convenience": termination_for_convenience,
    "Change Of Control": change_of_control,
    "Anti-Assignment": anti_assignment,
    "Ip Ownership Assignment": ip_ownership_assignment,
    "Non-Compete": non_compete,
    "Exclusivity": exclusivity,
    "Most Favored Nation": most_favored_nation,
    "Minimum Commitment": minimum_commitment,
    "Audit Rights": audit_rights,
}


# A template only asserts its specific claim when at least one of these facts is actually present in
# the span it was handed. Otherwise it hedges: a flag on a false positive should not come with a
# confident, fluent, unsupported explanation (the exact failure the human study measures).
REQUIRES: dict[str, tuple[str, ...]] = {
    "Limitation of liability": ("not_liable", "as_is", "cap", "damage_types", "lost"),
    "Unilateral termination": ("terminate",),
    "Unilateral change": ("change",),
    "Content removal": ("remove",),
    "Contract by using": ("by_using", "continued_use", "agree_bound"),
    "Choice of law": ("governing",),
    "Jurisdiction": ("courts",),
    "Arbitration": ("arbitration",),
    "Cap On Liability": ("cap", "not_liable"),
    "Uncapped Liability": ("uncapped",),
    "Liquidated Damages": ("liq_damages",),
    "Termination For Convenience": ("terminate", "convenience"),
    "Change Of Control": ("change_control",),
    "Anti-Assignment": ("assign",),
    "Ip Ownership Assignment": ("ip_assign",),
    "Non-Compete": ("noncompete",),
    "Exclusivity": ("exclusive_dealing",),
    "Most Favored Nation": ("mfn",),
    "Minimum Commitment": ("minimum",),
    "Audit Rights": ("audit",),
}


def hedged(display: str) -> Slots:
    return (
        f"Flagged as “{display}”, but the quoted words alone do not clearly show it.",
        "If it does apply, it could shift risk or control towards the other side.",
        "Read the full clause around this quote before relying on the flag.",
    )


def generic(label: str, definition: str) -> Slots:
    return (
        f"This wording matches the pattern: {definition}",
        "It may shift risk or control towards the other side.",
        "Read the full clause and look for limits, exceptions and notice requirements.",
    )
