// First Cities: tokenized real-world assets against TradFi, and their life on Solana. Three questions, each
// answered from live CoinGecko data:
//   1. Scale: how big is each tokenized asset class next to its cited TradFi market?
//   2. While Wall Street sleeps: how much of a tokenized stock's 7-day movement came with the NYSE shut?
//   3. Adoption: who holds Solana's tokenized assets and how much do they trade onchain?
//
// Every upstream body is reduced to the few numbers used and cached in its own small disk cache.

import { fileURLToPath } from 'node:url';
import { cgGetOptional, cgGetUncached } from './coingecko.ts';
import type { CoinGeckoConfig } from './coingecko.ts';
import { DiskCache } from './cache.ts';
import { aggregateDexUsage, csvField } from './extinction.ts';
import type { RawUsagePool } from './extinction.ts';
import { getSolanaRwaProtocols } from './defillama.ts';
import { fetchSolanaRwaRegistry, mergeRegistryWithCoinGeckoCatalog, REGISTRY_CATALOG_NOTE } from './tokensXyz.ts';
import { getSolanaPlatforms } from './world.ts';
import type {
  GoldHistoryPoint,
  OffHoursAsset,
  OffHoursPoint,
  RwaBiomeData,
  RwaProductLeader,
  SolanaRwaAsset,
  SolanaRwaBucket,
  SolanaRwaCatalogItem,
  SolanaRwaCatalogSummary,
  SpotReferenceSpread,
  StablecoinComplianceSummary,
  TradFiScaleItem,
} from '../../shared/types.ts';

const HOUR_MS = 3_600_000;
const RWA_TTL_MS = 60 * 60_000;
const CHART_TTL_MS = 60 * 60_000;
const ONCHAIN_TTL_MS = 30 * 60_000;
const GOLD_TTL_MS = 6 * 60 * 60_000;
const ISSUERS_TTL_MS = 24 * 60 * 60_000;
const RWA_KEY = 'origins:rwa:v8';
const POOL_VOLUME_TTL_MS = 60 * 60_000;
const SUPPLY_TTL_MS = 60 * 60_000;
/** CoinGecko onchain `tokens/multi` takes at most 30 addresses per call. */
const MULTI_MAX = 30;
const GOLD_DAYS = 365;
const GOLD_WINDOW_DAYS = 90;
const SPOT_TTL_MS = 15 * 60_000;

const OFF_HOURS_ASSETS = 5;
/** A tokenized stock needs this much 24 h volume to say anything about off-hours price discovery. */
const MIN_STOCK_VOLUME_USD = 1_000_000;
const RWA_ASSETS = 3;
/** Consecutive samples further apart than this are a data gap, not an hourly return. */
const MAX_RETURN_GAP_MS = 2 * HOUR_MS;
/** CoinGecko's 7-day chart is ~169 hourly samples: keep them all, thin only a longer series. */
const MAX_CHART_POINTS = 200;
/** Leading products shown per bucket (tokenized treasuries, tokenized stocks). */
const TOP_PRODUCTS_PER_BUCKET = 6;

/** CoinGecko stablecoin categories that slice the market by regulation and yield. */
const COMPLIANCE_CATEGORIES = {
  geniusAct: 'genius-act-compliant-stablecoin',
  mica: 'mica-compliant-stablecoin',
  yieldBearing: 'yield-bearing-stablecoins',
} as const;

/** The tokenized stock compared against CoinGecko's cross-venue RWA reference price. */
const SPOT_REFERENCE = { rwaId: 'nvidia', coinId: 'nvidia-xstock', symbol: 'NVDAx', referenceName: 'NVIDIA (CoinGecko tokenized reference)' } as const;

/**
 * Solana-issued RWA tokens beyond xStocks, checked in this order of preference. Each must still resolve to an
 * SPL mint in CoinGecko's platform list to be shown.
 */
const SOLANA_RWA_CANDIDATES = [
  'ondo-us-dollar-yield',
  'hashnote-usyc',
  'blackrock-usd-institutional-digital-liquidity-fund',
  'superstate-short-duration-us-government-securities-fund-ustb',
  'ousg',
  'onyc',
] as const;

/** Issuers active on Solana, featured first when CoinGecko tracks them. */
const FEATURED_ISSUERS = [
  'xstocks-ecosystem',
  'ondo-tokenized-assets',
  'securitize-ecosystem',
  'backpack-securities-ecosystem',
  'paxos-ecosystem',
] as const;

/** World Gold Council: all gold ever mined, end-2024 (tonnes). Valued at the live tokenized gold price. */
const GOLD_ABOVE_GROUND_TONNES = 216_265;
const TROY_OZ_PER_TONNE = 32_150.7466;

interface TradFiBenchmark {
  id: TradFiScaleItem['id'];
  label: string;
  coingeckoCategoryId: string;
  tradfiLabel: string;
  /** Fixed benchmark in USD; gold is priced live instead (null). */
  tradfiUsd: number | null;
  sourceCitation: string;
}

export const TRADFI_BENCHMARKS: readonly TradFiBenchmark[] = [
  {
    id: 'gold',
    label: 'Tokenized gold',
    coingeckoCategoryId: 'tokenized-gold',
    tradfiLabel: 'Global above-ground gold',
    tradfiUsd: null,
    sourceCitation: `World Gold Council, above-ground stocks (${GOLD_ABOVE_GROUND_TONNES.toLocaleString('en-US')} t, end-2024) at the live gold price`,
  },
  {
    id: 'equities',
    label: 'Tokenized stocks',
    coingeckoCategoryId: 'tokenized-stock',
    tradfiLabel: 'US equity market',
    tradfiUsd: 60.0e12,
    sourceCitation: 'SIFMA Capital Markets Fact Book, US equity market capitalization (~$60.0T)',
  },
  {
    id: 'stablecoins',
    label: 'Stablecoins',
    coingeckoCategoryId: 'stablecoins',
    tradfiLabel: 'US M2 money supply',
    tradfiUsd: 21.5e12,
    sourceCitation: 'Federal Reserve H.6 Money Stock Measures, M2 (~$21.5T)',
  },
  {
    id: 'treasuries',
    label: 'Tokenized US Treasuries',
    coingeckoCategoryId: 'tokenized-treasuries',
    tradfiLabel: 'Marketable US Treasuries',
    tradfiUsd: 28.0e12,
    sourceCitation: 'US Treasury Monthly Statement of the Public Debt / SIFMA, marketable Treasuries outstanding (~$28.0T)',
  },
  {
    id: 'private-credit',
    label: 'Tokenized private credit',
    coingeckoCategoryId: 'tokenized-private-credit',
    tradfiLabel: 'Global private credit',
    tradfiUsd: 1.7e12,
    sourceCitation: 'Preqin 2024, global private credit assets under management (~$1.7T)',
  },
];

const DATA_DIR = fileURLToPath(new URL('../data', import.meta.url));
let rwaCacheInstance: DiskCache | undefined;
function rwaCache(): DiskCache {
  rwaCacheInstance ??= new DiskCache({ dir: `${DATA_DIR}/rwa-cache`, maxEntries: 120 });
  return rwaCacheInstance;
}

// --- Raw CoinGecko shapes ---

export interface RawCategoryRow {
  id?: string;
  market_cap?: number | null;
  volume_24h?: number | null;
}

export interface RawMarketCoin {
  id?: string;
  symbol?: string;
  name?: string;
  current_price?: number | null;
  market_cap?: number | null;
  total_volume?: number | null;
  price_change_percentage_24h?: number | null;
}

