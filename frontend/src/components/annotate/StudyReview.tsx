import { useCallback, useEffect, useState } from "react";

import { BlindedItemView } from "@/components/annotate/StudyAnnotate";
import { Banner, Chip, Panel, Segmented, Spinner } from "@/components/annotate/ui";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import {
  ERR,
  FAITH,
  labelComplete,
  num,
  pct,
  type BlindedItem,
  type Faithfulness,
  type Gate,
  type StudyLabel,
} from "@/lib/annotate";
import { t, type Language } from "@/lib/i18n";
import { useLang } from "@/lib/language-context";

/* ── agreement ─────────────────────────────────────────────────────────────────────────────────────── */
interface AxisStat {
  alpha?: number | null;
  kappa?: number | null;
  ci?: (number | null)[] | null;
  percent_agreement?: number | null;
}
interface AgreeBlock {
  n: number;
  faithfulness?: AxisStat;
  faithful_binary?: { alpha: number | null };
  span_relevance?: AxisStat;
  usefulness?: AxisStat;
  span_validity?: AxisStat;
}
interface AgreementResp {
  pilot?: AgreeBlock | null;
  gate: Gate;
  overlap_pre_adjudication?: AgreeBlock | null;
  overlap_post_adjudication_vs_final?: { annotator1?: AgreeBlock | null } | null;
}

function AgreeTable({ title, a }: { title: string; a?: AgreeBlock | null | undefined }) {
  const language = useLang();
  if (!a || !a.n)
    return (
      <div className="ann-small ann-muted">
        {t(language, "{title}: no paired items yet.", { title })}
      </div>
    );
  const row = (name: string, x: AxisStat | undefined, kind: "alpha" | "kappa" = "alpha") =>
    x && (
      <tr>
        <td>{t(language, name)}</td>
        <td className="ann-n">
          <b>{num(kind === "alpha" ? x.alpha : x.kappa)}</b>
        </td>
        <td className="ann-n ann-muted">{x.ci ? `[${num(x.ci[0])}, ${num(x.ci[1])}]` : ""}</td>
        <td className="ann-n">{pct(x.percent_agreement)}</td>
      </tr>
    );
  return (
    <div>
      <h4 className="ann-h4">
        {title} <span className="ann-muted">{t(language, "(n = {n})", { n: a.n })}</span>
      </h4>
      <table className="ann-table">
        <thead>
          <tr>
            <th>{t(language, "Axis")}</th>
            <th className="ann-n">{t(language, "α / κ")}</th>
            <th className="ann-n">{t(language, "95% CI")}</th>
            <th className="ann-n">{t(language, "% agree")}</th>
          </tr>
        </thead>
        <tbody>
          {row("3 · Faithfulness (ordinal α)", a.faithfulness)}
          {a.faithful_binary && (
            <tr>
              <td>{t(language, "faithful vs not (nominal α)")}</td>
              <td className="ann-n">
                <b>{num(a.faithful_binary.alpha)}</b>
              </td>
              <td />
              <td />
            </tr>
          )}
          {row("2 · Span relevance (ordinal α)", a.span_relevance)}
          {row("4 · Usefulness (ordinal α)", a.usefulness)}
          {row("1 · Span validity (Cohen κ)", a.span_validity, "kappa")}
        </tbody>
      </table>
    </div>
  );
}

