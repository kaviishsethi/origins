// Offline tests for Milestone 2: First Cities (RWAs vs. TradFi), live DEX usage, the wallet survival
// benchmark, the PnL sanity guard and the CSV exports. Synthetic inputs only: no key, no network.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildTradfiScale,
  dailyLast,
  formatRwaCsv,
  isNyseOpen,
  offHoursStats,
  RWA_CSV_HEADER,
  rwaHeadline,
  samplePoints,
  roundSharePct,
  fmtSharePct,
  solanaAssetStats,
  TRADFI_BENCHMARKS,
} from '../src/rwa.ts';
import { aggregateDexUsage, formatSurvivalCsv, USAGE_METHOD, withUsage } from '../src/extinction.ts';
import type { RawUsagePool } from '../src/extinction.ts';
import {
  buildSurvivalBenchmark,
  formatWalletCsv,
  isPnlAnomaly,
  pickBestWorst,
  solanaDay30Benchmark,
  WALLET_CSV_HEADER,
} from '../src/wallet.ts';
import { buildSectorPulse, headlineMover, ORGANIC_MOVE_MAX_PCT, rwaBullet } from '../src/dispatch.ts';
import type {
  DexSurvivalReport,
  ExtinctionLabData,
  OffHoursAsset,
  RwaBiomeData,
  WalletLife,
  WorldData,
} from '../../shared/types.ts';

const utc = (iso: string): number => Date.parse(iso);
const HOUR = 3_600_000;

// --- NYSE session math ---

test('isNyseOpen: regular session is 09:30 ≤ ET < 16:00 on weekdays, in both EST and EDT', () => {
  // Wednesday 2026-12-02, EST (UTC−5).
  assert.equal(isNyseOpen(utc('2026-12-02T14:29:59Z')), false, '09:29:59 ET');
  assert.equal(isNyseOpen(utc('2026-12-02T14:30:00Z')), true, '09:30 ET');
  assert.equal(isNyseOpen(utc('2026-12-02T20:59:59Z')), true, '15:59:59 ET');
  assert.equal(isNyseOpen(utc('2026-12-02T21:00:00Z')), false, '16:00 ET');
  assert.equal(isNyseOpen(utc('2026-12-02T03:00:00Z')), false, 'overnight');
  // Wednesday 2026-07-01, EDT (UTC−4).
  assert.equal(isNyseOpen(utc('2026-07-01T13:29:00Z')), false, '09:29 EDT');
  assert.equal(isNyseOpen(utc('2026-07-01T13:30:00Z')), true, '09:30 EDT');
  assert.equal(isNyseOpen(utc('2026-07-01T19:59:00Z')), true, '15:59 EDT');
  assert.equal(isNyseOpen(utc('2026-07-01T20:00:00Z')), false, '16:00 EDT');
});

test('isNyseOpen: closed all weekend, on holidays, and after 13:00 on early closes', () => {
  assert.equal(isNyseOpen(utc('2026-12-05T16:00:00Z')), false, 'Saturday 11:00 ET');
  assert.equal(isNyseOpen(utc('2026-12-06T16:00:00Z')), false, 'Sunday 11:00 ET');
  // Friday 21:00 ET is still Friday in New York but Saturday in UTC: the ET calendar decides.
  assert.equal(isNyseOpen(utc('2026-12-05T02:00:00Z')), false, 'Friday 21:00 ET');
  assert.equal(isNyseOpen(utc('2026-11-26T16:00:00Z')), false, 'Thanksgiving 11:00 ET');
  assert.equal(isNyseOpen(utc('2026-11-27T17:59:00Z')), true, 'day after Thanksgiving 12:59 ET');
  assert.equal(isNyseOpen(utc('2026-11-27T18:00:00Z')), false, 'day after Thanksgiving 13:00 ET (early close)');
  assert.equal(isNyseOpen(utc('2026-12-25T16:00:00Z')), false, 'Christmas');
});

