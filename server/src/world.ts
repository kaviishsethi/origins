// Solana's life, assembled from live CoinGecko data (docs/VISION.md §3). One object, `WorldData`, that
// the renderer walks through: the ground (daily price), the chapters a rule cuts, the creatures (living
// ecosystem tokens, placed on their real first priced day) and the fossils (truly dead tokens and pools),
// plus the survival study and the weather.
//
// Nothing here is hardcoded history. The only fixed date is Genesis in shared/eras.ts. Every number is
// fetched from CoinGecko (Solana DeFi TVL and onchain DEX volume from DeFiLlama), cached on the server's
// disk, and recomputed when the cache goes stale.

import { cgGet, cgGetUncached } from './coingecko.ts';
import type { CoinGeckoConfig } from './coingecko.ts';
import { DiskCache } from './cache.ts';
import { getSolanaDefiHistory, withDefiHistory } from './defillama.ts';
import { ACTIVE_VOLUME_USD, CHECKPOINT_RULES, isActiveAtCheckpoint, LIQUIDITY_USD } from './extinction.ts';
import {
  collectKeyMoments,
  computeRuleOverlays,
  detectEras,
  eraForDate,
  FOSSIL,
  fmtUsd,
  GENESIS_DATE,
  isFossilToken,
} from '../../shared/eras.ts';
import type { EraId } from '../../shared/eras.ts';
import type {
  CreatureKind,
  DailyPoint,
  DetectedEra,
  EcosystemCreature,
  KeyMoment,
  SolanaPublicTreasuries,
  SolanaTreasuryHolder,
  SurvivalCohort,
  SurvivalStudy,
  TokenCategory,
  TopToken1y,
  WorldData,
} from '../../shared/types.ts';

const cache = new DiskCache();

/** Bump on any chapter-copy change so stale wording never survives a deploy; Dispatch keys on it too. */
export const WORLD_CACHE_VERSION = 'v14';
const WORLD_KEY = `origins:world:${WORLD_CACHE_VERSION}`;
const WORLD_TTL_MS = 30 * 60_000;

const SOL_HISTORY_TTL_MS = 6 * 60 * 60_000;
const LIVE_PRICE_TTL_MS = 30_000;
const MARKETS_TTL_MS = 30 * 60_000;
const POOLS_TTL_MS = 6 * 60 * 60_000;
/** A token's first priced day never changes; refresh monthly only to pick up CoinGecko backfills. */
const BORN_TTL_MS = 30 * 86_400_000;

const CREATURE_COUNT = 35;

// The token universe and platform index are the most expensive payloads and are shared by every
// wallet, so keep them in process memory too.
let platformMemo: { value: SolanaPlatformIndex; at: number } | null = null;
let universeMemo: { value: MarketUniverse; at: number } | null = null;

/** Pure stablecoins are money, not creatures (docs/VISION.md §3). */
export const STABLECOIN_IDS = new Set([
  'usd-coin',
  'tether',
  'dai',
  'paypal-usd',
  'first-digital-usd',
  'usds',
]);

/** Stablecoin tickers, for wallet-side classification where only the symbol is known. */
export const STABLECOIN_SYMBOLS = new Set(['usdc', 'usdt', 'dai', 'pyusd', 'fdusd', 'usds', 'usde', 'usdg', 'usd1']);

export function isStablecoinId(id: string | undefined | null): boolean {
  return Boolean(id && STABLECOIN_IDS.has(id));
}

export function isStablecoinSymbol(symbol: string | undefined | null): boolean {
  return Boolean(symbol && STABLECOIN_SYMBOLS.has(symbol.toLowerCase()));
}

/**
 * SOL wrappers are SOL, not creatures: liquid-staking tokens and LP baskets. Every *SOL ticker in the
 * Solana ecosystem list is a staking wrapper (jitoSOL, bnSOL, mSOL, vSOL, jSOL…), so the suffix rule
 * covers new ones without a list edit.
 */
const SOL_WRAPPER_SYMBOLS = new Set(['inf', 'jlp', 'stsol', 'wsol', 'sol']);

export function isSolWrapperSymbol(symbol: string | undefined | null): boolean {
  const s = (symbol ?? '').toLowerCase();
  return SOL_WRAPPER_SYMBOLS.has(s) || s.endsWith('sol');
}

// --- Token label safety ---

/** Stems that are unsafe anywhere in a label (no common English word contains them). */
const PROFANE_STEMS = ['fuck', 'cunt', 'nigg', 'fagg', 'shit', 'pussy', 'bitch', 'whore', 'slut', 'porn', 'nazi', 'hitler'];
/** Words that are unsafe only on their own, so 'peacock', 'Dickens' and 'grape' stay clean. */
const PROFANE_WORDS = new Set(['cock', 'cocks', 'dick', 'dicks', 'rape', 'raped', 'rapist']);

/** True when a token symbol or name carries a slur or explicit profanity (case-insensitive). */
export function isProfaneLabel(label: string | undefined | null): boolean {
  const s = (label ?? '').toLowerCase();
  if (!s) return false;
  if (PROFANE_STEMS.some((stem) => s.includes(stem))) return true;
  return s.split(/[^a-z]+/).some((word) => PROFANE_WORDS.has(word));
}

/** A token label that is safe to put on a shareable card: an unsafe symbol or name becomes a neutral one. */
export function sanitizeTokenLabel(label: { symbol: string; name: string }): { symbol: string; name: string } {
  return isProfaneLabel(label.symbol) || isProfaneLabel(label.name) ? { symbol: 'TOKEN', name: 'Unnamed Token' } : label;
}

/** Tokenised cash and treasuries: money, not wildlife. */
const MONEY_SYMBOLS = new Set(['eurc', 'buidl', 'ustb', 'usyc', 'jaaa', 'paxg', 'xaut', 'usx']);

function isMoneySymbol(symbol: string): boolean {
  const s = symbol.toLowerCase();
  return STABLECOIN_SYMBOLS.has(s) || s.includes('usd') || MONEY_SYMBOLS.has(s);
}

