"""Label taxonomy.

Native labels drive the headline metrics. The six risk families are a *secondary view* only -
we never train on collapsed labels (signal loss, no comparability to published numbers).
"""
from __future__ import annotations

# ---------------------------------------------------------------------------------------------
# Risk families (the shared taxonomy both datasets are mapped into)
# ---------------------------------------------------------------------------------------------
FAMILIES: dict[str, dict[str, str]] = {
    "liability_shifting": {
        "name": "Liability shifting",
        "blurb": "Moves the cost of harm, defects or breach onto you.",
    },
    "exit_restriction": {
        "name": "Exit restriction",
        "blurb": "Lets the other side end the deal on its terms, or limits how you can leave.",
    },
    "unilateral_power": {
        "name": "Unilateral power",
        "blurb": "Lets the other side change the rules, remove your content, or bind you by default.",
    },
    "dispute_capture": {
        "name": "Dispute capture",
        "blurb": "Decides where, under which law and by whom disputes are settled.",
    },
    "rights_transfer": {
        "name": "Rights transfer",
        "blurb": "Moves or restricts your rights: IP, licences, competition, exclusivity.",
    },
    "obligation_expansion": {
        "name": "Obligation expansion",
        "blurb": "Adds commitments that grow your duties: minimums, audits, price protections.",
    },
}

# ---------------------------------------------------------------------------------------------
# Unfair-ToS (LexGLUE) - index order is the dataset's class_label order
# ---------------------------------------------------------------------------------------------
UTOS_LABELS: list[str] = [
    "Limitation of liability",
    "Unilateral termination",
    "Unilateral change",
    "Content removal",
    "Contract by using",
    "Choice of law",
    "Jurisdiction",
    "Arbitration",
]

UTOS_FAMILY: dict[str, str] = {
    "Limitation of liability": "liability_shifting",
    "Unilateral termination": "exit_restriction",
    "Unilateral change": "unilateral_power",
    "Content removal": "unilateral_power",
    "Contract by using": "unilateral_power",
    "Choice of law": "dispute_capture",
    "Jurisdiction": "dispute_capture",
    "Arbitration": "dispute_capture",
}

# One-sentence definitions (after Lippi et al. 2019, CLAUDETTE guidelines). Used verbatim in the
# C1 prompt and as the only "label knowledge" the explanation generator may see.
UTOS_DEFS: dict[str, str] = {
    "Limitation of liability": (
        "The provider excludes or limits its liability for damages, losses or harm, including for "
        "its own negligence or for harm arising from using the service."
    ),
    "Unilateral termination": (
        "The provider may suspend or terminate the service or the user's account at its discretion, "
        "for any or vaguely defined reasons, often without notice."
    ),
    "Unilateral change": (
        "The provider may change the terms or the service at its discretion, often without "
        "notifying the user or obtaining consent."
    ),
    "Content removal": (
        "The provider may delete, remove or modify the user's content at its discretion, often "
        "without notice or a stated reason."
    ),
    "Contract by using": (
        "The user is bound by the terms merely by using or accessing the service, without any "
        "explicit act of consent."
    ),
    "Choice of law": (
        "The contract is governed by the law of a named place (usually the provider's), rather than "
        "the law where the user lives."
    ),
    "Jurisdiction": (
        "Disputes must be brought in the courts of a named place (usually the provider's), rather "
        "than where the user lives."
    ),
    "Arbitration": (
        "Disputes must be settled by arbitration instead of in court, often binding and with a "
        "waiver of class actions."
    ),
}

