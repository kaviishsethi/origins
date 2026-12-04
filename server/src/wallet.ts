// Your wallet's life, computed from live CoinGecko onchain data (docs/VISION.md §3, stops 01–11).
//
// The expensive part is the hatch: the trades and transfers endpoints only answer 30-day windows, so the
// wallet is scanned at one 30-day checkpoint per quarter back to the onchain API's practical floor, the
// half-year before the first active checkpoint is swept in full, then the earliest active window is
// narrowed to a single day. Bounded, parallel and cached: a cold wallet finishes in seconds.
//
// The key never leaves the server (docs/adr/0001); this module only sees the CoinGecko config.

import { cgGetOptional } from './coingecko.ts';
import { aggregateCounterparties, fetchFundedBy, fetchIdentities, fetchSolStack, fetchWalletSwaps, heliusKey, optional, topCounterpartyAddresses, weeklyDates } from './helius.ts';
import type { WalletSideSwap } from './helius.ts';
import type { CoinGeckoConfig } from './coingecko.ts';
import { DiskCache } from './cache.ts';
import { isFossilToken } from '../../shared/eras.ts';
import { scorePersonas } from '../../shared/personas.ts';
import type { WalletPersonaInputs } from '../../shared/personas.ts';
import { getTokenLookup, isSolWrapperSymbol, isStablecoinSymbol, sanitizeTokenLabel } from './world.ts';
import { csvField, peekExtinctionLab } from './extinction.ts';
import { SAMPLE_WALLETS } from './samples.ts';
import type { TokenLookup, TokenMeta } from './world.ts';
import type {
  DailyPoint,
  KeyMoment,
  TokenCategory,
  WalletFossil,
  WalletHabitatSlice,
  WalletHolding,
  WalletHomeDex,
  WalletIntroSwap,
  WalletLife,
  WalletMatchedBestTrade,
  WalletProgressEvent,
  WalletSurvivalBenchmark,
  WalletYearInReview,
  WalletYearMonth,
  WalletYearTopToken,
  WorldData,
} from '../../shared/types.ts';

const cache = new DiskCache();

const WALLET_TTL_MS = 15 * 60_000;
const IMMUTABLE_WINDOW_TTL_MS = 24 * 60 * 60_000;
const RECENT_WINDOW_TTL_MS = 5 * 60_000;

const DAY_MS = 86_400_000;
const SOL_ADDRESS = 'So11111111111111111111111111111111111111112';
const NATIVE_SOL_ADDRESS = '11111111111111111111111111111111';

// The onchain API's practical index floor (an API limit, not story history): scanning starts here
// rather than claiming 2020.
const SCAN_FLOOR = '2021-01-01';

/** How far before the first active checkpoint every 30-day window is probed (the two quarter gaps before it). */
const GAP_SWEEP_DAYS = 180;
/** Parallel slices per narrowing round when finding the hatch day. */
const BISECT_SLICES = 6;

/** Wrapped covers the rolling year: today and the 364 days before it. */
const YEAR_DAYS = 365;

/**
 * The 30-day windows (each ≤30 days for the API) covering the rolling year, newest first. The first is
 * exactly the recent window, so it is never fetched twice; each next window ends on the day the previous
 * one starts, so an exclusive `to` on the API side can never skip a day (trades dedupe by id).
 */
export function yearWindows(today: string): Array<readonly [string, string]> {
  const floor = addDays(today, -(YEAR_DAYS - 1));
  const out: Array<readonly [string, string]> = [];
  for (let to = today; ; ) {
    const from = diffDays(floor, to) > 29 ? addDays(to, -29) : floor;
    out.push([from, to]);
    if (from <= floor) return out;
    to = from;
  }
}

/** One 30-day checkpoint per calendar quarter from the scan floor to today (each ≤30 days for the API). */
function quarterlyCheckpoints(today: string): Array<readonly [string, string]> {
  const out: Array<readonly [string, string]> = [];
  const floor = Date.parse(`${SCAN_FLOOR}T00:00:00Z`);
  const year0 = new Date(floor).getUTCFullYear();
  for (let year = year0; ; year++) {
    for (const month of [0, 3, 6, 9]) {
      const from = isoDay(Date.UTC(year, month, 1));
      if (from > today) return out;
      if (from < SCAN_FLOOR) continue;
      const to = addDays(from, 29);
      out.push([from, to < today ? to : today]);
    }
  }
}

export class InvalidWalletAddressError extends Error {
  constructor(address: string) {
    super(`"${address}" is not a Solana address (base58, 32–44 characters)`);
    this.name = 'InvalidWalletAddressError';
  }
}

export class WalletNotFoundError extends Error {
  constructor(address: string) {
    super(`No indexed Solana activity for ${address}`);
    this.name = 'WalletNotFoundError';
  }
}

/** Base58, 32–44 characters: a Solana public key. Nothing is signed; this is read-only (VISION §5). */
export function isValidSolanaAddress(address: string): boolean {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(address);
}

// --- Raw CoinGecko shapes ---

interface RawList<T> {
  data?: T[];
  meta?: { next_cursor?: string | null };
}

export interface RawTrade {
  id?: string;
  attributes?: {
    block_timestamp?: string;
    kind?: string;
    from_token_address?: string;
    to_token_address?: string;
    from_token_amount?: string;
    to_token_amount?: string;
    price_from_in_usd?: string;
    price_to_in_usd?: string;
    volume_in_usd?: string;
    pool_address?: string;
    pool_dex?: string;
    tx_hash?: string;
    tx_from_address?: string;
    is_anomalous?: boolean;
  };
}

export interface RawTransfer {
  id?: string;
  attributes?: {
    block_timestamp?: string;
    direction?: string;
    token_address?: string;
    amount?: string;
    name?: string;
    symbol?: string;
    from_address?: string;
    to_address?: string;
    tx_hash?: string;
    value_usd?: string;
    price_usd?: string;
  };
}

interface RawBalanceToken {
  address?: string;
  token_type?: string;
  name?: string;
  symbol?: string;
  coingecko_coin_id?: string | null;
  balance?: string;
  price_usd?: string;
  value_usd?: string;
  total_reserve_in_usd?: string;
}

interface RawBalances {
  data?: {
    attributes?: {
      total_value_usd?: string;
      total_holdings?: number;
      balances?: RawBalanceToken[];
    };
  };
}

export interface RawPnlToken {
  address?: string;
  name?: string;
  symbol?: string;
  realized_pnl_usd?: string;
  unrealized_pnl_usd?: string | null;
  average_buy_price_usd?: string;
  average_sell_price_usd?: string;
  total_buy_count?: number;
  total_sell_count?: number;
  total_buy_token_amount?: string;
  total_sell_token_amount?: string;
  total_buy_usd?: string;
  total_sell_usd?: string;
}

interface RawPnl {
  data?: {
    attributes?: {
      total_realized_pnl_usd?: string;
      total_unrealized_pnl_usd?: string;
      total_tokens?: number;
      token_stats?: RawPnlToken[];
    };
  };
}

interface RawPoolInfo {
  attributes?: { address?: string; pool_created_at?: string };
}

interface RawTokenInfo {
  attributes?: {
    address?: string;
    name?: string;
    symbol?: string;
    coingecko_coin_id?: string | null;
    price_usd?: string;
    total_reserve_in_usd?: string;
    volume_usd?: { h24?: string };
    launchpad_details?: unknown;
  };
}

// --- Small helpers ---

