import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { SolanaRwaCatalogItem } from '../../shared/types.ts';
import {
  fetchSolanaRwaRegistry,
  formatRwaCatalogCsv,
  querySolanaRwaCatalog,
  mapRegistryBucket,
  mergeRegistryWithCoinGeckoCatalog,
  parseSolanaRwaRegistry,
} from '../src/tokensXyz.ts';
import type { TokensXyzRegistryItem } from '../src/tokensXyz.ts';

function registryItem(mint: string, overrides: Partial<TokensXyzRegistryItem> = {}): TokensXyzRegistryItem {
  return {
    mint,
    symbol: mint,
    name: null,
    logoURI: null,
    hasTokenPage: false,
    assetId: null,
    group: 'RWA',
    category: null,
    assetClass: null,
    alliumClass: null,
    alliumValueUsd: null,
    rwaClass: null,
    rwaValueUsd: null,
    marketCapUsd: null,
    rank: 1,
    ...overrides,
  };
}

function coin(mint: string, overrides: Partial<SolanaRwaCatalogItem> = {}): SolanaRwaCatalogItem {
  return {
    mint,
    id: `coingecko-${mint}`,
    symbol: mint,
    name: mint,
    bucket: 'stocks',
    priceUsd: 23.4,
    marketCapUsd: 50,
    marketCapScope: 'global',
    volume24hUsd: 97,
    change24hPct: -2.5,
    geckoTerminalUrl: `https://www.geckoterminal.com/solana/tokens/${mint}`,
    ...overrides,
  };
}

test('mapRegistryBucket uses the registry category and asset class', () => {
  assert.equal(mapRegistryBucket('Fixed Income', 'US Treasuries'), 'treasuries');
  assert.equal(mapRegistryBucket(null, 'Bonds'), 'treasuries');
  assert.equal(mapRegistryBucket(null, 'Money Market Funds'), 'treasuries');
  assert.equal(mapRegistryBucket('Fixed Income', 'Non US Gov Debt'), 'treasuries');
  assert.equal(mapRegistryBucket('Fixed Income', 'Asset Backed Securities'), 'credit-funds');
  assert.equal(mapRegistryBucket('Fixed Income', 'Private Credit'), 'credit-funds');
  assert.equal(mapRegistryBucket('Private Funds', 'PE/VC'), 'credit-funds');
  assert.equal(mapRegistryBucket('Real Estate', 'Real Estate'), 'credit-funds');
  assert.equal(mapRegistryBucket('Tokenized Active Strategies', null), 'credit-funds');
  assert.equal(mapRegistryBucket('Equities', null), 'stocks');
  assert.equal(mapRegistryBucket(null, 'Stocks'), 'stocks');
  assert.equal(mapRegistryBucket('Commodities', null), 'gold');
  assert.equal(mapRegistryBucket(null, 'Metals'), 'gold');
});

test('parseSolanaRwaRegistry reduces the API envelope and normalizes invalid fields', () => {
  const row = registryItem('sample', { category: 'Equities', rwaValueUsd: 34 });
  assert.deepEqual(parseSolanaRwaRegistry({
    generatedAt: '2026-12-02T12:00:00.000Z',
    total: 3,
    items: [null, { ...row, mint: '  ' }, { ...row, mint: ' sample ', marketCapUsd: '120', extra: true }],
  }), { generatedAt: '2026-12-02T12:00:00.000Z', items: [row] });
  assert.throws(() => parseSolanaRwaRegistry({ error: 'unavailable' }), /invalid registry/);
  assert.throws(() => parseSolanaRwaRegistry({ items: [{}] }), /no readable registry rows/);
});

