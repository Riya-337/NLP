import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
  ExternalLink,
  FlaskConical,
  Globe2,
  Info,
  Languages,
  LockKeyhole,
  Menu,
  Scale,
  TextSearch,
  X,
} from "lucide-react";

import { ReviewWorkspace } from "@/components/ReviewWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { LANGUAGES, type Language } from "@/lib/review";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Clause Risk Lab — Clearer contract reviews" },
      {
        name: "description",
        content:
          "A thoughtful, India-focused workspace for exploring contract clauses, their source wording, and legal reading pointers.",
      },
      { property: "og:title", content: "Clause Risk Lab — Clearer contract reviews" },
      {
        property: "og:description",
        content:
          "Explore contract wording with grounded examples and India-focused legal reading pointers.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ClauseRiskLab,
});

type Section = "Review" | "Results" | "Indian sample" | "Faithfulness study" | "Method";

// The annotation workspaces (Indian sample labelling, the blinded faithfulness study) live in the main app served by the backend.
const ANNOTATION_APP = "http://127.0.0.1:8000";

const navigation: { name: Section; icon: typeof TextSearch }[] = [
  { name: "Review", icon: TextSearch },
  { name: "Results", icon: FlaskConical },
  { name: "Indian sample", icon: Globe2 },
  { name: "Faithfulness study", icon: ClipboardCheck },
  { name: "Method", icon: CircleHelp },
];