test('offHoursStats: splits |hourly returns| by session and compares against the share of hours', () => {
  // Monday 2026-11-30 from 00:00 ET (05:00 UTC), 24 hourly samples. Session hours at midpoint: 09:30–15:30
  // midpoints are 09:30, 10:30 … 15:30 → the 7 returns ending 10:00 … 16:00 ET.
  const start = utc('2026-11-30T05:00:00Z');
  const prices: Array<[number, number]> = [];
  let p = 100;
  for (let h = 0; h <= 24; h++) {
    prices.push([start + h * HOUR, p]);
    const endEt = h + 1; // the return from hour h to h+1 ends at (h+1):00 ET
    // Open-session returns are +1%; every closed return is −2%, except one big −5% at 20:00 ET.
    p = p * (endEt >= 10 && endEt <= 16 ? 1.01 : endEt === 20 ? 0.95 : 0.98);
  }
  const s = offHoursStats(prices);
  assert.equal(s.offHoursTimeSharePct, Math.round((17 / 24) * 1000) / 10);
  assert.equal(s.nyseOpenAvgAbsMovePct, 1);
  assert.equal(s.offHoursAvgAbsMovePct, Math.round(((16 * 2 + 5) / 17) * 100) / 100);
  const closed = 16 * 2 + 5;
  assert.equal(s.offHoursMoveSharePct, Math.round((closed / (closed + 7)) * 1000) / 10);
  assert.equal(s.biggestOffHoursMovePct, -5);
  assert.equal(s.biggestOffHoursMoveAt, new Date(start + 20 * HOUR).toISOString());
  assert.equal(s.hourlyPoints.length, 25);
  assert.equal(s.hourlyPoints.filter((pt) => pt.nyseOpen).length, 6, 'only the 10:00 … 15:00 ET samples fall inside 09:30–16:00');
});

test('offHoursStats: skips data gaps, bad prices and sorts input', () => {
  const t = utc('2026-12-05T12:00:00Z'); // Saturday
  const s = offHoursStats([
    [t + 5 * HOUR, 110], // 3 h after the previous good point: a gap, not a return
    [t, 100],
    [t + HOUR, 0], // invalid price, dropped
    [t + 2 * HOUR, 102],
  ]);
  assert.equal(s.offHoursTimeSharePct, 100);
  assert.equal(s.offHoursAvgAbsMovePct, 2); // only the 2 h step 100 → 102 survives (≤ 2 h gap)
  assert.equal(s.offHoursMoveSharePct, 100);
  assert.equal(offHoursStats([]).offHoursMoveSharePct, 0);
});

test('samplePoints keeps at most max points and always the latest', () => {
  const series: Array<[number, number]> = Array.from({ length: 400 }, (_, i) => [i * HOUR, 100 + i]);
  const pts = samplePoints(series, 168);
  assert.ok(pts.length <= 168 + 1 && pts.length >= 80);
  assert.equal(pts.at(-1)!.ts, 399 * HOUR);
});

// --- TradFi scale ---

test('TradFi scale: share, headroom and gold valued at the live price', () => {
  const scale = buildTradfiScale(
    [
      { id: 'tokenized-gold', market_cap: 5.0e9 },
      { id: 'tokenized-stock', market_cap: 2.8e9 },
      { id: 'stablecoins', market_cap: 278.5e9 },
      { id: 'unrelated', market_cap: 1e12 },
    ],
    4_400,
  );
  assert.deepEqual(scale.map((s) => s.id), ['gold', 'equities', 'money']);
  const [gold, equities, money] = scale;
  const goldTradfi = 216_265 * 32_150.7466 * 4_400;
  assert.equal(gold.tradfiUsd, Math.round(goldTradfi));
  assert.equal(gold.sharePct, roundSharePct((5.0e9 / goldTradfi) * 100));
  assert.equal(equities.sharePct, 0.0047); // 2.8B / 60T = 0.00467…%, four decimals below 0.01%
  assert.equal(equities.headroomMultiple, Math.round(60e12 / 2.8e9));
  assert.equal(money.sharePct, 1.3); // 278.5B / 21.5T = 1.2953…%
  for (const s of scale) assert.ok(s.sourceCitation.length > 10, 'every benchmark is cited');
  assert.equal(TRADFI_BENCHMARKS.length, 3);
});

