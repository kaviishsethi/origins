// Helius: the wallet facts CoinGecko's onchain endpoints do not carry.
//
//   - getTransactionsForAddress: first successful transaction, including associated token accounts.
//   - balance-at: native SOL held at the end of each week of the Wrapped year (the SOL stack).
//   - batch-identity: names for the addresses the wallet moved value with (exchanges, protocols).
//   - funded-by: who sent the wallet its first SOL.
//   - parsed history (v0): the swaps CoinGecko's wallet trades miss (gasless and some routed ones).
//
// Optional by design: with no HELIUS_API_KEY, or on any Helius failure, each fact is simply absent and
// Wrapped drops the card that needs it. The key stays on the server (docs/adr/0001).
//
// Contracts checked on 2026-12-04 against live responses:
//   - balance-at returns `balance` as a decimal string and `asOf: null` when the wallet had no activity yet
//     (a true zero, not an error). Every call costs 100 credits, so finished weeks are cached for 30 days.
//   - identity names a hot wallet per address ('Binance Hot Wallet 2'); a user's exchange deposit address has
//     no name, only a tag ('Kraken Deposit'). Both are folded into one brand.
//   - funded-by and identity need a paid plan (403 on Free); funded-by is 404 when no SOL ever arrived.

import { fileURLToPath } from 'node:url';
import { DiskCache } from './cache.ts';
import { SOL_ADDRESS as WSOL_MINT, NATIVE_SOL_ADDRESS } from '../../shared/solanaAddress.ts';
import { STABLE_MINTS, transferUsd, type RawTransfer } from './walletAssets.ts';
import type { WalletCounterparty, WalletFundingSource, WalletSolStackPoint } from '../../shared/types.ts';

const BASE_URL = 'https://api.helius.xyz/v1/wallet';
/** Parsed (enhanced) transaction history, which types each transaction (SWAP, TRANSFER, ...). */
const V0_URL = 'https://api.helius.xyz/v0';
const NATIVE_SOL_MINT = 'So11111111111111111111111111111111111111111';
const CACHE_DIR = fileURLToPath(new URL('../data/helius-cache', import.meta.url));
const FINISHED_TTL_MS = 30 * 24 * 60 * 60_000;
const RECENT_TTL_MS = 15 * 60_000;
const CONCURRENCY = 5;
const DAY_MS = 86_400_000;

const cache = new DiskCache({ dir: CACHE_DIR, maxEntries: 6000 });

export function heliusKey(env: NodeJS.ProcessEnv = process.env): string | null {
  return env.HELIUS_API_KEY?.trim() || null;
}

class HeliusError extends Error {
  constructor(readonly status: number, path: string) {
    super(`Helius ${status} on ${path}`);
  }
}

/** One limiter for every Helius call in the process, so parallel wallet reads share the rate limit. */
let active = 0;
const waiting: Array<() => void> = [];
async function limited<T>(fn: () => Promise<T>): Promise<T> {
  if (active >= CONCURRENCY) await new Promise<void>((resolve) => waiting.push(resolve));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiting.shift()?.();
  }
}

const RETRY_DELAYS_MS = [500, 1500, 3500];

async function heliusFetch<T>(key: string, path: string, init?: { body: unknown }, base = BASE_URL): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const res = await limited(() =>
      fetch(`${base}${path}`, {
        method: init ? 'POST' : 'GET',
        headers: { 'X-Api-Key': key, ...(init ? { 'Content-Type': 'application/json' } : {}) },
        ...(init ? { body: JSON.stringify(init.body) } : {}),
        signal: AbortSignal.timeout(10_000),
      }),
    );
    if (res.ok) return (await res.json()) as T;
    const delay = RETRY_DELAYS_MS[attempt];
    if (delay !== undefined && (res.status === 429 || res.status >= 500)) {
      const retryAfter = Number(res.headers.get('retry-after'));
      await new Promise((resolve) => setTimeout(resolve, Number.isFinite(retryAfter) && retryAfter > 0 ? Math.min(10_000, retryAfter * 1000) : delay));
      continue;
    }
    throw new HeliusError(res.status, path.split('?')[0]);
  }
}

