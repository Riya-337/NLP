import { CompareMarks } from "@/components/annotate/CompareMarks";
import { Chip, Panel } from "@/components/annotate/ui";
import { Button } from "@/components/ui/button";
import { LANG_CODE, t, type Language } from "@/lib/i18n";
import { useLang } from "@/lib/language-context";
import type { Tier } from "@/lib/api";
import { FAMILY_COLOR, FAMILY_NAME, TIER_LABEL, type LiveCheck } from "@/lib/review";

/** Product names stay as they are; only the India rule checks get a translated name. */
function systemName(language: Language, system: string): string {
  if (system === "india") return t(language, "India checks");
  return system === "tfidf" ? "TF-IDF" : system === "legalbert" ? "Legal-BERT" : system;
}

/** What the checker found in the contract you checked last. Worked out on the Review page and handed over: nothing here is saved. */
function LastCheck({ check, goto }: { check: LiveCheck | null; goto: () => void }) {
  const language = useLang();
  if (!check)
    return (
      <Panel title={t(language, "The last contract you checked")}>
        <div className="ann-empty">
          <strong>{t(language, "No contract checked yet")}</strong>
          {t(
            language,
            "Open the Review page, pick a sample or paste your text, and press Check this text. What the checker finds then shows up here.",
          )}
          <div>
            <Button size="sm" variant="outline" onClick={goto}>
              {t(language, "Open the Review page")}
            </Button>
          </div>
        </div>
      </Panel>
    );
  const tiers = Object.keys(TIER_LABEL) as Tier[];
  const lc = LANG_CODE[language];
  return (
    <Panel
      title={t(language, "The last contract you checked")}
      aside={
        <Button size="sm" variant="ghost" onClick={goto}>
          {t(language, "Back to the contract")}
        </Button>
      }
    >
      <p className="ann-small">
        <b>{t(language, check.source)}</b> ·{" "}
        {t(language, "{n} characters", {
          n: check.chars.toLocaleString(lc === "hi" ? "hi-IN" : "en-IN"),
        })}{" "}
        · {t(language, check.profile === "consumer" ? "consumer terms" : "commercial contract")}
      </p>
      <div className="ann-row ann-wrap">
        <Chip tone={check.total ? "warn" : "good"}>
          {t(language, "{n} flag found|{n} flags found", { n: check.total })}
        </Chip>
        {tiers.map((tier) => (
          <Chip key={tier}>
            {t(language, TIER_LABEL[tier])}: {check.tiers[tier]}
          </Chip>
        ))}
        {check.rules > 0 && (
          <Chip tone="info">
            {t(language, "{n} India rule check matched|{n} India rule checks matched", {
              n: check.rules,
            })}
          </Chip>
        )}
      </div>
      {check.families.length > 0 && (
        <div className="cmp-families">
          <span className="ann-muted ann-small">{t(language, "By kind of risk")}</span>
          {check.families.map(({ family, n }) => (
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
      )}
      <ul className="cmp-runs">
        {check.runs.map((r) => (
          <li key={r.system}>
            <b>{systemName(language, r.system)}</b>{" "}
            {r.status === "done"
              ? t(language, "{n} flags in {s} s", { n: r.n ?? 0, s: r.seconds ?? 0 })
              : t(language, "not available")}
          </li>
        ))}
      </ul>
      {check.runs.filter((r) => r.status === "done" && r.system !== "india").length > 1 && (
        <p className="ann-small ann-muted">
          {t(language, "Flags that both checkers found: {n}", { n: check.both })}
        </p>
      )}
      <p className="ann-small ann-muted">
        {t(
          language,
          "Your review so far: {reviewed} reviewed · {lawyer} need a lawyer · {dismissed} dismissed · {open} still open",
          check.review,
        )}
      </p>
    </Panel>
  );
}

/**
 * The top of the Results page: results that come from what you do in the app and move as you work, above the saved
 * research figures. Two sources: the contract you last checked, and your own marks on the Indian documents.
 */
export function LiveResults({
  liveCheck,
  goto,
}: {
  liveCheck: LiveCheck | null;
  goto: (s: "Review" | "Indian sample") => void;
}) {
  const language = useLang();
  return (
    <section className="live-results" aria-label={t(language, "Your own results")}>
      <div className="section-label">{t(language, "LIVE RESULTS")}</div>
      <h2>{t(language, "Your own results")}</h2>
      <p>
        {t(
          language,
          "These come from what you do in the app and change as you work. The saved research figures are further down.",
        )}
      </p>
      <LastCheck check={liveCheck} goto={() => goto("Review")} />
      <CompareMarks annotator="annotator1" onOpenIndian={() => goto("Indian sample")} />
    </section>
  );
}