interface RawTokenInfo {
  data?: {
    attributes?: {
      holders?: {
        count?: number | null;
        distribution_percentage?: { top_10?: string | null; rest?: string | null } | null;
      } | null;
    };
  };
}

// --- Pure math (tested offline) ---

const round1 = (n: number): number => Math.round(n * 10) / 10;
const round2 = (n: number): number => Math.round(n * 100) / 100;
/** Three significant figures, so 1.29% and 12.3% both stay readable. */
export const sig3 = (n: number): number => (n === 0 || !Number.isFinite(n) ? 0 : Number(n.toPrecision(3)));

/**
 * A share of a TradFi market, in percent. Tiny shares (< 0.01%) keep exactly four decimals (0.0047), larger
 * ones three significant figures (1.3), so the page, CSV, headline and dispatch all quote the same figure.
 */
export function roundSharePct(pct: number): number {
  if (pct === 0 || !Number.isFinite(pct)) return 0;
  if (Math.abs(pct) < 0.01) return Math.round(pct * 1e4) / 1e4;
  return sig3(pct);
}

/** '0.0047%' / '1.3%': the one way a TradFi share is written in prose. */
export function fmtSharePct(pct: number): string {
  const v = roundSharePct(pct);
  return `${v !== 0 && Math.abs(v) < 0.01 ? v.toFixed(4) : String(v)}%`;
}

/**
 * NYSE full-day closures and 1 pm early closes, by ET date. Only the window the 7-day chart can see needs to
 * be right; extend each year.
 */
const NYSE_HOLIDAYS = new Set([
  '2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03',
  '2026-09-07', '2026-11-26', '2026-12-25',
  '2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05',
  '2027-09-06', '2027-11-25', '2027-12-24',
]);
const NYSE_EARLY_CLOSES = new Set(['2026-11-27', '2026-12-24', '2027-11-26']);

const nyFormat = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

/** True during a regular NYSE session: Mon–Fri 09:30 ≤ ET < 16:00 (13:00 on early closes), not on holidays. */
export function isNyseOpen(tsMs: number): boolean {
  const parts: Record<string, string> = {};
  for (const p of nyFormat.formatToParts(new Date(tsMs))) parts[p.type] = p.value;
  if (parts.weekday === 'Sat' || parts.weekday === 'Sun') return false;
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  if (NYSE_HOLIDAYS.has(date)) return false;
  const minutes = (Number(parts.hour) % 24) * 60 + Number(parts.minute);
  const close = NYSE_EARLY_CLOSES.has(date) ? 13 * 60 : 16 * 60;
  return minutes >= 9 * 60 + 30 && minutes < close;
}

const positive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0;

/** One asset class against its benchmark; 24 h volume adds its daily turnover. */
export function tradfiScaleItem(b: TradFiBenchmark, tokenizedUsd: number, tradfiUsd: number, volume24hUsd?: number | null): TradFiScaleItem {
  return {
    id: b.id,
    label: b.label,
    coingeckoCategoryId: b.coingeckoCategoryId,
    tokenizedUsd: Math.round(tokenizedUsd),
    tradfiLabel: b.tradfiLabel,
    tradfiUsd: Math.round(tradfiUsd),
    sharePct: tradfiUsd > 0 ? roundSharePct((tokenizedUsd / tradfiUsd) * 100) : 0,
    headroomMultiple: tokenizedUsd > 0 ? Math.round(tradfiUsd / tokenizedUsd) : 0,
    sourceCitation: b.sourceCitation,
    ...(positive(volume24hUsd) && tokenizedUsd > 0
      ? { volume24hUsd: Math.round(volume24hUsd), dailyTurnoverPct: round2((volume24hUsd / tokenizedUsd) * 100) }
      : {}),
  };
}

/**
 * Every benchmark whose category has a market cap; gold is valued at `goldPriceUsd` per troy ounce. When
 * `gold` (the latest matched PAXG and XAUT daily close) is given, tokenized gold's size and volume come from it instead
 * of the category, so the scale bar and the gold chart quote one value.
 */
export function buildTradfiScale(
  categories: RawCategoryRow[],
  goldPriceUsd: number | null,
  gold?: { marketCapUsd: number; volume24hUsd?: number | null } | null,
): TradFiScaleItem[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  return TRADFI_BENCHMARKS.flatMap((b) => {
    const row = byId.get(b.coingeckoCategoryId);
    const fromGold = b.id === 'gold' && gold && positive(gold.marketCapUsd);
    const mcap = fromGold ? gold.marketCapUsd : row?.market_cap;
    const volume = fromGold ? gold.volume24hUsd : row?.volume_24h;
    const tradfi = b.tradfiUsd ?? (goldPriceUsd ? GOLD_ABOVE_GROUND_TONNES * TROY_OZ_PER_TONNE * goldPriceUsd : 0);
    if (!positive(mcap) || tradfi <= 0) return [];
    return [tradfiScaleItem(b, mcap, tradfi, volume)];
  });
}

/** GENIUS Act, MiCA and yield-bearing slices as shares of all stablecoins; null without the total. */
export function buildStablecoinCompliance(categories: RawCategoryRow[]): StablecoinComplianceSummary | null {
  const cap = (id: string): number => {
    const v = categories.find((c) => c.id === id)?.market_cap;
    return positive(v) ? v : 0;
  };
  const total = cap('stablecoins');
  if (total <= 0) return null;
  const slice = (id: string): [number, number] => {
    const usd = Math.min(cap(id), total);
    return [Math.round(usd), round1((usd / total) * 100)];
  };
  const [geniusActUsd, geniusActSharePct] = slice(COMPLIANCE_CATEGORIES.geniusAct);
  const [micaUsd, micaSharePct] = slice(COMPLIANCE_CATEGORIES.mica);
  const [yieldBearingUsd, yieldBearingSharePct] = slice(COMPLIANCE_CATEGORIES.yieldBearing);
  return { totalStablecoinsUsd: Math.round(total), geniusActUsd, geniusActSharePct, micaUsd, micaSharePct, yieldBearingUsd, yieldBearingSharePct };
}

/** The top valid products of one bucket, by market cap. */
export function productLeaders(rows: RawMarketCoin[], bucket: RwaProductLeader['bucket'], max = TOP_PRODUCTS_PER_BUCKET): RwaProductLeader[] {
  return rows
    .filter(validCoin)
    .sort((a, b) => (b.market_cap ?? 0) - (a.market_cap ?? 0))
    .slice(0, max)
    .map((c) => ({
      id: c.id!,
      symbol: upperSymbol(c),
      name: c.name ?? c.id!,
      bucket,
      priceUsd: c.current_price!,
      marketCapUsd: Math.round(c.market_cap!),
      volume24hUsd: Math.round(positive(c.total_volume) ? c.total_volume : 0),
      change24hPct: typeof c.price_change_percentage_24h === 'number' && Number.isFinite(c.price_change_percentage_24h) ? round2(c.price_change_percentage_24h) : null,
    }));
}

/** Onchain price against a reference price; null unless both are positive. */
export function spotSpread(symbol: string, referenceName: string, referencePriceUsd: unknown, onchainPriceUsd: unknown): SpotReferenceSpread | null {
  if (!positive(referencePriceUsd) || !positive(onchainPriceUsd)) return null;
  return {
    symbol,
    referenceName,
    referencePriceUsd: Number(referencePriceUsd.toPrecision(6)),
    onchainPriceUsd: Number(onchainPriceUsd.toPrecision(6)),
    spreadPct: round2((onchainPriceUsd / referencePriceUsd - 1) * 100),
  };
}