// --- Raw CoinGecko shapes (only the fields this pipeline reads) ---

interface RawSimplePrice {
  solana?: { usd?: number; usd_24h_change?: number };
}

interface RawMarketChart {
  prices?: Array<[number, number]>;
  market_caps?: Array<[number, number]>;
  total_volumes?: Array<[number, number]>;
}

export interface RawMarketCoin {
  id: string;
  symbol: string;
  name: string;
  current_price: number | null;
  market_cap: number | null;
  market_cap_rank: number | null;
  total_volume: number | null;
  price_change_percentage_24h: number | null;
  ath: number | null;
  ath_change_percentage: number | null;
  ath_date: string | null;
  image?: string | null;
  /** Present only when the request asks for `price_change_percentage: '1y'`. */
  price_change_percentage_1y_in_currency?: number | null;
}

interface RawPoolAttributes {
  address?: string;
  name?: string;
  pool_created_at?: string;
  reserve_in_usd?: string;
  volume_usd?: { h24?: string };
  base_token_price_usd?: string;
  market_cap_usd?: string | null;
  fdv_usd?: string | null;
  price_change_percentage?: { h24?: string };
}

interface RawPool {
  id?: string;
  attributes?: RawPoolAttributes;
  relationships?: { base_token?: { data?: { id?: string } } };
}

interface RawPoolsResponse {
  data?: RawPool[];
}

interface RawOhlcv {
  data?: { attributes?: { ohlcv_list?: Array<[number, number, number, number, number, number]> } };
}

interface RawCoinListEntry {
  id?: string;
  platforms?: Record<string, string>;
}

interface RawCoinDetail {
  market_data?: {
    ath?: { usd?: number };
    ath_date?: { usd?: string };
    atl?: { usd?: number };
    atl_date?: { usd?: string };
  };
}

// --- Token lookup (exported so the wallet's life classifies habitats from the same live universe) ---

/** The subset of a market row the wallet's life needs to recognise a token. */
export interface TokenMeta {
  /** CoinGecko coin id. */
  id: string;
  /** SPL mint address on Solana. */
  address?: string;
  symbol: string;
  name: string;
  category: TokenCategory;
  priceUsd: number;
  /** Percent below the all-time high (negative), when CoinGecko has one. */
  athChangePct?: number;
  /** CoinGecko market-cap rank, when it is in the top 10,000. */
  marketCapRank: number | null;
  isFossil: boolean;
}

/** Look tokens up by Solana address, CoinGecko id, ticker or name: wallet payloads differ per endpoint. */
export class TokenLookup {
  private readonly byAddress = new Map<string, TokenMeta>();
  private readonly byId = new Map<string, TokenMeta>();
  private readonly bySymbol = new Map<string, TokenMeta>();
  private readonly byName = new Map<string, TokenMeta>();

  constructor(metas: TokenMeta[] = []) {
    for (const meta of metas) this.add(meta);
  }

  add(meta: TokenMeta): void {
    if (meta.id) this.byId.set(meta.id.toLowerCase(), meta);
    if (meta.symbol) this.bySymbol.set(meta.symbol.toLowerCase(), meta);
    if (meta.name) this.byName.set(meta.name.toLowerCase(), meta);
    if (meta.address) this.byAddress.set(meta.address, meta);
  }

  /** Wallet payloads carry a CoinGecko coin id in balances; this lets a balance add its own address key. */
  addAddress(address: string, meta: TokenMeta): void {
    if (address) this.byAddress.set(address, meta);
  }

  /** Register a token discovered from a wallet payload, keyed only by its address so it cannot shadow a major. */
  addLocal(meta: TokenMeta): void {
    if (meta.address) this.byAddress.set(meta.address, meta);
  }

  resolve(token: {
    address?: string | null;
    coingeckoCoinId?: string | null;
    symbol?: string | null;
    name?: string | null;
  }): TokenMeta | undefined {
    if (token.address) {
      const hit = this.byAddress.get(token.address);
      if (hit) return hit;
    }
    if (token.coingeckoCoinId) {
      const hit = this.byId.get(token.coingeckoCoinId.toLowerCase());
      if (hit) return hit;
    }
    if (token.symbol) {
      const hit = this.bySymbol.get(token.symbol.toLowerCase());
      if (hit) return hit;
    }
    if (token.name) {
      const hit = this.byName.get(token.name.toLowerCase());
      if (hit) return hit;
    }
    return undefined;
  }

  get size(): number {
    return this.byId.size;
  }
}

// --- Live price ---

export interface SolLivePrice {
  usd: number;
  change24hPct: number;
}

export async function getSolLivePrice(cfg: CoinGeckoConfig): Promise<SolLivePrice> {
  const body = await cgGet<RawSimplePrice>(
    cfg,
    '/simple/price',
    { ids: 'solana', vs_currencies: 'usd', include_24hr_change: true },
    LIVE_PRICE_TTL_MS,
  );
  const usd = body.solana?.usd;
  const change = body.solana?.usd_24h_change;
  if (typeof usd !== 'number' || !Number.isFinite(usd)) {
    throw new Error('CoinGecko returned no SOL price');
  }
  return { usd, change24hPct: typeof change === 'number' && Number.isFinite(change) ? change : 0 };
}

// --- Daily ground ---

const DAY_MS = 86_400_000;
const isoDay = (ts: number): string => new Date(ts).toISOString().slice(0, 10);

function dedupeDaily(chart: RawMarketChart): DailyPoint[] {
  const prices = new Map<string, { ts: number; price: number }>();
  for (const [ts, price] of chart.prices ?? []) {
    if (!Number.isFinite(ts) || !Number.isFinite(price) || price <= 0) continue;
    // Keep the last point per UTC calendar day: the daily candle's close.
    prices.set(isoDay(ts), { ts, price });
  }

  const caps = new Map<string, number>();
  for (const [ts, cap] of chart.market_caps ?? []) {
    if (Number.isFinite(ts) && Number.isFinite(cap)) caps.set(isoDay(ts), cap);
  }
  const volumes = new Map<string, number>();
  for (const [ts, volume] of chart.total_volumes ?? []) {
    if (Number.isFinite(ts) && Number.isFinite(volume)) volumes.set(isoDay(ts), volume);
  }

  return [...prices.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([date, { ts, price }]) => ({
      date,
      ts,
      price,
      marketCap: caps.get(date) ?? 0,
      volume: volumes.get(date) ?? 0,
    }));
}