function num(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

const isoDay = (ts: number): string => new Date(ts).toISOString().slice(0, 10);
const todayIso = (): string => isoDay(Date.now());

function addDays(date: string, days: number): string {
  return isoDay(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);
}

function diffDays(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

const HABITAT_NAMES: Record<TokenCategory, string> = {
  meme: 'Meme Plains',
  defi: 'DeFi Reef',
  infra: 'Infra Peaks',
  // Earned by a verified top-100 market cap only; everything unranked is the long tail.
  bluechip: 'Blue-Chip Savanna',
  other: 'Long Tail',
};

/** The four pure stablecoins the trade stories exclude (VISION §3: USDC/USDT/PYUSD/USDS). */
function isPureStable(symbol: string | undefined): boolean {
  const s = (symbol ?? '').toLowerCase();
  return s === 'usdc' || s === 'usdt' || s === 'pyusd' || s === 'usds';
}

function isSolLike(symbol: string | undefined, address: string | undefined): boolean {
  const s = (symbol ?? '').toLowerCase();
  return s === 'sol' || s === 'wsol' || address === SOL_ADDRESS || address === NATIVE_SOL_ADDRESS;
}

/**
 * SOL or a SOL wrapper (jitoSOL, mSOL, bSOL…). Staking in and out of a wrapper books as buys and sells
 * of SOL itself, so wrappers never tell a trade story or lie in a graveyard.
 */
function isSolOrWrapper(symbol: string | undefined, address: string | undefined): boolean {
  return isSolLike(symbol, address) || isSolWrapperSymbol(symbol);
}

// --- Window scanning ---

interface ActivityWindow {
  from: string;
  to: string;
  trades: RawTrade[];
  transfers: RawTransfer[];
  /** Neither list was truncated (no next page), so the window's earliest timestamp is exact. */
  complete: boolean;
  /** The trade list was read to its last page (false when trades were never fetched for an active window). */
  tradesComplete: boolean;
  transfersComplete: boolean;
}

type EmitFn = (event: WalletProgressEvent) => void;

/** Pages (100 rows each) read per window for the story; probes that only ask "any activity?" read one. */
const MAX_PAGES_PER_WINDOW = 5;
/**
 * Pages per 30-day window of the Wrapped year: 2,000 rows a month read 5 of the 10 audited wallets in full
 * (2026-12-04; the other 5 swap 3,000 to 36,000+ times a year). A window still truncated after that marks
 * the year `truncated`, and Wrapped
 * stops drawing the numbers a partial year would get wrong. Pages arrive newest first.
 */
const YEAR_PAGES_PER_WINDOW = 20;

/**
 * The API's `to` is exclusive and may not be in the future, so a window ending today sends the current time
 * (rounded down to 5 minutes so the cache still dedupes) instead of today's date, which would drop today.
 */
function upstreamTo(to: string): string {
  return to >= todayIso() ? String(Math.floor(Date.now() / 300_000) * 300) : to;
}

/**
 * One window of a wallet list endpoint, following `meta.next_cursor` up to `maxPages` pages. Each page is
 * its own request (the cursor is a query param), so each page caches under its own key. The returned
 * `next_cursor` is the last page's: non-null means the window is still truncated.
 */
async function fetchPaged<T>(
  cfg: CoinGeckoConfig,
  path: string,
  from: string,
  to: string,
  ttlMs: number,
  maxPages: number,
): Promise<RawList<T> | null> {
  const until = upstreamTo(to);
  const first = await cgGetOptional<RawList<T>>(cfg, path, { from, to: until }, ttlMs);
  if (!first) return null;
  const data = [...(first.data ?? [])];
  let cursor = first.meta?.next_cursor ?? null;
  for (let page = 1; cursor && page < maxPages; page++) {
    const next = await cgGetOptional<RawList<T>>(cfg, path, { from, to: until, cursor }, ttlMs);
    if (!next) break;
    data.push(...(next.data ?? []));
    cursor = next.meta?.next_cursor ?? null;
  }
  return { data, meta: { next_cursor: cursor } };
}

function fetchTransfers(
  cfg: CoinGeckoConfig,
  address: string,
  from: string,
  to: string,
  ttlMs: number,
  maxPages = 1,
): Promise<RawList<RawTransfer> | null> {
  return fetchPaged<RawTransfer>(cfg, `/onchain/networks/solana/wallets/${address}/transfers`, from, to, ttlMs, maxPages);
}

function fetchTrades(
  cfg: CoinGeckoConfig,
  address: string,
  from: string,
  to: string,
  ttlMs: number,
  maxPages = 1,
): Promise<RawList<RawTrade> | null> {
  return fetchPaged<RawTrade>(cfg, `/onchain/networks/solana/wallets/${address}/trades`, from, to, ttlMs, maxPages);
}

const hasRows = (rows: unknown[] | undefined): boolean => (rows?.length ?? 0) > 0;

function windowDates(window: ActivityWindow): string[] {
  const dates: string[] = [];
  for (const trade of window.trades) {
    const ts = Date.parse(trade.attributes?.block_timestamp ?? '');
    if (Number.isFinite(ts)) dates.push(isoDay(ts));
  }
  for (const transfer of window.transfers) {
    const ts = Date.parse(transfer.attributes?.block_timestamp ?? '');
    if (Number.isFinite(ts)) dates.push(isoDay(ts));
  }
  return dates;
}

const hasActivity = (window: ActivityWindow): boolean => window.trades.length + window.transfers.length > 0;

const TOKEN_INFO_TTL_MS = 10 * 60_000;
/** /tokens/multi answers up to 30 addresses per call. */
const TOKEN_MULTI_CHUNK = 30;
const TOKEN_STATUS_CAP = 300;

/** A token's live onchain state, for "is it really dead?" and microcap classification. */
interface TokenStatus {
  address: string;
  symbol: string;
  name: string;
  coingeckoCoinId: string | null;
  priceUsd: number;
  reserveUsd: number;
  volume24hUsd: number;
  launchpad: boolean;
}

/** Look up live onchain state for many tokens at once (30 per call). Unknown tokens are simply absent. */
async function fetchTokenStatus(cfg: CoinGeckoConfig, addresses: string[]): Promise<Map<string, TokenStatus>> {
  const unique = [...new Set(addresses.filter(Boolean))].slice(0, TOKEN_STATUS_CAP);
  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += TOKEN_MULTI_CHUNK) chunks.push(unique.slice(i, i + TOKEN_MULTI_CHUNK));
  const pages = await Promise.all(
    chunks.map(async (chunk) => {
      try {
        return await cgGetOptional<RawList<RawTokenInfo>>(
          cfg,
          `/onchain/networks/solana/tokens/multi/${chunk.join(',')}`,
          {},
          TOKEN_INFO_TTL_MS,
        );
      } catch {
        return null;
      }
    }),
  );
  const status = new Map<string, TokenStatus>();
  for (const page of pages) {
    for (const token of page?.data ?? []) {
      const a = token.attributes;
      if (!a?.address) continue;
      status.set(a.address, {
        address: a.address,
        symbol: a.symbol ?? '',
        name: a.name ?? a.symbol ?? '',
        coingeckoCoinId: a.coingecko_coin_id ?? null,
        priceUsd: num(a.price_usd),
        reserveUsd: num(a.total_reserve_in_usd),
        volume24hUsd: num(a.volume_usd?.h24),
        launchpad: Boolean(a.launchpad_details),
      });
    }
  }
  return status;
}

/** Dead by the fossil rule, from the token's own live onchain state. */
function statusIsDead(status: TokenStatus, athChangePct?: number): boolean {
  return isFossilToken({
    liquidityUsd: status.reserveUsd,
    priceUsd: status.priceUsd,
    volume24hUsd: status.volume24hUsd,
    athChangePct,
  });
}

/**
 * Resolve the wallet's microcaps through the onchain token index. A token with launchpad details is a
 * memecoin launch; a known CoinGecko coin keeps the category the market universe gave it; anything else
 * is the unranked long tail (never Blue-Chip). Without this, a memecoin degen reads as a blue-chip investor.
 */
function enrichLookup(lookup: TokenLookup, status: Map<string, TokenStatus>): void {
  for (const token of status.values()) {
    if (lookup.resolve({ address: token.address })) continue;
    if (token.coingeckoCoinId) {
      const known = lookup.resolve({ coingeckoCoinId: token.coingeckoCoinId });
      if (known) {
        lookup.addAddress(token.address, known);
        continue;
      }
    }
    lookup.addLocal({
      id: token.coingeckoCoinId ?? `solana:${token.address}`,
      address: token.address,
      symbol: token.symbol,
      name: token.name,
      category: token.launchpad ? 'meme' : 'other',
      priceUsd: token.priceUsd,
      marketCapRank: null,
      isFossil: statusIsDead(token),
    });
  }
}

// --- Wallet build ---

interface DeadBag {
  symbol: string;
  name: string;
  address: string;
  boughtDate: string;
  diedDate?: string;
  athChangePct?: number;
  boughtUsd: number;
}

const clamp01 = (n: number): number => (n < 0 ? 0 : n > 1 ? 1 : n);

async function buildWalletLife(
  cfg: CoinGeckoConfig,
  address: string,
  world: WorldData,
  emit: EmitFn,
): Promise<WalletLife> {
  const today = todayIso();

  // Every trade moves tokens, so a window's transfers alone say whether it is active: probes (checkpoints,
  // sweep, bisect) fetch transfers only, and trades are fetched just for the windows the story reads.
  // One promise per identical request, so a bisect reuses a checkpoint's payload.
  const transferMemo = new Map<string, Promise<RawList<RawTransfer> | null>>();
  const tradeMemo = new Map<string, Promise<RawList<RawTrade> | null>>();
  const ttlFor = (to: string): number => (to >= today ? RECENT_WINDOW_TTL_MS : IMMUTABLE_WINDOW_TTL_MS);
  const memoized = <T>(memo: Map<string, Promise<T>>, key: string, fetch: () => Promise<T>): Promise<T> => {
    const existing = memo.get(key);
    if (existing) return existing;
    const promise = fetch();
    memo.set(key, promise);
    return promise;
  };
  // `pages` > 1 follows next_cursor so a busy month is read in full (the recent and rolling-year windows);
  // the hatch probes only ask whether a window is active, so they read one page.
  const scanWindow = async (from: string, to: string, withTrades = false, pages = 1): Promise<ActivityWindow> => {
    const key = `${from}:${to}:${pages}`;
    const [transfers, trades] = await Promise.all([
      memoized(transferMemo, key, () => fetchTransfers(cfg, address, from, to, ttlFor(to), pages)),
      withTrades ? memoized(tradeMemo, key, () => fetchTrades(cfg, address, from, to, ttlFor(to), pages)) : Promise.resolve(null),
    ]);
    return {
      from,
      to,
      trades: trades?.data ?? [],
      transfers: transfers?.data ?? [],
      complete: !transfers?.meta?.next_cursor && !trades?.meta?.next_cursor,
      tradesComplete: withTrades ? !trades?.meta?.next_cursor : !hasRows(transfers?.data),
      transfersComplete: !transfers?.meta?.next_cursor,
    };
  };

  // --- 15% / 35%: what the wallet holds today and its trade ledger (requests start below) ---
  emit({ stage: 'balances', message: 'Reading what you hold today…', percent: 15 });
  emit({ stage: 'pnl', message: 'Counting every win and every scar…', percent: 35 });

  // --- 50% → 80%: the hatch, found by bounded parallel windows. Starts now, alongside the ledger. ---
  let abandoned = false;
  const hatchScan = (async () => {
    let lastPercent = 35;
    const progress = (message: string, percent: number): void => {
      const p = Math.min(80, Math.max(lastPercent, Math.round(percent)));
      if (p <= lastPercent) return;
      lastPercent = p;
      emit({ stage: 'hatching', message, percent: p });
    };
    progress('Scanning Solana eras…', 50);

    const recentFrom = addDays(today, -29);
    const recentPromise = scanWindow(recentFrom, today, true, MAX_PAGES_PER_WINDOW);

    // The rolling year for Wrapped: every 30-day window of the last 365 days. Transfers first; trades
    // only for an active window (every trade moves tokens), as the checkpoints do. A busy wallet's 30-day
    // window can time out upstream (408, not retried); it is then read as two halves that share a day.
    const scanYearWindow = async (from: string, to: string): Promise<ActivityWindow> => {
      const window = await scanWindow(from, to);
      return hasActivity(window) ? scanWindow(from, to, true, YEAR_PAGES_PER_WINDOW) : window;
    };
    const yearPromise = Promise.all(
      yearWindows(today).map(async ([from, to]): Promise<ActivityWindow[]> => {
        try {
          return [await scanYearWindow(from, to)];
        } catch (err) {
          const mid = addDays(from, Math.floor(diffDays(from, to) / 2));
          if (mid <= from || mid >= to) throw err;
          return Promise.all([scanYearWindow(from, mid), scanYearWindow(mid, to)]);
        }
      }),
    ).then((windows) => windows.flat());
    yearPromise.catch(() => {}); // awaited below

    // The asteroid impacts come from the detected chapters, never a fixed date.
    const impacts: KeyMoment[] = world.keyMoments.filter((moment) => moment.kind === 'impact');
    const impactWindows = await Promise.all(
      impacts.map((impact) => scanWindow(addDays(impact.date, -29), impact.date, true)),
    );

    const checkpoints = quarterlyCheckpoints(today);
    let checkpointsDone = 0;
    const checkpointPromises = checkpoints.map(async ([from, to]) => {
      if (abandoned) throw new WalletNotFoundError(address);
      let window = await scanWindow(from, to);
      // An active checkpoint's trades feed the story; fetch them now, overlapping the other probes.
      if (hasActivity(window)) window = await scanWindow(from, to, true);
      checkpointsDone++;
      progress(
        `Scanning Solana eras… (${checkpointsDone}/${checkpoints.length})`,
        50 + (checkpointsDone / checkpoints.length) * 18,
      );
      return { from, to, window, active: hasActivity(window) };
    });
    for (const promise of checkpointPromises) promise.catch(() => {}); // all are awaited below

    /**
     * Narrow a window known to contain activity to its first active day. A complete window already holds
     * its earliest timestamp; otherwise split it into parallel slices and keep the earliest active one
     * (30 days → 5 → 1 in two rounds, instead of five sequential halvings).
     */
    const findFirstDay = async (from: string, to: string): Promise<{ date: string; window: ActivityWindow }> => {
      let lo = from;
      let hi = to;
      for (;;) {
        const whole = await scanWindow(lo, hi);
        // `to` is exclusive upstream, so lo..lo+1 is a single day: nothing left to narrow, even when that one
        // busy day overflowed its first page (which used to re-split the same two-day range forever).
        if (hasActivity(whole) && (whole.complete || diffDays(lo, hi) <= 1)) {
          const window = await scanWindow(lo, hi, true);
          return { date: windowDates(window).sort()[0] ?? lo, window };
        }
        const span = diffDays(lo, hi) + 1;
        const step = Math.max(1, Math.ceil(span / BISECT_SLICES));
        const slices: Array<{ from: string; to: string }> = [];
        for (let start = lo; start <= hi; start = addDays(start, step)) {
          // Overlap the next slice by a day, so an exclusive `to` on the API side can never skip a day.
          const end = addDays(start, step);
          slices.push({ from: start, to: end < hi ? end : hi });
        }
        const probed = await Promise.all(
          slices.map(async (slice) => ({ ...slice, active: hasActivity(await scanWindow(slice.from, slice.to)) })),
        );
        const earliest = probed.find((slice) => slice.active);
        if (!earliest || (earliest.from === lo && earliest.to === hi)) {
          return { date: windowDates(whole).sort()[0] ?? lo, window: await scanWindow(lo, hi, true) };
        }
        lo = earliest.from;
        hi = earliest.to;
        progress(`Narrowing your hatch… (${lo})`, 72 + (1 - diffDays(lo, hi) / Math.max(1, diffDays(from, to))) * 8);
      }
    };

    // The earliest active checkpoint is known once the checkpoints before it resolve; the busy recent
    // windows (the slowest upstream) keep loading for the story while the hatch is narrowed.
    let active: Awaited<(typeof checkpointPromises)[number]> | undefined;
    for (const promise of checkpointPromises) {
      const result = await promise;
      if (result.active) {
        active = result;
        break;
      }
    }
    let hatchDate: string | null = null;
    let hatchWindow: ActivityWindow | null = null;

    if (active) {

      // The checkpoints before it were quiet, but the days between them may not be: sweep every 30-day
      // chunk of the half-year before the first active checkpoint in parallel and keep the earliest active one.
      const sweepFrom = addDays(active.from, -GAP_SWEEP_DAYS);
      const gapStart = sweepFrom > SCAN_FLOOR ? sweepFrom : SCAN_FLOOR;
      const chunks: Array<{ from: string; to: string }> = [];
      let cursor = addDays(active.from, -1);
      while (diffDays(gapStart, cursor) >= 0) {
        const chunkFrom = diffDays(gapStart, cursor) > 29 ? addDays(cursor, -29) : gapStart;
        chunks.push({ from: chunkFrom, to: cursor });
        cursor = addDays(chunkFrom, -1);
      }
      const probed = await Promise.all(
        chunks.map(async (chunk) => ({ ...chunk, active: hasActivity(await scanWindow(chunk.from, chunk.to)) })),
      );
      const earliestChunk = probed
        .filter((chunk) => chunk.active)
        .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0))[0];

      const hunt = earliestChunk ?? { from: active.from, to: active.to };
      progress('Narrowing your hatch…', 72);
      const found = await findFirstDay(hunt.from, hunt.to);
      hatchDate = found.date;
      hatchWindow = found.window;
    } else {
      // No quarterly checkpoint caught it: the earliest active impact or rolling-year window is the hatch
      // (the year windows include the recent one).
      const earliest = [...impactWindows, ...(await yearPromise)]
        .filter(hasActivity)
        .map((window) => ({ window, date: windowDates(window).sort()[0] }))
        .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))[0];
      if (earliest) {
        hatchDate = earliest.date;
        hatchWindow = earliest.window;
      }
    }

    await recentPromise;
    if (!hatchDate || !hatchWindow) throw new WalletNotFoundError(address);
    const [checkpointResults, yearScan] = await Promise.all([Promise.all(checkpointPromises), yearPromise]);
    return { hatchDate, hatchWindow, recentPromise, impacts, impactWindows, checkpointResults, yearScan };
  })();
  hatchScan.catch(() => {}); // awaited below; never an unhandled rejection if the wallet fails fast

  // Helius facts (optional): the weekly SOL stack and the funder need only the address, so they start now.
  const helius = heliusKey();
  const yearFrom = addDays(today, -(YEAR_DAYS - 1));
  const solStackPromise = helius ? optional('balance-at', fetchSolStack(helius, address, weeklyDates(yearFrom, today), today)) : Promise.resolve(null);
  const fundedByPromise = helius ? optional('funded-by', fetchFundedBy(helius, address)) : Promise.resolve(null);
  const heliusSwapsPromise = helius ? optional('swaps', fetchWalletSwaps(helius, address, yearWindows(today), today)) : Promise.resolve(null);

  const balancesPromise = cgGetOptional<RawBalances>(
    cfg,
    `/onchain/wallets/${address}/balances`,
    { networks: 'solana' },
    RECENT_WINDOW_TTL_MS,
  );

  const [balancesBody, pnlBody, lookup] = await Promise.all([
    balancesPromise,
    cgGetOptional<RawPnl>(
      cfg,
      `/onchain/wallets/${address}/pnl`,
      { networks: 'solana', page: 1, per_page: 300 },
      RECENT_WINDOW_TTL_MS,
    ),
    getTokenLookup(cfg),
  ]);

  const balances = balancesBody?.data?.attributes?.balances ?? [];
  const totalValueUsd = num(balancesBody?.data?.attributes?.total_value_usd);
  const pnlTokens = pnlBody?.data?.attributes?.token_stats ?? [];

  // A key with no holdings and no ledger is almost certainly unused: check the recent window once,
  // then fail fast instead of paying for six years of checkpoints.
  if (balances.length === 0 && pnlTokens.length === 0) {
    const recent = await scanWindow(addDays(today, -29), today);
    if (!hasActivity(recent)) {
      abandoned = true;
      throw new WalletNotFoundError(address);
    }
  }

  for (const balance of balances) {
    const meta = lookup.resolve({
      coingeckoCoinId: balance.coingecko_coin_id,
      symbol: balance.symbol,
      name: balance.name,
    });
    if (meta && balance.address) lookup.addAddress(balance.address, meta);
  }

  // Microcaps are not in the top-100 market lists, so the wallet's own tokens are resolved from the
  // onchain token index: a launchpad token is a memecoin, everything else keeps its known category.
  // The same live status later decides which bags are truly dead.
  // Runs alongside the hatch scan; awaited before scoring.
  const tokenStatusPromise = fetchTokenStatus(
    cfg,
    [...balances, ...pnlTokens]
      .filter((token) => !isStablecoinSymbol(token.symbol) && !isSolLike(token.symbol, token.address))
      .map((token) => token.address ?? ''),
  );

  const symbolByAddress = new Map<string, string>();
  for (const balance of balances) {
    if (balance.address && balance.symbol) symbolByAddress.set(balance.address, balance.symbol);
  }
  for (const token of pnlTokens) {
    if (token.address && token.symbol) symbolByAddress.set(token.address, token.symbol);
  }

  const { hatchDate, hatchWindow, recentPromise, impacts, impactWindows, checkpointResults, yearScan } = await hatchScan;

  // The story's windows: recent, the impacts, the hatch, every active checkpoint with its trades, and the
  // rolling year that Wrapped reads.
  const activeCheckpoints = checkpointResults.filter((r) => r.active).map((r) => r.window);
  const allWindows: ActivityWindow[] = [
    await recentPromise,
    ...impactWindows,
    ...activeCheckpoints,
    hatchWindow,
    ...yearScan.filter(hasActivity),
  ];
  const windowsScanned = new Set([...transferMemo.keys(), ...tradeMemo.keys()].map((key) => key.split(':').slice(0, 2).join(':'))).size;
  const activityDates = new Set<string>();
  for (const window of allWindows) for (const date of windowDates(window)) activityDates.add(date);

  // Deduplicate trades and transfers by id across overlapping windows.
  const tradesById = new Map<string, RawTrade>();
  const transfersById = new Map<string, RawTransfer>();
  for (const window of allWindows) {
    for (const trade of window.trades) {
      const id = trade.id ?? `${trade.attributes?.block_timestamp}:${trade.attributes?.from_token_address}:${trade.attributes?.to_token_address}`;
      tradesById.set(id, trade);
    }
    for (const transfer of window.transfers) {
      const id = transfer.id ?? `${transfer.attributes?.block_timestamp}:${transfer.attributes?.token_address}:${transfer.attributes?.direction}`;
      transfersById.set(id, transfer);
    }
  }
  const trades = [...tradesById.values()];
  const transfers = [...transfersById.values()];

  // --- 90%: score every field ---
  emit({ stage: 'scoring', message: 'Naming your species…', percent: 90 });
  const tokenStatus = await tokenStatusPromise;
  enrichLookup(lookup, tokenStatus);

  const daysAlive = Math.max(0, diffDays(hatchDate, today));
  const hatchEra =
    world.eras.find((era) => era.startDate <= hatchDate! && hatchDate! <= era.endDate) ??
    world.eras.find((era) => era.startDate <= hatchDate!) ??
    world.eras[0];

  const erasSurvived = world.eras
    .filter((era) => era.endDate >= hatchDate!)
    .map((era) => ({
      eraId: era.id,
      earthEra: era.earthEra,
      startDate: era.startDate,
      endDate: era.endDate,
      active: [...activityDates].some((date) => date >= era.startDate && date <= era.endDate),
    }));

  // The wallet's first creature: the earliest non-stable token in the hatch window, else its PnL ledger.
  const firstCreature = findFirstCreature(hatchWindow, pnlTokens, lookup, symbolByAddress, hatchDate);

  // Habitats: the mix of creatures the wallet traded.
  const habitats = buildHabitats(pnlTokens, trades, lookup, symbolByAddress);

  // Best and worst trades: matched-price returns over non-stable, non-dust positions.
  const bestWorst = buildBestWorst(pnlTokens, balances, lookup, tokenStatus);
  const tradeDateFor = (tokenAddress: string | undefined): string | undefined => {
    if (!tokenAddress) return undefined;
    const dates = trades
      .filter((trade) => {
        const a = trade.attributes;
        return a?.from_token_address === tokenAddress || a?.to_token_address === tokenAddress;
      })
      .map((trade) => Date.parse(trade.attributes?.block_timestamp ?? ''))
      .filter(Number.isFinite)
      .sort((a, b) => a - b);
    return dates.length > 0 ? isoDay(dates[0]) : undefined;
  };
  const bestTrade = bestWorst.best
    ? { ...bestWorst.best, date: tradeDateFor(bestWorst.best.address) }
    : null;
  const worstTrade = bestWorst.worst
    ? { ...bestWorst.worst, date: tradeDateFor(bestWorst.worst.address) }
    : null;

  // Graveyard: tokens the wallet held that are dead by the fossil rule. A bag that left by transfer is
  // moved, not buried: it only counts when the token itself is dead today (live onchain status).
  const holdingValue = new Map<string, number>();
  for (const balance of balances) {
    if (balance.address) holdingValue.set(balance.address, num(balance.value_usd));
  }
  // Only tokens the wallet chose: an airdropped spam token sitting in the wallet was never "held" in the
  // story's sense, and burying it would inflate the graveyard and the Fossil Collector persona.
  const boughtAddresses = new Set(
    pnlTokens
      .filter((token) => token.address && ((token.total_buy_count ?? 0) > 0 || num(token.total_buy_usd) > 0))
      .map((token) => token.address!),
  );
  const buried = new Map<string, DeadBag>();
  for (const balance of balances) {
    const address_ = balance.address ?? '';
    const symbol = balance.symbol ?? '';
    if (!address_ || !boughtAddresses.has(address_) || isStablecoinSymbol(symbol) || isSolOrWrapper(symbol, address_)) continue;
    const meta = lookup.resolve({ address: address_, symbol, name: balance.name });
    const status = tokenStatus.get(address_);
    const dead = status
      ? statusIsDead(status, meta?.athChangePct)
      : isFossilToken({ liquidityUsd: num(balance.total_reserve_in_usd), priceUsd: num(balance.price_usd) });
    if (!dead) continue;
    buried.set(address_, {
      symbol,
      name: balance.name ?? symbol,
      address: address_,
      boughtDate: tradeDateFor(address_) ?? hatchDate!,
      athChangePct: meta?.athChangePct,
      boughtUsd: num(balance.value_usd),
    });
  }
  for (const token of pnlTokens) {
    const symbol = token.symbol ?? '';
    const tokenAddress = token.address ?? '';
    if (!tokenAddress || isStablecoinSymbol(symbol) || isSolOrWrapper(symbol, tokenAddress)) continue;
    const bought = num(token.total_buy_usd);
    const sold = num(token.total_sell_usd);
    if (bought <= 0 || sold >= bought * 0.05) continue;
    if ((holdingValue.get(tokenAddress) ?? 0) >= 1) continue;
    if (buried.has(tokenAddress)) continue;
    const meta = lookup.resolve({ address: tokenAddress, symbol, name: token.name });
    const status = tokenStatus.get(tokenAddress);
    // Absence is not death: with no live status, only a token the market universe calls dead is buried.
    const isDead = status ? statusIsDead(status, meta?.athChangePct) : meta?.isFossil === true;
    if (!isDead) continue;
    buried.set(tokenAddress, {
      symbol,
      name: token.name ?? symbol,
      address: tokenAddress,
      boughtDate: tradeDateFor(tokenAddress) ?? hatchDate!,
      athChangePct: meta?.athChangePct,
      boughtUsd: bought,
    });
  }
  for (const bag of buried.values()) {
    const status = tokenStatus.get(bag.address);
    if (!bag.symbol.trim()) bag.symbol = status?.symbol || `${bag.address.slice(0, 4)}…${bag.address.slice(-4)}`;
    if (!bag.name.trim()) bag.name = status?.name || bag.symbol;
  }
  const graveyardList: WalletFossil[] = [...buried.values()]
    .sort((a, b) => b.boughtUsd - a.boughtUsd)
    .slice(0, 20)
    .map((bag) => ({
      symbol: bag.symbol,
      name: bag.name,
      address: bag.address,
      boughtDate: bag.boughtDate,
      diedDate: bag.diedDate,
      athChangePct: bag.athChangePct,
    }));

  const holdStats = buildHoldStats(trades, pnlTokens, daysAlive, balances.length);

  // Transfers name their token, so they label year tokens the ledger and balances never saw.
  const transferSymbols = new Map<string, { symbol: string; name: string }>();
  for (const transfer of transfers) {
    const a = transfer.attributes;
    if (a?.token_address && a.symbol) transferSymbols.set(a.token_address, { symbol: a.symbol, name: a.name ?? a.symbol });
  }
  // Swaps CoinGecko does not index (gasless, some routed), from Helius: only signatures CoinGecko lacks.
  const heliusSwaps = await heliusSwapsPromise;
  const knownTx = new Set(trades.map((t) => t.attributes?.tx_hash).filter(Boolean));
  const extraTrades = (heliusSwaps?.swaps ?? [])
    .filter((swap) => !knownTx.has(swap.signature))
    .map((swap) => heliusSwapAsTrade(swap, address, (date) => solCloseOn(world.daily, date)));
  const yearInReview = buildWalletYearInReview({
    today,
    trades: [...trades, ...extraTrades],
    transfers,
    resolveToken: (tokenAddress, symbolHint) => {
      const symbol = symbolHint ?? symbolByAddress.get(tokenAddress) ?? transferSymbols.get(tokenAddress)?.symbol;
      const meta = lookup.resolve({ address: tokenAddress, symbol });
      const status = tokenStatus.get(tokenAddress);
      const resolvedSymbol = meta?.symbol || status?.symbol || symbol;
      if (!resolvedSymbol) return null;
      return {
        symbol: resolvedSymbol,
        name: meta?.name || status?.name || transferSymbols.get(tokenAddress)?.name || resolvedSymbol,
        category: meta?.category ?? 'other',
        isFossil: status ? statusIsDead(status, meta?.athChangePct) : meta?.isFossil === true,
      };
    },
    pnlTokens,
    hatchDate,
    daily: world.daily,
    truncated: yearScan.some((window) => !window.tradesComplete) || heliusSwaps?.complete === false,
    transfersTruncated: yearScan.some((window) => !window.transfersComplete),
  });

  // Named counterparties: the year's non-dust transfers, their top 100 addresses by USD named in one call.
  const solClose = (date: string): number | undefined => solCloseOn(world.daily, date);
  const yearTransfers = transfers.filter((t) => {
    const date = t.attributes?.block_timestamp?.slice(0, 10);
    return !!date && date >= yearFrom && date <= today && !isDustTransfer(t);
  });
  const identities = helius
    ? await optional('identity', fetchIdentities(helius, topCounterpartyAddresses(yearTransfers, address, solClose)))
    : null;
  const counterparties = identities ? aggregateCounterparties(yearTransfers, address, identities, solClose) : [];
  const [solStack, fundedBy] = await Promise.all([solStackPromise, fundedByPromise]);
  if (solStack?.length) yearInReview.solStack = solStack;
  if (counterparties.length) yearInReview.counterparties = counterparties;

  // Survival benchmark: every bought creature whose live state is known, alive or dead today.
  let measuredBought = 0;
  let aliveBought = 0;
  for (const tokenAddress of boughtAddresses) {
    const symbol = symbolByAddress.get(tokenAddress) ?? '';
    if (isStablecoinSymbol(symbol) || isPureStable(symbol) || isSolOrWrapper(symbol, tokenAddress)) continue;
    const status = tokenStatus.get(tokenAddress);
    const meta = lookup.resolve({ address: tokenAddress, symbol });
    if (!status && !meta) continue; // unknown is unmeasured, never dead
    const dead = status ? statusIsDead(status, meta?.athChangePct) : meta!.isFossil;
    measuredBought++;
    if (!dead) aliveBought++;
  }
  const survivalBenchmark = buildSurvivalBenchmark(measuredBought, aliveBought, solanaDay30Benchmark(world));

  // Personas need a few shares the ledger alone cannot give.
  const stillHoldsToday = balances.some(
    (balance) =>
      num(balance.value_usd) >= 1 &&
      !isStablecoinSymbol(balance.symbol) &&
      !isSolLike(balance.symbol, balance.address),
  );
  // An extinction counts only when the wallet hatched before the crash began and was still transacting
  // after the impact, or still holds tokens today.
  const extinctionsSurvived = impacts.filter(
    (impact) =>
      hatchDate! <= (impact.startDate ?? impact.date) &&
      (stillHoldsToday || [...activityDates].some((date) => date > impact.date)),
  ).length;
  const hatchlingBuyShare = await measureHatchlingShare(cfg, trades);

  const personaInputs: WalletPersonaInputs = {
    hatchDate,
    ancientBefore: world.eras.find((era) => era.id === 'giants')?.startDate,
    survivedAsteroid: extinctionsSurvived > 0,
    stillHoldsToday,
    fossilCount: buried.size,
    totalTokensBought: countTokensBought(pnlTokens, balances, lookup),
    hatchlingBuyShare,
    memeTradeShare: share(pnlTokens, lookup, (token, meta) => meta?.category === 'meme'),
    top100VolumeShare: top100VolumeShare(pnlTokens, lookup),
    medianHoldDays: holdStats.medianHoldDays,
    neverSold: holdStats.neverSold,
    busiestMonthTrades: holdStats.busiestMonthTrades,
  };

  const aliveHoldings: WalletHolding[] = balances
    .filter((balance) => num(balance.value_usd) >= 0.01)
    .sort((a, b) => num(b.value_usd) - num(a.value_usd))
    .map((balance) => {
      const meta = lookup.resolve({
        address: balance.address,
        coingeckoCoinId: balance.coingecko_coin_id,
        symbol: balance.symbol,
        name: balance.name,
      });
      const price = num(balance.price_usd);
      const status = balance.address ? tokenStatus.get(balance.address) : undefined;
      return {
        ...sanitizeTokenLabel({ symbol: balance.symbol ?? '', name: balance.name ?? balance.symbol ?? '' }),
        address: balance.address ?? '',
        balanceUsd: num(balance.value_usd),
        priceUsd: price,
        isFossil: status
          ? statusIsDead(status, meta?.athChangePct)
          : isFossilToken({ liquidityUsd: num(balance.total_reserve_in_usd), priceUsd: price }),
        isStablecoin: isStablecoinSymbol(balance.symbol) || isPureStable(balance.symbol),
      };
    });

  emit({ stage: 'done', message: 'Your life is ready.', percent: 100 });

  return {
    address,
    generatedAt: new Date().toISOString(),
    hatchDate,
    hatchEraId: hatchEra.id,
    hatchEraName: hatchEra.earthEra,
    daysAlive,
    firstCreature,
    erasSurvived,
    extinctionsSurvived,
    habitats,
    primaryHabitatName: habitats[0]?.habitatName ?? HABITAT_NAMES.other,
    bestTrade: bestTrade
      ? {
          symbol: bestTrade.symbol,
          name: bestTrade.name,
          address: bestTrade.address,
          pnlUsd: bestTrade.pnlUsd,
          roiPct: bestTrade.roiPct,
          roiMode: bestTrade.roiMode,
          date: bestTrade.date,
          avgBuyUsd: bestTrade.avgBuyUsd,
          avgSellUsd: bestTrade.avgSellUsd,
        }
      : null,
    worstTrade: worstTrade
      ? {
          symbol: worstTrade.symbol,
          name: worstTrade.name,
          address: worstTrade.address,
          pnlUsd: worstTrade.pnlUsd,
          roiPct: worstTrade.roiPct,
          date: worstTrade.date,
          isDead: worstTrade.isDead,
          isMinor: worstTrade.isMinor,
        }
      : null,
    graveyard: {
      totalBuried: buried.size,
      // Not derivable from the ledger without inventing dates; stay conservative rather than guess.
      diedWithinWeek: 0,
      fossils: graveyardList,
    },
    holdStats: {
      medianHoldDays: round1(holdStats.medianHoldDays),
      heldOverMonthPct: round1(holdStats.heldOverMonthPct),
      totalTrades: holdStats.totalTrades,
      busiestMonthTrades: holdStats.busiestMonthTrades,
      diamondLabel: holdStats.diamondLabel,
    },
    persona: scorePersonas(personaInputs),
    aliveToday: {
      totalValueUsd,
      // Creatures alive today: money is counted in the value, never as an animal.
      holdingsCount: aliveHoldings.filter((holding) => !holding.isStablecoin).length,
      holdings: aliveHoldings,
    },
    dataCoverage: {
      tradesCount: trades.length,
      transfersCount: transfers.length,
      windowsScanned,
      oldestActivityDate: hatchDate,
    },
    ...(survivalBenchmark ? { survivalBenchmark } : {}),
    yearInReview,
    ...(fundedBy ? { fundedBy } : {}),
  };
}

