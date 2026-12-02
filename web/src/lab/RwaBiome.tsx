// The five RWAs vs. Wall Street Data Boards (/api/rwa), one per milestone of the walkable world
// (FirstCitiesWorld). Each board fits one desktop screen: one conclusion built from live numbers, an
// optional flat stat strip, and one visual that takes the rest of the height.
//   1 · The RWA Stack: five tokenized asset classes, by size against TradFi or by daily turnover.
//   2 · 24/7 vs. Wall Street: a tokenized stock's 7-day hourly price over NYSE open/closed bands.
//   3 · Solana RWAs: institutional protocol TVL (DeFiLlama) beside the live Solana RWA catalog (CoinGecko).
//   4 · Top tokenized Treasuries and stocks, and the issuers CoinGecko tracks.
//   5 · Tokenized gold over 90 days, the method and the open data.
//
// Charts measure their own box so 1 SVG unit = 1 CSS px: an 11 px label is 11 px on every screen.

import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import type { OffHoursAsset, OffHoursPoint, RwaBiomeData, RwaProductLeader, SolanaRwaAsset, SolanaRwaProtocol, TradFiScaleItem } from '../../../shared/types.ts';
import { Attribution } from '../components/Attribution.tsx';
import { ExternalLinkIcon } from '../ui/icons.tsx';
import { fmtCompactUsd, fmtDateStr, fmtUsd } from '../world/terrain.ts';
import { createRng } from '../world/atmosphere.ts';
import { SkyIcon } from './LabIcon.tsx';
import { fmtCount, fmtFloorCount, fmtHourUtc, fmtRate, fmtRunway, fmtShare, fmtSignedPct } from './labData.ts';

const f1 = (n: number) => n.toFixed(1);
/** The price line: flat calm teal, the boards' one data accent. */
const LINE = '#4fd1a5';

