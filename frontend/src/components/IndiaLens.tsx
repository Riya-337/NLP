import { useState } from "react";
import type { Finding, Lens, LensEntry, Profile } from "../types";
import { tr, useLang } from "../lib/i18n";
import { Chip } from "./Common";

const STATUS: Record<LensEntry["status"], { label: string; tone: "good" | "warn"; title: string }> = {
  "verified-secondary": { label: "checked against a cited source", tone: "good", title: "Checked against the cited secondary source. Still confirm on India Code before citing." },
  "verified-definition": { label: "definition checked", tone: "good", title: "The definition was checked against a cited source; read the full provision on India Code." },
  "to-verify": { label: "to verify", tone: "warn", title: "Written from general knowledge. Check the primary text (India Code / the judgment) or ask a lawyer before relying on it." },
};

/** Which kinds of document each profile usually is - used to say when a pointer may not apply. */
const PROFILE_GROUPS: Record<Profile, string[]> = { consumer: ["consumer"], commercial: ["b2b", "employee", "government"] };

export function entriesFor(f: Finding, lens: Lens | null): LensEntry[] {
  if (!lens) return [];
  if (f.lens?.length) return f.lens.map((id) => lens.entries.find((e) => e.id === id)).filter(Boolean) as LensEntry[];
  return lens.entries.filter((e) => e.labels.includes(f.label));
}

export function IndiaLens({ entries, lens, profile }: { entries: LensEntry[]; lens: Lens; profile: Profile }) {
  const [open, setOpen] = useState(true);
  const { lang, both } = useLang();
  if (!entries.length) return null;
  const meta = lang !== "en" ? lens.i18n?.[lang] : undefined; // disclaimer, group names and status labels in the chosen language
  return (
    <div className="lens">
      <button className="lens-h" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="lens-flag" aria-hidden>IN</span>
        <b>{tr("Indian-law review pointers")}</b>
        <span className="muted small">{entries.length} · {tr("for your reading, kept apart from the explanation")}</span>
        <span className="right">{open ? "▾" : "▸"}</span>
      </button>
      {open && (
        <div className="lens-b">
          {entries.map((e) => {
            const fits = e.applies_to.some((g) => PROFILE_GROUPS[profile].includes(g));
            const st = STATUS[e.status];
            const x = lang !== "en" ? e.i18n?.[lang] : undefined; // title, gist, elsewhere, check in the chosen language
            return (
              <div key={e.id} className="lens-e">
                <div className="row wrap" style={{ gap: 6 }}>
                  <b>{x?.title ?? e.title}</b>
                  <span className="mono small">{e.statute}, {e.section}</span>
                  <Chip tone={st.tone} title={st.title}>{meta?.status?.[e.status] ?? st.label}</Chip>
                </div>
                <div className="row wrap" style={{ gap: 5, margin: "4px 0" }}>
                  <span className="small muted">{tr("applies to")}</span>
                  {e.applies_to.map((g) => <Chip key={g} tone={PROFILE_GROUPS[profile].includes(g) ? "info" : "neutral"} title={meta?.groups?.[g] ?? lens.groups[g]}>{tr(g)}</Chip>)}
                  {!fits && <Chip tone="warn" title="This pointer is written for a different kind of party than this document looks like.">{tr("may not apply to this kind of document")}</Chip>}
                </div>
                <div className="small">{x?.gist ?? e.gist}</div>
                <div className="small" style={{ marginTop: 3 }}><span className="muted">{tr("Elsewhere: ")}</span>{x?.elsewhere ?? e.elsewhere}</div>
                <div className="small" style={{ marginTop: 3 }}><span className="muted">{tr("Look at: ")}</span>{x?.check ?? e.check}</div>
                {e.source && <div className="small" style={{ marginTop: 3 }}><a href={e.source} target="_blank" rel="noreferrer">{tr("source ↗")}</a></div>}
              </div>
            );
          })}
          <div className="small muted">{meta?.disclaimer ?? lens.disclaimer}</div>
          {meta && both && <div className="slot-en" lang="en">{lens.disclaimer}</div>}
        </div>
      )}
    </div>
  );
}
