import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";

import {
  AboutBox,
  Banner,
  Chip,
  Markdown,
  Panel,
  ProgressBar,
  Spinner,
} from "@/components/annotate/ui";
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
import { CODEBOOK } from "@/lib/codebook-i18n";
import { LANG_CODE, t } from "@/lib/i18n";
import { useLang } from "@/lib/language-context";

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
  const language = useLang();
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

  if (err && !state)
    return (
      <Banner tone="bad">
        {t(language, "Could not load the study:")} {t(language, err)}
      </Banner>
    );
  if (!state) return <Spinner label={t(language, "Loading the study…")} />;
  return (
    <div className="ann-page">
      <AboutBox title={t(language, "What is this page for?")}>
        <p>
          {t(
            language,
            "This is a small study for the project report. It asks one question: does each plain-language reason really follow from the exact words of the clause it points at? Automatic scores cannot answer that, so two people rate it by hand.",
          )}
        </p>
        <p>
          {t(
            language,
            "The two people do not know which tool wrote each reason. This is called “blinded”: it stops them from favouring a tool.",
          )}
        </p>

        <p>
          {t(
            language,
            "Step 1 below, “Freeze the codebook”, locks the rating rules before anyone rates, so the rules cannot be changed quietly later. It affects only this study, not the contract checker.",
          )}
        </p>
      </AboutBox>
      <div className="ann-tabs" role="tablist" aria-label={t(language, "Study steps")}>
        {TABS.map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>
            {t(language, label)}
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
  const language = useLang();
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const act = async (path: string, label: string) => {
    setBusy(label);
    setMsg(null);
    try {
      await api.post(path, {});
      setMsg({ tone: "good", text: t(language, "{what}: done.", { what: t(language, label) }) });
      await refresh();
    } catch (e) {
      setMsg({ tone: "bad", text: t(language, (e as Error).message) });
    } finally {
      setBusy("");
    }
  };
  const cb = state.codebook;
  const gate = state.gate;
  const steps: { done: boolean; title: string; body: string; action?: React.ReactNode }[] = [
    {
      done: cb.frozen && !cb.modified_since_freeze,
      title: t(language, "Freeze the codebook"),
      body: t(
        language,
        "The codebook is the rulebook that the raters follow. Freezing saves a fingerprint of it, with the date, so nobody can quietly change the rules after seeing results. You cannot undo it from the app, so freeze only when the rules are final. It affects only this study, not the contract checker.",
      ),
      action: !cb.frozen && (
        <Confirm
          trigger={t(language, "Freeze codebook v1.0")}
          title={t(language, "Freeze the codebook?")}
          body={t(
            language,
            "Freezing saves a fingerprint (hash) of the codebook, with today’s date, in the file data/annotations/study/codebook.lock.json. After that, any edit to the codebook is shown as “modified after freeze”. You cannot undo this from the app. It affects only this study, not the contract checker or any other page. Do it once, when the codebook is final and before anyone rates.",
          )}
          confirm={t(language, "Freeze it")}
          disabled={!!busy}
          onConfirm={() => void act("/study/freeze", "Freeze")}
        />
      ),
    },
    {
      done: state.built,
      title: t(language, "Draw the blinded sample"),
      body: t(
        language,
        "TF-IDF versus Legal-BERT, 25 each: 13 true positives, 8 false positives, 4 rare-label; fixed seed; plus 10 pilot items. About 40% come from your Indian sample once it is annotated.",
      ),
      action: cb.frozen && !state.built && (
        <Confirm
          trigger={t(language, "Build sample")}
          title={t(language, "Draw the blinded sample?")}
          body={t(
            language,
            "This draws the study items with the fixed seed and writes the blinded item list and the answer key. Do it once, after the Indian sample is annotated if you want Indian items in the study.",
          )}
          confirm={t(language, "Draw the sample")}
          disabled={!!busy}
          onConfirm={() => void act("/study/build", "Build sample")}
        />
      ),
    },
    {
      done: !!gate?.passed,
      title: t(language, "Pilot: both annotators, 10 items"),
      body: t(
        language,
        "Krippendorff α on axis 3 must reach {threshold} (or be overridden with a recorded reason). With only 10 items α is noisy: treat a miss as a prompt to re-read the codebook together, not as a verdict.",
        { threshold: gate?.threshold ?? 0.6 },
      ),
      action: state.built && (
        <Button size="sm" variant="outline" onClick={() => go("annotate")}>
          {t(language, "Annotate")}
        </Button>
      ),
    },
    {
      done: false,
      title: t(language, "Main round"),
      body: t(
        language,
        "Both annotate a 20-item overlap; the other 30 are split between the two annotators. About 45 items each. No skipping; forced completion.",
      ),
    },
    {
      done: false,
      title: t(language, "Adjudicate"),
      body: t(
        language,
        "Resolve disagreements by discussion; the rule is recorded per item. Agreement is reported before and after.",
      ),
      action: state.built && (
        <Button size="sm" variant="outline" onClick={() => go("adjudicate")}>
          {t(language, "Open queue")}
        </Button>
      ),
    },
    {
      done: false,
      title: t(language, "Unblind and analyse"),
      body: t(
        language,
        "Faithfulness rate per system with intervals, the true-positive / false-positive / rare breakdown, the error taxonomy, and the link to the automatic metrics.",
      ),
      action: state.built && (
        <Button size="sm" variant="outline" onClick={() => go("results")}>
          {t(language, "Results")}
        </Button>
      ),
    },
  ];
  return (
    <div className="ann-grid2">
      <Panel title={t(language, "Protocol")}>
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
        <Panel title={t(language, "Status")}>
          <div className="ann-col">
            <div className="ann-row ann-wrap">
              <b>{t(language, "Codebook")}</b>
              {cb.frozen ? (
                <Chip tone={cb.modified_since_freeze ? "bad" : "good"}>
                  {cb.modified_since_freeze
                    ? t(language, "MODIFIED after freeze")
                    : t(language, "frozen · v{version}", { version: cb.version ?? "" })}
                </Chip>
              ) : (
                <Chip tone="warn">{t(language, "not frozen")}</Chip>
              )}
              <span className="ann-mono ann-small ann-muted">{cb.hash.slice(0, 16)}…</span>
            </div>
            {cb.frozen && (
              <div className="ann-small ann-muted">
                {t(
                  language,
                  "Frozen at {when}. Any later edit changes the hash and is shown here.",
                  { when: cb.frozen_at?.replace("T", " ") ?? "" },
                )}
              </div>
            )}
            {state.built && state.plan ? (
              <>
                <div className="ann-row ann-wrap">
                  <b>{t(language, "Sample")}</b>
                  <Chip tone="good">
                    {t(language, "{main} main + {pilot} pilot", {
                      main: state.plan.n_main,
                      pilot: state.plan.n_pilot,
                    })}
                  </Chip>
                  <span className="ann-small ann-muted">
                    {t(language, "seed {seed}", { seed: state.plan.seed })} ·{" "}
                    {state.plan.systems.join(", ")}
                  </span>
                  {Object.entries(state.plan.n_by_data).map(([k, v]) => (
                    <Chip key={k}>
                      {k === "indian-sample"
                        ? t(language, "Indian sample")
                        : k === "unfair-tos"
                          ? t(language, "Unfair-ToS test")
                          : k}
                      : {v}
                    </Chip>
                  ))}
                </div>
                {Object.keys(state.plan.shortfalls).length > 0 && (
                  <Banner tone="warn">
                    {t(language, "Shortfalls:")}{" "}
                    {Object.entries(state.plan.shortfalls)
                      .map(([k, v]) => `${k}: ${v}`)
                      .join("; ")}
                  </Banner>
                )}
                {state.progress &&
                  (["annotator1", "annotator2"] as const).map((a) => (
                    <div key={a}>
                      <div className="ann-row ann-small">
                        <b>{t(language, a === "annotator1" ? "Annotator 1" : "Annotator 2")}</b>
                        <span className="ann-muted">
                          {state.progress?.[a].done}/{state.progress?.[a].total}
                        </span>
                      </div>
                      <ProgressBar
                        value={state.progress?.[a].done ?? 0}
                        max={state.progress?.[a].total ?? 1}
                        label={t(language, "{who} progress", {
                          who: t(language, a === "annotator1" ? "Annotator 1" : "Annotator 2"),
                        })}
                      />
                    </div>
                  ))}
                {gate && (
                  <div className="ann-row">
                    <b>{t(language, "Pilot gate")}</b>
                    {gate.passed ? (
                      <Chip tone="good">
                        {t(language, "passed · α = {alpha}", { alpha: num(gate.alpha) })}
                      </Chip>
                    ) : gate.override ? (
                      <Chip tone="warn">{t(language, "overridden")}</Chip>
                    ) : (
                      <Chip>
                        {t(language, "{n}/{needed} paired", { n: gate.n, needed: gate.needed })}
                        {gate.alpha != null
                          ? ` · ${t(language, "α = {alpha}", { alpha: num(gate.alpha) })}`
                          : ""}
                      </Chip>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="ann-small ann-muted">
                <p>
                  {t(
                    language,
                    "No items have been drawn yet. The sampler reads the flagged clauses of each system from this file:",
                  )}
                </p>
                <code className="ann-code">reports/runs/&lt;system&gt;/utos_flagged.jsonl</code>
                <p>{t(language, "The file is made, on the CPU only, by this command:")}</p>
                <code className="ann-code">python -m src.experiments.collect_utos_preds</code>
                <p>{t(language, "To include Indian items, mark the Indian documents first.")}</p>
              </div>
            )}
          </div>
        </Panel>
        <Panel title={t(language, "Why this design")}>
          <ul className="ann-small ann-list">
            <li>
              <b>{t(language, "Blinded:")}</b>{" "}
              {t(
                language,
                "annotators never see which system wrote an explanation, its confidence, or the gold label; the key stays on the server until you open Results.",
              )}
            </li>
            <li>
              <b>{t(language, "n = 25 per system")}</b>{" "}
              {t(
                language,
                "gives roughly a ±20-point interval on a proportion: enough to see a gap of 30 points or more, not a small one. This is a college-scale study and the write-up should say so.",
              )}
            </li>
            <li>
              <b>{t(language, "Pilot gate:")}</b>{" "}
              {t(
                language,
                "a codebook two people cannot apply consistently measures the codebook, not the systems.",
              )}
            </li>
            <li>
              <b>{t(language, "Expertise:")}</b>{" "}
              {t(
                language,
                "non-lawyers can judge “does the explanation follow from the span?” (logic); they cannot judge “is this clause unfair?”. Only the former is measured.",
              )}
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
  const language = useLang();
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
          <AlertDialogCancel>{t(language, "Not yet")}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{confirm}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function Codebook() {
  const language = useLang();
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
  if (err) return <Banner tone="bad">{t(language, err)}</Banner>;
  if (!cb) return <Spinner />;
  const lc = LANG_CODE[language];
  const translated = lc === "en" ? undefined : CODEBOOK[lc];
  return (
    <Panel
      title={t(language, "Codebook")}
      aside={
        <span className="ann-mono ann-small">
          {t(language, "sha256")} {cb.hash.slice(0, 24)}…{" "}
          {cb.frozen
            ? cb.modified_since_freeze
              ? t(language, "· MODIFIED since freeze")
              : t(language, "· frozen")
            : t(language, "· not frozen")}
        </span>
      }
    >
      {translated && (
        <p className="ann-small ann-muted">
          {t(
            language,
            "This is the codebook in your language, for reading. The official text, the one that is frozen and fingerprinted, is the English one.",
          )}
        </p>
      )}
      <Markdown src={translated ?? cb.markdown} />
    </Panel>
  );
}