test('TradFi scale: missing categories or gold price drop the row rather than invent it', () => {
  const scale = buildTradfiScale([{ id: 'tokenized-gold', market_cap: 5e9 }, { id: 'stablecoins', market_cap: null }], null);
  assert.deepEqual(scale, []);
});

// --- DEX & token usage aggregation ---

const usagePool = (buys: number, sells: number, traders: number, vol: string, tvl: string, dex = 'raydium'): RawUsagePool => ({
  attributes: { transactions: { h24: { buys, sells, unique_traders: traders } }, volume_usd: { h24: vol }, reserve_in_usd: tvl },
  relationships: { dex: { data: { id: dex } } },
});

test('aggregateDexUsage sums pool-level activity and computes the buy share', () => {
  const u = aggregateDexUsage([usagePool(7002, 2510, 1861, '44932.14', '3116.98'), usagePool(100, 300, 50, '1000', 'not a number'), {}]);
  assert.deepEqual(u, {
    sampledTopPools: 3,
    uniqueTraders24h: 1911,
    swaps24h: 9912,
    buys24h: 7102,
    sells24h: 2810,
    buySharePct: 71.7,
    volume24hUsd: 45932,
    tvlUsd: 3117,
    volumeToTvlRatio: 14.74, // 45,932.14 / 3,116.98: the pools turn over their TVL ~15× a day
  });
  assert.equal(aggregateDexUsage([]).buySharePct, 0);
  assert.equal(aggregateDexUsage([]).volumeToTvlRatio, 0, 'no TVL never divides');
  assert.equal(aggregateDexUsage([usagePool(1, 1, 1, '2000000', '100000')]).volumeToTvlRatio, 20);
});

test('solanaAssetStats: holders, concentration and the busiest DEX', () => {
  const stats = solanaAssetStats(
    { data: { attributes: { holders: { count: 233_529, distribution_percentage: { top_10: '66.2058', rest: '18.844' } } } } },
    [usagePool(10, 10, 5, '100', '1000', 'orca'), usagePool(20, 20, 9, '900', '500', 'raydium-clmm')],
  );
  assert.equal(stats.holdersCount, 233_529);
  assert.equal(stats.top10Pct, 66.2);
  assert.equal(stats.restPct, 18.8);
  assert.equal(stats.topDex, 'raydium-clmm');
  assert.equal(stats.swaps24h, 60);
  assert.equal(stats.uniqueTraders24h, 14);
  const empty = solanaAssetStats(null, []);
  assert.equal(empty.holdersCount, null);
  assert.equal(empty.top10Pct, null);
  assert.equal(empty.topDex, null);
});

function report(dexId: DexSurvivalReport['dexId'], sampleSize: number, alive30: number): DexSurvivalReport {
  const cp = (day: number | null, alive: number) => ({
    label: '', ageLabel: day === null ? 'Today' : `Day ${day}`, day, hoursMin: 744, hoursMax: 1080,
    sampledPools: sampleSize, alivePools: alive, fossilPools: sampleSize - alive,
    survivalRatePct: sampleSize ? Math.round((alive / sampleSize) * 1000) / 10 : 0,
    marginOfErrorPct: 0, medianLiquidityUsd: 0, medianVolume24hUsd: 0,
  });
  return {
    dexId, name: dexId, habitatLabel: 'H', habitatTag: 'T', sampleSize,
    checkpoints: [cp(1, sampleSize), cp(7, alive30), cp(30, alive30), cp(null, alive30)],
    day7RatePct: 0, day30RatePct: sampleSize ? (alive30 / sampleSize) * 100 : 0, todayRatePct: 0, day30MarginPct: 0,
    medianLiquidityUsd: 0, medianVolume24hUsd: 0, aliveExamples: [], fossilExamples: [],
  };
}

