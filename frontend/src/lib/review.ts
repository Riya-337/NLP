import type { Finding, GlossaryTerm, Lens, LensEntry, ProbeResult, Tier } from "./api";

import { LANGUAGES, LANG_CODE, t, type Language } from "./i18n";

/** The wording helpers live in i18n.ts (with the catalog in messages.ts); re-exported here because the screens import them from this file. */
export { LANGUAGES, LANG_CODE, t, type Language };

/** The sample documents the server offers. The English labels are translation keys: shown through t(), so each needs an entry in messages.ts. */
export const SAMPLES: { key: string; label: string; kind: string }[] = [
  { key: "india_consumer", label: "Sample · Indian e-commerce terms", kind: "Consumer terms" },
  { key: "india_government", label: "Sample · Indian works contract", kind: "Works contract" },
  { key: "consumer", label: "Sample · US-style consumer terms", kind: "Consumer terms" },
  { key: "commercial", label: "Sample · US-style supply agreement", kind: "Commercial contract" },
];

export const TIER_LABEL: Record<Tier, string> = {
  strict: "High confidence",
  balanced: "Likely",
  thorough: "Possible",
};

/** Colour of each risk family (same six families as the backend). */
export const FAMILY_COLOR: Record<string, string> = {
  liability_shifting: "#8c2f39",
  exit_restriction: "#a8680f",
  unilateral_power: "#4b3f9e",
  dispute_capture: "#1f7a7a",
  rights_transfer: "#7a3e7e",
  obligation_expansion: "#3f6b4a",
};

export const norm = (s: string) => s.replace(/\s+/g, " ").trim();

export interface Item {
  key: string;
  lead: Finding;
  systems: string[];
  by: Record<string, Finding>; // each system's own finding for this clause and label
  rule: boolean; // an India rule check (the evidence is the matched text itself), not a model prediction
}

/** One card per (clause, label): the same flag from several models is merged; India rule checks stay separate cards. */
export function mergeFindings(all: Finding[]): Item[] {
  const map = new Map<string, Item>();
  for (const f of all) {
    const rule = f.system === "india";
    const key = rule ? f.id : `${f.unit.i}|${f.label}`;
    const cur = map.get(key);
    if (!cur) map.set(key, { key, lead: f, systems: [f.system], by: { [f.system]: f }, rule });
    else {
      cur.systems.push(f.system);
      cur.by[f.system] = f;
      if (f.score > cur.lead.score) cur.lead = f;
    }
  }
  return [...map.values()].sort(
    (a, b) => a.lead.unit.start - b.lead.unit.start || (a.rule ? 1 : 0) - (b.rule ? 1 : 0),
  );
}

/** The exact words a finding points at, cut out of the analysed text. */
export function spansOf(f: Finding, analysed: string): string[] {
  const parts = f.evidence.map((e) => norm(analysed.slice(e.start, e.end))).filter(Boolean);
  return parts.length ? parts : [norm(analysed.slice(f.unit.start, f.unit.end))];
}

/** Checked in the browser against the text currently in the box (not trusted from the server). */
export function quoteVerified(spans: string[], documentText: string): boolean {
  const doc = norm(documentText);
  return spans.length > 0 && spans.every((s) => s.length > 0 && doc.includes(s));
}

/** Where the first span starts in the text box (whitespace-tolerant), or -1. */
export function locate(span: string, documentText: string): { start: number; end: number } | null {
  const i = documentText.indexOf(span);
  if (i >= 0) return { start: i, end: i + span.length };
  const rx = new RegExp(
    span
      .split(" ")
      .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))
      .join("\\s+"),
  );
  const m = rx.exec(documentText);
  return m ? { start: m.index, end: m.index + m[0].length } : null;
}

export function lensFor(item: Item, lens: Lens | null): LensEntry[] {
  if (!lens) return [];
  const f = item.lead;
  if (f.lens?.length)
    return f.lens
      .map((id) => lens.entries.find((e) => e.id === id))
      .filter((e): e is LensEntry => !!e);
  return lens.entries.filter((e) => e.labels.includes(f.label));
}

export const FAMILY_NAME: Record<string, string> = {
  liability_shifting: "Liability shifting",
  exit_restriction: "Exit restriction",
  unilateral_power: "Unilateral power",
  dispute_capture: "Dispute capture",
  rights_transfer: "Rights transfer",
  obligation_expansion: "Obligation expansion",
};

