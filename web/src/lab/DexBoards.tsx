// Each venue focuses the DEX market's history, fee-rate map and comparison table.
// The venue's pools and the launch-survival study live in Learn more.

import { useState } from 'react';
import type { DexId, DexSurvivalReport, ExtinctionLabData } from '../../../shared/types.ts';
import { ExternalLinkIcon } from '../ui/icons.tsx';
import { fmtDateStr } from '../world/terrain.ts';
import { ChartHead, ChartTip, FONT, INK, Legend, METRIC, Seg, VENUE_COLOR, niceTicks, useChartSize, useNarrow, type useSeriesToggle } from './chartKit.tsx';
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
  windowFeeShare,
  type DexWindow,
} from './labData.ts';
import { TimeChart, type Series } from './TimeChart.tsx';
import { KpiStrip, type KpiItem } from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);

export type DexView = 'market' | 'venue' | 'sample';
export type MarketChart = 'history' | 'map' | 'compare';
export type Metric = 'volume' | 'fees' | 'rate';

/** The Market view's settings, kept by the world so they survive a venue switch. */
export interface MarketState {
  chart: MarketChart;
  metric: Metric;
  share: boolean;
  days: 30 | 90 | 365;
  win: DexWindow;
  sort: { key: SortKey; dir: 1 | -1 };
  series: ReturnType<typeof useSeriesToggle>;
}

type SortKey = 'name' | 'vol' | 'fees' | 'rate' ;

const pctTxt = (v: number) => `${v < 10 ? v.toFixed(1) : Math.round(v)}%`;

// --- Market ---------------------------------------------------------------------------------------

export function MarketView({ lab, ranked, active, onPick, st, set }: { lab: ExtinctionLabData; ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void; st: MarketState; set: (p: Partial<MarketState>) => void }) {
  const hasHistory = (lab.dailyVenueSeries?.length ?? 0) > 1;
  const chart = !hasHistory && st.chart === 'history' ? 'map' : st.chart;
  const options: Array<readonly [MarketChart, string]> = [...(hasHistory ? [['history', 'Volume & Fees'] as const] : []), ['map', 'Fee Rate Map'], ['compare', 'Compare']];
  return (
    <section className="obs-hero obs-market">
      <div className="obs-market-controls">
        <Seg label="Market chart" value={chart} onChange={(c) => set({ chart: c })} options={options} />
        {chart === 'history' && (
          <Seg label="Metric" value={st.metric} onChange={(metric) => set({ metric })} options={
            st.metric === 'rate' ? [['volume', 'Volume'], ['fees', 'Fees'], ['rate', 'Fee Rate']] : [['volume', 'Volume'], ['fees', 'Fees']]
          } />
        )}
      </div>
      {chart === 'history' && <History lab={lab} ranked={ranked} active={active} st={st} />}
      {chart === 'map' && <TakeRateMap ranked={ranked} active={active} onPick={onPick} />}
      {chart === 'compare' && <Compare ranked={ranked} active={active} onPick={onPick} st={st} set={set} />}
    </section>
  );
}

function History({ lab, ranked, active, st }: { lab: ExtinctionLabData; ranked: DexSurvivalReport[]; active: DexId; st: MarketState }) {
  const days = (lab.dailyVenueSeries ?? []).slice(-st.days);
  const ts = days.map((p) => dayTs(p.date));
  const rate = st.metric === 'rate';
  const share = st.share && !rate;
  // Stacks put the focus venue on the zero baseline, so its own shape reads true.
  const order = rate ? ranked : [...ranked].sort((a, b) => Number(b.dexId === active) - Number(a.dexId === active));
  const series: Series[] = order
    .filter((d) => !st.series.hidden.has(d.dexId))
    .map((d) => ({
      id: d.dexId,
      name: d.name,
      color: VENUE_COLOR[d.dexId],
      values: days.map((p) => {
        const v = p.volumeByDex[d.dexId] ?? 0;
        const f = p.feesByDex[d.dexId] ?? 0;
        if (rate) return v > 0 ? (f / v) * 100 : null;
        const x = st.metric === 'volume' ? v : f;
        if (!share) return x;
        const tot = ranked.filter((r) => !st.series.hidden.has(r.dexId)).reduce((s, r) => s + ((st.metric === 'volume' ? p.volumeByDex : p.feesByDex)[r.dexId] ?? 0), 0);
        return tot > 0 ? (x / tot) * 100 : 0;
      }),
    }));
  const what = st.metric === 'volume' ? 'volume' : st.metric === 'fees' ? 'fees' : 'effective fee rate';
  return (
    <>
      <TimeChart
        ts={ts}
        series={series}
        kind={rate ? 'line' : st.days === 30 ? 'bars' : 'area'}
        yMax={share ? 100 : undefined}
        zero
        yFmt={rate ? (v) => `${Number(v.toFixed(2))}%` : share ? (v) => `${v}%` : fmtUsdAxis}
        vFmt={rate ? fmtFeeRate : share ? pctTxt : (v) => fmtUsdShort(v, st.metric === 'fees' ? 2 : 1)}
        total={share || rate ? undefined : 'Total'}
        emphasis={active}
        title={(i) => fmtDay(ts[i])}
        label={`Daily ${what} by venue over ${st.days} days`}
        minHeight={200}
      />
      <Legend items={ranked.map((d) => ({ id: d.dexId, name: d.name, color: VENUE_COLOR[d.dexId] }))} hidden={st.series.hidden} onToggle={st.series.toggle} />
    </>
  );
}

