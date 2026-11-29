# Clause Risk Lab — evidence-grounded contract clause risk detection

One pipeline that takes a contract, flags clauses that may disadvantage the weaker party, and returns for each
flag **a verbatim source span** and **a plain-language reason** — then measures whether the reason actually
follows from the span.

It implements the plan in *Evidence-Grounded Contract Clause Risk Detection — Implementation Plan* end to end:
three systems compared on two datasets, an evidence-grounding layer shared by all of them, constrained
explanations with automatic pre-screens, a rigorous evaluation (multi-seed, document-clustered bootstrap, paired
tests, Holm correction), the full tooling for the manual faithfulness study and an Indian test sample,
and a web app for reviewing a contract with all of it.

It is scoped as a **college project with an India focus**: the models are trained once on public (US/EU) data and are then
used without further training; the Indian side is an *Indian-law review lens* (pointers, not verdicts), India-specific rule cues,
two Indian sample documents, and an annotation tool + evaluation that measures how well the US/EU-trained detectors transfer to
Indian Terms of Service and government contracts. See [docs/INDIA_SCOPE_REVIEW.md](docs/INDIA_SCOPE_REVIEW.md) for the reasoning.

> **Not legal advice.** The system flags patterns; it does not assess whether a clause is lawful or enforceable.

---

## What is in the box

