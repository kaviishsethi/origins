// Ep 3, Rush Hour: the narration's claims, checked against one /api/stories/solana snapshot (Solana's daily DEX volume
// from DeFiLlama, which also sets how busy the road is each day). The voice says them out loud, so a claim the data no
// longer supports stops the film and names the line, instead of airing it. Script: docs/stories/solana-stories-scripts.md
// (local only). Facts the API doesn't carry are pinned below with their sources.

import type { SolanaHistoryData } from '../../../../../shared/types.ts';

const DAY_MS = 86_400_000;

/**
 * The news the film's alerts carry, each on its day: pump.fun launched (Jan 19 2024, Wikipedia); just over 75% of
 * Solana's non-vote transactions failed (Apr 4 2024, Dune via Cointelegraph), and Helius CEO Mert Mumtaz said "about
 * 95% of this entire graph is bots that have failed in arbitrage attempts" (Apr 4 2024, The Defiant); the first
 * congestion fix was recommended for mainnet's validators (Apr 15 2024, The Block).
 */
export const NEWS = {
  pumpFun: '2024-01-19',
  failed: '2024-04-04',
  fix: '2024-04-15',
} as const;
/** "Within six months, there were over a million": pump.fun passed 1.18M coins by Jul 1 2024 (The Block, from Dune). */
export const PUMP = { coins: 1_180_000, by: '2024-07-01' } as const;
/** "Three out of every four cars … made the trip for nothing": just over 75% failed on Apr 4 2024. */
export const FAILED_SHARE = 0.75;

export interface Story {
  dataDate: string;
  /** Solana's DEX volume a day, as a 7-day mean, keyed by day: the traffic on the road. */
  traffic: (day: string) => number;
  /** The busiest 7-day mean from Dec 2023 to Jun 2024, and its day: the noon road, at its fullest. */
  busiest: { day: string; usd: number };
  inspect: Record<string, unknown>;
}

export class StoryError extends Error {}

function need(ok: unknown, line: string, claim: string): asserts ok {
  if (!ok) throw new StoryError(`The data no longer supports the line “${line}”: ${claim}`);
}

const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayAfter = (start: string, i: number) => isoDay(ms(start) + i * DAY_MS);
const monthsBetween = (a: string, b: string) => (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7));

export function buildStory(h: SolanaHistoryData): Story {
  const maxOf = (rows: [string, number][]) => rows.reduce((a, r) => (r[1] > a[1] ? r : a));
  const minOf = (rows: [string, number][]) => rows.reduce((a, r) => (r[1] < a[1] ? r : a));

  const factory = 'Within six months, there were over a million.';
  need(PUMP.coins > 1e6 && monthsBetween(NEWS.pumpFun, PUMP.by) <= 6, factory, `pump.fun had ${PUMP.coins} coins by ${PUMP.by}, from ${NEWS.pumpFun}.`);

  const dex = h.dex.usd.map((usd, i) => [dayAfter(h.dex.start, i), usd] as [string, number]);
  const months = new Map<string, number>();
  for (const [d, usd] of dex) months.set(d.slice(0, 7), (months.get(d.slice(0, 7)) ?? 0) + usd);
  // Whole months only: the first covered month starts mid-month, and the last may not be over.
  const whole = [...months].filter(([m]) => m > h.dex.start.slice(0, 7) && m < h.dataDate.slice(0, 7));
  const record = 'Monthly trading on Solana rose more than a hundredfold from its late-2022 low.';
  const [lowMonth, lowUsd] = minOf(whole.filter(([m]) => m < '2024-03'));
  const highUsd = months.get('2024-03') ?? 0;
  need(lowMonth === '2022-12', record, `the quietest month before March 2024 was ${lowMonth}.`);
  need(highUsd / lowUsd > 100, record, `March 2024 carried ${(highUsd / lowUsd).toFixed(0)}× its ${lowMonth}.`);
  need(maxOf(whole.filter(([m]) => m >= '2024-01' && m <= '2024-06'))[0] === '2024-03', record, 'March, the noon road, was the busiest month of the first half of 2024.');

  const jam = 'One day, three out of every four cars that got on made the trip for nothing.';
  need(Math.round(FAILED_SHARE * 4) === 3, jam, `${FAILED_SHARE * 100}% of the trips failed on ${NEWS.failed}.`);

  const mean7 = new Map<string, number>();
  for (let i = 0; i < dex.length; i++) {
    const w = dex.slice(Math.max(0, i - 6), i + 1);
    mean7.set(dex[i][0], w.reduce((s, [, v]) => s + v, 0) / w.length);
  }
  const traffic = (day: string) => mean7.get(day) ?? 0;
  const [busiestDay, busiestUsd] = maxOf([...mean7].filter(([d]) => d >= '2023-12-01' && d <= '2024-06-30'));
  need(busiestUsd > 0 && busiestDay.startsWith('2024-03'), 'the traffic', `the road's busiest week from Dec 2023 to Jun 2024 ended ${busiestDay}, in the noon road's March.`);

  return {
    dataDate: h.dataDate,
    traffic,
    busiest: { day: busiestDay, usd: busiestUsd },
    inspect: {
      dataDate: h.dataDate,
      dexVolumeLowMonth: { month: lowMonth, usd: lowUsd },
      dexVolumeMarch2024: { month: '2024-03', usd: highUsd },
      timesAsMuch: Math.round((highUsd / lowUsd) * 10) / 10,
      busiestWeekDec2023ToJun2024: { day: busiestDay, usd: Math.round(busiestUsd) },
      news: { ...NEWS, pumpFun: { day: NEWS.pumpFun, ...PUMP }, failedShare: FAILED_SHARE },
    },
  };
}
