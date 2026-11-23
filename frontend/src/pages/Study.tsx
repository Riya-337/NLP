import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { Banner, Card, Chip, Kbd, Segmented, Spinner, pct, useLocalState } from "../components/Common";
import { ForestBars } from "../components/Charts";
import { Markdown } from "../components/Markdown";

type Tab = "overview" | "codebook" | "annotate" | "agreement" | "adjudicate" | "results";
const FAITH = [
  { v: "faithful", label: "Faithful", key: "f", help: "every claim is supported by the span" },
  { v: "partial", label: "Partially supported", key: "p", help: "main claim supported, some detail is not" },
  { v: "unsupported", label: "Unsupported", key: "u", help: "a substantive claim is not derivable from the span" },
  { v: "contradictory", label: "Contradictory", key: "c", help: "a claim the span contradicts" },
];
const ERR = [
  { v: "invented_detail", label: "Invented detail" }, { v: "polarity_error", label: "Polarity error" }, { v: "over_generalisation", label: "Over-generalisation" },
  { v: "label_leakage", label: "Label leakage" }, { v: "clipped_or_padded_span", label: "Clipped / padded span" }, { v: "other", label: "Other" },
];
const USE = ["1 · unusable", "2 · hard to follow", "3 · generic", "4 · clear, one vague part", "5 · clear and concrete"];

export function Study() {
  const [tab, setTab] = useState<Tab>("overview");
  const [state, setState] = useState<any>(null);
  const [err, setErr] = useState("");
  const refresh = useCallback(() => api.get<any>("/study/state").then(setState).catch((e) => setErr(e.message)), []);
  useEffect(() => { refresh(); }, [refresh]);
  if (err) return <Banner tone="bad">{err}</Banner>;
  if (!state) return <Spinner label="Loading study…" />;
  return (
    <div>
      <div className="hero">
        <h1>Manual faithfulness study</h1>
        <p>
          Does the explanation <i>follow from</i> the highlighted span? Automatic metrics cannot answer that, so this is a small, blinded annotation study with a frozen codebook, a pilot gate and adjudication — the part of the project that makes the rest believable.
        </p>
      </div>
      <div className="tabs" role="tablist">
        {([["overview", "Protocol"], ["codebook", "Codebook"], ["annotate", "Annotate"], ["agreement", "Agreement"], ["adjudicate", "Adjudicate"], ["results", "Results (unblinds)"]] as [Tab, string][]).map(([id, l]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{l}</button>
        ))}
      </div>
      {tab === "overview" && <Overview state={state} refresh={refresh} go={setTab} />}
      {tab === "codebook" && <Codebook />}
      {tab === "annotate" && <Annotate state={state} refresh={refresh} />}
      {tab === "agreement" && <Agreement refresh={refresh} />}
      {tab === "adjudicate" && <Adjudicate />}
      {tab === "results" && <StudyResults />}
    </div>
  );
}

