import { ReactNode, useEffect, useRef, useState } from "react";
import type { FamilyId, Tier } from "../types";
import { TIER_LABEL } from "../lib/findings";
import { tr, useLang } from "../lib/i18n";

export const famVar = (f: FamilyId | string) => `var(--fam-${f})`;

export function Chip({ children, tone = "neutral", title, onClick, active }: { children: ReactNode; tone?: "neutral" | "good" | "warn" | "bad" | "info"; title?: string; onClick?: () => void; active?: boolean }) {
  return (
    <span className={`chip chip-${tone}${active ? " is-active" : ""}${onClick ? " is-click" : ""}`} title={title} onClick={onClick} role={onClick ? "button" : undefined}>
      {children}
    </span>
  );
}

const FAM_ICON: Record<string, string> = {
  liability_shifting: "M12 3v18M5 7h14M7 7l-3 7a4 4 0 0 0 6 0L7 7zM17 7l-3 7a4 4 0 0 0 6 0l-3-7zM8 21h8", // scales: who carries the cost
  exit_restriction: "M10 4H5v16h5M15 8l4 4-4 4M19 12H9", // door: leaving
  unilateral_power: "M4 18L3 8l5 4 4-7 4 7 5-4-1 10z", // crown: one side holds the power
  dispute_capture: "M3 10l9-6 9 6M5 10v8M9.5 10v8M14.5 10v8M19 10v8M3 20h18", // courthouse: where disputes go
  rights_transfer: "M7 7h13l-4-4M17 17H4l4 4", // arrows: rights moving across
  obligation_expansion: "M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5", // layers: duties piling up
};

/** A colour-coded family mark. From 16 px up it carries an icon, so the family is never signalled by colour alone. */
export function FamilyDot({ family, size = 10 }: { family: FamilyId | string; size?: number }) {
  const d = FAM_ICON[family];
  return (
    <span className="fam-dot" style={{ background: famVar(family), width: size, height: size }} aria-hidden>
      {size >= 16 && d && <svg viewBox="0 0 24 24"><path d={d} /></svg>}
    </span>
  );
}

export function TierBadge({ tier }: { tier: Tier }) {
  useLang(); // re-render on language change
  return <span className={`tier tier-${tier}`}>{tr(TIER_LABEL[tier])}</span>;
}

export function Meter({ value, threshold, color, height = 8, label }: { value: number; threshold?: number; color?: string; height?: number; label?: string }) {
  return (
    <div className="meter" style={{ height }} role="meter" aria-valuenow={Math.round(value * 100)} aria-label={label}>
      <div className="meter-fill" style={{ width: `${Math.max(2, value * 100)}%`, background: color ?? "var(--accent)" }} />
      {threshold !== undefined && <div className="meter-thr" style={{ left: `${threshold * 100}%` }} title={`decision threshold ${threshold.toFixed(2)}`} />}
    </div>
  );
}

export function Segmented<T extends string>({ value, options, onChange, size = "md", ariaLabel }: { value: T; options: { value: T; label: ReactNode; title?: string; disabled?: boolean }[]; onChange: (v: T) => void; size?: "sm" | "md"; ariaLabel?: string }) {
  return (
    <div className={`seg seg-${size}`} role="group" aria-label={ariaLabel}>
      {options.map((o) => (
        <button key={o.value} type="button" disabled={o.disabled} title={o.title} className={o.value === value ? "on" : ""} aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ checked, onChange, children, disabled, title }: { checked: boolean; onChange: (v: boolean) => void; children: ReactNode; disabled?: boolean; title?: string }) {
  return (
    <label className={`toggle${disabled ? " is-disabled" : ""}`} title={title}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-box" />
      <span>{children}</span>
    </label>
  );
}

export function Card({ title, aside, children, className = "", id }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section className={`card ${className}`} id={id}>
      {(title || aside) && (
        <header className="card-h">
          <h3>{title}</h3>
          {aside && <div className="card-aside">{aside}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function Spinner({ label }: { label?: string }) {
  return (
    <span className="spinner-wrap">
      <span className="spinner" aria-hidden />
      {label && <span>{label}</span>}
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-title">{title}</div>
      {children && <div className="empty-body">{children}</div>}
    </div>
  );
}

export function Banner({ tone = "info", children, action }: { tone?: "info" | "warn" | "bad" | "good"; children: ReactNode; action?: ReactNode }) {
  return (
    <div className={`banner banner-${tone}`} role={tone === "bad" ? "alert" : "status"}>
      <div>{children}</div>
      {action}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="kbd">{children}</kbd>;
}

export function useLocalState<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : initial;
    } catch {
      return initial;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(v));
    } catch {
      /* storage unavailable */
    }
  }, [key, v]);
  return [v, setV];
}

export function useInterval(fn: () => void, ms: number | null) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    if (ms === null) return;
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms]);
}

export const pct = (x: number | null | undefined, d = 0) => (x === null || x === undefined || Number.isNaN(x) ? "–" : `${(x * 100).toFixed(d)}%`);
export const num = (x: number | null | undefined, d = 3) => (x === null || x === undefined || Number.isNaN(x) ? "–" : x.toFixed(d));
export const pm = (m: number, lo: number, hi: number, d = 3) => `${m.toFixed(d)} [${lo.toFixed(d)}, ${hi.toFixed(d)}]`;
