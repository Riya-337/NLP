"""Clause segmentation cascade. Every unit keeps (start, end) into the RAW text.

1. Structural pass  - blank-line blocks, numbered / lettered enumerator lines, ALL-CAPS and
                      short title-case heading lines. Recovers the structure lawyers drafted.
2. Sentence pass    - legal-aware rule sentenciser inside each block (abbreviation list extended
                      for legal usage: Inc., Corp., No., v., Art., Sec., ...). Tiny fragments are
                      merged into a neighbour so "(a)" or "Section 3." never become units.
3. Window fallback  - units that are still too long are first cut at `;`-enumerators, then at
                      400-char windows with 100-char overlap snapped to word boundaries.

The sentenciser is deliberately rule-based rather than model-based: it is deterministic, keeps
offsets trivially exact, and its legal exceptions are auditable (see tests/test_segment.py).
"""
from __future__ import annotations

import re
from dataclasses import dataclass

from src.schema import Span

MAX_UNIT_CHARS = 1500
MIN_UNIT_CHARS = 30
WINDOW = 400
OVERLAP = 100

# abbreviations that never end a sentence when followed by a capital / digit
ABBREV_NEVER = {
    "no", "nos", "v", "vs", "art", "arts", "sec", "secs", "sect", "para", "paras", "cl", "ex", "exh",
    "fig", "mr", "mrs", "ms", "dr", "prof", "jr", "sr", "st", "mt", "approx", "dept", "assn", "mfg",
    "intl", "int'l", "govt", "cf", "ch", "pt", "vol", "ed", "rev", "stat", "reg", "regs", "ca",
    "e.g", "i.e", "u.s", "u.k", "a.m", "p.m", "d.c", "ph.d", "no.", "inc.", "corp.",
    # Indian drafting: "Rs. 1,000", "Pvt. Ltd.", "Shri / Smt.", "Sl. No.", "& Ors.", "Anr."
    "rs", "re", "pvt", "smt", "shri", "sri", "kum", "sl", "dt", "ors", "anr", "viz",
}
# abbreviations that *can* end a sentence if followed by a capitalised word
ABBREV_TERMINAL_OK = {"inc", "corp", "co", "ltd", "llc", "lp", "llp", "plc", "etc", "al", "ag", "sa", "nv", "gmbh"}
# "...as set out in Exhibit A. The Company..." - a single letter after one of these ends a sentence
_LABEL_NOUNS = {"exhibit", "schedule", "appendix", "annex", "annexure", "plan", "class", "series", "tier", "part", "attachment", "addendum"}

_PARA_SPLIT = re.compile(r"\n[ \t\r]*\n+")
_ENUM_START = re.compile(
    r"^[ \t]*(?:\d+(?:\.\d+)*[.)]?|\([a-zA-Z0-9]{1,5}\)|[IVXLC]{1,6}\.|[A-Z]\.|(?:ARTICLE|Article|SECTION|Section|SCHEDULE|Schedule|EXHIBIT|Exhibit)\s+[\dIVXLC]+)[ \t]+\S"
)
_TERM = re.compile(r"""[.!?]+["')\]]*[ \t\r\n]+""")
_NEXT_OK = re.compile(r"""["'(\[]?[A-Z0-9]""")
_ENUM_SPLIT = re.compile(r";[ \t\r\n]+(?=\(?[a-z0-9ivx]{1,4}\)|\([a-z0-9ivx]{1,4}\))", re.I)


@dataclass(frozen=True)
class Unit:
    span: Span
    block: tuple[int, int]  # structural block (start, end) in the raw doc: the "surrounding clause"
    kind: str  # heading | sentence | enum | window
    idx: int

    @property
    def start(self) -> int:
        return self.span.start

    @property
    def end(self) -> int:
        return self.span.end

    @property
    def text(self) -> str:
        return self.span.text


# ---------------------------------------------------------------------------------------------
def _trim(raw: str, s: int, e: int) -> tuple[int, int]:
    while s < e and raw[s].isspace():
        s += 1
    while e > s and raw[e - 1].isspace():
        e -= 1
    return s, e


def _is_caps(line: str) -> bool:
    letters = [c for c in line if c.isalpha()]
    return len(letters) >= 3 and all(c.isupper() for c in letters)


