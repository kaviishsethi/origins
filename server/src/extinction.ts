// The Extinction Lab: the survival study, run per launchpad / DEX (docs/VISION.md §3). Each of the five
// Solana venues is a habitat with its own launch cohort, followed from Day 1 to Today with the exact same
// rules, so the habitats can be ranked honestly (with 95% margins) and tracked week over week.
//
// Sampling never sorts by volume (that would sample only the winners): each DEX's cohort is the newest
// pools in four evenly spaced launch-hour slices 31–45 days back, deduplicated by address.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { cgGet, cgGetUncached, CoinGeckoError } from './coingecko.ts';
import type { CoinGeckoConfig } from './coingecko.ts';
import { DiskCache } from './cache.ts';
import { getDailyVenueSeries, getProtocolDexTotals, withProtocolTotals } from './defillama.ts';
import { fmtCompactUsd } from '../../shared/eras.ts';
import type {
  CohortDecayWave,
  CohortWaveDexPoint,
  DexDailyVenuePoint,
  DexId,
  DexPoolSample,
  DexSurvivalReport,
  DexTopPool,
  DexUsage24h,
  ExtinctionHistoryPoint,
  ExtinctionLabData,
  GraduationBridge,
  LaunchDayBand,
  LaunchDayCutRow,
  SurvivalCohort,
} from '../../shared/types.ts';

export interface DexMeta {
  id: DexId;
  name: string;
  habitatLabel: string;
  habitatTag: string;
}

export const DEXES: readonly DexMeta[] = [
  { id: 'pump-fun', name: 'Pump.fun', habitatLabel: 'Hatchery', habitatTag: 'Bonding curves' },
  { id: 'pumpswap', name: 'PumpSwap', habitatLabel: 'Graduated Reef', habitatTag: 'Graduated launches' },
  { id: 'raydium', name: 'Raydium', habitatLabel: 'Open Ocean', habitatTag: 'Classic AMM' },
  { id: 'meteora', name: 'Meteora', habitatLabel: 'Currents', habitatTag: 'Dynamic pools' },
  { id: 'orca', name: 'Orca', habitatLabel: 'Deep Lagoon', habitatTag: 'Concentrated AMM' },
];

/** A pool trades on a day only with at least this much volume; alive today also needs it in 24 h. */
export const ACTIVE_VOLUME_USD = 1_000;
/** Alive today needs this much liquidity: below it a pool is dust, not a market. */
export const LIQUIDITY_USD = 10_000;
export const CHECKPOINT_DAYS = [1, 7, 30] as const;
export type CheckpointDay = (typeof CHECKPOINT_DAYS)[number];

/**
 * Sustained checkpoint activity. A pool is still trading at day N only if it traded $1,000+ on at least
 * one day inside N's window AND on at least `minActiveDays` days from launch to the window's end, so a
 * dead pool with one stray bot swap weeks later never counts as alive at every earlier checkpoint.
 */
export const CHECKPOINT_RULES: Readonly<Record<CheckpointDay, { from: number; to: number; minActiveDays: number }>> = {
  1: { from: 0, to: 1, minActiveDays: 1 },
  7: { from: 6, to: 8, minActiveDays: 3 },
  30: { from: 28, to: 32, minActiveDays: 5 },
};

/**
 * Base symbols of established tokens and tokenized stocks (xStocks). Their pools on Meteora and Orca are
 * secondary liquidity for an existing asset, not new launches, so the lab counts and surfaces them.
 */
export const ESTABLISHED_SYMBOLS: ReadonlySet<string> = new Set([
  'TSLA', 'NVDA', 'NVDAX', 'SPY', 'SPYX', 'QQQ', 'QQQX', 'META', 'AMZN', 'AAPL', 'MSFT', 'GOOGL', 'TTWO',
  'BABA', 'CRCL', 'CRCLX', 'MSTR', 'MSTRX', 'SOL', 'WSOL', 'USDC', 'USDT', 'WBTC', 'WETH', 'JUP', 'RAY',
  'ORCA', 'BONK', 'JTO', 'PYTH', 'RENDER', 'WIF', 'USDY', 'ONYC',
]);

/** Launched 31–45 days ago, in 4 evenly spaced slices; megafilter pages hold 20 pools. */
export const COHORT = { hoursMin: 31 * 24, hoursMax: 45 * 24, slices: 4, target: 60 } as const;

/**
 * Two comparison launch waves, measured on the alive-today rule alone: megafilter already returns live
 * liquidity and 24 h volume, so they need no OHLCV calls. 2 slices × 20 pools = up to 40 per DEX.
 */
export type ExtraWaveId = 'recent-14d' | 'veteran-60d';
export interface WaveSpec {
  id: ExtraWaveId;
  label: string;
  ageDaysLabel: string;
  hoursMin: number;
  hoursMax: number;
}
export const EXTRA_WAVES: readonly WaveSpec[] = [
  { id: 'recent-14d', label: '14–21 days old', ageDaysLabel: '14d', hoursMin: 14 * 24, hoursMax: 21 * 24 },
  { id: 'veteran-60d', label: '60–75 days old', ageDaysLabel: '60d', hoursMin: 60 * 24, hoursMax: 75 * 24 },
];
export const WAVE_SAMPLE = { slices: 2, target: 40 } as const;

const DAY_MS = 86_400_000;
const LAB_TTL_MS = 6 * 60 * 60_000;
const POOL_TTL_MS = 6 * 60 * 60_000;
const LAB_KEY = 'origins:extinction-lab:v5';
const USAGE_TTL_MS = 15 * 60_000;
const HISTORY_WEEKS = 52;
const EXAMPLES = 5;
/** 45-day-old pools need 46 daily candles to see their day 1; 50 leaves headroom. */
const OHLCV_LIMIT = 50;

const DATA_DIR = fileURLToPath(new URL('../data', import.meta.url));
export const HISTORY_PATH = `${DATA_DIR}/extinction-history.json`;

// The lab's ~300 per-pool OHLCV reductions get their own small cache so they never evict the world's
// and wallets' entries from the shared one. Lazy, so offline tests never touch the disk.
let labCache: DiskCache | undefined;
export function extinctionCache(): DiskCache {
  labCache ??= new DiskCache({ dir: `${DATA_DIR}/extinction-cache`, maxEntries: 500 });
  return labCache;
}

// --- Raw CoinGecko shapes ---

export interface RawLabPool {
  attributes?: {
    address?: string;
    name?: string;
    pool_created_at?: string;
    reserve_in_usd?: string;
    volume_usd?: { h24?: string };
    base_token_price_usd?: string;
  };
}

/** A pool from `/dexes/{dex}/pools` or `/tokens/{mint}/pools`, reduced to what usage needs. */
export interface RawUsagePool {
  attributes?: {
    address?: string;
    name?: string;
    base_token_price_usd?: string | null;
    reserve_in_usd?: string | null;
    volume_usd?: { h24?: string | null };
    transactions?: { h24?: { buys?: number; sells?: number; unique_traders?: number } };
  };
  relationships?: { dex?: { data?: { id?: string } } };
}

