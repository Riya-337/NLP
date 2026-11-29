import { useCallback, useEffect, useRef, useState } from "react";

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
