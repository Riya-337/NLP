import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "../api";
import { download } from "../lib/report";
import { Banner, Card, Chip, Kbd, Segmented, Spinner, pct, useLocalState } from "../components/Common";

interface LabelDef { i: number; name: string; definition: string }
interface Unit { i: number; start: number; end: number; kind: string }
const KIND_LABEL: Record<string, string> = { "consumer-tos": "Consumer ToS", "government-contract": "Government contract", "other-contract": "Other contract" };
const FAM_VAR = ["liability_shifting", "exit_restriction", "unilateral_power", "unilateral_power", "unilateral_power", "dispute_capture", "dispute_capture", "dispute_capture"];

export function Fresh() {
  const [who, setWho] = useLocalState<string>("crisk.fresh.annotator", "annotator1");
  const [labels, setLabels] = useState<LabelDef[]>([]);
  const [prog, setProg] = useState<any>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [agree, setAgree] = useState<any>(null);
  const refresh = useCallback(async () => {
    setProg(await api.get<any>("/fresh/docs"));
    setAgree(await api.get<any>("/fresh/agreement"));
  }, []);
  useEffect(() => { api.get<any>("/fresh/meta").then((m) => setLabels(m.labels)); refresh(); }, [refresh]);
  if (!prog) return <Spinner />;
  const t = prog.targets;
  return (
    <div>
      <div className="hero">
        <h1>Indian sample — does a US/EU-trained detector transfer to India?</h1>
        <p>
          The models here learned from English-language Terms of Service (Unfair-ToS) and commercial contracts (CUAD) — mostly US/EU text. To measure what that costs on Indian documents, annotate about {t.docs} of them with the eight
          categories (Lippi et al. 2019 guidelines): the consumer Terms of Service of platforms operating in India (food delivery, e-commerce, fintech, ride-hailing, edtech) and, if you can find them, a few <b>government model contracts</b> (CPWD / MoRTH / GeM general conditions). A second annotator labels {t.second_annotator_docs} for an agreement figure.
          Then compare each system on the public split and on this sample — the gap <i>is</i> the finding. For LLMs the same gap also shows how much of the public score is memorisation.
        </p>
      </div>
      <div className="row wrap" style={{ marginBottom: 12 }}>
        <span className="small muted">You are</span>
        <Segmented ariaLabel="annotator" size="sm" value={who} onChange={setWho} options={[{ value: "annotator1", label: "Annotator 1" }, { value: "annotator2", label: "Annotator 2" }]} />
        <Chip tone={prog.n_docs >= t.docs ? "good" : "info"}>{prog.n_docs} / {t.docs} documents</Chip>
        {Object.entries(prog.docs_by_kind ?? {}).map(([k, v]: any) => <Chip key={k}>{KIND_LABEL[k] ?? k}: {v}</Chip>)}
        <div className="right row">
          <button className="btn btn-sm" onClick={() => setAdding(true)}>+ Add a document</button>
          <button className="btn btn-sm" onClick={async () => download("indian_sample.json", JSON.stringify(await api.get("/fresh/export"), null, 1), "application/json")}>Export labelled units</button>
        </div>
      </div>
      {adding && <AddDoc onDone={(id) => { setAdding(false); refresh(); id && setDocId(id); }} />}
      {docId ? <Workspace docId={docId} who={who} labels={labels} onBack={() => { setDocId(null); refresh(); }} /> : (
        <div className="grid2">
          <Card title="Documents">
            {!prog.docs.length && <div className="empty"><div className="empty-title">No documents yet</div>Add a document: paste its text, say what kind it is, and give the source URL and date. Use the real, current text from the company or ministry website.</div>}
            {prog.docs.map((d: any) => (
              <div key={d.id} className="row" style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
                <div className="grow"><b>{d.name}</b><div className="small muted">{KIND_LABEL[d.kind] ?? d.kind}{d.region === "other" ? " · non-Indian" : ""} · {d.published || "no date"} · {d.n_units} units</div></div>
                <div className="small" style={{ width: 140 }}>
                  <div className="row"><span className="muted">A1</span><div className="progress grow"><i style={{ width: `${(100 * d.annotator1) / Math.max(d.n_units, 1)}%` }} /></div></div>
                  <div className="row"><span className="muted">A2</span><div className="progress grow"><i style={{ width: `${(100 * d.annotator2) / Math.max(d.n_units, 1)}%` }} /></div></div>
                </div>
                <button className="btn btn-sm" onClick={() => setDocId(d.id)}>Annotate</button>
              </div>
            ))}
          </Card>
          <div className="col">
            <Card title="Label counts (annotator 1)">
              <table className="t"><tbody>{Object.entries(prog.positives_by_label_a1).map(([k, v]: any) => <tr key={k}><td>{k}</td><td className="n">{v}</td></tr>)}</tbody></table>
              <p className="small muted">{prog.n_units_labelled_a1} units labelled. Rare types need enough positives to be evaluated — keep going until each has at least a handful.</p>
            </Card>
            <Card title="Inter-annotator agreement">
              {agree?.per_label ? (
                <>
                  <div className="small">Any-unfair κ = <b>{agree.any_unfair_kappa.toFixed(2)}</b> · {agree.n_units_both} units, {agree.n_docs_both} docs</div>
                  <table className="t"><thead><tr><th>Label</th><th className="n">κ</th><th className="n">pos A1/A2</th></tr></thead><tbody>{Object.entries(agree.per_label).map(([k, v]: any) => <tr key={k}><td>{k}</td><td className="n">{Number.isNaN(v.kappa) ? "–" : v.kappa.toFixed(2)}</td><td className="n muted">{v.positives_a1}/{v.positives_a2}</td></tr>)}</tbody></table>
                  <p className="small muted">{agree.note}</p>
                </>
              ) : <div className="small muted">Appears once both annotators have labelled the same units ({agree?.n_units_both ?? 0} so far).</div>}
            </Card>
            <Card title="Then evaluate the systems">
              <p className="small" style={{ marginBottom: 6 }}>When you have about {t.docs} labelled documents, run (CPU only, a minute or two):</p>
              <code className="small">python -m src.experiments.fresh_eval</code>
              <p className="small muted" style={{ marginTop: 6 }}>Writes the public-split vs Indian-sample comparison, with a per-document-type breakdown, to the Results page. These documents are held out entirely: never used for tuning. Per-type numbers rest on a handful of documents — read them as descriptive.</p>
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}

function AddDoc({ onDone }: { onDone: (id?: string) => void }) {
  const [f, setF] = useState({ name: "", source_url: "", published: "", text: "", kind: "consumer-tos", region: "india" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Card title="Add a document" aside={<button className="btn btn-sm btn-ghost" onClick={() => onDone()}>Cancel</button>} className="" >
      <div className="grid2" style={{ marginBottom: 10 }}>
        <label className="field">Name<input type="text" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="e.g. Swiggy Terms of Use, or CPWD GCC 2023" /></label>
        <div className="grid2">
          <label className="field">Published / last updated<input type="text" value={f.published} onChange={(e) => setF({ ...f, published: e.target.value })} placeholder="2026-01-15" /></label>
          <label className="field">Source URL<input type="text" value={f.source_url} onChange={(e) => setF({ ...f, source_url: e.target.value })} placeholder="https://…" /></label>
        </div>
      </div>
      <div className="row wrap" style={{ marginBottom: 10 }}>
        <span className="small muted">Kind</span>
        <Segmented ariaLabel="document kind" size="sm" value={f.kind} onChange={(v) => setF({ ...f, kind: v })} options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))} />
        <span className="small muted">Operates in</span>
        <Segmented ariaLabel="region" size="sm" value={f.region} onChange={(v) => setF({ ...f, region: v })} options={[{ value: "india", label: "India" }, { value: "other", label: "Elsewhere" }]} />
      </div>
      <label className="field">Full text<textarea rows={8} value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} placeholder="Paste the whole document as published. It should not be one of the 50 services in the public Unfair-ToS set, and should not be edited or summarised." /></label>
      {err && <Banner tone="bad">{err}</Banner>}
      <div className="row" style={{ marginTop: 10 }}>
        <button className="btn btn-primary" disabled={busy || f.text.length < 500} onClick={async () => { setBusy(true); try { const d = await api.post<any>("/fresh/docs", f); onDone(d.id); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); } }}>{busy ? <Spinner /> : "Add and segment"}</button>
        <span className="small muted">Text is segmented with the same cascade as everywhere else; offsets are exact.</span>
      </div>
    </Card>
  );
}