/**
 * Split consecutive hourly returns by whether the NYSE was open at the hour's midpoint. Gaps over two
 * hours are skipped rather than counted as one big move.
 */
export function offHoursStats(
  prices: Array<[number, number]>,
): Omit<OffHoursAsset, 'coinId' | 'symbol' | 'name' | 'priceUsd' | 'marketCapUsd'> {
  const clean = prices.filter(([t, p]) => Number.isFinite(t) && Number.isFinite(p) && p > 0).sort((a, b) => a[0] - b[0]);
  let openSum = 0;
  let closedSum = 0;
  let openN = 0;
  let closedN = 0;
  let biggest = 0;
  let biggestAt = 0;
  for (let i = 1; i < clean.length; i++) {
    const [t0, p0] = clean[i - 1];
    const [t1, p1] = clean[i];
    const gap = t1 - t0;
    if (gap <= 0 || gap > MAX_RETURN_GAP_MS) continue;
    const r = (p1 / p0 - 1) * 100;
    if (isNyseOpen(t0 + gap / 2)) {
      openSum += Math.abs(r);
      openN++;
    } else {
      closedSum += Math.abs(r);
      closedN++;
      if (Math.abs(r) > Math.abs(biggest)) {
        biggest = r;
        biggestAt = t1;
      }
    }
  }
  const total = openSum + closedSum;
  return {
    offHoursMoveSharePct: total > 0 ? round1((closedSum / total) * 100) : 0,
    offHoursTimeSharePct: openN + closedN > 0 ? round1((closedN / (openN + closedN)) * 100) : 0,
    offHoursAvgAbsMovePct: closedN > 0 ? round2(closedSum / closedN) : 0,
    nyseOpenAvgAbsMovePct: openN > 0 ? round2(openSum / openN) : 0,
    biggestOffHoursMovePct: round2(biggest),
    biggestOffHoursMoveAt: biggestAt ? new Date(biggestAt).toISOString() : '',
    hourlyPoints: samplePoints(clean, MAX_CHART_POINTS),
  };
}

/** At most `max` evenly spaced points (always keeping the last), tagged open/closed. */
export function samplePoints(prices: Array<[number, number]>, max: number): OffHoursPoint[] {
  const step = Math.max(1, Math.ceil(prices.length / max));
  const picked = prices.filter((_, i) => i % step === 0 || i === prices.length - 1);
  return picked.map(([ts, price]) => ({ ts, price: Number(price.toPrecision(6)), nyseOpen: isNyseOpen(ts) }));
}

/** The last sample of each UTC day, oldest first. */
export function dailyLast(series: Array<[number, number]>): { date: string; marketCapUsd: number }[] {
  const byDay = new Map<string, [number, number]>();
  for (const [ts, v] of series) {
    if (!Number.isFinite(ts) || !Number.isFinite(v)) continue;
    const day = new Date(ts).toISOString().slice(0, 10);
    const prev = byDay.get(day);
    if (!prev || ts >= prev[0]) byDay.set(day, [ts, v]);
  }
  return [...byDay.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, [, v]]) => ({ date, marketCapUsd: Math.round(v) }));
}

const DAY_MS = 24 * HOUR_MS;

/**
 * The trading day a CoinGecko daily sample closes: a point stamped exactly 00:00 UTC is the previous UTC
 * day's close (CoinGecko's daily contract); any other stamp is an intraday value of its own day.
 */
export function closeDateOf(tsMs: number): string {
  const day = tsMs % DAY_MS === 0 ? tsMs - DAY_MS : tsMs;
  return new Date(day).toISOString().slice(0, 10);
}

/** The last sample per close date (see closeDateOf), oldest first. */
function lastByCloseDate(series: Array<[number, number]> | undefined): Map<string, number> {
  const byDay = new Map<string, [number, number]>();
  for (const pt of series ?? []) {
    const [ts, v] = pt ?? [];
    if (!Number.isFinite(ts) || !positive(v)) continue;
    const date = closeDateOf(ts);
    const prev = byDay.get(date);
    if (!prev || ts >= prev[0]) byDay.set(date, [ts, v]);
  }
  return new Map([...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([d, [, v]]) => [d, v]));
}

export interface RawGoldChart {
  tokenized_prices?: Array<[number, number]>;
  tokenized_market_caps?: Array<[number, number]>;
  tokenized_total_volumes?: Array<[number, number]>;
}

export interface GoldSeries {
  history: GoldHistoryPoint[];
  /** Latest tokenized gold price per troy ounce. */
  priceUsd: number | null;
  /** Volume on the latest close date (the same day as the last history point). */
  volume24hUsd: number | null;
}

/**
 * `/rwas/gold/market_chart` → daily closes dated by the day they close, with price and implied troy ounces
 * where the price series has the same day. Market cap is the spine: a day without it is not a point.
 */
export function parseGoldChart(body: RawGoldChart | null | undefined, maxDays = GOLD_DAYS): GoldSeries {
  return goldSeriesFromCloses(
    lastByCloseDate(body?.tokenized_market_caps),
    lastByCloseDate(body?.tokenized_prices),
    lastByCloseDate(body?.tokenized_total_volumes),
    maxDays,
  );
}

function goldSeriesFromCloses(
  caps: Map<string, number>,
  prices: Map<string, number>,
  volumes: Map<string, number>,
  maxDays = GOLD_DAYS,
): GoldSeries {
  const history: GoldHistoryPoint[] = [...caps.entries()].slice(-maxDays).map(([date, cap]) => {
    const price = prices.get(date);
    return {
      date,
      marketCapUsd: Math.round(cap),
      ...(price ? { priceUsd: round2(price), impliedSupplyOz: Math.round(cap / price) } : {}),
    };
  });
  const lastPrice = [...prices.values()].at(-1);
  const lastDate = history.at(-1)?.date;
  const lastVolume = lastDate ? volumes.get(lastDate) : undefined;
  return { history, priceUsd: lastPrice ?? null, volume24hUsd: lastVolume ? Math.round(lastVolume) : null };
}

/**
 * Hourly onchain volume of a tokenized stock's top Solana pool ([tsSec, volumeUsd] candles), set beside its
 * price points: each point gets the candle of the UTC hour containing it, and the 7-day volume is split by
 * whether the NYSE was open at each candle's midpoint (the same midpoint rule as the price returns).
 * Unchanged without candles.
 */
export function withHourlyVolume(asset: OffHoursAsset, candles: Array<[number, number]> | null | undefined): OffHoursAsset {
  const clean = (candles ?? []).filter(([t, v]) => Number.isFinite(t) && Number.isFinite(v) && v >= 0);
  if (clean.length === 0) return asset;
  const byHour = new Map<number, number>();
  let total = 0;
  let closed = 0;
  for (const [tsSec, v] of clean) {
    const hour = Math.floor((tsSec * 1000) / HOUR_MS);
    if (byHour.has(hour)) continue; // one candle per hour
    byHour.set(hour, v);
    total += v;
    if (!isNyseOpen(hour * HOUR_MS + HOUR_MS / 2)) closed += v;
  }
  return {
    ...asset,
    hourlyPoints: asset.hourlyPoints.map((p) => {
      const v = byHour.get(Math.floor(p.ts / HOUR_MS));
      return v === undefined ? p : { ...p, volumeUsd: Math.round(v) };
    }),
    totalVolume7dUsd: Math.round(total),
    ...(total > 0 ? { offHoursVolumeSharePct: round1((closed / total) * 100) } : {}),
  };
}

