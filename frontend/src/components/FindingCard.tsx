import { CSSProperties, forwardRef, useState } from "react";
import { api } from "../api";
import { evidenceFor, lead as leadOf, SYSTEM_SHORT, TIER_LABEL } from "../lib/findings";
import type { Analysis, Finding, Lens, Merged, Profile, ProbeResult, ReviewState, SystemId } from "../types";
import { definitionOf, nameOf, tr, useLang } from "../lib/i18n";
import { Chip, FamilyDot, Meter, Spinner, TierBadge, famVar, pct } from "./Common";
import { GlossaryText } from "./Glossary";
import { Listen } from "./Listen";
import { entriesFor, IndiaLens } from "./IndiaLens";
import { QuoteTranslate } from "./QuoteTranslate";

const TIER_TEXT: Record<number, [string, "good" | "warn" | "bad"]> = {
  1: ["Verbatim — exact match in the document", "good"],
  2: ["Matched after normalising spaces/case/quotes", "warn"],
  3: ["Repaired by fuzzy matching — not verbatim", "warn"],
  0: ["Quote not found in the document", "bad"],
};

interface Props {
  m: Merged;
  analysis: Analysis;
  selected: boolean;
  leadSystem: string;
  budget: "auto" | "10" | "20" | "30" | "50";
  profile: Profile;
  review: ReviewState;
  runSystems: string[];
  customSpan: [number, number] | null;
  lens: Lens | null; // the India lens, when switched on
  onReview: (s: ReviewState) => void;
  onSelect: () => void;
}

