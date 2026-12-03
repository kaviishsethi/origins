// The four Token Launchpads & DEXs chapters, read beside the live hatchery (HatcheryWorld):
//   1 · Who captures Solana DEX fees: the five venues' daily stack; its metric, window and scrub
//       re-height the world's terraces.
//   2 · Venue deep dive: one venue's headline, figures, daily chart and Top 5 Pools.
//   3 · Fee Rate Map & Compare: 30-day volume against fees, and the sortable comparison table.
//   4 · Launch Survival: day 1/7/30/today survival with Wilson 95% intervals, and surviving launches.

import { useState } from 'react';
import type { DexId, DexSurvivalReport, ExtinctionLabData } from '../../../shared/types.ts';
import { fmtCompactUsd } from '../../../shared/eras.ts';
import { ExternalLinkIcon } from '../ui/icons.tsx';
import { fmtDateStr } from '../world/terrain.ts';
import { ChartHead, ChartTip, FONT, INK, METRIC, Seg, VENUE_COLOR, downloadCsv, niceTicks, useChartSize, useNarrow } from './chartKit.tsx';
import {
  checkpoint,
  cohortWindow,
  dayTs,
  dexWindow,
  fmtDay,
  fmtFeeRate,
  fmtPrice,
  fmtUsdAxis,
  fmtUsdShort,
  fmtVolume,
  windowFeeRate,
  type DexWindow,
} from './labData.ts';
import { TimeChart, type Series } from './TimeChart.tsx';
import { KpiStrip, SheetLead, type PngMeta } from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);

export type DexView = 'pools' | 'survival' | null;
export type MarketChart = 'venue' | 'all' | 'map' | 'compare';
export type Metric = 'volume' | 'fees' | 'share' | 'rate';

export interface MarketState {
  chart: MarketChart;
  metric: Metric;
  days: 30 | 90 | 365;
  win: DexWindow;
  sort: { key: SortKey; dir: 1 | -1 };
}

