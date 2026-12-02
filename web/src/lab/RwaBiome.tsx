// First Cities' inspector panes (/api/rwa), one per district of the walkable city (FirstCitiesWorld):
//   Clocktower · While Wall Street sleeps: a tokenized stock's 7-day hourly price over golden NYSE-open
//     bands and indigo closed nights; scrubbing an hour tells the city which sky to show.
//   Vault Towers · Scale: each tokenized asset class next to its cited TradFi market, on one log ruler.
//   Exchange Plaza · Citizens: holders, holder concentration and 24 h onchain trading per Solana RWA.
//   Gold Mint · Strata: tokenized gold's 90-day market cap, the issuers CoinGecko tracks, the method.
//
// Charts measure their own width so 1 SVG unit = 1 CSS px: an 11 px label is 11 px on every screen.

import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type RefObject } from 'react';
import type { OffHoursAsset, OffHoursPoint, RwaBiomeData, SolanaRwaAsset, TradFiScaleItem } from '../../../shared/types.ts';
import { Attribution } from '../components/Attribution.tsx';
import { fmtCompactUsd, fmtDateStr, fmtUsd } from '../world/terrain.ts';
import { createRng } from '../world/atmosphere.ts';
import { change24hPct, dexLabel, fmtCount, fmtHourUtc, fmtMultiple, fmtRate, fmtShare, fmtSignedPct, holderBands, inSentence } from './labData.ts';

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

// --- Clocktower: while Wall Street sleeps ----------------------------------------------------

export function ClockPane({
  assets,
  tickerId,
  onTicker,
  onHour,
}: {
  assets: OffHoursAsset[];
  tickerId: string;
  onTicker: (id: string) => void;
  onHour: (p: OffHoursPoint | null) => void;
}) {
  const a = assets.find((x) => x.coinId === tickerId) ?? assets[0];
  if (!a) return <p className="lab-muted">No tokenized stock has a full week of hourly prices yet.</p>;
  const moreThanClock = a.offHoursMoveSharePct > a.offHoursTimeSharePct;
  return (
    <>
      <h2 className="lab-insp-title">${a.symbol} kept trading through every night and weekend</h2>
      <div className="lab-tickers" role="tablist" aria-label="Tokenized stock">
        {assets.map((x) => (
          <button key={x.coinId} type="button" role="tab" aria-selected={x.coinId === a.coinId} className={x.coinId === a.coinId ? 'is-on' : undefined} onClick={() => onTicker(x.coinId)}>
            ${x.symbol}
          </button>
        ))}
      </div>
      <div className="lab-rwa-legend" aria-hidden>
        <span className="is-open">NYSE open</span>
        <span className="is-closed">NYSE closed · Solana 24/7</span>
      </div>
      <DayNightChart key={a.coinId} a={a} onHover={onHour} />
      <dl className="lab-rwa-stats">
        <div className="lab-rwa-stat">
          <dt>Off-hours share of price movement</dt>
          <dd>
            <strong>{Math.round(a.offHoursMoveSharePct)}%</strong>
            <span>
              of the 7-day movement, during the <b>{Math.round(a.offHoursTimeSharePct)}%</b> of hours the NYSE was closed
            </span>
          </dd>
          <ShareBars move={a.offHoursMoveSharePct} time={a.offHoursTimeSharePct} />
          <p className="lab-rwa-read">
            {moreThanClock
              ? 'More than its share of the clock: the price moved most while Wall Street was shut.'
              : 'Less than its share of the clock: nights are quieter per hour, but they are most of the week, so most of the move still came off-hours.'}
          </p>
        </div>
        <div className="lab-rwa-stat">
          <dt>Average hourly move</dt>
          <dd className="lab-rwa-rates">
            <span className="is-open">
              <strong>{fmtRate(a.nyseOpenAvgAbsMovePct)}</strong> NYSE open
            </span>
            <span className="is-closed">
              <strong>{fmtRate(a.offHoursAvgAbsMovePct)}</strong> off-hours
            </span>
          </dd>
        </div>
        <div className="lab-rwa-stat">
          <dt>Biggest off-hours move</dt>
          <dd>
            <strong className={a.biggestOffHoursMovePct < 0 ? 'is-down' : 'is-up'}>{fmtSignedPct(a.biggestOffHoursMovePct)}</strong>
            <span>in one hour, {fmtHourUtc(a.biggestOffHoursMoveAt)}, NYSE closed</span>
          </dd>
        </div>
      </dl>
    </>
  );
}

