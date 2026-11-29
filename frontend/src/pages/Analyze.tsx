import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, streamAnalysis } from "../api";
import { Banner, Card, Chip, FamilyDot, Kbd, Segmented, Spinner, Toggle, famVar, pct, useLocalState } from "../components/Common";
import { DocumentView } from "../components/DocumentView";
import { ReviewSummary } from "../components/ReviewSummary";
import { FindingCard } from "../components/FindingCard";
import { nameOf, tr, useLang } from "../lib/i18n";
import { evidenceFor, hashText, isModel, lead, mergeFindings, PRESET_LABEL, SYSTEM_SHORT, sortMerged } from "../lib/findings";
import { download, toMarkdown } from "../lib/report";
import type { Analysis, FamilyId, Lens, Meta, Preset, Profile, ReviewState, SystemId } from "../types";

const FAMS: FamilyId[] = ["liability_shifting", "exit_restriction", "unilateral_power", "dispute_capture", "rights_transfer", "obligation_expansion"];

export function Analyze({ meta }: { meta: Meta }) {
  const [text, setText] = useLocalState<string>("crisk.text", "");
  const [profile, setProfile] = useLocalState<"auto" | Profile>("crisk.profile", "auto");
  // TF-IDF is the default: instant, CPU-only, exact rationales. Legal-BERT is one click away (it loads a ~440 MB model, released after 2 idle minutes).
  const [systems, setSystems] = useLocalState<SystemId[]>("crisk.systems.v2", ["tfidf"]);
  const [scope, setScope] = useLocalState<"risk" | "all">("crisk.scope", "risk");
  const [explainMode, setExplainMode] = useLocalState<"span" | "unit">("crisk.explain", "span");
  const [lensMode, setLensMode] = useLocalState<"generic" | "india">("crisk.lens", "india");
  const [lens, setLens] = useState<Lens | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const abort = useRef<AbortController | null>(null);
  // the India checks are rules (free), so they ride along whenever the India lens is on
  const effectiveSystems = useMemo<SystemId[]>(() => (lensMode === "india" ? [...systems.filter((s) => s !== "india"), "india"] : systems.filter((s) => s !== "india")), [systems, lensMode]);

  useEffect(() => {
    if (lensMode === "india" && !lens) api.lens().then(setLens).catch(() => setLens(null));
  }, [lensMode, lens]);

  const run = useCallback(
    async (over?: { profile?: "auto" | Profile }) => {
      abort.current?.abort();
      const ac = new AbortController();
      abort.current = ac;
      setBusy(true);
      setError("");
      try {
        await streamAnalysis({ text, profile: over?.profile ?? profile, systems: effectiveSystems, explain_mode: explainMode, label_scope: scope }, setAnalysis, ac.signal);
      } catch (e) {
        if ((e as Error).name !== "AbortError") setError(String((e as Error).message));
      } finally {
        setBusy(false);
      }
    },
    [text, profile, effectiveSystems, explainMode, scope],
  );

  if (analysis) {
    return (
      <Workspace
        meta={meta}
        analysis={analysis}
        busy={busy}
        error={error}
        onBack={() => { abort.current?.abort(); setAnalysis(null); }}
        onReanalyse={(p) => { setProfile(p); run({ profile: p }); }}
        systemsRequested={effectiveSystems}
        lens={lensMode === "india" ? lens : null}
      />
    );
  }
  return (
    <InputView
      meta={meta} text={text} setText={setText} profile={profile} setProfile={setProfile} systems={systems} setSystems={setSystems}
      scope={scope} setScope={setScope} explainMode={explainMode} setExplainMode={setExplainMode} lensMode={lensMode} setLensMode={setLensMode}
      busy={busy} error={error} onRun={() => run()}
    />
  );
}

