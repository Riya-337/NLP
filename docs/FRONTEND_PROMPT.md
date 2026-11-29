# Prompt for an app builder — Clause Risk Lab frontend

Paste everything between the two horizontal rules into the app builder. Build it in the phases listed at the end (builders work best that way).
The backend is a separate FastAPI service; the builder only builds the frontend and starts with **mock data** so the preview works without it.

---

## 1. What you are building

**Clause Risk Lab** is a web app that helps ordinary people in India read a contract or a Terms of Service **before they sign it**. The user pastes text or uploads a PDF/Word file. The app highlights clauses that may work against them (for example: the company can change the terms at any time, cut off the account without notice, send every dispute to a distant court, or choose the arbitrator itself). For each highlight it shows (1) the **exact words from the document**, (2) a short **plain-language reason**, and (3) a few **Indian-law review pointers** ("what to look at", never a legal verdict).

Audience: first-time renters, gig workers, freelancers, small shop owners, students and families — many of whom are **not fluent in English, especially formal legal English**. Some are on an older Android phone with a slow connection. Treat clarity, calm and trust as the whole point.

This is a college project, not a commercial product. It must **never** look like it gives legal advice.

## 2. Tone and look: formal, legal-looking, and friendly

Think "a well-run legal aid clinic", not "a startup" and not "a government portal".

- **Feeling:** calm, trustworthy, orderly, welcoming. Plain everyday words in the interface; the formal look comes from layout and typography, not from jargon.
- **Metaphors:** a bound document, ruled margins, numbered clauses (§), marginal notes, a ledger. A subtle "verified" stamp on quotes that were found word-for-word in the document.
- **Palette (check every pairing for WCAG AA):** ink navy `#14213D` (text, headings), ivory paper `#FBF8F1` (page), warm white `#FFFFFF` (cards), brass `#B08D57` (accents, rules, focus rings), slate `#5B6577` (secondary text). Risk families get six muted, distinguishable colours — liability shifting maroon `#8C2F39`, exit restriction ochre `#B7791F`, unilateral power indigo `#4B3F9E`, dispute capture teal `#1F7A7A`, rights transfer plum `#7A3E7E`, obligation expansion pine `#3F6B4A` — and **never rely on colour alone**: always pair with an icon and the family name. Provide a dark theme that keeps the same character.
- **Type:** headings in a serif with gravitas (Source Serif 4 or Libre Baskerville); body in a highly legible sans (Inter or Noto Sans). Load **Noto Sans Devanagari** and **Noto Serif Devanagari** so Hindi renders beautifully, and make the layout tolerant of scripts that run 20–40 % longer than English and of Indic line heights (use `line-height ≥ 1.6`). Base size 17 px, with an A− / A / A+ text-size control.
- **Details:** thin double rule under page titles, small-caps section labels, generous whitespace, 8 px grid, 12 px radius cards with a hairline border (no heavy shadows), a quiet scales-of-justice or column icon as the logo. **Do not use the Indian national emblem, the Ashoka lion capital, the Ashoka Chakra, the tricolour, or any government logo** — their use is restricted and would imply official endorsement.
- **Friendly touches:** a three-step "How it works" strip on the first screen (1 Paste · 2 Review the highlights · 3 Decide what to ask), reassuring micro-copy ("Your document stays on this computer"), sample documents one click away, glossary hover-cards on legal terms (arbitration, jurisdiction, indemnity, force majeure, stamp duty), and kind empty/error states.

## 3. Navigation and screens

Top bar on desktop with five items; on mobile it becomes a bottom tab bar. Always visible: logo, **language switcher** (see §6), text-size control, theme toggle. Footer on every page: the disclaimer (§5).

