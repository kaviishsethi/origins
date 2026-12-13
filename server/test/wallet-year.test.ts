// Offline tests for the Wallet Wrapped rolling year. No API key, no network: every trade, transfer and
// token here is synthetic, so the window, rhythm and ranking rules are tested, not CoinGecko.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildWalletYearInReview, computeMatchedBestTrade, isDustTransfer, normalizeDexName, swapVolumeUsd, yearWindows } from '../src/wallet.ts';
import type { RawPnlToken, RawTrade, RawTransfer, YearTokenMeta } from '../src/wallet.ts';
import { isProfaneLabel, pickTopTokens1y, sanitizeTokenLabel } from '../src/world.ts';
import type { RawMarketCoin } from '../src/world.ts';

const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
const DEAD = 'Dead1111111111111111111111111111111111111111';
const JUP = 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN';
const RUDE = 'Rude1111111111111111111111111111111111111111';

const TOKENS: Record<string, YearTokenMeta> = {
  [SOL]: { symbol: 'SOL', name: 'Solana', category: 'bluechip', isFossil: false },
  [USDC]: { symbol: 'USDC', name: 'USD Coin', category: 'bluechip', isFossil: false },
  [BONK]: { symbol: 'BONK', name: 'Bonk', category: 'meme', isFossil: false },
  [WIF]: { symbol: 'WIF', name: 'dogwifhat', category: 'meme', isFossil: false },
  [DEAD]: { symbol: 'RUG', name: 'Rugged', category: 'meme', isFossil: true },
  [JUP]: { symbol: 'JUP', name: 'Jupiter', category: 'infra', isFossil: false },
  [RUDE]: { symbol: 'FUCKCOIN', name: 'Fuck Coin', category: 'meme', isFossil: false },
};
const resolveToken = (address: string): YearTokenMeta | null => TOKENS[address] ?? null;

let seq = 0;
function buy(date: string, token: string, volumeUsd: number, quote = SOL, extra: Partial<NonNullable<RawTrade['attributes']>> = {}): RawTrade {
  return {
    id: `t${seq++}`,
    attributes: { block_timestamp: `${date}T12:00:00Z`, kind: 'buy', from_token_address: quote, to_token_address: token, volume_in_usd: String(volumeUsd), ...extra },
  };
}
function sell(date: string, token: string, volumeUsd: number, quote = SOL): RawTrade {
  return {
    id: `t${seq++}`,
    attributes: { block_timestamp: `${date}T12:00:00Z`, kind: 'sell', from_token_address: token, to_token_address: quote, volume_in_usd: String(volumeUsd) },
  };
}
function transfer(date: string, token = SOL): RawTransfer {
  return { id: `x${seq++}`, attributes: { block_timestamp: `${date}T08:00:00Z`, direction: 'in', token_address: token, symbol: 'SOL' } };
}

const TODAY = '2026-12-02';

test('yearWindows covers the rolling 365 days in ≤30-day windows, starting with the recent window', () => {
  const windows = yearWindows(TODAY);
  assert.deepEqual(windows[0], ['2026-11-03', TODAY]); // the recent window's exact key
  assert.equal(windows[windows.length - 1][0], '2025-12-03');
  assert.ok(windows.length <= 13);
  for (const [from, to] of windows) {
    const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
    assert.ok(days <= 30, `${from}..${to} spans ${days} days`);
  }
  for (let i = 1; i < windows.length; i++) assert.equal(windows[i][1], windows[i - 1][0], 'windows touch, never gap');
});

test('only the rolling 365 days count: older trades and transfers are excluded', () => {
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [buy('2025-12-02', BONK, 1000), buy('2025-12-03', BONK, 10), buy(TODAY, WIF, 20), buy('2027-01-01', WIF, 999)],
    transfers: [transfer('2024-06-01'), transfer('2026-05-05')],
    resolveToken,
  });
  assert.equal(yr.windowFrom, '2025-12-03');
  assert.equal(yr.windowTo, TODAY);
  assert.equal(yr.tradesCount, 2);
  assert.equal(yr.transfersCount, 1);
  assert.equal(yr.volumeUsd, 30);
  assert.equal(yr.activeDays, 3);
});

