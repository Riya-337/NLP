import type { Analysis, Finding, GlossaryTerm, Lens, Meta, ProbeResult, Profile, SystemId, SystemRun } from "./types";

async function j<T>(res: Response): Promise<T> {
  if (!res.ok) {
    let msg = res.statusText;
    try {
      const b = await res.json();
      msg = typeof b.detail === "string" ? b.detail : JSON.stringify(b.detail ?? b);
    } catch {
      /* not json */
    }
    throw new Error(msg);
  }
  return res.json() as Promise<T>;
}

export const api = {
  meta: () => fetch("/api/meta").then((r) => j<Meta>(r)),
  samples: () => fetch("/api/samples").then((r) => j<{ consumer: string; commercial: string; india_consumer: string; india_government: string }>(r)),
  lens: () => fetch("/api/india/lens").then((r) => j<Lens>(r)),
  glossary: () => fetch("/api/glossary").then((r) => j<{ terms: GlossaryTerm[] }>(r)),
  extract: (file: File) => {
    const fd = new FormData();
    fd.append("file", file);
    return fetch("/api/extract", { method: "POST", body: fd }).then((r) => j<{ text: string; info: Record<string, unknown> }>(r));
  },
  probe: (body: { system: SystemId; profile: Profile; label: string; unit_text: string; evidence: [number, number][] }) =>
    fetch("/api/probe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => j<ProbeResult>(r)),
  ground: (text: string, quote: string) =>
    fetch("/api/ground", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, quote }) }).then((r) =>
      j<{ ok: boolean; tier: number; tier_name: string; similarity: number; span: { start: number; end: number; text: string } | null }>(r),
    ),
  get: <T,>(path: string) => fetch(`/api${path}`).then((r) => j<T>(r)),
  post: <T,>(path: string, body: unknown) =>
    fetch(`/api${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }).then((r) => j<T>(r)),
};

export interface AnalyzeOptions {
  text: string;
  profile: "auto" | Profile;
  systems: SystemId[];
  explain_mode: "span" | "unit";
  label_scope: "risk" | "all";
}

/** Reads the NDJSON analysis stream, calling `onUpdate` with an immutable snapshot after each event. */
export async function streamAnalysis(opts: AnalyzeOptions, onUpdate: (a: Analysis) => void, signal?: AbortSignal): Promise<void> {
  const res = await fetch("/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(opts), signal });
  if (!res.ok || !res.body) {
    await j(res);
    return;
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let state: Analysis | null = null;
  const emit = () => state && onUpdate({ ...state, runs: { ...state.runs } });
  const handle = (ev: any) => {
    if (ev.type === "doc") {
      state = { text: ev.text, units: ev.units, detected: ev.detected, profile: ev.profile, profile_source: ev.profile_source, n_chars: ev.n_chars, runs: {}, done: false };
      for (const s of opts.systems) state.runs[s] = { system: s, status: "pending", findings: [] };
    } else if (!state) {
      if (ev.type === "fatal") throw new Error(ev.error);
      return;
    } else if (ev.type === "system_start") {
      state.runs[ev.system] = { ...state.runs[ev.system], status: "running" } as SystemRun;
    } else if (ev.type === "findings") {
      state.runs[ev.system] = { system: ev.system, status: "done", seconds: ev.seconds, findings: ev.findings as Finding[], presets: ev.presets, grounding: ev.grounding, ledger: ev.ledger, checkpoint: ev.checkpoint };
    } else if (ev.type === "system_error") {
      state.runs[ev.system] = { system: ev.system, status: "error", error: ev.error, findings: [] };
    } else if (ev.type === "done") {
      state.done = true;
      state.seconds = ev.seconds;
    } else if (ev.type === "fatal") {
      throw new Error(ev.error);
    }
    emit();
  };
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (line) handle(JSON.parse(line));
    }
  }
  if (buf.trim()) handle(JSON.parse(buf));
}
