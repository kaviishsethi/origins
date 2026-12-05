import { fileURLToPath } from 'node:url';
import type { SolanaEquitiesSummary, SolanaEquityLeader, SolanaRwaBucket, SolanaRwaCatalogItem, SolanaRwaCatalogSummary } from '../../shared/types.ts';
import { DiskCache } from './cache.ts';

const REGISTRY_URL = 'https://api.tokens.xyz/v2/registry?group=RWA&limit=5000';
const REGISTRY_KEY = 'origins:tokens-xyz:rwa-registry:v1';
const REGISTRY_TTL_MS = 6 * 60 * 60_000;
const CACHE_DIR = fileURLToPath(new URL('../data/tokens-xyz-cache', import.meta.url));
export const REGISTRY_CATALOG_NOTE =
  'Solana Foundation Asset Registry (Tokens.xyz · RWA.xyz · Allium) enriched with live CoinGecko market data.';

export interface TokensXyzRegistryItem {
  mint: string;
  symbol: string;
  name: string | null;
  logoURI: string | null;
  hasTokenPage: boolean;
  assetId: string | null;
  group: string | null;
  category: string | null;
  assetClass: string | null;
  alliumClass: string | null;
  alliumValueUsd: number | null;
  rwaClass: string | null;
  rwaValueUsd: number | null;
  marketCapUsd: number | null;
  rank: number;
}

interface Registry {
  generatedAt: string | null;
  items: TokensXyzRegistryItem[];
}

const asRecord = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const asString = (value: unknown): string | null =>
  typeof value === 'string' ? value.trim() || null : null;
const asNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;
const positiveUsd = (value: number | null | undefined): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;

export function parseSolanaRwaRegistry(body: unknown): Registry {
  const registry = asRecord(body);
  if (!registry || !Array.isArray(registry.items)) throw new Error('Tokens.xyz returned an invalid registry');

  const items: TokensXyzRegistryItem[] = [];
  for (const value of registry.items) {
    const row = asRecord(value);
    if (!row) continue;
    const mint = asString(row.mint);
    if (!mint) continue;
    items.push({
      mint,
      symbol: asString(row.symbol) ?? '',
      name: asString(row.name),
      logoURI: asString(row.logoURI),
      hasTokenPage: row.hasTokenPage === true,
      assetId: asString(row.assetId),
      group: asString(row.group),
      category: asString(row.category),
      assetClass: asString(row.assetClass),
      alliumClass: asString(row.alliumClass),
      alliumValueUsd: asNumber(row.alliumValueUsd),
      rwaClass: asString(row.rwaClass),
      rwaValueUsd: asNumber(row.rwaValueUsd),
      marketCapUsd: asNumber(row.marketCapUsd),
      rank: asNumber(row.rank) ?? 0,
    });
  }
  if (registry.items.length > 0 && items.length === 0) throw new Error('Tokens.xyz returned no readable registry rows');
  return { generatedAt: asString(registry.generatedAt), items };
}

let registryCache: DiskCache | undefined;
const cache = () => (registryCache ??= new DiskCache({ dir: CACHE_DIR, maxEntries: 2 }));

export async function fetchSolanaRwaRegistry(): Promise<Registry | null> {
  const apiKey = process.env.TOKENS_XYZ_API_KEY?.trim();
  if (!apiKey) return null;

  return cache().getOrFetch(REGISTRY_KEY, REGISTRY_TTL_MS, async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    try {
      const response = await fetch(REGISTRY_URL, {
        headers: { 'x-api-key': apiKey, accept: 'application/json' },
        signal: controller.signal,
        redirect: 'error',
      });
      if (!response.ok) throw new Error(`Tokens.xyz registry returned HTTP ${response.status}`);
      return parseSolanaRwaRegistry(await response.json());
    } finally {
      clearTimeout(timeout);
    }
  }, { allowStaleOnError: true });
}

export function mapRegistryBucket(category: string | null, assetClass: string | null): SolanaRwaBucket {
  const kind = category?.trim().toLowerCase();
  const asset = assetClass?.trim().toLowerCase() ?? '';
  if (/treasur|bond|money market/.test(asset)) return 'treasuries';
  if (kind === 'fixed income' && asset !== 'asset backed securities' && asset !== 'private credit') return 'treasuries';
  if (kind === 'commodities' || /gold|metal|commodit/.test(asset)) return 'gold';
  if (kind === 'equities' || /stock|equit|etf/.test(asset)) return 'stocks';
  return 'credit-funds';
}

