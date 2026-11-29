import { useState } from "react";
import { api } from "../api";
import { Card, Chip, Spinner } from "../components/Common";
import type { Meta } from "../types";

const DEMO_TEXT = "We may suspend or terminate your account at any time,   for any reason or\nno reason, without prior notice. IN NO EVENT SHALL THE COMPANY BE LIABLE FOR ANY INDIRECT DAMAGES.";
const DEMO_QUOTES = ["terminate your account at any time", "WE MAY SUSPEND OR TERMINATE your account at any time, for any reason or no reason", "We may suspend or terminate your accounts at any time for any reason or no reason, without prior notice", "the provider may charge a late fee on every invoice"];

/** The grounding validator as a public tool: does a claimed quote exist in the source, and how exactly? */
function QuoteChecker() {
  const [text, setText] = useState(DEMO_TEXT);
  const [quote, setQuote] = useState(DEMO_QUOTES[1]);
  const [res, setRes] = useState<Awaited<ReturnType<typeof api.ground>> | null>(null);
  const [busy, setBusy] = useState(false);
  const tone = (t: number) => (t === 1 ? "good" : t === 0 ? "bad" : "warn") as "good" | "bad" | "warn";
  return (
    <Card title="Try the grounding validator" aside={<span>the same cascade every system's evidence goes through</span>}>
      <div className="grid2">
        <label className="field">Source text<textarea rows={5} value={text} onChange={(e) => { setText(e.target.value); setRes(null); }} /></label>
        <div className="col">
          <label className="field">A quote a model claims is in the source
            <textarea rows={3} value={quote} onChange={(e) => { setQuote(e.target.value); setRes(null); }} />
          </label>
          <div className="row wrap">
            {DEMO_QUOTES.map((q, i) => <button key={i} className="chip is-click" onClick={() => { setQuote(q); setRes(null); }}>example {i + 1}</button>)}
            <button className="btn btn-sm right" disabled={busy || !quote.trim()} onClick={async () => { setBusy(true); try { setRes(await api.ground(text, quote)); } finally { setBusy(false); } }}>{busy ? <Spinner /> : "Check"}</button>
          </div>
        </div>
      </div>
      {res && (
        <div style={{ marginTop: 10 }}>
          <div className="row wrap">
            <Chip tone={tone(res.tier)}>{res.tier === 1 ? "tier 1 · exact" : res.tier === 2 ? "tier 2 · normalised (spaces / case / quotes)" : res.tier === 3 ? `tier 3 · fuzzy repair (${res.similarity.toFixed(0)}% similar)` : "failed · not in the text"}</Chip>
            {res.span && <span className="small muted">characters {res.span.start}–{res.span.end}</span>}
          </div>
          {res.span ? <div className="quote" style={{ marginTop: 8, whiteSpace: "pre-wrap" }}>{res.span.text}</div> : <div className="small muted" style={{ marginTop: 6 }}>Nothing close enough exists in the source (best partial-match score under 90). Never returned as an approximation.</div>}
          {res.tier === 3 && <p className="small muted">Fuzzy matches are <b>repairs</b>: the returned span is real text from the source, but it is not what the model wrote, and the app says so.</p>}
        </div>
      )}
    </Card>
  );
}

const Step = ({ n, title, children }: { n: string; title: string; children: React.ReactNode }) => (
  <div className="card" style={{ padding: "12px 14px", boxShadow: "none" }}>
    <div className="row" style={{ marginBottom: 4 }}><span className="chip chip-info">{n}</span><b>{title}</b></div>
    <div className="small muted">{children}</div>
  </div>
);

export function Method({ meta }: { meta: Meta }) {
  return (
    <div className="col" style={{ gap: 16 }}>
      <div className="hero">
        <h1>How it works — and what it cannot do</h1>
        <p>One pipeline takes a contract, flags clauses that may disadvantage the weaker party, and returns for each flag a <b>verbatim span</b> plus a plain-language reason. The project's real question is whether that reason <i>follows from</i> the span.</p>
      </div>

      <Card title="The pipeline">
        <div className="grid3">
          <Step n="1" title="Span-first segmentation">Raw text → structural blocks → legal-aware sentences → window fallback. Every unit keeps character offsets into the original text; a round-trip assertion guards every boundary.</Step>
          <Step n="2" title="Three systems, one interface">TF-IDF + logistic regression (exact rationales), fine-tuned Legal-BERT (integrated-gradients rationales; extractive QA on contracts), and a prompted LLM. All return the same <code>Prediction</code> objects.</Step>
          <Step n="3" title="Grounding layer">Whatever a system produces becomes a Span that provably exists in the source: exact → normalised → fuzzy repair → fail. The tier is recorded, never hidden.</Step>
          <Step n="4" title="Constrained explanations">Four slots (what it says · why it may disadvantage you · what to look for · verbatim source), ≤ 60 words. Claims are template-fixed; numbers and names come only from the span. If the span lacks the facts, the explanation <i>hedges</i>.</Step>
          <Step n="5" title="Automatic pre-screens">Invented numbers, invented entities, flipped polarity, legal-advice phrasing, length, reading level — run on every explanation. They bound unfaithfulness from below.</Step>
          <Step n="6" title="Human study">Blinded, codebook-frozen, pilot-gated annotation of 150 explanations. The only way to test <i>citation faithfulness</i>.</Step>
        </div>
      </Card>

      <div className="grid2">
        <Card title="Reading a finding">
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            <li><b>Confidence tier</b> (Possible / Likely / High) is where the calibrated probability sits relative to per-label thresholds tuned on held-out data. “Correct about 80% of the time” is a measured precision, not a feeling.</li>
            <li><b>✓ quote verified</b> means the highlighted text was checked against the document in your browser. For the LLM, a different tier means the model's quote was repaired or not found.</li>
            <li><b>Reviewer setting</b> trades precision for recall: Strict ≈ most reliable flags, Thorough ≈ everything plausible. The three are nested.</li>
            <li><b>Counterfactual probe</b> re-scores the clause with the highlight removed (comprehensiveness) and with only the highlight kept (sufficiency). If the score barely moves, the highlight is decoration.</li>
            <li><b>Agreement across systems</b> is a confidence signal; use “only where all systems agree” to shortlist.</li>
          </ul>
        </Card>
        <Card title="Metrics, plainly">
          <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
            <li><b>macro-F1</b> averages F1 over labels, so rare unfair types count as much as common ones. <b>micro-F1</b> is dominated by the “fair” majority and sits near 0.95 for everything — we print both conventions and never compare across them.</li>
            <li><b>AUPRC</b> is threshold-free and honest under extreme imbalance. <b>ECE</b> measures whether “0.9” means 90%.</li>
            <li><b>Comprehensiveness / sufficiency</b> (ERASER) test whether a rationale drove a prediction; they are optimisable proxies, which is why the human study exists.</li>
            <li><b>Groundedness</b> (does the span exist?) ≠ <b>faithfulness</b> (does the explanation follow from it?). A model can quote accurately and explain wrongly.</li>
          </ul>
        </Card>
      </div>

      <QuoteChecker />

      <Card title="Systems in this installation">
        <table className="t">
          <thead><tr><th>Profile</th><th>System</th><th>Status</th><th>Note</th></tr></thead>
          <tbody>
            {(["consumer", "commercial"] as const).flatMap((p) => (["tfidf", "legalbert", "llm"] as const).map((s) => {
              const st = meta.systems[p][s];
              return <tr key={p + s}><td>{p === "consumer" ? "Consumer terms (Unfair-ToS)" : "Commercial contracts (CUAD)"}</td><td>{meta.systems.names[s]}</td><td>{st.available ? <Chip tone="good">available</Chip> : <Chip tone="warn">unavailable</Chip>}</td><td className="small muted">{st.available ? `${st.labels.length} labels${st.model ? ` · ${st.model}` : ""}${st.checkpoint ? ` · ${st.checkpoint}` : ""}` : st.reason}</td></tr>;
            }))}
          </tbody>
        </table>
      </Card>

      <Card title="Limitations — stated plainly">
        <ol className="small" style={{ margin: 0, paddingLeft: 20, display: "grid", gap: 6 }}>
          <li><b>Not legal advice.</b> The system flags patterns; it does not assess enforceability, which is jurisdiction-dependent and fact-specific.</li>
          <li><b>Annotator expertise.</b> Unless a lawyer annotates, faithfulness judgements are non-expert. That is acceptable for <i>does the explanation follow from the span</i> (a logical question) but not for <i>is this clause actually unfair</i>.</li>
          <li><b>Contamination.</b> CUAD and Unfair-ToS are public and likely in LLM pre-training data. Read LLM public-split numbers next to the Indian-sample result.</li>
          <li><b>Narrow drafting traditions.</b> English, US and EU conventions only; neither dataset is a sample of contracts people actually sign. Out-of-domain documents degrade sharply — the app warns when a text looks unlike the training corpora.</li>
          <li><b>Automatic faithfulness metrics are gameable</b> (Hsia et al., 2024); treat them as proxies and lean on the human study.</li>
          <li><b>Explanation confound.</b> The encoder path grounds explanations by construction; the LLM path does not. The comparison is between architectures, not explanation generators held equal. Evidence is capped at three spans.</li>
          <li><b>Dual use.</b> The taxonomy that helps a consumer spot an unfair term also helps a drafter write one that evades detection.</li>
          <li><b>Unfair-ToS has no document ids</b> in LexGLUE, so bootstrap resampling uses blocks of consecutive sentences as a stand-in for documents; CUAD uses real documents.</li>
          <li><b>India.</b> The models were trained on US/EU text and nothing was trained on Indian data. The Indian-law pointers are static review notes: 7 of the 10 are marked <i>to verify</i> and none has been reviewed by a lawyer. The rule checks only find wording; they do not judge it. How much accuracy is lost on Indian documents is measured only once you annotate the Indian sample.</li>
          <li><b>Simple English and Hindi.</b> These are hand-written versions of the fixed explanation wording, label names and pointers, not machine translation, and they have not been reviewed by a native speaker or a lawyer. The Translate button runs a translation model on your own computer (NLLB-200 for ten Indian languages, or a small Hindi-only model as the lighter option). It starts only when you press the button and shuts down afterwards, which hands its memory back. Against the hand-written Hindi on 153 sentence pairs it scored chrF 43.4 (NLLB) and 33.5 (small model): modest scores, and the reference itself is unreviewed. Every result is checked for changed numbers; an amount or period the model changes is retranslated or put back from the original and flagged. It can still produce wrong or clumsy text, especially for long legal clauses, so the English wording is what counts. NLLB's weights are non-commercial. Languages with no installed model fall back to your browser's own translator when it has one.</li>
        </ol>
      </Card>
    </div>
  );
}