export const FindingCard = forwardRef<HTMLDivElement, Props>(function FindingCard(p, ref) {
  const { m, analysis, selected, budget, profile, review, runSystems, customSpan } = p;
  const f = leadOf(m, p.leadSystem);
  const text = analysis.text;
  const spans = evidenceFor(f, budget);
  const quote = spans.map(([s, e]) => text.slice(s, e).replace(/\s+/g, " ")).join(" … ");
  const ex = f.explanation;
  const isLLM = f.system === "llm";
  const isIndia = f.system === "india";
  const style = { ["--fam"]: famVar(m.family) } as CSSProperties;
  const where = Math.round((m.unit.start / Math.max(analysis.n_chars, 1)) * 100);
  const lensEntries = entriesFor(f, p.lens);
  const { lang, both } = useLang();
  const name = nameOf({ i18n: f.i18n, display: m.display }, lang);
  // the same claims in the chosen wording; the LLM's free-text explanation exists only in English
  const alt = lang !== "en" && ex && !isLLM ? ex.i18n?.[lang] : undefined;
  const shown = alt ?? (ex ? { says: ex.says, why: ex.why, look: ex.look } : null);
  const englishOnly = lang !== "en" && !!ex && !alt;

  return (
    <div ref={ref} className={`fcard${isIndia ? " indiacard" : ""}${selected ? " sel" : ""}${review !== "open" ? " rev" : ""}`} style={style} data-key={m.key}>
      <div className="fcard-h" onClick={p.onSelect}>
        <div className="fcard-h1">
          <FamilyDot family={m.family} size={18} /><span className="lab" title={name !== m.display ? m.display : undefined}>{name}</span>
          {isIndia ? <span className="rule-chip" title="A deterministic text rule, not a model prediction">{tr("rule")}</span> : <TierBadge tier={f.tier} />}
        </div>
        <div className="fcard-h2">
          {isIndia ? (
            <span className="small muted">{tr("India check · exact text match")}</span>
          ) : (
            <>
              <span className="small" title={`${SYSTEM_SHORT[f.system] ?? f.system}'s ${f.system === "llm" ? "verbalised confidence" : "calibrated probability"}`}>
                <b>{pct(f.score)}</b> <span className="muted">{SYSTEM_SHORT[f.system] ?? f.system}</span>
              </span>
              <span className="sysdots" title="systems that flagged this clause">
                {runSystems.map((s) => (
                  <span key={s} className={`sysdot${m.systems.includes(s) ? " on" : ""}`}>{SYSTEM_SHORT[s] ?? s}</span>
                ))}
              </span>
            </>
          )}
        </div>
      </div>
      {!selected ? (
        <div className="fcard-b" onClick={p.onSelect} style={{ cursor: "pointer" }}>
          <div className="small muted" style={{ marginBottom: 4 }}>
            {review !== "open" && <Chip tone="info">{tr(review === "lawyer" ? "Needs a lawyer" : review === "reviewed" ? "Reviewed" : "Dismissed")}</Chip>} ≈{where}% {tr("into the document")}
          </div>
          <div className="quote" style={{ fontSize: 13 }}>{quote.length > 170 ? quote.slice(0, 168) + "…" : quote}</div>
        </div>
      ) : (
        <div className="fcard-b">
          {isIndia && <div className="slot"><span className="k">{tr("What this check found")}</span><span className="v">{definitionOf(f, lang)}</span></div>}
          {isIndia && both && lang !== "en" && f.i18n?.[lang] && <div className="slot-en"><span className="k">{tr("In English")}</span>{f.definition}</div>}
          {ex && shown && !isLLM && (
            <>
              <div className="slot"><span className="k">{tr("What it says")}</span><span className="v">{shown.says}</span></div>
              {shown.why && <div className="slot"><span className="k">{tr("Why it may disadvantage you")}</span><span className="v">{shown.why}</span></div>}
              {shown.look && <div className="slot"><span className="k">{tr("What to look for")}</span><span className="v">{shown.look}</span></div>}
              <div className="row" style={{ marginTop: 2 }}><Listen text={`${shown.says} ${shown.why} ${shown.look}`} /></div>
              {alt && both && <div className="slot-en"><span className="k">{tr("In English")}</span>{[ex.says, ex.why, ex.look].filter(Boolean).join(" ")}</div>}
            </>
          )}
          {englishOnly && <div className="small muted" lang="en">{tr("English only")}</div>}
          {ex && isLLM && (
            <div className="slot"><span className="k">Model's explanation <span className="muted" style={{ textTransform: "none", letterSpacing: 0 }}>— written by the LLM, not constrained to the span</span></span><span className="v">{ex.says || "—"}</span></div>
          )}
          <div className="slot">
            <span className="k">{tr("Source (verbatim)")}</span>
            <div className="quote" lang="en"><GlossaryText text={quote} /></div>
            <div className="small muted" style={{ marginTop: 4 }}>
              {tr("characters")} {spans.map(([s, e]) => `${s}–${e}`).join(", ")}
              {budget !== "auto" && f.evidence_budgets[budget] ? ` · fixed ${budget}% length` : ""}
            </div>
            <QuoteTranslate quote={quote} clause={text.slice(m.unit.start, m.unit.end)} />
          </div>
          <Trust f={f} analysis={analysis} spans={spans} />
          {!isIndia && <ConfidenceNote f={f} m={m} />}
          {!isIndia && <Compare m={m} analysis={analysis} runSystems={runSystems} budget={budget} />}
          {p.lens && <IndiaLens entries={lensEntries} lens={p.lens} profile={profile} />}
          {!isIndia && <Probe m={m} f={f} analysis={analysis} profile={profile} spans={spans} customSpan={customSpan} />}
          <div className="fcard-actions no-print">
            <button className={`btn btn-sm ${review === "reviewed" ? "btn-primary" : ""}`} onClick={() => p.onReview(review === "reviewed" ? "open" : "reviewed")} title="shortcut: r">{tr("✓ Reviewed")}</button>
            <button className={`btn btn-sm ${review === "lawyer" ? "btn-primary" : ""}`} onClick={() => p.onReview(review === "lawyer" ? "open" : "lawyer")} title="shortcut: l">{tr("⚖ Needs a lawyer")}</button>
            <button className={`btn btn-sm btn-ghost ${review === "dismissed" ? "btn-primary" : ""}`} onClick={() => p.onReview(review === "dismissed" ? "open" : "dismissed")} title="shortcut: d">{tr("Dismiss")}</button>
            <button className="btn btn-sm btn-ghost right" onClick={() => navigator.clipboard?.writeText(`“${quote}” — ${m.display}, characters ${spans.map(([s, e]) => `${s}–${e}`).join(", ")} (${pct(m.score)}).`)}>{tr("Copy citation")}</button>
          </div>
        </div>
      )}
    </div>
  );
});

