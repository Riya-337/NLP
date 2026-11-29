import { FlaskConical, Info } from "lucide-react";

import { LiveResults } from "@/components/LiveResults";
import { Badge } from "@/components/ui/badge";
import type { ResearchStatus } from "@/hooks/use-research-status";
import { t } from "@/lib/i18n";
import { useLang } from "@/lib/language-context";
import type { LiveCheck } from "@/lib/review";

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
export function ResultsPage({
  status,
  liveCheck,
  goto,
}: {
  status: ResearchStatus;
  liveCheck: LiveCheck | null;
  goto: (s: "Review" | "Indian sample") => void;
}) {
  const language = useLang();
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
      <LiveResults liveCheck={liveCheck} goto={goto} />
      <div className="preview-banner">
        <FlaskConical aria-hidden="true" />
        <div>
          <strong>{t(language, "Reported research results")}</strong>
          <span>
            {t(
              language,
              "These are the project’s saved offline evaluation figures. They do not change when you check a contract. Your own live results are above.",
            )}
          </span>
        </div>
        <Badge variant="outline" className="preview-badge">
          {t(language, "RESEARCH")}
        </Badge>
      </div>
      <div className="metrics-grid">
        <Metric
          label={t(language, "Unfair-ToS · TF-IDF")}
          value={fix3(tfidf)}
          detail={t(language, "Macro-F1 · test set")}
          tone="metric-olive"
        />
        <Metric
          label={t(language, "Unfair-ToS · Legal-BERT")}
          value={fix3(bert)}
          detail={t(language, "Macro-F1 · test set")}
          tone="metric-gold"
        />
        <Metric
          label={t(language, "Difference between models")}
          value={paired ? `p = ${paired.p_value.toFixed(2)}` : "—"}
          detail={
            paired
              ? paired.p_value < 0.05
                ? t(language, "Statistically significant")
                : t(language, "Not statistically significant")
              : t(language, "Results table unavailable")
          }
          tone="metric-rose"
        />
      </div>
      <div className="research-columns">
        <section className="research-section">
          <div className="section-label">{t(language, "HIGHLIGHT QUALITY")}</div>
          <h2>{t(language, "Finding the words behind a flag")}</h2>
          <p>
            {t(
              language,
              "In the evaluated Unfair-ToS test set, TF-IDF’s exact word highlights performed better than Integrated Gradients. Attention-rollout highlights were no better than random.",
            )}
          </p>
          <div className="comparison-bars">
            <Bar
              name={t(language, "TF-IDF exact highlights")}
              widthClass="quality-high"
              score={t(language, "Best")}
            />
            <Bar
              name={t(language, "Integrated Gradients")}
              widthClass="quality-mid"
              score={t(language, "Next")}
            />
            <Bar
              name={t(language, "Attention rollout")}
              widthClass="quality-low"
              score={t(language, "At random")}
            />
          </div>
          <div className="callout-note">
            <Info aria-hidden="true" />{" "}
            {t(
              language,
              "A highlighted phrase can help locate evidence; it cannot establish what a court would decide.",
            )}
          </div>
        </section>
        <section className="research-section">
          <div className="section-label">{t(language, "WHAT IS STILL MISSING")}</div>
          <h2>{t(language, "Some results aren’t available yet")}</h2>
          <p>
            {t(
              language,
              "Several research tasks need to be completed before those findings can be reported.",
            )}
          </p>
          <ul className="checklist">
            <li>
              <span className={docs && target && docs >= target ? "check-done" : "check-empty"} />{" "}
              {t(language, "Indian sample annotations")}{" "}
              {docs == null ? (
                <Status tone="muted">{t(language, "Unavailable")}</Status>
              ) : docs === 0 ? (
                <Status tone="muted">{t(language, "Not started")}</Status>
              ) : (
                <Status tone={docs >= (target ?? 1) ? "good" : "amber"}>
                  {t(language, "{n} of {total} documents", { n: docs, total: target ?? "?" })}
                </Status>
              )}
            </li>
            <li>
              <span className={study?.codebook.frozen ? "check-done" : "check-empty"} />{" "}
              {t(language, "Human study codebook")}{" "}
              {study == null ? (
                <Status tone="muted">{t(language, "Unavailable")}</Status>
              ) : study.codebook.frozen ? (
                <Status tone="good">
                  {study.codebook.modified_since_freeze
                    ? t(language, "Modified after freeze")
                    : t(language, "Frozen")}
                </Status>
              ) : (
                <Status tone="muted">{t(language, "Not frozen")}</Status>
              )}
            </li>
            <li>
              <span className={study?.built ? "check-done" : "check-empty"} />{" "}
              {t(language, "Blinded study sample")}{" "}
              {study == null ? (
                <Status tone="muted">{t(language, "Unavailable")}</Status>
              ) : study.built ? (
                <Status tone="good">{t(language, "Drawn")}</Status>
              ) : (
                <Status tone="muted">{t(language, "Not drawn")}</Status>
              )}
            </li>

            <li>
              <span className={toVerify === 0 ? "check-done" : "check-empty"} />{" "}
              {toVerify == null
                ? t(language, "Legal pointers")
                : t(language, "{n} legal pointer|{n} legal pointers", { n: toVerify })}{" "}
              {toVerify == null ? (
                <Status tone="muted">{t(language, "Unavailable")}</Status>
              ) : toVerify === 0 ? (
                <Status tone="good">{t(language, "All checked")}</Status>
              ) : (
                <Status tone="amber">{t(language, "To verify")}</Status>
              )}
            </li>
          </ul>
        </section>
      </div>
      <div className="research-columns">
        <section className="research-section">
          <div className="section-label">{t(language, "OFFLINE TRANSLATION")}</div>
          <h2>{t(language, "Translating quotes on this computer")}</h2>
          <p>
            {t(
              language,
              "Against the author’s own Hindi on 153 sentence pairs, the larger model (NLLB-200) scored chrF 43.4 and the small model 33.5. Every result is checked for changed numbers, and the English wording is what counts.",
            )}
          </p>
        </section>
        <section className="research-section">
          <div className="section-label">{t(language, "ALSO REPORTED")}</div>
          <h2>{t(language, "Other figures")}</h2>
          <p>
            {t(
              language,
              "CUAD unit-level macro AUPRC for TF-IDF: {value}. Cross-dataset transfer was evaluated for TF-IDF only.",
              { value: fix3(auprc) },
            )}
          </p>
        </section>
      </div>
    </>
  );
}
