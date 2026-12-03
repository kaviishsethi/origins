// One x-axis chart for the whole Data Biome: lines (optionally stepped, with a 95% band), stacked areas
// and stacked bars from a zero baseline, plus an optional shared-x bar panel underneath. Nice y ticks,
// dated x ticks, a snapping crosshair (mouse, touch, keyboard) and a pinned tooltip or phone readout.

import type { ReactNode } from 'react';
import { ChartTip, FONT, INK, XLabels, YGrid, niceTicks, timeTicks, useChartSize, useNarrow, useScrub, type TipRow } from './chartKit.tsx';

const f1 = (n: number) => n.toFixed(1);

export interface Series {
  id: string;
  name: string;
  color: string;
  values: Array<number | null>;
  /** 95% interval, drawn as a faint band when this series is the chart's `band`. */
  lo?: Array<number | null>;
  hi?: Array<number | null>;
}

export interface Geo {
  X: (i: number) => number;
  Y: (v: number) => number;
  l: number;
  r: number;
  top: number;
  bottom: number;
  slot: number;
}

export interface SubBars {
  label: string;
  height: number;
  values: number[];
  color: (i: number) => string;
  fmt: (v: number) => string;
}

export interface TimeChartProps {
  /** Epoch ms per point (time axis). */
  ts: number[];
  /** Categorical x labels instead of a time axis. */
  cats?: string[];
  series: Series[];
  kind?: 'line' | 'area' | 'bars' | 'points';
  chartId?: string;
  step?: boolean;
  zero?: boolean;
  /** Fix the axis top (e.g. 100 for shares). */
  yMax?: number;
  yFmt: (v: number) => string;
  /** Tooltip value format (defaults to yFmt). */
  vFmt?: (v: number) => string;
  title: (i: number) => string;
  extra?: (i: number) => TipRow[];
  /** Label of a Total row (stacks). */
  total?: string;
  emphasis?: string;
  band?: string;
  under?: (g: Geo) => ReactNode;
  sub?: SubBars;
  /** Fixed height; omitted, the chart fills its flex parent (never under minHeight). */
  height?: number;
  minHeight?: number;
  label: string;
  scrub?: [number | null, (i: number | null) => void];
  onScrub?: (i: number | null) => void;
}