// --- Year in review (Wrapped: the rolling last 365 days) ---

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export interface YearTokenMeta {
  symbol: string;
  name: string;
  category: TokenCategory;
  isFossil: boolean;
}

/** A trade's USD volume, or 0 when CoinGecko flags it anomalous or the figure is unusable. */
function tradeVolumeUsd(trade: RawTrade): number {
  const a = trade.attributes;
  if (a?.is_anomalous) return 0;
  const v = Number(a?.volume_in_usd);
  return Number.isFinite(v) && v >= 0 ? v : 0;
}

const dateOf = (timestamp: string | undefined): string | null => {
  const ts = Date.parse(timestamp ?? '');
  return Number.isFinite(ts) ? isoDay(ts) : null;
};

/** Below this, an inbound transfer is a spam ping, not activity (both rules are inbound-only). */
const DUST_SOL = 0.001; // 1,000,000 lamports
const DUST_USD = 0.05;

/**
 * An inbound dust transfer: SOL/wSOL under 0.001 SOL (the 1–1,000 lamport address-poisoning pings), or
 * any token CoinGecko values under $0.05. Outbound transfers are the wallet's own act and never dust.
 */
export function isDustTransfer(transfer: RawTransfer): boolean {
  const a = transfer.attributes;
  if (a?.direction !== 'in') return false;
  const amount = Number(a.amount);
  if (isSolLike(a.symbol, a.token_address) && Number.isFinite(amount) && amount > 0 && amount < DUST_SOL) return true;
  const valueUsd = Number(a.value_usd);
  return a.value_usd !== undefined && Number.isFinite(valueUsd) && valueUsd > 0 && valueUsd < DUST_USD;
}