const addDays = (date: string, days: number): string => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** Fetch one successful signature, oldest first. A missing timestamp is not a birth date. */
export function fetchFirstActivity(key: string, address: string): Promise<string | null> {
  return cache.getOrFetch(`helius:first:v1:${address}`, RECENT_TTL_MS, async () => {
    const body = {
      jsonrpc: '2.0', id: 'origins', method: 'getTransactionsForAddress',
      params: [address, {
        transactionDetails: 'signatures', sortOrder: 'asc', limit: 1,
        filters: { status: 'succeeded', tokenAccounts: 'balanceChanged' },
      }],
    };
    const reply = await heliusFetch<{ result?: { data?: Array<{ blockTime?: number; err?: unknown }> } }>(
      key, '/', { body }, 'https://mainnet.helius-rpc.com',
    );
    if (!Array.isArray(reply.result?.data)) throw new Error('No transaction history response');
    const first = reply.result.data[0];
    const time = first?.blockTime;
    if (!time || first.err || time < 1_584_316_800 || time > Date.now() / 1000) return null;
    return new Date(time * 1000).toISOString().slice(0, 10);
  });
}

interface HeliusBalance {
  mint: string;
  symbol?: string;
  name?: string;
  balance: number;
  usdValue?: number;
  pricePerToken?: number;
}

/** The native balance can repeat on every page. Request it once and key SPL positions by mint. */
export async function fetchWalletBalances(key: string, address: string) {
  const balances = new Map<string, HeliusBalance>();
  for (let page = 1; page <= 20; page++) {
    const path = `/${address}/balances?page=${page}&limit=100&showNative=${page === 1}`;
    const data = await cache.getOrFetch(`helius:balances:v1:${path}`, RECENT_TTL_MS, () =>
      heliusFetch<{ balances: HeliusBalance[]; pagination: { hasMore: boolean } }>(key, path),
    );
    const before = balances.size;
    for (const row of data.balances) {
      if (!row.mint || !(row.balance > 0) || !Number.isFinite(row.balance)) continue;
      const mint = row.mint === NATIVE_SOL_MINT ? NATIVE_SOL_ADDRESS : row.mint;
      balances.set(mint, row);
    }
    if (!data.pagination.hasMore || before === balances.size) break;
  }
  return balances;
}

// --- SOL stack ---

/** Every 7th day from `from`, then `to` itself: the dates the stack is sampled at. */
export function weeklyDates(from: string, to: string): string[] {
  const dates: string[] = [];
  for (let d = from; d < to; d = addDays(d, 7)) dates.push(d);
  dates.push(to);
  return dates;
}

interface RawBalanceAt {
  balance?: string;
  asOf?: unknown;
}

/** Native SOL at 23:59:59 UTC on each date. Today's point is cached briefly; finished days for a month. */
export async function fetchSolStack(key: string, address: string, dates: string[], today: string): Promise<WalletSolStackPoint[]> {
  return Promise.all(dates.map(async (date) => {
    const time = Math.floor(Date.parse(`${date}T23:59:59Z`) / 1000);
    const path = `/${address}/balance-at?mint=${NATIVE_SOL_MINT}&time=${Math.min(time, Math.floor(Date.now() / 1000))}`;
    const ttl = date >= today ? RECENT_TTL_MS : FINISHED_TTL_MS;
    const body = await cache.getOrFetch<RawBalanceAt>(`helius:balance-at:v1:${address}:${date}:${date >= today ? today : 'final'}`, ttl, () =>
      heliusFetch<RawBalanceAt>(key, path),
    );
    const sol = Number(body.balance);
    if (body.balance == null || body.balance === '' || !Number.isFinite(sol) || sol < 0) {
      throw new Error('Invalid historical SOL balance');
    }
    return { date, sol };
  }));
}

// --- Identity ---

export interface RawIdentity {
  address?: string | null;
  type?: string;
  name?: string;
  category?: string;
  tags?: string[];
}

