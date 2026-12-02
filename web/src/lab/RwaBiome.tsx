// The four RWAs vs. Wall Street Data Boards (/api/rwa), one per milestone of the walkable world
// (FirstCitiesWorld). Each leads with one conclusion built from live numbers, three scannable KPIs and
// one full-width visual:
//   1 · 24/7 vs. Wall Street: a tokenized stock's 7-day hourly price over golden NYSE-open bands and
//     indigo closed nights; scrubbing an hour (or the sky preview) turns the world's sky.
//   2 · TradFi Scale: each tokenized asset class next to its cited TradFi market, on one log ruler.
//   3 · Solana RWA Holders: holders, holder concentration and 24 h onchain trading per Solana RWA.
//   4 · Tokenized Gold & Issuers: tokenized gold's 90-day market cap, the issuers CoinGecko tracks, the method.
//
// Charts measure their own width so 1 SVG unit = 1 CSS px: an 11 px label is 11 px on every screen.

import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react';
import type { OffHoursAsset, OffHoursPoint, RwaBiomeData, SolanaRwaAsset, TradFiScaleItem } from '../../../shared/types.ts';
import { Attribution } from '../components/Attribution.tsx';
import { ExternalLinkIcon } from '../ui/icons.tsx';
import { fmtCompactUsd, fmtDateStr, fmtUsd } from '../world/terrain.ts';
import { createRng } from '../world/atmosphere.ts';
import { SkyIcon } from './LabIcon.tsx';
import { change24hPct, dexLabel, fmtCount, fmtFloorCount, fmtHourUtc, fmtRate, fmtRunway, fmtShare, fmtSignedPct, holderBands } from './labData.ts';

const f1 = (n: number) => n.toFixed(1);

