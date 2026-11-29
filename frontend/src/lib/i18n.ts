import { MESSAGES } from "./messages";

/**
 * The three ways the app can speak.
 *  - English:        the wording as written (legal, formal).
 *  - Simple English: the same thing in everyday words and short sentences, for readers who find legal English hard.
 *  - हिन्दी:         hand-written Hindi (not machine translated). Contract text itself is only translated on request, by the offline model.
 */
export type Language = "English" | "Simple English" | "हिन्दी";
export const LANGUAGES: Language[] = ["English", "Simple English", "हिन्दी"];
export type LangCode = "en" | "simple" | "hi";
export const LANG_CODE: Record<Language, LangCode> = {
  English: "en",
  "Simple English": "simple",
  हिन्दी: "hi",
};

const STORAGE_KEY = "clause-risk-lab.language";

/** The reader's last choice, or English. Browser storage can be blocked (private window), so this never throws. */
export function loadLanguage(): Language {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    return LANGUAGES.find((l) => l === saved) ?? "English";
  } catch {
    return "English";
  }
}

export function saveLanguage(language: Language): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, language);
  } catch {
    /* blocked storage: the choice simply is not remembered */
  }
}

export type Vars = Record<string, string | number>;

/**
 * Text with a "|" has two forms, "one|many". English and Simple English use the first when n is 1; Hindi when n is 0 or 1.
 * Placeholders are written {name}; a placeholder with no value is left as written so a mistake is visible, not blank.
 */
function pick(text: string, lc: LangCode, n: number | undefined): string {
  if (n === undefined || !text.includes("|")) return text;
  const [one = "", many = one] = text.split("|");
  const singular = lc === "hi" ? n === 0 || n === 1 : n === 1;
  return singular ? one : many;
}

/**
 * The interface wording in the chosen language. The English sentence IS the key, so the code stays readable and a missing
 * translation falls back to English instead of a blank. `src/test/i18n.test.ts` fails if a key used in the code has no
 * Simple English and Hindi entry in `messages.ts`, or if visible text in the translated screens bypasses this function.
 */
export function t(lang: Language, key: string, vars?: Vars): string {
  const lc = LANG_CODE[lang];
  const entry = MESSAGES[key];
  const raw =
    lc === "en" || !entry ? key : lc === "hi" ? entry[1] : entry[0] === "=" ? key : entry[0];
  const text = pick(raw, lc, typeof vars?.["n"] === "number" ? vars["n"] : undefined);
  return vars
    ? text.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
    : text;
}
