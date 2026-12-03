// The four Token Launchpads & DEXs boards, each the content of one full-bleed band (HatcheryWorld):
//   1 · Trading volume, fees and shares in daily or weekly bars.
//   2 · Venue deep dive: one venue's headline, figures, daily chart and Top 5 Pools.
//   3 · Sortable effective fee rates and the companion volume/fees scatter.
//   4 · Indexed pool activity with Wilson intervals, plus a separate rolling screen.

import type { DexId, DexSurvivalReport, ExtinctionLabData } from '../../../shared/types.ts';
import { fmtCompactUsd } from '../../../shared/eras.ts';
import { ExternalLinkIcon } from '../ui/icons.tsx';
import { fmtDateStr } from '../world/terrain.ts';
import { FONT, INK, METRIC, Seg, VENUE_COLOR, XLabels, YGrid, downloadCsv, niceTicks, useChartSize, useNarrow } from './chartKit.tsx';
import {
  checkpoint,
  cohortWindow,
  dayTs,
  dexWindow,
  fmtPrice,
  fmtUsdAxis,
  fmtUsdShort,
  fmtVolume,
  snapshotUtc,
  windowFeeRate,
  type DexWindow,
} from './labData.ts';
import { TimeChart, type Series } from './TimeChart.tsx';
import { KpiStrip, SheetLead, type PngMeta } from './worldKit.tsx';

export type MarketChart = 'venue' | 'all' | 'map' | 'compare';
export type Metric = 'volume' | 'fees' | 'share' | 'volume-share' | 'rate';

export interface MarketState {
  chart: MarketChart;
  metric: Metric;
  days: 30 | 90 | 365;
  win: DexWindow;
  view?: 'table' | 'scatter';
  focus?: DexId;
  sort: { key: SortKey; dir: 1 | -1 };
}

