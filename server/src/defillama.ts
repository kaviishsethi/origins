// DeFiLlama: protocol-wide Solana DEX volume and fees, plus Solana's daily DeFi TVL and onchain DEX volume
// since 2021. CoinGecko's `/dexes/{dex}/pools` lists only a DEX's top 20 pools, which undercounts a venue
// like Pump.fun (10,000+ bonding curves) by ~40×; DeFiLlama sums every pool. CoinGecko stays the source for
// pool-level survival, buy/sell ratios and trader activity.
//
// Public and keyless. Every fetch is disk-cached with stale-on-error and resolves to null on failure, so a
// DeFiLlama outage never breaks /api/world or /api/extinction-lab.

import { fileURLToPath } from 'node:url';
import { DiskCache } from './cache.ts';
import type { DailyPoint, DexDailyVenuePoint, DexId, DexUsage24h, SolanaRwaProtocol } from '../../shared/types.ts';

const BASE = 'https://api.llama.fi';
const OVERVIEW_TTL_MS = 15 * 60_000;
const HISTORY_TTL_MS = 6 * 60 * 60_000;
const TIMEOUT_MS = 15_000;
const DATA_DIR = fileURLToPath(new URL('../data', import.meta.url));

// Lazy, so offline tests never touch the disk.
let llamaCache: DiskCache | undefined;
function cache(): DiskCache {
  llamaCache ??= new DiskCache({ dir: `${DATA_DIR}/defillama-cache`, maxEntries: 20 });
  return llamaCache;
}

// --- Raw DeFiLlama shapes ---

/** One protocol row of `/overview/dexs/solana` or `/overview/fees/solana` (Solana-only totals). */
export interface RawLlamaProtocol {
  name?: string;
  total24h?: number | null;
  total7d?: number | null;
  total30d?: number | null;
}

export interface RawLlamaOverview {
  protocols?: RawLlamaProtocol[];
  /** [epoch seconds, USD] per UTC day. */
  totalDataChart?: Array<[number, number]>;
  /** [epoch seconds, { protocol name: USD }] per UTC day. */
  totalDataChartBreakdown?: Array<[number, Record<string, number>]>;
}

export interface RawLlamaTvlPoint {
  date?: number;
  tvl?: number;
}

// --- Pure aggregation (tested offline) ---

export interface ProtocolDexTotals {
  protocolVolume24hUsd: number;
  protocolVolume7dUsd: number;
  protocolVolume30dUsd: number;
  protocolFees24hUsd: number;
  protocolFees7dUsd: number;
  protocolFees30dUsd: number;
  /** protocolFees24hUsd / protocolVolume24hUsd × 100, two decimals; 0 without volume. */
  effectiveFeeRatePct: number;
}

/** Daily Solana history keyed by 'YYYY-MM-DD'. */
export interface SolanaDefiHistory {
  tvlByDate: Map<string, number>;
  dexVolumeByDate: Map<string, number>;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);
const isoDay = (sec: number): string => new Date(sec * 1000).toISOString().slice(0, 10);

/**
 * DeFiLlama's Solana DEX total starts 2021-10-02, but its Raydium adapter starts 2022-08-15 and Orca's
 * 2022-09-14: before then the total omits the two largest venues and reads ~100× too low. Days before
 * this date are dropped rather than quoted.
 */
export const DEX_VOLUME_COVERED_FROM = '2022-09-14';

/**
 * The lab's DEX bucket for a DeFiLlama protocol name, or null. Pump.fun is the bonding-curve protocol only
 * ('pump.fun Mobile App' is a frontend routing the same trades); Raydium includes LaunchLab.
 */
export function dexBucketOf(name: string): DexId | null {
  const n = name.trim().toLowerCase();
  if (n === 'pump.fun') return 'pump-fun';
  if (n === 'pumpswap') return 'pumpswap';
  if (n.startsWith('raydium') || n === 'launchlab') return 'raydium';
  if (n.startsWith('meteora')) return 'meteora';
  if (n.startsWith('orca')) return 'orca';
  return null;
}