/* ─────────────────────────────────────────── overview ─────────────────────────────────────────── */
function Overview({ state, refresh, go }: { state: any; refresh: () => void; go: (t: Tab) => void }) {
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const act = async (path: string, label: string) => {
    setBusy(label); setMsg(null);
    try { const r = await api.post<any>(path, {}); setMsg({ tone: "good", text: `${label}: done.` }); refresh(); return r; }
    catch (e) { setMsg({ tone: "bad", text: (e as Error).message }); }
    finally { setBusy(""); }
  };
  const cb = state.codebook;
  const steps = [
    { done: cb.frozen && !cb.modified_since_freeze, title: "1 · Freeze the codebook", body: "Written before any result is seen, hashed, and tamper-evident.", action: !cb.frozen && <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => act("/study/freeze", "Freeze")}>Freeze codebook v1.0</button> },
    { done: state.built, title: "2 · Draw the blinded sample", body: "TF-IDF vs Legal-BERT, 25 each: 13 true positives, 8 false positives, 4 rare-label; fixed seed; plus 10 pilot items. About 40% come from your Indian sample once it is annotated.", action: cb.frozen && !state.built && <button className="btn btn-primary btn-sm" disabled={!!busy} onClick={() => act("/study/build", "Build sample")}>Build sample</button> },
    { done: state.gate?.passed, title: "3 · Pilot — both annotators, 10 items", body: `Krippendorff α on axis 3 must reach ${state.gate?.threshold ?? 0.6} (or be overridden with a recorded reason). With only 10 items α is noisy: treat a miss as a prompt to re-read the codebook together, not as a verdict.`, action: state.built && <button className="btn btn-sm" onClick={() => go("annotate")}>Annotate</button> },
    { done: false, title: "4 · Main round", body: "Both annotate a 20-item overlap; the other 30 are split between the two annotators. About 45 items each. No skipping; forced completion.", action: null },
    { done: false, title: "5 · Adjudicate", body: "Resolve disagreements by discussion; the rule is recorded per item. Agreement is reported before and after.", action: state.built && <button className="btn btn-sm" onClick={() => go("adjudicate")}>Open queue</button> },
    { done: false, title: "6 · Unblind and analyse", body: "Faithfulness rate per system with CIs, TP/FP/rare breakdown, error taxonomy, correlation with the automatic metrics.", action: state.built && <button className="btn btn-sm" onClick={() => go("results")}>Results</button> },
  ];
  return (
    <div className="grid2">
      <Card title="Protocol">
        <ol style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {steps.map((s, i) => (
            <li key={i} className="row" style={{ alignItems: "flex-start", padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
              <span style={{ width: 22, height: 22, borderRadius: 99, display: "grid", placeItems: "center", background: s.done ? "var(--good)" : "var(--surface-3)", color: s.done ? "#fff" : "var(--muted)", fontSize: 12, fontWeight: 800, flex: "none" }}>{s.done ? "✓" : i + 1}</span>
              <div className="grow"><b>{s.title.slice(4)}</b><div className="small muted">{s.body}</div></div>
              {s.action}
            </li>
          ))}
        </ol>
        {msg && <Banner tone={msg.tone}>{msg.text}</Banner>}
      </Card>
      <div className="col">
        <Card title="Status">
          <div className="col" style={{ gap: 6 }}>
            <div className="row"><b>Codebook</b> {cb.frozen ? <Chip tone={cb.modified_since_freeze ? "bad" : "good"}>{cb.modified_since_freeze ? "MODIFIED after freeze" : `frozen · v${cb.version}`}</Chip> : <Chip tone="warn">not frozen</Chip>}<span className="mono small muted">{cb.hash.slice(0, 16)}…</span></div>
            {cb.frozen && <div className="small muted">Frozen at {cb.frozen_at?.replace("T", " ")}. Any later edit changes the hash and is shown here.</div>}
            {state.built ? (
              <>
                <div className="row wrap"><b>Sample</b> <Chip tone="good">{state.plan.n_main} main + {state.plan.n_pilot} pilot</Chip> <span className="small muted">seed {state.plan.seed} · {state.plan.systems.join(", ")}</span>
                  {Object.entries(state.plan.n_by_data ?? {}).map(([k, v]: any) => <Chip key={k}>{k === "indian-sample" ? "Indian sample" : k === "unfair-tos" ? "Unfair-ToS test" : k}: {v}</Chip>)}</div>
                {Object.keys(state.plan.shortfalls).length > 0 && <Banner tone="warn">Shortfalls: {Object.entries(state.plan.shortfalls).map(([k, v]) => `${k} — ${v}`).join("; ")}</Banner>}
                {(["annotator1", "annotator2"] as const).map((a) => (
                  <div key={a}>
                    <div className="row small"><b>{a === "annotator1" ? "Annotator 1" : "Annotator 2"}</b><span className="muted">{state.progress[a].done}/{state.progress[a].total}</span></div>
                    <div className="progress"><i style={{ width: `${(100 * state.progress[a].done) / Math.max(state.progress[a].total, 1)}%` }} /></div>
                  </div>
                ))}
                <div className="row"><b>Pilot gate</b> {state.gate.passed ? <Chip tone="good">passed · α = {state.gate.alpha?.toFixed(2)}</Chip> : state.gate.override ? <Chip tone="warn">overridden</Chip> : <Chip tone="neutral">{state.gate.n}/{state.gate.needed} paired{state.gate.alpha != null ? ` · α = ${state.gate.alpha.toFixed(2)}` : ""}</Chip>}</div>
              </>
            ) : <div className="small muted">No sample yet. The sampler reads candidate predictions from <code>reports/runs/&lt;system&gt;/utos_flagged.jsonl</code>, produced on CPU by <code>python -m src.experiments.collect_utos_preds</code> (annotate the Indian sample first if you want Indian items in the study).</div>}
          </div>
        </Card>
        <Card title="Why this design">
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            <li><b>Blinded:</b> annotators never see which system wrote an explanation, its confidence, or the gold label; the key never leaves the server until you open Results.</li>
            <li><b>n = 25 per system</b> gives roughly a ±20-point interval on a proportion — enough to see a gap of 30+ points between two systems, not a small one. This is a college-scale study; the write-up should say so.</li>
            <li><b>Pilot gate:</b> a codebook two people can't apply consistently measures the codebook, not the systems.</li>
            <li><b>Expertise:</b> non-lawyers can judge <i>does the explanation follow from the span</i> (logic); they cannot judge <i>is this clause unfair</i>. We measure only the former.</li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

function Codebook() {
  const [cb, setCb] = useState<any>(null);
  useEffect(() => { api.get<any>("/study/codebook").then(setCb); }, []);
  if (!cb) return <Spinner />;
  return (
    <Card title="Codebook" aside={<span className="mono small">sha256 {cb.hash.slice(0, 24)}… {cb.frozen ? (cb.modified_since_freeze ? "· MODIFIED since freeze" : "· frozen") : "· not frozen"}</span>}>
      <Markdown src={cb.markdown} />
    </Card>
  );
}

/* ─────────────────────────────────────────── annotate ─────────────────────────────────────────── */
function Annotate({ state, refresh }: { state: any; refresh: () => void }) {
  const [who, setWho] = useLocalState<string>("crisk.annotator", "annotator1");
  const [cur, setCur] = useState<any>(null);
  const [hist, setHist] = useState<any[]>([]);
  const [form, setForm] = useState<any>({});
  const [step, setStep] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const claimRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setErr("");
    const n = await api.get<any>(`/study/next?annotator=${who}`);
    setCur(n);
    setForm({});
    setStep(0);
    setHist((await api.get<any>(`/study/history?annotator=${who}`)).items);
  }, [who]);
  useEffect(() => { if (state.built) load().catch((e) => setErr(e.message)); }, [state.built, load]);

  const open = async (id: string) => {
    const r = await api.get<any>(`/study/item/${id}?annotator=${who}`);
    setCur({ done: false, locked: false, item: r.item, phase: r.phase, progress: cur?.progress, editing: true });
    setForm(r.label ?? {});
    setStep(0);
  };

  const needsExplain = form.faithfulness && form.faithfulness !== "faithful";
  const complete = form.span_validity !== undefined && form.span_relevance !== undefined && form.faithfulness && form.usefulness && (!needsExplain || ((form.first_unsupported_claim ?? "").trim() && form.error_category));
  const submit = useCallback(async () => {
    if (!complete || !cur?.item) return;
    setBusy(true); setErr("");
    try {
      const n = await api.post<any>("/study/label", { annotator: who, item_id: cur.item.id, span_validity: form.span_validity, span_relevance: form.span_relevance, faithfulness: form.faithfulness, usefulness: form.usefulness, first_unsupported_claim: needsExplain ? form.first_unsupported_claim : "", error_category: needsExplain ? form.error_category : null });
      if (cur.editing) await load(); else { setCur(n); setForm({}); setStep(0); setHist((await api.get<any>(`/study/history?annotator=${who}`)).items); }
      refresh();
    } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }, [complete, cur, form, who, needsExplain, load, refresh]);

  // keyboard: keys act on the current axis, then advance
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!cur?.item || (e.target instanceof Element && e.target.closest("input, textarea, select")) || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      const set = (patch: any, next?: number) => { setForm((f: any) => ({ ...f, ...patch })); if (next !== undefined) setStep(next); };
      if (k === "enter") { e.preventDefault(); submit(); return; }
      if (step === 0 && (k === "y" || k === "n")) set({ span_validity: k === "y" }, 1);
      else if (step === 1 && ["0", "1", "2"].includes(k)) set({ span_relevance: Number(k) }, 2);
      else if (step === 2) { const f = FAITH.find((x) => x.key === k); if (f) { set({ faithfulness: f.v }, f.v === "faithful" ? 4 : 3); if (f.v !== "faithful") setTimeout(() => claimRef.current?.focus(), 30); } }
      else if (step === 3 && /^[1-6]$/.test(k)) set({ error_category: ERR[Number(k) - 1].v }, 4);
      else if (step === 4 && /^[1-5]$/.test(k)) set({ usefulness: Number(k) });
      else if (k === "arrowleft") setStep((s) => Math.max(0, s - 1));
      else if (k === "arrowright") setStep((s) => Math.min(4, s + 1));
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [cur, step, submit]);

  if (!state.built) return <Banner tone="info">Draw the sample first (Protocol tab).</Banner>;
  return (
    <div>
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <span className="small muted">You are</span>
        <Segmented ariaLabel="annotator" size="sm" value={who} onChange={setWho} options={[{ value: "annotator1", label: "Annotator 1" }, { value: "annotator2", label: "Annotator 2" }]} />
        {cur?.progress && <div className="grow" style={{ minWidth: 200 }}>
          <div className="small muted">{cur.progress.done}/{cur.progress.total} · pilot {cur.progress.by_phase.pilot.done}/{cur.progress.by_phase.pilot.total} · overlap {cur.progress.by_phase.overlap.done}/{cur.progress.by_phase.overlap.total} · solo {cur.progress.by_phase.solo.done}/{cur.progress.by_phase.solo.total}</div>
          <div className="progress"><i style={{ width: `${(100 * cur.progress.done) / Math.max(cur.progress.total, 1)}%` }} /></div>
        </div>}
      </div>
      {err && <Banner tone="bad">{err}</Banner>}
      {!cur && !err && <Spinner />}
      {cur?.locked && <Banner tone="warn">Main round is locked until the pilot passes (α ≥ {cur.gate?.threshold}). Pilot pairs: {cur.gate?.n}/{cur.gate?.needed}{cur.gate?.alpha != null ? `, α = ${cur.gate.alpha.toFixed(2)}` : ""}. Finish the pilot in both annotator roles, check the Agreement tab, then continue — or override there with a recorded reason.</Banner>}
      {cur?.done && <Banner tone="good">All assigned items are labelled. Check the Agreement tab, then adjudicate disagreements.</Banner>}
      {cur?.item && (
        <div className="annot">
          <div className="col">
            <div className="row"><Chip tone="info">{cur.phase === "pilot" ? "Pilot item" : cur.phase === "overlap" ? "Overlap item" : "Solo item"}</Chip>{cur.editing && <Chip tone="warn">editing a saved label</Chip>}<span className="muted small">item {cur.item.id}</span></div>
            <Item item={cur.item} />
            <div className="small muted">Judge <b>only against the highlighted span</b>. The surrounding text is there so you can see whether the span was clipped or padded.</div>
            {hist.length > 0 && (
              <div className="small"><span className="muted">Go back:</span> {hist.slice(-12).map((h) => <button key={h.id} className="chip is-click" style={{ marginRight: 4 }} onClick={() => open(h.id)}>{h.id.slice(0, 4)}·{h.faithfulness[0]}</button>)}</div>
            )}
          </div>
          <div>
            <Axis n={0} step={step} setStep={setStep} title="1 · Is the highlight verbatim?" hint={<><Kbd>y</Kbd> <Kbd>n</Kbd></>}>
              <div className="opts">{[[true, "Yes"], [false, "No"]].map(([v, l]) => <button key={String(l)} className={`opt${form.span_validity === v ? " on" : ""}`} onClick={() => { setForm({ ...form, span_validity: v }); setStep(1); }}>{l as string}</button>)}</div>
            </Axis>
            <Axis n={1} step={step} setStep={setStep} title="2 · Span relevance" hint={<><Kbd>0</Kbd> <Kbd>1</Kbd> <Kbd>2</Kbd></>}>
              <div className="opts">{[[2, "2 · operative language, nothing extra"], [1, "1 · padded or clipped"], [0, "0 · not the operative language"]].map(([v, l]) => <button key={v as number} className={`opt${form.span_relevance === v ? " on" : ""}`} onClick={() => { setForm({ ...form, span_relevance: v }); setStep(2); }}>{l as string}</button>)}</div>
            </Axis>
            <Axis n={2} step={step} setStep={setStep} title="3 · Does every claim follow from the span?" hint={<><Kbd>f</Kbd> <Kbd>p</Kbd> <Kbd>u</Kbd> <Kbd>c</Kbd></>}>
              <div className="col" style={{ gap: 6 }}>{FAITH.map((f) => <button key={f.v} className={`opt${form.faithfulness === f.v ? " on" : ""}`} style={{ textAlign: "left" }} onClick={() => { setForm({ ...form, faithfulness: f.v }); setStep(f.v === "faithful" ? 4 : 3); }}><b>{f.label}</b> <span style={{ opacity: 0.75, fontWeight: 500 }}>— {f.help}</span></button>)}</div>
            </Axis>
            {needsExplain && (
              <Axis n={3} step={step} setStep={setStep} title="Quote the first unsupported claim + category" hint={<><Kbd>1</Kbd>–<Kbd>6</Kbd></>}>
                <input ref={claimRef} type="text" placeholder="Copy the first claim in the explanation the span does not support" value={form.first_unsupported_claim ?? ""} onChange={(e) => setForm({ ...form, first_unsupported_claim: e.target.value })} onKeyDown={(e) => { if (e.key === "Tab" || e.key === "Enter") { (e.target as HTMLElement).blur(); setStep(3); e.preventDefault(); } }} />
                <div className="opts" style={{ marginTop: 8 }}>{ERR.map((x, i) => <button key={x.v} className={`opt${form.error_category === x.v ? " on" : ""}`} onClick={() => { setForm({ ...form, error_category: x.v }); setStep(4); }}>{i + 1} · {x.label}</button>)}</div>
              </Axis>
            )}
            <Axis n={4} step={step} setStep={setStep} title="4 · Usefulness to a non-lawyer (judge apart from correctness)" hint={<><Kbd>1</Kbd>–<Kbd>5</Kbd></>}>
              <div className="col" style={{ gap: 6 }}>{USE.map((l, i) => <button key={i} className={`opt${form.usefulness === i + 1 ? " on" : ""}`} style={{ textAlign: "left" }} onClick={() => setForm({ ...form, usefulness: i + 1 })}>{l}</button>)}</div>
            </Axis>
            <div className="row" style={{ marginTop: 10 }}>
              <button className="btn btn-primary" disabled={!complete || busy} onClick={submit}>{busy ? <Spinner /> : cur.editing ? "Save changes" : "Save & next"} <Kbd>Enter</Kbd></button>
              {!complete && <span className="small muted">Complete every axis — there is no skip.</span>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Axis({ n, step, setStep, title, hint, children }: { n: number; step: number; setStep: (n: number) => void; title: string; hint: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="axis-card" style={step === n ? { borderColor: "var(--accent)", boxShadow: "0 0 0 2px var(--accent-soft)" } : undefined} onClick={() => setStep(n)}>
      <h4>{title} <span className="right muted small">{hint}</span></h4>
      {children}
    </div>
  );
}

function Item({ item }: { item: any }) {
  const parts = useMemo(() => {
    const ev: [number, number][] = [...item.evidence].sort((a: any, b: any) => a[0] - b[0]);
    const out: { t: string; mark: boolean }[] = [];
    let p = 0;
    for (const [s, e] of ev) { if (s > p) out.push({ t: item.context.slice(p, s), mark: false }); out.push({ t: item.context.slice(s, e), mark: true }); p = Math.max(p, e); }
    out.push({ t: item.context.slice(p), mark: false });
    return out;
  }, [item]);
  return (
    <>
      <div className="row"><Chip tone="info">predicted type</Chip><b>{item.label}</b></div>
      <div className="annot-ctx" aria-label="clause with highlighted span">{parts.map((p, i) => p.mark ? <mark key={i}>{p.t}</mark> : <span key={i}>{p.t}</span>)}</div>
      <div className="card" style={{ padding: "12px 16px" }}>
        <div className="small muted" style={{ fontWeight: 700, textTransform: "uppercase", letterSpacing: "0.06em" }}>Explanation to judge</div>
        <div style={{ fontSize: 15.5, marginTop: 4 }}>{item.explanation}</div>
      </div>
    </>
  );
}

/* ─────────────────────────────────────────── agreement / adjudication / results ─────────────────────────────────────────── */
function AgreeTable({ title, a }: { title: string; a: any }) {
  if (!a || !a.n) return <div className="small muted">{title}: no paired items yet.</div>;
  const row = (name: string, x: any, kind = "alpha") => x && <tr><td>{name}</td><td className="n"><b>{(kind === "alpha" ? x.alpha : x.kappa)?.toFixed(2)}</b></td><td className="n muted">{x.ci ? `[${x.ci[0]?.toFixed(2)}, ${x.ci[1]?.toFixed(2)}]` : ""}</td><td className="n">{pct(x.percent_agreement)}</td></tr>;
  return (
    <div>
      <h4 style={{ fontSize: 13, margin: "6px 0" }}>{title} <span className="muted">(n = {a.n})</span></h4>
      <table className="t"><thead><tr><th>Axis</th><th className="n">α / κ</th><th className="n">95% CI</th><th className="n">% agree</th></tr></thead>
        <tbody>{row("3 · Faithfulness (ordinal α)", a.faithfulness)}{row("   faithful vs not (α, nominal)", a.faithful_binary && { alpha: a.faithful_binary.alpha, percent_agreement: NaN })}{row("2 · Span relevance (ordinal α)", a.span_relevance)}{row("4 · Usefulness (ordinal α)", a.usefulness)}{row("1 · Span validity (Cohen κ)", a.span_validity, "kappa")}</tbody></table>
    </div>
  );
}

function Agreement({ refresh }: { refresh: () => void }) {
  const [a, setA] = useState<any>(null);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState("");
  const load = () => api.get<any>("/study/agreement").then(setA).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (err) return <Banner tone="info">{err}</Banner>;
  if (!a) return <Spinner />;
  if (!a.pilot) return <Banner tone="info">No sample yet.</Banner>;
  const g = a.gate;
  return (
    <div className="grid2">
      <Card title="Pilot gate">
        <div className="row"><div className="stat grow"><div className="big" style={{ color: g.passed ? "var(--good)" : "var(--warn)" }}>{g.alpha != null ? g.alpha.toFixed(2) : "–"}</div><div className="cap">Krippendorff α, axis 3 · gate ≥ {g.threshold} · {g.n}/{g.needed} pilot items paired</div></div></div>
        {g.passed ? <Banner tone="good">Gate passed — the main round is unlocked.</Banner> : g.override ? <Banner tone="warn">Overridden: “{g.override_reason}”</Banner> : (
          <>
            <p className="small muted" style={{ marginTop: 8 }}>If α stays below {g.threshold}: revise the codebook (bump the version), draw a fresh pilot, repeat. Last resort per the plan: collapse axis 3 to faithful / not, and report that you did — with the original four-way distribution.</p>
            <label className="field">Override (recorded in the study log)<input type="text" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why proceeding is justified (min. 10 characters)" /></label>
            <button className="btn btn-sm" style={{ marginTop: 6 }} disabled={reason.trim().length < 10} onClick={async () => { try { await api.post("/study/override-gate", { reason }); load(); refresh(); } catch (e) { setErr((e as Error).message); } }}>Override gate</button>
          </>
        )}
      </Card>
      <Card title="Agreement">
        <AgreeTable title="Pilot" a={a.pilot} />
        <AgreeTable title="Main-round overlap, before adjudication" a={a.overlap_pre_adjudication} />
        {a.overlap_post_adjudication_vs_final && <AgreeTable title="After adjudication (annotator 1 vs final)" a={a.overlap_post_adjudication_vs_final.annotator1} />}
        <p className="small muted">Expect α ≈ 0.6–0.75 on axis 3; above 0.9 the task is probably easier than assumed — check for a leak.</p>
      </Card>
    </div>
  );
}

function Adjudicate() {
  const [d, setD] = useState<any>(null);
  const [i, setI] = useState(0);
  const [form, setForm] = useState<any>({});
  const [rule, setRule] = useState("");
  const [err, setErr] = useState("");
  const load = () => api.get<any>("/study/adjudication").then(setD).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  if (err) return <Banner tone="bad">{err}</Banner>;
  if (!d) return <Spinner />;
  const open = d.disagreements.filter((x: any) => !x.adjudicated);
  const cur = d.disagreements[i];
  if (!d.disagreements.length) return <Banner tone="info">No disagreements yet — they appear once both annotators have labelled overlap items.</Banner>;
  const show = (l: any) => l ? `${l.span_validity ? "verbatim" : "NOT verbatim"} · relevance ${l.span_relevance} · ${l.faithfulness} · useful ${l.usefulness}${l.first_unsupported_claim ? ` · “${l.first_unsupported_claim}”` : ""}` : "";
  const save = async () => {
    try {
      const f = { ...form, item_id: cur.item.id, annotator: "annotator1" };
      await api.post("/study/adjudicate", { ...f, rule });
      setRule(""); setForm({}); await load(); setI((x) => Math.min(x + 1, d.disagreements.length - 1));
    } catch (e) { setErr((e as Error).message); }
  };
  return (
    <div>
      <div className="row wrap" style={{ marginBottom: 10 }}>
        <b>{open.length} open</b><span className="muted small">of {d.disagreements.length} disagreements · {d.n_adjudicated} adjudicated</span>
        <div className="right row"><button className="btn btn-sm" disabled={i === 0} onClick={() => { setI(i - 1); setForm({}); }}>←</button><span className="small">{i + 1} / {d.disagreements.length}</span><button className="btn btn-sm" disabled={i >= d.disagreements.length - 1} onClick={() => { setI(i + 1); setForm({}); }}>→</button></div>
      </div>
      <div className="annot">
        <div className="col"><Item item={cur.item} />
          <div className="card small"><div><b>Annotator 1:</b> {show(cur.a)}</div><div><b>Annotator 2:</b> {show(cur.b)}</div><div className="muted">Differ on: {cur.axes.join(", ")}</div>{cur.adjudicated && <div><Chip tone="good">adjudicated</Chip> {show(cur.adjudicated)} — <i>{cur.adjudicated.rule}</i></div>}</div>
        </div>
        <div>
          <Card title="Final decision">
            <div className="col">
              <label className="field">Verbatim?<Segmented ariaLabel="v" size="sm" value={String(form.span_validity ?? "")} onChange={(v) => setForm({ ...form, span_validity: v === "true" })} options={[{ value: "true", label: "Yes" }, { value: "false", label: "No" }]} /></label>
              <label className="field">Span relevance<Segmented ariaLabel="r" size="sm" value={String(form.span_relevance ?? "")} onChange={(v) => setForm({ ...form, span_relevance: Number(v) })} options={["0", "1", "2"].map((v) => ({ value: v, label: v }))} /></label>
              <label className="field">Faithfulness<Segmented ariaLabel="f" size="sm" value={form.faithfulness ?? ""} onChange={(v) => setForm({ ...form, faithfulness: v })} options={FAITH.map((f) => ({ value: f.v, label: f.label.split(" ")[0] }))} /></label>
              {form.faithfulness && form.faithfulness !== "faithful" && <><input type="text" placeholder="first unsupported claim" value={form.first_unsupported_claim ?? ""} onChange={(e) => setForm({ ...form, first_unsupported_claim: e.target.value })} /><select value={form.error_category ?? ""} onChange={(e) => setForm({ ...form, error_category: e.target.value })}><option value="">error category…</option>{ERR.map((x) => <option key={x.v} value={x.v}>{x.label}</option>)}</select></>}
              <label className="field">Usefulness<Segmented ariaLabel="u" size="sm" value={String(form.usefulness ?? "")} onChange={(v) => setForm({ ...form, usefulness: Number(v) })} options={["1", "2", "3", "4", "5"].map((v) => ({ value: v, label: v }))} /></label>
              <label className="field">Rule used<input type="text" value={rule} onChange={(e) => setRule(e.target.value)} placeholder="e.g. 'lower rating wins', 'defer to codebook rule on numbers'" /></label>
              <button className="btn btn-primary" onClick={save} disabled={!rule.trim()}>Save adjudication</button>
              <button className="btn btn-sm btn-ghost" onClick={() => setForm({ ...cur.a })}>Start from annotator 1's labels</button>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

function StudyResults() {
  const [go, setGo] = useState(false);
  const [r, setR] = useState<any>(null);
  const [err, setErr] = useState("");
  useEffect(() => { if (go) api.get<any>("/study/results").then(setR).catch((e) => setErr(e.message)); }, [go]);
  if (!go) return (
    <Banner tone="warn" action={<button className="btn btn-sm btn-primary" onClick={() => setGo(true)}>Unblind and show results</button>}>
      Opening this tab reveals which system produced each explanation. Do it only when annotation (and adjudication) is complete — the blinding is the study's validity.
    </Banner>
  );
  if (err) return <Banner tone="bad">{err}</Banner>;
  if (!r) return <Spinner />;
  const sys = Object.keys(r.per_system);
  const nameOf = (s: string) => ({ tfidf: "TF-IDF", legalbert: "Legal-BERT", "legalbert-qa": "Legal-BERT (QA)", llm: "LLM" } as Record<string, string>)[s] ?? s;
  return (
    <div className="col" style={{ gap: 16 }}>
      <Card title="Faithfulness rate per system (95% bootstrap CI)" aside={<a className="btn btn-sm" href="/api/study/export.csv" download>Export CSV</a>}>
        <ForestBars domain={[0, 1]} rows={sys.map((s) => ({ label: `${nameOf(s)} (n=${r.per_system[s].n})`, value: r.per_system[s].faithful, lo: r.per_system[s].faithful_ci[0], hi: r.per_system[s].faithful_ci[1], color: `var(--c-${s === "legalbert-qa" ? "legalbert" : s === "llm" ? "llm-C1" : s})`, sub: `≥partial ${pct(r.per_system[s].at_least_partial)}` }))} fmt={(v) => pct(v)} />
        <p className="small muted">Fully faithful explanations. Sources: {Object.entries(r.sources).map(([k, v]) => `${k} ${v}`).join(", ")}. Judgements come from non-experts on a <i>logical</i> question (does it follow from the span?), not on whether a clause is actually unfair.</p>
      </Card>
      <div className="grid2">
        <Card title="Where unfaithfulness lives: TP / FP / rare-label">
          <table className="t"><thead><tr><th>System</th>{["tp", "fp", "rare"].map((st) => <th key={st} className="n">{st === "tp" ? "true positives" : st === "fp" ? "false positives" : "rare labels"}</th>)}</tr></thead>
            <tbody>{sys.map((s) => <tr key={s}><td>{nameOf(s)}</td>{["tp", "fp", "rare"].map((st) => { const x = r.per_system_stratum[s][st]; return <td key={st} className="n">{x.n ? <>{pct(x.faithful)} <span className="muted small">(n={x.n})</span></> : "–"}</td>; })}</tr>)}</tbody></table>
          <p className="small muted">Unfaithfulness concentrating in false positives is the practically important result: that is when a fluent wrong reason does the most harm.</p>
        </Card>
        <Card title="Fluent but unfaithful (usefulness ≥ 4 and not faithful)">
          <table className="t"><thead><tr><th>System</th><th className="n">rate</th><th className="n">mean usefulness</th></tr></thead><tbody>{sys.map((s) => <tr key={s}><td>{nameOf(s)}</td><td className="n">{pct(r.per_system[s].fluent_but_unfaithful)}</td><td className="n">{r.per_system[s].usefulness_mean.toFixed(2)}</td></tr>)}</tbody></table>
          <p className="small muted">Usefulness is rated independently of correctness on purpose; a high value here with low faithfulness is the dissociation the project is looking for.</p>
        </Card>
      </div>
      {r.per_data && Object.keys(r.per_data).length > 1 && (
        <Card title="Public benchmark vs Indian text">
          <table className="t"><thead><tr><th>Items from</th><th className="n">n</th><th className="n">faithful</th><th className="n">≥ partial</th><th className="n">mean usefulness</th></tr></thead>
            <tbody>{Object.entries(r.per_data).map(([d, x]: any) => <tr key={d}><td>{d === "indian-sample" ? "Indian sample" : d === "unfair-tos" ? "Unfair-ToS test (US/EU)" : d}</td><td className="n">{x.n}</td><td className="n">{x.n ? <>{pct(x.faithful)} <span className="muted small">[{pct(x.faithful_ci[0])}, {pct(x.faithful_ci[1])}]</span></> : "–"}</td><td className="n">{x.n ? pct(x.at_least_partial) : "–"}</td><td className="n">{x.n ? x.usefulness_mean.toFixed(2) : "–"}</td></tr>)}</tbody></table>
          <p className="small muted">With a few dozen items the intervals overlap heavily; read this as a description of what the annotators saw, not as a test.</p>
        </Card>
      )}
      <div className="grid2">
        <Card title="Error taxonomy">
          {Object.keys(r.error_taxonomy).length ? <table className="t"><thead><tr><th>Category</th><th className="n">count</th><th>example</th></tr></thead><tbody>{Object.entries(r.error_taxonomy).map(([c, v]: any) => <tr key={c}><td>{c.replace(/_/g, " ")}</td><td className="n">{Object.values(v.counts).reduce((a: any, b: any) => a + b, 0) as number}</td><td className="small">“{Object.values(v.examples).flat()[0] as string}”</td></tr>)}</tbody></table> : <div className="muted">No unfaithful items coded.</div>}
        </Card>
        <Card title="Human vs automatic faithfulness">
          {(["comp", "suff"] as const).map((k) => { const x = r[`spearman_human_vs_${k}`]; return <div key={k} className="row" style={{ margin: "4px 0" }}><b>{k === "comp" ? "Comprehensiveness" : "Sufficiency (negated)"}</b> {x.rho != null ? <span>Spearman ρ = <b>{x.rho.toFixed(2)}</b> [{x.ci[0].toFixed(2)}, {x.ci[1].toFixed(2)}] · n = {x.n}</span> : <span className="muted">n = {x.n} (too few)</span>}</div>; })}
          <p className="small muted">A weak correlation on legal text is a publishable negative result: the cheap metrics do not track what humans judge.</p>
          <div className="small">Validator check (axis 1 vs automatic): {r.validator_check.agreement != null ? pct(r.validator_check.agreement, 1) : "–"} agreement.</div>
        </Card>
      </div>
    </div>
  );
}
