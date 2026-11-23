import { LANG_OPTIONS, tr, useLang } from "../lib/i18n";
import { Segmented, Toggle } from "./Common";

/** English · Simple English · हिन्दी, plus two small switches. Lives in the top bar on every page. */
export function LangBar() {
  const { lang, setLang, both, setBoth, helper, setHelper, size, setSize } = useLang();
  return (
    <div className="langbar" role="group" aria-label="Language">
      <Segmented ariaLabel="Language" size="sm" value={lang} onChange={setLang} options={LANG_OPTIONS} />
      <details className="langmore">
        <summary aria-label="More language options" title={tr("Language")}>⋯</summary>
        <div className="langmore-pop">
          {lang !== "en" && <Toggle checked={both} onChange={setBoth}>{tr("Also show English")}</Toggle>}
          <Toggle checked={helper} onChange={setHelper}>{tr("Word helper")}</Toggle>
          <div className="row" style={{ gap: 8 }}><span className="small">{tr("Text size")}</span>
            <span className="sizebtns">{([0, 1, 2] as const).map((i) => <button key={i} aria-pressed={size === i} aria-label={`${tr("Text size")} ${i + 1}`} onClick={() => setSize(i)} style={{ fontSize: 12 + i * 3 }}>A</button>)}</span></div>
          <p className="small muted">{tr("Word helper explains legal terms in the quote when you hover over or tap them.")}</p>
        </div>
      </details>
    </div>
  );
}
