// The Data Biome's hand-rolled SVG chart kit (no chart dependency). Every chart measures its own box so
// 1 SVG unit = 1 CSS px and an 11 px label is 11 px on every screen. Colors are drawn as SVG attributes,
// never CSS classes, so a chart's PNG export looks exactly like the chart on screen.

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode, type RefObject } from 'react';
import type { DexId, TradFiScaleItem } from '../../../shared/types.ts';
import { downloadBlob } from './share.ts';

/** Venues, in the validated CVD-safe order (stacks, lines, dock chips, terrace caps). */
export const VENUE_COLOR: Record<DexId, string> = { 'pump-fun': '#ff8156', raydium: '#408ef0', pumpswap: '#d76bb7', meteora: '#f7ca63', orca: '#26b5a2' };
/** RWA asset classes. */
export const CLASS_COLOR: Record<TradFiScaleItem['id'], string> = { stablecoins: '#00a888', treasuries: '#338ced', 'private-credit': '#e24d8b', gold: '#d28e05', equities: '#9887ef' };
/** The one metric pair: volume against fees. */
export const METRIC = { volume: '#338ced', fees: '#d28e05' } as const;
/** Five distinct series hues for anything that is not a venue or a class (xStocks, gold's index lines). */
export const SERIES = ['#338ced', '#e76624', '#e24d8b', '#d28e05', '#00a888'] as const;
export const INK = { bg: '#15122a', axis: '#a9a6c0', grid: 'rgba(255,255,255,0.14)', base: 'rgba(255,255,255,0.18)', text: '#f2f0fa', ivory: '#f4f1ea' } as const;
export const FONT = "system-ui, -apple-system, 'Segoe UI', sans-serif";
const DAY = 86_400_000;
const f1 = (n: number) => n.toFixed(1);

// --- Size and viewport --------------------------------------------------------------------------

/** The element's CSS px size, kept current with a ResizeObserver (0 until laid out). */
export function useChartSize<T extends HTMLElement>(): [RefObject<T | null>, number, number] {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size.w, size.h];
}