/** Which kinds of party each document type usually involves: used to say when a law pointer may not fit this document. */
export const PROFILE_GROUPS: Record<string, string[]> = {
  consumer: ["consumer"],
  commercial: ["b2b", "employee", "government"],
};

/* ── review states and keyboard shortcuts ─────────────────────────────────────────────────────────── */

/** What the reader decided about a flag. A flag with no entry is still open. */
export type ReviewState = "reviewed" | "lawyer" | "dismissed";
export type ReviewStates = Record<string, ReviewState>;

/** Translation keys (shown through t()). */
export const STATE_LABEL: Record<ReviewState, string> = {
  reviewed: "Reviewed",
  lawyer: "Needs a lawyer",
  dismissed: "Dismissed",
};

/** Pressing the same state again undoes it. */
export function toggleState(
  current: ReviewState | undefined,
  want: ReviewState,
): ReviewState | undefined {
  return current === want ? undefined : want;
}

export function applyState(states: ReviewStates, key: string, want: ReviewState): ReviewStates {
  const next = { ...states };
  const result = toggleState(states[key], want);
  if (result) next[key] = result;
  else delete next[key];
  return next;
}

export function visibleItems(items: Item[], states: ReviewStates, showDismissed: boolean): Item[] {
  return showDismissed ? items : items.filter((i) => states[i.key] !== "dismissed");
}

export function reviewCounts(items: Item[], states: ReviewStates) {
  const c = { open: 0, reviewed: 0, lawyer: 0, dismissed: 0 };
  for (const i of items) c[states[i.key] ?? "open"] += 1;
  return c;
}

/** Move the selection one card up or down; with nothing selected, "next" goes to the first card and "previous" to the last. */
export function stepSelection(keys: string[], current: string | null, dir: 1 | -1): string | null {
  if (!keys.length) return null;
  const at = current === null ? -1 : keys.indexOf(current);
  if (at < 0) return dir === 1 ? (keys[0] ?? null) : (keys[keys.length - 1] ?? null);
  return keys[Math.min(keys.length - 1, Math.max(0, at + dir))] ?? null;
}

export type ShortcutAction = "next" | "previous" | "reviewed" | "lawyer" | "dismissed" | "clear";

/** What a key press means for the findings list, or null when it should be left alone (typing in a box, a browser shortcut...). */
export function shortcutAction(e: {
  key: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  altKey?: boolean;
  target?: EventTarget | { tagName?: string; isContentEditable?: boolean } | null;
}): ShortcutAction | null {
  if (e.ctrlKey || e.metaKey || e.altKey) return null;
  const el = (e.target ?? {}) as { tagName?: string; isContentEditable?: boolean };
  const tag = (el.tagName ?? "").toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable)
    return null;
  switch (e.key) {
    case "j":
    case "J":
      return "next";
    case "k":
    case "K":
      return "previous";
    case "r":
    case "R":
      return "reviewed";
    case "l":
    case "L":
      return "lawyer";
    case "d":
    case "D":
      return "dismissed";
    case "Escape":
      return "clear";
    default:
      return null;
  }
}

/* ── plain-word helper (glossary) ─────────────────────────────────────────────────────────────────── */

export interface GlossaryPart {
  text: string;
  term?: GlossaryTerm;
}

interface CompiledGlossary {
  re: RegExp;
  owner: (GlossaryTerm | undefined)[]; // owner[g] = the term whose outer capture group is g
}
const compiledCache = new WeakMap<GlossaryTerm[], CompiledGlossary | null>();

function compileGlossary(terms: GlossaryTerm[]): CompiledGlossary | null {
  if (compiledCache.has(terms)) return compiledCache.get(terms) ?? null;
  const owner: (GlossaryTerm | undefined)[] = [undefined];
  const parts: string[] = [];
  for (const t of terms) {
    let inner: number;
    try {
      inner = (new RegExp(`${t.pattern}|`).exec("")?.length ?? 1) - 1; // capture groups the term's own pattern contains
    } catch {
      continue; // one bad pattern must not switch the whole helper off
    }
    parts.push(`(${t.pattern})`);
    owner.push(t);
    for (let i = 0; i < inner; i++) owner.push(undefined);
  }
  let out: CompiledGlossary | null = null;
  if (parts.length) {
    try {
      out = { re: new RegExp(`\\b(?:${parts.join("|")})\\b`, "gi"), owner };
    } catch {
      out = null;
    }
  }
  compiledCache.set(terms, out);
  return out;
}