async function getSolDaily(cfg: CoinGeckoConfig): Promise<DailyPoint[]> {
  const chart = await cgGet<RawMarketChart>(
    cfg,
    '/coins/solana/market_chart',
    { vs_currency: 'usd', days: 'max', interval: 'daily' },
    SOL_HISTORY_TTL_MS,
  );
  const daily = dedupeDaily(chart);
  if (daily.length < 2) throw new Error('CoinGecko returned no usable SOL history');
  return daily;
}

type Extreme = WorldData['ath'];

/** The series' own extremes (daily closes). */
function seriesExtremes(daily: DailyPoint[]): { ath: { price: number; date: string }; atl: { price: number; date: string } } {
  let ath = { price: -Infinity, date: '' };
  let atl = { price: Infinity, date: '' };
  for (const d of daily) {
    if (d.price > ath.price) ath = { price: d.price, date: d.date };
    if (d.price < atl.price) atl = { price: d.price, date: d.date };
  }
  return { ath, atl };
}

/**
 * The daily series samples one close per day, so an intraday spike (SOL's ATH) is missed. CoinGecko's
 * market summary carries the authoritative intraday extremes; null when it is down.
 */
async function getOfficialExtremes(
  cfg: CoinGeckoConfig,
): Promise<{ ath: { price: number; date: string }; atl: { price: number; date: string } } | null> {
  try {
    const detail = await cgGet<RawCoinDetail>(
      cfg,
      '/coins/solana',
      {
        localization: 'false',
        tickers: 'false',
        market_data: 'true',
        community_data: 'false',
        developer_data: 'false',
        sparkline: 'false',
      },
      MARKETS_TTL_MS,
    );
    const md = detail.market_data;
    const athPrice = md?.ath?.usd;
    const atlPrice = md?.atl?.usd;
    const athDate = md?.ath_date?.usd;
    const atlDate = md?.atl_date?.usd;
    if (
      typeof athPrice !== 'number' ||
      !Number.isFinite(athPrice) ||
      typeof atlPrice !== 'number' ||
      !Number.isFinite(atlPrice) ||
      !athDate ||
      !atlDate
    ) {
      return null;
    }
    return {
      ath: { price: athPrice, date: athDate.slice(0, 10) },
      atl: { price: atlPrice, date: atlDate.slice(0, 10) },
    };
  } catch {
    return null;
  }
}

/** One extreme, labelled with its basis so the UI can say "(intraday high)" vs "(daily close)". */
function labelExtreme(official: { price: number; date: string } | undefined, close: { price: number; date: string }): Extreme {
  if (!official) return { ...close, basis: 'daily-close' };
  const same = Math.abs(official.price - close.price) < 1e-9 && official.date === close.date;
  return same ? { ...official, basis: 'intraday' } : { ...official, basis: 'intraday', dailyClose: close };
}

// --- The market universe (shared with the wallet's life) ---

const CATEGORY_QUERIES = [
  'solana-ecosystem',
  'solana-meme-coins',
  'decentralized-finance-defi',
] as const;

/**
 * The category endpoint is noisy: its DeFi list is global, and even the Solana list carries bridged
 * assets. The authoritative test is whether the coin has an SPL mint, so `/coins/list` supplies that
 * map (cached a day) and every market row must pass it.
 */
export async function getSolanaPlatforms(cfg: CoinGeckoConfig): Promise<SolanaPlatformIndex> {
  const now = Date.now();
  if (platformMemo && now - platformMemo.at < 24 * 60 * 60_000) return platformMemo.value;
  const value = await cache.getOrFetch(
    'origins:solana-platforms:v2',
    24 * 60 * 60_000,
    async () => {
      const list = await cgGetUncached<RawCoinListEntry[]>(cfg, '/coins/list', { include_platform: true });
      const index: SolanaPlatformIndex = { addresses: {}, primary: {} };
      for (const coin of list ?? []) {
        const platforms = coin?.platforms ?? {};
        const address = platforms.solana;
        if (!coin?.id || !address) continue;
        index.addresses[coin.id] = address;
        // The API lists a coin's native chain first; a bridged major (WBTC, LINK) is native elsewhere.
        if (Object.keys(platforms)[0] === 'solana') index.primary[coin.id] = true;
      }
      return index;
    },
    { allowStaleOnError: true },
  );
  platformMemo = { value, at: now };
  return value;
}

/** Known Solana infrastructure tokens (docs/VISION.md §3: Jito, Pyth, Render…). */
const INFRA_SYMBOLS = new Set([
  'jto',
  'pyth',
  'render',
  'hnt',
  'w',
  'mnde',
  'jup',
  'ray',
  'orca',
  'drift',
  'kmno',
  'tnsr',
  'io',
]);

export interface SolanaPlatformIndex {
  /** Every coin with an SPL mint: the wallet lookup needs these even for bridged assets. */
  addresses: Record<string, string>;
  /** Coins whose primary platform is Solana: the real ecosystem creatures. */
  primary: Record<string, true>;
}

interface MarketUniverse {
  metas: TokenMeta[];
  /** Living Solana-native tokens, largest first (no born dates yet). */
  living: EcosystemCreature[];
  /** Dead Solana-native tokens by the strict fossil rule. */
  dead: EcosystemCreature[];
  /** Every ticker in the market lists (lowercase): a dead pool reusing one is a copycat, not that coin. */
  knownSymbols: string[];
}

const TOP_RANK = 100;