export type SortKey = 'name' | 'vol' | 'fees' | 'rate';
export const pctTxt = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)}%`;
const STACK_ORDER: DexId[] = ['orca', 'meteora', 'raydium', 'pump-fun', 'pumpswap'];
const MEASURE: Record<Metric, string> = { volume: 'volume', fees: 'fees', share: 'share of tracked fees', rate: 'effective fee rate' };

/** Use Dispatch's 30 complete UTC days and format the shares from summed dollars. */
export function allDexHeadline(lab: ExtinctionLabData): string | null {
  if (!lab.dailyVenueSeries?.length) return lab.economicsHeadline ?? null;
  const days = lab.dailyVenueSeries.slice(-30);
  if (days.length !== 30 || Date.parse(days[29].date) - Date.parse(days[0].date) !== 29 * 86_400_000) return null;
  const venues = lab.dexes.map((d) => ({
    ...d,
    volume: days.reduce((sum, day) => sum + day.volumeByDex[d.dexId], 0),
    fees: days.reduce((sum, day) => sum + day.feesByDex[d.dexId], 0),
  })).sort((a, b) => b.volume - a.volume);
  const pump = (['pump-fun', 'pumpswap'] as const).map((id) => venues.find((d) => d.dexId === id));
  const [pumpFun, pumpSwap] = pump;
  const totalFees = venues.reduce((sum, d) => sum + d.fees, 0);
  const totalVolume = venues.reduce((sum, d) => sum + d.volume, 0);
  if (!pumpFun || !pumpSwap || venues.length <= pump.length || !(totalFees > 0 && totalVolume > 0)) return null;
  const fees = pumpFun.fees + pumpSwap.fees;
  const feeShare = Math.round((fees / totalFees) * 100);
  const volumeShare = Math.round(((pumpFun.volume + pumpSwap.volume) / totalVolume) * 100);
  return `${pumpFun.name} + ${pumpSwap.name} took ${feeShare}% of ${venues.length}-venue 30d fees (${fmtCompactUsd(fees)}) on ${volumeShare}% of volume`;
}

export const METRIC_OPTIONS: ReadonlyArray<readonly [Metric, string]> = [['volume', 'Volume'], ['fees', 'Fees'], ['rate', 'Fee Rate'], ['share', 'Share']];
const DAY_OPTIONS: ReadonlyArray<readonly ['30' | '90' | '365', string]> = [['30', '30D'], ['90', '90D'], ['365', '1Y']];
const toDays = (v: string): MarketState['days'] => (v === '365' ? 365 : v === '90' ? 90 : 30);
type Scrub = [number | null, (i: number | null) => void];

function HistoryControls({ st, set }: { st: MarketState; set: (p: Partial<MarketState>) => void }) {
  return (
    <div className="obs-market-controls">
      <Seg label="Metric" value={st.metric} onChange={(metric) => set({ metric })} options={METRIC_OPTIONS} />
      <Seg label="History window" value={String(st.days) as '30' | '90' | '365'} onChange={(days) => set({ days: toDays(days) })} options={DAY_OPTIONS} />
    </div>
  );
}

/** Chapter 1: all five venues' daily stack. Scrubbing a day re-heights the world's terraces to that day. */
export function FeesChapter({ lab, ranked, st, set, scrub }: { lab: ExtinctionLabData; ranked: DexSurvivalReport[]; st: MarketState; set: (p: Partial<MarketState>) => void; scrub: Scrub }) {
  return (
    <>
      <SheetLead>{allDexHeadline(lab) ?? 'Volume, fees and effective fee rates across five Solana DEXs.'}</SheetLead>
      <section className="obs-hero obs-market">
        <HistoryControls st={st} set={set} />
        <History lab={lab} ranked={ranked} active={ranked[0]?.dexId ?? 'orca'} st={st} scrub={scrub} />
      </section>
    </>
  );
}

/** Chapter 2: one venue (picked here or by its terrace in the world). */
export function VenueChapter({ lab, ranked, d, onPick, st, set, poolSort, setPoolSort }: {
  lab: ExtinctionLabData;
  ranked: DexSurvivalReport[];
  d: DexSurvivalReport;
  onPick: (i: number) => void;
  st: MarketState;
  set: (p: Partial<MarketState>) => void;
  poolSort: PoolSort;
  setPoolSort: (s: PoolSort) => void;
}) {
  const m30 = dexWindow(d, '30d');
  const rate = windowFeeRate(d, '30d');
  return (
    <>
      <div className="chapter-venues">
        <Seg label="Venue" value={d.dexId} onChange={(id) => onPick(ranked.findIndex((x) => x.dexId === id))} options={ranked.map((x) => [x.dexId, x.name] as const)} />
      </div>
      <SheetLead>{venueLead(d)}</SheetLead>
      <KpiStrip items={[
        { label: '30d Volume', value: fmtVolume(m30.vol) },
        { label: '30d Fees', value: fmtVolume(m30.fees) },
        { label: 'Fee Rate', value: rate === null ? '—' : fmtFeeRate(rate) },
      ]} />
      <section className="obs-hero obs-market">
        <HistoryControls st={st} set={set} />
        <History lab={lab} ranked={ranked} active={d.dexId} st={st} />
      </section>
      <VenueView d={d} sort={poolSort} setSort={setPoolSort} />
    </>
  );
}

/** Chapter 3: the fee-rate scatter and the comparison table; hovering either walks the gecko there. */
export function MapChapter({ ranked, active, onPick, onHot, st, set }: {
  ranked: DexSurvivalReport[];
  active: DexId;
  onPick: (i: number) => void;
  onHot: (id: DexId | null) => void;
  st: MarketState;
  set: (p: Partial<MarketState>) => void;
}) {
  return (
    <>
      <SheetLead>{rateLead(ranked)}</SheetLead>
      <section className="obs-hero">
        <TakeRateMap ranked={ranked} active={active} onPick={onPick} onHot={onHot} />
      </section>
      <div className="obs-market-controls">
        <Seg label="Comparison window" value={st.win} onChange={(win) => set({ win })} options={[[ '24h', '24h' ], [ '7d', '7d' ], [ '30d', '30d' ]]} />
      </div>
      <Compare ranked={ranked} active={active} onPick={onPick} onHot={onHot} st={st} set={set} />
    </>
  );
}

function rateLead(ranked: DexSurvivalReport[]): string {
  const rated = ranked.map((d) => ({ d, rate: windowFeeRate(d, '30d') })).filter((x): x is { d: DexSurvivalReport; rate: number } => x.rate !== null);
  if (rated.length < 2) return 'Effective fee rates across the five tracked Solana DEXs.';
  const hi = rated.reduce((a, b) => (b.rate > a.rate ? b : a));
  const lo = rated.reduce((a, b) => (b.rate < a.rate ? b : a));
  return `${hi.d.name} keeps ${fmtFeeRate(hi.rate)} of every dollar traded; ${lo.d.name} keeps ${fmtFeeRate(lo.rate)}.`;
}

/** Chapter 4's finding: the focused venue's day-30 survivors, with the exact Wilson interval. */
export function survivalLead(d: DexSurvivalReport): string {
  const c = checkpoint(d, 'Day 30');
  if (!c?.sampledPools) return `${d.name} launch survival is unavailable.`;
  const ci = c.ciLowPct != null && c.ciHighPct != null ? ` (Wilson 95% CI ${c.ciLowPct.toFixed(1)}–${c.ciHighPct.toFixed(1)}%)` : '';
  return `${c.alivePools} of ${c.sampledPools} ${d.name} launches were still trading on day 30${ci}.`;
}

const historyVenues = (ranked: DexSurvivalReport[], active: DexId, st: MarketState) =>
  STACK_ORDER.flatMap((id) => ranked.filter((d) => d.dexId === id && (st.chart !== 'venue' || id === active)));

const venueLegend = (venues: DexSurvivalReport[]) => venues.map((d) => ({ label: d.name, color: VENUE_COLOR[d.dexId] }));

export function marketPngMeta(lab: ExtinctionLabData, ranked: DexSurvivalReport[], d: DexSurvivalReport, st: MarketState): PngMeta | undefined {
  if (st.chart === 'compare') return;
  if (st.chart === 'map') {
    const venues = ranked.filter((venue) => {
      const { vol, fees } = dexWindow(venue, '30d');
      return vol !== null && vol > 0 && fees !== null;
    });
    if (!venues.length) return;
    return { slug: 'dex-fee-map', title: 'Fee Rate Map', scope: 'Rolling 30-day volume and fees · Solana', legend: venueLegend(venues) };
  }
  const days = lab.dailyVenueSeries?.slice(-st.days) ?? [];
  if (days.length < 2) return;
  const all = st.chart === 'all';
  return {
    slug: all ? 'solana-dexs' : `${d.dexId}-dex`,
    title: all ? 'All 5 DEXs' : `${d.name} · DEX Economics`,
    scope: `Daily ${MEASURE[st.metric]} · ${fmtDateStr(days[0].date)} – ${fmtDateStr(days.at(-1)!.date)} UTC`,
    legend: all ? venueLegend(historyVenues(ranked, d.dexId, st)) : undefined,
  };
}

export function dexDetailsPngMeta(lab: ExtinctionLabData, ranked: DexSurvivalReport[], d: DexSurvivalReport, view: DexView): PngMeta | undefined {
  if (view === 'pools' && d.usage24h?.topPools?.length) {
    return { slug: `${d.dexId}-pools`, title: `${d.name} · Top 5 Pools`, scope: 'Ranked by rolling 24-hour volume' };
  }
  if (view === 'survival' && ranked.some((venue) => venue.sampleSize > 0)) {
    return {
      slug: 'launch-survival',
      title: 'Launch Survival',
      scope: `Launches ${cohortWindow(lab)} · Wilson 95% CI`,
      legend: venueLegend(ranked),
    };
  }
}

function historyRows(lab: ExtinctionLabData, ranked: DexSurvivalReport[], active: DexId, st: MarketState) {
  const venues = historyVenues(ranked, active, st);
  const days = (lab.dailyVenueSeries ?? []).slice(-st.days);
  return days.map((p) => {
    const feesAvailable = ranked.every((d) => p.feesByDex[d.dexId] != null);
    const totalFees = ranked.reduce((sum, d) => sum + (p.feesByDex[d.dexId] ?? 0), 0);
    return { date: p.date, points: venues.map((d) => {
      const volume = p.volumeByDex[d.dexId] ?? null;
      const fees = p.feesByDex[d.dexId] ?? null;
      const rate = volume && fees !== null ? 100 * fees / volume : null;
      const share = fees !== null && feesAvailable && totalFees ? 100 * fees / totalFees : null;
      return { d, volume, fees, rate, share };
    }) };
  });
}

export function marketCsvRows(lab: ExtinctionLabData, ranked: DexSurvivalReport[], active: DexId, st: MarketState) {
  const summary = (st.chart === 'venue' ? ranked.filter((d) => d.dexId === active) : ranked).map((d) => {
    const win = st.chart === 'compare' ? st.win : '30d';
    const { vol, fees } = dexWindow(d, win);
    return ['summary', st.chart === 'all' ? 'rolling_30d' : win, d.name, vol, fees, windowFeeRate(d, win), null];
  });
  const daily = st.chart === 'venue' || st.chart === 'all'
    ? historyRows(lab, ranked, active, st).flatMap(({ date, points }) =>
      points.map(({ d, volume, fees, rate, share }) => ['complete_utc_day', date, d.name, volume, fees, rate, share]))
    : [];
  return [['row_type', 'date_utc_or_window', 'venue', 'volume_usd', 'fees_usd', 'fee_rate_pct', 'fee_share_pct'], ...summary, ...daily];
}

function History({ lab, ranked, active, st, scrub }: { lab: ExtinctionLabData; ranked: DexSurvivalReport[]; active: DexId; st: MarketState; scrub?: Scrub }) {
  const days = historyRows(lab, ranked, active, st);
  const venues = historyVenues(ranked, active, st);
  const ts = days.map((p) => dayTs(p.date));
  const series: Series[] = venues.map((d, k) => ({
    id: d.dexId, name: d.name, color: VENUE_COLOR[d.dexId], values: days.map((p) => p.points[k][st.metric]),
  }));
  const measure = MEASURE[st.metric];
  const fmtValue = st.metric === 'rate' ? fmtFeeRate : st.metric === 'share' ? pctTxt : (v: number) => fmtUsdShort(v, st.metric === 'fees' ? 2 : 1);
  const latest = days.at(-1);
  const lastTotal = latest?.points.reduce((sum, p) => sum + (p[st.metric] ?? 0), 0) ?? 0;
  if (!latest || days.length < 2) return <p className="obs-muted">Daily history is unavailable.</p>;
  return (
    <>
      <TimeChart
        ts={ts}
        series={series}
        kind={st.metric === 'rate' ? 'line' : st.days === 30 ? 'bars' : 'area'}
        yMax={st.metric === 'share' && st.chart === 'all' ? 100 : undefined}
        zero
        yFmt={st.metric === 'rate' || st.metric === 'share' ? (v) => `${Number(v.toFixed(2))}%` : fmtUsdAxis}
        vFmt={fmtValue}
        total={st.chart === 'all' && (st.metric === 'volume' || st.metric === 'fees') ? 'Total' : undefined}
        title={(i) => `${fmtDay(ts[i])} · complete UTC day`}
        label={`Daily ${measure} · ${venues.map((d) => d.name).join(', ')}`}
        height={260}
        scrub={scrub}
      />
      <div className="obs-history-end">
        <p className="obs-note">Latest complete UTC day · {fmtDay(ts.at(-1)!)}{st.chart === 'all' && st.metric === 'volume' && ` · ${fmtUsdShort(lastTotal)} total`}</p>
        <div className="ck-legend is-static">
          {latest.points.map((p) => { const value = p[st.metric]; return <span key={p.d.dexId}><i style={{ background: VENUE_COLOR[p.d.dexId] }} />{p.d.name} {value === null ? '—' : fmtValue(value)}</span>; })}
        </div>
      </div>
    </>
  );
}

/** 30-day volume (x) against 30-day fees (y), both from zero, with iso-fee-rate rays. */
function TakeRateMap({ ranked, active, onPick, onHot }: { ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void; onHot: (id: DexId | null) => void }) {
  const narrow = useNarrow();
  const [box, w, hBox] = useChartSize<HTMLDivElement>();
  const [hot, setHotLocal] = useState<DexId | null>(null);
  const setHot = (id: DexId | null) => {
    setHotLocal(id);
    onHot(id);
  };
  const pts = ranked.map((d) => ({ d, ...dexWindow(d, '30d') })).filter((p): p is { d: DexSurvivalReport; vol: number; fees: number } => p.vol !== null && p.vol > 0 && p.fees !== null);
  const totF = pts.reduce((s, p) => s + p.fees, 0);
  if (!pts.length) return <p className="obs-muted">Thirty-day volume and fees are unavailable.</p>;
  const H = Math.max(220, hBox);
  const xt = niceTicks(0, Math.max(1, ...pts.map((p) => p.vol)) * 1.06, narrow ? 4 : 5, true);
  const yt = niceTicks(0, Math.max(1, ...pts.map((p) => p.fees)) * 1.1, narrow ? 4 : 5, true);
  const labW = Math.max(...yt.map((t) => fmtUsdAxis(t).length)) * 6.4 + 12;
  const l = narrow ? 24 : 4;
  const r = w - labW;
  const top = 24;
  const bottom = H - 32;
  const xMax = xt[xt.length - 1];
  const yMax = yt[yt.length - 1];
  const X = (v: number) => l + (v / xMax) * (r - l);
  const Y = (v: number) => bottom - (v / yMax) * (bottom - top);
  const shown = pts.find((p) => p.d.dexId === hot);
  return (
    <>
      <div className="ck-box">
        <div ref={box} className="ck-plot is-fill">
          {w > 0 && (
            <svg data-chart width={w} height={H} viewBox={`0 0 ${w} ${H}`} fontFamily={FONT} role="img" aria-label="Thirty-day volume against thirty-day fees for the five venues, with constant fee-rate rays">
              {yt.map((t, k) => (
                <g key={`y${t}`}>
                  <line x1={l} x2={r} y1={f1(Y(t))} y2={f1(Y(t))} stroke={k === 0 ? INK.base : INK.grid} />
                  <text x={w - 2} y={f1(Y(t))} dy="0.32em" textAnchor="end" fontSize={11} fill={INK.axis} style={{ fontVariantNumeric: 'tabular-nums' }}>
                    {fmtUsdAxis(t)}
                  </text>
                </g>
              ))}
              {xt.map((t, k) => (
                <g key={`x${t}`}>
                  <line x1={f1(X(t))} x2={f1(X(t))} y1={top} y2={bottom} stroke={k === 0 ? INK.base : INK.grid} />
                  <text x={f1(X(t))} y={H - 8} textAnchor={k === 0 ? 'start' : 'middle'} fontSize={11} fill={INK.axis}>
                    {fmtUsdAxis(t)}
                  </text>
                </g>
              ))}
              <text x={l + 6} y={top - 10} fontSize={11} fill={INK.axis}>
                ↑ 30d fees
              </text>
              <text x={r - 4} y={bottom - 8} textAnchor="end" fontSize={11} fill={INK.axis}>
                30d volume →
              </text>
              {(narrow ? [0.1, 0.5, 1] : [0.1, 0.25, 0.5, 1]).map((rate) => {
                const ex = Math.min(xMax, yMax / (rate / 100));
                const ey = (ex * rate) / 100;
                return (
                  <g key={rate}>
                    <line x1={f1(X(0))} y1={f1(Y(0))} x2={f1(X(ex))} y2={f1(Y(ey))} stroke="rgba(255,255,255,0.28)" strokeDasharray="4 4" />
                    <text x={f1(ex >= xMax ? X(ex) - 4 : X(ex) + 6)} y={f1(ex >= xMax ? Y(ey) - 6 : Y(ey) + 4)} textAnchor={ex >= xMax ? 'end' : 'start'} fontSize={11} fill={INK.axis}>
                      {rate}%{!narrow && ' fee rate'}
                    </text>
                  </g>
                );
              })}
              {pts.map((p) => {
                const on = p.d.dexId === active;
                const x = X(p.vol);
                const y = Y(p.fees);
                const right = x < r - 110;
                const label = on || !narrow;
                return (
                  <g
                    key={p.d.dexId}
                    role="button"
                    tabIndex={0}
                    aria-pressed={on}
                    aria-label={`${p.d.name}: ${fmtUsdShort(p.vol)} 30d volume, ${fmtUsdShort(p.fees)} 30d fees, ${fmtFeeRate((p.fees / p.vol) * 100)} fee rate. Walk to its terrace`}
                    data-dot={p.d.dexId}
                    onClick={() => onPick(ranked.indexOf(p.d))}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        onPick(ranked.indexOf(p.d));
                      }
                    }}
                    onPointerEnter={() => setHot(p.d.dexId)}
                    onPointerLeave={() => setHot(null)}
                    onFocus={() => setHot(p.d.dexId)}
                    onBlur={() => setHot(null)}
                    style={{ cursor: 'pointer', outline: 'none' }}
                  >
                    <circle cx={f1(x)} cy={f1(y)} r={22} fill="transparent" />
                    {on && <circle cx={f1(x)} cy={f1(y)} r={13} fill={VENUE_COLOR[p.d.dexId]} opacity={0.22} />}
                    <circle cx={f1(x)} cy={f1(y)} r={on ? 7 : 6} fill={VENUE_COLOR[p.d.dexId]} stroke={INK.bg} strokeWidth={1.5} />
                    {label && <text x={f1(right ? x + 12 : x - 12)} y={f1(y + 4)} textAnchor={right ? 'start' : 'end'} fontSize={13} fontWeight={on ? 800 : 600} fill={on ? VENUE_COLOR[p.d.dexId] : INK.text}>
                      {p.d.name} <tspan fontSize={11} fontWeight={600} fill={INK.axis}>{fmtFeeRate((p.fees / p.vol) * 100)}</tspan>
                    </text>}
                  </g>
                );
              })}
            </svg>
          )}
          {shown && (
            <ChartTip
              title={shown.d.name}
              side={X(shown.vol) > (l + r) / 2 ? 'l' : 'r'}
              rows={[
                { color: METRIC.volume, name: '30d volume', value: fmtUsdShort(shown.vol) },
                { color: METRIC.fees, name: '30d fees', value: fmtUsdShort(shown.fees, 2) },
                { name: 'Fee rate', value: fmtFeeRate((shown.fees / shown.vol) * 100) },
                { name: 'Share of 5-venue fees', value: totF ? pctTxt((shown.fees / totF) * 100) : '—' },
              ]}
            />
          )}
        </div>
      </div>
    </>
  );
}

function Compare({ ranked, active, onPick, onHot, st, set }: { ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void; onHot: (id: DexId | null) => void; st: MarketState; set: (p: Partial<MarketState>) => void }) {
  const rows = ranked.map((d) => {
    const { vol, fees } = dexWindow(d, st.win);
    return { d, vol, fees, rate: windowFeeRate(d, st.win) };
  });
  const val = (r: (typeof rows)[number], k: SortKey): number | string | null => (k === 'name' ? r.d.name : r[k]);
  const sorted = [...rows].sort((a, b) => {
    const x = val(a, st.sort.key);
    const y = val(b, st.sort.key);
    if (x === null) return 1;
    if (y === null) return -1;
    return (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * st.sort.dir;
  });
  const maxV = Math.max(1, ...rows.map((r) => r.vol ?? 0));
  const maxF = Math.max(1, ...rows.map((r) => r.fees ?? 0));
  const th = (k: SortKey, long: string, short: string, num = true) => {
    const on = st.sort.key === k;
    return (
      <th scope="col" className={num ? 'num' : undefined} aria-sort={on ? (st.sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
        <button type="button" onClick={() => set({ sort: { key: k, dir: on ? (st.sort.dir === 1 ? -1 : 1) : num ? -1 : 1 } })} title={long}>
          <span className="obs-long">{long}</span>
          <span className="obs-short">{short}</span>
          <span aria-hidden className="obs-sort">
            {on ? (st.sort.dir === 1 ? '↑' : '↓') : '↕'}
          </span>
        </button>
      </th>
    );
  };
  return (
    <>
      <h3 className="obs-h4">{st.win === '24h' ? 'Last 24 hours' : `Last ${st.win === '7d' ? 7 : 30} days`}</h3>
      <div className="obs-scroll obs-compare" aria-label="All five venues compared">
        <table className="obs-table">
          <thead>
            <tr>
              {th('name', 'Venue', 'Venue', false)}
              {th('vol', 'Volume', 'Volume')}
              {th('fees', 'Fees', 'Fees')}
              {th('rate', 'Fee Rate', 'Rate')}
            </tr>
          </thead>
          <tbody>
            {sorted.map((r) => (
              <tr key={r.d.dexId} className={r.d.dexId === active ? 'is-on' : undefined} onClick={() => onPick(ranked.indexOf(r.d))}
                onPointerEnter={() => onHot(r.d.dexId)} onPointerLeave={() => onHot(null)} onFocus={() => onHot(r.d.dexId)} onBlur={() => onHot(null)}>
                <th scope="row">
                  <button type="button" className="obs-rowpick" onClick={(e) => (e.stopPropagation(), onPick(ranked.indexOf(r.d)))} aria-current={r.d.dexId === active ? 'true' : undefined}>
                    <i style={{ background: VENUE_COLOR[r.d.dexId] }} />
                    {r.d.name}
                  </button>
                </th>
                <td className="num">
                  {fmtVolume(r.vol)}
                  <i className="obs-inline-bar" style={{ width: `${((r.vol ?? 0) / maxV) * 100}%`, background: METRIC.volume }} aria-hidden />
                </td>
                <td className="num">
                  {r.fees === null ? '—' : fmtUsdShort(r.fees, 2)}
                  <i className="obs-inline-bar" style={{ width: `${((r.fees ?? 0) / maxF) * 100}%`, background: METRIC.fees }} aria-hidden />
                </td>
                <td className="num is-key">{r.rate === null ? '—' : fmtFeeRate(r.rate)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// --- Venue ----------------------------------------------------------------------------------------

export function venueLead(d: DexSurvivalReport): string {
  const { vol, fees } = dexWindow(d, '30d');
  const rate = windowFeeRate(d, '30d');
  if (vol === null || fees === null || rate === null) return `${d.name} protocol-wide volume and fees are unavailable.`;
  return `${d.name} processed ${fmtUsdShort(vol)} in 30d volume and earned ${fmtUsdShort(fees)} in fees (${fmtFeeRate(rate)} effective fee rate).`;
}

const topPools = (d: DexSurvivalReport) => (d.usage24h?.topPools ?? []).slice(0, 5);

export interface PoolSort {
  key: 'name' | 'volume24hUsd' | 'liquidityUsd' | 'priceUsd';
  dir: number;
}

function sortedPools(d: DexSurvivalReport, sort: PoolSort) {
  return topPools(d).sort((a, b) => {
    const x = a[sort.key];
    const y = b[sort.key];
    if (x == null) return y == null ? 0 : 1;
    if (y == null) return -1;
    return (typeof x === 'string' ? x.localeCompare(String(y)) : x - Number(y)) * sort.dir;
  });
}

export function poolCsvRows(d: DexSurvivalReport, sort: PoolSort) {
  return [['pool', 'address', 'volume_24h_usd', 'liquidity_usd', 'price_usd'],
    ...sortedPools(d, sort).map((p) => [p.name, p.address, p.volume24hUsd, p.liquidityUsd, p.priceUsd])];
}

export function VenueView({ d, sort, setSort }: { d: DexSurvivalReport; sort: PoolSort; setSort: (sort: PoolSort) => void }) {
  const exportPools = () => downloadCsv(`origins-${d.dexId}-top-pools`, poolCsvRows(d, sort));
  const [ref, w] = useChartSize<HTMLDivElement>();
  const pools = topPools(d);
  const max = Math.max(1, ...pools.map((p) => p.volume24hUsd));
  const rows = sortedPools(d, sort);
  const head = (key: PoolSort['key'], label: string) => (
    <th scope="col" className={key === 'name' ? undefined : 'num'} aria-sort={sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
      <button type="button" onClick={() => setSort({ key, dir: sort.key === key ? -sort.dir : key === 'name' ? 1 : -1 })}>
        {label}{sort.key === key && <span className="obs-sort" aria-hidden>{sort.dir > 0 ? '↑' : '↓'}</span>}
      </button>
    </th>
  );
  return (
    <section className="obs-venue-pools">
      <h3 className="obs-h4">Top 5 pools by rolling 24h volume</h3>
      <div className="obs-catalog-page">
        <p className="obs-note">{rows.length} pools · {d.name} · CSV follows the table’s sort</p>
        {rows.length > 0 && <button type="button" className="obs-tool" onClick={exportPools}>Pools CSV</button>}
      </div>
      {rows.length ? <>
        <div ref={ref} className="obs-pool-chart">
          {w > 0 && <svg data-chart width={w} height={pools.length * 29} fontFamily={FONT} role="img" aria-label={`${d.name} top pools by rolling 24-hour volume`}>
            {pools.map((p, i) => <g key={p.address}>
              <text x={0} y={i * 29 + 18} fill={INK.text} fontSize={11}>{p.name.length > 18 ? p.name.slice(0, 17) + '…' : p.name}</text>
              <rect x={120} y={i * 29 + 7} width={Math.max(0, (w - 184) * p.volume24hUsd / max)} height={13} rx={3} fill={VENUE_COLOR[d.dexId]} />
              <text x={w} y={i * 29 + 18} textAnchor="end" fill={INK.axis} fontSize={11}>{fmtVolume(p.volume24hUsd)}</text>
            </g>)}
          </svg>}
        </div>
        <div className="obs-scroll obs-fit">
          <table className="obs-table">
            <thead><tr>{head('name', 'Pool')}{head('volume24hUsd', '24h Vol')}{head('liquidityUsd', 'Liquidity')}{head('priceUsd', 'Price')}</tr></thead>
            <tbody>{rows.map((p) => <tr key={p.address}>
              <th scope="row"><a className="obs-poolname" href={`https://www.geckoterminal.com/solana/pools/${p.address}`} target="_blank" rel="noopener noreferrer">{p.name}<ExternalLinkIcon /></a></th>
              <td className="num">{fmtVolume(p.volume24hUsd)}</td>
              <td className="num">{fmtVolume(p.liquidityUsd)}</td>
              <td className="num">{fmtPrice(p.priceUsd)}</td>
            </tr>)}</tbody>
          </table>
        </div>
      </> : <p className="obs-muted">CoinGecko lists no pools for {d.name} right now.</p>}
    </section>
  );
}