/** The address of the pool with the most 24 h volume, or null. */
export function topPoolAddress(pools: RawUsagePool[]): string | null {
  let best: string | null = null;
  let bestVolume = -1;
  for (const p of pools) {
    const address = p.attributes?.address;
    const v = Number(p.attributes?.volume_usd?.h24) || 0;
    if (address && v > bestVolume) {
      bestVolume = v;
      best = address;
    }
  }
  return best;
}

/** Holders and 24 h DEX activity for one mint. */
export function solanaAssetStats(
  info: RawTokenInfo | null,
  pools: RawUsagePool[],
): Pick<SolanaRwaAsset, 'holdersCount' | 'top10Pct' | 'restPct' | 'uniqueTraders24h' | 'swaps24h' | 'dexVolume24hUsd' | 'dexLiquidityUsd' | 'topDex' | 'poolsSampled'> {
  const holders = info?.data?.attributes?.holders;
  const pctOrNull = (v: string | null | undefined): number | null => {
    const n = Number(v);
    return v !== null && v !== undefined && v !== '' && Number.isFinite(n) ? round1(n) : null;
  };
  const usage = aggregateDexUsage(pools);
  let topDex: string | null = null;
  let topVolume = -1;
  for (const p of pools) {
    const v = Number(p.attributes?.volume_usd?.h24) || 0;
    const dex = p.relationships?.dex?.data?.id;
    if (dex && v > topVolume) {
      topVolume = v;
      topDex = dex;
    }
  }
  return {
    holdersCount: typeof holders?.count === 'number' && holders.count > 0 ? holders.count : null,
    top10Pct: pctOrNull(holders?.distribution_percentage?.top_10),
    restPct: pctOrNull(holders?.distribution_percentage?.rest),
    uniqueTraders24h: usage.uniqueTraders24h,
    swaps24h: usage.swaps24h,
    dexVolume24hUsd: usage.volume24hUsd,
    dexLiquidityUsd: usage.tvlUsd,
    topDex,
    poolsSampled: usage.sampledTopPools,
  };
}

const pctHr = (v: number): string => `${v.toFixed(2)}%/hr`;

/**
 * One factual sentence from the live numbers. The off-hours finding is the closed-hours share beside the
 * per-hour move in and out of session, never framed as a surprise: whether the token moved more or less
 * while the NYSE slept is read straight off the two rates.
 */
export function rwaHeadline(scale: TradFiScaleItem[], offHours: OffHoursAsset[]): string {
  const equities = scale.find((s) => s.id === 'equities');
  const lead = offHours[0];
  const sleeps = lead
    ? `$${lead.symbol} kept trading through the ${Math.round(lead.offHoursTimeSharePct)}% of hours the NYSE was closed` +
      (lead.offHoursAvgAbsMovePct > 0 && lead.nyseOpenAvgAbsMovePct > 0
        ? ` (${pctHr(lead.offHoursAvgAbsMovePct)} off-hours vs ${pctHr(lead.nyseOpenAvgAbsMovePct)} in session)`
        : '')
    : '';
  if (equities && lead) return `Tokenized stocks are ${fmtSharePct(equities.sharePct)} of US equities, and ${sleeps}.`;
  if (lead) return `${sleeps}.`;
  const biggest = [...scale].sort((a, b) => b.sharePct - a.sharePct)[0];
  if (biggest) return `${biggest.label} are ${fmtSharePct(biggest.sharePct)} of the ${biggest.tradfiLabel}.`;
  return 'Real-world asset data is unavailable right now.';
}

const RWA_BASE_METHOD =
  'Scale: CoinGecko category market caps against cited TradFi benchmarks (gold valued at the live tokenized gold price). ' +
  'While Wall Street sleeps: CoinGecko hourly prices for the most liquid xStocks over 7 days (an aggregate price across venues), ' +
  'each hourly return tagged by whether the NYSE regular session (09:30–16:00 ET, weekdays, holidays and early closes excluded) was open at the hour’s midpoint; ' +
  'the off-hours share of |returns| is shown beside the share of hours the NYSE was closed, its no-signal baseline. ' +
  'Turnover: CoinGecko category 24 h volume ÷ category market cap. ' +
  'Adoption: holders from CoinGecko onchain token info; 24 h traders and swaps summed across each mint’s top Solana pools (pool-level, not distinct wallets). ' +
  'Solana RWA protocols: DeFiLlama TVL on Solana for protocols in its RWA category. ' +
  'Gold: CoinGecko PAXG + XAUT market caps on matched daily closes (the 00:00 UTC point is the previous day’s close); its latest close is also the gold scale value. ' +
  'Onchain volume: hourly candles of each xStock’s top Solana pool (by 24 h volume), split by NYSE session at the candle midpoint. ';

export const RWA_METHOD = RWA_BASE_METHOD +
  'Catalog market caps are the Solana SPL mint supply × CoinGecko price where CoinGecko onchain reports the mint supply, otherwise CoinGecko’s all-chain figure (tagged per token).';

const REGISTRY_RWA_METHOD = RWA_BASE_METHOD +
  'Catalog market caps use RWA.xyz or Allium Solana values from the Solana Foundation Asset Registry when available, with CoinGecko and registry market cap fallbacks tagged by scope.';

// --- CSV (long format: one metric per row) ---

export const RWA_CSV_HEADER = ['section', 'asset_id', 'symbol', 'metric', 'value', 'unit', 'source', 'generated_at'] as const;

/** Tokenized gold comes from the matched PAXG and XAUT series whenever the payload has it (see buildTradfiScale). */
const scaleSource = (rwa: RwaBiomeData, s: TradFiScaleItem): string =>
  s.id === 'gold' && (rwa.goldHistory365d?.length ?? 0) > 0 ? 'CoinGecko RWA gold (latest daily close)' : `CoinGecko category ${s.coingeckoCategoryId}`;

