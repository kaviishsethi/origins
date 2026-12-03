// Offline tests for the Extinction Lab and the Weekly Field Dispatch. No API key, no network: every pool
// and category here is synthetic, so the survival rules, CSV and dispatch wording are tested, not CoinGecko.

import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import {
  ACTIVE_VOLUME_USD,
  activeDays,
  assembleLab,
  buildCohortWaves,
  buildDexReport,
  buildGraduationBridge,
  CHECKPOINT_RULES,
  CSV_HEADER,
  csvField,
  DEXES,
  evaluateCohort,
  formatSurvivalCsv,
  historyPointFor,
  isActiveAtCheckpoint,
  isAliveToday,
  isEstablishedAsset,
  launchDayBands,
  launchDayCut,
  launchDayVolume,
  LIQUIDITY_USD,
  marginOfErrorPct,
  mondayOf,
  pickCohort,
  rankDexes,
  readHistory,
  recordWeeklySnapshot,
  toMeasuredPool,
  upsertWeeklyHistory,
  PROTOCOL_USAGE_METHOD,
  USAGE_METHOD,
  withUsage,
} from '../src/extinction.ts';
import {
  aggregateProtocolTotals,
  dexBucketOf,
  seriesByDate,
  tvlByDate,
  withDefiHistory,
  withProtocolTotals,
} from '../src/defillama.ts';
import type { RawLlamaProtocol } from '../src/defillama.ts';
import type { MeasuredPool, RawLabPool } from '../src/extinction.ts';
import { ATTRIBUTION, buildFieldDispatch, buildSectorPulse } from '../src/dispatch.ts';
import { CHAPTERS, ERA_THRESHOLDS } from '../../shared/eras.ts';
import type { DetectedEra, DexId, DexUsage24h, ExtinctionHistoryPoint, ExtinctionLabData, WorldData } from '../../shared/types.ts';

const NOW = Date.parse('2026-12-02T12:00:00Z'); // a Wednesday

let seq = 0;
/** A pool that traded `volume` on each of `activeDays` (days since launch), with today's live numbers. */
function pool(activeDays: number[], today: { reserve: number; vol24h: number }, volume = 1_500): MeasuredPool {
  seq++;
  return {
    address: `Pool${seq}`,
    name: `TOK${seq} / SOL`,
    baseSymbol: `TOK${seq}`,
    createdAt: new Date(NOW - (35 + (seq % 5)) * 86_400_000).toISOString(),
    reserveUsd: today.reserve,
    volume24hUsd: today.vol24h,
    priceUsd: 0.001,
    volumeByDay: new Map(activeDays.map((d) => [d, volume])),
  };
}

const DEAD = { reserve: 50, vol24h: 0 };
const ALIVE = { reserve: 20_000, vol24h: 2_000 };
/** Sustained life: active on launch, inside the day-7 window and the day-30 window, 5+ days in all. */
const SUSTAINED = [0, 1, 2, 7, 30];

function cohortOf(spec: { day30: number; today: number; day1Only: number; never: number }): MeasuredPool[] {
  return [
    ...Array.from({ length: spec.today }, () => pool([...SUSTAINED, 34], ALIVE)),
    ...Array.from({ length: spec.day30 - spec.today }, () => pool(SUSTAINED, DEAD)),
    ...Array.from({ length: spec.day1Only }, () => pool([0, 1], DEAD)),
    ...Array.from({ length: spec.never }, () => pool([0], DEAD, 50)),
  ];
}

test('cohort survival: the same pools are measured at day 1, 7, 30 and today', () => {
  const pools = cohortOf({ day30: 6, today: 3, day1Only: 4, never: 10 }); // n = 20
  const [d1, d7, d30, today] = evaluateCohort(pools);
  assert.deepEqual(
    [d1, d7, d30, today].map((c) => [c.ageLabel, c.sampledPools, c.alivePools, c.fossilPools]),
    [
      ['Day 1', 20, 10, 10],
      ['Day 7', 20, 6, 14],
      ['Day 30', 20, 6, 14],
      ['Today', 20, 3, 17],
    ],
  );
  assert.equal(d1.survivalRatePct, 50);
  assert.equal(d30.survivalRatePct, 30);
  assert.equal(today.survivalRatePct, 15);
  assert.equal(today.medianLiquidityUsd, 20_000);
});

test('checkpoints need sustained activity in their window, never one stray trade weeks later', () => {
  const alive = (p: MeasuredPool): boolean[] => evaluateCohort([p]).slice(0, 3).map((c) => c.alivePools === 1);
  // The old bug: dead for weeks, one bot swap on day 35, and it counted as alive on day 1, 7 AND 30.
  assert.deepEqual(alive(pool([0, 35], DEAD)), [true, false, false]);
  // Three active days including day 35, one of them inside the day-30 window: still not a day-30 survivor.
  const fluke = pool([0, 29, 35], DEAD);
  assert.deepEqual(alive(fluke), [true, false, false]);
  assert.equal(isActiveAtCheckpoint(fluke, 30), false);
  // Day 7 needs a trade on day 6–8 AND 3+ active days by day 8.
  assert.equal(isActiveAtCheckpoint(pool([0, 7], DEAD), 7), false);
  assert.equal(isActiveAtCheckpoint(pool([0, 1, 7], DEAD), 7), true);
  assert.equal(isActiveAtCheckpoint(pool([0, 1, 2, 3, 5, 9], DEAD), 7), false, 'quiet through days 6–8');
  // Day 30 needs a trade on day 28–32 AND 5+ active days by day 32.
  assert.equal(isActiveAtCheckpoint(pool([0, 1, 2, 7, 32], DEAD), 30), true);
  assert.equal(isActiveAtCheckpoint(pool([0, 1, 2, 7, 27, 33], DEAD), 30), false, 'outside the window');
  assert.deepEqual(CHECKPOINT_RULES[30], { from: 28, to: 32, minActiveDays: 5 });
  // Day 1: launch day or the day after.
  assert.equal(isActiveAtCheckpoint(pool([1], DEAD), 1), true);
  assert.equal(isActiveAtCheckpoint(pool([2], DEAD), 1), false);
});

