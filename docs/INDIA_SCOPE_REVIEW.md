# Scope review: refocusing on India, and scaling the project to a college project

*Written before any further build work. Status of every claim is marked: **[verified]** = checked against a source in this review,
**[verify]** = from general knowledge, must be checked against the primary text (India Code / Gazette / the judgment) before it goes in your report.*

## 1. The crux of the problem statement

Strip the plan down and there is one question:

> When a system flags a contract clause and explains it, **does the explanation actually follow from the exact words it points to?**

Detection accuracy is the *easy half* (published baselines, nearly saturated micro-F1). The contribution is the **evidence-grounding and
faithfulness methodology**: every flag carries a verbatim span that is provably in the document, the explanation is allowed to claim only
what the span supports, and we measure the gap between "the quote exists" (groundedness) and "the reason follows from it" (faithfulness).

**This methodology is jurisdiction-independent.** What *is* jurisdiction-dependent is (a) which clause types count as risky, (b) the
training data, and (c) any statement about law. India affects those three — not the core contribution. That is what makes a realistic
India refocus possible without starting over.

## 2. Where the project stands against the original plan

| Plan item | Status |
|---|---|
| Span-first data model, segmentation, grounding validator, explanation templates + pre-screens, evaluation + statistics code, human-study tooling, fresh-sample tooling, web app | **Done and tested** (86 tests) |
| System A (TF-IDF) on Unfair-ToS and CUAD | **Done** — macro-F1 0.773; CUAD unit AUPRC 0.439 |
| System B (Legal-BERT) on Unfair-ToS | **Done, 2 seeds** — macro-F1 0.779 ± 0.009; **not significantly better than TF-IDF** (p = 0.78) |
| Automatic faithfulness (comp/suff, matched budgets) | **Done** — exact TF-IDF > Integrated Gradients > attention rollout (≈ random) |
| Cross-dataset transfer (stretch) | **Done for TF-IDF** — partly narrow, uneven by clause type |
| CUAD extractive QA, LLM (System C) evaluation, 5 seeds, BERT-base ablation | **Implemented / smoke-tested, not run** (hours of GPU; stopped on purpose) |
| Manual faithfulness study, fresh 25-ToS sample | **Tooling done; annotation is yours to do** |

## 3. What the original plan assumed vs what is realistic here

The plan reads like a 10-week, 2-person, GPU-cluster research project (5 seeds × several models, 41-category QA, three LLM prompting
conditions × 3 runs, 150 + 20 doubly-annotated items, 25 hand-annotated ToS). For a college project on a laptop (8 GB GPU, one student,
perhaps one helper) the realistic budget is:

| Resource | Plan assumes | Realistic here |
|---|---|---|
| Compute | many GPU-hours | ≤ 1 short GPU job at a time; everything else CPU (TF-IDF is already competitive) |
| Annotators | 2, with agreement study | you + 1 friend/law student; ~60 items |
| Annotation volume | 150 + 20 pilot + 25 full ToS | ~60 items + ~10–15 Indian documents (see §6) |
| Training data | public English corpora | exists only for US/EU — see §4 |
| Time | 10 weeks | the fixed parts are built; remaining work is selection, annotation, write-up |

## 4. India: what exists, and what does not