1. **Review** (home) — the core screen, described in §4.
2. **Results** — evidence for how well the detectors work: tables and simple charts (macro-F1 per system with confidence intervals, faithfulness bars, an "Indian sample" card). Use clean hand-built SVG or Recharts. Cards that have no data show a friendly "Not run yet" state with the command to run (`code` block). Mock a few cards.
3. **Indian sample** — an annotation workspace: list of Indian documents with progress bars, an "Add a document" form (name, source URL, date, kind = Consumer ToS / Government contract / Other contract, region = India / Elsewhere, big textarea), and a labelling view: sentence list on the left-centre, eight category buttons with keyboard keys 1–8 on the left, `0` = fair, `j`/`k` next/previous.
4. **Study** — a protocol checklist (6 steps), annotate view (item card with highlighted span, predicted label, explanation, and four rating controls), agreement and results tabs. Mock minimal content; it is a researcher tool, so keep it tidy rather than decorative.
5. **About** — plain-language explanation of the method, the limits ("pointers, not advice"), and the data sources. Include the glossary here too.

## 4. The Review screen (spend most effort here)

**Input state:** large paste area with character count, drag-and-drop for `.txt .pdf .docx`, two prominent sample buttons ("Try an Indian e-commerce ToS", "Try an Indian government contract") and two smaller ones (US-style ToS, US-style supply agreement). Options in a collapsible "More options" panel: document type (Auto / Consumer terms / Commercial contract), systems to run (TF-IDF default; Legal-BERT optional; LLM disabled with an explanatory note), **Review lens: India (default) / Generic**, explanations may use "Only the highlight" / "Whole sentence". Primary button: **Analyse document**.

**Results state — two panes on desktop, tabs ("Document" / "Findings") on mobile:**

- **Header strip:** document type chip ("Consumer terms · auto-detected"), `2,023 chars · 27 clauses`, timings per system ("TF-IDF: 14 in 2.98 s", "India checks: 6 in 0.03 s"), export buttons (Markdown, JSON, Print/PDF with a tidy print stylesheet that includes the disclaimer).
- **Risk family summary:** six chips with counts; clicking filters.
- **Controls:** reviewer setting segmented control Thorough / Balanced / Strict with one plain sentence ("At Balanced, about 77 % of flags were right and it found about 75 % of the unfair clauses"), highlight-length control (Auto / 10 / 20 / 30 / 50 %), "Show reviewed/dismissed" toggle, "Only where all systems agree" toggle.
- **Document pane:** the full text, clause numbers preserved, the evidence words highlighted in the family colour with an underline style per family (colour-blind safe), a thin minimap on the right edge showing where flags are, click a highlight to select its card and vice versa. Keep the text selectable and **never edit or reflow it**.
- **Findings pane:** a list of cards, sortable "In order / By confidence". Each card:
  - header: label name (e.g. "Unilateral termination"), family icon + name, confidence badge (High / Likely / Possible — with the percentage on hover), `≈44 % into the document`;
  - **"What the document says"** — the verbatim quote in a block-quote with a "✓ quote verified" stamp and character range;
  - **"In plain words"** — three short slots: *What it says · Why it may work against you · What to look at* (≤ 60 words total);
  - **Indian-law review pointers** (when the lens is on) as a collapsible block: title, statute + section, a status badge (`verified` / `to verify`), "Applies to" chips (Consumer · Employee · Business-to-business · Government), a gentle amber note "May not apply to this kind of document" when relevant, "Elsewhere" and "Look at" lines, plus the italic disclaimer;
  - **rule cards** (Indian checks such as "Seat / venue of arbitration", "Arbitrator chosen by one party", "Stamp duty", "GST / taxes") look different: a "rule" chip instead of a confidence badge and the caption "India check · exact text match";
  - actions: ✓ Reviewed · ⚖ Needs a lawyer · Dismiss · Copy citation, and an optional "Test this highlight" (counterfactual probe) panel with a small before/after bar.
- **Keyboard:** `j`/`k` next/previous finding, `r` reviewed, `l` needs a lawyer, `d` dismiss, `Esc` clear; show a discreet shortcut hint, and make everything operable without a mouse. Review states persist in `localStorage`.
- **Streaming:** results arrive per system; show skeleton cards and a progress line, never a blank screen.

