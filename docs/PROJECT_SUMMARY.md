# Clause Risk Lab: project summary

An NLP project that helps people in India review a contract or Terms of Service before signing. It flags clauses that may work against the reader and,
for each flag, shows the **exact words** from the document, a **plain-language reason** limited to what those words say, and **Indian-law review pointers**.
The research question: does the explanation actually follow from the quoted words? Groundedness (the quote exists) is not faithfulness (the reason follows).

## NLP and backend

| Area | What it is |
|---|---|
| Data model | Every prediction is a character span into the raw text; offsets are checked at each boundary. Unfair-ToS (consumer terms) and CUAD (commercial contracts), splits pinned and asserted disjoint. |
| Segmentation | Structural blocks → legal-aware sentences (Inc., No., Sec., **Rs., Pvt., Smt., Sl. No.**) → 400/100-character windows. |
| System A, TF-IDF + logistic regression | Word and character n-grams, per-label regularisation and thresholds, exact `coef × x` rationales (tested equal to scikit-learn), Platt calibration. |
| System B, Legal-BERT | Multi-label classifier (weighted/focal loss, learning-rate sweep, early stopping), own Gauss–Legendre Integrated Gradients (completeness-tested, cross-checked against Captum) and attention rollout. CUAD span extraction is implemented, not trained. |
| System C, prompted LLM | Zero-shot, retrieved examples, verification pass; JSON output, response cache, quote grounding. Off by default; not evaluated at scale. |
| Evidence grounding | Exact → normalised → fuzzy → fail; the tier mix per system is a reported result. |
| Explanations | 20 hand-written templates; facts (amounts incl. ₹/Rs./lakh/crore, periods, places) are copied from the span; they hedge when the span lacks the facts; pre-screens for numbers, names, polarity, banned phrases, length, reading level. |
| Evaluation | Macro-F1 first (both empty-class conventions), AUPRC, calibration; document-level bootstrap, paired tests, Holm; comprehensiveness/sufficiency at matched budgets with a random control. |
| Human study kit | Frozen, hashed codebook; blinded stratified sample (50 main + 10 pilot, TF-IDF vs Legal-BERT, ~40% from the Indian sample); pilot gate α ≥ 0.6; overlap, solo split, adjudication; Krippendorff α, Cohen κ; unblinded analysis incl. public-vs-Indian. |

## India-specific

* **Indian-law lens** (`data/india/lens.json`): 10 curated pointers with who each applies to, what differs elsewhere, what to check, and a verification status (7 of 10 still "to verify").
* **12 rule cues**: governing law, named courts, arbitration seat and one-sided appointment, stamp duty, GST, indemnity, force majeure, delay penalties, Indian statute references. Their evidence is the matched text, so grounding is exact.
* **Indian test sample** tooling and `fresh_eval`: measures how much US/EU-trained models lose on Indian text. No documents are annotated yet.
* Two fictional Indian sample documents (consumer ToS, government works contract).

## Languages and machine translation

* **English · Simple English · हिन्दी**, switched live. Hand-written parallel templates, label and family names, law pointers, cue notes (`src/i18n`), with facts copied verbatim from the span (tested: no number appears that is not in the quote). Simple English averages grade ≈5 against ≈7. A **word helper** explains ~30 legal terms in the quote. Not reviewed by a lawyer.
* **Offline machine translation** (`src/mt`): **NLLB-200 600M** (Hindi only: the nine other languages it can write were removed because nothing here could check them; non-commercial licence) as the default, packed to int8 (1.6 GB; the 2.5 GB original was deleted after packing, 1–3 s per sentence), with `Helsinki-NLP/opus-mt-en-hi` (Marian, 75 M parameters, 306 MB, Hindi only) as the *Light* option; for a quote or a whole clause. Each model runs in its own worker process, started on demand and ended when idle (NLLB ≈1.9 GB while alive, the small model ≈0.95 GB, 0 after; the server stays ≈320 MB), one model at a time, cached per language, input capped. A numeral guard checks every result (an unmasked output that changed a figure is retranslated with masking; a dropped figure is put back and flagged). Evaluated (`mt_eval`, 153 pairs vs the hand-written Hindi): **NLLB chrF 43.4** (0% of sentences with a lost number) against **33.5** for the small model (31.1 raw, 2.6% lost). Masking amounts/dates/Acts/places and forcing ~20 Hindi legal terms helped the small model (+2.4) but not NLLB (43.4 raw vs 41.8), so it is on for the small model only. For the small model int8 was 25% faster, −0.6 chrF and saved no memory (fp32 default); for NLLB fp32 needs ≈2.5 GB, bf16 took 20–45 s per sentence, so it ships as packed int8. The references are the author's own Hindi (153 sentence pairs).
* **Language layer** (`src/nlp`): a plain-English converter for the contract's own sentences with safety checks (numbers, names, negations; falls back to the original), a trilingual unclear-wording detector (23 phrases with a meaning and a question to ask), reading level before and after (Flesch-Kincaid, own syllable rule instead of textstat/NLTK, checked against it: 91% of words identical, grade shift +0.06), and a check of the Hindi legal terms against MILPaC (expert English-Hindi legal text). spaCy stays for sentences, lemmas and the entity pre-screen, imported without PyTorch (server RAM 691 MB → 320 MB). NLTK, textstat, the Qwen weights and the old frontend were removed as unused.
* **Every interface string** is in one typed catalog in Simple English and Hindi (`frontend/src/lib/messages.ts`); a test fails when text bypasses it or a translation is missing.

