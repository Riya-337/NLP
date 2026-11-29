import { useEffect, useState } from "react";
import { FlaskConical } from "lucide-react";

import { Button } from "@/components/ui/button";
import { api, type ProbeResult } from "@/lib/api";
import {
  interpretProbe,
  pct,
  probeSystem,
  relativeEvidence,
  t,
  type Item,
  type Language,
} from "@/lib/review";

const SYSTEM_NAME: Record<string, string> = { tfidf: "TF-IDF", legalbert: "Legal-BERT" };

/** "Does the highlighted wording really drive this flag?" Re-scores the clause with those words removed, and with only those
 *  words kept (ERASER comprehensiveness / sufficiency). It tests the model, not the contract. */
export function ProbePanel({
  item,
  profile,
  analysedText,
  selection,
  language,
}: {
  item: Item;
  profile: string;
  analysedText: string;
  /** words the reader selected in the text box, as offsets in the analysed text (null when none or the text was edited) */
  selection: { start: number; end: number } | null;
  language: Language;
}) {
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<"highlight" | "mine">("highlight");
  const [res, setRes] = useState<ProbeResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const system = probeSystem(item, profile);
  const f = system ? item.by[system] : undefined;
  const unit = f?.unit;
  const mineInside =
    selection && unit && selection.start >= unit.start && selection.end <= unit.end
      ? selection
      : null;
  useEffect(() => {
    if (!mineInside) setMode("highlight");
  }, [mineInside]);
  if (!system || !f || !unit) return null;

  const evidence: [number, number][] =
    mode === "mine" && mineInside
      ? [[mineInside.start - unit.start, mineInside.end - unit.start]]
      : relativeEvidence(f);

  async function run() {
    if (!f || !unit || !system) return;
    setBusy(true);
    setErr("");
    try {
      setRes(
        await api.probe({
          system,
          profile: profile === "commercial" ? "commercial" : "consumer",
          label: f.label,
          unit_text: analysedText.slice(unit.start, unit.end),
          evidence,
        }),
      );
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!open)
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <FlaskConical aria-hidden="true" /> {t(language, "Test the highlight")}…
      </Button>
    );
  const read = res ? interpretProbe(res) : null;
  return (
    <div className="probe-box">
      <div className="probe-head">
        <strong>{t(language, "Does the highlight drive the flag?")}</strong>
        <span>
          {SYSTEM_NAME[system] ?? system} · {t(language, "tests the model, not the contract")}
        </span>
        <div className="probe-actions">
          {mineInside && (
            <select
              className="inline-select"
              aria-label="What to test"
              value={mode}
              onChange={(e) => {
                setMode(e.target.value as "highlight" | "mine");
                setRes(null);
              }}
            >
              <option value="highlight">{t(language, "the highlight")}</option>
              <option value="mine">{t(language, "my selection")}</option>
            </select>
          )}
          <Button size="sm" onClick={run} disabled={busy || !evidence.length}>
            {busy ? "Testing…" : t(language, "Run the test")}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setOpen(false)}>
            {t(language, "Close")}
          </Button>
        </div>
      </div>
      {!mineInside && (
        <p className="probe-tip">
          {t(
            language,
            "Tip: select any words inside this clause in the text box to test your own selection.",
          )}
        </p>
      )}
      {err && <div className="mt-error">{err}</div>}
      {res && read && (
        <>
          <div className="probe-bars" role="group" aria-label="Scores">
            <Bar label={t(language, "Whole clause")} value={res.p_full} threshold={res.threshold} />
            <Bar
              label={t(language, "Highlight removed")}
              value={res.p_without}
              threshold={res.threshold}
              tone={res.flag_survives_removal ? "warn" : "good"}
            />
            <Bar
              label={t(language, "Only the highlight")}
              value={res.p_only}
              threshold={res.threshold}
              tone={res.flag_survives_only ? "good" : "warn"}
            />
          </div>
          <p className="probe-reading" lang="en">
            {read.dependence === "depends" && (
              <>
                Removing the highlighted words cuts the score by <b>{pct(res.comp)}</b>
                {res.flag_survives_removal ? "" : " and the flag disappears"}: the flag depends on
                this wording.
              </>
            )}
            {read.dependence === "against" && (
              <>
                Removing these words <b>raises</b> the score ({pct(res.p_full)} →{" "}
                {pct(res.p_without)}): they pull the model away from this flag.
              </>
            )}
            {read.dependence === "weak" && (
              <>
                Removing the highlighted words barely changes the score: the model is leaning on{" "}
                <b>other words</b>. Treat this highlight as a hint, not as the model’s reason.
              </>
            )}{" "}
            {read.alone === "enough"
              ? "The highlight alone is nearly enough to trigger the flag."
              : "The highlight alone is not enough: context matters."}
          </p>
          <p className="probe-tip">The black tick on each bar is the model’s decision threshold.</p>
        </>
      )}
    </div>
  );
}

function Bar({
  label,
  value,
  threshold,
  tone,
}: {
  label: string;
  value: number;
  threshold: number;
  tone?: "good" | "warn";
}) {
  const w = Math.max(0, Math.min(1, value)) * 100;
  return (
    <div className="probe-row">
      <span>{label}</span>
      <div
        className="probe-track"
        role="img"
        aria-label={`${label}: ${pct(value)}, threshold ${pct(threshold)}`}
      >
        <span className={`probe-fill${tone ? ` probe-${tone}` : ""}`} style={{ width: `${w}%` }} />
        <span
          className="probe-tick"
          style={{ left: `${Math.max(0, Math.min(1, threshold)) * 100}%` }}
        />
      </div>
      <b>{pct(value)}</b>
    </div>
  );
}