const PHONE = '(max-width: 767px)';
/** True below 768 px: tooltips become an inline readout strip, controls grow to 44 px. */
export function useNarrow(): boolean {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.matchMedia(PHONE).matches);
  useEffect(() => {
    const mq = window.matchMedia(PHONE);
    const on = () => setNarrow(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return narrow;
}

// --- Ticks --------------------------------------------------------------------------------------

function niceStep(raw: number): number {
  const e = 10 ** Math.floor(Math.log10(raw));
  const f = raw / e;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * e;
}
function smallerStep(step: number): number {
  const e = 10 ** Math.floor(Math.log10(step) + 1e-9);
  const f = Math.round(step / e);
  return (f === 1 ? 0.5 : f === 2 ? 1 : f === 5 ? 2 : 5) * e;
}

/** At least four ticks on clean 1-2-5 steps covering [lo, hi]; `zero` pins the axis to zero (bars, areas). */
export function niceTicks(lo: number, hi: number, count = 5, zero = false): number[] {
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return [0, 1, 2, 3];
  if (zero) {
    lo = Math.min(0, lo);
    hi = Math.max(0, hi);
  }
  if (hi - lo < 1e-12) {
    const d = Math.abs(hi) * 0.05 || 1;
    hi += d;
    lo = zero ? Math.min(0, lo) : lo - d;
  }
  let step = niceStep((hi - lo) / Math.max(1, count - 1));
  for (let guard = 0; guard < 6; guard++) {
    const a = Math.floor(lo / step + 1e-9) * step;
    const b = Math.ceil(hi / step - 1e-9) * step;
    const n = Math.round((b - a) / step) + 1;
    if (n >= 4 || guard === 5) return Array.from({ length: n }, (_, i) => Number((a + i * step).toPrecision(12)));
    step = smallerStep(step);
  }
  return [lo, hi];
}

/**
 * Dated x ticks at least `minPx` apart, never a lone letter: 'Thu 26' (spans ≤ 16 days), '26 Nov'
 * (≤ 4 months), then month names with the year on January ('Oct', 'Nov', '2026').
 */
export function timeTicks(t0: number, t1: number, width: number, minPx = 64): Array<{ t: number; label: string }> {
  const span = Math.max(1, t1 - t0);
  const pxPerDay = (width / span) * DAY;
  const fmt = (t: number, o: Intl.DateTimeFormatOptions) => new Date(t).toLocaleDateString('en-GB', { ...o, timeZone: 'UTC' });
  const out: Array<{ t: number; label: string }> = [];
  const dayStep = [1, 2, 3, 7, 14].find((k) => k * pxPerDay >= minPx);
  if (dayStep && span <= 124 * DAY) {
    const short = span <= 16 * DAY;
    for (let t = Math.ceil(t0 / DAY) * DAY, i = 0; t <= t1; t += DAY, i++) {
      if (i % dayStep) continue;
      out.push({ t, label: short ? `${fmt(t, { weekday: 'short' })} ${new Date(t).getUTCDate()}` : fmt(t, { day: 'numeric', month: 'short' }) });
    }
    return out;
  }
  const monthStep = [1, 2, 3, 6].find((k) => k * 30.44 * pxPerDay >= minPx) ?? 12;
  const d0 = new Date(t0);
  for (let k = 1; ; k++) {
    const t = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + k, 1);
    if (t > t1) break;
    const m = new Date(t).getUTCMonth();
    if (m % monthStep) continue;
    out.push({ t, label: m === 0 ? String(new Date(t).getUTCFullYear()) : fmt(t, { month: 'short' }) });
  }
  return out;
}

/** Right-aligned y labels at `right`, hairline gridlines from x0 to x1, the floor drawn as the baseline. */
export function YGrid({ ticks, Y, x0, x1, right, fmt }: { ticks: number[]; Y: (v: number) => number; x0: number; x1: number; right: number; fmt: (v: number) => string }) {
  return (
    <g>
      {ticks.map((v, i) => (
        <g key={v}>
          <line x1={x0} x2={x1} y1={f1(Y(v))} y2={f1(Y(v))} stroke={i === 0 ? INK.base : INK.grid} strokeWidth={1} />
          <text x={right} y={f1(Y(v))} dy="0.32em" textAnchor="end" fontSize={12} fill={INK.axis} style={{ fontVariantNumeric: 'tabular-nums' }}>
            {fmt(v)}
          </text>
        </g>
      ))}
    </g>
  );
}

/** X labels along `y`; the first and last are nudged inside [x0, x1] so none is clipped. */
export function XLabels({ ticks, y, x0, x1 }: { ticks: Array<{ x: number; label: string }>; y: number; x0: number; x1: number }) {
  return (
    <g>
      {ticks.map(({ x, label }) => {
        const half = label.length * 3.2;
        const anchor = x - half < x0 ? 'start' : x + half > x1 ? 'end' : 'middle';
        return (
          <text key={`${x}-${label}`} x={f1(anchor === 'start' ? Math.max(x0, x - 2) : anchor === 'end' ? Math.min(x1, x + 2) : x)} y={y} textAnchor={anchor} fontSize={12} fill={INK.axis}>
            {label}
          </text>
        );
      })}
    </g>
  );
}

// --- Crosshair ----------------------------------------------------------------------------------

/**
 * Snaps a crosshair to the nearest of `xs` (ascending px): mouse hover, touch drag (vertical scroll
 * still pans the page), and ←/→, Home/End, Esc when the chart has focus. Keys never reach the world.
 */
export function useScrub(xs: number[], onChange?: (i: number | null) => void, controlled?: [number | null, (i: number | null) => void]) {
  const own = useState<number | null>(null);
  const [i, setRaw] = controlled ?? own;
  const set = (v: number | null) => {
    setRaw(v);
    onChange?.(v);
  };
  const ref = useRef<SVGSVGElement>(null);
  const at = (clientX: number) => {
    const r = ref.current?.getBoundingClientRect();
    if (!r || !xs.length) return;
    const px = clientX - r.left;
    let lo = 0;
    let hi = xs.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (xs[mid] < px) lo = mid;
      else hi = mid;
    }
    set(Math.abs(xs[lo] - px) <= Math.abs(xs[hi] - px) ? lo : hi);
  };
  const n = xs.length;
  const props = {
    ref,
    tabIndex: 0,
    style: { touchAction: 'pan-y' as const },
    onPointerMove: (e: PointerEvent<SVGSVGElement>) => at(e.clientX),
    onPointerDown: (e: PointerEvent<SVGSVGElement>) => at(e.clientX),
    onPointerLeave: (e: PointerEvent<SVGSVGElement>) => {
      if (e.pointerType !== 'touch') set(null);
    },
    onPointerCancel: () => set(null),
    onBlur: () => set(null),
    onKeyDown: (e: KeyboardEvent<SVGSVGElement>) => {
      const k = e.key;
      if (!n || !['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(k)) return;
      if (k === 'Escape' && i === null) return;
      e.preventDefault();
      e.stopPropagation();
      if (k === 'Escape') set(null);
      else if (k === 'Home') set(0);
      else if (k === 'End') set(n - 1);
      else set(i === null ? n - 1 : Math.max(0, Math.min(n - 1, i + (k === 'ArrowLeft' ? -1 : 1))));
    },
  };
  return { i, set, props };
}

export interface TipRow {
  color?: string;
  name: string;
  value: string;
  total?: boolean;
}

/** The pinned tooltip card (desktop) or the inline readout strip above the plot (phones). */
export function ChartTip({ title, rows, side, inline = false }: { title: string; rows: TipRow[]; side: 'l' | 'r'; inline?: boolean }) {
  if (inline) {
    return (
      <div className="ck-readout" aria-live="polite">
        <span className="ck-readout-head">{title}</span>
        {rows.map((r) => (
          <span key={r.name} className={r.total ? 'is-total' : undefined}>
            {r.color && <i style={{ background: r.color }} />}
            {r.name} <b>{r.value}</b>
          </span>
        ))}
      </div>
    );
  }
  return (
    <div className={`ck-tip is-${side}`} role="status">
      <p className="ck-tip-head">{title}</p>
      <table>
        <tbody>
          {rows.map((r) => (
            <tr key={r.name} className={r.total ? 'is-total' : undefined}>
              <td>{r.color && <i style={{ background: r.color }} />}</td>
              <th scope="row">{r.name}</th>
              <td>{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// --- Header, controls, legend, export ---------------------------------------------------------------

/** A segmented control: one choice of a few, ≥ 44 px tall on phones. */
export function Seg<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: ReadonlyArray<readonly [T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="ck-seg" role="radiogroup" aria-label={label} onKeyDown={(event) => {
      const step = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[event.key];
      if (step === undefined && event.key !== 'Home' && event.key !== 'End') return;
      event.preventDefault();
      event.stopPropagation();
      const current = options.findIndex(([v]) => v === value);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1 : (current + (step ?? 0) + options.length) % options.length;
      onChange(options[next][0]);
      event.currentTarget.querySelectorAll('button')[next]?.focus();
    }}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="radio" tabIndex={v === value ? 0 : -1} aria-checked={v === value} className={v === value ? 'is-on' : undefined} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

/** Which series are hidden: click toggles one, Alt-click isolates it (again restores all). Never hides every series. */
export function useSeriesToggle(initial: Iterable<string> = []) {
  const [hidden, setHidden] = useState<ReadonlySet<string>>(() => new Set(initial));
  const toggle = (id: string, isolate: boolean, all: string[]) => {
    setHidden((h) => {
      if (isolate) {
        const only = all.every((x) => (x === id ? !h.has(x) : h.has(x)));
        return only ? new Set() : new Set(all.filter((x) => x !== id));
      }
      const next = new Set(h);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next.size >= all.length ? new Set() : next;
    });
  };
  return { hidden, toggle };
}

export function Legend({ items, hidden, onToggle }: { items: Array<{ id: string; name: string; color: string }>; hidden: ReadonlySet<string>; onToggle: (id: string, isolate: boolean, all: string[]) => void }) {
  const all = items.map((x) => x.id);
  return (
    <div className="ck-legend" role="group" aria-label="Series (click to hide, Alt-click to isolate)">
      {items.map((x) => (
        <button key={x.id} type="button" aria-pressed={!hidden.has(x.id)} className={hidden.has(x.id) ? 'is-off' : undefined} title="Click to hide · Alt-click to isolate" onClick={(e) => onToggle(x.id, e.altKey, all)}>
          <i style={{ background: x.color }} />
          {x.name}
        </button>
      ))}
    </div>
  );
}

export function downloadCsv(name: string, rows: Array<Array<string | number | null | undefined>>): void {
  const cell = (value: string | number | null | undefined) => {
    const text = String(value ?? '');
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const csv = rows.map((row) => row.map(cell).join(',')).join('\r\n');
  downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${name}.csv`);
}

/** Rasterizes a chart's own SVG on the sheet ink at 2×. */
export async function exportSvgPng(svg: SVGSVGElement, name: string): Promise<void> {
  const w = svg.clientWidth || Number(svg.getAttribute('width'));
  const h = svg.clientHeight || Number(svg.getAttribute('height'));
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const ns = 'http://www.w3.org/2000/svg';
  clone.setAttribute('xmlns', ns);
  clone.setAttribute('width', String(w));
  clone.setAttribute('height', String(h));
  clone.setAttribute('font-family', FONT);
  const bg = document.createElementNS(ns, 'rect');
  bg.setAttribute('width', String(w));
  bg.setAttribute('height', String(h));
  bg.setAttribute('fill', INK.bg);
  clone.insertBefore(bg, clone.firstChild);
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = w * 2;
  c.height = h * 2;
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable.');
  ctx.scale(2, 2);
  ctx.drawImage(img, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((res) => c.toBlob(res, 'image/png'));
  if (!blob) throw new Error('PNG encoding failed.');
  downloadBlob(blob, `${name}.png`);
}

export function ChartHead({ title, controls }: { title?: string; controls?: ReactNode }) {
  return (
    <div className="ck-head">
      {title && <h4>{title}</h4>}
      {controls && <div className="ck-controls">{controls}</div>}
    </div>
  );
}
