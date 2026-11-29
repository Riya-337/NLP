"""Check the project's Hindi legal terms against MILPaC (Mahapatra et al., 2025: English-Hindi legal text from Indian Acts, CCI FAQs and IP
guides, checked by legal experts; CC BY-NC-SA 4.0, kept OUTSIDE the repository).

For every forced term in data/i18n/terms_hi.json: in the English sentences that contain it, how often does the expert Hindi use OUR Hindi
word, and which Hindi words does it use instead? A low share means our word is not what Indian legal Hindi uses and deserves a second look.

  python -m src.experiments.hindi_terms_check            # prints a table, writes reports/tables/hindi_terms_check.json
"""
from __future__ import annotations

import json
import math
import re
import sys
from collections import Counter
from pathlib import Path

from src.utils.paths import DATA, TABLES

EXT = Path(r"D:\contract-risk\data_raw\external\milpac")
TERMS = DATA / "i18n" / "terms_hi.json"
_DEV = re.compile(r"[\u0900-\u097f]+")
_SKIP = set("के की का को में से है हैं और या एक यह वह पर तो भी इस उस जो कि लिए द्वारा गया गई गए होगा होगी होता होती नहीं तथा अथवा ऐसे ऐसा ऐसी किसी कोई सभी वाले वाली वाला जाएगा जाएगी जा सकता सकती सकते हो करने किया की".split())


def load_pairs() -> list[tuple[str, str]]:
    import pandas as pd

    out: list[tuple[str, str]] = []
    for f in sorted(EXT.glob("*.xlsx")):
        df = pd.read_excel(f)
        hi = df[df.tgt_lang.astype(str).str.upper().eq("HI")]
        for s, t in zip(hi.src.astype(str), hi.tgt.astype(str)):
            s, t = re.sub(r"\s+", " ", s).strip(), re.sub(r"\s+", " ", t).strip()
            if 3 <= len(s.split()) <= 120 and t:
                out.append((s, t))
    return out


def hindi_tokens(t: str) -> list[str]:
    return [w for w in _DEV.findall(t) if len(w) > 2 and w not in _SKIP]


def stem(w: str) -> str:
    """Crude Hindi stem: cut the common case endings so that 'मध्यस्थता' / 'मध्यस्थों' / 'मध्यस्थ' count as the same word."""
    return re.sub(r"(ों|ें|ीय|ता|ती|ते|ाओं|ाएँ|ा|े|ी|ो)$", "", w) if len(w) > 4 else w


def check(pairs: list[tuple[str, str]], terms: list[dict], top: int = 4) -> list[dict]:
    doc_freq: Counter = Counter()
    for _, hi in pairs:
        doc_freq.update(set(stem(w) for w in hindi_tokens(hi)))
    n = len(pairs)
    rows = []
    for t in terms:
        rx = re.compile(r"\b(?:" + t["pattern"] + r")\b", re.I)
        ours = [stem(w) for w in hindi_tokens(re.sub(r"\(.*?\)", "", t["hi"]))]
        hit = [(s, h) for s, h in pairs if rx.search(s)]
        if not hit:
            rows.append({"term": t["pattern"], "ours": t["hi"], "n": 0})
            continue
        with_ours = sum(1 for _, h in hit if any(o in {stem(w) for w in hindi_tokens(h)} for o in ours))
        c: Counter = Counter()
        for _, h in hit:
            c.update(set(stem(w) for w in hindi_tokens(h)))
        # words the expert Hindi uses with this English term much more than in general (log-odds, so rare filler is ignored)
        scored = sorted(((math.log((cnt / len(hit)) / ((doc_freq[w] + 1) / n)), w, cnt) for w, cnt in c.items() if cnt >= max(3, 0.15 * len(hit))), reverse=True)
        rows.append({"term": t["pattern"], "ours": t["hi"], "n": len(hit), "share_using_ours": round(with_ours / len(hit), 2),
                     "expert_words": [(w, cnt) for _, w, cnt in scored[:top]]})
    return rows


def main() -> int:
    if not EXT.exists():
        print("MILPaC is not downloaded:", EXT)
        return 1
    pairs = load_pairs()
    terms = json.loads(TERMS.read_text(encoding="utf-8"))["terms"]
    rows = check(pairs, terms)
    print(f"{len(pairs)} expert English-Hindi pairs; {len(terms)} of our forced terms\n")
    print(f"{'English term':45s} {'n':>4s} {'ours used':>10s}  our Hindi  |  words the expert Hindi uses with it")
    for r in rows:
        if r["n"] == 0:
            print(f"{r['term'][:44]:45s} {0:4d} {'-':>10s}  {r['ours']}  |  (not in the data)")
        else:
            print(f"{r['term'][:44]:45s} {r['n']:4d} {r['share_using_ours']:10.0%}  {r['ours']}  |  " + ", ".join(f"{w}({c})" for w, c in r["expert_words"]))
    TABLES.mkdir(parents=True, exist_ok=True)
    (TABLES / "hindi_terms_check.json").write_text(json.dumps({"pairs": len(pairs), "rows": rows}, ensure_ascii=False, indent=1), encoding="utf-8")
    return 0


if __name__ == "__main__":
    sys.exit(main())
