// Offline tests for the Wallet Wrapped rolling year. No API key, no network: every trade, transfer and
// token here is synthetic, so the window, rhythm and ranking rules are tested, not CoinGecko.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildWalletYearInReview, yearWindows } from '../src/wallet.ts';
import type { RawTrade, RawTransfer, YearTokenMeta } from '../src/wallet.ts';

const SOL = 'So11111111111111111111111111111111111111112';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const WIF = 'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm';
const DEAD = 'Dead1111111111111111111111111111111111111111';

const TOKENS: Record<string, YearTokenMeta> = {
  [SOL]: { symbol: 'SOL', name: 'Solana', category: 'bluechip', isFossil: false },
  [USDC]: { symbol: 'USDC', name: 'USD Coin', category: 'bluechip', isFossil: false },
  [BONK]: { symbol: 'BONK', name: 'Bonk', category: 'meme', isFossil: false },
  [WIF]: { symbol: 'WIF', name: 'dogwifhat', category: 'meme', isFossil: false },
  [DEAD]: { symbol: 'RUG', name: 'Rugged', category: 'meme', isFossil: true },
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

test('monthlyActivity is 12 ordered months ending in today’s UTC month', () => {
  const yr = buildWalletYearInReview({
    today: '2026-02-15',
    trades: [buy('2026-02-01', BONK, 5), buy('2025-03-10', BONK, 7), buy('2025-03-11', BONK, 3)],
    transfers: [],
    resolveToken,
  });
  assert.equal(yr.monthlyActivity.length, 12);
  assert.deepEqual(
    yr.monthlyActivity.map((m) => m.month),
    ['2025-03', '2025-04', '2025-05', '2025-06', '2025-07', '2025-08', '2025-09', '2025-10', '2025-11', '2025-12', '2026-01', '2026-02'],
  );
  assert.equal(yr.monthlyActivity[0].label, 'Mar');
  assert.equal(yr.monthlyActivity[11].label, 'Feb');
  // The window is 2025-02-16 → 2026-02-15, so March 2025 is the oldest full bar.
  assert.equal(yr.monthlyActivity[0].trades, 2);
  assert.equal(yr.busiestMonth?.month, '2025-03');
  assert.equal(yr.activeMonths, 2);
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
  assert.equal(dormant.monthlyActivity.length, 12);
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
