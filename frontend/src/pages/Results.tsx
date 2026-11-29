import { ReactNode, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { Banner, Card, Chip, Segmented, Spinner, num, pct } from "../components/Common";
import { ForestBars, Heatmap, Lines, Reliability, Series, StackedBars, Tile, sysColor } from "../components/Charts";
import type { Meta } from "../types";

const ORDER = ["tfidf", "bert", "legalbert", "llm-C1", "llm-C2", "llm-C3"];
const BUDGETS = ["10", "20", "30", "50"];
/** Null-safe number formatting: the API serialises NaN as null (e.g. a metric with no support). */
const fx = (v: number | null | undefined, d = 3) => (v === null || v === undefined || Number.isNaN(v) ? "–" : v.toFixed(d));
const pm = (o?: { mean: number | null; std?: number | null }, d = 3) => (o ? `${fx(o.mean, d)}${o.std ? ` ± ${fx(o.std, d)}` : ""}` : "–");
const ci = (o?: { ci?: (number | null)[] }, d = 3) => (o?.ci ? `[${fx(o.ci[0], d)}, ${fx(o.ci[1], d)}]` : "");

function NotRun({ title, cmd }: { title: string; cmd: string }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      Not run yet. Reproduce with <code>{cmd}</code> then <code>python -m src.experiments.aggregate</code>.
    </div>
  );
}

export function Results({ meta }: { meta: Meta }) {
  const [s, setS] = useState<any>(undefined);
  const [err, setErr] = useState("");
  useEffect(() => {
    api.get<any>("/results/summary").then(setS).catch((e) => { setS(null); setErr(String(e.message)); });
  }, []);
  if (s === undefined) return <Spinner label="Loading results…" />;
  if (s === null) return <Banner tone="warn">No <code>summary.json</code> yet ({err}). Run <code>python -m src.experiments.aggregate</code> after the experiments.</Banner>;
  return (
    <div className="col" style={{ gap: 18 }}>
      <div className="hero">
        <h1>Results</h1>
        <p>
          Every number here is recomputed from run artifacts by <code>aggregate.py</code>. Trained models are reported over seeds (mean ± std); intervals are 95% bootstrap CIs resampling
          <b> documents</b>, and every system comparison is paired on the same resamples. Generated {s.generated?.replace("T", " ")}.
        </p>
        <div className="row wrap">
          {[["utos", "Unfair-ToS detection"], ["cuad", "CUAD"], ["india", "Indian sample"], ["faith", "Evidence faithfulness"], ["ground", "Grounding & explanations"], ["llm", "LLM"], ["human", "Human study"]].map(([id, l]) => (
            <a key={id} className="chip is-click" href={`#res-${id}`} onClick={(e) => { e.preventDefault(); document.getElementById(`res-${id}`)?.scrollIntoView({ behavior: "smooth" }); }}>{l}</a>
          ))}
        </div>
      </div>
      <Detection u={s.utos} />
      <Cuad c={s.cuad} />
      <Transfer t={s.transfer} />
      <IndianSample x={s.indian_sample} />
      <Faithfulness f={s.faithfulness} />
      <Grounding f={s.faithfulness} llm={s.llm} />
      <Llm l={s.llm} />
      <Human h={s.human_study} />
    </div>
  );
}

