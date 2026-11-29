"""Legal English -> plain English (the "Simple English" converter for the contract's OWN wording).

What it does, in order, for every paragraph:
  1. shouting (ALL CAPS) is turned into normal sentence case;
  2. redundant spelled-out numbers are dropped ("thirty (30) days" -> "30 days", "Rupees five hundred (Rs. 500/-)" -> "Rs. 500");
     defined-term brackets ('(hereinafter "the Company")') are removed;
  3. a few structural rewrites ("In no event shall X exceed Y" -> "X will never exceed Y", "shall" -> "must" / "will");
  4. a sourced word-and-phrase list (data/nlp/plain_en.json: the US government's plain-language word list, public domain,
     plus legal and Indian drafting terms written for this project): "terminate" -> "end", "pursuant to" -> "under" ...;
  5. spaCy (tagger + dependency parser) splits long sentences where two full clauses are joined by "and" / "but";
  6. clean-up: spacing, capital letters, a / an.

Then it CHECKS its own work, and only keeps the rewrite if it passes: every number is still there, no negation was added or
lost, every name is still there, and the text did not balloon. If a check fails it tries a lighter pass, and if that fails
too it returns the original wording and says so. It never invents facts: every substitution is a row in the word list or a
documented rule, and each one is reported in `changes`.
"""
from __future__ import annotations

import json
import re
import threading
from collections import Counter
from dataclasses import dataclass, field
from functools import lru_cache

from src.data.segment import sentence_spans
from src.nlp import inflect, spacy_nlp
from src.utils.paths import DATA

DATA_FILE = DATA / "nlp" / "plain_en.json"
JOINER = " … "  # how the review cards join several highlighted pieces of one clause
MAX_SENTENCE_WORDS = 24
_PH_BASE = 0xE100  # private-use characters stand in for text we inserted, so later rules never re-process it


# ------------------------------------------------------------------------------------------------ small helpers
def _norm_key(s: str) -> str:
    return re.sub(r"\s+", " ", s.strip().lower())


def _match_case(src: str, repl: str) -> str:
    if not repl:
        return repl
    letters = [c for c in src if c.isalpha()]
    if len(letters) > 1 and all(c.isupper() for c in letters):
        return repl.upper()
    if src[:1].isupper():
        return repl[:1].upper() + repl[1:]
    return repl


