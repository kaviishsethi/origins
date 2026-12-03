// Plain, honest marks for the Biome story: a rate with its 95% Wilson interval, a log bar, a price
// line over NYSE hours, the "see the numbers" toggle and the empty state that says what is missing.

import { useId, useState, type ReactNode } from 'react';
import type { OffHoursPoint } from '../../../../shared/types.ts';
import { Attribution } from '../../components/Attribution.tsx';
import { BIOME } from './biomeTheme.ts';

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
  const ticks = [0, top / 2, top];
  return (
    <svg className="bs-ci" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title} preserveAspectRatio="xMidYMid meet">
      {ticks.map((t) => (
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
              className="bs-ci-band"
              x={0}
              y={-9}
              width={1}
              height={18}
              rx={0}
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

/** Horizontal bars on a log scale (liquidity spans four orders of magnitude). */
export function LogBars({ rows, title }: { rows: Array<{ id: string; label: string; value: number; color: string; note?: string }>; title: string }) {
  const W = 640;
  const L = 150;
  const R = 96;
  const rowH = 40;
  const H = rows.length * rowH + 40;
  const vals = rows.map((r) => r.value).filter((v) => v > 0);
  const lo = Math.pow(10, Math.floor(Math.log10(Math.min(...vals, 100))));
  const hi = Math.pow(10, Math.ceil(Math.log10(Math.max(...vals, 1000))));
  const x = (v: number) => L + ((Math.log10(Math.max(v, lo)) - Math.log10(lo)) / (Math.log10(hi) - Math.log10(lo))) * (W - L - R);
  const ticks: number[] = [];
  for (let t = lo; t <= hi; t *= 10) ticks.push(t);
  return (
    <svg className="bs-ci" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={title}>
      {ticks.map((t) => (
        <g key={t}>
          <line className="bs-ci-grid" x1={x(t)} x2={x(t)} y1={6} y2={H - 28} />
          <text x={x(t)} y={H - 8} textAnchor="middle" fontSize={11}>
            {fmtUsd(t)}
          </text>
        </g>
      ))}
      {rows.map((r, i) => {
        const y = 12 + i * rowH;
        return (
          <g key={r.id}>
            <text className="bs-ci-name" x={0} y={y + 16} style={{ fontSize: 14 }}>
              {r.label}
            </text>
            <rect x={L} y={y + 4} height={16} rx={8} width={Math.max(4, x(r.value) - L)} fill={r.color} opacity={0.9} />
            <text className="bs-ci-val" x={x(r.value) + 8} y={y + 17}>
              {fmtUsd(r.value)}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

/** A week of hourly prices; NYSE-closed hours sit in the night band. */
export function NightDayLine({ points, title }: { points: OffHoursPoint[]; title: string }) {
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
  // Contiguous NYSE-open runs become the lit bands.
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
          <stop offset="0" stopColor={BIOME.violet} />
          <stop offset="1" stopColor={BIOME.mint} />
        </linearGradient>
      </defs>
      <rect x={P.l} y={P.t} width={W - P.l - P.r} height={H - P.t - P.b} rx={12} fill="rgba(10,14,44,0.6)" />
      {open.map(([a, b]) => (
        <rect key={a} x={x(a)} y={P.t} width={Math.max(1, x(b) - x(a))} height={H - P.t - P.b} fill={BIOME.sun} opacity={0.2} />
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
      <path d={d} fill="none" stroke={`url(#l${id})`} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
      <g transform={`translate(${P.l}, ${H - 10})`}>
        <rect width={10} height={10} y={-9} rx={2} fill={BIOME.sun} opacity={0.5} />
        <text x={16}>NYSE open</text>
        <rect x={110} width={10} height={10} y={-9} rx={2} fill="rgba(10,14,44,0.9)" stroke={BIOME.line} />
        <text x={126}>NYSE closed</text>
      </g>
    </svg>
  );
}

/** What is missing, said plainly; never a placeholder number. */
export function EmptyState({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="bs-empty" role="note">
      <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden>
        <circle cx="12" cy="12" r="9" fill="none" stroke={BIOME.mute} strokeWidth="1.6" strokeDasharray="3 3" />
        <path d="M12 7.5v5.5M12 16.2v.3" stroke={BIOME.mute} strokeWidth="1.8" strokeLinecap="round" />
      </svg>
      <div>
        <b>{title}</b> {children}
      </div>
    </div>
  );
}

/** The per-chapter "see the numbers" disclosure. */
export function SeeTheNumbers({ children, source }: { children: ReactNode; source: ReactNode }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <div className="bs-numbers">
      <button type="button" className="bs-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        {open ? 'Hide the numbers' : 'See the numbers'}
        <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <path d="M3.5 6 8 10.5 12.5 6" />
        </svg>
      </button>
      <div id={id} className="bs-panel" hidden={!open}>
        {children}
        <p className="bs-source">
          {source} · <Attribution variant="compact" />
        </p>
      </div>
    </div>
  );
}

export function fmtPct(p: number): string {
  if (!Number.isFinite(p)) return '—';
  return `${p < 10 && p % 1 !== 0 ? p.toFixed(1) : Math.round(p)}%`;
}

export function fmtCi(lo: number | null, hi: number | null): string {
  return lo === null || hi === null ? '—' : `${lo.toFixed(1)}–${hi.toFixed(1)}%`;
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
