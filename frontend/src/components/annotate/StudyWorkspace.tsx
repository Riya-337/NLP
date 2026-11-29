import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";

import { Banner, Chip, Markdown, Panel, ProgressBar, Spinner } from "@/components/annotate/ui";
import { StudyAnnotate } from "@/components/annotate/StudyAnnotate";
import { Adjudicate, Agreement, StudyResults } from "@/components/annotate/StudyReview";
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
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { num, type StudyState } from "@/lib/annotate";

type Tab = "overview" | "codebook" | "annotate" | "agreement" | "adjudicate" | "results";
const TABS: [Tab, string][] = [
  ["overview", "Protocol"],
  ["codebook", "Codebook"],
  ["annotate", "Annotate"],
  ["agreement", "Agreement"],
  ["adjudicate", "Adjudicate"],
  ["results", "Results (unblinds)"],
];

/** The blinded manual faithfulness study: does each explanation follow from the span it points at? Protocol, codebook, annotation, agreement, adjudication, results. */
export function StudyWorkspace() {
  const [tab, setTab] = useState<Tab>("overview");
  const [state, setState] = useState<StudyState | null>(null);
  const [err, setErr] = useState("");
  const refresh = useCallback(
    () =>
      api
        .get<StudyState>("/study/state")
        .then((s) => {
          setState(s);
          setErr("");
        })
        .catch((e: Error) => setErr(e.message)),
    [],
  );
  useEffect(() => {
    void refresh();
  }, [refresh]);

  if (err && !state) return <Banner tone="bad">Could not load the study: {err}</Banner>;
  if (!state) return <Spinner label="Loading the study…" />;
  return (
    <div className="ann-page">
      <p className="ann-lede">
        Does the explanation <i>follow from</i> the highlighted span? Automatic metrics cannot
        answer that, so this is a small, blinded annotation study with a frozen codebook, a pilot
        gate and adjudication.
      </p>
      <div className="ann-tabs" role="tablist" aria-label="Study steps">
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>
      {tab === "overview" && <Overview state={state} refresh={refresh} go={setTab} />}
      {tab === "codebook" && <Codebook />}
      {tab === "annotate" && <StudyAnnotate state={state} refresh={refresh} />}
      {tab === "agreement" && <Agreement refresh={refresh} />}
      {tab === "adjudicate" && <Adjudicate />}
      {tab === "results" && <StudyResults />}
    </div>
  );
}