/** Width of the wrapper in CSS px (0 until laid out). */
function useWidth<T extends HTMLElement>(): [RefObject<T | null>, number] {
  const ref = useRef<T | null>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => setW(el.clientWidth);
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/** One big scannable number with its label and a plain-English line beneath. */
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

// --- Board 1 · 24/7 markets vs. Wall Street -------------------------------------------------

export function ClockBoard({
  assets,
  tickerId,
  onTicker,
  onHour,
  day,
  onSky,
}: {
  assets: OffHoursAsset[];
  tickerId: string;
  onTicker: (id: string) => void;
  onHour: (p: OffHoursPoint | null) => void;
  /** The world's sky right now (NYSE open = Wall Street daytime). */
  day: boolean;
  onSky: () => void;
}) {
  const a = assets.find((x) => x.coinId === tickerId) ?? assets[0];
  if (!a) return <p className="lab-muted">No tokenized stock has a full week of hourly prices yet.</p>;
  const closed = Math.round(a.offHoursTimeSharePct);
  return (
    <>
      <h3 className="lab-board-lead">Wall Street is closed {closed}% of the week — Solana’s tokenized stocks never stop trading</h3>
      <dl className="lab-kpis">
        <Kpi label="NYSE closed this week" value={`${closed}%`} sub={`of ${a.hourlyPoints.length.toLocaleString('en-US')} hours, while $${a.symbol} kept trading`} tone="gold" />
        <Kpi
          label="Average hourly move"
          value={fmtRate(a.offHoursAvgAbsMovePct)}
          sub={
            <>
              off-hours vs <b>{fmtRate(a.nyseOpenAvgAbsMovePct)}</b> NYSE open
            </>
          }
        />
        <Kpi
          label="Biggest off-hours move"
          value={fmtSignedPct(a.biggestOffHoursMovePct)}
          sub={`in one hour, ${fmtHourUtc(a.biggestOffHoursMoveAt)}`}
          tone={a.biggestOffHoursMovePct < 0 ? 'down' : 'up'}
        />
      </dl>
      <section className="lab-board-panel">
        <div className="lab-board-panel-head">
          <div className="lab-tickers" role="tablist" aria-label="Tokenized stock">
            {assets.map((x) => (
              <button key={x.coinId} type="button" role="tab" aria-selected={x.coinId === a.coinId} className={x.coinId === a.coinId ? 'is-on' : undefined} onClick={() => onTicker(x.coinId)}>
                ${x.symbol}
              </button>
            ))}
          </div>
          <button type="button" className={`lab-sky-btn${day ? ' is-day' : ''}`} aria-pressed={day} onClick={onSky}>
            <SkyIcon day={!day} />
            {day ? 'Preview NYSE Closed Sky' : 'Preview NYSE Open Sky'}
          </button>
        </div>
        <div className="lab-rwa-legend" aria-hidden>
          <span className="is-open">NYSE open</span>
          <span className="is-closed">NYSE closed · Solana 24/7</span>
        </div>
        <DayNightChart key={a.coinId} a={a} onHover={onHour} />
        <p className="lab-board-caption">
          {Math.round(a.offHoursMoveSharePct)}% of ${a.symbol}’s 7-day price movement came during those closed hours. Hover or drag the chart to read any hour; the world’s sky follows.
        </p>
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
 * The Day/Night chart: golden NYSE-open bands, starry indigo closed nights and a luminous Solana-gradient
 * price line, with the biggest off-hours hour called out. Hover (or touch) reads any hour and reports
 * it through `onHover`, which First Cities uses to turn its own sky.
 */
export function DayNightChart({ a, compact = false, onHover }: { a: OffHoursAsset; compact?: boolean; onHover?: (p: OffHoursPoint | null) => void }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  return (
    <div ref={wrapRef} className="lab-rwa-chart-wrap">
      {width > 0 && <DayNightSvg a={a} compact={compact} onHover={onHover} VW={Math.max(260, width)} />}
    </div>
  );
}

function DayNightSvg({ a, compact, onHover, VW }: { a: OffHoursAsset; compact: boolean; onHover?: (p: OffHoursPoint | null) => void; VW: number }) {
  const VH = Math.round(compact ? Math.max(150, Math.min(190, VW * 0.34)) : Math.max(180, Math.min(250, VW * 0.5)));
  const padL = 4;
  const padR = 56;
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

  if (!geo) return <p className="lab-muted">Not enough hourly prices for ${a.symbol} yet.</p>;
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
        <linearGradient id={`${gid}-line`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#9945ff" />
          <stop offset="1" stopColor="#14f195" />
        </linearGradient>
        <linearGradient id={`${gid}-area`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#14f195" stopOpacity=".2" />
          <stop offset="1" stopColor="#14f195" stopOpacity="0" />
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
      <path d={geo.line} fill="none" stroke={`url(#${gid}-line)`} strokeWidth={7} strokeOpacity=".22" strokeLinejoin="round" />
      <path d={geo.line} fill="none" stroke={`url(#${gid}-line)`} strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" />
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

// --- Board 2 · How small onchain RWAs still are vs. TradFi ----------------------------------

/** The log ruler every scale card shares: $1B to $100T, so the three gaps compare at a glance. */
const RULER_LO = 9;
const RULER_HI = 14;
const rulerPct = (usd: number) => ((Math.log10(Math.max(usd, 10 ** RULER_LO)) - RULER_LO) / (RULER_HI - RULER_LO)) * 100;
/** Four ticks, spaced so their labels never touch on a 260 px card. */
const RULER_TICKS: Array<[number, string]> = [
  [9, '$1B'],
  [11, '$100B'],
  [12, '$1T'],
  [14, '$100T'],
];

export const SCALE_NAME: Record<TradFiScaleItem['id'], string> = { gold: 'Gold', equities: 'US equities', money: 'Stablecoins' };
const SCALE_TITLE: Record<TradFiScaleItem['id'], string> = { equities: 'US Equities', gold: 'Gold', money: 'Stablecoins vs. US M2' };
const SCALE_ORDER: TradFiScaleItem['id'][] = ['equities', 'gold', 'money'];

export function ScaleBoard({ items, selected, onSelect }: { items: TradFiScaleItem[]; selected: TradFiScaleItem['id']; onSelect: (id: TradFiScaleItem['id']) => void }) {
  const list = SCALE_ORDER.map((id) => items.find((s) => s.id === id)).filter((s): s is TradFiScaleItem => !!s);
  if (!list.length) return <p className="lab-muted">The TradFi benchmarks are not available yet.</p>;
  const eq = list.find((s) => s.id === 'equities');
  return (
    <>
      <h3 className="lab-board-lead">
        {eq
          ? `Tokenized stocks are just ${fmtShare(eq.sharePct)} of US equities — a ${fmtRunway(eq.headroomMultiple)} runway`
          : 'Every tokenized market is still a sliver of the one it copies'}
      </h3>
      <div className="lab-scale-cards">
        {list.map((s) => {
          const tok = rulerPct(s.tokenizedUsd);
          const trad = rulerPct(s.tradfiUsd);
          const on = s.id === selected;
          const pick = () => onSelect(s.id);
          return (
            <article
              key={s.id}
              className={`lab-rwa-scale-card is-${s.id}${on ? ' is-on' : ''}`}
              role="button"
              tabIndex={0}
              aria-pressed={on}
              aria-label={`${SCALE_TITLE[s.id]}: ${fmtShare(s.sharePct)} onchain. Highlight its tower in the world`}
              onClick={pick}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  pick();
                }
              }}
            >
              <p className="lab-kicker">{SCALE_TITLE[s.id]}</p>
              <p className="lab-rwa-share">{fmtShare(s.sharePct)}</p>
              <p className="lab-rwa-scale-sub">onchain today</p>
              <dl className="lab-rwa-scale-rows">
                <div>
                  <dt>Onchain</dt>
                  <dd>
                    <strong className="is-tok">{fmtCompactUsd(s.tokenizedUsd)}</strong> {s.label}
                  </dd>
                </div>
                <div>
                  <dt>TradFi</dt>
                  <dd>
                    <strong className="is-trad">{fmtCompactUsd(s.tradfiUsd)}</strong> {s.tradfiLabel}
                  </dd>
                </div>
              </dl>
              <p className="lab-rwa-headroom">
                <strong>{fmtRunway(s.headroomMultiple)}</strong> headroom
              </p>
              <div className="lab-rwa-ruler" role="img" aria-label={`${s.label} ${fmtCompactUsd(s.tokenizedUsd)} against ${s.tradfiLabel} ${fmtCompactUsd(s.tradfiUsd)}, on a log scale`}>
                <span className="lab-rwa-ruler-track" />
                <span className="lab-rwa-ruler-gap" style={{ left: `${tok}%`, width: `${Math.max(0, trad - tok)}%` }} />
                <span className="lab-rwa-ruler-mark is-tok" style={{ left: `${tok}%` }} />
                <span className="lab-rwa-ruler-mark is-trad" style={{ left: `${trad}%` }} />
                {RULER_TICKS.map(([e, label]) => (
                  <span key={e} className={`lab-rwa-ruler-tick${e === RULER_LO ? ' is-first' : e === RULER_HI ? ' is-last' : ''}`} style={{ left: `${((e - RULER_LO) / (RULER_HI - RULER_LO)) * 100}%` }}>
                    {label}
                  </span>
                ))}
              </div>
              <p className="lab-rwa-cite">Source: {s.sourceCitation}</p>
            </article>
          );
        })}
      </div>
      <p className="lab-board-caption">One shared log ruler: every step is ten times bigger. Onchain values are CoinGecko category market caps; the vault towers in the world are drawn to linear scale.</p>
    </>
  );
}

// --- Board 3 · Who holds Solana RWAs onchain ------------------------------------------------

export function HoldersBoard({ assets, offHours, selected }: { assets: SolanaRwaAsset[]; offHours: OffHoursAsset[]; selected: string }) {
  const byId = useMemo(() => new Map(offHours.map((o) => [o.coinId, o])), [offHours]);
  if (!assets.length) return <p className="lab-muted">No Solana RWAs are indexed yet.</p>;
  const top = [...assets].filter((a) => a.holdersCount !== null).sort((a, b) => (b.holdersCount ?? 0) - (a.holdersCount ?? 0))[0];
  const holders = assets.reduce((s, a) => s + (a.holdersCount ?? 0), 0);
  const traders = assets.reduce((s, a) => s + a.uniqueTraders24h, 0);
  const volume = assets.reduce((s, a) => s + a.dexVolume24hUsd, 0);
  return (
    <>
      <h3 className="lab-board-lead">
        {top?.holdersCount
          ? `$${top.symbol} leads Solana RWAs with ${fmtFloorCount(top.holdersCount)} onchain holders and ${fmtFloorCount(top.uniqueTraders24h)} daily traders*`
          : 'Solana RWAs, by onchain holders and daily trading'}
      </h3>
      <dl className="lab-kpis">
        <Kpi label={`Holders · all ${assets.length} RWAs`} value={fmtCount(holders)} sub="onchain wallets, summed per token" tone="mint" />
        <Kpi label="Traders 24h*" value={fmtCount(traders)} sub="across each token’s top Solana pools" />
        <Kpi label="DEX volume 24h" value={fmtCompactUsd(volume)} sub={`${assets.length} tokenized assets on Solana`} />
      </dl>
      <div className="lab-rwa-asset-grid">
        {assets.map((s) => (
          <AssetCard key={s.coinId} s={s} hours={byId.get(s.coinId)} on={s.coinId === selected} />
        ))}
      </div>
      <p className="lab-footnote">Holders from CoinGecko onchain token data; trading summed across each token’s top Solana pools in the last 24 h. *Pool-level: a wallet trading in two pools counts in both.</p>
    </>
  );
}

function AssetCard({ s, hours, on }: { s: SolanaRwaAsset; hours: OffHoursAsset | undefined; on: boolean }) {
  const bands = holderBands(s);
  const ch = hours ? change24hPct(hours) : null;
  return (
    <article className={`lab-rwa-asset${on ? ' is-on' : ''}`}>
      <div className="lab-rwa-asset-head">
        <span className="lab-ticker">${s.symbol}</span>
        <span className={`lab-rwa-kind is-${s.kind}`}>{s.kind === 'xstock' ? 'xStock' : 'RWA'}</span>
        <span className="lab-rwa-asset-price">
          {hours ? (
            <>
              {fmtUsd(hours.priceUsd)}
              {ch !== null && <span className={ch < 0 ? 'is-down' : 'is-up'}> {fmtSignedPct(ch, 1)}</span>}
            </>
          ) : (
            <>{fmtCompactUsd(s.marketCapUsd)} cap</>
          )}
        </span>
      </div>
      <p className="lab-rwa-asset-name">{s.name}</p>
      <p className="lab-rwa-holders">
        <strong>{s.holdersCount === null ? '—' : fmtCount(s.holdersCount)}</strong> onchain holders
      </p>
      {bands ? (
        <div className="lab-rwa-conc">
          <div className="lab-rwa-conc-bar" role="img" aria-label={`Top 10 wallets hold ${Math.round(bands.top10)}%, ranks 11 to 50 ${Math.round(bands.next)}%, everyone else ${Math.round(bands.rest)}%`}>
            <i className="is-top" style={{ width: `${bands.top10}%` }} />
            <i className="is-next" style={{ width: `${bands.next}%` }} />
            <i className="is-rest" style={{ width: `${bands.rest}%` }} />
          </div>
          <p className="lab-rwa-conc-legend">
            <span className="is-top">top 10: {Math.round(bands.top10)}%</span>
            <span className="is-next">11–50: {Math.round(bands.next)}%</span>
            <span className="is-rest">rest: {Math.round(bands.rest)}%</span>
          </p>
        </div>
      ) : (
        <p className="lab-muted">Holder split not indexed yet.</p>
      )}
      <dl className="lab-rwa-usage">
        <div>
          <dt>Traders 24h*</dt>
          <dd>{fmtCount(s.uniqueTraders24h)}</dd>
        </div>
        <div>
          <dt>Swaps 24h</dt>
          <dd>{fmtCount(s.swaps24h)}</dd>
        </div>
        <div>
          <dt>DEX volume</dt>
          <dd>{fmtCompactUsd(s.dexVolume24hUsd)}</dd>
        </div>
        <div>
          <dt>Liquidity</dt>
          <dd>{fmtCompactUsd(s.dexLiquidityUsd)}</dd>
        </div>
      </dl>
      <div className="lab-rwa-asset-foot">
        {s.topDex && <span className="lab-rwa-dex">Top DEX · {dexLabel(s.topDex)}</span>}
        <a href={`https://www.geckoterminal.com/solana/tokens/${s.mint}`} target="_blank" rel="noopener noreferrer" aria-label={`$${s.symbol} on GeckoTerminal (opens in a new tab)`}>
          GeckoTerminal
          <ExternalLinkIcon />
        </a>
      </div>
    </article>
  );
}

// --- Board 4 · Tokenized gold (90d) and RWA issuers -----------------------------------------

export function GoldBoard({ data }: { data: RwaBiomeData }) {
  const h = data.goldHistory90d;
  const first = h[0]?.marketCapUsd ?? 0;
  const last = h[h.length - 1]?.marketCapUsd ?? 0;
  const change = h.length >= 2 && first > 0 ? ((last - first) / first) * 100 : null;
  return (
    <>
      <h3 className="lab-board-lead">
        {h.length
          ? `Tokenized gold holds ~${fmtCompactUsd(last)} onchain, and CoinGecko tracks ${data.totalTrackedIssuers} RWA issuers`
          : `CoinGecko tracks ${data.totalTrackedIssuers} RWA issuers`}
      </h3>
      <dl className="lab-kpis">
        <Kpi label="Tokenized gold today" value={h.length ? fmtCompactUsd(last) : '—'} sub="market cap, CoinGecko /rwas/gold" tone="gold" />
        <Kpi
          label="90-day change"
          value={change === null ? '—' : fmtSignedPct(change, 1)}
          sub={h.length >= 2 ? `${fmtDateStr(h[0].date)} – ${fmtDateStr(h[h.length - 1].date)}` : 'history not available yet'}
          tone={change === null ? undefined : change < 0 ? 'down' : 'up'}
        />
        <Kpi label="RWA issuers tracked" value={String(data.totalTrackedIssuers)} sub="across every tokenized asset class" />
      </dl>
      {h.length >= 2 && (
        <section className="lab-board-panel">
          <p className="lab-kicker">Tokenized gold market cap · 90 days</p>
          <GoldStrata history={h} />
        </section>
      )}
      <div className="lab-board-split">
        <div className="lab-rwa-issuers">
          <p className="lab-kicker">Issuer wall</p>
          <p className="lab-rwa-issuers-count">
            <strong>{data.totalTrackedIssuers}</strong> RWA issuers tracked by CoinGecko
          </p>
          {data.featuredIssuers.length > 0 && (
            <ul>
              {data.featuredIssuers.map((name) => (
                <li key={name}>{name}</li>
              ))}
            </ul>
          )}
        </div>
        <div className="lab-rwa-method">
          <p className="lab-kicker">Method</p>
          <p>{data.method}</p>
          <p className="lab-muted">
            *Traders and swaps are pool-level: a wallet trading in two pools counts in both. Updated{' '}
            {new Date(data.generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC · <Attribution variant="footer" />
          </p>
        </div>
      </div>
    </>
  );
}

/** The 90-day series as gold strata: the ridge is the market cap, the layers beneath are its rock. Hover reads a day. */
function GoldStrata({ history }: { history: RwaBiomeData['goldHistory90d'] }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const VW = Math.max(260, width);
  const VH = Math.round(Math.max(170, Math.min(240, VW * 0.3)));
  const top = 30;
  const bottom = VH - 50;
  const padR = 56;
  const vals = history.map((d) => d.marketCapUsd);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(hi - lo, hi * 0.01);
  const X = (i: number) => (i / (history.length - 1)) * (VW - padR);
  const Y = (v: number) => bottom - ((v - lo) / span) * (bottom - top);
  const ridge = history.map((d, i) => `${i ? 'L' : 'M'}${f1(X(i))},${f1(Y(d.marketCapUsd))}`).join(' ');
  const layer = (dy: number) => `${history.map((d, i) => `${i ? 'L' : 'M'}${f1(X(i))},${f1(Y(d.marketCapUsd) + dy)}`).join(' ')} L${VW - padR},${VH} L0,${VH}Z`;
  const pick = (clientX: number) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    const vx = ((clientX - r.left) / r.width) * VW;
    setHover(Math.max(0, Math.min(history.length - 1, Math.round((vx / (VW - padR)) * (history.length - 1)))));
  };
  const hp = hover !== null ? history[hover] : null;
  const tipW = 132;
  const tipX = hover !== null ? Math.max(2, Math.min(VW - padR - tipW, X(hover) - tipW / 2)) : 0;
  return (
    <div ref={wrapRef} className="lab-rwa-chart-wrap">
      {width > 0 && (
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
          <path d={layer(16)} fill="#f0b44a" />
          <path d={layer(34)} fill="#c98a2e" />
          <path d={layer(56)} fill="#8f5f22" />
          <path d={ridge} fill="none" stroke="#fff6dc" strokeWidth={2.2} strokeLinejoin="round" />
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
