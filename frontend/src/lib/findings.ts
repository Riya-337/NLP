import type { Analysis, Finding, Merged, Preset, Tier } from "../types";

export const TIER_RANK: Record<Tier, number> = { thorough: 0, balanced: 1, strict: 2 };
export const TIER_LABEL: Record<Tier, string> = { strict: "High confidence", balanced: "Likely", thorough: "Possible" };
export const PRESET_LABEL: Record<Preset, string> = { thorough: "Thorough", balanced: "Balanced", strict: "Strict" };
export const SYSTEM_SHORT: Record<string, string> = { tfidf: "TF-IDF", legalbert: "Legal-BERT", llm: "LLM", india: "India checks" };
export const SYSTEM_ORDER = ["legalbert", "tfidf", "llm", "india"];
/** The systems that PREDICT clause types (the India checks are rules, not a predictor to agree or disagree with). */
export const isModel = (s: string) => s !== "india";

/** A finding is shown under a preset iff its confidence tier is at least that preset's bar.
 *  The presets are nested by construction (Thorough ⊇ Balanced ⊇ Strict). */
export const passes = (f: Finding, preset: Preset) => TIER_RANK[f.tier] >= TIER_RANK[preset];

export function mergeFindings(a: Analysis, preset: Preset, systems: string[]): Merged[] {
  const map = new Map<string, Merged>();
  for (const s of systems) {
    const run = a.runs[s];
    if (!run || run.status !== "done") continue;
    for (const f of run.findings) {
      if (!passes(f, preset)) continue;
      const key = `${f.unit.i}|${f.label}`;
      let m = map.get(key);
      if (!m) {
        m = { key, unit: f.unit, label: f.label, display: f.display, family: f.family, by: {}, systems: [], tier: f.tier, score: f.score };
        map.set(key, m);
      }
      // keep the best-scoring finding per system for this (unit, label)
      if (!m.by[s] || f.score > m.by[s].score) m.by[s] = f;
      if (!m.systems.includes(s)) m.systems.push(s);
    }
  }
  const out = [...map.values()];
  for (const m of out) {
    const fs = Object.values(m.by);
    m.score = Math.max(...fs.map((f) => f.score));
    m.tier = fs.reduce((t, f) => (TIER_RANK[f.tier] > TIER_RANK[t] ? f.tier : t), "thorough" as Tier);
  }
  return out;
}

/** The finding that leads a merged card: the preferred system if it flagged it, else the first available. */
export function lead(m: Merged, prefer: string): Finding {
  return m.by[prefer] ?? m.by[SYSTEM_ORDER.find((s) => m.by[s]) ?? m.systems[0]];
}

export function evidenceFor(f: Finding, budget: "auto" | "10" | "20" | "30" | "50"): [number, number][] {
  if (budget !== "auto" && f.evidence_budgets[budget]?.length) return f.evidence_budgets[budget];
  return f.evidence.map((e) => [e.start, e.end] as [number, number]);
}

export function sortMerged(ms: Merged[], by: "position" | "confidence"): Merged[] {
  const c = [...ms];
  if (by === "position") c.sort((a, b) => a.unit.start - b.unit.start || b.score - a.score);
  else c.sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier] || b.score - a.score);
  return c;
}

export function hashText(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