function categoryFor(
  id: string,
  symbol: string,
  rank: number | null,
  memeIds: Set<string>,
  defiIds: Set<string>,
): TokenCategory {
  if (memeIds.has(id)) return 'meme';
  if (defiIds.has(id)) return 'defi';
  if (INFRA_SYMBOLS.has(symbol.toLowerCase())) return 'infra';
  // Blue-chip is earned by rank alone: a verified top-100 market cap.
  if (rank !== null && rank <= TOP_RANK) return 'bluechip';
  return 'other';
}

const finite = (v: number | null | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

async function loadMarketUniverse(cfg: CoinGeckoConfig): Promise<MarketUniverse> {
  const [categoryRows, topRows, platforms] = await Promise.all([
    Promise.all(
      CATEGORY_QUERIES.map((category) =>
        cgGet<RawMarketCoin[]>(
          cfg,
          '/coins/markets',
          { vs_currency: 'usd', category, order: 'market_cap_desc', per_page: 100, page: 1 },
          MARKETS_TTL_MS,
        ),
      ),
    ),
    // The global top 100: the only coins that may live in the Blue-Chip Savanna.
    cgGet<RawMarketCoin[]>(
      cfg,
      '/coins/markets',
      { vs_currency: 'usd', order: 'market_cap_desc', per_page: TOP_RANK, page: 1 },
      MARKETS_TTL_MS,
    ),
    getSolanaPlatforms(cfg),
  ]);

  const byId = new Map<string, RawMarketCoin>();
  const memeIds = new Set<string>();
  const defiIds = new Set<string>();
  categoryRows.forEach((list, i) => {
    const setId = i === 1 ? memeIds : i === 2 ? defiIds : undefined;
    for (const coin of list ?? []) {
      if (!coin?.id) continue;
      byId.set(coin.id, coin);
      setId?.add(coin.id);
    }
  });
  for (const coin of topRows ?? []) if (coin?.id && !byId.has(coin.id)) byId.set(coin.id, coin);

  const metas: TokenMeta[] = [];
  const living: EcosystemCreature[] = [];
  const dead: EcosystemCreature[] = [];

  for (const coin of byId.values()) {
    if (coin.id === 'solana' || STABLECOIN_IDS.has(coin.id)) continue;

    // The token must have an SPL mint to exist in this world at all.
    const address = platforms.addresses[coin.id];
    if (!address) continue;

    const symbol = (coin.symbol ?? '').trim();
    if (!symbol || isMoneySymbol(symbol)) continue;

    const priceUsd = finite(coin.current_price);
    const marketCapUsd = finite(coin.market_cap);
    const volume24hUsd = finite(coin.total_volume);
    const athChangePct = finite(coin.ath_change_percentage);
    const rank = typeof coin.market_cap_rank === 'number' ? coin.market_cap_rank : null;
    const category = categoryFor(coin.id, symbol, rank, memeIds, defiIds);
    const isFossil = isFossilToken({ athChangePct, priceUsd, volume24hUsd });

    metas.push({
      id: coin.id,
      address,
      symbol,
      name: coin.name ?? symbol,
      category,
      priceUsd,
      athChangePct,
      marketCapRank: rank,
      isFossil,
    });

    // Creatures are Solana-native projects (plus notable infra like Render that migrated chains), never
    // SOL wrappers: a staking token is SOL wearing a hat.
    const native = platforms.primary[coin.id] === true || INFRA_SYMBOLS.has(symbol.toLowerCase());
    if (!native || isSolWrapperSymbol(symbol)) continue;

    const creature: EcosystemCreature = {
      id: coin.id,
      symbol,
      name: coin.name ?? symbol,
      priceUsd,
      marketCapUsd,
      volume24hUsd,
      priceChange24hPct: finite(coin.price_change_percentage_24h),
      athUsd: finite(coin.ath),
      athChangePct,
      athDate: coin.ath_date ? coin.ath_date.slice(0, 10) : '',
      category,
      creatureKind: 'shrew', // assigned from the birth chapter once born dates are known
      isFossil,
    };
    (isFossil ? dead : living).push(creature);
  }

  living.sort((a, b) => b.marketCapUsd - a.marketCapUsd);
  dead.sort((a, b) => b.marketCapUsd - a.marketCapUsd);
  const knownSymbols = [...new Set([...byId.values()].map((coin) => (coin.symbol ?? '').toLowerCase()).filter(Boolean))];
  return { metas, living, dead, knownSymbols };
}

async function getMarketUniverse(cfg: CoinGeckoConfig): Promise<MarketUniverse> {
  const now = Date.now();
  if (universeMemo && now - universeMemo.at < MARKETS_TTL_MS) return universeMemo.value;
  const value = await cache.getOrFetch(
    'origins:markets:v5',
    MARKETS_TTL_MS,
    async () => await loadMarketUniverse(cfg),
    { allowStaleOnError: true },
  );
  universeMemo = { value, at: now };
  return value;
}

/** The live token universe, for the wallet's life. */
export async function getTokenLookup(cfg: CoinGeckoConfig): Promise<TokenLookup> {
  const universe = await getMarketUniverse(cfg);
  return new TokenLookup(universe.metas);
}

// --- The year's top tokens ---

const TOP_TOKENS_1Y_MIN_CAP_USD = 50_000_000;

/**
 * Not a creature for a 1-year race: a wrapped or bridged major (wBTC, cbBTC, whETH…), tokenised cash or
 * yield (treasuries, reinsurance), or anything still pegged near $1 (an unlisted stablecoin).
 */
function isNotEcosystemRacer(coin: Pick<RawMarketCoin, 'id' | 'symbol' | 'name' | 'current_price'>, change1yPct: number): boolean {
  const symbol = (coin.symbol ?? '').toLowerCase();
  const text = `${coin.id} ${coin.name ?? ''}`.toLowerCase();
  if (/btc|eth/.test(symbol) || /wrapped|bridged|wormhole|portal/.test(text)) return true;
  if (/tokeni[sz]ed|treasur|reinsurance|stable/.test(text)) return true;
  const price = finite(coin.current_price);
  return price > 0.95 && price < 1.05 && Math.abs(change1yPct) < 5;
}

/**
 * The five Solana-ecosystem tokens with the best 1-year return: at least $50M market cap, never SOL,
 * money, a SOL wrapper or a wrapped major. A row without a finite 1y change is skipped, so a response
 * without the field yields []. `platforms`, when given, also requires a Solana-native mint.
 */
export function pickTopTokens1y(rows: RawMarketCoin[] | null | undefined, platforms?: SolanaPlatformIndex): TopToken1y[] {
  const out: TopToken1y[] = [];
  for (const coin of rows ?? []) {
    const change = coin?.price_change_percentage_1y_in_currency;
    const cap = finite(coin?.market_cap);
    const symbol = (coin?.symbol ?? '').trim();
    if (!coin?.id || typeof change !== 'number' || !Number.isFinite(change)) continue;
    if (cap < TOP_TOKENS_1Y_MIN_CAP_USD || !symbol) continue;
    if (coin.id === 'solana' || STABLECOIN_IDS.has(coin.id) || isMoneySymbol(symbol) || isSolWrapperSymbol(symbol)) continue;
    if (isNotEcosystemRacer(coin, change)) continue;
    if (platforms && platforms.primary[coin.id] !== true) continue;
    const label = sanitizeTokenLabel({ symbol: symbol.toUpperCase(), name: coin.name ?? symbol });
    out.push({
      id: coin.id,
      ...label,
      ...(coin.image ? { image: coin.image } : {}),
      priceUsd: finite(coin.current_price),
      marketCapUsd: cap,
      change1yPct: Math.round(change * 10) / 10,
    });
  }
  return out.sort((a, b) => b.change1yPct - a.change1yPct).slice(0, 5);
}

/** The ecosystem list with 1-year changes. Never fails the world: an upstream blip is simply []. */
async function loadTopTokens1y(cfg: CoinGeckoConfig): Promise<TopToken1y[]> {
  try {
    const [rows, platforms] = await Promise.all([
      cgGet<RawMarketCoin[]>(
        cfg,
        '/coins/markets',
        { vs_currency: 'usd', category: 'solana-ecosystem', order: 'market_cap_desc', per_page: 100, page: 1, price_change_percentage: '1y' },
        MARKETS_TTL_MS,
      ),
      getSolanaPlatforms(cfg),
    ]);
    return pickTopTokens1y(rows, platforms);
  } catch {
    return [];
  }
}

interface RawTreasuryCompany {
  name?: string;
  symbol?: string;
  total_holdings?: number;
  total_current_value_usd?: number;
}

interface RawPublicTreasury {
  total_holdings?: number;
  total_value_usd?: number;
  market_cap_dominance?: number;
  companies?: RawTreasuryCompany[];
}

/** Public companies holding SOL on their balance sheet (CoinGecko Pro). Optional: null/undefined on failure. */
async function loadPublicTreasuries(cfg: CoinGeckoConfig): Promise<SolanaPublicTreasuries | undefined> {
  try {
    const raw = await cgGet<RawPublicTreasury>(cfg, '/companies/public_treasury/solana', {}, MARKETS_TTL_MS);
    const totalHoldingsSol = finite(raw.total_holdings);
    const totalValueUsd = finite(raw.total_value_usd);
    const companies = Array.isArray(raw.companies) ? raw.companies : [];
    const holders: SolanaTreasuryHolder[] = [];
    for (const c of companies) {
      const holdingsSol = finite(c.total_holdings);
      const valueUsd = finite(c.total_current_value_usd);
      const name = typeof c.name === 'string' ? c.name.trim() : '';
      const rawSym = typeof c.symbol === 'string' ? c.symbol.trim() : '';
      const symbol = rawSym.split('.')[0] || name.slice(0, 8);
      if (!name || !(holdingsSol > 0)) continue;
      holders.push({ name, symbol, holdingsSol: Math.round(holdingsSol), valueUsd: Math.round(valueUsd) });
    }
    if (!(totalHoldingsSol > 0) || holders.length === 0) return undefined;
    holders.sort((a, b) => b.holdingsSol - a.holdingsSol);
    return {
      totalHoldingsSol: Math.round(totalHoldingsSol),
      totalValueUsd: Math.round(totalValueUsd),
      marketCapDominancePct: Math.round(finite(raw.market_cap_dominance) * 100) / 100,
      companiesCount: holders.length,
      topHolders: holders.slice(0, 5),
    };
  } catch {
    return undefined;
  }
}

// --- Creatures: real birth dates, chapter-matched species ---

/**
 * A token's first priced day on CoinGecko. The full chart is large, so only the derived date is cached
 * (30 days); the raw body never touches the disk.
 */
async function getBornDate(cfg: CoinGeckoConfig, id: string): Promise<string | undefined> {
  try {
    const date = await cache.getOrFetch<string | null>(
      `origins:born:v1:${id}`,
      BORN_TTL_MS,
      async () => {
        const chart = await cgGetUncached<RawMarketChart>(cfg, `/coins/${encodeURIComponent(id)}/market_chart`, {
          vs_currency: 'usd',
          days: 'max',
          interval: 'daily',
        });
        let first = Infinity;
        for (const [ts, price] of chart.prices ?? []) {
          if (Number.isFinite(ts) && Number.isFinite(price) && price > 0 && ts < first) first = ts;
        }
        return Number.isFinite(first) ? isoDay(first) : null;
      },
      { allowStaleOnError: true },
    );
    return date ?? undefined;
  } catch {
    return undefined;
  }
}

/**
 * The species follows the chapter a token was born in (docs/CHARACTER.md §5): the early seas hold
 * jellyfish and trilobites, the first summit grazers, everything after the asteroid small mammals.
 */
function speciesFor(bornEraId: EraId | undefined, index: number): CreatureKind {
  switch (bornEraId) {
    case 'hadean':
    case 'first-life':
    case 'cambrian':
      return index % 2 === 0 ? 'jellyfish' : 'trilobite';
    case 'giants':
      return 'grazer';
    default:
      return 'shrew';
  }
}

async function withBirth(
  cfg: CoinGeckoConfig,
  tokens: EcosystemCreature[],
  eras: DetectedEra[],
  kind: (era: EraId | undefined, index: number) => CreatureKind,
): Promise<EcosystemCreature[]> {
  const dated = await Promise.all(
    tokens.map(async (token) => {
      const bornDate = await getBornDate(cfg, token.id);
      // Born before the first SOL price (Hadean) still means the earliest seas.
      const bornEraId = bornDate ? (eraForDate(eras, bornDate)?.id ?? 'hadean') : undefined;
      return { ...token, bornDate, bornEraId };
    }),
  );
  // Alternate the early-sea species by trading volume, so the busiest early token is a jellyfish.
  const earlyRank = new Map(
    dated
      .filter((t) => t.bornEraId === 'hadean' || t.bornEraId === 'first-life' || t.bornEraId === 'cambrian')
      .sort((a, b) => b.volume24hUsd - a.volume24hUsd)
      .map((t, i) => [t.id, i]),
  );
  return dated.map((t) => ({ ...t, creatureKind: kind(t.bornEraId, earlyRank.get(t.id) ?? 0) }));
}

// --- Pools: the survival study and onchain fossils ---

/** The launch cohort: pools created 31–45 days ago, sampled in evenly spaced hour slices. */
const COHORT = { hoursMin: 31 * 24, hoursMax: 45 * 24, slices: 8, perSlice: 5 } as const;
const CHECKPOINT_DAYS = [1, 7, 30] as const;

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** 95% margin of error of a proportion, in percentage points. */
export function marginOfErrorPct(p: number, n: number): number {
  if (n <= 0) return 0;
  return round1(1.96 * Math.sqrt((p * (1 - p)) / n) * 100);
}

async function megafilterSlice(
  cfg: CoinGeckoConfig,
  hourMin: number,
  hourMax: number,
  extra: Record<string, number> = {},
): Promise<RawPool[]> {
  try {
    const body = await cgGet<RawPoolsResponse>(
      cfg,
      '/onchain/pools/megafilter',
      {
        networks: 'solana',
        sort: 'pool_created_at_desc',
        pool_created_hour_min: hourMin,
        pool_created_hour_max: hourMax,
        page: 1,
        ...extra,
      },
      POOLS_TTL_MS,
    );
    return body.data ?? [];
  } catch {
    return [];
  }
}

interface CohortPool {
  pool: RawPool;
  createdMs: number;
  reserveUsd: number;
  volume24hUsd: number;
  /** Traded USD per day since launch (day 0 = launch day). */
  volumeByDay: Map<number, number>;
}

async function measurePool(cfg: CoinGeckoConfig, pool: RawPool): Promise<CohortPool | null> {
  const a = pool.attributes;
  const createdMs = Date.parse(a?.pool_created_at ?? '');
  if (!a?.address || !Number.isFinite(createdMs)) return null;
  let body: RawOhlcv;
  try {
    body = await cgGet<RawOhlcv>(
      cfg,
      `/onchain/networks/solana/pools/${a.address}/ohlcv/day`,
      { aggregate: 1, limit: 50, currency: 'usd' },
      POOLS_TTL_MS,
    );
  } catch {
    return null; // unmeasurable pools leave the sample rather than counting as dead
  }
  const launchDay = Math.floor(createdMs / DAY_MS);
  const volumeByDay = new Map<number, number>();
  for (const row of body.data?.attributes?.ohlcv_list ?? []) {
    const [tsSec, , , , , volume] = row;
    if (!Number.isFinite(tsSec) || !Number.isFinite(volume)) continue;
    const day = Math.floor((tsSec * 1000) / DAY_MS) - launchDay;
    if (day < 0) continue;
    volumeByDay.set(day, (volumeByDay.get(day) ?? 0) + volume);
  }
  return {
    pool,
    createdMs,
    reserveUsd: Number(a.reserve_in_usd) || 0,
    volume24hUsd: Number(a.volume_usd?.h24) || 0,
    volumeByDay,
  };
}

/**
 * A real launch rate from /new_pools: 20 pools per page in creation order, so the span between them
 * gives the current rate. An estimate (and labelled one), not a count.
 */
async function estimateNewPoolsPerDay(cfg: CoinGeckoConfig): Promise<number> {
  try {
    const body = await cgGet<RawPoolsResponse>(cfg, '/onchain/networks/solana/new_pools', { page: 1 }, 30 * 60_000);
    const times = (body.data ?? [])
      .map((pool) => Date.parse(pool.attributes?.pool_created_at ?? ''))
      .filter((ts) => Number.isFinite(ts));
    if (times.length < 2) return times.length;
    const spanMs = Math.max(...times) - Math.min(...times);
    if (spanMs < 5_000) return times.length;
    return Math.round(((times.length - 1) * DAY_MS) / spanMs / 100) * 100;
  } catch {
    return 0;
  }
}

interface PoolResults {
  study: SurvivalStudy;
  /** Cohort pools that are dead today, for the fossil bed. */
  deadPools: RawPool[];
}

/**
 * The survival study: ONE launch cohort followed through time. Pools created 31–45 days ago are
 * sampled in evenly spaced hour slices (never sorted by volume: that would sample only the winners),
 * then each pool's daily OHLCV says whether it was still trading on day 1, 7 and 30 (the Extinction Lab's
 * sustained-activity rule). "Today" adds the live check: $10k+ liquidity AND $1k+ traded in the last
 * 24 h, so locked-liquidity zombies are dead.
 */
async function loadSurvivalStudy(cfg: CoinGeckoConfig): Promise<PoolResults> {
  const width = (COHORT.hoursMax - COHORT.hoursMin) / COHORT.slices;
  const [slices, newPoolsPerDay] = await Promise.all([
    Promise.all(
      Array.from({ length: COHORT.slices }, (_, i) => {
        const lo = Math.round(COHORT.hoursMin + width * i);
        return megafilterSlice(cfg, lo, lo + 1);
      }),
    ),
    estimateNewPoolsPerDay(cfg),
  ]);
  const sampled = slices.flatMap((pools) => pools.slice(0, COHORT.perSlice));
  const measured = (await Promise.all(sampled.map((pool) => measurePool(cfg, pool)))).filter(
    (p): p is CohortPool => p !== null,
  );
  const n = measured.length;

  const aliveToday = (p: CohortPool): boolean =>
    p.reserveUsd >= LIQUIDITY_USD && p.volume24hUsd >= ACTIVE_VOLUME_USD;

  const cohortRow = (
    ageLabel: string,
    day: number | null,
    alive: (p: CohortPool) => boolean,
    volumeOf: (p: CohortPool) => number,
  ): SurvivalCohort => {
    const survivors = measured.filter(alive);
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
      marginOfErrorPct: marginOfErrorPct(rate, n),
      medianLiquidityUsd: round2(median(survivors.map((p) => p.reserveUsd))),
      medianVolume24hUsd: round2(median(measured.map(volumeOf))),
    };
  };

  const cohorts: SurvivalCohort[] = [
    ...CHECKPOINT_DAYS.map((day) =>
      cohortRow(`Day ${day}`, day, (p) => isActiveAtCheckpoint(p, day), (p) => p.volumeByDay.get(day) ?? 0),
    ),
    cohortRow('Today', null, aliveToday, (p) => p.volume24hUsd),
  ];

  const now = Date.now();
  const from = isoDay(now - COHORT.hoursMax * 3_600_000);
  const to = isoDay(now - COHORT.hoursMin * 3_600_000);
  const day7 = cohorts[1];
  const day30 = cohorts[2];
  const today = cohorts[3];
  const pct = (c: SurvivalCohort): string => `${Math.round(c.survivalRatePct)}%`;

  const headlineFinding =
    n === 0
      ? 'The survival study could not sample any pools right now.'
      : `Of ${n} GeckoTerminal-indexed Solana pools launched ${from} to ${to}, ${pct(day7)} were still trading $1k+/day on day 7 and ` +
        `${pct(day30)} on day 30; only ${pct(today)} are alive today ($10k+ liquidity and $1k+ traded in 24 h) ` +
        `(±${day30.marginOfErrorPct} pts at 95% confidence).`;

  const study: SurvivalStudy = {
    generatedAt: new Date(now).toISOString(),
    liquidityThresholdUsd: LIQUIDITY_USD,
    activeVolumeThresholdUsd: ACTIVE_VOLUME_USD,
    sampleSize: n,
    marginOfErrorPct: day30.marginOfErrorPct,
    cohortLaunchedFrom: from,
    cohortLaunchedTo: to,
    method:
      `The same ${n} pools at every checkpoint: the newest ${COHORT.perSlice} pools in ${COHORT.slices} evenly spaced launch hours ` +
      `(CoinGecko megafilter; only GeckoTerminal-indexed pools). A day is active with $${ACTIVE_VOLUME_USD.toLocaleString('en-US')}+ traded. ` +
      `Day 1: active on launch day or the next. ` +
      ([7, 30] as const)
        .map((d) => `Day ${d}: active on a day ${CHECKPOINT_RULES[d].from}–${CHECKPOINT_RULES[d].to} and on ${CHECKPOINT_RULES[d].minActiveDays}+ days since launch. `)
        .join('') +
      `Alive today needs $${LIQUIDITY_USD.toLocaleString('en-US')}+ liquidity and $${ACTIVE_VOLUME_USD.toLocaleString('en-US')}+ volume in the last 24 h.`,
    cohorts,
    headlineFinding,
    newPoolsLast24h: newPoolsPerDay,
    newPoolsRateLabel:
      newPoolsPerDay > 0
        ? `~${newPoolsPerDay.toLocaleString('en-US')} pools/day (est. from latest launches)`
        : 'Launch rate unavailable right now',
  };

  return { study, deadPools: measured.filter((p) => !aliveToday(p) && p.reserveUsd < FOSSIL.minLiquidityUsd).map((p) => p.pool) };
}

