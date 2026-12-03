// The four RWAs vs. Wall Street chapters (/api/rwa), read beside the live world (FirstCitiesWorld).
// Each board: one finding computed from live numbers, at most two flat figures and one hero visual,
// and every control that moves the chart also moves its landmark in the sticky world.
//   1 · The RWA Stack: onchain value against the TradFi market it copies (log dumbbell), or turnover,
//       with the Top Products Leaders table folded out underneath.
//   2 · 24/7 vs. NYSE: hourly price over NYSE session bands with a shared-x hourly volume panel, and
//       ▶ Play 168h, which scrubs the whole week in about twelve seconds.
//   3 · Solana RWAs: the sortable, searchable, paginated catalog with Solana-scoped value.
//   4 · Tokenized Gold: the complete-day market cap, and how much of it is new supply vs. gold's price.

import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { GoldHistoryPoint, OffHoursAsset, RwaBiomeData, RwaProductLeader, SolanaRwaBucket, SolanaRwaCatalogItem, TradFiScaleItem } from '../../../shared/types.ts';
import { ExternalLinkIcon } from '../ui/icons.tsx';
import { createRng } from '../world/atmosphere.ts';
import { fmtCompactUsd, fmtDateStr } from '../world/terrain.ts';
import { CLASS_COLOR, ChartHead, ChartTip, FONT, INK, Legend, SERIES, Seg, downloadCsv, niceTicks, useChartSize, useNarrow, useSeriesToggle, type TipRow } from './chartKit.tsx';
import { dayTs, fmtDay, fmtDelta, fmtPrice, fmtRate, fmtRunway, fmtShare, fmtUsdAxis, fmtUsdShort, fmtVolume } from './labData.ts';
import { TimeChart, type Series } from './TimeChart.tsx';
import { DeltaText, KpiStrip, SheetLead, activateOnKey } from './worldKit.tsx';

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

/** A custom chart's measured box: fills its flex parent on desktop, a fixed height on phones. */
function useBox(fixed?: number) {
  const [ref, w, h] = useChartSize<HTMLDivElement>();
  return { ref, w, H: fixed ?? Math.max(180, h), cls: `ck-plot${fixed ? '' : ' is-fill'}`, style: fixed ? { height: fixed } : undefined };
}

// --- Board 1 · The RWA Stack ----------------------------------------------------------------------

export type StackView = 'scale' | 'turnover';
type ClassId = TradFiScaleItem['id'];

/**
 * `view` re-heights the world's glass towers; `hot` (hover/focus on a row) lights a tower and `selected`
 * (a tower clicked in the world, or a row clicked here) highlights its row.
 */
export function StackBoard({ data, view, onView, selected, onSelect, hot, onHot }: {
  data: RwaBiomeData;
  view: StackView;
  onView: (v: StackView) => void;
  selected: ClassId;
  onSelect: (id: ClassId) => void;
  hot: ClassId | null;
  onHot: (id: ClassId | null) => void;
}) {
  const list = stackClasses(data.tradfiScale);
  if (!list.length) return <p className="obs-muted">The TradFi benchmarks are unavailable.</p>;
  const exStable = list.filter((s) => s.id !== 'stablecoins').reduce((t, s) => t + s.tokenizedUsd, 0);
  const equities = list.find((s) => s.id === 'equities');
  const share = Math.max(...list.map((s) => s.sharePct));
  const hasTurnover = list.some((s) => s.dailyTurnoverPct !== undefined);
  const mode = hasTurnover ? view : 'scale';
  return (
    <>
      <SheetLead>Tokenized assets make up at most {fmtShare(share)} of their benchmark markets.</SheetLead>
      <KpiStrip items={[
        { label: 'Excluding Stablecoins', value: fmtCompactUsd(exStable) },
        ...(equities ? [{ label: 'Equities Gap', value: fmtRunway(equities.headroomMultiple) }] : []),
      ]} />
      <section className="obs-hero">
        <ChartHead controls={
          <>
            {hasTurnover && <Seg label="Measure" value={mode} onChange={onView} options={[['scale', 'Scale'], ['turnover', 'Turnover']]} />}
            {mode === 'scale' && <span className="ck-legend is-static obs-dumbbell-key"><span>● Onchain</span><span>○ TradFi</span></span>}
          </>
        } />
        {mode === 'scale'
          ? <ScaleDumbbell list={list} selected={selected} onSelect={onSelect} hot={hot} onHot={onHot} />
          : <TurnoverBars list={list} selected={selected} onSelect={onSelect} hot={hot} onHot={onHot} />}
      </section>
    </>
  );
}

