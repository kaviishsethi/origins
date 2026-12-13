// Exercise the public wallet response with synthetic provider pages. Keep disk I/O out of the fixtures.
import assert from 'node:assert/strict';
import { test, type TestContext } from 'node:test';
import { DiskCache } from '../src/cache.ts';
import { formatWalletCsv, getWalletLife } from '../src/wallet.ts';
import type { WorldData } from '../../shared/types.ts';

const address = '11111111111111111111111111111112';
const today = new Date().toISOString().slice(0, 10);
const world = {
  eras: [{ id: 'giants', earthEra: 'Giants', startDate: '2020-01-01', endDate: today }],
  daily: [{ date: today, price: 150 }], keyMoments: [], survivalStudy: { cohorts: [] },
} as unknown as WorldData;

function read(t: TestContext, answer: (url: URL, body?: string) => unknown, helius = false) {
  const old = process.env.HELIUS_API_KEY;
  if (helius) process.env.HELIUS_API_KEY = 'test';
  else delete process.env.HELIUS_API_KEY;
  t.after(() => {
    if (old === undefined) delete process.env.HELIUS_API_KEY;
    else process.env.HELIUS_API_KEY = old;
  });
  t.mock.method(DiskCache.prototype, 'get', () => null);
  t.mock.method(DiskCache.prototype, 'set', () => {});
  t.mock.method(globalThis, 'fetch', async (input: string, options?: RequestInit) => {
    const url = new URL(input);
    const reply = answer(url, options?.body as string);
    if (reply instanceof Response) return reply;
    if (reply !== undefined) return Response.json(reply);
    if (url.pathname.includes('/coins/')) return Response.json([]);
    if (url.pathname.endsWith('/balance-at')) return Response.json({ balance: '0', asOf: null });
    if (url.pathname.endsWith('/funded-by')) return new Response(null, { status: 404 });
    if (url.hostname === 'api.helius.xyz' && url.pathname.endsWith('/balances')) {
      return Response.json({ balances: [], pagination: { hasMore: false } });
    }
    if (url.hostname === 'mainnet.helius-rpc.com') return Response.json({ result: { data: [] } });
    if (url.hostname === 'api.helius.xyz') return Response.json([]);
    if (url.pathname.endsWith('/balances')) return Response.json({ data: { attributes: { total_holdings: 0, balances: [] } } });
    if (url.pathname.endsWith('/pnl')) return Response.json({ data: { attributes: { total_tokens: 0, token_stats: [] } } });
    return Response.json({ data: [], meta: { next_cursor: null } });
  });
  return getWalletLife({ plan: 'pro', apiKey: 'test' }, address, world);
}

const transfer = { id: 'one', attributes: { block_timestamp: today + 'T00:00:00Z', direction: 'in', amount: '1', symbol: 'SOL' } };

test('reads later CoinGecko balance and P&L pages, counting each mint and the portfolio total once', async (t) => {
  const life = await read(t, ({ pathname, searchParams }) => {
    const first = searchParams.get('page') !== '2';
    if (pathname.endsWith('/transfers')) return { data: [transfer] };
    if (pathname.endsWith('/balances')) {
      const rows = Array.from({ length: 100 }, (_, i) => ({ address: 'm' + i, symbol: 'm' + i, value_usd: '2' }));
      return { data: { attributes: { total_holdings: 101, total_value_usd: '205', balances: first ? rows : [rows[99], { address: 'last', symbol: 'LAST', value_usd: '5' }] } } };
    }
    if (pathname.endsWith('/pnl')) {
      const rows = Array.from({ length: 300 }, (_, i) => ({ address: 'm' + i, symbol: 'm' + i }));
      return { data: { attributes: { total_tokens: 301, token_stats: first ? rows : [{ address: 'last', symbol: 'LAST', average_buy_price_usd: '1', average_sell_price_usd: '4', total_buy_token_amount: '100', total_sell_token_amount: '100' }] } } };
    }
  });
  assert.equal(life.aliveToday.holdings.length, 101);
  assert.equal(life.aliveToday.totalValueUsd, 205);
  assert.equal(life.yearInReview?.matchedBestTrade?.matchedPnlUsd, 300);
  assert.equal(life.aliveToday.holdings[0].isFossil, false, 'missing liquidity is not zero liquidity');
});

