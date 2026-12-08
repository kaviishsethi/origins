// Offline tests for the Solana Stories history rules. No API key, no network: every series here is synthetic, so the
// glitch repair, the daily #1, the reign folding and the hourly peak are tested, not CoinGecko.

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CLUB_USD, dailyTop, dayOf, denseDays, foldReigns, hourlyPeak, isoDay, peakEstimateUsd, repairDaily, type DayCap, type MarketRow } from '../src/stories.ts';

const DAY = 86_400_000;
const HOUR = 3_600_000;
const D0 = Date.UTC(2024, 0, 1);

/** Daily [prices, caps] for a coin with a fixed supply, one point per midnight. */
function chart(caps: number[], supply = 1e9, t0 = D0, step = DAY) {
  return {
    prices: caps.map((c, i) => [t0 + i * step, c / supply] as [number, number]),
    caps: caps.map((c, i) => [t0 + i * step, c] as [number, number]),
  };
}

const values = (rows: DayCap[]) => rows.map(([, v]) => v);

test('a day whose implied supply jumps carries the previous good day', () => {
  const caps = [100, 101, 102, 103, 104, 105, 106, 107, 108, 109];
  const c = chart(caps);
  c.prices[5][1] = c.prices[5][1] / 3; // price misread low: implied supply 3x
  assert.deepEqual(values(repairDaily(c.prices, c.caps)), [100, 101, 102, 103, 104, 104, 106, 107, 108, 109]);
});

test('a one-day cap spike over 4x the neighbours is a glitch, a steady climb is not', () => {
  const spiky = chart([10, 11, 12, 13, 400, 14, 15, 16, 17]);
  // A price glitch that leaves the supply right: only the cap spike rule sees it.
  assert.deepEqual(values(repairDaily(spiky.prices, spiky.caps)), [10, 11, 12, 13, 13, 14, 15, 16, 17]);
  const climb = chart([10, 20, 40, 80, 160, 320, 640, 1280]);
  assert.deepEqual(values(repairDaily(climb.prices, climb.caps)), [10, 20, 40, 80, 160, 320, 640, 1280]);
});

test('missing days carry the day before, and a live point replaces its midnight snapshot', () => {
  const prices: Array<[number, number]> = [[D0, 1], [D0 + 3 * DAY, 1], [D0 + 3 * DAY + 6 * HOUR, 2]];
  const caps: Array<[number, number]> = [[D0, 100], [D0 + 3 * DAY, 100], [D0 + 3 * DAY + 6 * HOUR, 200]];
  const rows = repairDaily(prices, caps);
  assert.deepEqual(rows.map(([d]) => isoDay(d)), ['2024-01-01', '2024-01-02', '2024-01-03', '2024-01-04']);
  assert.deepEqual(values(rows), [100, 100, 100, 200]);
});

test('the daily #1 is the biggest coin that day, from the first day anyone reports', () => {
  const d = dayOf(D0);
  const top = dailyTop(
    new Map<string, DayCap[]>([
      ['a', [[d, 5], [d + 1, 9], [d + 2, 4]]],
      ['b', [[d + 1, 7], [d + 2, 8], [d + 3, 6]]],
    ]),
  );
  assert.ok(top);
  assert.equal(top.start, d);
  assert.deepEqual(top.usd, [5, 9, 8, 6]);
  assert.deepEqual(top.leader, ['a', 'a', 'b', 'b']);
});

test('reigns: a run under 7 days folds into the reign before it, and the end is the next reign’s start', () => {
  const leader = [...'aaaaaaaa', ...'bb', ...'aaa', ...'bbbbbbb', ...'c'];
  const top = { start: 100, usd: leader.map(() => 1), leader };
  const reigns = foldReigns(top);
  assert.deepEqual(reigns, [
    { id: 'a', start: 100, end: 113, daysAtTop: 11 },
    { id: 'b', start: 113, end: 121, daysAtTop: 7 },
  ]);
});

test('the first run is a reign even when short', () => {
  const leader = [...'ab', ...'bbbbbbb'];
  assert.deepEqual(foldReigns({ start: 0, usd: leader.map(() => 1), leader }).map((r) => [r.id, r.start, r.end]), [
    ['a', 0, 1],
    ['b', 1, 9],
  ]);
});

test('the hourly peak skips an hour whose implied supply jumps, and finds the first $1B hour', () => {
  const caps = Array.from({ length: 60 }, (_, i) => 0.5e9 + i * 0.02e9); // 0.5B → 1.68B
  const c = chart(caps, 1e9, D0, HOUR);
  c.caps[30][1] = 9e9; // supply misread 5x at hour 30
  const peak = hourlyPeak(c.prices, c.caps);
  assert.ok(peak);
  assert.equal(peak.peakUsd, caps[59]);
  assert.equal(peak.peakMs, D0 + 59 * HOUR);
  assert.equal(peak.first1bMs, D0 + caps.findIndex((v) => v >= CLUB_USD) * HOUR);
});

test('the peak estimate is ATH × circulating supply, falling back to total supply, or today’s cap if larger', () => {
  const row = (o: Partial<MarketRow>): MarketRow => ({ id: 'x', symbol: 'x', name: 'X', ath: 2, circulating_supply: 100, total_supply: 500, market_cap: 50, ...o });
  assert.equal(peakEstimateUsd(row({})), 200);
  assert.equal(peakEstimateUsd(row({ circulating_supply: null })), 1000);
  assert.equal(peakEstimateUsd(row({ market_cap: 900 })), 900);
  assert.equal(peakEstimateUsd(row({ ath: null, market_cap: null })), 0);
});

test('a date map becomes one value a day, a missing day carrying the one before', () => {
  const byDate = new Map([['2024-01-03', 30], ['2024-01-01', 10], ['2024-01-04', 40]]);
  assert.deepEqual(denseDays(byDate), { start: '2024-01-01', usd: [10, 10, 30, 40] });
  assert.equal(denseDays(new Map()), null);
});