## 5. Content rules that must survive the redesign

1. **Quotes are verbatim.** Never paraphrase, translate in place, truncate silently, or restyle the words of the document. Anything shown as "what the document says" is exactly the stored string.
2. **Not legal advice.** A short disclaimer sits in the footer of every page and at the foot of every lens block: *"This tool flags patterns that may disadvantage a party. It is not legal advice and does not assess whether any clause is lawful or enforceable."* Never use the words *illegal, unlawful, invalid, unenforceable* in generated or static copy; use "worth checking", "may", "look at".
3. **Show verification status** on every Indian-law pointer; `to verify` must be visible without a hover.
4. **Never invent numbers.** Show only what the data contains. Empty values render as "–".
5. **Privacy:** a visible line "Your text is analysed on this machine and is not sent to third parties." (Keep it configurable text; if translation features that use the browser are enabled, the card says so.)

## 6. Languages — design for it now, switch it on later

Add the scaffolding **now**; I will fill the content from the backend later.

- A **language switcher** in the top bar (globe icon): *English · हिन्दी*, plus a "More languages" entry that opens a small popover listing e.g. বাংলা, தமிழ், తెలుగు, मराठी, ગુજરાતી, ಕನ್ನಡ, മലയാളം, ਪੰਜਾਬੀ, اردو with the note "Quotes only, via your browser's on-device translator (if available)". The choice is stored in `localStorage` under `crisk.lang` and sets `<html lang>`.
- A small `t()` helper with `en` and `hi` dictionaries for **all interface text** (write the Hindi yourself, in simple everyday Hindi). Use keys, not English strings, so more languages can be added by dropping in a file.
- On every finding card, reserve a **"Read in हिन्दी"** segmented toggle (English | हिन्दी | Both side by side). It switches the three plain-language slots and the lens text. If a translation is missing it falls back to English and shows a tiny "English only" tag. The verbatim quote stays English with an optional **"Translate this quote"** button underneath (hidden when the browser cannot do it) that shows the result in a visibly different, italic, lighter box labelled *"Machine translation — the English wording is what the contract says."*
- A **"Simple summary"** card above the findings list (collapsible), reserved for a 4–5 line plain-language overview of the whole document in the chosen language.
- Layout must hold up with long Hindi strings, Devanagari conjuncts, and right-to-left Urdu (use logical CSS properties: `margin-inline`, `padding-inline`, `text-align: start`).

## 7. Data contract (build against mock data first)

Put all network code in one file `src/api.ts` with `VITE_USE_MOCK` (default `true`) and `VITE_API_BASE` (default `/api`). Mock mode must simulate the NDJSON stream with realistic delays. Keep types in `src/types.ts`.

Endpoints: `GET /api/meta` · `GET /api/samples` · `GET /api/india/lens` · `POST /api/extract` (multipart file → `{text, info}`) · `POST /api/analyze` (JSON `{text, profile: "auto"|"consumer"|"commercial", systems: ("tfidf"|"legalbert"|"india")[], explain_mode: "span"|"unit", label_scope: "risk"|"all"}` → **NDJSON stream**) · `POST /api/probe` · `GET /api/results` · `GET /api/results/{name}` · `GET /fresh/docs`, `POST /fresh/docs`, `GET /fresh/docs/{id}?annotator=annotator1`, `POST /fresh/label` · `GET /study/state`, `GET /study/next?annotator=...`, `POST /study/label`.

Stream events, one JSON object per line:

```json
{"type":"doc","text":"…full text…","units":[[0,26,"h",0,26],[27,239,"s",27,239]],"detected":{"profile":"consumer","p_commercial":0.08,"confidence":0.92,"n_units":27},"profile":"consumer","profile_source":"auto","n_chars":2023}
{"type":"system_start","system":"tfidf"}
{"type":"findings","system":"tfidf","seconds":2.98,"findings":[ /* Finding[] */ ],"presets":{"balanced":{"precision":0.77,"recall":0.75}}}
{"type":"findings","system":"india","seconds":0.03,"findings":[ /* rule cards */ ]}
{"type":"system_error","system":"legalbert","error":"unavailable"}
{"type":"done","seconds":3.1}
```

Types (extend, do not rename):

```ts
type Tier = "strict" | "balanced" | "thorough";
interface Finding {
  id: string; system: "tfidf" | "legalbert" | "llm" | "india"; label: string; display: string;
  family: "liability_shifting" | "exit_restriction" | "unilateral_power" | "dispute_capture" | "rights_transfer" | "obligation_expansion";
  score: number; tier: Tier;                        // tier = the loosest preset at which it is flagged
  unit: { i: number; start: number; end: number };  // the sentence/clause, character offsets into doc text
  evidence: { start: number; end: number; tier: number }[];          // the verbatim words (offsets into doc text)
  evidence_budgets: Record<"10" | "20" | "30" | "50", [number, number][]>;
  explanation: null | { says: string; why: string; look: string; source: string; supported?: boolean; words: number;
                        i18n?: Record<string, { says: string; why: string; look: string }> };   // planned
  definition: string;
  india_cue?: boolean; lens?: string[];             // rule cards: evidence IS the matched text; lens = ids of lens entries
  i18n?: Record<string, { display: string; definition: string }>;                              // planned
}
interface LensEntry {
  id: string; labels: string[]; title: string; statute: string; section: string; gist: string;
  applies_to: ("consumer" | "employee" | "b2b" | "government")[]; elsewhere: string; check: string;
  status: "verified-secondary" | "verified-definition" | "to-verify"; source: string | null;
  i18n?: Record<string, { title: string; gist: string; elsewhere: string; check: string }>;   // planned
}
interface Meta { families: Record<string, { name: string; blurb: string; i18n?: Record<string, { name: string; blurb: string }> }>;
  labels: Record<string, { display: string; family: string; definition: string; profile: "consumer" | "commercial"; i18n?: Record<string, { display: string; definition: string }> }>;
  disclaimer: string; languages?: { code: string; name: string; native: string; mode: "full" | "on-device" }[]; /* planned */ }
```

One realistic mock finding to copy:

```json
{"id":"tfidf|11|Unilateral termination|0","system":"tfidf","label":"Unilateral termination","display":"Unilateral termination","family":"exit_restriction","score":1.0,"tier":"strict",
 "unit":{"i":11,"start":812,"end":960},"evidence":[{"start":812,"end":871,"tier":1}],"evidence_budgets":{"10":[[830,850]],"20":[[820,860]],"30":[[812,871]],"50":[[812,880]]},
 "explanation":{"says":"The provider says it can close your account at any time, for any reason or none, without telling you first.","why":"You could lose access to the service, and anything tied to it, with little or no warning.","look":"Look for a notice period, a list of specific reasons, and a way to appeal or get a refund.","source":"We may suspend or terminate your account … without prior notice","words":52,
  "i18n":{"hi":{"says":"कंपनी कहती है कि वह कभी भी, किसी भी कारण से (या बिना कारण) आपका खाता बंद कर सकती है, और पहले आपको बताएगी भी नहीं।","why":"आपको बहुत कम या बिना चेतावनी के सेवा और उससे जुड़ी हर चीज़ तक पहुँच खोनी पड़ सकती है।","look":"देखें कि नोटिस की अवधि है या नहीं, क्या कारण स्पष्ट लिखे हैं, और अपील या रिफंड का तरीका है या नहीं।"}}},
 "definition":"Clauses that let the provider end or suspend your service at its discretion."}
```

Also mock one rule card (`system:"india"`, `india_cue:true`, `explanation:null`, `lens:["arb-act"]`) and two lens entries (one `to-verify`, one `verified-definition`).