/** Older dead pools for the fossil bed: launched 60–180 days ago, liquidity now under $1k. */
const FOSSIL_POOL_AGES_DAYS = [60, 90, 120, 180] as const;
const FOSSILS_PER_AGE = 5;

function poolFossil(pool: RawPool, eras: DetectedEra[]): EcosystemCreature | null {
  const a = pool.attributes;
  if (!a?.address || !a.pool_created_at) return null;
  const reserve = Number(a.reserve_in_usd) || 0;
  const price = Number(a.base_token_price_usd) || 0;
  const volume = Number(a.volume_usd?.h24) || 0;
  if (!isFossilToken({ liquidityUsd: reserve, priceUsd: price })) return null;
  const symbol = (a.name ?? '').split(' / ')[0]?.trim() || 'Unknown';
  const bornDate = a.pool_created_at.slice(0, 10);
  const mint = pool.relationships?.base_token?.data?.id?.replace(/^solana_/, '');
  return {
    id: `pool:${a.address}`,
    symbol,
    name: mint ? `${symbol} (${mint.slice(0, 4)}…${mint.slice(-4)})` : symbol,
    priceUsd: price,
    marketCapUsd: Number(a.market_cap_usd) || Number(a.fdv_usd) || 0,
    volume24hUsd: volume,
    priceChange24hPct: Number(a.price_change_percentage?.h24) || 0,
    athUsd: 0,
    athChangePct: 0,
    athDate: '',
    category: 'other',
    creatureKind: 'trilobite',
    isFossil: true,
    bornDate,
    bornEraId: eraForDate(eras, bornDate)?.id,
    liquidityUsd: round2(reserve),
  };
}

