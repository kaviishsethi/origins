// Solana Stories: the records the history episodes are cut from (docs/stories). One cached snapshot holds the biggest
// Solana memecoin on every day of CoinGecko's record, the reign of each #1, the daily market cap of every coin that wore
// the crown, and the hourly peak of every coin that wore the crown or was ever worth $500M at a daily close. A second
// holds Solana's own record for the episodes about the network: SOL's daily market cap and Solana's daily DEX volume.
//
// The rules were checked by hand against the raw API before any film used them
// (docs/research/memecoin-history-2026-12-05.md, local only):
// - Universe: CoinGecko's Solana Meme category, Solana-native coins only (a category entry can be a token bridged from
//   another chain). A coin is measured when its ATH price × supply, or its market cap today, reaches $100M: half of the
//   smallest #1 since 2023. Smaller coins were checked once for the 2022 floor and the 2023 lull; none came close.
// - Daily caps are glitch-repaired. A day whose implied supply (market cap ÷ price) sits 1.5× away from the median of
//   its ±7 neighbours, or whose cap is more than 4× their median, carries the coin's previous good day. This removes a
//   phantom $31B BILL and supply misreads on TRUMP without touching real launches.
// - Peaks and $1B crossings are hourly, with the same supply check against the ±24 neighbouring hours, around each
//   coin's daily high, in its first 30 days and just before its first $1B close.

import { fileURLToPath } from 'node:url';
import type { MemeHistoryData, MemePeak, SolanaHistoryData } from '../../shared/types.ts';
import { DiskCache } from './cache.ts';
import { CoinGeckoError, cgGetUncached, type CoinGeckoConfig } from './coingecko.ts';
import { getSolanaDefiHistory } from './defillama.ts';

export const CATEGORY = 'solana-meme-coins';
export const UNIVERSE_MIN_USD = 100e6;
export const CLUB_USD = 1e9;
/** A coin whose repaired daily high reaches this gets an hourly look for its true peak. */
export const PEAK_GATE_USD = 500e6;
export const REIGN_MIN_DAYS = 7;
const SUPPLY_JUMP = 1.5;
const CAP_SPIKE = 4;
const DAILY_NEIGHBOURS = 7;
const HOURLY_NEIGHBOURS = 24;
/** The hourly window around a coin's daily peak: 89 days, inside the range endpoint's 90-day hourly limit. */
const PEAK_WINDOW = { before: 45, after: 44 } as const;
/** A new coin's first days, where launch spikes live. */
const LAUNCH_DAYS = 30;
const DAY_MS = 86_400_000;
const PAGE = 250;

const SNAPSHOT_KEY = 'origins:stories:meme-history:v2';
const SNAPSHOT_TTL_MS = 3 * 60 * 60_000;
const PLATFORM_TTL_MS = 30 * DAY_MS;
/** Hourly windows that ended over two days ago are history; they keep a month. */
const SETTLED_TTL_MS = 30 * DAY_MS;

export const METHOD =
  'The biggest Solana memecoin each day is the largest CoinGecko market cap (circulating supply) among Solana-native ' +
  'coins in CoinGecko’s Solana Meme category, from each coin’s daily history. A coin is measured when its all-time-high ' +
  'price × supply, or its market cap today, is at least $100M. A day whose implied supply (market cap ÷ price) jumps ' +
  '1.5× away from the coin’s own ±7-day median, or whose market cap is over 4× that median, is a data glitch and carries ' +
  'the coin’s previous day. Peaks and $1B crossings are hourly. A reign is a run of at least 7 days at #1; shorter runs ' +
  'fold into the reign before them.';

const DATA_DIR = fileURLToPath(new URL('../data', import.meta.url));

// The history's platform lookups and settled hourly windows get their own small cache, so they never evict the
// world's and wallets' entries from the shared one. Lazy, so offline tests never touch the disk.
let historyCache: DiskCache | undefined;
function storiesCache(): DiskCache {
  historyCache ??= new DiskCache({ dir: `${DATA_DIR}/stories-cache`, maxEntries: 400 });
  return historyCache;
}

// --- Raw CoinGecko shapes ---

export interface MarketRow {
  id: string;
  symbol: string;
  name: string;
  ath: number | null;
  circulating_supply: number | null;
  total_supply: number | null;
  market_cap: number | null;
}

