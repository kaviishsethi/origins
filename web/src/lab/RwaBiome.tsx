// The four RWAs vs. Wall Street boards (/api/rwa), each the content of one full-bleed band
// (FirstCitiesWorld). Each board: a headline computed from live numbers, one line of context and the
// real chart with its controls; the band's Deep dive holds the tables and methodology.
//   1 · The RWA Stack: onchain share, market size and turnover.
//   2 · 24/7 vs. NYSE: hourly price over NYSE session bands with a shared-x hourly volume panel, and
//       ▶ Play 168h, which scrubs the whole week in about twelve seconds.
//   3 · Solana RWAs: the sortable, searchable, paginated catalog with Solana-scoped value.
//   4 · Tokenized Gold: the complete-day market cap, and how much of it is new supply vs. gold's price.

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { isNyseOpen, nyseSessionRanges } from '../../../shared/nyse.ts';
import type { GoldHistoryPoint, OffHoursAsset, RwaBiomeData, RwaProductLeader, SolanaRwaBucket, SolanaRwaCatalogItem, TradFiScaleItem } from '../../../shared/types.ts';
import { ExternalLinkIcon } from '../ui/icons.tsx';
import { fmtCompactUsd, fmtDateStr } from '../world/terrain.ts';
import { CLASS_COLOR, ChartHead, FONT, INK, Legend, SERIES, Seg, downloadCsv, useChartSize, useNarrow, useSeriesToggle } from './chartKit.tsx';
import { dayTs, fmtDay, fmtDelta, fmtPrice, fmtRate, fmtShare, fmtUsdAxis, fmtUsdShort, fmtVolume, snapshotUtc } from './labData.ts';
import { TimeChart, type Series } from './TimeChart.tsx';
import { activateOnKey, DeltaText, KpiStrip, SheetLead, labParam } from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);

// --- Shared ---------------------------------------------------------------------------------------

/** The asset classes in stack order, and their names on the boards. */
export const CLASS_NAME: Record<TradFiScaleItem['id'], string> = {
  stablecoins: 'Stablecoins',
  'private-credit': 'Private Credit',
  treasuries: 'US Treasuries',
  gold: 'Gold',
  equities: 'US Equities',
};
const CLASS_ORDER: TradFiScaleItem['id'][] = ['stablecoins', 'private-credit', 'treasuries', 'gold', 'equities'];

export function stackClasses(items: TradFiScaleItem[]): TradFiScaleItem[] {
  return CLASS_ORDER.map((id) => items.find((s) => s.id === id)).filter((s): s is TradFiScaleItem => !!s);
}

// --- Board 1 · The RWA Stack ----------------------------------------------------------------------

export type StackView = 'scale' | 'market-size' | 'turnover';
type ClassId = TradFiScaleItem['id'];
const exactUsd = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 2, minimumFractionDigits: 0 });
const TURNOVER_TRACK_WIDTH = 120;

export function StackBoard({ data, view, onView }: {
  data: RwaBiomeData;
  view: StackView;
  onView: (v: StackView) => void;
}) {
  const list = stackClasses(data.tradfiScale);
  const turnover = view === 'turnover';
  const marketSize = view === 'market-size';
  if (!list.length) return <p className="obs-muted">The TradFi benchmarks are unavailable.</p>;
  const exStable = list.filter((s) => s.id !== 'stablecoins').reduce((total, s) => total + s.tokenizedUsd, 0);
  const maximum = Math.max(...list.map((s) => (s.dailyTurnoverPct ?? 0))) || 1;
  const rows = turnover ? [...list].sort((a, b) => (b.dailyTurnoverPct ?? -1) - (a.dailyTurnoverPct ?? -1)) : list;
  return (
    <>
      <SheetLead>{fmtUsdShort(exStable)} of real-world assets are onchain outside stablecoins</SheetLead>
      <section className="obs-hero">
        <h3>{stackViewTitle(view)}</h3>
        <p className="obs-note">{list.length} asset classes · Snapshot {snapshotUtc(data.generatedAt)}</p>
        <Seg label="Measure" value={view} onChange={onView} options={[['scale', 'Scale'], ['market-size', 'Market size'], ['turnover', 'Turnover']]} />
        {turnover && <p className="obs-note">24h trading volume ÷ onchain market cap. A measured zero reads 0.00%. A dash marks missing coverage.</p>}
        {marketSize ? <>
          <p className="obs-note">Each step is 10× · Filled dots show onchain value · Rings show TradFi benchmarks</p>
          <ScaleDumbbell list={list} />
        </> : <table className="obs-table obs-scale" data-export-table role="table">
          <thead role="rowgroup"><tr role="row">
            <th scope="col" role="columnheader">Asset class</th>
            <th scope="col" role="columnheader" className="num">Onchain value</th>
            <th scope="col" role="columnheader" className="num">{turnover ? '24h volume' : 'TradFi benchmark'}</th>
            <th scope="col" role="columnheader" className="num">{turnover ? 'Turnover' : 'Share onchain'}</th>
          </tr></thead>
          <tbody role="rowgroup">{rows.map((row) => {
            const rate = turnover ? row.dailyTurnoverPct : row.sharePct;
            return <tr key={row.id} role="row">
              <th scope="row" role="rowheader"><span className="obs-class-name"><i style={{ background: CLASS_COLOR[row.id] }} />{CLASS_NAME[row.id]}</span></th>
              <td role="cell" className="num"><span className="obs-cell-label" aria-hidden>Onchain value</span>{fmtUsdShort(row.tokenizedUsd, 2)}</td>
              <td role="cell" className="num">
                <span className="obs-cell-label" aria-hidden>{turnover ? '24h volume' : 'TradFi benchmark'}</span>
                {turnover ? (row.volume24hUsd == null ? '—' : exactUsd.format(row.volume24hUsd)) : fmtUsdShort(row.tradfiUsd, 2)}
                {!turnover && <small>{row.tradfiLabel}</small>}
              </td>
              <td role="cell" className="num is-key">
                <span className="obs-cell-label" aria-hidden>{turnover ? 'Turnover' : 'Share onchain'}</span>
                {rate == null ? '—' : turnover ? `${rate.toFixed(2)}%` : fmtShare(rate)}
                {turnover && rate != null && rate / maximum * TURNOVER_TRACK_WIDTH >= 1 && <span className="obs-share-track" aria-hidden><i className="obs-inline-bar" style={{ width: `${rate / maximum * 100}%`, background: CLASS_COLOR[row.id] }} /></span>}
              </td>
            </tr>;
          })}</tbody>
        </table>}
        {turnover && <p className="obs-note obs-turnover-note">Bars are scaled to the largest displayed turnover rate.</p>}
      </section>
    </>
  );
}