export function formatRwaCsv(rwa: RwaBiomeData): string {
  const rows: Array<Array<string | number>> = [[...RWA_CSV_HEADER]];
  const add = (section: string, id: string, symbol: string, metric: string, value: string | number | null, unit: string, source = 'CoinGecko'): void => {
    if (value === null || value === '') return;
    rows.push([section, id, symbol, metric, value, unit, source, rwa.generatedAt]);
  };
  for (const s of rwa.tradfiScale) {
    add('tradfi_scale', s.id, '', 'tokenized_usd', s.tokenizedUsd, 'usd', scaleSource(rwa, s));
    add('tradfi_scale', s.id, '', 'tradfi_usd', s.tradfiUsd, 'usd', s.sourceCitation);
    add('tradfi_scale', s.id, '', 'share_pct', fmtSharePct(s.sharePct).slice(0, -1), 'pct');
    add('tradfi_scale', s.id, '', 'headroom_multiple', s.headroomMultiple, 'x');
  }
  for (const a of rwa.offHours) {
    add('off_hours', a.coinId, a.symbol, 'off_hours_move_share_pct', a.offHoursMoveSharePct, 'pct');
    add('off_hours', a.coinId, a.symbol, 'off_hours_time_share_pct', a.offHoursTimeSharePct, 'pct');
    add('off_hours', a.coinId, a.symbol, 'off_hours_avg_abs_move_pct', a.offHoursAvgAbsMovePct, 'pct');
    add('off_hours', a.coinId, a.symbol, 'nyse_open_avg_abs_move_pct', a.nyseOpenAvgAbsMovePct, 'pct');
    add('off_hours', a.coinId, a.symbol, 'biggest_off_hours_move_pct', a.biggestOffHoursMovePct, 'pct');
    add('off_hours', a.coinId, a.symbol, 'biggest_off_hours_move_at', a.biggestOffHoursMoveAt, 'iso8601');
  }
  for (const a of rwa.solanaAssets) {
    add('solana_adoption', a.coinId, a.symbol, 'mint', a.mint, 'spl_mint');
    add('solana_adoption', a.coinId, a.symbol, 'market_cap_usd', a.marketCapUsd, 'usd');
    add('solana_adoption', a.coinId, a.symbol, 'holders_count', a.holdersCount, 'count');
    add('solana_adoption', a.coinId, a.symbol, 'top10_holders_pct', a.top10Pct, 'pct');
    add('solana_adoption', a.coinId, a.symbol, 'unique_traders_24h', a.uniqueTraders24h, 'count');
    add('solana_adoption', a.coinId, a.symbol, 'swaps_24h', a.swaps24h, 'count');
    add('solana_adoption', a.coinId, a.symbol, 'dex_volume_24h_usd', a.dexVolume24hUsd, 'usd');
    add('solana_adoption', a.coinId, a.symbol, 'dex_liquidity_usd', a.dexLiquidityUsd, 'usd');
  }
  for (const g of rwa.goldHistory365d ?? rwa.goldHistory90d) {
    add('gold_history', 'gold', 'XAU', `market_cap_usd:${g.date}`, g.marketCapUsd, 'usd');
    if (g.priceUsd !== undefined) add('gold_history', 'gold', 'XAU', `price_usd:${g.date}`, g.priceUsd, 'usd');
    if (g.impliedSupplyOz !== undefined) add('gold_history', 'gold', 'XAU', `implied_supply_oz:${g.date}`, g.impliedSupplyOz, 'troy_oz');
  }
  for (const a of rwa.offHours) {
    if (a.totalVolume7dUsd !== undefined) add('off_hours', a.coinId, a.symbol, 'top_pool_volume_7d_usd', a.totalVolume7dUsd, 'usd', 'CoinGecko onchain');
    if (a.offHoursVolumeSharePct !== undefined) add('off_hours', a.coinId, a.symbol, 'off_hours_volume_share_pct', a.offHoursVolumeSharePct, 'pct', 'CoinGecko onchain');
  }
  const registryCatalog = rwa.solanaCatalog?.note === REGISTRY_CATALOG_NOTE;
  const solanaCatalogSource = registryCatalog
    ? 'Solana Foundation Asset Registry and CoinGecko'
    : 'CoinGecko onchain mint supply × CoinGecko price';
  for (const i of rwa.solanaCatalog?.items ?? []) {
    const solana = i.marketCapScope === 'solana';
    const source = solana || registryCatalog ? solanaCatalogSource : 'CoinGecko';
    add('solana_catalog', i.id, i.symbol, solana ? 'solana_market_cap_usd' : 'global_market_cap_usd', i.marketCapUsd, 'usd', source);
  }
  if (rwa.solanaCatalog?.solanaMarketCapTotalUsd !== undefined) {
    add('solana_catalog', 'all', '', 'solana_market_cap_total_usd', rwa.solanaCatalog.solanaMarketCapTotalUsd, 'usd', solanaCatalogSource);
  }
  for (const s of rwa.tradfiScale) {
    if (s.volume24hUsd === undefined) continue;
    add('tradfi_scale', s.id, '', 'volume_24h_usd', s.volume24hUsd, 'usd', scaleSource(rwa, s));
    add('tradfi_scale', s.id, '', 'daily_turnover_pct', s.dailyTurnoverPct ?? null, 'pct');
  }
  for (const p of rwa.solanaProtocols ?? []) {
    add('solana_rwa_protocol', p.slug, '', 'solana_tvl_usd', p.solanaTvlUsd, 'usd', 'DeFiLlama');
    add('solana_rwa_protocol', p.slug, '', 'total_tvl_usd', p.totalTvlUsd, 'usd', 'DeFiLlama');
    add('solana_rwa_protocol', p.slug, '', 'solana_share_pct', p.solanaSharePct, 'pct', 'DeFiLlama');
  }
  const c = rwa.stablecoinCompliance;
  if (c) {
    add('stablecoin_compliance', 'stablecoins', '', 'total_usd', c.totalStablecoinsUsd, 'usd', 'CoinGecko category stablecoins');
    add('stablecoin_compliance', 'genius-act', '', 'market_cap_usd', c.geniusActUsd, 'usd', `CoinGecko category ${COMPLIANCE_CATEGORIES.geniusAct}`);
    add('stablecoin_compliance', 'genius-act', '', 'share_pct', c.geniusActSharePct, 'pct');
    add('stablecoin_compliance', 'mica', '', 'market_cap_usd', c.micaUsd, 'usd', `CoinGecko category ${COMPLIANCE_CATEGORIES.mica}`);
    add('stablecoin_compliance', 'mica', '', 'share_pct', c.micaSharePct, 'pct');
    add('stablecoin_compliance', 'yield-bearing', '', 'market_cap_usd', c.yieldBearingUsd, 'usd', `CoinGecko category ${COMPLIANCE_CATEGORIES.yieldBearing}`);
    add('stablecoin_compliance', 'yield-bearing', '', 'share_pct', c.yieldBearingSharePct, 'pct');
  }
  return rows.map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}

const upperSymbol = (coin: RawMarketCoin): string => {
  const s = coin.symbol ?? '';
  // xStocks tickers end in a lowercase x ('NVDAx'); everything else is upper case.
  return /x$/i.test(s) && (coin.id ?? '').includes('xstock') ? `${s.slice(0, -1).toUpperCase()}x` : s.toUpperCase();
};

// --- Solana RWA catalog: every CoinGecko RWA with a live Solana SPL contract ---

/** CoinGecko categories scanned for the catalog, in dedupe priority order (first bucket wins). */
export const SOLANA_CATALOG_CATEGORIES: ReadonlyArray<{ category: string; bucket: SolanaRwaBucket; perPage: number }> = [
  { category: 'tokenized-treasuries', bucket: 'treasuries', perPage: 100 },
  { category: 'tokenized-gold', bucket: 'gold', perPage: 50 },
  { category: 'xstocks-ecosystem', bucket: 'stocks', perPage: 100 },
  { category: 'tokenized-products', bucket: 'credit-funds', perPage: 100 },
];
const BUCKET_PRIORITY: readonly SolanaRwaBucket[] = ['treasuries', 'gold', 'stocks', 'credit-funds'];
export const SOLANA_CATALOG_MAX_ITEMS = 60;
export const SOLANA_CATALOG_NOTE =
  'CoinGecko tokens with a live Solana SPL contract. Market cap is the Solana mint supply × price where CoinGecko onchain reports that supply; tokens tagged global show CoinGecko’s all-chain market cap.';
/**
 * A Solana-only value cannot exceed the all-chain one: above this multiple (price-timing slack) the mint's
 * total supply includes unissued or treasury tokens, so the figure is ambiguous and the token stays global.
 */
export const MAX_SOLANA_TO_GLOBAL = 1.05;

/** One SPL mint from CoinGecko onchain `tokens/multi`, reduced. */
export interface SolanaMintStats {
  /** Mint supply in whole tokens (normalized_total_supply, or total_supply / 10^decimals). */
  supply: number;
  /** Liquidity and 24 h volume across the mint's Solana pools. */
  reserveUsd: number;
  volume24hUsd: number;
}

export interface RawMultiToken {
  attributes?: {
    address?: string;
    decimals?: number | null;
    total_supply?: string | null;
    normalized_total_supply?: string | null;
    total_reserve_in_usd?: string | null;
    volume_usd?: { h24?: string | null } | null;
  };
}

