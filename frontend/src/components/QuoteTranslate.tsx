import { useEffect, useState } from "react";
import { tr, useLang } from "../lib/i18n";
import { Chip, Spinner } from "./Common";

interface MtEngine { key: string; model: string; size_mb: number; memory_mb: number; licence: string; available: boolean }
interface MtLang { code: string; name: string; native: string; engine: string; model: string; size_mb: number; memory_mb: number; licence: string; available: boolean; engines: MtEngine[] }
interface MtStatus { enabled: boolean; max_chars: number; languages: MtLang[] }
interface Result { text: string; engine: "offline" | "browser"; model?: string; seconds?: number; cached?: boolean; appended: string[]; missing: string[] }

/** Other Indian languages the BROWSER's own on-device translator may support (Chrome's Translator API). */
const BROWSER_TARGETS: [string, string][] = [["bn", "বাংলা"], ["ta", "தமிழ்"], ["te", "తెలుగు"], ["mr", "मराठी"], ["gu", "ગુજરાતી"], ["kn", "ಕನ್ನಡ"], ["ml", "മലയാളം"], ["pa", "ਪੰਜਾਬੀ"], ["ur", "اردو"]];

let statusPromise: Promise<MtStatus | null> | null = null;
const getStatus = () => (statusPromise ??= fetch("/api/mt/status").then((r) => (r.ok ? (r.json() as Promise<MtStatus>) : null)).catch(() => null));

/** Translate the quote or the whole clause. Hindi uses the project's OFFLINE model (a ~300 MB Marian model that runs on this
 *  machine's CPU, loads only when you press the button and is released when idle). Other languages use the browser's own
 *  on-device translator when it has one. Nothing is sent to a third party. The result is always labelled machine
 *  translation: the English wording is what the contract says. */