/** Sum DEX volume and fees per bucket. A bucket appears only when DeFiLlama reports volume for it. */
export function aggregateProtocolTotals(
  dexProtocols: RawLlamaProtocol[],
  feeProtocols: RawLlamaProtocol[],
): Partial<Record<DexId, ProtocolDexTotals>> {
  const sums = new Map<DexId, { v24: number; v7: number; v30: number; f24: number; f7: number; f30: number }>();
  const slot = (id: DexId) => {
    let s = sums.get(id);
    if (!s) sums.set(id, (s = { v24: 0, v7: 0, v30: 0, f24: 0, f7: 0, f30: 0 }));
    return s;
  };
  for (const p of dexProtocols) {
    const id = dexBucketOf(p.name ?? '');
    if (!id) continue;
    const s = slot(id);
    s.v24 += num(p.total24h);
    s.v7 += num(p.total7d);
    s.v30 += num(p.total30d);
  }
  for (const p of feeProtocols) {
    const id = dexBucketOf(p.name ?? '');
    if (!id || !sums.has(id)) continue;
    const s = slot(id);
    s.f24 += num(p.total24h);
    s.f7 += num(p.total7d);
    s.f30 += num(p.total30d);
  }
  const out: Partial<Record<DexId, ProtocolDexTotals>> = {};
  for (const [id, s] of sums) {
    if (s.v24 <= 0 && s.v30 <= 0) continue;
    out[id] = {
      protocolVolume24hUsd: Math.round(s.v24),
      protocolVolume7dUsd: Math.round(s.v7),
      protocolVolume30dUsd: Math.round(s.v30),
      protocolFees24hUsd: Math.round(s.f24),
      protocolFees7dUsd: Math.round(s.f7),
      protocolFees30dUsd: Math.round(s.f30),
      effectiveFeeRatePct: s.v24 > 0 ? round2((s.f24 / s.v24) * 100) : 0,
    };
  }
  return out;
}

const DEX_IDS: readonly DexId[] = ['pump-fun', 'pumpswap', 'raydium', 'meteora', 'orca'];
const zeroByDex = (): Record<DexId, number> => ({ 'pump-fun': 0, pumpswap: 0, raydium: 0, meteora: 0, orca: 0 });

/** One `totalDataChartBreakdown` → 'YYYY-MM-DD' → per-bucket USD, with the same names as aggregateProtocolTotals. */
function bucketedByDate(rows: unknown): Map<string, Record<DexId, number>> {
  const out = new Map<string, Record<DexId, number>>();
  if (!Array.isArray(rows)) return out;
  for (const row of rows) {
    if (!Array.isArray(row)) continue;
    const [sec, byName] = row as [unknown, unknown];
    if (typeof sec !== 'number' || !Number.isFinite(sec) || !byName || typeof byName !== 'object') continue;
    const date = isoDay(sec);
    const day = out.get(date) ?? zeroByDex();
    for (const [name, value] of Object.entries(byName as Record<string, unknown>)) {
      const id = dexBucketOf(name);
      if (id) day[id] += num(value);
    }
    out.set(date, day);
  }
  return out;
}

/**
 * Per-venue daily volume and fees from `/overview/dexs/solana` and `/overview/fees/solana` with
 * `excludeTotalDataChartBreakdown=false`, bucketed by dexBucketOf (so a copycat or a frontend never counts).
 * The current UTC day is still filling (DeFiLlama carries some adapters' last value forward), so only days
 * before `nowMs`'s UTC day are kept: the last 30 then sum to DeFiLlama's own `total30d`. Days on which no
 * venue reports volume are dropped; the last `maxDays` remain, oldest first, every venue present (0 = none).
 */
