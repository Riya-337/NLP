import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

import * as ts from "typescript";
import { describe, expect, it } from "vitest";

import { ANNOTATORS, ERR, FAITH, KIND_LABEL, USEFULNESS } from "@/lib/annotate";
import { LANG_CODE, LANGUAGES, t } from "@/lib/i18n";
import { MESSAGES } from "@/lib/messages";
import { FAMILY_NAME, PROFILE_GROUPS, SAMPLES, STATE_LABEL, TIER_LABEL } from "@/lib/review";

const SRC = join(__dirname, "..");
const DEVANAGARI = /[ऀ-ॿ]/;

/** Screens that must be fully translated, the two research pages (components/annotate) included. */
const TRANSLATED_SCREENS = [
  "components/annotate/FreshWorkspace.tsx",
  "components/annotate/StudyWorkspace.tsx",
  "components/annotate/StudyAnnotate.tsx",
  "components/annotate/StudyReview.tsx",
  "components/annotate/ui.tsx",
  "components/ReviewWorkspace.tsx",
  "components/Probe.tsx",
  "components/Glossary.tsx",
  "components/ResultsPage.tsx",
  "components/PlainWords.tsx",
  "components/Glance.tsx",
  "routes/index.tsx",
  "routes/__root.tsx",
];

/** Product and file-type names, keyboard keys and symbols: the same in every language. */
const SAME_EVERYWHERE = new Set([
  "TF-IDF",
  "Legal-BERT",
  "GST",
  "Esc",
  "IN",
  "Enter", // the key cap on a keyboard
  "https://…", // example web address in a form box
  // commands and file paths shown in code boxes
  "python -m src.experiments.fresh_eval",
  "python -m src.experiments.collect_utos_preds",
  "reports/runs/&lt;system&gt;/utos_flagged.jsonl",
  "Clause Risk Lab — Clearer contract reviews", // page title / meta (server-rendered, not a screen)
]);
/** Strings in these files that are page metadata or code, not text a reader sees. */
const NOT_VISIBLE = /^(width=device-width|[a-z]+[-:][a-z:-]+)/;

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) {
      if (!["ui", "test"].includes(e.name)) walk(p, out);
    } else if (/\.(ts|tsx)$/.test(e.name) && !/routeTree\.gen|\.d\.ts$/.test(e.name)) out.push(p);
  }
  return out;
}