export function StackDetails({ data }: { data: RwaBiomeData }) {
  const sc = data.stablecoinCompliance;
  return (
    <>
      <p>The scale chart runs from $1B to $100T. Each gridline is 10× the last. Filled dots show onchain value and hollow dots show the TradFi benchmark.</p>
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

const DECADES = [9, 10, 11, 12, 13, 14];
const decadeLabel = (e: number) => ['$1B', '$10B', '$100B', '$1T', '$10T', '$100T'][e - 9];

/** One row per class: a filled dot at onchain value, a hollow ring at the TradFi market, joined by 2 px. */
interface RowLink {
  selected: ClassId;
  onSelect: (id: ClassId) => void;
  hot: ClassId | null;
  onHot: (id: ClassId | null) => void;
}

function ScaleDumbbell({ list, selected, onSelect, hot, onHot: setHot }: { list: TradFiScaleItem[] } & RowLink) {
  const narrow = useNarrow();
  const rows = [...list].sort((a, b) => b.tokenizedUsd - a.tokenizedUsd);
  const box = useBox(narrow ? 300 : 320);
  const { w, H } = box;
  // A chapter column is ~530 px: tighter label and figure columns there, the full ones when wider.
  const roomy = w >= 640;
  const labW = narrow ? 92 : roomy ? 170 : 126;
  const figW = narrow ? 0 : roomy ? 150 : 64;
  const x0 = labW + 14;
  const x1 = w - figW - 18;
  const top = 26;
  const bot = H - 24;
  const rowH = (bot - top) / rows.length;
  const LX = (usd: number) => x0 + ((Math.log10(Math.max(usd, 1e9)) - 9) / 5) * (x1 - x0);
  // The tooltip follows the pointer; the row highlight (and the phone readout) also shows the selection.
  const active = rows.find((s) => s.id === (hot ?? (narrow ? selected : null)));
  const lit = hot ?? selected;
  const tip = (s: TradFiScaleItem): TipRow[] => [
    { color: CLASS_COLOR[s.id], name: 'Onchain value', value: fmtCompactUsd(s.tokenizedUsd) },
    { color: INK.ivory, name: s.tradfiLabel, value: fmtCompactUsd(s.tradfiUsd) },
    { name: 'Share onchain', value: fmtShare(s.sharePct) },
    { name: 'TradFi market', value: `${fmtRunway(s.headroomMultiple)} the onchain size` },
    { name: 'Source', value: s.sourceCitation },
  ];
  // The card pins to the top corner away from the active row's dots, so it never covers them.
  const tipSide = active && (LX(active.tokenizedUsd) + LX(active.tradfiUsd)) / 2 > (x0 + x1) / 2 ? 'l' : 'r';
  return (
    <div className="ck-box">
      {narrow && active && <ChartTip inline title={CLASS_NAME[active.id]} rows={tip(active).slice(0, 4)} side="r" />}
      <div ref={box.ref} className={box.cls} style={box.style}>
        {w > 0 && (
          <svg data-chart width={w} height={H} viewBox={`0 0 ${w} ${H}`} fontFamily={FONT} role="img" aria-label="Onchain value against the TradFi market for each asset class, on a log scale from one billion to one hundred trillion dollars">
            {DECADES.map((e) => {
              const x = LX(10 ** e);
              // Under ~44 px a decade, label every other gridline so the labels never touch.
              const say = (x1 - x0) / 5 >= 44 || e % 2 === 1;
              return (
                <g key={e}>
                  <line x1={f1(x)} x2={f1(x)} y1={top - 6} y2={bot + 4} stroke={e === 9 ? INK.base : INK.grid} />
                  {say && <text x={f1(x)} y={14} textAnchor="middle" fontSize={11} fill={INK.axis}>
                    {decadeLabel(e)}
                  </text>}
                  {say && <text x={f1(x)} y={H - 6} textAnchor="middle" fontSize={11} fill={INK.axis}>
                    {decadeLabel(e)}
                  </text>}
                </g>
              );
            })}
            {rows.map((s, k) => {
              const y = top + rowH * (k + 0.5);
              const a = LX(s.tokenizedUsd);
              const b = LX(s.tradfiUsd);
              const on = active?.id === s.id;
              const c = CLASS_COLOR[s.id];
              return (
                <g
                  key={s.id}
                  tabIndex={0}
                  role="button"
                  aria-pressed={s.id === selected}
                  aria-label={`${CLASS_NAME[s.id]}: ${fmtUsdShort(s.tokenizedUsd)} onchain against ${fmtUsdShort(s.tradfiUsd)} ${s.tradfiLabel}, ${fmtShare(s.sharePct)} onchain; the TradFi market is ${fmtRunway(s.headroomMultiple)} the onchain size`}
                  data-row={s.id}
                  onPointerEnter={() => setHot(s.id)}
                  onPointerLeave={() => setHot(null)}
                  onFocus={() => setHot(s.id)}
                  onBlur={() => setHot(null)}
                  onClick={() => onSelect(s.id)}
                  onKeyDown={activateOnKey(() => onSelect(s.id))}
                  style={{ outline: 'none', cursor: 'pointer' }}
                >
                  <rect x={0} y={f1(y - rowH / 2)} width={w} height={f1(rowH)} fill={s.id === lit ? 'rgba(255,255,255,0.07)' : 'transparent'} rx={8} />
                  <text x={0} y={f1(y - (narrow ? 1 : 3))} fontSize={13} fontWeight={700} fill={INK.text}>
                    {CLASS_NAME[s.id]}
                  </text>
                  {!narrow && (
                    <text x={0} y={f1(y + 13)} fontSize={11} fill={INK.axis}>
                      {s.tradfiLabel}
                    </text>
                  )}
                  <line x1={f1(a)} x2={f1(b)} y1={f1(y)} y2={f1(y)} stroke={c} strokeOpacity={0.6} strokeWidth={2} />
                  <circle cx={f1(b)} cy={f1(y)} r={5} fill={INK.bg} stroke={INK.ivory} strokeWidth={2} />
                  <circle cx={f1(a)} cy={f1(y)} r={5} fill={c} />
                  {(on || !narrow) && (
                    <>
                      <text x={f1(a)} y={f1(y - 10)} textAnchor="middle" fontSize={11} fontWeight={700} fill={c} style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {fmtUsdShort(s.tokenizedUsd)}
                      </text>
                      <text x={f1(b)} y={f1(y - 10)} textAnchor="middle" fontSize={11} fill={INK.ivory} style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {fmtUsdShort(s.tradfiUsd)}
                      </text>
                    </>
                  )}
                  {!narrow && (
                    <>
                      <text x={w - 2} y={f1(y - 3)} textAnchor="end" fontSize={14} fontWeight={800} fill={INK.text} style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {fmtShare(s.sharePct)}
                      </text>
                      <text x={w - 2} y={f1(y + 13)} textAnchor="end" fontSize={11} fill={INK.axis} style={{ fontVariantNumeric: 'tabular-nums' }}>
                        {roomy ? `${fmtRunway(s.headroomMultiple)} the onchain size` : 'onchain'}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </svg>
        )}
        {!narrow && active && (
          <ChartTip title={CLASS_NAME[active.id]} rows={tip(active)} side={tipSide} />
        )}
      </div>
    </div>
  );
}

/** Sorted daily turnover, linear from zero, bars in ink with each class's dot. */
function TurnoverBars({ list, selected, onSelect, hot, onHot: setHot }: { list: TradFiScaleItem[] } & RowLink) {
  const narrow = useNarrow();
  const rows = [...list].filter((s) => s.dailyTurnoverPct !== undefined).sort((a, b) => (b.dailyTurnoverPct ?? 0) - (a.dailyTurnoverPct ?? 0));
  const box = useBox(narrow ? Math.max(280, rows.length * 44 + 34) : 320);
  const { w, H } = box;
  const ticks = niceTicks(0, Math.max(1, ...rows.map((s) => s.dailyTurnoverPct ?? 0)), 5, true);
  const labW = narrow ? 104 : 170;
  const x0 = labW + 14;
  const x1 = w - (narrow ? 44 : 120);
  const top = 26;
  const bot = H - 8;
  const rowH = (bot - top) / Math.max(1, rows.length);
  const X = (v: number) => x0 + (v / ticks[ticks.length - 1]) * (x1 - x0);
  const pct = (v: number) => `${v < 1 ? v.toFixed(2) : v.toFixed(1)}%`;
  const active = rows.find((s) => s.id === hot);
  return (
    <div className="ck-box">
      <div ref={box.ref} className={box.cls} style={box.style}>
        {w > 0 && (
          <svg data-chart width={w} height={H} viewBox={`0 0 ${w} ${H}`} fontFamily={FONT} role="group" aria-label="Daily turnover by asset class: 24 hour volume divided by onchain value">
            {ticks.map((t, k) => (
              <g key={t}>
                <line x1={f1(X(t))} x2={f1(X(t))} y1={top - 6} y2={bot} stroke={k === 0 ? INK.base : INK.grid} />
                <text x={f1(X(t))} y={14} textAnchor="middle" fontSize={11} fill={INK.axis}>
                  {t}%
                </text>
              </g>
            ))}
            {rows.map((s, k) => {
              const y = top + rowH * (k + 0.5);
              const v = s.dailyTurnoverPct ?? 0;
              const bh = Math.min(18, rowH * 0.42);
              return (
                <g key={s.id} tabIndex={0} role="button" aria-pressed={selected === s.id} aria-label={`${CLASS_NAME[s.id]} turnover ${pct(v)}`} data-row={s.id}
                  onFocus={() => setHot(s.id)} onBlur={() => setHot(null)} onPointerEnter={() => setHot(s.id)} onPointerLeave={() => setHot(null)}
                  onClick={() => onSelect(s.id)} onKeyDown={activateOnKey(() => onSelect(s.id))} style={{ cursor: 'pointer' }}>
                  <rect x={0} y={y - rowH / 2} width={w} height={rowH} rx={4} fill={(hot ?? selected) === s.id ? 'rgba(255,255,255,.07)' : 'transparent'} />
                  <title>{`${CLASS_NAME[s.id]}: ${pct(v)} a day (${s.volume24hUsd !== undefined ? fmtUsdShort(s.volume24hUsd) : '—'} traded in 24h on ${fmtUsdShort(s.tokenizedUsd)} onchain)`}</title>
                  <circle cx={5} cy={f1(y)} r={5} fill={CLASS_COLOR[s.id]} />
                  <text x={16} y={f1(y + 4)} fontSize={13} fontWeight={700} fill={INK.text}>
                    {CLASS_NAME[s.id]}
                  </text>
                  <rect x={f1(x0)} y={f1(y - bh / 2)} width={f1(Math.max(2, X(v) - x0))} height={f1(bh)} rx={4} fill={INK.ivory} opacity={0.82} />
                  <text x={f1(Math.max(2, X(v) - x0) + x0 + 8)} y={f1(y + 4)} fontSize={12} fontWeight={700} fill={INK.text} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {pct(v)}
                  </text>
                  {!narrow && (
                    <text x={w - 2} y={f1(y + 4)} textAnchor="end" fontSize={11} fill={INK.axis} style={{ fontVariantNumeric: 'tabular-nums' }}>
                      {s.volume24hUsd !== undefined ? `${fmtUsdShort(s.volume24hUsd)} / 24h` : '—'}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
      {active && <ChartTip inline title={CLASS_NAME[active.id]} side="r" rows={[
        { name: 'Daily turnover', value: pct(active.dailyTurnoverPct ?? 0) },
        { name: '24h volume', value: fmtVolume(active.volume24hUsd ?? null) },
        { name: 'Onchain value', value: fmtUsdShort(active.tokenizedUsd) },
      ]} />}
    </div>
  );
}

// --- Board 2 · 24/7 vs. NYSE -----------------------------------------------------------------------

type ClockMode = 'price' | 'return' | 'compare';

export function exportHourlyCsv(data: RwaBiomeData) {
  downloadCsv('rwa-hourly-prices-and-volume', [
    ['symbol', 'ts_utc', 'price_usd', 'top_solana_pool_volume_usd', 'nyse_open'],
    ...data.offHours.flatMap((x) => x.hourlyPoints.map((p) => [x.symbol, new Date(p.ts).toISOString(), p.price, p.volumeUsd, Number(p.nyseOpen)])),
  ]);
}

/** One full week in about twelve seconds. */
const PLAY_MS = 12_000;

/**
 * `hourIdx` is the hour being read (scrubbed or played); the world turns its clock, sky and skyline
 * with it. ▶ Play walks every hour in order; any manual scrub takes over from the player.
 */
export function ClockBoard({ data, tickerId, onTicker, hourIdx, onHourIdx, reducedMotion }: {
  data: RwaBiomeData;
  tickerId: string;
  onTicker: (id: string) => void;
  hourIdx: number | null;
  onHourIdx: (i: number | null) => void;
  reducedMotion: boolean;
}) {
  const assets = data.offHours;
  const a = assets.find((x) => x.coinId === tickerId) ?? assets[0];
  const [playing, setPlaying] = useState(false);
  const raf = useRef(0);
  const n = a?.hourlyPoints.length ?? 0;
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
  useEffect(() => setPlaying(false), [tickerId]);
  if (!a) return <p className="obs-muted">A week of hourly prices is unavailable.</p>;
  const closed = Math.round(a.offHoursTimeSharePct);
  const vol = a.totalVolume7dUsd;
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
  const point = hourIdx !== null ? a.hourlyPoints[hourIdx] : null;
  return (
    <>
      <SheetLead>{vol !== undefined && share !== undefined
        ? `${share.toFixed(1)}% of ${ticker} top-pool volume traded while the NYSE was closed.`
        : `${ticker} kept pricing while the NYSE was closed.`}</SheetLead>
      <KpiStrip items={[
        { label: 'NYSE Closed', value: `${closed}%` },
        ...(share !== undefined ? [{ label: 'Off-Hours Volume', value: `${share.toFixed(1)}%` }] : []),
      ]} />
      <section className="obs-hero">
        <ChartHead controls={
          <>
            <Seg label="Tokenized stock" value={a.coinId} onChange={onTicker} options={assets.map((x) => [x.coinId, `$${x.symbol}`] as const)} />
            <span className="ck-legend is-static"><span><i className="ck-key is-open" /> NYSE open</span></span>
          </>
        } />
        <div className="chapter-play-row">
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
            {playing ? 'Pause' : `Play ${n - 1}h`}
          </button>
          <span className="obs-note chapter-play-now" aria-live={playing || reducedMotion ? 'off' : 'polite'}>
            {point
              ? `${new Date(point.ts).toLocaleString('en-US', { weekday: 'short', hour: 'numeric', timeZone: 'America/New_York' })} ET · ${point.nyseOpen ? 'NYSE open' : 'NYSE closed'}`
              : 'Scrub the chart or play the week: the clocktower, sky and skyline follow.'}
          </span>
        </div>
        <SessionChart a={a} assets={assets} mode="price" hidden={NO_HIDDEN_SERIES} scrub={[hourIdx, scrub]} chartId="origins-rwa-24-7-nyse" />
      </section>
    </>
  );
}

const NO_HIDDEN_SERIES = new Set<string>();

export function ClockDetails({ data, tickerId }: { data: RwaBiomeData; tickerId: string }) {
  const assets = data.offHours;
  const a = assets.find((x) => x.coinId === tickerId) ?? assets[0];
  const [mode, setMode] = useState<ClockMode>('compare');
  const toggle = useSeriesToggle();
  if (!a) return null;
  const spread = data.spotSpread;
  return (
    <>
      <p>Shaded bands mark the NYSE’s regular session, 09:30–16:00 ET. Bars show hourly volume from the token’s top Solana pool. Prices use CoinGecko’s cross-venue aggregate.</p>
      <p>${a.symbol} moved {fmtRate(a.offHoursAvgAbsMovePct)} per hour on average when closed and {fmtRate(a.nyseOpenAvgAbsMovePct)} when open.</p>
      {spread && <p>${spread.symbol.replace(/^\$/, '')} spread: {fmtDelta(spread.spreadPct, 2).text} between Solana ({fmtPrice(spread.onchainPriceUsd)}) and the CoinGecko reference ({fmtPrice(spread.referencePriceUsd)}).</p>}
      <h3>Compare returns</h3>
      <ChartHead controls={
        <Seg label="Session measure" value={mode} onChange={setMode} options={[[ 'price', 'Price' ], [ 'return', '% Return' ], [ 'compare', 'Compare 5' ]]} />
      } />
      {mode === 'compare' && <Legend items={assets.map((x, k) => ({ id: x.coinId, name: `$${x.symbol}`, color: SERIES[k % SERIES.length] }))} hidden={toggle.hidden} onToggle={toggle.toggle} />}
      <div className="obs-detail-chart">
        <SessionChart a={a} assets={assets} mode={mode} hidden={toggle.hidden} />
      </div>
    </>
  );
}

/**
 * The week's hourly chart over NYSE session bands (gold day, indigo night, stars at ≤ 0.18 behind the
 * line) with the hourly onchain volume panel on the same x. `scrub` makes the crosshair controlled, so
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
}: {
  a: OffHoursAsset;
  assets?: OffHoursAsset[];
  mode?: ClockMode;
  hidden?: ReadonlySet<string>;
  scrub?: [number | null, (i: number | null) => void];
  chartId?: string;
  height?: number;
  volume?: boolean;
}) {
  const pts = a.hourlyPoints;
  const ts = pts.map((p) => p.ts);
  const series: Series[] = useMemo(() => {
    const ret = (x: OffHoursAsset) => {
      const byTs = new Map(x.hourlyPoints.map((p) => [p.ts, p.price]));
      const p0 = x.hourlyPoints[0]?.price ?? 0;
      return ts.map((t) => {
        const v = byTs.get(t);
        return v !== undefined && p0 > 0 ? (v / p0 - 1) * 100 : null;
      });
    };
    if (mode === 'compare') return assets.map((x, k) => ({ id: x.coinId, name: `$${x.symbol}`, color: SERIES[k % SERIES.length], values: ret(x) })).filter((s) => !hidden?.has(s.id));
    if (mode === 'return') return [{ id: a.coinId, name: `$${a.symbol}`, color: INK.ivory, values: ret(a) }];
    return [{ id: a.coinId, name: `$${a.symbol}`, color: INK.ivory, values: pts.map((p) => p.price) }];
  }, [a, assets, mode, hidden, pts, ts]);
  const stars = useMemo(() => {
    const rng = createRng(a.coinId.length * 131 + a.symbol.charCodeAt(0));
    return Array.from({ length: 36 }, () => ({ x: rng(), y: rng() * 0.7, r: 0.6 + rng() * 1 }));
  }, [a]);
  const runs = useMemo(() => {
    const out: Array<[number, number]> = [];
    for (let i = 1; i < pts.length; i++) {
      if (!pts[i].nyseOpen) continue;
      const last = out[out.length - 1];
      if (last && last[1] === i - 1) last[1] = i;
      else out.push([i - 1, i]);
    }
    return out;
  }, [pts]);
  const hasVol = volume && pts.some((p) => p.volumeUsd !== undefined);
  const pctFmt = (v: number) => `${v > 0 ? '+' : v < 0 ? '−' : ''}${Math.abs(v).toFixed(Math.abs(v) < 10 ? 1 : 0)}%`;
  const priceFmt = (v: number) => `$${v.toFixed(v < 100 ? 2 : 0)}`;
  const p0 = pts[0]?.price ?? 0;
  return (
    <TimeChart
      ts={ts}
      series={series}
      yFmt={mode === 'price' ? priceFmt : pctFmt}
      vFmt={mode === 'price' ? fmtPrice : (v) => fmtDelta(v, 2).text}
      height={height}
      minHeight={height ? undefined : 200}
      label={`${mode === 'compare' ? 'Five tokenized stocks' : `$${a.symbol}`} hourly over 7 days, against NYSE open and closed hours`}

      title={(i) => `${new Date(ts[i]).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' })} UTC`}
      extra={(i) => [
        { name: 'Session', value: pts[i]?.nyseOpen ? 'NYSE open' : 'NYSE closed' },
        ...(mode === 'price' && p0 > 0 ? [{ name: 'Δ since week start', value: fmtDelta(((pts[i].price - p0) / p0) * 100, 2).text }] : []),
      ]}
      scrub={scrub}
      chartId={chartId}
      sub={hasVol ? { label: 'Volume / hr', height: 56, values: pts.map((p) => p.volumeUsd ?? 0), color: (i) => (pts[i]?.nyseOpen ? '#d28e05' : '#338ced'), fmt: fmtUsdShort } : undefined}
      under={({ X, l, r, top, bottom }) => (
        <g>
          <rect x={l} y={top} width={r - l} height={bottom - top} fill="#121848" opacity={0.7} />
          {stars.map((s, k) => (
            <circle key={k} cx={f1(l + s.x * (r - l))} cy={f1(top + s.y * (bottom - top))} r={s.r} fill="#fff" opacity={0.18} />
          ))}
          {runs.map(([i0, i1]) => (
            <g key={i0}>
              <rect x={f1(X(i0))} y={top} width={f1(Math.max(1, X(i1) - X(i0)))} height={bottom - top} fill="#ffc861" opacity={mode === 'compare' ? 0.12 : 0.24} />
              <rect x={f1(X(i0))} y={top} width={f1(Math.max(1, X(i1) - X(i0)))} height={3} fill="#ffd27a" opacity={0.8} />
            </g>
          ))}
        </g>
      )}
    />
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

const PAGE_SIZE = 25;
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
  const [filter, setFilter] = useState<Filter>('all');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort<CatKey>>({ key: 'marketCapUsd', dir: -1 });
  const [offset, setOffset] = useState(0);
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{ key: string; page?: CatalogPage; error?: true } | null>(null);
  const search = new URLSearchParams({ q: q.trim(), bucket: filter, sort: sort.key, dir: sort.dir === 1 ? 'asc' : 'desc' });
  const csvHref = `/api/rwa/catalog.csv?${search}`;
  search.set('limit', String(PAGE_SIZE));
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
            setOffset(Math.floor((page.filteredCount - 1) / PAGE_SIZE) * PAGE_SIZE);
          } else {
            setResponse({ key, page });
          }
        }
      } catch {
        if (!controller.signal.aborted) setResponse({ key, error: true });
      }
    }, 150);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [enabled, key, url]);
  const current = response?.key === key ? response : null;
  return {
    page: current?.page, totals: response?.page, error: current?.error, csvHref, filter, q, sort, offset, setOffset,
    setFilter: (filter: Filter) => { setFilter(filter); setOffset(0); },
    setQ: (q: string) => { setQ(q); setOffset(0); },
    setSort: (sort: Sort<CatKey>) => { setSort(sort); setOffset(0); },
    retry: () => setAttempt((n) => n + 1),
  };
}

/** `onSpotlight` hears a tracked asset's coin id while its row is hovered or focused (its citizen lights up). */
export function SolanaBoard({ data, selected, query, onSpotlight }: { data: RwaBiomeData; selected: string; query: ReturnType<typeof useCatalogQuery>; onSpotlight: (coinId: string | null) => void }) {
  const [expanded, setExpanded] = useState<string | null>(null);
  const holders = useMemo(() => new Map(data.solanaAssets.map((a) => [a.mint, a])), [data.solanaAssets]);
  const { page, totals, error, offset, q, filter, sort, setQ, setFilter, setSort, setOffset } = query;
  const total = totals?.totalCatalogCount ?? data.solanaCatalog?.totalCount;
  const value = totals?.solanaMarketCapTotalUsd ?? data.solanaCatalog?.solanaMarketCapTotalUsd;
  const scoped = totals?.solanaScopedCount ?? data.solanaCatalog?.solanaScopedCount;
  const count = page?.filteredCount ?? 0;
  return (
    <>
      {total !== undefined && <SheetLead>{catalogNumber(total)} Solana RWAs{value && scoped ? ` (${fmtUsdShort(value, 2)} verified across ${catalogNumber(scoped)} chain-valued mints)` : ''}.</SheetLead>}
      <section className="obs-hero obs-board3">
        <div className="obs-table-controls">
          <input className="obs-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search tokens…" aria-label="Search Solana RWA tokens" />
          <Seg label="Filter by type" value={filter} onChange={setFilter} options={[[ 'all', 'All' ], [ 'treasuries', 'Treasuries' ], [ 'stocks', 'Stocks' ], [ 'credit-funds', 'Credit' ], [ 'gold', 'Gold' ]]} />
        </div>
        <div className="obs-catalog-page">
          <span className="obs-note" role="status">{error ? 'Catalog unavailable.' : !page ? 'Loading assets…' : count ? `Showing ${catalogNumber(offset + 1)}–${catalogNumber(offset + page.items.length)} of ${catalogNumber(count)} ${q.trim() ? 'matches' : 'assets'}` : 'No matching assets'}</span>
          {error ? <button className="obs-tool" type="button" onClick={query.retry}>Retry</button> : <div className="obs-board-export" aria-label="Catalog pagination">
            <button className="obs-tool" type="button" disabled={!page || offset === 0} onClick={() => setOffset(offset - PAGE_SIZE)}>Prev page</button>
            <button className="obs-tool" type="button" disabled={!page || offset + PAGE_SIZE >= count} onClick={() => setOffset(offset + PAGE_SIZE)}>Next page</button>
          </div>}
        </div>
        <div className="obs-scroll obs-fit" tabIndex={0} aria-label="Solana RWA tokens">
          <table className="obs-table">
            <thead><tr>
              <SortTh k="symbol" label="Token" sort={sort} onSort={setSort} />
              <SortTh k="bucket" label="Type" sort={sort} onSort={setSort} />
              <SortTh k="marketCapUsd" label="Solana Value" sort={sort} onSort={setSort} num />
            </tr></thead>
            <tbody>
              {page?.items.map((r) => {
                const open = expanded === r.mint;
                return <Fragment key={r.mint}>
                  <tr className={holders.get(r.mint)?.coinId === selected ? 'is-on' : undefined}
                    onPointerEnter={() => onSpotlight(holders.get(r.mint)?.coinId ?? null)}
                    onPointerLeave={() => onSpotlight(null)}
                    onFocus={() => onSpotlight(holders.get(r.mint)?.coinId ?? null)}
                    onBlur={() => onSpotlight(null)}>
                    <th scope="row"><button type="button" className="obs-token obs-row-detail" aria-expanded={open} onClick={() => setExpanded(open ? null : r.mint)}>
                      <b>{r.symbol}</b><span>{r.name}</span>{holders.has(r.mint) && <i className="obs-tracked" title="Walks the plaza in the world">On the plaza</i>}
                    </button></th>
                    <td className="obs-dim">{BUCKET_NAME[r.bucket]}</td>
                    <td className="num">{r.marketCapScope === 'solana' && r.marketCapUsd > 0 ? fmtUsdShort(r.marketCapUsd) : '—'}</td>
                  </tr>
                  {open && <tr><td colSpan={3}><div className="obs-detail-fields">
                    <span>24h Vol {fmtVolume(r.volume24hUsd || null)}</span>
                    <span>Price {fmtPrice(r.priceUsd || null)}</span>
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

/** Chapter 1's fold-out: every product, sortable, with its CSV and the same-stock wrapper pairs. */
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
    <details className="chapter-more">
      <summary>Top Products Leaders ({products.length})</summary>
      <div className="chapter-more-body">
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
      </div>
    </details>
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
export function GoldBoard({ data, scrub }: { data: RwaBiomeData; scrub: [number | null, (i: number | null) => void] }) {
  const h = goldComplete(data);
  const [view, setView] = useState<'cap' | 'supply'>('cap');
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
        { id: 'price', name: 'Gold price', color: CLASS_COLOR.treasuries, values: h.map((p) => p.priceUsd ? (p.priceUsd / first.priceUsd!) * 100 : null) },
        { id: 'supply', name: 'Implied supply', color: CLASS_COLOR.stablecoins, values: h.map((p) => p.impliedSupplyOz ? (p.impliedSupplyOz / first.impliedSupplyOz!) * 100 : null) },
      ]
    : [{ id: 'cap', name: 'Market cap', color: CLASS_COLOR.gold, values: h.map((p) => p.marketCapUsd) }];
  return (
    <>
      <SheetLead>Tokenized gold reached {fmtUsdShort(last.marketCapUsd)}. {hasComparison ? `Implied supply ${supply.tone === 'up' ? 'grew' : 'changed'} ${supply.text}.` : `Market cap changed ${cap.text}.`}</SheetLead>
      <section className="obs-hero">
        <h3 className="obs-h4">{h.length} complete days</h3>
        <ChartHead controls={hasComparison ? (
          <>
            <Seg label="Gold measure" value={view} onChange={setView} options={[[ 'cap', 'Market Cap' ], [ 'supply', 'Supply vs. Price' ]]} />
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
          chartId="origins-tokenized-gold"
          scrub={scrub}
          height={280}
          title={(i) => fmtDay(ts[i])}
          extra={(i) => indexed ? [] : [{ name: 'Gold price / oz', value: fmtPrice(h[i].priceUsd) }]}
        />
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