export function parseDailyVenueBreakdown(
  rawVolume: RawLlamaOverview | null | undefined,
  rawFees: RawLlamaOverview | null | undefined,
  maxDays = 365,
  nowMs: number = Date.now(),
): DexDailyVenuePoint[] {
  const today = isoDay(Math.floor(nowMs / 1000));
  const volume = bucketedByDate(rawVolume?.totalDataChartBreakdown);
  const fees = bucketedByDate(rawFees?.totalDataChartBreakdown);
  const out: DexDailyVenuePoint[] = [];
  for (const date of [...volume.keys()].sort()) {
    if (date >= today) continue;
    const v = volume.get(date)!;
    if (DEX_IDS.every((id) => v[id] <= 0)) continue;
    const f = fees.get(date) ?? zeroByDex();
    const round = (r: Record<DexId, number>): Record<DexId, number> => {
      const o = zeroByDex();
      for (const id of DEX_IDS) o[id] = Math.round(r[id]);
      return o;
    };
    out.push({ date, volumeByDex: round(v), feesByDex: round(f) });
  }
  return maxDays > 0 ? out.slice(-maxDays) : [];
}

/** CoinGecko's top-pool usage with DeFiLlama's protocol-wide totals attached (unchanged without them). */
export function withProtocolTotals(usage: DexUsage24h, totals: ProtocolDexTotals | undefined): DexUsage24h {
  return totals ? { ...usage, ...totals } : usage;
}

/** [epoch seconds, USD] → 'YYYY-MM-DD' → USD; non-positive and malformed points are dropped. */
export function seriesByDate(points: Array<[number, number]>): Map<string, number> {
  const out = new Map<string, number>();
  for (const [sec, value] of points) {
    if (!Number.isFinite(sec) || !(num(value) > 0)) continue;
    out.set(isoDay(sec), Math.round(value));
  }
  return out;
}

export function tvlByDate(rows: RawLlamaTvlPoint[]): Map<string, number> {
  return seriesByDate(rows.map((r): [number, number] => [Number(r.date), Number(r.tvl)]));
}

/** Attach tvlUsd and dexVolumeUsd to the days DeFiLlama covers; other days are returned untouched. */
export function withDefiHistory(daily: DailyPoint[], history: SolanaDefiHistory | null): DailyPoint[] {
  if (!history) return daily;
  return daily.map((d) => {
    const tvl = history.tvlByDate.get(d.date);
    const dex = history.dexVolumeByDate.get(d.date);
    if (tvl === undefined && dex === undefined) return d;
    return { ...d, ...(tvl !== undefined ? { tvlUsd: tvl } : {}), ...(dex !== undefined ? { dexVolumeUsd: dex } : {}) };
  });
}

// --- Live fetching (cached, never throws) ---

async function llamaGet<T>(path: string): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`DeFiLlama ${path} → HTTP ${res.status}`);
  return (await res.json()) as T;
}

/** Protocol-wide 24 h / 7 d / 30 d volume and fees per lab DEX, cached 15 min; null when unavailable. */
export async function getProtocolDexTotals(): Promise<Partial<Record<DexId, ProtocolDexTotals>> | null> {
  try {
    const totals = await cache().getOrFetch(
      'llama:protocol-totals:v2',
      OVERVIEW_TTL_MS,
      async () => {
        const [dexs, fees] = await Promise.all([
          llamaGet<RawLlamaOverview>('/overview/dexs/solana?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true'),
          llamaGet<RawLlamaOverview>('/overview/fees/solana?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=true'),
        ]);
        const out = aggregateProtocolTotals(dexs.protocols ?? [], fees.protocols ?? []);
        if (Object.keys(out).length === 0) throw new Error('DeFiLlama returned no Solana DEX protocols');
        return out;
      },
      { allowStaleOnError: true },
    );
    return totals;
  } catch {
    return null;
  }
}

/** Solana's daily DeFi TVL and onchain DEX volume, cached 6 h; null when unavailable. */
export async function getSolanaDefiHistory(): Promise<SolanaDefiHistory | null> {
  try {
    // Maps are not JSON: the cache holds [date, USD] pairs.
    const raw = await cache().getOrFetch(
      'llama:solana-history:v1',
      HISTORY_TTL_MS,
      async () => {
        const [tvl, dexs] = await Promise.all([
          llamaGet<RawLlamaTvlPoint[]>('/v2/historicalChainTvl/Solana'),
          llamaGet<RawLlamaOverview>('/overview/dexs/solana?excludeTotalDataChart=false&excludeTotalDataChartBreakdown=true'),
        ]);
        const value = {
          tvl: [...tvlByDate(Array.isArray(tvl) ? tvl : [])],
          dexVolume: [...seriesByDate(dexs.totalDataChart ?? [])].filter(([date]) => date >= DEX_VOLUME_COVERED_FROM),
        };
        if (value.tvl.length === 0 && value.dexVolume.length === 0) throw new Error('DeFiLlama returned no Solana history');
        return value;
      },
      { allowStaleOnError: true },
    );
    return { tvlByDate: new Map(raw.tvl), dexVolumeByDate: new Map(raw.dexVolume) };
  } catch {
    return null;
  }
}