function Trust({ f, analysis, spans }: { f: Finding; analysis: Analysis; spans: [number, number][] }) {
  const ex = f.explanation;
  const c = ex?.checks;
  // verified in the BROWSER against the document the user is looking at
  const inText = spans.every(([s, e]) => e > s && e <= analysis.text.length && analysis.text.slice(s, e).trim().length > 0);
  const gTier = f.system === "llm" ? f.grounding?.tier ?? 0 : f.evidence[0]?.tier ?? 1;
  const [gLabel, gTone] = TIER_TEXT[gTier] ?? TIER_TEXT[1];
  return (
    <div className="trust" aria-label="automatic checks">
      <Chip tone={inText && gTier ? gTone : "bad"} title={gLabel}>{inText && gTier === 1 ? tr("✓ quote verified") : inText && gTier ? `≈ ${gLabel.split(" — ")[0].toLowerCase()}` : tr("✗ not found")}</Chip>
      {f.system === "llm" && f.claimed_quote && gTier > 1 && <Chip tone="warn" title={`The model claimed: “${f.claimed_quote}”`}>model mis-quoted its source</Chip>}
      {ex && ex.supported === false && <Chip tone="warn" title="The highlighted words don't contain what this label's template needs, so the explanation hedges instead of asserting.">{tr("hedged — evidence thin")}</Chip>}
      {c && (
        <>
          <Chip tone={c.numeral ? "good" : "bad"} title={c.numeral ? "Every number in the explanation appears in the cited span" : `Numbers not in the span: ${c.details.numerals?.join(", ")}`}>{c.numeral ? "✓" : "✗"} numbers</Chip>
          <Chip tone={c.entity ? "good" : "bad"} title={c.entity ? "Every named entity in the explanation appears in the span" : `Entities not in the span: ${c.details.entities?.join(", ")}`}>{c.entity ? "✓" : "✗"} names</Chip>
          <Chip tone={c.negation ? "good" : "bad"} title={c.negation ? "Permission/restriction polarity matches the span" : c.details.negation}>{c.negation ? "✓" : "✗"} polarity</Chip>
          <Chip tone={c.banned ? "good" : "bad"} title={c.banned ? "No legal-advice or enforceability language" : `Flagged phrases: ${c.details.banned?.join(", ")}`}>{c.banned ? "✓" : "✗"} no legal advice</Chip>
          <Chip tone={c.reading_level && c.length ? "good" : "warn"} title={`Flesch–Kincaid grade ${c.grade} (target ≤ 10), ${c.words} words (budget 60)`}>grade {c.grade.toFixed(0)}</Chip>
        </>
      )}
    </div>
  );
}

function ConfidenceNote({ f, m }: { f: Finding; m: Merged }) {
  if (!f.thresholds || !f.dev_precision) {
    return f.system === "llm" ? <div className="small muted">The LLM's confidence is verbalised by the model — it is not a calibrated probability like the other systems'.</div> : null;
  }
  const tier = f.tier; // the LEAD system's own tier, so the probability and the claim below always agree
  return (
    <div className="small muted" style={{ margin: "6px 0 2px" }}>
      <Meter value={f.score} threshold={f.thresholds.balanced} height={5} label="probability" />
      <div style={{ marginTop: 4 }}>
        {SYSTEM_SHORT[f.system] ?? f.system} · {TIER_LABEL[tier]}: probability {pct(f.score)}, decision threshold {f.thresholds.balanced.toFixed(2)}. On held-out data, {m.display.toLowerCase()} flags at this level were correct about <b>{pct(f.dev_precision[tier])}</b> of the time.
      </div>
    </div>
  );
}

