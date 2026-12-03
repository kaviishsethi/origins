// Offline tests for Biome-1A: the per-venue daily DEX series, real top pools, one-number-per-fact economics
// (headline, brief, CSV), tokenized gold from one series, hourly xStock volume and Solana-scoped catalog caps.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aggregateProtocolTotals, parseDailyVenueBreakdown } from '../src/defillama.ts';
import type { RawLlamaOverview } from '../src/defillama.ts';
import {
  DAILY_SERIES_METHOD,
  DEX_ECONOMICS_CSV_HEADER,
  economicsHeadline,
  formatDexEconomicsCsv,
  topPoolsOf,
  venueEconomics30d,
  withDailyVenueSeries,
  withUsage,
  wilson95,
} from '../src/extinction.ts';
import type { RawUsagePool } from '../src/extinction.ts';
import { buildFieldDispatch } from '../src/dispatch.ts';
import {
  buildSolanaRwaCatalog,
  buildTradfiScale,
  catalogMints,
  closeDateOf,
  formatRwaCsv,
  MAX_SOLANA_TO_GLOBAL,
  parseGoldChart,
  parseMultiTokens,
  topPoolAddress,
  withHourlyVolume,
} from '../src/rwa.ts';
import type {
  DetectedEra,
  DexId,
  DexSurvivalReport,
  DexUsage24h,
  ExtinctionLabData,
  OffHoursAsset,
  RwaBiomeData,
  WorldData,
} from '../../shared/types.ts';

const DAY_S = 86_400;
const day = (iso: string): number => Date.parse(`${iso}T00:00:00Z`) / 1000;
const NOW = Date.parse('2026-12-02T15:00:00Z');

// --- parseDailyVenueBreakdown ---

const VOLUME: RawLlamaOverview = {
  totalDataChartBreakdown: [
    [day('2026-11-29'), { 'pump.fun': 80, 'pump.fun Mobile App': 9, copypump: 7, PumpSwap: 150, 'Raydium AMM': 100, LaunchLab: 5, 'Orca DEX': 140, 'Meteora DLMM': 90, 'Meteora DAMM V2': 4, Lido: 1e9 }],
    [day('2026-11-30'), { 'pump.fun': 100, PumpSwap: 200, 'Raydium AMM': 120, 'Orca DEX': 199.6, 'Meteora DLMM': 110 }],
    [day('2026-12-01'), { 'pump.fun': 95, PumpSwap: 190, 'Raydium AMM': 115, 'Orca DEX': 196, 'Meteora DLMM': 105 }],
    // Today: still filling (DeFiLlama carries some adapters forward), never quoted.
    [day('2026-12-02'), { 'pump.fun': 95, PumpSwap: 20, 'Raydium AMM': 10, 'Orca DEX': 16, 'Meteora DLMM': 8 }],
    // Only unrelated protocols: not a venue day.
    [day('2026-11-28'), { Synthetify: 3 }],
  ],
};
const FEES: RawLlamaOverview = {
  totalDataChartBreakdown: [
    [day('2026-11-29'), { 'pump.fun': 1.0, 'pump.fun Mobile App': 0.5, PumpSwap: 1.5, 'Raydium AMM': 0.3, LaunchLab: 0.1, 'Orca DEX': 0.1, 'Meteora DLMM': 0.4 }],
    [day('2026-11-30'), { 'pump.fun': 1.2, PumpSwap: 1.9, 'Raydium AMM': 0.3, 'Orca DEX': 0.1, 'Meteora DLMM': 0.4 }],
    [day('2026-12-02'), { 'pump.fun': 1.2 }],
  ],
};

test('parseDailyVenueBreakdown: the same five buckets as the totals, complete UTC days only, oldest first', () => {
  const series = parseDailyVenueBreakdown(VOLUME, FEES, 365, NOW);
  assert.deepEqual(series.map((p) => p.date), ['2026-11-29', '2026-11-30', '2026-12-01']);
  const [first, second, third] = series;
  // Raydium AMM + LaunchLab, Meteora DLMM + DAMM V2; never the Pump.fun app, copycats or Lido.
  assert.deepEqual(first.volumeByDex, { 'pump-fun': 80, pumpswap: 150, raydium: 105, meteora: 94, orca: 140 });
  assert.deepEqual(first.feesByDex, { 'pump-fun': 1, pumpswap: 2, raydium: 0, meteora: 0, orca: 0 });
  assert.equal(second.volumeByDex.orca, 200, 'rounded to whole USD');
  // A missing fee breakdown keeps the volume observations and leaves the fees absent.
  assert.deepEqual(third.feesByDex, { 'pump-fun': null, pumpswap: null, raydium: null, meteora: null, orca: null });
  for (const p of series) assert.deepEqual(Object.keys(p.volumeByDex).sort(), ['meteora', 'orca', 'pump-fun', 'pumpswap', 'raydium']);
});