export type SortKey = 'name' | 'vol' | 'fees' | 'rate';
export const pctTxt = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)}%`;
const STACK_ORDER: DexId[] = ['orca', 'meteora', 'raydium', 'pump-fun', 'pumpswap'];
const MEASURE: Record<Metric, string> = { volume: 'Trading volume (USD)', fees: 'Reported fees (USD)', share: 'Fee share', 'volume-share': 'Volume share', rate: 'Effective fee rate (bps)' };
const isShare = (metric: Metric) => metric === 'share' || metric === 'volume-share';
const bps = (pct: number) => (pct * 100).toLocaleString('en-US', { maximumFractionDigits: 2 });

/** The latest 30 complete UTC days, with each share gated by its own coverage. */
export function allDexHeadline(lab: ExtinctionLabData): string | null {
  if (!lab.dailyVenueSeries?.length) return lab.economicsHeadline ?? null;
  const days = lab.dailyVenueSeries.slice(-30);
  if (days.length !== 30 || Date.parse(days[29].date) - Date.parse(days[0].date) !== 29 * UTC_DAY) return null;
  if (lab.dexes.length !== STACK_ORDER.length) return null;
  const pump = (['pump-fun', 'pumpswap'] as const).map((id) => lab.dexes.find((d) => d.dexId === id));
  const [pumpFun, pumpSwap] = pump;
  if (!pumpFun || !pumpSwap) return null;

  const share = (field: 'feesByDex' | 'volumeByDex') => {
    const all = days.flatMap((day) => lab.dexes.map((d) => day[field][d.dexId]));
    if (!all.every((v): v is number => v != null)) return null;
    const total = all.reduce((sum, v) => sum + v, 0);
    if (total <= 0) return null;
    const amount = days.reduce((sum, day) => sum + day[field]['pump-fun']! + day[field].pumpswap!, 0);
    return { amount, pct: Math.round(amount / total * 100) };
  };
  const fees = share('feesByDex');
  if (!fees) return null;
  const volume = share('volumeByDex');
  return `${pumpFun.name} + ${pumpSwap.name} accounted for ${fees.pct}% of tracked 30-day fees (${fmtCompactUsd(fees.amount)})${volume ? ` on ${volume.pct}% of volume` : ''}`;
}

export const METRIC_OPTIONS: ReadonlyArray<readonly [Metric, string]> = [['volume', 'Volume'], ['fees', 'Fees'], ['rate', 'Fee rate'], ['share', 'Fee share'], ['volume-share', 'Volume share']];
const DAY_OPTIONS: ReadonlyArray<readonly ['30' | '90' | '365', string]> = [['30', '30D'], ['90', '90D'], ['365', '1Y']];
const toDays = (v: string): MarketState['days'] => (v === '365' ? 365 : v === '90' ? 90 : 30);
type Scrub = [number | null, (i: number | null) => void];

function HistoryControls({ st, set }: { st: MarketState; set: (p: Partial<MarketState>) => void }) {
  return (
    <div className="obs-market-controls">
      <Seg label="Metric" value={st.metric} onChange={(metric) => set({ metric })} options={st.chart === 'venue' ? METRIC_OPTIONS.filter(([metric]) => !isShare(metric)) : METRIC_OPTIONS} />
      <Seg label="History window" value={String(st.days) as '30' | '90' | '365'} onChange={(days) => set({ days: toDays(days) })} options={DAY_OPTIONS} />
    </div>
  );
}

/** Band 1: all five venues' daily stack, scrubbable day by day. */
export function FeesChapter({ lab, ranked, st, set, scrub }: { lab: ExtinctionLabData; ranked: DexSurvivalReport[]; st: MarketState; set: (p: Partial<MarketState>) => void; scrub: Scrub }) {
  const period = st.days === 365 ? 'past year' : `past ${st.days} days`;
  const finding = st.metric === 'fees' && st.days === 30 ? allDexHeadline(lab) : null;
  const metric = METRIC_OPTIONS.find(([key]) => key === st.metric)?.[1] ?? 'Fees';
  return (
    <>
      <SheetLead>{finding ?? `${metric} across five Solana venues over the ${period}`}</SheetLead>
      <section className="obs-hero obs-market">
        <History lab={lab} ranked={ranked} active={ranked[0]?.dexId ?? 'orca'} st={st} set={set} scrub={scrub} />
      </section>
    </>
  );
}

/** Band 2: one venue, its figures, daily bars and Top 5 Pools. */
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
      <SheetLead>{d.name}</SheetLead>
      <section className="obs-hero obs-market">
        <KpiStrip items={[
          { label: '30-day volume', value: fmtVolume(m30.vol) },
          { label: '30-day fees', value: fmtVolume(m30.fees) },
          { label: '30-day effective fee rate', value: rate === null ? '—' : `${bps(rate)} bps` },
        ]} />
        <Seg label="Venue" value={d.dexId} onChange={(id) => onPick(ranked.findIndex((x) => x.dexId === id))} options={ranked.map((x) => [x.dexId, x.name] as const)} />
        <History key={d.dexId} lab={lab} ranked={ranked} active={d.dexId} st={st} set={set} />
        <div className="obs-section-foot">
          <button type="button" className="obs-tool" onClick={() => downloadCsv(`origins-${d.dexId}-history`, marketCsvRows(lab, ranked, d.dexId, st))}>History CSV</button>
        </div>
        <VenueView d={d} capturedAt={lab.generatedAt} sort={poolSort} setSort={setPoolSort} />
      </section>
    </>
  );
}

/** Band 3: the fee-rate scatter and the comparison table; hovering either highlights that venue in both. */
export function MapChapter({ ranked, active, onPick, onHot, st, set, capturedAt }: {
  ranked: DexSurvivalReport[];
  active: DexId;
  onPick: (i: number) => void;
  onHot: (id: DexId | null) => void;
  st: MarketState;
  set: (p: Partial<MarketState>) => void;
  capturedAt: string;
}) {
  return (
    <>
      <SheetLead>{rateLead(ranked, st.win)}</SheetLead>
      <section className="obs-hero">
        <h3>Effective fee rate (bps)</h3>
        <p className="obs-note">Reported fees ÷ trading volume across five Solana venues · Rolling snapshot {snapshotUtc(capturedAt)}</p>
        <Seg label="Comparison window" value={st.win} onChange={(win) => set({ win })} options={[[ '24h', '24h' ], [ '7d', '7d' ], [ '30d', '30d' ]]} />
        <div className="obs-comparison-switch">
          <Seg label="Comparison view" value={st.view ?? 'table'} onChange={(view) => set({ view })} options={[[ 'table', 'Table' ], [ 'scatter', 'Scatter' ]]} />
        </div>
        <div className="obs-comparison" data-view={st.view ?? 'table'}>
          <Compare ranked={ranked} active={active} onPick={onPick} onHot={onHot} st={st} set={set} />
          <div className="obs-comparison-scatter">
            <h4>Reported fees vs. trading volume</h4>
            <TakeRateMap ranked={ranked} active={active} onPick={onPick} onHot={onHot} win={st.win} />
          </div>
        </div>
      </section>
    </>
  );
}

function rateLead(ranked: DexSurvivalReport[], win: DexWindow): string {
  const rated = ranked.flatMap((d) => {
    const rate = windowFeeRate(d, win);
    return rate == null ? [] : [{ name: d.name, rate }];
  }).sort((a, b) => b.rate - a.rate);
  if (rated.length < 2) return 'Effective fee rates across five Solana DEXs';
  return `${rated[0].name} leads at ${bps(rated[0].rate)} bps over ${win}`;
}

const historyVenues = (ranked: DexSurvivalReport[], active: DexId, st: MarketState) =>
  STACK_ORDER.flatMap((id) => ranked.filter((d) => d.dexId === id && (st.chart !== 'venue' || id === active)));

const UTC_DAY = 86_400_000;
const isoDay = (ts: number) => new Date(ts).toISOString().slice(0, 10);

function historyRows(lab: ExtinctionLabData, ranked: DexSurvivalReport[], active: DexId, st: MarketState) {
  const source = lab.dailyVenueSeries ?? [];
  if (!source.length) return [];
  const venues = historyVenues(ranked, active, st);
  const end = dayTs(source.at(-1)!.date);
  const start = Math.max(dayTs(source[0].date), end - (st.days - 1) * UTC_DAY);
  const byDate = new Map(source.map((day) => [day.date, day]));
  const buckets = [];
  for (let from = start; from <= end;) {
    const left = Math.round((end - from) / UTC_DAY) + 1;
    const length = st.days === 30 ? 1 : left % 7 || 7;
    const dates = Array.from({ length }, (_, i) => isoDay(from + i * UTC_DAY));
    const days = dates.map((date) => byDate.get(date));
    const totals = ranked.map((d) => {
      const sum = (key: 'volumeByDex' | 'feesByDex') => {
        const values = days.map((day) => day?.[key]?.[d.dexId]);
        return values.every((v): v is number => v != null && Number.isFinite(v)) ? values.reduce((total, v) => total + v, 0) : null;
      };
      return { d, volume: sum('volumeByDex'), fees: sum('feesByDex') };
    });
    const total = (key: 'volume' | 'fees') => totals.length === STACK_ORDER.length && totals.every((point) => point[key] !== null) ? totals.reduce((sum, point) => sum + (point[key] ?? 0), 0) : null;
    const feesTotal = total('fees');
    const volumeTotal = total('volume');
    const points = venues.map((venue) => {
      const { d, volume, fees } = totals.find((point) => point.d === venue)!;
      return {
        d, volume, fees,
        rate: volume && fees !== null ? 10_000 * fees / volume : null,
        share: fees !== null && feesTotal ? 100 * fees / feesTotal : null,
        'volume-share': volume !== null && volumeTotal ? 100 * volume / volumeTotal : null,
      };
    });
    buckets.push({ from: dates[0], to: dates.at(-1)!, days: length, points });
    from += length * UTC_DAY;
  }
  return buckets;
}

function historyScope(rows: ReturnType<typeof historyRows>, st: MarketState) {
  const cadence = st.days === 30 ? 'Daily' : 'Weekly aggregates';
  return rows.length ? `${rows[0].from} – ${rows.at(-1)!.to} UTC · ${cadence}` : cadence;
}

export function marketPngMeta(lab: ExtinctionLabData, ranked: DexSurvivalReport[], d: DexSurvivalReport, st: MarketState): PngMeta | undefined {
  if (st.chart === 'compare') return {
    slug: 'dex-comparison-table',
    title: `Solana DEX comparison · ${st.win}`,
    scope: `Five tracked venues · Rolling snapshot ${snapshotUtc(lab.generatedAt)}`,
  };
  if (st.chart === 'map') return {
    slug: 'dex-fee-map',
    title: `Solana DEX fee rate, trading volume and fees · ${st.win}`,
    scope: `Five tracked venues · Rolling snapshot ${snapshotUtc(lab.generatedAt)}`,
    legend: ranked.map((venue, index) => ({ label: `${index + 1} ${venue.name}`, color: VENUE_COLOR[venue.dexId] })),
  };
  const rows = historyRows(lab, ranked, d.dexId, st);
  if (!rows.length) return;
  return {
    slug: st.chart === 'all' ? 'solana-dexs' : `${d.dexId}-dex`,
    title: `${st.chart === 'all' ? 'Five venues' : d.name} · ${MEASURE[st.metric]}`,
    scope: historyScope(rows, st),
  };
}

export function marketCsvRows(lab: ExtinctionLabData, ranked: DexSurvivalReport[], active: DexId, st: MarketState) {
  if (st.chart === 'compare' || st.chart === 'map') {
    return [['snapshot_utc', 'window', 'venue', 'effective_fee_rate_bps', 'volume_usd', 'fees_usd'], ...comparisonRows(ranked, st).map(({ d, vol, fees, rate }) =>
      [lab.generatedAt, st.win, d.name, rate === null ? null : rate * 100, vol, fees])];
  }
  return [
    ['period_start_utc', 'period_end_utc', 'days', 'venue', 'volume_usd', 'fees_usd', 'effective_fee_rate_bps', 'fee_share_pct', 'volume_share_pct', 'metric_plotted', 'data_status'],
    ...historyRows(lab, ranked, active, st).flatMap((period) => period.points.map((point) => [
      period.from, period.to, period.days, point.d.name, point.volume, point.fees, point.rate, point.share, point['volume-share'], MEASURE[st.metric],
      point[st.metric] === null ? 'unavailable' : 'reported',
    ])),
  ];
}

function History({ lab, ranked, active, st, set, scrub }: { lab: ExtinctionLabData; ranked: DexSurvivalReport[]; active: DexId; st: MarketState; set: (p: Partial<MarketState>) => void; scrub?: Scrub }) {
  const focus = st.focus;
  const days = historyRows(lab, ranked, active, st);
  const venues = historyVenues(ranked, active, st);
  const ts = days.map((p) => dayTs(p.from));
  const rate = st.metric === 'rate';
  const missing = days.map(({ points }) => {
    if (points.every((point) => point[st.metric] !== null)) return undefined;
    const needsFees = rate || st.metric === 'fees' || st.metric === 'share';
    const needsVolume = rate || !needsFees;
    return points.filter(({ volume, fees }) =>
      (needsFees && fees === null) || (needsVolume && volume === null),
    ).map(({ d }) => d.name);
  });
  const series: Series[] = venues.map((d, k) => ({
    id: d.dexId, name: d.name, color: VENUE_COLOR[d.dexId], values: days.map((p) => p.points[k][st.metric]),
  }));
  const share = isShare(st.metric);
  const incomplete = missing.some(Boolean);
  const fmtValue = st.metric === 'rate' ? (v: number) => `${Number(v.toFixed(2))} bps` : share ? pctTxt : (v: number) => fmtUsdShort(v, st.metric === 'fees' ? 2 : 1);
  const title = `${st.chart === 'all' ? '' : `${venues[0]?.name ?? ''} · `}${MEASURE[st.metric]}`;
  return (
    <>
      <h3>{title}</h3>
      <p className="obs-note">{historyScope(days, st)}{share && ' · Share of the five tracked venues'}</p>
      {incomplete && <p className="obs-note obs-coverage">
        <svg width="9" height="9" viewBox="0 0 9 9" aria-hidden><path d="M4.5 0.5l4 4 -4 4 -4 -4Z" fill={INK.ivory} /></svg>
        <span>{st.chart === 'all' ? `Partial ${st.days === 30 ? 'day' : 'period'}: missing venue` : 'Incomplete source data'}
          {share && ' · Full coverage required'}</span>
      </p>}
      <HistoryControls st={st} set={set} />
      {st.chart === 'all' && <div className="ck-legend" role="group" aria-label="Focus venue">
        {venues.map((venue) => <button type="button" key={venue.dexId} aria-pressed={focus === venue.dexId} onClick={() => set({ focus: focus === venue.dexId ? undefined : venue.dexId })}>
          <i style={{ background: VENUE_COLOR[venue.dexId] }} />{venue.name}
        </button>)}
      </div>}
      {days.length ? <TimeChart
        ts={ts}
        series={series}
        kind={rate ? 'line' : 'bars'}
        endLabels={rate && st.chart === 'all' ? (s) => s.name : undefined}
        emphasis={focus ?? undefined}
        yMax={share ? 100 : undefined}
        zero
        yFmt={rate ? (v) => `${Number(v.toFixed(2))} bps` : share ? (v) => `${v}%` : fmtUsdAxis}
        vFmt={fmtValue}
        total={st.chart === 'all' && !share && st.metric !== 'rate' ? 'Total' : undefined}
        title={(i) => `${days[i].from}${days[i].from === days[i].to ? '' : ` – ${days[i].to}`} UTC`}
        label={`${title} · ${historyScope(days, st)}`}
        height={268}
        inlineReadout
        scrub={scrub}
        missing={missing}
        barLabels={!rate && st.days !== 30}
      /> : <p className="obs-muted">History is unavailable.</p>}
      {days[0] && st.days !== 30 && days[0].days < 7 && <p className="obs-note">The first period covers {days[0].days} {days[0].days === 1 ? 'day' : 'days'} within this window.</p>}
    </>
  );
}

function TakeRateMap({ ranked, active, onPick, onHot, win }: { ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void; onHot: (id: DexId | null) => void; win: DexWindow }) {
  const narrow = useNarrow();
  const [box, w] = useChartSize<HTMLDivElement>();
  const points = ranked.map((d) => ({ d, ...dexWindow(d, win) }));
  const H = 226;
  const xt = niceTicks(0, Math.max(1, ...points.map((p) => p.vol ?? 0)) * 1.08, narrow ? 4 : 6, true);
  const yt = niceTicks(0, Math.max(1, ...points.map((p) => p.fees ?? 0)) * 1.12, 5, true);
  const xMax = xt.at(-1)!;
  const yMax = yt.at(-1)!;
  const l = 12;
  const r = w - (narrow ? 66 : 84);
  const top = 29;
  const bottom = H - 49;
  const X = (v: number) => l + v / xMax * (r - l);
  const Y = (v: number) => bottom - v / yMax * (bottom - top);
  const guides = [10, 50];
  const markers: Array<{ d: DexSurvivalReport; vol: number; fees: number; i: number; x: number; y: number; labelY: number }> = [];
  points.forEach(({ d, vol, fees }, i) => {
    if (fees === null || vol === null) return;
    const x = X(vol);
    const y = Y(fees);
    const slots = [0, -20, 20, -40, 40, -60, 60, -80, 80];
    const labelY = narrow ? y : slots.map((offset) => y + offset).find((candidate) =>
      candidate >= top + 4 && candidate <= bottom &&
      markers.every((prior) => Math.abs(candidate - prior.labelY) >= 19 || Math.abs(x - prior.x) >= 90),
    ) ?? y;
    markers.push({ d, vol, fees, i, x, y, labelY });
  });
  const available = markers.length > 0;
  return <>
    <div ref={box} className="ck-box">
      {available && w > 0 && <svg data-chart width={w} height={H} fontFamily={FONT} role="img" aria-label={`Reported fees against trading volume over ${win}. Venue key follows the chart.`}>
        <text x={0} y={13} fontSize={12} fill={INK.axis}>Reported fees (USD)</text>
        <YGrid ticks={yt} Y={Y} x0={l} x1={r} right={w - 2} fmt={fmtUsdAxis} />
        <XLabels ticks={xt.map((value) => ({ x: X(value), label: fmtUsdAxis(value) }))} y={bottom + 18} x0={0} x1={r + 24} />
        <text x={(l + r) / 2} y={H - 5} textAnchor="middle" fontSize={12} fill={INK.axis}>Trading volume (USD)</text>
        {guides.map((rate, i) => {
          const slope = rate / 10_000;
          const end = Math.min(xMax, yMax / slope);
          const x = X(end);
          const y = Y(end * slope);
          return <g key={rate}>
            <line x1={l} y1={bottom} x2={x} y2={y} stroke={INK.axis} strokeDasharray={i === 0 ? '2 4' : '7 4'} opacity={0.62} />
            <text x={x - 4} y={y - 6} textAnchor="end" fontSize={12} fill={INK.axis}>{rate} bps</text>
          </g>;
        })}
        {markers.map(({ d, vol, fees, i, x, y, labelY }) => <g key={d.dexId} data-venue={d.dexId} data-active={d.dexId === active} aria-label={`${d.name}: ${fmtVolume(vol)} in volume, ${fmtVolume(fees)} in fees`}>
          <title>{d.name} · {fmtVolume(vol)} volume · {fmtVolume(fees)} fees</title>
          {!narrow && labelY !== y && <line x1={x} x2={x} y1={y} y2={labelY} stroke={VENUE_COLOR[d.dexId]} opacity={0.8} />}
          <circle cx={x} cy={y} r={narrow ? (d.dexId === active ? 10 : 8) : (d.dexId === active ? 5.5 : 4)} fill={VENUE_COLOR[d.dexId]} stroke={INK.bg} />
          {narrow
            ? <text x={x} y={y} textAnchor="middle" dy="0.32em" fontSize={10} fill={INK.bg} fontWeight={800}>{i + 1}</text>
            : <text x={x + 9} y={labelY} dy="0.32em" fontSize={12} fill={INK.text}>{d.name}</text>}
        </g>)}
      </svg>}
      {!available && <p className="obs-note">Volume and fees are unavailable in this window.</p>}
    </div>
    <div className="ck-legend" role="group" aria-label="Scatter plot venue key">
      {points.map(({ d, vol, fees }, i) => <button type="button" key={d.dexId} aria-pressed={d.dexId === active} onClick={() => onPick(i)} onPointerEnter={() => onHot(d.dexId)} onPointerLeave={() => onHot(null)} onFocus={() => onHot(d.dexId)} onBlur={() => onHot(null)}>
        <b className="obs-point-key" style={{ background: VENUE_COLOR[d.dexId] }}>{i + 1}</b>{d.name}{(vol === null || fees === null) && ' · unreported'}
      </button>)}
    </div>
  </>;
}

function comparisonRows(ranked: DexSurvivalReport[], st: MarketState) {
  const rows = ranked.map((d) => ({ d, ...dexWindow(d, st.win), rate: windowFeeRate(d, st.win) }));
  const val = (r: (typeof rows)[number], k: SortKey): number | string | null => k === 'name' ? r.d.name : r[k];
  return rows.sort((a, b) => {
    const x = val(a, st.sort.key);
    const y = val(b, st.sort.key);
    if (x === null) return y === null ? 0 : 1;
    if (y === null) return -1;
    return (typeof x === 'string' ? x.localeCompare(String(y)) : x - (y as number)) * st.sort.dir;
  });
}

function Compare({ ranked, active, onPick, onHot, st, set }: { ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void; onHot: (id: DexId | null) => void; st: MarketState; set: (p: Partial<MarketState>) => void }) {
  const rows = comparisonRows(ranked, st);
  const maxV = Math.max(1, ...rows.map((r) => r.vol ?? 0));
  const maxF = Math.max(1, ...rows.map((r) => r.fees ?? 0));
  const th = (k: SortKey, long: string, short: string, num = true) => {
    const on = st.sort.key === k;
    return (
      <th scope="col" data-export-label={long} className={num ? 'num' : undefined} aria-sort={on ? (st.sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>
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
      <div className="obs-scroll obs-compare" aria-label="All five venues compared">
        <table className="obs-table" data-export-table>
          <thead>
            <tr>
              {th('name', 'Venue', 'Venue', false)}
              {th('rate', 'Effective fee rate (bps)', 'Rate (bps)')}
              {th('vol', 'Volume (USD)', 'Volume')}
              {th('fees', 'Fees (USD)', 'Fees')}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.d.dexId} className={r.d.dexId === active ? 'is-on' : undefined} onClick={() => onPick(ranked.indexOf(r.d))}
                onPointerEnter={() => onHot(r.d.dexId)} onPointerLeave={() => onHot(null)} onFocus={() => onHot(r.d.dexId)} onBlur={() => onHot(null)}>
                <th scope="row">
                  <button type="button" className="obs-rowpick" onClick={(e) => (e.stopPropagation(), onPick(ranked.indexOf(r.d)))} aria-current={r.d.dexId === active ? 'true' : undefined}>
                    <i style={{ background: VENUE_COLOR[r.d.dexId] }} />
                    {r.d.name}
                  </button>
                </th>
                <td className="num is-key">{r.rate === null ? '—' : bps(r.rate)}</td>
                <td className="num">
                  {fmtVolume(r.vol)}
                  <i className="obs-inline-bar" style={{ width: `${((r.vol ?? 0) / maxV) * 100}%`, background: METRIC.volume }} aria-hidden />
                </td>
                <td className="num">
                  {r.fees === null ? '—' : fmtUsdShort(r.fees, 2)}
                  <i className="obs-inline-bar" style={{ width: `${((r.fees ?? 0) / maxF) * 100}%`, background: METRIC.fees }} aria-hidden />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// --- Venue ----------------------------------------------------------------------------------------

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

const POOL_SCOPE = 'Top 5 among CoinGecko-listed pools on page 1';

export function poolCsvRows(d: DexSurvivalReport, sort: PoolSort, capturedAt: string) {
  return [['pool', 'address', 'volume_24h_usd', 'liquidity_usd', 'price_usd', 'report_generated_at_utc', 'scope'],
    ...sortedPools(d, sort).map((p) => [p.name, p.address, p.volume24hUsd, p.liquidityUsd, p.priceUsd, capturedAt, POOL_SCOPE])];
}

export function VenueView({ d, capturedAt, sort, setSort }: { d: DexSurvivalReport; capturedAt: string; sort: PoolSort; setSort: (sort: PoolSort) => void }) {
  const exportPools = () => downloadCsv(`origins-${d.dexId}-top-pools`, poolCsvRows(d, sort, capturedAt));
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
      <h3 className="obs-h4">{POOL_SCOPE}</h3>
      <div className="obs-catalog-page">
        <p className="obs-note">Ranked by rolling 24h volume · {d.name} · Snapshot {snapshotUtc(capturedAt)}</p>
        {rows.length > 0 && <button type="button" className="obs-tool" onClick={exportPools}>Pools CSV</button>}
      </div>
      {rows.length ? <>
        <div className="obs-scroll obs-fit">
          <table className="obs-table">
            <thead><tr>{head('name', 'Pool')}{head('volume24hUsd', '24h volume')}{head('liquidityUsd', 'Liquidity')}{head('priceUsd', 'Price')}</tr></thead>
            <tbody>{rows.map((p) => <tr key={p.address}>
              <th scope="row"><a className="obs-poolname" href={`https://www.geckoterminal.com/solana/pools/${p.address}`} target="_blank" rel="noopener noreferrer">{p.name}<ExternalLinkIcon /></a></th>
              <td className="num">{fmtVolume(p.volume24hUsd)}<i className="obs-inline-bar" style={{ width: `${p.volume24hUsd / max * 100}%`, background: VENUE_COLOR[d.dexId] }} aria-hidden /></td>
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

