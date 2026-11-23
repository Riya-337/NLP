import { useEffect, useState } from "react";
import { tr, useLang } from "../lib/i18n";

/** Read a short text aloud with the device's own speech voice (Web Speech API; nothing is downloaded or sent anywhere).
 *  Hidden when the device has no voice for the language, so Hindi is never read out by an English voice. Voice output
 *  helps readers who find formal written language hard (Google's UX playbook for Indian languages: lean on voice). */
export function Listen({ text }: { text: string }) {
  const { lang } = useLang();
  const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => synth?.getVoices() ?? []);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!synth) return;
    const load = () => setVoices(synth.getVoices());
    load();
    synth.addEventListener?.("voiceschanged", load);
    return () => { synth.removeEventListener?.("voiceschanged", load); synth.cancel(); };
  }, [synth]);
  useEffect(() => { synth?.cancel(); setOn(false); }, [lang, text, synth]);

  const want = lang === "hi" ? "hi" : "en";
  const voice = voices.find((v) => v.lang.toLowerCase().startsWith(`${want}-in`)) ?? voices.find((v) => v.lang.toLowerCase().startsWith(want));
  if (!synth || !voice || !text.trim()) return null;

  const toggle = () => {
    if (on) { synth.cancel(); setOn(false); return; }
    const u = new SpeechSynthesisUtterance(text);
    u.voice = voice; u.lang = voice.lang; u.rate = 0.92;
    u.onend = u.onerror = () => setOn(false);
    synth.cancel();
    synth.speak(u);
    setOn(true);
  };
  return <button className="listen no-print" aria-pressed={on} onClick={toggle} title={voice.name}>{on ? "■ " : "🔊 "}{on ? tr("Stop") : tr("Listen")}</button>;
}
