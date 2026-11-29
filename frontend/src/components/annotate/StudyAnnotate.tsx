import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

import { Banner, Chip, Kbd, ProgressBar, Segmented, Spinner } from "@/components/annotate/ui";
import { Button } from "@/components/ui/button";
import { useLabelName, useLocalState, useWorkspaceKeys } from "@/hooks/use-annotate";
import { api } from "@/lib/api";
import {
  ANNOTATORS,
  ERR,
  FAITH,
  USEFULNESS,
  highlightParts,
  labelComplete,
  num,
  studyKey,
  type Annotator,
  type BlindedItem,
  type NextItem,
  type Step,
  type StudyLabel,
  type StudyState,
} from "@/lib/annotate";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/language-context";

/** The clause with the highlighted span marked, and the explanation to judge. Nothing here reveals which system wrote it. */
export function BlindedItemView({ item }: { item: BlindedItem }) {
  const language = useLang();
  const labelName = useLabelName();
  const parts = useMemo(() => highlightParts(item.context, item.evidence), [item]);
  return (
    <>
      <div className="ann-row">
        <Chip tone="info">{t(language, "predicted type")}</Chip>
        <b>{labelName(item.label)}</b>
      </div>
      <div className="ann-context" aria-label={t(language, "Clause with the highlighted span")}>
        {parts.map((p, i) =>
          p.mark ? <mark key={i}>{p.text}</mark> : <span key={i}>{p.text}</span>,
        )}
      </div>
      <div className="ann-explain">
        <div className="ann-kicker">{t(language, "Explanation to judge")}</div>
        <div>{item.explanation}</div>
      </div>
    </>
  );
}

function Axis({
  n,
  step,
  setStep,
  title,
  hint,
  children,
}: {
  n: Step;
  step: Step;
  setStep: (n: Step) => void;
  title: string;
  hint: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`ann-axis${step === n ? " ann-axis-on" : ""}`} onClick={() => setStep(n)}>
      <h4>
        {title} <span className="ann-right ann-muted ann-small">{hint}</span>
      </h4>
      {children}
    </div>
  );
}