test('merge joins by mint and catalog queries and CSV export use every merged row', () => {
  const registry = [
    registryItem('joined', { rwaValueUsd: 1000 }),
    registryItem(' joined ', { category: 'Equities', rwaValueUsd: 2000, alliumValueUsd: 8000 }),
    registryItem('joined', { group: 'Stablecoins', rwaValueUsd: 9000 }),
    registryItem(' ', { rwaValueUsd: 9000 }),
    registryItem('allium', { category: 'Commodities', rwaValueUsd: 0, alliumValueUsd: 800 }),
    registryItem('cg-cap', { rwaValueUsd: Infinity, alliumValueUsd: -1, marketCapUsd: 7000 }),
    registryItem('registry-cap', { category: 'Equities', marketCapUsd: 3000 }),
    ...Array.from({ length: 100 }, (_, i) => registryItem(`bond-${i}`, {
      category: 'Fixed Income', assetClass: 'Bonds', rwaValueUsd: 2,
    })),
  ];
  const cgOnly = coin('cg-only', { bucket: 'gold', marketCapUsd: 800, marketCapScope: 'solana', volume24hUsd: 390 });
  const result = mergeRegistryWithCoinGeckoCatalog(registry, {
    totalCount: 4,
    countsByBucket: { stocks: 3, treasuries: 0, gold: 1, creditFunds: 0 },
    note: 'CoinGecko',
    items: [
      coin('joined', { name: 'Live listing', solanaPoolLiquidityUsd: 13 }),
      coin('cg-cap', { marketCapUsd: 22, marketCapScope: 'solana' }),
      cgOnly,
      coin('cg-only'),
    ],
  });

  assert.equal(result.totalCount, 105);
  assert.deepEqual(result.countsByBucket, { stocks: 2, treasuries: 100, gold: 2, creditFunds: 1 });
  assert.equal(result.solanaMarketCapTotalUsd, 3822);
  assert.equal(result.solanaScopedCount, 104);
  assert.equal(result.items.length, 105);
  assert.deepEqual(result.items.slice(0, 5).map((item) => item.mint), ['registry-cap', 'joined', 'cg-only', 'allium', 'cg-cap']);
  assert.equal(new Set(result.items.map((item) => item.mint)).size, result.items.length);
  const [unmatched, joined, cgRetained, allium, cgCap] = result.items;
  assert.deepEqual([unmatched.marketCapUsd, unmatched.marketCapScope], [3000, 'global']);
  assert.deepEqual([joined.marketCapUsd, joined.marketCapScope, joined.globalMarketCapUsd], [2000, 'solana', 50]);
  assert.equal(joined.id, 'coingecko-joined');
  assert.equal(joined.name, 'Live listing');
  assert.equal(joined.priceUsd, 23.4);
  assert.equal(joined.volume24hUsd, 97);
  assert.equal(joined.change24hPct, -2.5);
  assert.equal(joined.solanaPoolLiquidityUsd, 13);
  assert.equal(joined.geckoTerminalUrl, 'https://www.geckoterminal.com/solana/tokens/joined');
  assert.deepEqual(cgRetained, cgOnly);
  assert.deepEqual([allium.marketCapUsd, allium.marketCapScope], [800, 'solana']);
  assert.deepEqual([cgCap.marketCapUsd, cgCap.marketCapScope], [22, 'solana']);
  const last = querySolanaRwaCatalog({ q: 'bond', bucket: 'treasuries', sort: 'symbol', dir: 'asc', limit: 25, offset: 75 }, result);
  assert.equal(last.totalCatalogCount, 105);
  assert.equal(last.filteredCount, 100);
  assert.equal(last.items.length, 25);
  assert.equal(last.items.at(-1)?.mint, 'bond-99');
  const all = querySolanaRwaCatalog({ limit: Infinity }, result);
  const csv = formatRwaCatalogCsv(all.items).split('\r\n').slice(1);
  assert.equal(all.totalCatalogCount, result.totalCount);
  assert.equal(csv.length, result.totalCount);
  assert.ok(csv.some((row) => row.includes(',cg-only,')));
});

