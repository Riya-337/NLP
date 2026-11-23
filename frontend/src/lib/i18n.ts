import { useSyncExternalStore } from "react";
import type { Finding, Merged } from "../types";

/** en = the original wording · simple = Simple English (short sentences, everyday words) · hi = हिन्दी.
 *  The server sends every version of the explanation with each finding, so switching is instant and needs no re-analysis.
 *  The contract's own words (the quote) are never translated here. */
export type Lang = "en" | "simple" | "hi";
export const LANG_OPTIONS: { value: Lang; label: string; title: string }[] = [
  { value: "en", label: "English", title: "The original wording" },
  { value: "simple", label: "Simple English", title: "Short sentences and everyday words" },
  { value: "hi", label: "हिन्दी", title: "हिन्दी: सरल भाषा में" },
];

interface State { lang: Lang; both: boolean; helper: boolean; size: 0 | 1 | 2 }
export const SIZE_SCALE = [1, 1.12, 1.25];
const KEY = "crisk.i18n";
const load = (): State => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}");
    return { lang: ["en", "simple", "hi"].includes(s.lang) ? s.lang : "en", both: !!s.both, helper: s.helper !== false, size: [0, 1, 2].includes(s.size) ? s.size : 0 };
  } catch {
    return { lang: "en", both: false, helper: true, size: 0 };
  }
};
let state: State = load();
const listeners = new Set<() => void>();
const apply = () => { try { document.documentElement.lang = state.lang === "hi" ? "hi" : "en"; (document.documentElement.style as unknown as { zoom: string }).zoom = String(SIZE_SCALE[state.size]); } catch { /* no document */ } };
apply();