// --- Sample ---------------------------------------------------------------------------------------

const CHECKS = ['Day 1', 'Day 7', 'Day 30', 'Today'] as const;
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export function survivalCsvRows(
  lab: ExtinctionLabData & { checkpointRules?: Record<number, { from: number; to: number; minActiveDays: number }> },
  ranked: DexSurvivalReport[],
) {
  const active = `${usd(lab.activeVolumeThresholdUsd)}+ daily volume`;
  return [
    ['dex', 'checkpoint', 'surviving', 'sample_size', 'survival_rate_pct', 'ci_low_pct', 'ci_high_pct', 'rule'],
    ...ranked.flatMap((dex) => CHECKS.map((label) => {
      const c = checkpoint(dex, label);
      const historical = c?.day == null ? undefined : lab.checkpointRules?.[c.day];
      const rule = label === 'Today'
        ? `${usd(lab.liquidityThresholdUsd)}+ liquidity and ${usd(lab.activeVolumeThresholdUsd)}+ rolling 24h volume`
        : historical
          ? `${active} on a day in days ${historical.from}–${historical.to} and on ${historical.minActiveDays}+ days since launch`
          : active;
      return [dex.name, label, c?.alivePools, c?.sampledPools, c?.sampledPools ? c.survivalRatePct : null,
        c?.ciLowPct, c?.ciHighPct, rule];
    })),
  ];
}