test('fetchSolanaRwaRegistry returns null without network access for a missing or blank API key', async (t) => {
  const original = process.env.TOKENS_XYZ_API_KEY;
  const fetchMock = t.mock.method(globalThis, 'fetch', async () => {
    throw new Error('Unexpected network request');
  });
  try {
    delete process.env.TOKENS_XYZ_API_KEY;
    assert.equal(await fetchSolanaRwaRegistry(), null);
    process.env.TOKENS_XYZ_API_KEY = ' ';
    assert.equal(await fetchSolanaRwaRegistry(), null);
    assert.equal(fetchMock.mock.callCount(), 0);
  } finally {
    if (original === undefined) delete process.env.TOKENS_XYZ_API_KEY;
    else process.env.TOKENS_XYZ_API_KEY = original;
  }
});

test('mergeRegistryWithCoinGeckoCatalog computes equitiesSummary from Tokens.xyz excluding bond/treasury ETFs', () => {
  const row = (over: Partial<TokensXyzRegistryItem> & { mint: string; symbol: string }): TokensXyzRegistryItem => ({
    name: over.symbol,
    logoURI: null,
    hasTokenPage: true,
    assetId: null,
    group: 'RWA',
    category: 'Equities',
    assetClass: 'Stocks',
    alliumClass: null,
    alliumValueUsd: null,
    rwaClass: null,
    rwaValueUsd: null,
    marketCapUsd: null,
    rank: 1,
    ...over,
  });
  const merged = mergeRegistryWithCoinGeckoCatalog(
    [
      row({ mint: 'nvda', symbol: 'NVDAX', name: 'NVIDIA', rwaValueUsd: 62_000_000 }),
      row({ mint: 'tsla', symbol: 'TSLAX', name: 'Tesla xStock', rwaValueUsd: 55_000_000 }),
      row({ mint: 'spy', symbol: 'SPYX', name: 'S&P 500', assetClass: 'ETF / Indices', rwaValueUsd: 48_000_000 }),
      row({ mint: 'shvon', symbol: 'SHVON', name: 'iShares 0-1 Year Treasury Bond ETF', assetClass: 'ETF / Indices', rwaValueUsd: 412_000_000 }),
      row({ mint: 'prespcx', symbol: 'PRESPCX', name: 'preSPCX', rwaValueUsd: 429_000_000 }),
    ],
    {
      totalCount: 3,
      countsByBucket: { stocks: 3, treasuries: 0, gold: 0, creditFunds: 0 },
      note: 'cg',
      items: [
        { id: 'nvda', symbol: 'NVDAX', name: 'NVIDIA', bucket: 'stocks', mint: 'nvda', priceUsd: 100, marketCapUsd: 62_000_000, volume24hUsd: 19_000_000, change24hPct: 1, geckoTerminalUrl: '' },
        { id: 'tsla', symbol: 'TSLAX', name: 'Tesla xStock', bucket: 'stocks', mint: 'tsla', priceUsd: 200, marketCapUsd: 55_000_000, volume24hUsd: 10_000_000, change24hPct: 2, geckoTerminalUrl: '' },
        { id: 'spy', symbol: 'SPYX', name: 'S&P 500', bucket: 'stocks', mint: 'spy', priceUsd: 500, marketCapUsd: 48_000_000, volume24hUsd: 5_000_000, change24hPct: 0.5, geckoTerminalUrl: '' },
      ],
    },
  );
  assert.ok(merged.equitiesSummary);
  assert.equal(merged.equitiesSummary.totalCount, 4);
  assert.equal(merged.equitiesSummary.stocksCount, 3);
  assert.equal(merged.equitiesSummary.etfCount, 1);
  assert.equal(merged.equitiesSummary.solanaValueUsd, 594_000_000);
  assert.deepEqual(
    merged.equitiesSummary.topEquities.map((e) => e.symbol),
    ['NVDAX', 'TSLAX', 'SPYX'],
  );
});