const BAD_CATEGORY = /scam|spam|hack|exploit|phish|drainer|sanction/i;
/**
 * Only the entities where money enters or leaves Solana: exchanges, bridges, payments and custodians. Pool
 * markets, router authorities, bonding curves and fee vaults are swap plumbing (the Home DEX card's story).
 */
const GATEWAY_CATEGORY = /exchange|bridge|payment|custod|on-?ramp|off-?ramp/i;
const GATEWAY_TAG = /\s(deposit|custody)$/i;
const ENTITY_SUFFIX = /\s+(hot|cold|deposit|withdrawal|fee|treasury|vault|main|exchange|custody|solver)?\s*(wallet|deposit|withdrawal|address)?\s*\d*$/i;

/**
 * The gateway behind an identity, as people name it: 'Binance Hot Wallet 2' → 'Binance', a tagged deposit
 * address ('Kraken Deposit') → 'Kraken', 'Relay Solver' → 'Relay'. Unknown, malicious and swap-plumbing
 * entities have no brand.
 */
export function brandOf(identity: RawIdentity | undefined): { name: string; category: string } | null {
  if (!identity) return null;
  const category = identity.category ?? (identity.type === 'exchange' ? 'Centralized Exchange' : '');
  if (BAD_CATEGORY.test(`${category} ${identity.type ?? ''} ${(identity.tags ?? []).join(' ')}`)) return null;
  const strip = (s: string): string => {
    let out = s.trim();
    for (let prev = ''; prev !== out; ) {
      prev = out;
      out = out.replace(ENTITY_SUFFIX, '').trim();
    }
    return out;
  };
  if (identity.name) {
    if (identity.type !== 'exchange' && !GATEWAY_CATEGORY.test(category)) return null;
    const name = strip(identity.name);
    return name ? { name, category: category || 'Known entity' } : null;
  }
  const depositTag = (identity.tags ?? []).find((tag) => GATEWAY_TAG.test(tag));
  if (depositTag) {
    const name = strip(depositTag);
    return name ? { name, category: category || (/custody$/i.test(depositTag) ? 'Custodian' : 'Centralized Exchange') } : null;
  }
  return null;
}

/** The counterparty address of a transfer: the sender of an inbound one, the recipient of an outbound one. */
export function counterpartyOf(transfer: RawTransfer, self: string): string | null {
  const a = transfer.attributes;
  const other = a?.direction === 'in' ? a.from_address : a?.direction === 'out' ? a.to_address : undefined;
  return other && other !== self ? other : null;
}

/** Up to 100 counterparties by USD moved: the ones worth naming. */
export function topCounterpartyAddresses(transfers: RawTransfer[], self: string, solClose: (date: string) => number | undefined, limit = 100): string[] {
  const usd = new Map<string, number>();
  for (const transfer of transfers) {
    const other = counterpartyOf(transfer, self);
    if (other) usd.set(other, (usd.get(other) ?? 0) + transferUsd(transfer, solClose));
  }
  return [...usd.entries()]
    .filter(([, v]) => v > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([address]) => address);
}

const cents = (n: number): number => Math.round(n * 100) / 100;

/** The year's named counterparties, brands merged, largest USD first; only those with at least $10 moved. */
export function aggregateCounterparties(
  transfers: RawTransfer[],
  self: string,
  identities: Map<string, RawIdentity>,
  solClose: (date: string) => number | undefined,
  limit = 4,
): WalletCounterparty[] {
  const brands = new Map<string, WalletCounterparty>();
  for (const transfer of transfers) {
    const other = counterpartyOf(transfer, self);
    const brand = other ? brandOf(identities.get(other)) : null;
    if (!brand) continue;
    const row = brands.get(brand.name) ?? { name: brand.name, category: brand.category, volumeUsd: 0, inUsd: 0, outUsd: 0, transfers: 0 };
    const usd = transferUsd(transfer, solClose);
    if (usd <= 0) continue;
    row.volumeUsd += usd;
    if (transfer.attributes?.direction === 'in') row.inUsd += usd;
    else row.outUsd += usd;
    row.transfers += 1;
    brands.set(brand.name, row);
  }
  return [...brands.values()]
    .filter((row) => row.volumeUsd >= 10)
    .sort((a, b) => b.volumeUsd - a.volumeUsd)
    .slice(0, limit)
    .map((row) => ({ ...row, volumeUsd: cents(row.volumeUsd), inUsd: cents(row.inUsd), outUsd: cents(row.outUsd) }));
}