interface RawOhlcv {
  data?: { attributes?: { ohlcv_list?: Array<[number, number, number, number, number, number]> } };
}

// --- Pure measurement (tested offline) ---

/** One cohort pool: today's live numbers plus traded USD per day since launch (day 0 = launch day). */
export interface MeasuredPool {
  address: string;
  name: string;
  baseSymbol: string;
  createdAt: string;
  reserveUsd: number;
  volume24hUsd: number;
  priceUsd: number;
  volumeByDay: Map<number, number>;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;
const round2 = (n: number): number => Math.round(n * 100) / 100;

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Wilson score interval for a binomial proportion, expressed in percentage points. */
export function wilson95(successes: number, n: number) {
  if (n <= 0) return { ciLowPct: null, ciHighPct: null };
  const p = successes / n;
  const z = 1.959963984540054;
  const z2 = z * z;
  const denominator = 1 + z2 / n;
  const center = (p + z2 / (2 * n)) / denominator;
  const half = z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n) / denominator;
  return { ciLowPct: round1(Math.max(0, center - half) * 100), ciHighPct: round1(Math.min(1, center + half) * 100) };
}

/** 95% margin of error of a proportion p over n, in percentage points (one decimal). */
export function marginOfErrorPct(p: number, n: number): number {
  if (n <= 0) return 0;
  return round1(1.96 * Math.sqrt((p * (1 - p)) / n) * 100);
}

/** Days since launch with at least ACTIVE_VOLUME_USD traded, within [from, to] (whole history by default). */
export function activeDays(pool: Pick<MeasuredPool, 'volumeByDay'>, from = 0, to = Infinity): number {
  let count = 0;
  for (const [day, volume] of pool.volumeByDay) if (day >= from && day <= to && volume >= ACTIVE_VOLUME_USD) count++;
  return count;
}

/** Still trading at checkpoint `day` (1, 7 or 30): see CHECKPOINT_RULES. */
export function isActiveAtCheckpoint(pool: Pick<MeasuredPool, 'volumeByDay'>, day: CheckpointDay): boolean {
  const rule = CHECKPOINT_RULES[day];
  return activeDays(pool, rule.from, rule.to) >= 1 && activeDays(pool, 0, rule.to) >= rule.minActiveDays;
}

/** An established token or xStock (e.g. 'SOL', 'TSLAx'): a secondary pool, not a new launch. */
export function isEstablishedAsset(baseSymbol: string): boolean {
  const sym = baseSymbol.trim().toUpperCase();
  return ESTABLISHED_SYMBOLS.has(sym) || (sym.endsWith('X') && ESTABLISHED_SYMBOLS.has(sym.slice(0, -1)));
}

/** Alive today: real liquidity AND real trading, so locked-liquidity zombies with no volume are dead. */
export function isAliveToday(pool: MeasuredPool): boolean {
  return pool.reserveUsd >= LIQUIDITY_USD && pool.volume24hUsd >= ACTIVE_VOLUME_USD;
}

/** Day 1, 7, 30 and Today for ONE cohort: the same pools at every checkpoint. */
export function evaluateCohort(pools: MeasuredPool[]): Array<SurvivalCohort & ReturnType<typeof wilson95>> {
  const n = pools.length;
  const row = (
    ageLabel: string,
    day: number | null,
    alive: (p: MeasuredPool) => boolean,
    volumeOf: (p: MeasuredPool) => number,
  ): SurvivalCohort & ReturnType<typeof wilson95> => {
    const survivors = pools.filter(alive);
    const rate = n > 0 ? survivors.length / n : 0;
    return {
      label: day === null ? 'Alive today' : `Still trading on day ${day}`,
      ageLabel,
      day,
      hoursMin: COHORT.hoursMin,
      hoursMax: COHORT.hoursMax,
      sampledPools: n,
      alivePools: survivors.length,
      fossilPools: n - survivors.length,
      survivalRatePct: round1(rate * 100),
      ...wilson95(survivors.length, n),
      marginOfErrorPct: marginOfErrorPct(rate, n),
      medianLiquidityUsd: round2(median(survivors.map((p) => p.reserveUsd))),
      medianVolume24hUsd: round2(median(pools.map(volumeOf))),
    };
  };
  return [
    ...CHECKPOINT_DAYS.map((day) =>
      row(`Day ${day}`, day, (p) => isActiveAtCheckpoint(p, day), (p) => p.volumeByDay.get(day) ?? 0),
    ),
    row('Today', null, isAliveToday, (p) => p.volume24hUsd),
  ];
}

/** USD-traded bands for the first two days (launch day and the next: the Day 1 window). */
export const LAUNCH_DAY_BANDS: ReadonlyArray<{ id: LaunchDayBand['id']; label: string; min: number; max: number }> = [
  { id: 'under-1k', label: 'Under $1k', min: 0, max: 1_000 },
  { id: '1k-10k', label: '$1k–$10k', min: 1_000, max: 10_000 },
  { id: '10k-100k', label: '$10k–$100k', min: 10_000, max: 100_000 },
  { id: '100k-plus', label: '$100k+', min: 100_000, max: Infinity },
];

/** USD a pool traded on launch day and the day after, from its daily OHLCV. */
export function launchDayVolume(pool: Pick<MeasuredPool, 'volumeByDay'>): number {
  return (pool.volumeByDay.get(0) ?? 0) + (pool.volumeByDay.get(1) ?? 0);
}

/** A cohort split by first-two-days volume, with how many of each band still traded at Day 30. */
export function launchDayBands(pools: MeasuredPool[]): LaunchDayBand[] {
  return LAUNCH_DAY_BANDS.map((band) => {
    const inBand = pools.filter((p) => {
      const v = launchDayVolume(p);
      return v >= band.min && v < band.max;
    });
    return { id: band.id, label: band.label, pools: inBand.length, day30Alive: inBand.filter((p) => isActiveAtCheckpoint(p, 30)).length };
  });
}

/** Every venue's bands pooled, with the Day 30 rate and its Wilson interval; null unless every report has bands. */
export function launchDayCut(reports: DexSurvivalReport[]): LaunchDayCutRow[] | null {
  const measured = reports.filter((r) => r.sampleSize > 0);
  if (measured.length === 0 || measured.some((r) => !r.launchDayBands)) return null;
  return LAUNCH_DAY_BANDS.map((band) => {
    let pools = 0;
    let day30Alive = 0;
    for (const r of measured) {
      const b = r.launchDayBands?.find((x) => x.id === band.id);
      pools += b?.pools ?? 0;
      day30Alive += b?.day30Alive ?? 0;
    }
    return { id: band.id, label: band.label, pools, day30Alive, day30Pct: pools > 0 ? round1((day30Alive / pools) * 100) : 0, ...wilson95(day30Alive, pools) };
  });
}

