import { useEffect, useState } from "react";

import { api, type GlossaryTerm } from "@/lib/api";

let cache: GlossaryTerm[] | null = null;
let pending: Promise<GlossaryTerm[]> | null = null;

function load(): Promise<GlossaryTerm[]> {
  pending ??= api
    .glossary()
    .then((g) => (cache = g.terms))
    .catch(() => {
      pending = null; // the service may simply not be up yet: ask again next time instead of remembering the failure
      return [];
    });
  return pending;
}

/** The plain-word list, fetched once and shared by every card. An empty list (service down) simply turns the helper off. */
export function useGlossary(): GlossaryTerm[] {
  const [terms, setTerms] = useState<GlossaryTerm[]>(cache ?? []);
  useEffect(() => {
    if (cache) return;
    let live = true;
    void load().then((v) => {
      if (live) setTerms(v);
    });
    return () => {
      live = false;
    };
  }, []);
  return terms;
}