test('parseDailyVenueBreakdown keeps fee-only days and distinguishes explicit zero from an absent venue', () => {
  const fees: RawLlamaOverview = { totalDataChartBreakdown: [[day('2026-11-29'), { PumpSwap: 0, 'Raydium AMM': null, 'Orca DEX': '4' }]] };
  const [point] = parseDailyVenueBreakdown(null, fees, 30, NOW);
  assert.equal(point.volumeByDex.pumpswap, null);
  assert.equal(point.feesByDex.pumpswap, 0);
  assert.equal(point.feesByDex.raydium, null);
  assert.equal(point.feesByDex.orca, 4);
});

test('parseDailyVenueBreakdown: maxDays keeps the most recent days; malformed input never throws', () => {
  assert.deepEqual(parseDailyVenueBreakdown(VOLUME, FEES, 2, NOW).map((p) => p.date), ['2026-11-30', '2026-12-01']);
  assert.deepEqual(parseDailyVenueBreakdown(VOLUME, FEES, 0, NOW), []);
  assert.deepEqual(parseDailyVenueBreakdown(null, undefined, 365, NOW), []);
  const junk = { totalDataChartBreakdown: [null, [Number.NaN, {}], [day('2026-11-01'), 'x'], [day('2026-11-02'), { 'Orca DEX': -5, PumpSwap: 'big' }]] } as unknown as RawLlamaOverview;
  assert.deepEqual(parseDailyVenueBreakdown(junk, null, 365, NOW), []);
});

test('parseDailyVenueBreakdown: the last 30 days sum to the totals aggregateProtocolTotals reports (one number per fact)', () => {
  // 40 complete days plus today's partial one; DeFiLlama's total30d is the 30 complete days before today.
  const start = day('2026-10-23');
  const rows: Array<[number, Record<string, number>]> = [];
  for (let i = 0; i < 41; i++) rows.push([start + i * DAY_S, { 'pump.fun': 1_000 + i, PumpSwap: 2_000 + 3 * i, 'Raydium AMM': 500, LaunchLab: 7, 'Orca DEX': 3_000 - i }]);
  const series = parseDailyVenueBreakdown({ totalDataChartBreakdown: rows }, { totalDataChartBreakdown: rows }, 365, NOW);
  assert.equal(series.length, 40);
  assert.equal(series.at(-1)!.date, '2026-12-01');
  const last30 = series.slice(-30);
  const sum = (id: DexId) => last30.reduce((s, p) => s + (p.volumeByDex[id] ?? 0), 0);
  const total30 = (name: string) => rows.slice(-31, -1).reduce((s, [, r]) => s + (r[name] ?? 0), 0);
  const totals = aggregateProtocolTotals(
    ['pump.fun', 'PumpSwap', 'Raydium AMM', 'LaunchLab', 'Orca DEX'].map((name) => ({ name, total24h: 1, total30d: total30(name) })),
    [],
  );
  for (const id of ['pump-fun', 'pumpswap', 'raydium', 'orca'] as const) assert.equal(sum(id), totals[id]!.protocolVolume30dUsd, id);
});

// --- Real top pools per DEX ---

const pool = (address: string, name: string, volume: number, reserve: number, price = 1): RawUsagePool => ({
  attributes: { address, name, base_token_price_usd: String(price), reserve_in_usd: String(reserve), volume_usd: { h24: String(volume) } },
});