export function MarketOptions({ st, set }: { st: MarketState; set: (p: Partial<MarketState>) => void }) {
  return (
    <>
      {st.chart === 'history' && (
        <>
          <h3>History settings</h3>
          <div className="obs-market-controls">
            <Seg label="History metric" value={st.metric} onChange={(metric) => set({ metric })} options={[[ 'volume', 'Volume' ], [ 'fees', 'Fees' ], [ 'rate', 'Fee Rate' ]]} />
            {st.metric !== 'rate' && <Seg label="History scale" value={st.share ? 'share' : 'abs'} onChange={(v) => set({ share: v === 'share' })} options={[[ 'abs', 'USD' ], [ 'share', 'Share' ]]} />}
            <Seg label="History window" value={String(st.days) as '30' | '90' | '365'} onChange={(v) => set({ days: Number(v) as 30 | 90 | 365 })} options={[[ '30', '30D' ], [ '90', '90D' ], [ '365', '1Y' ]]} />
          </div>
        </>
      )}
      {st.chart === 'compare' && (
        <>
          <h3>Comparison window</h3>
          <Seg label="Comparison window" value={st.win} onChange={(win) => set({ win })} options={[[ '24h', '24h' ], [ '7d', '7d' ], [ '30d', '30d' ]]} />
        </>
      )}
    </>
  );
}

