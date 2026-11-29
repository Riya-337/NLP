import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Download, Plus } from "lucide-react";

import {
  Banner,
  Chip,
  Kbd,
  Panel,
  ProgressBar,
  Segmented,
  Spinner,
} from "@/components/annotate/ui";
import { Button } from "@/components/ui/button";
import { download, useLocalState, useWorkspaceKeys } from "@/hooks/use-annotate";
import { api } from "@/lib/api";
import {
  ANNOTATORS,
  KIND_LABEL,
  countLabelled,
  firstUnlabelled,
  num,
  toggleLabel,
  type Annotator,
  type FreshAgreement,
  type FreshDoc,
  type FreshProgress,
  type LabelDef,
} from "@/lib/annotate";
import { FAMILY_COLOR } from "@/lib/review";

// the eight Unfair-ToS categories, grouped into the same risk families as the rest of the app
const CATEGORY_FAMILY = [
  "liability_shifting",
  "exit_restriction",
  "unilateral_power",
  "unilateral_power",
  "unilateral_power",
  "dispute_capture",
  "dispute_capture",
  "dispute_capture",
];

/** Label the Indian sample: split each document into units, tick which of the eight categories a unit belongs to (or mark it fair). */
export function FreshWorkspace({ onChange }: { onChange?: () => void }) {
  const [who, setWho] = useLocalState<Annotator>("crisk.fresh.annotator", "annotator1");
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange; // the page header's document count follows what is saved here
  });
  const [labels, setLabels] = useState<LabelDef[]>([]);
  const [prog, setProg] = useState<FreshProgress | null>(null);
  const [agree, setAgree] = useState<FreshAgreement | null>(null);
  const [docId, setDocId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [err, setErr] = useState("");

  const refresh = useCallback(async () => {
    try {
      const [p, a] = await Promise.all([
        api.get<FreshProgress>("/fresh/docs"),
        api.get<FreshAgreement>("/fresh/agreement"),
      ]);
      setProg(p);
      setAgree(a);
      setErr("");
      changed.current?.();
    } catch (e) {
      setErr((e as Error).message);
    }
  }, []);
  useEffect(() => {
    api
      .get<{ labels: LabelDef[] }>("/fresh/meta")
      .then((m) => setLabels(m.labels))
      .catch((e: Error) => setErr(e.message));
    void refresh();
  }, [refresh]);

  if (err && !prog) return <Banner tone="bad">Could not load the Indian sample: {err}</Banner>;
  if (!prog) return <Spinner />;
  const t = prog.targets;

  return (
    <div className="ann-page">
      <p className="ann-lede">
        The models here learned from English-language Terms of Service and commercial contracts,
        mostly US and EU text. To measure what that costs on Indian documents, label about {t.docs}{" "}
        of them with the eight categories (Lippi et al. 2019 guidelines): the consumer Terms of
        Service of platforms that operate in India and, where you can find them, a few{" "}
        <b>government model contracts</b> (CPWD, MoRTH or GeM general conditions). A second
        annotator labels {t.second_annotator_docs} of them so agreement can be reported. The gap
        between the public test set and this sample is the finding.
      </p>
      <div className="ann-row ann-wrap">
        <span className="ann-muted">You are</span>
        <Segmented label="Annotator" value={who} onChange={setWho} options={ANNOTATORS} />
        <Chip tone={prog.n_docs >= t.docs ? "good" : "info"}>
          {prog.n_docs} / {t.docs} documents
        </Chip>
        {Object.entries(prog.docs_by_kind).map(([k, v]) => (
          <Chip key={k}>
            {KIND_LABEL[k] ?? k}: {v}
          </Chip>
        ))}
        <div className="ann-right ann-row">
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" /> Add a document
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={async () => {
              try {
                download(
                  "indian_sample.json",
                  JSON.stringify(await api.get("/fresh/export"), null, 1),
                  "application/json",
                );
              } catch (e) {
                setErr((e as Error).message);
              }
            }}
          >
            <Download aria-hidden="true" /> Export labelled units
          </Button>
        </div>
      </div>
      {err && <Banner tone="bad">{err}</Banner>}
      {adding && (
        <AddDocument
          onDone={(id) => {
            setAdding(false);
            void refresh();
            if (id) setDocId(id);
          }}
        />
      )}
      {docId ? (
        <Workspace
          docId={docId}
          who={who}
          labels={labels}
          onBack={() => {
            setDocId(null);
            void refresh();
          }}
        />
      ) : (
        <div className="ann-grid2">
          <Panel title="Documents">
            {!prog.docs.length && (
              <div className="ann-empty">
                <strong>No documents yet</strong>
                Add a document: paste its text, say what kind it is, and give the source URL and
                date. Use the real, current text from the company or ministry website.
              </div>
            )}
            {prog.docs.map((d) => (
              <div key={d.id} className="ann-doc-row">
                <div>
                  <b>{d.name}</b>
                  <div className="ann-muted ann-small">
                    {KIND_LABEL[d.kind] ?? d.kind}
                    {d.region === "other" ? " · non-Indian" : ""} · {d.published || "no date"} ·{" "}
                    {d.n_units} units
                  </div>
                </div>
                <div className="ann-doc-progress">
                  <div>
                    <span className="ann-muted">A1</span>
                    <ProgressBar
                      value={d.annotator1}
                      max={d.n_units}
                      label={`Annotator 1 on ${d.name}`}
                    />
                  </div>
                  <div>
                    <span className="ann-muted">A2</span>
                    <ProgressBar
                      value={d.annotator2}
                      max={d.n_units}
                      label={`Annotator 2 on ${d.name}`}
                    />
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={() => setDocId(d.id)}>
                  Annotate
                </Button>
              </div>
            ))}
          </Panel>
          <div className="ann-col">
            <Panel title="Label counts (annotator 1)">
              <table className="ann-table">
                <tbody>
                  {Object.entries(prog.positives_by_label_a1).map(([k, v]) => (
                    <tr key={k}>
                      <td>{k}</td>
                      <td className="ann-n">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="ann-small ann-muted">
                {prog.n_units_labelled_a1} units labelled. Rare types need enough positives to be
                evaluated: keep going until each has at least a handful.
              </p>
            </Panel>
            <Panel title="Agreement between the two annotators">
              {agree?.per_label ? (
                <>
                  <div className="ann-small">
                    Any-unfair κ = <b>{num(agree.any_unfair_kappa)}</b> · {agree.n_units_both}{" "}
                    units, {agree.n_docs_both} documents
                  </div>
                  <table className="ann-table">
                    <thead>
                      <tr>
                        <th>Label</th>
                        <th className="ann-n">κ</th>
                        <th className="ann-n">positives A1 / A2</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(agree.per_label).map(([k, v]) => (
                        <tr key={k}>
                          <td>{k}</td>
                          <td className="ann-n">{num(v.kappa)}</td>
                          <td className="ann-n ann-muted">
                            {v.positives_a1} / {v.positives_a2}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {agree.note && <p className="ann-small ann-muted">{agree.note}</p>}
                </>
              ) : (
                <div className="ann-small ann-muted">
                  Appears once both annotators have labelled the same units (
                  {agree?.n_units_both ?? 0} so far).
                </div>
              )}
            </Panel>
            <Panel title="Then evaluate the systems">
              <p className="ann-small">
                When about {t.docs} documents are labelled, run this (CPU only, a minute or two):
              </p>
              <code className="ann-code">python -m src.experiments.fresh_eval</code>
              <p className="ann-small ann-muted">
                It writes the public-split versus Indian-sample comparison to the Results page.
                These documents are held out entirely and never used for tuning. Per-type numbers
                rest on a handful of documents: read them as descriptive.
              </p>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}

function AddDocument({ onDone }: { onDone: (id?: string) => void }) {
  const [f, setF] = useState({
    name: "",
    source_url: "",
    published: "",
    text: "",
    kind: "consumer-tos",
    region: "india",
  });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Panel
      title="Add a document"
      aside={
        <Button variant="ghost" size="sm" onClick={() => onDone()}>
          Cancel
        </Button>
      }
    >
      <div className="ann-grid2">
        <label className="ann-field">
          Name
          <input
            type="text"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            placeholder="e.g. a food-delivery app’s Terms of Use, or CPWD GCC 2023"
          />
        </label>
        <div className="ann-grid2">
          <label className="ann-field">
            Published or last updated
            <input
              type="text"
              value={f.published}
              onChange={(e) => setF({ ...f, published: e.target.value })}
              placeholder="2026-01-15"
            />
          </label>
          <label className="ann-field">
            Source URL
            <input
              type="text"
              value={f.source_url}
              onChange={(e) => setF({ ...f, source_url: e.target.value })}
              placeholder="https://…"
            />
          </label>
        </div>
      </div>
      <div className="ann-row ann-wrap">
        <span className="ann-muted">Kind</span>
        <Segmented
          label="Document kind"
          value={f.kind}
          onChange={(v) => setF({ ...f, kind: v })}
          options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))}
        />
        <span className="ann-muted">Operates in</span>
        <Segmented
          label="Region"
          value={f.region}
          onChange={(v) => setF({ ...f, region: v })}
          options={[
            { value: "india", label: "India" },
            { value: "other", label: "Elsewhere" },
          ]}
        />
      </div>
      <label className="ann-field">
        Full text
        <textarea
          rows={8}
          value={f.text}
          onChange={(e) => setF({ ...f, text: e.target.value })}
          placeholder="Paste the whole document as published. It should not be one of the 50 services in the public Unfair-ToS set, and should not be edited or summarised."
        />
      </label>
      {err && <Banner tone="bad">{err}</Banner>}
      <div className="ann-row">
        <Button
          disabled={busy || f.text.length < 500 || !f.name.trim()}
          onClick={async () => {
            setBusy(true);
            setErr("");
            try {
              const d = await api.post<{ id: string }>("/fresh/docs", f);
              onDone(d.id);
            } catch (e) {
              setErr((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? "Adding…" : "Add and segment"}
        </Button>
        <span className="ann-small ann-muted">
          {f.text.length < 500
            ? `${f.text.length} of at least 500 characters.`
            : "The text is segmented the same way as everywhere else; offsets are exact."}
        </span>
      </div>
    </Panel>
  );
}

function Workspace({
  docId,
  who,
  labels,
  onBack,
}: {
  docId: string;
  who: Annotator;
  labels: LabelDef[];
  onBack: () => void;
}) {
  const [doc, setDoc] = useState<FreshDoc | null>(null);
  const [cur, setCur] = useState(0);
  const [err, setErr] = useState("");
  const curRef = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    try {
      const d = await api.get<FreshDoc>(`/fresh/docs/${docId}?annotator=${who}`);
      setDoc(d);
      setCur(firstUnlabelled(d.units, d.labels));
      setErr("");
    } catch (e) {
      setErr((e as Error).message);
    }
  }, [docId, who]);
  useEffect(() => {
    setDoc(null);
    void load();
  }, [load]);
  useEffect(() => {
    curRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [cur]);

  const save = useCallback(
    async (unit: number, next: number[]) => {
      setDoc((d) => d && { ...d, labels: { ...d.labels, [String(unit)]: next } });
      try {
        await api.post("/fresh/label", { annotator: who, doc_id: docId, unit, labels: next });
      } catch (e) {
        setErr(`Not saved: ${(e as Error).message}`);
        void load(); // show what the server really has, not what we hoped
      }
    },
    [who, docId, load],
  );

  const last = (doc?.units.length ?? 1) - 1;
  useWorkspaceKeys((e) => {
    const u = doc?.units[cur];
    if (!doc || !u) return;
    const have = doc.labels[String(u.i)];
    if (/^[1-8]$/.test(e.key)) void save(u.i, toggleLabel(have, Number(e.key) - 1));
    else if (e.key === "0") {
      void save(u.i, []);
      setCur((c) => Math.min(c + 1, last));
    } else if (e.key === "Enter" || e.key === "ArrowDown" || e.key === "j") {
      e.preventDefault();
      if (have === undefined) void save(u.i, []);
      setCur((c) => Math.min(c + 1, last));
    } else if (e.key === "ArrowUp" || e.key === "k") {
      e.preventDefault();
      setCur((c) => Math.max(c - 1, 0));
    }
  });

  const done = useMemo(() => (doc ? countLabelled(doc.units, doc.labels) : 0), [doc]);
  if (!doc) return err ? <Banner tone="bad">{err}</Banner> : <Spinner />;
  const unit = doc.units[cur];
  const here = unit ? doc.labels[String(unit.i)] : undefined;

  return (
    <div>
      <div className="ann-row ann-wrap">
        <Button variant="outline" size="sm" onClick={onBack}>
          <ArrowLeft aria-hidden="true" /> Documents
        </Button>
        <b>{doc.name}</b>
        <span className="ann-muted ann-small">
          {done} / {doc.units.length} units labelled
        </span>
        <div className="ann-grow">
          <ProgressBar value={done} max={doc.units.length} label="Units labelled" />
        </div>
      </div>
      {err && <Banner tone="bad">{err}</Banner>}
      <div className="ann-fresh-grid">
        <Panel title="Categories">
          <div className="ann-col">
            {labels.map((l) => {
              const on = (here ?? []).includes(l.i);
              const color = FAMILY_COLOR[CATEGORY_FAMILY[l.i] ?? ""] ?? "#8c2f39";
              return (
                <button
                  key={l.i}
                  type="button"
                  aria-pressed={on}
                  className="ann-opt"
                  style={{ ["--cat" as string]: color } as CSSProperties}
                  onClick={() => unit && void save(unit.i, toggleLabel(here, l.i))}
                >
                  <Kbd>{l.i + 1}</Kbd> <b>{l.name}</b>
                  <span className="ann-small">{l.definition}</span>
                </button>
              );
            })}
            <button
              type="button"
              className="ann-opt"
              aria-pressed={here !== undefined && here.length === 0}
              onClick={() => {
                if (!unit) return;
                void save(unit.i, []);
                setCur((c) => Math.min(c + 1, last));
              }}
            >
              <Kbd>0</Kbd> <b>Fair</b> — no unfair category{" "}
              <span className="ann-small">(then next)</span>
            </button>
          </div>
        </Panel>
        <div className="ann-units" aria-label="Document units">
          {doc.units.map((u, k) => {
            const lab = doc.labels[String(u.i)];
            return (
              <div
                key={u.i}
                ref={k === cur ? curRef : undefined}
                className={`ann-unit${k === cur ? " ann-cur" : ""}`}
                role="button"
                tabIndex={0}
                aria-current={k === cur ? "true" : undefined}
                onClick={() => setCur(k)}
                onKeyDown={(e) => {
                  if (e.key === " ") {
                    e.preventDefault();
                    setCur(k);
                  }
                }}
              >
                <div className="ann-unit-labels">
                  {lab === undefined ? (
                    <Chip>–</Chip>
                  ) : lab.length === 0 ? (
                    <Chip tone="good">fair</Chip>
                  ) : (
                    lab.map((x) => (
                      <Chip key={x} tone="warn">
                        {x + 1}
                      </Chip>
                    ))
                  )}
                </div>
                <div>{doc.text.slice(u.start, u.end)}</div>
              </div>
            );
          })}
        </div>
        <Panel title="Keys">
          <div className="ann-col ann-small">
            <div>
              <Kbd>1</Kbd>–<Kbd>8</Kbd> toggle a category
            </div>
            <div>
              <Kbd>0</Kbd> fair, then next
            </div>
            <div>
              <Kbd>Enter</Kbd> / <Kbd>j</Kbd> next · <Kbd>k</Kbd> previous
            </div>
            <div className="ann-muted">
              Labels save instantly. A unit stays “–” until you label it or mark it fair: there are
              no silent defaults.
            </div>
            <div className="ann-muted">
              Judge each sentence on its own wording, following the Lippi et al. guidelines. When
              unsure whether a clause is <i>potentially</i> unfair, apply the guideline definition,
              not your own view of fairness.
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