| Area | What it does |
|---|---|
| **Span-first data model** | `Span` / `Prediction` / `GoldSpan` (`src/schema.py`). Every prediction carries character offsets into the *raw* text; `Span.check()` is asserted at every boundary. |
| **Segmentation cascade** | structural blocks → legal-aware sentences (Inc., Corp., No., Sec., "Exhibit A.", leading `2.1.`) → 400/100-char window fallback. Segmentation **ceiling** against CUAD gold is reported. |
| **System A – TF-IDF** | word 1–2 + char_wb 3–5, one-vs-rest logistic regression, C swept per label, per-label thresholds on dev, LR vs SGD chosen on dev. Rationales are **exact** (`coef × x`), mapped to characters by an offset-aware analyser that is tested to equal scikit-learn's. |
| **System B – (Legal-)BERT** | multi-label classifier on Unfair-ToS (BCE+pos_weight *or* focal, lr sweep, early stopping on dev macro-F1) with Integrated-Gradients and attention-rollout rationales; extractive QA on CUAD (512-token windows, stride 256, Atticus descriptions as questions, null-threshold sweep, same-document negative sampling). |
| **System C – prompted LLM** | structured JSON output, conditions C1 zero-shot / C2 +8 retrieved demos / C3 +verification pass, SHA-256 response cache, run-index–shuffled label order, cost ledger. Works with the Anthropic API **or** a local open-weights model. |
| **Grounding layer** | `ground()`: exact → normalised (offsets mapped back) → fuzzy (`rapidfuzz`, snapped to words) → fail. The tier distribution per system is a *result*, not a log line. |
| **Explanations** | four slots, ≤ 60 words: template-fixed claims, facts filled **only** from the evidence span; if the span lacks the facts the explanation *hedges* instead of over-claiming. Pre-screens: numerals, entities, polarity, legal-advice phrases, length, reading level. |
| **Evaluation** | macro-F1 first with per-label support; both empty-class conventions; AUPRC; ECE + reliability; CUAD span-level AUPR / P@80%R; comprehensiveness/sufficiency at matched budgets (+AOPC, random control); cluster bootstrap CIs; paired bootstrap; Holm. |
| **India lens** | `data/india/lens.json`: curated pointers to Indian provisions (Contract Act ss. 27, 28, 74; Consumer Protection Act; Arbitration Act; Copyright Act s. 19; DPDP Act; stamp duty; Art. 299) attached to flagged clauses. Each entry says **who it applies to** (consumer / employee / business-to-business / government), the contrast with **elsewhere**, what a reviewer should **check**, and how well the entry itself is sourced (`verified-secondary`, `verified-definition`, `to-verify`). Shown separately from the generated explanation and worded as *review pointers*, never as enforceability verdicts. |
| **India rule cues** | twelve regex cues (governing law / courts / arbitration seat and one-sided arbitrator appointment / stamp duty / GST / indemnity / force majeure / liquidated damages / Indian statute citations) whose evidence **is the matched text itself**, so grounding is trivially exact. They add no model and no compute. |
| **Languages & reading level** | **English · Simple English · हिन्दी**, switched live in the top bar (nothing is re-analysed). Not machine translation: hand-written parallel versions of the 20 explanation templates, the label/family names, the Indian-law pointers and the India cues (`src/i18n/`, `data/india/i18n.json`), with amounts, places and periods copied verbatim from the span (tested: no number appears that is not in the quote). A **word helper** underlines legal terms in the quote and explains them in the chosen language (`data/i18n/glossary.json`); the quote itself is never altered. Optional **on-device quote translation** into other Indian languages uses the browser's own translator when it has one (nothing leaves the machine). The Hindi wording has **not been reviewed by a native speaker or a lawyer**. |
| **Offline machine translation** | A real MT model, kept light (`src/mt/`). **NLLB-200 600M** (Meta; ten Indian languages: Hindi, Marathi, Bengali, Tamil, Telugu, Gujarati, Kannada, Malayalam, Punjabi, Urdu) is the default where installed; the small `opus-mt-en-hi` (306 MB, Hindi only) is the *Light* option and the fallback. It translates a **quote or a whole clause** on this machine, CPU only. Each model runs in **its own worker process**, started only when you press *Translate* and **ended after the idle limit**: measured, NLLB holds ≈1.9 GB while alive and the small model ≈0.95 GB, both 0 after exit, while the app server stays at ≈60 MB (freeing the model inside the server did not return its memory to Windows, which is why it is a process). NLLB is stored as a **packed int8 file** (1.67 GB; a one-time 20 s conversion done layer by layer from the memory-mapped checkpoint, because loading it in fp32 needs ≈2.5 GB and bf16 took 20–45 s per sentence on this CPU); translation takes 1–3 s per sentence. Results are cached per language; input is capped at 2,000 characters; the output is always labelled machine translation. Measured by `mt_eval` against the hand-written Hindi (153 sentence pairs, a weak reference): **chrF 43.4 for NLLB vs 33.5 for the small model** (31.1 raw). Masking amounts/dates/statute names/places and forcing ~20 legal terms **helped the small model (+2.4 chrF) but not NLLB (43.4 raw vs 41.8 masked)**, so it is on for the small model and off for NLLB; a numeral guard checks every result and, if an unmasked NLLB output changed a figure, the text is **translated again with masking**; a figure the model drops is put back from the original in a bracketed note and flagged. No lost number in 153 pairs for NLLB (0%; the small model raw: 2.6%). Both scores are modest evidence: the reference is the author's Hindi, not a native speaker's, and the long "exclusive jurisdiction" clause still comes out clumsy. Tamil and the other languages were run end to end but not scored (no reference text). Other languages are also available through the browser's own on-device translator when it has one. |
| **Human study kit** | frozen & hashed codebook, stratified blinded sample (scaled down: TF-IDF vs Legal-BERT, 25 items each = 13 TP / 8 FP / 4 rare, plus 10 pilot; about 40% drawn from the Indian sample once it exists), pilot gate (α ≥ 0.6), 20-item overlap + solo split, adjudication, Krippendorff α (validated on the textbook example) / Cohen κ, unblinded analysis incl. human-vs-automatic Spearman and public-vs-Indian breakdown. |
| **Indian test sample** | an annotation workspace for ~12 Indian documents (consumer ToS of platforms operating in India, plus government model contracts such as CPWD/MoRTH/GeM general conditions) + `fresh_eval` (public-split vs Indian-sample macro-F1 per system, with a per-document-kind breakdown). The gap is the answer to “how much does US/EU training cost on Indian text?”. |
| **Web app** | review workspace with an Indian-law lens switch, counterfactual probe, system comparison, results dashboard, study and Indian-sample tools (below). |

## The app

```
python -m src.serve.app          # http://127.0.0.1:8000   (serves the built frontend)
```