/** Cut a quote into plain pieces and glossary terms. The pieces always join back to exactly the original text. */
export function splitGlossary(text: string, terms: GlossaryTerm[]): GlossaryPart[] {
  const c = terms.length ? compileGlossary(terms) : null;
  if (!c) return [{ text }];
  const parts: GlossaryPart[] = [];
  let last = 0;
  for (const m of text.matchAll(c.re)) {
    if (m.index === undefined || m[0] === "") continue;
    let term: GlossaryTerm | undefined;
    for (let g = 1; g < m.length; g++) {
      if (m[g] !== undefined && c.owner[g]) {
        term = c.owner[g];
        break;
      }
    }
    if (!term) continue;
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ text: m[0], term });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts.length ? parts : [{ text }];
}

/** Hindi readers get the Hindi meaning; everyone else the Simple English one. */
export function glossaryMeaning(term: GlossaryTerm, language: Language): string {
  return language === "हिन्दी" && term.hi ? term.hi : term.simple;
}

/* ── counterfactual probe ─────────────────────────────────────────────────────────────────────────── */

/** The system the probe can re-score with: Legal-BERT only scores consumer-terms clauses, TF-IDF scores both. Rule checks have none. */
export function probeSystem(item: Item, profile: string): "legalbert" | "tfidf" | null {
  if (item.rule) return null;
  if (item.by["legalbert"] && profile === "consumer") return "legalbert";
  if (item.by["tfidf"]) return "tfidf";
  return null;
}

/** The highlight of one system's finding, as offsets relative to the start of its clause (what /api/probe wants). */
export function relativeEvidence(f: Finding): [number, number][] {
  return f.evidence
    .filter((e) => e.start >= f.unit.start && e.end <= f.unit.end && e.end > e.start)
    .map((e) => [e.start - f.unit.start, e.end - f.unit.start] as [number, number]);
}

export type Dependence = "depends" | "against" | "weak";
/** How strongly the flag depends on the highlighted words, in the thresholds the backend's research notes use. */
export function interpretProbe(r: ProbeResult): {
  dependence: Dependence;
  alone: "enough" | "context";
} {
  const dependence: Dependence = r.comp >= 0.25 ? "depends" : r.comp <= -0.1 ? "against" : "weak";
  return { dependence, alone: r.suff <= 0.25 ? "enough" : "context" };
}
export const pct = (x: number) => `${Math.round(x * 100)}%`;

/* ── reading level, summary, confidence filter, text size ─────────────────────────────────────────── */

/** A word for a school grade (the same bands as the backend's reading-level note). */
export function gradeBand(grade: number): "easy" | "plain" | "hard" | "very hard" {
  return grade <= 6 ? "easy" : grade <= 9 ? "plain" : grade <= 12 ? "hard" : "very hard";
}

export type TierFilter = "all" | Tier;
const TIER_RANK: Record<Tier, number> = { strict: 0, balanced: 1, thorough: 2 };

/** Narrow the model flags to one confidence tier. India rule checks (exact text matches, no confidence) are always kept. */
export function filterByTier(items: Item[], tier: TierFilter): Item[] {
  return tier === "all" ? items : items.filter((i) => i.rule || i.lead.tier === tier);
}

/** How many model flags sit in each confidence tier. */
export function tierCounts(items: Item[]): Record<Tier, number> {
  const c: Record<Tier, number> = { strict: 0, balanced: 0, thorough: 0 };
  for (const i of items) if (!i.rule) c[i.lead.tier] += 1;
  return c;
}

/** What the Results page shows about the contract last checked on the Review page (worked out there, shown there, never saved). */
export interface LiveCheck {
  /** the sample's or file's name, as a translation key where it has one */
  source: string;
  profile: string;
  chars: number;
  seconds?: number | undefined;
  runs: {
    system: string;
    status: "done" | "error";
    n?: number | undefined;
    seconds?: number | undefined;
    error?: string | undefined;
  }[];
  total: number;
  /** flags per kind of risk, most first */
  families: { family: string; n: number }[];
  tiers: Record<Tier, number>;
  /** India rule checks that matched */
  rules: number;
  /** flags that both checkers found */
  both: number;
  review: { open: number; reviewed: number; lawyer: number; dismissed: number };
}