test('a day counts as active only with $1,000+ traded', () => {
  assert.equal(ACTIVE_VOLUME_USD, 1_000);
  assert.equal(LIQUIDITY_USD, 10_000);
  assert.equal(isActiveAtCheckpoint(pool([0, 1], DEAD, 999.99), 1), false);
  assert.equal(isActiveAtCheckpoint(pool([0, 1], DEAD, 1_000), 1), true);
  assert.equal(activeDays(pool([0, 1, 2, 40], DEAD, 1_000)), 4);
  assert.equal(activeDays(pool([0, 1, 2, 40], DEAD, 1_000), 0, 8), 3);
});

test('95% margin of error is 1.96·√(p(1−p)/n), in points', () => {
  assert.equal(marginOfErrorPct(0.5, 60), Math.round(1.96 * Math.sqrt(0.25 / 60) * 1000) / 10);
  assert.equal(marginOfErrorPct(0.5, 60), 12.7);
  assert.equal(marginOfErrorPct(0.1, 100), 5.9);
  assert.equal(marginOfErrorPct(0, 60), 0);
  assert.equal(marginOfErrorPct(0.3, 0), 0);
  const [, , d30] = evaluateCohort(cohortOf({ day30: 6, today: 3, day1Only: 4, never: 10 }));
  assert.equal(d30.marginOfErrorPct, marginOfErrorPct(0.3, 20));
});

test('alive today needs $10,000+ liquidity and $1,000+ of 24 h volume; dust and zombies are dead', () => {
  assert.equal(isAliveToday(pool([0, 34], { reserve: 250_000, vol24h: 0 })), false);
  assert.equal(isAliveToday(pool([0, 34], { reserve: 250_000, vol24h: 999.99 })), false);
  assert.equal(isAliveToday(pool([0, 34], { reserve: 9_999, vol24h: 50_000 })), false);
  assert.equal(isAliveToday(pool([0, 34], { reserve: 5_000, vol24h: 2_000 })), false, 'the old $1k line let this dust pass');
  assert.equal(isAliveToday(pool([0, 34], { reserve: 10_000, vol24h: 1_000 })), true);
});

test('established tokens and xStocks are counted as secondary pools', () => {
  for (const sym of ['SOL', 'usdc', 'TSLA', 'TSLAx', 'NVDAx', 'SPYx', 'ONYC', 'WIF']) assert.equal(isEstablishedAsset(sym), true, sym);
  for (const sym of ['TOK1', 'PEPEX', 'X', 'SOLANA']) assert.equal(isEstablishedAsset(sym), false, sym);
  const named = (baseSymbol: string): MeasuredPool => ({ ...pool([0], DEAD), baseSymbol });
  const report = buildDexReport(DEXES[3], [named('TSLAx'), named('SOL'), named('META'), named('NEWCOIN'), pool([0], DEAD)]);
  assert.equal(report.establishedAssetPools, 3);
  assert.equal(buildDexReport(DEXES[0], [pool([0], DEAD)]).establishedAssetPools, 0);
});

test('dex report: alive examples by 24 h volume, fossils newest first, at most 5 each', () => {
  const pools = [
    ...[1_300, 9_000, 1_200, 1_400, 1_700, 5_000].map((v) => pool([0, 30], { reserve: 20_000, vol24h: v })),
    ...Array.from({ length: 7 }, () => pool([0], DEAD)),
  ];
  const report = buildDexReport(DEXES[0], pools);
  assert.equal(report.sampleSize, 13);
  assert.deepEqual(report.aliveExamples.map((p) => p.volume24hUsd), [9_000, 5_000, 1_700, 1_400, 1_300]);
  assert.equal(report.fossilExamples.length, 5);
  const created = report.fossilExamples.map((p) => Date.parse(p.createdAt));
  assert.deepEqual(created, [...created].sort((a, b) => b - a));
  assert.ok(report.fossilExamples.every((p) => !p.aliveToday));
  assert.equal(report.habitatLabel, 'Hatchery');
});

test('cohort picking round-robins slices, dedupes addresses and caps at the target', () => {
  const raw = (a: string): RawLabPool => ({ attributes: { address: a } });
  const full = (p: string): RawLabPool[] => Array.from({ length: 20 }, (_, i) => raw(`${p}${i}`));
  assert.equal(pickCohort([full('a'), full('b'), full('c'), full('d')]).length, 60);
  // A thin slice is topped up from the others, and duplicates across slices count once.
  const picked = pickCohort([full('a'), [raw('a0'), raw('x')], [], full('d')], 60);
  const addresses = picked.map((p) => p.attributes?.address);
  assert.equal(new Set(addresses).size, addresses.length);
  assert.equal(picked.length, 41); // 20 + 1 new ('x') + 20
  assert.equal(pickCohort([[raw('a')], []]).length, 1);
});

