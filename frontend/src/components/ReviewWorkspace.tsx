import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import {
  ArrowDownToLine,
  ArrowRight,
  BookOpen,
  Check,
  CheckCheck,
  ChevronDown,
  ClipboardCheck,
  CloudUpload,
  Eye,
  EyeOff,
  FileCheck2,
  FileText,
  Gavel,
  Highlighter,
  Info,
  Languages,
  Lightbulb,
  LockKeyhole,
  Scale,
  Search,
  Sparkles,
  Upload,
  Volume2,
  X,
} from "lucide-react";

import { GlossaryText } from "@/components/Glossary";
import { Glance } from "@/components/Glance";
import { PlainPanel } from "@/components/PlainWords";
import { ProbePanel } from "@/components/Probe";
import { useGlossary } from "@/hooks/use-glossary";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  analyze,
  api,
  type Finding,
  type GlossaryTerm,
  type Lens,
  type MtLanguage,
  type MtStatus,
  type StreamEvent,
  type Translation,
} from "@/lib/api";
import {
  FAMILY_COLOR,
  FAMILY_NAME,
  LANG_CODE,
  PROFILE_GROUPS,
  SAMPLES,
  SERVICE_DOWN,
  STATE_LABEL,
  TEXT_SCALES,
  TIER_LABEL,
  applyState,
  filterByTier,
  friendlyError,
  loadTextStep,
  mostlyNotEnglish,
  saveTextStep,
  serverMessage,
  tierCounts,
  familyCounts,
  lensFor,
  locate,
  mergeFindings,
  norm,
  quoteVerified,
  reviewCounts,
  shortcutAction,
  spansOf,
  stepSelection,
  t,
  visibleItems,
  type Item,
  type Language,
  type LiveCheck,
  type ReviewState,
  type ReviewStates,
  type TierFilter,
} from "@/lib/review";

/** Product names stay as they are; only the India rule checks get a translated name. */
function systemName(language: Language, system: string): string {
  if (system === "india") return t(language, "India checks");
  return system === "tfidf" ? "TF-IDF" : system === "legalbert" ? "Legal-BERT" : system;
}

interface Run {
  status: "done" | "error";
  seconds?: number;
  n?: number;
  error?: string;
}
type DocType = "auto" | "consumer" | "commercial";

interface Analysis {
  text: string;
  profile: string;
  /** "auto" when the server guessed the document type, "user" when the reader chose it */
  source?: string;
  /** how sure the guess was (0 = a coin flip, 1 = certain) */
  confidence?: number;
  findings: Finding[];
  runs: Record<string, Run>;
  seconds?: number;
}