function ClauseRiskLab() {
  const [section, setSection] = useState<Section>("Review");
  const [language, setLanguage] = useState<Language>("English");
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  function navigateToSection(next: Section) {
    setSection(next);
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="app-shell">
      <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
        <div className="brand-row">
          <a className="brand" href="#review" onClick={() => navigateToSection("Review")}>
            <span className="brand-mark">
              <Scale aria-hidden="true" />
            </span>
            <span className="brand-copy">
              <strong>Clause Risk Lab</strong>
              <small>Grounded contract review</small>
            </span>
          </a>
          <Button
            className="mobile-menu-close"
            variant="ghost"
            size="icon"
            aria-label="Close navigation"
            onClick={() => setMenuOpen(false)}
          >
            <X />
          </Button>
        </div>
        <div className="workspace-caption">WORKSPACE</div>
        <nav className="main-navigation" aria-label="Main navigation">
          {navigation.map(({ name, icon: Icon }) => (
            <Button
              key={name}
              variant="ghost"
              onClick={() => navigateToSection(name)}
              className={`nav-link ${section === name ? "nav-link-active" : ""}`}
              aria-current={section === name ? "page" : undefined}
            >
              <Icon aria-hidden="true" />
              <span>{name}</span>
              {name === "Indian sample" && <span className="nav-count">0</span>}
              {name === "Results" && <ChevronRight className="nav-arrow" aria-hidden="true" />}
            </Button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="privacy-note">
            <LockKeyhole aria-hidden="true" />
            <span>
              <strong>Your wording stays yours.</strong>
              <small>Analysed on this computer; never sent to a third party.</small>
            </span>
          </div>
          <div className="prototype-note">
            <span className="prototype-dot" /> Local analysis connected
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <Button
            className="mobile-menu-trigger"
            variant="ghost"
            size="icon"
            aria-label="Open navigation"
            onClick={() => setMenuOpen(true)}
          >
            <Menu />
          </Button>
          <div className="breadcrumbs">
            <span>Workspace</span>
            <ChevronRight aria-hidden="true" />
            <strong>{section}</strong>
          </div>
          <div className="topbar-controls">
            <div className="language-picker" aria-label="Display language">
              <Languages aria-hidden="true" />
              {LANGUAGES.map((option) => (
                <Button
                  key={option}
                  variant="ghost"
                  className={`language-button ${language === option ? "language-active" : ""}`}
                  onClick={() => setLanguage(option)}
                >
                  {option}
                </Button>
              ))}
            </div>
            <span className="topbar-divider" />
            <a
              className="help-link"
              href="#method"
              onClick={(event) => {
                event.preventDefault();
                navigateToSection("Method");
              }}
            >
              <CircleHelp aria-hidden="true" /> <span>Help &amp; method</span>
            </a>
          </div>
        </header>

        {notice && (
          <div className="notice-banner" role="status">
            <Info aria-hidden="true" />
            <span>{notice}</span>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Dismiss message"
              onClick={() => setNotice("")}
            >
              <X />
            </Button>
          </div>
        )}

        <main id="review" className="main-content">
          {/* kept mounted so switching sections does not lose the text or the results */}
          <div hidden={section !== "Review"}>
            <ReviewWorkspace language={language} onNotice={setNotice} goto={navigateToSection} />
          </div>
          {section !== "Review" && (
            <SectionContent section={section} setSection={navigateToSection} />
          )}
        </main>
      </div>
    </div>
  );
}

function SectionContent({
  section,
  setSection,
}: {
  section: Exclude<Section, "Review">;
  setSection: (section: Section) => void;
}) {
  const details: Record<
    Exclude<Section, "Review">,
    { eyebrow: string; title: string; subtitle: string; icon: typeof FlaskConical }
  > = {
    Results: {
      eyebrow: "RESEARCH SNAPSHOT",
      title: "What the evaluations show.",
      subtitle:
        "A transparent overview of reported model results, evidence quality, and work still to be done.",
      icon: FlaskConical,
    },
    "Indian sample": {
      eyebrow: "INDIA-FOCUSED EVALUATION",
      title: "Room for Indian examples.",
      subtitle:
        "A place to prepare Indian contract samples and measure how well existing systems handle them.",
      icon: Globe2,
    },
    "Faithfulness study": {
      eyebrow: "HUMAN REVIEW STUDY",
      title: "Do explanations follow the words?",
      subtitle:
        "The proposed study tests whether plain-language reasons are supported by the exact quoted clause.",
      icon: ClipboardCheck,
    },
    Method: {
      eyebrow: "ABOUT THIS RESEARCH",
      title: "How to read this work.",
      subtitle:
        "The numbers describe a research prototype—not legal advice, a prediction of legal outcomes, or a guarantee.",
      icon: CircleHelp,
    },
  };
  const detail = details[section];
  const Icon = detail.icon;
  return (
    <div className="research-page">
      <div className="page-heading research-heading">
        <div>
          <div className="eyebrow">
            <span className="eyebrow-rule" /> {detail.eyebrow}
          </div>
          <h1>{detail.title}</h1>
          <p>{detail.subtitle}</p>
        </div>
        <span className="research-heading-icon">
          <Icon aria-hidden="true" />
        </span>
      </div>
      {section === "Results" && (
        <>
          <div className="preview-banner">
            <FlaskConical aria-hidden="true" />
            <div>
              <strong>Reported research results</strong>
              <span>
                These are the project’s offline evaluation figures, not a live analysis of your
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
              value="0.773"
              detail="Macro-F1 · test set"
              tone="metric-olive"
            />
            <Metric
              label="Unfair-ToS · Legal-BERT"
              value="0.779"
              detail="Macro-F1 · test set"
              tone="metric-gold"
            />
            <Metric
              label="Difference between models"
              value="p = 0.78"
              detail="Not statistically significant"
              tone="metric-rose"
            />
          </div>
          <div className="research-columns">
            <section className="research-section">
              <SectionLabel>HIGHLIGHT QUALITY</SectionLabel>
              <h2>Finding the words behind a flag</h2>
              <p>
                In the evaluated Unfair-ToS test set, TF-IDF’s exact word highlights performed
                better than Integrated Gradients. Attention-rollout highlights were no better than
                random.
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
              <SectionLabel>WHAT IS STILL MISSING</SectionLabel>
              <h2>Some results aren’t available yet</h2>
              <p>
                Several research tasks need to be completed before those findings can be reported.
              </p>
              <ul className="checklist">
                <li>
                  <span className="check-empty" /> Indian sample annotations{" "}
                  <Badge variant="outline" className="status-muted">
                    Not started
                  </Badge>
                </li>
                <li>
                  <span className="check-empty" /> Human study codebook{" "}
                  <Badge variant="outline" className="status-muted">
                    Not frozen
                  </Badge>
                </li>
                <li>
                  <span className="check-empty" /> Hindi and simple-language review{" "}
                  <Badge variant="outline" className="status-amber">
                    To review
                  </Badge>
                </li>
                <li>
                  <span className="check-empty" /> Seven legal pointers{" "}
                  <Badge variant="outline" className="status-amber">
                    To verify
                  </Badge>
                </li>
              </ul>
            </section>
          </div>
          <div className="research-columns">
            <section className="research-section">
              <SectionLabel>OFFLINE TRANSLATION</SectionLabel>
              <h2>Translating quotes on this computer</h2>
              <p>
                Against the author’s own Hindi on 153 sentence pairs, the larger model (NLLB-200)
                scored chrF 43.4 and the small model 33.5: modest scores, from a reference that no
                native speaker has checked. Every result is checked for changed numbers, and the
                English wording is what counts.
              </p>
            </section>
            <section className="research-section">
              <SectionLabel>ALSO REPORTED</SectionLabel>
              <h2>Other figures</h2>
              <p>
                CUAD unit-level macro AUPRC for TF-IDF: 0.439. Cross-dataset transfer was evaluated
                for TF-IDF only.
              </p>
            </section>
          </div>
        </>
      )}
      {section === "Indian sample" && (
        <>
          <div className="empty-research-state">
            <span className="empty-state-icon">
              <Globe2 aria-hidden="true" />
            </span>
            <Badge variant="outline" className="status-muted">
              NOT ANNOTATED YET
            </Badge>
            <h2>No Indian sample documents yet</h2>
            <p>
              The project includes two fictional Indian examples for interface demonstrations. No
              real documents have been added to the research evaluation. Labelling real documents is
              done in the annotation workspace of the main app.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <Button className="analyze-button" onClick={() => setSection("Review")}>
                Explore a fictional example
              </Button>
              <Button variant="outline" asChild>
                <a href={`${ANNOTATION_APP}/#/fresh`} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden="true" /> Open the annotation workspace
                </a>
              </Button>
            </div>
          </div>
          <div className="research-columns">
            <section className="research-section">
              <SectionLabel>INDIA-SPECIFIC CUES</SectionLabel>
              <h2>What the rules look for</h2>
              <p>
                Twelve rule-based cues use matching source text rather than a generated explanation.
              </p>
              <div className="tag-list">
                <span>Governing law</span>
                <span>Named courts</span>
                <span>Arbitration seat</span>
                <span>Arbitrator appointment</span>
                <span>Stamp duty</span>
                <span>GST</span>
                <span>Indemnity</span>
                <span>Force majeure</span>
                <span>Delay penalties</span>
                <span>Indian statutes</span>
              </div>
            </section>
            <section className="research-section">
              <SectionLabel>READING POINTERS</SectionLabel>
              <h2>Curated context—not a verdict</h2>
              <p>
                Ten Indian-law pointers are included. Each describes who it may apply to, what to
                check, and how well its source is supported; seven are still marked to verify.
              </p>
              <ul className="checklist">
                <li>
                  Contract Act · Sections 27, 28, 74{" "}
                  <Badge variant="outline" className="status-amber">
                    Partly verified
                  </Badge>
                </li>
                <li>
                  Consumer Protection Act{" "}
                  <Badge variant="outline" className="status-amber">
                    To verify
                  </Badge>
                </li>
                <li>
                  Arbitration Act{" "}
                  <Badge variant="outline" className="status-amber">
                    To verify
                  </Badge>
                </li>
                <li>
                  DPDP Act · stamp duty · Article 299{" "}
                  <Badge variant="outline" className="status-amber">
                    To verify
                  </Badge>
                </li>
              </ul>
            </section>
          </div>
        </>
      )}
      {section === "Faithfulness study" && (
        <>
          <div className="preview-banner">
            <ClipboardCheck aria-hidden="true" />
            <div>
              <strong>Study design—not a completed study</strong>
              <span>
                No documents have been sampled for the real study, and no participant annotations
                exist yet.
              </span>
            </div>
            <Badge variant="outline" className="status-amber">
              PLANNED
            </Badge>
          </div>
          <div className="study-progress">
            <div className="study-progress-head">
              <div>
                <SectionLabel>PROPOSED STUDY</SectionLabel>
                <h2>From a frozen codebook to a careful comparison</h2>
              </div>
              <span className="study-count">
                0 <small>of 50 main items annotated</small>
              </span>
            </div>
            <div
              className="progress-track"
              role="img"
              aria-label="Study annotation progress: zero of 50 complete"
            >
              <span />
            </div>
            <div className="study-steps">
              <Step
                number="01"
                title="Freeze the codebook"
                note="Protocol not frozen"
                state="pending"
              />
              <Step number="02" title="Run the pilot" note="10 pilot items" state="pending" />
              <Step
                number="03"
                title="Check agreement"
                note="Pilot gate: α ≥ 0.6"
                state="pending"
              />
              <Step
                number="04"
                title="Annotate main items"
                note="20-item overlap"
                state="pending"
              />
            </div>
            <div style={{ marginTop: 14 }}>
              <Button variant="outline" asChild>
                <a href={`${ANNOTATION_APP}/#/study`} target="_blank" rel="noreferrer">
                  <ExternalLink aria-hidden="true" /> Open the study workspace
                </a>
              </Button>
            </div>
          </div>
          <div className="research-columns">
            <section className="research-section">
              <SectionLabel>50 MAIN ITEMS</SectionLabel>
              <h2>Balanced across two systems</h2>
              <p>
                25 TF-IDF items and 25 Legal-BERT items, sampled from a candidate pool after the
                protocol is finalized.
              </p>
              <ul className="checklist">
                <li>13 true positives per system</li>
                <li>8 false positives per system</li>
                <li>4 rare-label items per system</li>
              </ul>
            </section>
            <section className="research-section">
              <SectionLabel>ANALYSIS</SectionLabel>
              <h2>Compare human and automatic ratings</h2>
              <p>
                Agreement, adjudication, and an unblinded review of how human judgments correlate
                with automatic faithfulness scores.
              </p>
              <div className="callout-note">
                <Info aria-hidden="true" /> This study has not run. There are no annotations or
                agreement results to show.
              </div>
            </section>
          </div>
        </>
      )}
      {section === "Method" && (
        <>
          <div className="method-banner">
            <span className="method-emblem">
              <Scale aria-hidden="true" />
            </span>
            <div>
              <SectionLabel>A RESEARCH PROTOTYPE</SectionLabel>
              <h2>A useful question; not a legal answer.</h2>
              <p>
                Clause Risk Lab explores whether a plain-language reason actually follows from the
                quoted words. It cannot decide if a clause is lawful, fair, or enforceable.
              </p>
            </div>
          </div>
          <div className="research-columns method-columns">
            <section className="research-section">
              <SectionLabel>WHAT A FLAG SHOWS</SectionLabel>
              <ul className="method-list">
                <li>
                  <span className="method-number">01</span>
                  <span>
                    <strong>The exact words</strong>
                    <small>
                      A quote from the document, checked in your browser against the text in the
                      box.
                    </small>
                  </span>
                </li>
                <li>
                  <span className="method-number">02</span>
                  <span>
                    <strong>Why they may matter</strong>
                    <small>
                      A short, cautious explanation tied to what the quote says. In Simple English
                      or Hindi, hand-written and not yet reviewed by a native speaker.
                    </small>
                  </span>
                </li>
                <li>
                  <span className="method-number">03</span>
                  <span>
                    <strong>Where to read further</strong>
                    <small>
                      Indian-law pointers for research—not conclusions about your rights.
                    </small>
                  </span>
                </li>
              </ul>
            </section>
            <section className="research-section">
              <SectionLabel>WHAT THE NUMBERS MEAN</SectionLabel>
              <h2>Accuracy is only one part.</h2>
              <p>
                Macro-F1 summarizes performance across labels. AUPRC measures precision against
                recall. Calibration estimates whether confidence scores align with observed
                outcomes.
              </p>
              <p>
                Uncertainty ranges use document-level resampling. Paired comparisons include a
                correction for multiple tests. Faithfulness checks compare matched evidence lengths
                against a random control.
              </p>
            </section>
          </div>
          <div className="limitations">
            <Info aria-hidden="true" />
            <div>
              <strong>Limitations to keep in view</strong>
              <p>
                Evaluated on specific public datasets; Indian examples are not annotated yet. Hindi
                and simple-language wording has not been reviewed by a native speaker or a lawyer.
                Machine translation can be wrong; the English wording is what counts. The prompted
                language model is off by default and was not tested at scale. Nothing here replaces
                advice from a qualified professional.
              </p>
            </div>
          </div>
        </>
      )}
      <ResearchFooter text="A college research project focused on grounded explanations and contract wording." />
    </div>
  );
}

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

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="section-label">{children}</div>;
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

function Step({
  number,
  title,
  note,
  state,
}: {
  number: string;
  title: string;
  note: string;
  state: string;
}) {
  return (
    <div className="study-step">
      <span className="step-number">{number}</span>
      <span className="step-indicator" data-state={state} />
      <strong>{title}</strong>
      <span className="step-note">{note}</span>
    </div>
  );
}

function ResearchFooter({ text }: { text: string }) {
  return (
    <div className="workspace-footer">
      <span>
        <Info aria-hidden="true" /> {text}
      </span>
      <span className="prototype-note-inline">
        <span className="prototype-dot" /> Research prototype
      </span>
    </div>
  );
}