test('OHLCV candles fold into days since launch', () => {
  const created = Date.parse('2026-10-25T18:00:00Z');
  const day = (iso: string): number => Date.parse(iso) / 1000;
  const p = toMeasuredPool(
    { attributes: { address: 'A', name: 'WIF / SOL', pool_created_at: '2026-10-25T18:00:00Z', reserve_in_usd: '1234.5', volume_usd: { h24: '99' } } },
    [
      [day('2026-10-24T00:00:00Z'), 1_000], // before launch: ignored
      [day('2026-10-25T00:00:00Z'), 300],
      [day('2026-11-24T00:00:00Z'), 150],
    ],
  );
  assert.ok(p);
  assert.equal(p.baseSymbol, 'WIF');
  assert.deepEqual([...p.volumeByDay], [[0, 300], [30, 150]]);
  assert.equal(p.createdAt, new Date(created).toISOString());
  assert.equal(isAliveToday(p), false); // $1,234 of liquidity and $99 in 24 h: dust
});

function labFixture(history: ExtinctionHistoryPoint[] = []): ExtinctionLabData {
  const specs: Record<DexId, { day30: number; today: number; day1Only: number; never: number }> = {
    'pump-fun': { day30: 2, today: 1, day1Only: 8, never: 50 },
    pumpswap: { day30: 12, today: 9, day1Only: 20, never: 28 },
    raydium: { day30: 15, today: 10, day1Only: 15, never: 30 },
    meteora: { day30: 20, today: 12, day1Only: 10, never: 30 },
    orca: { day30: 27, today: 18, day1Only: 10, never: 23 },
  };
  const reports = DEXES.map((meta) => buildDexReport(meta, cohortOf(specs[meta.id])));
  return assembleLab(reports, NOW, history);
}

test('lab ranks by day-30 survival and states both ends with margins', () => {
  const lab = labFixture();
  assert.equal(lab.highestSurvivalDex, 'orca');
  assert.equal(lab.lowestSurvivalDex, 'pump-fun');
  assert.equal(lab.totalSampledPools, 300);
  assert.equal(lab.cohortLaunchedFrom, '2026-10-18');
  assert.equal(lab.cohortLaunchedTo, '2026-11-01');
  assert.equal(
    lab.headlineFinding,
    'Of 300 GeckoTerminal-indexed pools launched 31–45 days ago, Orca kept 45% trading $1,000+/day at day 30; Pump.fun kept 3%.',
  );
  assert.ok(lab.headlineFinding.split(/\s+/).length <= 22, 'the headline stays one breath long');
  // The method states both rules and both sampling biases in plain words.
  assert.match(lab.method, /\$1,000\+ traded/);
  assert.match(lab.method, /\$10,000\+ liquidity and \$1,000\+ volume in the last 24 h/);
  assert.match(lab.method, /Day 30: active on a day 28–32 and on 5\+ days since launch/);
  assert.match(lab.method, /Pump\.fun bonding curves fail before they are ever indexed/);
  assert.match(lab.method, /Meteora and Orca samples also include secondary pools for established tokens and xStocks/);
  assert.doesNotMatch(lab.method, /or later/);
  // Venues whose sample holds secondary pools are named in the headline itself.
  const withSecondary = assembleLab(
    lab.dexes.map((d) => (d.dexId === 'orca' ? { ...d, establishedAssetPools: 14 } : d.dexId === 'meteora' ? { ...d, establishedAssetPools: 9 } : d)),
    NOW,
    [],
  );
  assert.match(withSecondary.headlineFinding, / Orca \(14\) and Meteora \(9\) samples include secondary pools for established tokens and xStocks, not new launches\.$/);
  // Margins and cohort dates stay in the structured fields.
  assert.equal(lab.dexes.find((d) => d.dexId === 'orca')!.day30MarginPct, 12.6);
  // Unmeasured DEXes never win or lose the ranking.
  const empty = buildDexReport(DEXES[2], []);
  assert.deepEqual(rankDexes([empty, ...lab.dexes]).map((r) => r.dexId), ['orca', 'meteora', 'raydium', 'pumpswap', 'pump-fun']);
});

test('lab flags a ranking whose gap is inside the 95% margins', () => {
  const close = DEXES.slice(0, 2).map((meta, i) => buildDexReport(meta, cohortOf({ day30: 10 + i, today: 5, day1Only: 0, never: 30 })));
  const h = assembleLab(close, NOW, []).headlineFinding;
  assert.match(h, / Provisional: the gap is inside the 95% margins\.$/);
  assert.ok(h.split(/\s+/).length <= 30, h);
});

test('CSV export is RFC 4180: header, CRLF rows, quoting and escaping', () => {
  const lab = labFixture();
  const csv = formatSurvivalCsv(lab);
  assert.ok(csv.endsWith('\r\n'));
  const rows = csv.trimEnd().split('\r\n');
  assert.equal(rows[0], CSV_HEADER.join(','));
  assert.equal(rows[0], 'dex_id,dex_name,cohort_from,cohort_to,sample_size,checkpoint,alive_pools,fossil_pools,survival_rate_pct,margin_of_error_95_pct,median_liquidity_usd,median_volume_24h_usd,generated_at,swaps_24h,unique_traders_24h,dex_volume_24h_usd,dex_tvl_usd');
  assert.equal(rows.length, 1 + 5 * 4);
  assert.equal(rows[3], 'pump-fun,Pump.fun,2026-10-18,2026-11-01,60,Day 30,2,58,3.3,4.5,10025,0,2026-12-02T12:00:00.000Z,,,,');
  assert.equal(csvField('plain'), 'plain');
  assert.equal(csvField('a,b'), '"a,b"');
  assert.equal(csvField('say "hi"'), '"say ""hi"""');
  assert.equal(csvField('two\nlines'), '"two\nlines"');
  const weird = { ...lab, dexes: [{ ...lab.dexes[0], name: 'Pump, "fun"' }] };
  assert.match(formatSurvivalCsv(weird).split('\r\n')[1], /^pump-fun,"Pump, ""fun""",2026/);
});

