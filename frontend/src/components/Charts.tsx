import { ReactNode } from "react";

export const sysColor = (id: string) => `var(--c-${id})`;

const W = 640;

/** Horizontal bars with 95% CI whiskers and optional reference markers (e.g. published numbers). */
export function ForestBars({ rows, domain = [0, 1], refs = [], fmt = (v: number) => v.toFixed(3), rowH = 30 }: {
  rows: { label: ReactNode; value: number; lo?: number; hi?: number; color?: string; sub?: string }[];
  domain?: [number, number];
  refs?: { value: number; label: string }[];
  fmt?: (v: number) => string;
  rowH?: number;
}) {
  const L = 150, R = 70, top = refs.length ? 36 : 22, H = top + rows.length * rowH + 22;
  const x = (v: number) => L + ((v - domain[0]) / (domain[1] - domain[0])) * (W - L - R);
  const ticks = Array.from({ length: 6 }, (_, i) => domain[0] + ((domain[1] - domain[0]) * i) / 5);
  return (
    <svg className="chart" style={{ maxWidth: 820 }} viewBox={`0 0 ${W} ${H}`} role="img" aria-label="bar chart with confidence intervals">
      {ticks.map((t) => (
        <g key={t}>
          <line className="grid-l" x1={x(t)} x2={x(t)} y1={top - 6} y2={H - 20} />
          <text x={x(t)} y={H - 6} fontSize="10.5" textAnchor="middle">{t.toFixed(2)}</text>
        </g>
      ))}
      {refs.map((r, i) => (
        <g key={r.label}>
          <line x1={x(r.value)} x2={x(r.value)} y1={top - 8 - (i % 2) * 11 + 11} y2={H - 20} stroke="var(--ink-2)" strokeWidth="1.5" strokeDasharray="4 3" />
          <text x={x(r.value)} y={11 + (i % 2) * 12} fontSize="10" textAnchor="middle" style={{ fontWeight: 650 }}>{r.label}</text>
        </g>
      ))}
      {rows.map((r, i) => {
        const y = top + i * rowH;
        return (
          <g key={i}>
            <text x={L - 10} y={y + rowH / 2 + 4} fontSize="12" textAnchor="end" style={{ fontWeight: 600 }}>{r.label}</text>
            <rect x={x(domain[0])} y={y + 6} width={Math.max(0, x(r.value) - x(domain[0]))} height={rowH - 14} rx="4" fill={r.color ?? "var(--accent)"} opacity="0.85" />
            {r.lo !== undefined && r.hi !== undefined && (
              <g stroke="var(--ink)" strokeWidth="1.6">
                <line x1={x(r.lo)} x2={x(r.hi)} y1={y + rowH / 2 - 1} y2={y + rowH / 2 - 1} />
                <line x1={x(r.lo)} x2={x(r.lo)} y1={y + 8} y2={y + rowH - 10} />
                <line x1={x(r.hi)} x2={x(r.hi)} y1={y + 8} y2={y + rowH - 10} />
              </g>
            )}
            <text x={W - R + 8} y={y + rowH / 2 + 4} fontSize="11.5" style={{ fontWeight: 700 }}>{fmt(r.value)}</text>
            {r.sub && <text x={W - R + 8} y={y + rowH / 2 + 15} fontSize="9.5" fill="var(--muted)">{r.sub}</text>}
          </g>
        );
      })}
    </svg>
  );
}

export interface Series {
  name: string;
  color: string;
  dash?: string;
  pts: [number, number, number?, number?][]; // x, y, lo, hi
}