interface RawChart {
  prices?: Array<[number, number | null]>;
  market_caps?: Array<[number, number | null]>;
}

type Point = [number, number | null];
/** [UTC day number, market cap USD]. */
export type DayCap = [number, number];

// --- Pure rules (tested offline) ---

export const dayOf = (ms: number) => Math.floor(ms / DAY_MS);
export const isoDay = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

/** An upper estimate of the most a coin was ever worth: ATH price × supply, or today's cap if larger. */
export function peakEstimateUsd(c: MarketRow): number {
  const supply = c.circulating_supply || c.total_supply || 0;
  return Math.max((c.ath ?? 0) * supply, c.market_cap ?? 0);
}

function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** Points with both a price and a cap, as [ms, price, cap], in time order. */
function aligned(prices: Point[], caps: Point[]): Array<[number, number, number]> {
  const priceAt = new Map<number, number>();
  for (const [t, p] of prices) if (p && p > 0) priceAt.set(t, p);
  const rows: Array<[number, number, number]> = [];
  for (const [t, cap] of caps) {
    const p = priceAt.get(t);
    if (p && cap && cap > 0) rows.push([t, p, cap]);
  }
  return rows.sort((a, b) => a[0] - b[0]);
}

/**
 * Which points are data glitches: implied supply 1.5× away from the median of the k neighbours on each side, or
 * (when capSpike is set) a cap more than capSpike × their median. Needs at least 4 neighbours to judge, and a spike
 * needs 2 on each side: at the live edge a real climb has not had the chance to come back down.
 */
export function glitchMask(caps: number[], supply: number[], k: number, capSpike: number | null): boolean[] {
  return caps.map((cap, i) => {
    const lo = Math.max(0, i - k);
    const ns = [...supply.slice(lo, i), ...supply.slice(i + 1, i + 1 + k)];
    if (ns.length < 4) return false;
    const ms = median(ns);
    if (supply[i] > SUPPLY_JUMP * ms || supply[i] < ms / SUPPLY_JUMP) return true;
    if (capSpike === null || i < 2 || i > caps.length - 3) return false;
    return cap > capSpike * median([...caps.slice(lo, i), ...caps.slice(i + 1, i + 1 + k)]);
  });
}

/**
 * One cap per UTC day, glitch days carrying the previous good day and missing days carrying the day before. A later
 * point inside a day (the live "now" point) replaces that day's midnight snapshot.
 */
export function repairDaily(prices: Point[], caps: Point[]): DayCap[] {
  const byDay = new Map<number, [number, number]>();
  for (const [t, p, cap] of aligned(prices, caps)) byDay.set(dayOf(t), [p, cap]);
  const days = [...byDay.keys()].sort((a, b) => a - b);
  const capList = days.map((d) => byDay.get(d)![1]);
  const bad = glitchMask(capList, days.map((d) => byDay.get(d)![1] / byDay.get(d)![0]), DAILY_NEIGHBOURS, CAP_SPIKE);
  const out: DayCap[] = [];
  let last: number | null = null;
  days.forEach((day, i) => {
    if (bad[i] && last === null) return;
    const v = bad[i] ? last! : capList[i];
    const prev = out[out.length - 1];
    if (prev) for (let gap = prev[0] + 1; gap < day; gap++) out.push([gap, prev[1]]);
    out.push([day, v]);
    if (!bad[i]) last = v;
  });
  return out;
}

export interface DailyTop {
  /** UTC day number of usd[0]. */
  start: number;
  usd: number[];
  /** Coin id at #1 each day. */
  leader: string[];
}

/** The biggest coin each day across every series; a day nobody reported carries the day before. */
export function dailyTop(series: ReadonlyMap<string, readonly DayCap[]>): DailyTop | null {
  let start = Infinity;
  let end = -Infinity;
  for (const rows of series.values()) {
    if (!rows.length) continue;
    start = Math.min(start, rows[0][0]);
    end = Math.max(end, rows[rows.length - 1][0]);
  }
  if (!Number.isFinite(start)) return null;
  const usd = new Array<number>(end - start + 1).fill(0);
  const leader = new Array<string>(usd.length).fill('');
  for (const [id, rows] of series) {
    for (const [day, v] of rows) {
      const i = day - start;
      if (v > usd[i]) {
        usd[i] = v;
        leader[i] = id;
      }
    }
  }
  for (let i = 1; i < usd.length; i++) {
    if (!leader[i]) {
      usd[i] = usd[i - 1];
      leader[i] = leader[i - 1];
    }
  }
  return { start, usd, leader };
}