test('cohort waves: 14d and 60d use the alive-today rule, the core 30d wave reuses the n = 60 cohort', () => {
  const zombie = { reserve: 50_000, vol24h: 99 }; // locked liquidity, no trading: dead
  const recent = [
    ...Array.from({ length: 10 }, () => pool([], ALIVE)),
    ...Array.from({ length: 5 }, () => pool([], zombie)),
    ...Array.from({ length: 25 }, () => pool([], DEAD)),
  ];
  const lab = labFixture();
  const waves = buildCohortWaves(lab.dexes, { 'recent-14d': { 'pump-fun': [...recent, recent[0]] } }, NOW);
  assert.deepEqual(waves.map((w) => w.id), ['recent-14d', 'core-30d']); // the empty 60d wave is left out
  const [r, core] = waves;
  assert.equal(r.label, '14–21 days old');
  assert.equal(r.launchedFrom, '2026-11-11');
  assert.equal(r.launchedTo, '2026-11-18');
  assert.deepEqual(r.dexes, [
    // 40 unique pools (the duplicate counts once); 10 alive → 25% ± 1.96·√(.25·.75/40) = 13.4 pts.
    { dexId: 'pump-fun', dexName: 'Pump.fun', sampleSize: 40, aliveToday: 10, aliveTodayPct: 25, marginPct: 13.4, medianVolume24hUsd: 0 },
  ]);
  assert.equal(core.launchedFrom, lab.cohortLaunchedFrom);
  const orca = core.dexes.find((d) => d.dexId === 'orca')!;
  const orcaReport = lab.dexes.find((d) => d.dexId === 'orca')!;
  assert.deepEqual(orca, {
    dexId: 'orca',
    dexName: 'Orca',
    sampleSize: 60,
    aliveToday: 18,
    aliveTodayPct: orcaReport.todayRatePct,
    marginPct: marginOfErrorPct(0.3, 60),
    medianVolume24hUsd: orcaReport.medianVolume24hUsd,
  });
  // The lab always carries the core wave; with no extra waves the method and CSV are unchanged.
  assert.deepEqual(lab.cohortWaves?.map((w) => w.id), ['core-30d']);
  assert.doesNotMatch(lab.method, /comparison waves/);
  assert.equal(buildCohortWaves([], {}, NOW).length, 0);
});

test('CSV appends one alive-today row per DEX for the 14d and 60d waves', () => {
  const base = labFixture();
  const veteran = [pool([], ALIVE), pool([], DEAD)];
  const lab = assembleLab(base.dexes, NOW, [], { 'veteran-60d': { orca: veteran } });
  assert.match(lab.method, /comparison waves/);
  const rows = formatSurvivalCsv(lab).trimEnd().split('\r\n');
  assert.equal(rows.length, 1 + 5 * 4 + 1);
  assert.equal(rows[21], 'orca,Orca,2026-09-18,2026-10-03,2,Today (60d wave),1,1,50,69.3,,1000,2026-12-02T12:00:00.000Z,,,,');
});

function usage(volume: number, swaps: number, traders: number): DexUsage24h {
  return { sampledTopPools: 20, uniqueTraders24h: traders, swaps24h: swaps, buys24h: swaps / 2, sells24h: swaps / 2, buySharePct: 50, volume24hUsd: volume, tvlUsd: 0 };
}

test('graduation bridge: exact ratios of PumpSwap over Pump.fun and a summary of only those numbers', () => {
  const lab = withUsage(labFixture(), {
    'pump-fun': usage(1_000_000, 50_000, 4_000),
    pumpswap: usage(39_400_000, 905_000, 15_000),
  });
  const b = lab.graduationBridge!;
  assert.deepEqual(
    { ...b, summary: undefined },
    {
      fromDexId: 'pump-fun',
      toDexId: 'pumpswap',
      fromDay30Pct: 3.3,
      toDay30Pct: 20,
      fromAliveTodayPct: 1.7,
      toAliveTodayPct: 15,
      volumeMultiple: 39, // 39.4 → whole above 10×
      swapsMultiple: 18, // 18.1
      tradersMultiple: 3.8, // 3.75 → one decimal below 10×
      summary: undefined,
    },
  );
  assert.equal(
    b.summary,
    'Pump.fun launches: 3% still trading at day 30, 2% alive today. PumpSwap launches: 20% and 15%. ' +
      "PumpSwap's top pools carry 39× the 24 h volume, 18× the swaps and 3.8× the traders of Pump.fun's.",
  );
  // No usage: multiples are null and the summary states survival only.
  const bare = buildGraduationBridge(labFixture().dexes)!;
  assert.equal(bare.volumeMultiple, null);
  assert.equal(bare.summary, 'Pump.fun launches: 3% still trading at day 30, 2% alive today. PumpSwap launches: 20% and 15%.');
  // A zero side never divides; an unsampled side drops the bridge.
  assert.equal(buildGraduationBridge(withUsage(labFixture(), { 'pump-fun': usage(0, 0, 0), pumpswap: usage(5, 5, 5) }).dexes)!.swapsMultiple, null);
  assert.equal(buildGraduationBridge(labFixture().dexes.filter((d) => d.dexId !== 'pumpswap')), undefined);
});

