import { useEffect, useMemo, useState } from "react";

import { useVague } from "@/hooks/use-vague";
import { api, type PlainResult } from "@/lib/api";
import { LANG_CODE, t, type Language } from "@/lib/i18n";
import { friendlyError, gradeBand, gradeLabel, serverMessage } from "@/lib/review";

const BAND_LABEL = {
  easy: "easy to read",
  plain: "fairly plain",
  hard: "hard to read",
  "very hard": "very hard to read",
} as const;

/** At most this many context characters are sent with a clause (the whole document helps the converter restore capital letters in SHOUTED text). */
const CONTEXT_LIMIT = 100_000;

/**
 * "In plain words": the clause rewritten in everyday English by fixed word rules (POST /api/simplify), with the reading level
 * before and after, the list of what was swapped, and the unclear phrases in it (what they mean and what to ask).
 * Nothing is invented: a rewrite that fails a safety check (a number, a name or a "not" would change) is dropped and the original is shown.
 */
export function PlainPanel({
  clause,
  context,
  language,
}: {
  clause: string;
  context: string;
  language: Language;
}) {
  const lc = LANG_CODE[language];
  const vague = useVague();
  const [res, setRes] = useState<PlainResult | null>(null);
  const [err, setErr] = useState("");

  useEffect(() => {
    let live = true;
    setRes(null);
    setErr("");
    api
      .simplify([clause], context.slice(0, CONTEXT_LIMIT))
      .then((r) => {
        if (live) setRes(r.results[0] ?? null);
      })
      .catch((e: unknown) => {
        if (live) setErr(friendlyError(e));
      });
    return () => {
      live = false;
    };
  }, [clause, context]);

  const swaps = useMemo(() => {
    const seen = new Set<string>();
    const out: { before: string; after: string }[] = [];
    for (const c of res?.changes ?? []) {
      const key = `${c.before.toLowerCase()}|${c.after.toLowerCase()}`;
      if (!c.after || c.before === c.after || seen.has(key)) continue;
      seen.add(key);
      out.push({ before: c.before, after: c.after });
    }
    return out;
  }, [res]);

  const unclear = useMemo(() => {
    const items = new Map((vague?.items ?? []).map((i) => [i.id, i] as const));
    return (res?.ambiguities ?? []).flatMap((a) => {
      const item = items.get(a.id);
      return item
        ? [{ phrase: clause.slice(a.start, a.end), kind: vague?.kinds[item.kind]?.[lc], item }]
        : [];
    });
  }, [res, vague, clause, lc]);

  return (
    <div className="plain-box">
      <div className="probe-head">
        <strong>{t(language, "In plain words")}</strong>
        <span>
          {t(
            language,
            "Reworded by fixed word rules, not by a person: the original wording is what counts.",
          )}
        </span>
      </div>
      {err && <div className="mt-error">{serverMessage(language, err)}</div>}
      {!res && !err && <p className="probe-tip">{t(language, "Working…")}</p>}
      {res && (
        <>
          {res.changed ? (
            <div className="plain-cols">
              <div>
                <span className="plain-label">{t(language, "Original wording")}</span>
                <p lang="en" className="plain-text plain-original">
                  {clause}
                </p>
              </div>
              <div>
                <span className="plain-label">{t(language, "In plain words")}</span>
                <p lang="en" className="plain-text">
                  {res.plain}
                </p>
              </div>
            </div>
          ) : (
            <p className="plain-same" title={res.note ?? undefined}>
              {res.safe
                ? t(language, "Nothing to reword: this clause is already in everyday words.")
                : t(
                    language,
                    "The reworded version failed a safety check (a number, a name or a “not” would have changed), so the original wording is kept.",
                  )}
            </p>
          )}
          {res.metrics && res.changed && (
            <p className="plain-meta">
              {t(
                language,
                "Reading level: school grade {from} ({fromBand}) → grade {to} ({toBand}).",
                {
                  from: gradeLabel(res.metrics.before.fk_grade),
                  fromBand: t(language, BAND_LABEL[gradeBand(res.metrics.before.fk_grade)]),
                  to: gradeLabel(res.metrics.after.fk_grade),
                  toBand: t(language, BAND_LABEL[gradeBand(res.metrics.after.fk_grade)]),
                },
              )}
            </p>
          )}
          {swaps.length > 0 && (
            <details className="plain-swaps">
              <summary>
                {t(language, "{n} wording change|{n} wording changes", { n: swaps.length })}
              </summary>
              <ul>
                {swaps.slice(0, 14).map((s) => (
                  <li key={`${s.before}|${s.after}`} lang="en">
                    <span className="plain-old">{s.before}</span> → <b>{s.after}</b>
                  </li>
                ))}
              </ul>
            </details>
          )}
          {unclear.length > 0 && (
            <div className="vague-list">
              <strong>{t(language, "Wording that can be read in more than one way")}</strong>
              <ul>
                {unclear.map((u, i) => (
                  <li key={`${u.item.id}-${i}`}>
                    <span lang="en" className="vague-phrase">
                      “{u.phrase}”
                    </span>
                    {u.kind ? <em> · {u.kind}</em> : null}
                    <p>{u.item.why[lc]}</p>
                    <p className="vague-ask">{u.item.ask[lc]}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </div>
  );
}
