"""Fact extraction from an evidence span.

The explanation generator may only claim what these detectors find in the span it was handed.
Everything here is a regex over the span text; nothing looks at the rest of the document, the
gold label, or the model's confidence (the plan's hard guardrail).
"""
from __future__ import annotations

import re

_P = re.compile
PAT: dict[str, re.Pattern] = {
    "any_time": _P(r"\bat any time\b|\bfrom time to time\b|\bat any moment\b|\bat any point\b", re.I),
    "discretion": _P(r"\b(?:sole|absolute|unfettered|own|our|its|their)\s+(?:and\s+absolute\s+)?(?:discretion|judgment|judgement)\b|\bas (?:we|it|they|the \w+) (?:see|sees|deem|deems) fit\b", re.I),
    "any_reason": _P(r"\bfor any (?:or no )?reason(?: whatsoever)?\b|\bfor no reason\b|\bwith or without (?:cause|reason|notice)\b|\bwithout (?:any )?cause\b|\bfor (?:any|no) reason or no reason\b", re.I),
    "no_notice": _P(r"\bwithout (?:any )?(?:prior |advance |written |further )?(?:notice|warning|notification)\b|\bwithout (?:first )?notifying\b", re.I),
    "notice": _P(r"\b(?:prior|advance|written|reasonable|\d+[\- ]?days?(?:'|’)?)\s+(?:written )?notice\b|\bnotify (?:you|users)\b|\bnotice to you\b|\bgive (?:you|users) notice\b|\bnotif(?:y|ication)\b", re.I),
    "terminate": _P(r"\b(?:terminat\w*|suspend\w*|discontinu\w+|deactivat\w+|cancel\w*|revok\w+|ban(?:ned|ning)?|block\w*|restrict\w* (?:your )?access|clos(?:e|ing) (?:your|the) account|disable\w*)\b", re.I),
    "account": _P(r"\b(?:account|accounts|membership|subscription|access|service|services|license|licence|profile)\b", re.I),
    "change": _P(r"\b(?:modif\w+|chang\w+|amend\w*|updat\w+|revis\w+|alter\w*|replac\w+|supplement\w*)\b", re.I),
    "terms_obj": _P(r"\b(?:terms|agreement|policy|policies|conditions|prices?|fees?|features?|service|services|content|these terms)\b", re.I),
    "continued_use": _P(r"\b(?:continued|continuing|continue to) (?:use|access)\b|\byour continued use\b|\bdeemed (?:to have )?(?:accepted|agreed|consented)\b|\bconstitutes? (?:your )?(?:acceptance|agreement)\b", re.I),
    "remove": _P(r"\b(?:remov\w+|delet\w+|edit\w*|disabl\w+|tak(?:e|ing) down|refus\w+ to (?:post|publish|display)|screen\w*|reject\w*|moderat\w+)\b", re.I),
    "content_obj": _P(r"\b(?:content|contents|material|materials|posts?|information|data|submissions?|files?|comments?|messages?|listings?|reviews?)\b", re.I),
    "appeal": _P(r"\b(?:appeal|restor\w+|reinstat\w+|recover\w*|dispute (?:the|this) (?:removal|decision))\b", re.I),
    "by_using": _P(r"\bby (?:using|accessing|visiting|browsing|continuing|registering|downloading|signing)\b|\bif you (?:use|access|visit|do not agree|don'?t agree)\b|\buse of (?:the|this) (?:site|service|website|app)\b", re.I),
    "agree_bound": _P(r"\b(?:agree(?:ing|s)? to|accept\w*|bound by|consent\w* to|subject to)\b", re.I),
    "governing": _P(r"\bgoverned (?:by|under)\b|\bconstrued (?:in accordance with|under)\b|\bshall be governed\b|\bunder the laws? of\b|\bin accordance with the laws? of\b", re.I),
    "courts": _P(r"\b(?:courts?|tribunals?|venue|jurisdiction)\b", re.I),
    "exclusive": _P(r"\bexclusive\b|\bsolely\b|\bonly in\b", re.I),
    "arbitration": _P(r"\barbitrat\w+\b", re.I),
    "binding": _P(r"\bbinding\b|\bfinal and binding\b", re.I),
    "class_waiver": _P(r"\bclass[\- ]action\w*\b|\bclass[\- ]wide\b|\bjury (?:trial|waiver)\b|\bwaive\w* (?:your )?(?:right|any right)\b|\bon an individual basis\b", re.I),
    "opt_out": _P(r"\bopt[\- ]out\b|\bopt out\b", re.I),
    "arb_rules": _P(r"\b(?:AAA|JAMS|ICC|ICSID|LCIA|American Arbitration Association|International Chamber of Commerce)\b", re.I),
    "not_liable": _P(r"\bnot (?:be )?(?:liable|responsible)\b|\bno liability\b|\bno (?:responsibility|obligation) (?:for|to)\b|\bin no event\b|\bunder no circumstances\b|\bdisclaim\w*\b|\bexclud\w+ (?:all )?(?:liability|warrant\w+)\b|\bwill not be held\b|\bnot accountable\b", re.I),
    "as_is": _P(r"\bas[\- ]is\b|\bas[\- ]available\b|\bwithout warrant\w+\b", re.I),
    "damage_types": _P(r"\b(?:indirect|incidental|consequential|special|punitive|exemplary|direct)\b(?:,? (?:or |and )?(?:indirect|incidental|consequential|special|punitive|exemplary))*", re.I),
    "lost": _P(r"\b(?:lost? profits?|loss of (?:data|profits?|use|revenue|goodwill)|data loss)\b", re.I),
    "negligence": _P(r"\bnegligen\w+\b|\bgross negligence\b|\bwillful misconduct\b|\bown (?:fault|misconduct)\b", re.I),
    "cap": _P(r"\b(?:shall|will|does|do)? ?not exceed\b|\bliability (?:is|shall be|will be) limited to\b|\baggregate liability\b|\bmaximum liability\b|\bcap(?:ped)?\b|\blimited to (?:the )?(?:amount|fees?|\$)", re.I),
    "max_extent": _P(r"\bto the (?:fullest|maximum|greatest) extent (?:permitted|allowed|possible)\b", re.I),
    "uncapped": _P(r"\b(?:unlimited|without limit(?:ation)?|not (?:be )?(?:subject to|limited by|capped)|no (?:cap|limit|limitation|ceiling))\b", re.I),
    "liq_damages": _P(r"\bliquidated damages\b|\bpenalt\w+\b|\bfixed sum\b|\btermination fee\b|\bearly termination (?:fee|charge)\b", re.I),
    "convenience": _P(r"\bfor convenience\b|\bwithout cause\b|\bfor any reason\b|\bfor no reason\b|\bat any time\b|\bupon (?:\w+ ){0,3}notice\b", re.I),
    "change_control": _P(r"\bchange (?:of|in) control\b|\bmerger\b|\bacquisition\b|\bsale of (?:all or )?substantially all\b|\bcontrol(?:ling)? interest\b", re.I),
    "assign": _P(r"\bassign\w*\b|\btransfer\w*\b|\bdelegat\w+\b|\bsublicens\w+\b", re.I),
    "consent": _P(r"\b(?:prior )?(?:written )?(?:consent|approval|permission)\b", re.I),
    "ip_assign": _P(r"\b(?:assign\w*|transfer\w*|vest\w*|shall (?:be|become) the (?:sole |exclusive )?property|work(?:s)? (?:made )?for hire|owned by|belong\w* to)\b", re.I),
    "ip_obj": _P(r"\b(?:intellectual property|inventions?|works?|developments?|improvements?|deliverables?|copyrights?|patents?|know-how|work product)\b", re.I),
    "noncompete": _P(r"\b(?:not (?:to )?compet\w+|non-?compet\w+|shall not (?:directly or indirectly )?(?:engage|compete|participate|be engaged)|refrain from)\b", re.I),
    "exclusive_dealing": _P(r"\bexclusiv\w+\b|\bsole (?:and exclusive )?(?:supplier|distributor|provider|source)\b|\bonly (?:from|with|to)\b|\brequirements? (?:of|from)\b", re.I),
    "mfn": _P(r"\bmost[\- ]favou?red\b|\bno less favou?rable\b|\bbest (?:price|pricing|terms)\b|\bthe lowest (?:price|prices?)\b|\bmore favou?rable (?:terms|prices?|pricing)\b", re.I),
    "minimum": _P(r"\bminimum\b|\bat least\b|\bno fewer than\b|\bnot less than\b|\bshall (?:purchase|order|buy|pay)\b", re.I),
    "audit": _P(r"\baudit\w*\b|\binspect\w*\b|\bexamin\w+ (?:the )?(?:books|records)\b|\bbooks and records\b", re.I),
    "geography": _P(r"\b(?:in|within|throughout) (?:the )?(?:territory|united states|world|europe|\w+ state)\b|\bgeograph\w+\b|\bworldwide\b", re.I),
    "period": _P(r"\b(?:(?:\w+[\- ])?\(?\d+\)? ?(?:calendar |business |working )?(?:days?|weeks?|months?|years?|hours?))\b|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|twelve|thirty|sixty|ninety)(?: \(\d+\))? (?:calendar |business )?(?:days?|weeks?|months?|years?)\b", re.I),
    # $ € £ and Indian rupee forms: ₹ 5,000 / Rs. 1,000 / INR 50 lakh / 2 crore / 500 rupees
    "money": _P(r"(?:[$€£₹]\s?\d[\d,\.]*(?:\s?(?:million|thousand|billion|lakhs?|crores?))?|\b(?:Rs\.?|INR)\s?\d[\d,\.]*(?:\s?(?:million|thousand|billion|lakhs?|crores?))?|\b\d[\d,\.]*\s?(?:USD|EUR|GBP|INR|dollars|euros|pounds|rupees|lakhs?|crores?)\b)", re.I),
    "percent": _P(r"\b\d+(?:\.\d+)?\s?(?:%|percent)\b", re.I),
    # Place patterns are case-insensitive (LexGLUE text is lower-cased); capture is trimmed by a stop-list below.
    "place": _P(r"\b(?:laws?|jurisdiction|venue|state|commonwealth|country|province|republic|kingdom)\s+(?:of|in|for)\s+(?:the\s+)?(?:(?:state|commonwealth|republic|kingdom|province|city|county)\s+of\s+)?([a-z][a-z\-]+(?:\s[a-z][a-z\-]+){0,2})", re.I),
    "place_city": _P(r"\b(?:courts?|tribunals?)\s+(?:located\s+|situated\s+)?(?:in|of|at|within|sitting in)\s+(?:the\s+)?(?:(?:city|county|state)\s+of\s+)?([a-z][a-z\-]+(?:\s[a-z][a-z\-]+){0,2})", re.I),
}

