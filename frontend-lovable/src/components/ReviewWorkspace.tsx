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
  LockKeyhole,
  Scale,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Volume2,
  X,
} from "lucide-react";

import { GlossaryText } from "@/components/Glossary";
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
  TIER_LABEL,
  applyState,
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
  type ReviewState,
  type ReviewStates,
} from "@/lib/review";

const SAMPLES: { key: string; label: string; kind: string }[] = [
  { key: "india_consumer", label: "Sample · Indian e-commerce terms", kind: "Consumer terms" },
  { key: "india_government", label: "Sample · Indian works contract", kind: "Works contract" },
  { key: "consumer", label: "Sample · US-style consumer terms", kind: "Consumer terms" },
  { key: "commercial", label: "Sample · US-style supply agreement", kind: "Commercial contract" },
];

interface Run {
  status: "done" | "error";
  seconds?: number;
  n?: number;
  error?: string;
}
interface Analysis {
  text: string;
  profile: string;
  findings: Finding[];
  runs: Record<string, Run>;
  seconds?: number;
}

export function ReviewWorkspace({
  language,
  active,
  onNotice,
  goto,
}: {
  language: Language;
  /** false while another section is on screen: the keyboard shortcuts must then leave the keys alone */
  active: boolean;
  onNotice: (m: string) => void;
  goto: (s: "Method") => void;
}) {
  const lc = LANG_CODE[language];
  const [samples, setSamples] = useState<Record<string, string>>({});
  const [sampleKey, setSampleKey] = useState("india_consumer");
  const [documentText, setDocumentText] = useState("");
  const [sourceLabel, setSourceLabel] = useState("Sample");
  const [indiaLens, setIndiaLens] = useState(true);
  const [useBert, setUseBert] = useState(false);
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
      .catch(() =>
        setError("Could not reach the analysis service. Start it with: python -m src.serve.app"),
      );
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
  const items = useMemo(
    () => visibleItems(allItems, states, showDismissed),
    [allItems, states, showDismissed],
  );
  const counts = useMemo(() => reviewCounts(allItems, states), [allItems, states]);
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
        if (e.type === "doc") return { ...cur, text: e.text, profile: e.profile };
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
      await analyze({ text: documentText, systems }, onEvent, ac.signal);
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function handleFile(file?: File) {
    if (!file) return;
    try {
      let text: string;
      let note = `${file.name} is loaded.`;
      if (file.name.toLowerCase().endsWith(".txt")) text = await file.text();
      else {
        const r = await api.extract(file);
        text = r.text;
        note = `${file.name}: ${r.text.length.toLocaleString()} characters${r.info.pages ? `, ${r.info.pages} pages` : ""}${r.info.warning ? ` — ${r.info.warning}` : ""}`;
      }
      setDocumentText(text);
      setSourceLabel(file.name);
      setAnalysis(null);
      resetReview();
      setError("");
      onNotice(note);
    } catch (e) {
      onNotice(`Could not read ${file.name}: ${(e as Error).message}`);
    }
  }

  function showInText(item: Item) {
    const ta = areaRef.current;
    if (!ta || !analysis) return;
    const first = spansOf(item.lead, analysis.text)[0];
    const at = first ? locate(first, documentText) : null;
    if (!at) {
      onNotice("That wording is not in the text box any more, so it cannot be shown.");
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
      onNotice("Analyse the text first, then export.");
      return;
    }
    const L: string[] = [
      "# Clause Risk Lab — review",
      "",
      "> Not legal advice. These are pointers to read, not statements about whether a clause is lawful or enforceable.",
      "",
    ];
    if (lc !== "en")
      L.push(
        `> Explanations are in ${lc === "hi" ? "Hindi" : "Simple English"}: hand-written wording, not reviewed by a native speaker or a lawyer. Quotes are the original text.`,
        "",
      );
    const dismissed = allItems.filter((i) => states[i.key] === "dismissed").length;
    if (dismissed)
      L.push(
        `> ${dismissed} flag${dismissed === 1 ? " was" : "s were"} dismissed by the reader and ${dismissed === 1 ? "is" : "are"} left out of this export.`,
        "",
      );
    for (const it of allItems.filter((i) => states[i.key] !== "dismissed")) {
      const f = it.lead,
        ex = f.explanation,
        alt = lc !== "en" && ex ? ex.i18n?.[lc] : undefined,
        mark = states[it.key];
      L.push(
        `## ${(lc !== "en" && f.i18n?.[lc]?.display) || f.display} — ${it.rule ? "rule check" : TIER_LABEL[f.tier]}${mark === "reviewed" ? " · reviewed" : mark === "lawyer" ? " · needs a lawyer" : ""}`,
        "",
      );
      L.push(...spansOf(f, analysis.text).map((s) => `> ${s}`), "");
      if (ex)
        L.push(
          `**What it says.** ${alt?.says ?? ex.says}`,
          `**Why it may matter.** ${alt?.why ?? ex.why}`,
          `**What to check.** ${alt?.look ?? ex.look}`,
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
    onNotice("Markdown review downloaded.");
  }

  const kind = SAMPLES.find((s) => s.key === sampleKey)?.kind ?? "Your text";
  const modelRuns = analysis ? Object.entries(analysis.runs) : [];
  const nModel = items.filter((i) => !i.rule).length;
  const nRule = items.length - nModel;

  return (
    <>
      <div className="page-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-rule" /> A clearer first read
          </div>
          <h1>{t(language, "Understand what you’re signing.")}</h1>
          <p>Explore the wording, check what it says, and see what may be worth a closer look.</p>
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
                  {s.label}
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
              ? "Analysing on this computer…"
              : analysis?.seconds != null
                ? `Analysed in ${analysis.seconds}s · ${analysis.profile === "commercial" ? "commercial contract" : "consumer terms"} (auto-detected)`
                : "Connected to the local analysis service"}
          </strong>
          <span>
            {modelRuns.length
              ? modelRuns
                  .map(
                    ([s, r]) =>
                      `${s === "india" ? "India checks" : s === "tfidf" ? "TF-IDF" : s === "legalbert" ? "Legal-BERT" : s}: ${r.status === "done" ? `${r.n} in ${r.seconds}s` : `unavailable${r.error ? ` (${r.error.replace(/\.$/, "")})` : ""}`}`,
                  )
                  .join(" · ")
              : "Review aid, not legal advice. Your text is analysed here and never sent to a third party."}
          </span>
        </div>
        <Badge variant="outline" className="preview-badge">
          {analysis ? "LIVE" : "READY"}
        </Badge>
      </div>

      <div className="review-toolbar">
        <div className="document-identity">
          <span className="document-icon">
            <FileText aria-hidden="true" />
          </span>
          <div>
            <strong>{kind}</strong>
            <span>
              {sourceLabel} <span className="dot-separator">·</span> English
            </span>
          </div>
        </div>
        <div className="review-controls">
          <div className="india-control">
            <span className="india-flag" aria-hidden="true">
              IN
            </span>
            <span>{t(language, "India lens")}</span>
            <Switch checked={indiaLens} onCheckedChange={setIndiaLens} aria-label="India lens" />
          </div>
          <span className="control-divider" />
          <div className="india-control">
            <span>Legal-BERT</span>
            <Switch
              checked={useBert}
              onCheckedChange={(v) => {
                setUseBert(v);
                if (!v) setOnlyAgreement(false);
              }}
              aria-label="Also run Legal-BERT"
            />
          </div>
          <span className="control-divider" />
          <div className="india-control">
            <span>{t(language, "Word helper")}</span>
            <Switch checked={helper} onCheckedChange={setHelper} aria-label="Word helper" />
          </div>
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
          <span>{error}</span>
          <Button variant="ghost" size="icon" aria-label="Dismiss" onClick={() => setError("")}>
            <X />
          </Button>
        </div>
      )}

      <div className="review-grid">
        <section className="document-panel" aria-label="Document text">
          <div className="panel-heading">
            <div>
              <div className="panel-kicker">
                <span className="live-indicator" /> DOCUMENT
              </div>
              <h2>{t(language, "Source wording")}</h2>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Upload a document"
              title="Upload .txt, .pdf or .docx"
              onClick={() => fileRef.current?.click()}
            >
              <Upload aria-hidden="true" />
            </Button>
            <input
              ref={fileRef}
              className="visually-hidden"
              type="file"
              accept=".txt,.pdf,.docx,text/plain"
              aria-label="Upload a document"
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
            <span>{sourceLabel === "Sample" ? "Fictional sample" : "Your document"}</span>
          </div>
          <label className="visually-hidden" htmlFor="contract-text">
            Contract text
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
              <LockKeyhole aria-hidden="true" /> Analysed on this computer
            </span>
            <span>{documentText.length.toLocaleString()} characters</span>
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
            <span>Have your own text?</span>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="upload-file-button"
              onClick={() => fileRef.current?.click()}
            >
              Choose a file
            </Button>
            <span className="upload-limit">.txt, .pdf or .docx</span>
          </div>
          <div className="document-footnote">
            <Info aria-hidden="true" />
            <span>
              Edit the text freely: each quote is re-checked against what is in the box, so a quote
              you edit away shows as “not found”.
            </span>
          </div>
        </section>

        <section className="findings-panel" aria-label="Findings">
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
              {String(items.length).padStart(2, "0")} {items.length === 1 ? "flag" : "flags"}
            </Badge>
          </div>
          {!analysis && (
            <div className="finding-summary">
              <span className="finding-summary-icon">
                <Search aria-hidden="true" />
              </span>
              <span>
                Press “{t(language, "Check this text")}” to review the wording on the left. Each
                flag shows the exact words, a short reason, and where to read further.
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
                  ? "Reading the document…"
                  : items.length
                    ? `${nModel} clause${nModel === 1 ? "" : "s"} flagged by the models${nRule ? `, plus ${nRule} India rule check${nRule === 1 ? "" : "s"}` : ""}. A clean result is not a clean bill of health.`
                    : "Nothing was flagged. A clean result is not a clean bill of health."}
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
              <span className="shortcut-hint" title="Keyboard shortcuts">
                <kbd>j</kbd>
                <kbd>k</kbd> {t(language, "move")} · <kbd>r</kbd> {t(language, "reviewed")} ·{" "}
                <kbd>l</kbd> {t(language, "for a lawyer")} · <kbd>d</kbd> {t(language, "dismiss")} ·{" "}
                <kbd>Esc</kbd>
              </span>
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
          <div className="review-note">
            <ShieldCheck aria-hidden="true" />
            <span>
              A finding is only useful when the explanation follows from the words shown above it.
            </span>
          </div>
        </section>
      </div>

      <div className="bottom-controls">
        <div className="bottom-control-copy">
          <CheckCheck aria-hidden="true" />
          <span>
            <strong>Show only where systems agree</strong>
            <small>Needs Legal-BERT switched on, so two systems can be compared</small>
          </span>
        </div>
        <Switch
          checked={onlyAgreement}
          onCheckedChange={setOnlyAgreement}
          disabled={!useBert}
          aria-label="Show only findings where systems agree"
        />
        <span className="controls-unavailable">
          {useBert
            ? onlyAgreement
              ? "Showing clauses both systems flagged (plus rule checks)."
              : "Both systems will run on the next check."
            : "Switch Legal-BERT on above to compare."}
        </span>
      </div>

      <div className="workspace-footer">
        <span>
          <Info aria-hidden="true" /> Research prototype. Not legal advice.
        </span>
        <a
          href="#method"
          onClick={(e) => {
            e.preventDefault();
            goto("Method");
          }}
        >
          How this workspace works <ArrowRight aria-hidden="true" />
        </a>
      </div>
    </>
  );
}