test('monthlyActivity accounts for every swap and move across two Decembers', () => {
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [
      buy('2025-12-02', BONK, 999),
      buy('2025-12-03', BONK, 5),
      buy('2025-12-31', BONK, 7),
      buy('2026-01-01', BONK, 3),
      buy(TODAY, WIF, 20),
      buy('2026-12-03', WIF, 999),
    ],
    transfers: [transfer('2025-12-03'), transfer(TODAY)],
    resolveToken,
  });
  assert.deepEqual(
    yr.monthlyActivity.map((m) => m.month),
    ['2025-12', '2026-01', '2026-02', '2026-03', '2026-04', '2026-05', '2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11', '2026-12'],
  );
  assert.equal(yr.monthlyActivity[0].label, "Dec '25");
  assert.equal(yr.monthlyActivity.at(-1)?.label, "Dec '26");
  assert.equal(yr.busiestMonth, yr.monthlyActivity[0]);
  assert.equal(yr.busiestMonth.trades, 2);
  assert.equal(yr.activeMonths, 3);
  assert.equal(yr.tradesCount, 4);
  assert.equal(yr.monthlyActivity.reduce((sum, m) => sum + m.trades, 0), yr.tradesCount);
  assert.equal(yr.monthlyActivity.reduce((sum, m) => sum + m.transfers, 0), yr.transfersCount);
});

test('topTokens skip SOL and stablecoins, rank by trades then volume, and count dead tokens tried', () => {
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [
      buy('2026-03-01', BONK, 100),
      sell('2026-03-02', BONK, 120),
      buy('2026-04-01', WIF, 500),
      buy('2026-04-02', WIF, 10, USDC),
      buy('2026-05-01', DEAD, 900),
      buy('2026-05-02', SOL, 50, USDC), // SOL bought with USDC: no traded token
      buy('2026-05-03', BONK, 1, SOL, { is_anomalous: true, volume_in_usd: '99999999' }),
    ],
    transfers: [],
    resolveToken,
  });
  assert.deepEqual(yr.topTokens.map((t) => t.symbol), ['BONK', 'WIF', 'RUG']);
  assert.equal(yr.topTokens[0].trades, 3);
  assert.equal(yr.topTokens[0].volumeUsd, 220); // the anomalous trade adds a count, never volume
  assert.ok(!yr.topTokens.some((t) => t.symbol === 'SOL' || t.symbol === 'USDC'));
  assert.equal(yr.uniqueTokensTraded, 3);
  assert.equal(yr.deadTokensTried, 1);
  assert.equal(yr.volumeUsd, 1680);
  assert.equal(yr.primaryHabitatName, 'Meme Plains');
  assert.equal(yr.biggestDay?.date, '2026-05-01'); // every day has one trade: the $900 day wins
});

test('biggestDay breaks trade-count ties on volume', () => {
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [buy('2026-03-01', BONK, 1), buy('2026-03-01', BONK, 1), buy('2026-04-01', WIF, 50), buy('2026-04-01', WIF, 50)],
    transfers: [],
    resolveToken,
  });
  assert.deepEqual(yr.biggestDay, { date: '2026-04-01', trades: 2, volumeUsd: 100 });
});

test('a dormant wallet returns clean zeros, and a transfer-only year picks its busiest transfer month', () => {
  const dormant = buildWalletYearInReview({ today: TODAY, trades: [buy('2023-01-01', BONK, 10)], transfers: [], resolveToken });
  assert.equal(dormant.tradesCount, 0);
  assert.equal(dormant.transfersCount, 0);
  assert.equal(dormant.volumeUsd, 0);
  assert.equal(dormant.activeDays, 0);
  assert.equal(dormant.activeMonths, 0);
  assert.equal(dormant.busiestMonth, null);
  assert.equal(dormant.biggestDay, null);
  assert.deepEqual(dormant.topTokens, []);
  assert.equal(dormant.monthlyActivity.length, 13);
  assert.equal(dormant.habitats.length, 1);
  assert.equal(dormant.habitats[0].sharePct, 100);
  assert.ok(!JSON.stringify(dormant).includes('NaN'));

  const mover = buildWalletYearInReview({
    today: TODAY,
    trades: [],
    transfers: [transfer('2026-06-01'), transfer('2026-06-09'), transfer('2026-09-01')],
    resolveToken,
  });
  assert.equal(mover.tradesCount, 0);
  assert.equal(mover.transfersCount, 3);
  assert.equal(mover.busiestMonth?.month, '2026-06');
  assert.equal(mover.busiestMonth?.transfers, 2);
  assert.equal(mover.biggestDay, null);
  assert.equal(mover.activeMonths, 2);
});


// --- Milestone 18A: data integrity ---