/** CoinGecko pool_dex ids → the venue names people know. Unknown ids are title-cased. */
export function normalizeDexName(poolDex: string | undefined): string | null {
  const id = (poolDex ?? '').trim().toLowerCase();
  if (!id) return null;
  if (id.startsWith('pumpswap') || id.startsWith('pump-swap')) return 'PumpSwap';
  if (id.startsWith('pump-fun') || id.startsWith('pumpfun') || id === 'pump') return 'Pump.fun';
  if (id.startsWith('raydium')) return 'Raydium';
  if (id.startsWith('meteora')) return 'Meteora';
  if (id.startsWith('orca')) return 'Orca';
  if (id.startsWith('pancakeswap')) return 'PancakeSwap';
  if (id.startsWith('phoenix')) return 'Phoenix';
  if (id.startsWith('lifinity')) return 'Lifinity';
  return id
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(' ');
}

/** One swap as the wallet made it: an aggregator routes one swap across several pools, one row per leg. */
interface GroupedSwap {
  key: string;
  ts: number;
  date: string;
  /** See swapVolumeUsd: the value that entered (or left) the route, never once per hop. */
  volumeUsd: number;
  kind: string | undefined;
  /** Net token in and out across the legs (an intermediate hop is both, so it cancels). */
  inputs: string[];
  outputs: string[];
  /** Raw pool_dex of the largest leg that has one. */
  poolDex: string | undefined;
}