export function ReviewWorkspace({
  language,
  active,
  onNotice,
  goto,
  onSummary,
}: {
  language: Language;
  /** false while another section is on screen: the keyboard shortcuts must then leave the keys alone */
  active: boolean;
  onNotice: (m: string) => void;
  goto: (s: "Method") => void;
  /** told what the latest check found, so the Results page can show it live */
  onSummary: (summary: LiveCheck | null) => void;
}) {
  const lc = LANG_CODE[language];
  const [samples, setSamples] = useState<Record<string, string>>({});
  const [sampleKey, setSampleKey] = useState("india_consumer");
  const [documentText, setDocumentText] = useState("");
  const [sourceLabel, setSourceLabel] = useState("Sample");
  const [indiaLens, setIndiaLens] = useState(true);
  const [useBert, setUseBert] = useState(false);
  const [docType, setDocType] = useState<DocType>("auto");
  const [onlyAgreement, setOnlyAgreement] = useState(false);
  const [lens, setLens] = useState<Lens | null>(null);
  const [mt, setMt] = useState<MtStatus | null>(null);
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [states, setStates] = useState<ReviewStates>({});
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  const keysRef = useRef<string[]>([]);
  const [showDismissed, setShowDismissed] = useState(false);
  const [helper, setHelper] = useState(true);
  const [tierFilter, setTierFilter] = useState<TierFilter>("all");
  const [textStep, setTextStep] = useState(0);
  useEffect(() => setTextStep(loadTextStep()), []);
  const changeTextStep = (step: number) => {
    setTextStep(step);
    saveTextStep(step);
  };
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(null);
  const glossary = useGlossary();
  const fileRef = useRef<HTMLInputElement>(null);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    api
      .samples()
      .then((s) => {
        setSamples(s);
        setDocumentText((prev) => prev || s["india_consumer"] || "");
      })
      .catch(() => setError(SERVICE_DOWN));
    api
      .mtStatus()
      .then(setMt)
      .catch(() => setMt(null));
  }, []);
  useEffect(() => {
    if (indiaLens && !lens)
      api
        .lens()
        .then(setLens)
        .catch(() => setLens(null));
  }, [indiaLens, lens]);

  const allItems = useMemo(() => {
    if (!analysis) return [];
    let it = mergeFindings(analysis.findings.filter((f) => indiaLens || f.system !== "india"));
    if (onlyAgreement) it = it.filter((i) => i.rule || new Set(i.systems).size >= 2);
    return it;
  }, [analysis, indiaLens, onlyAgreement]);
  // dismissed flags are tucked away unless the reader asks for them back
  const shown = useMemo(
    () => visibleItems(allItems, states, showDismissed),
    [allItems, states, showDismissed],
  );
  const items = useMemo(() => filterByTier(shown, tierFilter), [shown, tierFilter]);
  const tierTotals = useMemo(() => tierCounts(shown), [shown]);
  const counts = useMemo(() => reviewCounts(allItems, states), [allItems, states]);
  const liveSummary = useMemo<LiveCheck | null>(() => {
    if (!analysis) return null;
    return {
      source: sourceLabel,
      profile: analysis.profile,
      chars: analysis.text.length,
      seconds: analysis.seconds,
      runs: Object.entries(analysis.runs).map(([system, r]) => ({
        system,
        status: r.status,
        n: r.n,
        seconds: r.seconds,
        error: r.error,
      })),
      total: allItems.length,
      families: familyCounts(allItems),
      tiers: tierCounts(allItems),
      rules: allItems.filter((i) => i.rule).length,
      both: allItems.filter((i) => !i.rule && new Set(i.systems).size >= 2).length,
      review: counts,
    };
  }, [analysis, sourceLabel, allItems, counts]);
  useEffect(() => {
    onSummary(liveSummary);
  }, [liveSummary, onSummary]);
  const itemKeys = useMemo(() => items.map((i) => i.key), [items]);

  // The keyboard handler reads the selection and the card order through refs, so two quick key presses in a row
  // (j then r) never act on a selection from before the first press was rendered.
  const select = useCallback((key: string | null) => {
    selectedRef.current = key;
    setSelectedKey(key);
  }, []);
  useEffect(() => {
    keysRef.current = itemKeys;
  });

  function resetReview() {
    setStates({});
    select(null);
    setShowDismissed(false);
  }

  function markState(want: ReviewState, key: string) {
    setStates((s) => applyState(s, key, want));
  }

  // j / k move through the flags; r, l, d mark the selected one; Esc clears. Off while typing and while another section is shown.
  useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const act = shortcutAction(e);
      if (!act) return;
      const cur = selectedRef.current;
      if (act === "next" || act === "previous") {
        e.preventDefault();
        select(stepSelection(keysRef.current, cur, act === "next" ? 1 : -1));
      } else if (act === "clear") select(null);
      else if (cur) {
        e.preventDefault();
        setStates((s) => applyState(s, cur, act));
        if (act === "dismissed") {
          const next = stepSelection(keysRef.current, cur, 1);
          select(next === cur ? null : next); // it was the last card: nothing left to move to
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, select]);

  function selectSample(key: string) {
    setSampleKey(key);
    setSourceLabel("Sample");
    setDocumentText(samples[key] ?? "");
    setAnalysis(null);
    setError("");
    resetReview();
  }

  async function runAnalysis() {
    if (documentText.trim().length < 40) {
      setError("Add a few sentences first: the text is too short to review.");
      return;
    }
    if (mostlyNotEnglish(documentText)) {
      setError(
        "This text is mostly not in English letters. The checker reads English contracts only: paste the English version of the document.",
      );
      return;
    }
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy(true);
    setError("");
    resetReview();
    setAnalysis({ text: documentText, profile: "", findings: [], runs: {} });
    const systems = ["tfidf", ...(useBert ? ["legalbert"] : []), ...(indiaLens ? ["india"] : [])];
    const onEvent = (e: StreamEvent) => {
      if (e.type === "fatal") {
        setError(e.error);
        return;
      }
      setAnalysis((a) => {
        const cur = a ?? { text: documentText, profile: "", findings: [], runs: {} };
        if (e.type === "doc")
          return {
            ...cur,
            text: e.text,
            profile: e.profile,
            ...(e.profile_source ? { source: e.profile_source } : {}),
            confidence: e.detected.confidence,
          };
        if (e.type === "findings")
          return {
            ...cur,
            findings: [...cur.findings, ...e.findings],
            runs: {
              ...cur.runs,
              [e.system]: { status: "done", seconds: e.seconds, n: e.findings.length },
            },
          };
        if (e.type === "system_error")
          return { ...cur, runs: { ...cur.runs, [e.system]: { status: "error", error: e.error } } };
        if (e.type === "done") return { ...cur, seconds: e.seconds };
        return cur;
      });
    };
    try {
      await analyze({ text: documentText, systems, profile: docType }, onEvent, ac.signal);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(file?: File) {
    if (!file) return;
    try {
      let text: string;
      let note = t(language, "{name} is loaded.", { name: file.name });
      if (file.name.toLowerCase().endsWith(".txt")) text = await file.text();
      else {
        const r = await api.extract(file);
        text = r.text;
        note =
          t(language, "{name}: {chars} characters", {
            name: file.name,
            chars: r.text.length.toLocaleString(),
          }) +
          (r.info.pages ? `, ${t(language, "{n} page|{n} pages", { n: r.info.pages })}` : "") +
          (r.info.warning ? ` — ${serverMessage(language, r.info.warning)}` : "");
      }
      setDocumentText(text);
      setSourceLabel(file.name);
      setAnalysis(null);
      resetReview();
      setError("");
      onNotice(note);
    } catch (e) {
      onNotice(
        t(language, "Could not read {name}: {why}", {
          name: file.name,
          why: serverMessage(language, friendlyError(e)),
        }),
      );
    }
  }

  function showInText(item: Item) {
    const ta = areaRef.current;
    if (!ta || !analysis) return;
    const first = spansOf(item.lead, analysis.text)[0];
    const at = first ? locate(first, documentText) : null;
    if (!at) {
      onNotice(t(language, "That wording is not in the text box any more, so it cannot be shown."));
      return;
    }
    ta.focus();
    ta.setSelectionRange(at.start, at.end);
    ta.scrollTop = Math.max(
      0,
      (at.start / Math.max(documentText.length, 1)) * ta.scrollHeight - ta.clientHeight / 2,
    );
    ta.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function exportMarkdown() {
    if (!analysis) {
      onNotice(t(language, "Analyse the text first, then export."));
      return;
    }
    const L: string[] = [
      `# ${t(language, "Clause Risk Lab — review")}`,
      "",
      `> ${t(language, "Not legal advice. These are pointers to read, not statements about whether a clause is lawful or enforceable.")}`,
      "",
    ];
    if (lc !== "en")
      L.push(
        `> ${t(language, "Explanations are in {language}: hand-written wording, not reviewed by a lawyer. Quotes are the original text.", { language: lc === "hi" ? "हिन्दी" : "Simple English" })}`,
        "",
      );
    const dismissed = allItems.filter((i) => states[i.key] === "dismissed").length;
    if (dismissed)
      L.push(
        `> ${t(language, "{n} flag was dismissed by the reader and is left out of this export.|{n} flags were dismissed by the reader and are left out of this export.", { n: dismissed })}`,
        "",
      );
    for (const it of allItems.filter((i) => states[i.key] !== "dismissed")) {
      const f = it.lead,
        ex = f.explanation,
        alt = lc !== "en" && ex ? ex.i18n?.[lc] : undefined,
        mark = states[it.key];
      L.push(
        `## ${(lc !== "en" && f.i18n?.[lc]?.display) || f.display} — ${it.rule ? t(language, "Rule check") : t(language, TIER_LABEL[f.tier])}${mark === "reviewed" ? ` · ${t(language, "Reviewed")}` : mark === "lawyer" ? ` · ${t(language, "Needs a lawyer")}` : ""}`,
        "",
      );
      L.push(...spansOf(f, analysis.text).map((s) => `> ${s}`), "");
      if (ex)
        L.push(
          `**${t(language, "What it says")}:** ${alt?.says ?? ex.says}`,
          `**${t(language, "Why it may matter")}:** ${alt?.why ?? ex.why}`,
          `**${t(language, "What to check")}:** ${alt?.look ?? ex.look}`,
          "",
        );
      else L.push((lc !== "en" && f.i18n?.[lc]?.definition) || f.definition, "");
    }
    const url = URL.createObjectURL(
      new Blob([L.join("\n")], { type: "text/markdown;charset=utf-8" }),
    );
    const a = document.createElement("a");
    a.href = url;
    a.download = "clause-risk-lab-review.md";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    onNotice(t(language, "Markdown review downloaded."));
  }

  const kind = t(language, SAMPLES.find((s) => s.key === sampleKey)?.kind ?? "Your text");
  const modelRuns = analysis ? Object.entries(analysis.runs) : [];
  const nModel = items.filter((i) => !i.rule).length;
  const nRule = items.length - nModel;

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-rule" /> {t(language, "A clearer first read")}
          </div>
          <h1>{t(language, "Understand what you’re signing.")}</h1>
          <p>
            {t(
              language,
              "Explore the wording, check what it says, and see what may be worth a closer look.",
            )}
          </p>
        </div>
        <div className="sample-select-wrap">
          <label htmlFor="sample-document">
            {t(language, "Start with a sample").toUpperCase()}
          </label>
          <div className="sample-select-control">
            <FileText aria-hidden="true" />
            <select
              id="sample-document"
              value={sampleKey}
              onChange={(e) => selectSample(e.target.value)}
            >
              {SAMPLES.map((s) => (
                <option key={s.key} value={s.key}>
                  {t(language, s.label)}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden="true" />
          </div>
        </div>
      </div>

      <div className="preview-banner">
        <Sparkles aria-hidden="true" />
        <div>
          <strong>
            {busy
              ? t(language, "Analysing on this computer…")
              : analysis?.seconds != null
                ? t(
                    language,
                    analysis.source === "user"
                      ? "Analysed in {s}s · {kind} (chosen by you)"
                      : "Analysed in {s}s · {kind} (auto-detected)",
                    {
                      s: analysis.seconds,
                      kind: t(
                        language,
                        analysis.profile === "commercial"
                          ? "commercial contract"
                          : "consumer terms",
                      ),
                    },
                  )
                : t(language, "Connected to the local analysis service")}
          </strong>
          <span>
            {modelRuns.length
              ? modelRuns
                  .map(
                    ([s, r]) =>
                      `${systemName(language, s)}: ${r.status === "done" ? t(language, "{n} in {s}s", { n: r.n ?? 0, s: r.seconds ?? 0 }) : `${t(language, "unavailable")}${r.error ? ` (${t(language, r.error.replace(/\.$/, ""))})` : ""}`}`,
                  )
                  .join(" · ")
              : t(
                  language,
                  "Review aid, not legal advice. Your text is analysed here and never sent to a third party.",
                )}
          </span>
        </div>
        <Badge variant="outline" className="preview-badge">
          {analysis ? t(language, "LIVE") : t(language, "READY")}
        </Badge>
      </div>

      {analysis && analysis.source === "auto" && (analysis.confidence ?? 1) < 0.3 && !busy && (
        <div className="analysis-notice" role="note">
          <Info aria-hidden="true" />
          <span>
            {t(
              language,
              "The document type was a close call. If the flags look odd, choose the type above and check again.",
            )}
          </span>
        </div>
      )}

      <div className="review-toolbar">
        <div className="document-identity">
          <span className="document-icon">
            <FileText aria-hidden="true" />
          </span>
          <div>
            <strong>{kind}</strong>
            <span>
              {t(language, sourceLabel)} <span className="dot-separator">·</span>{" "}
              {t(language, "English")}
            </span>
          </div>
        </div>
        <div className="review-controls">
          <div className="india-control">
            <span className="india-flag" aria-hidden="true">
              {t(language, "IN")}
            </span>
            <span>{t(language, "India lens")}</span>
            <Switch
              checked={indiaLens}
              onCheckedChange={setIndiaLens}
              aria-label={t(language, "India lens")}
            />
          </div>
          <span className="control-divider" />
          <div className="india-control">
            <span>{t(language, "Legal-BERT")}</span>
            <Switch
              checked={useBert}
              onCheckedChange={(v) => {
                setUseBert(v);
                if (!v) setOnlyAgreement(false);
              }}
              aria-label={t(language, "Also run Legal-BERT")}
            />
          </div>
          <span className="control-divider" />
          <div className="india-control">
            <span>{t(language, "Word helper")}</span>
            <Switch
              checked={helper}
              onCheckedChange={setHelper}
              aria-label={t(language, "Word helper")}
            />
          </div>
          <span className="control-divider" />
          <label className="india-control">
            <span>{t(language, "Document type")}</span>
            <select
              className="inline-select"
              value={docType}
              onChange={(e) => setDocType(e.target.value as DocType)}
            >
              <option value="auto">{t(language, "Detect automatically")}</option>
              <option value="consumer">
                {t(language, "Consumer terms (website, app, membership)")}
              </option>
              <option value="commercial">
                {t(language, "Business contract (supply, service, job, works)")}
              </option>
            </select>
          </label>
          <span className="control-divider" />
          <Button variant="outline" className="export-button" onClick={exportMarkdown}>
            <ArrowDownToLine aria-hidden="true" /> {t(language, "Export")}
          </Button>
          <Button className="analyze-button" onClick={runAnalysis} disabled={busy}>
            <Search aria-hidden="true" />{" "}
            {busy ? t(language, "Checking…") : t(language, "Check this text")}
          </Button>
        </div>
      </div>

      {error && (
        <div className="analysis-notice" role="alert">
          <Info aria-hidden="true" />
          <span>{serverMessage(language, error)}</span>
          <Button
            variant="ghost"
            size="icon"
            aria-label={t(language, "Dismiss")}
            onClick={() => setError("")}
          >
            <X />
          </Button>
        </div>
      )}

      <div className="review-grid" style={{ zoom: TEXT_SCALES[textStep] ?? 1 }}>
        <section className="document-panel" aria-label={t(language, "Document text")}>
          <div className="panel-heading">
            <div>
              <div className="panel-kicker">
                <span className="live-indicator" /> {t(language, "DOCUMENT")}
              </div>
              <h2>{t(language, "Source wording")}</h2>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label={t(language, "Upload a document")}
              title={t(language, "Upload .txt, .pdf or .docx")}
              onClick={() => fileRef.current?.click()}
            >
              <Upload aria-hidden="true" />
            </Button>
            <input
              ref={fileRef}
              className="visually-hidden"
              type="file"
              accept=".txt,.pdf,.docx,text/plain"
              aria-label={t(language, "Upload a document")}
              onChange={(e) => {
                void handleFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
          </div>
          <div className="document-meta">
            <span>
              <FileCheck2 aria-hidden="true" /> {kind}
            </span>
            <span>
              {sourceLabel === "Sample"
                ? t(language, "Fictional sample")
                : t(language, "Your document")}
            </span>
          </div>
          <label className="visually-hidden" htmlFor="contract-text">
            {t(language, "Contract text")}
          </label>
          <Textarea
            id="contract-text"
            ref={areaRef}
            className="document-textarea"
            value={documentText}
            onChange={(e) => {
              setDocumentText(e.target.value);
              setSourceLabel("Your text");
            }}
            onSelect={(e) => {
              const ta = e.currentTarget;
              setSelection(
                ta.selectionEnd > ta.selectionStart
                  ? { start: ta.selectionStart, end: ta.selectionEnd }
                  : null,
              );
            }}
            spellCheck={false}
            aria-describedby="document-helper"
          />
          <div id="document-helper" className="document-footer">
            <span>
              <LockKeyhole aria-hidden="true" /> {t(language, "Analysed on this computer")}
            </span>
            <span>
              {t(language, "{n} characters", { n: documentText.length.toLocaleString() })}
            </span>
          </div>
          <div
            className="upload-dropzone"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              void handleFile(e.dataTransfer.files[0]);
            }}
          >
            <CloudUpload aria-hidden="true" />
            <span>{t(language, "Have your own text?")}</span>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="upload-file-button"
              onClick={() => fileRef.current?.click()}
            >
              {t(language, "Choose a file")}
            </Button>
            <span className="upload-limit">{t(language, ".txt, .pdf or .docx")}</span>
          </div>
          <div className="document-footnote">
            <Info aria-hidden="true" />
            <span>
              {t(
                language,
                "Edit the text freely: each quote is re-checked against what is in the box, so a quote you edit away shows as “not found”.",
              )}
            </span>
          </div>
        </section>

        <section className="findings-panel" aria-label={t(language, "Findings")}>
          <div className="panel-heading findings-heading">
            <div>
              <div className="panel-kicker">
                <span className="finding-mark">
                  <Highlighter aria-hidden="true" />
                </span>{" "}
                {t(language, "REVIEW NOTES")}
              </div>
              <h2>{t(language, "Worth a closer look")}</h2>
            </div>
            <Badge variant="outline" className="finding-count">
              {String(items.length).padStart(2, "0")}{" "}
              {t(language, "flag|flags", { n: items.length })}
            </Badge>
          </div>
          {!analysis && (
            <div className="finding-summary">
              <span className="finding-summary-icon">
                <Search aria-hidden="true" />
              </span>
              <span>
                {t(
                  language,
                  "Press “{button}” to review the wording on the left. Each flag shows the exact words, a short reason, and where to read further.",
                  { button: t(language, "Check this text") },
                )}
              </span>
            </div>
          )}
          {analysis && (
            <div className="finding-summary">
              <span className="finding-summary-icon">
                <Search aria-hidden="true" />
              </span>
              <span>
                {busy && !items.length
                  ? t(language, "Reading the document…")
                  : items.length
                    ? `${t(language, "{n} clause flagged by the models|{n} clauses flagged by the models", { n: nModel })}${nRule ? `, ${t(language, "plus {n} India rule check|plus {n} India rule checks", { n: nRule })}` : ""}${lc === "hi" ? "।" : "."} ${t(language, "A clean result is not a clean bill of health.")}`
                    : t(
                        language,
                        "Nothing was flagged. A clean result is not a clean bill of health.",
                      )}
              </span>
            </div>
          )}
          {analysis && allItems.length > 0 && (
            <div className="review-tools">
              <span className="review-counts" aria-live="polite">
                {counts.open} {t(language, "open")} · {counts.reviewed} {t(language, "reviewed")} ·{" "}
                {counts.lawyer} {t(language, "for a lawyer")} · {counts.dismissed}{" "}
                {t(language, "dismissed")}
              </span>
              {counts.dismissed > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setShowDismissed((v) => !v)}>
                  {showDismissed ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}{" "}
                  {showDismissed ? t(language, "Hide dismissed") : t(language, "Show dismissed")}
                </Button>
              )}
              <span className="shortcut-hint" title={t(language, "Keyboard shortcuts")}>
                <kbd>j</kbd>
                <kbd>k</kbd> {t(language, "move")} · <kbd>r</kbd> {t(language, "reviewed")} ·{" "}
                <kbd>l</kbd> {t(language, "for a lawyer")} · <kbd>d</kbd> {t(language, "dismiss")} ·{" "}
                <kbd>Esc</kbd>
              </span>
            </div>
          )}
          {analysis && allItems.length > 0 && (
            <Glance items={shown} language={language} onPick={select} />
          )}
          {analysis && allItems.length > 0 && (
            <div className="review-filters">
              <div
                className="tier-chips"
                role="group"
                aria-label={t(language, "Show flags by confidence")}
              >
                {(["all", "strict", "balanced", "thorough"] as const).map((tier) => (
                  <Button
                    key={tier}
                    size="sm"
                    variant="ghost"
                    className={`tier-chip${tierFilter === tier ? " tier-chip-on" : ""}`}
                    aria-pressed={tierFilter === tier}
                    onClick={() => setTierFilter(tier)}
                  >
                    {t(language, tier === "all" ? "All" : TIER_LABEL[tier])} (
                    {tier === "all"
                      ? tierTotals.strict + tierTotals.balanced + tierTotals.thorough
                      : tierTotals[tier]}
                    )
                  </Button>
                ))}
              </div>
              <div className="text-size" role="group" aria-label={t(language, "Text size")}>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t(language, "Smaller text")}
                  disabled={textStep === 0}
                  onClick={() => changeTextStep(textStep - 1)}
                >
                  A−
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t(language, "Larger text")}
                  disabled={textStep >= TEXT_SCALES.length - 1}
                  onClick={() => changeTextStep(textStep + 1)}
                >
                  A+
                </Button>
              </div>
            </div>
          )}
          <div className="finding-list">
            {busy &&
              !items.length &&
              [0, 1, 2].map((i) => <div key={i} className="skeleton-card" aria-hidden="true" />)}
            {analysis &&
              items.map((it) => (
                <FindingCardView
                  key={it.key}
                  item={it}
                  language={language}
                  lens={indiaLens ? lens : null}
                  profile={analysis.profile}
                  analysedText={analysis.text}
                  documentText={documentText}
                  state={states[it.key]}
                  selected={selectedKey === it.key}
                  terms={helper ? glossary : NO_TERMS}
                  selection={analysis.text === documentText ? selection : null}
                  mt={mt}
                  onSelect={() => select(it.key)}
                  onState={(want) => markState(want, it.key)}
                  onShow={() => showInText(it)}
                />
              ))}
          </div>
        </section>
      </div>

      <div className="bottom-controls">
        <div className="bottom-control-copy">
          <CheckCheck aria-hidden="true" />
          <span>
            <strong>{t(language, "Show only where systems agree")}</strong>
            <small>
              {t(language, "Needs Legal-BERT switched on, so two systems can be compared")}
            </small>
          </span>
        </div>
        <Switch
          checked={onlyAgreement}
          onCheckedChange={setOnlyAgreement}
          disabled={!useBert}
          aria-label={t(language, "Show only findings where systems agree")}
        />
        <span className="controls-unavailable">
          {useBert
            ? onlyAgreement
              ? t(language, "Showing clauses both systems flagged (plus rule checks).")
              : t(language, "Both systems will run on the next check.")
            : t(language, "Switch Legal-BERT on above to compare.")}
        </span>
      </div>

      <div className="workspace-footer">
        <span>
          <Info aria-hidden="true" /> {t(language, "Research prototype. Not legal advice.")}
        </span>
        <a
          href="#method"
          onClick={(e) => {
            e.preventDefault();
            goto("Method");
          }}
        >
          {t(language, "How this workspace works")} <ArrowRight aria-hidden="true" />
        </a>
      </div>
    </>
  );
}