## 8. Technical constraints

React + TypeScript + Vite + Tailwind + shadcn/ui is fine. Frontend only: **no Supabase, no auth, no backend code.** No heavy dependencies (the app must stay fast on a low-end phone): hand-built SVG charts or Recharts at most, no animation library beyond CSS. Responsive from 360 px up. WCAG 2.2 AA: visible focus ring (brass), 44 px touch targets, semantic landmarks, `aria-live` for streaming results, `prefers-reduced-motion` respected, high-contrast check in both themes. Long documents (up to ~230 000 characters) must scroll smoothly: render the document in chunks per clause and memoise highlights.

## 9. Build in phases (stop and show me after each)

1. **Design system and shell:** tokens, fonts, light/dark theme, top bar/bottom tab bar, footer disclaimer, language switcher and text-size control (working with the `t()` helper), empty Review screen, mock API layer.
2. **Review screen:** input state, streaming results, document pane with highlights and minimap, finding cards with plain-language slots, rule cards and the lens block, keyboard shortcuts, review states, export/print.
3. **Language layer:** card-level English / हिन्दी / Both toggle, "Translate this quote" slot, "Simple summary" card, glossary hover-cards.
4. **Results, Indian sample, Study, About** screens with mock data.
5. **Polish:** accessibility pass, mobile pass, print stylesheet, loading/empty/error states.

## 10. Acceptance checklist

- A first-time user can load a sample and reach their first highlighted clause in **under 15 seconds, with no instructions**.
- Every highlighted quote is visibly verified and unaltered; every lens pointer shows its verification status; the disclaimer is on every page.
- Switching to हिन्दी changes all interface text instantly with no layout break; missing translations fall back to English with a tag.
- Everything works with keyboard only, and at 360 px width.
- It looks like a respectable law-clinic publication — warm, ordered, trustworthy — in both themes.

---

---

## Addendum (historical: written while an in-house frontend still existed; `frontend/` has since absorbed all of it and is the only frontend)

Features the in-house frontend already has and the new version should match, with the API each uses:

* **Review summary** card above the findings (counts per family with icons, "Start with these" = top three by score, a "review aid, not a verdict" note). No overall grade, by design.
* **🔊 Listen** on the summary and on each card's three slots (browser Web Speech API; hidden when the device has no voice for the language).
* **Translate** under each quote: scope = *Quote* or *Whole clause*; `GET /api/mt/status` lists installed offline models `{code, native, model, size_mb, available}`; `POST /api/translate {text, target}` returns `{translation, model, seconds, cached, missing_numbers[], appended_facts[], dropped_terms[]}`. Show `missing_numbers` as a red "check these numbers against the English" line and `appended_facts` as "the model dropped these details; they were put back in the bracketed note". Always label it machine translation. A 503 means the model is not installed: show the `python scripts/download_mt.py hi` hint. Other languages: the browser's on-device translator, with a six-second timeout.
* **Text size** control (three steps), **word helper** toggle (`GET /api/glossary`), **Also show English** toggle.
* On narrow screens the three panes become tabs (**Findings · Document · Filters**).
* Skeleton cards while results stream in.

* **Translate engine choice**: `GET /api/mt/status` `languages[].engines[]` = `{key, model, size_mb, memory_mb, licence, available}`, best first. When two are installed for a language (e.g. Hindi: `nllb`, `marian-hi`), show a small *Better / Light* switch with the memory cost on hover ("~1.9 GB while translating" vs "~0.95 GB"), and send `engine` in `POST /api/translate` (omit for the best). Ten languages are offered offline once NLLB is installed (hi, mr, bn, ta, te, gu, kn, ml, pa, ur); show a languages list from `languages[]`, and say *"Machine translation, can be wrong; the English wording is what the contract says"* always. The first press starts a worker (about 10 s for NLLB), later presses take 1 to 3 s. NLLB's licence is non-commercial: keep it visible in an About/credits panel.