/**
 * A grouped swap's USD value. Sequential hops (SOL → USDC → X) each carry the same value, so summing every
 * leg would count it once per pool; parallel splits (X → SOL on Raydium and on Meteora) each carry a share,
 * so the largest leg alone undercounts. The legs that spend the wallet's net input add up to the value in,
 * and the legs that deliver its net output add up to the value out. CoinGecko leaves out legs on pools it
 * does not index (a USDT → SOL hop through a proprietary AMM), which can hide one side, so the larger of the
 * two sums is the swap. A circular route (SOL → X → SOL) has neither side: its largest leg stands in.
 * Checked against Helius's parsed transfers on 2026-12-04 (8 routed and split swaps, within 1%).
 */
export function swapVolumeUsd(legs: RawTrade[]): number {
  const froms = legs.map((leg) => leg.attributes?.from_token_address);
  const tos = legs.map((leg) => leg.attributes?.to_token_address);
  const netIn = new Set(froms.filter((x): x is string => !!x && !tos.includes(x)));
  const netOut = new Set(tos.filter((x): x is string => !!x && !froms.includes(x)));
  let valueIn = 0;
  let valueOut = 0;
  for (const leg of legs) {
    if (netIn.has(leg.attributes?.from_token_address ?? '')) valueIn += tradeVolumeUsd(leg);
    if (netOut.has(leg.attributes?.to_token_address ?? '')) valueOut += tradeVolumeUsd(leg);
  }
  return Math.max(valueIn, valueOut) || Math.max(0, ...legs.map(tradeVolumeUsd));
}

const STABLE_MINTS = new Set(['EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCecxQwNYb']);

/**
 * A Helius-only swap in CoinGecko's trade-row shape, so every year stat reads it. Valued from its SOL side at
 * that day's close or its USDC/USDT side at $1; a token-for-token swap is counted with no USD value. It has no
 * pool, so it never votes for the Home DEX (Helius names the aggregator, not the pool).
 */
export function heliusSwapAsTrade(swap: WalletSideSwap, address: string, solClose: (date: string) => number | undefined): RawTrade {
  const date = isoDay(swap.timestamp * 1000);
  const close = solClose(date);
  const usd = swap.fromMint === SOL_ADDRESS && close
    ? swap.fromAmount * close
    : swap.toMint === SOL_ADDRESS && close
      ? swap.toAmount * close
      : STABLE_MINTS.has(swap.fromMint)
        ? swap.fromAmount
        : STABLE_MINTS.has(swap.toMint)
          ? swap.toAmount
          : 0;
  return {
    id: `helius:${swap.signature}`,
    attributes: {
      block_timestamp: new Date(swap.timestamp * 1000).toISOString(),
      kind: swap.fromMint === SOL_ADDRESS || STABLE_MINTS.has(swap.fromMint) ? 'buy' : 'sell',
      from_token_address: swap.fromMint,
      to_token_address: swap.toMint,
      from_token_amount: String(swap.fromAmount),
      to_token_amount: String(swap.toAmount),
      volume_in_usd: String(round2(usd)),
      tx_hash: swap.signature,
      tx_from_address: address,
    },
  };
}

/** Group trade rows into swaps by tx_hash (falling back to the row id), so one routed swap counts once. */
export function groupSwaps(trades: RawTrade[]): GroupedSwap[] {
  const groups = new Map<string, RawTrade[]>();
  trades.forEach((trade, i) => {
    const key = trade.attributes?.tx_hash || trade.id || `row:${i}`;
    const legs = groups.get(key);
    if (legs) legs.push(trade);
    else groups.set(key, [trade]);
  });
  const swaps: GroupedSwap[] = [];
  for (const [key, legs] of groups) {
    const ts = Math.min(...legs.map((leg) => Date.parse(leg.attributes?.block_timestamp ?? '')).filter(Number.isFinite));
    if (!Number.isFinite(ts)) continue;
    const byVolume = [...legs].sort((a, b) => tradeVolumeUsd(b) - tradeVolumeUsd(a));
    const froms = legs.map((leg) => leg.attributes?.from_token_address).filter((x): x is string => !!x);
    const tos = legs.map((leg) => leg.attributes?.to_token_address).filter((x): x is string => !!x);
    const netIn = [...new Set(froms.filter((x) => !tos.includes(x)))];
    const netOut = [...new Set(tos.filter((x) => !froms.includes(x)))];
    swaps.push({
      key,
      ts,
      date: isoDay(ts),
      volumeUsd: swapVolumeUsd(legs),
      kind: byVolume[0].attributes?.kind,
      // A circular route (SOL → X → SOL) nets to nothing: fall back to every token it touched.
      inputs: netIn.length + netOut.length > 0 ? netIn : [...new Set(froms)],
      outputs: netIn.length + netOut.length > 0 ? netOut : [...new Set(tos)],
      poolDex: byVolume.find((leg) => leg.attributes?.pool_dex)?.attributes?.pool_dex,
    });
  }
  return swaps.sort((a, b) => a.ts - b.ts);
}

/** The SOL staking wrappers whose ledger rows are a long SOL hold, not a token trade. */
const isStakingWrapper = (symbol: string | undefined, address: string | undefined): boolean =>
  isSolWrapperSymbol(symbol) && !isSolLike(symbol, address);

const MATCHED_BEST_MIN_USD = 250;
const MATCHED_STAKING_MIN_USD = 1000;
/** Sold at most this multiple of what was bought: more means most of the sold tokens arrived by transfer. */
const MATCHED_SELL_RATIO = 1.2;

/**
 * The best trade on matched quantity only: min(bought, sold) × (avg sell − avg buy). Tokens that arrived by
 * transfer carry no cost basis, so a position that sold over 1.2× what it bought is skipped outright, and
 * the matched quantity never counts them. A token trade needs ≥$250; a SOL staking wrapper (mSOL, jitoSOL,
 * bSOL, INF) needs ≥$1,000 and is flagged as a staking hold. The larger qualifying profit wins.
 */
export function computeMatchedBestTrade(pnlTokens: RawPnlToken[], hatchDate: string): WalletMatchedBestTrade | null {
  let best: WalletMatchedBestTrade | null = null;
  for (const token of pnlTokens) {
    const symbol = token.symbol ?? '';
    if (!symbol || isPureStable(symbol) || isStablecoinSymbol(symbol) || isSolLike(symbol, token.address)) continue;
    const staking = isStakingWrapper(symbol, token.address);
    const buyAmt = num(token.total_buy_token_amount);
    const sellAmt = num(token.total_sell_token_amount);
    const avgBuy = num(token.average_buy_price_usd);
    const avgSell = num(token.average_sell_price_usd);
    if (!(buyAmt > 0 && sellAmt > 0 && avgBuy > 0 && avgSell > avgBuy && sellAmt <= MATCHED_SELL_RATIO * buyAmt)) continue;
    const matchedQty = Math.min(buyAmt, sellAmt);
    const matchedPnlUsd = matchedQty * (avgSell - avgBuy);
    // The matched sells can never be worth more than every sell together: past that, upstream decimals glitched.
    const soldUsd = num(token.total_sell_usd);
    if (soldUsd > 0 && matchedQty * avgSell > soldUsd * PNL_SANITY_RATIO) continue;
    if (matchedPnlUsd < (staking ? MATCHED_STAKING_MIN_USD : MATCHED_BEST_MIN_USD)) continue;
    if (best && best.matchedPnlUsd >= matchedPnlUsd) continue;
    best = {
      ...sanitizeTokenLabel({ symbol, name: token.name || symbol }),
      matchedPnlUsd: round2(matchedPnlUsd),
      roiPct: round1(((avgSell - avgBuy) / avgBuy) * 100),
      avgBuyUsd: avgBuy,
      avgSellUsd: avgSell,
      sinceYear: hatchDate.slice(0, 4),
      ...(staking ? { isStakingHold: true } : {}),
    };
  }
  return best;
}

/**
 * The wallet's rolling year (today and the 364 days before it): totals, every UTC calendar
 * month the window touches, its busiest month and day, top tokens, habitats and daily rhythm.
 *
 * A swap is one transaction: routed legs sharing a tx_hash count once, valued by swapVolumeUsd.
 * Inbound dust transfers are spam and count only in `spamPingsBlocked`. The all-time `pnlTokens` ledger
 * feeds `matchedBestTrade`; `daily` and `hatchDate` give `hatchSolCloseUsd`.
 */