/**
 * A year of per-venue daily volume and fees, cached 6 h: two calls (DEX volume and fees overviews with the
 * per-protocol breakdown). The cache holds only the parsed 365 days, not the multi-MB bodies. null when
 * unavailable.
 */
export async function getDailyVenueSeries(): Promise<DexDailyVenuePoint[] | null> {
  try {
    return await cache().getOrFetch(
      'llama:daily-venue-series:v1',
      HISTORY_TTL_MS,
      async () => {
        const [dexs, fees] = await Promise.all([
          llamaGet<RawLlamaOverview>('/overview/dexs/solana?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=false'),
          llamaGet<RawLlamaOverview>('/overview/fees/solana?excludeTotalDataChart=true&excludeTotalDataChartBreakdown=false'),
        ]);
        const series = parseDailyVenueBreakdown(dexs, fees);
        if (series.length === 0) throw new Error('DeFiLlama returned no per-venue daily breakdown');
        return series;
      },
      { allowStaleOnError: true },
    );
  } catch {
    return null;
  }
}

// --- Solana RWA protocols ---

/** A protocol needs this much TVL on Solana to be listed (filters out dust deployments). */
export const MIN_SOLANA_RWA_TVL_USD = 100_000;
const MAX_SOLANA_RWA_PROTOCOLS = 10;

/**
 * `/protocols` → RWA protocols with ≥ $100k TVL on Solana, largest first, top 10. Only DeFiLlama's 'RWA'
 * category counts: liquid staking and stablecoin issuers are other categories.
 */
export function parseSolanaRwaProtocols(raw: unknown): SolanaRwaProtocol[] {
  if (!Array.isArray(raw)) return [];
  const out: SolanaRwaProtocol[] = [];
  for (const p of raw as Array<Record<string, unknown>>) {
    if (!p || typeof p !== 'object' || p.category !== 'RWA') continue;
    const chainTvls = (p.chainTvls ?? {}) as Record<string, unknown>;
    const solana = num(chainTvls.Solana);
    if (solana < MIN_SOLANA_RWA_TVL_USD) continue;
    const total = Math.max(num(p.tvl), solana);
    const name = typeof p.name === 'string' ? p.name.trim() : '';
    if (!name) continue;
    const url = typeof p.url === 'string' && /^https?:\/\//.test(p.url) ? p.url : undefined;
    out.push({
      name,
      slug: typeof p.slug === 'string' && p.slug ? p.slug : name.toLowerCase().replace(/\s+/g, '-'),
      solanaTvlUsd: Math.round(solana),
      totalTvlUsd: Math.round(total),
      solanaSharePct: Math.round((solana / total) * 1000) / 10,
      ...(url ? { url } : {}),
    });
  }
  return out.sort((a, b) => b.solanaTvlUsd - a.solanaTvlUsd).slice(0, MAX_SOLANA_RWA_PROTOCOLS);
}

/** Solana RWA protocol TVLs, cached 6 h; [] when unavailable. */
export async function getSolanaRwaProtocols(): Promise<SolanaRwaProtocol[]> {
  try {
    return await cache().getOrFetch(
      'llama:solana-rwa-protocols:v1',
      HISTORY_TTL_MS,
      async () => {
        const out = parseSolanaRwaProtocols(await llamaGet<unknown>('/protocols'));
        if (out.length === 0) throw new Error('DeFiLlama returned no Solana RWA protocols');
        return out;
      },
      { allowStaleOnError: true },
    );
  } catch {
    return [];
  }
}
