import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { ArrowLeft, Download, Plus, Trash2 } from "lucide-react";

import {
  AboutBox,
  Banner,
  Chip,
  Kbd,
  Panel,
  ProgressBar,
  Segmented,
  Spinner,
} from "@/components/annotate/ui";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { CompareMarks } from "@/components/annotate/CompareMarks";
import { Button } from "@/components/ui/button";
import { download, useLocalState, useWorkspaceKeys } from "@/hooks/use-annotate";
import { api } from "@/lib/api";
import {
  ANNOTATORS,
  KIND_LABEL,
  LABEL_EXAMPLE,
  countLabelled,
  firstUnlabelled,
  labelText,
  num,
  toggleLabel,
  type Annotator,
  type FreshAgreement,
  type FreshDoc,
  type FreshProgress,
  type LabelDef,
} from "@/lib/annotate";
import { FAMILY_COLOR } from "@/lib/review";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/language-context";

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
  const language = useLang();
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

  if (err && !prog)
    return (
      <Banner tone="bad">
        {t(language, "Could not load the Indian sample:")} {err}
      </Banner>
    );
  if (!prog) return <Spinner />;
  const targets = prog.targets;
  /** a category's name in the reader's language (the API sends English names in the tables) */
  const nameOf = (k: string) => {
    const l = labels.find((x) => x.name === k);
    return l ? labelText(language, l).name : k;
  };

  return (
    <div className="ann-page">
      <AboutBox title={t(language, "What is this page for?")}>
        <p>
          {t(
            language,
            "This page is not for checking your own contract. For that, use the Review page.",
          )}
        </p>
        <p>
          {t(
            language,
            "It is for making a small answer key. You read real Indian documents, such as the terms of an online shop or app, or a government contract (CPWD, MoRTH, GeM), and mark the sentences that contain one of eight kinds of unfair term.",
          )}
        </p>
        <p>
          {t(
            language,
            "As you mark, the app compares its checker with your marks. You can see the comparison at the bottom of this page and on the Results page.",
          )}
        </p>

        <p>
          {t(
            language,
            "Aim for about {docs} documents. A second person marks {second} of them, to see whether two people agree.",
            { docs: targets.docs, second: targets.second_annotator_docs },
          )}
        </p>
      </AboutBox>
      <div className="ann-row ann-wrap">
        <span className="ann-muted">{t(language, "You are")}</span>
        <Segmented
          label={t(language, "Annotator")}
          value={who}
          onChange={setWho}
          options={ANNOTATORS}
        />
        <Chip tone={prog.n_docs >= targets.docs ? "good" : "info"}>
          {t(language, "{done} / {total} documents", { done: prog.n_docs, total: targets.docs })}
        </Chip>
        {Object.entries(prog.docs_by_kind).map(([k, v]) => (
          <Chip key={k}>
            {t(language, KIND_LABEL[k] ?? k)}: {v}
          </Chip>
        ))}
        <div className="ann-right ann-row">
          <Button variant="outline" size="sm" onClick={() => setAdding(true)}>
            <Plus aria-hidden="true" /> {t(language, "Add a document")}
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
            <Download aria-hidden="true" /> {t(language, "Export labelled units")}
          </Button>
        </div>
      </div>
      {err && <Banner tone="bad">{t(language, err)}</Banner>}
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
          <Panel title={t(language, "Documents")}>
            {!prog.docs.length && (
              <div className="ann-empty">
                <strong>{t(language, "No documents yet")}</strong>
                {t(
                  language,
                  "Add a document: paste its text, say what kind it is, and give the source URL and date. Use the real, current text from the company or ministry website.",
                )}
              </div>
            )}
            {prog.docs.map((d) => (
              <div key={d.id} className="ann-doc-row">
                <div>
                  <b>{d.name}</b>
                  <div className="ann-muted ann-small">
                    {t(language, KIND_LABEL[d.kind] ?? d.kind)}
                    {d.region === "other" ? ` · ${t(language, "non-Indian")}` : ""} ·{" "}
                    {d.published || t(language, "no date")} ·{" "}
                    {t(language, "{n} unit|{n} units", { n: d.n_units })}
                  </div>
                </div>
                <div className="ann-doc-progress">
                  <div>
                    <span className="ann-muted">{t(language, "A1")}</span>
                    <ProgressBar
                      value={d.annotator1}
                      max={d.n_units}
                      label={t(language, "Annotator 1 on {name}", { name: d.name })}
                    />
                  </div>
                  <div>
                    <span className="ann-muted">{t(language, "A2")}</span>
                    <ProgressBar
                      value={d.annotator2}
                      max={d.n_units}
                      label={t(language, "Annotator 2 on {name}", { name: d.name })}
                    />
                  </div>
                </div>
                <div className="ann-row">
                  <Button variant="outline" size="sm" onClick={() => setDocId(d.id)}>
                    {t(language, "Label sentences")}
                  </Button>
                  <RemoveDocument
                    id={d.id}
                    name={d.name}
                    onRemoved={() => void refresh()}
                    onError={(m) => setErr(m)}
                  />
                </div>
              </div>
            ))}
          </Panel>
          <div className="ann-col">
            <Panel title={t(language, "Label counts (annotator 1)")}>
              <table className="ann-table">
                <tbody>
                  {Object.entries(prog.positives_by_label_a1).map(([k, v]) => (
                    <tr key={k}>
                      <td>{nameOf(k)}</td>
                      <td className="ann-n">{v}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="ann-small ann-muted">
                {t(
                  language,
                  "{n} units labelled. Rare types need enough positives to be evaluated: keep going until each has at least a handful.",
                  { n: prog.n_units_labelled_a1 },
                )}
              </p>
            </Panel>
            <Panel title={t(language, "Agreement between the two annotators")}>
              {agree?.per_label ? (
                <>
                  <div className="ann-small">
                    {t(language, "Any-unfair κ =")} <b>{num(agree.any_unfair_kappa)}</b> ·{" "}
                    {t(language, "{units} units, {n} document|{units} units, {n} documents", {
                      units: agree.n_units_both ?? 0,
                      n: agree.n_docs_both ?? 0,
                    })}
                  </div>
                  <table className="ann-table">
                    <thead>
                      <tr>
                        <th>{t(language, "Label")}</th>
                        <th className="ann-n">{t(language, "κ")}</th>
                        <th className="ann-n">{t(language, "positives A1 / A2")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {Object.entries(agree.per_label).map(([k, v]) => (
                        <tr key={k}>
                          <td>{nameOf(k)}</td>
                          <td className="ann-n">{num(v.kappa)}</td>
                          <td className="ann-n ann-muted">
                            {v.positives_a1} / {v.positives_a2}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {agree.note && <p className="ann-small ann-muted">{t(language, agree.note)}</p>}
                </>
              ) : (
                <div className="ann-small ann-muted">
                  {t(
                    language,
                    "Appears once both annotators have labelled the same units ({n} so far).",
                    { n: agree?.n_units_both ?? 0 },
                  )}
                </div>
              )}
            </Panel>
          </div>
        </div>
      )}
      {!docId && (
        <CompareMarks
          annotator={who}
          refreshKey={prog.docs.reduce((s, d) => s + d.annotator1 + d.annotator2, 0)}
        />
      )}
    </div>
  );
}

/** Take a wrongly added document (and the marks on it) out of the sample. Asks first: it cannot be undone. */
function RemoveDocument({
  id,
  name,
  onRemoved,
  onError,
}: {
  id: string;
  name: string;
  onRemoved: () => void;
  onError: (message: string) => void;
}) {
  const language = useLang();
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          title={t(language, "Remove {name}", { name })}
          aria-label={t(language, "Remove {name}", { name })}
        >
          <Trash2 aria-hidden="true" />
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t(language, "Remove this document?")}</AlertDialogTitle>
          <AlertDialogDescription>
            {t(
              language,
              "This removes “{name}” and every mark made on it, by both people. You cannot undo this. Nothing else is affected.",
              { name },
            )}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{t(language, "Keep it")}</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              void api
                .del(`/fresh/docs/${encodeURIComponent(id)}`)
                .then(onRemoved)
                .catch((e: Error) => onError(t(language, e.message)));
            }}
          >
            {t(language, "Yes, remove it")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AddDocument({ onDone }: { onDone: (id?: string) => void }) {
  const language = useLang();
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
      title={t(language, "Add a document")}
      aside={
        <Button variant="ghost" size="sm" onClick={() => onDone()}>
          {t(language, "Cancel")}
        </Button>
      }
    >
      <div className="ann-grid2">
        <label className="ann-field">
          {t(language, "Name")}
          <input
            type="text"
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
            placeholder={t(language, "e.g. a food-delivery app’s Terms of Use, or CPWD GCC 2023")}
          />
        </label>
        <div className="ann-grid2">
          <label className="ann-field">
            {t(language, "Published or last updated")}
            <input
              type="text"
              value={f.published}
              onChange={(e) => setF({ ...f, published: e.target.value })}
              placeholder="2026-01-15"
            />
          </label>
          <label className="ann-field">
            {t(language, "Source URL")}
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
        <span className="ann-muted">{t(language, "Kind")}</span>
        <Segmented
          label={t(language, "Document kind")}
          value={f.kind}
          onChange={(v) => setF({ ...f, kind: v })}
          options={Object.entries(KIND_LABEL).map(([value, label]) => ({ value, label }))}
        />
        <span className="ann-muted">{t(language, "Operates in")}</span>
        <Segmented
          label={t(language, "Region")}
          value={f.region}
          onChange={(v) => setF({ ...f, region: v })}
          options={[
            { value: "india", label: "India" },
            { value: "other", label: "Elsewhere" },
          ]}
        />
      </div>
      <label className="ann-field">
        {t(language, "Full text")}
        <textarea
          rows={8}
          value={f.text}
          onChange={(e) => setF({ ...f, text: e.target.value })}
          placeholder={t(
            language,
            "Paste the whole document as published. It should not be one of the 50 services in the public Unfair-ToS set, and should not be edited or summarised.",
          )}
        />
      </label>
      {err && <Banner tone="bad">{t(language, err)}</Banner>}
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
              setErr(t(language, (e as Error).message));
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy ? t(language, "Adding…") : t(language, "Add and segment")}
        </Button>
        <span className="ann-small ann-muted">
          {f.text.length < 500
            ? t(language, "{n} of at least 500 characters.", { n: f.text.length })
            : t(
                language,
                "The text is segmented the same way as everywhere else; offsets are exact.",
              )}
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
  const language = useLang();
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
        setErr(t(language, "Not saved: {why}", { why: t(language, (e as Error).message) }));
        void load(); // show what the server really has, not what we hoped
      }
    },
    [who, docId, load, language],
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
          <ArrowLeft aria-hidden="true" /> {t(language, "Documents")}
        </Button>
        <b>{doc.name}</b>
        <span className="ann-muted ann-small">
          {t(language, "{done} / {total} units labelled", { done, total: doc.units.length })}
        </span>
        <div className="ann-grow">
          <ProgressBar value={done} max={doc.units.length} label={t(language, "Units labelled")} />
        </div>
      </div>
      {err && <Banner tone="bad">{t(language, err)}</Banner>}
      <div className="ann-fresh-grid">
        <Panel title={t(language, "Categories")}>
          <div className="ann-col">
            {labels.map((l) => {
              const on = (here ?? []).includes(l.i);
              const color = FAMILY_COLOR[CATEGORY_FAMILY[l.i] ?? ""] ?? "#8c2f39";
              const text = labelText(language, l);
              const example = LABEL_EXAMPLE[l.name];
              return (
                <button
                  key={l.i}
                  type="button"
                  aria-pressed={on}
                  className="ann-opt"
                  style={{ ["--cat" as string]: color } as CSSProperties}
                  onClick={() => unit && void save(unit.i, toggleLabel(here, l.i))}
                >
                  <Kbd>{l.i + 1}</Kbd> <b>{text.name}</b>
                  <span className="ann-small">{text.definition}</span>
                  {example && (
                    <span className="ann-example">
                      {t(language, "What it can look like:")} “{example}”
                    </span>
                  )}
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
              <Kbd>0</Kbd> <b>{t(language, "Fair")}</b> {t(language, "— no unfair category")}{" "}
              <span className="ann-small">{t(language, "(then next)")}</span>
            </button>
          </div>
        </Panel>
        <div className="ann-units" aria-label={t(language, "Document units")}>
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
                    <Chip tone="good">{t(language, "fair")}</Chip>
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
        <Panel title={t(language, "Keys")}>
          <div className="ann-col ann-small">
            <div>
              <Kbd>1</Kbd>–<Kbd>8</Kbd> {t(language, "toggle a category")}
            </div>
            <div>
              <Kbd>0</Kbd> {t(language, "fair, then next")}
            </div>
            <div>
              <Kbd>{t(language, "Enter")}</Kbd> / <Kbd>j</Kbd> {t(language, "next")} · <Kbd>k</Kbd>{" "}
              {t(language, "previous")}
            </div>
            <div className="ann-muted">
              {t(
                language,
                "Labels save instantly. A unit stays “–” until you label it or mark it fair: there are no silent defaults.",
              )}
            </div>
            <div className="ann-muted">
              {t(
                language,
                "Judge each sentence on its own wording, following the Lippi et al. guidelines. When unsure whether a clause is potentially unfair, apply the guideline definition, not your own view of fairness.",
              )}
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