export function buildWalletYearInReview(opts: {
  today: string;
  trades: RawTrade[];
  transfers: RawTransfer[];
  resolveToken: (address: string, symbol?: string) => YearTokenMeta | null;
  pnlTokens?: RawPnlToken[];
  hatchDate?: string;
  daily?: Array<Pick<DailyPoint, 'date' | 'price'>>;
  /** A year window's trades still had more pages: swap counts are lower bounds, that window's oldest swaps missing. */
  truncated?: boolean;
  /** The same for transfers: transfer and spam counts are lower bounds. */
  transfersTruncated?: boolean;
}): WalletYearInReview {
  const { today, resolveToken } = opts;
  const windowFrom = addDays(today, -(YEAR_DAYS - 1));
  const windowTo = today;
  const inWindow = (date: string | null): date is string => date !== null && date >= windowFrom && date <= windowTo;

  const monthlyActivity: WalletYearMonth[] = [];
  const monthIndex = new Map<string, WalletYearMonth>();
  const firstMonth = windowFrom.slice(0, 7);
  const lastMonth = windowTo.slice(0, 7);
  const monthStart = new Date(`${firstMonth}-01T00:00:00Z`);
  for (; monthStart.toISOString().slice(0, 7) <= lastMonth; monthStart.setUTCMonth(monthStart.getUTCMonth() + 1)) {
    const month = monthStart.toISOString().slice(0, 7);
    const partial = (month === firstMonth && !windowFrom.endsWith('-01'))
      || (month === lastMonth && addDays(windowTo, 1).startsWith(month));
    const label = MONTH_LABELS[monthStart.getUTCMonth()];
    const entry: WalletYearMonth = {
      month,
      label: partial || ((month === firstMonth || month === lastMonth) && firstMonth.slice(5) === lastMonth.slice(5))
        ? `${label} '${month.slice(2, 4)}`
        : label,
      trades: 0,
      transfers: 0,
      volumeUsd: 0,
    };
    monthlyActivity.push(entry);
    monthIndex.set(month, entry);
  }

  const activeDates = new Set<string>();
  const days = new Map<string, { date: string; trades: number; volumeUsd: number }>();
  const tokens = new Map<string, WalletYearTopToken & { category: TokenCategory }>();
  const metaCache = new Map<string, YearTokenMeta | null>();
  const meta = (tokenAddress: string): YearTokenMeta | null => {
    if (!metaCache.has(tokenAddress)) metaCache.set(tokenAddress, resolveToken(tokenAddress));
    return metaCache.get(tokenAddress)!;
  };
  const isQuote = (tokenAddress: string, m: YearTokenMeta | null): boolean =>
    isSolOrWrapper(m?.symbol, tokenAddress) || isStablecoinSymbol(m?.symbol) || isPureStable(m?.symbol);
  const labelFor = (tokenAddress: string): { symbol: string; name: string } => {
    const m = meta(tokenAddress);
    return sanitizeTokenLabel({
      symbol: m?.symbol || `${tokenAddress.slice(0, 4)}…${tokenAddress.slice(-4)}`,
      name: m?.name || m?.symbol || tokenAddress,
    });
  };

  // The daily rhythm counts each transaction once: a swap's own token movements share its tx_hash.
  const hourlyBuckets = new Array<number>(24).fill(0);
  const weekdayBuckets = new Array<number>(7).fill(0);
  const rhythmKeys = new Set<string>();
  const addRhythm = (key: string, ts: number): void => {
    if (rhythmKeys.has(key)) return;
    rhythmKeys.add(key);
    const d = new Date(ts);
    hourlyBuckets[d.getUTCHours()]++;
    weekdayBuckets[d.getUTCDay()]++;
  };

  let tradesCount = 0;
  let volumeUsd = 0;
  let introSwap: WalletIntroSwap | null = null;
  const dexCounts = new Map<string, number>();
  for (const swap of groupSwaps(opts.trades)) {
    const { date, volumeUsd: volume } = swap;
    if (!inWindow(date)) continue;
    tradesCount++;
    volumeUsd += volume;
    activeDates.add(date);
    addRhythm(swap.key, swap.ts);
    const m = monthIndex.get(date.slice(0, 7))!;
    m.trades++;
    m.volumeUsd += volume;
    const day = days.get(date) ?? { date, trades: 0, volumeUsd: 0 };
    day.trades++;
    day.volumeUsd += volume;
    days.set(date, day);
    const dex = normalizeDexName(swap.poolDex);
    if (dex) dexCounts.set(dex, (dexCounts.get(dex) ?? 0) + 1);

    // The traded token is the side that is neither SOL nor a stablecoin: bought on a buy, sold on a sell.
    const sides = swap.kind === 'buy' ? [...swap.outputs, ...swap.inputs] : [...swap.inputs, ...swap.outputs];
    const tokenAddress = sides.find((side) => !isQuote(side, meta(side)));
    if (!tokenAddress) continue;
    const tokenMeta = meta(tokenAddress);
    const entry = tokens.get(tokenAddress) ?? {
      ...labelFor(tokenAddress),
      address: tokenAddress,
      trades: 0,
      volumeUsd: 0,
      isFossil: tokenMeta?.isFossil === true,
      category: tokenMeta?.category ?? 'other',
    };
    entry.trades++;
    entry.volumeUsd += volume;
    tokens.set(tokenAddress, entry);

    // Swaps are sorted oldest first, so the first real-money one is the year's opening move.
    if (!introSwap && volume >= DUST_USD) {
      introSwap = {
        ...labelFor(tokenAddress),
        address: tokenAddress,
        date,
        timestampIso: new Date(swap.ts).toISOString(),
        valueUsd: round2(volume),
        ...(dex ? { dex } : {}),
      };
    }
  }

  let transfersCount = 0;
  let spamPingsBlocked = 0;
  const spamSenders = new Set<string>();
  for (const transfer of opts.transfers) {
    const a = transfer.attributes;
    const date = dateOf(a?.block_timestamp);
    if (!inWindow(date)) continue;
    if (isDustTransfer(transfer)) {
      spamPingsBlocked++;
      if (a?.from_address) spamSenders.add(a.from_address);
      continue;
    }
    transfersCount++;
    activeDates.add(date);
    addRhythm(a?.tx_hash || transfer.id || `transfer:${transfersCount}`, Date.parse(a!.block_timestamp!));
    monthIndex.get(date.slice(0, 7))!.transfers++;
  }

  for (const m of monthlyActivity) m.volumeUsd = round2(m.volumeUsd);

  const byTradesThenVolume = <T extends { trades: number; volumeUsd: number }>(a: T, b: T): number =>
    b.trades - a.trades || b.volumeUsd - a.volumeUsd;

  let busiestMonth: WalletYearMonth | null = null;
  if (tradesCount > 0) {
    busiestMonth = [...monthlyActivity].filter((m) => m.trades > 0).sort(byTradesThenVolume)[0] ?? null;
  } else if (transfersCount > 0) {
    busiestMonth = [...monthlyActivity].filter((m) => m.transfers > 0).sort((a, b) => b.transfers - a.transfers)[0] ?? null;
  }

  const topDay = [...days.values()].sort(byTradesThenVolume)[0];
  const ranked = [...tokens.values()].sort(byTradesThenVolume);

  const counts: Record<TokenCategory, number> = { meme: 0, defi: 0, infra: 0, bluechip: 0, other: 0 };
  for (const token of ranked) counts[token.category] += token.trades;
  const habitats = habitatSlices(counts);

  const swapsWithDex = [...dexCounts.values()].reduce((sum, n) => sum + n, 0);
  const topDex = [...dexCounts.entries()].sort((a, b) => b[1] - a[1])[0];
  const homeDex: WalletHomeDex | null = topDex
    ? { dex: topDex[0], swaps: topDex[1], sharePct: round1((topDex[1] / swapsWithDex) * 100) }
    : null;

  const hatchClose = opts.hatchDate && opts.daily ? solCloseOn(opts.daily, opts.hatchDate) : undefined;

  return {
    windowFrom,
    windowTo,
    tradesCount,
    transfersCount,
    volumeUsd: round2(volumeUsd),
    activeDays: activeDates.size,
    activeMonths: monthlyActivity.filter((m) => m.trades + m.transfers > 0).length,
    monthlyActivity,
    busiestMonth,
    biggestDay: topDay ? { date: topDay.date, trades: topDay.trades, volumeUsd: round2(topDay.volumeUsd) } : null,
    topTokens: ranked.slice(0, 5).map(({ category: _category, ...token }) => ({ ...token, volumeUsd: round2(token.volumeUsd) })),
    uniqueTokensTraded: ranked.length,
    deadTokensTried: ranked.filter((token) => token.isFossil).length,
    habitats,
    primaryHabitatName: habitats[0]?.habitatName ?? HABITAT_NAMES.other,
    introSwap,
    homeDex,
    hourlyBuckets,
    weekdayBuckets,
    spamPingsBlocked,
    ...(spamSenders.size > 0 ? { spamSendersCount: spamSenders.size } : {}),
    ...(typeof hatchClose === 'number' && hatchClose > 0 ? { hatchSolCloseUsd: hatchClose } : {}),
    matchedBestTrade: opts.pnlTokens && opts.hatchDate ? computeMatchedBestTrade(opts.pnlTokens, opts.hatchDate) : null,
    ...(opts.truncated ? { truncated: true } : {}),
    ...(opts.transfersTruncated ? { transfersTruncated: true } : {}),
  };
}

/**
 * SOL's close on `date`. CoinGecko's 00:00 UTC point stamped D is the close of D − 1, so `date`'s close is the
 * point stamped `date` + 1; only when that point does not exist yet and `date`'s own point is the series' last
 * (today's live, intraday price) does that point stand in. The Wrapped age card pins the same point.
 */
export function solCloseOn(daily: ReadonlyArray<Pick<DailyPoint, 'date' | 'price'>>, date: string): number | undefined {
  const next = addDays(date, 1);
  const close = daily.find((point) => point.date === next);
  if (close) return close.price;
  const last = daily[daily.length - 1];
  return last?.date === date ? last.price : undefined;
}

// --- Survival benchmark ---

/**
 * Solana's day-30 launch survival: pooled across the Extinction Lab's five launchpads when a lab run is
 * cached (never fetched here, so a wallet never waits on it), else the world's own survival study.
 */
export function solanaDay30Benchmark(
  world: Pick<WorldData, 'survivalStudy'>,
  lab: { dexes: Array<{ sampleSize: number; checkpoints: Array<{ day: number | null; alivePools: number }> }> } | null = peekExtinctionLab(),
): { pct: number; source: WalletSurvivalBenchmark['benchmarkSource'] } | null {
  if (lab) {
    let alive = 0;
    let sampled = 0;
    for (const dex of lab.dexes) {
      const day30 = dex.checkpoints.find((c) => c.day === 30);
      if (!day30 || dex.sampleSize <= 0) continue;
      alive += day30.alivePools;
      sampled += dex.sampleSize;
    }
    if (sampled > 0) return { pct: round1((alive / sampled) * 100), source: 'launchpads' };
  }
  const day30 = world.survivalStudy?.cohorts?.find((c) => c.day === 30);
  return day30 && day30.sampledPools > 0 ? { pct: day30.survivalRatePct, source: 'survival-study' } : null;
}

export function buildSurvivalBenchmark(
  bought: number,
  alive: number,
  benchmark: { pct: number; source: WalletSurvivalBenchmark['benchmarkSource'] } | null,
): WalletSurvivalBenchmark | undefined {
  if (bought <= 0 || !benchmark) return undefined;
  const walletPct = round1((alive / bought) * 100);
  const delta = round1(walletPct - benchmark.pct);
  const cohort = `the ${Math.round(benchmark.pct)}% of Solana ${benchmark.source === 'launchpads' ? 'launchpad tokens' : 'launches'} still trading at day 30.`;
  const verdict = delta > 0 ? `outliving ${cohort}` : delta < 0 ? `below ${cohort}` : `level with ${cohort}`;
  const tokens = bought === 1 ? 'token' : 'tokens';
  return {
    tokensBoughtCount: bought,
    tokensStillAliveCount: alive,
    walletSurvivalPct: walletPct,
    solanaDay30AvgPct: benchmark.pct,
    deltaPts: delta,
    benchmarkSource: benchmark.source,
    summary: `${Math.round(walletPct)}% of the ${bought} ${tokens} you bought still trade, ${verdict}`,
  };
}

// --- CSV (RFC 4180, long format: one fact per row) ---

export const WALLET_CSV_HEADER = ['section', 'item', 'symbol', 'address', 'date', 'value', 'unit', 'note'] as const;

export function formatWalletCsv(life: WalletLife): string {
  const rows: Array<Array<string | number>> = [[...WALLET_CSV_HEADER]];
  const add = (section: string, item: string, o: { symbol?: string; address?: string; date?: string; value?: number | null; unit?: string; note?: string } = {}): void => {
    rows.push([section, item, o.symbol ?? '', o.address ?? '', o.date ?? '', o.value ?? '', o.unit ?? '', o.note ?? '']);
  };
  add('profile', 'wallet', { address: life.address, date: life.generatedAt.slice(0, 10), note: `generated ${life.generatedAt}` });
  add('profile', 'hatch_date', { date: life.hatchDate, note: life.hatchEraName });
  add('profile', 'days_alive', { value: life.daysAlive, unit: 'days' });
  add('profile', 'extinctions_survived', { value: life.extinctionsSurvived, unit: 'count' });
  add('profile', 'persona', { value: round2(life.persona.primary.score), unit: 'score', note: life.persona.primary.name });
  add('profile', 'primary_habitat', { note: life.primaryHabitatName });
  if (life.firstCreature) {
    add('profile', 'first_creature', { symbol: life.firstCreature.symbol, date: life.firstCreature.date, value: life.firstCreature.priceUsd, unit: 'usd' });
  }
  add('hold_stats', 'median_hold_days', { value: life.holdStats.medianHoldDays, unit: 'days' });
  add('hold_stats', 'held_over_month_pct', { value: life.holdStats.heldOverMonthPct, unit: 'pct' });
  add('hold_stats', 'total_trades', { value: life.holdStats.totalTrades, unit: 'count' });
  add('hold_stats', 'busiest_month_trades', { value: life.holdStats.busiestMonthTrades, unit: 'count', note: life.holdStats.diamondLabel });
  if (life.bestTrade) {
    const b = life.bestTrade;
    add('trade', 'best', { symbol: b.symbol, address: b.address, date: b.date, value: b.pnlUsd, unit: 'usd', note: b.roiMode === 'pct' ? `roi ${b.roiPct}%` : 'roi n/a (transfer-fed)' });
  }
  if (life.worstTrade) {
    const w = life.worstTrade;
    add('trade', 'worst', { symbol: w.symbol, address: w.address, date: w.date, value: w.pnlUsd, unit: 'usd', note: `roi ${w.roiPct}%${w.isDead ? ', token dead' : ''}` });
  }
  for (const h of life.habitats) add('habitat', h.habitatName, { value: h.sharePct, unit: 'pct', note: `${h.tradeCount} trades` });
  for (const h of life.aliveToday.holdings) {
    add('holding', h.name, { symbol: h.symbol, address: h.address, value: round2(h.balanceUsd), unit: 'usd', note: h.isStablecoin ? 'stablecoin' : h.isFossil ? 'fossil' : 'alive' });
  }
  add('graveyard', 'total_buried', { value: life.graveyard.totalBuried, unit: 'count' });
  for (const f of life.graveyard.fossils) {
    add('graveyard', f.name, { symbol: f.symbol, address: f.address, date: f.boughtDate, value: f.athChangePct ?? null, unit: f.athChangePct === undefined ? '' : 'pct_from_ath' });
  }
  const sb = life.survivalBenchmark;
  if (sb) {
    add('survival_benchmark', 'wallet_survival_pct', { value: sb.walletSurvivalPct, unit: 'pct', note: `${sb.tokensStillAliveCount} of ${sb.tokensBoughtCount} tokens alive` });
    add('survival_benchmark', 'solana_day30_pct', { value: sb.solanaDay30AvgPct, unit: 'pct', note: sb.benchmarkSource });
    add('survival_benchmark', 'delta_pts', { value: sb.deltaPts, unit: 'pts', note: sb.summary });
  }
  if (life.fundedBy) {
    const f = life.fundedBy;
    add('helius', 'funded_by', { date: f.date, value: f.amountSol, unit: 'sol', note: `${f.name}${f.category ? ` (${f.category})` : ''}` });
  }
  for (const p of life.yearInReview?.solStack ?? []) add('helius_sol_stack', 'native_sol', { date: p.date, value: p.sol, unit: 'sol', note: 'balance at 23:59:59 UTC' });
  for (const c of life.yearInReview?.counterparties ?? []) {
    add('helius_counterparty', c.name, { value: c.volumeUsd, unit: 'usd', note: `${c.category}; ${c.transfers} transfers` });
  }
  return rows.map((row) => row.map(csvField).join(',')).join('\r\n') + '\r\n';
}