export function setI18n(patch: Partial<State>) {
  state = { ...state, ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage unavailable */ }
  apply();
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => { listeners.add(l); return () => listeners.delete(l); };

/** Re-renders the calling component whenever the language settings change. */
export function useLang() {
  const s = useSyncExternalStore(subscribe, () => state);
  return { ...s, setLang: (lang: Lang) => setI18n({ lang }), setBoth: (both: boolean) => setI18n({ both }), setHelper: (helper: boolean) => setI18n({ helper }), setSize: (size: 0 | 1 | 2) => setI18n({ size }) };
}

/** Interface text. Keys are the English strings, so a missing translation shows English, never a blank. */
export function tr(s: string): string {
  return state.lang === "hi" ? HI[s] ?? s : s;
}

/** The finding's label name in the current language (English fallback). */
export function nameOf(f: Pick<Finding, "i18n" | "display">, lang: Lang): string {
  return (lang !== "en" && f.i18n?.[lang]?.display) || f.display;
}
export function definitionOf(f: Pick<Finding, "i18n" | "definition">, lang: Lang): string {
  return (lang !== "en" && f.i18n?.[lang]?.definition) || f.definition;
}
export const mergedName = (m: Merged, lead: Finding, lang: Lang) => nameOf({ i18n: lead.i18n, display: m.display }, lang);

const HI: Record<string, string> = {
  // navigation and page chrome
  "Analyse": "जाँचें", "Results": "नतीजे", "Faithfulness study": "विश्वसनीयता अध्ययन", "Indian sample": "भारतीय नमूना", "Method": "तरीका",
  "Language": "भाषा", "Also show English": "अंग्रेज़ी भी दिखाएँ", "Word helper": "शब्द-सहायक",
  "Word helper explains legal terms in the quote when you hover over or tap them.": "शब्द-सहायक उद्धरण के क़ानूनी शब्दों का मतलब बताता है, जब आप उन पर माउस ले जाएँ या टैप करें।",
  "Not legal advice. This tool highlights patterns that may disadvantage a party; it does not judge whether any clause is lawful or enforceable.":
    "यह क़ानूनी सलाह नहीं है। यह टूल ऐसे पैटर्न दिखाता है जो किसी पक्ष को नुकसान पहुँचा सकते हैं; यह तय नहीं करता कि कोई धारा क़ानूनी या लागू करने योग्य है या नहीं।",
  // input screen
  "Find the clauses that work against you — and see exactly why.": "वे धाराएँ खोजें जो आपके ख़िलाफ़ जाती हैं — और ठीक-ठीक देखें कि क्यों।",
  "Paste a contract or Terms of Service here — or drop a .txt / .pdf / .docx file onto this box.": "यहाँ अनुबंध या सेवा की शर्तें चिपकाएँ — या .txt / .pdf / .docx फ़ाइल इस डिब्बे में डालें।",
  "Try: Indian e-commerce terms": "आज़माएँ: भारतीय ई-कॉमर्स की शर्तें", "Try: Indian government contract": "आज़माएँ: भारतीय सरकारी अनुबंध",
  "US-style consumer ToS": "अमेरिकी ढंग की उपभोक्ता शर्तें", "US-style supply agreement": "अमेरिकी ढंग का आपूर्ति समझौता",
  "Upload file…": "फ़ाइल अपलोड करें…", "Clear": "साफ़ करें", "characters": "अक्षर", "Analyse document": "दस्तावेज़ जाँचें", "Analysing…": "जाँच हो रही है…",
  "Document type": "दस्तावेज़ का प्रकार", "Auto-detect": "अपने-आप पहचानें", "Consumer terms": "उपभोक्ता शर्तें", "Commercial contract": "व्यावसायिक अनुबंध",
  "Systems to run": "चलाने वाले सिस्टम", "Review lens": "समीक्षा का नज़रिया", "India": "भारत", "Generic": "सामान्य", "Options": "विकल्प",
  "Explanations may use": "स्पष्टीकरण किस पर आधारित हों", "Only the highlight": "सिर्फ़ चिह्नित शब्द", "Whole sentence": "पूरा वाक्य",
  "Commercial categories": "व्यावसायिक श्रेणियाँ", "12 risk-relevant": "12 जोखिम वाली", "All 33": "सभी 33",
  // results workspace
  "← Edit document": "← दस्तावेज़ बदलें", "Export report": "रिपोर्ट निकालें", "Print / PDF": "प्रिंट / PDF", "Reviewer setting": "समीक्षा का स्तर",
  "Thorough": "विस्तृत", "Balanced": "संतुलित", "Strict": "सख़्त", "Risk families": "जोखिम के समूह", "View": "दृश्य", "Highlight length": "चिह्नित हिस्से की लंबाई", "Auto": "अपने-आप",
  "Only where all systems agree": "सिर्फ़ जहाँ सारे सिस्टम सहमत हों", "Show reviewed / dismissed": "देखे / हटाए गए भी दिखाएँ", "open": "बाकी", "In order": "क्रम से", "By confidence": "भरोसे के अनुसार",
  "Nothing flagged at this setting": "इस स्तर पर कुछ चिह्नित नहीं हुआ",
  " · auto-detected": " · अपने-आप पहचाना", " · chosen by you": " · आपने चुना", "chars": "अक्षर", "clauses": "धाराएँ",
  "Thorough shows everything plausible; Strict only the most reliable flags.": "विस्तृत स्तर हर संभावित चिह्न दिखाता है; सख़्त स्तर सिर्फ़ सबसे भरोसेमंद चिह्न।",
  "Lead system": "मुख्य सिस्टम",
  "Review summary": "समीक्षा सारांश", "Start with these": "इन्हें पहले देखें", "Listen": "सुनें", "Stop": "रोकें", "Text size": "अक्षर का आकार",
  "Findings": "निष्कर्ष", "Document": "दस्तावेज़", "Filters": "फ़िल्टर",
  "How it works": "यह कैसे काम करता है", "Paste or upload": "चिपकाएँ या अपलोड करें",
  "Paste the contract or Terms of Service, or drop a PDF or Word file. It stays on this computer.": "अनुबंध या सेवा की शर्तें चिपकाएँ, या PDF/Word फ़ाइल डालें। यह इसी कंप्यूटर पर रहता है।",
  "Read the highlights": "चिह्नित हिस्से पढ़ें",
  "Each flag shows the exact words from your document and a short reason in plain language.": "हर चिह्न आपके दस्तावेज़ के हू-ब-हू शब्द और सरल भाषा में छोटा कारण दिखाता है।",
  "Decide what to ask": "तय करें क्या पूछना है",
  "Mark what to check, ask the other side, or take it to a lawyer. This is a review aid, not advice.": "जो जाँचना है उसे चिह्नित करें, दूसरी तरफ़ से पूछें, या वकील के पास ले जाएँ। यह मदद है, सलाह नहीं।",
  "flagged clause": "चिह्नित धारा", "flagged clauses": "चिह्नित धाराएँ", "more systems running…": "और सिस्टम चल रहे हैं…",
  "High confidence": "ज़्यादा भरोसा", "Likely": "संभावित", "Possible": "हो सकता है",
  // finding card
  "What it says": "इसमें क्या लिखा है", "Why it may disadvantage you": "यह आपके लिए नुकसानदेह क्यों हो सकता है", "What to look for": "किस बात पर ध्यान दें",
  "Source (verbatim)": "मूल पाठ (हू-ब-हू)", "What this check found": "इस जाँच में क्या मिला", "rule": "नियम", "India check · exact text match": "भारत जाँच · पाठ से हू-ब-हू मिलान",
  "into the document": "दस्तावेज़ में आगे", "✓ Reviewed": "✓ देख लिया", "⚖ Needs a lawyer": "⚖ वकील से पूछना है", "Dismiss": "हटाएँ", "Copy citation": "उद्धरण कॉपी करें",
  "Reviewed": "देख लिया", "Needs a lawyer": "वकील से पूछना है", "Dismissed": "हटाया गया", "✓ quote verified": "✓ उद्धरण सत्यापित", "✗ not found": "✗ पाठ में नहीं मिला",
  "hedged — evidence thin": "सावधानी — सबूत कमज़ोर", "English only": "सिर्फ़ अंग्रेज़ी में", "In English": "अंग्रेज़ी में",
  "Translate this quote": "इस उद्धरण का अनुवाद करें", "Translating…": "अनुवाद हो रहा है…", "Translate": "अनुवाद करें", "Quote": "उद्धरण", "Whole clause": "पूरी धारा",
  "offline model": "ऑफ़लाइन मॉडल", "browser": "ब्राउज़र", "not installed": "इंस्टॉल नहीं", "Better": "बेहतर", "Light": "हल्का", "Uses about": "उपयोग लगभग", "while translating; released when idle.": "अनुवाद के दौरान; खाली रहने पर मुक्त।", "Machine translation": "मशीनी अनुवाद", "the English wording is what the contract says.": "अनुबंध में वही लिखा है जो अंग्रेज़ी में है।",
  "The offline model is not installed yet.": "ऑफ़लाइन मॉडल अभी इंस्टॉल नहीं है।",
  "Machine translation by your browser — the English wording is what the contract says.": "आपके ब्राउज़र द्वारा मशीनी अनुवाद — अनुबंध में वही लिखा है जो अंग्रेज़ी में है।",
  // lens
  "Indian-law review pointers": "भारतीय क़ानून के संकेत", "for your reading, kept apart from the explanation": "आपके पढ़ने के लिए, स्पष्टीकरण से अलग रखे गए",
  "applies to": "किस पर लागू", "may not apply to this kind of document": "इस तरह के दस्तावेज़ पर शायद लागू न हो", "Elsewhere: ": "दूसरी जगहों पर: ", "Look at: ": "देखें: ", "source ↗": "स्रोत ↗",
  "consumer": "उपभोक्ता", "employee": "कर्मचारी", "b2b": "व्यवसाय–व्यवसाय", "government": "सरकारी",
};