export function TimeChart(p: TimeChartProps) {
  const narrow = useNarrow();
  const [boxRef, w, hBox] = useChartSize<HTMLDivElement>();
  const H = p.height ?? Math.max(p.minHeight ?? 180, hBox);
  const n = p.cats ? p.cats.length : p.ts.length;
  const kind = p.kind ?? 'line';
  const stacked = kind === 'area' || kind === 'bars';
  const vFmt = p.vFmt ?? p.yFmt;

  const cum: number[][] = [];
  if (stacked) p.series.forEach((s, k) => cum.push(s.values.map((v, i) => (v ?? 0) + (k ? cum[k - 1][i] : 0))));
  let lo = Infinity;
  let hi = -Infinity;
  const see = (v: number | null | undefined) => {
    if (v === null || v === undefined || !Number.isFinite(v)) return;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  };
  if (stacked) (cum[cum.length - 1] ?? []).forEach(see);
  else
    for (const s of p.series) {
      s.values.forEach(see);
      if (s.id === p.band) [...(s.lo ?? []), ...(s.hi ?? [])].forEach(see);
    }
  if (!Number.isFinite(hi)) [lo, hi] = [0, 1];
  const ticks = niceTicks(p.yMax !== undefined ? 0 : lo, p.yMax ?? hi, 5, stacked || !!p.zero);
  const labW = Math.max(...ticks.map((t) => p.yFmt(t).length)) * 6.4 + 12;
  const l = 2;
  const r = Math.max(l + 10, w - labW);
  const top = 10;
  const subH = p.sub ? p.sub.height : 0;
  const bottom = H - 22 - (subH ? subH + 10 : 0);
  const tlo = ticks[0];
  const thi = ticks[ticks.length - 1];
  const Y = (v: number) => bottom - ((v - tlo) / (thi - tlo || 1)) * (bottom - top);
  const slot = (r - l) / Math.max(1, n);
  const cat = !!p.cats || kind === 'bars';
  const t0 = p.ts[0] ?? 0;
  const t1 = p.ts[n - 1] ?? t0 + 1;
  const Xt = (t: number) => (cat ? l + slot / 2 + ((t - t0) / Math.max(1, t1 - t0)) * slot * (n - 1) : l + ((t - t0) / Math.max(1, t1 - t0)) * (r - l));
  const X = (i: number) => (p.cats ? l + slot * (i + 0.5) : Xt(p.ts[i]));
  const xs = Array.from({ length: n }, (_, i) => X(i));
  const scrub = useScrub(xs, p.onScrub, p.scrub);
  const i = scrub.i !== null && scrub.i < n ? scrub.i : null;

  const xTicks = p.cats ? p.cats.map((label, k) => ({ x: X(k), label })) : timeTicks(t0, t1, r - l).map((t) => ({ x: Xt(t.t), label: t.label }));
  // Stacks never dim (color must stay legible as the entity); the caller puts the focus venue on the baseline.
  const op = (id: string) => (stacked || !p.emphasis || p.emphasis === id ? 1 : 0.32);
  const pts = (vals: Array<number | null>): Array<[number, number] | null> => {
    const out: Array<[number, number] | null> = [];
    vals.forEach((v, k) => {
      if (v === null || !Number.isFinite(v)) return void out.push(null);
      const prev = out[out.length - 1];
      if (p.step && prev) out.push([X(k), prev[1]]);
      out.push([X(k), Y(v)]);
    });
    return out;
  };
  const path = (ps: Array<[number, number] | null>) => {
    let d = '';
    let pen = false;
    for (const q of ps) {
      if (!q) {
        pen = false;
        continue;
      }
      d += `${pen ? 'L' : 'M'}${f1(q[0])},${f1(q[1])}`;
      pen = true;
    }
    return d;
  };
  const poly = (upper: number[], lower: number[]) => {
    const a = pts(upper).filter((q): q is [number, number] => !!q);
    const b = pts(lower).filter((q): q is [number, number] => !!q).reverse();
    return a.length ? `M${[...a, ...b].map(([x, y]) => `${f1(x)},${f1(y)}`).join('L')}Z` : '';
  };
  const bw = Math.max(1, slot - (slot > 6 ? 2 : slot > 3 ? 1 : 0));
  const subTop = bottom + 10;
  const subB = subTop + subH;
  const subMax = p.sub ? Math.max(1, ...p.sub.values) : 1;

  const rows = (k: number): TipRow[] => {
    const out: TipRow[] = p.series
      .map((s) => ({ s, v: s.values[k] }))
      .filter((x): x is { s: Series; v: number } => x.v !== null && Number.isFinite(x.v))
      .sort((a, b) => b.v - a.v)
      .map(({ s, v }) => ({ color: s.color, name: s.name, value: vFmt(v) }));
    if (p.total && stacked) out.push({ name: p.total, value: vFmt(cum[cum.length - 1]?.[k] ?? 0), total: true });
    if (p.sub) out.push({ name: p.sub.label, value: p.sub.fmt(p.sub.values[k] ?? 0) });
    return [...out, ...(p.extra?.(k) ?? [])];
  };
  return (
    <div className="ck-box">
      <div ref={boxRef} className={`ck-plot${p.height ? '' : ' is-fill'}`} style={p.height ? { height: p.height } : { minHeight: p.minHeight ?? 180 }}>
        {w > 0 && n > 0 && (
          <svg
            {...scrub.props}
            data-chart={p.chartId ?? ''}
            width={w}
            height={H}
            viewBox={`0 0 ${w} ${H}`}
            fontFamily={FONT}
            role="img"
            aria-label={`${p.label}. Use the left and right arrow keys to read each point.`}
          >
            {p.under?.({ X, Y, l, r, top, bottom, slot })}
            <YGrid ticks={ticks} Y={Y} x0={l} x1={r} right={w - 2} fmt={p.yFmt} />
            {p.series.map((s) =>
              s.id === p.band && s.lo && s.hi ? <path key={`${s.id}-band`} d={poly(s.hi.map((v) => v ?? 0), s.lo.map((v) => v ?? 0))} fill={s.color} opacity={0.16} /> : null,
            )}
            {kind === 'line' &&
              p.series.map((s) => <path key={s.id} d={path(pts(s.values))} fill="none" stroke={s.color} strokeWidth={p.emphasis === s.id ? 2.5 : 2} strokeLinejoin="round" strokeLinecap="round" opacity={op(s.id)} />)}
            {kind === 'points' && p.series.map((s, k) => (
              <g key={s.id} fill={s.color} stroke={s.color} opacity={s.id === p.emphasis ? 1 : 0.62}>
                {s.values.map((value, j) => {
                  if (value === null) return null;
                  const spread = Math.min(13, slot / (p.series.length + 1));
                  const x = X(j) + (k - (p.series.length - 1) / 2) * spread;
                  const lo = s.lo?.[j];
                  const hi = s.hi?.[j];
                  return <g key={j}>
                    {lo != null && hi != null && <path d={`M${x-3},${Y(hi)}h6 M${x},${Y(hi)}V${Y(lo)} M${x-3},${Y(lo)}h6`} fill="none" strokeWidth={1.5} />}
                    <circle cx={x} cy={Y(value)} r={s.id === p.emphasis ? 5 : 3.5} stroke={INK.bg} />
                  </g>;
                })}
              </g>
            ))}
            {kind === 'area' && p.series.map((s, k) => <path key={s.id} data-series={s.id} d={poly(cum[k], k ? cum[k - 1] : cum[k].map(() => 0))} fill={s.color} />)}
            {kind === 'bars' &&
              p.series.map((s, k) => (
                <g key={s.id} data-series={s.id} fill={s.color} opacity={op(s.id)}>
                  {cum[k].map((v, j) => {
                    const y0 = Y(k ? cum[k - 1][j] : 0);
                    const y1 = Y(v);
                    return y0 - y1 > 0.2 ? <rect key={j} x={f1(X(j) - bw / 2)} y={f1(y1)} width={f1(bw)} height={f1(y0 - y1)} stroke={INK.bg} strokeWidth={p.series.length > 1 && bw > 3 ? 0.75 : 0} /> : null;
                  })}
                </g>
              ))}
            {p.sub && (
              <g>
                <line x1={l} x2={r} y1={subB} y2={subB} stroke={INK.base} />
                <text x={l + 2} y={subTop + 9} fontSize={11} fill={INK.axis}>
                  {p.sub.label}
                </text>
                <text x={w - 2} y={subTop + 9} textAnchor="end" fontSize={11} fill={INK.axis} style={{ fontVariantNumeric: 'tabular-nums' }}>
                  {p.sub.fmt(subMax)}
                </text>
                {p.sub.values.map((v, j) => {
                  const hgt = (Math.max(0, v) / subMax) * (subH - 14);
                  return hgt > 0.2 ? <rect key={j} x={f1(X(j) - Math.max(1, slot - 1) / 2)} y={f1(subB - hgt)} width={f1(Math.max(1, slot - 1))} height={f1(hgt)} fill={p.sub?.color(j)} /> : null;
                })}
              </g>
            )}
            <XLabels ticks={xTicks} y={H - 6} x0={l} x1={r} />
            {i !== null && (
              <g pointerEvents="none">
                <line x1={f1(X(i))} x2={f1(X(i))} y1={top} y2={p.sub ? subB : bottom} stroke="rgba(255,255,255,0.55)" strokeWidth={1} />
                {kind !== 'points' && p.series.map((s, k) => {
                  const v = stacked ? cum[k][i] : s.values[i];
                  if (v === null || !Number.isFinite(v) || (stacked && !(s.values[i] ?? 0))) return null;
                  return (
                    <g key={s.id}>
                      <circle cx={f1(X(i))} cy={f1(Y(v))} r={8} fill={s.color} opacity={0.25} />
                      <circle cx={f1(X(i))} cy={f1(Y(v))} r={4} fill={s.color} stroke={INK.bg} strokeWidth={1.5} />
                    </g>
                  );
                })}
              </g>
            )}
          </svg>
        )}
        {!narrow && i !== null && <ChartTip title={p.title(i)} rows={rows(i)} side={X(i) > (l + r) / 2 ? 'l' : 'r'} />}
      </div>
      {narrow && i !== null && <ChartTip inline title={p.title(i)} rows={rows(i)} side="r" />}
    </div>
  );
}