/**
 * One fossil per dead token (a token can die in several pools), and never a copycat of a real coin's
 * ticker or of money: a dead "PUMP" or "USDC" clone would read as PUMP or USDC being dead.
 */
async function loadPoolFossils(
  cfg: CoinGeckoConfig,
  cohortDead: RawPool[],
  eras: DetectedEra[],
  knownSymbols: Set<string>,
): Promise<EcosystemCreature[]> {
  const older = await Promise.all(
    FOSSIL_POOL_AGES_DAYS.map((days) =>
      megafilterSlice(cfg, days * 24, days * 24 + 24, { reserve_in_usd_max: FOSSIL.minLiquidityUsd - 1 }),
    ),
  );
  const pools = [...cohortDead, ...older.flatMap((list) => list.slice(0, FOSSILS_PER_AGE))];
  const seen = new Set<string>();
  const fossils: EcosystemCreature[] = [];
  for (const pool of pools) {
    const fossil = poolFossil(pool, eras);
    if (!fossil) continue;
    const symbolKey = `symbol:${fossil.symbol.toLowerCase()}`;
    const mintKey = `mint:${pool.relationships?.base_token?.data?.id ?? fossil.id}`;
    const ticker = fossil.symbol.toLowerCase();
    const impostor = knownSymbols.has(ticker) || isMoneySymbol(ticker) || isSolWrapperSymbol(ticker) || ticker === 'solana';
    if (impostor || seen.has(symbolKey) || seen.has(mintKey)) continue;
    seen.add(symbolKey);
    seen.add(mintKey);
    fossils.push(fossil);
  }
  return fossils;
}