def _looks_like_heading(line: str) -> bool:
    t = line.strip()
    if not t or len(t) > 100 or "\n" in t:
        return False
    if t[-1] in ",;":
        return False
    body = re.sub(r"^(?:\d+(?:\.\d+)*[.)]?|\([a-zA-Z0-9]{1,5}\)|[IVXLC]{1,6}\.|[A-Z]\.)\s+", "", t)
    if not body:
        return False
    if _is_caps(body):
        return True
    words = re.findall(r"[A-Za-z][A-Za-z'\-]*", body)
    if not words or len(words) > 12:
        return False
    if body.endswith(".") and len(words) > 6:
        return False
    cap = sum(1 for w in words if w[0].isupper() or w.lower() in {"of", "and", "the", "for", "to", "in", "on", "or", "a", "an"})
    return cap / len(words) >= 0.85 and not body.endswith(".") and len(words) <= 9


def _structural_blocks(raw: str) -> list[tuple[int, int, bool]]:
    """-> [(start, end, is_heading)] covering all non-blank text, in order."""
    blocks: list[tuple[int, int, bool]] = []
    pos = 0
    paras: list[tuple[int, int]] = []
    for m in _PARA_SPLIT.finditer(raw):
        paras.append((pos, m.start()))
        pos = m.end()
    paras.append((pos, len(raw)))
    for ps, pe in paras:
        s, e = _trim(raw, ps, pe)
        if s >= e:
            continue
        # split the paragraph into lines with offsets
        lines: list[tuple[int, int]] = []
        p = s
        for part in raw[s:e].split("\n"):
            lines.append((p, p + len(part)))
            p += len(part) + 1
        breaks = {0}
        heading_lines: set[int] = set()
        for i, (ls, le) in enumerate(lines):
            line = raw[ls:le]
            if not line.strip():
                continue
            prev_end_ok = i == 0 or (raw[lines[i - 1][0] : lines[i - 1][1]].rstrip()[-1:] in ".;:!?)\"'" or len(raw[lines[i - 1][0] : lines[i - 1][1]].strip()) < 50)
            if i > 0 and prev_end_ok and _ENUM_START.match(line):
                breaks.add(i)
            if _is_caps(line) and len(line.strip()) <= 100 and line.strip()[-1:] not in ",;":
                nxt = next((raw[a:b] for a, b in lines[i + 1 :] if raw[a:b].strip()), None)
                if nxt is None or not _is_caps(nxt):
                    heading_lines.add(i)
                    breaks.add(i)
                    if i + 1 < len(lines):
                        breaks.add(i + 1)
        order = sorted(breaks)
        for bi, li in enumerate(order):
            lj = order[bi + 1] if bi + 1 < len(order) else len(lines)
            bs, be = _trim(raw, lines[li][0], lines[lj - 1][1])
            if bs >= be:
                continue
            is_head = (li in heading_lines and lj - li == 1) or (lj - li == 1 and _looks_like_heading(raw[bs:be]))
            blocks.append((bs, be, is_head))
    return blocks


def _is_boundary(text: str, term_start: int, term_end: int, next_pos: int) -> bool:
    """Decide whether the terminator at [term_start, term_end) ends a sentence."""
    if next_pos >= len(text) or not _NEXT_OK.match(text, next_pos):
        return False
    if text[term_start] != ".":
        return True
    m = re.search(r"([A-Za-z0-9][A-Za-z0-9.'\-]*)$", text[max(0, term_start - 24) : term_start])
    if not m:
        return True
    tok = m.group(1).lower().rstrip(".")
    nxt = text[next_pos : next_pos + 1]
    at_block_start = term_start - len(m.group(1)) <= 6  # "2.1." / "a." opening a block is an enumerator
    if re.fullmatch(r"\d+(?:\.\d+)*", tok):
        # a number ending a sentence ("... exceed $100. The ...") IS a boundary; only a leading
        # "2.1." style enumerator is not
        return not at_block_start
    if len(tok) == 1 and tok.isalpha():  # initials and "a." enumerators
        prev = re.search(r"([A-Za-z]+)\s+$", text[max(0, term_start - len(m.group(1)) - 16) : term_start - len(m.group(1))])
        if prev and prev.group(1).lower() in _LABEL_NOUNS and nxt.isupper():
            return True  # "... as set out in Exhibit A. The Company ..."
        return False
    if "." in tok:  # u.s., e.g., i.e. - dotted abbreviations never end a sentence here
        return False
    if tok in ABBREV_TERMINAL_OK:
        return nxt.isupper()
    if tok in ABBREV_NEVER:
        return False
    return True


