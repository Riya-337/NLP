import { Fragment, useEffect, useMemo, useState } from "react";
import { api } from "../api";
import { useLang } from "../lib/i18n";
import type { GlossaryTerm } from "../types";

let cache: GlossaryTerm[] | null = null;
let pending: Promise<GlossaryTerm[]> | null = null;

function useTerms(): GlossaryTerm[] {
  const [terms, setTerms] = useState<GlossaryTerm[]>(cache ?? []);
  useEffect(() => {
    if (cache) return;
    pending ??= api.glossary().then((g) => (cache = g.terms)).catch(() => (cache = []));
    pending.then(setTerms);
  }, []);
  return terms;
}

/** The verbatim quote with legal terms underlined; hover or tap one to see its meaning in the chosen language.
 *  The text itself is never changed - only wrapped. */
export function GlossaryText({ text }: { text: string }) {
  const { lang, helper } = useLang();
  const terms = useTerms();
  const re = useMemo(() => {
    if (!terms.length) return null;
    try {
      return new RegExp(`\\b(?:${terms.map((t) => `(${t.pattern})`).join("|")})\\b`, "gi");
    } catch {
      return null;
    }
  }, [terms]);
  if (!helper || !re) return <>{text}</>;

  const parts: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(re)) {
    const idx = m.slice(1).findIndex((g) => g !== undefined);
    const t = terms[idx];
    if (!t || m.index === undefined) continue;
    if (m.index > last) parts.push(<Fragment key={`t${last}`}>{text.slice(last, m.index)}</Fragment>);
    const meaning = lang === "hi" ? t.hi : t.simple;
    parts.push(
      <span key={`g${m.index}`} className="gl" tabIndex={0} role="note" data-tip={meaning} aria-label={`${m[0]}: ${meaning}`}>
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(<Fragment key={`t${last}`}>{text.slice(last)}</Fragment>);
  return <>{parts}</>;
}