const CHECKPOINTS = ['Day 1', 'Day 7', 'Day 30'] as const;
export type HistoricalCheck = typeof CHECKPOINTS[number];
const CHECKS = [...CHECKPOINTS, 'Today'] as const;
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

function CheckpointPlot({ ranked, selected }: { ranked: DexSurvivalReport[]; selected: HistoricalCheck }) {
  const [ref, width] = useChartSize<HTMLDivElement>();
  const compact = width < 610;
  const rowHeight = compact ? 52 : 39;
  const height = 44 + ranked.length * rowHeight;
  const left = compact ? 6 : 115;
  const right = width - (compact ? 8 : 247);
  const x = (pct: number) => left + pct / 100 * (right - left);
  const ticks = [0, 25, 50, 75, 100];
  return <div ref={ref} className="ck-box">
    {width > 0 && <svg data-chart width={width} height={height} fontFamily={FONT} role="img" aria-label={`${selected} activity by venue, with active pool counts and Wilson 95% confidence intervals`}>
      <XLabels ticks={ticks.map((pct) => ({ x: x(pct), label: `${pct}%` }))} y={height - 8} x0={left - 6} x1={right + 8} />
      {!compact && <text x={width - 2} y={14} textAnchor="end" fontSize={12} fill={INK.axis}>Active / sampled · Estimate · 95% CI</text>}
      {!compact && ticks.map((pct) => <line key={pct} x1={x(pct)} x2={x(pct)} y1={22} y2={height - 24} stroke={INK.grid} />)}
      {ranked.map((venue, index) => {
        const c = checkpoint(venue, selected);
        const upper = c?.ciHighPct;
        const lower = c?.ciLowPct;
        const color = VENUE_COLOR[venue.dexId];
        const y = 34 + index * rowHeight;
        const textY = compact ? y - 15 : y + 4;
        const interval = lower == null || upper == null ? 'CI unavailable' : `${lower.toFixed(1)}–${upper.toFixed(1)}%`;
        const summary = c?.sampledPools ? `${c.alivePools} / ${c.sampledPools} · ${c.survivalRatePct.toFixed(1)}% · ${interval}` : 'No sampled pools';
        return <g key={venue.dexId}>
          <title>{venue.name} · {summary}</title>
          <text x={0} y={textY} fontSize={13} fill={INK.text}>{venue.name}</text>
          <text x={width - 2} y={textY} textAnchor="end" fontSize={12} fill={INK.text}>{summary}</text>
          {compact && <line x1={left} x2={right} y1={y} y2={y} stroke={INK.grid} />}
          {!!c?.sampledPools && <>
            {lower != null && upper != null && <path d={`M${x(lower)},${y - 5}v10 M${x(lower)},${y}H${x(upper)} M${x(upper)},${y - 5}v10`} fill="none" stroke={color} strokeWidth={1.5} />}
            <circle cx={x(c.survivalRatePct)} cy={y} r={4.5} fill={color} stroke={INK.bg} />
          </>}
        </g>;
      })}
    </svg>}
  </div>;
}

