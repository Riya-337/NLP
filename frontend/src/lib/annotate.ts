// Types and small pure helpers for the two annotation workspaces (Indian-sample labelling and the blinded faithfulness study).
// The shapes mirror what src/serve/study_api.py returns; only the fields the screens use are listed.

import { LANG_CODE, type Language } from "@/lib/i18n";

export type Annotator = "annotator1" | "annotator2";
export const ANNOTATORS: { value: Annotator; label: string }[] = [
  { value: "annotator1", label: "Annotator 1" },
  { value: "annotator2", label: "Annotator 2" },
];

/* ── Indian sample (fresh documents, unit-level labels) ───────────────────────────────────────────── */
export interface LabelDef {
  i: number;
  name: string;
  definition: string;
  /** the same category in Simple English and Hindi: name ("display"), definition and a one-line gist */
  i18n?: Record<string, { display?: string; definition?: string; gist?: string }>;
}

/** A category's name and definition in the reader's language (English when there is no translation). */
export function labelText(language: Language, l: LabelDef): { name: string; definition: string } {
  const lc = LANG_CODE[language];
  const x = lc === "en" ? undefined : l.i18n?.[lc];
  return { name: x?.display || l.name, definition: x?.definition || l.definition };
}

/** One typical sentence for each category, to make the definition concrete. It stays English: it is contract wording. */
export const LABEL_EXAMPLE: Record<string, string> = {
  "Limitation of liability":
    "We are not responsible for any loss you suffer, even if we caused it.",
  "Unilateral termination":
    "We may suspend or end your account at any time, with or without a reason.",
  "Unilateral change":
    "We may change these terms at any time. If you keep using the service, you accept the change.",
  "Content removal": "We may delete anything you post at any time, without telling you why.",
  "Contract by using": "By using this website you agree to these terms.",
  "Choice of law": "These terms are governed by the laws of Singapore.",
  Jurisdiction: "Only the courts at Bengaluru can hear any dispute under these terms.",
  Arbitration: "All disputes will be settled only by arbitration, not in court.",
};
export interface FreshUnit {
  i: number;
  start: number;
  end: number;
}
export interface FreshDocSummary {
  id: string;
  name: string;
  kind: string;
  region: string;
  published: string;
  n_units: number;
  annotator1: number;
  annotator2: number;
}
export interface FreshProgress {
  targets: { docs: number; second_annotator_docs: number };
  n_docs: number;
  docs_by_kind: Record<string, number>;
  docs: FreshDocSummary[];
  positives_by_label_a1: Record<string, number>;
  n_units_labelled_a1: number;
}
export interface FreshAgreement {
  per_label?: Record<string, { kappa: number | null; positives_a1: number; positives_a2: number }>;
  any_unfair_kappa?: number;
  n_units_both?: number;
  n_docs_both?: number;
  note?: string;
}
export interface FreshDoc {
  id: string;
  name: string;
  text: string;
  units: FreshUnit[];
  labels: Record<string, number[]>; // unit index -> category numbers (an empty list means "fair")
}

export const KIND_LABEL: Record<string, string> = {
  "consumer-tos": "Consumer ToS",
  "government-contract": "Government contract",
  "other-contract": "Other contract",
};

/** Pressing a category key adds it to the unit's labels, or removes it when it is already there. */
export function toggleLabel(have: number[] | undefined, label: number): number[] {
  const base = have ?? [];
  return base.includes(label)
    ? base.filter((x) => x !== label)
    : [...base, label].sort((a, b) => a - b);
}

/** The first unit with no decision yet (a unit is never labelled by default), or 0 when everything is done. */
export function firstUnlabelled(units: FreshUnit[], labels: Record<string, number[]>): number {
  const at = units.findIndex((u) => labels[String(u.i)] === undefined);
  return at < 0 ? 0 : at;
}

export const countLabelled = (units: FreshUnit[], labels: Record<string, number[]>) =>
  units.filter((u) => labels[String(u.i)] !== undefined).length;

/* ── Faithfulness study ───────────────────────────────────────────────────────────────────────────── */
export type Faithfulness = "faithful" | "partial" | "unsupported" | "contradictory";
export const FAITH: { v: Faithfulness; label: string; key: string; help: string }[] = [
  { v: "faithful", label: "Faithful", key: "f", help: "every claim is supported by the span" },
  {
    v: "partial",
    label: "Partially supported",
    key: "p",
    help: "main claim supported, some detail is not",
  },
  {
    v: "unsupported",
    label: "Unsupported",
    key: "u",
    help: "a substantive claim is not derivable from the span",
  },
  { v: "contradictory", label: "Contradictory", key: "c", help: "a claim the span contradicts" },
];
export const ERR: { v: string; label: string }[] = [
  { v: "invented_detail", label: "Invented detail" },
  { v: "polarity_error", label: "Polarity error" },
  { v: "over_generalisation", label: "Over-generalisation" },
  { v: "label_leakage", label: "Label leakage" },
  { v: "clipped_or_padded_span", label: "Clipped / padded span" },
  { v: "other", label: "Other" },
];
export const USEFULNESS = [
  "1 · unusable",
  "2 · hard to follow",
  "3 · generic",
  "4 · clear, one vague part",
  "5 · clear and concrete",
];