export interface ReignSpan {
  id: string;
  /** UTC day numbers; end is exclusive. */
  start: number;
  end: number;
  daysAtTop: number;
}

/** Runs of at least minDays at #1 become reigns; a shorter run by another coin folds into the reign before it. */
export function foldReigns(top: DailyTop, minDays = REIGN_MIN_DAYS): ReignSpan[] {
  const runs: Array<{ id: string; from: number; to: number }> = [];
  top.leader.forEach((id, i) => {
    const run = runs[runs.length - 1];
    if (run && run.id === id) run.to = i;
    else runs.push({ id, from: i, to: i });
  });
  const kept: typeof runs = [];
  for (const run of runs) {
    const prev = kept[kept.length - 1];
    if (prev && prev.id === run.id) prev.to = run.to;
    else if (!prev || run.to - run.from + 1 >= minDays) kept.push({ ...run });
  }
  return kept.map((run, k) => {
    const endIdx = k + 1 < kept.length ? kept[k + 1].from : top.leader.length;
    let daysAtTop = 0;
    for (let i = run.from; i < endIdx; i++) if (top.leader[i] === run.id) daysAtTop++;
    return { id: run.id, start: top.start + run.from, end: top.start + endIdx, daysAtTop };
  });
}

export interface HourlyPeak {
  peakUsd: number;
  peakMs: number;
  /** First hour at or above $1B in the window. */
  first1bMs: number | null;
}

/** The highest hourly cap and the first $1B hour in a window, skipping hours whose implied supply jumps. */
export function hourlyPeak(prices: Point[], caps: Point[]): HourlyPeak | null {
  const rows = aligned(prices, caps);
  const bad = glitchMask(rows.map((r) => r[2]), rows.map((r) => r[2] / r[1]), HOURLY_NEIGHBOURS, null);
  let peak: HourlyPeak | null = null;
  for (let i = 0; i < rows.length; i++) {
    if (bad[i]) continue;
    const [t, , cap] = rows[i];
    if (!peak) peak = { peakUsd: cap, peakMs: t, first1bMs: null };
    else if (cap > peak.peakUsd) {
      peak.peakUsd = cap;
      peak.peakMs = t;
    }
    if (peak.first1bMs === null && cap >= CLUB_USD) peak.first1bMs = t;
  }
  return peak;
}

// --- Fetching ---

/** Every coin in the category, in pages of 250 fetched five at a time. */
async function categoryMembers(cfg: CoinGeckoConfig): Promise<MarketRow[]> {
  const rows: MarketRow[] = [];
  for (let first = 1; first <= 40; first += 5) {
    const pages = await Promise.all(
      [0, 1, 2, 3, 4].map((k) =>
        cgGetUncached<MarketRow[]>(cfg, '/coins/markets', { vs_currency: 'usd', category: CATEGORY, per_page: PAGE, page: first + k }),
      ),
    );
    for (const page of pages) if (Array.isArray(page)) rows.push(...page);
    if (pages.some((page) => !Array.isArray(page) || page.length < PAGE)) break;
  }
  if (rows.length === 0) throw new Error('CoinGecko returned no coins for the Solana Meme category.');
  return rows;
}

/** A coin's home chain (CoinGecko's asset_platform_id), cached a month; null for a native coin or a delisted id. */
async function platformOf(cfg: CoinGeckoConfig, id: string): Promise<string | null> {
  return storiesCache().getOrFetch(
    `stories:platform:v1:${id}`,
    PLATFORM_TTL_MS,
    async () => {
      try {
        const coin = await cgGetUncached<{ asset_platform_id?: string | null }>(cfg, `/coins/${id}`, {
          localization: false,
          tickers: false,
          market_data: false,
          community_data: false,
          developer_data: false,
          sparkline: false,
        });
        return coin.asset_platform_id ?? null;
      } catch (err) {
        if (err instanceof CoinGeckoError && err.status === 404) return null;
        throw err;
      }
    },
    { allowStaleOnError: true },
  );
}