function parse(file: string) {
  return ts.createSourceFile(
    file,
    readFileSync(file, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
}

const isT = (n: ts.Node): n is ts.CallExpression =>
  ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === "t";

/** Every literal key passed to t(language, "...") anywhere in the code. */
function usedKeys(): Map<string, string> {
  const keys = new Map<string, string>();
  for (const f of walk(SRC)) {
    const visit = (n: ts.Node) => {
      const arg = isT(n) ? n.arguments[1] : undefined;
      // t(language, "a"), t(language, condition ? "a" : "b" ...) (nested too), t(language, x ?? "a")
      const literals = (e: ts.Expression): ts.Expression[] =>
        ts.isConditionalExpression(e)
          ? [...literals(e.whenTrue), ...literals(e.whenFalse)]
          : ts.isParenthesizedExpression(e)
            ? literals(e.expression)
            : ts.isBinaryExpression(e) &&
                e.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
              ? [...literals(e.left), ...literals(e.right)]
              : [e];
      for (const p of arg ? literals(arg) : [])
        if (ts.isStringLiteralLike(p)) keys.set(p.text, relative(SRC, f));
      ts.forEachChild(n, visit);
    };
    visit(parse(f));
  }
  return keys;
}

/** Strings the code builds keys from at run time (tables of labels, section names, error messages). */
const DYNAMIC_KEYS = [
  ...Object.values(TIER_LABEL),
  ...Object.values(FAMILY_NAME),
  ...Object.values(STATE_LABEL),
  ...SAMPLES.flatMap((s) => [s.label, s.kind]),
  ...Object.values(PROFILE_GROUPS).flat(),
  "All",
  "Sample",
  "Your text",
  "commercial contract",
  "consumer terms",
  "unavailable",
  // section names and page headings in routes/index.tsx
  "Review",
  "Results",
  "Indian sample",
  "Faithfulness study",
  "Method",
  "RESEARCH SNAPSHOT",
  "What the checker found, and how well it does.",
  "The top of this page follows what you do: the contract you last checked and your marks on the Indian documents. The saved research figures come after.",
  "TEST ON INDIAN DOCUMENTS",
  "Test the checker on Indian documents.",
  "Mark real Indian documents by hand, so the app can measure how well its checker works on them.",
  "RATING STUDY",
  "Do the reasons follow the words?",
  "A small study: two people rate whether each plain-language reason really follows from the exact words of the clause, without knowing which tool wrote it.",
  "ABOUT THIS RESEARCH",
  "How to read this work.",
  "The numbers describe a research prototype—not legal advice, a prediction of legal outcomes, or a guarantee.",
  // the two research pages: wording kept in tables (lib/annotate.ts) and shown through t() at the screen
  ...ANNOTATORS.map((a) => a.label),
  ...Object.values(KIND_LABEL),
  ...FAITH.flatMap((f) => [f.label, f.help]),
  ...ERR.map((x) => x.label),
  ...USEFULNESS,
  "India",
  "Elsewhere",
  "Yes",
  "No",
  "2 · operative language, nothing extra",
  "1 · padded or clipped",
  "0 · not the operative language",
  "Protocol",
  "Codebook",
  "Annotate",
  "Agreement",
  "Adjudicate",
  "Results (unblinds)",
  "Freeze", // the button's name, shown as "{what}: done."
  "Build sample",
  "3 · Faithfulness (ordinal α)",
  "2 · Span relevance (ordinal α)",
  "4 · Usefulness (ordinal α)",
  "1 · Span validity (Cohen κ)",
  "Verbatim",
  "Span relevance",
  "Faithfulness",
  "Usefulness",
  "Comprehensiveness",
  "Sufficiency (negated)",
  "the study items have already been picked using the Indian documents, so a document can no longer be removed", // sent by the server
  "settled by discussion",
  "both agreed",
  "Annotator 1’s label, disagreement not settled",
  "Annotator 1 only",
  "Annotator 2 only",
  "Cohen's kappa on units both annotators labelled; per-label kappa is unstable when positives < ~10.", // sent by the server
  // the server's file-reading messages (shown through serverMessage in review.ts)
  "No text layer found - this looks like a scanned PDF. OCR is not included.",
  "Document truncated to the first {n} characters.",
  "Unsupported file type '{ext}'. Use .txt, .md, .pdf or .docx.",
  "This looks like a binary file, not text.",
  "File too large (limit {n} MB).",
  // messages kept in state and shown through t()
  "Could not reach the analysis service. Start it with: python -m src.serve.app",
  "Add a few sentences first: the text is too short to review.",
  "This text is mostly not in English letters. The checker reads English contracts only: paste the English version of the document.",
  // reading-level bands (PlainWords)
  "easy to read",
  "fairly plain",
  "hard to read",
  "very hard to read",
];

/** JSX attributes whose string value a reader sees (checked on the translated screens). */
const ATTRIBUTES_WITH_TEXT = [
  "title",
  "placeholder",
  "aria-label",
  "alt",
  "label",
  "detail",
  "name",
  "score",
  "text",
];

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("the message catalog", () => {
  const keys = usedKeys();

  it("has Simple English and Hindi wording for every key the code uses", () => {
    expect(keys.size).toBeGreaterThan(200); // the scan really found the calls
    const missing = [...keys.keys(), ...DYNAMIC_KEYS].filter((k) => !MESSAGES[k]);
    expect(missing).toEqual([]);
  });

  it("has no empty entries, and Hindi is written in Devanagari (except product names)", () => {
    for (const [key, [simple, hi]] of Object.entries(MESSAGES)) {
      expect(simple.trim(), key).not.toBe("");
      expect(hi.trim(), key).not.toBe("");
      if (
        !SAME_EVERYWHERE.has(key) &&
        !/^(Legal-BERT|Unfair-ToS ·|Clause Risk Lab|GST|IN|Integrated Gradients|Attention rollout)/.test(
          key,
        )
      )
        expect(DEVANAGARI.test(hi), `Hindi for “${key}”`).toBe(true);
    }
  });

  it("keeps the {placeholders} and the singular|plural split of the English in both languages", () => {
    for (const [key, [simple, hi]] of Object.entries(MESSAGES)) {
      for (const [name, text] of [
        ["Simple English", simple === "=" ? key : simple],
        ["Hindi", hi],
      ] as const) {
        expect(placeholders(text), `${name} for “${key}”`).toEqual(placeholders(key));
        expect(text.includes("|"), `${name} plural form for “${key}”`).toBe(key.includes("|"));
      }
    }
  });

  it("makes Simple English really different from English for sentences (not just a copy)", () => {
    const sentences = Object.entries(MESSAGES).filter(([k]) => k.split(/\s+/).length >= 6);
    const different = sentences.filter(([k, [simple]]) => simple !== "=" && simple !== k);
    expect(sentences.length).toBeGreaterThan(60);
    expect(different.length / sentences.length).toBeGreaterThan(0.9);
  });

  it("has no catalog entry that nothing uses (a typo in a key would otherwise hide a missing translation)", () => {
    const known = new Set([...keys.keys(), ...DYNAMIC_KEYS]);
    const unused = Object.keys(MESSAGES).filter((k) => !known.has(k));
    expect(unused).toEqual([]);
  });
});

describe("t()", () => {
  it("returns the English key in English, the catalog wording otherwise, and English when a key is unknown", () => {
    expect(t("English", "Export")).toBe("Export");
    expect(t("Simple English", "Export")).toBe("Save a copy");
    expect(t("हिन्दी", "Export")).toBe("निर्यात");
    expect(t("हिन्दी", "No such sentence")).toBe("No such sentence");
    expect(t("Simple English", "Quote")).toBe("Quote"); // "=" keeps the English
  });

  it("fills {placeholders}, leaves unknown ones visible, and picks singular or plural", () => {
    expect(t("English", "{name} is loaded.", { name: "a.pdf" })).toBe("a.pdf is loaded.");
    expect(t("हिन्दी", "{name} is loaded.", { name: "a.pdf" })).toBe("a.pdf लोड हो गई।");
    expect(t("English", "{name} is loaded.", {})).toBe("{name} is loaded.");
    expect(t("English", "flag|flags", { n: 1 })).toBe("flag");
    expect(t("English", "flag|flags", { n: 2 })).toBe("flags");
    expect(t("English", "flag|flags", { n: 0 })).toBe("flags");
    expect(t("हिन्दी", "{n} legal pointer|{n} legal pointers", { n: 1 })).toBe("1 क़ानूनी संकेत");
    expect(t("Simple English", "{n} legal pointer|{n} legal pointers", { n: 3 })).toBe(
      "3 law pointers",
    );
  });

  it("knows the three languages", () => {
    expect(LANGUAGES.map((l) => LANG_CODE[l])).toEqual(["en", "simple", "hi"]);
  });
});

describe("the translated screens", () => {
  it("send every piece of visible text through t() (nothing is left in English by accident)", () => {
    const left: string[] = [];
    for (const rel of TRANSLATED_SCREENS) {
      const file = join(SRC, rel);
      const sf = parse(file);
      const inT = (n: ts.Node) => {
        for (let p = n.parent; p; p = p.parent) if (isT(p)) return true;
        return false;
      };
      const letters = /[A-Za-z]{2,}/;
      const visit = (n: ts.Node) => {
        const line = sf.getLineAndCharacterOfPosition(n.getStart()).line + 1;
        if (ts.isJsxText(n)) {
          const text = n.getText().replace(/\s+/g, " ").trim();
          if (letters.test(text) && !SAME_EVERYWHERE.has(text))
            left.push(`${rel}:${line} text “${text.slice(0, 60)}”`);
        } else if (
          ts.isJsxAttribute(n) &&
          ATTRIBUTES_WITH_TEXT.includes(n.name.getText()) &&
          n.initializer &&
          ts.isStringLiteral(n.initializer)
        ) {
          const text = n.initializer.text;
          if (letters.test(text) && !SAME_EVERYWHERE.has(text) && !inT(n))
            left.push(`${rel}:${line} attribute ${n.name.getText()}="${text.slice(0, 60)}"`);
        } else if (ts.isStringLiteral(n) && !inT(n) && ts.isJsxExpression(n.parent)) {
          // {"words"} inside JSX
          if (letters.test(n.text) && !SAME_EVERYWHERE.has(n.text) && !NOT_VISIBLE.test(n.text))
            left.push(`${rel}:${line} expression “${n.text.slice(0, 60)}”`);
        }
        ts.forEachChild(n, visit);
      };
      visit(sf);
    }
    expect(left).toEqual([]);
  });
});