function lab(dexes: DexSurvivalReport[]): ExtinctionLabData {
  return {
    generatedAt: '2026-12-02T12:00:00.000Z', cohortLaunchedFrom: '2026-10-18', cohortLaunchedTo: '2026-11-01',
    liquidityThresholdUsd: 1000, activeVolumeThresholdUsd: 100, method: 'Base method.', headlineFinding: '',
    highestSurvivalDex: dexes[0].dexId, lowestSurvivalDex: dexes[0].dexId, dexes, weeklyHistory: [],
    totalSampledPools: dexes.reduce((s, d) => s + d.sampleSize, 0),
  };
}

test('withUsage attaches usage to measured DEXes, notes the method once, and fills the CSV columns', () => {
  const base = lab([report('pump-fun', 60, 6), report('orca', 40, 20)]);
  const usage = aggregateDexUsage([usagePool(30, 10, 25, '5000', '20000')]);
  const withIt = withUsage(base, { orca: usage });
  assert.equal(withIt.dexes[0].usage24h, undefined);
  assert.deepEqual(withIt.dexes[1].usage24h, usage);
  assert.ok(withIt.method.endsWith(USAGE_METHOD));
  assert.equal(withUsage(withIt, { orca: usage }).method, withIt.method, 'idempotent');
  assert.equal(withUsage(base, {}).method, 'Base method.');
  const rows = formatSurvivalCsv(withIt).trimEnd().split('\r\n');
  assert.ok(rows[0].endsWith(',swaps_24h,unique_traders_24h,dex_volume_24h_usd,dex_tvl_usd'));
  assert.ok(rows[1].endsWith(',,,,'), 'pump-fun has no usage: blank, not zero');
  assert.ok(rows[5].endsWith(',40,25,5000,20000'), 'orca row carries its usage');
});

// --- Wallet survival benchmark & PnL guard ---

const worldWithStudy = (day30Pct: number | null): Pick<WorldData, 'survivalStudy'> =>
  ({
    survivalStudy: {
      cohorts: day30Pct === null ? [] : [{ day: 30, sampledPools: 100, survivalRatePct: day30Pct }],
    },
  }) as unknown as Pick<WorldData, 'survivalStudy'>;

test('solanaDay30Benchmark pools the five launchpads, else falls back to the survival study', () => {
  // (6 + 20) alive of (60 + 40) sampled = 26% pooled, not the 30% unweighted mean of 10% and 50%.
  const pooled = solanaDay30Benchmark(worldWithStudy(40), lab([report('pump-fun', 60, 6), report('orca', 40, 20)]));
  assert.deepEqual(pooled, { pct: 26, source: 'launchpads' });
  assert.deepEqual(solanaDay30Benchmark(worldWithStudy(40), null), { pct: 40, source: 'survival-study' });
  assert.equal(solanaDay30Benchmark(worldWithStudy(null), null), null);
});

test('buildSurvivalBenchmark: rate, delta and a plain-spoken summary', () => {
  const b = buildSurvivalBenchmark(41, 32, { pct: 33, source: 'launchpads' })!;
  assert.equal(b.walletSurvivalPct, 78);
  assert.equal(b.deltaPts, 45);
  assert.equal(b.summary, '78% of the 41 tokens you bought still trade, outliving the 33% of Solana launchpad tokens still trading at day 30.');
  const worse = buildSurvivalBenchmark(10, 1, { pct: 33, source: 'survival-study' })!;
  assert.equal(worse.deltaPts, -23);
  assert.match(worse.summary, /below the 33% of Solana launches still trading at day 30/);
  assert.equal(buildSurvivalBenchmark(0, 0, { pct: 33, source: 'launchpads' }), undefined);
  assert.equal(buildSurvivalBenchmark(5, 5, null), undefined);
});