# ---------------------------------------------------------------------------------------------
# CUAD v1 (41 categories)
# ---------------------------------------------------------------------------------------------
CUAD_CATEGORIES: list[str] = [
    "Document Name", "Parties", "Agreement Date", "Effective Date", "Expiration Date",
    "Renewal Term", "Notice Period To Terminate Renewal", "Governing Law", "Most Favored Nation",
    "Non-Compete", "Exclusivity", "No-Solicit Of Customers", "Competitive Restriction Exception",
    "No-Solicit Of Employees", "Non-Disparagement", "Termination For Convenience",
    "Rofr/Rofo/Rofn", "Change Of Control", "Anti-Assignment", "Revenue/Profit Sharing",
    "Price Restrictions", "Minimum Commitment", "Volume Restriction", "Ip Ownership Assignment",
    "Joint Ip Ownership", "License Grant", "Non-Transferable License", "Affiliate License-Licensor",
    "Affiliate License-Licensee", "Unlimited/All-You-Can-Eat-License",
    "Irrevocable Or Perpetual License", "Source Code Escrow", "Post-Termination Services",
    "Audit Rights", "Uncapped Liability", "Cap On Liability", "Liquidated Damages",
    "Warranty Duration", "Insurance", "Covenant Not To Sue", "Third Party Beneficiary",
]

# The 8 "General Information" categories extract entities / dates / jurisdictions, not risk
# clauses (plan, trap 5). They are dropped from the risk task, not silently - see tests.
CUAD_EXTRACTION: list[str] = [
    "Document Name", "Parties", "Agreement Date", "Effective Date", "Expiration Date",
    "Renewal Term", "Notice Period To Terminate Renewal", "Governing Law",
]

CUAD_CLAUSE_CATEGORIES: list[str] = [c for c in CUAD_CATEGORIES if c not in CUAD_EXTRACTION]  # 33

# The cut-line fallback the plan sanctions: 12 risk-relevant categories (QA models, LLM).
CUAD_RISK_SUBSET: list[str] = [
    "Cap On Liability", "Uncapped Liability", "Liquidated Damages",
    "Termination For Convenience", "Change Of Control", "Anti-Assignment",
    "Ip Ownership Assignment", "Non-Compete", "Exclusivity",
    "Most Favored Nation", "Minimum Commitment", "Audit Rights",
]

CUAD_FAMILY: dict[str, str] = {
    # liability shifting
    "Cap On Liability": "liability_shifting", "Uncapped Liability": "liability_shifting",
    "Liquidated Damages": "liability_shifting", "Warranty Duration": "liability_shifting",
    "Insurance": "liability_shifting", "Covenant Not To Sue": "liability_shifting",
    # exit restriction
    "Termination For Convenience": "exit_restriction", "Change Of Control": "exit_restriction",
    "Anti-Assignment": "exit_restriction", "Post-Termination Services": "exit_restriction",
    "Rofr/Rofo/Rofn": "exit_restriction",
    # rights transfer
    "Ip Ownership Assignment": "rights_transfer", "Joint Ip Ownership": "rights_transfer",
    "License Grant": "rights_transfer", "Non-Transferable License": "rights_transfer",
    "Affiliate License-Licensor": "rights_transfer", "Affiliate License-Licensee": "rights_transfer",
    "Unlimited/All-You-Can-Eat-License": "rights_transfer",
    "Irrevocable Or Perpetual License": "rights_transfer", "Source Code Escrow": "rights_transfer",
    "Non-Compete": "rights_transfer", "Exclusivity": "rights_transfer",
    "No-Solicit Of Customers": "rights_transfer", "No-Solicit Of Employees": "rights_transfer",
    "Non-Disparagement": "rights_transfer", "Competitive Restriction Exception": "rights_transfer",
    # obligation expansion
    "Most Favored Nation": "obligation_expansion", "Minimum Commitment": "obligation_expansion",
    "Audit Rights": "obligation_expansion", "Volume Restriction": "obligation_expansion",
    "Price Restrictions": "obligation_expansion", "Revenue/Profit Sharing": "obligation_expansion",
    "Third Party Beneficiary": "obligation_expansion",
}