export function QuoteTranslate({ quote, clause }: { quote: string; clause: string }) {
  useLang(); // re-render on language change
  const [st, setSt] = useState<MtStatus | null>(null);
  const [target, setTarget] = useState("hi");
  const [scope, setScope] = useState<"quote" | "clause">("quote");
  const [light, setLight] = useState(false); // prefer less memory over quality, when a smaller model is installed for this language
  const [res, setRes] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  useEffect(() => { getStatus().then(setSt); }, []);

  const T = (typeof self !== "undefined" ? (self as unknown as { Translator?: any }).Translator : undefined) as any;
  const server = st?.enabled ? st.languages : [];
  const offline = server.find((l) => l.code === target);
  const hasBrowser = !!T;
  const useOffline = !!offline?.available;
  const installed = (offline?.engines ?? []).filter((e) => e.available); // best first
  const canChoose = installed.length > 1;
  const picked = canChoose && light ? installed[installed.length - 1] : installed[0];
  if (!server.length && !hasBrowser) return null;
  const text = (scope === "quote" ? quote : clause).replace(/\s+/g, " ").trim();
  const limit = st?.max_chars ?? 2000;

  const run = async () => {
    setBusy(true); setErr(""); setRes(null);
    try {
      if (offline && !useOffline && !T) throw new Error(`No offline model for ${offline.name} is installed. Run:  python scripts/download_mt.py ${offline.engine}  (${offline.size_mb} MB, licence ${offline.licence})`);
      if (useOffline) {
        if (text.length > limit) throw new Error(`Too long for one translation (${text.length} of ${limit} characters). Translate the quote instead.`);
        const r = await fetch("/api/translate", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text, target, engine: canChoose && light ? picked.key : undefined }) });
        const body = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(typeof body.detail === "string" ? body.detail : "Translation failed.");
        setRes({ text: body.translation, engine: "offline", model: body.model, seconds: body.seconds, cached: body.cached, appended: body.appended_facts ?? [], missing: body.missing_numbers ?? [] });
        return;
      }
      if (!T) throw new Error("No translator is available for that language here.");
      // some browsers expose the API but never answer: do not leave the button spinning forever
      const avail = await Promise.race([
        T.availability({ sourceLanguage: "en", targetLanguage: target }),
        new Promise<string>((_, no) => setTimeout(() => no(new Error("Your browser did not answer. On-device translation is not available here.")), 6000)),
      ]);
      if (avail === "unavailable") throw new Error("This browser cannot translate into that language on this device.");
      if (avail !== "available" && !window.confirm("Your browser needs to download a language pack to translate on this device (it can be large). Download it now?")) return;
      const t = await T.create({ sourceLanguage: "en", targetLanguage: target });
      setRes({ text: await t.translate(text), engine: "browser", appended: [], missing: [] });
    } catch (e) {
      setErr((e as Error).message || "Translation is not available.");
    } finally {
      setBusy(false);
    }
  };

  const dir = target === "ur" ? "rtl" : "ltr";
  return (
    <div className="qt no-print">
      <div className="row wrap" style={{ gap: 6 }}>
        <select aria-label="Translate into" value={target} onChange={(e) => { setTarget(e.target.value); setRes(null); setErr(""); }}>
          {server.map((l) => <option key={l.code} value={l.code}>{l.native} · {l.available ? tr("offline model") : hasBrowser ? tr("browser") : tr("not installed")}</option>)}
          {hasBrowser && BROWSER_TARGETS.filter(([c]) => !server.some((l) => l.code === c)).map(([c, n]) => <option key={c} value={c}>{n} · {tr("browser")}</option>)}
        </select>
        {canChoose && (
          <div className="seg seg-sm" role="group" aria-label="Quality">
            <button className={!light ? "on" : ""} title={`${installed[0].model}: ~${installed[0].memory_mb} MB while translating`} onClick={() => { setLight(false); setRes(null); }}>{tr("Better")}</button>
            <button className={light ? "on" : ""} title={`${picked && light ? picked.model : installed[installed.length - 1].model}: ~${installed[installed.length - 1].memory_mb} MB while translating`} onClick={() => { setLight(true); setRes(null); }}>{tr("Light")}</button>
          </div>
        )}
        <div className="seg seg-sm" role="group" aria-label="What to translate">
          <button className={scope === "quote" ? "on" : ""} onClick={() => { setScope("quote"); setRes(null); }}>{tr("Quote")}</button>
          <button className={scope === "clause" ? "on" : ""} onClick={() => { setScope("clause"); setRes(null); }}>{tr("Whole clause")}</button>
        </div>
        <button className="btn btn-sm" onClick={run} disabled={busy || !text}>{busy ? <Spinner label={tr("Translating…")} /> : tr("Translate")}</button>
      </div>
      {useOffline && picked?.memory_mb ? <div className="small muted">{tr("Uses about")} {(picked.memory_mb / 1000).toFixed(1)} GB {tr("while translating; released when idle.")}</div> : null}
      {offline && !offline.available && !hasBrowser && !err && !res && <div className="small muted">{tr("The offline model is not installed yet.")} <code>python scripts/download_mt.py {offline.engine}</code></div>}
      {err && <div className="small" style={{ color: "var(--bad)" }}>{err}</div>}
      {res && (
        <div className="mt-box" lang={target} dir={dir}>
          <div>{res.text}</div>
          {res.missing.length > 0 && (
            <div className="small" lang="en" dir="ltr" style={{ color: "var(--bad)", fontStyle: "normal" }}>Check these numbers against the English — the translation may have changed them: {res.missing.join(", ")}</div>
          )}
          {res.appended.length > 0 && (
            <div className="small muted" lang="en" dir="ltr" style={{ fontStyle: "normal" }}>The model dropped {res.appended.length === 1 ? "this detail" : "these details"}; {res.appended.length === 1 ? "it was" : "they were"} put back from the original in the bracketed note: {res.appended.join("; ")}</div>
          )}
          <div className="small muted" lang="en" dir="ltr" style={{ fontStyle: "normal" }}>
            <Chip tone="warn">{tr("Machine translation")}</Chip>{" "}
            {res.engine === "offline" ? `${res.model}${res.cached ? " · cached" : ` · ${res.seconds}s`}` : "your browser"} — {tr("the English wording is what the contract says.")}
          </div>
        </div>
      )}
    </div>
  );
}
