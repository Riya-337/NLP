import { FlaskConical, Info } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { ResearchStatus } from "@/hooks/use-research-status";

const fix3 = (x: number | undefined) => (x == null ? "—" : x.toFixed(3));

function Metric({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string;
  detail: string;
  tone: string;
}) {
  return (
    <div className="metric-card">
      <span className={`metric-accent ${tone}`} />
      <span className="metric-label">{label}</span>
      <strong>{value}</strong>
      <span className="metric-detail">{detail}</span>
    </div>
  );
}

function Bar({ name, widthClass, score }: { name: string; widthClass: string; score: string }) {
  return (
    <div className="bar-row">
      <div className="bar-label">
        <span>{name}</span>
        <strong>{score}</strong>
      </div>
      <div className="bar-track">
        <span className={widthClass} />
      </div>
    </div>
  );
}

function Status({ tone, children }: { tone: "muted" | "amber" | "good"; children: string }) {
  return (
    <Badge
      variant="outline"
      className={
        tone === "amber" ? "status-amber" : tone === "good" ? "status-good" : "status-muted"
      }
    >
      {children}
    </Badge>
  );
}

/** The saved evaluation figures (read from the backend's results table) and an honest list of what is still missing, worked out from the real state. */
export function ResultsPage({ status }: { status: ResearchStatus }) {
  const { summary, fresh, study, lens } = status;
  const utos = summary?.utos;
  const tfidf = utos?.systems?.["tfidf"]?.macro_f1?.mean;
  const bert = utos?.systems?.["legalbert"]?.macro_f1?.mean;
  const paired = utos?.paired?.find((p) => p.metric === "macro_f1");
  const auprc = summary?.cuad?.tfidf?.unit_macro_auprc;

  const docs = fresh?.n_docs;
  const target = fresh?.targets.docs;
  const toVerify = lens?.entries.filter((e) => e.status === "to-verify").length;

  return (
    <>
      <div className="preview-banner">
        <FlaskConical aria-hidden="true" />
        <div>
          <strong>Reported research results</strong>
          <span>
            These are the project’s saved offline evaluation figures, not a live analysis of your
            contract.
          </span>
        </div>
        <Badge variant="outline" className="preview-badge">
          RESEARCH
        </Badge>
      </div>
      <div className="metrics-grid">
        <Metric
          label="Unfair-ToS · TF-IDF"
          value={fix3(tfidf)}
          detail="Macro-F1 · test set"
          tone="metric-olive"
        />
        <Metric
          label="Unfair-ToS · Legal-BERT"
          value={fix3(bert)}
          detail="Macro-F1 · test set"
          tone="metric-gold"
        />
        <Metric
          label="Difference between models"
          value={paired ? `p = ${paired.p_value.toFixed(2)}` : "—"}
          detail={
            paired
              ? paired.p_value < 0.05
                ? "Statistically significant"
                : "Not statistically significant"
              : "Results table unavailable"
          }
          tone="metric-rose"
        />
      </div>
      <div className="research-columns">
        <section className="research-section">
          <div className="section-label">HIGHLIGHT QUALITY</div>
          <h2>Finding the words behind a flag</h2>
          <p>
            In the evaluated Unfair-ToS test set, TF-IDF’s exact word highlights performed better
            than Integrated Gradients. Attention-rollout highlights were no better than random.
          </p>
          <div className="comparison-bars">
            <Bar name="TF-IDF exact highlights" widthClass="quality-high" score="Best" />
            <Bar name="Integrated Gradients" widthClass="quality-mid" score="Next" />
            <Bar name="Attention rollout" widthClass="quality-low" score="At random" />
          </div>
          <div className="callout-note">
            <Info aria-hidden="true" /> A highlighted phrase can help locate evidence; it cannot
            establish what a court would decide.
          </div>
        </section>
        <section className="research-section">
          <div className="section-label">WHAT IS STILL MISSING</div>
          <h2>Some results aren’t available yet</h2>
          <p>Several research tasks need to be completed before those findings can be reported.</p>
          <ul className="checklist">
            <li>
              <span className={docs && target && docs >= target ? "check-done" : "check-empty"} />{" "}
              Indian sample annotations{" "}
              {docs == null ? (
                <Status tone="muted">Unavailable</Status>
              ) : docs === 0 ? (
                <Status tone="muted">Not started</Status>
              ) : (
                <Status tone={docs >= (target ?? 1) ? "good" : "amber"}>
                  {`${docs} of ${target ?? "?"} documents`}
                </Status>
              )}
            </li>
            <li>
              <span className={study?.codebook.frozen ? "check-done" : "check-empty"} /> Human study
              codebook{" "}
              {study == null ? (
                <Status tone="muted">Unavailable</Status>
              ) : study.codebook.frozen ? (
                <Status tone="good">
                  {study.codebook.modified_since_freeze ? "Modified after freeze" : "Frozen"}
                </Status>
              ) : (
                <Status tone="muted">Not frozen</Status>
              )}
            </li>
            <li>
              <span className={study?.built ? "check-done" : "check-empty"} /> Blinded study sample{" "}
              {study == null ? (
                <Status tone="muted">Unavailable</Status>
              ) : study.built ? (
                <Status tone="good">Drawn</Status>
              ) : (
                <Status tone="muted">Not drawn</Status>
              )}
            </li>
            <li>
              <span className="check-empty" /> Hindi and simple-language review{" "}
              <Status tone="amber">To review</Status>
            </li>
            <li>
              <span className={toVerify === 0 ? "check-done" : "check-empty"} />{" "}
              {toVerify == null
                ? "Legal pointers"
                : `${toVerify} legal pointer${toVerify === 1 ? "" : "s"}`}{" "}
              {toVerify == null ? (
                <Status tone="muted">Unavailable</Status>
              ) : toVerify === 0 ? (
                <Status tone="good">All checked</Status>
              ) : (
                <Status tone="amber">To verify</Status>
              )}
            </li>
          </ul>
        </section>
      </div>
      <div className="research-columns">
        <section className="research-section">
          <div className="section-label">OFFLINE TRANSLATION</div>
          <h2>Translating quotes on this computer</h2>
          <p>
            Against the author’s own Hindi on 153 sentence pairs, the larger model (NLLB-200) scored
            chrF 43.4 and the small model 33.5: modest scores, from a reference that no native
            speaker has checked. Every result is checked for changed numbers, and the English
            wording is what counts.
          </p>
        </section>
        <section className="research-section">
          <div className="section-label">ALSO REPORTED</div>
          <h2>Other figures</h2>
          <p>
            CUAD unit-level macro AUPRC for TF-IDF: {fix3(auprc)}. Cross-dataset transfer was
            evaluated for TF-IDF only.
          </p>
        </section>
      </div>
    </>
  );
}