CUAD_SHORT_DEFS: dict[str, str] = {
    "Cap On Liability": "A cap on how much a party must pay for breach, or a time limit for claims.",
    "Uncapped Liability": "A party's liability for breach (or for particular harms) has no cap.",
    "Liquidated Damages": "A fixed sum payable for breach or on termination, agreed in advance.",
    "Termination For Convenience": "A party can end the contract without cause by giving notice.",
    "Change Of Control": "A merger or sale of a party triggers termination rights, consent or notice.",
    "Anti-Assignment": "Assigning the contract to a third party needs consent or notice.",
    "Ip Ownership Assignment": "IP created by one party becomes the other party's property.",
    "Non-Compete": "A party may not compete with the counterparty or work in certain areas.",
    "Exclusivity": "A party must deal only with the counterparty (exclusive dealing or requirements).",
    "Most Favored Nation": "The counterparty gets terms at least as good as any third party's.",
    "Minimum Commitment": "A minimum order size or minimum amount a party must buy.",
    "Audit Rights": "A party may audit the other's books, records or sites for compliance.",
    "Warranty Duration": "How long a warranty against defects lasts.",
    "Insurance": "A party must carry insurance for the counterparty's benefit.",
    "Covenant Not To Sue": "A party may not challenge the counterparty's IP or bring certain claims.",
    "Post-Termination Services": "Duties that continue after the contract ends.",
    "Rofr/Rofo/Rofn": "A right of first refusal, offer or negotiation over a sale or licence.",
    "License Grant": "One party licenses something to the other.",
    "Non-Transferable License": "A licence that cannot be passed to third parties.",
    "Irrevocable Or Perpetual License": "A licence that cannot be revoked or lasts forever.",
    "Third Party Beneficiary": "Someone who is not a party can enforce parts of the contract.",
    "Price Restrictions": "Limits on raising or lowering prices.",
    "Volume Restriction": "Fees or consent needed once usage passes a threshold.",
    "Revenue/Profit Sharing": "A party must share revenue or profit with the counterparty.",
    "No-Solicit Of Customers": "A party may not solicit the counterparty's customers.",
    "No-Solicit Of Employees": "A party may not solicit or hire the counterparty's staff.",
    "Non-Disparagement": "A party may not disparage the counterparty.",
    "Competitive Restriction Exception": "Exceptions or carve-outs to non-compete, exclusivity or no-solicit limits.",
    "Joint Ip Ownership": "Intellectual property is jointly or shared owned by the parties.",
    "Affiliate License-Licensor": "A licence that also covers IP of the licensor's affiliates.",
    "Affiliate License-Licensee": "A licence that also extends to the licensee's affiliates.",
    "Unlimited/All-You-Can-Eat-License": "An enterprise-wide or unlimited-usage licence.",
    "Source Code Escrow": "Source code must be deposited with a third party and released on certain events.",
}

_DISPLAY_OVERRIDES = {
    "Ip Ownership Assignment": "IP ownership assignment",
    "Joint Ip Ownership": "Joint IP ownership",
    "Rofr/Rofo/Rofn": "ROFR / ROFO / ROFN",
    "Cap On Liability": "Cap on liability",
    "Non-Compete": "Non-compete",
    "Anti-Assignment": "Anti-assignment",
    "Most Favored Nation": "Most-favoured-nation",
    "Unlimited/All-You-Can-Eat-License": "Unlimited / enterprise licence",
    "Revenue/Profit Sharing": "Revenue / profit sharing",
}


def display_name(label: str) -> str:
    """Human-friendly label (CUAD ships 'Ip Ownership Assignment', 'Rofr/Rofo/Rofn' ...)."""
    if label in _DISPLAY_OVERRIDES:
        return _DISPLAY_OVERRIDES[label]
    if label in UTOS_LABELS:
        return label
    return label[0] + label[1:].lower()  # "Termination For Convenience" -> "Termination for convenience"


# ---------------------------------------------------------------------------------------------
# Lookups
# ---------------------------------------------------------------------------------------------
def family_of(label: str) -> str | None:
    return UTOS_FAMILY.get(label) or CUAD_FAMILY.get(label)


def family_name(fid: str) -> str:
    return FAMILIES[fid]["name"]


def definition_of(label: str) -> str:
    return UTOS_DEFS.get(label) or CUAD_SHORT_DEFS.get(label) or label


def clean_question(q: str) -> str:
    """CUAD question strings contain U+FFFD where a non-breaking space / curly quote was lost."""
    return " ".join(q.replace("�", " ").split())


def cuad_category_from_id(qa_id: str) -> str:
    """'<title>__<Category>_<n>' -> '<Category>'"""
    tail = qa_id.rsplit("__", 1)[-1]
    return tail.rsplit("_", 1)[0]