function ShareBars({ move, time }: { move: number; time: number }) {
  const w = (v: number) => `${Math.max(0, Math.min(100, v))}%`;
  return (
    <div className="lab-rwa-sharebars" aria-hidden>
      <span className="lab-rwa-sharebar is-move">
        <i style={{ width: w(move) }} />
        <em>movement</em>
      </span>
      <span className="lab-rwa-sharebar is-time">
        <i style={{ width: w(time) }} />
        <em>hours</em>
      </span>
    </div>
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

// --- Vault Towers: scale ----------------------------------------------------------------------

/** The log ruler every scale card shares: $1B to $100T, so the three gaps compare at a glance. */
const RULER_LO = 9;
const RULER_HI = 14;
const rulerPct = (usd: number) => ((Math.log10(Math.max(usd, 10 ** RULER_LO)) - RULER_LO) / (RULER_HI - RULER_LO)) * 100;
const RULER_TICKS: Array<[number, string]> = [
  [9, '$1B'],
  [10, '$10B'],
  [11, '$100B'],
  [12, '$1T'],
  [13, '$10T'],
  [14, '$100T'],
];

export const SCALE_NAME: Record<TradFiScaleItem['id'], string> = { gold: 'Gold', equities: 'US equities', money: 'Stablecoins' };

export function VaultPane({ items, selected, onSelect }: { items: TradFiScaleItem[]; selected: TradFiScaleItem['id']; onSelect: (id: TradFiScaleItem['id']) => void }) {
  const s = items.find((x) => x.id === selected) ?? items[0];
  if (!s) return <p className="lab-muted">The TradFi benchmarks are not available yet.</p>;
  const tok = rulerPct(s.tokenizedUsd);
  const trad = rulerPct(s.tradfiUsd);
  return (
    <>
      <h2 className="lab-insp-title">The onchain city is still a few streets wide</h2>
      <div className="lab-tickers" role="tablist" aria-label="Asset class">
        {items.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={x.id === s.id} className={x.id === s.id ? 'is-on' : undefined} onClick={() => onSelect(x.id)}>
            {SCALE_NAME[x.id]}
          </button>
        ))}
      </div>
      <article className={`lab-rwa-scale-card is-${s.id}`}>
        <p className="lab-rwa-share">{fmtShare(s.sharePct)}</p>
        <p className="lab-rwa-scale-of">
          is onchain: <strong>{fmtCompactUsd(s.tokenizedUsd)}</strong> {inSentence(s.label)} vs <strong>{fmtCompactUsd(s.tradfiUsd)}</strong> {inSentence(s.tradfiLabel)}
        </p>
        <p className="lab-rwa-headroom">
          <strong>{fmtMultiple(s.headroomMultiple)}</strong> headroom before it matches the market it copies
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
        <p className="lab-rwa-cite">Benchmark: {s.sourceCitation}. One shared log ruler: every step is ten times bigger. The towers in the city are drawn to linear scale.</p>
      </article>
      <ul className="lab-scale-list">
        {items.map((x) => (
          <li key={x.id}>
            <button type="button" className={x.id === s.id ? 'is-on' : undefined} onClick={() => onSelect(x.id)}>
              <span>{SCALE_NAME[x.id]}</span>
              <strong>{fmtShare(x.sharePct)}</strong>
              <small>{fmtMultiple(x.headroomMultiple)}</small>
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

// --- Exchange Plaza: citizens -----------------------------------------------------------------

export function PlazaPane({ assets, offHours, selected, onSelect }: { assets: SolanaRwaAsset[]; offHours: OffHoursAsset[]; selected: string; onSelect: (id: string) => void }) {
  const byId = useMemo(() => new Map(offHours.map((o) => [o.coinId, o])), [offHours]);
  const s = assets.find((x) => x.coinId === selected) ?? assets[0];
  if (!s) return <p className="lab-muted">No Solana RWAs are indexed yet.</p>;
  return (
    <>
      <h2 className="lab-insp-title">Who lives in the city, and how busy its streets are</h2>
      <div className="lab-citizens" role="tablist" aria-label="Solana RWA">
        {assets.map((x) => (
          <button key={x.coinId} type="button" role="tab" aria-selected={x.coinId === s.coinId} className={x.coinId === s.coinId ? 'is-on' : undefined} onClick={() => onSelect(x.coinId)}>
            ${x.symbol}
            <small>{x.holdersCount === null ? '—' : fmtCount(x.holdersCount)}</small>
          </button>
        ))}
      </div>
      <AssetCard s={s} hours={byId.get(s.coinId)} />
      <p className="lab-footnote">Holders from CoinGecko onchain token data; trading summed across each token’s top Solana pools in the last 24 h. *Pool-level.</p>
    </>
  );
}

function AssetCard({ s, hours }: { s: SolanaRwaAsset; hours: OffHoursAsset | undefined }) {
  const bands = holderBands(s);
  const ch = hours ? change24hPct(hours) : null;
  return (
    <div className="lab-rwa-asset">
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
        <a href={`https://www.geckoterminal.com/solana/tokens/${s.mint}`} target="_blank" rel="noopener noreferrer">
          GeckoTerminal
          <svg viewBox="0 0 14 14" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M5 3h6v6M11 3L3.5 10.5" />
          </svg>
        </a>
      </div>
    </div>
  );
}

// --- Gold Mint: strata, issuers, method ------------------------------------------------------

export function MintPane({ data }: { data: RwaBiomeData }) {
  const h = data.goldHistory90d;
  return (
    <>
      {h.length >= 2 ? (
        <>
          <h2 className="lab-insp-title">
            Tokenized gold {fmtCompactUsd(h[0].marketCapUsd)} → {fmtCompactUsd(h[h.length - 1].marketCapUsd)}
          </h2>
          <p className="lab-muted">
            90-day market cap, {fmtDateStr(h[0].date)} – {fmtDateStr(h[h.length - 1].date)} ·{' '}
            <span className={h[h.length - 1].marketCapUsd < h[0].marketCapUsd ? 'is-down' : 'is-up'}>
              {fmtSignedPct(((h[h.length - 1].marketCapUsd - h[0].marketCapUsd) / h[0].marketCapUsd) * 100, 1)}
            </span>
          </p>
          <GoldStrata history={h} />
        </>
      ) : (
        <h2 className="lab-insp-title">Tokenized gold history is not available yet</h2>
      )}
      <div className="lab-rwa-issuers">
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
    </>
  );
}

/** The 90-day series as gold strata: the ridge is the market cap, the layers beneath are its rock. Hover reads a day. */
function GoldStrata({ history }: { history: RwaBiomeData['goldHistory90d'] }) {
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const VW = Math.max(260, width);
  const VH = 150;
  const top = 16;
  const bottom = 104;
  const padR = 52;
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
          onPointerMove={(e) => pick(e.clientX)}
          onPointerDown={(e) => pick(e.clientX)}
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
          <path d={layer(14)} fill="#f0b44a" />
          <path d={layer(30)} fill="#c98a2e" />
          <path d={layer(50)} fill="#8f5f22" />
          <path d={ridge} fill="none" stroke="#fff6dc" strokeWidth={2.2} strokeLinejoin="round" />
          {hp && hover !== null && (
            <g pointerEvents="none" className="lab-rwa-callout is-ink">
              <line x1={f1(X(hover))} x2={f1(X(hover))} y1={top - 6} y2={VH} className="lab-rwa-chart-hover" />
              <circle cx={f1(X(hover))} cy={f1(Y(hp.marketCapUsd))} r={4.5} className="lab-rwa-chart-dot" />
              <rect x={f1(Math.max(2, Math.min(VW - padR - 124, X(hover) - 62)))} y={2} width={124} height={22} rx={7} />
              <text x={f1(Math.max(2, Math.min(VW - padR - 124, X(hover) - 62)) + 8)} y={17}>
                {fmtDateStr(hp.date)} · {fmtCompactUsd(hp.marketCapUsd)}
              </text>
            </g>
          )}
        </svg>
      )}
    </div>
  );
}