test('topPoolsOf: the 5 largest pools by 24 h volume, deduplicated, with liquidity and price', () => {
  const pools = [
    pool('a', 'SOL / USDC', 9_000_000, 20_000_000, 142.5),
    pool('b', 'BONK / SOL', 1_000_000, 3_000_000),
    pool('c', 'JUP / SOL', 5_000_000, 1_000_000),
    pool('a', 'SOL / USDC', 9_000_000, 20_000_000, 142.5),
    pool('d', 'WIF / SOL', 2_000_000, 500_000),
    pool('e', 'POPCAT / SOL', 2_000_000, 900_000),
    pool('f', 'TINY / SOL', 10, 10),
    { attributes: { name: 'no address', volume_usd: { h24: '99999999' } } },
  ];
  const top = topPoolsOf(pools);
  assert.deepEqual(top.map((p) => p.address), ['a', 'c', 'e', 'd', 'b'], 'ties broken by liquidity');
  assert.deepEqual(top[0], { address: 'a', name: 'SOL / USDC', baseSymbol: 'SOL', liquidityUsd: 20_000_000, volume24hUsd: 9_000_000, priceUsd: 142.5 });
  assert.deepEqual(topPoolsOf([]), []);
});

// --- Protocol-wide economics: headline, brief and CSV quote one helper ---

const M = 1e6;
const usage = (v24: number, v7: number, v30: number, f24: number, f7: number, f30: number, buyShare = 55): DexUsage24h => ({
  sampledTopPools: 20,
  uniqueTraders24h: 1_000,
  swaps24h: 10_000,
  buys24h: 5_500,
  sells24h: 4_500,
  buySharePct: buyShare,
  volume24hUsd: v24 / 40,
  tvlUsd: 1_000_000,
  protocolVolume24hUsd: v24,
  protocolVolume7dUsd: v7,
  protocolVolume30dUsd: v30,
  protocolFees24hUsd: f24,
  protocolFees7dUsd: f7,
  protocolFees30dUsd: f30,
  effectiveFeeRatePct: Math.round((f24 / v24) * 10_000) / 100,
});

function report(dexId: DexId, name: string, day30: number, today: number, u?: DexUsage24h): DexSurvivalReport {
  return {
    dexId,
    name,
    habitatLabel: 'Habitat',
    habitatTag: 'Tag',
    sampleSize: 60,
    checkpoints: [],
    day7RatePct: day30,
    day30RatePct: day30,
    todayRatePct: today,
    day30MarginPct: 10,
    medianLiquidityUsd: 0,
    medianVolume24hUsd: 0,
    aliveExamples: [],
    fossilExamples: [],
    ...(u ? { usage24h: u } : {}),
  };
}

function lab(withLlama = true): ExtinctionLabData {
  const u = (...args: Parameters<typeof usage>) => (withLlama ? usage(...args) : undefined);
  return {
    generatedAt: '2026-12-02T12:00:00.000Z',
    cohortLaunchedFrom: '2026-10-18',
    cohortLaunchedTo: '2026-11-01',
    liquidityThresholdUsd: 10_000,
    activeVolumeThresholdUsd: 1_000,
    method: 'Base.',
    headlineFinding: '',
    highestSurvivalDex: 'orca',
    lowestSurvivalDex: 'pump-fun',
    dexes: [
      report('pump-fun', 'Pump.fun', 3, 2, u(95 * M, 667 * M, 3_000 * M, 1_190_000, 8_200_000, 38 * M, 62)),
      report('pumpswap', 'PumpSwap', 20, 10, u(155 * M, 986 * M, 5_500 * M, 1.52 * M, 9.6 * M, 54 * M)),
      report('raydium', 'Raydium', 25, 12, u(158 * M, 910 * M, 4_600 * M, 0.41 * M, 2.6 * M, 11 * M)),
      report('meteora', 'Meteora', 33, 20, u(148 * M, 720 * M, 4_500 * M, 0.35 * M, 2.4 * M, 18 * M)),
      report('orca', 'Orca', 45, 30, u(163 * M, 1_122 * M, 6_200 * M, 0.15 * M, 0.76 * M, 5 * M, 51)),
    ],
    weeklyHistory: [],
    totalSampledPools: 300,
  };
}

