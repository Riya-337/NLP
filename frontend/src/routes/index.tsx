import { useEffect, useState } from "react";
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
import { LANG_CODE, LANGUAGES, loadLanguage, saveLanguage, t, type Language } from "@/lib/i18n";
import { LanguageProvider, useLang } from "@/lib/language-context";
import type { LiveCheck } from "@/lib/review";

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
  // The saved choice is read after the first render (the server cannot see it), and the page language tells screen readers and fonts which script to expect.
  useEffect(() => setLanguage(loadLanguage()), []);
  useEffect(() => {
    document.documentElement.lang = LANG_CODE[language] === "hi" ? "hi" : "en";
  }, [language]);
  const chooseLanguage = (next: Language) => {
    setLanguage(next);
    saveLanguage(next);
  };
  const [notice, setNotice] = useState("");
  // A message about a loaded file should not stay on screen for ever, or follow the reader to the other pages.
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => setNotice(""), 12000);
    return () => clearTimeout(id);
  }, [notice]);
  const [menuOpen, setMenuOpen] = useState(false);
  const status = useResearchStatus(section);
  // what the last contract check found, kept here so the Results page can show it live
  const [liveCheck, setLiveCheck] = useState<LiveCheck | null>(null);

  function navigateToSection(next: Section) {
    setSection(next);
    setNotice("");
    setMenuOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <LanguageProvider language={language}>
      <div className="app-shell">
        <aside className={`sidebar ${menuOpen ? "sidebar-open" : ""}`}>
          <div className="brand-row">
            <a className="brand" href="#review" onClick={() => navigateToSection("Review")}>
              <span className="brand-mark">
                <Scale aria-hidden="true" />
              </span>
              <span className="brand-copy">
                <strong>{t(language, "Clause Risk Lab")}</strong>
                <small>{t(language, "Grounded contract review")}</small>
              </span>
            </a>
            <Button
              className="mobile-menu-close"
              variant="ghost"
              size="icon"
              aria-label={t(language, "Close navigation")}
              onClick={() => setMenuOpen(false)}
            >
              <X />
            </Button>
          </div>
          <div className="workspace-caption">{t(language, "WORKSPACE")}</div>
          <nav className="main-navigation" aria-label={t(language, "Main navigation")}>
            {navigation.map(({ name, icon: Icon }) => (
              <Button
                key={name}
                variant="ghost"
                onClick={() => navigateToSection(name)}
                className={`nav-link ${section === name ? "nav-link-active" : ""}`}
                aria-current={section === name ? "page" : undefined}
              >
                <Icon aria-hidden="true" />
                <span>{t(language, name)}</span>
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
                <strong>{t(language, "Your wording stays yours.")}</strong>
                <small>
                  {t(language, "Analysed on this computer; never sent to a third party.")}
                </small>
              </span>
            </div>
            <div className="prototype-note">
              <span className="prototype-dot" /> {t(language, "Local analysis connected")}
            </div>
          </div>
        </aside>

        <div className="workspace">
          <header className="topbar">
            <Button
              className="mobile-menu-trigger"
              variant="ghost"
              size="icon"
              aria-label={t(language, "Open navigation")}
              onClick={() => setMenuOpen(true)}
            >
              <Menu />
            </Button>
            <div className="breadcrumbs">
              <span>{t(language, "Workspace")}</span>
              <ChevronRight aria-hidden="true" />
              <strong>{t(language, section)}</strong>
            </div>
            <div className="topbar-controls">
              <div className="language-picker" aria-label={t(language, "Display language")}>
                <Languages aria-hidden="true" />
                {LANGUAGES.map((option) => (
                  <Button
                    key={option}
                    variant="ghost"
                    className={`language-button ${language === option ? "language-active" : ""}`}
                    onClick={() => chooseLanguage(option)}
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
                <CircleHelp aria-hidden="true" /> <span>{t(language, "Help & method")}</span>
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
                aria-label={t(language, "Dismiss message")}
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
                onSummary={setLiveCheck}
              />
            </div>
            {section !== "Review" && (
              <SectionContent
                section={section}
                setSection={navigateToSection}
                status={status}
                liveCheck={liveCheck}
              />
            )}
          </main>
        </div>
      </div>
    </LanguageProvider>
  );
}

function SectionContent({
  section,
  setSection,
  status,
  liveCheck,
}: {
  liveCheck: LiveCheck | null;
  section: Exclude<Section, "Review">;
  setSection: (section: Section) => void;
  status: ResearchStatus;
}) {
  const language = useLang();
  const details: Record<
    Exclude<Section, "Review">,
    { eyebrow: string; title: string; subtitle: string; icon: typeof FlaskConical }
  > = {
    Results: {
      eyebrow: "RESEARCH SNAPSHOT",
      title: "What the checker found, and how well it does.",
      subtitle:
        "The top of this page follows what you do: the contract you last checked and your marks on the Indian documents. The saved research figures come after.",
      icon: FlaskConical,
    },
    "Indian sample": {
      eyebrow: "TEST ON INDIAN DOCUMENTS",
      title: "Test the checker on Indian documents.",
      subtitle:
        "Mark real Indian documents by hand, so the app can measure how well its checker works on them.",
      icon: Globe2,
    },
    "Faithfulness study": {
      eyebrow: "RATING STUDY",
      title: "Do the reasons follow the words?",
      subtitle:
        "A small study: two people rate whether each plain-language reason really follows from the exact words of the clause, without knowing which tool wrote it.",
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
            <span className="eyebrow-rule" /> {t(language, detail.eyebrow)}
          </div>
          <h1>{t(language, detail.title)}</h1>
          <p>{t(language, detail.subtitle)}</p>
        </div>
        <span className="research-heading-icon">
          <Icon aria-hidden="true" />
        </span>
      </div>
      {section === "Results" && (
        <ResultsPage status={status} liveCheck={liveCheck} goto={setSection} />
      )}
      {section === "Indian sample" && (
        <>
          <FreshWorkspace onChange={status.reload} />
          <div className="research-columns">
            <section className="research-section">
              <SectionLabel>{t(language, "INDIA-SPECIFIC CUES")}</SectionLabel>
              <h2>{t(language, "What the rules look for")}</h2>
              <p>
                {t(
                  language,
                  "Twelve rule-based cues use matching source text rather than a generated explanation.",
                )}
              </p>
              <div className="tag-list">
                <span>{t(language, "Governing law")}</span>
                <span>{t(language, "Named courts")}</span>
                <span>{t(language, "Arbitration seat")}</span>
                <span>{t(language, "Arbitrator appointment")}</span>
                <span>{t(language, "Stamp duty")}</span>
                <span>{t(language, "GST")}</span>
                <span>{t(language, "Indemnity")}</span>
                <span>{t(language, "Force majeure")}</span>
                <span>{t(language, "Delay penalties")}</span>
                <span>{t(language, "Indian statutes")}</span>
              </div>
            </section>
            <section className="research-section">
              <SectionLabel>{t(language, "READING POINTERS")}</SectionLabel>
              <h2>{t(language, "Curated context—not a verdict")}</h2>
              <p>
                {status.lens
                  ? t(
                      language,
                      "{n} Indian-law pointers are included. Each describes who it may apply to, what to check, and how well its source is supported; {open} are still marked to verify.",
                      {
                        n: status.lens.entries.length,
                        open: status.lens.entries.filter((e) => e.status === "to-verify").length,
                      },
                    )
                  : t(
                      language,
                      "Indian-law pointers are included. Each describes who it may apply to, what to check, and how well its source is supported.",
                    )}
              </p>
              <ul className="checklist">
                <li>
                  {t(language, "Contract Act · Sections 27, 28, 74")}{" "}
                  <Badge variant="outline" className="status-amber">
                    {t(language, "Partly verified")}
                  </Badge>
                </li>
                <li>
                  {t(language, "Consumer Protection Act")}{" "}
                  <Badge variant="outline" className="status-amber">
                    {t(language, "To verify")}
                  </Badge>
                </li>
                <li>
                  {t(language, "Arbitration Act")}{" "}
                  <Badge variant="outline" className="status-amber">
                    {t(language, "To verify")}
                  </Badge>
                </li>
                <li>
                  {t(language, "DPDP Act · stamp duty · Article 299")}{" "}
                  <Badge variant="outline" className="status-amber">
                    {t(language, "To verify")}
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
              <SectionLabel>{t(language, "50 MAIN ITEMS")}</SectionLabel>
              <h2>{t(language, "Balanced across two systems")}</h2>
              <p>
                {t(
                  language,
                  "25 TF-IDF items and 25 Legal-BERT items, sampled from a candidate pool after the protocol is finalized.",
                )}
              </p>
              <ul className="checklist">
                <li>{t(language, "13 true positives per system")}</li>
                <li>{t(language, "8 false positives per system")}</li>
                <li>{t(language, "4 rare-label items per system")}</li>
              </ul>
            </section>
            <section className="research-section">
              <SectionLabel>{t(language, "ANALYSIS")}</SectionLabel>
              <h2>{t(language, "Compare human and automatic ratings")}</h2>
              <p>
                {t(
                  language,
                  "Agreement, adjudication, and an unblinded review of how human judgments correlate with automatic faithfulness scores.",
                )}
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
              <SectionLabel>{t(language, "A RESEARCH PROTOTYPE")}</SectionLabel>
              <h2>{t(language, "A useful question; not a legal answer.")}</h2>
              <p>
                {t(
                  language,
                  "Clause Risk Lab explores whether a plain-language reason actually follows from the quoted words. It cannot decide if a clause is lawful, fair, or enforceable.",
                )}
              </p>
            </div>
          </div>
          <div className="research-columns method-columns">
            <section className="research-section">
              <SectionLabel>{t(language, "WHAT A FLAG SHOWS")}</SectionLabel>
              <ul className="method-list">
                <li>
                  <span className="method-number">01</span>
                  <span>
                    <strong>{t(language, "The exact words")}</strong>
                    <small>
                      {t(
                        language,
                        "A quote from the document, checked in your browser against the text in the box.",
                      )}
                    </small>
                  </span>
                </li>
                <li>
                  <span className="method-number">02</span>
                  <span>
                    <strong>{t(language, "Why they may matter")}</strong>
                    <small>
                      {t(language, "A short, cautious explanation tied to what the quote says.")}
                    </small>
                  </span>
                </li>
                <li>
                  <span className="method-number">03</span>
                  <span>
                    <strong>{t(language, "Where to read further")}</strong>
                    <small>
                      {t(
                        language,
                        "Indian-law pointers for research—not conclusions about your rights.",
                      )}
                    </small>
                  </span>
                </li>
              </ul>
            </section>
            <section className="research-section">
              <SectionLabel>{t(language, "WHAT THE NUMBERS MEAN")}</SectionLabel>
              <h2>{t(language, "Accuracy is only one part.")}</h2>
              <p>
                {t(
                  language,
                  "Macro-F1 summarizes performance across labels. AUPRC measures precision against recall. Calibration estimates whether confidence scores align with observed outcomes.",
                )}
              </p>
              <p>
                {t(
                  language,
                  "Uncertainty ranges use document-level resampling. Paired comparisons include a correction for multiple tests. Faithfulness checks compare matched evidence lengths against a random control.",
                )}
              </p>
            </section>
          </div>
          <div className="limitations">
            <Info aria-hidden="true" />
            <div>
              <strong>{t(language, "Limitations to keep in view")}</strong>
              <p>
                {t(
                  language,
                  "Evaluated on specific public datasets; Indian examples are not annotated yet. Hindi and simple-language wording has not been reviewed by a lawyer. The English wording is what counts. Nothing here replaces advice from a qualified professional.",
                )}
              </p>
            </div>
          </div>
        </>
      )}
      <ResearchFooter
        text={t(
          language,
          "A college research project focused on grounded explanations and contract wording.",
        )}
      />
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div className="section-label">{children}</div>;
}

function ResearchFooter({ text }: { text: string }) {
  const language = useLang();
  return (
    <div className="workspace-footer">
      <span>
        <Info aria-hidden="true" /> {text}
      </span>
      <span className="prototype-note-inline">
        <span className="prototype-dot" /> {t(language, "Research prototype")}
      </span>
    </div>
  );
}
