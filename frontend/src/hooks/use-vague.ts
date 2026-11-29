import { useEffect, useState } from "react";

import { api, type Vague } from "@/lib/api";

let cache: Vague | null = null;
let pending: Promise<Vague | null> | null = null;

function load(): Promise<Vague | null> {
  pending ??= api
    .vague()
    .then((v) => (cache = v))
    .catch(() => {
      pending = null; // the service may not be up yet: ask again next time instead of remembering the failure
      return null;
    });
  return pending;
}

/** What each unclear phrase means and what to ask about it, fetched once and shared. Null until it arrives (or when the service is down). */
export function useVague(): Vague | null {
  const [v, setV] = useState<Vague | null>(cache);
  useEffect(() => {
    if (cache) return;
    let live = true;
    void load().then((x) => {
      if (live) setV(x);
    });
    return () => {
      live = false;
    };
  }, []);
  return v;
}