_UNITS = {w: i for i, w in enumerate("zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split())}
_TENS = {w: 10 * (i + 2) for i, w in enumerate("twenty thirty forty fifty sixty seventy eighty ninety".split())}
_NUMW = r"(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakhs?|crores?|million|billion|and)"


def words_to_int(words: str) -> int | None:
    """'two lakh fifty thousand' -> 250000; None when anything in it is not a number word."""
    total = current = 0
    seen = False
    for t in re.split(r"[\s-]+", words.lower()):
        if not t or t == "and":
            continue
        seen = True
        if t in _UNITS:
            current += _UNITS[t]
        elif t in _TENS:
            current += _TENS[t]
        elif t == "hundred":
            current = max(current, 1) * 100
        elif t == "thousand":
            total, current = total + max(current, 1) * 1000, 0
        elif t in ("lakh", "lakhs"):
            total, current = total + max(current, 1) * 100_000, 0
        elif t in ("crore", "crores"):
            total, current = total + max(current, 1) * 10_000_000, 0
        elif t == "million":
            total, current = total + max(current, 1) * 1_000_000, 0
        elif t == "billion":
            total, current = total + max(current, 1) * 1_000_000_000, 0
        else:
            return None
    return total + current if seen else None


def _digits_to_int(d: str) -> int | None:
    try:
        v = float(d.replace(",", ""))
    except ValueError:
        return None
    return int(v) if v == int(v) else None


_NUMW0 = _NUMW.replace("|and)", ")")  # a number may not START with "and"
NUM_PAREN = re.compile(rf"\b(?P<words>{_NUMW0}(?:[\s-]+{_NUMW})*)\s*\(\s*(?P<digits>\d[\d,]*(?:\.\d+)?)\s*\)", re.I)
RUPEE_WORDS_FIRST = re.compile(
    rf"\b(?:rupees|rs\.?|inr)\s+(?P<words>{_NUMW0}(?:[\s-]+{_NUMW})*)(?:\s+only)?\s*\(\s*(?:rs\.?|inr|₹|rupees)?\s*(?P<digits>\d[\d,]*(?:\.\d+)?)\s*(?:/-)?\s*(?:only)?\s*\)", re.I
)
RUPEE_DIGITS_FIRST = re.compile(
    rf"(?:rs\.?|inr|₹)\s*(?P<digits>\d[\d,]*(?:\.\d+)?)\s*(?:/-)?\s*\(\s*(?:rupees|rs\.?|inr)\s+(?P<words>{_NUMW0}(?:[\s-]+{_NUMW})*)(?:\s+only)?\s*\)", re.I
)
SLASH_DASH = re.compile(r"(?<=\d)\s*/-")
DEFINED = re.compile(
    r"\s*\((?:hereinafter|herein after)\b[^()]*\)"
    r"|\s*\((?:the |a |an |each a |collectively,? )?[\"“‘'][^()\"”’']{1,60}[\"”’'](?:\s*(?:,|or|and|/)\s*[\"“‘'][^()\"”’']{1,40}[\"”’'])*\)",
    re.I,
)
WHEREAS = re.compile(r"^\s*whereas\s+(?=[A-Za-z])", re.I)
NO_EVENT = re.compile(
    r"\b(?:in no event|under no circumstances)s?\s+shall\s+(?P<subj>[^.;:]{1,90}?)\s+(?P<verb>be|have|exceed|incur|owe|pay|become|assume|bear)\b", re.I
)
# "assign this Agreement / the licence / any rights" means transfer; "assign a reason" or "assigned to the case" does not, so only the former is rewritten
ASSIGN = re.compile(
    r"\b(?P<v>assign|assigns|assigned|assigning)\b(?=\s+(?:this|the|any|all|its|their|your|our|his|her|such|these|those)?\s*(?:agreement|contract|licen[cs]es?|rights?|obligations?|interests?|duties|accounts?)\b)",
    re.I,
)
_TRANSFER = {"assign": "transfer", "assigns": "transfers", "assigned": "transferred", "assigning": "transferring"}
# "Any dispute will be referred to a sole arbitrator" -> "will go to"; but not "may be referred to as ..." (a name)
REFERRED_TO = re.compile(r"\b(will|must|shall)\s+be\s+referred\s+to\b(?!\s+as\b)", re.I)
PARTY_WORD = re.compile(
    r"\b(?:you|we|i|party|parties|company|customer|user|users|licensee|licensor|contractor|employee|employer|supplier|buyer|seller|provider|purchaser|tenant|landlord|"
    r"lessee|lessor|client|vendor|owner|member|subscriber|borrower|lender|bank|platform|merchant|seller|distributor|consultant|partner)s?\b",
    re.I,
)
SHALL_NOT_BE_STATE = re.compile(
    r"\bshall\s+not\s+be\s+(?=(?:liable|responsible|obliged|obligated|required|entitled|deemed|construed|considered|bound|affected|limited|taken|treated|held|valid|effective|binding)\b)", re.I
)
SHALL_NOT = re.compile(r"\bshall\s+not\b", re.I)
WE_SHALL = re.compile(r"\b(we|I)\s+shall\b", re.I)
SHALL_BE_HAVE = re.compile(r"\bshall\s+(be|have)\b", re.I)
SHALL = re.compile(r"\bshall\b", re.I)
SOLE_DISCRETION = re.compile(
    r"\b(?:at|in)\s+(?P<who>its|our|their|your|his|her)\s+(?:sole|absolute|unfettered|complete)(?:\s+and\s+(?:sole|absolute|unfettered|complete))?\s+discretion\b", re.I
)
_WHO_DECIDES = {"its": "as it decides", "our": "as we decide", "their": "as they decide", "your": "as you decide", "his": "as he decides", "her": "as she decides"}
JURISDICTION = re.compile(
    r"\b(?:shall be|will be|shall remain|is|are)\s+subject to\s+the\s+(?P<excl>exclusive\s+|sole\s+|non-exclusive\s+)?jurisdiction\s+of\s+(?P<courts>(?:the\s+)?(?:competent\s+)?courts?\s+(?:at|in|of)\s+[A-Z][A-Za-z .&'-]{1,40}?)(?=[.;,]|\s+(?:and|for|in|with|to)\b|$)",
    re.I,
)

HARD_NEG = re.compile(r"\b(?:no|not|never|none|nobody|nothing|neither|nor|cannot|without|prohibit\w*|forbid\w*)\b|n't", re.I)
NUMBER_TOKEN = re.compile(r"\d[\d,]*(?:\.\d+)?")
CAPITALISED = re.compile(r"\b[A-Z][a-z][A-Za-z0-9&'’-]+\b")  # Name-like words: a capital then lower case (SHOUTED words are not names)
ACRONYMS = {"gst", "pan", "upi", "ip", "usa", "uk", "eu", "inr", "rbi", "sebi", "gstin", "kyc", "otp", "sms", "api", "emi", "tds", "nri", "llp", "pvt", "ltd", "ceo", "faq", "pdf", "id", "gps", "ai", "it"}
LIST_MARK = re.compile(r"^\s*(?:\(?[a-zA-Z]\)|\(?[ivxIVX]{1,5}\)|\(?\d{1,3}[.)]|[-•*])\s+")
ENUM_MARK = re.compile(r"(?:(?<=^)|(?<=[:;,])\s*|(?<=\s))\(((?:[a-z]|[ivx]{1,4}|\d{1,2}))\)\s", re.I)


def neg_count(text: str) -> int:
    return len(HARD_NEG.findall(text))


def numbers_in(text: str) -> Counter:
    return Counter(NUMBER_TOKEN.findall(text.replace(",", "")))


def _an(word: str) -> str:
    w = word.lower()
    if w in {"hour", "honest", "honour", "honor", "heir"}:
        return "an"
    if w.startswith(("one", "once", "uni", "use", "usu", "uti", "eu")):
        return "a"
    return "an" if w[:1] in "aeiou" else "a"


# ------------------------------------------------------------------------------------------------ data
@dataclass(frozen=True)
class Entry:
    repl: str
    src: str
    once: bool = False
    neg: int = 0
    alt: str = ""  # replacement to use after has / is / been (the past participle), when it differs from `repl` ("gave up" / "given up")


@dataclass
class Change:
    kind: str
    before: str
    after: str

    def as_dict(self) -> dict:
        return {"kind": self.kind, "before": self.before, "after": self.after}


@dataclass
class Plain:
    original: str
    text: str
    changed: bool
    safe: bool = True
    note: str | None = None
    changes: list[Change] = field(default_factory=list)
    checks: dict[str, bool] = field(default_factory=dict)

    def as_dict(self) -> dict:
        return {"plain": self.text, "changed": self.changed, "safe": self.safe, "note": self.note,
                "changes": [c.as_dict() for c in self.changes], "checks": self.checks}


def _flags(raw: str) -> tuple[bool, int]:
    m = re.search(r"neg:(-?\d+)", raw)
    return "once" in raw, int(m.group(1)) if m else 0


@lru_cache(maxsize=1)
def lexicon() -> tuple[dict[str, Entry], dict[str, Entry]]:
    """(phrases, words): lower-case source wording -> Entry. Verbs and nouns are expanded into every inflected form."""
    data = json.loads(DATA_FILE.read_text(encoding="utf-8"))
    phrases: dict[str, Entry] = {}
    words: dict[str, Entry] = {}
    for row in data["phrases"]:
        once, neg = _flags(row[3] if len(row) > 3 else "")
        phrases[_norm_key(row[0])] = Entry(row[1], row[2], once, neg)
    for src, dst, origin in data["verbs"]:
        for a, b, alt in inflect.pair_verb(src, dst):
            (phrases if " " in a else words).setdefault(_norm_key(a), Entry(b, origin, alt=alt))
    for src, dst, origin in data["nouns"]:
        for a, b, _ in inflect.pair_noun(src, dst):
            words.setdefault(_norm_key(a), Entry(b, origin))
    for src, dst, origin in data["words"]:
        words.setdefault(_norm_key(src), Entry(dst, origin))
    return phrases, words


def _regex(keys, *, hyphen_guard: bool) -> re.Pattern:
    alt = "|".join(re.escape(k).replace(r"\ ", r"\s+") for k in sorted(keys, key=len, reverse=True))
    before, after = (r"(?<![\w-])", r"(?![\w-])") if hyphen_guard else (r"(?<![\w])", r"(?![\w])")
    return re.compile(f"{before}(?:{alt}){after}", re.I)


@lru_cache(maxsize=1)
def _regexes() -> tuple[re.Pattern, re.Pattern]:
    phrases, words = lexicon()
    return _regex(phrases, hyphen_guard=False), _regex(words, hyphen_guard=True)


# ------------------------------------------------------------------------------------------------ per-call state
class _Ctx:
    def __init__(self, proper: set[str]):
        self.ph: list[str] = []
        self.changes: list[Change] = []
        self.neg_delta = 0
        self.once_seen: set[str] = set()
        self.removed: set[str] = set()
        self.produced: set[str] = set()
        self.proper = proper

    def put(self, text: str) -> str:
        self.ph.append(text)
        return chr(_PH_BASE + len(self.ph) - 1)

    def restore(self, text: str) -> str:
        if not self.ph:
            return text
        return re.sub(f"[{chr(_PH_BASE)}-{chr(_PH_BASE + len(self.ph) - 1)}]", lambda m: self.ph[ord(m.group(0)) - _PH_BASE], text)

    def note(self, kind: str, before: str, after: str, neg: int = 0) -> None:
        self.changes.append(Change(kind, re.sub(r"\s+", " ", before.strip()), after))
        self.neg_delta += neg
        w = re.match(r"[A-Za-z']+", after.strip())
        if w:
            self.produced.add(w.group(0).lower())


# ------------------------------------------------------------------------------------------------ the engine
class PlainEngine:
    def __init__(self) -> None:
        self._lock = threading.Lock()

    # ---------- public
    def simplify(self, text: str, *, context: str = "") -> Plain:
        """Plain-English version of `text` (one clause, a quote made of several pieces joined by ' … ', or whole paragraphs)."""
        if not text or not text.strip():
            return Plain(text, text, False)
        proper = _proper_nouns(context or text)
        pieces = text.split(JOINER)
        outs: list[str] = []
        changes: list[Change] = []
        checks_all: dict[str, bool] = {}
        notes: list[str] = []
        safe = True
        for piece in pieces:
            res = self._piece(piece, proper)
            outs.append(res.text)
            changes += res.changes
            safe = safe and res.safe
            if res.note:
                notes.append(res.note)
            for k, v in res.checks.items():
                checks_all[k] = checks_all.get(k, True) and v
        out = JOINER.join(outs)
        return Plain(text, out, out != text, safe, "; ".join(dict.fromkeys(notes)) or None, changes, checks_all)

    def count_legalese(self, text: str) -> int:
        phrase_rx, word_rx = _regexes()
        t = text
        n = len(phrase_rx.findall(t))
        t = phrase_rx.sub(" ", t)
        return n + len(word_rx.findall(t))

    # ---------- one piece
    def _piece(self, piece: str, proper: set[str]) -> Plain:
        paragraphs = re.split(r"\n[ \t\r]*\n+", piece)
        out_pars: list[str] = []
        changes: list[Change] = []
        notes: list[str] = []
        checks: dict[str, bool] = {}
        safe = True
        for par in paragraphs:
            res = self._paragraph(par, proper)
            out_pars.append(res.text)
            changes += res.changes
            safe = safe and res.safe
            if res.note:
                notes.append(res.note)
            for k, v in res.checks.items():
                checks[k] = checks.get(k, True) and v
        out = "\n\n".join(out_pars)
        if not changes:
            out = piece  # nothing was rewritten: keep the original, byte for byte
        return Plain(piece, out, out != piece, safe, "; ".join(dict.fromkeys(notes)) or None, changes, checks)

    def _paragraph(self, par: str, proper: set[str]) -> Plain:
        if not par.strip() or _is_heading(par):
            return Plain(par, par, False)
        last: Plain | None = None
        for mode in ("full", "light"):
            res = self._run(par, proper, mode)
            if res.safe:
                return res
            last = res
        assert last is not None
        return Plain(par, par, False, False, "kept the original wording: " + (last.note or "a safety check failed"), [], last.checks)

    def _run(self, par: str, proper: set[str], mode: str) -> Plain:
        ctx = _Ctx(proper)
        lines = _reflow(par)
        out_lines: list[str] = []
        for ln in lines:
            out_lines.append(self._line(ln, ctx, mode))
        out = "\n".join(out_lines)
        checks, note = self._check(par, out, ctx)
        safe = all(checks.values())
        if not safe:
            return Plain(par, par, False, False, note, [], checks)
        if _ws(out) == _ws(par):  # only spacing differed: report "no change" and hand back the exact original
            return Plain(par, par, False, True, None, [], checks)
        return Plain(par, out, True, True, None, ctx.changes, checks)

    def _line(self, ln: str, ctx: _Ctx, mode: str) -> str:
        if not ln.strip() or _is_heading(ln):
            return ln
        items = _explode_enumeration(ln)
        if items:  # "(a) ...; (b) ...; and (c) ..." -> one item per line, each simplified on its own
            return "\n".join((f"{marker} " if marker else "") + self._text(body, ctx, mode, split=False) for marker, body in items)
        lead = ""
        m = LIST_MARK.match(ln)
        if m:
            lead, ln = m.group(0), ln[m.end():]
        return lead + self._text(ln, ctx, mode)

    def _text(self, text: str, ctx: _Ctx, mode: str, split: bool = True) -> str:
        sentences = [self._sentence(text[a:b], ctx, mode, split) for a, b in (sentence_spans(text) or [(0, len(text))])]
        return " ".join(s for s in sentences if s)

    # ---------- one sentence
    def _sentence(self, s: str, ctx: _Ctx, mode: str, split: bool = True) -> str:
        start_upper = bool(re.match(r"\W*[A-Z]", s))
        s = self._deshout(s, ctx)
        s = self._numbers(s, ctx, strip_defined=(mode == "full"))
        if mode == "full":
            s = self._structure(s, ctx)
        s = self._lexical(s, ctx)
        s = ctx.restore(s)
        s = self._tidy(s, ctx, start_upper)
        if mode == "full":
            s = self._such(s, ctx)
            if split:
                s = " ".join(self._split(s, ctx))
        return s

    # ---------- steps
    def _deshout(self, s: str, ctx: _Ctx) -> str:
        letters = [c for c in s if c.isalpha()]
        if len(letters) < 12 or sum(c.isupper() for c in letters) / len(letters) < 0.85:
            return s
        low = s.lower()
        low = re.sub(r"[A-Za-z']+", lambda m: m.group(0).upper() if m.group(0) in ACRONYMS else (m.group(0).capitalize() if m.group(0).lower() in ctx.proper else m.group(0)), low)
        low = re.sub(r"(^\W*)([a-z])", lambda m: m.group(1) + m.group(2).upper(), low)
        low = re.sub(r"([.!?]\s+)([a-z])", lambda m: m.group(1) + m.group(2).upper(), low)
        ctx.note("case", s[:60] + ("…" if len(s) > 60 else ""), "normal capital letters")
        return low

    def _numbers(self, s: str, ctx: _Ctx, strip_defined: bool = True) -> str:
        def rupee(m: re.Match) -> str:
            w, d = words_to_int(m.group("words")), _digits_to_int(m.group("digits"))
            if w is None or d is None or w != d:
                return m.group(0)
            out = f"Rs. {m.group('digits')}"
            ctx.removed.update(re.findall(r"[A-Za-z]+", m.group("words").lower()) + ["rupees"])  # the spelled-out words are replaced on purpose
            ctx.note("number", m.group(0), out)
            return out

        def paren(m: re.Match) -> str:
            w, d = words_to_int(m.group("words")), _digits_to_int(m.group("digits"))
            if w is None or d is None or w != d:
                return m.group(0)
            ctx.removed.update(re.findall(r"[A-Za-z]+", m.group("words").lower()))
            ctx.note("number", m.group(0), m.group("digits"))
            return m.group("digits")

        s = RUPEE_WORDS_FIRST.sub(rupee, s)
        s = RUPEE_DIGITS_FIRST.sub(rupee, s)
        s = NUM_PAREN.sub(paren, s)
        s = SLASH_DASH.sub("", s)

        def defined(m: re.Match) -> str:
            inner = m.group(0)
            if re.search(r"\d", inner):
                return inner
            ctx.removed.update(w.lower() for w in re.findall(r"[A-Za-z][A-Za-z'’-]+", inner))
            ctx.note("defined term", inner.strip(), "")
            return ""

        return DEFINED.sub(defined, s) if strip_defined else s

    def _structure(self, s: str, ctx: _Ctx) -> str:
        if WHEREAS.match(s):
            ctx.note("recital", "Whereas", "Since")
            s = WHEREAS.sub(lambda m: ctx.put("Since") + " ", s)

        def no_event(m: re.Match) -> str:
            ctx.note("structure", m.group(0), f"{m.group('subj')} will never {m.group('verb')}")
            return f"{m.group('subj')} {ctx.put('will never')} {m.group('verb')}"

        s = NO_EVENT.sub(no_event, s)

        def discretion(m: re.Match) -> str:
            out = _WHO_DECIDES[m.group("who").lower()]
            ctx.note("structure", m.group(0), out)
            return ctx.put(out)

        s = SOLE_DISCRETION.sub(discretion, s)

        def juris(m: re.Match) -> str:
            excl = (m.group("excl") or "").strip().lower()
            courts = m.group("courts")
            if not re.match(r"the\s", courts, re.I):
                courts = "the " + courts
            out = f"can only be heard by {courts}" if excl in ("exclusive", "sole") else f"can be heard by {courts}"
            ctx.note("structure", m.group(0), out)
            return ctx.put(out)

        s = JURISDICTION.sub(juris, s)

        def assign(m: re.Match) -> str:
            out = _match_case(m.group("v"), _TRANSFER[m.group("v").lower()])
            ctx.note("word", m.group("v"), out)
            return ctx.put(out)

        s = ASSIGN.sub(assign, s)

        def referred(m: re.Match) -> str:
            out = ("must" if m.group(1).lower() == "must" else "will") + " go to"
            ctx.note("structure", m.group(0), out)
            return ctx.put(out)

        s = REFERRED_TO.sub(referred, s)
        # "shall not be liable / bound / deemed ..." states a fact ("will not be"); "shall not be disclosed" forbids something ("must not be")
        s = SHALL_NOT_BE_STATE.sub(lambda m: self._put_case(ctx, m, "will not be") + " ", s)
        s = SHALL_NOT.sub(lambda m: self._put_case(ctx, m, "must not"), s)
        s = WE_SHALL.sub(lambda m: f"{m.group(1)} {self._put_case(ctx, m, 'will', raw='shall')}", s)
        s = SHALL_BE_HAVE.sub(lambda m: f"{self._put_case(ctx, m, 'will', raw='shall')} {m.group(1)}", s)
        s = SHALL.sub(lambda m: self._put_case(ctx, m, "must" if _acts_on_a_person(m) else "will"), s)
        return s

    @staticmethod
    def _put_case(ctx: _Ctx, m: re.Match, repl: str, raw: str | None = None) -> str:
        shown = m.group(0) if raw is None else raw
        out = _match_case(shown, repl)
        ctx.note("modal", m.group(0), out)
        return ctx.put(out)

    def _lexical(self, s: str, ctx: _Ctx) -> str:
        phrases, words = lexicon()
        phrase_rx, word_rx = _regexes()

        def sub(mapping: dict[str, Entry], kind: str):
            def cb(m: re.Match) -> str:
                raw = m.group(0)
                key = _norm_key(raw)
                e = mapping.get(key)
                if e is None:
                    return raw
                if _is_defined_term(m):  # "Initial Term", "Force Majeure Event": a capitalised word inside a sentence is a name, leave it alone
                    return raw
                if e.once:
                    if key in ctx.once_seen:
                        return raw
                    ctx.once_seen.add(key)
                repl = e.alt if e.alt and _after_auxiliary(m.string[: m.start()]) else e.repl
                out = _match_case(raw, repl)
                ctx.note(kind, raw, out, e.neg)
                return ctx.put(out) if out else ""

            return cb

        s = phrase_rx.sub(sub(phrases, "phrase"), s)
        return word_rx.sub(sub(words, "word"), s)

    def _tidy(self, s: str, ctx: _Ctx, start_upper: bool) -> str:
        s = re.sub(r"[ \t]{2,}", " ", s)
        s = re.sub(r"\s+([,.;:!?])", r"\1", s)
        s = re.sub(r"([(\[])\s+", r"\1", s)
        s = re.sub(r"\s+([)\]])", r"\1", s)
        s = re.sub(r"\(\s*\)", "", s)
        s = re.sub(r",\s*,", ",", s)
        s = re.sub(r"\b(the|a|an|to|of|in|on|and|or|is|are)\s+\1\b", r"\1", s, flags=re.I)
        if ctx.produced:
            alt = "|".join(sorted(map(re.escape, ctx.produced), key=len, reverse=True))
            s = re.sub(rf"\b(a|an)(\s+)({alt})\b", lambda m: _match_case(m.group(1), _an(m.group(3))) + m.group(2) + m.group(3), s, flags=re.I)
        s = s.strip()
        s = re.sub(r"^[,;]\s*", "", s)
        if start_upper:
            s = re.sub(r"^(\W*)([a-z])", lambda m: m.group(1) + m.group(2).upper(), s)
        return s

    def _such(self, s: str, ctx: _Ctx) -> str:
        if not re.search(r"\bsuch\b", s, re.I):
            return s
        nlp = spacy_nlp.get_nlp()
        if nlp is None:
            return s
        doc = nlp(s)
        pieces = [tok.text_with_ws for tok in doc]
        for tok in doc:
            if tok.lower_ != "such" or tok.i + 1 >= len(doc):
                continue
            nxt = doc[tok.i + 1]
            prev = doc[tok.i - 1].lower_ if tok.i else ""
            if nxt.lower_ == "as":
                continue
            if prev in ("any", "no"):
                pieces[tok.i] = ""
                ctx.note("word", f"{prev} such", prev)
            elif nxt.pos_ in ("NOUN", "PROPN"):
                new = _match_case(tok.text, "the")
                pieces[tok.i] = new + tok.whitespace_
                ctx.note("word", tok.text, new)
        return re.sub(r"[ \t]{2,}", " ", "".join(pieces)).strip()

    def _split(self, s: str, ctx: _Ctx) -> list[str]:
        """Break up very long sentences: at semicolons, and where two full clauses are joined by 'and' / 'but' (spaCy dependency parse)."""
        parts = [p for p in re.split(r";\s+(?=[A-Za-z])", s)]
        if len(parts) > 1 and all(len(p.split()) >= 4 for p in parts):
            ctx.note("split", s[:60] + "…", "; → separate sentences")
            parts = [(p.rstrip(".") + ".") if i < len(parts) - 1 else p for i, p in enumerate(parts)]
            parts = parts[:1] + [re.sub(r"^([a-z])", lambda m: m.group(1).upper(), p) for p in parts[1:]]  # every piece AFTER the first starts a new sentence
        else:
            parts = [s]
        out: list[str] = []
        for p in parts:
            out.extend(self._split_clauses(p, ctx, depth=0))
        return out

    def _split_clauses(self, s: str, ctx: _Ctx, depth: int) -> list[str]:
        # only well-formed sentences (they start with a capital): a lower-case fragment cannot be parsed reliably
        if len(s.split()) <= MAX_SENTENCE_WORDS or depth >= 3 or not s[:1].isupper():
            return [s]
        nlp = spacy_nlp.get_nlp()
        if nlp is None:
            return [s]
        doc = nlp(s)
        for tok in doc:
            if tok.dep_ != "cc" or tok.lower_ not in ("and", "but") or tok.i < 8 or len(doc) - tok.i < 8:
                continue
            if not _main_clause_chain(tok.head):  # never cut a condition ("if X and Y") or a relative clause away from the sentence it belongs to
                continue
            conj = [c for c in tok.head.children if c.dep_ == "conj" and c.i > tok.i and c.pos_ in ("VERB", "AUX")]
            if not conj or not any(ch.dep_ in ("nsubj", "nsubjpass") for ch in conj[0].children):
                continue
            left = doc[: tok.i].text.rstrip(" ,;")
            right = doc[tok.i + 1:].text.lstrip(" ,;")
            if tok.lower_ == "but":
                right = "But " + right
            right = right[:1].upper() + right[1:]
            if len(left.split()) < 6 or len(right.split()) < 6:
                continue
            ctx.note("split", f"…{doc[max(0, tok.i - 3): tok.i + 2].text}…", "two sentences")
            return [left + "."] + self._split_clauses(right, ctx, depth + 1)
        return [s]

    # ---------- safety checks
    def _check(self, before: str, after: str, ctx: _Ctx) -> tuple[dict[str, bool], str]:
        checks: dict[str, bool] = {}
        note = ""
        checks["numbers"] = numbers_in(before) == numbers_in(after)
        if not checks["numbers"]:
            note = "a number would have changed"
        checks["negation"] = neg_count(before) + ctx.neg_delta == neg_count(after)
        if not checks["negation"] and not note:
            note = "a negation would have been added or lost"
        kept = {w.lower() for w in CAPITALISED.findall(_mid_sentence(before))}
        low_after = after.lower()
        missing = [w for w in kept if w not in low_after and w not in ctx.removed]
        checks["names"] = not missing
        if missing and not note:
            note = "a name would have been lost: " + ", ".join(sorted(missing)[:3])
        wb, wa = len(before.split()), len(after.split())
        checks["length"] = (0.35 * wb - 2) <= wa <= (1.8 * wb + 8)
        if not checks["length"] and not note:
            note = "the length changed too much"
        checks["clean"] = not re.search(f"[{chr(_PH_BASE)}-{chr(_PH_BASE + 400)}]", after)
        return checks, note


# ------------------------------------------------------------------------------------------------ module helpers
_AUX_BEFORE = re.compile(r"\b(?:has|have|had|is|are|was|were|be|been|being|get|gets|got)(?:\s+(?:not|never|also|then|hereby|already|duly|\w+ly))?\s*$", re.I)


def _after_auxiliary(before: str) -> bool:
    """True when the word is a past PARTICIPLE ('has waived', 'is waived', 'been waived'), not a simple past ('waived the fee')."""
    return bool(_AUX_BEFORE.search(before[-40:]))


def _is_defined_term(m: re.Match) -> bool:
    """True when the matched word starts with a capital in the MIDDLE of a sentence (a defined term or a name, e.g. 'Initial Term')."""
    raw = m.group(0)
    if not raw[:1].isupper() or raw.isupper():
        return False
    before = m.string[: m.start()].rstrip()
    return bool(before) and before[-1] not in ".!?:;(\"“‘'"


_ENUM_ITEM = re.compile(r"(?:(?<=^)|(?<=[\s;,:.]))\(((?:[a-z]|[ivx]{1,4}|\d{1,2}))\)(?=\s)")
_ROMAN = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x", "xi", "xii"]
_ALPHA = list("abcdefghijklmnopqrstuvwxyz")


def _in_sequence(labels: list[str]) -> bool:
    """(a)(b)(c) / (i)(ii)(iii) / (1)(2)(3): the markers run on one after another, so this really is a list."""
    for seq in (_ALPHA, _ROMAN, [str(i) for i in range(1, 100)]):
        if labels[0] in seq:
            at = seq.index(labels[0])
            if labels == seq[at : at + len(labels)]:
                return True
    return False


def _explode_enumeration(line: str) -> list[tuple[str, str]] | None:
    """[(marker, text)] for a line holding two or more list markers, e.g. '(a) pay; (b) keep; and (c) return', else None. Text before the first marker comes first with an empty marker."""
    marks = list(_ENUM_ITEM.finditer(line))
    if len(marks) < 2 or not _in_sequence([m.group(1).lower() for m in marks]):
        return None
    items: list[tuple[str, str]] = []
    lead = line[: marks[0].start()].strip()
    if lead:
        items.append(("", lead))
    for i, m in enumerate(marks):
        end = marks[i + 1].start() if i + 1 < len(marks) else len(line)
        items.append((f"({m.group(1)})", line[m.end() : end].strip()))
    return items


def _main_clause_chain(tok) -> bool:
    """True when `tok` is the main verb, or is joined to the main verb only through coordination (conj) - not inside an if / when / which clause."""
    while tok.dep_ == "conj":
        tok = tok.head
    return tok.dep_ == "ROOT"


def _acts_on_a_person(m: re.Match) -> bool:
    """'The Contractor shall complete' is a duty on someone -> 'must'. 'These Terms shall apply' / 'The rates shall remain fixed' describe things -> 'will'."""
    words = m.string[: m.start()].split()[-5:]
    if not words:
        return True
    if any(PARTY_WORD.fullmatch(re.sub(r"\W", "", w)) for w in words):
        return True
    last = re.sub(r"\W", "", words[-1])
    return bool(last[:1].isupper() and last.lower() not in {"terms", "agreement", "contract", "policy", "act", "schedule", "annexure", "section", "clause"})  # a name


def _ws(text: str) -> str:
    return re.sub(r"\s+", " ", text).strip()


def _mid_sentence(text: str) -> str:
    """The text without the first word of each sentence (a capital there says nothing about names)."""
    return re.sub(r"(^|[.!?:]\s+|\n)\W*[A-Za-z'’-]+", r"\1", text)


def _is_heading(line: str) -> bool:
    t = line.strip()
    words = t.split()
    if not words or len(words) > 8 or re.search(r"[.!?;,]$", t):
        return False
    letters = [c for c in t if c.isalpha()]
    if not letters:
        return True
    return t.isupper() or bool(re.match(r"^(?:\d+(?:\.\d+)*[.)]?|[IVXLC]+\.|\([a-z0-9]{1,3}\))\s+\S", t) and not re.search(r"\b(?:shall|may|must|will|agree|is|are)\b", t, re.I)) or (
        sum(1 for w in words if w[:1].isupper()) >= max(1, len(words) - 1) and len(words) <= 6
    )


def _reflow(par: str) -> list[str]:
    """Join hard-wrapped lines of one paragraph into logical lines; list items (a) / (i) / 1. / - keep their own line."""
    raw = par.split("\n")
    lines: list[str] = []
    for ln in raw:
        if not ln.strip():
            continue
        if lines and not LIST_MARK.match(ln) and not _is_heading(ln) and not _is_heading(lines[-1]) and not re.search(r"[:]\s*$", lines[-1]):
            lines[-1] = lines[-1].rstrip() + " " + ln.strip()
        else:
            lines.append(ln.strip() if not lines else ln.rstrip())
    return lines or [par]


def _proper_nouns(text: str) -> set[str]:
    """Words the document itself writes with a capital letter in the middle of a sentence (used to restore capitals after un-shouting)."""
    return {w.lower() for w in CAPITALISED.findall(_mid_sentence(text)) if not w.isupper()}


_ENGINE: PlainEngine | None = None


def engine() -> PlainEngine:
    global _ENGINE
    if _ENGINE is None:
        _ENGINE = PlainEngine()
    return _ENGINE


def simplify(text: str, *, context: str = "") -> Plain:
    return engine().simplify(text, context=context)