/** `tokens/multi` rows → stats by mint. A row without a positive supply is left out (it stays global). */
export function parseMultiTokens(rows: RawMultiToken[] | null | undefined): Record<string, SolanaMintStats> {
  const out: Record<string, SolanaMintStats> = {};
  for (const r of rows ?? []) {
    const a = r?.attributes;
    if (!a?.address) continue;
    const normalized = Number(a.normalized_total_supply);
    const raw = Number(a.total_supply);
    const decimals = Number(a.decimals);
    const supply = positive(normalized)
      ? normalized
      : positive(raw) && Number.isInteger(decimals) && decimals >= 0
        ? raw / 10 ** decimals
        : 0;
    if (!positive(supply)) continue;
    const reserve = Number(a.total_reserve_in_usd);
    const volume = Number(a.volume_usd?.h24);
    out[a.address] = { supply, reserveUsd: positive(reserve) ? Math.round(reserve) : 0, volume24hUsd: positive(volume) ? Math.round(volume) : 0 };
  }
  return out;
}

/**
 * Intersect the RWA category lists with CoinGecko's Solana contract index, dedupe by coin id (treasuries,
 * then gold, then stocks, then credit/funds), count every match and keep the largest 60 for the UI.
 */
/** The catalog's coins as (id, mint) pairs, deduped in bucket priority order: the mints to look up onchain. */
function catalogEntries(
  sources: ReadonlyArray<{ bucket: SolanaRwaBucket; rows: readonly RawMarketCoin[] }>,
  solanaAddresses: Readonly<Record<string, string>>,
): Array<{ coin: RawMarketCoin; bucket: SolanaRwaBucket; mint: string }> {
  const ordered = [...sources].sort((a, b) => BUCKET_PRIORITY.indexOf(a.bucket) - BUCKET_PRIORITY.indexOf(b.bucket));
  const seen = new Set<string>();
  const out: Array<{ coin: RawMarketCoin; bucket: SolanaRwaBucket; mint: string }> = [];
  for (const { bucket, rows } of ordered) {
    for (const coin of rows) {
      const id = coin.id;
      const mint = id ? solanaAddresses[id]?.trim() : '';
      if (!id || !mint || seen.has(id)) continue;
      seen.add(id);
      out.push({ coin, bucket, mint });
    }
  }
  return out;
}

/** Every mint the catalog will list, deduped. */
export function catalogMints(
  sources: ReadonlyArray<{ bucket: SolanaRwaBucket; rows: readonly RawMarketCoin[] }>,
  solanaAddresses: Readonly<Record<string, string>>,
): string[] {
  return [...new Set(catalogEntries(sources, solanaAddresses).map((e) => e.mint))];
}

export function buildSolanaRwaCatalog(
  sources: ReadonlyArray<{ bucket: SolanaRwaBucket; rows: readonly RawMarketCoin[] }>,
  solanaAddresses: Readonly<Record<string, string>>,
  solanaMints: Readonly<Record<string, SolanaMintStats>> = {},
  maxItems = SOLANA_CATALOG_MAX_ITEMS,
): SolanaRwaCatalogSummary {
  const all: SolanaRwaCatalogItem[] = catalogEntries(sources, solanaAddresses).map(({ coin, bucket, mint }) => {
    const id = coin.id!;
    const change = coin.price_change_percentage_24h;
    const priceUsd = positive(coin.current_price) ? coin.current_price : 0;
    const globalCap = positive(coin.market_cap) ? Math.round(coin.market_cap) : 0;
    const onchain = solanaMints[mint];
    const solanaCap = onchain && priceUsd > 0 ? Math.round(onchain.supply * priceUsd) : 0;
    // Solana-scoped only when the mint supply is reported AND checks out against an all-chain figure: a mint
    // with no global market cap (no circulating supply on CoinGecko) cannot be verified.
    const solana = solanaCap > 0 && globalCap > 0 && solanaCap <= globalCap * MAX_SOLANA_TO_GLOBAL;
    return {
      id,
      symbol: upperSymbol(coin),
      name: coin.name ?? id,
      bucket,
      mint,
      priceUsd,
      marketCapUsd: solana ? solanaCap : globalCap,
      volume24hUsd: positive(coin.total_volume) ? Math.round(coin.total_volume) : 0,
      change24hPct: typeof change === 'number' && Number.isFinite(change) ? round2(change) : null,
      geckoTerminalUrl: `https://www.geckoterminal.com/solana/tokens/${mint}`,
      marketCapScope: solana ? 'solana' : 'global',
      ...(solana ? { globalMarketCapUsd: globalCap } : {}),
      ...(onchain ? { solanaPoolLiquidityUsd: onchain.reserveUsd, solanaVolume24hUsd: onchain.volume24hUsd } : {}),
    };
  });
  const count = (b: SolanaRwaBucket): number => all.filter((i) => i.bucket === b).length;
  const scoped = all.filter((i) => i.marketCapScope === 'solana');
  return {
    totalCount: all.length,
    countsByBucket: { stocks: count('stocks'), treasuries: count('treasuries'), gold: count('gold'), creditFunds: count('credit-funds') },
    note: SOLANA_CATALOG_NOTE,
    ...(scoped.length > 0
      ? { solanaMarketCapTotalUsd: scoped.reduce((sum, i) => sum + i.marketCapUsd, 0), solanaScopedCount: scoped.length }
      : {}),
    items: all
      .sort((a, b) => b.marketCapUsd - a.marketCapUsd || b.volume24hUsd - a.volume24hUsd)
      .slice(0, maxItems),
  };
}

// --- Live fetching ---

async function safe<T>(label: string, run: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await run();
  } catch (err) {
    console.warn(`RWA ${label} unavailable: ${(err as Error).message}`);
    return fallback;
  }
}

async function categoryCaps(cfg: CoinGeckoConfig): Promise<RawCategoryRow[]> {
  return rwaCache().getOrFetch(
    'categories:v2',
    RWA_TTL_MS,
    async () => {
      const wanted = new Set([...TRADFI_BENCHMARKS.map((b) => b.coingeckoCategoryId), ...Object.values(COMPLIANCE_CATEGORIES)]);
      const all = await cgGetUncached<RawCategoryRow[]>(cfg, '/coins/categories', { order: 'market_cap_desc' });
      return all.filter((c) => c.id && wanted.has(c.id)).map((c) => ({ id: c.id, market_cap: c.market_cap, volume_24h: c.volume_24h }));
    },
    { allowStaleOnError: true },
  );
}

interface GoldTokenChart {
  market_caps?: Array<[number, number]>;
  prices?: Array<[number, number]>;
  total_volumes?: Array<[number, number]>;
}

/** A combined close needs both dominant tokens on the same trading day. */
export function combineGoldTokenCharts(paxg: GoldTokenChart, xaut: GoldTokenChart): GoldSeries {
  const pairs = (left: Array<[number, number]> | undefined, right: Array<[number, number]> | undefined, divisor = 1) => {
    const byDay = lastByCloseDate(right);
    const combined = new Map<string, number>();
    for (const [date, value] of lastByCloseDate(left)) {
      const other = byDay.get(date);
      if (other !== undefined) combined.set(date, (value + other) / divisor);
    }
    return combined;
  };
  return goldSeriesFromCloses(
    pairs(paxg.market_caps, xaut.market_caps),
    pairs(paxg.prices, xaut.prices, 2),
    pairs(paxg.total_volumes, xaut.total_volumes),
  );
}