export function Agreement({ refresh }: { refresh: () => Promise<void> }) {
  const language = useLang();
  const [a, setA] = useState<AgreementResp | null>(null);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(
    () =>
      api
        .get<AgreementResp>("/study/agreement")
        .then(setA)
        .catch((e: Error) => setErr(e.message)),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  if (err) return <Banner>{t(language, err)}</Banner>;
  if (!a) return <Spinner />;
  if (!a.pilot) return <Banner>{t(language, "No sample yet.")}</Banner>;
  const g = a.gate;
  return (
    <div className="ann-grid2">
      <Panel title={t(language, "Pilot gate")}>
        <div className="ann-stat">
          <div
            className="ann-big"
            style={{ color: g.passed ? "var(--color-positive)" : "var(--color-risk)" }}
          >
            {g.alpha != null ? num(g.alpha) : "–"}
          </div>
          <div className="ann-small ann-muted">
            {t(
              language,
              "Krippendorff α, axis 3 · gate ≥ {threshold} · {n}/{needed} pilot items paired",
              { threshold: g.threshold, n: g.n, needed: g.needed },
            )}
          </div>
        </div>
        {g.passed ? (
          <Banner tone="good">{t(language, "Gate passed: the main round is unlocked.")}</Banner>
        ) : g.override ? (
          <Banner tone="warn">
            {t(language, "Overridden: “{reason}”", { reason: g.override_reason ?? "" })}
          </Banner>
        ) : (
          <>
            <p className="ann-small ann-muted">
              {t(
                language,
                "If α stays below {threshold}: revise the codebook (bump the version), draw a fresh pilot, repeat. Last resort: collapse axis 3 to faithful / not, and report that you did, with the original four-way distribution.",
                { threshold: g.threshold },
              )}
            </p>
            <label className="ann-field">
              {t(language, "Override (recorded in the study log)")}
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={t(language, "Why proceeding is justified (at least 10 characters)")}
              />
            </label>
            <Button
              size="sm"
              variant="outline"
              disabled={reason.trim().length < 10}
              onClick={async () => {
                try {
                  await api.post("/study/override-gate", { reason });
                  await load();
                  await refresh();
                } catch (e) {
                  setErr((e as Error).message);
                }
              }}
            >
              {t(language, "Override the gate")}
            </Button>
          </>
        )}
      </Panel>
      <Panel title={t(language, "Agreement")}>
        <AgreeTable title={t(language, "Pilot")} a={a.pilot} />
        <AgreeTable
          title={t(language, "Main-round overlap, before adjudication")}
          a={a.overlap_pre_adjudication}
        />
        {a.overlap_post_adjudication_vs_final?.annotator1 && (
          <AgreeTable
            title={t(language, "After adjudication (annotator 1 vs final)")}
            a={a.overlap_post_adjudication_vs_final.annotator1}
          />
        )}
        <p className="ann-small ann-muted">
          {t(
            language,
            "Expect α of about 0.6 to 0.75 on axis 3. Above 0.9 the task is probably easier than assumed: check for a leak.",
          )}
        </p>
      </Panel>
    </div>
  );
}

/* ── adjudication ──────────────────────────────────────────────────────────────────────────────────── */
interface LabelRec extends StudyLabel {
  rule?: string;
}
interface Disagreement {
  item: BlindedItem;
  a: LabelRec | null;
  b: LabelRec | null;
  axes: string[];
  adjudicated?: LabelRec | null;
}

const AXIS_NAME: Record<string, string> = {
  span_validity: "Verbatim",
  span_relevance: "Span relevance",
  faithfulness: "Faithfulness",
  usefulness: "Usefulness",
};

/** One annotator's answers on a single line, in the reader's language. */
function describe(language: Language, l: LabelRec | null | undefined): string {
  if (!l) return "";
  const faith = FAITH.find((f) => f.v === l.faithfulness)?.label ?? l.faithfulness ?? "";
  return [
    t(language, l.span_validity ? "verbatim" : "NOT verbatim"),
    t(language, "relevance {n}", { n: l.span_relevance ?? "" }),
    t(language, faith),
    t(language, "useful {n}", { n: l.usefulness ?? "" }),
    ...(l.first_unsupported_claim ? [`“${l.first_unsupported_claim}”`] : []),
  ].join(" · ");
}

export function Adjudicate() {
  const language = useLang();
  const [d, setD] = useState<{ disagreements: Disagreement[]; n_adjudicated: number } | null>(null);
  const [i, setI] = useState(0);
  const [form, setForm] = useState<StudyLabel>({});
  const [rule, setRule] = useState("");
  const [err, setErr] = useState("");
  const load = useCallback(
    () =>
      api
        .get<NonNullable<typeof d>>("/study/adjudication")
        .then(setD)
        .catch((e: Error) => setErr(e.message)),
    [],
  );
  useEffect(() => {
    void load();
  }, [load]);
  if (err) return <Banner tone="bad">{t(language, err)}</Banner>;
  if (!d) return <Spinner />;
  if (!d.disagreements.length)
    return (
      <Banner>
        {t(
          language,
          "No disagreements yet: they appear once both annotators have labelled overlap items.",
        )}
      </Banner>
    );
  const open = d.disagreements.filter((x) => !x.adjudicated).length;
  const cur = d.disagreements[Math.min(i, d.disagreements.length - 1)];
  if (!cur) return null;
  const needsWhy = !!form.faithfulness && form.faithfulness !== "faithful";
  const save = async () => {
    try {
      await api.post("/study/adjudicate", {
        item_id: cur.item.id,
        annotator: "annotator1",
        span_validity: form.span_validity,
        span_relevance: form.span_relevance,
        faithfulness: form.faithfulness,
        usefulness: form.usefulness,
        first_unsupported_claim: needsWhy ? (form.first_unsupported_claim ?? "") : "",
        error_category: needsWhy ? (form.error_category ?? null) : null,
        rule,
      });
      setRule("");
      setForm({});
      setErr("");
      await load();
      setI((x) => Math.min(x + 1, d.disagreements.length - 1));
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  return (
    <div>
      <div className="ann-row ann-wrap">
        <b>{t(language, "{open} open", { open })}</b>
        <span className="ann-muted ann-small">
          {t(language, "of {total} disagreements · {done} adjudicated", {
            total: d.disagreements.length,
            done: d.n_adjudicated,
          })}
        </span>
        <div className="ann-right ann-row">
          <Button
            size="sm"
            variant="outline"
            aria-label={t(language, "Previous disagreement")}
            disabled={i === 0}
            onClick={() => {
              setI(i - 1);
              setForm({});
            }}
          >
            ←
          </Button>
          <span className="ann-small">
            {i + 1} / {d.disagreements.length}
          </span>
          <Button
            size="sm"
            variant="outline"
            aria-label={t(language, "Next disagreement")}
            disabled={i >= d.disagreements.length - 1}
            onClick={() => {
              setI(i + 1);
              setForm({});
            }}
          >
            →
          </Button>
        </div>
      </div>
      <div className="ann-annot">
        <div className="ann-col">
          <BlindedItemView item={cur.item} />
          <div className="ann-panel ann-small">
            <div>
              <b>{t(language, "Annotator 1:")}</b> {describe(language, cur.a)}
            </div>
            <div>
              <b>{t(language, "Annotator 2:")}</b> {describe(language, cur.b)}
            </div>
            <div className="ann-muted">
              {t(language, "Differ on:")}{" "}
              {cur.axes.map((x) => t(language, AXIS_NAME[x] ?? x)).join(", ")}
            </div>
            {cur.adjudicated && (
              <div>
                <Chip tone="good">{t(language, "adjudicated")}</Chip>{" "}
                {describe(language, cur.adjudicated)} — <i>{cur.adjudicated.rule}</i>
              </div>
            )}
          </div>
        </div>
        <Panel title={t(language, "Final decision")}>
          <div className="ann-col">
            <label className="ann-field">
              {t(language, "Verbatim?")}
              <Segmented
                label={t(language, "Verbatim")}
                value={form.span_validity === undefined ? "" : String(form.span_validity)}
                onChange={(v) => setForm({ ...form, span_validity: v === "true" })}
                options={[
                  { value: "true", label: "Yes" },
                  { value: "false", label: "No" },
                ]}
              />
            </label>
            <label className="ann-field">
              {t(language, "Span relevance")}
              <Segmented
                label={t(language, "Span relevance")}
                value={form.span_relevance === undefined ? "" : String(form.span_relevance)}
                onChange={(v) => setForm({ ...form, span_relevance: Number(v) })}
                options={["0", "1", "2"].map((v) => ({ value: v, label: v }))}
              />
            </label>
            <label className="ann-field">
              {t(language, "Faithfulness")}
              <Segmented<Faithfulness>
                label={t(language, "Faithfulness")}
                value={form.faithfulness ?? ""}
                onChange={(v) => setForm({ ...form, faithfulness: v })}
                options={FAITH.map((f) => ({ value: f.v, label: f.label }))}
              />
            </label>
            {needsWhy && (
              <>
                <input
                  type="text"
                  className="ann-input"
                  placeholder={t(language, "First unsupported claim")}
                  value={form.first_unsupported_claim ?? ""}
                  onChange={(e) => setForm({ ...form, first_unsupported_claim: e.target.value })}
                />
                <select
                  className="ann-input"
                  aria-label={t(language, "Error category")}
                  value={form.error_category ?? ""}
                  onChange={(e) => setForm({ ...form, error_category: e.target.value })}
                >
                  <option value="">{t(language, "Error category…")}</option>
                  {ERR.map((x) => (
                    <option key={x.v} value={x.v}>
                      {t(language, x.label)}
                    </option>
                  ))}
                </select>
              </>
            )}
            <label className="ann-field">
              {t(language, "Usefulness")}
              <Segmented
                label={t(language, "Usefulness")}
                value={form.usefulness === undefined ? "" : String(form.usefulness)}
                onChange={(v) => setForm({ ...form, usefulness: Number(v) })}
                options={["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: v }))}
              />
            </label>
            <label className="ann-field">
              {t(language, "Rule used")}
              <input
                type="text"
                value={rule}
                onChange={(e) => setRule(e.target.value)}
                placeholder={t(
                  language,
                  "e.g. “lower rating wins”, “defer to the codebook rule on numbers”",
                )}
              />
            </label>
            <Button disabled={!rule.trim() || !labelComplete(form)} onClick={() => void save()}>
              {t(language, "Save adjudication")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setForm({ ...cur.a })}>
              {t(language, "Start from annotator 1’s labels")}
            </Button>
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ── results (unblinds) ────────────────────────────────────────────────────────────────────────────── */
interface Corr {
  rho: number | null;
  ci?: number[] | null;
  n: number;
}
interface Rate {
  n: number;
  faithful: number;
  faithful_ci: [number, number];
  at_least_partial: number;
  fluent_but_unfaithful?: number;
  usefulness_mean: number;
}
interface ResultsData {
  per_system: Record<string, Rate>;
  sources: Record<string, number>;
  per_system_stratum: Record<string, Record<string, { n: number; faithful: number }>>;
  per_data?: Record<string, Rate>;
  error_taxonomy: Record<
    string,
    { counts: Record<string, number>; examples: Record<string, string[]> }
  >;
  spearman_human_vs_comp: Corr;
  spearman_human_vs_suff: Corr;
  validator_check: { agreement: number | null };
}

/** Where each final answer came from (the server sends these codes). */
const SOURCE_NAME: Record<string, string> = {
  adjudicated: "settled by discussion",
  agreed: "both agreed",
  annotator1_unadjudicated: "Annotator 1’s label, disagreement not settled",
  annotator1: "Annotator 1 only",
  annotator2: "Annotator 2 only",
};

const SYSTEM_NAME: Record<string, string> = {
  tfidf: "TF-IDF",
  legalbert: "Legal-BERT",
  "legalbert-qa": "Legal-BERT (QA)",
  llm: "LLM",
};
const sysName = (s: string) => SYSTEM_NAME[s] ?? s;

export function StudyResults() {
  const language = useLang();
  const [go, setGo] = useState(false);
  const [r, setR] = useState<ResultsData | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    if (go)
      api
        .get<ResultsData>("/study/results")
        .then(setR)
        .catch((e: Error) => setErr(e.message));
  }, [go]);
  if (!go)
    return (
      <Banner
        tone="warn"
        action={
          <Button size="sm" onClick={() => setGo(true)}>
            {t(language, "Unblind and show results")}
          </Button>
        }
      >
        {t(
          language,
          "Opening this tab reveals which system produced each explanation. Do it only when annotation (and adjudication) is complete: the blinding is what makes the study valid.",
        )}
      </Banner>
    );
  if (err) return <Banner tone="bad">{t(language, err)}</Banner>;
  if (!r) return <Spinner />;
  const sys = Object.keys(r.per_system);
  return (
    <div className="ann-col ann-gap">
      <Panel
        title={t(language, "Faithfulness rate per system (95% bootstrap interval)")}
        aside={
          <Button variant="outline" size="sm" asChild>
            <a href="/api/study/export.csv" download>
              {t(language, "Export CSV")}
            </a>
          </Button>
        }
      >
        <div className="ann-forest">
          {sys.map((s) => {
            const x = r.per_system[s];
            if (!x) return null;
            return (
              <div key={s} className="ann-forest-row">
                <span>
                  {sysName(s)} <span className="ann-muted">(n={x.n})</span>
                </span>
                <div
                  className="ann-forest-track"
                  role="img"
                  aria-label={t(language, "{name}: {rate} faithful, interval {low} to {high}", {
                    name: sysName(s),
                    rate: pct(x.faithful),
                    low: pct(x.faithful_ci[0]),
                    high: pct(x.faithful_ci[1]),
                  })}
                >
                  <span
                    className="ann-forest-band"
                    style={{
                      left: `${x.faithful_ci[0] * 100}%`,
                      width: `${(x.faithful_ci[1] - x.faithful_ci[0]) * 100}%`,
                    }}
                  />
                  <span className="ann-forest-dot" style={{ left: `${x.faithful * 100}%` }} />
                </div>
                <b>{pct(x.faithful)}</b>
                <span className="ann-small ann-muted">
                  {t(language, "≥ partial")} {pct(x.at_least_partial)}
                </span>
              </div>
            );
          })}
        </div>
        <p className="ann-small ann-muted">
          {t(
            language,
            "Fully faithful explanations. Sources: {sources}. The judgements come from non-experts on a logical question (does it follow from the span?), not on whether a clause is actually unfair.",
            {
              sources: Object.entries(r.sources)
                .map(([k, v]) => `${t(language, SOURCE_NAME[k] ?? k)} ${v}`)
                .join(", "),
            },
          )}
        </p>
      </Panel>
      <div className="ann-grid2">
        <Panel
          title={t(
            language,
            "Where unfaithfulness lives: true positives, false positives, rare labels",
          )}
        >
          <table className="ann-table">
            <thead>
              <tr>
                <th>{t(language, "System")}</th>
                <th className="ann-n">{t(language, "true positives")}</th>
                <th className="ann-n">{t(language, "false positives")}</th>
                <th className="ann-n">{t(language, "rare labels")}</th>
              </tr>
            </thead>
            <tbody>
              {sys.map((s) => (
                <tr key={s}>
                  <td>{sysName(s)}</td>
                  {["tp", "fp", "rare"].map((st) => {
                    const x = r.per_system_stratum[s]?.[st];
                    return (
                      <td key={st} className="ann-n">
                        {x?.n ? (
                          <>
                            {pct(x.faithful)} <span className="ann-muted ann-small">(n={x.n})</span>
                          </>
                        ) : (
                          "–"
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ann-small ann-muted">
            {t(
              language,
              "Unfaithfulness concentrating in false positives is the practically important result: that is when a fluent wrong reason does the most harm.",
            )}
          </p>
        </Panel>
        <Panel
          title={t(language, "Fluent but unfaithful (usefulness 4 or more, and not faithful)")}
        >
          <table className="ann-table">
            <thead>
              <tr>
                <th>{t(language, "System")}</th>
                <th className="ann-n">{t(language, "rate")}</th>
                <th className="ann-n">{t(language, "mean usefulness")}</th>
              </tr>
            </thead>
            <tbody>
              {sys.map((s) => (
                <tr key={s}>
                  <td>{sysName(s)}</td>
                  <td className="ann-n">{pct(r.per_system[s]?.fluent_but_unfaithful)}</td>
                  <td className="ann-n">{num(r.per_system[s]?.usefulness_mean)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ann-small ann-muted">
            {t(
              language,
              "Usefulness is rated independently of correctness on purpose. A high value here alongside low faithfulness is the dissociation the project is looking for.",
            )}
          </p>
        </Panel>
      </div>
      {r.per_data && Object.keys(r.per_data).length > 1 && (
        <Panel title={t(language, "Public benchmark versus Indian text")}>
          <table className="ann-table">
            <thead>
              <tr>
                <th>{t(language, "Items from")}</th>
                <th className="ann-n">{t(language, "n")}</th>
                <th className="ann-n">{t(language, "faithful")}</th>
                <th className="ann-n">{t(language, "≥ partial")}</th>
                <th className="ann-n">{t(language, "mean usefulness")}</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(r.per_data).map(([k, x]) => (
                <tr key={k}>
                  <td>
                    {k === "indian-sample"
                      ? t(language, "Indian sample")
                      : k === "unfair-tos"
                        ? t(language, "Unfair-ToS test")
                        : k}
                  </td>
                  <td className="ann-n">{x.n}</td>
                  <td className="ann-n">
                    {x.n ? (
                      <>
                        {pct(x.faithful)}{" "}
                        <span className="ann-muted ann-small">
                          [{pct(x.faithful_ci[0])}, {pct(x.faithful_ci[1])}]
                        </span>
                      </>
                    ) : (
                      "–"
                    )}
                  </td>
                  <td className="ann-n">{x.n ? pct(x.at_least_partial) : "–"}</td>
                  <td className="ann-n">{x.n ? num(x.usefulness_mean) : "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="ann-small ann-muted">
            {t(
              language,
              "With a few dozen items the intervals overlap heavily: read this as a description of what the annotators saw, not as a test.",
            )}
          </p>
        </Panel>
      )}
      <div className="ann-grid2">
        <Panel title={t(language, "Error taxonomy")}>
          {Object.keys(r.error_taxonomy).length ? (
            <table className="ann-table">
              <thead>
                <tr>
                  <th>{t(language, "Category")}</th>
                  <th className="ann-n">{t(language, "count")}</th>
                  <th>{t(language, "example")}</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(r.error_taxonomy).map(([c, v]) => (
                  <tr key={c}>
                    <td>
                      {t(language, ERR.find((x) => x.v === c)?.label ?? c.replace(/_/g, " "))}
                    </td>
                    <td className="ann-n">{Object.values(v.counts).reduce((a, b) => a + b, 0)}</td>
                    <td className="ann-small">“{Object.values(v.examples).flat()[0] ?? ""}”</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="ann-muted">{t(language, "No unfaithful items coded.")}</div>
          )}
        </Panel>
        <Panel title={t(language, "Human versus automatic faithfulness")}>
          {(
            [
              ["Comprehensiveness", r.spearman_human_vs_comp],
              ["Sufficiency (negated)", r.spearman_human_vs_suff],
            ] as const
          ).map(([name, x]) => (
            <div key={name} className="ann-row ann-wrap">
              <b>{t(language, name)}</b>
              {x.rho != null ? (
                <span>
                  {t(language, "Spearman ρ =")} <b>{num(x.rho)}</b>
                  {x.ci ? ` [${num(x.ci[0])}, ${num(x.ci[1])}]` : ""} ·{" "}
                  {t(language, "n = {n}", { n: x.n })}
                </span>
              ) : (
                <span className="ann-muted">
                  {t(language, "n = {n}", { n: x.n })} {t(language, "(too few)")}
                </span>
              )}
            </div>
          ))}
          <p className="ann-small ann-muted">
            {t(
              language,
              "A weak correlation on legal text is a publishable negative result: the cheap metrics do not track what humans judge.",
            )}
          </p>
          <div className="ann-small">
            {t(language, "Validator check (axis 1 versus automatic): {value} agreement.", {
              value:
                r.validator_check.agreement != null ? pct(r.validator_check.agreement, 1) : "–",
            })}
          </div>
        </Panel>
      </div>
    </div>
  );
}