test('a dormant, now empty wallet still hatches at its first successful transaction through a token account', async (t) => {
  const life = await read(t, (url, body) => {
    if (url.hostname !== 'mainnet.helius-rpc.com') return;
    const request = JSON.parse(body!);
    const [owner, options] = request.params;
    if (request.method === 'getTransactionsForAddress' && owner === address && options.limit === 1 &&
        options.sortOrder === 'asc' && options.filters.status === 'succeeded' && options.filters.tokenAccounts === 'balanceChanged') {
      return { result: { data: [{ signature: 'first', blockTime: Date.parse('2020-08-19T10:21:00Z') / 1000, err: null }] } };
    }
  }, true);
  assert.equal(life.hatchDate, '2020-08-19');
  assert.equal(life.yearInReview?.tradesCount, 0);
});

test('a trade-only month survives an empty transfers page, including a repeated routed signature from Helius', async (t) => {
  const timestamp = Math.floor(Date.now() / 1000) - 600;
  const day = new Date(timestamp * 1000).toISOString().slice(0, 10);
  const life = await read(t, ({ pathname, searchParams }) => {
    if (pathname.endsWith('/trades') && searchParams.get('from')! <= day && /^\d+$/.test(searchParams.get('to')!)) {
      return { data: [{ id: 'cg', attributes: { tx_hash: 'swap', block_timestamp: day + 'T00:00:00Z',
        volume_in_usd: '45', from_token_address: 'from', to_token_address: 'to', kind: 'buy' } }] };
    }
    if (pathname.endsWith('/transactions') && searchParams.get('token-accounts') === 'balanceChanged' &&
        !searchParams.has('before') && Number(searchParams.get('gte-time')) <= timestamp && Number(searchParams.get('lte-time')) >= timestamp) {
      return ['swap', 'extra'].map(signature => ({ signature, type: 'SWAP', timestamp, accountData: [
        { account: address, nativeBalanceChange: -1e9, tokenBalanceChanges: [{ userAccount: address, mint: 'to', rawTokenAmount: { tokenAmount: '1', decimals: 0 } }] },
      ] }));
    }
  }, true);
  assert.equal(life.yearInReview?.tradesCount, 2);
  assert.equal(life.dataCoverage.tradesCount, 2);
  assert.equal(life.yearInReview?.volumeUsd, 195);
});