export function stackViewTitle(view: StackView) {
  if (view === 'market-size') return 'Market size in USD';
  return view === 'turnover' ? '24h turnover by asset class' : 'Onchain value vs. TradFi benchmarks';
}

export function exportStackCsv(data: RwaBiomeData, view: StackView) {
  const rows = stackClasses(data.tradfiScale);
  downloadCsv(`origins-rwa-${view}`, view === 'turnover' ? [
    ['asset_class', 'onchain_usd', 'volume_24h_usd', 'turnover_pct'],
    ...rows.map((r) => [CLASS_NAME[r.id], r.tokenizedUsd, r.volume24hUsd, r.dailyTurnoverPct]),
  ] : view === 'market-size' ? [
    ['asset_class', 'onchain_usd', 'tradfi_usd', 'benchmark', 'benchmark_source'],
    ...rows.map((r) => [CLASS_NAME[r.id], r.tokenizedUsd, r.tradfiUsd, r.tradfiLabel, r.sourceCitation]),
  ] : [
    ['asset_class', 'onchain_usd', 'tradfi_usd', 'benchmark', 'share_onchain_pct', 'benchmark_source'],
    ...rows.map((r) => [CLASS_NAME[r.id], r.tokenizedUsd, r.tradfiUsd, r.tradfiLabel, r.sharePct, r.sourceCitation]),
  ]);
}

export function StackDetails({ data }: { data: RwaBiomeData }) {
  const sc = data.stablecoinCompliance;
  return (
    <>
      <h3>TradFi benchmarks</h3>
      <ul className="obs-detail-list">
        {stackClasses(data.tradfiScale).map((s) => <li key={s.id}>{CLASS_NAME[s.id]} benchmark: {s.sourceCitation}</li>)}
      </ul>
      {sc && (
        <>
          <h3>Stablecoin compliance</h3>
          <ul className="obs-detail-list">
            <li>GENIUS Act: {fmtUsdShort(sc.geniusActUsd)} ({sc.geniusActSharePct.toFixed(1)}%)</li>
            <li>MiCA: {fmtUsdShort(sc.micaUsd)} ({sc.micaSharePct.toFixed(1)}%)</li>
            <li>Yield-bearing: {fmtUsdShort(sc.yieldBearingUsd)} ({sc.yieldBearingSharePct.toFixed(1)}%)</li>
          </ul>
        </>
      )}
    </>
  );
}

function ScaleDumbbell({ list }: { list: TradFiScaleItem[] }) {
  const narrow = useNarrow();
  const [ref, w] = useChartSize<HTMLDivElement>();
  const splitValues = w < 360;
  const rowHeight = splitValues ? 60 : 46;
  const H = list.length * rowHeight + 26;
  const [focused, setFocused] = useState<ClassId | null>(null);
  const [selected, setSelected] = useState<ClassId | null>(null);
  const positive = list.flatMap((row) => [row.tokenizedUsd, row.tradfiUsd]).filter((v) => v > 0);
  const low = Math.min(9, positive.length ? Math.floor(Math.log10(Math.min(...positive))) : 9);
  const high = Math.max(10, positive.length ? Math.ceil(Math.log10(Math.max(...positive))) : 10);
  const left = w < 450 ? 102 : 142;
  const right = w - 26;
  const x = (value: number) => value > 0 ? left + (Math.log10(value) - low) / (high - low) * (right - left) : left - 8;
  return <div ref={ref} className="ck-plot" style={{ height: H }}>
    {w > 0 && <svg data-chart width={w} height={H} fontFamily={FONT} role="group" aria-label="Market size in USD by asset class on a log scale">
      {Array.from({ length: high - low + 1 }, (_, i) => {
        const value = 10 ** (i + low);
        return <g key={value}>
          <line x1={x(value)} x2={x(value)} y1={6} y2={H - 26} stroke={INK.grid} />
          {((right - left) / (high - low) >= 45 || i % 2 === 0) && <text x={x(value)} y={H - 8} textAnchor="middle" fill={INK.axis} fontSize={12}>{fmtUsdAxis(value)}</text>}
        </g>;
      })}
      {list.map((row, i) => {
        const y = 16 + i * rowHeight;
        const onchain = `Onchain ${exactUsd.format(row.tokenizedUsd)}`;
        const tradfi = `TradFi ${exactUsd.format(row.tradfiUsd)}`;
        const values = `${onchain} · ${tradfi}`;
        const toggle = () => setSelected((id) => id === row.id ? null : row.id);
        const pressed = selected === row.id;
        return <g key={row.id} className="obs-market-size-row" role="button" tabIndex={0} aria-pressed={pressed}
          aria-label={`${CLASS_NAME[row.id]}, ${values}`} onClick={toggle} onKeyDown={activateOnKey(toggle)}
          onFocus={() => setFocused(row.id)} onBlur={() => setFocused(null)}>
          <rect x={2} y={y - 14} width={w - 4} height={rowHeight - 2} fill="transparent" />
          <text x={6} y={y + 4} fill={INK.text} fontSize={12} fontWeight={pressed ? 700 : undefined}>{CLASS_NAME[row.id]}</text>
          <line x1={x(row.tokenizedUsd)} x2={x(row.tradfiUsd)} y1={y} y2={y} stroke={CLASS_COLOR[row.id]} strokeWidth={2} />
          <circle cx={x(row.tradfiUsd)} cy={y} r={5} fill={INK.bg} stroke={INK.ivory} strokeWidth={1.5} />
          <circle cx={x(row.tokenizedUsd)} cy={y} r={5} fill={CLASS_COLOR[row.id]} />
          {(narrow || focused === row.id || pressed) && <text x={6} y={y + 21} fontSize={12} fill={INK.axis}>
            {splitValues ? <>{onchain}<tspan x={6} dy={15}>{tradfi}</tspan></> : values}
          </text>}
        </g>;
      })}
    </svg>}
  </div>;
}

// --- Board 2 · 24/7 vs. NYSE -----------------------------------------------------------------------

export type ClockMode = 'price' | 'compare';
const HOUR = 3_600_000;
const NY_CLOCK = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/New_York', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });

export function clockTimeline(asset: OffHoursAsset) {
  const prices = new Map(asset.hourlyPoints.map((p) => [p.ts, p]));
  const candles = new Map(asset.hourlyVolume?.map((candle) => [candle.ts, candle]));
  const times = new Set([...prices.keys(), ...candles.keys()]);
  if (!times.size) return [];
  // Make session transitions selectable, even when they fall between hourly observations.
  const sessions = nyseSessionRanges(Math.min(...times), Math.max(...times));
  for (const [open, close] of sessions) {
    times.add(open);
    times.add(close);
  }
  return [...times].sort((a, b) => a - b).map((ts) => ({
    ts, sample: prices.get(ts), candle: candles.get(ts), nyseOpen: isNyseOpen(ts),
  }));
}

export function exportHourlyCsv(asset: OffHoursAsset) {
  downloadCsv('rwa-hourly-prices-and-volume', [
    ['symbol', 'ts_utc', 'price_usd', 'top_solana_pool_volume_usd', 'nyse_open', 'solana_pool_name', 'solana_pool_address'],
    ...clockTimeline(asset).filter(({ sample, candle }) => sample || candle).map(({ ts, sample, candle }) => [
      asset.symbol, new Date(ts).toISOString(), sample?.price, candle?.volumeUsd,
      Number((candle ?? sample)?.nyseOpen), asset.volumePool?.name, asset.volumePool?.address,
    ]),
  ]);
}

export function exportReturnsCsv(assets: OffHoursAsset[], hidden: ReadonlySet<string>) {
  const { ts, series } = clockReturns(assets, hidden);
  downloadCsv('rwa-hourly-indexed-returns', [
    ['ts_utc', ...series.map((s) => `${s.name}_indexed_100`)],
    ...ts.map((t, i) => [new Date(t).toISOString(), ...series.map((s) => s.values[i])]),
  ]);
}

function MiniClock({ ts }: { ts: number }) {
  const [h, m] = NY_CLOCK.format(ts).split(':').map(Number);
  return <svg className="chapter-mini-clock" width={34} height={34} viewBox="0 0 34 34" aria-hidden>
    <circle cx={17} cy={17} r={15.5} fill="none" stroke="currentColor" />
    <path d="M17 4v3m13 10h-3M17 30v-3M4 17h3" fill="none" stroke="currentColor" />
    <path d="M17 17V10" transform={`rotate(${(h + m / 60) * 30} 17 17)`} fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" />
    <path d="M17 17V6" transform={`rotate(${m * 6} 17 17)`} fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" />
    <circle cx={17} cy={17} r={1.5} fill="currentColor" />
  </svg>;
}

/** One full week in about twelve seconds. */
const PLAY_MS = 12_000;

/**
 * `hourIdx` is the hour being read (scrubbed or played); the world turns its clock, sky and skyline
 * with it. ▶ Play walks every hour in order; any manual scrub takes over from the player.
 */
export function ClockBoard({ data, tickerId, onTicker, hourIdx, onHourIdx, reducedMotion, mode, onMode, returns }: {
  data: RwaBiomeData;
  tickerId: string;
  onTicker: (id: string) => void;
  hourIdx: number | null;
  onHourIdx: (i: number | null) => void;
  reducedMotion: boolean;
  mode: ClockMode;
  onMode: (mode: ClockMode) => void;
  returns: ReturnType<typeof useSeriesToggle>;
}) {
  const assets = data.offHours;
  const a = assets.find((x) => x.coinId === tickerId) ?? assets[0];
  const [playing, setPlaying] = useState(false);
  const chartHeight = useNarrow() ? 250 : 254;
  const raf = useRef(0);
  const points = useMemo(() => a ? clockTimeline(a) : [], [a]);
  const n = points.length;
  useEffect(() => {
    if (!playing || n < 2) return;
    const from = hourIdx !== null && hourIdx < n - 1 ? hourIdx / (n - 1) : 0;
    const t0 = performance.now() - from * PLAY_MS;
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / PLAY_MS);
      onHourIdx(Math.round(p * (n - 1)));
      if (p < 1) raf.current = requestAnimationFrame(tick);
      else setPlaying(false);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
    // The player owns hourIdx while it runs; restarting it on every frame's hour would stall it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, n, onHourIdx]);
  useEffect(() => setPlaying(false), [tickerId, mode]);
  if (!a) return <p className="obs-muted">A week of hourly prices is unavailable.</p>;
  const share = a.offHoursVolumeSharePct;
  const ticker = `$${a.symbol.replace(/^\$/, '')}`;
  const scrub = (i: number | null) => {
    if (playing) {
      // A pointer leaving the chart mid-play does not stop the week; a real scrub does.
      if (i === null) return;
      setPlaying(false);
    }
    onHourIdx(i);
  };
  const point = points[hourIdx ?? 0];
  const duration = point && n > 1 ? Math.round((points[n - 1].ts - points[0].ts) / HOUR) : 0;
  const candles = a.hourlyVolume ?? [];
  const pool = a.volumePool;
  const baseline = commonClockBaseline(assets);
  return (
    <>
      <SheetLead>{mode === 'compare' ? 'Hourly returns across tokenized stocks' : `${ticker} trades after the NYSE closes`}</SheetLead>
      <section className="obs-hero obs-clock">
        <div className="obs-market-controls">
          <Seg label="Tokenized stock" value={a.coinId} onChange={onTicker} options={assets.map((x) => [x.coinId, `$${x.symbol}`] as const)} />
          <Seg label="Chart view" value={mode} onChange={onMode} options={[[ 'price', 'Price & volume' ], [ 'compare', 'Compare returns' ]]} />
        </div>
        {mode === 'compare' ? <>
          <p className="obs-note">{baseline == null ? 'A shared baseline is unavailable.' : `Indexed to 100 at ${hourStamp(baseline)} UTC`}</p>
          <Legend items={assets.map((x, k) => ({ id: x.coinId, name: `$${x.symbol}`, color: SERIES[k % SERIES.length] }))} hidden={returns.hidden} onToggle={returns.toggle} />
        </> : <>
          <div className="obs-clock-scope">
            <KpiStrip items={[
              { label: 'Off-hours pool volume', value: share == null ? '—' : `${share.toFixed(1)}%` },
              { label: 'Off-hours elapsed time', value: `${a.offHoursTimeSharePct.toFixed(1)}%` },
            ]} />
            <p className="obs-note">{n ? `Elapsed time window · ${hourStamp(points[0].ts)} – ${hourStamp(points[n - 1].ts)} UTC` : 'Hourly coverage unavailable'}</p>
          </div>
          <div className="obs-pool-provenance">
            <p className="obs-note">{pool
              ? <>Top Solana pool · <a className="obs-data-link" href={`https://www.geckoterminal.com/solana/pools/${pool.address}`} target="_blank" rel="noopener noreferrer">{pool.name ?? pool.address}</a>
                {pool.name && <span className="obs-pool-address"> · {pool.address}</span>}</>
              : 'Top Solana pool unavailable'}</p>
            {candles.length > 0 && <p className="obs-note">{candles.length}/168 completed hours · {candles.filter((p) => p.price !== undefined).length} matched to price · ${a.totalVolume7dUsd?.toLocaleString('en-US')} total</p>}
          </div>
        </>}
        <div className="obs-clock-actions">
          <SessionLegend />
          {mode === 'price' && point && n > 1 && <div className="chapter-play-row">
            <button
              type="button"
              className="chapter-play"
              aria-pressed={playing}
              onClick={() => {
                if (playing) setPlaying(false);
                else {
                  if (hourIdx === null || hourIdx >= n - 1) onHourIdx(0);
                  setPlaying(true);
                }
              }}
            >
              <svg viewBox="0 0 12 12" width="12" height="12" aria-hidden>
                {playing ? <path d="M2.5 1.5h2.5v9H2.5zM7 1.5h2.5v9H7z" fill="currentColor" /> : <path d="M2.5 1.2 10.5 6l-8 4.8z" fill="currentColor" />}
              </svg>
              {playing ? 'Pause' : `Play ${duration}h`}
            </button>
            <div className="chapter-play-time">
              <MiniClock ts={point.ts} />
              <span className="obs-note chapter-play-now" aria-live={playing || reducedMotion ? 'off' : 'polite'}>
                {`${hourStamp(point.ts, 'UTC', false)} UTC · ${point.nyseOpen ? 'NYSE open' : 'Off-hours'}`}
              </span>
            </div>
          </div>}
        </div>
        <SessionChart a={a} assets={assets} mode={mode} hidden={returns.hidden} scrub={mode === 'price' ? [hourIdx, scrub] : undefined} height={chartHeight} chartId="origins-rwa-24-7-nyse" inlineReadout />
      </section>
    </>
  );
}

function hourStamp(ts: number, timeZone = 'UTC', includeYear = true) {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone, day: 'numeric', month: 'short', ...(includeYear ? { year: 'numeric' } : {}), hour: '2-digit', minute: '2-digit',
  }).format(ts);
}