export function Lines({ series, xLabel, yLabel, yDomain, xDomain, xTicks, height = 260, yFmt = (v: number) => v.toFixed(2) }: {
  series: Series[]; xLabel?: string; yLabel?: string; yDomain?: [number, number]; xDomain?: [number, number]; xTicks?: number[]; height?: number; yFmt?: (v: number) => string;
}) {
  const all = series.flatMap((s) => s.pts);
  const xs = all.map((p) => p[0]);
  const ys = all.flatMap((p) => [p[1], p[2] ?? p[1], p[3] ?? p[1]]);
  const xd = xDomain ?? [Math.min(...xs), Math.max(...xs)];
  const yd = yDomain ?? [Math.min(0, ...ys), Math.max(...ys) * 1.05 || 1];
  const L = 52, R = 16, T = 12, B = 40, H = height;
  const x = (v: number) => L + ((v - xd[0]) / (xd[1] - xd[0] || 1)) * (W - L - R);
  const y = (v: number) => H - B - ((v - yd[0]) / (yd[1] - yd[0] || 1)) * (H - B - T);
  const yt = Array.from({ length: 5 }, (_, i) => yd[0] + ((yd[1] - yd[0]) * i) / 4);
  return (
    <>
      <svg className="chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={yLabel ?? "line chart"}>
        {yt.map((t) => (
          <g key={t}>
            <line className="grid-l" x1={L} x2={W - R} y1={y(t)} y2={y(t)} />
            <text x={L - 8} y={y(t) + 4} fontSize="10.5" textAnchor="end">{yFmt(t)}</text>
          </g>
        ))}
        {(xTicks ?? xs.filter((v, i, a) => a.indexOf(v) === i)).map((t) => (
          <text key={t} x={x(t)} y={H - B + 16} fontSize="10.5" textAnchor="middle">{t}</text>
        ))}
        {xLabel && <text x={(L + W - R) / 2} y={H - 6} fontSize="11" textAnchor="middle">{xLabel}</text>}
        {yLabel && <text transform={`translate(12 ${(T + H - B) / 2}) rotate(-90)`} fontSize="11" textAnchor="middle">{yLabel}</text>}
        {series.map((s) => (
          <g key={s.name}>
            {s.pts.some((p) => p[2] !== undefined) && (
              <path d={`M${s.pts.map((p) => `${x(p[0])},${y(p[3] ?? p[1])}`).join(" L")} L${[...s.pts].reverse().map((p) => `${x(p[0])},${y(p[2] ?? p[1])}`).join(" L")} Z`} fill={s.color} opacity="0.13" />
            )}
            <polyline fill="none" stroke={s.color} strokeWidth="2.2" strokeDasharray={s.dash} strokeLinejoin="round" points={s.pts.map((p) => `${x(p[0])},${y(p[1])}`).join(" ")} />
            {s.pts.length < 30 && s.pts.map((p, i) => <circle key={i} cx={x(p[0])} cy={y(p[1])} r="3.2" fill={s.color} />)}
          </g>
        ))}
      </svg>
      <div className="legend">
        {series.map((s) => (
          <span key={s.name} className="row" style={{ gap: 5 }}>
            <svg width="22" height="8"><line x1="0" x2="22" y1="4" y2="4" stroke={s.color} strokeWidth="2.4" strokeDasharray={s.dash} /></svg>
            {s.name}
          </span>
        ))}
      </div>
    </>
  );
}

export function StackedBars({ rows, legend }: { rows: { label: ReactNode; parts: { name: string; value: number; color: string }[] }[]; legend: { name: string; color: string }[] }) {
  return (
    <div>
      {rows.map((r, i) => {
        const tot = r.parts.reduce((a, p) => a + p.value, 0) || 1;
        return (
          <div key={i} className="row" style={{ margin: "7px 0" }}>
            <div style={{ width: 150, fontWeight: 600, fontSize: 12.5 }}>{r.label}</div>
            <div className="grow" style={{ display: "flex", height: 22, borderRadius: 6, overflow: "hidden", background: "var(--surface-3)" }}>
              {r.parts.map((p) => (
                <div key={p.name} title={`${p.name}: ${(100 * p.value / tot).toFixed(1)}%`} style={{ width: `${(100 * p.value) / tot}%`, background: p.color }} />
              ))}
            </div>
            <div style={{ width: 150, fontSize: 11.5, color: "var(--muted)" }}>{r.parts.filter((p) => p.value > 0).map((p) => `${p.name} ${(100 * p.value / tot).toFixed(p.value / tot < 0.01 ? 1 : 0)}%`).join(" · ")}</div>
          </div>
        );
      })}
      <div className="legend" style={{ marginTop: 8 }}>
        {legend.map((l) => (
          <span key={l.name} className="row" style={{ gap: 5 }}><i style={{ width: 10, height: 10, borderRadius: 3, background: l.color, display: "inline-block" }} />{l.name}</span>
        ))}
      </div>
    </div>
  );
}