const story = (symbol: string, pnlUsd: number, sellUsd: number) => ({
  symbol, name: symbol, address: `${symbol}addr`, pnlUsd, roiPct: 50, avgBuyUsd: 1, avgSellUsd: 1.5,
  buyUsd: 100, sellUsd, transferFed: false, isDead: false,
});

test('PnL sanity: a profit larger than 115% of what the sells brought in is never the best trade', () => {
  assert.equal(isPnlAnomaly({ pnlUsd: 234_000_000, sellUsd: 50_000 }), true);
  assert.equal(isPnlAnomaly({ pnlUsd: 114, sellUsd: 100 }), false);
  assert.equal(isPnlAnomaly({ pnlUsd: 116, sellUsd: 100 }), true);
  assert.equal(isPnlAnomaly({ pnlUsd: 500, sellUsd: 0 }), false, 'unknown sells: no evidence of a glitch');
  const { best } = pickBestWorst([story('CBBTC', 234_000_000, 50_000), story('BONK', 900, 1_500)]);
  assert.equal(best?.symbol, 'BONK');
  assert.equal(pickBestWorst([story('CBBTC', 234_000_000, 50_000)]).best, null);
});

// --- CSV exports ---

const life = {
  address: 'So1anaWa11et1111111111111111111111111111111',
  generatedAt: '2026-12-02T12:00:00.000Z',
  hatchDate: '2021-09-01',
  hatchEraId: 'cambrian',
  hatchEraName: 'Cambrian',
  daysAlive: 1918,
  firstCreature: { symbol: 'RAY', name: 'Raydium', date: '2021-09-01', priceUsd: 10.5, category: 'defi' },
  erasSurvived: [],
  extinctionsSurvived: 2,
  habitats: [{ category: 'meme', habitatName: 'Meme Plains', tradeCount: 30, sharePct: 75 }],
  primaryHabitatName: 'Meme Plains',
  bestTrade: { symbol: 'BONK', name: 'Bonk', address: 'bonk', pnlUsd: 900, roiPct: 50, roiMode: 'pct', date: '2023-12-01' },
  worstTrade: { symbol: 'WIF, "the hat"', name: 'dogwifhat', address: 'wif', pnlUsd: -200, roiPct: -80, isDead: true, isMinor: false },
  graveyard: { totalBuried: 1, diedWithinWeek: 0, fossils: [{ symbol: 'DEAD', name: 'Dead Coin', address: 'dead', boughtDate: '2024-01-02', athChangePct: -99.9 }] },
  holdStats: { medianHoldDays: 3.5, heldOverMonthPct: 20, totalTrades: 40, busiestMonthTrades: 12, diamondLabel: 'Paper claws' },
  persona: { primary: { id: 'degen', name: 'Tide-pool Degen', score: 0.8123 }, traits: [], scores: [] },
  aliveToday: { totalValueUsd: 1000, holdingsCount: 1, holdings: [{ symbol: 'BONK', name: 'Bonk', address: 'bonk', balanceUsd: 999.999, priceUsd: 0.00002, isFossil: false, isStablecoin: false }] },
  dataCoverage: { tradesCount: 40, transfersCount: 10, windowsScanned: 20, oldestActivityDate: '2021-09-01' },
  survivalBenchmark: buildSurvivalBenchmark(41, 32, { pct: 33, source: 'launchpads' }),
} as unknown as WalletLife;