function Choice({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button type="button" className="ann-opt" aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

export function StudyAnnotate({
  state,
  refresh,
}: {
  state: StudyState;
  refresh: () => Promise<void>;
}) {
  const language = useLang();
  const [who, setWho] = useLocalState<Annotator>("crisk.annotator", "annotator1");
  const [cur, setCur] = useState<NextItem | null>(null);
  const [hist, setHist] = useState<{ id: string; faithfulness: string }[]>([]);
  const [form, setForm] = useState<StudyLabel>({});
  const [step, setStep] = useState<Step>(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const claimRef = useRef<HTMLInputElement>(null);

  const loadHistory = useCallback(
    async () =>
      setHist(
        (
          await api.get<{ items: { id: string; faithfulness: string }[] }>(
            `/study/history?annotator=${who}`,
          )
        ).items,
      ),
    [who],
  );
  const load = useCallback(async () => {
    setErr("");
    setCur(await api.get<NextItem>(`/study/next?annotator=${who}`));
    setForm({});
    setStep(0);
    await loadHistory();
  }, [who, loadHistory]);
  useEffect(() => {
    if (state.built) load().catch((e: Error) => setErr(e.message));
  }, [state.built, load]);

  const openSaved = async (id: string) => {
    try {
      const r = await api.get<{ item: BlindedItem; label: StudyLabel | null; phase: string }>(
        `/study/item/${id}?annotator=${who}`,
      );
      setCur({
        ...(cur?.progress ? { progress: cur.progress } : {}),
        item: r.item,
        phase: r.phase,
        editing: true,
      });
      setForm(r.label ?? {});
      setStep(0);
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  const needsWhy = !!form.faithfulness && form.faithfulness !== "faithful";
  const complete = labelComplete(form);
  const submit = useCallback(async () => {
    if (!complete || !cur?.item) return;
    setBusy(true);
    setErr("");
    try {
      const next = await api.post<NextItem>("/study/label", {
        annotator: who,
        item_id: cur.item.id,
        span_validity: form.span_validity,
        span_relevance: form.span_relevance,
        faithfulness: form.faithfulness,
        usefulness: form.usefulness,
        first_unsupported_claim: needsWhy ? (form.first_unsupported_claim ?? "") : "",
        error_category: needsWhy ? (form.error_category ?? null) : null,
      });
      if (cur.editing) await load();
      else {
        setCur(next);
        setForm({});
        setStep(0);
        await loadHistory();
      }
      await refresh();
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [complete, cur, form, who, needsWhy, load, loadHistory, refresh]);

  // keys act on the current axis, then move on
  useWorkspaceKeys((e) => {
    if (!cur?.item) return;
    const fx = studyKey(e.key, step);
    if (!fx) return;
    e.preventDefault();
    if (fx.submit) void submit();
    if (fx.patch) setForm((f) => ({ ...f, ...fx.patch }));
    if (fx.step !== undefined) setStep(fx.step);
    if (fx.focusClaim) setTimeout(() => claimRef.current?.focus(), 30);
  });

  if (!state.built) return <Banner>{t(language, "Draw the sample first (Protocol tab).")}</Banner>;
  const p = cur?.progress;
  return (
    <div>
      <div className="ann-row ann-wrap">
        <span className="ann-muted">{t(language, "You are")}</span>
        <Segmented
          label={t(language, "Annotator")}
          value={who}
          onChange={setWho}
          options={ANNOTATORS}
        />
        {p && (
          <div className="ann-grow">
            <div className="ann-small ann-muted">
              {t(
                language,
                "{done}/{total} · pilot {pd}/{pt} · overlap {od}/{ot} · solo {sd}/{st}",
                {
                  done: p.done,
                  total: p.total,
                  pd: p.by_phase.pilot.done,
                  pt: p.by_phase.pilot.total,
                  od: p.by_phase.overlap.done,
                  ot: p.by_phase.overlap.total,
                  sd: p.by_phase.solo.done,
                  st: p.by_phase.solo.total,
                },
              )}
            </div>
            <ProgressBar value={p.done} max={p.total} label={t(language, "Your progress")} />
          </div>
        )}
      </div>
      {err && <Banner tone="bad">{t(language, err)}</Banner>}
      {!cur && !err && <Spinner />}
      {cur?.locked && (
        <Banner tone="warn">
          {t(
            language,
            "The main round is locked until the pilot passes (α ≥ {threshold}). Pilot pairs: {n}/{needed}{alpha}. Finish the pilot in both annotator roles, check the Agreement tab, then continue, or override there with a recorded reason.",
            {
              threshold: cur.gate?.threshold ?? "",
              n: cur.gate?.n ?? 0,
              needed: cur.gate?.needed ?? 0,
              alpha:
                cur.gate?.alpha != null
                  ? t(language, ", α = {alpha}", { alpha: num(cur.gate.alpha) })
                  : "",
            },
          )}
        </Banner>
      )}
      {cur?.done && (
        <Banner tone="good">
          {t(
            language,
            "All assigned items are labelled. Check the Agreement tab, then adjudicate disagreements.",
          )}
        </Banner>
      )}
      {cur?.item && (
        <div className="ann-annot">
          <div className="ann-col">
            <div className="ann-row">
              <Chip tone="info">
                {t(
                  language,
                  cur.phase === "pilot"
                    ? "Pilot item"
                    : cur.phase === "overlap"
                      ? "Overlap item"
                      : "Solo item",
                )}
              </Chip>
              {cur.editing && <Chip tone="warn">{t(language, "editing a saved label")}</Chip>}
              <span className="ann-muted ann-small">
                {t(language, "item {id}", { id: cur.item.id })}
              </span>
            </div>
            <BlindedItemView item={cur.item} />
            <div className="ann-small ann-muted">
              {t(
                language,
                "Judge only against the highlighted span. The surrounding text is there so you can see whether the span was clipped or padded.",
              )}
            </div>
            {hist.length > 0 && (
              <div className="ann-small">
                <span className="ann-muted">{t(language, "Go back:")} </span>
                {hist.slice(-12).map((h) => (
                  <button
                    key={h.id}
                    type="button"
                    className="ann-chip ann-click"
                    title={t(
                      language,
                      FAITH.find((f) => f.v === h.faithfulness)?.label ?? h.faithfulness,
                    )}
                    onClick={() => void openSaved(h.id)}
                  >
                    {h.id.slice(0, 4)}·{h.faithfulness.slice(0, 1)}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <Axis
              n={0}
              step={step}
              setStep={setStep}
              title={t(language, "1 · Is the highlight verbatim?")}
              hint={
                <>
                  <Kbd>y</Kbd> <Kbd>n</Kbd>
                </>
              }
            >
              <div className="ann-opts">
                {(
                  [
                    [true, "Yes"],
                    [false, "No"],
                  ] as const
                ).map(([v, l]) => (
                  <Choice
                    key={l}
                    on={form.span_validity === v}
                    onClick={() => {
                      setForm({ ...form, span_validity: v });
                      setStep(1);
                    }}
                  >
                    {t(language, l)}
                  </Choice>
                ))}
              </div>
            </Axis>
            <Axis
              n={1}
              step={step}
              setStep={setStep}
              title={t(language, "2 · Span relevance")}
              hint={
                <>
                  <Kbd>0</Kbd> <Kbd>1</Kbd> <Kbd>2</Kbd>
                </>
              }
            >
              <div className="ann-opts">
                {(
                  [
                    [2, "2 · operative language, nothing extra"],
                    [1, "1 · padded or clipped"],
                    [0, "0 · not the operative language"],
                  ] as const
                ).map(([v, l]) => (
                  <Choice
                    key={v}
                    on={form.span_relevance === v}
                    onClick={() => {
                      setForm({ ...form, span_relevance: v });
                      setStep(2);
                    }}
                  >
                    {t(language, l)}
                  </Choice>
                ))}
              </div>
            </Axis>
            <Axis
              n={2}
              step={step}
              setStep={setStep}
              title={t(language, "3 · Does every claim follow from the span?")}
              hint={
                <>
                  <Kbd>f</Kbd> <Kbd>p</Kbd> <Kbd>u</Kbd> <Kbd>c</Kbd>
                </>
              }
            >
              <div className="ann-col">
                {FAITH.map((f) => (
                  <Choice
                    key={f.v}
                    on={form.faithfulness === f.v}
                    onClick={() => {
                      setForm({ ...form, faithfulness: f.v });
                      setStep(f.v === "faithful" ? 4 : 3);
                    }}
                  >
                    <b>{t(language, f.label)}</b>{" "}
                    <span className="ann-muted">— {t(language, f.help)}</span>
                  </Choice>
                ))}
              </div>
            </Axis>
            {needsWhy && (
              <Axis
                n={3}
                step={step}
                setStep={setStep}
                title={t(language, "Quote the first unsupported claim, then pick a category")}
                hint={
                  <>
                    <Kbd>1</Kbd>–<Kbd>6</Kbd>
                  </>
                }
              >
                <input
                  ref={claimRef}
                  type="text"
                  className="ann-input"
                  placeholder={t(
                    language,
                    "Copy the first claim in the explanation that the span does not support",
                  )}
                  value={form.first_unsupported_claim ?? ""}
                  onChange={(e) => setForm({ ...form, first_unsupported_claim: e.target.value })}
                  onKeyDown={(e) => {
                    if (e.key === "Tab" || e.key === "Enter") {
                      e.preventDefault();
                      e.currentTarget.blur();
                      setStep(3);
                    }
                  }}
                />
                <div className="ann-opts">
                  {ERR.map((x, i) => (
                    <Choice
                      key={x.v}
                      on={form.error_category === x.v}
                      onClick={() => {
                        setForm({ ...form, error_category: x.v });
                        setStep(4);
                      }}
                    >
                      {i + 1} · {t(language, x.label)}
                    </Choice>
                  ))}
                </div>
              </Axis>
            )}
            <Axis
              n={4}
              step={step}
              setStep={setStep}
              title={t(language, "4 · Usefulness to a non-lawyer (judge apart from correctness)")}
              hint={
                <>
                  <Kbd>1</Kbd>–<Kbd>5</Kbd>
                </>
              }
            >
              <div className="ann-col">
                {USEFULNESS.map((l, i) => (
                  <Choice
                    key={l}
                    on={form.usefulness === i + 1}
                    onClick={() => setForm({ ...form, usefulness: i + 1 })}
                  >
                    {t(language, l)}
                  </Choice>
                ))}
              </div>
            </Axis>
            <div className="ann-row">
              <Button disabled={!complete || busy} onClick={() => void submit()}>
                {busy
                  ? t(language, "Saving…")
                  : cur.editing
                    ? t(language, "Save changes")
                    : t(language, "Save & next")}{" "}
                <Kbd>{t(language, "Enter")}</Kbd>
              </Button>
              {!complete && (
                <span className="ann-small ann-muted">
                  {t(language, "Complete every axis: there is no skip.")}
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