| Resource | What it is | Licence / size | Use here |
|---|---|---|---|
| [InLegalBERT](https://huggingface.co/law-ai/InLegalBERT/blob/main/README.md?code=true) | BERT pre-trained further on ~5.4 M Indian court documents (Supreme Court + High Courts, 1950–2019) | MIT [verified from model card; check the current card] | optional encoder swap — Indian legal *vocabulary*, but court judgments, not contracts |
| [IL-TUR](https://aclanthology.org/2024.acl-long.618.pdf) | ACL 2024 benchmark for Indian legal text understanding (8 tasks, English + 9 Indian languages) | public leaderboard | context for related work; tasks are judgments/statutes, **not contract clauses** |
| [ICAT (Indian Contracts in Adjudicated Texts)](https://huggingface.co/datasets/schematise/ICAT-version1/blob/main/README.md) | contract clauses extracted from Indian court judgments, expert-annotated | CC-BY-SA-4.0, listed as < 1 K entries [verified] | tiny; useful for *vocabulary and examples*, not for training a risk detector |
| LAUKIN | clause-equivalence pairs across Australia / UK / India (204 contracts) | — | about equivalence, not risk |
| **An Indian clause-level risk / unfair-terms dataset** | — | — | **none found.** Every unfair-ToS dataset located (CLAUDETTE / LexGLUE, multilingual ToS, LegalBench) is EU-centred; Indian ones would have to be built |

**Consequence:** a supervised "Indian legal risk detector" cannot honestly be trained — there are no Indian risk labels at scale. Anything
we claim about Indian documents must be **measured on a small test set we annotate ourselves**, and presented as such.

## 5. Indian law relevant to the clause types we detect

Pointers only. They are *where a reviewer should look*, not verdicts on enforceability — the plan's own guardrail forbids enforceability
claims, and rightly so (§8).

| Our clause type | Indian-law hook | Status |
|---|---|---|
| Non-compete, exclusivity, restrictive covenants | **Indian Contract Act 1872, s.27** — agreements in restraint of trade are void "to that extent"; the doctrine generally does **not** apply *during* employment (*Superintendence Co. v. Krishan Murgai*, 1981), only after it ends. [source](https://www.livelaw.in/articles/premature-resignation-in-employment-contracts-and-supreme-court-judgment-vijaya-bank-vs-prashant-narnaware-analysis-302338) | **[verified, secondary source]** |
| Liquidated damages, penalty, termination fees | **ICA s.74** — no liquidated-damages/penalty distinction as in the UK/US; the court awards **reasonable compensation up to the stated amount**; the clause is not automatically void. [source](https://www.livelaw.in/amp/columns/indian-contract-act-section-74-liquidated-damages-penalty-specific-relief-act-201203) | **[verified, secondary source]** |
| Consumer terms that shift rights / penalties / unreasonable charges (Unilateral change, Unilateral termination, Limitation of liability, Contract by using) | **Consumer Protection Act 2019, s.2(46)** defines an "unfair contract" (terms causing significant change in the consumer's rights); **s.49(2)/59(2)** let the State/National Commission declare such terms null and void; in force 20 July 2020. [source](https://taxguru.in/corporate-law/power-declare-terms-contract-null-void-under-consumer-protection-act-2019.html) | **[verified, definition only; sub-clause wording (e.g. penalties, unreasonable charges) must be read on India Code]** |
| Arbitration clauses, seat, who appoints the arbitrator | Arbitration and Conciliation Act 1996; case law on unilateral arbitrator appointment | **[verify]** |
| Exclusive jurisdiction clauses | settled principle that parties may choose between courts that otherwise have jurisdiction, but cannot confer jurisdiction on a court that has none; ICA **s.28** (restraint of legal proceedings) | **[verify]** |
| Consent, notice, data use in ToS / privacy policies | Digital Personal Data Protection Act 2023; Consumer Protection (E-Commerce) Rules 2020 | **[verify]** — a search found no source for what the E-Commerce Rules say about unfair terms |
| Admissibility of unstamped agreements | Indian Stamp Act / state stamp laws | **[verify]** |

**Recommendation:** have one law student or advocate check this table once. The plan already lists "non-expert annotators" as a limitation;
statute pointers are exactly where a non-lawyer's error would be embarrassing.

## 6. Where projects like this actually fail (and what we do about it)

1. **No labels for the target domain.** Training on US/EU data and calling it Indian is the classic failure. → Treat India as a **transfer test**
   with a small honest Indian test set; report the domain gap instead of hiding it. (The app already warns when a document looks out-of-domain.)
2. **Fluent explanations that are wrong.** The whole point of the grounding/faithfulness design. → Already built; keep explanations span-limited and hedged.
3. **Legal over-claiming.** → India pointers live in a *separate, human-curated, clearly labelled* layer with statute citations — never in the
   generated explanation, never as "void / illegal".
4. **Tiny test sets, over-interpreted.** Unfair-ToS has 7–38 positives per label; an Indian sample will be smaller. → Report counts and CIs, call per-label numbers descriptive.
5. **Over-scoping.** → cut to what a laptop and one student can finish (§7).
6. **Annotation quality.** One annotator's labels on legal text are weakly trustworthy. → second annotator on a subset; codebook frozen first (tooling exists).

## 7. Proposed scaled-down, India-focused plan

**Keep (already done, jurisdiction-independent):** grounding layer, span-limited explanations, evaluation statistics, the app, TF-IDF + Legal-BERT.

**Add (cheap, India-specific, mostly no training):**

* **India lens in the app** — a static, curated "Indian-law review pointer" per clause type (§5, statute + section, verified by you/a law student),
  shown beside — never inside — the generated explanation, with the standard "not legal advice" notice.
* **India-aware cues that are span-grounded** (rule-based, so evidence is exact): governing-law / seat-of-arbitration / exclusive-jurisdiction city,
  "laws of India", indemnity, force majeure, stamp duty / GST mentions — so an Indian agreement gets Indian-relevant highlights.
* **Indian evaluation sample (the realistic core):** ~10–15 public Indian documents — e.g. terms of Indian consumer platforms, and public model
  contracts (government general conditions of contract) — annotated with the existing 8 categories using the *Fresh sample* tool already built.
  Then `fresh_eval` reports **how much the US/EU-trained models lose on Indian text**. That is a real, defensible, India-specific result.
* **Indian sample documents** in the app (original text written for the project: Indian e-commerce ToS excerpt, Indian services agreement).

**Optional, one short run (~10 min GPU, low priority):** fine-tune **InLegalBERT** on Unfair-ToS and compare with Legal-BERT on the Indian sample — an
actual India-relevant ablation ("does Indian legal pre-training help on Indian contracts?"). Skip if hardware time is a concern.

**Cut / keep cut:** CUAD QA training, full LLM evaluation, extra seeds, BERT-base ablation, 150-item study. Human study shrinks to **~60 items, 2 annotators**.

**Rough effort:** India lens + samples + cues ≈ 1–2 days of building (CPU only); Indian annotation ≈ 4–6 hours of your time; write-up from `docs/` + README.

## 8. One design decision needing your call

The original plan says explanations must contain **no jurisdiction-specific claims and no enforceability assertions**. Refocusing on India does not
require breaking that: keep generated explanations span-grounded and neutral, and put Indian-law pointers in a separate curated layer. The alternative —
letting explanations assert Indian-law consequences — would make faithfulness unmeasurable (the claim would come from outside the span).

---
Sources: [IL-TUR (ACL 2024)](https://aclanthology.org/2024.acl-long.618.pdf) · [InLegalBERT model card](https://huggingface.co/law-ai/InLegalBERT/blob/main/README.md?code=true) ·
[ICAT dataset card](https://huggingface.co/datasets/schematise/ICAT-version1/blob/main/README.md) ·
[s.74 ICA commentary (LiveLaw)](https://www.livelaw.in/amp/columns/indian-contract-act-section-74-liquidated-damages-penalty-specific-relief-act-201203) ·
[s.27 ICA / Vijaya Bank analysis (LiveLaw)](https://www.livelaw.in/articles/premature-resignation-in-employment-contracts-and-supreme-court-judgment-vijaya-bank-vs-prashant-narnaware-analysis-302338) ·
[CPA 2019 unfair contracts (TaxGuru)](https://taxguru.in/corporate-law/power-declare-terms-contract-null-void-under-consumer-protection-act-2019.html) ·
[CLAUDETTE / Unfair-ToS](https://nlp.unibo.it/publication_journals/lippi-2019-claudette/).