function Overview({
  state,
  refresh,
  go,
}: {
  state: StudyState;
  refresh: () => Promise<void>;
  go: (t: Tab) => void;
}) {
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const act = async (path: string, label: string) => {
    setBusy(label);
    setMsg(null);
    try {
      await api.post(path, {});
      setMsg({ tone: "good", text: `${label}: done.` });
      await refresh();
    } catch (e) {
      setMsg({ tone: "bad", text: (e as Error).message });
    } finally {
      setBusy("");
    }
  };
  const cb = state.codebook;
  const gate = state.gate;
  const steps: { done: boolean; title: string; body: string; action?: React.ReactNode }[] = [
    {
      done: cb.frozen && !cb.modified_since_freeze,
      title: "Freeze the codebook",
      body: "Written before any result is seen, hashed, and tamper-evident. This cannot be undone: freeze only when the codebook is final.",
      action: !cb.frozen && (
        <Confirm
          trigger="Freeze codebook v1.0"
          title="Freeze the codebook?"
          body="Freezing fixes the codebook’s wording and records its hash. Any later edit is then shown as “modified after freeze”. Do this only when the codebook is final and before anyone annotates."
          confirm="Freeze it"
          disabled={!!busy}
          onConfirm={() => void act("/study/freeze", "Freeze")}
        />
      ),
    },
    {
      done: state.built,
      title: "Draw the blinded sample",
      body: "TF-IDF versus Legal-BERT, 25 each: 13 true positives, 8 false positives, 4 rare-label; fixed seed; plus 10 pilot items. About 40% come from your Indian sample once it is annotated.",
      action: cb.frozen && !state.built && (
        <Confirm
          trigger="Build sample"
          title="Draw the blinded sample?"
          body="This draws the study items with the fixed seed and writes the blinded item list and the answer key. Do it once, after the Indian sample is annotated if you want Indian items in the study."
          confirm="Draw the sample"
          disabled={!!busy}
          onConfirm={() => void act("/study/build", "Build sample")}
        />
      ),
    },
    {
      done: !!gate?.passed,
      title: "Pilot: both annotators, 10 items",
      body: `Krippendorff α on axis 3 must reach ${gate?.threshold ?? 0.6} (or be overridden with a recorded reason). With only 10 items α is noisy: treat a miss as a prompt to re-read the codebook together, not as a verdict.`,
      action: state.built && (
        <Button size="sm" variant="outline" onClick={() => go("annotate")}>
          Annotate
        </Button>
      ),
    },
    {
      done: false,
      title: "Main round",
      body: "Both annotate a 20-item overlap; the other 30 are split between the two annotators. About 45 items each. No skipping; forced completion.",
    },
    {
      done: false,
      title: "Adjudicate",
      body: "Resolve disagreements by discussion; the rule is recorded per item. Agreement is reported before and after.",
      action: state.built && (
        <Button size="sm" variant="outline" onClick={() => go("adjudicate")}>
          Open queue
        </Button>
      ),
    },
    {
      done: false,
      title: "Unblind and analyse",
      body: "Faithfulness rate per system with intervals, the true-positive / false-positive / rare breakdown, the error taxonomy, and the link to the automatic metrics.",
      action: state.built && (
        <Button size="sm" variant="outline" onClick={() => go("results")}>
          Results
        </Button>
      ),
    },
  ];
  return (
    <div className="ann-grid2">
      <Panel title="Protocol">
        <ol className="ann-steps">
          {steps.map((s, i) => (
            <li key={s.title}>
              <span className={`ann-step-dot${s.done ? " ann-done" : ""}`}>
                {s.done ? <Check aria-hidden="true" /> : i + 1}
              </span>
              <div>
                <b>{s.title}</b>
                <div className="ann-small ann-muted">{s.body}</div>
              </div>
              {s.action}
            </li>
          ))}
        </ol>
        {msg && <Banner tone={msg.tone}>{msg.text}</Banner>}
      </Panel>
      <div className="ann-col">
        <Panel title="Status">
          <div className="ann-col">
            <div className="ann-row ann-wrap">
              <b>Codebook</b>
              {cb.frozen ? (
                <Chip tone={cb.modified_since_freeze ? "bad" : "good"}>
                  {cb.modified_since_freeze ? "MODIFIED after freeze" : `frozen · v${cb.version}`}
                </Chip>
              ) : (
                <Chip tone="warn">not frozen</Chip>
              )}
              <span className="ann-mono ann-small ann-muted">{cb.hash.slice(0, 16)}…</span>
            </div>
            {cb.frozen && (
              <div className="ann-small ann-muted">
                Frozen at {cb.frozen_at?.replace("T", " ")}. Any later edit changes the hash and is
                shown here.
              </div>
            )}
            {state.built && state.plan ? (
              <>
                <div className="ann-row ann-wrap">
                  <b>Sample</b>
                  <Chip tone="good">
                    {state.plan.n_main} main + {state.plan.n_pilot} pilot
                  </Chip>
                  <span className="ann-small ann-muted">
                    seed {state.plan.seed} · {state.plan.systems.join(", ")}
                  </span>
                  {Object.entries(state.plan.n_by_data).map(([k, v]) => (
                    <Chip key={k}>
                      {k === "indian-sample"
                        ? "Indian sample"
                        : k === "unfair-tos"
                          ? "Unfair-ToS test"
                          : k}
                      : {v}
                    </Chip>
                  ))}
                </div>
                {Object.keys(state.plan.shortfalls).length > 0 && (
                  <Banner tone="warn">
                    Shortfalls:{" "}
                    {Object.entries(state.plan.shortfalls)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join("; ")}
                  </Banner>
                )}
                {state.progress &&
                  (["annotator1", "annotator2"] as const).map((a) => (
                    <div key={a}>
                      <div className="ann-row ann-small">
                        <b>{a === "annotator1" ? "Annotator 1" : "Annotator 2"}</b>
                        <span className="ann-muted">
                          {state.progress?.[a].done}/{state.progress?.[a].total}
                        </span>
                      </div>
                      <ProgressBar
                        value={state.progress?.[a].done ?? 0}
                        max={state.progress?.[a].total ?? 1}
                        label={`${a} progress`}
                      />
                    </div>
                  ))}
                {gate && (
                  <div className="ann-row">
                    <b>Pilot gate</b>
                    {gate.passed ? (
                      <Chip tone="good">passed · α = {num(gate.alpha)}</Chip>
                    ) : gate.override ? (
                      <Chip tone="warn">overridden</Chip>
                    ) : (
                      <Chip>
                        {gate.n}/{gate.needed} paired
                        {gate.alpha != null ? ` · α = ${num(gate.alpha)}` : ""}
                      </Chip>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="ann-small ann-muted">
                No sample yet. The sampler reads candidate predictions from{" "}
                <code>reports/runs/&lt;system&gt;/utos_flagged.jsonl</code>, produced on CPU by{" "}
                <code>python -m src.experiments.collect_utos_preds</code>. Annotate the Indian
                sample first if you want Indian items in the study.
              </div>
            )}
          </div>
        </Panel>
        <Panel title="Why this design">
          <ul className="ann-small ann-list">
            <li>
              <b>Blinded:</b> annotators never see which system wrote an explanation, its
              confidence, or the gold label; the key stays on the server until you open Results.
            </li>
            <li>
              <b>n = 25 per system</b> gives roughly a ±20-point interval on a proportion: enough to
              see a gap of 30 points or more, not a small one. This is a college-scale study and the
              write-up should say so.
            </li>
            <li>
              <b>Pilot gate:</b> a codebook two people cannot apply consistently measures the
              codebook, not the systems.
            </li>
            <li>
              <b>Expertise:</b> non-lawyers can judge{" "}
              <i>does the explanation follow from the span</i> (logic); they cannot judge{" "}
              <i>is this clause unfair</i>. Only the former is measured.
            </li>
          </ul>
        </Panel>
      </div>
    </div>
  );
}

/** A button that asks first: used for the two protocol steps that cannot be taken back. */
function Confirm({
  trigger,
  title,
  body,
  confirm,
  disabled,
  onConfirm,
}: {
  trigger: string;
  title: string;
  body: string;
  confirm: string;
  disabled: boolean;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button size="sm" disabled={disabled}>
          {trigger}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Not yet</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Codebook() {
  const [cb, setCb] = useState<{
    markdown: string;
    hash: string;
    frozen: boolean;
    modified_since_freeze?: boolean;
  } | null>(null);
  const [err, setErr] = useState("");
  useEffect(() => {
    api
      .get<NonNullable<typeof cb>>("/study/codebook")
      .then(setCb)
      .catch((e: Error) => setErr(e.message));
  }, []);
  if (err) return <Banner tone="bad">{err}</Banner>;
  if (!cb) return <Spinner />;
  return (
    <Panel
      title="Codebook"
      aside={
        <span className="ann-mono ann-small">
          sha256 {cb.hash.slice(0, 24)}…{" "}
          {cb.frozen
            ? cb.modified_since_freeze
              ? "· MODIFIED since freeze"
              : "· frozen"
            : "· not frozen"}
        </span>
      }
    >
      <Markdown src={cb.markdown} />
    </Panel>
  );
}
