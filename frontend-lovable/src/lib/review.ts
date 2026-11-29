import type { Finding, Lens, LensEntry, Tier } from "./api";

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
  rule: boolean; // an India rule check (the evidence is the matched text itself), not a model prediction
}

/** One card per (clause, label): the same flag from several models is merged; India rule checks stay separate cards. */
export function mergeFindings(all: Finding[]): Item[] {
  const map = new Map<string, Item>();
  for (const f of all) {
    const rule = f.system === "india";
    const key = rule ? f.id : `${f.unit.i}|${f.label}`;
    const cur = map.get(key);
    if (!cur) map.set(key, { key, lead: f, systems: [f.system], rule });
    else {
      cur.systems.push(f.system);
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
