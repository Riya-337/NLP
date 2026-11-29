import { useEffect, useState } from "react";

import { Banner, Panel, Segmented, Spinner } from "@/components/annotate/ui";
import { Button } from "@/components/ui/button";
import { useLabelDefs } from "@/hooks/use-annotate";
import { api } from "@/lib/api";
import {
  labelText,
  num,
  pct,
  type Annotator,
  type CompareEntry,
  type CompareResult,
} from "@/lib/annotate";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/language-context";

type System = "tfidf" | "legalbert";
type Preset = "thorough" | "balanced";

/**
 * The checker's flags against what you marked, worked out when you look (GET /api/fresh/compare). Nothing is saved,
 * so the numbers follow the marks: mark more sentences, come back, and they have moved.
 */
export function CompareMarks({
  annotator,
  refreshKey = 0,
  onOpenIndian,
}: {
  annotator: Annotator;
  /** change this to ask again (the Indian documents page passes the number of marks) */
  refreshKey?: number;
  /** a way to the page where the marking is done (offered when nothing is marked yet) */
  onOpenIndian?: () => void;
}) {
  const language = useLang();
  const labels = useLabelDefs();
  const [system, setSystem] = useState<System>("tfidf");
  const [preset, setPreset] = useState<Preset>("thorough");
  const [data, setData] = useState<CompareResult | null>(null);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(true);

  useEffect(() => {
    let live = true;
    setBusy(true);
    api
      .get<CompareResult>(`/fresh/compare?system=${system}&annotator=${annotator}&preset=${preset}`)
      .then((d) => {
        if (!live) return;
        setData(d);
        setErr("");
      })
      .catch((e: Error) => {
        if (live) setErr(e.message);
      })
      .finally(() => {
        if (live) setBusy(false);
      });
    return () => {
      live = false;
    };
  }, [system, preset, annotator, refreshKey]);

  const nameOf = (k: string) => {
    const l = labels.find((x) => x.name === k);
    return l ? labelText(language, l).name : k;
  };
  const names = (ks: string[]) => (ks.length ? ks.map(nameOf).join(", ") : t(language, "none"));

  const list = (title: string, rows: CompareEntry[], total: number) =>
    rows.length > 0 && (
      <div>
        <h4 className="ann-h4">{title}</h4>
        <ul className="cmp-list">
          {rows.map((e, i) => (
            <li key={`${e.doc}-${i}`}>
              <span>“{e.text}”</span>
              <small className="ann-muted">
                {e.doc} · {t(language, "You:")} {names(e.marked)} · {t(language, "Checker:")}{" "}
                {names(e.flagged)}
              </small>
            </li>
          ))}
        </ul>
        {total > rows.length && (
          <p className="ann-small ann-muted">
            {t(language, "Showing {shown} of {total}.", { shown: rows.length, total })}
          </p>
        )}
      </div>
    );

  const body = () => {
    if (!data) return null;
    if (!data.available)
      return (
        <Banner tone="warn">
          {t(language, "This checker is not available on this computer:")}{" "}
          {data.reason ? t(language, data.reason) : ""}
        </Banner>
      );
    const n = data.n_units ?? 0;
    const a = data.any;
    if (!n || !a)
      return (
        <div className="ann-empty">
          <strong>{t(language, "Nothing to compare yet")}</strong>
          {t(
            language,
            "Mark some sentences on the Indian documents page first: press 1 to 8 for a kind of unfair term, or 0 for fair. Then come back here.",
          )}
          {onOpenIndian && (
            <div>
              <Button size="sm" variant="outline" onClick={onOpenIndian}>
                {t(language, "Open Indian documents")}
              </Button>
            </div>
          )}
        </div>
      );
    return (
      <>
        <p className="ann-small">
          {t(
            language,
            "Based on {sentences} sentences you marked, in {n} document|Based on {sentences} sentences you marked, in {n} documents",
            { sentences: n, n: data.n_docs ?? 0 },
          )}
        </p>
        {n < 50 && (
          <p className="ann-small ann-muted">
            {t(language, "Only {n} sentences so far, so read these numbers as a rough guide.", {
              n,
            })}
          </p>
        )}
        <div className="cmp-stats">
          <div className="cmp-stat">
            <strong>{pct(a.agree)}</strong>
            <span>{t(language, "Agreement on unfair or fair")}</span>
          </div>
          <div className="cmp-stat">
            <strong>{pct(a.recall)}</strong>
            <span>{t(language, "Recall: your unfair marks it found")}</span>
          </div>
          <div className="cmp-stat">
            <strong>{pct(a.precision)}</strong>
            <span>{t(language, "Precision: its flags that match your marks")}</span>
          </div>
        </div>
        <div className="cmp-scroll">
          <table className="ann-table">
            <thead>
              <tr>
                <th>{t(language, "Category")}</th>
                <th className="ann-n">{t(language, "You marked")}</th>
                <th className="ann-n">{t(language, "Checker flagged")}</th>
                <th className="ann-n">{t(language, "Both")}</th>
                <th className="ann-n">{t(language, "Missed")}</th>
                <th className="ann-n">{t(language, "Extra")}</th>
                <th className="ann-n">{t(language, "F1")}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(data.per_label ?? {}).map(([k, v]) => (
                <tr key={k}>
                  <td>{nameOf(k)}</td>
                  <td className="ann-n">{v.marked}</td>
                  <td className="ann-n">{v.flagged}</td>
                  <td className="ann-n">{v.both}</td>
                  <td className="ann-n">{v.missed}</td>
                  <td className="ann-n">{v.extra}</td>
                  <td className="ann-n">{num(v.f1)}</td>
                </tr>
              ))}
              <tr className="cmp-total">
                <td>{t(language, "Any unfair term")}</td>
                <td className="ann-n">{a.marked}</td>
                <td className="ann-n">{a.flagged}</td>
                <td className="ann-n">{a.both}</td>
                <td className="ann-n">{a.missed}</td>
                <td className="ann-n">{a.extra}</td>
                <td className="ann-n">{num(a.f1)}</td>
              </tr>
            </tbody>
          </table>
        </div>
        {data.macro_f1 != null && (
          <p className="ann-small ann-muted">
            {t(language, "Average F1 over the {k} categories you marked at least once: {value}.", {
              k: data.n_labels_scored ?? 0,
              value: num(data.macro_f1),
            })}
          </p>
        )}
        {list(
          t(language, "You marked these, but the checker did not flag them ({n})", {
            n: data.n_missed ?? 0,
          }),
          data.missed ?? [],
          data.n_missed ?? 0,
        )}
        {list(
          t(language, "The checker flagged these, but you did not mark them ({n})", {
            n: data.n_extra ?? 0,
          }),
          data.extra ?? [],
          data.n_extra ?? 0,
        )}
        <p className="ann-small ann-muted">
          {t(
            language,
            "To keep these numbers for your report, run this in a terminal. It also compares with the public test set:",
          )}
        </p>
        <code className="ann-code">python -m src.experiments.fresh_eval</code>
      </>
    );
  };

  return (
    <Panel title={t(language, "Does the checker match your marks?")}>
      <p className="ann-small ann-muted">
        {t(
          language,
          "The checker reads the sentences you marked and flags the ones it thinks contain an unfair term. This compares its flags with your marks. It is worked out now, from your marks as they are, so the numbers change when you mark more.",
        )}
      </p>
      <div className="ann-row ann-wrap">
        <span className="ann-muted">{t(language, "Checker")}</span>
        <Segmented<System>
          label={t(language, "Checker")}
          value={system}
          onChange={setSystem}
          options={[
            { value: "tfidf", label: "TF-IDF" },
            { value: "legalbert", label: t(language, "Legal-BERT (slower)") },
          ]}
        />
        <span className="ann-muted">{t(language, "How easily it flags")}</span>
        <Segmented<Preset>
          label={t(language, "How easily it flags")}
          value={preset}
          onChange={setPreset}
          options={[
            { value: "thorough", label: t(language, "Same as the Review page") },
            { value: "balanced", label: t(language, "Balanced") },
          ]}
        />
      </div>
      {err && <Banner tone="bad">{t(language, err)}</Banner>}
      {busy ? (
        <Spinner
          label={
            system === "legalbert"
              ? t(language, "Legal-BERT is reading your sentences. This can take a minute.")
              : t(language, "Comparing…")
          }
        />
      ) : (
        body()
      )}
    </Panel>
  );
}