/** One leg of a routed swap: legs of one transaction share a tx_hash. */
function leg(tx: string, at: string, from: string, to: string, volumeUsd: number, poolDex: string): RawTrade {
  return {
    id: `t${seq++}`,
    attributes: {
      block_timestamp: at,
      kind: 'buy',
      from_token_address: from,
      to_token_address: to,
      volume_in_usd: String(volumeUsd),
      tx_hash: tx,
      pool_dex: poolDex,
    },
  };
}
function ping(date: string, amount: string, from = 'Spammer1', extra: Partial<NonNullable<RawTransfer['attributes']>> = {}): RawTransfer {
  return {
    id: `x${seq++}`,
    attributes: { block_timestamp: `${date}T03:00:00Z`, direction: 'in', token_address: SOL, symbol: 'SOL', amount, from_address: from, ...extra },
  };
}

test('a routed swap is one swap at its largest leg, its intermediate hop never ranks, and its venue is the home DEX', () => {
  const at = '2026-06-10T14:30:00Z';
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [
      // SOL → USDC → JUP → BONK across four pools (the last hop split over two): one Jupiter swap.
      leg('tx1', at, SOL, USDC, 100, 'meteora-dlmm'),
      leg('tx1', at, USDC, JUP, 99.8, 'raydium-clmm'),
      leg('tx1', at, JUP, BONK, 60, 'raydium'),
      leg('tx1', at, JUP, BONK, 39.5, 'orca'),
      leg('tx2', '2026-07-01T09:00:00Z', SOL, WIF, 40, 'raydium'),
    ],
    transfers: [],
    resolveToken,
  });
  assert.equal(yr.tradesCount, 2);
  assert.equal(yr.volumeUsd, 140);
  assert.deepEqual(yr.topTokens.map((t) => t.symbol).sort(), ['BONK', 'WIF']);
  assert.equal(yr.topTokens.find((t) => t.symbol === 'BONK')?.volumeUsd, 100);
  assert.ok(!yr.topTokens.some((t) => t.symbol === 'JUP'), 'the intermediate hop is not a traded token');
  // tx1's dominant leg is Meteora, tx2's is Raydium: one swap each.
  assert.equal(yr.homeDex?.swaps, 1);
  assert.equal(yr.homeDex?.sharePct, 50);
  assert.equal(yr.introSwap?.symbol, 'BONK');
  assert.equal(yr.introSwap?.dex, 'Meteora');
  assert.equal(yr.introSwap?.timestampIso, '2026-06-10T14:30:00.000Z');
  assert.equal(yr.introSwap?.valueUsd, 100);
});

test('homeDex is the most-swapped venue by grouped swap, and DEX ids get their public names', () => {
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [
      leg('a', '2026-03-01T00:00:00Z', SOL, BONK, 10, 'pumpswap'),
      leg('b', '2026-03-02T00:00:00Z', SOL, BONK, 10, 'pumpswap'),
      leg('c', '2026-03-03T00:00:00Z', SOL, WIF, 10, 'raydium'),
      leg('c', '2026-03-03T00:00:00Z', SOL, WIF, 9, 'raydium-clmm'),
    ],
    transfers: [],
    resolveToken,
  });
  assert.deepEqual(yr.homeDex, { dex: 'PumpSwap', swaps: 2, sharePct: 66.7 });
  assert.equal(normalizeDexName('raydium-clmm'), 'Raydium');
  assert.equal(normalizeDexName('meteora-dlmm'), 'Meteora');
  assert.equal(normalizeDexName('orca'), 'Orca');
  assert.equal(normalizeDexName('pump-fun'), 'Pump.fun');
  assert.equal(normalizeDexName('pancakeswap-v3-solana'), 'PancakeSwap');
  assert.equal(normalizeDexName(undefined), null);
  const none = buildWalletYearInReview({ today: TODAY, trades: [buy('2026-03-01', BONK, 5)], transfers: [], resolveToken });
  assert.equal(none.homeDex, null);
});