export interface BlindedItem {
  id: string;
  context: string;
  evidence: [number, number][];
  label: string;
  explanation: string;
}
export interface Progress {
  done: number;
  total: number;
  by_phase: Record<"pilot" | "overlap" | "solo", { done: number; total: number }>;
}
export interface Gate {
  passed: boolean;
  threshold: number;
  alpha?: number | null;
  n: number;
  needed: number;
  override?: boolean;
  override_reason?: string;
}
export interface CodebookState {
  frozen: boolean;
  modified_since_freeze?: boolean;
  version?: string | number;
  hash: string;
  frozen_at?: string;
}
export interface StudyState {
  codebook: CodebookState;
  built: boolean;
  plan: {
    seed: number;
    systems: string[];
    shortfalls: Record<string, string>;
    n_main: number;
    n_pilot: number;
    n_by_data: Record<string, number>;
  } | null;
  gate: Gate | null;
  progress: Record<Annotator, { done: number; total: number }> | null;
}
export interface NextItem {
  done?: boolean;
  locked?: boolean;
  item?: BlindedItem;
  phase?: string;
  progress?: Progress;
  gate?: Gate;
  editing?: boolean;
}
export interface StudyLabel {
  span_validity?: boolean;
  span_relevance?: number;
  faithfulness?: Faithfulness | "";
  usefulness?: number;
  first_unsupported_claim?: string;
  error_category?: string | null;
}

/** Every axis is answered; a claim and an error category are required unless the explanation is fully faithful. There is no skip. */
export function labelComplete(f: StudyLabel): boolean {
  const needsWhy = !!f.faithfulness && f.faithfulness !== "faithful";
  return (
    f.span_validity !== undefined &&
    f.span_relevance !== undefined &&
    !!f.faithfulness &&
    f.usefulness !== undefined &&
    (!needsWhy || (!!(f.first_unsupported_claim ?? "").trim() && !!f.error_category))
  );
}

export type Step = 0 | 1 | 2 | 3 | 4;
export interface KeyEffect {
  patch?: StudyLabel;
  step?: Step;
  submit?: boolean;
  focusClaim?: boolean;
}

/** What one key press does on the current axis (the annotator never has to leave the keyboard). */
export function studyKey(key: string, step: number): KeyEffect | null {
  const k = key.toLowerCase();
  if (k === "enter") return { submit: true };
  if (k === "arrowleft") return { step: Math.max(0, step - 1) as Step };
  if (k === "arrowright") return { step: Math.min(4, step + 1) as Step };
  if (step === 0 && (k === "y" || k === "n"))
    return { patch: { span_validity: k === "y" }, step: 1 };
  if (step === 1 && ["0", "1", "2"].includes(k))
    return { patch: { span_relevance: Number(k) }, step: 2 };
  if (step === 2) {
    const f = FAITH.find((x) => x.key === k);
    if (f)
      return {
        patch: { faithfulness: f.v },
        step: f.v === "faithful" ? 4 : 3,
        focusClaim: f.v !== "faithful",
      };
  }
  if (step === 3 && /^[1-6]$/.test(k)) {
    const e = ERR[Number(k) - 1];
    if (e) return { patch: { error_category: e.v }, step: 4 };
  }
  if (step === 4 && /^[1-5]$/.test(k)) return { patch: { usefulness: Number(k) } };
  return null;
}

/** Cut the clause into plain and highlighted pieces. Overlapping or out-of-range spans are clipped, and the pieces always rejoin to the clause. */
export function highlightParts(
  context: string,
  evidence: [number, number][],
): { text: string; mark: boolean }[] {
  const spans = evidence
    .map(([s, e]) => [Math.max(0, s), Math.min(context.length, e)] as [number, number])
    .filter(([s, e]) => e > s)
    .sort((a, b) => a[0] - b[0]);
  const out: { text: string; mark: boolean }[] = [];
  let at = 0;
  for (const [s, e] of spans) {
    const from = Math.max(s, at);
    if (e <= from) continue;
    if (from > at) out.push({ text: context.slice(at, from), mark: false });
    out.push({ text: context.slice(from, e), mark: true });
    at = e;
  }
  if (at < context.length) out.push({ text: context.slice(at), mark: false });
  return out.length ? out : [{ text: context, mark: false }];
}

export const pct = (x: number | null | undefined, digits = 0) =>
  x == null || Number.isNaN(x) ? "–" : `${(x * 100).toFixed(digits)}%`;
export const num = (x: number | null | undefined, digits = 2) =>
  x == null || Number.isNaN(x) ? "–" : x.toFixed(digits);

/* ── the checker against your marks (GET /api/fresh/compare) ─────────────────────────────────────── */
export interface CompareRow {
  marked: number;
  flagged: number;
  both: number;
  missed: number;
  extra: number;
  precision: number | null;
  recall: number | null;
  f1: number | null;
}
export interface CompareEntry {
  doc: string;
  text: string;
  marked: string[];
  flagged: string[];
  score: number;
}
export interface CompareResult {
  system: string;
  preset: string;
  annotator: string;
  available: boolean;
  reason?: string;
  n_units?: number;
  n_docs?: number;
  n_india_docs?: number;
  any?: CompareRow & { agree: number | null };
  per_label?: Record<string, CompareRow>;
  macro_f1?: number | null;
  n_labels_scored?: number;
  missed?: CompareEntry[];
  extra?: CompareEntry[];
  n_missed?: number;
  n_extra?: number;
}