// --- DeFiLlama: protocol-wide volume and fees (live 2026-12-02 shapes, trimmed) ---

const LLAMA_DEXS: RawLlamaProtocol[] = [
  { name: 'pump.fun', total24h: 95_362_952, total7d: 667_557_036, total30d: 3_016_602_594 },
  { name: 'pump.fun Mobile App', total24h: 9_953_606, total7d: 91_556_937, total30d: 346_763_545 },
  { name: 'copypump', total24h: 95, total7d: 1_124, total30d: 18_014 },
  { name: 'PumpSwap', total24h: 155_576_964, total7d: 986_658_814, total30d: 5_524_531_524 },
  { name: 'Raydium AMM', total24h: 150_679_964, total7d: 910_597_989, total30d: 4_451_314_716 },
  { name: 'LaunchLab', total24h: 6_904_190, total7d: 20_747_988, total30d: 159_972_056 },
  { name: 'Meteora DLMM', total24h: 139_308_707, total7d: 689_688_092, total30d: 4_129_156_594 },
  { name: 'Meteora DAMM V2', total24h: 4_727_541, total7d: 29_932_652, total30d: 183_355_099 },
  { name: 'Meteora DAMM V1', total24h: 907_336, total7d: 5_797_326, total30d: 27_228_224 },
  { name: 'Meteora Dynamic Bonding Curve', total24h: 3_426_097, total7d: 21_309_679, total30d: 143_682_390 },
  { name: 'Orca DEX', total24h: 186_881_552, total7d: 1_122_442_395, total30d: 6_228_683_454 },
  { name: 'Orca Wavebreak', total24h: 0, total7d: 0, total30d: 8.58 },
  { name: 'Jupiter Perpetual Exchange', total24h: 500_000_000 },
];
const LLAMA_FEES: RawLlamaProtocol[] = [
  { name: 'pump.fun', total24h: 1_190_897, total30d: 38_260_569 },
  { name: 'pump.fun Mobile App', total24h: 68_722, total30d: 1_946_822 },
  { name: 'PumpSwap', total24h: 1_519_124, total30d: 54_050_310 },
  { name: 'Raydium AMM', total24h: 298_846, total30d: 7_900_919 },
  { name: 'LaunchLab', total24h: 108_480, total30d: 2_815_318 },
  { name: 'Orca DEX', total24h: 149_040, total30d: 4_840_982 },
  { name: 'Meteora DLMM', total24h: 347_056, total30d: 13_708_572 },
  { name: 'Lido', total24h: 9_999_999, total30d: 9_999_999 },
];

test('DeFiLlama buckets: every pool type per DEX, never the Pump.fun app, copycats or other protocols', () => {
  assert.equal(dexBucketOf('pump.fun'), 'pump-fun');
  assert.equal(dexBucketOf('pump.fun Mobile App'), null, 'a frontend routing the same trades would double-count');
  assert.equal(dexBucketOf('copypump'), null);
  assert.equal(dexBucketOf('PumpSwap'), 'pumpswap');
  for (const n of ['Raydium AMM', 'Raydium CLMM', 'Raydium CPMM', 'LaunchLab']) assert.equal(dexBucketOf(n), 'raydium', n);
  for (const n of ['Meteora DLMM', 'Meteora DAMM V1', 'Meteora DAMM V2', 'Meteora Dynamic Bonding Curve']) assert.equal(dexBucketOf(n), 'meteora', n);
  for (const n of ['Orca DEX', 'Orca Wavebreak']) assert.equal(dexBucketOf(n), 'orca', n);
  assert.equal(dexBucketOf('Jupiter Perpetual Exchange'), null);

  const t = aggregateProtocolTotals(LLAMA_DEXS, LLAMA_FEES);
  assert.deepEqual(Object.keys(t).sort(), ['meteora', 'orca', 'pump-fun', 'pumpswap', 'raydium']);
  assert.deepEqual(t['pump-fun'], {
    protocolVolume24hUsd: 95_362_952,
    protocolVolume7dUsd: 667_557_036,
    protocolVolume30dUsd: 3_016_602_594,
    protocolFees24hUsd: 1_190_897,
    protocolFees7dUsd: 0, // the fixture has no 7 d fee total
    protocolFees30dUsd: 38_260_569,
    effectiveFeeRatePct: 1.25,
  });
  assert.equal(t.raydium!.protocolVolume24hUsd, 150_679_964 + 6_904_190, 'Raydium AMM + LaunchLab');
  assert.equal(t.raydium!.protocolFees24hUsd, 298_846 + 108_480);
  assert.equal(t.meteora!.protocolVolume24hUsd, 139_308_707 + 4_727_541 + 907_336 + 3_426_097, 'DLMM + DAMM V2 + V1 + DBC');
  assert.equal(t.meteora!.protocolVolume30dUsd, 4_129_156_594 + 183_355_099 + 27_228_224 + 143_682_390);
  assert.equal(t.orca!.protocolVolume24hUsd, 186_881_552);
  assert.equal(t.orca!.effectiveFeeRatePct, 0.08, '149,040 / 186,881,552');
  assert.equal(t.pumpswap!.effectiveFeeRatePct, 0.98);
  // A DEX with fees but no volume is not invented; zero volume means a 0% rate, never a division.
  assert.deepEqual(aggregateProtocolTotals([], LLAMA_FEES), {});
  const quiet = aggregateProtocolTotals([{ name: 'Orca DEX', total24h: 0, total30d: 10 }], [{ name: 'Orca DEX', total24h: 5 }]);
  assert.equal(quiet.orca!.effectiveFeeRatePct, 0);
  // Malformed numbers count as zero.
  assert.equal(aggregateProtocolTotals([{ name: 'PumpSwap', total24h: null, total30d: Number.NaN }], []).pumpswap, undefined);
});

