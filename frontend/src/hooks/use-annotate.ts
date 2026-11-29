import { useCallback, useEffect, useRef, useState } from "react";

import { api } from "@/lib/api";
import { labelText, type LabelDef } from "@/lib/annotate";
import { useLang } from "@/lib/language-context";

/** useState that survives a reload (per-reader conveniences such as "which annotator am I"). Safe on the server and when storage is blocked. */
export function useLocalState<T extends string>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(initial);
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(key);
      if (saved) setValue(saved as T);
    } catch {
      /* storage blocked: keep the default */
    }
  }, [key]);
  const set = useCallback(
    (v: T) => {
      setValue(v);
      try {
        window.localStorage.setItem(key, v);
      } catch {
        /* ignore */
      }
    },
    [key],
  );
  return [value, set];
}

let labelDefs: Promise<LabelDef[]> | null = null;

/** The eight categories with their names and definitions in every language (empty until the server has answered). Asked once, shared by every screen. */
export function useLabelDefs(): LabelDef[] {
  const [defs, setDefs] = useState<LabelDef[]>([]);
  useEffect(() => {
    let live = true;
    labelDefs ??= api.get<{ labels: LabelDef[] }>("/fresh/meta").then((m) => m.labels);
    labelDefs
      .then((d) => {
        if (live) setDefs(d);
      })
      .catch(() => {
        labelDefs = null; // try again next time
      });
    return () => {
      live = false;
    };
  }, []);
  return defs;
}

/** The eight category names in the reader’s language. The study screens get English names from the API; this looks each one up. */
export function useLabelName(): (name: string) => string {
  const language = useLang();
  const defs = useLabelDefs();
  return (name: string) => {
    const l = defs.find((x) => x.name === name);
    return l ? labelText(language, l).name : name;
  };
}

/** Save text as a file through the browser (call from an event handler, never during render). */
export function download(name: string, content: string, mime: string) {
  const url = URL.createObjectURL(new Blob([content], { type: `${mime};charset=utf-8` }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Keyboard handling for a workspace: the handler gets every key press that is not typing into a box or a browser shortcut. */
export function useWorkspaceKeys(handler: (e: KeyboardEvent) => void) {
  const ref = useRef(handler);
  useEffect(() => {
    ref.current = handler; // always the latest closure, without re-subscribing on every render
  });
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = e.target as Element | null;
      if (el?.closest?.("input, textarea, select, [contenteditable='true']")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      ref.current(e);
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
}
