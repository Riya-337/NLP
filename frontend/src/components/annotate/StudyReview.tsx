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
  if (!a || !a.n) return <div className="ann-small ann-muted">{title}: no paired items yet.</div>;
  const row = (name: string, x: AxisStat | undefined, kind: "alpha" | "kappa" = "alpha") =>
    x && (
      <tr>
        <td>{name}</td>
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
        {title} <span className="ann-muted">(n = {a.n})</span>
      </h4>
      <table className="ann-table">
        <thead>
          <tr>
            <th>Axis</th>
            <th className="ann-n">α / κ</th>
            <th className="ann-n">95% CI</th>
            <th className="ann-n">% agree</th>
          </tr>
        </thead>
        <tbody>
          {row("3 · Faithfulness (ordinal α)", a.faithfulness)}
          {a.faithful_binary && (
            <tr>
              <td>faithful vs not (nominal α)</td>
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
  if (err) return <Banner>{err}</Banner>;
  if (!a) return <Spinner />;
  if (!a.pilot) return <Banner>No sample yet.</Banner>;
  const g = a.gate;
  return (
    <div className="ann-grid2">
      <Panel title="Pilot gate">
        <div className="ann-stat">
          <div
            className="ann-big"
            style={{ color: g.passed ? "var(--color-positive)" : "var(--color-risk)" }}
          >
            {g.alpha != null ? num(g.alpha) : "–"}
          </div>
          <div className="ann-small ann-muted">
            Krippendorff α, axis 3 · gate ≥ {g.threshold} · {g.n}/{g.needed} pilot items paired
          </div>
        </div>
        {g.passed ? (
          <Banner tone="good">Gate passed: the main round is unlocked.</Banner>
        ) : g.override ? (
          <Banner tone="warn">Overridden: “{g.override_reason}”</Banner>
        ) : (
          <>
            <p className="ann-small ann-muted">
              If α stays below {g.threshold}: revise the codebook (bump the version), draw a fresh
              pilot, repeat. Last resort: collapse axis 3 to faithful / not, and report that you
              did, with the original four-way distribution.
            </p>
            <label className="ann-field">
              Override (recorded in the study log)
              <input
                type="text"
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Why proceeding is justified (at least 10 characters)"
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
              Override the gate
            </Button>
          </>
        )}
      </Panel>
      <Panel title="Agreement">
        <AgreeTable title="Pilot" a={a.pilot} />
        <AgreeTable
          title="Main-round overlap, before adjudication"
          a={a.overlap_pre_adjudication}
        />
        {a.overlap_post_adjudication_vs_final?.annotator1 && (
          <AgreeTable
            title="After adjudication (annotator 1 vs final)"
            a={a.overlap_post_adjudication_vs_final.annotator1}
          />
        )}
        <p className="ann-small ann-muted">
          Expect α of about 0.6 to 0.75 on axis 3. Above 0.9 the task is probably easier than
          assumed: check for a leak.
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

const describe = (l: LabelRec | null | undefined) =>
  l
    ? `${l.span_validity ? "verbatim" : "NOT verbatim"} · relevance ${l.span_relevance} · ${l.faithfulness} · useful ${l.usefulness}${l.first_unsupported_claim ? ` · “${l.first_unsupported_claim}”` : ""}`
    : "";

export function Adjudicate() {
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
  if (err) return <Banner tone="bad">{err}</Banner>;
  if (!d) return <Spinner />;
  if (!d.disagreements.length)
    return (
      <Banner>
        No disagreements yet: they appear once both annotators have labelled overlap items.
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
        <b>{open} open</b>
        <span className="ann-muted ann-small">
          of {d.disagreements.length} disagreements · {d.n_adjudicated} adjudicated
        </span>
        <div className="ann-right ann-row">
          <Button
            size="sm"
            variant="outline"
            aria-label="Previous disagreement"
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
            aria-label="Next disagreement"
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
              <b>Annotator 1:</b> {describe(cur.a)}
            </div>
            <div>
              <b>Annotator 2:</b> {describe(cur.b)}
            </div>
            <div className="ann-muted">Differ on: {cur.axes.join(", ")}</div>
            {cur.adjudicated && (
              <div>
                <Chip tone="good">adjudicated</Chip> {describe(cur.adjudicated)} —{" "}
                <i>{cur.adjudicated.rule}</i>
              </div>
            )}
          </div>
        </div>
        <Panel title="Final decision">
          <div className="ann-col">
            <label className="ann-field">
              Verbatim?
              <Segmented
                label="Verbatim"
                value={form.span_validity === undefined ? "" : String(form.span_validity)}
                onChange={(v) => setForm({ ...form, span_validity: v === "true" })}
                options={[
                  { value: "true", label: "Yes" },
                  { value: "false", label: "No" },
                ]}
              />
            </label>
            <label className="ann-field">
              Span relevance
              <Segmented
                label="Span relevance"
                value={form.span_relevance === undefined ? "" : String(form.span_relevance)}
                onChange={(v) => setForm({ ...form, span_relevance: Number(v) })}
                options={["0", "1", "2"].map((v) => ({ value: v, label: v }))}
              />
            </label>
            <label className="ann-field">
              Faithfulness
              <Segmented<Faithfulness>
                label="Faithfulness"
                value={form.faithfulness ?? ""}
                onChange={(v) => setForm({ ...form, faithfulness: v })}
                options={FAITH.map((f) => ({ value: f.v, label: f.label.split(" ")[0] ?? f.v }))}
              />
            </label>
            {needsWhy && (
              <>
                <input
                  type="text"
                  className="ann-input"
                  placeholder="First unsupported claim"
                  value={form.first_unsupported_claim ?? ""}
                  onChange={(e) => setForm({ ...form, first_unsupported_claim: e.target.value })}
                />
                <select
                  className="ann-input"
                  aria-label="Error category"
                  value={form.error_category ?? ""}
                  onChange={(e) => setForm({ ...form, error_category: e.target.value })}
                >
                  <option value="">Error category…</option>
                  {ERR.map((x) => (
                    <option key={x.v} value={x.v}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </>
            )}
            <label className="ann-field">
              Usefulness
              <Segmented
                label="Usefulness"
                value={form.usefulness === undefined ? "" : String(form.usefulness)}
                onChange={(v) => setForm({ ...form, usefulness: Number(v) })}
                options={["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: v }))}
              />
            </label>
            <label className="ann-field">
              Rule used
              <input
                type="text"
                value={rule}
                onChange={(e) => setRule(e.target.value)}
                placeholder="e.g. “lower rating wins”, “defer to the codebook rule on numbers”"
              />
            </label>
            <Button disabled={!rule.trim() || !labelComplete(form)} onClick={() => void save()}>
              Save adjudication
            </Button>
            <Button variant="ghost" size="sm" onClick={() => setForm({ ...cur.a })}>
              Start from annotator 1’s labels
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

const SYSTEM_NAME: Record<string, string> = {
  tfidf: "TF-IDF",
  legalbert: "Legal-BERT",
  "legalbert-qa": "Legal-BERT (QA)",
  llm: "LLM",
};
const sysName = (s: string) => SYSTEM_NAME[s] ?? s;

export function StudyResults() {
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
            Unblind and show results
          </Button>
        }
      >
        Opening this tab reveals which system produced each explanation. Do it only when annotation
        (and adjudication) is complete: the blinding is what makes the study valid.
      </Banner>
    );
  if (err) return <Banner tone="bad">{err}</Banner>;
  if (!r) return <Spinner />;
  const sys = Object.keys(r.per_system);
  return (
    <div className="ann-col ann-gap">
      <Panel
        title="Faithfulness rate per system (95% bootstrap interval)"
        aside={
          <Button variant="outline" size="sm" asChild>
            <a href="/api/study/export.csv" download>
              Export CSV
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
                  aria-label={`${sysName(s)}: ${pct(x.faithful)} faithful, interval ${pct(x.faithful_ci[0])} to ${pct(x.faithful_ci[1])}`}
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
                <span className="ann-small ann-muted">≥ partial {pct(x.at_least_partial)}</span>
              </div>
            );
          })}
        </div>
        <p className="ann-small ann-muted">
          Fully faithful explanations. Sources:{" "}
          {Object.entries(r.sources)
            .map(([k, v]) => `${k} ${v}`)
            .join(", ")}
          . The judgements come from non-experts on a <i>logical</i> question (does it follow from
          the span?), not on whether a clause is actually unfair.
        </p>
      </Panel>
      <div className="ann-grid2">
        <Panel title="Where unfaithfulness lives: true positives, false positives, rare labels">
          <table className="ann-table">
            <thead>
              <tr>
                <th>System</th>
                <th className="ann-n">true positives</th>
                <th className="ann-n">false positives</th>
                <th className="ann-n">rare labels</th>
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
            Unfaithfulness concentrating in false positives is the practically important result:
            that is when a fluent wrong reason does the most harm.
          </p>
        </Panel>
        <Panel title="Fluent but unfaithful (usefulness 4 or more, and not faithful)">
          <table className="ann-table">
            <thead>
              <tr>
                <th>System</th>
                <th className="ann-n">rate</th>
                <th className="ann-n">mean usefulness</th>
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
            Usefulness is rated independently of correctness on purpose. A high value here alongside
            low faithfulness is the dissociation the project is looking for.
          </p>
        </Panel>
      </div>
      {r.per_data && Object.keys(r.per_data).length > 1 && (
        <Panel title="Public benchmark versus Indian text">
          <table className="ann-table">
            <thead>
              <tr>
                <th>Items from</th>
                <th className="ann-n">n</th>
                <th className="ann-n">faithful</th>
                <th className="ann-n">≥ partial</th>
                <th className="ann-n">mean usefulness</th>
              </tr>
            </thead>
            <tbody>
              {Object.entries(r.per_data).map(([k, x]) => (
                <tr key={k}>
                  <td>
                    {k === "indian-sample"
                      ? "Indian sample"
                      : k === "unfair-tos"
                        ? "Unfair-ToS test (US/EU)"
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
            With a few dozen items the intervals overlap heavily: read this as a description of what
            the annotators saw, not as a test.
          </p>
        </Panel>
      )}
      <div className="ann-grid2">
        <Panel title="Error taxonomy">
          {Object.keys(r.error_taxonomy).length ? (
            <table className="ann-table">
              <thead>
                <tr>
                  <th>Category</th>
                  <th className="ann-n">count</th>
                  <th>example</th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(r.error_taxonomy).map(([c, v]) => (
                  <tr key={c}>
                    <td>{c.replace(/_/g, " ")}</td>
                    <td className="ann-n">{Object.values(v.counts).reduce((a, b) => a + b, 0)}</td>
                    <td className="ann-small">“{Object.values(v.examples).flat()[0] ?? ""}”</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <div className="ann-muted">No unfaithful items coded.</div>
          )}
        </Panel>
        <Panel title="Human versus automatic faithfulness">
          {(
            [
              ["Comprehensiveness", r.spearman_human_vs_comp],
              ["Sufficiency (negated)", r.spearman_human_vs_suff],
            ] as const
          ).map(([name, x]) => (
            <div key={name} className="ann-row ann-wrap">
              <b>{name}</b>
              {x.rho != null ? (
                <span>
                  Spearman ρ = <b>{num(x.rho)}</b>
                  {x.ci ? ` [${num(x.ci[0])}, ${num(x.ci[1])}]` : ""} · n = {x.n}
                </span>
              ) : (
                <span className="ann-muted">n = {x.n} (too few)</span>
              )}
            </div>
          ))}
          <p className="ann-small ann-muted">
            A weak correlation on legal text is a publishable negative result: the cheap metrics do
            not track what humans judge.
          </p>
          <div className="ann-small">
            Validator check (axis 1 versus automatic):{" "}
            {r.validator_check.agreement != null ? pct(r.validator_check.agreement, 1) : "–"}{" "}
            agreement.
          </div>
        </Panel>
      </div>
    </div>
  );
}