function Compare({ m, analysis, runSystems, budget }: { m: Merged; analysis: Analysis; runSystems: string[]; budget: "auto" | "10" | "20" | "30" | "50" }) {
  const [open, setOpen] = useState(false);
  if (runSystems.length < 2) return null;
  return (
    <div style={{ marginTop: 6 }}>
      <button className="btn btn-sm btn-ghost no-print" onClick={() => setOpen(!open)} aria-expanded={open}>
        {open ? "▾" : "▸"} Compare systems ({m.systems.length}/{runSystems.length} flagged this)
      </button>
      {open && (
        <div className="compare-grid">
          {runSystems.map((s) => {
            const f = m.by[s];
            return (
              <div className="compare-item" key={s}>
                <div className="row">
                  <b>{SYSTEM_SHORT[s] ?? s}</b>
                  {f ? <><TierBadge tier={f.tier} /><span className="muted small">{pct(f.score)}</span></> : <span className="muted small">did not flag this clause</span>}
                </div>
                {f && (
                  <div className="quote" style={{ marginTop: 6, fontSize: 13 }}>
                    {evidenceFor(f, budget).map(([a, b]) => analysis.text.slice(a, b).replace(/\s+/g, " ")).join(" … ") || "—"}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function Probe({ m, f, analysis, profile, spans, customSpan }: { m: Merged; f: Finding; analysis: Analysis; profile: Profile; spans: [number, number][]; customSpan: [number, number] | null }) {
  const [res, setRes] = useState<ProbeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [mode, setMode] = useState<"evidence" | "mine">("evidence");
  const probeSystem = (["legalbert", "tfidf"].find((s) => m.by[s] && (s !== "legalbert" || profile === "consumer")) ?? null) as SystemId | null;
  const unit = m.unit;
  const unitText = analysis.text.slice(unit.start, unit.end);
  const mineInside = customSpan && customSpan[0] >= unit.start && customSpan[1] <= unit.end ? customSpan : null;
  const target: [number, number][] = mode === "mine" && mineInside ? [mineInside] : spans.filter(([s, e]) => s >= unit.start && e <= unit.end);

  const run = async () => {
    if (!probeSystem) return;
    setBusy(true);
    setErr("");
    try {
      setRes(await api.probe({ system: probeSystem, profile, label: m.label, unit_text: unitText, evidence: target.map(([s, e]) => [s - unit.start, e - unit.start] as [number, number]) }));
    } catch (e) {
      setErr(String((e as Error).message));
    } finally {
      setBusy(false);
    }
  };

  if (!probeSystem) return <div className="small muted" style={{ marginTop: 8 }}>Counterfactual probe needs a system that scores arbitrary text (TF-IDF or Legal-BERT on consumer terms).</div>;
  return (
    <div className="probe no-print">
      <div className="row wrap">
        <b style={{ fontSize: 12.5 }}>Counterfactual probe</b>
        <span className="muted small">Does the highlight actually drive the flag? ({SYSTEM_SHORT[probeSystem]})</span>
        <div className="right row">
          {mineInside && (
            <div className="seg seg-sm">
              <button className={mode === "evidence" ? "on" : ""} onClick={() => { setMode("evidence"); setRes(null); }}>highlight</button>
              <button className={mode === "mine" ? "on" : ""} onClick={() => { setMode("mine"); setRes(null); }}>my selection</button>
            </div>
          )}
          <button className="btn btn-sm" onClick={run} disabled={busy || !target.length}>{busy ? <Spinner /> : "Run"}</button>
        </div>
      </div>
      {!mineInside && <div className="small muted" style={{ marginTop: 2 }}>Tip: select any words inside this clause in the document, then probe your own selection.</div>}
      {err && <div className="small" style={{ color: "var(--bad)" }}>{err}</div>}
      {res && (
        <>
          <div className="probe-bars">
            <span>Full clause</span><Meter value={res.p_full} threshold={res.threshold} height={8} /><b>{pct(res.p_full)}</b>
            <span>Highlight removed</span><Meter value={res.p_without} threshold={res.threshold} height={8} color={res.flag_survives_removal ? "var(--warn)" : "var(--good)"} /><b>{pct(res.p_without)}</b>
            <span>Only the highlight</span><Meter value={res.p_only} threshold={res.threshold} height={8} color={res.flag_survives_only ? "var(--good)" : "var(--warn)"} /><b>{pct(res.p_only)}</b>
          </div>
          <div className="small">
            {res.comp >= 0.25
              ? <>Removing the highlighted words cuts the score by <b>{pct(res.comp)}</b>{res.flag_survives_removal ? "" : " and the flag disappears"} — the flag genuinely depends on this wording.</>
              : res.comp <= -0.1
                ? <>Removing these words <b>raises</b> the score ({pct(res.p_full)} → {pct(res.p_without)}): they pull the model <i>away</i> from this flag rather than towards it.</>
                : <>Removing the highlighted words barely changes the score ({res.comp >= 0 ? "−" : "+"}{pct(Math.abs(res.comp))}): the model is leaning on <b>other words</b>. Treat this highlight as a hint, not as the model's reason.</>}{" "}
            {res.suff <= 0.25 ? "The highlight alone is nearly enough to trigger the flag." : "The highlight alone is not enough — context matters."}
          </div>
          <div className="small muted" style={{ marginTop: 2 }}>Black tick = decision threshold. These are the ERASER comprehensiveness / sufficiency scores for this one finding.</div>
        </>
      )}
    </div>
  );
}
