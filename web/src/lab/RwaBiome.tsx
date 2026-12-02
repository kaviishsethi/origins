// First Cities: tokenized real-world assets against TradFi, and their life on Solana (/api/rwa).
//
// Four answers, each drawn in the city's own night palette rather than as a table:
//   A. Scale: each tokenized asset class next to its cited TradFi market, on one log ruler.
//   B. While Wall Street sleeps: a tokenized stock's 7-day hourly price over golden NYSE-open bands and
//      indigo closed nights, with the off-hours share of movement always set beside the off-hours share
//      of the clock (its no-signal baseline).
//   C. Adoption: holders, holder concentration and 24 h onchain trading for each Solana RWA.
//   D. Tokenized gold's 90-day market cap as gold strata, plus the issuers CoinGecko tracks.

import { useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { OffHoursAsset, RwaBiomeData, SolanaRwaAsset, TradFiScaleItem } from '../../../shared/types.ts';
import { Attribution } from '../components/Attribution.tsx';
import { exportRwaPng } from '../export/mediaCards.ts';
import { fmtCompactUsd, fmtDateStr, fmtUsd } from '../world/terrain.ts';
import { createRng } from '../world/atmosphere.ts';
import { ICONS, LabIcon } from './LabIcon.tsx';
import {
  change24hPct,
  dexLabel,
  fmtCount,
  fmtHourUtc,
  fmtMultiple,
  fmtRate,
  fmtShare,
  fmtSignedPct,
  holderBands,
  inSentence,
} from './labData.ts';
import { embedSnippet, useCopy, useSave } from './share.ts';
import type { Resource } from './useExtinctionLab.ts';

const f1 = (n: number) => n.toFixed(1);

export function RwaBiome({ rwa }: { rwa: Resource<RwaBiomeData> }) {
  const data = rwa.data;
  if (!data) {
    return (
      <section className="lab-card lab-state" role={rwa.loading ? 'status' : 'alert'}>
        {rwa.loading ? (
          <p>Reading tokenized stocks, gold and dollars from CoinGecko…</p>
        ) : (
          <>
            <p>{rwa.error ?? 'First Cities is still being built.'}</p>
            <button type="button" className="origins-btn origins-btn-primary" onClick={rwa.retry}>
              Try again
            </button>
          </>
        )}
      </section>
    );
  }
  return (
    <>
      <RwaFinding data={data} />
      <ScaleSection items={data.tradfiScale} />
      {data.offHours.length > 0 && <SleepSection assets={data.offHours} />}
      {data.solanaAssets.length > 0 && <AdoptionSection assets={data.solanaAssets} offHours={data.offHours} />}
      <GoldSection data={data} />
    </>
  );
}

// --- Hero finding -----------------------------------------------------------------------------

function RwaFinding({ data }: { data: RwaBiomeData }) {
  const { copied, failed, copy } = useCopy();
  const save = useSave();
  const saveText = save.state === 'busy' ? 'Saving…' : save.state === 'done' ? 'Saved' : save.state === 'error' ? 'Save failed' : 'Save RWA PNG';
  const embedText = copied === 'rwa' ? 'Copied!' : failed === 'rwa' ? 'Copy blocked' : 'Copy RWA embed';
  return (
    <section className="lab-card lab-finding lab-rwa-finding">
      <p className="lab-kicker">First Cities · tokenized assets vs. TradFi · live</p>
      <h2 className="lab-finding-text">{data.headlineFinding}</h2>
      <div className="lab-actions" role="group" aria-label="Share and download">
        <button type="button" className="origins-pill lab-action" onClick={() => save.run(() => exportRwaPng(data))} disabled={save.state === 'busy'}>
          <LabIcon d={ICONS.save} />
          {saveText}
        </button>
        <button type="button" className="origins-pill lab-action" onClick={() => copy('rwa', embedSnippet('/embed/rwa', 'RWAs vs. TradFi · Origins', 560))}>
          <LabIcon d={ICONS.embed} />
          {embedText}
        </button>
        <a className="origins-pill lab-action" href="/api/rwa.csv" download>
          <LabIcon d={ICONS.csv} />
          Download RWA CSV
        </a>
        {data.totalTrackedIssuers > 0 && (
          <span className="lab-rwa-issuers-pill">
            <strong>{data.totalTrackedIssuers}</strong> tracked RWA issuers
          </span>
        )}
      </div>
    </section>
  );
}

// --- A. Scale ---------------------------------------------------------------------------------

/** The log ruler every scale card shares: $1B to $100T, so the three gaps compare at a glance. */
const RULER_LO = 9; // $1B
const RULER_HI = 14; // $100T
const rulerPct = (usd: number) => ((Math.log10(Math.max(usd, 10 ** RULER_LO)) - RULER_LO) / (RULER_HI - RULER_LO)) * 100;
const RULER_TICKS: Array<[number, string]> = [
  [9, '$1B'],
  [10, '$10B'],
  [11, '$100B'],
  [12, '$1T'],
  [13, '$10T'],
  [14, '$100T'],
];

const SCALE_ICON: Record<TradFiScaleItem['id'], string> = {
  gold: 'Gold',
  equities: 'US equities',
  money: 'Money',
};

function ScaleSection({ items }: { items: TradFiScaleItem[] }) {
  if (items.length === 0) return null;
  return (
    <section className="lab-card lab-rwa-section" aria-labelledby="rwa-scale-title">
      <p className="lab-kicker">A · Onchain vs. TradFi scale</p>
      <h2 id="rwa-scale-title" className="lab-rwa-title">
        The onchain city is still a few streets wide
      </h2>
      <p className="lab-muted">Tokenized market cap on CoinGecko against each market it copies. One log ruler: every step is ten times bigger.</p>
      <div className="lab-rwa-scale">
        {items.map((s) => (
          <ScaleCard key={s.id} s={s} />
        ))}
      </div>
    </section>
  );
}

function ScaleCard({ s }: { s: TradFiScaleItem }) {
  const tok = rulerPct(s.tokenizedUsd);
  const trad = rulerPct(s.tradfiUsd);
  return (
    <article className={`lab-rwa-scale-card is-${s.id}`}>
      <p className="lab-rwa-scale-class">{SCALE_ICON[s.id]}</p>
      <p className="lab-rwa-share">{fmtShare(s.sharePct)}</p>
      <p className="lab-rwa-scale-of">
        is onchain: <strong>{fmtCompactUsd(s.tokenizedUsd)}</strong> {inSentence(s.label)} vs <strong>{fmtCompactUsd(s.tradfiUsd)}</strong>{' '}
        {inSentence(s.tradfiLabel)}
      </p>
      <div className="lab-rwa-ruler" role="img" aria-label={`${s.label} ${fmtCompactUsd(s.tokenizedUsd)} against ${s.tradfiLabel} ${fmtCompactUsd(s.tradfiUsd)}, on a log scale`}>
        <span className="lab-rwa-ruler-track" />
        <span className="lab-rwa-ruler-gap" style={{ left: `${tok}%`, width: `${Math.max(0, trad - tok)}%` }} />
        <span className="lab-rwa-ruler-mark is-tok" style={{ left: `${tok}%` }} />
        <span className="lab-rwa-ruler-mark is-trad" style={{ left: `${trad}%` }} />
        <span className="lab-rwa-ruler-headroom" style={{ left: `${(tok + trad) / 2}%` }}>
          {fmtMultiple(s.headroomMultiple)} headroom
        </span>
        {RULER_TICKS.map(([e, label]) => (
          <span key={e} className={`lab-rwa-ruler-tick${e === RULER_LO ? ' is-first' : e === RULER_HI ? ' is-last' : ''}`} style={{ left: `${((e - RULER_LO) / (RULER_HI - RULER_LO)) * 100}%` }}>
            {label}
          </span>
        ))}
      </div>
      <p className="lab-rwa-cite">Benchmark: {s.sourceCitation}</p>
    </article>
  );
}

// --- B. While Wall Street sleeps --------------------------------------------------------------

function SleepSection({ assets }: { assets: OffHoursAsset[] }) {
  const [id, setId] = useState(assets[0].coinId);
  const a = assets.find((x) => x.coinId === id) ?? assets[0];
  const moreThanClock = a.offHoursMoveSharePct > a.offHoursTimeSharePct;
  return (
    <section className="lab-card lab-rwa-section" aria-labelledby="rwa-sleep-title">
      <p className="lab-kicker">B · While Wall Street sleeps · 24/7 Solana vs. NYSE hours</p>
      <div className="lab-rwa-sleep-head">
        <h2 id="rwa-sleep-title" className="lab-rwa-title">
          ${a.symbol} kept trading through every night and weekend
        </h2>
        <div className="lab-rwa-tickers" role="tablist" aria-label="Tokenized stock">
          {assets.map((x) => (
            <button
              key={x.coinId}
              type="button"
              role="tab"
              aria-selected={x.coinId === a.coinId}
              className={`lab-rwa-ticker${x.coinId === a.coinId ? ' is-on' : ''}`}
              onClick={() => setId(x.coinId)}
            >
              ${x.symbol}
            </button>
          ))}
        </div>
      </div>
      <div className="lab-rwa-legend" aria-hidden>
        <span className="is-open">NYSE open</span>
        <span className="is-closed">Wall Street closed · Solana 24/7</span>
        <span className="is-price">${a.symbol} hourly price, 7 days</span>
      </div>
      <div className="lab-rwa-sleep">
        <DayNightChart key={a.coinId} a={a} />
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
                : 'Less than its share of the clock: nights are quieter per hour, yet most of the move still happened off-hours.'}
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
      </div>
    </section>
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
 * price line, with the biggest off-hours hour called out. Hover (or touch) reads any hour.
 */
export function DayNightChart({ a, compact = false }: { a: OffHoursAsset; compact?: boolean }) {
  const VW = compact ? 600 : 760;
  const VH = compact ? 190 : 280;
  const padL = 8;
  const padR = compact ? 50 : 60;
  const top = compact ? 14 : 20;
  const bottom = VH - 26;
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
    // UTC midnights for the day labels.
    const days: Array<{ x: number; label: string }> = [];
    const firstMidnight = Math.ceil(t0 / 86_400_000) * 86_400_000;
    for (let t = firstMidnight; t <= t1; t += 86_400_000) {
      days.push({ x: X(t), label: new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', timeZone: 'UTC' }) });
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
    const starPts = Array.from({ length: compact ? 22 : 40 }, () => ({ x: padL + rng() * (VW - padL - padR), y: top + rng() * (bottom - top) * 0.7, r: 0.6 + rng() * 1.1 }));
    return { X, Y, line, area, runs, days, big, lo, hi, starPts };
  }, [a, pts, VW, padR, top, bottom, compact]);

  if (!geo) return <p className="lab-muted">Not enough hourly prices for ${a.symbol} yet.</p>;
  const { X, Y } = geo;

  const onMove = (e: ReactPointerEvent<SVGSVGElement>) => {
    const r = svgRef.current?.getBoundingClientRect();
    if (!r || r.width === 0) return;
    const vx = ((e.clientX - r.left) / r.width) * VW;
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
  };

  const big = geo.big >= 0 ? pts[geo.big] : null;
  const hp = hover !== null ? pts[hover] : null;
  const callout = (x: number, y: number, lines: string[], tone: 'gold' | 'ink') => {
    const w = Math.max(...lines.map((l) => l.length)) * 6.6 + 18;
    const h = lines.length * 15 + 10;
    const bx = Math.max(padL + 2, Math.min(VW - padR - w - 2, x - w / 2));
    const by = y - h - 12 < top ? y + 12 : y - h - 12;
    return (
      <g className={`lab-rwa-callout is-${tone}`} pointerEvents="none">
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
      role="img"
      aria-label={`${a.symbol} hourly price over 7 days: ${Math.round(a.offHoursMoveSharePct)}% of its movement came while the NYSE was closed, ${Math.round(a.offHoursTimeSharePct)}% of the hours.`}
      onPointerMove={onMove}
      onPointerLeave={() => setHover(null)}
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
      {geo.days.map((d) => (
        <g key={d.label}>
          <line x1={f1(d.x)} x2={f1(d.x)} y1={top} y2={bottom} className="lab-rwa-chart-grid" />
          <text x={f1(d.x + 4)} y={VH - 8} className="lab-rwa-chart-axis">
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
          {!compact && callout(X(big.ts), Y(big.price), [`Biggest off-hours hour ${fmtSignedPct(a.biggestOffHoursMovePct)}`, fmtHourUtc(a.biggestOffHoursMoveAt)], 'gold')}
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

// --- C. Adoption ------------------------------------------------------------------------------

function AdoptionSection({ assets, offHours }: { assets: SolanaRwaAsset[]; offHours: OffHoursAsset[] }) {
  const sorted = useMemo(() => [...assets].sort((x, y) => (y.holdersCount ?? -1) - (x.holdersCount ?? -1)), [assets]);
  const byId = useMemo(() => new Map(offHours.map((o) => [o.coinId, o])), [offHours]);
  return (
    <section className="lab-card lab-rwa-section" aria-labelledby="rwa-adopt-title">
      <p className="lab-kicker">C · Solana onchain adoption & usage</p>
      <h2 id="rwa-adopt-title" className="lab-rwa-title">
        Who lives in the city, and how busy its streets are
      </h2>
      <p className="lab-muted">Holders from CoinGecko onchain token data; trading summed across each token’s top Solana pools in the last 24 h.</p>
      <ul className="lab-rwa-assets">
        {sorted.map((s) => (
          <AssetCard key={s.coinId} s={s} hours={byId.get(s.coinId)} />
        ))}
      </ul>
    </section>
  );
}

function AssetCard({ s, hours }: { s: SolanaRwaAsset; hours: OffHoursAsset | undefined }) {
  const bands = holderBands(s);
  const ch = hours ? change24hPct(hours) : null;
  return (
    <li className="lab-rwa-asset">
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
          GeckoTerminal ↗
        </a>
      </div>
    </li>
  );
}

// --- D. Gold strata + issuers + method -------------------------------------------------------

function GoldSection({ data }: { data: RwaBiomeData }) {
  const h = data.goldHistory90d;
  return (
    <section className="lab-card lab-rwa-section lab-rwa-gold" aria-labelledby="rwa-gold-title">
      <div className="lab-rwa-gold-grid">
        <div>
          <p className="lab-kicker">D · 90-day tokenized gold</p>
          {h.length >= 2 ? (
            <>
              <h2 id="rwa-gold-title" className="lab-rwa-title">
                {fmtCompactUsd(h[0].marketCapUsd)} → {fmtCompactUsd(h[h.length - 1].marketCapUsd)}
              </h2>
              <p className="lab-muted">
                Tokenized gold market cap, {fmtDateStr(h[0].date)} – {fmtDateStr(h[h.length - 1].date)} ·{' '}
                <span className={h[h.length - 1].marketCapUsd < h[0].marketCapUsd ? 'is-down' : 'is-up'}>
                  {fmtSignedPct(((h[h.length - 1].marketCapUsd - h[0].marketCapUsd) / h[0].marketCapUsd) * 100, 1)}
                </span>
              </p>
              <GoldStrata history={h} />
            </>
          ) : (
            <h2 id="rwa-gold-title" className="lab-rwa-title">
              Tokenized gold history is not available yet
            </h2>
          )}
        </div>
        <div className="lab-rwa-issuers">
          <p className="lab-kicker">Issuers building on Solana</p>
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
      </div>
      <div className="lab-rwa-method">
        <p className="lab-kicker">Method</p>
        <p>{data.method}</p>
        <p className="lab-muted">
          *Traders and swaps are pool-level: a wallet trading in two pools counts in both. Updated{' '}
          {new Date(data.generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC ·{' '}
          <Attribution variant="footer" />
        </p>
      </div>
    </section>
  );
}

/** The 90-day series as gold strata: the ridge is the market cap, the layers beneath are its rock. */
function GoldStrata({ history }: { history: RwaBiomeData['goldHistory90d'] }) {
  const VW = 640;
  const VH = 170;
  const top = 18;
  const bottom = 118;
  const padR = 52;
  const vals = history.map((d) => d.marketCapUsd);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(hi - lo, hi * 0.01);
  const X = (i: number) => (i / (history.length - 1)) * (VW - padR);
  const Y = (v: number) => bottom - ((v - lo) / span) * (bottom - top);
  const ridge = history.map((d, i) => `${i ? 'L' : 'M'}${f1(X(i))},${f1(Y(d.marketCapUsd))}`).join(' ');
  const layer = (dy: number) => `${history.map((d, i) => `${i ? 'L' : 'M'}${f1(X(i))},${f1(Y(d.marketCapUsd) + dy)}`).join(' ')} L${VW - padR},${VH} L0,${VH}Z`;
  return (
    <svg className="lab-rwa-strata" viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={`Tokenized gold market cap from ${fmtCompactUsd(vals[0])} to ${fmtCompactUsd(vals[vals.length - 1])} over 90 days`}>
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
      <path d={layer(32)} fill="#c98a2e" />
      <path d={layer(56)} fill="#8f5f22" />
      <path d={ridge} fill="none" stroke="#fff6dc" strokeWidth={2.2} strokeLinejoin="round" />
    </svg>
  );
}