* **Analyse** — paste / drop `.txt` `.pdf` `.docx`. The document is segmented and run through the systems you pick; results stream in as each finishes.
  * highlighted verbatim evidence in the document, a minimap, per-family counts, keyboard triage (`j k r l d`);
  * **reviewer setting** *Thorough / Balanced / Strict* — nested operating points tuned on held-out data, with the measured precision/recall promised in plain words;
  * **evidence length** 10 / 20 / 30 / 50 % (the matched-budget rationales), switchable live;
  * **every quote is re-verified in your browser** against the document; the LLM's mis-quotes are flagged;
  * **counterfactual probe** — remove the highlight (or *your own selection*) and re-score: comprehensiveness / sufficiency for that one finding;
  * **compare systems**, “only where all systems agree”, review states (reviewed / needs a lawyer / dismissed) that persist, and Markdown / JSON / print export;
  * **out-of-domain warning** when a document resembles the other training corpus;
  * **Review lens** — *Indian law* (default) / *none*: rule cues and Indian-law pointers appear next to each finding, with a note when a pointer may not apply to this kind of document (e.g. a consumer-law pointer on a government contract);
  * a **Review summary** first (ToS;DR-style key points, Polisis-style visual): how many clauses, in which risk families, and the three to read first — deliberately **no overall grade**, which would be an invented measure;
  * **🔊 Listen** reads the summary and each explanation aloud with the device's own voice (Web Speech API; hidden when there is no voice for the language);
  * **Translate** a quote or a whole clause (offline Hindi model, or the browser's translator for other languages), **text size** A/A/A, and a **word helper** for legal terms;
  * on phones the three panes (Findings · Document · Filters) become tabs; wide tables scroll inside their own box;
  * four sample documents: a US-style SaaS agreement, a consumer ToS, a fictional Indian platform ToS and a fictional Indian civil-works contract (all written for this project).
* **Results** — every table and figure from `reports/tables/summary.json`; “not run yet” cards show the exact command for anything missing.
* **Faithfulness study** and **Indian sample** — the annotation tools (keyboard-driven, forced completion, blinded).
* **Method** — what each number means, and the limitations.

## Setup on macOS (Apple Silicon)

```bash
# keep the environment OUT of iCloud-synced folders (Desktop/Documents): iCloud evicts files and imports then stall
uv venv ~/.venvs/clause-risk --python python3.11
uv pip install --python ~/.venvs/clause-risk/bin/python -r requirements.txt
ln -s ~/.venvs/clause-risk .venv
.venv/bin/python -m src.data.download && make light PY=.venv/bin/python
```

* Legal-BERT and the local LLM use the Apple GPU (MPS) automatically. On an 8 GB Mac, run one model job at a time and close Docker.
* Local LLM on a small model: `CRISK_LOCAL_LLM=Qwen/Qwen2.5-1.5B-Instruct CRISK_LLM_PREFILL=0 CRISK_LLM_BS=1 python -m src.experiments.llm_utos --condition C1 --n 200`
  (`CRISK_LLM_PREFILL=0` is needed for 1.5B models: with the JSON prefill they answer `{}` for every clause.)
* `scripts/train_app_bert.py` retrains only the checkpoint the app serves, without changing the reported results.

## Setup (Windows; the project lives in OneDrive, so heavy things live elsewhere)

```powershell
# 1. environment (any location outside OneDrive; D:\contract-risk is what the scripts assume if D: exists)
python -m venv D:\contract-risk\venv
D:\contract-risk\venv\Scripts\python -m pip install torch==2.5.1 --index-url https://download.pytorch.org/whl/cu124
D:\contract-risk\venv\Scripts\python -m pip install -r requirements.txt
D:\contract-risk\venv\Scripts\python -m pip install https://github.com/explosion/spacy-models/releases/download/en_core_web_sm-3.8.0/en_core_web_sm-3.8.0-py3-none-any.whl

# 2. keep multi-GB folders out of OneDrive (junctions)
New-Item -ItemType Junction data\raw      -Target D:\contract-risk\data_raw
New-Item -ItemType Junction artifacts     -Target D:\contract-risk\artifacts
New-Item -ItemType Junction frontend\node_modules -Target D:\contract-risk\node_modules   # re-create after any `npm install`

# 3. data (immutable afterwards) and frontend
python -m src.data.download
cd frontend; npm install; npm run build; cd ..
```

`CRISK_HOME` overrides where the Hugging-Face cache goes; `CRISK_ANNOTATIONS` redirects the annotation store
(used by `scripts/seed_demo_study.py` to try the study UI on synthetic items without touching real data).

## Reproduce the experiments

`make all` where `make` exists; otherwise run the commands from the `Makefile`. Commands are grouped by cost —
**the app needs none of the heavy ones**; it only loads models that are already trained.

```powershell
# light (CPU, minutes) ------------------------------------------------------------------------------------------
python -m pytest tests -q                                 # 151 tests: offsets, splits, metrics, IG, study protocol, India lens, languages ...
python scripts/download_mt.py nllb                        # OPTIONAL: NLLB-200 (2.5 GB, non-commercial licence) + one-time int8 packing; or no argument for the 306 MB Hindi-only model
python -m src.experiments.mt_eval --model nllb --modes int8   # MT quality and memory vs the hand-written Hindi  (~12 min; --model marian-hi ~4 min)
python -m src.experiments.fresh_eval                      # Indian sample: public-split vs Indian-text macro-F1 (after you annotate ~12 documents)
python -m src.experiments.collect_utos_preds              # candidate pool for the faithfulness study (CPU; ~8 s TF-IDF, ~5 min Legal-BERT evidence)
python -m src.experiments.tfidf_utos                      # System A on Unfair-ToS                      (~2 min)
python -m src.experiments.tfidf_cuad                      # segmentation ceiling + unit baseline, CUAD  (~4 min)
python -m src.experiments.transfer                        # cross-dataset transfer, TF-IDF              (~2 min)
python -m src.experiments.refresh_operating               # nested reviewer presets from stored dev predictions
python -m src.experiments.aggregate                       # -> reports/tables/summary.json

# moderate (one GPU job, ~5 min) ---------------------------------------------------------------------------------
python -m src.experiments.faith_utos                      # comprehensiveness / sufficiency, pre-screens

# heavy: GPU, tens of minutes to hours — OPTIONAL, each has a condensed form -----------------------------------
python -m src.experiments.bert_utos --sweep               # 6 configs x ~8-12 min   (the selected config is already in artifacts/)
python -m src.experiments.bert_utos --final --quick --seeds 3    # extra seeds, <=6 epochs each; add BERT-base for the ablation
python -m src.experiments.bert_cuad --condensed           # QA: ~6000 windows, 1 epoch, 30 test contracts  (~20 min)
python -m src.experiments.bert_cuad --neg-ratio 5 --epochs 2     # the fuller QA run (~1.5 h)
python scripts/download_llm.py                            # only without ANTHROPIC_API_KEY (6 GB local Qwen2.5-3B-Instruct)
python -m src.experiments.llm_utos --condition C1 --n 200 # a small LLM run; the full set is hours on a laptop GPU
```

Long jobs: `python scripts/jobq.py <name> -- <module> [args] -- <module> ...` runs them sequentially at **below-normal
priority** with logs in `reports/logs/`. **One GPU job at a time**: two CUDA jobs on an 8 GB card thrash and slow each other >10×.

## Running lightly (resource use)

Training is a one-off; **using the app does not train anything** and is deliberately cheap:

| | default | knob |
|---|---|---|
| server process priority | below normal | — |
| TF-IDF (the default system) | CPU only, ~1-3 s for a contract, models stay resident (~0.5 GB RAM) | — |
| Legal-BERT | loaded on first use, **released after 2 idle minutes** | `CRISK_IDLE_UNLOAD_S`, `CRISK_DEVICE=cpu` (no GPU memory at all) |
| torch CPU threads | 4 | `CRISK_THREADS` |
| offline translation model (≈0.95 GB, in a separate worker process) | **started only when you press Translate, ended after the same idle time** (memory fully returned; the server stays ≈60 MB); one language at a time; off with `CRISK_ENABLE_MT=0` | `CRISK_IDLE_UNLOAD_S`, `CRISK_THREADS` |
| local LLM (~6 GB) | **off** — opt in | `CRISK_ENABLE_LLM=1` (an `ANTHROPIC_API_KEY` backend is always allowed: it uses no local compute) |
| analysis of a 230k-char contract | ~3 s (TF-IDF) | — |

The shipped models were trained once; nothing in the app retrains them. If a machine is too small for the encoders at all, the
app still works with TF-IDF alone.

Every run writes `reports/runs/<run_id>/manifest.json` (config, library versions, model version string, all four
seeds, wall-clock, metrics). Splits are pinned in `data/splits/*.json` and asserted disjoint on every load.

## Committing to GitHub

What goes in the repository is small (a few MB): source, tests, the curated data (`data/india`, `data/i18n`, `data/splits`), docs, and the
small result tables. What stays out (see `.gitignore`): checkpoints and caches (`artifacts/`, a junction to the data drive), raw datasets,
`node_modules`, the built frontend, logs, the 9 MB prediction dumps, **the translation models** (~2 GB in `<CRISK_HOME>/mt`), and the
annotators' working files (the study key, blinded items and labels would unblind the study).

After cloning: `pip install -r requirements.txt`, `python -m src.data.download`, then `make light` (CPU, ~6 min) trains the TF-IDF system, and
`python scripts/download_mt.py` (small Hindi model, 306 MB) or `python scripts/download_mt.py nllb` (2.5 GB, then a one-time packing step) fetch the optional translation models. Legal-BERT checkpoints (~1 GB each) are not in the repo: either
re-train (`make heavy-quick`) or share the selected checkpoint through a GitHub Release / cloud drive and unzip it into `artifacts/bert_utos/`.
`frontend/dist` is rebuilt with `cd frontend && npm install && npm run build` (do `npm install` before re-creating the `node_modules` junction).

## Layout

```
configs/prices.yaml        token prices (empty on purpose: the cost ledger never invents numbers)
data/{raw,interim,processed,splits,annotations}
src/schema.py              Span / Prediction / GoldSpan — the only types that cross modules
src/data/                  loaders, segmentation, alignment, negative sampling, splits, label taxonomy
src/models/                tfidf.py  bert.py  bert_qa.py  llm.py  llm_client.py  calibration.py
src/evidence/              ground.py (the validator)  select.py (evidence windows)
src/i18n/                  hand-written Simple English + Hindi: templates, names, India pointers, glossary, probe spans
src/mt/                    offline machine translation (lazy, cached, protected spans, numeral guard)
src/india/                 the Indian-law lens and the rule cues
src/explain/               facts.py  templates.py  generate.py  prescreen.py
src/eval/                  detection.py  spans.py  faithfulness.py  stats.py  report.py
src/study/                 sampling.py  store.py  analysis.py  fresh.py  iaa.py
src/experiments/           one module per experiment + aggregate.py
src/serve/                 FastAPI app, pipeline, registry, ingestion, domain detector
frontend/                  Vite + React + TypeScript (no UI/chart libraries)
scripts/                   jobq.py (job runner)  download_llm.py  download_mt.py  seed_demo_study.py
reports/{tables,figures,runs,logs}
tests/
```

## Results snapshot (what was actually run; full tables in the app → Results, or `reports/tables/summary.json`)

**Unfair-ToS test (n = 1,607, document-cluster bootstrap, 95% CIs).** Macro-F1 leads; both empty-class conventions are printed.

| System | seeds | macro-F1 | micro-F1 (+empty class) | micro-F1 (8 types) | macro AUPRC |
|---|---|---|---|---|---|
| TF-IDF + LR (exact rationales) | 1 | 0.773 [0.709, 0.825] | 0.952 | 0.748 | 0.843 |
| Legal-BERT, focal γ=2, lr 3e-5 | 2 | 0.779 ± 0.009 [0.715, 0.829] | 0.954 | 0.763 | 0.861 |
| *published (LexGLUE, 5-seed means)* | | *TF-IDF+SVM 0.788 · Legal-BERT 0.830* | *0.954 · 0.960* | | |

Paired bootstrap, same resampled documents: Legal-BERT − TF-IDF macro-F1 = **+0.007**, Legal-BERT wins in **61%** of resamples
(p = 0.78) — **no significant difference**. Legal pre-training barely moved the needle here, which the plan flagged as a likely and
reportable outcome. Seed variation is only characterised over 2 seeds (see deviations). Per-label supports are 7–38, so per-label
numbers are descriptive.

**Automatic faithfulness (true positives, matched budgets 10/20/30/50% of words, AOPC):**

| Rationale | comprehensiveness ↑ (random) | sufficiency ↓ (random) |
|---|---|---|
| TF-IDF, exact `coef × x` | **0.533** (0.185) | **0.004** (0.492) |
| Legal-BERT, Integrated Gradients | 0.497 (0.232) | 0.223 (0.577) |
| Legal-BERT, attention rollout | 0.201 (0.232) | 0.577 (0.577) — *no better than random* |

**CUAD (TF-IDF, 33 clause categories):** segmentation ceiling — every gold span recoverable, oracle IoU **0.923**; unit-level macro AUPRC
**0.439** (95% CI 0.405–0.506, resampling contracts). Extractive QA is implemented but not trained here (see deviations).

**Cross-dataset transfer (TF-IDF, zero-shot AUPRC, transfer vs in-domain):** liability CUAD→ToS 0.600 vs 0.775 and ToS→CUAD 0.485 vs 0.709;
termination CUAD→ToS 0.485 vs 0.788 and ToS→CUAD 0.255 vs 0.536. Transfer is partly narrow and uneven — shared “in no event shall … be
liable” boilerplate transfers well, termination language much less.

**What the app costs** (measured on the 8 GB laptop): idle ≈ 670 MB RAM, GPU 0%; TF-IDF analysis of a 230k-character contract ≈ 3 s; a Legal-BERT
analysis ≈ 3.5 s and ~1.7 GB of GPU memory that is released after 2 idle minutes.

## Deviations from the plan — stated plainly

| Plan | What was done | Why |
|---|---|---|
| CUAD: all 41 categories | **TF-IDF: 33 clause categories** (the 8 “general information” extraction categories are dropped); **QA and LLM: the 12 risk-relevant categories** | the plan's own cut line, driven by GPU time |
| CUAD extractive QA | **implemented and smoke-tested end to end, but not trained in this installation** (the full run is ~1.5 h of GPU; `--condensed` is ~20 min). On commercial contracts the app therefore runs TF-IDF unit detection; the Legal-BERT QA option appears once a checkpoint exists | scaled down to what the laptop tolerates |
| 5 seeds for every trained model | **Legal-BERT: the 6-configuration sweep (seed 42) plus a second seed of the selected configuration (2 seeds); BERT-base ablation and seeds 44–46 not run** — one command each (see above). Multi-seed variation is therefore only partially characterised, and every table prints its seed count | training was stopped to keep the machine usable; the plan lists “drop to 3 seeds” as the fallback and we are below even that |
| System C (LLM) results | the full System-C machinery is implemented and tested (fake-client tests + a real 0.5B model smoke test); **no full LLM evaluation was run** | a 3B local model over the test set is hours of GPU time |
| Document-level bootstrap on Unfair-ToS | **blocks of 25 consecutive sentences** | LexGLUE ships no document ids; CUAD uses real documents |
| spaCy sentenciser | **rule-based legal-aware sentenciser** (spaCy is used for the NER pre-screen) | deterministic, exact offsets, auditable exceptions |
| Captum for Integrated Gradients | **own Gauss–Legendre IG**, tested for the completeness axiom and against Captum's `LayerIntegratedGradients` (cosine > 0.99) | batched and deterministic |
| Official CUAD AUPR | **span-level re-implementation** (word-Jaccard ≥ 0.5) | the official script isn't vendored; numbers are *not* byte-comparable with the published 42.6% |
| System C = a frontier LLM | **no API key was available**, so System C was run with a **local open-weights model** (Qwen2.5-3B-Instruct). The Anthropic backend is implemented and cached, and is used automatically when `ANTHROPIC_API_KEY` is set | LLM numbers here are about a small local model and say nothing about frontier models |
| LLM faithfulness analogue (re-prompt on redacted input) | counterfactual probe is implemented for the *encoders*; the LLM analogue is **not run** | time |
| Template-or-LLM explanation filler | **templates only** for the encoders (LLM only for System C's own explanations) | keeps claims fixed and checkable |
| Training on Indian data | **none.** India is covered by a curated review lens, rule cues, two fictional Indian sample documents and an Indian *test* sample you annotate (to measure transfer) | no Indian clause-level corpus exists; the user ruled out more training |
| Human study: 150 items, 60-item overlap | **60 items** (50 main + 10 pilot, 20-item overlap, TF-IDF vs Legal-BERT) drawn from Unfair-ToS test plus the Indian sample; a 10-item pilot makes α noisy, and the app says so | two annotators, college scale |
| Languages | **Simple English and Hindi explanations**, hand-written, **not reviewed** by a native speaker or lawyer; **machine translation** of quotes/clauses into ten Indian languages with NLLB-200 600M (Hindi chrF 43.4 against the author's own Hindi, a modest score; other languages unscored) and a small Hindi-only Light model (33.5), always labelled machine translation | the best open Indic model (IndicTrans2) needs remote code, so NLLB-200 was used; its weights are non-commercial (CC-BY-NC-4.0) |
| Explanations for non-English readers | the evidence quote stays in the contract's language; only the fixed template wording, names and pointers are translated | a translated quote would no longer be verifiable against the document |

**Done as a cheaper variant:** cross-dataset transfer (the plan's stretch) was run for the **TF-IDF** system only
(`src.experiments.transfer`), not for Legal-BERT. **Not done, by design or time:** the long-context ablation, the
LLM-judge extension and the full negative-ratio sweep. All are additive per the plan's cut order.

## What only you can do

These are the parts of the project that make it *interesting* and they cannot be automated honestly:

1. **Collect and annotate ~12 Indian documents** (Indian sample page): consumer ToS of platforms operating in India and, if you can find them,
   government model contracts. Then `python -m src.experiments.fresh_eval` (CPU, minutes) and `python -m src.experiments.aggregate`.
2. **Freeze the codebook** (Study → Protocol) — it is hashed; any later edit is flagged. It is deliberately *not* frozen yet.
3. Run `python -m src.experiments.collect_utos_preds` (CPU; ~5 min, mostly Legal-BERT evidence), then **draw the blinded sample**
   (50 main + 10 pilot items) and **annotate** with a second person (pilot gate α ≥ 0.6; 20-item overlap; adjudication).
4. **Have a law student or advocate check the `to-verify` entries** in `data/india/lens.json` (7 of 10) against the primary text before
   citing them in a report; the app labels each pointer with its verification status.

5. **Have a native Hindi speaker (ideally a law student) read `src/i18n/hindi.py`, `src/i18n/names.py` and `data/india/i18n.json`**, and someone check
   the Simple English wording; both are hand-written and unreviewed.

Nothing needs training. The CUAD QA model and the full LLM evaluation remain optional extras listed under deviations.

Nothing in the repository contains fabricated annotations: synthetic labels exist only in tests and in the
sandbox seeded by `scripts/seed_demo_study.py` (which refuses to run against the real folder).

## Troubleshooting

* **`pytest` crashes with `NodeId has no attribute _str_cache`** — pytest ≥ 9 on a Python 3.10 release candidate; use `pytest==8.0.0` (pinned).
* **A script can't `import queue`** — never name a file in `scripts/` after a stdlib module (the job runner is `jobq.py` for this reason).
* **`npm install` replaced my `node_modules` junction** — move the folder back to the data drive and re-link.
* **Training is much slower than expected** — another CUDA job, a browser with GPU video, or CPU-bound input prep; check `nvidia-smi`.
* **Qwen download stuck on “Falling back to regular HTTP”** — `pip install hf_xet`.

## Licences & data

CUAD v1: CC BY 4.0 (The Atticus Project). Unfair-ToS via LexGLUE: check Lippi et al. terms before redistributing
annotations. Legal-BERT checkpoints: `nlpaueb/*` (CC BY-SA 4.0). Qwen2.5-3B-Instruct: Qwen Research License (research use). Machine translation: Helsinki-NLP `opus-mt-en-hi` is CC-BY-4.0; **NLLB-200 (Meta) weights are CC-BY-NC-4.0, i.e. non-commercial: fine for this college project, not for a product or a paid service**. Neither model is stored in the repository.
The two sample documents in the app are original texts written for this project.