function SessionLegend() {
  return <div className="ck-legend is-static">
    <span><i className="ck-key is-open" />NYSE open</span>
    <span><i className="ck-key is-closed" />Off-hours</span>
  </div>;
}

function commonClockBaseline(assets: OffHoursAsset[]) {
  const [first, ...rest] = assets.map((asset) => new Set(asset.hourlyPoints.filter((p) => p.price > 0).map((p) => p.ts)));
  return first && [...first].find((ts) => rest.every((set) => set.has(ts)));
}

export function ClockDetails({ data, tickerId }: { data: RwaBiomeData; tickerId: string }) {
  const assets = data.offHours;
  const a = assets.find((x) => x.coinId === tickerId) ?? assets[0];
  if (!a) return null;
  const spread = data.spotSpread;
  return (
    <>
      <p>Price shading and timestamp readouts follow the NYSE core session. Volume bars and their hourly CSV rows classify each pool candle at the UTC hour’s midpoint. Prices use CoinGecko’s cross-venue aggregate.</p>
      <p>${a.symbol} moved {fmtRate(a.offHoursAvgAbsMovePct)} per hour on average when closed and {fmtRate(a.nyseOpenAvgAbsMovePct)} when open.</p>
      {spread && <p>${spread.symbol.replace(/^\$/, '')} spread: {fmtDelta(spread.spreadPct, 2).text} between Solana ({fmtPrice(spread.onchainPriceUsd)}) and the CoinGecko reference ({fmtPrice(spread.referencePriceUsd)}).</p>}
    </>
  );
}

function clockReturns(assets: OffHoursAsset[], hidden?: ReadonlySet<string>) {
  const baseline = commonClockBaseline(assets);
  const ts = baseline == null ? [] : [...new Set(assets.flatMap((asset) => asset.hourlyPoints.map((p) => p.ts)))].filter((t) => t >= baseline).sort((a, b) => a - b);
  const series: Series[] = assets.map((asset, k) => {
    const prices = new Map(asset.hourlyPoints.map((p) => [p.ts, p.price]));
    const initial = baseline == null ? undefined : prices.get(baseline);
    return { id: asset.coinId, name: `$${asset.symbol}`, color: SERIES[k % SERIES.length], values: ts.map((t) => {
      const price = prices.get(t);
      return initial && price != null ? price / initial * 100 : null;
    }) };
  }).filter((s) => !hidden?.has(s.id));
  return { ts, series };
}

/**
 * Hourly prices over NYSE session bands, with pool volume on the same time axis.
 * `scrub` makes the crosshair controlled, so
 * the chapter's player and the world share one hour.
 */