test('economicsHeadline: Pump.fun + PumpSwap share of 5-venue 30 d fees against their share of volume', () => {
  // Fees 38 + 54 = 92 of 126 (73.0%); volume 8.5B of 23.8B (35.7%).
  assert.equal(economicsHeadline(lab()), 'Pump.fun + PumpSwap took 73% of 5-venue 30d fees ($92M) on 36% of volume');
  const venues = venueEconomics30d(lab())!;
  assert.deepEqual(venues.map((v) => v.dexId), ['orca', 'pumpswap', 'raydium', 'meteora', 'pump-fun'], 'ranked by 30 d volume');
  assert.equal(venues.find((v) => v.dexId === 'pumpswap')!.feeShare30dPct, 42.9);
  assert.equal(Math.round(venues.reduce((s, v) => s + v.feeShare30dPct, 0)), 100);
  // Without DeFiLlama on every venue there is no share, so no headline.
  assert.equal(economicsHeadline(lab(false)), null);
  const partial = lab();
  partial.dexes[2] = { ...partial.dexes[2], usage24h: { ...partial.dexes[2].usage24h!, protocolFees30dUsd: undefined } };
  assert.equal(venueEconomics30d(partial), null);
  assert.equal(economicsHeadline(partial), null);
});

test('withUsage attaches the economics headline; the brief leads with exactly that string', () => {
  const base = lab(false);
  const live = withUsage(base, Object.fromEntries(lab().dexes.map((d) => [d.dexId, d.usage24h!])));
  assert.equal(live.economicsHeadline, economicsHeadline(lab()));
  // A lab whose venues lost their DeFiLlama totals drops a stale headline instead of keeping it.
  assert.equal(withUsage({ ...base, economicsHeadline: 'stale' }, {}).economicsHeadline, undefined);

  const era = { id: 'ice-age', earthEra: 'Ice age', regime: 'Long drawdown', startDate: '2026-02-01', triggerReason: '316 days below 50% of its $262.09 peak daily close.' } as unknown as DetectedEra;
  const world = { eras: [era], livePrice: { usd: 142.5, change24hPct: -2.3 } } as unknown as WorldData;
  const d = buildFieldDispatch(world, live, [], NOW);
  assert.equal(d.headline, live.economicsHeadline);
  assert.ok(d.xThread[0].includes(live.economicsHeadline!));
  assert.ok(d.summaryParagraph.includes(`DEX economics: ${live.economicsHeadline}.`));
  assert.match(d.bullets[0], /^Today: Solana has been in a long drawdown since 2026-02-01\./);
  for (const text of [d.headline, d.summaryParagraph, ...d.bullets, ...d.xThread]) {
    assert.doesNotMatch(text, /Lagoon|Hatchery|Reef|Open Ocean|Currents|First Cities|Ice age|chapter/i, text);
  }
  // Without DeFiLlama the brief falls back to the survival finding.
  assert.match(buildFieldDispatch(world, base, [], NOW).headline, /^45% of indexed Orca pools still trade \$1K\+\/day at day 30; Pump\.fun: 3%$/);
});

test('withDailyVenueSeries attaches the series once and cites it once', () => {
  const series = parseDailyVenueBreakdown(VOLUME, FEES, 365, NOW);
  const once = withDailyVenueSeries(lab(), series);
  const twice = withDailyVenueSeries(once, series);
  assert.equal(twice.dailyVenueSeries?.length, 3);
  assert.equal(twice.method.split(DAILY_SERIES_METHOD).length, 2);
  assert.equal(withDailyVenueSeries(lab(), null).dailyVenueSeries, undefined);
  assert.equal(withDailyVenueSeries(lab(), []).dailyVenueSeries, undefined);
});