export function SampleView({ d, lab, ranked, onPick, selected, onCheck }: { d: DexSurvivalReport; lab: ExtinctionLabData; ranked: DexSurvivalReport[]; onPick: (i: number) => void; selected: HistoricalCheck; onCheck: (check: HistoricalCheck) => void }) {
  const alive = [...d.aliveExamples].sort((a, b) => b.volume24hUsd - a.volume24hUsd).slice(0, 5);
  const totalPools = ranked.reduce((total, venue) => total + venue.sampleSize, 0);
  const aliveToday = checkpoint(d, 'Today')?.alivePools;
  const rule = (lab as ExtinctionLabData & { checkpointRules?: Record<number, { from: number; to: number; minActiveDays: number }> }).checkpointRules?.[Number(selected.slice(4))];
  return (
    <>
    <SheetLead>Trading activity in indexed pools</SheetLead>
    <section className="obs-hero obs-sample">
      <h3>Active share by venue · {selected}</h3>
      <p className="obs-note">{totalPools} GeckoTerminal-indexed pools created {cohortWindow(lab)} UTC, including secondary pools for established assets.</p>
      <p className="obs-note">Activity threshold {usd(lab.activeVolumeThresholdUsd)} in daily volume{rule ? ` on a day in days ${rule.from}–${rule.to}, with at least ${rule.minActiveDays} active days after inception` : ''}.</p>
      <Seg label="Historical activity checkpoint" value={selected} onChange={onCheck} options={CHECKPOINTS.map((check) => [check, check] as const)} />
      <div className="ck-legend is-static obs-interval-key"><span><i />Observed active share</span><span><i />Wilson 95% CI</span></div>
      <CheckpointPlot ranked={ranked} selected={selected} />
      <div className="obs-sample-list">
        <h3 className="obs-h4">Passes today’s screen</h3>
        <p className="obs-note">At least {usd(lab.liquidityThresholdUsd)} in liquidity and {usd(lab.activeVolumeThresholdUsd)} in rolling 24h volume · Snapshot {snapshotUtc(lab.generatedAt)}</p>
        <div className="obs-scroll">
          <table className="obs-table obs-screen-table">
            <thead><tr><th scope="col">Venue</th><th scope="col" className="num">Pass / sampled</th></tr></thead>
            <tbody>{ranked.map((venue, i) => {
              const today = checkpoint(venue, 'Today');
              return <tr key={venue.dexId}>
                <th scope="row"><button className="obs-rowpick" type="button" aria-pressed={venue.dexId === d.dexId} onClick={() => onPick(i)}>{venue.name}</button></th>
                <td className="num">{today ? `${today.alivePools} / ${today.sampledPools}` : '—'}</td>
              </tr>;
            })}</tbody>
          </table>
        </div>
        <h4>{d.name} example pools ranked by rolling volume</h4>
        {!alive.length && <p className="obs-note">{aliveToday === 0 ? 'No sampled pools passed the screen.' : 'Pool examples are unavailable.'}</p>}
        {alive.length ? (
          <div className="obs-scroll">
            <table className="obs-table">
              <thead>
                <tr>
                  <th scope="col">Pool</th>
                  <th scope="col" className="num">
                    Liquidity
                  </th>
                  <th scope="col" className="num">
                    24h volume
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
                        {p.name}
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
    </>
  );
}