function sampleOf(pool: MeasuredPool): DexPoolSample {
  return {
    address: pool.address,
    name: pool.name,
    baseSymbol: pool.baseSymbol,
    createdAt: pool.createdAt,
    liquidityUsd: round2(pool.reserveUsd),
    volume24hUsd: round2(pool.volume24hUsd),
    priceUsd: pool.priceUsd,
    activeDays: activeDays(pool),
    aliveToday: isAliveToday(pool),
  };
}

export function buildDexReport(meta: DexMeta, pools: MeasuredPool[]): DexSurvivalReport {
  const checkpoints = evaluateCohort(pools);
  const [, day7, day30, today] = checkpoints;
  const alive = pools.filter(isAliveToday).sort((a, b) => b.volume24hUsd - a.volume24hUsd);
  const dead = pools
    .filter((p) => !isAliveToday(p))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  return {
    dexId: meta.id,
    name: meta.name,
    habitatLabel: meta.habitatLabel,
    habitatTag: meta.habitatTag,
    sampleSize: pools.length,
    checkpoints,
    day7RatePct: day7.survivalRatePct,
    day30RatePct: day30.survivalRatePct,
    todayRatePct: today.survivalRatePct,
    day30MarginPct: day30.marginOfErrorPct,
    medianLiquidityUsd: round2(median(pools.map((p) => p.reserveUsd))),
    medianVolume24hUsd: round2(median(pools.map((p) => p.volume24hUsd))),
    establishedAssetPools: pools.filter((p) => isEstablishedAsset(p.baseSymbol)).length,
    aliveExamples: alive.slice(0, EXAMPLES).map(sampleOf),
    fossilExamples: dead.slice(0, EXAMPLES).map(sampleOf),
    launchDayBands: launchDayBands(pools),
  };
}

/** Measured DEXes, best Day 30 survival first (ties: Today, then sample size, then fixed DEX order). */
export function rankDexes(reports: DexSurvivalReport[]): DexSurvivalReport[] {
  const order = new Map(DEXES.map((d, i) => [d.id, i]));
  return reports
    .filter((r) => r.sampleSize > 0)
    .sort(
      (a, b) =>
        b.day30RatePct - a.day30RatePct ||
        b.todayRatePct - a.todayRatePct ||
        b.sampleSize - a.sampleSize ||
        (order.get(a.dexId) ?? 0) - (order.get(b.dexId) ?? 0),
    );
}

const pct = (v: number): string => `${Math.round(v)}%`;

/** Two 95% intervals overlap: the ranking between them is not yet statistically settled. */
export function marginsOverlap(a: DexSurvivalReport, b: DexSurvivalReport): boolean {
  const interval = (r: DexSurvivalReport) => wilson95(r.checkpoints.find((c) => c.day === 30)?.alivePools ?? 0, r.sampleSize);
  const x = interval(a);
  const y = interval(b);
  return (x.ciLowPct ?? 0) <= (y.ciHighPct ?? 100) && (y.ciLowPct ?? 0) <= (x.ciHighPct ?? 100);
}

const usd = (v: number): string => `$${v.toLocaleString('en-US')}`;
const AGE_WINDOW = `${COHORT.hoursMin / 24}–${COHORT.hoursMax / 24} days ago`;

/** 'A', 'A and B', 'A, B and C'. */
function listOf(items: string[]): string {
  return items.length > 1 ? `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}` : (items[0] ?? '');
}

/**
 * The Lab's finding in plain words: what was sampled (GeckoTerminal-indexed pools, not every launch), the
 * day-30 rule, both ends of the ranking, and the caveats that change how to read it: venues whose sample
 * includes secondary pools for established tokens, and margins that overlap.
 */
export function headlineFinding(ranked: DexSurvivalReport[]): string {
  if (ranked.length === 0) return 'The Extinction Lab could not sample any pools right now.';
  const hi = ranked[0];
  const lo = ranked[ranked.length - 1];
  const n = ranked.reduce((sum, r) => sum + r.sampleSize, 0);
  const rule = `trading ${usd(ACTIVE_VOLUME_USD)}+/day at day 30`;
  const sampled = `Of ${n} GeckoTerminal-indexed pools launched ${AGE_WINDOW}`;
  const established = ranked.filter((r) => (r.establishedAssetPools ?? 0) > 0);
  const secondary = established.length
    ? ` ${listOf(established.map((r) => `${r.name} (${r.establishedAssetPools})`))} ${
        established.length > 1 ? 'samples include' : 'sample includes'
      } secondary pools for established tokens and xStocks, not new launches.`
    : '';
  if (hi === lo) return `${sampled}, ${pct(hi.day30RatePct)} of ${hi.name}'s were still ${rule}.${secondary}`;
  const caveat = marginsOverlap(hi, lo) ? ' Provisional: the gap is inside the 95% margins.' : '';
  return `${sampled}, ${hi.name} kept ${pct(hi.day30RatePct)} ${rule}; ${lo.name} kept ${pct(lo.day30RatePct)}.${secondary}${caveat}`;
}

/** Round-robin across the launch-hour slices, deduplicated by address, so a thin slice is topped up evenly. */
export function pickCohort(slices: RawLabPool[][], target: number = COHORT.target): RawLabPool[] {
  const seen = new Set<string>();
  const picked: RawLabPool[] = [];
  const depth = Math.max(0, ...slices.map((s) => s.length));
  for (let i = 0; i < depth && picked.length < target; i++) {
    for (const slice of slices) {
      const pool = slice[i];
      const address = pool?.attributes?.address;
      if (!address || seen.has(address)) continue;
      seen.add(address);
      picked.push(pool);
      if (picked.length >= target) break;
    }
  }
  return picked;
}

/** Fold daily candles ([tsSec, volume] pairs) into volume per day since launch. */
export function volumeByLaunchDay(candles: Array<[number, number]>, createdMs: number): Map<number, number> {
  const launchDay = Math.floor(createdMs / DAY_MS);
  const byDay = new Map<number, number>();
  for (const [tsSec, volume] of candles) {
    if (!Number.isFinite(tsSec) || !Number.isFinite(volume)) continue;
    const day = Math.floor((tsSec * 1000) / DAY_MS) - launchDay;
    if (day < 0) continue;
    byDay.set(day, (byDay.get(day) ?? 0) + volume);
  }
  return byDay;
}

export function toMeasuredPool(raw: RawLabPool, candles: Array<[number, number]>): MeasuredPool | null {
  const a = raw.attributes;
  const createdMs = Date.parse(a?.pool_created_at ?? '');
  if (!a?.address || !Number.isFinite(createdMs)) return null;
  const name = a.name ?? a.address;
  return {
    address: a.address,
    name,
    baseSymbol: name.split(' / ')[0]?.trim() || name,
    createdAt: new Date(createdMs).toISOString(),
    reserveUsd: Number(a.reserve_in_usd) || 0,
    volume24hUsd: Number(a.volume_usd?.h24) || 0,
    priceUsd: Number(a.base_token_price_usd) || 0,
    volumeByDay: volumeByLaunchDay(candles, createdMs),
  };
}