// --- Assembly ---

async function assembleWorld(cfg: CoinGeckoConfig): Promise<WorldData> {
  const [priced, markets, pools, live, official, defi, topTokens1y, publicTreasuries] = await Promise.all([
    getSolDaily(cfg),
    getMarketUniverse(cfg),
    loadSurvivalStudy(cfg),
    getSolLivePrice(cfg),
    getOfficialExtremes(cfg),
    getSolanaDefiHistory(), // null on failure: the ground then carries price, cap and spot volume only
    loadTopTokens1y(cfg),
    loadPublicTreasuries(cfg),
  ]);
  const daily = withDefiHistory(priced, defi);

  const closes = seriesExtremes(daily);
  const extremes = { ath: official?.ath, atl: official?.atl };

  // Chapters first (they only read price), then birth dates file each creature under its chapter.
  const chapters = detectEras(daily, undefined, undefined, extremes);
  const knownSymbols = new Set(markets.knownSymbols);
  const [creatures, marketFossils, poolFossils] = await Promise.all([
    withBirth(cfg, markets.living.slice(0, CREATURE_COUNT), chapters, speciesFor),
    withBirth(cfg, markets.dead.slice(0, 10), chapters, () => 'trilobite'),
    loadPoolFossils(cfg, pools.deadPools, chapters, knownSymbols),
  ]);
  const fossils = [...marketFossils, ...poolFossils].sort((a, b) =>
    (a.bornDate ?? '') < (b.bornDate ?? '') ? -1 : (a.bornDate ?? '') > (b.bornDate ?? '') ? 1 : 0,
  );

  // Re-run with every token so each chapter's "share of its tokens still alive" counts the dead too.
  const eras = detectEras(daily, undefined, [...creatures, ...fossils], extremes);

  return {
    generatedAt: new Date().toISOString(),
    source: 'CoinGecko',
    genesisDate: GENESIS_DATE,
    firstMarketDate: daily[0].date,
    latestDate: daily[daily.length - 1].date,
    livePrice: { usd: live.usd, change24hPct: live.change24hPct },
    daily,
    eras,
    creatures,
    fossils,
    survivalStudy: pools.study,
    keyMoments: collectKeyMoments(eras),
    weather: computeRuleOverlays(daily).weather,
    ath: labelExtreme(official?.ath, closes.ath),
    atl: labelExtreme(official?.atl, closes.atl),
    topTokens1y,
    ...(publicTreasuries ? { publicTreasuries } : {}),
  };
}