// --- Scoring helpers ---

function findFirstCreature(
  hatchWindow: ActivityWindow,
  pnlTokens: RawPnlToken[],
  lookup: TokenLookup,
  symbolByAddress: Map<string, string>,
  hatchDate: string,
): WalletLife['firstCreature'] {
  interface Candidate {
    ts: number;
    symbol: string;
    name: string;
    address: string;
    priceUsd: number;
    category: TokenCategory;
  }
  const candidates: Candidate[] = [];

  for (const transfer of hatchWindow.transfers) {
    const a = transfer.attributes;
    const ts = Date.parse(a?.block_timestamp ?? '');
    const symbol = a?.symbol ?? '';
    const tokenAddress = a?.token_address ?? '';
    if (!Number.isFinite(ts) || !symbol || !tokenAddress) continue;
    if (isStablecoinSymbol(symbol) || isSolLike(symbol, tokenAddress)) continue;
    const meta = lookup.resolve({ address: tokenAddress, symbol, name: a?.name });
    candidates.push({
      ts,
      symbol,
      name: a?.name ?? symbol,
      address: tokenAddress,
      priceUsd: meta?.priceUsd ?? 0,
      category: meta?.category ?? 'other',
    });
  }

  for (const trade of hatchWindow.trades) {
    const a = trade.attributes;
    const ts = Date.parse(a?.block_timestamp ?? '');
    if (!Number.isFinite(ts)) continue;
    const buy = a?.kind === 'buy';
    const tokenAddress = buy ? a?.to_token_address ?? '' : a?.from_token_address ?? '';
    const symbol = symbolByAddress.get(tokenAddress) ?? lookup.resolve({ address: tokenAddress })?.symbol;
    if (!tokenAddress || !symbol) continue;
    if (isStablecoinSymbol(symbol) || isSolLike(symbol, tokenAddress)) continue;
    const meta = lookup.resolve({ address: tokenAddress, symbol });
    candidates.push({
      ts,
      symbol,
      name: meta?.name ?? symbol,
      address: tokenAddress,
      priceUsd: num(buy ? a?.price_to_in_usd : a?.price_from_in_usd),
      category: meta?.category ?? 'other',
    });
  }

  if (candidates.length > 0) {
    candidates.sort((a, b) => a.ts - b.ts);
    const first = candidates[0];
    return {
      symbol: first.symbol,
      name: first.name,
      date: isoDay(first.ts),
      priceUsd: first.priceUsd,
      category: first.category,
    };
  }

  // No token moved in the hatch window (a wallet can hatch on a bare SOL transfer): the ledger is
  // the honest fallback, dated at the hatch and priced at its average buy.
  const fallback = pnlTokens.find(
    (token) =>
      !isStablecoinSymbol(token.symbol) && !isSolLike(token.symbol, token.address) && token.address,
  );
  if (!fallback) return null;
  const meta = tokenMetaFor(fallback, lookup);
  return {
    symbol: fallback.symbol ?? '',
    name: fallback.name ?? fallback.symbol ?? '',
    date: hatchDate,
    priceUsd: num(fallback.average_buy_price_usd) || meta?.priceUsd || 0,
    category: meta?.category ?? 'other',
  };
}

function tokenMetaFor(token: RawPnlToken, lookup: TokenLookup): TokenMeta | undefined {
  return lookup.resolve({ address: token.address, symbol: token.symbol, name: token.name });
}

function share(
  pnlTokens: RawPnlToken[],
  lookup: TokenLookup,
  match: (token: RawPnlToken, meta: TokenMeta | undefined) => boolean,
): number {
  let total = 0;
  let hit = 0;
  for (const token of pnlTokens) {
    const symbol = token.symbol ?? '';
    if (isStablecoinSymbol(symbol) || isSolLike(symbol, token.address)) continue;
    const count = (token.total_buy_count ?? 0) + (token.total_sell_count ?? 0);
    if (count <= 0) continue;
    total += count;
    if (match(token, tokenMetaFor(token, lookup))) hit += count;
  }
  return total > 0 ? clamp01(hit / total) : 0;
}

function top100VolumeShare(pnlTokens: RawPnlToken[], lookup: TokenLookup): number {
  let total = 0;
  let top = 0;
  for (const token of pnlTokens) {
    const symbol = token.symbol ?? '';
    if (isStablecoinSymbol(symbol) || isSolLike(symbol, token.address)) continue;
    const volume = num(token.total_buy_usd) + num(token.total_sell_usd);
    if (volume <= 0) continue;
    total += volume;
    const rank = tokenMetaFor(token, lookup)?.marketCapRank;
    if (rank !== null && rank !== undefined && rank <= 100) top += volume;
  }
  return total > 0 ? clamp01(top / total) : 0;
}

function countTokensBought(
  pnlTokens: RawPnlToken[],
  balances: RawBalanceToken[],
  lookup: TokenLookup,
): number {
  let count = 0;
  for (const token of pnlTokens) {
    const symbol = token.symbol ?? '';
    if (isStablecoinSymbol(symbol) || isSolLike(symbol, token.address)) continue;
    if ((token.total_buy_count ?? 0) > 0 || num(token.total_buy_usd) > 0) count++;
  }
  if (count === 0) {
    for (const balance of balances) {
      if (isStablecoinSymbol(balance.symbol) || isSolLike(balance.symbol, balance.address)) continue;
      if (lookup.resolve({ address: balance.address, symbol: balance.symbol, name: balance.name })) count++;
    }
  }
  return count;
}

function buildHabitats(
  pnlTokens: RawPnlToken[],
  trades: RawTrade[],
  lookup: TokenLookup,
  symbolByAddress: Map<string, string>,
): WalletHabitatSlice[] {
  const counts: Record<TokenCategory, number> = { meme: 0, defi: 0, infra: 0, bluechip: 0, other: 0 };

  for (const token of pnlTokens) {
    const symbol = token.symbol ?? '';
    if (isStablecoinSymbol(symbol) || isSolLike(symbol, token.address)) continue;
    const count = (token.total_buy_count ?? 0) + (token.total_sell_count ?? 0);
    if (count <= 0) continue;
    const category = tokenMetaFor(token, lookup)?.category ?? 'other';
    counts[category] += count;
  }

  // If the PnL ledger is empty, fall back to the trades we actually saw.
  const fromLedger = Object.values(counts).some((n) => n > 0);
  if (!fromLedger) {
    for (const trade of trades) {
      const a = trade.attributes;
      const buy = a?.kind === 'buy';
      const address = buy ? a?.to_token_address : a?.from_token_address;
      if (!address) continue;
      const symbol = symbolByAddress.get(address) ?? lookup.resolve({ address })?.symbol;
      if (isStablecoinSymbol(symbol) || isSolLike(symbol, address)) continue;
      const category = lookup.resolve({ address, symbol })?.category ?? 'other';
      counts[category] += 1;
    }
  }

  return habitatSlices(counts);
}

/** Trade counts per category → habitat slices, largest first, shares summing to exactly 100. */
function habitatSlices(counts: Record<TokenCategory, number>): WalletHabitatSlice[] {
  const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
  const categories = (Object.keys(counts) as TokenCategory[])
    .filter((category) => counts[category] > 0)
    .sort((a, b) => counts[b] - counts[a]);

  if (total === 0 || categories.length === 0) {
    return [{ category: 'other', habitatName: HABITAT_NAMES.other, tradeCount: 0, sharePct: 100 }];
  }

  const slices: WalletHabitatSlice[] = categories.map((category) => ({
    category,
    habitatName: HABITAT_NAMES[category],
    tradeCount: counts[category],
    sharePct: round1((counts[category] / total) * 100),
  }));

  // Rounding can leave the shares at 99.9 or 100.1; put the difference on the largest slice.
  const drift = round1(100 - slices.reduce((sum, slice) => sum + slice.sharePct, 0));
  if (drift !== 0) slices[0].sharePct = round1(slices[0].sharePct + drift);
  return slices;
}

interface TradeStory {
  symbol: string;
  name: string;
  address: string;
  pnlUsd: number;
  roiPct: number;
  avgBuyUsd: number;
  avgSellUsd: number;
  buyUsd: number;
  /** Total USD received from sells; 0 or absent when unknown. */
  sellUsd?: number;
  /** Sold well over what was bought: most of the tokens arrived by transfer, so a % has no cost basis. */
  transferFed: boolean;
  isDead: boolean;
}

/** The smallest cost basis that makes a best trade a story rather than dust. */
const BEST_TRADE_MIN_BUY_USD = 5;
/** A loss under $5, or under 5%, is a scratch, not an asteroid. */
const MINOR_LOSS_USD = 5;
const MINOR_LOSS_PCT = 5;

/**
 * One position's trade story, measured on matched price: (avg sell − avg buy) / avg buy. Realized PnL
 * over total buys inflates a token that mostly arrived by transfer (sell $107 of tokens bought for
 * $0.76), so the % only ever compares the prices paid and received.
 */
export function tradeStory(token: {
  realizedPnlUsd: number;
  avgBuyUsd: number;
  avgSellUsd: number;
  buyUsd: number;
  buyTokenAmount: number;
  sellTokenAmount: number;
}): { roiPct: number; transferFed: boolean } {
  const { realizedPnlUsd, avgBuyUsd, avgSellUsd, buyUsd, buyTokenAmount, sellTokenAmount } = token;
  const roiPct =
    avgBuyUsd > 0 && avgSellUsd > 0
      ? ((avgSellUsd - avgBuyUsd) / avgBuyUsd) * 100
      : buyUsd > 0
        ? (realizedPnlUsd / buyUsd) * 100
        : 0;
  return { roiPct: round1(roiPct), transferFed: sellTokenAmount > buyTokenAmount * 1.25 };
}

