import { FamilyDot } from "./Common";
import { Listen } from "./Listen";
import { isModel, lead, TIER_LABEL } from "../lib/findings";
import { mergedName, tr, useLang } from "../lib/i18n";
import type { FamilyId, Merged, Meta } from "../types";

const FAMS: FamilyId[] = ["liability_shifting", "exit_restriction", "unilateral_power", "dispute_capture", "rights_transfer", "obligation_expansion"];

/** A plain-language overview before the details: how many clauses, in which kinds of risk, and which three to read first
 *  (the pattern of ToS;DR's key-point lists and of contract-review tools' risk overviews). It deliberately gives NO overall
 *  grade or score: a letter for a whole document would be an invented measure, and these flags are pointers to read. */
export function ReviewSummary({ items, prefer, meta, onPick, running }: { items: Merged[]; prefer: string; meta: Meta; onPick: (key: string) => void; running: boolean }) {
  const { lang } = useLang();
  const model = items.filter((m) => m.systems.some(isModel));
  const rules = items.length - model.length;
  const n = model.length || items.length;
  const pool = model.length ? model : items;
  const start = [...pool].sort((a, b) => b.score - a.score).slice(0, 3);
  const counts = new Map<FamilyId, number>();
  for (const m of pool) counts.set(m.family, (counts.get(m.family) ?? 0) + 1);
  const famName = (f: FamilyId) => (lang !== "en" && meta.families[f].i18n?.[lang]?.name) || meta.families[f].name;

  const headline = n === 0
    ? (lang === "hi" ? "इस स्तर पर कुछ चिह्नित नहीं हुआ।" : lang === "simple" ? "Nothing was flagged at this setting." : "Nothing was flagged at this setting.")
    : lang === "hi" ? `${n} धाराएँ ध्यान से देखने लायक मिलीं।`
      : lang === "simple" ? `We found ${n} thing${n === 1 ? "" : "s"} to check.`
        : `We found ${n} clause${n === 1 ? "" : "s"} worth a closer look.`;
  const note = lang === "hi" ? "यह समीक्षा में मदद के लिए है, फ़ैसला नहीं। साफ़ नतीजे का मतलब यह नहीं कि सब ठीक है।"
    : lang === "simple" ? "This helps you review. It is not a verdict. A clean result does not mean everything is fine."
      : "This is a review aid, not a verdict. A clean result is not a clean bill of health.";
  const spoken = [headline, ...start.map((m) => mergedName(m, lead(m, prefer), lang)), note].join(". ");

  return (
    <section className="sumcard" aria-label={tr("Review summary")}>
      <div className="row wrap" style={{ gap: 8 }}>
        <h2>{tr("Review summary")}</h2>
        {running && <span className="muted small">{tr("more systems running…")}</span>}
        <span className="right"><Listen text={spoken} /></span>
      </div>
      <p style={{ margin: "2px 0 0", fontSize: 15 }}>{headline}</p>
      {rules > 0 && <div className="small muted">{lang === "hi" ? `साथ में ${rules} भारत-जाँच (नियम)।` : `Plus ${rules} India rule check${rules === 1 ? "" : "s"}.`}</div>}
      {n > 0 && (
        <>
          <div className="sum-fams">
            {FAMS.filter((f) => counts.get(f)).map((f) => (
              <span key={f} className="sum-fam" style={{ ["--fam" as string]: `var(--fam-${f})` }}><FamilyDot family={f} size={18} />{famName(f)} · {counts.get(f)}</span>
            ))}
          </div>
          <div className="small muted" style={{ fontWeight: 650 }}>{tr("Start with these")}</div>
          <ul className="sum-start">
            {start.map((m) => {
              const f = lead(m, prefer);
              return (
                <li key={m.key}>
                  <button style={{ ["--fam" as string]: `var(--fam-${m.family})` }} onClick={() => onPick(m.key)}>
                    <b>{mergedName(m, f, lang)}</b>
                    <span className="muted small right">{tr(TIER_LABEL[m.tier])}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <div className="small muted" style={{ marginTop: 8 }}>{note}</div>
    </section>
  );
}