/** Sum 24 h activity across pools. Counts are pool-level: a wallet in two pools counts twice. */
export function aggregateDexUsage(pools: RawUsagePool[]): DexUsage24h {
  let buys = 0;
  let sells = 0;
  let traders = 0;
  let volume = 0;
  let tvl = 0;
  for (const p of pools) {
    const a = p.attributes;
    const h24 = a?.transactions?.h24;
    buys += Number(h24?.buys) || 0;
    sells += Number(h24?.sells) || 0;
    traders += Number(h24?.unique_traders) || 0;
    volume += Number(a?.volume_usd?.h24) || 0;
    tvl += Number(a?.reserve_in_usd) || 0;
  }
  const swaps = buys + sells;
  return {
    sampledTopPools: pools.length,
    uniqueTraders24h: traders,
    swaps24h: swaps,
    buys24h: buys,
    sells24h: sells,
    buySharePct: swaps > 0 ? round1((buys / swaps) * 100) : 0,
    volume24hUsd: Math.round(volume),
    tvlUsd: Math.round(tvl),
    volumeToTvlRatio: tvl > 0 ? round2(volume / tvl) : 0,
  };
}

/** Pools kept per DEX in topPools. */
export const TOP_POOLS = 5;

/** A DEX's largest pools by 24 h volume (ties: liquidity), from the page already fetched for usage. */
export function topPoolsOf(pools: RawUsagePool[], max = TOP_POOLS): DexTopPool[] {
  const out: DexTopPool[] = [];
  for (const p of pools) {
    const a = p.attributes;
    if (!a?.address) continue;
    const name = a.name?.trim() || a.address;
    out.push({
      address: a.address,
      name,
      baseSymbol: name.split(' / ')[0]?.trim() || name,
      liquidityUsd: round2(Number(a.reserve_in_usd) || 0),
      volume24hUsd: round2(Number(a.volume_usd?.h24) || 0),
      priceUsd: Number(a.base_token_price_usd) || 0,
    });
  }
  const unique = [...new Map(out.map((p) => [p.address, p])).values()];
  return unique.sort((x, y) => y.volume24hUsd - x.volume24hUsd || y.liquidityUsd - x.liquidityUsd).slice(0, max);
}

// --- Protocol-wide economics: one helper for the headline, the brief and the CSV ---

const PUMP_PAIR: readonly DexId[] = ['pump-fun', 'pumpswap'];

export interface VenueEconomics {
  dexId: DexId;
  name: string;
  volume30dUsd: number;
  fees30dUsd: number;
  /** This venue's share of the measured venues' 30 d protocol fees / volume, one decimal. */
  feeShare30dPct: number;
  volumeShare30dPct: number;
}

/**
 * 30 d protocol-wide (DeFiLlama) volume and fees per venue with shares of the measured total; null unless
 * every venue in the lab has both, so a share is never of a partial total. Ordered by 30 d volume.
 */
export function venueEconomics30d(lab: ExtinctionLabData): VenueEconomics[] | null {
  if (lab.dexes.length === 0) return null;
  const rows = lab.dexes.map((d) => ({ d, v: d.usage24h?.protocolVolume30dUsd, f: d.usage24h?.protocolFees30dUsd }));
  if (rows.some((r) => r.v === undefined || r.f === undefined)) return null;
  const totalV = rows.reduce((s, r) => s + r.v!, 0);
  const totalF = rows.reduce((s, r) => s + r.f!, 0);
  if (totalV <= 0 || totalF <= 0) return null;
  const order = new Map(DEXES.map((d, i) => [d.id, i]));
  return rows
    .map(({ d, v, f }) => ({
      dexId: d.dexId,
      name: d.name,
      volume30dUsd: v!,
      fees30dUsd: f!,
      feeShare30dPct: round1((f! / totalF) * 100),
      volumeShare30dPct: round1((v! / totalV) * 100),
    }))
    .sort((a, b) => b.volume30dUsd - a.volume30dUsd || (order.get(a.dexId) ?? 0) - (order.get(b.dexId) ?? 0));
}

/**
 * The DEX economics finding: Pump.fun + PumpSwap's share of the venues' 30 d protocol fees against their
 * share of 30 d volume, e.g. 'Pump.fun + PumpSwap took 73% of 5-venue 30d fees ($92M) on 36% of volume'.
 * Shares are computed from the summed USD, not by adding rounded shares. null without DeFiLlama data.
 */
export function economicsHeadline(lab: ExtinctionLabData): string | null {
  const venues = venueEconomics30d(lab);
  if (!venues) return null;
  const pump = venues.filter((v) => PUMP_PAIR.includes(v.dexId));
  if (pump.length !== PUMP_PAIR.length || venues.length <= pump.length) return null;
  const sum = (vs: VenueEconomics[], f: (v: VenueEconomics) => number) => vs.reduce((s, v) => s + f(v), 0);
  const fees = sum(pump, (v) => v.fees30dUsd);
  const feeShare = (fees / sum(venues, (v) => v.fees30dUsd)) * 100;
  const volumeShare = (sum(pump, (v) => v.volume30dUsd) / sum(venues, (v) => v.volume30dUsd)) * 100;
  const names = PUMP_PAIR.map((id) => pump.find((v) => v.dexId === id)!.name).join(' + ');
  return `${names} took ${pct(feeShare)} of ${venues.length}-venue 30d fees (${fmtCompactUsd(fees)}) on ${pct(volumeShare)} of volume`;
}

export const USAGE_METHOD =
  ' Pool-level OHLCV survival, buy/sell ratios and trader activity come from the top 20 pools CoinGecko lists for each DEX; trader counts are pool-level (a wallet in two pools counts in both), not distinct wallets.';
export const PROTOCOL_USAGE_METHOD =
  ' Protocol-wide 24 h, 7 d and 30 d DEX volume and fees come from DeFiLlama, summed over every pool on Solana: ' +
  'Pump.fun is its bonding-curve protocol (not its mobile-app frontend), Raydium includes LaunchLab, and Meteora and Orca include all their pool types.';

/** Attach live usage to a (cached) lab. DEXes without usage keep none; the method says how it is counted. */
export function withUsage(lab: ExtinctionLabData, usage: Partial<Record<DexId, DexUsage24h>>): ExtinctionLabData {
  const dexes = lab.dexes.map((d) => (usage[d.dexId] ? { ...d, usage24h: usage[d.dexId] } : d));
  const any = dexes.some((d) => d.usage24h);
  const protocolWide = dexes.some((d) => d.usage24h?.protocolVolume24hUsd !== undefined);
  const graduationBridge = buildGraduationBridge(dexes);
  let method = lab.method;
  if (any && !method.includes(USAGE_METHOD)) method += USAGE_METHOD;
  if (protocolWide && !method.includes(PROTOCOL_USAGE_METHOD)) method += PROTOCOL_USAGE_METHOD;
  const { economicsHeadline: _stale, ...rest } = lab;
  const next: ExtinctionLabData = { ...rest, dexes, method, ...(graduationBridge ? { graduationBridge } : {}) };
  const economics = economicsHeadline(next);
  return economics ? { ...next, economicsHeadline: economics } : next;
}

