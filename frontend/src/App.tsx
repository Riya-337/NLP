import { useEffect, useState } from "react";
import { api } from "./api";
import { Banner, Spinner } from "./components/Common";
import { LangBar } from "./components/LangBar";
import { tr, useLang } from "./lib/i18n";
import { Analyze } from "./pages/Analyze";
import { Fresh } from "./pages/Fresh";
import { Method } from "./pages/Method";
import { Results } from "./pages/Results";
import { Study } from "./pages/Study";
import type { Meta } from "./types";

type Page = "analyze" | "results" | "study" | "fresh" | "method";
const PAGES: { id: Page; label: string }[] = [
  { id: "analyze", label: "Analyse" },
  { id: "results", label: "Results" },
  { id: "study", label: "Faithfulness study" },
  { id: "fresh", label: "Indian sample" },
  { id: "method", label: "Method" },
];

const fromHash = (): Page => {
  const h = location.hash.replace("#/", "") as Page;
  return PAGES.some((p) => p.id === h) ? h : "analyze";
};

export function App() {
  const { lang } = useLang(); // re-render the shell (nav, footer) when the language changes
  const [page, setPage] = useState<Page>(fromHash());
  const [visited, setVisited] = useState<Set<Page>>(new Set([fromHash()]));
  const [meta, setMeta] = useState<Meta | null>(null);
  const [err, setErr] = useState("");
  const [theme, setTheme] = useState<string>(() => localStorage.getItem("crisk.theme") ?? "");

  useEffect(() => {
    api.meta().then(setMeta).catch((e) => setErr(String(e.message)));
  }, []);
  useEffect(() => {
    const on = () => { const p = fromHash(); setPage(p); setVisited((v) => new Set(v).add(p)); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  useEffect(() => {
    if (theme) document.documentElement.dataset.theme = theme;
    else delete document.documentElement.dataset.theme;
    try { theme ? localStorage.setItem("crisk.theme", theme) : localStorage.removeItem("crisk.theme"); } catch { /* ignore */ }
  }, [theme]);

  const go = (p: Page) => { location.hash = `#/${p}`; };
  const dark = theme ? theme === "dark" : window.matchMedia("(prefers-color-scheme: dark)").matches;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v16M8 20h8" stroke="#fff" strokeWidth="1.8" /><path d="M5.5 7h13" stroke="#d9b97a" strokeWidth="1.8" /><path d="M6 7l-3 6.5a3.5 3.5 0 0 0 6 0L6 7zM18 7l-3 6.5a3.5 3.5 0 0 0 6 0L18 7z" stroke="#fff" strokeWidth="1.5" /></svg>
          </span>
          <span className="brand-name">Clause Risk Lab</span> <small>evidence-grounded contract review</small>
        </div>
        <nav className="nav" aria-label="Pages">
          {PAGES.map((p) => (
            <button key={p.id} aria-current={page === p.id ? "page" : undefined} onClick={() => go(p.id)}>{tr(p.label)}</button>
          ))}
        </nav>
        <LangBar />
        <button className="iconbtn" title={dark ? "Switch to light" : "Switch to dark"} aria-label="Toggle theme" onClick={() => setTheme(dark ? "light" : "dark")}>{dark ? "☀" : "☾"}</button>
      </header>
      <main className="main">
        {err && <Banner tone="bad">Could not reach the API: {err}. Start it with <code>python -m src.serve.app</code>.</Banner>}
        {!meta && !err && <Spinner label="Loading…" />}
        {meta && (
          <>
            <div hidden={page !== "analyze"}><Analyze meta={meta} /></div>
            {visited.has("results") && <div hidden={page !== "results"}><Results meta={meta} /></div>}
            {visited.has("study") && <div hidden={page !== "study"}><Study /></div>}
            {visited.has("fresh") && <div hidden={page !== "fresh"}><Fresh /></div>}
            {visited.has("method") && <div hidden={page !== "method"}><Method meta={meta} /></div>}
          </>
        )}
      </main>
      <footer className="disclaimer-bar">{lang === "hi"
        ? tr("Not legal advice. This tool highlights patterns that may disadvantage a party; it does not judge whether any clause is lawful or enforceable.")
        : <>Not legal advice. This tool highlights patterns that <em>may</em> disadvantage a party; it does not judge whether any clause is lawful or enforceable.</>}</footer>
    </div>
  );
}