export function SampleView({ d, lab, ranked, onPick }: { d: DexSurvivalReport; lab: ExtinctionLabData; ranked: DexSurvivalReport[]; onPick: (i: number) => void }) {
  const series: Series[] = ranked.map((x) => {
    const cps = CHECKS.map((k) => checkpoint(x, k));
    return {
      id: x.dexId,
      name: x.name,
      color: VENUE_COLOR[x.dexId],
      values: cps.map((c) => c?.sampledPools ? c.survivalRatePct : null),
      lo: cps.map((c) => c?.ciLowPct ?? null),
      hi: cps.map((c) => c?.ciHighPct ?? null),
    };
  });
  const alive = d.aliveExamples;
  const aliveToday = checkpoint(d, 'Today')?.alivePools ?? alive.length;
  return (
    <section className="obs-hero obs-sample">
      <SheetLead>{survivalLead(d)}</SheetLead>
      <p className="obs-muted">Indexed sample of {d.sampleSize} launches from {cohortWindow(lab)}. Days 1, 7 and 30 measure historical trading activity. Today requires at least {usd(lab.liquidityThresholdUsd)} in liquidity and {usd(lab.activeVolumeThresholdUsd)} in rolling 24h volume.</p>
      <div className="obs-sample-chart">
        <h3 className="obs-h4">GeckoTerminal indexed sample (Wilson 95% CI)</h3>
        <ChartHead
          controls={
            <span className="ck-legend is-static">
              {ranked.map((x) => (
                <button key={x.dexId} type="button" className={x.dexId === d.dexId ? 'is-here' : undefined} onClick={() => onPick(ranked.indexOf(x))} aria-pressed={x.dexId === d.dexId}>
                  <i style={{ background: VENUE_COLOR[x.dexId] }} />
                  {x.name}
                </button>
              ))}
            </span>
          }
        />
        <TimeChart
          ts={[]}
          cats={[...CHECKS]}
          series={series}
          kind="points"
          zero
          yMax={100}
          yFmt={(v) => `${v}%`}
          vFmt={(v) => `${Math.round(v)}%`}
          emphasis={d.dexId}
          title={(i) => `${CHECKS[i]} · share of launches still trading`}
          extra={(i) => {
            const focused = series.find((s) => s.id === d.dexId);
            const lo = focused?.lo?.[i];
            const hi = focused?.hi?.[i];
            return lo != null && hi != null ? [{ name: `${d.name} Wilson 95% CI`, value: `${lo.toFixed(1)}–${hi.toFixed(1)}%` }] : [];
          }}
          label="Share of each venue's indexed launches still trading at day 1, day 7, day 30 and today"
          chartId="origins-launch-survival"
          height={260}
        />
      </div>
      <div className="obs-sample-list">
        <h3 className="obs-h4">Surviving launches (sample)</h3>
        <p className="obs-note">
          {aliveToday} of {d.sampleSize} indexed {d.name} launches pass today’s screen.
          {aliveToday > alive.length && alive.length > 0 && ` Showing ${alive.length} examples.`}
          {d.establishedAssetPools ? ` The sample includes ${d.establishedAssetPools} pools for established tokens or xStocks.` : ''}
        </p>
        {alive.length ? (
          <div className="obs-scroll">
            <table className="obs-table">
              <thead>
                <tr>
                  <th scope="col">Token</th>
                  <th scope="col" className="num">
                    Liquidity
                  </th>
                  <th scope="col" className="num">
                    24h Vol
                  </th>
                  <th scope="col" className="num">
                    Days
                  </th>
                </tr>
              </thead>
              <tbody>
                {alive.map((p) => (
                  <tr key={p.address} title={`${p.name} · launched ${fmtDateStr(p.createdAt.slice(0, 10))}`}>
                    <th scope="row">
                      <a className="obs-poolname" href={`https://www.geckoterminal.com/solana/pools/${p.address}`} target="_blank" rel="noopener noreferrer">
                        {p.baseSymbol || p.name}
                        <ExternalLinkIcon />
                      </a>
                    </th>
                    <td className="num">{fmtVolume(p.liquidityUsd)}</td>
                    <td className="num">{fmtVolume(p.volume24hUsd)}</td>
                    <td className="num">{p.activeDays}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </div>
    </section>
  );
}