async function goldSeries(cfg: CoinGeckoConfig): Promise<GoldSeries> {
  return rwaCache().getOrFetch(
    'gold-chart:v3',
    GOLD_TTL_MS,
    async () => {
      const [paxg, xaut] = await Promise.all(['pax-gold', 'tether-gold'].map((coin) =>
        cgGetUncached<GoldTokenChart>(cfg, `/coins/${coin}/market_chart`, { vs_currency: 'usd', days: GOLD_DAYS }),
      ));
      return combineGoldTokenCharts(paxg, xaut);
    },
    { allowStaleOnError: true },
  );
}

/** Hourly [tsSec, volumeUsd] candles of one pool, last 168 hours, cached 1 h; null when unavailable. */
async function poolHourlyVolume(cfg: CoinGeckoConfig, pool: string): Promise<Array<[number, number]> | null> {
  return rwaCache().getOrFetch(
    `pool-hourly:v1:${pool}`,
    POOL_VOLUME_TTL_MS,
    async () => {
      const body = await cgGetOptional<{ data?: { attributes?: { ohlcv_list?: Array<[number, number, number, number, number, number]> } } }>(
        cfg,
        `/onchain/networks/solana/pools/${pool}/ohlcv/hour`,
        { aggregate: 1, limit: 168, currency: 'usd' },
        POOL_VOLUME_TTL_MS,
      );
      const list = body?.data?.attributes?.ohlcv_list;
      return list ? list.map((row): [number, number] => [row[0], row[5]]) : null;
    },
    { allowStaleOnError: true },
  );
}

/** Solana mint supply and pool stats for every catalog mint, 30 per call, cached 1 h per batch. */
async function solanaMintStats(cfg: CoinGeckoConfig, mints: string[]): Promise<Record<string, SolanaMintStats>> {
  const sorted = [...mints].sort();
  const batches: string[][] = [];
  for (let i = 0; i < sorted.length; i += MULTI_MAX) batches.push(sorted.slice(i, i + MULTI_MAX));
  const parts = await Promise.all(
    batches.map((batch) =>
      safe(
        'solana mint supply',
        () =>
          rwaCache().getOrFetch(
            `solana-mints:v1:${batch.join(',')}`,
            SUPPLY_TTL_MS,
            async () => {
              const body = await cgGetUncached<{ data?: RawMultiToken[] }>(cfg, `/onchain/networks/solana/tokens/multi/${batch.join(',')}`);
              return parseMultiTokens(body.data);
            },
            { allowStaleOnError: true },
          ),
        {},
      ),
    ),
  );
  return Object.assign({}, ...parts);
}

async function issuers(cfg: CoinGeckoConfig): Promise<{ total: number; featured: string[] }> {
  return rwaCache().getOrFetch(
    'issuers:v1',
    ISSUERS_TTL_MS,
    async () => {
      const list = await cgGetUncached<Array<{ id?: string; name?: string }>>(cfg, '/rwas/issuers/list');
      const byId = new Map(list.map((i) => [i.id, i.name ?? i.id ?? '']));
      const featured = FEATURED_ISSUERS.flatMap((id) => (byId.has(id) ? [byId.get(id)!] : []));
      return { total: list.length, featured };
    },
    { allowStaleOnError: true },
  );
}

async function marketRows(cfg: CoinGeckoConfig, params: Record<string, string | number>): Promise<RawMarketCoin[]> {
  const key = `markets:v2:${Object.entries(params).map(([k, v]) => `${k}=${v}`).join('&')}`;
  return rwaCache().getOrFetch(
    key,
    RWA_TTL_MS,
    async () => {
      const rows = await cgGetUncached<RawMarketCoin[]>(cfg, '/coins/markets', { vs_currency: 'usd', ...params });
      return rows.map((c) => ({
        id: c.id,
        symbol: c.symbol,
        name: c.name,
        current_price: c.current_price,
        market_cap: c.market_cap,
        total_volume: c.total_volume,
        price_change_percentage_24h: c.price_change_percentage_24h,
      }));
    },
    { allowStaleOnError: true },
  );
}

/** Latest CoinGecko tokenized reference price for an RWA (cross-venue aggregate); null when unavailable. */
async function rwaReferencePrice(cfg: CoinGeckoConfig, rwaId: string): Promise<number | null> {
  const body = await cgGetOptional<{ tokenized_prices?: Array<[number, number]> }>(
    cfg,
    `/rwas/${encodeURIComponent(rwaId)}/market_chart`,
    { vs_currency: 'usd', days: 1 },
    SPOT_TTL_MS,
  );
  const last = body?.tokenized_prices?.at(-1)?.[1];
  return positive(last) ? last : null;
}

async function hourlyPrices(cfg: CoinGeckoConfig, coinId: string): Promise<Array<[number, number]>> {
  return rwaCache().getOrFetch(
    `chart7d:v1:${coinId}`,
    CHART_TTL_MS,
    async () => {
      const body = await cgGetUncached<{ prices?: Array<[number, number]> }>(cfg, `/coins/${encodeURIComponent(coinId)}/market_chart`, {
        vs_currency: 'usd',
        days: 7,
      });
      return body.prices ?? [];
    },
    { allowStaleOnError: true },
  );
}

/** Holders and pool activity for one mint, plus its top pool's address, cached 30 min. */
async function onchainStats(
  cfg: CoinGeckoConfig,
  mint: string,
): Promise<{ stats: ReturnType<typeof solanaAssetStats>; topPool: string | null }> {
  return rwaCache().getOrFetch(
    `onchain:v2:${mint}`,
    ONCHAIN_TTL_MS,
    async () => {
      const [info, pools] = await Promise.all([
        cgGetOptional<RawTokenInfo>(cfg, `/onchain/networks/solana/tokens/${mint}/info`, {}, ONCHAIN_TTL_MS),
        cgGetOptional<{ data?: RawUsagePool[] }>(cfg, `/onchain/networks/solana/tokens/${mint}/pools`, { page: 1 }, ONCHAIN_TTL_MS),
      ]);
      return { stats: solanaAssetStats(info, pools?.data ?? []), topPool: topPoolAddress(pools?.data ?? []) };
    },
    { allowStaleOnError: true },
  );
}

const validCoin = (c: RawMarketCoin): boolean =>
  Boolean(c.id) && (c.current_price ?? 0) > 0 && (c.market_cap ?? 0) > 0;