_PLACE_STOP = {
    "excluding", "without", "and", "or", "shall", "will", "are", "is", "for", "which", "that", "to", "as", "in", "by",
    "govern", "governs", "governed", "apply", "applies", "with", "except", "including", "on", "at", "only", "exclusively",
    "but", "from", "the", "its", "their", "our", "your", "you", "we", "us", "located", "federal", "state", "courts",
    "court", "law", "laws", "any", "all", "of", "other", "such", "these", "this", "those", "where", "when", "each",
}


class Facts:
    """Lazy, cached detectors over one span of text."""

    def __init__(self, text: str):
        self.text = " ".join(text.split())
        self._m: dict[str, re.Match | None] = {}

    def m(self, name: str) -> re.Match | None:
        if name not in self._m:
            self._m[name] = PAT[name].search(self.text)
        return self._m[name]

    def has(self, *names: str) -> bool:
        return any(self.m(n) is not None for n in names)

    def all_of(self, *names: str) -> bool:
        return all(self.m(n) is not None for n in names)

    def quote(self, name: str) -> str | None:
        m = self.m(name)
        return m.group(0).strip() if m else None

    def place(self) -> str | None:
        """A named place, cut at the first non-name word and title-cased for display. The returned
        string is a substring of the span (case aside), so the entity check passes by construction."""
        for n in ("place_city", "place"):
            m = self.m(n)
            if m and m.groups() and m.group(1):
                kept = []
                for w in m.group(1).split():
                    if w.lower() in _PLACE_STOP:
                        break
                    kept.append(w)
                if kept:
                    return " ".join(w.capitalize() if w.islower() else w for w in kept)
        return None

    def period(self) -> str | None:
        # the pattern may swallow one leading word ("on 30 days", "within 30 days"); a bare preposition is not part of the period
        q = self.quote("period")
        return re.sub(r"^(?:on|within|after|for|of|in|at|by|upon|than|to|every|each|per)\s+(?=\(?\d)", "", q, flags=re.I) if q else q

    def money(self) -> str | None:
        q = self.quote("money") or self.quote("percent")
        return q.rstrip(".,;") if q else q  # a sentence-final full stop is not part of the amount

    def damages(self) -> str | None:
        qs = [m.group(0).lower() for m in PAT["damage_types"].finditer(self.text)]
        if not qs:
            return None
        seen = []
        for q in qs:
            for w in re.findall(r"[a-z]+", q):
                if w in {"indirect", "incidental", "consequential", "special", "punitive", "exemplary", "direct"} and w not in seen:
                    seen.append(w)
        return ", ".join(seen[:3]) if seen else None
