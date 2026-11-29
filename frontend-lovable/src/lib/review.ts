import type { Finding, GlossaryTerm, Lens, LensEntry, ProbeResult, Tier } from "./api";

export type Language = "English" | "Simple English" | "हिन्दी";
export const LANGUAGES: Language[] = ["English", "Simple English", "हिन्दी"];
export const LANG_CODE: Record<Language, "en" | "simple" | "hi"> = {
  English: "en",
  "Simple English": "simple",
  हिन्दी: "hi",
};

/** Interface wording that is not part of the API's own translations. Missing keys fall back to English, never to a blank. */
const HI: Record<string, string> = {
  "Understand what you’re signing.": "समझें कि आप किस पर हस्ताक्षर कर रहे हैं।",
  "Source wording": "मूल पाठ",
  "Check this text": "इस पाठ की जाँच करें",
  "Checking…": "जाँच हो रही है…",
  Export: "निर्यात",
  "India lens": "भारत का नज़रिया",
  "Why it may matter": "यह क्यों मायने रख सकता है",
  "What it says": "इसमें क्या लिखा है",
  "What to check": "किस बात पर ध्यान दें",
  "EXACT WORDS IN THE DOCUMENT": "दस्तावेज़ के हू-ब-हू शब्द",
  "Quote verified": "उद्धरण सत्यापित",
  "Not found in edited text": "बदले हुए पाठ में नहीं मिला",
  "Mark as reviewed": "देख लिया चिह्नित करें",
  "Marked reviewed": "देख लिया",
  "Show in text": "पाठ में दिखाएँ",
  "A reading pointer, not a legal verdict": "पढ़ने का संकेत, क़ानूनी फ़ैसला नहीं",
  Translate: "अनुवाद करें",
  Quote: "उद्धरण",
  "Whole clause": "पूरी धारा",
  Listen: "सुनें",
  Stop: "रोकें",
  "Worth a closer look": "ध्यान से देखने लायक",
  "REVIEW NOTES": "समीक्षा के नोट",
  "High confidence": "ज़्यादा भरोसा",
  Likely: "संभावित",
  Possible: "हो सकता है",
  "Rule check": "नियम जाँच",
  "Machine translation": "मशीनी अनुवाद",
  "the English wording is what the contract says.": "अनुबंध में वही लिखा है जो अंग्रेज़ी में है।",
  "In English": "अंग्रेज़ी में",
  "applies to": "किस पर लागू",
  "Elsewhere: ": "दूसरी जगहों पर: ",
  "Look at: ": "देखें: ",
  "may not apply to this kind of document": "इस तरह के दस्तावेज़ पर शायद लागू न हो",
  "Start with a sample": "नमूने से शुरू करें",
  "Needs a lawyer": "वकील से जँचवाएँ",
  Dismiss: "हटाएँ",
  dismiss: "हटाएँ",
  Dismissed: "हटाया गया",
  Reviewed: "देख लिया",
  open: "खुले",
  reviewed: "देखे गए",
  "for a lawyer": "वकील के लिए",
  dismissed: "हटाए गए",
  "Hide dismissed": "हटाए गए छिपाएँ",
  "Show dismissed": "हटाए गए दिखाएँ",
  move: "आगे-पीछे",
  "Word helper": "शब्द सहायक",
  "Plain-word helper — not a legal definition.": "आसान शब्दों में मतलब — क़ानूनी परिभाषा नहीं।",
  "Test the highlight": "हाइलाइट को परखें",
  "Does the highlight drive the flag?": "क्या हाइलाइट किए शब्द ही इस निशान की वजह हैं?",
  "tests the model, not the contract": "मॉडल को परखता है, अनुबंध को नहीं",
  "the highlight": "हाइलाइट",
  "my selection": "मेरा चुना हुआ अंश",
  "Run the test": "परीक्षण चलाएँ",
  Close: "बंद करें",
  "Tip: select any words inside this clause in the text box to test your own selection.":
    "सुझाव: अपना अंश परखने के लिए पाठ-बॉक्स में इस धारा के भीतर कुछ शब्द चुनें।",
  "Highlight removed": "हाइलाइट हटाने पर",
  "Only the highlight": "सिर्फ़ हाइलाइट",
  consumer: "उपभोक्ता",
  employee: "कर्मचारी",
  b2b: "व्यवसाय–व्यवसाय",
  government: "सरकारी",
};
export const t = (lang: Language, s: string) => (lang === "हिन्दी" ? (HI[s] ?? s) : s);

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