const NO_TERMS: GlossaryTerm[] = [];

function FindingCardView({
  item,
  language,
  lens,
  profile,
  analysedText,
  documentText,
  state,
  selected,
  terms,
  selection,
  mt,
  onSelect,
  onState,
  onShow,
}: {
  item: Item;
  language: Language;
  lens: Lens | null;
  profile: string;
  analysedText: string;
  documentText: string;
  state: ReviewState | undefined;
  selected: boolean;
  terms: GlossaryTerm[];
  selection: { start: number; end: number } | null;
  mt: MtStatus | null;
  onSelect: () => void;
  onState: (want: ReviewState) => void;
  onShow: () => void;
}) {
  const lc = LANG_CODE[language];
  const [plainOpen, setPlainOpen] = useState(false);
  const cardRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (selected) cardRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selected]);
  const f = item.lead;
  const spans = spansOf(f, analysedText);
  const verified = quoteVerified(spans, documentText);
  const ex = f.explanation;
  const alt = lc !== "en" && ex ? ex.i18n?.[lc] : undefined;
  const slots = alt ?? (ex ? { says: ex.says, why: ex.why, look: ex.look } : null);
  const name = (lc !== "en" && f.i18n?.[lc]?.display) || f.display;
  const ruleText = (lc !== "en" && f.i18n?.[lc]?.definition) || f.definition;
  const gist = f.i18n?.[lc]?.gist;
  const entries = lensFor(item, lens);
  const color = FAMILY_COLOR[f.family] ?? "#8c2f39";
  const style = {
    ["--risk" as string]: color,
    ["--risk-soft" as string]: `color-mix(in oklab, ${color} 12%, white)`,
  } as CSSProperties;
  const groups = PROFILE_GROUPS[profile] ?? [];
  const spoken = slots ? `${slots.says} ${slots.why} ${slots.look}` : ruleText;

  return (
    <article
      ref={cardRef}
      className={`finding-card${selected ? " finding-selected" : ""}${state ? ` finding-${state}` : ""}`}
      style={style}
      data-key={item.key}
      aria-current={selected ? "true" : undefined}
      onClick={onSelect}
    >
      <div className="finding-card-head">
        <Badge variant="outline" className="risk-badge">
          <span className="risk-dot" />{" "}
          {item.rule ? t(language, "Rule check") : t(language, TIER_LABEL[f.tier])}
        </Badge>
        <Badge variant="secondary" className="family-badge">
          {t(language, FAMILY_NAME[f.family] ?? f.family)}
        </Badge>
        {item.systems.length > 1 && (
          <Badge variant="outline" className="family-badge">
            {t(language, "{n} systems agree", { n: item.systems.length })}
          </Badge>
        )}
        {state && (
          <Badge variant="outline" className="state-badge">
            {t(language, STATE_LABEL[state])}
          </Badge>
        )}
      </div>
      <h3>{name}</h3>
      {gist && (
        <p className="finding-gist">
          <b>{t(language, "In short")}:</b> {gist}
        </p>
      )}
      <div className="content-label">
        <span>{t(language, "EXACT WORDS IN THE DOCUMENT")}</span>
        {verified ? (
          <span className="verified-stamp">
            <Check aria-hidden="true" /> {t(language, "Quote verified")}
          </span>
        ) : (
          <span className="unverified-stamp">
            <Info aria-hidden="true" /> {t(language, "Not found in edited text")}
          </span>
        )}
      </div>
      <blockquote className="finding-quote" lang="en">
        “<GlossaryText text={spans.join(" … ")} terms={terms} language={language} />”
      </blockquote>

      {slots ? (
        <>
          <div className="explanation-block">
            <span className="slot-number">01</span>
            <div>
              <strong>{t(language, "What it says")}</strong>
              <p>{slots.says}</p>
            </div>
          </div>
          <div className="explanation-block">
            <span className="slot-number">02</span>
            <div>
              <strong>{t(language, "Why it may matter")}</strong>
              <p>{slots.why}</p>
            </div>
          </div>
          <div className="explanation-block">
            <span className="slot-number">03</span>
            <div>
              <strong>{t(language, "What to check")}</strong>
              <p>{slots.look}</p>
            </div>
          </div>
          {alt && ex && (
            <div className="slot-english" lang="en">
              <b>{t(language, "In English")}:</b> {ex.says} {ex.why} {ex.look}
            </div>
          )}
        </>
      ) : (
        <div className="explanation-block">
          <span className="slot-number">01</span>
          <div>
            <strong>{t(language, "What it says")}</strong>
            <p>{ruleText}</p>
          </div>
        </div>
      )}

      {entries.map((e) => {
        const x = lc !== "en" ? e.i18n?.[lc] : undefined;
        const meta = lc !== "en" ? lens?.i18n?.[lc] : undefined;
        const fits = e.applies_to.some((g) => groups.includes(g));
        return (
          <details key={e.id} className="pointer-details">
            <summary className="pointer-block">
              <span className="pointer-icon">
                <Scale aria-hidden="true" />
              </span>
              <div>
                <span className="pointer-label">
                  {t(language, "A reading pointer, not a legal verdict")}
                </span>
                <strong>
                  {x?.title ?? e.title} · {x?.statute ?? e.statute}, {x?.section ?? e.section}
                </strong>
              </div>
              <ChevronDown className="pointer-arrow" aria-hidden="true" />
            </summary>
            <div className="pointer-body">
              <div className="pointer-chips">
                <Badge
                  variant="outline"
                  className={e.status === "to-verify" ? "status-amber" : "status-muted"}
                >
                  {meta?.status?.[e.status] ?? e.status.replace(/-/g, " ")}
                </Badge>
                <span>{t(language, "applies to")}</span>
                {e.applies_to.map((g) => (
                  <Badge
                    key={g}
                    variant="secondary"
                    className="family-badge"
                    title={meta?.groups?.[g] ?? lens?.groups?.[g]}
                  >
                    {t(language, g)}
                  </Badge>
                ))}
                {groups.length > 0 && !fits && (
                  <Badge variant="outline" className="status-amber">
                    {t(language, "may not apply to this kind of document")}
                  </Badge>
                )}
              </div>
              <p>{x?.gist ?? e.gist}</p>
              <p>
                <b>{t(language, "Elsewhere: ")}</b>
                {x?.elsewhere ?? e.elsewhere}
              </p>
              <p>
                <b>{t(language, "Look at: ")}</b>
                {x?.check ?? e.check}
              </p>
              {e.source && (
                <a href={e.source} target="_blank" rel="noreferrer">
                  {t(language, "source")} ↗
                </a>
              )}
              <small>{meta?.disclaimer ?? lens?.disclaimer}</small>
            </div>
          </details>
        );
      })}

      <div className="finding-card-actions">
        <Button variant="outline" size="sm" onClick={onShow}>
          <Highlighter aria-hidden="true" /> {t(language, "Show in text")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          aria-pressed={plainOpen}
          onClick={() => setPlainOpen((v) => !v)}
        >
          <Lightbulb aria-hidden="true" /> {t(language, "In plain words")}
        </Button>
        <ListenButton text={spoken} language={language} />
        <TranslateBox
          quote={spans.join(" … ")}
          clause={norm(analysedText.slice(f.unit.start, f.unit.end))}
          language={language}
          mt={mt}
        />
        {plainOpen && (
          <PlainPanel
            clause={analysedText.slice(f.unit.start, f.unit.end)}
            context={analysedText}
            language={language}
          />
        )}
        <ProbePanel
          item={item}
          profile={profile}
          analysedText={analysedText}
          selection={selection}
          language={language}
        />
      </div>
      <div className="finding-card-footer">
        <div className="review-state-group">
          <Button
            variant="ghost"
            className="review-state-button"
            aria-pressed={state === "reviewed"}
            title="r"
            onClick={() => onState("reviewed")}
          >
            {state === "reviewed" ? (
              <CheckCheck aria-hidden="true" />
            ) : (
              <ClipboardCheck aria-hidden="true" />
            )}
            {state === "reviewed"
              ? t(language, "Marked reviewed")
              : t(language, "Mark as reviewed")}
          </Button>
          <Button
            variant="ghost"
            className="review-state-button"
            aria-pressed={state === "lawyer"}
            title="l"
            onClick={() => onState("lawyer")}
          >
            <Gavel aria-hidden="true" /> {t(language, "Needs a lawyer")}
          </Button>
          <Button
            variant="ghost"
            className="review-state-button"
            aria-pressed={state === "dismissed"}
            title="d"
            onClick={() => onState("dismissed")}
          >
            <EyeOff aria-hidden="true" />{" "}
            {state === "dismissed" ? t(language, "Dismissed") : t(language, "Dismiss")}
          </Button>
        </div>
        <span>
          {item.rule
            ? t(language, "Exact text match")
            : `${Math.round(f.score * 100)}% · ${item.systems.map((s) => (s === "tfidf" ? "TF-IDF" : s === "legalbert" ? "Legal-BERT" : s)).join(" + ")}`}
        </span>
      </div>
    </article>
  );
}