export const DAILY_SERIES_METHOD =
  ' Daily venue history: DeFiLlama per-protocol daily volume and fees on Solana, bucketed into the same five venues, complete UTC days only. Unreported venue observations are null.';

/** Attach the per-venue daily series (unchanged without one). */
export function withDailyVenueSeries(lab: ExtinctionLabData, series: DexDailyVenuePoint[] | null): ExtinctionLabData {
  if (!series || series.length === 0) return lab;
  const method = lab.method.includes(DAILY_SERIES_METHOD) ? lab.method : lab.method + DAILY_SERIES_METHOD;
  return { ...lab, method, dailyVenueSeries: series };
}

// --- Launch waves and the graduation bridge (pure) ---

/** Live pools from one wave, measured only on alive today. Duplicate addresses count once. */
export type WavePools = Partial<Record<ExtraWaveId, Partial<Record<DexId, MeasuredPool[]>>>>;

export function waveDexPoint(meta: DexMeta, pools: MeasuredPool[]): CohortWaveDexPoint | null {
  const unique = [...new Map(pools.map((p) => [p.address, p])).values()];
  const n = unique.length;
  if (n === 0) return null;
  const alive = unique.filter(isAliveToday).length;
  return {
    dexId: meta.id,
    dexName: meta.name,
    sampleSize: n,
    aliveToday: alive,
    aliveTodayPct: round1((alive / n) * 100),
    marginPct: marginOfErrorPct(alive / n, n),
    medianVolume24hUsd: round2(median(unique.map((p) => p.volume24hUsd))),
  };
}

/** The core cohort's alive-today point, read straight from its report (no extra calls). */
function coreDexPoint(r: DexSurvivalReport): CohortWaveDexPoint | null {
  const today = r.checkpoints.find((c) => c.day === null);
  if (r.sampleSize === 0 || !today) return null;
  return {
    dexId: r.dexId,
    dexName: r.name,
    sampleSize: r.sampleSize,
    aliveToday: today.alivePools,
    aliveTodayPct: today.survivalRatePct,
    marginPct: today.marginOfErrorPct,
    medianVolume24hUsd: r.medianVolume24hUsd,
  };
}

const windowOf = (nowMs: number, hoursMin: number, hoursMax: number): { from: string; to: string } => ({
  from: isoDay(nowMs - hoursMax * 3_600_000),
  to: isoDay(nowMs - hoursMin * 3_600_000),
});

/** 14d, core 30d and 60d waves, youngest first. A wave with no sampled DEX is left out, never faked. */
export function buildCohortWaves(reports: DexSurvivalReport[], extra: WavePools, nowMs: number): CohortDecayWave[] {
  const core = windowOf(nowMs, COHORT.hoursMin, COHORT.hoursMax);
  const coreWave: CohortDecayWave = {
    id: 'core-30d',
    label: `${COHORT.hoursMin / 24}–${COHORT.hoursMax / 24} days old`,
    ageDaysLabel: '30d',
    launchedFrom: core.from,
    launchedTo: core.to,
    dexes: DEXES.map((meta) => reports.find((r) => r.dexId === meta.id))
      .map((r) => (r ? coreDexPoint(r) : null))
      .filter((p): p is CohortWaveDexPoint => p !== null),
  };
  const extraWave = (spec: WaveSpec): CohortDecayWave => {
    const { from, to } = windowOf(nowMs, spec.hoursMin, spec.hoursMax);
    return {
      id: spec.id,
      label: spec.label,
      ageDaysLabel: spec.ageDaysLabel,
      launchedFrom: from,
      launchedTo: to,
      dexes: DEXES.map((meta) => waveDexPoint(meta, extra[spec.id]?.[meta.id] ?? [])).filter(
        (p): p is CohortWaveDexPoint => p !== null,
      ),
    };
  };
  const [recent, veteran] = EXTRA_WAVES.map(extraWave);
  return [recent, coreWave, veteran].filter((w) => w.dexes.length > 0);
}

/** to / from, rounded (whole above 10×, one decimal below); null when either side is missing or zero. */
export function multiple(to: number | undefined, from: number | undefined): number | null {
  if (!to || !from || to <= 0 || from <= 0) return null;
  const m = to / from;
  return m >= 10 ? Math.round(m) : round1(m);
}

const times = (m: number): string => `${m}×`;

/** Pump.fun next to PumpSwap, from their reports alone; absent unless both cohorts were sampled. */
export function buildGraduationBridge(dexes: DexSurvivalReport[]): GraduationBridge | undefined {
  const from = dexes.find((d) => d.dexId === 'pump-fun');
  const to = dexes.find((d) => d.dexId === 'pumpswap');
  if (!from || !to || from.sampleSize === 0 || to.sampleSize === 0) return undefined;
  const a = from.usage24h;
  const b = to.usage24h;
  // Protocol-wide volume only when both sides have it: a top-20 Pump.fun next to an all-pool PumpSwap lies.
  const protocolWide = a?.protocolVolume24hUsd !== undefined && b?.protocolVolume24hUsd !== undefined;
  const volumeMultiple = protocolWide
    ? multiple(b.protocolVolume24hUsd, a.protocolVolume24hUsd)
    : multiple(b?.volume24hUsd, a?.volume24hUsd);
  const swapsMultiple = multiple(b?.swaps24h, a?.swaps24h);
  const tradersMultiple = multiple(b?.uniqueTraders24h, a?.uniqueTraders24h);
  const feesMultiple = multiple(b?.protocolFees24hUsd, a?.protocolFees24hUsd);
  const bothFees = a?.protocolFees24hUsd !== undefined && b?.protocolFees24hUsd !== undefined;
  const combinedFees24hUsd = bothFees ? a.protocolFees24hUsd! + b.protocolFees24hUsd! : null;
  const combinedFees30dUsd =
    a?.protocolFees30dUsd !== undefined && b?.protocolFees30dUsd !== undefined ? a.protocolFees30dUsd + b.protocolFees30dUsd : null;
  const survival =
    `${from.name} launches: ${pct(from.day30RatePct)} still trading at day 30, ${pct(from.todayRatePct)} alive today. ` +
    `${to.name} launches: ${pct(to.day30RatePct)} and ${pct(to.todayRatePct)}.`;
  const sentences = [survival];
  if (protocolWide && volumeMultiple !== null) {
    const fees = feesMultiple !== null ? ` and earns ${times(feesMultiple)} its fees` : '';
    sentences.push(
      `Across all their pools, ${to.name} trades ${times(volumeMultiple)} ${from.name}'s 24 h volume ` +
        `(${fmtCompactUsd(b.protocolVolume24hUsd!)} vs ${fmtCompactUsd(a.protocolVolume24hUsd!)})${fees}.`,
    );
  }
  if (combinedFees24hUsd !== null && combinedFees24hUsd > 0) {
    const month = combinedFees30dUsd ? ` and ${fmtCompactUsd(combinedFees30dUsd)} over 30 days` : '';
    sentences.push(`Together they earned ${fmtCompactUsd(combinedFees24hUsd)} in fees in 24 h${month}.`);
  }
  const usage = [
    !protocolWide && volumeMultiple !== null ? `${times(volumeMultiple)} the 24 h volume` : '',
    swapsMultiple !== null ? `${times(swapsMultiple)} the swaps` : '',
    tradersMultiple !== null ? `${times(tradersMultiple)} the traders` : '',
  ].filter(Boolean);
  if (usage.length) sentences.push(`${to.name}'s top pools carry ${listOf(usage)} of ${from.name}'s.`);
  return {
    fromDexId: 'pump-fun',
    toDexId: 'pumpswap',
    fromDay30Pct: from.day30RatePct,
    toDay30Pct: to.day30RatePct,
    fromAliveTodayPct: from.todayRatePct,
    toAliveTodayPct: to.todayRatePct,
    volumeMultiple,
    swapsMultiple,
    tradersMultiple,
    ...(feesMultiple !== null ? { feesMultiple } : {}),
    ...(combinedFees24hUsd !== null ? { combinedFees24hUsd } : {}),
    ...(combinedFees30dUsd !== null ? { combinedFees30dUsd } : {}),
    summary: sentences.join(' '),
  };
}

