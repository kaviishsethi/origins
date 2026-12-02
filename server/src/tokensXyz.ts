import { fileURLToPath } from 'node:url';
import type { SolanaRwaBucket, SolanaRwaCatalogItem, SolanaRwaCatalogSummary } from '../../shared/types.ts';
import { DiskCache } from './cache.ts';

const REGISTRY_URL = 'https://api.tokens.xyz/v2/registry?group=RWA&limit=5000';
const REGISTRY_KEY = 'origins:tokens-xyz:rwa-registry:v1';
const REGISTRY_TTL_MS = 6 * 60 * 60_000;
const CATALOG_LIMIT = 100;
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

export async function fetchSolanaRwaRegistry(): Promise<Registry | null> {
  const apiKey = process.env.TOKENS_XYZ_API_KEY?.trim();
  if (!apiKey) return null;

  registryCache ??= new DiskCache({ dir: CACHE_DIR, maxEntries: 1 });
  return registryCache.getOrFetch(REGISTRY_KEY, REGISTRY_TTL_MS, async () => {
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

  return {
    totalCount: all.length,
    countsByBucket,
    solanaMarketCapTotalUsd,
    solanaScopedCount,
    items: all.sort((a, b) => b.marketCapUsd - a.marketCapUsd || b.volume24hUsd - a.volume24hUsd).slice(0, CATALOG_LIMIT),
    note: REGISTRY_CATALOG_NOTE,
  };
}