test('inbound dust pings are blocked from every count and tallied as spam', () => {
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [],
    transfers: [
      ping('2026-04-01', '0.000000001'), // 1 lamport
      ping('2026-04-02', '0.000001', 'Spammer2'), // 1,000 lamports
      ping('2026-05-03', '0.0009'), // under 1,000,000 lamports
      ping('2026-05-04', '25', 'Spammer3', { token_address: BONK, symbol: 'BONK', value_usd: '0.01' }), // worthless token
      ping('2026-06-01', '0.5'), // a real SOL deposit
      { id: 'out', attributes: { block_timestamp: '2026-06-02T10:00:00Z', direction: 'out', token_address: SOL, symbol: 'SOL', amount: '0.0001' } },
    ],
    resolveToken,
  });
  assert.equal(yr.spamPingsBlocked, 4);
  assert.equal(yr.spamSendersCount, 3);
  assert.equal(yr.transfersCount, 2);
  assert.equal(yr.activeDays, 2);
  assert.equal(yr.activeMonths, 1);
  assert.equal(yr.busiestMonth?.month, '2026-06');
  assert.equal(yr.monthlyActivity.find((m) => m.month === '2026-04')?.transfers, 0);
  assert.equal(yr.hourlyBuckets?.[3], 1, 'only the real 03:00 deposit is in the rhythm');
  assert.equal(yr.hourlyBuckets?.reduce((a, b) => a + b, 0), 2);
  assert.ok(isDustTransfer(ping('2026-01-01', '0.000005')));
  assert.ok(!isDustTransfer(ping('2026-01-01', '0.001')), 'exactly 1,000,000 lamports is real');
  assert.ok(!isDustTransfer(transfer('2026-01-01')), 'an unknown amount is never dust');
});

test('hourly and weekday buckets count each transaction once, in UTC', () => {
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [
      leg('s1', '2026-11-01T23:15:00Z', SOL, BONK, 10, 'raydium'), // a Sunday
      leg('s1', '2026-11-01T23:15:00Z', USDC, BONK, 9, 'orca'),
      leg('s2', '2026-11-04T07:00:00Z', SOL, WIF, 10, 'orca'), // a Wednesday
    ],
    transfers: [
      // The swap's own token movement shares its tx_hash: one event, not two.
      { id: 'x-s1', attributes: { block_timestamp: '2026-11-01T23:15:00Z', direction: 'in', token_address: BONK, symbol: 'BONK', amount: '1000', tx_hash: 's1' } },
      { id: 'x-dep', attributes: { block_timestamp: '2026-11-07T07:30:00Z', direction: 'in', token_address: SOL, symbol: 'SOL', amount: '2', tx_hash: 'dep' } }, // a Saturday
    ],
    resolveToken,
  });
  assert.equal(yr.hourlyBuckets?.length, 24);
  assert.equal(yr.weekdayBuckets?.length, 7);
  assert.equal(yr.hourlyBuckets?.[23], 1);
  assert.equal(yr.hourlyBuckets?.[7], 2);
  assert.deepEqual(yr.weekdayBuckets, [1, 0, 0, 1, 0, 0, 1]);
});

test('introSwap is the earliest non-dust swap in the window, and an empty year has none', () => {
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [buy('2025-11-01', BONK, 500), buy('2026-01-05', WIF, 0.01), buy('2026-01-06', WIF, 42), buy('2026-02-01', BONK, 10)],
    transfers: [],
    resolveToken,
  });
  assert.equal(yr.introSwap?.symbol, 'WIF');
  assert.equal(yr.introSwap?.date, '2026-01-06');
  assert.equal(yr.introSwap?.valueUsd, 42);
  assert.equal(yr.introSwap?.dex, undefined);
  assert.equal(buildWalletYearInReview({ today: TODAY, trades: [], transfers: [], resolveToken }).introSwap, null);
});

function pnl(symbol: string, o: { buyAmt: number; sellAmt: number; avgBuy: number; avgSell: number; sellUsd?: number }): RawPnlToken {
  return {
    address: `${symbol}addr`,
    symbol,
    name: symbol,
    total_buy_token_amount: String(o.buyAmt),
    total_sell_token_amount: String(o.sellAmt),
    average_buy_price_usd: String(o.avgBuy),
    average_sell_price_usd: String(o.avgSell),
    total_sell_usd: String(o.sellUsd ?? o.sellAmt * o.avgSell),
  };
}