test('formatWalletCsv: RFC 4180 long format with every story section', () => {
  const csv = formatWalletCsv(life);
  assert.ok(csv.endsWith('\r\n'));
  const rows = csv.trimEnd().split('\r\n');
  assert.equal(rows[0], WALLET_CSV_HEADER.join(','));
  const sections = new Set(rows.slice(1).map((r) => r.split(',')[0]));
  for (const s of ['profile', 'hold_stats', 'trade', 'habitat', 'holding', 'graveyard', 'survival_benchmark']) assert.ok(sections.has(s), s);
  assert.ok(rows.includes('trade,best,BONK,bonk,2023-12-01,900,usd,roi 50%'));
  assert.ok(rows.includes('trade,worst,"WIF, ""the hat""",wif,,-200,usd,"roi -80%, token dead"'));
  assert.ok(rows.includes('holding,Bonk,BONK,bonk,,1000,usd,alive'));
  assert.ok(rows.some((r) => r.startsWith('survival_benchmark,wallet_survival_pct,,,,78,pct,32 of 41 tokens alive')));
  // Without the optional benchmark the export still works.
  const { survivalBenchmark: _drop, ...older } = life;
  assert.ok(!formatWalletCsv(older as WalletLife).includes('survival_benchmark'));
});

const offAsset = (symbol: string, share: number, time: number): OffHoursAsset => ({
  coinId: `${symbol.toLowerCase()}-xstock`, symbol, name: symbol, priceUsd: 150, marketCapUsd: 1.4e8,
  offHoursMoveSharePct: share, offHoursTimeSharePct: time, offHoursAvgAbsMovePct: 0.2, nyseOpenAvgAbsMovePct: 0.3,
  biggestOffHoursMovePct: -2.1, biggestOffHoursMoveAt: '2026-11-29T03:00:00.000Z', hourlyPoints: [],
});

const rwa: RwaBiomeData = {
  generatedAt: '2026-12-02T12:00:00.000Z',
  method: 'm',
  headlineFinding: '',
  tradfiScale: buildTradfiScale([{ id: 'tokenized-stock', market_cap: 2.8e9 }], null),
  offHours: [offAsset('NVDAx', 61.4, 76.2)],
  solanaAssets: [
    {
      coinId: 'nvidia-xstock', symbol: 'NVDAx', name: 'NVIDIA xStock', mint: 'Xsc9', kind: 'xstock', marketCapUsd: 1.4e8,
      holdersCount: 233_529, top10Pct: 66.2, restPct: 18.8, uniqueTraders24h: 9531, swaps24h: 59656,
      dexVolume24hUsd: 8_000_000, dexLiquidityUsd: 3_200_000, topDex: 'raydium-clmm', poolsSampled: 20,
    },
  ],
  goldHistory90d: [{ date: '2026-12-01', marketCapUsd: 5e9 }],
  totalTrackedIssuers: 34,
  featuredIssuers: ['Backed (xStocks)'],
};

test('rwaHeadline and formatRwaCsv come straight from the computed numbers', () => {
  assert.equal(
    rwaHeadline(rwa.tradfiScale, rwa.offHours),
    'Tokenized stocks are 0.0047% of US equities, and $NVDAx kept trading through the 76% of hours the NYSE was closed (0.20%/hr off-hours vs 0.30%/hr in session).',
  );
  assert.equal(rwaHeadline([], []), 'Real-world asset data is unavailable right now.');
  const rows = formatRwaCsv(rwa).trimEnd().split('\r\n');
  assert.equal(rows[0], RWA_CSV_HEADER.join(','));
  assert.ok(rows.includes('off_hours,nvdax-xstock,NVDAx,off_hours_move_share_pct,61.4,pct,CoinGecko,2026-12-02T12:00:00.000Z'));
  assert.ok(rows.includes('tradfi_scale,equities,,share_pct,0.0047,pct,CoinGecko,2026-12-02T12:00:00.000Z'));
  assert.ok(rows.includes('solana_adoption,nvidia-xstock,NVDAx,holders_count,233529,count,CoinGecko,2026-12-02T12:00:00.000Z'));
  assert.ok(rows.some((r) => r.startsWith('tradfi_scale,equities,,tradfi_usd,60000000000000,usd,"SIFMA')));
  assert.ok(rows.includes('gold_history,gold,XAU,market_cap_usd:2026-12-01,5000000000,usd,CoinGecko,2026-12-02T12:00:00.000Z'));
});

