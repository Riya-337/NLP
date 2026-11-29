"""Is our small syllable rule close enough to a dictionary-based counter to replace it?

The app counts syllables with a ~10-line rule (src/nlp/readability.py) instead of the textstat library, because textstat
downloads NLTK's CMU pronouncing dictionary the first time it runs and keeps it in memory. This script is the evidence:
on the words of this project's own texts (sample documents, 446 real terms-of-service snippets when they are present, and
the app's explanations) it compares the two counters word by word and compares the Flesch-Kincaid grade they give.

It needs textstat (+ NLTK's cmudict), which are NOT project requirements any more. To repeat the check:

  pip install textstat            # brings NLTK; the dictionary is downloaded on first use
  python -m src.experiments.syllable_check
  pip uninstall -y textstat nltk  # and delete %APPDATA%\\nltk_data

The result is kept in reports/tables/syllable_check.json.
"""
from __future__ import annotations

import json
import re
import sys

from src.nlp.readability import _counts, fk_grade, syllables
from src.utils.paths import TABLES

EXT = r"D:\contract-risk\data_raw\external\plain_english"  # optional (see scripts/download_*): real ToS snippets


def corpus() -> dict[str, list[str]]:
    from pathlib import Path

    from src.explain.generate import explain_text
    from src.i18n.probes import SPANS
    from src.serve import samples

    docs = [getattr(samples, n) for n in ("INDIA_CONSUMER", "INDIA_GOVERNMENT", "CONSUMER", "COMMERCIAL")]
    tos: list[str] = []
    for f in ("tosdr_annotated_v1", "tldrlegal_v1"):
        p = Path(EXT) / f"{f}.json"
        if p.exists():
            tos += [v["original_text"] for v in json.loads(p.read_text(encoding="utf-8")).values()]
    expl: list[str] = []
    for label, span in SPANS.items():
        ex = explain_text(label, span)
        expl += [ex.text, " ".join(ex.i18n["simple"].values())]
    return {"sample documents": docs, "real terms-of-service snippets": tos, "app explanations": expl}


def main() -> int:
    try:
        import textstat
    except ImportError:
        print("textstat is not installed (it is not a project requirement any more). See this file's docstring to repeat the check.")
        return 1
    groups = corpus()
    texts = [t for g in groups.values() for t in g]
    words = sorted({w for t in texts for w in re.findall(r"[A-Za-z][A-Za-z'-]*", t)}, key=str.lower)
    ref = {w: max(1, int(textstat.syllable_count(w))) for w in words}
    exact = sum(syllables(w) == ref[w] for w in words) / len(words)
    within1 = sum(abs(syllables(w) - ref[w]) <= 1 for w in words) / len(words)
    # the same word, counted as "hard" (3+ syllables) by both?
    hard = sum((syllables(w) >= 3) == (ref[w] >= 3) for w in words) / len(words)
    # Flesch-Kincaid grade of every text of 12+ words with OUR sentence count and each counter's syllables: the difference is the syllable rule alone
    syl_diff, full_diff = [], []
    for t in texts:
        ws = re.findall(r"[A-Za-z][A-Za-z'’-]*", t)
        if len(ws) >= 12:
            n, s, ours = _counts(t)
            theirs = [ref.get(w, max(1, int(textstat.syllable_count(w)))) for w in ws]
            syl_diff.append(11.8 * (sum(ours) - sum(theirs)) / n)
            full_diff.append(fk_grade(t) - float(textstat.flesch_kincaid_grade(t)))

    def stat(x: list[float]) -> dict:
        return {"mean": round(sum(x) / len(x), 2), "mean_abs": round(sum(abs(v) for v in x) / len(x), 2), "max_abs": round(max(abs(v) for v in x), 2)}

    out = {
        "distinct_words": len(words), "texts_compared": len(syl_diff),
        "same_count": round(exact, 3), "within_one_syllable": round(within1, 3), "same_hard_word_decision": round(hard, 3),
        "fk_difference_from_the_syllable_rule_alone": stat(syl_diff),
        "fk_difference_ours_minus_textstat_whole_pipeline": stat(full_diff),
        "corpus": {k: len(v) for k, v in groups.items()},
        "note": "The second difference also contains the sentence splitter (ours knows 'Rs. 500' and 'Pvt. Ltd.' are not sentence ends; textstat's does not), so it is larger than the effect of the syllable rule alone.",
    }
    TABLES.mkdir(parents=True, exist_ok=True)
    (TABLES / "syllable_check.json").write_text(json.dumps(out, indent=1), encoding="utf-8")
    print(json.dumps(out, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