function solanaValue(item: TokensXyzRegistryItem): number | null {
  return positiveUsd(item.rwaValueUsd) ?? positiveUsd(item.alliumValueUsd);
}

function mergeItem(item: TokensXyzRegistryItem, mint: string, cg?: SolanaRwaCatalogItem): SolanaRwaCatalogItem {
  const verifiedCap = solanaValue(item);
  const cgCap = positiveUsd(cg?.marketCapUsd);
  const registryCap = positiveUsd(item.marketCapUsd);
  const marketCapUsd = verifiedCap ?? cgCap ?? registryCap ?? 0;
  const globalMarketCapUsd = cg?.globalMarketCapUsd ?? (cg?.marketCapScope === 'global' ? cgCap : null) ?? registryCap;
  let marketCapScope: SolanaRwaCatalogItem['marketCapScope'] = 'solana';
  if (verifiedCap === null) {
    if (cgCap !== null) marketCapScope = cg?.marketCapScope;
    else if (registryCap !== null) marketCapScope = 'global';
  }
  return {
    ...cg,
    id: cg?.id ?? mint,
    symbol: asString(item.symbol) ?? cg?.symbol ?? mint,
    name: asString(item.name) ?? cg?.name ?? asString(item.symbol) ?? mint,
    bucket: mapRegistryBucket(item.category, item.assetClass),
    mint,
    priceUsd: cg?.priceUsd ?? 0,
    marketCapUsd,
    volume24hUsd: cg?.volume24hUsd ?? 0,
    change24hPct: cg?.change24hPct ?? null,
    geckoTerminalUrl: `https://www.geckoterminal.com/solana/tokens/${mint}`,
    marketCapScope,
    ...(marketCapScope === 'solana' && globalMarketCapUsd !== null ? { globalMarketCapUsd } : {}),
  };
}

export function mergeRegistryWithCoinGeckoCatalog(
  registryItems: TokensXyzRegistryItem[],
  cgCatalog: SolanaRwaCatalogSummary,
): SolanaRwaCatalogSummary {
  const registryByMint = new Map<string, TokensXyzRegistryItem>();
  for (const item of registryItems) {
    const mint = asString(item.mint);
    if (!mint || item.group !== 'RWA') continue;
    const current = registryByMint.get(mint);
    if (!current || (solanaValue(item) ?? 0) > (solanaValue(current) ?? 0)) registryByMint.set(mint, item);
  }

  const byMint = new Map<string, SolanaRwaCatalogItem>();
  for (const item of cgCatalog.items) {
    if (item.mint && !byMint.has(item.mint)) byMint.set(item.mint, item);
  }
  for (const [mint, item] of registryByMint) {
    byMint.set(mint, mergeItem(item, mint, byMint.get(mint)));
  }

  const countsByBucket = { stocks: 0, treasuries: 0, gold: 0, creditFunds: 0 };
  let solanaMarketCapTotalUsd = 0;
  let solanaScopedCount = 0;
  const all = [...byMint.values()];
  for (const item of all) {
    countsByBucket[item.bucket === 'credit-funds' ? 'creditFunds' : item.bucket]++;
    if (item.marketCapScope === 'solana' && positiveUsd(item.marketCapUsd) !== null) {
      solanaMarketCapTotalUsd += item.marketCapUsd;
      solanaScopedCount++;
    }
  }

  const isBondOrTreasuryEtf = (name: string | null): boolean => Boolean(name && /\b(treasury|bond)\b/i.test(name));
  let stocksCount = 0;
  let etfCount = 0;
  let equitiesValueUsd = 0;
  const equityCandidates: SolanaEquityLeader[] = [];
  for (const [mint, item] of registryByMint) {
    if (item.category?.trim().toLowerCase() !== 'equities' || isBondOrTreasuryEtf(item.name)) continue;
    const isStock = item.assetClass?.trim().toLowerCase() === 'stocks';
    if (isStock) stocksCount++;
    else etfCount++;
    const val = solanaValue(item) ?? 0;
    if (val > 0) {
      equitiesValueUsd += val;
      const merged = byMint.get(mint);
      equityCandidates.push({
        symbol: asString(item.symbol) ?? merged?.symbol ?? mint,
        name: asString(item.name) ?? merged?.name ?? asString(item.symbol) ?? mint,
        solanaValueUsd: Math.round(val),
        volume24hUsd: Math.round(merged?.volume24hUsd ?? 0),
      });
    }
  }
  const activeEquities = equityCandidates.filter((e) => e.volume24hUsd > 0);
  const topEquities = (activeEquities.length >= 3 ? activeEquities : equityCandidates)
    .sort((a, b) => b.solanaValueUsd - a.solanaValueUsd || b.volume24hUsd - a.volume24hUsd)
    .slice(0, 5);
  const equitiesTotal = stocksCount + etfCount;
  const equitiesSummary: SolanaEquitiesSummary | undefined =
    equitiesTotal > 0
      ? {
          totalCount: equitiesTotal,
          stocksCount,
          etfCount,
          solanaValueUsd: Math.round(equitiesValueUsd),
          topEquities,
        }
      : undefined;

  return {
    totalCount: all.length,
    countsByBucket,
    solanaMarketCapTotalUsd,
    solanaScopedCount,
    ...(equitiesSummary ? { equitiesSummary } : {}),
    items: all.sort((a, b) => b.marketCapUsd - a.marketCapUsd || b.volume24hUsd - a.volume24hUsd),
    note: REGISTRY_CATALOG_NOTE,
  };
}