test('Dispatch headline, chart, prose and thread use the same dated DEX snapshot and Wilson bounds', () => {
  const snapshot = lab();
  snapshot.economicsHeadline = economicsHeadline(snapshot)!;
  snapshot.dexes[0].day30RatePct = 0;
  const days = Array.from({ length: 30 }, (_, i) => ({
    date: new Date(Date.UTC(2026, 10, i + 1)).toISOString().slice(0, 10),
    volumeByDex: { 'pump-fun': 10e6, pumpswap: 40e6, raydium: 30e6, meteora: 10e6, orca: 10e6 },
    feesByDex: { 'pump-fun': 1e6, pumpswap: 2e6, raydium: 0.5e6, meteora: 0.25e6, orca: 0.25e6 },
  }));
  snapshot.dailyVenueSeries = [
    { ...days[0], date: '2026-10-31', feesByDex: { ...days[0].feesByDex, orca: 1e9 } },
    ...days,
  ];
  const world = { eras: [], livePrice: { usd: 142.5, change24hPct: -2.3 } } as unknown as WorldData;
  const dispatch = buildFieldDispatch(world, snapshot, [], NOW);
  const chart = dispatch.dexChart!;
  const pump = chart.venues.filter((v) => v.dexId === 'pump-fun' || v.dexId === 'pumpswap');
  const sum = (field: 'fees30dUsd' | 'feeShare30dPct' | 'volumeShare30dPct') =>
    pump.reduce((total, venue) => total + venue[field], 0);
  const finding = `Pump.fun + PumpSwap took ${sum('feeShare30dPct')}% of 5-venue 30d fees ($${sum('fees30dUsd') / M}M) on ${sum('volumeShare30dPct')}% of volume`;
  assert.equal(chart.through, '2026-11-30');
  assert.equal(finding, 'Pump.fun + PumpSwap took 75% of 5-venue 30d fees ($90M) on 50% of volume');
  assert.notEqual(dispatch.headline, snapshot.economicsHeadline);
  assert.equal(dispatch.headline, finding);
  assert.ok(dispatch.xThread[0].includes(finding));
  assert.ok(dispatch.summaryParagraph.includes(finding));
  assert.match(dispatch.summaryParagraph, /0% on Pump\.fun \(95% CI 0\.0–6\.0%, n=60\)/);
  assert.match(dispatch.xThread.join('\n'), /Pump\.fun 0% \(95% CI 0\.0–6\.0%, n=60\)/);
  assert.doesNotMatch([dispatch.summaryParagraph, ...dispatch.bullets, ...dispatch.xThread].join('\n'), /±/);
});

test('formatDexEconomicsCsv: RFC 4180, one row per venue, the same numbers as the board and headline', () => {
  const l = withUsage(lab(false), Object.fromEntries(lab().dexes.map((d) => [d.dexId, d.usage24h!])));
  l.dexes = l.dexes.map((d) => (d.dexId === 'meteora' ? { ...d, name: 'Meteora, "DLMM"' } : d));
  const csv = formatDexEconomicsCsv(l, '2026-12-02T15:00:00.000Z');
  assert.ok(csv.endsWith('\r\n'));
  const rows = csv.trimEnd().split('\r\n');
  assert.equal(rows[0], DEX_ECONOMICS_CSV_HEADER.join(','));
  assert.equal(rows.length, 6);
  assert.deepEqual(rows.slice(1).map((r) => r.split(',')[0]), ['orca', 'pumpswap', 'raydium', 'meteora', 'pump-fun'], 'ordered by 30 d volume');
  assert.equal(
    rows.find((r) => r.startsWith('pump-fun,')),
    'pump-fun,Pump.fun,95000000,667000000,3000000000,1190000,8200000,38000000,1.25,30.2,12.6,62,DeFiLlama,CoinGecko,2026-12-02T15:00:00.000Z',
  );
  assert.ok(rows.some((r) => r.startsWith('meteora,"Meteora, ""DLMM""",')), 'commas and quotes are escaped');
  // Shares in the CSV are the same helper the headline reads.
  const pumpswap = venueEconomics30d(l)!.find((v) => v.dexId === 'pumpswap')!;
  const cols = rows.find((r) => r.startsWith('pumpswap,'))!.split(',');
  assert.equal(Number(cols[DEX_ECONOMICS_CSV_HEADER.indexOf('share_of_venue_fees_30d_pct')]), pumpswap.feeShare30dPct);
  assert.equal(Number(cols[DEX_ECONOMICS_CSV_HEADER.indexOf('volume_30d_usd')]), l.dexes[1].usage24h!.protocolVolume30dUsd);

  // A venue without DeFiLlama exports CoinGecko's top-20 24 h volume, tagged, and no invented fees.
  const fallback = lab();
  fallback.dexes[0] = { ...fallback.dexes[0], usage24h: { ...fallback.dexes[0].usage24h!, protocolVolume24hUsd: undefined } };
  const row = formatDexEconomicsCsv(fallback).trimEnd().split('\r\n').find((r) => r.startsWith('pump-fun,'))!;
  assert.equal(row, 'pump-fun,Pump.fun,2375000,,,,,,,,,62,CoinGecko,CoinGecko,2026-12-02T12:00:00.000Z');
  // A venue with no usage at all is a blank row, never zeros.
  const none = lab(false);
  assert.equal(formatDexEconomicsCsv(none).trimEnd().split('\r\n')[1], 'pump-fun,Pump.fun,,,,,,,,,,,,,2026-12-02T12:00:00.000Z');
});

// --- Gold: one series, true trading dates ---

const MID = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