/**
 * Realized profit can never exceed what the sells brought in (plus a little rounding slack). When it does,
 * CoinGecko's upstream cost basis or decimals glitched (a $234M "profit" on cbBTC), so the trade is no story.
 */
export function isPnlAnomaly(s: { pnlUsd: number; sellUsd?: number }): boolean {
  const sold = s.sellUsd ?? 0;
  return sold > 0 && s.pnlUsd > sold * PNL_SANITY_RATIO;
}
const PNL_SANITY_RATIO = 1.15;

/** Pick the best and worst trades from stories (exported for tests). */
export function pickBestWorst(stories: TradeStory[]): {
  best: (Omit<TradeStory, 'transferFed' | 'buyUsd' | 'isDead'> & { roiMode: 'pct' | 'usd' }) | null;
  worst: (Pick<TradeStory, 'symbol' | 'name' | 'address' | 'pnlUsd' | 'roiPct' | 'isDead'> & { isMinor: boolean }) | null;
} {
  // A win needs a real cost basis, a profit, and a sell price above the buy price.
  const winners = stories
    .filter((s) => s.buyUsd >= BEST_TRADE_MIN_BUY_USD && s.pnlUsd > 0 && s.avgBuyUsd > 0 && s.avgSellUsd > s.avgBuyUsd)
    .filter((s) => !isPnlAnomaly(s))
    .sort((a, b) => b.pnlUsd - a.pnlUsd);
  const losers = stories.filter((s) => s.pnlUsd < 0).sort((a, b) => a.pnlUsd - b.pnlUsd);
  const best = winners[0];
  const worst = losers[0];
  return {
    best: best
      ? {
          symbol: best.symbol,
          name: best.name,
          address: best.address,
          pnlUsd: round2(best.pnlUsd),
          roiPct: best.roiPct,
          roiMode: best.transferFed ? 'usd' : 'pct',
          avgBuyUsd: best.avgBuyUsd,
          avgSellUsd: best.avgSellUsd,
        }
      : null,
    worst: worst
      ? {
          symbol: worst.symbol,
          name: worst.name,
          address: worst.address,
          pnlUsd: round2(worst.pnlUsd),
          roiPct: worst.roiPct,
          isDead: worst.isDead,
          isMinor: Math.abs(worst.pnlUsd) < MINOR_LOSS_USD || Math.abs(worst.roiPct) < MINOR_LOSS_PCT,
        }
      : null,
  };
}

function buildBestWorst(
  pnlTokens: RawPnlToken[],
  balances: RawBalanceToken[],
  lookup: TokenLookup,
  tokenStatus: Map<string, TokenStatus>,
): ReturnType<typeof pickBestWorst> {
  const balanceByAddress = new Map<string, RawBalanceToken>();
  for (const balance of balances) if (balance.address) balanceByAddress.set(balance.address, balance);

  const stories: TradeStory[] = pnlTokens
    .filter((token) => {
      const symbol = token.symbol ?? '';
      if (isPureStable(symbol) || isStablecoinSymbol(symbol) || isSolOrWrapper(symbol, token.address)) return false;
      // A cost basis is required to tell a trade story; airdrops have none. Dust means both sides under $1.
      const bought = num(token.total_buy_usd);
      const sold = num(token.total_sell_usd);
      if (bought <= 0) return false;
      return Math.max(bought, sold) >= 1;
    })
    .map((token) => {
      const meta = tokenMetaFor(token, lookup);
      const status = token.address ? tokenStatus.get(token.address) : undefined;
      const balance = token.address ? balanceByAddress.get(token.address) : undefined;
      const isDead = status
        ? statusIsDead(status, meta?.athChangePct)
        : balance
          ? isFossilToken({ liquidityUsd: num(balance.total_reserve_in_usd), priceUsd: num(balance.price_usd) })
          : meta?.isFossil ?? false;
      const story = tradeStory({
        realizedPnlUsd: num(token.realized_pnl_usd),
        avgBuyUsd: num(token.average_buy_price_usd),
        avgSellUsd: num(token.average_sell_price_usd),
        buyUsd: num(token.total_buy_usd),
        buyTokenAmount: num(token.total_buy_token_amount),
        sellTokenAmount: num(token.total_sell_token_amount),
      });
      return {
        symbol: token.symbol ?? '',
        name: token.name ?? token.symbol ?? '',
        address: token.address ?? '',
        pnlUsd: num(token.realized_pnl_usd),
        roiPct: story.roiPct,
        avgBuyUsd: num(token.average_buy_price_usd),
        avgSellUsd: num(token.average_sell_price_usd),
        buyUsd: num(token.total_buy_usd),
        sellUsd: num(token.total_sell_usd),
        transferFed: story.transferFed,
        isDead,
      };
    });

  return pickBestWorst(stories);
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

function buildHoldStats(
  trades: RawTrade[],
  pnlTokens: RawPnlToken[],
  daysAlive: number,
  holdingsCount: number,
): {
  medianHoldDays: number;
  heldOverMonthPct: number;
  totalTrades: number;
  busiestMonthTrades: number;
  diamondLabel: string;
  neverSold: boolean;
} {
  // Pair buys with the earliest unmatched buy on the same token, in time order.
  const sorted = [...trades].sort(
    (a, b) => Date.parse(a.attributes?.block_timestamp ?? '') - Date.parse(b.attributes?.block_timestamp ?? ''),
  );
  const openBuys = new Map<string, number[]>();
  const holds: number[] = [];
  const monthCounts = new Map<string, number>();

  const symbolByAddress = new Map<string, string>();
  for (const token of pnlTokens) if (token.address && token.symbol) symbolByAddress.set(token.address, token.symbol);

  const quote = (address: string | undefined): boolean => {
    if (!address) return false;
    if (address === SOL_ADDRESS || address === NATIVE_SOL_ADDRESS) return true;
    const symbol = symbolByAddress.get(address);
    return isStablecoinSymbol(symbol) || isSolLike(symbol, address);
  };

  for (const trade of sorted) {
    const a = trade.attributes;
    const ts = Date.parse(a?.block_timestamp ?? '');
    if (!Number.isFinite(ts)) continue;
    monthCounts.set(isoDay(ts).slice(0, 7), (monthCounts.get(isoDay(ts).slice(0, 7)) ?? 0) + 1);

    const buy = a?.kind === 'buy';
    const tokenAddress = buy
      ? quote(a?.to_token_address)
        ? a?.from_token_address
        : a?.to_token_address
      : quote(a?.from_token_address)
        ? a?.to_token_address
        : a?.from_token_address;
    if (!tokenAddress || quote(tokenAddress)) continue;

    if (buy) {
      const queue = openBuys.get(tokenAddress) ?? [];
      queue.push(ts);
      openBuys.set(tokenAddress, queue);
    } else {
      const queue = openBuys.get(tokenAddress);
      if (queue && queue.length > 0) {
        const boughtAt = queue.shift()!;
        if (ts > boughtAt) holds.push((ts - boughtAt) / DAY_MS);
      }
    }
  }

  const buys = pnlTokens.reduce((sum, token) => sum + (token.total_buy_count ?? 0), 0);
  const sells = pnlTokens.reduce((sum, token) => sum + (token.total_sell_count ?? 0), 0);
  const totalTrades = buys + sells > 0 ? buys + sells : trades.length;
  const neverSold = pnlTokens.length > 0 ? sells === 0 : trades.every((trade) => trade.attributes?.kind !== 'sell');
  const busiestMonthTrades = monthCounts.size > 0 ? Math.max(...monthCounts.values()) : 0;

  let medianHoldDays: number;
  let heldOverMonthPct: number;
  if (holds.length > 0) {
    medianHoldDays = median(holds);
    heldOverMonthPct = (holds.filter((days) => days >= 30).length / holds.length) * 100;
  } else if (neverSold) {
    medianHoldDays = daysAlive;
    heldOverMonthPct = 100;
  } else {
    // No matched pairs: estimate portfolio persistence from turnover (days alive × positions / trades).
    const positions = Math.max(1, holdingsCount);
    medianHoldDays = Math.min(daysAlive, (daysAlive * positions) / Math.max(1, totalTrades));
    heldOverMonthPct = medianHoldDays >= 30 ? 100 : 0;
  }

  const diamondLabel = neverSold
    ? 'Diamond shell'
    : medianHoldDays >= 90
      ? 'Diamond shell'
      : medianHoldDays >= 30
        ? 'Patient holder'
        : medianHoldDays >= 7
          ? 'Swing walker'
          : 'Fast hands';

  return { medianHoldDays, heldOverMonthPct, totalTrades, busiestMonthTrades, diamondLabel, neverSold };
}

/**
 * Share of recent buys made within 24 h of their pool's launch. Pool creation dates are immutable, so
 * one `/pools/multi` call per 30 pools is enough.
 */
async function measureHatchlingShare(cfg: CoinGeckoConfig, trades: RawTrade[]): Promise<number> {
  const buys = trades.filter((trade) => trade.attributes?.kind === 'buy' && trade.attributes.pool_address);
  if (buys.length === 0) return 0;

  const poolAddresses = [...new Set(buys.map((trade) => trade.attributes!.pool_address!))];
  const createdAt = new Map<string, number>();
  for (let i = 0; i < poolAddresses.length; i += 25) {
    const chunk = poolAddresses.slice(i, i + 25);
    try {
      const body = await cgGetOptional<RawList<RawPoolInfo>>(
        cfg,
        `/onchain/networks/solana/pools/multi/${chunk.join(',')}`,
        {},
        IMMUTABLE_WINDOW_TTL_MS,
      );
      for (const pool of body?.data ?? []) {
        const address = pool.attributes?.address;
        const created = Date.parse(pool.attributes?.pool_created_at ?? '');
        if (address && Number.isFinite(created)) createdAt.set(address, created);
      }
    } catch {
      // A missing pool lookup only costs accuracy in one persona input; never fail the whole life.
    }
  }

  let measured = 0;
  let withinDay = 0;
  for (const trade of buys) {
    const pool = trade.attributes?.pool_address;
    const created = pool ? createdAt.get(pool) : undefined;
    const at = Date.parse(trade.attributes?.block_timestamp ?? '');
    if (created === undefined || !Number.isFinite(at)) continue;
    measured++;
    if (at >= created && at - created <= DAY_MS) withinDay++;
  }
  return measured > 0 ? clamp01(withinDay / measured) : 0;
}

// --- Public entry point ---

const WALLET_CACHE_VERSION = 19;

/**
 * The wallet's whole life (stops 01–11), cached 15 minutes per address. Progress is emitted while the
 * hatch scan runs so the incubating scene can show real work, not a fake spinner.
 */
export async function getWalletLife(
  cfg: CoinGeckoConfig,
  address: string,
  world: WorldData,
  onProgress?: (event: WalletProgressEvent) => void,
): Promise<WalletLife> {
  if (!isValidSolanaAddress(address)) throw new InvalidWalletAddressError(address);

  const key = `origins:wallet:v${WALLET_CACHE_VERSION}:${address}:${todayIso()}`;
  const hit = cache.get<WalletLife>(key);
  if (hit?.fresh) {
    onProgress?.({ stage: 'done', message: 'Your life is ready.', percent: 100 });
    return withSampleLabel(hit.value);
  }

  return withSampleLabel(
    await cache.getOrFetch(
      key,
      WALLET_TTL_MS,
      async () => await buildWalletLife(cfg, address, world, onProgress ?? (() => {})),
      { allowStaleOnError: true },
    ),
  );
}

/**
 * A curated sample wallet carries its picker name on the life itself, so the Ledger title never waits
 * on a second /api/samples request. Applied on the way out, so lives cached before this still get it.
 */
export function withSampleLabel(life: WalletLife): WalletLife {
  const label = SAMPLE_WALLETS.find((sample) => sample.address === life.address)?.label;
  return label && life.label !== label ? { ...life, label } : life;
}