/** Cell colour: accent mix by value (0..1), with a contrast-safe text colour. */
export function Heatmap({ rows, cols, cell, firstCol = "", extra }: {
  rows: { key: string; label: ReactNode; extra?: ReactNode }[];
  cols: { key: string; label: ReactNode }[];
  cell: (r: string, c: string) => { v: number | null; text: string; title?: string; best?: boolean };
  firstCol?: string;
  extra?: string;
}) {
  return (
    <div style={{ overflowX: "auto" }}>
      <table className="t heat">
        <thead>
          <tr><th>{firstCol}</th>{cols.map((c) => <th key={c.key} style={{ textAlign: "center" }}>{c.label}</th>)}{extra && <th className="n">{extra}</th>}</tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.key}>
              <td style={{ fontWeight: 600 }}>{r.label}</td>
              {cols.map((c) => {
                const x = cell(r.key, c.key);
                const a = x.v === null ? 0 : Math.max(0.04, Math.min(1, x.v));
                return (
                  <td key={c.key} title={x.title} style={{ background: x.v === null ? "transparent" : `color-mix(in srgb, var(--accent) ${Math.round(a * 62)}%, var(--surface))`, fontWeight: x.best ? 800 : 500, outline: x.best ? "2px solid var(--accent)" : undefined, outlineOffset: -2 }}>
                    {x.text}
                  </td>
                );
              })}
              {extra && <td className="n muted">{r.extra}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Reliability({ bins, color = "var(--accent)" }: { bins: { lo: number; hi: number; n: number; conf: number | null; acc: number | null }[]; color?: string }) {
  const S = 260, P = 34;
  const x = (v: number) => P + v * (S - P - 10);
  const y = (v: number) => S - P - v * (S - P - 10);
  const maxN = Math.max(...bins.map((b) => b.n), 1);
  return (
    <svg viewBox={`0 0 ${S} ${S}`} className="chart" style={{ maxWidth: 320 }} role="img" aria-label="reliability diagram">
      <line x1={x(0)} y1={y(0)} x2={x(1)} y2={y(1)} stroke="var(--line-2)" strokeDasharray="4 3" />
      {[0, 0.5, 1].map((t) => (
        <g key={t}>
          <text x={x(t)} y={S - 14} fontSize="10" textAnchor="middle">{t}</text>
          <text x={P - 6} y={y(t) + 3} fontSize="10" textAnchor="end">{t}</text>
        </g>
      ))}
      <text x={(S + P) / 2} y={S - 2} fontSize="10.5" textAnchor="middle">predicted probability</text>
      <text transform={`translate(9 ${S / 2 - 10}) rotate(-90)`} fontSize="10.5" textAnchor="middle">observed frequency</text>
      {bins.filter((b) => b.n > 0 && b.conf !== null && b.acc !== null).map((b, i) => (
        <circle key={i} cx={x(b.conf!)} cy={y(b.acc!)} r={3 + 7 * Math.sqrt(b.n / maxN)} fill={color} opacity="0.75" stroke="var(--surface)" />
      ))}
    </svg>
  );
}

export function Tile({ big, cap, sub, tone }: { big: ReactNode; cap: string; sub?: ReactNode; tone?: "good" | "warn" }) {
  return (
    <div className="stat">
      <div className="big" style={{ color: tone === "good" ? "var(--good)" : tone === "warn" ? "var(--warn)" : undefined }}>{big}</div>
      <div className="cap">{cap}</div>
      {sub && <div className="small muted" style={{ marginTop: 2 }}>{sub}</div>}
    </div>
  );
}