/** Size of the wrapper in CSS px (0 until laid out). */
function useSize<T extends HTMLElement>(): [RefObject<T | null>, number, number] {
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

/** One big scannable number with its label and a plain-English line beneath (the Hatchery's boards). */
export function Kpi({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'mint' | 'gold' | 'up' | 'down' }) {
  return (
    <div className={`lab-kpi${tone ? ` is-${tone}` : ''}`}>
      <dt>{label}</dt>
      <dd>
        <strong>{value}</strong>
        {sub && <span>{sub}</span>}
      </dd>
    </div>
  );
}

// --- Shared board pieces ------------------------------------------------------------------------

/** The asset classes in stack order, and their names on the boards. */
export const CLASS_ORDER: TradFiScaleItem['id'][] = ['stablecoins', 'private-credit', 'treasuries', 'gold', 'equities'];
export const CLASS_NAME: Record<TradFiScaleItem['id'], string> = {
  stablecoins: 'Stablecoins',
  'private-credit': 'Private Credit',
  treasuries: 'US Treasuries',
  gold: 'Gold',
  equities: 'US Equities',
};
/** Mid-sentence names. */
const CLASS_WORD: Record<TradFiScaleItem['id'], string> = {
  stablecoins: 'stablecoins',
  'private-credit': 'private credit',
  treasuries: 'Treasuries',
  gold: 'gold',
  equities: 'tokenized stocks',
};
const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const fmtTurn = (pct: number) => `${pct < 1 ? pct.toFixed(2) : pct.toFixed(1)}%/d`;

function Lead({ children }: { children: ReactNode }) {
  return <h3 className="rwa-lead">{children}</h3>;
}

type Stat = { label: string; value: ReactNode; sub?: ReactNode; tone?: 'up' | 'down' };
/** A flat stat strip: bold figures on the ink surface, separated by hairlines. */
function StatStrip({ stats }: { stats: Stat[] }) {
  return (
    <dl className="rwa-strip">
      {stats.map((s) => (
        <div key={s.label}>
          <dt>{s.label}</dt>
          <dd className={s.tone ? `is-${s.tone}` : undefined}>{s.value}</dd>
          {s.sub && <dd className="rwa-strip-sub">{s.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

function Signed({ pct, digits = 2 }: { pct: number | null; digits?: number }) {
  if (pct === null || !Number.isFinite(pct)) return <span className="rwa-muted">—</span>;
  return <span className={pct < 0 ? 'is-down' : 'is-up'}>{fmtSignedPct(pct, digits)}</span>;
}

function Segmented<T extends string>({ label, value, options, onChange, className }: { label: string; value: T; options: Array<[T, string]>; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={`rwa-seg${className ? ` ${className}` : ''}`} role="tablist" aria-label={label}>
      {options.map(([v, text]) => (
        <button key={v} type="button" role="tab" aria-selected={v === value} className={v === value ? 'is-on' : undefined} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}

// --- Board 1 · The RWA Stack -------------------------------------------------------------------

/** The log ruler the size view shares: $1B to $100T. */
const RULER_LO = 9;
const RULER_HI = 14;
const rulerPct = (usd: number) => ((Math.log10(Math.max(usd, 10 ** RULER_LO)) - RULER_LO) / (RULER_HI - RULER_LO)) * 100;
const RULER_TICKS = ['$1B', '$10B', '$100B', '$1T', '$10T', '$100T'];

export function stackClasses(items: TradFiScaleItem[]): TradFiScaleItem[] {
  return CLASS_ORDER.map((id) => items.find((s) => s.id === id)).filter((s): s is TradFiScaleItem => !!s);
}

/** "Private credit ($29B) and Treasuries ($8B) sit parked; stablecoins and gold trade." */
function stackLead(list: TradFiScaleItem[]): string {
  const turned = list.filter((s) => s.dailyTurnoverPct !== undefined && Number.isFinite(s.dailyTurnoverPct)).sort((a, b) => (a.dailyTurnoverPct ?? 0) - (b.dailyTurnoverPct ?? 0));
  if (turned.length >= 4) {
    const [p1, p2] = turned;
    const [t1, t2] = turned.slice(-2).reverse();
    return `${capital(CLASS_WORD[p1.id])} (${fmtCompactUsd(p1.tokenizedUsd)}) and ${CLASS_WORD[p2.id]} (${fmtCompactUsd(p2.tokenizedUsd)}) sit parked; ${CLASS_WORD[t1.id]} and ${CLASS_WORD[t2.id]} trade.`;
  }
  const eq = list.find((s) => s.id === 'equities');
  return eq ? `Tokenized stocks are just ${fmtShare(eq.sharePct)} of US equities: a ${fmtRunway(eq.headroomMultiple)} runway.` : 'Every tokenized market is still a sliver of the one it copies.';
}

export function StackBoard({ data, selected }: { data: RwaBiomeData; selected: TradFiScaleItem['id'] }) {
  const list = stackClasses(data.tradfiScale);
  const hasTurnover = list.some((s) => s.dailyTurnoverPct !== undefined);
  const [view, setView] = useState<'size' | 'velocity'>('size');
  if (!list.length) return <p className="rwa-muted">The TradFi benchmarks are not available yet.</p>;
  const total = list.reduce((s, x) => s + x.tokenizedUsd, 0);
  const stable = list.find((s) => s.id === 'stablecoins');
  const tsy = list.find((s) => s.id === 'treasuries');
  const sc = data.stablecoinCompliance;
  const stats: Stat[] = [{ label: 'Total Onchain', value: fmtCompactUsd(total), sub: `${list.length} asset classes` }];
  if (stable?.dailyTurnoverPct !== undefined) stats.push({ label: 'Stablecoin turnover', value: fmtTurn(stable.dailyTurnoverPct) });
  if (tsy?.dailyTurnoverPct !== undefined) stats.push({ label: 'Treasury turnover', value: fmtTurn(tsy.dailyTurnoverPct) });
  if (sc) stats.push({ label: 'GENIUS / MiCA', value: `${Number(sc.geniusActSharePct.toFixed(1))}% / ${Number(sc.micaSharePct.toFixed(1))}%`, sub: 'of all stablecoins' });
  const mode = hasTurnover ? view : 'size';
  const maxTurn = Math.max(0.0001, ...list.map((s) => s.dailyTurnoverPct ?? 0));
  return (
    <>
      <Lead>{stackLead(list)}</Lead>
      <StatStrip stats={stats} />
      <section className="rwa-visual rwa-stack">
        <div className="rwa-visual-head">
          {hasTurnover && (
            <Segmented
              label="Measure"
              value={view}
              onChange={setView}
              options={[
                ['size', 'TradFi Scale'],
                ['velocity', 'Daily Turnover'],
              ]}
            />
          )}
          <span className="rwa-note">{mode === 'size' ? 'Log scale: each step is 10× bigger' : '24h volume ÷ market cap'}</span>
        </div>
        <ol className="rwa-stack-rows" aria-label={mode === 'size' ? 'Tokenized size against TradFi' : 'Daily turnover'}>
          {list.map((s) => {
            const tok = rulerPct(s.tokenizedUsd);
            const trad = rulerPct(s.tradfiUsd);
            const turn = s.dailyTurnoverPct;
            return (
              <li key={s.id} className={`rwa-stack-row is-${s.id}${s.id === selected ? ' is-on' : ''}`} title={s.sourceCitation}>
                <div className="rwa-stack-name">
                  <strong>{CLASS_NAME[s.id]}</strong>
                  <span>{mode === 'size' ? s.tradfiLabel : s.volume24hUsd !== undefined ? `${fmtCompactUsd(s.volume24hUsd)} traded 24h` : ''}</span>
                </div>
                {mode === 'size' ? (
                  <div className="rwa-track" role="img" aria-label={`${fmtCompactUsd(s.tokenizedUsd)} onchain against ${fmtCompactUsd(s.tradfiUsd)} ${s.tradfiLabel}`}>
                    <span className="rwa-track-gap" style={{ left: `${tok}%`, width: `${Math.max(0, trad - tok)}%` }} />
                    <span className="rwa-track-fill" style={{ width: `${Math.max(0.6, tok)}%` }} />
                    <span className="rwa-track-trad" style={{ left: `${trad}%` }} />
                  </div>
                ) : (
                  <div className="rwa-track" role="img" aria-label={turn !== undefined ? `${fmtTurn(turn)} turnover` : 'No volume data'}>
                    <span className="rwa-track-fill is-velocity" style={{ width: turn !== undefined ? `max(3px, ${(turn / maxTurn) * 100}%)` : '0' }} />
                  </div>
                )}
                <div className="rwa-stack-figs">
                  {mode === 'size' ? (
                    <>
                      <strong>{fmtCompactUsd(s.tokenizedUsd)}</strong>
                      <span>
                        {fmtShare(s.sharePct)} of {fmtCompactUsd(s.tradfiUsd)} · {fmtRunway(s.headroomMultiple)} headroom
                      </span>
                    </>
                  ) : (
                    <>
                      <strong>{turn !== undefined ? fmtTurn(turn) : '—'}</strong>
                      <span>of {fmtCompactUsd(s.tokenizedUsd)} onchain</span>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
        {mode === 'size' && (
          <div className="rwa-ticks" aria-hidden>
            {RULER_TICKS.map((t, i) => (
              <span key={t} style={{ left: `${(i / (RULER_TICKS.length - 1)) * 100}%` }}>
                {t}
              </span>
            ))}
          </div>
        )}
      </section>
      {sc && (
        <div className="rwa-compliance" aria-label="Stablecoin regulation">
          {(
            [
              ['GENIUS Act', sc.geniusActUsd, sc.geniusActSharePct, 'is-genius'],
              ['MiCA', sc.micaUsd, sc.micaSharePct, 'is-mica'],
              ['Yield-bearing', sc.yieldBearingUsd, sc.yieldBearingSharePct, 'is-yield'],
            ] as const
          ).map(([name, usd, pct, cls]) => (
            <div key={name} className={`rwa-comp ${cls}`}>
              <span className="rwa-comp-label">
                {name} <b>{fmtCompactUsd(usd)}</b>
              </span>
              <span className="rwa-comp-bar">
                <i style={{ width: `${Math.max(1, Math.min(100, pct))}%` }} />
              </span>
            </div>
          ))}
          <span className="rwa-note">of {fmtCompactUsd(sc.totalStablecoinsUsd)} stablecoins</span>
        </div>
      )}
    </>
  );
}

// --- Board 2 · 24/7 vs. Wall Street ------------------------------------------------------------

export function ClockBoard({
  data,
  tickerId,
  onTicker,
  onHour,
  day,
  onSky,
}: {
  data: RwaBiomeData;
  tickerId: string;
  onTicker: (id: string) => void;
  onHour: (p: OffHoursPoint | null) => void;
  /** The world's sky right now (NYSE open = Wall Street daytime). */
  day: boolean;
  onSky: () => void;
}) {
  const assets = data.offHours;
  const a = assets.find((x) => x.coinId === tickerId) ?? assets[0];
  if (!a) return <p className="rwa-muted">No tokenized stock has a full week of hourly prices yet.</p>;
  const closed = Math.round(a.offHoursTimeSharePct);
  const spread = data.spotSpread;
  const stats: Stat[] = [
    { label: 'NYSE closed', value: `${closed}%`, sub: `of ${a.hourlyPoints.length.toLocaleString('en-US')} hours` },
    { label: 'Hourly move', value: fmtRate(a.offHoursAvgAbsMovePct), sub: `off-hours vs ${a.nyseOpenAvgAbsMovePct.toFixed(2)}% open` },
    {
      label: 'Biggest off-hours',
      value: fmtSignedPct(a.biggestOffHoursMovePct),
      sub: fmtHourUtc(a.biggestOffHoursMoveAt),
      tone: a.biggestOffHoursMovePct < 0 ? 'down' : 'up',
    },
  ];
  // The spread is measured on one stock; its sub names which, so it reads honestly beside any ticker.
  if (spread) stats.push({ label: 'CG Ref Spread', value: fmtSignedPct(spread.spreadPct), sub: `$${spread.symbol.replace(/^\$/, '')} ${fmtUsd(spread.onchainPriceUsd)} vs ${fmtUsd(spread.referencePriceUsd)}` });
  return (
    <>
      <Lead>
        Wall Street is closed {closed}% of the week — Solana’s ${a.symbol} never stops.
      </Lead>
      <StatStrip stats={stats} />
      <section className="rwa-visual">
        <div className="rwa-visual-head">
          <div className="rwa-seg" role="tablist" aria-label="Tokenized stock">
            {assets.map((x) => (
              <button key={x.coinId} type="button" role="tab" aria-selected={x.coinId === a.coinId} className={x.coinId === a.coinId ? 'is-on' : undefined} onClick={() => onTicker(x.coinId)}>
                ${x.symbol}
              </button>
            ))}
          </div>
          <span className="rwa-legend" aria-hidden>
            <span className="is-open">NYSE open</span>
            <span className="is-closed">Closed: {Math.round(a.offHoursMoveSharePct)}% of the move</span>
          </span>
          <button type="button" className={`rwa-sky${day ? ' is-day' : ''}`} aria-pressed={day} onClick={onSky}>
            <SkyIcon day={!day} />
            {day ? 'Preview closed sky' : 'Preview NYSE sky'}
          </button>
        </div>
        <DayNightChart key={a.coinId} a={a} onHover={onHour} fill />
      </section>
    </>
  );
}

/** Runs of consecutive hours with the same NYSE state, as [fromIndex, toIndex, open]. */
function sessionRuns(a: OffHoursAsset): Array<[number, number, boolean]> {
  const pts = a.hourlyPoints;
  const runs: Array<[number, number, boolean]> = [];
  for (let i = 1; i < pts.length; i++) {
    const open = pts[i].nyseOpen;
    const last = runs[runs.length - 1];
    if (last && last[2] === open) last[1] = i;
    else runs.push([i - 1, i, open]);
  }
  return runs;
}

/**
 * The Day/Night chart: golden NYSE-open bands, starry indigo closed nights and a flat teal price line, with the biggest off-hours hour called out. Hover (or touch) reads any hour and reports
 * it through `onHover`, which First Cities uses to turn its own sky. `fill` takes the wrapper's height.
 */
export function DayNightChart({ a, compact = false, fill = false, onHover }: { a: OffHoursAsset; compact?: boolean; fill?: boolean; onHover?: (p: OffHoursPoint | null) => void }) {
  const [wrapRef, width, height] = useSize<HTMLDivElement>();
  const VW = Math.max(260, width);
  const VH = fill ? Math.max(160, height) : Math.round(compact ? Math.max(150, Math.min(190, VW * 0.34)) : Math.max(180, Math.min(250, VW * 0.5)));
  return (
    <div ref={wrapRef} className={`lab-rwa-chart-wrap${fill ? ' rwa-fill' : ''}`}>
      {width > 0 && (!fill || height > 0) && <DayNightSvg a={a} compact={compact} onHover={onHover} VW={VW} VH={VH} />}
    </div>
  );
}

function DayNightSvg({ a, compact, onHover, VW, VH }: { a: OffHoursAsset; compact: boolean; onHover?: (p: OffHoursPoint | null) => void; VW: number; VH: number }) {
  const padL = 4;
  const padR = 64;
  const top = 12;
  const bottom = VH - 24;
  const pts = a.hourlyPoints;
  const svgRef = useRef<SVGSVGElement>(null);
  const [hover, setHover] = useState<number | null>(null);

  const geo = useMemo(() => {
    if (pts.length < 2) return null;
    const t0 = pts[0].ts;
    const t1 = pts[pts.length - 1].ts;
    const prices = pts.map((p) => p.price);
    const lo = Math.min(...prices);
    const hi = Math.max(...prices);
    const pad = Math.max((hi - lo) * 0.12, hi * 0.002);
    const X = (ts: number) => padL + ((ts - t0) / Math.max(1, t1 - t0)) * (VW - padL - padR);
    const Y = (p: number) => bottom - ((p - (lo - pad)) / (hi - lo + 2 * pad)) * (bottom - top);
    const line = pts.map((p, i) => `${i ? 'L' : 'M'}${f1(X(p.ts))},${f1(Y(p.price))}`).join(' ');
    const area = `${line} L${f1(X(t1))},${bottom} L${f1(X(t0))},${bottom}Z`;
    const runs = sessionRuns(a);
    const days: Array<{ x: number; label: string }> = [];
    const narrow = VW < 420;
    for (let t = Math.ceil(t0 / 86_400_000) * 86_400_000; t <= t1; t += 86_400_000) {
      days.push({ x: X(t), label: new Date(t).toLocaleDateString('en-GB', narrow ? { weekday: 'narrow', timeZone: 'UTC' } : { weekday: 'short', day: 'numeric', timeZone: 'UTC' }) });
    }
    const target = Date.parse(a.biggestOffHoursMoveAt);
    let big = -1;
    if (Number.isFinite(target)) {
      let best = Infinity;
      pts.forEach((p, i) => {
        const d = Math.abs(p.ts - target);
        if (d < best) {
          best = d;
          big = i;
        }
      });
      if (best > 2 * 3_600_000) big = -1;
    }
    const rng = createRng(a.coinId.length * 131 + a.symbol.charCodeAt(0));
    const starPts = Array.from({ length: compact ? 22 : 36 }, () => ({ x: padL + rng() * (VW - padL - padR), y: top + rng() * (bottom - top) * 0.7, r: 0.6 + rng() * 1.1 }));
    return { X, Y, line, area, runs, days, big, lo, hi, starPts };
  }, [a, pts, VW, bottom, compact]);

  if (!geo) return <p className="rwa-muted">Not enough hourly prices for ${a.symbol} yet.</p>;
  const { X, Y } = geo;

  const pick = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    const vx = ((clientX - r.left) / r.width) * VW;
    let best = 0;
    let bestD = Infinity;
    pts.forEach((p, i) => {
      const d = Math.abs(X(p.ts) - vx);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    setHover(best);
    onHover?.(pts[best]);
  };
  const leave = () => {
    setHover(null);
    onHover?.(null);
  };

  const big = geo.big >= 0 ? pts[geo.big] : null;
  const hp = hover !== null ? pts[hover] : null;
  /**
   * A label box for a point. 'above' (hover) sits over or under it; 'side' (the annotated spike) sits
   * beside it, away from the chart's nearer edge, joined by a short leader tick, so the peak stays clear.
   */
  const callout = (x: number, y: number, lines: string[], tone: 'gold' | 'ink', place: 'above' | 'side' = 'above') => {
    const w = Math.max(...lines.map((l) => l.length)) * 6.6 + 18;
    const h = lines.length * 15 + 10;
    const clampX = (v: number) => Math.max(padL + 2, Math.min(VW - padR - w - 2, v));
    let bx: number;
    let by: number;
    let tick: [number, number, number, number] | null = null;
    if (place === 'side') {
      const left = x > (padL + VW - padR) / 2;
      bx = clampX(left ? x - 18 - w : x + 18);
      by = Math.max(top + 4, Math.min(bottom - h - 4, y - h / 2));
      const edge = left ? bx + w : bx;
      tick = [left ? x - 7 : x + 7, y, edge, Math.max(by + 6, Math.min(by + h - 6, y))];
    } else {
      bx = clampX(x - w / 2);
      by = y - h - 12 < top ? y + 12 : y - h - 12;
    }
    return (
      <g className={`lab-rwa-callout is-${tone}`} pointerEvents="none">
        {tick && <line className="lab-rwa-callout-tick" x1={f1(tick[0])} y1={f1(tick[1])} x2={f1(tick[2])} y2={f1(tick[3])} />}
        <rect x={f1(bx)} y={f1(by)} width={f1(w)} height={h} rx={8} />
        {lines.map((l, i) => (
          <text key={i} x={f1(bx + 9)} y={f1(by + 17 + i * 15)}>
            {l}
          </text>
        ))}
      </g>
    );
  };
  const gid = `rwa-${a.coinId}${compact ? '-c' : ''}`;

  return (
    <svg
      ref={svgRef}
      className={`lab-rwa-chart${compact ? ' is-compact' : ''}`}
      viewBox={`0 0 ${VW} ${VH}`}
      width={VW}
      height={VH}
      role="img"
      aria-label={`${a.symbol} hourly price over 7 days: ${Math.round(a.offHoursMoveSharePct)}% of its movement came while the NYSE was closed, ${Math.round(a.offHoursTimeSharePct)}% of the hours.`}
      onPointerMove={(e: ReactPointerEvent<SVGSVGElement>) => pick(e.clientX)}
      onPointerDown={(e: ReactPointerEvent<SVGSVGElement>) => pick(e.clientX)}
      onPointerLeave={leave}
    >
      <defs>
        <linearGradient id={`${gid}-night`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#0a1040" />
          <stop offset="1" stopColor="#1c2878" />
        </linearGradient>
        <linearGradient id={`${gid}-day`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd27a" stopOpacity=".34" />
          <stop offset="1" stopColor="#ffb347" stopOpacity=".1" />
        </linearGradient>
        <linearGradient id={`${gid}-area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={LINE} stopOpacity=".18" />
          <stop offset="1" stopColor={LINE} stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect x={padL} y={top} width={VW - padL - padR} height={bottom - top} rx={10} fill={`url(#${gid}-night)`} />
      {geo.starPts.map((s, i) => (
        <circle key={i} cx={f1(s.x)} cy={f1(s.y)} r={s.r} className="lab-rwa-star" style={{ animationDelay: `${(i % 9) * 0.6}s` }} />
      ))}
      {geo.runs
        .filter((r) => r[2])
        .map(([i0, i1]) => {
          const x0 = X(pts[i0].ts);
          const x1 = X(pts[i1].ts);
          return (
            <g key={i0}>
              <rect x={f1(x0)} y={top} width={f1(Math.max(1, x1 - x0))} height={bottom - top} fill={`url(#${gid}-day)`} />
              <rect x={f1(x0)} y={top} width={f1(Math.max(1, x1 - x0))} height={3} fill="#ffd27a" opacity=".85" />
            </g>
          );
        })}
      {geo.days.map((d, i) => (
        <g key={i}>
          <line x1={f1(d.x)} x2={f1(d.x)} y1={top} y2={bottom} className="lab-rwa-chart-grid" />
          <text x={f1(d.x + 3)} y={VH - 7} className="lab-rwa-chart-axis">
            {d.label}
          </text>
        </g>
      ))}
      {[geo.hi, geo.lo].map((p) => (
        <text key={p} x={VW - padR + 6} y={f1(Y(p))} dy="0.35em" className="lab-rwa-chart-axis">
          {fmtUsd(p)}
        </text>
      ))}
      <path d={geo.area} fill={`url(#${gid}-area)`} />
      <path d={geo.line} fill="none" stroke={LINE} strokeWidth={7} strokeOpacity=".22" strokeLinejoin="round" />
      <path d={geo.line} fill="none" stroke={LINE} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
      {big && hp === null && (
        <>
          <line x1={f1(X(big.ts))} x2={f1(X(big.ts))} y1={top} y2={bottom} className="lab-rwa-chart-mark" />
          <circle cx={f1(X(big.ts))} cy={f1(Y(big.price))} r={5.5} className="lab-rwa-chart-dot" />
          {!compact && VW >= 360 && callout(X(big.ts), Y(big.price), [`Biggest off-hours hour ${fmtSignedPct(a.biggestOffHoursMovePct)}`, fmtHourUtc(a.biggestOffHoursMoveAt)], 'gold', 'side')}
        </>
      )}
      {hp && (
        <>
          <line x1={f1(X(hp.ts))} x2={f1(X(hp.ts))} y1={top} y2={bottom} className="lab-rwa-chart-hover" />
          <circle cx={f1(X(hp.ts))} cy={f1(Y(hp.price))} r={4.5} className="lab-rwa-chart-dot" />
          {callout(
            X(hp.ts),
            Y(hp.price),
            [
              `${fmtUsd(hp.price)} · ${hp.nyseOpen ? 'NYSE open' : 'NYSE closed'}`,
              new Date(hp.ts).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' }) + ' UTC',
            ],
            'ink',
          )}
        </>
      )}
      <rect x={padL} y={top} width={VW - padL - padR} height={bottom - top} rx={10} fill="none" className="lab-rwa-chart-frame" />
    </svg>
  );
}

// --- Board 3 · Solana's RWAs and protocol TVL --------------------------------------------------

type CatalogBucket = 'stocks' | 'treasuries' | 'gold' | 'credit-funds';
/** The live CoinGecko catalog of Solana RWA tokens (optional on the payload: older servers omit it). */
export interface SolanaRwaCatalog {
  totalCount: number;
  countsByBucket: { stocks: number; treasuries: number; gold: number; creditFunds: number };
  note: string;
  items: Array<{
    id: string;
    symbol: string;
    name: string;
    bucket: CatalogBucket;
    mint: string;
    priceUsd: number;
    marketCapUsd: number;
    volume24hUsd: number;
    change24hPct: number | null;
    geckoTerminalUrl: string;
  }>;
}
export const solanaCatalog = (data: RwaBiomeData): SolanaRwaCatalog | undefined => (data as RwaBiomeData & { solanaCatalog?: SolanaRwaCatalog }).solanaCatalog;

const BUCKET_NAME: Record<CatalogBucket, string> = { stocks: 'Stock', treasuries: 'Treasury', gold: 'Gold', 'credit-funds': 'Credit' };
type Filter = 'all' | CatalogBucket;
const FILTERS: Array<[Filter, string]> = [
  ['all', 'All'],
  ['stocks', 'Stocks'],
  ['treasuries', 'Treasuries'],
  ['gold', 'Gold'],
  ['credit-funds', 'Credit'],
];
const symKey = (s: string) => s.replace(/^\$/, '').toLowerCase();

/** One table row, from the catalog or (without it) from the onchain-tracked assets. */
interface CatalogRow {
  id: string;
  symbol: string;
  name: string;
  bucket: CatalogBucket | null;
  priceUsd: number | null;
  marketCapUsd: number;
  url: string;
  onchain?: SolanaRwaAsset;
}

export function SolanaBoard({ data, assets, selected }: { data: RwaBiomeData; assets: SolanaRwaAsset[]; selected: string }) {
  const [filter, setFilter] = useState<Filter>('all');
  const catalog = solanaCatalog(data);
  const protocols = (data.solanaProtocols ?? []).slice(0, 6);
  const rows = useMemo<CatalogRow[]>(() => {
    const byMint = new Map(assets.map((a) => [a.mint, a]));
    const bySym = new Map(assets.map((a) => [symKey(a.symbol), a]));
    if (catalog?.items.length) {
      return [...catalog.items]
        .sort((a, b) => b.marketCapUsd - a.marketCapUsd)
        .map((i) => ({ id: i.id, symbol: i.symbol, name: i.name, bucket: i.bucket, priceUsd: i.priceUsd, marketCapUsd: i.marketCapUsd, url: i.geckoTerminalUrl, onchain: byMint.get(i.mint) ?? bySym.get(symKey(i.symbol)) }));
    }
    return assets.map((a) => ({
      id: a.coinId,
      symbol: a.symbol,
      name: a.name,
      bucket: a.kind === 'xstock' ? 'stocks' : null,
      priceUsd: null,
      marketCapUsd: a.marketCapUsd,
      url: `https://www.geckoterminal.com/solana/tokens/${a.mint}`,
      onchain: a,
    }));
  }, [catalog, assets]);
  if (!rows.length && !protocols.length) return <p className="rwa-muted">No Solana RWAs are indexed yet.</p>;

  const count = catalog?.totalCount ?? rows.length;
  const top = assets.find((a) => a.holdersCount !== null);
  const tvl = data.totalSolanaRwaTvlUsd ?? protocols.reduce((s, p) => s + p.solanaTvlUsd, 0);
  const leaders = protocols.slice(0, 2).map((p) => p.name);
  // TVL is the whole Solana RWA total; the two largest protocols are named as its leaders, not its owners.
  const holderPart = top?.holdersCount ? ` — led by $${top.symbol} (${fmtFloorCount(top.holdersCount)} holders)` : '';
  const tvlPart = tvl ? `${holderPart ? ', with' : ' with'} ${fmtCompactUsd(tvl)} TVL${leaders.length ? ` led by ${leaders.join(' & ')}` : ''}` : '';
  const lead = `Solana hosts ${count} live RWA tokens${holderPart}${tvlPart}.`;

  const stats: Stat[] = [{ label: 'Solana RWA tokens', value: String(count), sub: catalog ? 'CoinGecko' : 'onchain-tracked' }];
  if (tvl) stats.push({ label: 'Solana RWA TVL', value: fmtCompactUsd(tvl), sub: 'DeFiLlama' });
  if (top?.holdersCount) stats.push({ label: `$${top.symbol} holders`, value: fmtFloorCount(top.holdersCount), sub: 'onchain' });
  if (catalog) {
    const c = catalog.countsByBucket;
    stats.push({ label: 'Categories', value: `${c.stocks} stocks`, sub: `${c.treasuries} treasuries · ${c.gold} gold · ${c.creditFunds} credit` });
  }

  const shown = filter === 'all' ? rows : rows.filter((r) => r.bucket === filter);
  const maxTvl = Math.max(1, ...protocols.map((p) => p.solanaTvlUsd));
  return (
    <>
      <Lead>{lead}</Lead>
      <StatStrip stats={stats} />
      <section className="rwa-visual rwa-split rwa-solana">
        {protocols.length > 0 && (
          <div className="rwa-col">
            <h4 className="rwa-col-title">Institutional Solana RWA TVL</h4>
            <ul className="rwa-protocols">
              {protocols.map((p) => (
                <ProtocolRow key={p.slug} p={p} max={maxTvl} />
              ))}
            </ul>
            <p className="rwa-col-src">DeFiLlama</p>
          </div>
        )}
        <div className="rwa-col">
          <div className="rwa-col-head">
            <h4 className="rwa-col-title">Live Solana RWA catalog</h4>
            {catalog && <Segmented label="Filter by type" value={filter} onChange={setFilter} options={FILTERS} />}
          </div>
          <div className="rwa-scroll" tabIndex={0} aria-label="Solana RWA tokens">
            <table className="rwa-table rwa-catalog">
              <thead>
                <tr>
                  <th scope="col">Token</th>
                  <th scope="col">Type</th>
                  <th scope="col">Price</th>
                  <th scope="col">Mkt cap</th>
                  <th scope="col" title="Onchain holders; 24h traders summed across the token’s top Solana pools">
                    Holders
                  </th>
                  <th scope="col">
                    <span className="rwa-sr">GeckoTerminal</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.id} className={r.onchain && r.onchain.coinId === selected ? 'is-on' : undefined}>
                    <th scope="row">
                      <span className="rwa-token">
                        <b>${r.symbol.replace(/^\$/, '')}</b>
                        <span>{r.name}</span>
                      </span>
                    </th>
                    <td className="rwa-dim">{r.bucket ? BUCKET_NAME[r.bucket] : '—'}</td>
                    <td>{r.priceUsd === null ? '—' : fmtUsd(r.priceUsd)}</td>
                    <td>{fmtCompactUsd(r.marketCapUsd)}</td>
                    <td>
                      {r.onchain?.holdersCount != null ? (
                        <span className="rwa-token is-num">
                          <b>{fmtCount(r.onchain.holdersCount)}</b>
                          <span>{fmtCount(r.onchain.uniqueTraders24h)} traders 24h</span>
                        </span>
                      ) : (
                        <span className="rwa-dim">—</span>
                      )}
                    </td>
                    <td>
                      <a className="rwa-link" href={r.url} target="_blank" rel="noopener noreferrer" aria-label={`$${r.symbol} on GeckoTerminal (opens in a new tab)`}>
                        <ExternalLinkIcon />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {catalog?.note && <p className="rwa-col-src">{catalog.note}</p>}
        </div>
      </section>
    </>
  );
}

function ProtocolRow({ p, max }: { p: SolanaRwaProtocol; max: number }) {
  const name = p.url ? (
    <a href={p.url} target="_blank" rel="noopener noreferrer">
      {p.name}
    </a>
  ) : (
    p.name
  );
  return (
    <li>
      <span className="rwa-protocol-name">{name}</span>
      <span className="rwa-protocol-bar" aria-hidden>
        <i style={{ width: `${Math.max(1, (p.solanaTvlUsd / max) * 100)}%` }} />
      </span>
      <strong>{fmtCompactUsd(p.solanaTvlUsd)}</strong>
      <span className="rwa-protocol-share">{Math.round(p.solanaSharePct)}% on Solana</span>
    </li>
  );
}

// --- Board 4 · Top tokenized Treasuries and stocks ---------------------------------------------

export function LeadersBoard({ data }: { data: RwaBiomeData }) {
  const [bucket, setBucket] = useState<RwaProductLeader['bucket']>('treasuries');
  const products = data.topProducts ?? [];
  const tsy = products.filter((p) => p.bucket === 'treasuries').slice(0, 6);
  const stocks = products.filter((p) => p.bucket === 'stocks').slice(0, 6);
  const tsyUsd = data.tradfiScale.find((s) => s.id === 'treasuries')?.tokenizedUsd;
  const eqUsd = data.tradfiScale.find((s) => s.id === 'equities')?.tokenizedUsd;
  const lead =
    tsyUsd !== undefined && eqUsd !== undefined
      ? `Tokenized Treasuries (${fmtCompactUsd(tsyUsd)}) lead institutional AUM while tokenized stocks (${fmtCompactUsd(eqUsd)}) scale fast.`
      : `CoinGecko tracks ${data.totalTrackedIssuers} RWA issuers across every tokenized asset class.`;
  return (
    <>
      <Lead>{lead}</Lead>
      {products.length ? (
        <section className="rwa-visual rwa-split rwa-leaders" data-bucket={bucket}>
          <Segmented
            className="rwa-phone-only"
            label="Product type"
            value={bucket}
            onChange={setBucket}
            options={[
              ['treasuries', 'Treasuries'],
              ['stocks', 'Stocks'],
            ]}
          />
          <LeaderTable title="Top tokenized Treasuries" rows={tsy} className="is-treasuries" />
          <LeaderTable title="Top tokenized stocks" rows={stocks} className="is-stocks" />
        </section>
      ) : (
        <p className="rwa-muted">Product leaders are not available yet.</p>
      )}
      <p className="rwa-issuers">
        <strong>{data.totalTrackedIssuers} issuers</strong> tracked by CoinGecko
        {data.featuredIssuers.length > 0 && <> · {data.featuredIssuers.join(' · ')}</>}
      </p>
    </>
  );
}

function LeaderTable({ title, rows, className }: { title: string; rows: RwaProductLeader[]; className: string }) {
  return (
    <div className={`rwa-col ${className}`}>
      <h4 className="rwa-col-title">{title}</h4>
      <table className="rwa-table">
        <thead>
          <tr>
            <th scope="col">Symbol</th>
            <th scope="col">Price</th>
            <th scope="col">Mkt cap</th>
            <th scope="col">24h vol</th>
            <th scope="col">24h</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id} title={p.name}>
              <th scope="row">{p.symbol.toUpperCase()}</th>
              <td>{fmtUsd(p.priceUsd)}</td>
              <td>{fmtCompactUsd(p.marketCapUsd)}</td>
              <td>{fmtCompactUsd(p.volume24hUsd)}</td>
              <td>
                <Signed pct={p.change24hPct} digits={1} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// --- Board 5 · Tokenized gold (90d) and the open data ------------------------------------------

export function GoldBoard({ data, actions }: { data: RwaBiomeData; actions: ReactNode }) {
  const h = data.goldHistory90d;
  const last = h[h.length - 1]?.marketCapUsd ?? 0;
  const vol = data.tradfiScale.find((s) => s.id === 'gold')?.volume24hUsd;
  const lead = !h.length
    ? 'Tokenized gold history is not available yet.'
    : vol !== undefined
      ? `Tokenized gold holds ${fmtCompactUsd(last)} onchain with ${fmtCompactUsd(vol)} in daily volume.`
      : `Tokenized gold holds ${fmtCompactUsd(last)} onchain.`;
  const updated = new Date(data.generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' });
  return (
    <>
      <Lead>{lead}</Lead>
      {h.length >= 2 && (
        <section className="rwa-visual">
          <GoldStrata history={h} />
        </section>
      )}
      <p className="rwa-method" title={data.method}>
        Market caps and volumes from CoinGecko, Solana TVL from DeFiLlama, hourly prices tagged by the NYSE regular session. Updated {updated} UTC.
      </p>
      <div className="rwa-actions">
        {actions}
        <span className="rwa-credits">
          <Attribution variant="footer" />
          <a href="https://defillama.com/?utm_source=origins" target="_blank" rel="noopener noreferrer">
            DeFiLlama
          </a>
        </span>
      </div>
    </>
  );
}

/** The 90-day series as gold strata: the ridge is the market cap, the layers beneath are its rock. Hover reads a day. */
function GoldStrata({ history }: { history: RwaBiomeData['goldHistory90d'] }) {
  const [wrapRef, width, height] = useSize<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const VW = Math.max(260, width);
  const VH = Math.max(160, height);
  const top = 34;
  const bottom = VH - Math.min(70, VH * 0.28);
  const padR = 64;
  const vals = history.map((d) => d.marketCapUsd);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(hi - lo, hi * 0.01);
  const X = (i: number) => (i / (history.length - 1)) * (VW - padR);
  const Y = (v: number) => bottom - ((v - lo) / span) * (bottom - top);
  const ridge = history.map((d, i) => `${i ? 'L' : 'M'}${f1(X(i))},${f1(Y(d.marketCapUsd))}`).join(' ');
  const depth = VH - bottom;
  const layer = (dy: number) => `${history.map((d, i) => `${i ? 'L' : 'M'}${f1(X(i))},${f1(Y(d.marketCapUsd) + dy)}`).join(' ')} L${VW - padR},${VH} L0,${VH}Z`;
  const first = vals[0];
  const change = first > 0 ? ((vals[vals.length - 1] - first) / first) * 100 : null;
  const pick = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    const vx = ((clientX - r.left) / r.width) * VW;
    setHover(Math.max(0, Math.min(history.length - 1, Math.round((vx / (VW - padR)) * (history.length - 1)))));
  };
  const hp = hover !== null ? history[hover] : null;
  const tipW = 140;
  const tipX = hover !== null ? Math.max(2, Math.min(VW - padR - tipW, X(hover) - tipW / 2)) : 0;
  return (
    <div ref={wrapRef} className="lab-rwa-chart-wrap rwa-fill">
      {width > 0 && height > 0 && (
        <svg
          ref={svgRef}
          className="lab-rwa-strata"
          viewBox={`0 0 ${VW} ${VH}`}
          width={VW}
          height={VH}
          role="img"
          aria-label={`Tokenized gold market cap from ${fmtCompactUsd(vals[0])} to ${fmtCompactUsd(vals[vals.length - 1])} over 90 days`}
          onPointerMove={(e: ReactPointerEvent<SVGSVGElement>) => pick(e.clientX)}
          onPointerDown={(e: ReactPointerEvent<SVGSVGElement>) => pick(e.clientX)}
          onPointerLeave={() => setHover(null)}
        >
          {[hi, lo].map((v) => (
            <g key={v}>
              <line x1={0} x2={VW - padR} y1={f1(Y(v))} y2={f1(Y(v))} className="lab-rwa-chart-grid" />
              <text x={VW - padR + 6} y={f1(Y(v))} dy="0.35em" className="lab-rwa-chart-axis">
                {fmtCompactUsd(v)}
              </text>
            </g>
          ))}
          <path d={layer(0)} fill="#ffd27a" />
          <path d={layer(depth * 0.22)} fill="#f0b44a" />
          <path d={layer(depth * 0.48)} fill="#c98a2e" />
          <path d={layer(depth * 0.78)} fill="#8f5f22" />
          <path d={ridge} fill="none" stroke="#fff6dc" strokeWidth={2.2} strokeLinejoin="round" />
          {!hp && (
            <text x={0} y={14} className="rwa-chart-caption">
              {fmtDateStr(history[0].date)} – {fmtDateStr(history[history.length - 1].date)}
              {change !== null && ` · ${fmtSignedPct(change, 1)} in 90 days`}
            </text>
          )}
          {hp && hover !== null && (
            <g pointerEvents="none" className="lab-rwa-callout is-ink">
              <line x1={f1(X(hover))} x2={f1(X(hover))} y1={top - 6} y2={VH} className="lab-rwa-chart-hover" />
              <circle cx={f1(X(hover))} cy={f1(Y(hp.marketCapUsd))} r={4.5} className="lab-rwa-chart-dot" />
              <rect x={f1(tipX)} y={2} width={tipW} height={22} rx={7} />
              <text x={f1(tipX + 8)} y={17}>
                {fmtDateStr(hp.date)} · {fmtCompactUsd(hp.marketCapUsd)}
              </text>
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
