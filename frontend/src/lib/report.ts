import type { Analysis, Merged, ReviewState } from "../types";
import { TIER_LABEL, SYSTEM_SHORT } from "./findings";
import type { Lang } from "./i18n";

const STATE_LABEL: Record<ReviewState, string> = { open: "Open", reviewed: "Reviewed", lawyer: "Needs a lawyer", dismissed: "Dismissed" };

export interface ReportItem {
  m: Merged;
  name?: string; // the label name in the report language (falls back to the English display name)
  evidence: [number, number][];
  says: string;
  why: string;
  look: string;
  state: ReviewState;
}

export function toMarkdown(a: Analysis, items: ReportItem[], meta: { disclaimer: string; presetLabel: string; systems: string[]; lang?: Lang }): string {
  const L: string[] = [];
  L.push(`# Clause risk report`);
  L.push(`*Generated ${new Date().toLocaleString()} · profile: ${a.profile} · reviewer setting: ${meta.presetLabel} · systems: ${meta.systems.map((s) => SYSTEM_SHORT[s] ?? s).join(", ")}*`);
  L.push(`\n> ${meta.disclaimer}\n`);
  L.push(`${items.length} flagged clause${items.length === 1 ? "" : "s"} in ${a.n_chars.toLocaleString()} characters. Offsets refer to the normalised document text.\n`);
  if (meta.lang && meta.lang !== "en") L.push(`> Explanations below are in ${meta.lang === "hi" ? "Hindi (हिन्दी)" : "Simple English"}: hand-written wording of fixed templates, not reviewed by a native speaker or a lawyer. The quoted contract text is always the original English.\n`);
  for (const it of items) {
    const f = it.m.by[it.m.systems[0]];
    L.push(`## ${it.name ?? it.m.display}  —  ${TIER_LABEL[it.m.tier]} (${(it.m.score * 100).toFixed(0)}%) · ${STATE_LABEL[it.state]}`);
    L.push(it.evidence.map(([s, e]) => `> ${a.text.slice(s, e).replace(/\s+/g, " ")}  \n> *characters ${s}–${e}*`).join("\n>\n"));
    if (it.says) L.push(`\n**What it says.** ${it.says}`);
    if (it.why) L.push(`**Why it may disadvantage you.** ${it.why}`);
    if (it.look) L.push(`**What to look for.** ${it.look}`);
    L.push(`*Flagged by: ${it.m.systems.map((s) => SYSTEM_SHORT[s] ?? s).join(", ")}*\n`);
  }
  return L.join("\n");
}

export function download(name: string, content: string, mime = "text/plain") {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