const NO_TERMS: GlossaryTerm[] = [];
const STATE_LABEL: Record<ReviewState, string> = {
  reviewed: "Reviewed",
  lawyer: "Needs a lawyer",
  dismissed: "Dismissed",
};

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
          {FAMILY_NAME[f.family] ?? f.family}
        </Badge>
        {item.systems.length > 1 && (
          <Badge variant="outline" className="family-badge">
            {item.systems.length} systems agree
          </Badge>
        )}
        {state && (
          <Badge variant="outline" className="state-badge">
            {t(language, STATE_LABEL[state])}
          </Badge>
        )}
      </div>
      <h3>{name}</h3>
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
                  {x?.title ?? e.title} · {e.statute}, {e.section}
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
                  source ↗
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
        <ListenButton text={spoken} language={language} />
        <TranslateBox
          quote={spans.join(" … ")}
          clause={norm(analysedText.slice(f.unit.start, f.unit.end))}
          language={language}
          mt={mt}
        />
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
            ? "Exact text match"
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
  const [scope, setScope] = useState<"quote" | "clause">("quote");
  const [light, setLight] = useState(false);
  const [res, setRes] = useState<Translation | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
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
      if (text.length > (mt?.max_chars ?? 2000))
        throw new Error(
          `Too long for one translation (${text.length} characters). Translate the quote instead.`,
        );
      setRes(
        await api.translate({
          text,
          target: cur.code,
          ...(canChoose && light && lightEngine ? { engine: lightEngine.key } : {}),
        }),
      );
    } catch (e) {
      setErr((e as Error).message);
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
          aria-label="Translate into"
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
          aria-label="What to translate"
          value={scope}
          onChange={(e) => {
            setScope(e.target.value as "quote" | "clause");
            setRes(null);
          }}
        >
          <option value="quote">{t(language, "Quote")}</option>
          <option value="clause">{t(language, "Whole clause")}</option>
        </select>
        {canChoose && (
          <select
            className="inline-select"
            aria-label="Quality"
            value={light ? "light" : "better"}
            onChange={(e) => {
              setLight(e.target.value === "light");
              setRes(null);
            }}
          >
            <option value="better">
              Better (~{((bestEngine?.memory_mb ?? 0) / 1000).toFixed(1)} GB)
            </option>
            <option value="light">
              Light (~{((lightEngine?.memory_mb ?? 0) / 1000).toFixed(1)} GB)
            </option>
          </select>
        )}
        <Button size="sm" onClick={go} disabled={busy}>
          {busy ? "Translating…" : t(language, "Translate")}
        </Button>
        <Button size="icon" variant="ghost" aria-label="Close" onClick={() => setOpen(false)}>
          <X />
        </Button>
      </div>
      {err && <div className="mt-error">{err}</div>}
      {res && (
        <div className="mt-result" lang={cur.code} dir={cur.code === "ur" ? "rtl" : "ltr"}>
          <div>{res.translation}</div>
          {res.missing_numbers.length > 0 && (
            <small lang="en" dir="ltr" className="mt-error">
              Check these numbers against the English: {res.missing_numbers.join(", ")}
            </small>
          )}
          {res.appended_facts.length > 0 && (
            <small lang="en" dir="ltr">
              The model dropped {res.appended_facts.join("; ")}; it was put back from the original.
            </small>
          )}
          {res.note === "lighter-model-used-because-memory-is-low" && (
            <small lang="en" dir="ltr">
              Memory is low on this computer, so the smaller model answered. Close some applications
              and translate again for the better translation.
            </small>
          )}
          <small lang="en" dir="ltr">
            <b>{t(language, "Machine translation")}</b> · {res.model} ·{" "}
            {res.cached ? "cached" : `${res.seconds}s`} —{" "}
            {t(language, "the English wording is what the contract says.")}
          </small>
        </div>
      )}
    </div>
  );
}