test('DeFiLlama totals ride on top-pool usage; the method cites both sources only when both are present', () => {
  const totals = aggregateProtocolTotals(LLAMA_DEXS, LLAMA_FEES);
  const pool = usage(2_400_000, 50_000, 4_000);
  const merged = withProtocolTotals(pool, totals['pump-fun']);
  assert.equal(merged.volume24hUsd, 2_400_000, 'the top-20 pool sum is kept, never overwritten');
  assert.equal(merged.protocolVolume24hUsd, 95_362_952);
  assert.equal(withProtocolTotals(pool, undefined), pool);

  const coingeckoOnly = withUsage(labFixture(), { 'pump-fun': pool });
  assert.ok(coingeckoOnly.method.endsWith(USAGE_METHOD));
  assert.doesNotMatch(coingeckoOnly.method, /DeFiLlama/);
  const both = withUsage(labFixture(), { 'pump-fun': merged });
  assert.ok(both.method.endsWith(USAGE_METHOD + PROTOCOL_USAGE_METHOD));
  assert.match(both.method, /CoinGecko/);
  // Re-attaching usage to an already-annotated lab never repeats either sentence.
  assert.equal(withUsage(both, { 'pump-fun': merged }).method, both.method);
});

test('graduation bridge: protocol-wide volume (1.6×, not the top-20 39×) and combined fees', () => {
  const totals = aggregateProtocolTotals(LLAMA_DEXS, LLAMA_FEES);
  const lab = withUsage(labFixture(), {
    'pump-fun': withProtocolTotals(usage(1_000_000, 50_000, 4_000), totals['pump-fun']),
    pumpswap: withProtocolTotals(usage(39_400_000, 905_000, 15_000), totals.pumpswap),
  });
  const b = lab.graduationBridge!;
  assert.equal(b.volumeMultiple, 1.6, '155.6M / 95.4M');
  assert.equal(b.feesMultiple, 1.3, '1.52M / 1.19M');
  assert.equal(b.combinedFees24hUsd, 1_190_897 + 1_519_124);
  assert.equal(b.combinedFees30dUsd, 38_260_569 + 54_050_310);
  assert.equal(b.swapsMultiple, 18, 'swaps and traders stay top-pool microstructure');
  assert.equal(b.tradersMultiple, 3.8);
  assert.equal(
    b.summary,
    'Pump.fun launches: 3% still trading at day 30, 2% alive today. PumpSwap launches: 20% and 15%. ' +
      "Across all their pools, PumpSwap trades 1.6× Pump.fun's 24 h volume ($156M vs $95M) and earns 1.3× its fees. " +
      'Together they earned $2.7M in fees in 24 h and $92M over 30 days. ' +
      "PumpSwap's top pools carry 18× the swaps and 3.8× the traders of Pump.fun's.",
  );
  // One side without DeFiLlama: never mix an all-pool PumpSwap with a top-20 Pump.fun.
  const mixed = withUsage(labFixture(), {
    'pump-fun': usage(1_000_000, 50_000, 4_000),
    pumpswap: withProtocolTotals(usage(39_400_000, 905_000, 15_000), totals.pumpswap),
  }).graduationBridge!;
  assert.equal(mixed.volumeMultiple, 39);
  assert.equal(mixed.feesMultiple, undefined);
  assert.equal(mixed.combinedFees24hUsd, undefined);
  assert.doesNotMatch(mixed.summary, /Across all their pools|fees/);
});

test('DeFiLlama history: daily TVL and DEX volume keyed by UTC date, attached only to covered days', () => {
  const tvl = tvlByDate([{ date: 1_615_939_200, tvl: 148_988_798.4 }, { date: 1_616_025_600, tvl: 0 }, { date: undefined, tvl: 5 }]);
  assert.deepEqual([...tvl], [['2021-03-17', 148_988_798]]);
  const dex = seriesByDate([[1_737_158_400, 38_642_017_148], [Number.NaN, 1]]);
  assert.deepEqual([...dex], [['2025-01-18', 38_642_017_148]]);
  const day = (date: string) => ({ date, ts: Date.parse(date), price: 1, marketCap: 1, volume: 1 });
  const out = withDefiHistory([day('2021-03-16'), day('2021-03-17'), day('2025-01-18')], { tvlByDate: tvl, dexVolumeByDate: dex });
  assert.deepEqual(out[0], day('2021-03-16'), 'a day DeFiLlama does not cover gains no fields');
  assert.equal(out[1].tvlUsd, 148_988_798);
  assert.equal(out[1].dexVolumeUsd, undefined);
  assert.equal(out[2].dexVolumeUsd, 38_642_017_148);
  const ground = [day('2021-03-17')];
  assert.equal(withDefiHistory(ground, null), ground, 'DeFiLlama down: the ground is untouched');
});