/* ────────────────────────────────────────── input ────────────────────────────────────────── */
function InputView(p: {
  meta: Meta; text: string; setText: (s: string) => void; profile: "auto" | Profile; setProfile: (p: "auto" | Profile) => void;
  systems: SystemId[]; setSystems: (s: SystemId[]) => void; scope: "risk" | "all"; setScope: (s: "risk" | "all") => void;
  explainMode: "span" | "unit"; setExplainMode: (m: "span" | "unit") => void; lensMode: "generic" | "india"; setLensMode: (m: "generic" | "india") => void;
  busy: boolean; error: string; onRun: () => void;
}) {
  useLang(); // re-render on language change
  const [over, setOver] = useState(false);
  const [note, setNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const resolved: Profile = p.profile === "auto" ? "consumer" : p.profile;
  const st = p.meta.systems[resolved];
  const loadFile = async (f: File) => {
    setNote("Reading file…");
    try {
      const r = await api.extract(f);
      p.setText(r.text);
      setNote(`${f.name}: ${r.text.length.toLocaleString()} characters${r.info.pages ? `, ${r.info.pages} pages` : ""}${r.info.warning ? ` — ${r.info.warning}` : ""}`);
    } catch (e) {
      setNote(`Could not read ${f.name}: ${(e as Error).message}`);
    }
  };
  const SAMPLE_NAME = { consumer: "consumer Terms of Service", commercial: "commercial supply agreement", india_consumer: "Indian e-commerce Terms of Use", india_government: "Indian government works contract" } as const;
  const sample = async (k: keyof typeof SAMPLE_NAME) => {
    const s = await api.samples();
    p.setText(s[k]);
    setNote(`Loaded the ${SAMPLE_NAME[k]} sample (original, fictional text written for this project).`);
  };
  const toggleSys = (s: SystemId, on: boolean) => p.setSystems(on ? [...new Set([...p.systems, s])] : p.systems.filter((x) => x !== s));
  const sendsToApi = p.systems.includes("llm") && st.llm.backend === "anthropic";

  return (
    <div>
      <div className="hero">
        <h1>{tr("Find the clauses that work against you — and see exactly why.")}</h1>
        <p>
          Paste a contract or Terms of Service. Every flag comes with the <b>verbatim words</b> that triggered it, checked against your text, a plain-language explanation limited to
          what those words say, and a probe that tests whether the highlight really drives the model.
        </p>
      </div>
      <ol className="how" aria-label={tr("How it works")}>
        <li><b>{tr("Paste or upload")}</b>{tr("Paste the contract or Terms of Service, or drop a PDF or Word file. It stays on this computer.")}</li>
        <li><b>{tr("Read the highlights")}</b>{tr("Each flag shows the exact words from your document and a short reason in plain language.")}</li>
        <li><b>{tr("Decide what to ask")}</b>{tr("Mark what to check, ask the other side, or take it to a lawyer. This is a review aid, not advice.")}</li>
      </ol>
      <div className="input-grid">
        <div className="col">
          <div
            className={`drop${over ? " over" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); const f = e.dataTransfer.files?.[0]; if (f) loadFile(f); }}
          >
            <label className="sr" htmlFor="doc-input">Contract text</label>
            <textarea id="doc-input" className="paste" value={p.text} onChange={(e) => p.setText(e.target.value)} placeholder={tr("Paste a contract or Terms of Service here — or drop a .txt / .pdf / .docx file onto this box.")} spellCheck={false} />
          </div>
          <div className="row wrap">
            <button className="btn" onClick={() => sample("india_consumer")}>{tr("Try: Indian e-commerce terms")}</button>
            <button className="btn" onClick={() => sample("india_government")}>{tr("Try: Indian government contract")}</button>
            <button className="btn btn-ghost" onClick={() => sample("consumer")}>{tr("US-style consumer ToS")}</button>
            <button className="btn btn-ghost" onClick={() => sample("commercial")}>{tr("US-style supply agreement")}</button>
            <button className="btn" onClick={() => fileRef.current?.click()}>{tr("Upload file…")}</button>
            <input ref={fileRef} type="file" accept=".txt,.md,.pdf,.docx" hidden onChange={(e) => e.target.files?.[0] && loadFile(e.target.files[0])} />
            {p.text && <button className="btn btn-ghost" onClick={() => { p.setText(""); setNote(""); }}>{tr("Clear")}</button>}
            <span className="muted small right">{p.text.length.toLocaleString()} {tr("characters")}</span>
          </div>
          {note && <div className="small muted">{note}</div>}
        </div>

        <div className="col">
          <Card title={tr("Document type")}>
            <Segmented ariaLabel="document type" value={p.profile} onChange={p.setProfile} options={[{ value: "auto", label: tr("Auto-detect") }, { value: "consumer", label: tr("Consumer terms") }, { value: "commercial", label: tr("Commercial contract") }]} size="sm" />
            <p className="small muted" style={{ marginTop: 8 }}>
              The models were trained on two different corpora (consumer ToS vs. B2B contracts). Auto-detect picks the closer one and warns you when a document looks out-of-domain.
            </p>
          </Card>
          <Card title={tr("Systems to run")}>
            {(["tfidf", "legalbert", "llm"] as SystemId[]).map((s) => {
              const a = st[s];
              const lab = s === "llm" ? `Prompted LLM${a.model ? ` (${a.model.split("/").pop()})` : ""}` : p.meta.systems.names[s];
              return (
                <div className="sys-row" key={s}>
                  <Toggle checked={p.systems.includes(s) && a.available} disabled={!a.available} onChange={(v) => toggleSys(s, v)}>
                    <span className="name">{lab}</span>
                  </Toggle>
                  <span className="why">{a.available ? (s === "tfidf" ? "instant · CPU only · exact rationales" : s === "legalbert" ? "loads a ~440 MB model · integrated-gradients rationales" : a.backend === "anthropic" ? "remote API · uses no local GPU" : "heavy: ~6 GB local model") : a.reason}</span>
                </div>
              );
            })}
            <p className="small muted" style={{ marginTop: 8 }}>Running several systems lets you see where they agree — agreement is a useful confidence signal.</p>
          </Card>
          <Card title={tr("Review lens")}>
            <Segmented ariaLabel="review lens" size="sm" value={p.lensMode} onChange={p.setLensMode} options={[{ value: "india", label: tr("India") }, { value: "generic", label: tr("Generic") }]} />
            <p className="small muted" style={{ marginTop: 8 }}>
              <b>India</b> adds rule-based checks (seat of arbitration, which courts, who appoints the arbitrator, foreign law, stamp duty, GST…) and curated Indian-law review pointers on each flag — who the rule protects, what differs elsewhere, what to look at. Pointers are kept apart from the generated explanation and are not legal advice.
            </p>
          </Card>
          <Card title={tr("Options")}>
            <div className="col">
              <label className="field">{tr("Explanations may use")}
                <Segmented ariaLabel="explanation context" value={p.explainMode} onChange={p.setExplainMode} size="sm" options={[{ value: "span", label: tr("Only the highlight"), title: "Strict: the explanation can only claim what the highlighted words say" }, { value: "unit", label: tr("Whole sentence"), title: "More context, but claims may go beyond the highlight (context ablation)" }]} />
              </label>
              {p.profile !== "consumer" && (
                <label className="field">{tr("Commercial categories")}
                  <Segmented ariaLabel="label scope" value={p.scope} onChange={p.setScope} size="sm" options={[{ value: "risk", label: tr("12 risk-relevant") }, { value: "all", label: tr("All 33") }]} />
                </label>
              )}
            </div>
          </Card>
          <button className="btn btn-primary" disabled={p.busy || p.text.trim().length < 40 || !p.systems.length} onClick={p.onRun}>
            {p.busy ? <Spinner label={tr("Analysing…")} /> : tr("Analyse document")}
          </button>
          <div className="small muted">
            {sendsToApi ? <b>Heads-up: the LLM backend sends the document text to the Anthropic API.</b> : "Everything runs on this machine — your text is not sent anywhere."}
          </div>
          {p.error && <Banner tone="bad">{p.error}</Banner>}
        </div>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────── workspace ─────────────────────────────────────── */
function Workspace({ meta, analysis, busy, error, onBack, onReanalyse, systemsRequested, lens }: {
  meta: Meta; analysis: Analysis; busy: boolean; error: string; onBack: () => void; onReanalyse: (p: "auto" | Profile) => void; systemsRequested: SystemId[]; lens: Lens | null;
}) {
  const { lang } = useLang();
  const [mpane, setMpane] = useState<"findings" | "document" | "filters">("findings"); // narrow screens show one pane at a time
  const [preset, setPreset] = useLocalState<Preset>("crisk.preset", "balanced");
  const [budget, setBudget] = useLocalState<"auto" | "10" | "20" | "30" | "50">("crisk.budget", "auto");
  const [sortBy, setSortBy] = useLocalState<"position" | "confidence">("crisk.sort", "position");
  const [off, setOff] = useState<Set<FamilyId>>(new Set());
  const [consensus, setConsensus] = useState(false);
  const [showDone, setShowDone] = useState(true);
  const [selKey, setSelKey] = useState<string | null>(null);
  const [scrollTo, setScrollTo] = useState<{ key: string; n: number } | null>(null);
  const [custom, setCustom] = useState<[number, number] | null>(null);
  const docHash = useMemo(() => hashText(analysis.text), [analysis.text]);
  const [review, setReview] = useLocalState<Record<string, ReviewState>>(`crisk.review.${docHash}`, {});
  const cardRefs = useRef(new Map<string, HTMLDivElement>());

  const ran: string[] = useMemo(() => systemsRequested.filter((s) => analysis.runs[s]?.status === "done"), [analysis, systemsRequested]);
  const models = useMemo(() => ran.filter(isModel), [ran]); // predictors; the India checks are rules, not something to "agree" with
  const [leadSys, setLeadSys] = useLocalState<string>("crisk.lead", "legalbert");
  const prefer = models.includes(leadSys) ? leadSys : models.includes("legalbert") ? "legalbert" : models[0] ?? "tfidf";

  const all = useMemo(() => mergeFindings(analysis, preset, ran), [analysis, preset, ran]);
  const famCounts = useMemo(() => {
    const c: Record<string, number> = {};
    for (const m of all) c[m.family] = (c[m.family] ?? 0) + 1;
    return c;
  }, [all]);
  const items = useMemo(() => {
    let x = all.filter((m) => !off.has(m.family));
    if (consensus && models.length > 1) x = x.filter((m) => m.systems.includes("india") || m.systems.filter(isModel).length === models.length);
    if (!showDone) x = x.filter((m) => (review[m.key] ?? "open") === "open" || m.key === selKey);
    return sortMerged(x, sortBy);
  }, [all, off, consensus, showDone, models, sortBy, review, selKey]);

  const evidenceOf = useCallback((m: (typeof items)[number]) => evidenceFor(lead(m, prefer), budget), [prefer, budget]);

  const select = useCallback((key: string | null, from: "doc" | "list" | "kbd") => {
    setSelKey(key);
    setCustom(null);
    if (key && from !== "doc") setScrollTo({ key, n: Date.now() });
    if (key && from !== "list") requestAnimationFrame(() => cardRefs.current.get(key)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  }, []);

  // keyboard triage
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as Element | null;
      if ((t instanceof Element && t.closest("input, textarea, select, [contenteditable]")) || e.metaKey || e.ctrlKey || e.altKey) return;
      const idx = items.findIndex((m) => m.key === selKey);
      if (e.key === "j" || e.key === "ArrowDown") { e.preventDefault(); if (items.length) select(items[Math.min(idx + 1, items.length - 1)].key, "kbd"); }
      else if (e.key === "k" || e.key === "ArrowUp") { e.preventDefault(); if (items.length) select(items[Math.max(idx - 1, 0)].key, "kbd"); }
      else if (e.key === "Escape") select(null, "kbd");
      else if (selKey && "rld".includes(e.key) && e.key.length === 1) {
        const s: ReviewState = e.key === "r" ? "reviewed" : e.key === "l" ? "lawyer" : "dismissed";
        setReview((r) => ({ ...r, [selKey]: r[selKey] === s ? "open" : s }));
        if (idx + 1 < items.length) select(items[idx + 1].key, "kbd");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [items, selKey, select, setReview]);

  const detected = analysis.detected;
  const mismatch = analysis.profile_source === "user" && ((analysis.profile === "commercial") !== (detected.p_commercial >= 0.5)) && detected.confidence > 0.5;
  const leadRun = analysis.runs[prefer];
  const promise = leadRun?.presets?.[preset];
  const unfinished = Object.values(analysis.runs).filter((r) => r.status === "pending" || r.status === "running");
  const counts = { total: items.length, open: items.filter((m) => (review[m.key] ?? "open") === "open").length };

  const exportMd = () => {
    const rep = items.map((m) => {
      const f = lead(m, prefer);
      const ex = f.explanation;
      const alt = lang !== "en" && ex && f.system !== "llm" ? ex.i18n?.[lang] : undefined; // the same claims in the chosen wording
      return { m, name: nameOf({ i18n: f.i18n, display: m.display }, lang), evidence: evidenceFor(f, budget), says: alt?.says ?? ex?.says ?? "", why: alt?.why ?? ex?.why ?? "", look: alt?.look ?? ex?.look ?? "", state: review[m.key] ?? "open" } as const;
    });
    download("clause-risk-report.md", toMarkdown(analysis, rep as any, { disclaimer: meta.disclaimer, presetLabel: PRESET_LABEL[preset], systems: ran, lang }), "text/markdown");
  };
  const exportJson = () => download("clause-risk-findings.json", JSON.stringify({ profile: analysis.profile, preset, text_length: analysis.n_chars, findings: items.map((m) => ({ ...lead(m, prefer), review: review[m.key] ?? "open", flagged_by: m.systems })) }, null, 1), "application/json");

  return (
    <div>
      <div className="ws-head no-print">
        <button className="btn btn-sm" onClick={onBack}>{tr("← Edit document")}</button>
        <Chip tone={mismatch ? "warn" : "info"} title={`P(commercial-like) = ${detected.p_commercial.toFixed(2)}`}>
          {tr(analysis.profile === "consumer" ? "Consumer terms" : "Commercial contract")}{tr(analysis.profile_source === "auto" ? " · auto-detected" : " · chosen by you")}
        </Chip>
        <span className="muted small">{analysis.n_chars.toLocaleString()} {tr("chars")} · {analysis.units.length} {tr("clauses")}</span>
        <div className="row" style={{ gap: 6 }}>
          {systemsRequested.map((s) => {
            const r = analysis.runs[s];
            return (
              <Chip key={s} tone={r?.status === "done" ? "good" : r?.status === "error" ? "bad" : "neutral"} title={r?.error}>
                {SYSTEM_SHORT[s]}: {r?.status === "done" ? `${r.findings.length} in ${r.seconds}s` : r?.status === "error" ? "unavailable" : <Spinner />}
              </Chip>
            );
          })}
        </div>
        <div className="right row">
          <button className="btn btn-sm" onClick={exportMd}>{tr("Export report")}</button>
          <button className="btn btn-sm" onClick={exportJson}>JSON</button>
          <button className="btn btn-sm" onClick={() => window.print()}>{tr("Print / PDF")}</button>
        </div>
      </div>

      {mismatch && (
        <Banner tone="warn" action={<button className="btn btn-sm" onClick={() => onReanalyse("auto")}>Re-run auto-detected</button>}>
          You chose <b>{analysis.profile}</b>, but this text looks <b>{analysis.profile === "commercial" ? "like consumer terms" : "like a commercial contract"}</b> ({pct(analysis.profile === "commercial" ? 1 - detected.p_commercial : detected.p_commercial)} similarity). Models degrade sharply across these two domains.
        </Banner>
      )}
      {!mismatch && analysis.profile_source === "auto" && detected.confidence < 0.4 && (
        <Banner tone="warn">This document sits between the two corpora the models were trained on — treat confidence scores with extra caution.</Banner>
      )}
      {error && <Banner tone="bad">{error}</Banner>}
      {Object.values(analysis.runs).filter((r) => r.status === "error").map((r) => (
        <Banner key={r.system} tone="warn">{SYSTEM_SHORT[r.system]} could not run: {r.error}</Banner>
      ))}

      <div className="mtabs no-print" role="tablist" aria-label="Panes">
        {([["findings", `${tr("Findings")} (${counts.total})`], ["document", tr("Document")], ["filters", tr("Filters")]] as const).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={mpane === id} onClick={() => setMpane(id)}>{label}</button>
        ))}
      </div>
      <div className="ws" style={{ marginTop: 12 }}>
        <aside className={`ws-left col no-print${mpane === "filters" ? "" : " mp-off"}`} aria-label="Filters">
          <Card title={tr("Reviewer setting")}>
            <Segmented ariaLabel="reviewer setting" value={preset} onChange={setPreset} size="sm" options={(["thorough", "balanced", "strict"] as Preset[]).map((v) => ({ value: v, label: tr(PRESET_LABEL[v]) }))} />
            <p className="small muted" style={{ marginTop: 8 }}>
              {promise?.precision != null
                ? (lang === "hi"
                  ? <><b>{tr(PRESET_LABEL[preset])}</b> स्तर पर {SYSTEM_SHORT[prefer]} के लगभग <b>{pct(promise.precision)}</b> चिह्न सही थे और उसने अनुचित धाराओं में से लगभग <b>{pct(promise.recall)}</b> खोजीं (सभी श्रेणियों का औसत, अलग रखे गए परीक्षण डेटा पर)।</>
                  : <>At <b>{PRESET_LABEL[preset]}</b>, about <b>{pct(promise.precision)}</b> of {SYSTEM_SHORT[prefer]} flags were right and it found about <b>{pct(promise.recall)}</b> of the unfair clauses (averaged over labels, held-out data).</>)
                : <>{tr("Thorough shows everything plausible; Strict only the most reliable flags.")}</>}
            </p>
          </Card>
          <Card title={<>{tr("Risk families")} <span className="muted small" style={{ fontWeight: 500 }}>· {all.length} flags</span></>}>
            {FAMS.map((f) => (
              <button key={f} className={`fam-row${off.has(f) ? " off" : ""}`} onClick={() => setOff((s) => { const n = new Set(s); n.has(f) ? n.delete(f) : n.add(f); return n; })} title={(lang !== "en" && meta.families[f].i18n?.[lang]?.blurb) || meta.families[f].blurb} aria-pressed={!off.has(f)}>
                <FamilyDot family={f} size={18} />
                <span className="grow small" style={{ fontWeight: 600 }}>{(lang !== "en" && meta.families[f].i18n?.[lang]?.name) || meta.families[f].name}</span>
                <span className="bar"><i style={{ width: `${Math.min(100, (famCounts[f] ?? 0) * 18)}%`, background: famVar(f) }} /></span>
                <span className="ct">{famCounts[f] ?? 0}</span>
              </button>
            ))}
          </Card>
          <Card title={tr("View")}>
            <div className="col">
              <label className="field">{tr("Highlight length")}
                <Segmented ariaLabel="highlight length" value={budget} onChange={setBudget} size="sm" options={[{ value: "auto", label: tr("Auto") }, { value: "10", label: "10%" }, { value: "20", label: "20%" }, { value: "30", label: "30%" }, { value: "50", label: "50%" }]} />
              </label>
              {models.length > 1 && (
                <label className="field">Lead system
                  <Segmented ariaLabel="lead system" value={prefer} onChange={setLeadSys} size="sm" options={models.map((s) => ({ value: s, label: SYSTEM_SHORT[s] }))} />
                </label>
              )}
              {models.length > 1 && <Toggle checked={consensus} onChange={setConsensus}>{tr("Only where all systems agree")}</Toggle>}
              <Toggle checked={showDone} onChange={setShowDone}>{tr("Show reviewed / dismissed")}</Toggle>
            </div>
          </Card>
          <div className="small muted">
            <Kbd>j</Kbd> <Kbd>k</Kbd> next / previous · <Kbd>r</Kbd> reviewed · <Kbd>l</Kbd> needs lawyer · <Kbd>d</Kbd> dismiss · <Kbd>Esc</Kbd> clear
          </div>
        </aside>

        <div className={`mp${mpane === "document" ? "" : " mp-off"}`}>
          <DocumentView text={analysis.text} items={items} evidenceOf={evidenceOf} selectedKey={selKey} review={review} onSelect={(k) => select(k, "doc")} onTextSelection={setCustom} scrollTarget={scrollTo} />
        </div>

        <aside className={`ws-right${mpane === "findings" ? "" : " mp-off"}`} aria-label="Findings">
          <ReviewSummary items={items} prefer={prefer} meta={meta} running={unfinished.length > 0} onPick={(k) => { select(k, "list"); setMpane("findings"); }} />
          <div className="list-head no-print">
            <b>{counts.total} {tr(counts.total === 1 ? "flagged clause" : "flagged clauses")}</b>
            <span className="muted small">{counts.open} {tr("open")}</span>
            {unfinished.length > 0 && <Spinner label={tr("more systems running…")} />}
            <div className="right"><Segmented ariaLabel="sort" value={sortBy} onChange={setSortBy} size="sm" options={[{ value: "position", label: tr("In order") }, { value: "confidence", label: tr("By confidence") }]} /></div>
          </div>
          {items.length === 0 && !busy && unfinished.length === 0 && (
            <div className="empty"><div className="empty-title">{tr("Nothing flagged at this setting")}</div>Try <b>Thorough</b>, include other risk families, or run another system. A clean result is not a clean bill of health.</div>
          )}
          {busy && items.length === 0 && [0, 1, 2].map((i) => <div key={i} className="skel" aria-hidden />)}
          {items.map((m) => (
            <FindingCard
              key={m.key} m={m} analysis={analysis} selected={m.key === selKey} leadSystem={prefer} budget={budget} profile={analysis.profile}
              review={review[m.key] ?? "open"} runSystems={models} customSpan={m.key === selKey ? custom : null} lens={lens}
              onReview={(s) => setReview((r) => ({ ...r, [m.key]: s }))} onSelect={() => select(m.key === selKey ? null : m.key, "list")}
              ref={(el) => { if (el) cardRefs.current.set(m.key, el); else cardRefs.current.delete(m.key); }}
            />
          ))}
        </aside>
      </div>
    </div>
  );
}
