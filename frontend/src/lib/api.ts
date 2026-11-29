// Client for the Clause Risk Lab backend (FastAPI, `python -m src.serve.app`). The dev server proxies /api/* to it
// (see vite.config.ts), so every call here is same-origin. All of these run in the browser only (event handlers / effects).

export type Tier = "strict" | "balanced" | "thorough";
export interface Slots {
  says: string;
  why: string;
  look: string;
}
export interface Explanation {
  says: string;
  why: string;
  look: string;
  supported?: boolean;
  generator?: string;
  i18n?: Record<string, Slots>;
}
export interface Finding {
  id: string;
  system: string; // tfidf | legalbert | llm | india
  label: string;
  display: string;
  family: string;
  score: number;
  tier: Tier;
  unit: { i: number; start: number; end: number };
  evidence: { start: number; end: number; tier: number }[];
  explanation: Explanation | null;
  definition: string;
  india_cue?: boolean;
  lens?: string[];
  /** per language: the label's name, definition and one plain sentence about what it means for the reader ("en" carries only the gist) */
  i18n?: Record<string, { display?: string; definition?: string; gist?: string }>;
}
export interface LensEntry {
  id: string;
  labels: string[];
  title: string;
  statute: string;
  section: string;
  gist: string;
  applies_to: string[];
  elsewhere: string;
  check: string;
  status: "verified-secondary" | "verified-definition" | "to-verify";
  source: string | null;
  i18n?: Record<
    string,
    {
      title: string;
      gist: string;
      elsewhere: string;
      check: string;
      statute?: string;
      section?: string;
    }
  >;
}
export interface Lens {
  disclaimer: string;
  groups: Record<string, string>;
  entries: LensEntry[];
  i18n?: Record<
    string,
    { disclaimer: string; groups: Record<string, string>; status: Record<string, string> }
  >;
}
export interface MtEngine {
  key: string;
  model: string;
  size_mb: number;
  memory_mb: number;
  licence: string;
  available: boolean;
}
export interface MtLanguage {
  code: string;
  name: string;
  native: string;
  engine: string;
  model: string;
  size_mb: number;
  memory_mb: number;
  licence: string;
  available: boolean;
  engines: MtEngine[];
}
export interface MtStatus {
  enabled: boolean;
  max_chars: number;
  languages: MtLanguage[];
}
export interface Translation {
  translation: string;
  model: string;
  seconds: number;
  cached: boolean;
  missing_numbers: string[];
  appended_facts: string[];
  /** set by the server when the answer did not come from the model the reader asked for */
  note?: string;
}
export interface GlossaryTerm {
  id: string;
  term: string;
  pattern: string; // a regular expression (no flags) that finds the term in a quote
  simple: string;
  hi: string;
}
/** How hard a text is to read (from the backend's own counter: Flesch-Kincaid grade, share of long words, legal/archaic wording per 100 words). */
export interface Reading {
  words: number;
  sentences: number;
  avg_sentence: number;
  fk_grade: number;
  flesch: number;
  hard_pct: number;
  legalese: number;
}
/** The contract's own wording rewritten in plain English by fixed rules (POST /api/simplify). Every change is listed; an unsafe rewrite is not used. */
export interface PlainResult {
  plain: string;
  changed: boolean;
  safe: boolean;
  note: string | null;
  changes: { kind: string; before: string; after: string }[];
  checks: Record<string, boolean>;
  ambiguities: { id: string; kind: string; start: number; end: number }[];
  metrics: { before: Reading; after: Reading } | null;
}
export interface InThreeLanguages {
  en: string;
  simple: string;
  hi: string;
}
export interface VagueItem {
  id: string;
  kind: string;
  why: InThreeLanguages;
  ask: InThreeLanguages;
}
export interface Vague {
  kinds: Record<string, InThreeLanguages>;
  items: VagueItem[];
}
/** What happens to the score when the highlighted words are removed / kept alone (ERASER comprehensiveness / sufficiency). */
export interface ProbeResult {
  p_full: number;
  p_without: number;
  p_only: number;
  comp: number;
  suff: number;
  threshold: number;
  flag_survives_removal: boolean;
  flag_survives_only: boolean;
}
export type StreamEvent =
  | {
      type: "doc";
      text: string;
      profile: string;
      profile_source?: string;
      n_chars: number;
      detected: { profile: string; p_commercial: number; confidence: number };
    }
  | { type: "system_start"; system: string }
  | { type: "findings"; system: string; findings: Finding[]; seconds: number }
  | { type: "system_error"; system: string; error: string }
  | { type: "done"; seconds: number }
  | { type: "fatal"; error: string };

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const b = await res.json();
      msg = typeof b.detail === "string" ? b.detail : JSON.stringify(b.detail ?? b);
    } catch {
      /* not json */
    }
    throw new Error(msg || `HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => fetch("/api/health").then((r) => json<{ ok: boolean }>(r)),
  samples: () => fetch("/api/samples").then((r) => json<Record<string, string>>(r)),
  lens: () => fetch("/api/india/lens").then((r) => json<Lens>(r)),
  mtStatus: () => fetch("/api/mt/status").then((r) => json<MtStatus>(r)),
  translate: (body: { text: string; target: string; engine?: string | undefined }) =>
    fetch("/api/translate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then((r) => json<Translation>(r)),
  glossary: () => fetch("/api/glossary").then((r) => json<{ terms: GlossaryTerm[] }>(r)),
  vague: () => fetch("/api/vague").then((r) => json<Vague>(r)),
  simplify: (texts: string[], context = "") =>
    fetch("/api/simplify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ texts, context }),
    }).then((r) => json<{ results: PlainResult[] }>(r)),
  probe: (body: {
    system: string;
    profile: string;
    label: string;
    unit_text: string;
    evidence: [number, number][];
  }) =>
    fetch("/api/probe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then((r) => json<ProbeResult>(r)),
  /** Plain JSON GET/POST for the annotation endpoints (their shapes are typed where they are used). */
  get: <T>(path: string) => fetch(`/api${path}`).then((r) => json<T>(r)),
  post: <T>(path: string, body: unknown) =>
    fetch(`/api${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }).then((r) => json<T>(r)),
  del: <T>(path: string) => fetch(`/api${path}`, { method: "DELETE" }).then((r) => json<T>(r)),
  extract: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return fetch("/api/extract", { method: "POST", body: fd }).then((r) =>
      json<{ text: string; info: { pages?: number; warning?: string } }>(r),
    );
  },
};

/** Run an analysis and call `onEvent` for every NDJSON line as it arrives (results stream in per system). */
export async function analyze(
  body: { text: string; systems: string[]; profile?: "auto" | "consumer" | "commercial" },
  onEvent: (e: StreamEvent) => void,
  signal?: AbortSignal,
): Promise<void> {
  const res = await fetch("/api/analyze", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ profile: "auto", ...body }),
    ...(signal ? { signal } : {}),
  });
  if (!res.ok || !res.body) {
    await json(res); // throws with the server's message
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i: number;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onEvent(JSON.parse(line) as StreamEvent);
    }
  }
  if (buf.trim()) onEvent(JSON.parse(buf) as StreamEvent);
}