/** Names for up to 100 addresses in one call (100 credits). Identities never change fast: cached a month. */
export async function fetchIdentities(key: string, addresses: string[]): Promise<Map<string, RawIdentity>> {
  const list = [...new Set(addresses)].slice(0, 100).sort();
  if (!list.length) return new Map();
  const rows = await cache.getOrFetch<RawIdentity[]>(`helius:batch-identity:v1:${list.join(',')}`, FINISHED_TTL_MS, () =>
    heliusFetch<RawIdentity[]>(key, '/batch-identity', { body: { addresses: list } }),
  );
  return new Map((Array.isArray(rows) ? rows : []).filter((r) => r.address).map((r) => [r.address as string, r]));
}

// --- Swaps CoinGecko does not index ---
//
// CoinGecko's wallet trades miss two kinds of swap (audit of 10 wallets, 2026-12-04): gasless ones whose fee a
// relayer pays (Jupiter Ultra, OKX), and some aggregator routes (OKX, DFlow). Helius's parsed history types
// both as SWAP, so the year is read from it per 30-day window and only the signatures CoinGecko lacks are kept.

const SWAP_PAGES_PER_WINDOW = 10;

export interface WalletSideSwap {
  signature: string;
  timestamp: number;
  fromMint: string;
  fromAmount: number;
  toMint: string;
  toAmount: number;
}

interface RawEnhancedTx {
  signature?: string;
  timestamp?: number;
  type?: string;
  fee?: number;
  feePayer?: string;
  transactionError?: unknown;
  accountData?: Array<{
    account?: string;
    nativeBalanceChange?: number;
    tokenBalanceChanges?: Array<{ userAccount?: string; mint?: string; rawTokenAmount?: { tokenAmount?: string; decimals?: number } }>;
  }>;
}

/**
 * The wallet's own side of a SWAP: its net change per mint (native SOL and wSOL as one, the fee added back
 * when it paid one), one asset down and another up. Null when the wallet only watched (no loss or no gain).
 */
export function walletSideSwap(tx: RawEnhancedTx, wallet: string): WalletSideSwap | null {
  if (tx.type !== 'SWAP' || tx.transactionError || !tx.signature || !tx.timestamp) return null;
  const net = new Map<string, number>();
  const add = (mint: string, amount: number): void => {
    if (Number.isFinite(amount) && amount !== 0) net.set(mint, (net.get(mint) ?? 0) + amount);
  };
  for (const account of tx.accountData ?? []) {
    if (account.account === wallet) add(WSOL_MINT, ((account.nativeBalanceChange ?? 0) + (tx.feePayer === wallet ? tx.fee ?? 0 : 0)) / 1e9);
    for (const change of account.tokenBalanceChanges ?? []) {
      if (change.userAccount !== wallet || !change.mint) continue;
      const raw = Number(change.rawTokenAmount?.tokenAmount);
      add(change.mint, raw / 10 ** (change.rawTokenAmount?.decimals ?? 0));
    }
  }
  // Rent for a new token account and priority tips move a little SOL without being the trade.
  const sol = net.get(WSOL_MINT);
  if (sol !== undefined && Math.abs(sol) < 0.003) net.delete(WSOL_MINT);
  const pick = (side: Array<[string, number]>): [string, number] | undefined =>
    side.find(([m]) => m === WSOL_MINT) ?? side.find(([m]) => STABLE_MINTS.has(m)) ?? side[0];
  const from = pick([...net.entries()].filter(([, v]) => v < 0));
  const to = pick([...net.entries()].filter(([m, v]) => v > 0 && m !== from?.[0]));
  if (!from || !to) return null;
  return { signature: tx.signature, timestamp: tx.timestamp, fromMint: from[0], fromAmount: -from[1], toMint: to[0], toAmount: to[1] };
}