test('dailyLast keeps the last sample of each UTC day, oldest first', () => {
  const d = dailyLast([
    [utc('2026-12-02T01:00:00Z'), 3],
    [utc('2026-12-01T01:00:00Z'), 1],
    [utc('2026-12-01T23:00:00Z'), 2],
  ]);
  assert.deepEqual(d, [{ date: '2026-12-01', marketCapUsd: 2 }, { date: '2026-12-02', marketCapUsd: 3 }]);
});

// --- Dispatch: outliers never headline ---

test('dispatch: a >25% category jump is kept with a note but never headlines', () => {
  const sectors = buildSectorPulse([
    { id: 'real-world-assets-rwa', name: 'Real World Assets (RWA)', market_cap: 70e9, market_cap_change_24h: 68.8, volume_24h: 1e9 },
    { id: 'solana-meme-coins', name: 'Solana Meme', market_cap: 10e9, market_cap_change_24h: -4.2, volume_24h: 1e9 },
    { id: 'depin', name: 'DePIN', market_cap: 10e9, market_cap_change_24h: 2.1, volume_24h: 1e9 },
  ]);
  const rwaRow = sectors.find((s) => s.id === 'real-world-assets-rwa')!;
  assert.equal(rwaRow.change24hPct, 68.8, 'the raw CoinGecko figure stays visible');
  assert.match(rwaRow.outlierNote ?? '', /constituents changed/);
  assert.equal(sectors.find((s) => s.id === 'depin')!.outlierNote, undefined);
  assert.equal(headlineMover(sectors)?.id, 'solana-meme-coins');
  assert.equal(headlineMover(sectors.filter((s) => s.outlierNote)), undefined);
  assert.equal(ORGANIC_MOVE_MAX_PCT, 25);
});

test('dispatch: First Cities bullet reads the RWA numbers', () => {
  assert.equal(
    rwaBullet(rwa),
    `First Cities: ${rwaHeadline(rwa.tradfiScale, rwa.offHours)}`,
  );
  assert.equal(rwaBullet(null), null);
});

test('rwaHeadline never frames a below-baseline off-hours share as a surprise', () => {
  const scale = buildTradfiScale([{ id: 'tokenized-stock', market_cap: 2.8e9 }], null);
  for (const [move, time, off, open] of [[72, 85, 0.41, 0.92], [91, 76, 0.9, 0.3]] as const) {
    const lead = { ...offAsset('NVDAx', move, time), offHoursAvgAbsMovePct: off, nyseOpenAvgAbsMovePct: open };
    const h = rwaHeadline(scale, [lead]);
    assert.doesNotMatch(h, /\byet\b/i, h);
    assert.ok(h.includes(`${time}% of hours the NYSE was closed`), h);
    assert.ok(h.includes(`${off.toFixed(2)}%/hr off-hours vs ${open.toFixed(2)}%/hr in session`), h);
  }
  assert.equal(rwaHeadline([], [offAsset('NVDAx', 61.4, 76.2)]), '$NVDAx kept trading through the 76% of hours the NYSE was closed (0.20%/hr off-hours vs 0.30%/hr in session).');
});

test('tiny TradFi shares are always four decimals, everywhere they are written', () => {
  assert.equal(roundSharePct(0.004667), 0.0047);
  assert.equal(roundSharePct(0.00471), 0.0047);
  assert.equal(roundSharePct(1.2953), 1.3);
  assert.equal(fmtSharePct(0.00468), '0.0047%');
  assert.equal(fmtSharePct(0.0016), '0.0016%');
  assert.equal(fmtSharePct(0.0001), '0.0001%');
  assert.equal(fmtSharePct(1.2953), '1.3%');
  const shared = /0\.00\d+%/g;
  const quoted = [rwaHeadline(rwa.tradfiScale, rwa.offHours), rwaBullet(rwa)!].flatMap((t) => t.match(shared) ?? []);
  assert.deepEqual([...new Set(quoted)], ['0.0047%']);
});