async function buildRwa(cfg: CoinGeckoConfig): Promise<RwaBiomeData> {
  const leaders = (category: string) => marketRows(cfg, { category, order: 'market_cap_desc', per_page: 8, page: 1 });
  // Same params (and so the same cache entry) for the xStocks list and the catalog's stocks bucket.
  const catalogRows = (category: string, perPage: number) =>
    marketRows(cfg, { category, order: 'market_cap_desc', per_page: perPage, page: 1 });
  const catalogFetch = Promise.all(
    SOLANA_CATALOG_CATEGORIES.filter((c) => c.category !== 'xstocks-ecosystem').map(async ({ category, bucket, perPage }) => ({
      bucket,
      rows: await safe(`catalog ${category}`, () => catalogRows(category, perPage), []),
    })),
  );
  const [categories, gold, issuerInfo, xstocks, rwaCoins, platforms, treasuryRows, stockRows, solanaProtocols, referencePrice, catalogSources, registry] = await Promise.all([
    safe('categories', () => categoryCaps(cfg), []),
    safe('gold chart', (): Promise<GoldSeries> => goldSeries(cfg), { history: [], priceUsd: null, volume24hUsd: null }),
    safe('issuers', () => issuers(cfg), { total: 0, featured: [] }),
    safe('xstocks', () => catalogRows('xstocks-ecosystem', 100), []),
    safe('rwa coins', () => marketRows(cfg, { ids: SOLANA_RWA_CANDIDATES.join(','), order: 'market_cap_desc' }), []),
    safe('platforms', () => getSolanaPlatforms(cfg), { addresses: {}, primary: {} }),
    safe('treasury leaders', () => leaders('tokenized-treasuries'), []),
    safe('stock leaders', () => leaders('tokenized-stock'), []),
    getSolanaRwaProtocols(),
    safe('spot reference', () => rwaReferencePrice(cfg, SPOT_REFERENCE.rwaId), null),
    catalogFetch,
    fetchSolanaRwaRegistry().catch(() => {
      console.warn('RWA Tokens.xyz registry unavailable');
      return null;
    }),
  ]);

  // One gold value: the scale bar reads the chart's latest close whenever the chart is there.
  const lastGold = gold.history.at(-1);
  const tradfiScale = buildTradfiScale(categories, gold.priceUsd, lastGold ? { marketCapUsd: lastGold.marketCapUsd, volume24hUsd: gold.volume24hUsd } : null);

  // The most liquid tokenized stocks, by market cap: thin listings say nothing about price discovery.
  const stocks = xstocks.filter((c) => validCoin(c) && (c.total_volume ?? 0) >= MIN_STOCK_VOLUME_USD).slice(0, OFF_HOURS_ASSETS);
  const offHoursRaw = await Promise.all(
    stocks.map(async (coin): Promise<OffHoursAsset | null> => {
      const mint = platforms.addresses[coin.id!];
      const [prices, candles] = await Promise.all([
        safe(`chart ${coin.id}`, () => hourlyPrices(cfg, coin.id!), []),
        mint
          ? safe(`pool volume ${coin.id}`, async () => {
              const { topPool } = await onchainStats(cfg, mint);
              return topPool ? poolHourlyVolume(cfg, topPool) : null;
            }, null)
          : Promise.resolve(null),
      ]);
      if (prices.length < 24) return null;
      return withHourlyVolume(
        {
          coinId: coin.id!,
          symbol: upperSymbol(coin),
          name: coin.name ?? coin.id!,
          priceUsd: coin.current_price!,
          marketCapUsd: Math.round(coin.market_cap!),
          ...offHoursStats(prices),
        },
        candles,
      );
    }),
  );
  const offHours = offHoursRaw.filter((a): a is OffHoursAsset => a !== null);

  // Adoption: the same xStocks, plus the largest Solana-issued RWA tokens that actually trade on Solana
  // (an institutional fund with a dozen whitelisted holders and no pool has no onchain life to show).
  const rwaCandidates = SOLANA_RWA_CANDIDATES.flatMap((id) => {
    const coin = rwaCoins.find((c) => c.id === id);
    return coin && validCoin(coin) ? [coin] : [];
  })
    .filter((c) => platforms.addresses[c.id!])
    .sort((a, b) => (b.market_cap ?? 0) - (a.market_cap ?? 0));
  const adoptionCoins = [
    ...stocks.map((coin) => ({ coin, kind: 'xstock' as const })),
    ...rwaCandidates.map((coin) => ({ coin, kind: 'rwa' as const })),
  ].filter(({ coin }) => platforms.addresses[coin.id!]);
  const measured = (
    await Promise.all(
      adoptionCoins.map(async ({ coin, kind }): Promise<SolanaRwaAsset | null> => {
        const mint = platforms.addresses[coin.id!];
        const stats = (await safe(`onchain ${coin.id}`, () => onchainStats(cfg, mint), null))?.stats;
        if (!stats) return null;
        return { coinId: coin.id!, symbol: upperSymbol(coin), name: coin.name ?? coin.id!, mint, kind, marketCapUsd: Math.round(coin.market_cap!), ...stats };
      }),
    )
  ).filter((a): a is SolanaRwaAsset => a !== null);
  const solanaAssets = [
    ...measured.filter((a) => a.kind === 'xstock'),
    ...measured.filter((a) => a.kind === 'rwa' && a.poolsSampled > 0).slice(0, RWA_ASSETS),
  ];

  const hasRegistry = Boolean(registry?.items.length);
  if (!hasRegistry && tradfiScale.length === 0 && offHours.length === 0 && solanaAssets.length === 0) {
    throw new Error('Real-world asset data is unavailable right now.');
  }

  const stablecoinCompliance = buildStablecoinCompliance(categories);
  const topProducts = [...productLeaders(treasuryRows, 'treasuries'), ...productLeaders(stockRows, 'stocks')];
  const catalogInput = [...catalogSources, { bucket: 'stocks' as const, rows: xstocks }];
  const mintStats = await solanaMintStats(cfg, catalogMints(catalogInput, platforms.addresses));
  const cgCatalog = buildSolanaRwaCatalog(catalogInput, platforms.addresses, mintStats, Infinity);
  const solanaCatalog = registry?.items.length ? mergeRegistryWithCoinGeckoCatalog(registry.items, cgCatalog) : cgCatalog;
  const nvdax = [...xstocks, ...stockRows].find((c) => c.id === SPOT_REFERENCE.coinId);
  const spread = spotSpread(SPOT_REFERENCE.symbol, SPOT_REFERENCE.referenceName, referencePrice, nvdax?.current_price);

  return {
    generatedAt: new Date().toISOString(),
    method: hasRegistry ? REGISTRY_RWA_METHOD : RWA_METHOD,
    headlineFinding: rwaHeadline(tradfiScale, offHours),
    tradfiScale,
    offHours,
    solanaAssets,
    goldHistory90d: gold.history.slice(-GOLD_WINDOW_DAYS),
    ...(gold.history.length > 0 ? { goldHistory365d: gold.history } : {}),
    totalTrackedIssuers: issuerInfo.total,
    featuredIssuers: issuerInfo.featured,
    ...(stablecoinCompliance ? { stablecoinCompliance } : {}),
    ...(topProducts.length > 0 ? { topProducts } : {}),
    ...(solanaProtocols.length > 0
      ? { solanaProtocols, totalSolanaRwaTvlUsd: solanaProtocols.reduce((sum, p) => sum + p.solanaTvlUsd, 0) }
      : {}),
    ...(spread ? { spotSpread: spread } : {}),
    ...(solanaCatalog.totalCount > 0 ? { solanaCatalog } : {}),
  };
}

/** One complete First Cities snapshot, cached for 1 h. */
function getRwaSnapshot(cfg: CoinGeckoConfig): Promise<RwaBiomeData> {
  const key = process.env.TOKENS_XYZ_API_KEY?.trim() ? RWA_KEY : `${RWA_KEY}:coingecko`;
  return rwaCache().getOrFetch(key, RWA_TTL_MS, () => buildRwa(cfg), { allowStaleOnError: true });
}

export async function getRwaData(cfg: CoinGeckoConfig): Promise<RwaBiomeData> {
  const snapshot = await getRwaSnapshot(cfg);
  const catalog = snapshot.solanaCatalog;
  if (!catalog) return snapshot;
  const limit = catalog.note === REGISTRY_CATALOG_NOTE ? 100 : SOLANA_CATALOG_MAX_ITEMS;
  return { ...snapshot, solanaCatalog: { ...catalog, items: catalog.items.slice(0, limit) } };
}

export async function getRwaCatalog(cfg: CoinGeckoConfig): Promise<SolanaRwaCatalogSummary | undefined> {
  return (await getRwaSnapshot(cfg)).solanaCatalog;
}