export function SessionChart({
  a,
  assets = [a],
  mode = 'price',
  hidden,
  scrub,
  chartId,
  height,
  volume = true,
  inlineReadout,
}: {
  a: OffHoursAsset;
  assets?: OffHoursAsset[];
  mode?: ClockMode;
  hidden?: ReadonlySet<string>;
  scrub?: [number | null, (i: number | null) => void];
  chartId?: string;
  height?: number;
  volume?: boolean;
  inlineReadout?: boolean;
}) {
  const points = useMemo(() => clockTimeline(a), [a]);
  const priceTs = points.map((p) => p.ts);
  const { ts, series } = mode === 'compare' ? clockReturns(assets, hidden) : {
    ts: priceTs,
    series: [{ id: a.coinId, name: `$${a.symbol}`, color: INK.ivory, values: points.map((p) => p.sample?.price ?? null) }],
  };
  const start = ts[0];
  const end = ts.at(-1);
  const sessions = useMemo(() => start === undefined || end === undefined ? [] : nyseSessionRanges(start, end), [start, end]);
  const hasVol = mode === 'price' && volume && !!a.hourlyVolume?.length;
  const priceFmt = (v: number) => `$${v.toFixed(v < 100 ? 2 : 0)}`;
  const p0 = a.hourlyPoints[0]?.price ?? 0;
  return (
    <>
    {mode === 'price' && <p className="obs-plot-label">Token price (USD) <span>UTC</span></p>}
    <TimeChart
      ts={ts}
      series={series}
      connectNulls={mode === 'price'}
      yFmt={mode === 'price' ? priceFmt : (v) => String(v)}
      reference={mode === 'compare' ? 100 : undefined}
      endLabels={mode === 'compare' ? (s) => s.name : undefined}
      vFmt={mode === 'price' ? fmtPrice : (v) => v.toFixed(2)}
      height={height}
      minHeight={height ? undefined : 200}
      label={`${mode === 'compare' ? 'Five tokenized stocks' : `$${a.symbol}`} hourly over 7 days, against NYSE open and closed hours`}

      title={(i) => `${hourStamp(ts[i])} UTC`}
      extra={(i) => [
        { name: 'Session', value: isNyseOpen(ts[i]) ? 'NYSE open' : 'Off-hours' },
        ...(mode === 'price' && p0 > 0 && points[i].sample ? [{ name: 'Δ since week start', value: fmtDelta(((points[i].sample!.price - p0) / p0) * 100, 2).text }] : []),
      ]}
      scrub={scrub}
      chartId={chartId}
      inlineReadout={inlineReadout}
      sub={hasVol ? { label: 'Top Solana pool volume (USD/hour)', height: 66, values: points.map((p) => p.candle?.volumeUsd ?? null), color: (i) => (points[i].candle?.nyseOpen ? '#d28e05' : '#338ced'), fmt: fmtUsdShort } : undefined}
      under={({ Xt, l, r, top, bottom }) => (
        <g>
          <rect x={l} y={top} width={r - l} height={bottom - top} fill="#338ced" opacity={0.035} />
          {sessions.map(([open, close]) => (
            <g key={open}>
              <rect x={Xt(open)} y={top} width={Xt(close) - Xt(open)} height={bottom - top} fill="#ffc861" opacity={mode === 'compare' ? 0.12 : 0.24} />
              <rect x={Xt(open)} y={top} width={Xt(close) - Xt(open)} height={3} fill="#ffd27a" opacity={0.8} />
            </g>
          ))}
        </g>
      )}
    />
    </>
  );
}

/** The embed's compact Day/Night chart (/embed/rwa): the same session chart, price only. */
export function DayNightChart({ a, compact = false }: { a: OffHoursAsset; compact?: boolean; fill?: boolean }) {
  return <SessionChart a={a} height={compact ? 190 : 240} volume={!compact} />;
}

// --- Board 3 · Solana RWAs -------------------------------------------------------------------------

const BUCKET_NAME: Record<SolanaRwaBucket, string> = { stocks: 'Stock', treasuries: 'Treasury', gold: 'Gold', 'credit-funds': 'Credit' };
type Filter = 'all' | SolanaRwaBucket;
type CatKey = 'symbol' | 'bucket' | 'marketCapUsd';
interface Sort<K extends string> {
  key: K;
  dir: 1 | -1;
}

/** A sortable header: `aria-sort`, an arrow, ≥ 44 px on phones. */
function SortTh<K extends string>({ k, label, sort, onSort, num = false, className }: { k: K; label: ReactNode; sort: Sort<K>; onSort: (s: Sort<K>) => void; num?: boolean; className?: string }) {
  const on = sort.key === k;
  return (
    <th scope="col" aria-sort={on ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'} className={`${num ? 'num' : ''}${className ? ` ${className}` : ''}`}>
      <button type="button" onClick={() => onSort({ key: k, dir: on ? (sort.dir === 1 ? -1 : 1) : num ? -1 : 1 })}>
        {label}
        <span aria-hidden className="obs-sort">
          {on ? (sort.dir === 1 ? '↑' : '↓') : '↕'}
        </span>
      </button>
    </th>
  );
}

function sortRows<T, K extends string>(rows: T[], sort: Sort<K>, get: (r: T, k: K) => string | number | null): T[] {
  return [...rows].sort((a, b) => {
    const x = get(a, sort.key);
    const y = get(b, sort.key);
    if (x === null) return y === null ? 0 : 1;
    if (y === null) return -1;
    return (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * sort.dir;
  });
}

const catalogNumber = (n: number) => n.toLocaleString('en-US');
type CatalogPage = {
  totalCatalogCount: number;
  solanaScopedCount: number;
  solanaMarketCapTotalUsd: number;
  filteredCount: number;
  items: SolanaRwaCatalogItem[];
  offset: number;
};

export function useCatalogQuery(enabled: boolean) {
  const pageSize = useNarrow() ? 6 : 12;
  const [filter, setFilter] = useState<Filter>(() => {
    const value = labParam('bucket');
    return value === 'treasuries' || value === 'stocks' || value === 'credit-funds' || value === 'gold' ? value : 'all';
  });
  const [q, setQ] = useState(() => labParam('q') ?? '');
  const [sort, setSort] = useState<Sort<CatKey>>(() => {
    const key = labParam('sort');
    return { key: key === 'symbol' || key === 'bucket' ? key : 'marketCapUsd', dir: labParam('dir') === 'asc' ? 1 : -1 };
  });
  const [offset, setOffset] = useState(() => {
    const value = Number(labParam('offset'));
    return Number.isSafeInteger(value) && value > 0 ? value : 0;
  });
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ key: string; page?: CatalogPage; error?: true } | null>(null);
  const search = new URLSearchParams({ q: q.trim(), bucket: filter, sort: sort.key, dir: sort.dir === 1 ? 'asc' : 'desc' });
  const csvHref = `/api/rwa/catalog.csv?${search}`;
  search.set('limit', String(pageSize));
  search.set('offset', String(offset));
  const url = `/api/rwa/catalog?${search}`;
  const key = `${url}#${attempt}`;
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const result = await fetch(url, { signal: controller.signal });
        if (!result.ok) throw new Error('Catalog unavailable');
        const page: CatalogPage = await result.json();
        if (!controller.signal.aborted) {
          if (!page.items.length && page.filteredCount && page.offset > 0) {
            setOffset(Math.floor((page.filteredCount - 1) / pageSize) * pageSize);
          } else {
            setResponse({ key, page });
          }
        }
      } catch {
        if (!controller.signal.aborted) setResponse({ key, error: true });
      }
    }, 150);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [enabled, key, pageSize, url]);
  const current = response?.key === key ? response : null;
  return {
    page: current?.page, totals: response?.page, error: current?.error, csvHref, pageSize, filter, q, sort, offset, setOffset,
    setFilter: (filter: Filter) => { setFilter(filter); setOffset(0); },
    setQ: (q: string) => { setQ(q); setOffset(0); },
    setSort: (sort: Sort<CatKey>) => { setSort(sort); setOffset(0); },
    retry: () => setAttempt((n) => n + 1),
  };
}

