import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import {
  ChevronRight,
  CircleHelp,
  ClipboardCheck,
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

import { FreshWorkspace } from "@/components/annotate/FreshWorkspace";
import { StudyWorkspace } from "@/components/annotate/StudyWorkspace";
import { ResultsPage } from "@/components/ResultsPage";
import { ReviewWorkspace } from "@/components/ReviewWorkspace";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useResearchStatus, type ResearchStatus } from "@/hooks/use-research-status";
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
  const status = useResearchStatus(section);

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
              {name === "Indian sample" && status.fresh && (
                <span className="nav-count">{status.fresh.n_docs}</span>
              )}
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
            <ReviewWorkspace
              language={language}
              active={section === "Review"}
              onNotice={setNotice}
              goto={navigateToSection}
            />
          </div>
          {section !== "Review" && (
            <SectionContent section={section} setSection={navigateToSection} status={status} />
          )}
        </main>
      </div>
    </div>
  );
}

function SectionContent({
  section,
  setSection,
  status,
}: {
  section: Exclude<Section, "Review">;
  setSection: (section: Section) => void;
  status: ResearchStatus;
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
      title: "Label Indian documents.",
      subtitle:
        "Prepare Indian contract samples and measure how well systems trained on US and EU text handle them.",
      icon: Globe2,
    },
    "Faithfulness study": {
      eyebrow: "HUMAN REVIEW STUDY",
      title: "Do explanations follow the words?",
      subtitle:
        "A blinded study of whether plain-language reasons are supported by the exact quoted clause.",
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
      {section === "Results" && <ResultsPage status={status} />}
      {section === "Indian sample" && (
        <>
          <FreshWorkspace onChange={status.reload} />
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
                {status.lens
                  ? `${status.lens.entries.length} Indian-law pointers are included. Each describes who it may apply to, what to check, and how well its source is supported; ${status.lens.entries.filter((e) => e.status === "to-verify").length} are still marked to verify.`
                  : "Indian-law pointers are included. Each describes who it may apply to, what to check, and how well its source is supported."}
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
          <StudyWorkspace />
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

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="section-label">{children}</div>;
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