/**
 * The wallet's swaps per window, read newest first up to 10 pages each. `complete` is false when a window
 * still had more: the supplement is then partial, and the year's swap counts are lower bounds.
 */
export async function fetchWalletSwaps(
  key: string,
  address: string,
  windows: ReadonlyArray<readonly [string, string]>,
  today: string,
): Promise<{ swaps: WalletSideSwap[]; complete: boolean }> {
  const nowBucket = Math.floor(Date.now() / 300_000) * 300;
  const results = await Promise.all(
    windows.map(async ([from, to]) => {
      const gte = Math.floor(Date.parse(`${from}T00:00:00Z`) / 1000);
      const lte = to >= today ? nowBucket : Math.floor(Date.parse(`${to}T00:00:00Z`) / 1000);
      const ttl = to >= today ? RECENT_TTL_MS : FINISHED_TTL_MS;
      const swaps: WalletSideSwap[] = [];
      let before: string | undefined;
      const seen = new Set<string>();
      for (let page = 0; page < SWAP_PAGES_PER_WINDOW; page++) {
        const path = `/addresses/${address}/transactions?type=SWAP&token-accounts=balanceChanged&limit=100&gte-time=${gte}&lte-time=${lte}${before ? `&before=${encodeURIComponent(before)}` : ''}`;
        // Retain only wallet-side facts and pagination, not megabytes of program instructions.
        const part = await optional('swap page', cache.getOrFetch(`helius:swaps:v2:${path}`, ttl, async () => {
          const rows = await heliusFetch<RawEnhancedTx[]>(key, path, undefined, V0_URL);
          if (!Array.isArray(rows)) throw new Error('Invalid swap response');
          const last = rows.at(-1);
          if (last && (!last.signature || !last.timestamp)) throw new Error('Invalid swap cursor');
          const items = rows.flatMap(tx => {
            const swap = walletSideSwap(tx, address);
            return swap && swap.timestamp >= gte && swap.timestamp <= lte ? [swap] : [];
          });
          return { items, next: last && last.timestamp! >= gte ? last.signature : undefined };
        }));
        if (!part) break;
        swaps.push(...part.items);
        // Filtered pages can be short even in the middle of the range.
        if (!part.next) return { swaps, complete: true };
        if (seen.has(part.next)) break;
        before = part.next;
        seen.add(before);
      }
      return { swaps, complete: false };
    }),
  );
  const bySig = new Map<string, WalletSideSwap>();
  for (const r of results) for (const swap of r.swaps) bySig.set(swap.signature, swap);
  return { swaps: [...bySig.values()], complete: results.every((r) => r.complete) };
}

// --- Funding source ---

interface RawFundedBy {
  funderName?: string | null;
  funderType?: string | null;
  amount?: number;
  date?: string;
}

export function parseFundedBy(body: RawFundedBy | null): WalletFundingSource | null {
  if (!body?.funderName || !body.date) return null;
  const brand = brandOf({ name: body.funderName, category: body.funderType ?? undefined });
  if (!brand) return null;
  return { name: brand.name, category: body.funderType ?? null, amountSol: Number(body.amount) || 0, date: body.date.slice(0, 10) };
}

/** The wallet's first SOL, when the funder is a named entity. Immutable once found: cached a month. */
export async function fetchFundedBy(key: string, address: string): Promise<WalletFundingSource | null> {
  const body = await cache.getOrFetch<RawFundedBy | null>(`helius:funded-by:v1:${address}`, FINISHED_TTL_MS, async () => {
    try {
      return await heliusFetch<RawFundedBy>(key, `/${address}/funded-by`);
    } catch (err) {
      if (err instanceof HeliusError && err.status === 404) return null;
      throw err;
    }
  });
  return parseFundedBy(body);
}

/** Await an optional Helius fact: any failure is logged once and read as "absent". */
export async function optional<T>(label: string, promise: Promise<T>): Promise<T | null> {
  try {
    return await promise;
  } catch (err) {
    console.warn(`Helius ${label} skipped: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}