## Running lightly

Below-normal priority; TF-IDF (CPU) is the default; Legal-BERT loads on first use and is released after two idle minutes (CPU option); the local LLM is opt-in; the translation model runs in a worker process that exists only while you translate and for the idle limit after; torch threads capped. Nothing trains in the app, and nothing more was trained for this scope.

## Frontend (React, TypeScript, Vite; hand-built SVG charts; no UI or chart libraries)

* **Analyse**: paste/drop .txt/.pdf/.docx, four samples, auto document type with an out-of-domain warning, India lens switch, results streaming per system with skeleton cards. How-it-works strip. **Review summary** (counts by family, "start with these", no grade). Highlighted verbatim evidence with a minimap. Cards with a "✓ quote verified" stamp, three plain-language slots, family icon + colour, India rule cards, law-pointer blocks with status and "may not apply to this kind of document". Reviewer setting (Thorough/Balanced/Strict) with measured precision/recall, highlight length, review states that persist, counterfactual probe, keyboard shortcuts (`j k r l d Esc`), Markdown/JSON/print export **in the chosen language**.
* **Translate / Listen / word helper / text size / also-show-English**; Findings · Document · Filters tabs on phones; the top bar wraps on tablets.
* **Results** (every table from stored runs, an "Indian sample" card), **Indian sample** (annotation workspace), **Faithfulness study** (protocol, blinded annotate, agreement, adjudication, results), **Method** (what the numbers mean; limitations).
* Design: ivory/navy/brass, serif headings, small-caps labels, light and dark; notes and sources in `FRONTEND_DESIGN_NOTES.md`.

## Headline results (see the Results page for tables and intervals)

Unfair-ToS test: TF-IDF macro-F1 0.773, Legal-BERT 0.779 (difference not significant, p = 0.78). Exact TF-IDF rationales beat Integrated Gradients, which beat attention rollout (≈ random). CUAD (TF-IDF) unit-level macro AUPRC 0.439. Cross-dataset transfer is partly narrow and uneven by clause type.

## Bugs found by testing and fixed late

* The sentence splitter treated "Rs." as a sentence end, cutting "Rs. 1,000" in half (affected analysis and translation of Indian contracts).
* Amounts in rupees/lakh/crore were not recognised by the explanation facts; a leading preposition leaked into periods ("on 30 days").
* The browser translator could hang the Translate button forever; phone and tablet layouts overflowed; wide tables pushed pages sideways.
* An int8-saves-memory assumption in the translation engine was disproved by measurement and removed.
* "Released when idle" was not true at first: dropping the model inside the server left its memory unchanged (962 MB before and after), so translation moved to a worker process that ends; the registry's thread-limit and clean-up steps were also importing PyTorch into the server (≈360 MB) and no longer do.

## Not done, and why

No full LLM evaluation; CUAD span extraction untrained (the app uses TF-IDF for commercial contracts); Legal-BERT has 2 seeds; IndicTrans2 (the best Indic model) was not used because it needs remote code; no real Indian documents are annotated and no human study has been run. Those need your documents and your annotators, or more disk/memory.

## What only you can do

1. Annotate ~12 Indian documents → `fresh_eval` → `aggregate`.
2. Freeze the codebook, run `collect_utos_preds`, build and annotate the ~60-item study with a second person.
3. Have a lawyer check the 7 "to verify" pointers; test the Hindi wording yourself: `src/i18n/hindi.py`, `names.py`, `data/india/i18n.json`, `data/i18n/*.json`.
4. User-test the interface with real readers.