test('matched-quantity PnL ignores transferred-in tokens and needs a real profit', () => {
  // Bought 100 at $1, sold 100 at $10: $900 on matched quantity.
  const clean = computeMatchedBestTrade([pnl('BONK', { buyAmt: 100, sellAmt: 100, avgBuy: 1, avgSell: 10 })], '2022-03-04');
  assert.deepEqual(clean, { symbol: 'BONK', name: 'BONK', matchedPnlUsd: 900, roiPct: 900, avgBuyUsd: 1, avgSellUsd: 10, sinceYear: '2022' });

  // Bought 10, sold 10,000 (the rest arrived by transfer at $0 basis): never a best trade.
  assert.equal(computeMatchedBestTrade([pnl('WIF', { buyAmt: 10, sellAmt: 10_000, avgBuy: 1, avgSell: 5 })], '2022-01-01'), null);
  // Sold slightly more than bought (≤1.2×): matched on the bought quantity only.
  assert.equal(computeMatchedBestTrade([pnl('WIF', { buyAmt: 100, sellAmt: 115, avgBuy: 1, avgSell: 5 })], '2022-01-01')?.matchedPnlUsd, 400);
  // Under $250, a loss, or a stablecoin: none.
  assert.equal(computeMatchedBestTrade([pnl('WIF', { buyAmt: 100, sellAmt: 100, avgBuy: 1, avgSell: 3 })], '2022-01-01'), null);
  assert.equal(computeMatchedBestTrade([pnl('WIF', { buyAmt: 100, sellAmt: 100, avgBuy: 5, avgSell: 1 })], '2022-01-01'), null);
  assert.equal(computeMatchedBestTrade([pnl('USDC', { buyAmt: 1e6, sellAmt: 1e6, avgBuy: 0.99, avgSell: 1.01 })], '2022-01-01'), null);
  // An upstream decimals glitch (matched sells worth far more than all sells): none.
  assert.equal(computeMatchedBestTrade([pnl('CBBTC', { buyAmt: 10, sellAmt: 10, avgBuy: 1, avgSell: 1e6, sellUsd: 50 })], '2022-01-01'), null);
});

test('a SOL staking wrapper is a best trade only at $1,000+, flagged as a staking hold', () => {
  const small = computeMatchedBestTrade([pnl('mSOL', { buyAmt: 10, sellAmt: 10, avgBuy: 20, avgSell: 80 })], '2021-05-01'); // $600
  assert.equal(small, null);
  const big = computeMatchedBestTrade(
    [pnl('jitoSOL', { buyAmt: 50, sellAmt: 50, avgBuy: 20, avgSell: 150 }), pnl('BONK', { buyAmt: 100, sellAmt: 100, avgBuy: 1, avgSell: 4 })],
    '2021-05-01',
  );
  assert.equal(big?.symbol, 'jitoSOL');
  assert.equal(big?.matchedPnlUsd, 6500);
  assert.equal(big?.isStakingHold, true);
  assert.equal(computeMatchedBestTrade([pnl('SOL', { buyAmt: 50, sellAmt: 50, avgBuy: 20, avgSell: 150 })], '2021-05-01'), null);
});

test('the year review carries matchedBestTrade and the SOL close on the hatch date', () => {
  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [],
    transfers: [],
    resolveToken,
    pnlTokens: [pnl('BONK', { buyAmt: 100, sellAmt: 100, avgBuy: 1, avgSell: 10 })],
    hatchDate: '2022-11-12',
    daily: [{ date: '2022-11-11', price: 16 }, { date: '2022-11-12', price: 14.16 }],
  });
  assert.equal(yr.hatchSolCloseUsd, 14.16);
  assert.equal(yr.matchedBestTrade?.sinceYear, '2022');
  const unknown = buildWalletYearInReview({ today: TODAY, trades: [], transfers: [], resolveToken, hatchDate: '2019-01-01', daily: [] });
  assert.equal(unknown.hatchSolCloseUsd, undefined);
  assert.equal(unknown.matchedBestTrade, null);
});

test('profane token labels are sanitized on every shareable surface', () => {
  assert.ok(isProfaneLabel('FUCKCOIN'));
  assert.ok(isProfaneLabel('Big Cock Energy'));
  assert.ok(!isProfaneLabel('Peacock'), 'a word that merely contains a short slur stays');
  assert.ok(!isProfaneLabel('Grape'));
  assert.ok(!isProfaneLabel('BONK'));
  assert.deepEqual(sanitizeTokenLabel({ symbol: 'SHITX', name: 'Fine' }), { symbol: 'TOKEN', name: 'Unnamed Token' });
  assert.deepEqual(sanitizeTokenLabel({ symbol: 'WIF', name: 'dogwifhat' }), { symbol: 'WIF', name: 'dogwifhat' });

  const yr = buildWalletYearInReview({
    today: TODAY,
    trades: [buy('2026-02-01', RUDE, 300), buy('2026-02-02', RUDE, 300)],
    transfers: [],
    resolveToken,
    pnlTokens: [pnl('FUCKCOIN', { buyAmt: 100, sellAmt: 100, avgBuy: 1, avgSell: 10 })],
    hatchDate: '2023-01-01',
  });
  assert.equal(yr.topTokens[0].symbol, 'TOKEN');
  assert.equal(yr.topTokens[0].name, 'Unnamed Token');
  assert.equal(yr.introSwap?.symbol, 'TOKEN');
  assert.equal(yr.matchedBestTrade?.symbol, 'TOKEN');
  assert.ok(!JSON.stringify(yr).toLowerCase().includes('fuck'));
});

