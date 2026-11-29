# Annotation data

Everything the two annotation tools write lives here (or in `$CRISK_ANNOTATIONS` if set). Plain JSON/JSONL, append-only
where it matters, so nothing is silently overwritten.

```
study/
  codebook.md            the protocol. Freeze it BEFORE drawing the sample; the SHA-256 is recorded.
  codebook.lock.json     {hash, frozen_at, version}  — a later edit to codebook.md is shown as "MODIFIED after freeze"
  plan.json              seed, pilot / overlap / solo item ids, strata, shortfalls, codebook hash at draw time
  items_blinded.json     what annotators see: {id, context, evidence[[s,e]], label, explanation}  (NO system, score, gold)
  key.json               SERVER-SIDE ONLY: id -> {system, stratum, tp, score, auto comp/suff, ...}. Never sent to annotators.
  labels/annotator{1,2}.jsonl      one JSON per saved label (last record per item wins; history is kept)
  adjudicated.json       final labels for disagreements + the rule used
  pilot_override.json    present only if the pilot gate was overridden, with the stated reason
fresh/
  docs.json              the fresh Terms of Service (name, source URL, published date, text)
  labels/annotator{1,2}.jsonl      {doc_id, unit, start, end, labels:[0..7]}  (labels index UTOS_LABELS)
```

Label record (study): `span_validity` (bool), `span_relevance` (0/1/2), `faithfulness`
(`faithful|partial|unsupported|contradictory`), `usefulness` (1–5), and — unless faithful —
`first_unsupported_claim` and `error_category`.

Unfair-ToS label order: Limitation of liability, Unilateral termination, Unilateral change, Content removal,
Contract by using, Choice of law, Jurisdiction, Arbitration.

**Do not edit these files by hand while the apps are running.** To rehearse the tools on synthetic items without
touching real data, see `scripts/seed_demo_study.py` (it refuses to run against this folder).