/** The full catalog, a page at a time; a row opens its volume, price, mint, holders and GeckoTerminal link. */
export function SolanaBoard({ data, query }: { data: RwaBiomeData; query: ReturnType<typeof useCatalogQuery> }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const holders = useMemo(() => new Map(data.solanaAssets.map((a) => [a.mint, a])), [data.solanaAssets]);
  const { page, totals, error, pageSize, offset, q, filter, sort, setQ, setFilter, setSort, setOffset } = query;
  const total = totals?.totalCatalogCount ?? data.solanaCatalog?.totalCount;
  const value = totals?.solanaMarketCapTotalUsd ?? data.solanaCatalog?.solanaMarketCapTotalUsd;
  const scoped = totals?.solanaScopedCount ?? data.solanaCatalog?.solanaScopedCount;
  const count = page?.filteredCount ?? 0;
  return (
    <>
      <SheetLead>Real-world assets on Solana</SheetLead>
      <section className="obs-hero obs-board3">
        <h3>Solana RWA catalog</h3>
        <KpiStrip items={[
          { label: 'Indexed assets', value: total == null ? '—' : catalogNumber(total) },
          { label: 'With chain-level values', value: scoped == null ? '—' : catalogNumber(scoped) },
          { label: 'Measured value', value: value == null ? '—' : fmtUsdShort(value, 2) },
        ]} />
        <div className="obs-table-controls">
          <input className="obs-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={total ? `Search ${catalogNumber(total)} assets…` : 'Search assets…'} aria-label="Search Solana RWA tokens" />
          <Seg label="Filter by type" value={filter} onChange={setFilter} options={[[ 'all', 'All' ], [ 'treasuries', 'Treasuries' ], [ 'stocks', 'Stocks' ], [ 'credit-funds', 'Credit' ], [ 'gold', 'Gold' ]]} />
        </div>
        <div className="obs-catalog-page">
          <span className="obs-note" role="status">{error ? 'Catalog unavailable.' : !page ? 'Loading assets…' : count ? `Showing ${catalogNumber(offset + 1)}–${catalogNumber(offset + page.items.length)} of ${catalogNumber(count)} ${q.trim() ? 'matches' : 'assets'}` : 'No matching assets'}</span>
          {error ? <button className="obs-tool" type="button" onClick={query.retry}>Retry</button> : <div className="obs-board-export" aria-label="Catalog pagination">
            <button className="obs-tool" type="button" disabled={!page || offset === 0} onClick={() => setOffset(Math.max(0, offset - pageSize))}>Prev page</button>
            <button className="obs-tool" type="button" disabled={!page || offset + pageSize >= count} onClick={() => setOffset(offset + pageSize)}>Next page</button>
          </div>}
        </div>
        <p className="obs-note">— Global/unreported Solana mint supply</p>
        <div className="obs-scroll obs-fit" tabIndex={0} aria-label="Solana RWA tokens">
          <table className="obs-table" data-export-table>
            <thead><tr>
              <SortTh k="symbol" label="Token" sort={sort} onSort={setSort} />
              <SortTh k="bucket" label="Type" sort={sort} onSort={setSort} />
              <SortTh k="marketCapUsd" label="Solana market cap (USD)" sort={sort} onSort={setSort} num />
            </tr></thead>
            <tbody>
              {page?.items.map((r) => {
                const open = expanded === r.mint;
                return <Fragment key={r.mint}>
                  <tr className={open ? 'is-on' : undefined}>
                    <th scope="row"><button type="button" className="obs-token obs-row-detail" aria-expanded={open} onClick={() => setExpanded(open ? null : r.mint)}>
                      <b>{r.symbol}</b><span data-export-subtitle>{r.name}</span>
                    </button></th>
                    <td className="obs-dim">{BUCKET_NAME[r.bucket]}</td>
                    <td className="num">{r.marketCapScope === 'solana' && r.marketCapUsd > 0 ? fmtUsdShort(r.marketCapUsd) : '—'}</td>
                  </tr>
                  {open && <tr><td colSpan={3}><div className="obs-detail-fields">
                    <span>24h Vol {fmtVolume(r.volume24hUsd || null)}</span>
                    <span>Price {fmtPrice(r.priceUsd || null)}</span>
                    {holders.get(r.mint)?.holdersCount != null && <span>Holders {holders.get(r.mint)!.holdersCount!.toLocaleString('en-US')}</span>}
                    <strong>{r.name}</strong>
                    <span>Mint <code>{r.mint}</code></span>
                    <a className="obs-tool" href={r.geckoTerminalUrl} target="_blank" rel="noopener noreferrer">GeckoTerminal <ExternalLinkIcon /></a>
                  </div></td></tr>}
                </Fragment>;
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

export function SolanaDetails({ data }: { data: RwaBiomeData }) {
  const catalog = data.solanaCatalog;
  const protocols = [...(data.solanaProtocols ?? [])].sort((a, b) => b.solanaTvlUsd - a.solanaTvlUsd);
  return (
    <>
      {catalog?.note && <p>{catalog.note}</p>}
      {protocols.length > 0 && (
        <>
          <h3>Solana protocol TVL</h3>
          <ul className="obs-detail-list">
            {protocols.map((p) => <li key={p.slug}>{p.name} · {fmtUsdShort(p.solanaTvlUsd)}</li>)}
          </ul>
        </>
      )}
    </>
  );
}

// --- Board 4 · Top Products ------------------------------------------------------------------------

type ProdKey = 'symbol' | 'bucket' | 'priceUsd' | 'marketCapUsd' | 'volume24hUsd' | 'change24hPct' | 'turnover';
const turnoverOf = (p: RwaProductLeader) => (p.marketCapUsd > 0 && p.volume24hUsd > 0 ? (p.volume24hUsd / p.marketCapUsd) * 100 : null);

/** Pairs of wrappers on one underlying stock (NVDAB vs NVDAx), largest first. */
function wrapperPairs(products: RwaProductLeader[]): Array<[RwaProductLeader, RwaProductLeader]> {
  const stocks = products.filter((p) => p.bucket === 'stocks');
  const byBase = new Map<string, RwaProductLeader[]>();
  for (const p of stocks) {
    const base = p.symbol.replace(/(x|B)$/, '');
    if (base === p.symbol) continue;
    byBase.set(base, [...(byBase.get(base) ?? []), p]);
  }
  return [...byBase.values()]
    .filter((g) => g.length >= 2)
    .map((g) => [...g].sort((a, b) => b.marketCapUsd - a.marketCapUsd).slice(0, 2) as [RwaProductLeader, RwaProductLeader])
    .sort((a, b) => b[0].marketCapUsd - a[0].marketCapUsd);
}

/** Band 1's Deep dive: every top product, sortable, with its CSV and the same-stock wrapper pairs. */
export function ProductsLeaders({ data }: { data: RwaBiomeData }) {
  const products = data.topProducts ?? [];
  const [sort, setSort] = useState<Sort<ProdKey>>({ key: 'marketCapUsd', dir: -1 });
  if (!products.length) return null;
  const pairs = wrapperPairs(products);
  const exportProducts = () => downloadCsv('rwa-top-products', [
    ['symbol', 'name', 'type', 'price_usd', 'market_cap_usd', 'volume_24h_usd', 'change_24h_pct', 'turnover_24h_pct'],
    ...products.map((p) => [p.symbol, p.name, p.bucket, p.priceUsd, p.marketCapUsd, p.volume24hUsd, p.change24hPct, turnoverOf(p)]),
  ]);
  const treasury = data.tradfiScale.find((s) => s.id === 'treasuries')?.tokenizedUsd;
  const stocks = data.tradfiScale.find((s) => s.id === 'equities')?.tokenizedUsd;
  return (
    <>
      <h3>Top {products.length} RWA products</h3>
        {treasury && stocks && <p className="obs-note">Tokenized Treasuries are {(treasury / stocks).toFixed(1)}× the size of tokenized stocks.</p>}
        <ProductTable rows={products} sort={sort} onSort={setSort} />
        <div className="obs-actions">
          <button className="obs-tool" type="button" onClick={exportProducts}>Products CSV</button>
        </div>
        {pairs.length > 0 && (
          <>
            <h3>Wrappers for the same stock</h3>
            <ul className="obs-detail-list">
              {pairs.map(([a, b]) => (
                <li key={a.id}>{a.symbol} {fmtUsdShort(a.marketCapUsd)} vs. {b.symbol} {fmtUsdShort(b.marketCapUsd)} ({(a.marketCapUsd / b.marketCapUsd).toFixed(1)}×)</li>
              ))}
            </ul>
          </>
        )}
    </>
  );
}

function ProductTable({ rows, sort, onSort }: { rows: RwaProductLeader[]; sort: Sort<ProdKey>; onSort: (s: Sort<ProdKey>) => void }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const shown = sortRows(rows, sort, (p: RwaProductLeader, k: ProdKey) => (k === 'turnover' ? turnoverOf(p) : k === 'symbol' ? p.symbol.toLowerCase() : k === 'volume24hUsd' ? p.volume24hUsd || null : (p[k] ?? null)));
  return (
    <>
      <div className="obs-catalog-page">
        <span className="obs-note" role="status">{shown.length} products</span>
        <button
          type="button"
          className="obs-tool"
          aria-pressed={sort.key === 'change24hPct'}
          aria-label={sort.key === 'change24hPct' ? `24h percent change, ${sort.dir === 1 ? 'ascending' : 'descending'}` : 'Sort by 24h percent change'}
          onClick={() => onSort({ key: 'change24hPct', dir: sort.key === 'change24hPct' && sort.dir === -1 ? 1 : -1 })}
        >
          24h % {sort.key === 'change24hPct' ? (sort.dir === 1 ? '↑' : '↓') : '↕'}
        </button>
      </div>
      <div className="obs-scroll obs-fit obs-product-scroll" tabIndex={0} aria-label="Top tokenized products">
        <table className="obs-table">
          <thead>
            <tr>
              <SortTh k="symbol" label="Product" sort={sort} onSort={onSort} />
              <SortTh k="marketCapUsd" label="Value" sort={sort} onSort={onSort} num />
              <SortTh k="volume24hUsd" label="24h Vol" sort={sort} onSort={onSort} num />
              <SortTh k="turnover" label="Turnover" sort={sort} onSort={onSort} num />
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => {
              const t = turnoverOf(p);
              const open = expanded === p.id;
              return (
                <Fragment key={p.id}>
                  <tr>
                  <th scope="row">
                    <button type="button" className="obs-token obs-row-detail" aria-expanded={open} onClick={() => setExpanded(open ? null : p.id)}>
                      <b>{p.symbol}</b>
                    </button>
                  </th>
                  <td className="num">{fmtUsdShort(p.marketCapUsd)}</td>
                  <td className="num">{fmtVolume(p.volume24hUsd)}</td>
                  <td className="num">{t === null ? '—' : `${t < 1 ? t.toFixed(2) : t.toFixed(1)}%`}</td>
                </tr>
                {open && <tr><td colSpan={4}><div className="obs-detail-fields">
                  <strong>{p.name}</strong>
                  <span>{p.bucket === 'treasuries' ? 'Treasury' : 'Stock'}</span>
                  <span>Price {fmtPrice(p.priceUsd)}</span>
                  <span>24h change <DeltaText d={fmtDelta(p.change24hPct)} /></span>
                </div></td></tr>}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </>
  );
}

// --- Board 5 · Tokenized Gold ----------------------------------------------------------------------

/** The gold series the whole Biome reads: 365 days when served, else the 90-day tail. */
export const goldSeries = (data: RwaBiomeData): GoldHistoryPoint[] => (data.goldHistory365d?.length ? data.goldHistory365d : data.goldHistory90d);

/**
 * Where the series becomes complete: CoinGecko's early tokenized-gold days drop constituents and swing
 * between ~$0 and the full market cap. The chart starts after the last day-over-day jump of 2× or more.
 */
function completeFrom(h: GoldHistoryPoint[]): number {
  let start = 0;
  for (let i = 1; i < h.length; i++) {
    const a = h[i - 1].marketCapUsd;
    const b = h[i].marketCapUsd;
    if (a <= 0 || b <= 0 || b / a >= 2 || a / b >= 2) start = i;
  }
  return start < h.length - 2 ? start : 0;
}

const pctChange = (a: number | undefined, b: number | undefined) => (a && b ? (b / a - 1) * 100 : null);

/** The complete days the chart, the world's gold mountain and the chapter's PNG all read. */
export const goldComplete = (data: RwaBiomeData): GoldHistoryPoint[] => {
  const served = goldSeries(data);
  return served.slice(completeFrom(served));
};

export function exportGoldCsv(data: RwaBiomeData) {
  const days = goldSeries(data);
  const cut = completeFrom(days);
  downloadCsv('origins-tokenized-gold', [
    ['date_utc', 'market_cap_usd', 'price_usd_per_oz', 'implied_supply_oz', 'coverage'],
    ...days.map((p, i) => [p.date, p.marketCapUsd, p.priceUsd, p.impliedSupplyOz, i < cut ? 'excluded_incomplete' : 'complete']),
  ]);
}

/** `scrub` is the day being read; the world's gold seam fills to that day's market cap. */
export type GoldView = 'cap' | 'supply';
export const goldViewTitle = (view: GoldView) => view === 'cap' ? 'Market cap (USD)' : 'Price vs. implied supply (Indexed = 100)';

export function GoldBoard({ data, scrub, view, onView }: { data: RwaBiomeData; scrub: [number | null, (i: number | null) => void]; view: GoldView; onView: (view: GoldView) => void }) {
  const h = goldComplete(data);
  if (h.length < 2) return <p className="obs-muted">Tokenized gold history is unavailable.</p>;
  const first = h[0];
  const last = h[h.length - 1];
  const ts = h.map((p) => dayTs(p.date));
  const cap = fmtDelta(pctChange(first.marketCapUsd, last.marketCapUsd), 0);
  const supply = fmtDelta(pctChange(first.impliedSupplyOz, last.impliedSupplyOz), 0);
  const hasComparison = !!(first.impliedSupplyOz && last.impliedSupplyOz && first.priceUsd && last.priceUsd);
  const indexed = hasComparison && view === 'supply';
  const series: Series[] = indexed
    ? [
        { id: 'price', name: 'Tokenized-gold price', color: CLASS_COLOR.treasuries, values: h.map((p) => p.priceUsd ? (p.priceUsd / first.priceUsd!) * 100 : null) },
        { id: 'supply', name: 'Implied supply', color: CLASS_COLOR.stablecoins, values: h.map((p) => p.impliedSupplyOz ? (p.impliedSupplyOz / first.impliedSupplyOz!) * 100 : null) },
      ]
    : [{ id: 'cap', name: 'Market cap', color: CLASS_COLOR.gold, values: h.map((p) => p.marketCapUsd) }];
  return (
    <>
      <SheetLead>Tokenized Gold <span className="band-lead-soft">({h.length} complete days)</span></SheetLead>
      <p className="band-sub">Reached {fmtUsdShort(last.marketCapUsd)}. {hasComparison ? `Implied supply ${supply.tone === 'up' ? 'grew' : 'changed'} ${supply.text}; market cap ${cap.text}.` : `Market cap changed ${cap.text}.`}</p>
      <section className="obs-hero">
        <h3>{goldViewTitle(indexed ? 'supply' : 'cap')}</h3>
        <p className="obs-note">{first.date} – {last.date} UTC · {h.length} daily closes</p>
        {goldSeries(data)[0]?.date !== first.date && <p className="obs-note">Coverage cutoff {first.date} UTC. Earlier observations are flagged in the CSV.</p>}
        <ChartHead controls={hasComparison ? (
          <>
            <Seg label="Gold measure" value={view} onChange={onView} options={[[ 'cap', goldViewTitle('cap') ], [ 'supply', goldViewTitle('supply') ]]} />
            {indexed && <span className="ck-legend is-static">{series.map((s) => <span key={s.id}><i style={{ background: s.color }} />{s.name}</span>)}</span>}
          </>
        ) : undefined} />
        <TimeChart
          key={view}
          ts={ts}
          series={series}
          yFmt={indexed ? (v) => v.toFixed(0) : fmtUsdAxis}
          vFmt={indexed ? (v) => v.toFixed(1) : (v) => fmtUsdShort(v, 2)}
          label={indexed ? 'Gold price and implied supply indexed to 100' : 'Tokenized gold market cap'}
          reference={indexed ? 100 : undefined}
          endLabels={(s, value) => indexed ? (s.id === 'price' ? 'Price' : 'Supply') : fmtUsdShort(value, 2)}
          chartId="origins-tokenized-gold"
          scrub={scrub}
          height={280}
          inlineReadout
          title={(i) => fmtDay(ts[i])}
          extra={(i) => indexed ? [] : [{ name: 'Gold price / oz', value: fmtPrice(h[i].priceUsd) }]}
        />
        {indexed && <p className="obs-note">Tokenized-gold price is USD per troy ounce. Implied troy ounces = market cap ÷ price per oz.</p>}
      </section>
    </>
  );
}

export function GoldDetails({ data }: { data: RwaBiomeData }) {
  const served = goldSeries(data);
  const cut = completeFrom(served);
  const all = served.slice(cut);
  const last = all.at(-1);
  if (!last) return null;
  return (
    <>
      <p>CoinGecko reports daily closes. The comparison indexes both series to 100 on {fmtDateStr(all[0].date)}.{cut > 0 && ' Earlier days have incomplete market cap data.'}</p>
      <h3>Gold by window</h3>
      <table className="obs-table">
        <thead><tr><th scope="col">Window</th><th scope="col">Market Cap</th><th scope="col">Supply</th><th scope="col">Price</th></tr></thead>
        <tbody>
          {([90, 365] as const).map((days) => {
            const window = all.slice(-days);
            const first = window[0];
            if (window.length < 2 || (days === 365 && window.length <= 90)) return null;
            return (
              <tr key={days}>
                <th scope="row">{window.length}D</th>
                <td>{fmtDelta(pctChange(first.marketCapUsd, last.marketCapUsd)).text}</td>
                <td>{fmtDelta(pctChange(first.impliedSupplyOz, last.impliedSupplyOz)).text}</td>
                <td>{fmtDelta(pctChange(first.priceUsd, last.priceUsd)).text}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