/** Read the explanation aloud with the device's own voice (Web Speech API). Hidden when there is no voice for the language. */
function ListenButton({ text, language }: { text: string; language: Language }) {
  const [on, setOn] = useState(false);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  useEffect(() => {
    const s = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    if (!s) return;
    const load = () => setVoices(s.getVoices());
    load();
    s.addEventListener?.("voiceschanged", load);
    return () => {
      s.removeEventListener?.("voiceschanged", load);
      s.cancel();
    };
  }, []);
  useEffect(() => {
    if (typeof window !== "undefined") window.speechSynthesis?.cancel();
    setOn(false);
  }, [language, text]);
  const want = language === "हिन्दी" ? "hi" : "en";
  const voice =
    voices.find((v) => v.lang.toLowerCase().startsWith(`${want}-in`)) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(want));
  if (!voice) return null;
  return (
    <Button
      variant="outline"
      size="sm"
      aria-pressed={on}
      onClick={() => {
        const s = window.speechSynthesis;
        if (on) {
          s.cancel();
          setOn(false);
          return;
        }
        const u = new SpeechSynthesisUtterance(text);
        u.voice = voice;
        u.lang = voice.lang;
        u.rate = 0.92;
        u.onend = u.onerror = () => setOn(false);
        s.cancel();
        s.speak(u);
        setOn(true);
      }}
    >
      <Volume2 aria-hidden="true" /> {on ? t(language, "Stop") : t(language, "Listen")}
    </Button>
  );
}