/** 30-day volume (x) against 30-day fees (y), both from zero, with iso-fee-rate rays. */
function TakeRateMap({ ranked, active, onPick }: { ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void }) {
  const narrow = useNarrow();
  const [box, w, hBox] = useChartSize<HTMLDivElement>();
  const [hot, setHot] = useState<DexId | null>(null);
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
                    aria-label={`${p.d.name}: ${fmtUsdShort(p.vol)} 30d volume, ${fmtUsdShort(p.fees)} 30d fees, ${fmtFeeRate((p.fees / p.vol) * 100)} fee rate. Open its tab`}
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

function Compare({ ranked, active, onPick, st, set }: { ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void; st: MarketState; set: (p: Partial<MarketState>) => void }) {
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
      <ChartHead title={st.win === '24h' ? 'Last 24 hours' : `Last ${st.win === '7d' ? 7 : 30} days`} />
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
              <tr key={r.d.dexId} className={r.d.dexId === active ? 'is-on' : undefined} onClick={() => onPick(ranked.indexOf(r.d))}>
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

export function venueLead(d: DexSurvivalReport, lab: ExtinctionLabData): string {
  const { vol, fees } = dexWindow(d, '30d');
  const rate = windowFeeRate(d, '30d');
  const share = windowFeeShare(d, lab, '30d');
  if (vol === null || fees === null || rate === null) return `${d.name}: protocol-wide volume and fees are unavailable right now.`;
  return `${d.name} traded ${fmtUsdShort(vol)} over 30 days and kept ${fmtUsdShort(fees)} in fees: a ${fmtFeeRate(rate)} take rate${share !== null ? ` and ${pctTxt(share)} of the five venues’ fees` : ''}.`;
}

export function VenueView({ d, lab }: { d: DexSurvivalReport; lab: ExtinctionLabData }) {
  const m30 = dexWindow(d, '30d');
  const rate = windowFeeRate(d, '30d');
  const kpis: KpiItem[] = [
    { label: '30d Volume', value: fmtVolume(m30.vol) },
    { label: '30d Fees', value: m30.fees === null ? '—' : fmtUsdShort(m30.fees) },
    { label: 'Fee Rate', value: rate === null ? '—' : fmtFeeRate(rate) },
  ];
  const days = (lab.dailyVenueSeries ?? []).slice(-30);
  const ts = days.map((p) => dayTs(p.date));
  const pools = d.usage24h?.topPools ?? [];
  return (
    <>
      <KpiStrip items={kpis} />
      <section className="obs-hero obs-venue">
        <div className="obs-venue-chart">
          <ChartHead title="Daily volume, last 30 days" />
          {days.length > 1 ? (
            <TimeChart
              ts={ts}
              series={[{ id: d.dexId, name: 'Volume', color: VENUE_COLOR[d.dexId], values: days.map((p) => p.volumeByDex[d.dexId] ?? 0) }]}
              kind="bars"
              zero
              yFmt={fmtUsdAxis}
              vFmt={(v) => fmtUsdShort(v)}
              title={(i) => fmtDay(ts[i])}
              extra={(i) => [{ name: 'Fees', value: fmtUsdShort(days[i].feesByDex[d.dexId] ?? 0, 2) }]}
              label={`${d.name} daily volume over 30 days`}
              minHeight={170}
            />
          ) : (
            <p className="obs-muted">Daily history is unavailable right now.</p>
          )}
        </div>
        <div className="obs-venue-pools">
          <h4 className="obs-h4">Top 5 pools by 24h volume</h4>
          {pools.length ? (
            <div className="obs-scroll">
              <table className="obs-table">
                <thead>
                  <tr>
                    <th scope="col">Pool</th>
                    <th scope="col" className="num">
                      24h Volume
                    </th>
                    <th scope="col" className="num">
                      Liquidity
                    </th>
                    <th scope="col" className="num is-wide">
                      Price
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pools.slice(0, 5).map((p) => (
                    <tr key={p.address}>
                      <th scope="row">
                        <a className="obs-poolname" href={`https://www.geckoterminal.com/solana/pools/${p.address}`} target="_blank" rel="noopener noreferrer" title={`${p.name} on GeckoTerminal (opens in a new tab)`}>
                          {p.name}
                          <ExternalLinkIcon />
                        </a>
                      </th>
                      <td className="num">{fmtVolume(p.volume24hUsd)}</td>
                      <td className="num">{fmtVolume(p.liquidityUsd)}</td>
                      <td className="num is-wide">{fmtPrice(p.priceUsd)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="obs-muted">CoinGecko lists no pools for {d.name} right now.</p>
          )}
          <p className="obs-note">CoinGecko onchain, {d.name}’s top pools ranked by 24h volume.</p>
        </div>
      </section>
    </>
  );
}

// --- Sample ---------------------------------------------------------------------------------------

const CHECKS = ['Day 1', 'Day 7', 'Day 30', 'Today'] as const;
const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

export function SampleView({ d, lab, ranked, onPick }: { d: DexSurvivalReport; lab: ExtinctionLabData; ranked: DexSurvivalReport[]; onPick: (i: number) => void }) {
  const series: Series[] = ranked.map((x) => {
    const cps = CHECKS.map((k) => checkpoint(x, k));
    return {
      id: x.dexId,
      name: x.name,
      color: VENUE_COLOR[x.dexId],
      values: cps.map((c) => c?.survivalRatePct ?? null),
      lo: cps.map((c) => Math.max(0, (c?.survivalRatePct ?? 0) - (c?.marginOfErrorPct ?? 0))),
      hi: cps.map((c) => Math.min(100, (c?.survivalRatePct ?? 0) + (c?.marginOfErrorPct ?? 0))),
    };
  });
  const alive = d.aliveExamples;
  return (
    <section className="obs-hero obs-sample">
      <p>Indexed sample of {d.sampleSize} launches from {cohortWindow(lab)}. A surviving launch has at least {usd(lab.liquidityThresholdUsd)} liquidity and {usd(lab.activeVolumeThresholdUsd)} in daily volume. The shaded area shows the 95% confidence interval for {d.name}.</p>
      <div className="obs-sample-chart">
        <ChartHead
          title="Launch survival, five venues"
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
          step
          zero
          yMax={100}
          yFmt={(v) => `${v}%`}
          vFmt={(v) => `${Math.round(v)}%`}
          emphasis={d.dexId}
          band={d.dexId}
          title={(i) => `${CHECKS[i]} · share of launches still trading`}
          extra={(i) => {
            const c = checkpoint(d, CHECKS[i]);
            return c ? [{ name: `${d.name} 95% CI`, value: `±${c.marginOfErrorPct.toFixed(1)} pts` }] : [];
          }}
          label="Share of each venue's indexed launches still trading at day 1, day 7, day 30 and today"
          minHeight={200}
        />
      </div>
      <div className="obs-sample-list">
        <h4 className="obs-h4">Surviving launches (sample)</h4>
        <p className="obs-note">
          {alive.length} of n = {d.sampleSize} indexed {d.name} launches still trade today
          {d.establishedAssetPools ? ` · ${d.establishedAssetPools} of the ${d.sampleSize} are pools for established tokens or xStocks` : ''}.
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
        ) : (
          <p className="obs-muted">None of the {d.sampleSize} sampled launches still clears the trading floor today.</p>
        )}
      </div>
    </section>
  );
}
