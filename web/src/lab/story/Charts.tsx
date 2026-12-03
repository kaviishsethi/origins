// Plain, honest marks for the Biome stories: a rate with its 95% Wilson interval, bars, a line over
// time, a price over NYSE hours, the empty state that says what is missing, and the numbers drawer.
// Colours come from the story's theme, so both stories share every mark.

import { useEffect, useId, useRef, type ReactNode } from 'react';
import type { OffHoursPoint } from '../../../../shared/types.ts';
import { useStoryTheme } from './biomeTheme.ts';

export interface IntervalRow {
  id: string;
  label: string;
  color: string;
  /** Rate in percent. */
  pct: number;
  lo: number | null;
  hi: number | null;
  /** e.g. '22 / 60'. */
  count: string;
}

/** Overlapping 95% intervals: the two cannot be told apart at this sample size. */
export function overlaps(a: Pick<IntervalRow, 'lo' | 'hi'>, b: Pick<IntervalRow, 'lo' | 'hi'>): boolean {
  return (a.lo ?? 0) <= (b.hi ?? 100) && (b.lo ?? 0) <= (a.hi ?? 100);
}

/** One dot per group on a 0–max% axis, with its 95% interval as a soft band. */
export function IntervalChart({ rows, max, title }: { rows: IntervalRow[]; max?: number; title: string }) {
  const top = max ?? Math.max(10, Math.ceil(Math.max(...rows.map((r) => r.hi ?? r.pct), 0) / 10) * 10);
  const W = 640;
  const L = 150;
  const R = 92;
  const rowH = 64;
  const H = Math.max(rows.length, 1) * rowH + 46;
  const x = (p: number) => L + (Math.min(top, Math.max(0, p)) / top) * (W - L - R);
  return (
    <svg className="bs-ci" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      {[0, top / 2, top].map((t) => (
        <g key={t}>
          <line className="bs-ci-grid" x1={x(t)} x2={x(t)} y1={8} y2={H - 30} />
          <text x={x(t)} y={H - 10} textAnchor="middle">
            {t}%
          </text>
        </g>
      ))}
      {rows.map((r, i) => {
        const y = 20 + i * rowH + rowH / 2;
        const lo = x(r.lo ?? r.pct);
        const hi = x(r.hi ?? r.pct);
        return (
          <g key={r.id} className="bs-ci-row" style={{ transform: `translateY(${y}px)` }}>
            <text className="bs-ci-name" x={0} y={5}>
              {r.label}
            </text>
            <rect
              x={0}
              y={-9}
              width={1}
              height={18}
              fill={r.color}
              opacity={0.28}
              style={{ transform: `translateX(${lo}px) scaleX(${Math.max(2, hi - lo)})`, transition: 'transform 0.7s var(--bs-ease)' }}
            />
            <circle r={9} fill={r.color} style={{ transform: `translateX(${x(r.pct)}px)`, transition: 'transform 0.7s var(--bs-ease)', filter: `drop-shadow(0 0 8px ${r.color})` }} />
            <text className="bs-ci-val" x={W - R + 14} y={5}>
              {fmtPct(r.pct)}
            </text>
            <text x={W - R + 14} y={22} fontSize={11}>
              {r.count}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export interface BarRow {
  id: string;
  label: string;
  value: number;
  color: string;
  /** Printed after the value, e.g. '1.35% per trade'. */
  note?: string;
}

/** Horizontal bars; `log` for values that span orders of magnitude. */
export function Bars({ rows, title, log = false, format = fmtUsd }: { rows: BarRow[]; title: string; log?: boolean; format?: (v: number) => string }) {
  const W = 640;
  // The label column fits the longest label (about 7.6 px a character at 14 px), within limits;
  // anything longer is cut with an ellipsis and keeps its full name as a tooltip.
  const L = Math.min(210, Math.max(110, Math.max(...rows.map((r) => r.label.length)) * 7.6 + 18));
  const fit = Math.floor((L - 18) / 7.6);
  const R = 150;
  const rowH = 40;
  const H = rows.length * rowH + (log ? 40 : 14);
  const vals = rows.map((r) => r.value).filter((v) => v > 0);
  const vmax = Math.max(...vals, 1);
  const lo = log ? Math.pow(10, Math.floor(Math.log10(Math.min(...vals, vmax)))) : 0;
  const hi = log ? Math.pow(10, Math.ceil(Math.log10(vmax))) : vmax;
  const x = (v: number) =>
    L + (log ? (Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo) || 1) : v / hi) * (W - L - R);
  const ticks: number[] = [];
  if (log) for (let t = lo; t <= hi; t *= 10) ticks.push(t);
  return (
    <svg className="bs-ci" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      {ticks.map((t) => (
        <g key={t}>
          <line className="bs-ci-grid" x1={x(t)} x2={x(t)} y1={6} y2={H - 28} />
          <text x={x(t)} y={H - 8} textAnchor="middle" fontSize={11}>
            {format(t)}
          </text>
        </g>
      ))}
      {rows.map((r, i) => {
        const y = 8 + i * rowH;
        return (
          <g key={r.id}>
            <text className="bs-ci-name" x={0} y={y + 16} style={{ fontSize: 14 }}>
              {r.label.length > fit ? `${r.label.slice(0, fit - 1).trimEnd()}…` : r.label}
              {r.label.length > fit && <title>{r.label}</title>}
            </text>
            <rect className="bs-bar" style={{ ['--i' as string]: i }} x={L} y={y + 4} height={16} rx={8} width={Math.max(4, x(r.value) - L)} fill={r.color} opacity={0.92} />
            <text className="bs-ci-val" x={x(r.value) + 8} y={y + 17}>
              {format(r.value)}
              {r.note ? <tspan opacity={0.6}>{`  ${r.note}`}</tspan> : null}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** Filled bar = one share, tick = the share it is compared with (both 0–100%). */
export function ShareBars({
  rows,
  title,
  barLabel,
  tickLabel,
}: {
  rows: Array<{ id: string; label: string; value: number; tick: number; color: string }>;
  title: string;
  barLabel: string;
  tickLabel: string;
}) {
  const t = useStoryTheme();
  const W = 640;
  const L = 110;
  const R = 70;
  const rowH = 46;
  const H = rows.length * rowH + 60;
  const x = (p: number) => L + (Math.max(0, Math.min(100, p)) / 100) * (W - L - R);
  return (
    <svg className="bs-ci" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      {[0, 50, 100].map((v) => (
        <g key={v}>
          <line className="bs-ci-grid" x1={x(v)} x2={x(v)} y1={4} y2={H - 50} />
          <text x={x(v)} y={H - 32} textAnchor="middle" fontSize={11}>
            {v}%
          </text>
        </g>
      ))}
      {rows.map((r, i) => {
        const y = 8 + i * rowH;
        return (
          <g key={r.id}>
            <text className="bs-ci-name" x={0} y={y + 17} style={{ fontSize: 14 }}>
              {r.label}
            </text>
            <rect x={L} y={y + 4} height={18} rx={9} width={x(100) - L} fill={t.line} />
            <rect className="bs-bar" style={{ ['--i' as string]: i }} x={L} y={y + 4} height={18} rx={9} width={Math.max(4, x(r.value) - L)} fill={r.color} />
            <line x1={x(r.tick)} x2={x(r.tick)} y1={y - 1} y2={y + 27} stroke={t.paper} strokeWidth={2} strokeLinecap="round" />
            <text className="bs-ci-val" x={x(100) + 10} y={y + 18}>
              {fmtPct(r.value)}
            </text>
          </g>
        );
      })}
      <g transform={`translate(${L}, ${H - 8})`}>
        <rect width={14} height={8} y={-8} rx={4} fill={t.accentA} />
        <text x={20}>{barLabel}</text>
        <line x1={230} x2={230} y1={-12} y2={2} stroke={t.paper} strokeWidth={2} />
        <text x={240}>{tickLabel}</text>
      </g>
    </svg>
  );
}

export interface LineSeries {
  id: string;
  label: string;
  color: string;
  points: Array<{ ts: number; v: number }>;
}

/** Lines over time with start/end dates and the value range; a legend when there is more than one. */
export function LineChart({ series, title, format = fmtUsd }: { series: LineSeries[]; title: string; format?: (v: number) => string }) {
  const t = useStoryTheme();
  const W = 640;
  const H = 340;
  const P = { l: 8, r: 76, t: 14, b: series.length > 1 ? 74 : 46 };
  const all = series.flatMap((s) => s.points);
  if (all.length < 2) return null;
  const t0 = Math.min(...all.map((p) => p.ts));
  const t1 = Math.max(...all.map((p) => p.ts));
  const lo = Math.min(0, ...all.map((p) => p.v));
  const hi = Math.max(...all.map((p) => p.v));
  const x = (ts: number) => P.l + ((ts - t0) / (t1 - t0 || 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo || 1)) * (H - P.t - P.b);
  const day = (ts: number) => new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
  return (
    <svg className="bs-ci" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      <line className="bs-ci-grid" x1={P.l} x2={W - P.r} y1={y(hi)} y2={y(hi)} />
      <line x1={P.l} x2={W - P.r} y1={y(lo)} y2={y(lo)} stroke={t.line} />
      <text className="bs-ci-val" x={W - P.r + 8} y={y(hi) + 4} fontSize={12}>
        {format(hi)}
      </text>
      <text className="bs-ci-val" x={W - P.r + 8} y={y(lo) + 4} fontSize={12}>
        {format(lo)}
      </text>
      {series.map((s) => (
        <path
          key={s.id}
          d={s.points.map((p, i) => `${i ? 'L' : 'M'}${x(p.ts).toFixed(1)},${y(p.v).toFixed(1)}`).join('')}
          className="bs-draw"
          pathLength={1}
          fill="none"
          stroke={s.color}
          strokeWidth={2.2}
          strokeLinejoin="round"
          strokeLinecap="round"
          style={{ filter: `drop-shadow(0 0 6px ${s.color}66)` }}
        />
      ))}
      <text x={P.l} y={H - P.b + 20} fontSize={12}>
        {day(t0)}
      </text>
      <text x={W - P.r} y={H - P.b + 20} fontSize={12} textAnchor="end">
        {day(t1)}
      </text>
      {series.length > 1 && (
        <g transform={`translate(${P.l}, ${H - 18})`}>
          {series.map((s, i) => (
            <g key={s.id} transform={`translate(${i * 112}, 0)`}>
              <circle r={4} cy={-4} cx={4} fill={s.color} />
              <text x={14}>{s.label}</text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}

/** A week of hourly prices; NYSE-open hours are the lit bands, the rest is night. */
export function NightDayLine({ points, title }: { points: OffHoursPoint[]; title: string }) {
  const t = useStoryTheme();
  const W = 640;
  const H = 320;
  const P = { l: 8, r: 70, t: 16, b: 54 };
  const id = useId().replace(/:/g, '');
  if (points.length < 2) return null;
  const t0 = points[0].ts;
  const t1 = points[points.length - 1].ts;
  const prices = points.map((p) => p.price);
  const lo = Math.min(...prices);
  const hi = Math.max(...prices);
  const x = (ts: number) => P.l + ((ts - t0) / (t1 - t0)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / (hi - lo || 1)) * (H - P.t - P.b);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.ts).toFixed(1)},${y(p.price).toFixed(1)}`).join('');
  const open: Array<[number, number]> = [];
  points.forEach((p, i) => {
    if (!p.nyseOpen) return;
    const next = points[i + 1]?.ts ?? p.ts;
    const last = open[open.length - 1];
    if (last && Math.abs(last[1] - p.ts) < 1) last[1] = next;
    else open.push([p.ts, next]);
  });
  return (
    <svg className="bs-ci" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      <defs>
        <linearGradient id={`l${id}`} x1="0" x2="1">
          <stop offset="0" stopColor={t.accentA} />
          <stop offset="1" stopColor={t.accentB} />
        </linearGradient>
      </defs>
      <rect x={P.l} y={P.t} width={W - P.l - P.r} height={H - P.t - P.b} rx={12} fill={t.space0} opacity={0.7} />
      {open.map(([a, b]) => (
        <rect key={a} x={x(a)} y={P.t} width={Math.max(1, x(b) - x(a))} height={H - P.t - P.b} fill={t.accentA} opacity={0.22} />
      ))}
      {[hi, lo].map((v) => (
        <text key={v} className="bs-ci-val" x={W - P.r + 8} y={y(v) + 4} fontSize={12}>
          ${v.toFixed(2)}
        </text>
      ))}
      {[t0, t1].map((ts, i) => (
        <text key={ts} x={i ? W - P.r : P.l} y={H - P.b + 18} textAnchor={i ? 'end' : 'start'} fontSize={12}>
          {new Date(ts).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', timeZone: 'UTC' })} UTC
        </text>
      ))}
      <path className="bs-draw" pathLength={1} d={d} fill="none" stroke={`url(#l${id})`} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
      <g transform={`translate(${P.l}, ${H - 10})`}>
        <rect width={10} height={10} y={-9} rx={2} fill={t.accentA} opacity={0.5} />
        <text x={16}>NYSE open</text>
        <rect x={110} width={10} height={10} y={-9} rx={2} fill={t.space0} stroke={t.line} />
        <text x={126}>NYSE closed</text>
      </g>
    </svg>
  );
}

/** What is missing, said plainly; never a placeholder number. */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  const t = useStoryTheme();
  return (
    <div className="bs-empty" role="note">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="9" fill="none" stroke={t.mute} strokeWidth="1.6" strokeDasharray="3 3" />
        <path d="M12 7.5v5.5M12 16.2v.3" stroke={t.mute} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <div>
        <b>{title}</b> {children}
      </div>
    </div>
  );
}

/** The chapter's tables, in a drawer over the story. Esc or the scrim closes it; focus returns. */
export function NumbersDrawer({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const back = document.activeElement as HTMLElement | null;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      back?.focus?.({ preventScroll: true });
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <>
      <div className="bs-scrim" onClick={onClose} aria-hidden />
      <aside className="bs-drawer" role="dialog" aria-modal="true" aria-labelledby={id}>
        <div className="bs-drawer-head">
          <h2 id={id}>{title}</h2>
          <button ref={closeRef} type="button" className="bs-close" onClick={onClose} aria-label="Close the numbers">
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
              <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
            </svg>
          </button>
        </div>
        {children}
      </aside>
    </>
  );
}

export function fmtPct(p: number): string {
  if (!Number.isFinite(p)) return '—';
  return `${p < 10 && p % 1 !== 0 ? p.toFixed(1) : Math.round(p)}%`;
}

export function fmtCi(lo: number | null | undefined, hi: number | null | undefined): string {
  return lo == null || hi == null ? '—' : `${lo.toFixed(1)}–${hi.toFixed(1)}%`;
}

export function fmtUsd(v: number): string {
  if (!Number.isFinite(v)) return '—';
  const a = Math.abs(v);
  if (a >= 1e12) return `$${(v / 1e12).toFixed(a >= 1e13 ? 0 : 1)}T`;
  if (a >= 1e9) return `$${(v / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B`;
  if (a >= 1e6) return `$${(v / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e3) return `$${(v / 1e3).toFixed(a >= 1e4 ? 0 : 1)}k`;
  return `$${Math.round(v)}`;
}

export const fmtInt = (n: number): string => Math.round(n).toLocaleString('en-US');

export const fmtUsd2 = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