test('topTokens1y: ≥$50M Solana tokens by 1-year change, no stables, wrappers or bridged majors; [] without the field', () => {
  const coin = (id: string, symbol: string, cap: number, change: number | null | undefined, name = symbol): RawMarketCoin => ({
    id, symbol, name, current_price: 2, market_cap: cap, market_cap_rank: null, total_volume: 1, price_change_percentage_24h: 0,
    ath: 1, ath_change_percentage: 0, ath_date: null, price_change_percentage_1y_in_currency: change,
  });
  const rows = [
    coin('solana', 'sol', 9e10, 50),
    coin('usd-coin', 'usdc', 6e10, 0.1),
    coin('jito-staked-sol', 'jitosol', 2e9, 60),
    coin('coinbase-wrapped-btc', 'cbbtc', 5e9, 80, 'Coinbase Wrapped BTC'),
    coin('tiny', 'tiny', 1e6, 900),
    coin('a', 'aaa', 1e8, 10),
    coin('b', 'bbb', 1e8, 250.04),
    coin('c', 'ccc', 1e8, -20),
    coin('d', 'ddd', 1e8, 75),
    coin('e', 'eee', 1e8, 5),
    coin('f', 'fff', 1e8, 1),
    coin('rude', 'shitx', 1e8, 300),
    { ...coin('cash', 'cash', 1e8, 0.2), current_price: 1.0 }, // an unlisted stablecoin
    coin('onyc', 'onyc', 1e8, 400, 'OnRe Tokenized Reinsurance'),
    coin('n', 'nnn', 1e8, null),
  ];
  const top = pickTopTokens1y(rows);
  assert.deepEqual(top.map((t) => t.symbol), ['TOKEN', 'BBB', 'DDD', 'AAA', 'EEE']);
  assert.equal(top[1].change1yPct, 250);
  assert.deepEqual(pickTopTokens1y(rows.map((r) => ({ ...r, price_change_percentage_1y_in_currency: undefined }))), []);
  assert.deepEqual(pickTopTokens1y(null), []);
});

// Leg shapes taken from real routed swaps checked against Helius on 2026-12-04.
const routeLeg = (from: string, to: string, usd: number, tx = 'tx'): RawTrade => ({
  attributes: { tx_hash: tx, from_token_address: from, to_token_address: to, volume_in_usd: String(usd), block_timestamp: '2026-06-01T12:00:00Z' },
});

test('swap volume: hops count once, parallel splits add up, a hidden side falls back to the other', () => {
  // SOL → USDC → BONK: two hops of the same value.
  assert.equal(swapVolumeUsd([routeLeg(SOL, USDC, 100), routeLeg(USDC, BONK, 99)]), 100);
  // BONK → SOL split across two pools (the largest leg alone would say $849).
  assert.equal(swapVolumeUsd([routeLeg(BONK, SOL, 848.93), routeLeg(BONK, SOL, 346.48)]), 848.93 + 346.48);
  // USDT → SOL leg on an unindexed pool is missing: the visible SOL → WIF split carries the value.
  assert.equal(swapVolumeUsd([routeLeg(SOL, WIF, 48.45), routeLeg(SOL, WIF, 948.04), routeLeg(USDC, SOL, 48.32)]), 48.45 + 948.04);
  // Circular SOL → BONK → SOL: no net side, the largest leg stands in.
  assert.equal(swapVolumeUsd([routeLeg(SOL, BONK, 20), routeLeg(BONK, SOL, 19)]), 20);
});

test('missing display amounts use token decimals, with dust determined by the mint', () => {
  assert.equal(isDustTransfer({ attributes: { direction: 'in', token_address: SOL, amount_raw: '470', decimals: 9 } }), true);
  assert.equal(isDustTransfer({ attributes: { direction: 'in', token_address: USDC, amount_raw: '40000', decimals: 6 } }), true);
  assert.equal(isDustTransfer({ attributes: { direction: 'in', token_address: BONK, symbol: 'SOL', amount: '0.0003' } }), false);
});