/** Overlay the 30-second live price on the 30-minute world: the Today edge is always current. */
function applyLivePrice(world: WorldData, live: SolLivePrice): WorldData {
  if (!(live.usd > 0)) return world;
  const daily = world.daily.slice();
  const last = daily[daily.length - 1];
  const today = isoDay(Date.now());

  // The daily candle for today is still open: close it at the live price instead of a snapshot.
  if (last && last.date === today) daily[daily.length - 1] = { ...last, price: live.usd };

  const liveToday = (m: KeyMoment): KeyMoment =>
    m.kind === 'today' && m.date === today ? { ...m, price: live.usd, detail: `${fmtUsd(live.usd)} (live)` } : m;

  let { ath, atl } = world;
  if (live.usd > ath.price) ath = { price: live.usd, date: today, basis: 'intraday', dailyClose: ath.dailyClose };
  if (live.usd < atl.price) atl = { price: live.usd, date: today, basis: 'intraday', dailyClose: atl.dailyClose };

  return {
    ...world,
    latestDate: daily[daily.length - 1].date,
    livePrice: { usd: live.usd, change24hPct: live.change24hPct },
    daily,
    eras: world.eras.map((era) => ({ ...era, keyMoments: era.keyMoments.map(liveToday) })),
    keyMoments: world.keyMoments.map(liveToday),
    ath,
    atl,
  };
}

/**
 * The whole world. The assembled world (history, chapters, creatures, survival study) is cached for 30
 * minutes; the live price is fetched fresh (30 s TTL) so the corner label and Today edge stay live.
 */
export async function getWorldData(cfg: CoinGeckoConfig): Promise<WorldData> {
  const world = await cache.getOrFetch(WORLD_KEY, WORLD_TTL_MS, async () => await assembleWorld(cfg), {
    allowStaleOnError: true,
  });

  try {
    return applyLivePrice(world, await getSolLivePrice(cfg));
  } catch {
    // An upstream blip must not take down a perfectly good cached world; its own snapshot is real.
    return world;
  }
}