export interface RwaCatalogQuery {
  q?: string;
  bucket?: string;
  sort?: string;
  dir?: string;
  limit?: number;
  offset?: number;
}

export function querySolanaRwaCatalog(
  opts: RwaCatalogQuery,
  catalog: SolanaRwaCatalogSummary | undefined,
) {
  const needle = opts.q?.trim().toLowerCase();
  const rows = (catalog?.items ?? []).filter((r) =>
    (!opts.bucket || opts.bucket === 'all' || r.bucket === opts.bucket) &&
    (!needle || [r.symbol, r.name, r.id, r.mint].some((v) => v.toLowerCase().includes(needle))),
  );
  const field = (r: SolanaRwaCatalogItem) => {
    if (opts.sort === 'symbol') return r.symbol;
    if (opts.sort === 'bucket') return r.bucket;
    return r.marketCapScope === 'solana' && r.marketCapUsd > 0 ? r.marketCapUsd : null;
  };
  const dir = opts.dir === 'asc' ? 1 : -1;
  rows.sort((a, b) => {
    const x = field(a);
    const y = field(b);
    if (x === null) return y === null ? (a.symbol.localeCompare(b.symbol) || a.mint.localeCompare(b.mint)) : 1;
    if (y === null) return -1;
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y))) * dir
      || a.symbol.localeCompare(b.symbol) || a.mint.localeCompare(b.mint);
  });
  const offset = Math.max(0, opts.offset ?? 0);
  const limit = Math.max(1, opts.limit ?? 25);
  return {
    totalCatalogCount: catalog?.totalCount ?? 0,
    solanaScopedCount: catalog?.solanaScopedCount ?? 0,
    solanaMarketCapTotalUsd: catalog?.solanaMarketCapTotalUsd ?? 0,
    filteredCount: rows.length,
    items: rows.slice(offset, offset + limit),
    offset,
    limit,
  };
}

export function formatRwaCatalogCsv(rows: SolanaRwaCatalogItem[]): string {
  const csvCell = (value: string | number | null | undefined) => {
    const text = String(value ?? '');
    const safe = typeof value === 'string' && /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
    return /[",\r\n]/.test(safe) ? '"' + safe.replace(/"/g, '""') + '"' : safe;
  };
  return [
    ['symbol', 'name', 'bucket', 'solana_value_usd', 'volume_24h_usd', 'price_usd', 'mint', 'geckoterminal_url'],
    ...rows.map((r) => [r.symbol, r.name, r.bucket, r.marketCapScope === 'solana' ? r.marketCapUsd || null : null, r.volume24hUsd || null, r.priceUsd || null, r.mint, r.geckoTerminalUrl]),
  ].map((row) => row.map(csvCell).join(',')).join('\r\n');
}
