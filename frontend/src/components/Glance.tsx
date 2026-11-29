import { Button } from "@/components/ui/button";
import { LANG_CODE, t, type Language } from "@/lib/i18n";
import {
  FAMILY_COLOR,
  FAMILY_NAME,
  TIER_LABEL,
  familyCounts,
  readFirst,
  type Item,
} from "@/lib/review";

/**
 * Where to start: how many flags there are in each kind of risk, and the three that deserve the first look.
 * A reading order, not a verdict: nothing here says a clause is unfair or unlawful.
 */
export function Glance({
  items,
  language,
  onPick,
}: {
  items: Item[];
  language: Language;
  /** select a card (the list scrolls to it) */
  onPick: (key: string) => void;
}) {
  if (!items.length) return null;
  const lc = LANG_CODE[language];
  const first = readFirst(items);
  return (
    <section className="glance" aria-label={t(language, "At a glance")}>
      <div className="glance-row">
        <strong>{t(language, "At a glance")}</strong>
        <div className="glance-chips">
          {familyCounts(items).map(({ family, n }) => (
            <span key={family} className="glance-chip">
              <span
                className="glance-dot"
                style={{ background: FAMILY_COLOR[family] ?? "#8c2f39" }}
                aria-hidden="true"
              />
              {t(language, FAMILY_NAME[family] ?? family)} <b>{n}</b>
            </span>
          ))}
        </div>
      </div>
      <div className="glance-row">
        <strong>{t(language, "Read these first")}</strong>
        <ol className="glance-first">
          {first.map((it) => (
            <li key={it.key}>
              <Button variant="link" size="sm" onClick={() => onPick(it.key)}>
                {(lc !== "en" && it.lead.i18n?.[lc]?.display) || it.lead.display}
              </Button>
              <small>
                {it.rule ? t(language, "Rule check") : t(language, TIER_LABEL[it.lead.tier])}
              </small>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