// --- Weekly history (a tiny JSON file in gitignored server/data) ---

const isoDay = (ms: number): string => new Date(ms).toISOString().slice(0, 10);

/** Monday of the UTC week containing `ms`, 'YYYY-MM-DD'. */
export function mondayOf(ms: number): string {
  const day = new Date(ms).getUTCDay(); // 0 = Sunday
  const back = (day + 6) % 7;
  return isoDay(Math.floor(ms / DAY_MS) * DAY_MS - back * DAY_MS);
}

export function historyPointFor(reports: DexSurvivalReport[], nowMs: number): ExtinctionHistoryPoint {
  const ratesByDex: ExtinctionHistoryPoint['ratesByDex'] = {};
  for (const r of reports) {
    if (r.sampleSize === 0) continue;
    ratesByDex[r.dexId] = {
      day7Pct: r.day7RatePct,
      day30Pct: r.day30RatePct,
      todayPct: r.todayRatePct,
      sampleSize: r.sampleSize,
    };
  }
  return { weekOf: mondayOf(nowMs), capturedAt: new Date(nowMs).toISOString(), ratesByDex };
}

/** Replace this week's entry in place (or append it), oldest first, keeping the last `maxWeeks`. */
export function upsertWeeklyHistory(
  history: ExtinctionHistoryPoint[],
  point: ExtinctionHistoryPoint,
  maxWeeks = HISTORY_WEEKS,
): ExtinctionHistoryPoint[] {
  const next = history.filter((h) => h.weekOf !== point.weekOf);
  next.push(point);
  next.sort((a, b) => a.weekOf.localeCompare(b.weekOf));
  return next.slice(-maxWeeks);
}

export function readHistory(path: string = HISTORY_PATH): ExtinctionHistoryPoint[] {
  if (!existsSync(path)) return [];
  try {
    const parsed = JSON.parse(readFileSync(path, 'utf8')) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((h): h is ExtinctionHistoryPoint => typeof h?.weekOf === 'string' && typeof h?.ratesByDex === 'object')
      : [];
  } catch {
    return []; // a corrupt history file restarts the series rather than breaking the lab
  }
}

/** Read, upsert this week's point and write atomically. Returns the updated history. */
export function recordWeeklySnapshot(
  point: ExtinctionHistoryPoint,
  path: string = HISTORY_PATH,
): ExtinctionHistoryPoint[] {
  const history = upsertWeeklyHistory(readHistory(path), point);
  try {
    mkdirSync(dirname(path), { recursive: true });
    const tmp = `${path}.${process.pid}.${randomUUID()}.tmp`;
    writeFileSync(tmp, JSON.stringify(history, null, 1));
    renameSync(tmp, path);
  } catch (err) {
    console.warn(`Extinction history not saved: ${(err as Error).message}`);
  }
  return history;
}

// --- Assembly ---

export function cohortWindow(nowMs: number): { from: string; to: string } {
  return windowOf(nowMs, COHORT.hoursMin, COHORT.hoursMax);
}

export function assembleLab(
  reports: DexSurvivalReport[],
  nowMs: number,
  weeklyHistory: ExtinctionHistoryPoint[],
  extraWaves: WavePools = {},
): ExtinctionLabData {
  const { from, to } = cohortWindow(nowMs);
  const cohortWaves = buildCohortWaves(reports, extraWaves, nowMs);
  const measuredExtra = cohortWaves.some((w) => w.id !== 'core-30d');
  const ranked = rankDexes(reports);
  if (ranked.length === 0) throw new Error('The Extinction Lab could not sample any pools right now.');
  const cut = launchDayCut(reports);
  return {
    generatedAt: new Date(nowMs).toISOString(),
    cohortLaunchedFrom: from,
    cohortLaunchedTo: to,
    liquidityThresholdUsd: LIQUIDITY_USD,
    activeVolumeThresholdUsd: ACTIVE_VOLUME_USD,
    method:
      `For each DEX, up to ${COHORT.target} pools launched ${COHORT.hoursMin / 24}–${COHORT.hoursMax / 24} days ago: the newest pools in ` +
      `${COHORT.slices} evenly spaced launch-hour slices (CoinGecko megafilter, sorted by creation time, never by volume), deduplicated by address. ` +
      `Only pools GeckoTerminal has indexed can be sampled: tens of thousands of Pump.fun bonding curves fail before they are ever indexed, ` +
      `so Pump.fun's true failure rate is higher than shown, while Meteora and Orca samples also include secondary pools for established ` +
      `tokens and xStocks (counted per DEX). The same pools are checked at every checkpoint; a day counts as active only with ` +
      `${usd(ACTIVE_VOLUME_USD)}+ traded in the daily OHLCV. Day 1: active on launch day or the day after. ` +
      `Day 7: active on a day ${CHECKPOINT_RULES[7].from}–${CHECKPOINT_RULES[7].to} and on ${CHECKPOINT_RULES[7].minActiveDays}+ days since launch. ` +
      `Day 30: active on a day ${CHECKPOINT_RULES[30].from}–${CHECKPOINT_RULES[30].to} and on ${CHECKPOINT_RULES[30].minActiveDays}+ days since launch, ` +
      `so one stray trade weeks later never counts as survival. ` +
      `Alive today needs ${usd(LIQUIDITY_USD)}+ liquidity and ${usd(ACTIVE_VOLUME_USD)}+ volume in the last 24 h. ` +
      `Checkpoint intervals use the Wilson score method at 95% confidence.` +
      (measuredExtra
        ? ` The ${EXTRA_WAVES.map((w) => w.label.replace(' old', '')).join(' and ')} comparison waves (up to ${WAVE_SAMPLE.target} pools per DEX from ` +
          `${WAVE_SAMPLE.slices} launch-hour slices) are measured on alive today only, from megafilter's live liquidity and 24 h volume.`
        : ''),
    headlineFinding: headlineFinding(ranked),
    highestSurvivalDex: ranked[0].dexId,
    lowestSurvivalDex: ranked[ranked.length - 1].dexId,
    dexes: reports,
    weeklyHistory,
    totalSampledPools: reports.reduce((sum, r) => sum + r.sampleSize, 0),
    cohortWaves,
    ...(cut ? { launchDayCut: cut } : {}),
  };
}