/* ───────────────────────────────────── Unfair-ToS ───────────────────────────────────── */
function Detection({ u }: { u: any }) {
  const [relSys, setRelSys] = useState("legalbert");
  const ids = useMemo(() => (u ? ORDER.filter((i) => u.systems[i]) : []), [u]);
  if (!u) return <Card title="Detection — Unfair-ToS" id="res-utos"><NotRun title="No Unfair-ToS results" cmd="python -m src.experiments.tfidf_utos" /></Card>;
  const S = u.systems;
  const best = ids.reduce((a, b) => (S[b].macro_f1.mean > S[a].macro_f1.mean ? b : a), ids[0]);
  const pair = (a: string, b: string, metric = "macro_f1") => u.paired.find((p: any) => ((p.a === a && p.b === b) || (p.a === b && p.b === a)) && p.metric === metric);
  const lb = pair("legalbert", "tfidf");
  const lbVsBert = pair("legalbert", "bert");
  const sign = (p: any, a: string): number => (p.a === a ? (p.diff ?? 0) : -(p.diff ?? 0));
  const rs = ids.includes(relSys) ? relSys : ids[0]; // the default selection may not have been run yet
  return (
    <>
      <Card id="res-utos" title="Detection — Unfair-ToS (official 5,532 / 2,275 / 1,607 split)" aside={<span>n = {u.n_test} test sentences</span>}>
        <div className="grid3" style={{ marginBottom: 14 }}>
          <Tile big={fx(S[best].macro_f1.mean, 3)} cap={`best macro-F1 — ${S[best].name}`} sub={`95% CI ${ci(S[best].macro_f1)}`} tone="good" />
          <Tile big={S.tfidf ? fx(S.tfidf.micro_f1_empty.mean, 3) : "–"} cap="TF-IDF micro-F1 (+empty class)" sub={`published TF-IDF+SVM: 0.954 · counting only the 8 types: ${fx(S.tfidf?.micro_f1_8.mean, 3)}`} />
          <Tile big={lb ? `${sign(lb, "legalbert") >= 0 ? "+" : ""}${fx(sign(lb, "legalbert"), 3)}` : "–"} cap="Legal-BERT − TF-IDF, macro-F1" sub={lb ? `Legal-BERT wins in ${pct(lb.a === "legalbert" ? lb.p_a_wins : 1 - lb.p_a_wins)} of paired resamples (p = ${fx(lb.p_value, 3)})` : "needs both systems"} />
        </div>
        <Banner tone="info">
          <b>Read macro-F1 first.</b> Micro-F1 {S.tfidf && S.legalbert ? `is ${fx(S.tfidf.micro_f1_empty.mean, 3)} vs ${fx(S.legalbert.micro_f1_empty.mean, 3)}` : "sits near 0.95"} for everyone because most sentences are fair, so the headline number barely moves; the rare types decide. We print both
          empty-class conventions and never compare across them. {u.conventions}
        </Banner>
        <h4 style={{ margin: "16px 0 6px" }}>Macro-F1 with 95% document-bootstrap CIs</h4>
        <ForestBars
          domain={[0.5, 0.95]}
          rows={ids.map((i) => ({ label: S[i].name + (S[i].n_seeds > 1 ? ` (${S[i].n_seeds} seeds)` : ""), value: S[i].macro_f1.mean, lo: S[i].macro_f1.ci[0], hi: S[i].macro_f1.ci[1], color: sysColor(i) }))}
          refs={u.published.map((p: any) => ({ value: p.macro / 100, label: p.name.split(" (")[0] + " (pub.)" }))}
        />
        <p className="small muted">Dashed lines: published LexGLUE macro-F1 (5-seed means, their own convention). Overlapping error bars are <i>not</i> a test — see the paired comparisons below.</p>
        <div style={{ overflowX: "auto" }}>
          <table className="t">
            <thead><tr><th>System</th><th className="n">seeds</th><th className="n">macro-F1</th><th className="n">micro-F1 (+empty)</th><th className="n">micro-F1 (8 types)</th><th className="n">macro AUPRC</th><th className="n">ECE</th><th className="n">macro-F1 @ 0.5</th></tr></thead>
            <tbody>
              {ids.map((i) => (
                <tr key={i}>
                  <td><span className="fam-dot" style={{ background: sysColor(i) }} /> <b>{S[i].name}</b></td>
                  <td className="n">{S[i].n_seeds}</td>
                  <td className={`n ${i === best ? "best" : ""}`}>{pm(S[i].macro_f1)} <span className="muted small">{ci(S[i].macro_f1)}</span></td>
                  <td className="n">{pm(S[i].micro_f1_empty)}</td>
                  <td className="n">{pm(S[i].micro_f1_8)}</td>
                  <td className="n">{pm(S[i].macro_auprc)}</td>
                  <td className="n">{num(S[i].ece?.mean, 4)}</td>
                  <td className="n">{S[i]["macro_f1_at_0.5"] != null ? num(S[i]["macro_f1_at_0.5"]) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid2">
        <Card title="Per-label F1 and support (the source of the macro average)">
          <Heatmap
            firstCol="Label" extra="support"
            rows={u.labels.map((l: string) => ({ key: l, label: l, extra: u.support[l] }))}
            cols={ids.map((i) => ({ key: i, label: S[i].name.replace(" + LR", "").replace("LLM ", "") }))}
            cell={(l, i) => {
              const x = S[i].per_label[l];
              const bestHere = Math.max(...ids.map((j) => S[j].per_label[l].f1));
              return { v: x.f1, text: fx(x.f1, 2), best: x.f1 === bestHere, title: `${S[i].name}: F1 ${fx(x.f1, 3)} (CI ${fx(x.f1_ci[0], 2)}–${fx(x.f1_ci[1], 2)}), P ${fx(x.precision, 2)}, R ${fx(x.recall, 2)}, n=${x.support}` };
            }}
          />
          <p className="small muted">Supports of 7–38 make per-label numbers high-variance; hover a cell for its bootstrap CI. Per-label claims are Holm–Bonferroni corrected below.</p>
          {Object.keys(u.per_label_legalbert_vs_tfidf).length > 0 && (
            <>
              <h4 style={{ margin: "12px 0 4px", fontSize: 13 }}>Legal-BERT vs TF-IDF per label (paired, Holm-corrected)</h4>
              <table className="t">
                <thead><tr><th>Label</th><th className="n">ΔF1</th><th className="n">95% CI</th><th className="n">p (adj.)</th></tr></thead>
                <tbody>{Object.entries(u.per_label_legalbert_vs_tfidf).map(([l, p]: any) => (
                  <tr key={l}><td>{l}</td><td className="n">{p.diff >= 0 ? "+" : ""}{fx(p.diff, 3)}</td><td className="n muted">[{fx(p.ci[0], 2)}, {fx(p.ci[1], 2)}]</td><td className="n">{fx(p.p_adj, 3)} {p.reject ? <Chip tone="good">sig.</Chip> : null}</td></tr>
                ))}</tbody>
              </table>
            </>
          )}
        </Card>
        <Card title="Calibration (reliability) & threshold tuning">
          <div className="row wrap" style={{ marginBottom: 6 }}>
            <span className="small muted">System</span>
            <Segmented ariaLabel="system" size="sm" value={rs} onChange={setRelSys} options={ids.map((i) => ({ value: i, label: S[i].name.replace(" + LR", "") }))} />
          </div>
          <div className="row" style={{ alignItems: "flex-start", gap: 20, flexWrap: "wrap" }}>
            <Reliability bins={S[rs].reliability.bins} color={sysColor(rs)} />
            <div className="small">
              <b>ECE {num(S[rs].reliability.ece, 4)}</b> (15 equal-width bins, pooled over labels). Probabilities are Platt-calibrated on dev, so the confidence shown in the app means what it says. The LLM's verbalised confidence is
              <i> not</i> a probability in this sense.
            </div>
          </div>
          <h4 style={{ margin: "14px 0 6px", fontSize: 13 }}>Per-label thresholds: tuned on dev vs fixed 0.5 (macro-F1)</h4>
          <table className="t">
            <thead><tr><th>System</th><th className="n">tuned</th><th className="n">0.5</th><th className="n">gap</th></tr></thead>
            <tbody>{Object.entries(u.tuning_ablation).map(([i, t]: any) => (
              <tr key={i}><td>{S[i].name}</td><td className="n">{fx(t.tuned, 3)}</td><td className="n">{fx(t["at_0.5"], 3)}</td><td className="n best">{(t.tuned - t["at_0.5"] >= 0 ? "+" : "") + fx(t.tuned - t["at_0.5"], 3)}</td></tr>
            ))}</tbody>
          </table>
          <p className="small muted">The gap is how much of the headline is thresholding rather than modelling. Papers that omit it are not comparable.</p>
        </Card>
      </div>

      <div className="grid2">
        {u.sweep && (
          <Card title="Hyper-parameter sweep — Legal-BERT, seed 42 (selected on dev, never on test)">
            <table className="t">
              <thead><tr><th>Loss</th><th className="n">lr</th><th className="n">dev macro-F1</th><th className="n">best epoch</th><th className="n">test macro-F1</th></tr></thead>
              <tbody>{u.sweep.rows.map((r: any, k: number) => {
                const sel = r.loss === u.sweep.selected.loss && r.lr === u.sweep.selected.lr;
                return <tr key={k}><td>{r.loss === "focal" ? "focal (γ=2)" : "BCE + pos_weight"}</td><td className="n">{r.lr}</td><td className={`n ${sel ? "best" : ""}`}>{fx(r.best_dev_macro_f1, 4)}</td><td className="n">{r.best_epoch}</td><td className="n muted">{fx(r.test_macro_f1, 4)}</td></tr>;
              })}</tbody>
            </table>
            <p className="small muted">Both losses were tried and both are reported; the selected configuration (bold) is the best on dev.</p>
          </Card>
        )}
        <Card title="Paired comparisons (same resampled test documents)">
          <div style={{ overflowX: "auto" }}>
            <table className="t">
              <thead><tr><th>A vs B</th><th>metric</th><th className="n">Δ (A−B)</th><th className="n">95% CI</th><th className="n">A wins</th><th className="n">p</th></tr></thead>
              <tbody>{u.paired.filter((p: any) => p.metric === "macro_f1").map((p: any, k: number) => (
                <tr key={k}><td>{S[p.a].name} vs {S[p.b].name}</td><td>macro-F1</td><td className="n">{p.diff >= 0 ? "+" : ""}{fx(p.diff, 3)}</td><td className="n muted">[{fx(p.ci[0], 3)}, {fx(p.ci[1], 3)}]</td><td className="n">{pct(p.p_a_wins)}</td><td className="n">{fx(p.p_value, 3)}</td></tr>
              ))}</tbody>
            </table>
          </div>
          {lbVsBert && <p className="small" style={{ marginTop: 8 }}><b>Does legal pre-training pay?</b> Legal-BERT − BERT-base macro-F1 = {sign(lbVsBert, "legalbert") >= 0 ? "+" : ""}{fx(sign(lbVsBert, "legalbert"), 3)} {ci({ ci: lbVsBert.ci })} — on LexGLUE tasks the gap is usually small, which is itself informative.</p>}
        </Card>
      </div>
    </>
  );
}

/* ───────────────────────────────────── CUAD ───────────────────────────────────── */
function Cuad({ c }: { c: any }) {
  const [view, setView] = useState<"risk" | "all">("risk");
  if (!c) return <Card title="CUAD — clause extraction" id="res-cuad"><NotRun title="No CUAD results" cmd="python -m src.experiments.tfidf_cuad" /></Card>;
  const qa = c.qa?.slice().sort((a: any, b: any) => b.dev_macro_aupr - a.dev_macro_aupr)[0];
  const rk = c.ceiling?.rule_50?.risk_12_categories;
  const al = c.ceiling?.rule_50?.all_33_categories;
  const riskSet = qa ? new Set(qa.per_category.map((r: any) => r.category)) : null;
  return (
    <Card id="res-cuad" title="CUAD — segmentation, unit baseline and extractive QA" aside={<span>official 408/102 contracts · dev = 60 train contracts</span>}>
      <div className="grid3" style={{ marginBottom: 14 }}>
        <Tile big={al ? fx(al.oracle_iou, 3) : "–"} cap="Segmentation ceiling (oracle IoU)" sub={al ? `recovery ${pct(al.recovery, 1)} of ${al.n_gold.toLocaleString()} gold spans · no unit-level system can exceed this` : ""} />
        <Tile big={c.tfidf ? fx(c.tfidf.unit_macro_auprc, 3) : "–"} cap="TF-IDF unit-level macro AUPRC (33 categories)" sub={c.tfidf ? `95% CI ${c.tfidf.unit_macro_auprc_ci.map((x: number) => fx(x, 2)).join("–")} (resampling contracts)` : ""} />
        <Tile big={qa ? fx(qa.test_macro_aupr, 3) : "–"} cap="Legal-BERT QA span-level macro AUPR (12 categories)" sub={qa ? `P@80%R ${fx(qa.test_macro_p_at_80r, 3)} · ${qa.arch}, 1:${qa.neg_ratio} negatives` : "extractive QA not trained yet"} />
      </div>
      {rk && al && <p className="small muted">Under the 50% alignment rule recovery on the 12 risk categories is {pct(rk.recovery, 1)} and oracle IoU {fx(rk.oracle_iou, 3)}; the loosened 30% rule gives {fx(c.ceiling.rule_30.all_33_categories.oracle_iou, 3)}. {c.published.note}</p>}
      {c.qa && c.qa.length > 0 && (
        <>
          <h4 style={{ margin: "12px 0 6px" }}>Extractive QA runs (dev-selected)</h4>
          <table className="t">
            <thead><tr><th>run</th><th className="n">neg. ratio</th><th className="n">dev AUPR</th><th className="n">test AUPR</th><th className="n">test P@80%R</th><th className="n">best F1</th></tr></thead>
            <tbody>{c.qa.map((q: any) => <tr key={q.run_id}><td>{q.arch} <span className="muted small">{q.run_id}</span></td><td className="n">{q.neg_ratio ?? "all"}</td><td className="n">{fx(q.dev_macro_aupr, 3)}</td><td className="n best">{fx(q.test_macro_aupr, 3)}</td><td className="n">{fx(q.test_macro_p_at_80r, 3)}</td><td className="n">{fx(q.test_macro_best_f1, 3)}</td></tr>)}</tbody>
          </table>
        </>
      )}
      {qa?.curves && Object.keys(qa.curves).length > 0 && (
        <>
          <h4 style={{ margin: "14px 0 6px" }}>Precision / recall (QA, test) — the null threshold is the lever, so we show the curve, not one point</h4>
          <Lines height={250} yDomain={[0, 1]} xDomain={[0, 1]} xLabel="recall" yLabel="precision" xTicks={[0, 0.2, 0.4, 0.6, 0.8, 1]}
            series={Object.entries(qa.curves).slice(0, 12).map(([cat, cv]: any, k) => ({ name: cat, color: `hsl(${(k * 47) % 360} 62% 48%)`, pts: cv.recall.map((r: number, j: number) => [r, cv.precision[j]] as [number, number]) })) as Series[]} />
        </>
      )}
      <div className="row" style={{ margin: "16px 0 6px" }}>
        <h4>Per category</h4>
        <div className="right"><Segmented ariaLabel="categories" size="sm" value={view} onChange={setView} options={[{ value: "risk", label: "12 risk-relevant" }, { value: "all", label: "all 33 (TF-IDF)" }]} /></div>
      </div>
      <div style={{ overflowX: "auto", maxHeight: 420 }}>
        <table className="t">
          <thead><tr><th>Category</th><th className="n">TF-IDF unit AUPRC</th><th className="n">TF-IDF unit F1</th><th className="n">support (units)</th>{qa && <><th className="n">QA AUPR</th><th className="n">QA P@80%R</th><th className="n">gold spans</th></>}</tr></thead>
          <tbody>
            {c.tfidf?.per_category.filter((r: any) => view === "all" || (riskSet ? riskSet.has(r.category) : true)).sort((a: any, b: any) => b.support_units - a.support_units).map((r: any) => {
              const q = qa?.per_category.find((x: any) => x.category === r.category);
              return <tr key={r.category}><td>{r.category}</td><td className="n">{fx(r.auprc, 3)}</td><td className="n">{fx(r.f1, 3)}</td><td className="n muted">{r.support_units}</td>{qa && <><td className="n best">{q ? fx(q.aupr, 3) : "–"}</td><td className="n">{q ? fx(q.p_at_80r, 3) : "–"}</td><td className="n muted">{q?.n_gold ?? "–"}</td></>}</tr>;
            })}
          </tbody>
        </table>
      </div>
      <p className="small muted" style={{ marginTop: 8 }}>
        Unit-level AUPRC and span-level AUPR are different formulations (units vs free spans at word-Jaccard ≥ 0.5) and are shown side by side, not ranked against each other.
        We re-implement span-level AUPR; it is not byte-comparable with the published {pct(c.published.roberta_base_aupr)}.
      </p>
    </Card>
  );
}

/* ───────────────────────────────────── cross-dataset transfer ───────────────────────────────────── */
function Transfer({ t }: { t: any }) {
  if (!t) return null;
  const dirs: [string, string][] = [["cuad_to_utos", "train on CUAD → test on consumer ToS"], ["utos_to_cuad", "train on consumer ToS → test on CUAD"]];
  return (
    <Card id="res-transfer" title="Cross-dataset transfer — how narrow are these models?" aside={<span>zero-shot · TF-IDF · unit-level AUPRC</span>}>
      <table className="t">
        <thead><tr><th>Clause type</th><th>Direction</th><th className="n">transfer AUPRC</th><th className="n">in-domain AUPRC</th><th className="n">kept</th><th className="n">lift over random</th></tr></thead>
        <tbody>
          {t.pairs.flatMap((p: any) => dirs.map(([k, label]) => {
            const x = p[k];
            return (
              <tr key={p.unfair_label + k}>
                <td>{p.unfair_label} <span className="muted small">↔ {p.cuad_categories.join(" + ")}</span></td>
                <td className="small">{label}</td>
                <td className="n best">{fx(x.transfer_auprc, 3)}</td>
                <td className="n">{fx(x.in_domain_auprc, 3)}</td>
                <td className="n">{pct(x.transfer_auprc / x.in_domain_auprc)}</td>
                <td className="n">{fx(x.lift_transfer, 0)}× <span className="muted small">(in-domain {fx(x.lift_in_domain, 0)}×)</span></td>
              </tr>
            );
          }))}
        </tbody>
      </table>
      <p className="small muted" style={{ marginTop: 8 }}>
        B2B contract language and consumer terms differ, yet liability language transfers well (shared “in no event shall … be liable” boilerplate) while termination transfers worse. A large drop would have been the clean “narrow models” result; here the honest reading is
        “partly narrow, and uneven by clause type”. {t.note}
      </p>
    </Card>
  );
}

/* ───────────────────────────────────── Indian sample ───────────────────────────────────── */
const KIND_NAME: Record<string, string> = { "consumer-tos": "Consumer ToS", "government-contract": "Government contracts", "other-contract": "Other contracts" };
function IndianSample({ x }: { x: any }) {
  if (!x) {
    return (
      <Card id="res-india" title="Indian sample — do US/EU-trained models transfer?">
        <div className="empty">
          <div className="empty-title">Not annotated yet</div>
          This needs about a dozen Indian documents labelled on the <b>Indian sample</b> page, then <code>python -m src.experiments.fresh_eval</code> and <code>python -m src.experiments.aggregate</code>.
          Until then there is no measured claim about Indian text; the Indian-law lens and rule cues in the analyser are pointers, not model results.
        </div>
      </Card>
    );
  }
  const rows = Object.entries(x.systems ?? {}) as [string, any][];
  const kinds = Object.entries(x.by_kind ?? {}) as [string, any][];
  return (
    <Card id="res-india" title="Indian sample — do US/EU-trained models transfer?" aside={<span>{x.n_docs} documents · {x.n_units} labelled units</span>}>
      <table className="t">
        <thead><tr><th>System</th><th className="n">macro-F1, public test</th><th className="n">macro-F1, Indian sample</th><th className="n">change</th></tr></thead>
        <tbody>
          {rows.map(([k, v]) => {
            const pub = v.public?.macro_f1;
            const ind = v.fresh?.macro_f1;
            const d = pub != null && ind != null ? ind - pub : null;
            return (
              <tr key={k}>
                <td>{k}</td>
                <td className="n">{fx(pub)}</td>
                <td className="n best">{fx(ind)} <span className="muted small">{ci({ ci: v.fresh?.macro_f1_ci })}</span></td>
                <td className="n">{d === null ? "–" : `${d > 0 ? "+" : ""}${d.toFixed(3)}`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {kinds.length > 0 && (
        <>
          <h4 style={{ margin: "14px 0 6px" }}>By kind of document</h4>
          <table className="t">
            <thead><tr><th>Kind</th><th>System</th><th className="n">documents</th><th className="n">macro-F1</th></tr></thead>
            <tbody>
              {kinds.flatMap(([k, per]) => Object.entries(per as Record<string, any>).map(([sys, m]) => (
                <tr key={k + sys}><td>{KIND_NAME[k] ?? k}</td><td>{sys}</td><td className="n">{m.n_docs}</td><td className="n">{fx(m.macro_f1)} <span className="muted small">{ci({ ci: m.macro_f1_ci })}</span></td></tr>
              )))}
            </tbody>
          </table>
        </>
      )}
      <p className="small muted" style={{ marginTop: 8 }}>
        The Indian documents were labelled by hand with the same eight categories and held out entirely. With so few documents and rare clause types the intervals are wide: a drop smaller than the interval is not evidence of anything. Per-kind rows are descriptive only.
        Government contracts sit outside the training distribution of the Unfair-ToS models, so a lower score there is partly “wrong label set”, not only “wrong country”.
      </p>
    </Card>
  );
}

/* ───────────────────────────────────── faithfulness ───────────────────────────────────── */
function Faithfulness({ f }: { f: any }) {
  const [subset, setSubset] = useState<"true_positives" | "all_flagged">("true_positives");
  if (!f) return <Card id="res-faith" title="Evidence faithfulness (automatic)"><NotRun title="No faithfulness results" cmd="python -m src.experiments.faith_utos" /></Card>;
  const names = Object.keys(f.systems);
  const col: Record<string, string> = { tfidf: sysColor("tfidf"), "legalbert-ig": sysColor("legalbert-ig"), "legalbert-rollout": sysColor("legalbert-rollout") };
  const label: Record<string, string> = { tfidf: "TF-IDF (exact attribution)", "legalbert-ig": "Legal-BERT · Integrated Gradients", "legalbert-rollout": "Legal-BERT · attention rollout" };
  const mk = (key: "comp" | "suff"): Series[] => [
    ...names.map((n) => ({ name: label[n] ?? n, color: col[n] ?? "var(--accent)", pts: BUDGETS.filter((k) => f.systems[n][subset].budgets[k]).map((k) => [Number(k), f.systems[n][subset].budgets[k][key], ...f.systems[n][subset].budgets[k][`${key}_ci`]] as [number, number, number, number]) })),
    { name: "random rationale of the same length", color: "var(--c-random)", dash: "5 4", pts: BUDGETS.map((k) => [Number(k), names.reduce((a, n) => a + (f.systems[n][subset].budgets[k]?.[`${key}_rand`] ?? 0), 0) / names.length] as [number, number]) },
  ];
  return (
    <Card id="res-faith" title="Evidence faithfulness — did the highlighted span drive the prediction?" aside={<Segmented ariaLabel="subset" size="sm" value={subset} onChange={setSubset} options={[{ value: "true_positives", label: "true positives" }, { value: "all_flagged", label: "all flagged" }]} />}>
      <p className="small muted">
        ERASER comprehensiveness (<i>p(ŷ|x) − p(ŷ|x∖r)</i>, higher is better) and sufficiency (<i>p(ŷ|x) − p(ŷ|r)</i>, lower is better) at <b>matched rationale lengths</b> — every system is forced to k% of the sentence's words, so longer rationales cannot win mechanically. Bands are 95% bootstrap CIs.
        {" "}{f.caveat}
      </p>
      <div className="grid2">
        <div><h4 style={{ fontSize: 13, margin: "4px 0" }}>Comprehensiveness ↑</h4><Lines series={mk("comp")} xLabel="rationale budget (% of words)" xTicks={[10, 20, 30, 50]} yDomain={[0, 1]} /></div>
        <div><h4 style={{ fontSize: 13, margin: "4px 0" }}>Sufficiency ↓</h4><Lines series={mk("suff")} xLabel="rationale budget (% of words)" xTicks={[10, 20, 30, 50]} yDomain={[0, 1]} /></div>
      </div>
      <table className="t" style={{ marginTop: 12 }}>
        <thead><tr><th>Rationale method</th><th className="n">n</th><th className="n">AOPC comp ↑</th><th className="n">(random)</th><th className="n">AOPC suff ↓</th><th className="n">(random)</th><th className="n">default evidence length</th></tr></thead>
        <tbody>{names.map((n) => {
          const a = f.systems[n][subset];
          return <tr key={n}><td><span className="fam-dot" style={{ background: col[n] }} /> {label[n] ?? n}</td><td className="n">{a.n_preds}</td><td className="n best">{fx(a.aopc_comp, 3)}</td><td className="n muted">{fx(a.aopc_comp_rand, 3)}</td><td className="n best">{fx(a.aopc_suff, 3)}</td><td className="n muted">{fx(a.aopc_suff_rand, 3)}</td><td className="n">{fx(f.systems[n].evidence_length.words_mean, 1)} words ({pct(f.systems[n].evidence_length.frac_of_unit_mean)} of unit)</td></tr>;
        })}</tbody>
      </table>
      <p className="small muted" style={{ marginTop: 8 }}>
        TF-IDF attribution is <i>exactly</i> the model (coef × x), so it is the reference point; gradient-based Legal-BERT attributions only approximate the model. Faithfulness is not plausibility: whether a span is the one a lawyer would cite is measured against CUAD gold on the CUAD side.
      </p>
    </Card>
  );
}

/* ───────────────────────────────────── grounding & explanations ───────────────────────────────────── */
function Grounding({ f, llm }: { f: any; llm: any }) {
  const rows: { label: string; parts: { name: string; value: number; color: string }[] }[] = [];
  const C = { exact: "var(--good)", normalised: "var(--info)", fuzzy: "var(--warn)", failed: "var(--bad)" };
  const mkParts = (g: any) => [{ name: "exact", value: g.exact, color: C.exact }, { name: "normalised", value: g.normalised, color: C.normalised }, { name: "fuzzy", value: g.fuzzy, color: C.fuzzy }, { name: "failed", value: g.failed, color: C.failed }];
  if (f) { rows.push({ label: "TF-IDF", parts: mkParts({ exact: 1, normalised: 0, fuzzy: 0, failed: 0 }) }); rows.push({ label: "Legal-BERT", parts: mkParts({ exact: 1, normalised: 0, fuzzy: 0, failed: 0 }) }); }
  const llmRun0 = llm?.rows?.filter((r: any) => r.run_idx === 0) ?? [];
  const llmFull = llmRun0.some((r: any) => r.n >= 1607) ? llmRun0.filter((r: any) => r.n >= 1607) : llmRun0;
  for (const r of llmFull) rows.push({ label: `LLM ${r.condition}${r.n < 1607 ? ` (n=${r.n})` : ""}`, parts: mkParts(r.ledger.grounding) });
  const ex = f?.systems?.tfidf?.explanations_span_mode;
  const exU = f?.systems?.tfidf?.explanations_unit_mode;
  const keys: [string, string][] = [["numeral", "invented numbers"], ["entity", "invented names/places"], ["negation", "polarity flips"], ["banned", "legal-advice language"], ["length", "over 60 words"], ["reading_level", "grade > 10"]];
  return (
    <Card id="res-ground" title="Groundedness and explanation pre-screens">
      <p className="small muted">
        <b>Groundedness ≠ faithfulness.</b> Groundedness asks only “does the cited span exist in the source?” and is checked exactly. Only the LLM can fail it — encoder evidence is built from character offsets, so tier 1 holds by construction. That asymmetry is a property of the architectures, not a flaw in the experiment.
      </p>
      {rows.length ? <StackedBars rows={rows} legend={[{ name: "exact", color: C.exact }, { name: "normalised (spaces/case/quotes)", color: C.normalised }, { name: "fuzzy repair", color: C.fuzzy }, { name: "not found", color: C.failed }]} /> : <NotRun title="No grounding data" cmd="python -m src.experiments.faith_utos" />}
      {ex && (
        <>
          <h4 style={{ margin: "16px 0 6px" }}>Automatic pre-screens on template explanations (TF-IDF flagged predictions, n = {ex.n})</h4>
          <table className="t">
            <thead><tr><th>Check (violation rate)</th><th className="n">generator sees only the span</th>{exU && <th className="n">generator sees the whole sentence</th>}</tr></thead>
            <tbody>
              {keys.map(([k, l]) => <tr key={k}><td>{l}</td><td className="n">{pct(ex.violation_rate[k], 1)}</td>{exU && <td className="n">{pct(exU.violation_rate[k], 1)}</td>}</tr>)}
              <tr><td>hedged (span lacks the facts for a specific claim)</td><td className="n">{pct(ex.hedged_rate, 1)}</td>{exU && <td className="n">{pct(exU.hedged_rate, 1)}</td>}</tr>
              {exU?.unsupported_by_displayed_span && <tr><td>claims not supported by the <i>displayed</i> span (numbers / names / polarity)</td><td className="n muted">—</td><td className="n">{pct(exU.unsupported_by_displayed_span.numeral, 1)} / {pct(exU.unsupported_by_displayed_span.entity, 1)} / {pct(exU.unsupported_by_displayed_span.negation, 1)}</td></tr>}
              <tr><td>mean Flesch–Kincaid grade</td><td className="n">{fx(ex.grade_mean, 1)}</td>{exU && <td className="n">{fx(exU.grade_mean, 1)}</td>}</tr>
            </tbody>
          </table>
          <p className="small muted">The context ablation: giving the generator the whole sentence makes explanations more specific but lets claims escape the highlighted span — exactly the trade-off between usefulness and groundedness. The numeral and entity checks catch a surprising share of real errors for almost no cost, but they only <i>bound</i> unfaithfulness from below.</p>
        </>
      )}
    </Card>
  );
}

/* ───────────────────────────────────── LLM ───────────────────────────────────── */
function Llm({ l }: { l: any }) {
  if (!l) return <Card id="res-llm" title="Prompted LLM (System C)"><NotRun title="No LLM runs" cmd="python -m src.experiments.llm_utos --all" /></Card>;
  const run0 = l.rows.filter((r: any) => r.run_idx === 0);
  const full = run0.some((r: any) => r.n >= 1607) ? run0.filter((r: any) => r.n >= 1607) : run0;
  const subset = full.length > 0 && full[0].n < 1607;
  const ref = full.find((r: any) => r.same_subset);
  const model = l.rows[0].model;
  return (
    <Card id="res-llm" title="Prompted LLM (System C)" aside={<Chip tone="warn">{l.rows[0].backend} · {model}</Chip>}>
      <Banner tone="warn">
        These numbers are for <b>{model}</b> ({l.rows[0].backend === "local" ? "a small open-weights model run locally because no API key was available" : "a hosted model"}); they say nothing about larger models. Both public sets are almost certainly in pre-training data — read every public-split number next to the Indian-sample result.
      </Banner>
      <div style={{ overflowX: "auto", marginTop: 10 }}>
        <table className="t">
          <thead><tr><th>Condition</th>{subset && <th className="n">n</th>}<th className="n">macro-F1</th><th className="n">micro-F1 (+empty)</th><th className="n">quote exact</th><th className="n">repaired</th><th className="n">not found</th><th className="n">parse fail</th><th className="n">tokens in/out per unit</th><th className="n">s / 1k units</th></tr></thead>
          <tbody>{full.map((r: any) => {
            const g = r.ledger.grounding;
            return <tr key={r.run_id}><td><b>{r.condition === "C1" ? "C1 zero-shot" : r.condition === "C2" ? "C2 + 8 retrieved examples" : "C3 + verification pass"}</b></td>{subset && <td className="n">{r.n}</td>}<td className="n">{fx(r.macro_f1, 3)} <span className="muted small">[{r.macro_f1_ci.map((x: number) => fx(x, 2)).join(", ")}]</span></td><td className="n">{fx(r.micro_f1_empty, 3)}</td><td className="n">{pct(g.exact, 1)}</td><td className="n">{pct(g.normalised + g.fuzzy, 1)}</td><td className="n">{pct(g.failed, 1)}</td><td className="n">{pct(r.parse_failure_rate, 1)}</td><td className="n">{fx(r.ledger.tokens_per_unit.in, 0)} / {fx(r.ledger.tokens_per_unit.out, 0)}</td><td className="n">{fx(r.ledger.seconds_per_1k_units, 0)}</td></tr>;
          })}</tbody>
        </table>
      </div>
      {subset && ref && (
        <p className="small" style={{ marginTop: 10 }}>
          <b>Same clauses, other systems.</b> These LLM runs score a seeded random subset of {ref.n} test clauses ({ref.n_positive_clauses} with at least one unfair label), so compare them only with the other systems on the <i>same</i> clauses:{" "}
          {Object.entries(ref.same_subset).map(([k, v]: any) => `${k === "tfidf" ? "TF-IDF" : "Legal-BERT"} macro-F1 ${fx(v.macro_f1, 3)}`).join(" · ")}. With so few positives per label the intervals are wide.
        </p>
      )}
      {Object.keys(l.run_variation).length > 0 && (
        <p className="small" style={{ marginTop: 10 }}>
          <b>Run-to-run variation</b> (same prompts, shuffled category order, subset): {Object.entries(l.run_variation).map(([c, v]: any) => `${c}: macro-F1 ${fx(v.macro_f1_mean, 3)} ± ${fx(v.macro_f1_std, 3)} over ${v.runs} runs`).join(" · ")}. Temperature 0 is not the same as deterministic.
        </p>
      )}
      <p className="small muted">The LLM's confidence is verbalised, so its AUPRC is a step function and ECE is not comparable to the encoders'. LLM cost is reported in tokens and wall-clock; dollar costs need prices in <code>configs/prices.yaml</code> and are never invented.</p>
      {l.fresh && <p className="small"><b>Indian-sample check:</b> see the Indian sample section above — public-split vs Indian-sample gap: {JSON.stringify(l.fresh.gap ?? l.fresh)}</p>}
    </Card>
  );
}

function Human({ h }: { h: any }) {
  return (
    <Card id="res-human" title="Manual faithfulness study">
      {h ? <pre className="small">{JSON.stringify(h, null, 1)}</pre> : (
        <div className="empty">
          <div className="empty-title">Not annotated yet</div>
          The 150-item blinded sample, codebook and annotation tool live on the <a href="#/study">Faithfulness study</a> page. This section fills in after adjudication — and is the part of the project that cannot be automated.
        </div>
      )}
    </Card>
  );
}