test('closeDateOf: a 00:00 UTC daily point is the previous day’s close; intraday points keep their day', () => {
  assert.equal(closeDateOf(MID('2026-12-02')), '2026-12-01');
  assert.equal(closeDateOf(MID('2026-03-01')), '2026-02-28');
  assert.equal(closeDateOf(Date.parse('2026-12-02T14:37:00Z')), '2026-12-02');
});

test('parseGoldChart: 365 dated closes with price and implied ounces, volume on the last close', () => {
  const caps: Array<[number, number]> = [];
  const prices: Array<[number, number]> = [];
  const vols: Array<[number, number]> = [];
  for (let i = 0; i < 400; i++) {
    const ts = MID('2025-11-01') + i * 86_400_000;
    caps.push([ts, 4e9 + i * 1e6]);
    if (i !== 398) prices.push([ts, 4_000 + i]);
    vols.push([ts, 1e8 + i]);
  }
  const g = parseGoldChart({ tokenized_market_caps: caps, tokenized_prices: prices, tokenized_total_volumes: vols });
  assert.equal(g.history.length, 365);
  const last = g.history.at(-1)!;
  assert.equal(last.date, closeDateOf(caps.at(-1)![0]));
  assert.deepEqual(last, { date: last.date, marketCapUsd: 4.399e9, priceUsd: 4_399, impliedSupplyOz: Math.round(4.399e9 / 4_399) });
  assert.equal(g.history.at(-2)!.priceUsd, undefined, 'a day without a price has no price or ounces, never a guess');
  assert.equal(g.history.at(-2)!.impliedSupplyOz, undefined);
  assert.equal(g.priceUsd, 4_399);
  assert.equal(g.volume24hUsd, 1e8 + 399);
  assert.deepEqual(parseGoldChart(null), { history: [], priceUsd: null, volume24hUsd: null });
});

test('tokenized gold: the scale bar and the gold chart quote the same latest close', () => {
  const g = parseGoldChart({
    tokenized_market_caps: [[MID('2026-12-01'), 5_125_040_713.5], [MID('2026-12-02'), 5_098_642_688]],
    tokenized_prices: [[MID('2026-12-01'), 3_610.78], [MID('2026-12-02'), 3_590.13]],
    tokenized_total_volumes: [[MID('2026-12-02'), 245_722_134]],
  });
  const categories = [{ id: 'tokenized-gold', market_cap: 5_079_429_219, volume_24h: 1 }];
  const last = g.history.at(-1)!;
  const scale = buildTradfiScale(categories, g.priceUsd, { marketCapUsd: last.marketCapUsd, volume24hUsd: g.volume24hUsd });
  const gold = scale.find((s) => s.id === 'gold')!;
  assert.equal(gold.tokenizedUsd, last.marketCapUsd);
  assert.equal(gold.tokenizedUsd, 5_098_642_688);
  assert.equal(gold.volume24hUsd, 245_722_134);
  // Without the chart, the category value stands.
  assert.equal(buildTradfiScale(categories, 3_590, null)[0].tokenizedUsd, 5_079_429_219);

  const rwa = {
    generatedAt: '2026-12-02T12:00:00.000Z',
    tradfiScale: scale,
    offHours: [],
    solanaAssets: [],
    goldHistory90d: g.history.slice(-90),
    goldHistory365d: g.history,
  } as unknown as RwaBiomeData;
  const rows = formatRwaCsv(rwa).trimEnd().split('\r\n');
  assert.ok(rows.includes('tradfi_scale,gold,,tokenized_usd,5098642688,usd,CoinGecko RWA gold (latest daily close),2026-12-02T12:00:00.000Z'));
  assert.ok(rows.includes('gold_history,gold,XAU,market_cap_usd:2026-12-01,5098642688,usd,CoinGecko,2026-12-02T12:00:00.000Z'));
  assert.ok(rows.includes('gold_history,gold,XAU,price_usd:2026-12-01,3590.13,usd,CoinGecko,2026-12-02T12:00:00.000Z'));
});

// --- Hourly xStock onchain volume ---