def _sentences(raw: str, s: int, e: int) -> list[tuple[int, int]]:
    text = raw[s:e]
    cuts = [0]
    for m in _TERM.finditer(text):
        if _is_boundary(text, m.start(), m.start() + 1, m.end()):
            cuts.append(m.end())
    cuts.append(len(text))
    spans = []
    for a, b in zip(cuts, cuts[1:]):
        ts, te = _trim(raw, s + a, s + b)
        if ts < te:
            spans.append((ts, te))
    return spans


def _merge_fragments(spans: list[tuple[int, int]], min_chars: int) -> list[tuple[int, int]]:
    if len(spans) <= 1:
        return spans
    out: list[tuple[int, int]] = []
    i = 0
    while i < len(spans):
        s, e = spans[i]
        while e - s < min_chars and i + 1 < len(spans):
            i += 1
            e = spans[i][1]
        out.append((s, e))
        i += 1
    if len(out) > 1 and out[-1][1] - out[-1][0] < min_chars:
        s0, _ = out[-2]
        out[-2] = (s0, out[-1][1])
        out.pop()
    return out


def _windows(raw: str, s: int, e: int, size: int = WINDOW, overlap: int = OVERLAP) -> list[tuple[int, int]]:
    out = []
    p = s
    while p < e:
        q = min(p + size, e)
        if q < e:  # snap back to whitespace
            k = raw.rfind(" ", p + size - 60, q)
            if k == -1:
                k = raw.rfind("\n", p + size - 60, q)
            if k > p:
                q = k
        ts, te = _trim(raw, p, q)
        if ts < te:
            out.append((ts, te))
        if q >= e:
            break
        nxt = max(q - overlap, p + 1)
        k = raw.find(" ", nxt, q)
        p = k + 1 if k != -1 else q
    return out


def _split_oversize(raw: str, s: int, e: int, max_chars: int) -> tuple[list[tuple[int, int]], str]:
    if e - s <= max_chars:
        return [(s, e)], "sentence"
    # (1) cut at ';' enumerators, then re-pack into <= ~800 char parts
    text = raw[s:e]
    cuts = [0] + [m.end() for m in _ENUM_SPLIT.finditer(text)] + [len(text)]
    if len(cuts) > 2:
        parts = []
        for a, b in zip(cuts, cuts[1:]):
            ts, te = _trim(raw, s + a, s + b)
            if ts < te:
                parts.append((ts, te))
        packed: list[tuple[int, int]] = []
        for ps, pe in parts:
            if packed and pe - packed[-1][0] <= 800:
                packed[-1] = (packed[-1][0], pe)
            else:
                packed.append((ps, pe))
        if all(pe - ps <= max_chars for ps, pe in packed):
            return packed, "enum"
        out = []
        for ps, pe in packed:
            out.extend(_windows(raw, ps, pe) if pe - ps > max_chars else [(ps, pe)])
        return out, "window"
    return _windows(raw, s, e), "window"


def segment(doc_id: str, raw: str, *, max_chars: int = MAX_UNIT_CHARS, min_chars: int = MIN_UNIT_CHARS) -> list[Unit]:
    units: list[Unit] = []
    for bs, be, is_head in _structural_blocks(raw):
        if is_head:
            units.append(Unit(Span(doc_id, bs, be, raw[bs:be]), (bs, be), "heading", len(units)))
            continue
        sents = _merge_fragments(_sentences(raw, bs, be), min_chars)
        for s, e in sents:
            parts, kind = _split_oversize(raw, s, e, max_chars)
            for ps, pe in parts:
                units.append(Unit(Span(doc_id, ps, pe, raw[ps:pe]), (bs, be), kind, len(units)))
    return units


def spans_of(units: list[Unit]) -> list[Span]:
    return [u.span for u in units]


def sentence_spans(text: str) -> list[tuple[int, int]]:
    """Sentence boundaries of one paragraph, with the same legal-aware rules as the unit segmenter (Rs. / Pvt. / No. / e.g. do not end a sentence)."""
    return _sentences(text, 0, len(text))