/** Machine translation of the quote or the whole clause, on this computer (offline model; see the backend README). */
function TranslateBox({
  quote,
  clause,
  language,
  mt,
}: {
  quote: string;
  clause: string;
  language: Language;
  mt: MtStatus | null;
}) {
  const [open, setOpen] = useState(false);
  const [target, setTarget] = useState("hi");
  const [scope, setScope] = useState<"quote" | "clause" | "plain">("quote");
  const [light, setLight] = useState(false);
  const [res, setRes] = useState<Translation | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const uiLang = language === "हिन्दी" ? "hi" : "en";
  const langs = mt?.enabled ? mt.languages.filter((l) => l.available) : [];
  if (!langs.length) return null;
  const cur = (langs.find((l) => l.code === target) ?? langs[0]) as MtLanguage;
  const installed = cur.engines.filter((e) => e.available);
  const bestEngine = installed[0];
  const lightEngine = installed[installed.length - 1];
  const canChoose = installed.length > 1 && !!bestEngine && !!lightEngine;
  const text = norm(scope === "quote" ? quote : clause);

  async function go() {
    setBusy(true);
    setErr("");
    setRes(null);
    try {
      let source = text;
      if (scope === "plain") {
        // the plain-words version of the clause reads better in Hindi than the formal original: reword first, then translate
        const r = await api.simplify([clause], clause);
        source = norm(r.results[0]?.plain ?? clause);
      }
      if (source.length > (mt?.max_chars ?? 2000))
        throw new Error(
          t(
            language,
            "Too long for one translation ({n} characters). Translate the quote instead.",
            { n: source.length },
          ),
        );
      setRes(
        await api.translate({
          text: source,
          target: cur.code,
          ...(canChoose && light && lightEngine ? { engine: lightEngine.key } : {}),
        }),
      );
    } catch (e) {
      setErr(friendlyError(e));
    } finally {
      setBusy(false);
    }
  }
  if (!open)
    return (
      <Button variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Languages aria-hidden="true" /> {t(language, "Translate")}…
      </Button>
    );
  return (
    <div className="translate-box">
      <div className="translate-controls">
        <select
          className="inline-select"
          aria-label={t(language, "Translate into")}
          value={cur.code}
          onChange={(e) => {
            setTarget(e.target.value);
            setRes(null);
          }}
        >
          {langs.map((l) => (
            <option key={l.code} value={l.code}>
              {l.native}
            </option>
          ))}
        </select>
        <select
          className="inline-select"
          aria-label={t(language, "What to translate")}
          value={scope}
          onChange={(e) => {
            setScope(e.target.value as "quote" | "clause" | "plain");
            setRes(null);
          }}
        >
          <option value="quote">{t(language, "Quote")}</option>
          <option value="clause">{t(language, "Whole clause")}</option>
          <option value="plain">{t(language, "Whole clause, in plain words")}</option>
        </select>
        {canChoose && (
          <select
            className="inline-select"
            aria-label={t(language, "Quality")}
            value={light ? "light" : "better"}
            onChange={(e) => {
              setLight(e.target.value === "light");
              setRes(null);
            }}
          >
            <option value="better">
              {t(language, "Better (~{gb} GB)", {
                gb: ((bestEngine?.memory_mb ?? 0) / 1000).toFixed(1),
              })}
            </option>
            <option value="light">
              {t(language, "Light (~{gb} GB)", {
                gb: ((lightEngine?.memory_mb ?? 0) / 1000).toFixed(1),
              })}
            </option>
          </select>
        )}
        <Button size="sm" onClick={go} disabled={busy}>
          {busy ? t(language, "Translating…") : t(language, "Translate")}
        </Button>
        <Button
          size="icon"
          variant="ghost"
          aria-label={t(language, "Close")}
          onClick={() => setOpen(false)}
        >
          <X />
        </Button>
      </div>
      {err && <div className="mt-error">{serverMessage(language, err)}</div>}
      {res && (
        <div className="mt-result" lang={cur.code} dir={cur.code === "ur" ? "rtl" : "ltr"}>
          <div>{res.translation}</div>
          {res.missing_numbers.length > 0 && (
            <small lang={uiLang} className="mt-error">
              {t(language, "Check these numbers against the English:")}{" "}
              {res.missing_numbers.join(", ")}
            </small>
          )}
          {res.appended_facts.length > 0 && (
            <small lang={uiLang}>
              {t(language, "The model dropped {facts}; it was put back from the original.", {
                facts: res.appended_facts.join("; "),
              })}
            </small>
          )}
          {res.note === "lighter-model-used-because-memory-is-low" && (
            <small lang={uiLang}>
              {t(
                language,
                "Memory is low on this computer, so the smaller model answered. Close some applications and translate again for the better translation.",
              )}
            </small>
          )}
          <small lang={uiLang}>
            <b>{t(language, "Machine translation")}</b> · {res.model} ·{" "}
            {res.cached ? t(language, "cached") : `${res.seconds}s`} —{" "}
            {t(language, "the English wording is what the contract says.")}
          </small>
        </div>
      )}
    </div>
  );
}