test('withHourlyVolume: completed candles reconcile with the total, independently of price ticks', () => {
  // Monday 2026-11-30: 14:00 UTC = 09:00 ET (closed), 15:00 UTC = 10:00 ET (open), 16:00 UTC = 11:00 ET (open).
  const h = (iso: string) => Date.parse(iso);
  const asset = {
    coinId: 'nvidia-xstock',
    symbol: 'NVDAx',
    hourlyPoints: [
      { ts: h('2026-11-30T14:05:00Z'), price: 150, nyseOpen: false },
      { ts: h('2026-11-30T15:05:00Z'), price: 151, nyseOpen: true },
      { ts: h('2026-11-30T16:00:00Z'), price: 152, nyseOpen: true },
      { ts: h('2026-11-30T16:55:00Z'), price: 153, nyseOpen: true },
      { ts: h('2026-11-30T17:23:00Z'), price: 154, nyseOpen: true },
    ],
  } as unknown as OffHoursAsset;
  const candles: Array<[number, number]> = [
    [h('2026-11-30T17:00:00Z') / 1000, 12_000], // current hour, incomplete
    [h('2026-11-23T16:00:00Z') / 1000, 1_000], // outside the 168-hour window
    [h('2026-11-30T16:00:00Z') / 1000, 300.6],
    [h('2026-11-30T15:00:00Z') / 1000, 200.6],
    [h('2026-11-30T14:00:00Z') / 1000, 100],
    [h('2026-11-30T14:00:00Z') / 1000, 999], // a duplicate hour counts once
    [h('2026-11-30T13:00:00Z') / 1000, 400], // 08:00 ET, closed, no price point
  ];
  const out = withHourlyVolume(asset, candles, h('2026-11-30T17:23:00Z'));
  assert.equal(out.hourlyPoints, asset.hourlyPoints);
  assert.deepEqual(out.hourlyVolume?.map(({ ts, volumeUsd, price }) => [ts, volumeUsd, price]), [
    [h('2026-11-30T13:00:00Z'), 400, undefined],
    [h('2026-11-30T14:00:00Z'), 100, undefined],
    [h('2026-11-30T15:00:00Z'), 201, undefined],
    [h('2026-11-30T16:00:00Z'), 301, 152],
  ]);
  assert.equal(out.totalVolume7dUsd, out.hourlyVolume?.reduce((sum, candle) => sum + candle.volumeUsd, 0));
  assert.equal(out.totalVolume7dUsd, 1_002);
  assert.equal(out.offHoursTimeSharePct, 34.2, '90 closed minutes from the first candle through the last price sample');
  // Candles are tagged at their midpoint, like the price returns: 14:00–15:00 UTC centres on 09:30 ET (open),
  // so only the 13:00 candle (08:30 ET) is off-hours.
  assert.equal(out.offHoursVolumeSharePct, 39.9, '400 of 1,002 traded with the NYSE closed');
  assert.equal(withHourlyVolume(asset, null), asset);
  assert.equal(withHourlyVolume(asset, []), asset);
});

test('topPoolAddress: the pool with the most 24 h volume', () => {
  assert.equal(topPoolAddress([pool('a', 'A / USDC', 5, 1), pool('b', 'A / SOL', 9, 1)]), 'b');
  assert.equal(topPoolAddress([]), null);
});

// --- Solana-scoped catalog market caps ---

test('parseMultiTokens: SPL mint supply, normalized or from raw supply and decimals', () => {
  const stats = parseMultiTokens([
    { attributes: { address: 'NVDA', decimals: 8, total_supply: '52892604634346.0', normalized_total_supply: '528926.04634346', total_reserve_in_usd: '4442877.700598', volume_usd: { h24: '10260461.2' } } },
    { attributes: { address: 'BUIDL', decimals: 6, total_supply: '374127483460000.0', normalized_total_supply: null, total_reserve_in_usd: null, volume_usd: { h24: null } } },
    { attributes: { address: 'ZERO', decimals: 6, total_supply: '0', normalized_total_supply: '0' } },
    { attributes: {} },
  ]);
  assert.deepEqual(Object.keys(stats).sort(), ['BUIDL', 'NVDA']);
  assert.deepEqual(stats.NVDA, { supply: 528926.04634346, reserveUsd: 4_442_878, volume24hUsd: 10_260_461 });
  assert.equal(stats.BUIDL.supply, 374_127_483.46);
  assert.equal(stats.BUIDL.reserveUsd, 0);
});