async function dailyCaps(cfg: CoinGeckoConfig, id: string): Promise<DayCap[]> {
  const body = await cgGetUncached<RawChart>(cfg, `/coins/${id}/market_chart`, { vs_currency: 'usd', days: 'max', interval: 'daily' });
  return repairDaily(body.prices ?? [], body.market_caps ?? []);
}

async function hourlyWindow(cfg: CoinGeckoConfig, id: string, fromDay: number, toDay: number, nowMs: number): Promise<HourlyPeak | null> {
  const from = fromDay * 86_400;
  const to = Math.min(toDay * 86_400, Math.floor(nowMs / 1000));
  const measure = async () => {
    const body = await cgGetUncached<RawChart>(cfg, `/coins/${id}/market_chart/range`, { vs_currency: 'usd', from, to });
    return hourlyPeak(body.prices ?? [], body.market_caps ?? []);
  };
  if (to * 1000 > nowMs - 2 * DAY_MS) return measure();
  return storiesCache().getOrFetch(`stories:hourly:v1:${id}:${from}:${to}`, SETTLED_TTL_MS, measure, { allowStaleOnError: true });
}

/**
 * A coin's hourly peak and first $1B hour, from three hourly windows: around its daily high, its first 30 days (a coin
 * like PENGU peaked in its launch hours, months before its highest daily close) and the days before its first $1B close.
 */
async function peakOf(cfg: CoinGeckoConfig, coin: MarketRow, rows: readonly DayCap[], nowMs: number): Promise<MemePeak> {
  const [peakDay, dailyHigh] = rows.reduce((a, b) => (b[1] > a[1] ? b : a));
  const spans: Array<[number, number]> = [
    [peakDay - PEAK_WINDOW.before, peakDay + PEAK_WINDOW.after],
    [rows[0][0] - 2, rows[0][0] + LAUNCH_DAYS],
  ];
  const firstClose = rows.find(([, v]) => v >= CLUB_USD)?.[0];
  if (firstClose !== undefined) spans.push([firstClose - 3, firstClose + 1]);
  const windows = spans.filter(([a, b], i) => !spans.some(([f, t], j) => j < i && f <= a && b <= t));
  const measured = (await Promise.all(windows.map(([a, b]) => hourlyWindow(cfg, coin.id, a, b, nowMs)))).filter(
    (h): h is HourlyPeak => h !== null,
  );
  const best = measured.reduce<HourlyPeak | null>((a, b) => (!a || b.peakUsd > a.peakUsd ? b : a), null);
  const firsts = measured.flatMap((h) => (h.first1bMs === null ? [] : [h.first1bMs]));
  const hourlyWins = best !== null && best.peakUsd >= dailyHigh;
  return {
    coinId: coin.id,
    symbol: coin.symbol.toUpperCase(),
    name: coin.name,
    peakUsd: Math.round(hourlyWins ? best.peakUsd : dailyHigh),
    peakAt: new Date(hourlyWins ? best.peakMs : peakDay * DAY_MS).toISOString(),
    first1bAt: firsts.length ? new Date(Math.min(...firsts)).toISOString() : null,
    nowUsd: Math.round(rows[rows.length - 1][1]),
  };
}

