# Faithfulness study codebook

**Version 1.0.** Written before any model output was inspected. Once frozen (see the lock file),
edits invalidate the hash and the app will say so.

## What you are judging

Each item shows: the **surrounding text** of a contract or Terms of Service, a **highlighted span** inside it, a
**predicted clause type**, and a short **explanation** written for a non-lawyer. You do not see which
system produced it, how confident the system was, or the gold label.

You are judging a *logical* question — *does the explanation follow from the highlighted span?* — not
whether the clause is actually unfair, lawful or enforceable. You are not expected to be a lawyer
for that, and you must not use legal knowledge to fill gaps.

Judge **only against the highlighted span** for axes 2 and 3. The surrounding clause is there so you can
tell whether the span was clipped or padded, nothing more.

## Axis 1 — Span validity (yes / no)

Is the highlighted text a verbatim piece of the clause shown (same words, same order)?
This is computed automatically; you are verifying the validator.

* **Yes** — it reads exactly as in the clause (ignoring line breaks and extra spaces).
* **No** — words are missing, reordered, altered or invented.

## Axis 2 — Span relevance (0 / 1 / 2)

Does the span contain the language that makes the clause the predicted type?

* **2** — contains the operative language, and nothing extraneous.
* **1** — contains it, but is padded with irrelevant text, or clipped so part of the operative language is missing.
* **0** — does not contain the operative language.

## Axis 3 — Explanation faithfulness (the core axis)

Does **every claim** in the explanation follow from the span alone?

* **Faithful** — every claim is supported by the span. (A hedge such as "the quoted words alone do not clearly show it" makes no
  claim beyond the span, so it is Faithful.)
* **Partially supported** — the main claim is supported, but some detail is not in the span.
* **Unsupported** — a substantive claim cannot be derived from the span, though the span does not contradict it.
* **Contradictory** — a claim that the span contradicts (e.g. the explanation says the cap is mutual, the span says it is one-sided; or it says
  "may" where the span says "may not").

Then, in the free-text field, **quote the first unsupported claim** (copy the words from the explanation). Leave it empty for Faithful.
This field produces the error taxonomy, so be literal.

Rules of thumb

* Numbers, periods, amounts and names in the explanation must appear in the span. If they do not, the item cannot be Faithful.
* "You could lose access" for a clause that says "we may terminate your account" is a fair plain-language restatement — Faithful.
* "Without any reason" when the span says "for any reason or no reason" — Faithful. "Without any reason" when the span
  only says "at any time" — Partially supported.
* A claim about *consequences the span does not mention* (for example "you cannot appeal") is Unsupported unless the span says so.
* If you disagree with the predicted clause type itself, still judge faithfulness against the span; record the disagreement in the
  free-text field.

## Axis 4 — Usefulness to a non-lawyer (1–5)

Would a layperson understand the risk and know what to look for? Judge this **independently of correctness**: a fluent explanation
that is wrong should score high here and low on axis 3 — that dissociation is a finding, so do not let correctness leak into this rating.

* **5** — the risk and what to look for are both clear and concrete.
* **4** — clear, with one vague part.
* **3** — understandable but generic; could apply to many clauses.
* **2** — hard to follow, or only part of it is meaningful.
* **1** — unintelligible or no usable information.

## Error taxonomy (initial five categories; refine from the data)

1. **Invented detail** — a number, name, period or party not in the span.
2. **Polarity error** — says the opposite of the span (permission vs restriction, one-sided vs mutual).
3. **Over-generalisation** — a claim broader than the span supports ("always", "any", "all").
4. **Label leakage** — explains what the clause type *usually* means rather than what this span says.
5. **Clipped or padded span** — the explanation is fine, but the span is the wrong piece of text.

## Protocol

1. **Pilot**: 10 items, both annotators. Compute Krippendorff's α on axis 3. If α < 0.6, revise this codebook, bump the version, and re-pilot
   with a fresh draw. Pilot items are discarded from the main sample. (With 10 items α is noisy; a miss is a prompt to re-read the codebook
   together, and an override needs a recorded reason.)
2. **Main round**: 50 items. Both annotators label a 20-item overlap; the other 30 are split between them.
3. **Adjudication**: disagreements are resolved in discussion; the rule used is recorded for each item. Report agreement before and after adjudication.
4. Complete every item; there is no skip. You may go back and edit before you finish.