function Workspace({ docId, who, labels, onBack }: { docId: string; who: string; labels: LabelDef[]; onBack: () => void }) {
  const [doc, setDoc] = useState<{ id: string; name: string; text: string; units: Unit[]; labels: Record<string, number[]> } | null>(null);
  const [cur, setCur] = useState(0);
  const [err, setErr] = useState("");
  const curRef = useRef<HTMLDivElement>(null);
  useEffect(() => { api.get<any>(`/fresh/docs/${docId}?annotator=${who}`).then((d) => { setDoc(d); const first = d.units.findIndex((u: Unit) => d.labels[u.i] === undefined); setCur(first < 0 ? 0 : first); }); }, [docId, who]);
  useEffect(() => { curRef.current?.scrollIntoView({ block: "center", behavior: "smooth" }); }, [cur]);

  const save = useCallback(async (unit: Unit, next: number[]) => {
    setDoc((d) => d && { ...d, labels: { ...d.labels, [unit.i]: next } });
    try { await api.post("/fresh/label", { annotator: who, doc_id: docId, unit: unit.i, labels: next }); } catch (e) { setErr((e as Error).message); }
  }, [who, docId]);

  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!doc || (e.target instanceof Element && e.target.closest("input, textarea, select")) || e.ctrlKey || e.metaKey) return;
      const u = doc.units[cur];
      if (!u) return;
      const have = doc.labels[u.i];
      if (/^[1-8]$/.test(e.key)) { const l = Number(e.key) - 1; const base = have ?? []; save(u, base.includes(l) ? base.filter((x) => x !== l) : [...base, l]); }
      else if (e.key === "0") { save(u, []); setCur((c) => Math.min(c + 1, doc.units.length - 1)); }
      else if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "j") { e.preventDefault(); if (have === undefined) save(u, []); setCur((c) => Math.min(c + 1, doc.units.length - 1)); }
      else if (e.key === "ArrowUp" || e.key === "k") { e.preventDefault(); setCur((c) => Math.max(c - 1, 0)); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, [doc, cur, save]);

  const done = useMemo(() => (doc ? doc.units.filter((u) => doc.labels[u.i] !== undefined).length : 0), [doc]);
  if (!doc) return <Spinner />;
  const unit = doc.units[cur];
  return (
    <div>
      <div className="row" style={{ marginBottom: 10 }}>
        <button className="btn btn-sm" onClick={onBack}>← Documents</button><b>{doc.name}</b>
        <span className="muted small">{done} / {doc.units.length} units labelled</span>
        <div className="progress grow"><i style={{ width: `${(100 * done) / Math.max(doc.units.length, 1)}%` }} /></div>
      </div>
      {err && <Banner tone="bad">{err}</Banner>}
      <div className="fresh-grid">
        <Card title="Categories">
          <div className="col" style={{ gap: 8 }}>
            {labels.map((l) => {
              const on = unit && (doc.labels[unit.i] ?? []).includes(l.i);
              return (
                <button key={l.i} className={`opt${on ? " on" : ""}`} style={{ textAlign: "left", borderLeft: `4px solid var(--fam-${FAM_VAR[l.i]})` }} onClick={() => unit && save(unit, on ? doc.labels[unit.i].filter((x) => x !== l.i) : [...(doc.labels[unit.i] ?? []), l.i])}>
                  <Kbd>{l.i + 1}</Kbd> <b>{l.name}</b><div className="small" style={{ opacity: 0.8, fontWeight: 400 }}>{l.definition}</div>
                </button>
              );
            })}
            <button className="opt" onClick={() => unit && (save(unit, []), setCur((c) => Math.min(c + 1, doc.units.length - 1)))}><Kbd>0</Kbd> <b>Fair</b> — no unfair category <span className="small" style={{ opacity: 0.8 }}>(and next)</span></button>
          </div>
        </Card>
        <div className="docwrap" style={{ maxHeight: "calc(100vh - 200px)", overflow: "auto", padding: 8 }}>
          {doc.units.map((u, k) => {
            const lab = doc.labels[u.i];
            return (
              <div key={u.i} ref={k === cur ? curRef : undefined} className={`unit-row${k === cur ? " cur" : ""}`} onClick={() => setCur(k)}>
                <div className="lbls">
                  {lab === undefined ? <Chip>–</Chip> : lab.length === 0 ? <Chip tone="good">fair</Chip> : lab.map((l) => <Chip key={l} tone="warn">{l + 1}</Chip>)}
                </div>
                <div>{doc.text.slice(u.start, u.end)}</div>
              </div>
            );
          })}
        </div>
        <Card title="Keys">
          <div className="col small" style={{ gap: 6 }}>
            <div><Kbd>1</Kbd>–<Kbd>8</Kbd> toggle a category</div>
            <div><Kbd>0</Kbd> fair, then next</div>
            <div><Kbd>Enter</Kbd> / <Kbd>j</Kbd> next · <Kbd>k</Kbd> previous</div>
            <div className="muted">Labels save instantly. A unit stays “–” until you label it or mark it fair — there are no silent defaults.</div>
            <div className="muted">Judge each sentence on its own wording, following the Lippi et al. guidelines; when unsure whether a clause is <i>potentially</i> unfair, apply the guideline definition, not your own view of fairness.</div>
          </div>
        </Card>
      </div>
    </div>
  );
}