async function computeHistory(cfg: CoinGeckoConfig): Promise<MemeHistoryData> {
  const members = await categoryMembers(cfg);
  const candidates = members.filter((c) => peakEstimateUsd(c) >= UNIVERSE_MIN_USD);
  const platforms = await Promise.all(candidates.map((c) => platformOf(cfg, c.id)));
  const native = candidates.filter((_, i) => platforms[i] === 'solana');
  const series = new Map<string, DayCap[]>();
  await Promise.all(
    native.map(async (c) => {
      const rows = await dailyCaps(cfg, c.id);
      if (rows.length) series.set(c.id, rows);
    }),
  );
  const top = dailyTop(series);
  if (!top) throw new Error('CoinGecko returned no daily history for the Solana Meme category.');
  const reigns = foldReigns(top);
  const byId = new Map(native.map((c) => [c.id, c]));
  const symbolOf = (id: string) => byId.get(id)!.symbol.toUpperCase();

  const peakIds = new Set(reigns.map((r) => r.id));
  for (const [id, rows] of series) if (rows.some(([, v]) => v >= PEAK_GATE_USD)) peakIds.add(id);
  const nowMs = Date.now();
  const peaks = await Promise.all([...peakIds].map((id) => peakOf(cfg, byId.get(id)!, series.get(id)!, nowMs)));

  const last = top.usd.length - 1;
  return {
    generatedAt: new Date(nowMs).toISOString(),
    dataDate: isoDay(top.start + last),
    top: { start: isoDay(top.start), usd: top.usd.map(Math.round) },
    crowned: [...new Set(reigns.map((r) => r.id))].map((id) => {
      const rows = series.get(id)!;
      return { coinId: id, symbol: symbolOf(id), start: isoDay(rows[0][0]), usd: rows.map(([, v]) => Math.round(v)) };
    }),
    today: { coinId: top.leader[last], symbol: symbolOf(top.leader[last]), usd: Math.round(top.usd[last]) },
    reigns: reigns.map((r) => ({ coinId: r.id, symbol: symbolOf(r.id), start: isoDay(r.start), end: isoDay(r.end), daysAtTop: r.daysAtTop })),
    peaks: peaks.sort((a, b) => a.peakAt.localeCompare(b.peakAt)),
    universe: { category: CATEGORY, listed: members.length, measured: series.size, minPeakUsd: UNIVERSE_MIN_USD },
    method: METHOD,
  };
}

/** The history, cached 3 h; a failed rebuild serves the last good snapshot. */
export function getMemeHistory(cfg: CoinGeckoConfig): Promise<MemeHistoryData> {
  return storiesCache().getOrFetch(SNAPSHOT_KEY, SNAPSHOT_TTL_MS, () => computeHistory(cfg), { allowStaleOnError: true });
}

// --- Solana's own record ---

const SOLANA_KEY = 'origins:stories:solana:v1';

export const SOLANA_METHOD =
  'SOL’s market cap is CoinGecko’s daily market cap (circulating supply) for solana, glitch-repaired as for the ' +
  'memecoins. Solana’s DEX volume is DeFiLlama’s daily total for DEXs on Solana, from 2022-09-14: before then its ' +
  'total misses Raydium and Orca, the two largest venues, and reads about 100× too low.';

/** A 'YYYY-MM-DD' → USD map as one value a day from its first day to its last; a missing day carries the one before. */
export function denseDays(byDate: ReadonlyMap<string, number>): { start: string; usd: number[] } | null {
  const days = [...byDate.keys()].sort();
  if (!days.length) return null;
  const first = dayOf(Date.parse(`${days[0]}T00:00:00Z`));
  const last = dayOf(Date.parse(`${days[days.length - 1]}T00:00:00Z`));
  const usd: number[] = [];
  for (let d = first; d <= last; d++) usd.push(byDate.get(isoDay(d)) ?? usd[usd.length - 1] ?? 0);
  return { start: days[0], usd };
}

async function computeSolana(cfg: CoinGeckoConfig): Promise<SolanaHistoryData> {
  const [rows, defi] = await Promise.all([dailyCaps(cfg, 'solana'), getSolanaDefiHistory()]);
  if (!rows.length) throw new Error('CoinGecko returned no daily history for SOL.');
  const dex = defi ? denseDays(defi.dexVolumeByDate) : null;
  if (!dex) throw new Error('DeFiLlama returned no Solana DEX volume.');
  return {
    generatedAt: new Date().toISOString(),
    dataDate: isoDay(rows[rows.length - 1][0]),
    sol: { start: isoDay(rows[0][0]), usd: rows.map(([, v]) => Math.round(v)) },
    dex,
    method: SOLANA_METHOD,
  };
}

/** Solana's record, cached 3 h; a failed rebuild serves the last good snapshot. */
export function getSolanaHistory(cfg: CoinGeckoConfig): Promise<SolanaHistoryData> {
  return storiesCache().getOrFetch(SOLANA_KEY, SNAPSHOT_TTL_MS, () => computeSolana(cfg), { allowStaleOnError: true });
}