test('buildSolanaRwaCatalog: Solana mint supply × price when reported and plausible, else tagged global', () => {
  const sources = [
    {
      bucket: 'treasuries' as const,
      rows: [
        { id: 'usdy', symbol: 'usdy', name: 'USDY', current_price: 1.15, market_cap: 2.37e9, total_volume: 1e6, price_change_percentage_24h: 0 },
        { id: 'buidl', symbol: 'buidl', name: 'BUIDL', current_price: 1, market_cap: 1.5e9, total_volume: 0, price_change_percentage_24h: 0 },
        { id: 'bad', symbol: 'bad', name: 'Bad', current_price: 1, market_cap: 1e6, total_volume: 0, price_change_percentage_24h: 0 },
        { id: 'unlisted', symbol: 'jpgc', name: 'No global cap', current_price: 130.8, market_cap: null, total_volume: 0, price_change_percentage_24h: null },
      ],
    },
    { bucket: 'stocks' as const, rows: [{ id: 'nvidia-xstock', symbol: 'nvdax', name: 'NVIDIA xStock', current_price: 151.39, market_cap: 137e6, total_volume: 1e7, price_change_percentage_24h: 1 }] },
  ];
  const addresses = { usdy: 'MUSDY', buidl: 'MBUIDL', bad: 'MBAD', unlisted: 'MJPGC', 'nvidia-xstock': 'MNVDA' };
  assert.deepEqual(catalogMints(sources, addresses).sort(), ['MBAD', 'MBUIDL', 'MJPGC', 'MNVDA', 'MUSDY']);
  const catalog = buildSolanaRwaCatalog(sources, addresses, {
    MUSDY: { supply: 6_683_548.38, reserveUsd: 876_958, volume24hUsd: 18_407 },
    MNVDA: { supply: 528_926.05, reserveUsd: 4_442_878, volume24hUsd: 10_260_461 },
    // Above the all-chain market cap: the mint counts treasury or unissued tokens, so the global figure stays.
    MBAD: { supply: 1.1e6, reserveUsd: 0, volume24hUsd: 0 },
    // A minted supply with no all-chain market cap to check it against is not trusted either.
    MJPGC: { supply: 10.6e6, reserveUsd: 0, volume24hUsd: 0 },
  });
  const by = new Map(catalog.items.map((i) => [i.id, i]));
  assert.equal(by.get('usdy')!.marketCapScope, 'solana');
  assert.equal(by.get('usdy')!.marketCapUsd, Math.round(6_683_548.38 * 1.15));
  assert.equal(by.get('usdy')!.globalMarketCapUsd, 2_370_000_000);
  assert.equal(by.get('usdy')!.solanaPoolLiquidityUsd, 876_958);
  assert.equal(by.get('nvidia-xstock')!.marketCapUsd, Math.round(528_926.05 * 151.39));
  assert.equal(by.get('buidl')!.marketCapScope, 'global', 'no reported mint supply');
  assert.equal(by.get('buidl')!.marketCapUsd, 1_500_000_000);
  assert.equal(by.get('buidl')!.globalMarketCapUsd, undefined);
  assert.equal(by.get('bad')!.marketCapScope, 'global');
  assert.equal(by.get('bad')!.marketCapUsd, 1_000_000);
  assert.ok(1.1e6 > 1e6 * MAX_SOLANA_TO_GLOBAL);
  assert.equal(by.get('unlisted')!.marketCapScope, 'global');
  assert.equal(by.get('unlisted')!.marketCapUsd, 0);
  assert.equal(catalog.solanaScopedCount, 2);
  assert.equal(catalog.solanaMarketCapTotalUsd, by.get('usdy')!.marketCapUsd + by.get('nvidia-xstock')!.marketCapUsd);
  // Sorted by the scoped value: BUIDL's global $1.5B now ranks above USDY's $7.7M on Solana.
  assert.deepEqual(catalog.items.map((i) => i.id), ['buidl', 'nvidia-xstock', 'usdy', 'bad', 'unlisted']);
  // Without onchain data every row is honestly global and there is no Solana total.
  const plain = buildSolanaRwaCatalog(sources, addresses);
  assert.ok(plain.items.every((i) => i.marketCapScope === 'global'));
  assert.equal(plain.solanaMarketCapTotalUsd, undefined);
});

test('Wilson 95% interval retains uncertainty when no launches survive', () => {
  const { ciLowPct, ciHighPct } = wilson95(0, 60);
  assert.equal(ciLowPct, 0);
  assert.ok(ciHighPct !== null && ciHighPct >= 5.5 && ciHighPct <= 6.5);
});
