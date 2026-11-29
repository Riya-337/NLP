import { useCallback, useEffect, useState } from "react";

import { api, type Lens } from "@/lib/api";
import type { FreshProgress, StudyState } from "@/lib/annotate";

/** The parts of the saved evaluation summary (`reports/tables/summary.json`) that the Results page quotes. */
export interface ResultsSummary {
  utos?: {
    n_test?: number;
    systems?: Record<string, { macro_f1?: { mean: number; ci?: [number, number] } }>;
    paired?: { a: string; b: string; metric: string; diff: number; p_value: number }[];
  };
  cuad?: { tfidf?: { unit_macro_auprc?: number } };
}

export interface ResearchStatus {
  fresh: FreshProgress | null;
  study: StudyState | null;
  lens: Lens | null;
  summary: ResultsSummary | null;
  reload: () => void;
}

/** What the research pages say about progress, read from the backend each time the reader opens one of them. A failed
 *  request leaves that part null (the page then says "unavailable" instead of guessing). */
const RESEARCH_SECTIONS = ["Results", "Indian sample", "Faithfulness study"];

export function useResearchStatus(currentSection: string): ResearchStatus {
  // Review and Method do not show this data: moving to them must not trigger another round of requests
  const section = RESEARCH_SECTIONS.includes(currentSection) ? currentSection : "other";
  const [fresh, setFresh] = useState<FreshProgress | null>(null);
  const [study, setStudy] = useState<StudyState | null>(null);
  const [lens, setLens] = useState<Lens | null>(null);
  const [summary, setSummary] = useState<ResultsSummary | null>(null);
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    const keep =
      <T>(set: (v: T | null) => void) =>
      (v: T | null) => {
        if (live) set(v);
      };
    api
      .get<FreshProgress>("/fresh/docs")
      .then(keep(setFresh))
      .catch(() => keep(setFresh)(null));
    api
      .get<StudyState>("/study/state")
      .then(keep(setStudy))
      .catch(() => keep(setStudy)(null));
    api
      .lens()
      .then(keep(setLens))
      .catch(() => keep(setLens)(null));
    if (section === "Results")
      api
        .get<ResultsSummary>("/results/summary")
        .then(keep(setSummary))
        .catch(() => keep(setSummary)(null));
    return () => {
      live = false;
    };
  }, [section, tick]);

  return { fresh, study, lens, summary, reload };
}