test('weekly history: keyed by UTC Monday, updated in place, capped at 52 weeks', () => {
  assert.equal(mondayOf(NOW), '2026-11-30');
  assert.equal(mondayOf(Date.parse('2026-11-30T00:00:00Z')), '2026-11-30');
  assert.equal(mondayOf(Date.parse('2026-12-06T23:59:59Z')), '2026-11-30');
  assert.equal(mondayOf(Date.parse('2026-12-07T00:00:00Z')), '2026-12-07');

  const dir = mkdtempSync(join(tmpdir(), 'origins-history-'));
  try {
    const path = join(dir, 'nested', 'extinction-history.json');
    assert.deepEqual(readHistory(path), []);
    const lab = labFixture();
    const first = recordWeeklySnapshot(historyPointFor(lab.dexes, NOW), path);
    assert.equal(first.length, 1);
    // A second run the same week replaces that week's entry rather than appending.
    const later = historyPointFor(lab.dexes.slice(0, 2), NOW + 2 * 86_400_000);
    const second = recordWeeklySnapshot(later, path);
    assert.equal(second.length, 1);
    assert.deepEqual(Object.keys(second[0].ratesByDex), ['pump-fun', 'pumpswap']);
    assert.deepEqual(readHistory(path), second);
    // Next week appends.
    const third = recordWeeklySnapshot(historyPointFor(lab.dexes, NOW + 7 * 86_400_000), path);
    assert.deepEqual(third.map((h) => h.weekOf), ['2026-11-30', '2026-12-07']);
    // A corrupt file restarts the series instead of throwing.
    writeFileSync(path, '{not json');
    assert.deepEqual(readHistory(path), []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  let history: ExtinctionHistoryPoint[] = [];
  for (let w = 0; w < 60; w++) {
    history = upsertWeeklyHistory(history, { weekOf: mondayOf(NOW + w * 7 * 86_400_000), capturedAt: '', ratesByDex: {} });
  }
  assert.equal(history.length, 52);
  assert.equal(history[0].weekOf, mondayOf(NOW + 8 * 7 * 86_400_000));
});

function worldFixture(): WorldData {
  const era = {
    id: 'ice-age',
    earthEra: 'Ice age',
    regime: 'Long winter',
    startDate: '2026-02-01',
    triggerReason: 'SOL closed 52% below its cycle high for 90+ days.',
  } as unknown as DetectedEra;
  return { eras: [era], livePrice: { usd: 142.5, change24hPct: -2.345 } } as unknown as WorldData;
}

const CATEGORIES = [
  { id: 'solana-meme-coins', name: 'Solana Meme', market_cap: 2e9, market_cap_change_24h: 4.21, volume_24h: 7e8 },
  { id: 'decentralized-finance-defi', name: 'DeFi', market_cap: 5e10, market_cap_change_24h: -1.2, volume_24h: 3e9 },
  { id: 'ai-agents', name: 'AI Agents', market_cap: 3e9, market_cap_change_24h: -6.04, volume_24h: 2e8 },
  { id: 'depin', name: 'DePIN', market_cap: 5e9, market_cap_change_24h: 0.4, volume_24h: 3e8 },
  { id: 'liquid-staking', name: 'Liquid Staking', market_cap: null, market_cap_change_24h: null, volume_24h: null },
  { id: 'bitcoin-ecosystem', name: 'Not tracked', market_cap: 1e12, market_cap_change_24h: 99, volume_24h: 1 },
];

test('sector pulse keeps only tracked categories with a market cap, with shares of the tracked total', () => {
  const pulse = buildSectorPulse(CATEGORIES);
  assert.deepEqual(pulse.map((s) => s.id), ['solana-meme-coins', 'decentralized-finance-defi', 'ai-agents', 'depin']);
  assert.equal(pulse[0].shareOfTrackedPct, 3.3); // 2 / 60
  assert.equal(pulse[1].shareOfTrackedPct, 83.3);
  assert.equal(pulse[2].change24hPct, -6);
  assert.equal(pulse[0].habitatName, 'Tide Pools');
});

test('field dispatch is deterministic and only restates computed numbers', () => {
  const sectors = buildSectorPulse(CATEGORIES);
  const lab = labFixture();
  const a = buildFieldDispatch(worldFixture(), lab, sectors, NOW);
  const b = buildFieldDispatch(worldFixture(), lab, sectors, NOW);
  assert.deepEqual(a, b);
  assert.equal(a.weekLabel, 'Week of 2026-11-30');
  assert.equal(a.currentEraId, 'ice-age');
  assert.equal(a.solChange24hPct, -2.3);
  assert.equal(a.headline, '45% of indexed Orca pools still trade $1K+/day at day 30; Pump.fun: 3%');
  assert.equal(a.bullets.length, 4);
  // Plain crypto terms only: the market phase, never the app's chapter or habitat names.
  assert.match(a.bullets[0], /^Today: Solana has been in a long winter since 2026-02-01\. SOL closed 52%/);
  for (const text of [a.headline, a.summaryParagraph, ...a.bullets, ...a.xThread]) {
    assert.doesNotMatch(text, /Ice age|chapter|Deep Lagoon|Hatchery|First Cities/, text);
  }
  assert.match(a.bullets[0], /\.$/);
  assert.doesNotMatch(a.bullets[0], /\.\.$/);
  assert.match(a.bullets[1], /Launchpads: Orca kept 45% of indexed pools trading \$1K\+\/day at day 30 \(95% CI 33\.1–57\.5%, n=60\)/);
  assert.doesNotMatch(a.bullets[1], /Secondary pools/);
  const flagged = labFixture();
  flagged.dexes = flagged.dexes.map((d) => (d.dexId === 'orca' ? { ...d, establishedAssetPools: 14 } : d));
  assert.match(
    buildFieldDispatch(worldFixture(), flagged, sectors, NOW).bullets[1],
    /Secondary pools for established tokens and xStocks in the sample: Orca 14\. Cohort launched/,
  );
  assert.match(a.bullets[1], /30% \(Orca\) and 2% \(Pump\.fun\) are alive today\. Cohort launched /);
  assert.match(a.summaryParagraph, /; 30% \(Orca\) and 2% \(Pump\.fun\) are alive today\./);
  assert.match(a.bullets[2], /^Sectors: AI Agents moved −6\.0% in 24 h to \$3\.0B market cap/);
  assert.match(a.bullets[3], /^Baseline: this is the lab's first weekly snapshot \(300 pools across 5 venues\)/);
  assert.match(a.summaryParagraph, /^SOL trades at \$142\.50 \(−2\.3% in 24 h\), in a long winter since 2026-02-01\./);
});

test('field dispatch reports week-over-week deltas against the latest earlier week', () => {
  const prior: ExtinctionHistoryPoint = {
    weekOf: '2026-11-23',
    capturedAt: '2026-11-24T00:00:00Z',
    ratesByDex: { orca: { day7Pct: 50, day30Pct: 40, todayPct: 25, sampleSize: 60 }, 'pump-fun': { day7Pct: 5, day30Pct: 5, todayPct: 1, sampleSize: 60 } },
  };
  const thisWeek: ExtinctionHistoryPoint = { weekOf: '2026-11-30', capturedAt: '', ratesByDex: {} };
  const d = buildFieldDispatch(worldFixture(), labFixture([prior, thisWeek]), [], NOW);
  assert.equal(d.bullets[3], 'Week over week (vs. 2026-11-23), day-30 survival in pts: Orca +5.0, Pump.fun −1.7.');
  assert.equal(d.bullets[2], 'Sectors: category data unavailable.');
});

test('X thread: four posts within 280 characters, ending with CoinGecko attribution', () => {
  const d = buildFieldDispatch(worldFixture(), labFixture(), buildSectorPulse(CATEGORIES), NOW);
  assert.equal(d.xThread.length, 4);
  for (const post of d.xThread) assert.ok(post.length <= 280, `${post.length}: ${post}`);
  assert.ok(d.xThread[3].endsWith(ATTRIBUTION));
  assert.equal(ATTRIBUTION, 'Data provided by CoinGecko (coingecko.com/en/api)');
  assert.match(d.xThread[2], /Orca 45% \(95% CI 33\.1–57\.5%, n=60\)\nMeteora 33%/);
  // Even an absurdly long era reason stays inside the limit.
  const world = worldFixture();
  world.eras[0].triggerReason = 'word '.repeat(200);
  assert.ok(buildFieldDispatch(world, labFixture(), [], NOW).xThread.every((p) => p.length <= 280));
});

test('Ice age copy and the dispatch call $262.09 the peak daily close, never the all-time high', () => {
  const ice = CHAPTERS.find((c) => c.id === 'ice-age')!;
  const stats = { days: 400, value: 316, peakPrice: 262.09, lowPrice: 100, extended: false, openEnded: false, toLow: false };
  const reason = ice.reason(ERA_THRESHOLDS, stats);
  assert.equal(reason, '316 days below 50% of its $262.09 peak daily close');
  // A reason without a full stop still gives bullet 1 a clean ending.
  assert.doesNotMatch(ice.rule(ERA_THRESHOLDS), /all-time high/i);
  const world = worldFixture();
  (world.eras[0] as { triggerReason: string }).triggerReason = reason;
  const d = buildFieldDispatch(world, labFixture(), [], NOW);
  assert.ok(d.bullets[0].endsWith('$262.09 peak daily close.'), d.bullets[0]);
  for (const text of [d.bullets[0], d.xThread[1]]) {
    assert.ok(text.includes('$262.09 peak daily close'), text);
    assert.doesNotMatch(text, /all-time high/i, text);
  }
});

test('launch-day bands: first-two-days volume splits the cohort, Day 30 counts per band', () => {
  const big = pool(SUSTAINED, DEAD, 60_000); // day 0 + day 1 = $120k
  const mid = pool(SUSTAINED, DEAD, 3_000); // $6k, still trading at day 30
  const midDead = pool([0, 1], DEAD, 3_000); // $6k, gone by day 30
  const quiet = pool([0], DEAD, 50); // $50
  assert.equal(launchDayVolume(big), 120_000);
  const bands = launchDayBands([big, mid, midDead, quiet]);
  assert.deepEqual(
    bands.map((b) => [b.id, b.pools, b.day30Alive]),
    [
      ['under-1k', 1, 0],
      ['1k-10k', 2, 1],
      ['10k-100k', 0, 0],
      ['100k-plus', 1, 1],
    ],
  );
  const reports = [buildDexReport(DEXES[0], [big, mid]), buildDexReport(DEXES[1], [midDead, quiet])];
  const cut = launchDayCut(reports);
  assert.ok(cut);
  const row = cut.find((r) => r.id === '1k-10k');
  assert.equal(row?.pools, 2);
  assert.equal(row?.day30Pct, 50);
  assert.ok((row?.ciLowPct ?? 100) < 50 && (row?.ciHighPct ?? 0) > 50);
  // An older report without bands means the cut is unavailable, never partial.
  assert.equal(launchDayCut([{ ...reports[0], launchDayBands: undefined }, reports[1]]), null);
});