/** How many flags each kind of risk has, most first (ties in alphabetical order, so the order never jumps around). */
export function familyCounts(items: Item[]): { family: string; n: number }[] {
  const m = new Map<string, number>();
  for (const i of items) m.set(i.lead.family, (m.get(i.lead.family) ?? 0) + 1);
  return [...m.entries()]
    .map(([family, n]) => ({ family, n }))
    .sort((a, b) => b.n - a.n || a.family.localeCompare(b.family));
}

/** The sentence shown when the browser cannot reach the analysis service at all (it is a translation key). */
export const SERVICE_DOWN =
  "Could not reach the analysis service. Start it with: python -m src.serve.app";

/**
 * What to show for an error. The browser's own wording for a dead connection ("Failed to fetch", "NetworkError when attempting to
 * fetch resource") is English and means nothing to the reader, so it becomes the translated "could not reach the service" sentence;
 * the server's own messages are kept (the screens translate the ones they know).
 */
export function friendlyError(e: unknown): string {
  if (e instanceof TypeError) return SERVICE_DOWN;
  return e instanceof Error ? e.message : String(e);
}

const SERVER_MESSAGES: [RegExp, string, (m: RegExpMatchArray) => Record<string, string>][] = [
  [
    /^Document truncated to the first ([\d,]+) characters\.$/,
    "Document truncated to the first {n} characters.",
    (m) => ({ n: m[1] ?? "" }),
  ],
  [
    /^(?:Could not read this file: )?unsupported file type '(.*)': use \.txt, \.md, \.pdf or \.docx$/,
    "Unsupported file type '{ext}'. Use .txt, .md, .pdf or .docx.",
    (m) => ({ ext: m[1] ?? "" }),
  ],
  [
    /^(?:Could not read this file: )?this looks like a binary file, not text$/,
    "This looks like a binary file, not text.",
    () => ({}),
  ],
  [
    /^File too large \(limit (\d+) MB\)$/,
    "File too large (limit {n} MB).",
    (m) => ({ n: m[1] ?? "" }),
  ],
];

/** A message that came from the server, in the reader's language where we know it (the others are shown as the server wrote them). */
export function serverMessage(language: Language, message: string): string {
  for (const [rx, key, vars] of SERVER_MESSAGES) {
    const m = message.match(rx);
    if (m) return t(language, key, vars(m));
  }
  return t(language, message);
}

/** True when most of the letters are not Latin (a Hindi or other Indian-script document): the checkers read English only, so such a text is refused with a clear message. */
export function mostlyNotEnglish(text: string): boolean {
  const letters = text.match(/\p{L}/gu)?.length ?? 0;
  if (letters < 30) return false;
  const latin = text.match(/[A-Za-z]/g)?.length ?? 0;
  return latin / letters < 0.5;
}

/** A school grade for display: whole years, and "18+" for the very long legal sentences that run off the scale. */
export const gradeLabel = (grade: number): string => {
  const whole = Math.round(grade);
  return whole >= 18 ? "18+" : String(Math.max(0, whole));
};

/**
 * The flags to read first: the model flags with the strongest evidence. India rule checks are exact text matches, but many only
 * state a fact ("governing law: India"), so they just fill the places the model flags leave free.
 */
export function readFirst(items: Item[], limit = 3): Item[] {
  const rank = (i: Item) => (i.rule ? TIER_RANK.thorough + 1 : TIER_RANK[i.lead.tier]);
  return [...items]
    .sort(
      (a, b) =>
        rank(a) - rank(b) || b.lead.score - a.lead.score || a.lead.unit.start - b.lead.unit.start,
    )
    .slice(0, limit);
}

/** Text-size steps for the review panels (1 = as designed). */
export const TEXT_SCALES = [1, 1.15, 1.3] as const;
const SIZE_KEY = "clause-risk-lab.text-size";

export function loadTextStep(): number {
  try {
    const n = Number(window.localStorage.getItem(SIZE_KEY));
    return Number.isInteger(n) && n >= 0 && n < TEXT_SCALES.length ? n : 0;
  } catch {
    return 0; // blocked storage: the size is simply not remembered
  }
}

export function saveTextStep(step: number): void {
  try {
    window.localStorage.setItem(SIZE_KEY, String(step));
  } catch {
    /* blocked storage */
  }
}
