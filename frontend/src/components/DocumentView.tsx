import { CSSProperties, useEffect, useMemo, useRef, useState } from "react";
import type { Finding, Merged } from "../types";
import { buildPieces, coalesce, Mark, Region } from "../lib/highlight";
import { TIER_RANK } from "../lib/findings";
import { famVar } from "./Common";

interface Props {
  text: string;
  items: Merged[];
  evidenceOf: (m: Merged) => [number, number][];
  selectedKey: string | null;
  review: Record<string, string>;
  onSelect: (key: string, from: "doc") => void;
  onTextSelection: (sel: [number, number] | null) => void;
  scrollTarget: { key: string; n: number } | null;
}

export function DocumentView({ text, items, evidenceOf, selectedKey, review, onSelect, onTextSelection, scrollTarget }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ top: 0, h: 0 });

  // dominant item per unit decides the unit tint
  const { regions, marks, byUnit, itemByKey } = useMemo(() => {
    const byUnit = new Map<number, Merged[]>();
    const itemByKey = new Map<string, Merged>();
    for (const m of items) {
      itemByKey.set(m.key, m);
      const arr = byUnit.get(m.unit.i) ?? [];
      arr.push(m);
      byUnit.set(m.unit.i, arr);
    }
    const regions: Region[] = [];
    for (const [i, ms] of byUnit) regions.push({ start: ms[0].unit.start, end: ms[0].unit.end, id: String(i) });
    const marks: Mark[] = [];
    for (const m of items) for (const [s, e] of evidenceOf(m)) if (e > s) marks.push({ start: s, end: e, id: m.key });
    return { regions, marks, byUnit, itemByKey };
  }, [items, evidenceOf]);

  const pieces = useMemo(() => coalesce(buildPieces(text.length, regions, marks)), [text, regions, marks]);

  const dominant = (unit: number): Merged => {
    const ms = byUnit.get(unit)!;
    const sel = ms.find((m) => m.key === selectedKey);
    if (sel) return sel;
    return [...ms].sort((a, b) => TIER_RANK[b.tier] - TIER_RANK[a.tier] || b.score - a.score)[0];
  };

  // scroll the document to a selected finding when the selection came from the list
  useEffect(() => {
    if (!scrollTarget) return;
    const m = itemByKey.get(scrollTarget.key);
    const sc = scroller.current;
    if (!m || !sc) return;
    const el = sc.querySelector<HTMLElement>(`#u-${m.unit.i}`);
    if (el) sc.scrollTo({ top: Math.max(0, el.offsetTop - sc.clientHeight / 3), behavior: "smooth" });
  }, [scrollTarget, itemByKey]);

  const onScroll = () => {
    const sc = scroller.current;
    if (sc) setView({ top: sc.scrollTop / sc.scrollHeight, h: sc.clientHeight / sc.scrollHeight });
  };
  useEffect(onScroll, [pieces]);

  const onMouseUp = () => {
    const s = window.getSelection();
    if (!s || s.isCollapsed || !s.anchorNode || !s.focusNode) return onTextSelection(null);
    const owner = (n: Node) => (n.nodeType === 3 ? n.parentElement : (n as HTMLElement))?.closest<HTMLElement>("[data-s]");
    const a = owner(s.anchorNode);
    const f = owner(s.focusNode);
    if (!a || !f) return onTextSelection(null);
    let x = Number(a.dataset.s) + s.anchorOffset;
    let y = Number(f.dataset.s) + s.focusOffset;
    if (x > y) [x, y] = [y, x];
    const trimmed = text.slice(x, y);
    const lead = trimmed.length - trimmed.trimStart().length;
    const tail = trimmed.length - trimmed.trimEnd().length;
    x += lead;
    y -= tail;
    onTextSelection(y > x ? [x, y] : null);
  };

  const jump = (e: React.MouseEvent<HTMLDivElement>) => {
    const sc = scroller.current;
    if (!sc) return;
    const r = e.currentTarget.getBoundingClientRect();
    const frac = (e.clientY - r.top) / r.height;
    sc.scrollTo({ top: frac * sc.scrollHeight - sc.clientHeight / 2, behavior: "smooth" });
  };

  return (
    <div className="docwrap">
      <div className="doc-scroll" ref={scroller} onScroll={onScroll} onMouseUp={onMouseUp}>
        <div className="doc" role="document" aria-label="Analysed document">
          {pieces.map((p) => {
            const chunk = text.slice(p.start, p.end);
            if (!p.region && !p.marks.length) return <span key={p.start} data-s={p.start}>{chunk}</span>;
            const dom = p.region ? dominant(Number(p.region)) : null;
            const markItem = p.marks.length ? (p.marks.includes(selectedKey ?? "") ? itemByKey.get(selectedKey!) : itemByKey.get(p.marks[0])) : null;
            const fam = (markItem ?? dom)!.family;
            const style = { ["--fam"]: famVar(fam) } as CSSProperties;
            const isSel = !!selectedKey && (dom?.key === selectedKey || p.marks.includes(selectedKey));
            const body = markItem ? (
              <mark data-s={p.start} className={p.marks.includes(selectedKey ?? "") ? "sel" : ""} style={{ ["--fam"]: famVar(markItem.family) } as CSSProperties}>
                {chunk}
              </mark>
            ) : (
              chunk
            );
            if (!p.region) return <span key={p.start} data-s={markItem ? undefined : p.start}>{body}</span>;
            const cls = `unit${p.firstOfRegion ? " first" : ""}${dom && dom.key === selectedKey ? " sel" : ""}${review[dom!.key] && review[dom!.key] !== "open" ? " reviewed" : ""}`;
            return (
              <span
                key={p.start}
                id={p.firstOfRegion ? `u-${p.region}` : undefined}
                data-s={markItem ? undefined : p.start}
                className={cls}
                style={style}
                onClick={() => {
                  if (window.getSelection()?.isCollapsed !== false) onSelect(dom!.key, "doc");
                }}
                title={byUnit.get(Number(p.region))!.map((m) => m.display).join(" · ")}
                aria-current={isSel ? "true" : undefined}
              >
                {body}
              </span>
            );
          })}
        </div>
      </div>
      <div className="minimap no-print" onClick={jump} title="Where the flags are — click to jump" aria-hidden>
        {regions.map((r) => {
          const d = dominant(Number(r.id));
          return <i key={r.id} className="tick" style={{ top: `${(r.start / text.length) * 100}%`, background: famVar(d.family), opacity: d.key === selectedKey ? 1 : 0.7, height: d.key === selectedKey ? 6 : 3 }} />;
        })}
        <i className="view" style={{ top: `${view.top * 100}%`, height: `${Math.max(view.h * 100, 3)}%` }} />
      </div>
    </div>
  );
}

export const leadEvidenceText = (text: string, f: Finding, spans: [number, number][]) => spans.map(([s, e]) => text.slice(s, e).replace(/\s+/g, " ")).join(" … ");