// --- CSV (RFC 4180: CRLF rows, fields with comma, quote or newline are quoted, quotes doubled) ---

export const CSV_HEADER = [
  'dex_id',
  'dex_name',
  'cohort_from',
  'cohort_to',
  'sample_size',
  'checkpoint',
  'alive_pools',
  'fossil_pools',
  'survival_rate_pct',
  'margin_of_error_95_pct',
  'median_liquidity_usd',
  'median_volume_24h_usd',
  'generated_at',
  'swaps_24h',
  'unique_traders_24h',
  'dex_volume_24h_usd',
  'dex_tvl_usd',
] as const;

export function csvField(value: string | number): string {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function formatSurvivalCsv(lab: ExtinctionLabData, includeWilson = false): string {
  const header = includeWilson ? [...CSV_HEADER, 'ci_low_95_pct', 'ci_high_95_pct'] : [...CSV_HEADER];
  const rows: Array<Array<string | number>> = [header];
  for (const dex of lab.dexes) {
    for (const c of dex.checkpoints) {
      const ci = wilson95(c.alivePools, c.sampledPools);
      rows.push([
        dex.dexId,
        dex.name,
        lab.cohortLaunchedFrom,
        lab.cohortLaunchedTo,
        dex.sampleSize,
        c.ageLabel,
        c.alivePools,
        c.fossilPools,
        c.survivalRatePct,
        c.marginOfErrorPct,
        c.medianLiquidityUsd,
        c.medianVolume24hUsd,
        lab.generatedAt,
        // DEX-level and live: the same on every checkpoint row of a DEX, blank when unmeasured.
        dex.usage24h?.swaps24h ?? '',
        dex.usage24h?.uniqueTraders24h ?? '',
        dex.usage24h?.volume24hUsd ?? '',
        dex.usage24h?.tvlUsd ?? '',
        ...(includeWilson ? [ci.ciLowPct ?? '', ci.ciHighPct ?? ''] : []),
      ]);
    }
  }
  // Comparison waves (core 30d is already the checkpoint rows above): one alive-today row per DEX.
  for (const wave of lab.cohortWaves ?? []) {
    if (wave.id === 'core-30d') continue;
    for (const d of wave.dexes) {
      const ci = wilson95(d.aliveToday, d.sampleSize);
      rows.push([
        d.dexId,
        d.dexName,
        wave.launchedFrom,
        wave.launchedTo,
        d.sampleSize,
        `Today (${wave.ageDaysLabel} wave)`,
        d.aliveToday,
        d.sampleSize - d.aliveToday,
        d.aliveTodayPct,
        d.marginPct,
        '',
        d.medianVolume24hUsd,
        lab.generatedAt,
        '',
        '',
        '',
        '',
        ...(includeWilson ? [ci.ciLowPct ?? '', ci.ciHighPct ?? ''] : []),
      ]);
    }
  }
  return rows.map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}

// --- DEX economics CSV: the board's numbers, one row per venue ---

export const DEX_ECONOMICS_CSV_HEADER = [
  'dex_id',
  'dex_name',
  'volume_24h_usd',
  'volume_7d_usd',
  'volume_30d_usd',
  'fees_24h_usd',
  'fees_7d_usd',
  'fees_30d_usd',
  'effective_fee_rate_24h_pct',
  'share_of_venue_fees_30d_pct',
  'share_of_venue_volume_30d_pct',
  'top20_buy_share_pct',
  'volume_fees_source',
  'buy_share_source',
  'generated_at',
] as const;

/**
 * Protocol-wide 24 h / 7 d / 30 d volume and fees per venue (DeFiLlama), the 24 h fee rate, 30 d shares
 * (the same venueEconomics30d behind the headline) and CoinGecko's top-20 buy share. A venue without
 * DeFiLlama totals falls back to CoinGecko's top-20 24 h volume, tagged as such, other cells blank.
 * Rows by 30 d volume, then the lab's venue order.
 */
export function formatDexEconomicsCsv(lab: ExtinctionLabData, generatedAt: string = lab.generatedAt): string {
  const rows: Array<Array<string | number>> = [[...DEX_ECONOMICS_CSV_HEADER]];
  const shares = new Map((venueEconomics30d(lab) ?? []).map((v) => [v.dexId, v]));
  const order = new Map(DEXES.map((d, i) => [d.id, i]));
  const dexes = [...lab.dexes].sort(
    (a, b) =>
      (b.usage24h?.protocolVolume30dUsd ?? -1) - (a.usage24h?.protocolVolume30dUsd ?? -1) ||
      (order.get(a.dexId) ?? 0) - (order.get(b.dexId) ?? 0),
  );
  const cell = (v: number | undefined): string | number => (v === undefined ? '' : v);
  for (const d of dexes) {
    const u = d.usage24h;
    const llama = u?.protocolVolume24hUsd !== undefined;
    const share = llama ? shares.get(d.dexId) : undefined;
    rows.push([
      d.dexId,
      d.name,
      llama ? u.protocolVolume24hUsd! : cell(u?.volume24hUsd),
      llama ? cell(u.protocolVolume7dUsd) : '',
      llama ? cell(u.protocolVolume30dUsd) : '',
      llama ? cell(u.protocolFees24hUsd) : '',
      llama ? cell(u.protocolFees7dUsd) : '',
      llama ? cell(u.protocolFees30dUsd) : '',
      llama ? cell(u.effectiveFeeRatePct) : '',
      cell(share?.feeShare30dPct),
      cell(share?.volumeShare30dPct),
      u && u.sampledTopPools > 0 ? u.buySharePct : '',
      !u ? '' : llama ? 'DeFiLlama' : 'CoinGecko',
      u && u.sampledTopPools > 0 ? 'CoinGecko' : '',
      generatedAt,
    ]);
  }
  return rows.map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}

// --- Live fetching ---

async function megafilterSlice(cfg: CoinGeckoConfig, dex: DexId, hourMin: number, hourMax: number): Promise<RawLabPool[]> {
  try {
    const body = await cgGet<{ data?: RawLabPool[] }>(
      cfg,
      '/onchain/pools/megafilter',
      {
        networks: 'solana',
        dexes: dex,
        pool_created_hour_min: hourMin,
        pool_created_hour_max: hourMax,
        sort: 'pool_created_at_desc',
        page: 1,
      },
      POOL_TTL_MS,
    );
    return body.data ?? [];
  } catch {
    return []; // one failed slice thins the sample; it never fakes it
  }
}

/** Daily candles reduced to [tsSec, volumeUsd], cached 6 h per pool. null when unmeasurable. */
async function poolCandles(cfg: CoinGeckoConfig, address: string): Promise<Array<[number, number]> | null> {
  try {
    return await extinctionCache().getOrFetch(
      `ohlcv:v1:${address}`,
      POOL_TTL_MS,
      async () => {
        try {
          const body = await cgGetUncached<RawOhlcv>(cfg, `/onchain/networks/solana/pools/${address}/ohlcv/day`, {
            aggregate: 1,
            limit: OHLCV_LIMIT,
            currency: 'usd',
          });
          return (body.data?.attributes?.ohlcv_list ?? []).map((row): [number, number] => [row[0], row[5]]);
        } catch (err) {
          if (err instanceof CoinGeckoError && err.status === 404) return null;
          throw err;
        }
      },
      { allowStaleOnError: true },
    );
  } catch {
    return null; // unmeasurable pools leave the sample rather than counting as dead
  }
}

async function measureDex(cfg: CoinGeckoConfig, meta: DexMeta): Promise<DexSurvivalReport> {
  const width = (COHORT.hoursMax - COHORT.hoursMin) / COHORT.slices;
  const slices = await Promise.all(
    Array.from({ length: COHORT.slices }, (_, i) => {
      const lo = Math.round(COHORT.hoursMin + width * i);
      return megafilterSlice(cfg, meta.id, lo, Math.round(lo + width));
    }),
  );
  const cohort = pickCohort(slices);
  const measured = await Promise.all(
    cohort.map(async (raw) => {
      const candles = await poolCandles(cfg, raw.attributes?.address ?? '');
      return candles ? toMeasuredPool(raw, candles) : null;
    }),
  );
  return buildDexReport(meta, measured.filter((p): p is MeasuredPool => p !== null));
}

/** One wave's live pools per DEX, alive-today only (megafilter carries liquidity and 24 h volume). */
async function measureWave(cfg: CoinGeckoConfig, spec: WaveSpec): Promise<Partial<Record<DexId, MeasuredPool[]>>> {
  const width = (spec.hoursMax - spec.hoursMin) / WAVE_SAMPLE.slices;
  const settled = await Promise.allSettled(
    DEXES.map(async (meta) => {
      const slices = await Promise.all(
        Array.from({ length: WAVE_SAMPLE.slices }, (_, i) => {
          const lo = Math.round(spec.hoursMin + width * i);
          return megafilterSlice(cfg, meta.id, lo, Math.round(lo + width));
        }),
      );
      const pools = pickCohort(slices, WAVE_SAMPLE.target)
        .map((raw) => toMeasuredPool(raw, []))
        .filter((p): p is MeasuredPool => p !== null);
      return [meta.id, pools] as const;
    }),
  );
  const byDex: Partial<Record<DexId, MeasuredPool[]>> = {};
  for (const r of settled) if (r.status === 'fulfilled') byDex[r.value[0]] = r.value[1];
  return byDex;
}

/** One DEX's live 24 h usage, cached 15 min; null when CoinGecko cannot answer. */
async function dexUsage(cfg: CoinGeckoConfig, dex: DexId): Promise<DexUsage24h | null> {
  try {
    return await extinctionCache().getOrFetch(
      `usage:v3:${dex}`,
      USAGE_TTL_MS,
      async () => {
        const body = await cgGetUncached<{ data?: RawUsagePool[] }>(cfg, `/onchain/networks/solana/dexes/${dex}/pools`, { page: 1 });
        const pools = body.data ?? [];
        const topPools = topPoolsOf(pools);
        return { ...aggregateDexUsage(pools), ...(topPools.length > 0 ? { topPools } : {}) };
      },
      { allowStaleOnError: true },
    );
  } catch {
    return null;
  }
}

/** The last computed lab, fresh or stale, without fetching; null if none has been built yet. */
export function peekExtinctionLab(): ExtinctionLabData | null {
  return extinctionCache().get<ExtinctionLabData>(LAB_KEY)?.value ?? null;
}

/**
 * The lab (survival cached 6 h) with live per-DEX usage attached: CoinGecko's top-pool microstructure and
 * DeFiLlama's protocol-wide volume and fees (both cached 15 min), plus a year of per-venue daily volume and
 * fees (cached 6 h). Any source may be missing.
 */
export async function getExtinctionLab(cfg: CoinGeckoConfig): Promise<ExtinctionLabData> {
  const [lab, usages, totals, series] = await Promise.all([
    computeLab(cfg),
    Promise.all(DEXES.map((d) => dexUsage(cfg, d.id))),
    getProtocolDexTotals(),
    getDailyVenueSeries(),
  ]);
  const usage: Partial<Record<DexId, DexUsage24h>> = {};
  DEXES.forEach((d, i) => {
    const u = usages[i];
    if (u && u.sampledTopPools > 0) usage[d.id] = withProtocolTotals(u, totals?.[d.id]);
  });
  const dexes = lab.dexes.map((d) => ({
    ...d,
    checkpoints: d.checkpoints.map((c) => ({ ...c, ...wilson95(c.alivePools, c.sampledPools) })),
  }));
  return withDailyVenueSeries(withUsage({ ...lab, dexes, method: lab.method.replace('Margins are 95% confidence (normal approximation).', 'Checkpoint intervals use the Wilson score method at 95% confidence.') }, usage), series);
}

/** The survival lab, cached 6 h; each fresh run upserts this week's point in the history file. */
async function computeLab(cfg: CoinGeckoConfig): Promise<ExtinctionLabData> {
  return extinctionCache().getOrFetch(
    LAB_KEY,
    LAB_TTL_MS,
    async () => {
      const [reports, waves] = await Promise.all([
        Promise.all(DEXES.map((meta) => measureDex(cfg, meta))),
        Promise.allSettled(EXTRA_WAVES.map((spec) => measureWave(cfg, spec))),
      ]);
      const now = Date.now();
      if (reports.every((r) => r.sampleSize === 0)) throw new Error('The Extinction Lab could not sample any pools right now.');
      const extra: WavePools = {};
      EXTRA_WAVES.forEach((spec, i) => {
        const w = waves[i];
        if (w.status === 'fulfilled') extra[spec.id] = w.value;
      });
      const history = recordWeeklySnapshot(historyPointFor(reports, now));
      return assembleLab(reports, now, history, extra);
    },
    { allowStaleOnError: true },
  );
}
