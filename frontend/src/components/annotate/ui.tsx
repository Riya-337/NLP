import type { ReactNode } from "react";
import { Info, LoaderCircle } from "lucide-react";

import { t } from "@/lib/i18n";
import { useLang } from "@/lib/language-context";

// Small building blocks shared by the two annotation workspaces. Styles live in styles.css under `.ann-*`.

export function Spinner({ label }: { label?: string }) {
  const language = useLang();
  return (
    <span className="ann-spinner" role="status">
      <LoaderCircle aria-hidden="true" /> {label ?? t(language, "Loading…")}
    </span>
  );
}

/** A short "what is this page for?" box at the top of a screen. It can be folded away. */
export function AboutBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <details className="ann-about" open>
      <summary>{title}</summary>
      <div className="ann-about-body">{children}</div>
    </details>
  );
}

export function Banner({
  tone = "info",
  children,
  action,
}: {
  tone?: "info" | "good" | "warn" | "bad";
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className={`ann-banner ann-${tone}`} role={tone === "bad" ? "alert" : "status"}>
      <Info aria-hidden="true" />
      <div>{children}</div>
      {action}
    </div>
  );
}

export function Chip({
  tone,
  children,
  title,
}: {
  tone?: "good" | "warn" | "bad" | "info";
  children: ReactNode;
  title?: string;
}) {
  return (
    <span className={`ann-chip${tone ? ` ann-${tone}` : ""}`} title={title}>
      {children}
    </span>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="ann-kbd">{children}</kbd>;
}

export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const w = (100 * value) / Math.max(max, 1);
  return (
    <div
      className="ann-progress"
      role="progressbar"
      aria-label={label}
      aria-valuenow={value}
      aria-valuemin={0}
      aria-valuemax={max}
    >
      <i style={{ width: `${Math.min(100, w)}%` }} />
    </div>
  );
}

export function Panel({
  title,
  aside,
  children,
}: {
  title?: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="ann-panel">
      {(title || aside) && (
        <header>
          <h3>{title}</h3>
          {aside}
        </header>
      )}
      {children}
    </section>
  );
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  label,
}: {
  value: T | "";
  onChange: (v: T) => void;
  options: { value: T; label: string }[];
  label: string;
}) {
  const language = useLang();
  return (
    <div className="ann-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {t(language, o.label)}
        </button>
      ))}
    </div>
  );
}

/* ── a tiny Markdown subset for the codebook: # headings, lists, > quotes, paragraphs, **bold**, *italic*, `code` ── */
function inline(s: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g;
  let last = 0;
  let k = 0;
  for (const m of s.matchAll(re)) {
    const at = m.index ?? 0;
    if (at > last) out.push(s.slice(last, at));
    const t = m[0];
    if (t.startsWith("**")) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("`")) out.push(<code key={k++}>{t.slice(1, -1)}</code>);
    else out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    last = at + t.length;
  }
  if (last < s.length) out.push(s.slice(last));
  return out;
}

const LIST = /^\s*([-*]|\d+\.)\s+/;

export function Markdown({ src }: { src: string }) {
  const lines = src.replace(/\r/g, "").split("\n");
  const blocks: ReactNode[] = [];
  let i = 0;
  let k = 0;
  while (i < lines.length) {
    const l = lines[i] ?? "";
    if (!l.trim()) {
      i++;
      continue;
    }
    const h = /^(#{1,3})\s+(.*)/.exec(l);
    if (h) {
      const text = inline(h[2] ?? "");
      const level = (h[1] ?? "#").length;
      blocks.push(
        level === 1 ? (
          <h2 key={k++}>{text}</h2>
        ) : level === 2 ? (
          <h3 key={k++}>{text}</h3>
        ) : (
          <h4 key={k++}>{text}</h4>
        ),
      );
      i++;
    } else if (LIST.test(l)) {
      const ordered = /^\s*\d+\./.test(l);
      const items: string[] = [];
      while (i < lines.length) {
        const cur = lines[i] ?? "";
        if (LIST.test(cur)) items.push(cur.replace(LIST, ""));
        else if (/^\s{2,}\S/.test(cur) && items.length) items[items.length - 1] += ` ${cur.trim()}`;
        else break;
        i++;
      }
      const lis = items.map((t, n) => <li key={n}>{inline(t)}</li>);
      blocks.push(ordered ? <ol key={k++}>{lis}</ol> : <ul key={k++}>{lis}</ul>);
    } else if (l.startsWith(">")) {
      const q: string[] = [];
      while (i < lines.length && (lines[i] ?? "").startsWith(">"))
        q.push((lines[i++] ?? "").replace(/^>\s?/, ""));
      blocks.push(<blockquote key={k++}>{inline(q.join(" "))}</blockquote>);
    } else {
      const p: string[] = [];
      while (
        i < lines.length &&
        (lines[i] ?? "").trim() &&
        !/^(#{1,3}\s|\s*([-*]|\d+\.)\s|>)/.test(lines[i] ?? "")
      )
        p.push(lines[i++] ?? "");
      blocks.push(<p key={k++}>{inline(p.join(" "))}</p>);
    }
  }
  return <div className="ann-md">{blocks}</div>;
}