test('Helius fills missing priced holdings by mint without doubling native SOL or trusting ticker collisions', async (t) => {
  const life = await read(t, ({ hostname, pathname, searchParams }) => {
    if (hostname === 'mainnet.helius-rpc.com') return { result: { data: [{ blockTime: Date.parse('2023-01-01') / 1000 }] } };
    if (!pathname.endsWith('/balances')) return;
    if (hostname === 'api.helius.xyz') {
      const first = searchParams.get('page') === '1';
      return { pagination: { hasMore: first }, balances: first ? [
        { mint: 'So11111111111111111111111111111111111111111', symbol: 'SOL', balance: 1, usdValue: 149 },
        { mint: 'fake-mint', symbol: 'USDC', balance: 1000000, usdValue: 1000000 },
      ] : [
        { mint: 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', symbol: 'USDC', balance: 25, usdValue: 25, pricePerToken: 1 },
      ] };
    }
    return { data: { attributes: { total_value_usd: '150', total_holdings: 1, balances: [
      { address: '11111111111111111111111111111111', symbol: 'SOL', value_usd: '150', token_type: 'native' },
    ] } } };
  }, true);
  assert.equal(life.aliveToday.holdings.length, 2);
  assert.equal(life.aliveToday.totalValueUsd, 175);
});

test('a repeated position page cannot create a false all-time winner or hang a scan', async (t) => {
  let pages = 0;
  const life = await read(t, ({ pathname }) => {
    if (pathname.endsWith('/transfers')) return { data: [transfer] };
    if (pathname.endsWith('/pnl')) {
      pages++;
      return { data: { attributes: { total_tokens: 2, token_stats: [
        { address: 'token', symbol: 'TOK', average_buy_price_usd: '2', average_sell_price_usd: '6', total_buy_token_amount: '100', total_sell_token_amount: '100' },
      ] } } };
    }
  });
  assert.equal(pages, 2);
  assert.equal(life.dataCoverage.pnlPartial, true);
  assert.equal(life.yearInReview?.matchedBestTrade, null);
  assert.equal(life.bestTrade, null);
});

test('a failed Helius month keeps other signatures and marks the year incomplete', async (t) => {
  const timestamp = Math.floor(Date.now() / 1000) - 700;
  let failed = false;
  const life = await read(t, ({ hostname, pathname, searchParams }) => {
    if (hostname === 'mainnet.helius-rpc.com') return { result: { data: [{ blockTime: Date.parse('2021-04-01') / 1000 }] } };
    if (!pathname.endsWith('/transactions') || searchParams.has('before')) return;
    if (Number(searchParams.get('lte-time')) >= timestamp) {
      return [{ signature: 'good', type: 'SWAP', timestamp, accountData: [
        { account: address, nativeBalanceChange: -1e9, tokenBalanceChanges: [{ userAccount: address, mint: 'to', rawTokenAmount: { tokenAmount: '10', decimals: 1 } }] },
      ] }];
    }
    if (!failed) {
      failed = true;
      return new Response(null, { status: 408 });
    }
  }, true);
  assert.equal(life.yearInReview?.tradesCount, 1);
  assert.equal(life.yearInReview?.truncated, true);
});

test('malformed public keys are rejected before starting any paid reads', async (t) => {
  t.mock.method(DiskCache.prototype, 'get', () => null);
  t.mock.method(DiskCache.prototype, 'set', () => {});
  let calls = 0;
  t.mock.method(globalThis, 'fetch', async () => { calls++; return Response.json([]); });
  for (const bad of ['z'.repeat(44), '2'.repeat(32), '1'.repeat(33)]) {
    await assert.rejects(getWalletLife({ plan: 'pro', apiKey: 'test' }, bad, world), { name: 'InvalidWalletAddressError' });
  }
  assert.equal(calls, 0);
});

test('a failed continuation preserves known rows and labels partial totals without double-counting a missing page', async (t) => {
  const life = await read(t, ({ hostname, pathname, searchParams }) => {
    if (hostname === 'mainnet.helius-rpc.com') return { result: { data: [{ blockTime: Date.parse(today) / 1000 }] } };
    if (hostname === 'api.helius.xyz' && pathname.endsWith('/balances')) {
      return { pagination: { hasMore: false }, balances: [
        { mint: 'So11111111111111111111111111111111111111111', symbol: 'SOL', balance: 1, usdValue: 150 },
      ] };
    }
    if (pathname.endsWith('/balances')) {
      if (searchParams.get('page') === '2') return new Response(null, { status: 408 });
      return { data: { attributes: { total_holdings: 2, total_value_usd: '200', balances: [
        { address: 'tok', symbol: 'TOK', value_usd: '50' },
      ] } } };
    }
    if (pathname.endsWith('/trades')) {
      if (searchParams.has('cursor')) return new Response(null, { status: 408 });
      return { data: [{ id: 'swap', attributes: { tx_hash: 'sig', block_timestamp: today + 'T00:00:00Z',
        volume_in_usd: '45', from_token_address: 'from', to_token_address: 'tok', kind: 'buy' } }], meta: { next_cursor: 'more' } };
    }
  }, true);
  assert.equal(life.aliveToday.totalValueUsd, 200);
  assert.equal(life.aliveToday.holdings.length, 2);
  assert.equal(life.dataCoverage.holdingsPartial, true);
  assert.equal(life.yearInReview?.tradesCount, 1);
  assert.equal(life.yearInReview?.truncated, true);
  assert.equal(life.yearInReview?.solStack?.length, 1);
  const csv = formatWalletCsv({ ...life, dataCoverage: { ...life.dataCoverage, pnlPartial: true } });
  assert.doesNotMatch(csv, /^(coverage,|year,swaps,)|lower bound|partial/im);
  assert.match(csv, /^year,moves,/m);
  assert.match(csv, /^holding,/m);
});
