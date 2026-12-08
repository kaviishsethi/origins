// Ep 2, The Builders Stayed: the narration's claims, checked against one /api/stories/solana snapshot (SOL's daily
// market cap from CoinGecko, Solana's daily DEX volume from DeFiLlama; the film says nothing of SOL's price). The voice says them out loud, so a claim the
// data no longer supports stops the film and names the line, instead of airing it. Script:
// docs/stories/solana-stories-scripts.md (local only). Facts the API doesn't carry are pinned below with their sources.

import type { SolanaHistoryData } from '../../../../../shared/types.ts';

const DAY_MS = 86_400_000;

/**
 * The news the film's alerts carry, each on its day: Bonk launched and airdropped half its supply to Solana's community
 * (Dec 25 2022, Decrypt); Solana was down about 20 hours, its economic activity stopped, until a coordinated validator
 * restart (Feb 25 2023, Solana Status); Helium finished moving its network to Solana, about 991,000 hotspots (Apr 19 2023, Decrypt); the SEC's suit
 * against Binance called SOL a security (Jun 5 2023, The Block); Robinhood said it would drop SOL (Jun 9 2023, The
 * Block); Solana Pay, Solana Labs' payment protocol, launched its Shopify plug-in for USDC (Aug 23 2023, TechCrunch);
 * Visa extended USDC settlement to Solana, paying out to Worldpay and Nuvei (Sep 5 2023, Visa); the $599 Saga sold out
 * in the US once its 30M BONK was worth up to $990 (Dec 15 2023, The Block).
 */
export const NEWS = {
  bonk: '2022-12-25',
  outage: '2023-02-25',
  helium: '2023-04-19',
  sec: '2023-06-05',
  robinhood: '2023-06-09',
  shopify: '2023-08-23',
  visa: '2023-09-05',
  saga: '2023-12-15',
} as const;
export const HELIUM_HOTSPOTS = 991_000;
/** Card fees run 1.5% to 3.5% of a sale; a Solana Pay transaction about $0.00025 (TechCrunch, Aug 23 2023). */
export const CARD_FEE_MAX = 0.035;
export const SOLANA_PAY_USD = 0.00025;
/** Saga's price after its Aug 9 2023 cut (Blockworks), and what its bundled 30M BONK was worth at most (The Block). */
export const SAGA = { usd: 599, bonk: 30e6, bonkUsd: 990 } as const;

export interface Story {
  dataDate: string;
  /** The traffic on the road, keyed by day: Solana's DEX volume over SOL's market cap, as a 7-day mean. */
  traffic: (day: string) => number;
  /** The busiest 7-day mean of Dec 2023, which fills the road. */
  trafficMax: number;
  inspect: Record<string, unknown>;
}

export class StoryError extends Error {}

function need(ok: unknown, line: string, claim: string): asserts ok {
  if (!ok) throw new StoryError(`The data no longer supports the line “${line}”: ${claim}`);
}

const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayAfter = (start: string, i: number) => isoDay(ms(start) + i * DAY_MS);

export function buildStory(h: SolanaHistoryData): Story {
  const sol = h.sol.usd.map((usd, i) => [dayAfter(h.sol.start, i), usd] as [string, number]);

  // The traffic is turnover: a day's DEX volume over SOL's market cap that day, so it measures how much the road was
  // used, not what SOL's price did to the dollars on it.
  const capOf = new Map(sol);
  const turnover: [string, number][] = [];
  for (const [i, usd] of h.dex.usd.entries()) {
    const d = dayAfter(h.dex.start, i);
    const cap = capOf.get(d);
    if (cap) turnover.push([d, usd / cap]);
  }
  // Whole months only, as a mean a day: the first covered month starts mid-month, and the last may not be over.
  const monthly = (days: [string, number][]) => {
    const byMonth = new Map<string, number[]>();
    for (const [d, x] of days) byMonth.set(d.slice(0, 7), [...(byMonth.get(d.slice(0, 7)) ?? []), x]);
    return [...byMonth]
      .filter(([m]) => m > h.dex.start.slice(0, 7) && m < h.dataDate.slice(0, 7))
      .map(([m, xs]) => [m, xs.reduce((s, x) => s + x, 0) / xs.length] as [string, number]);
  };
  const whole = monthly(turnover);
  const dollars = monthly(h.dex.usd.map((usd, i) => [dayAfter(h.dex.start, i), usd]));
  const month = (m: string) => whole.find(([k]) => k === m)?.[1] ?? 0;
  const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
  const musd = (x: number) => `$${(x / 1e6).toFixed(1)}M`;
  // The rush is November's: turnover peaked as holders ran, then the road emptied. October 2022 was already as quiet as
  // December, so the line names the rush, not a drop from before it. The close's "The traders left." restates it.
  const exit = 'When FTX collapsed, Solana’s traders rushed for the exit.';
  const nov22 = month('2022-11');
  const dec22 = month('2022-12');
  const dec23 = month('2023-12');
  need(nov22 > 0 && dec22 > 0, exit, 'DeFiLlama and CoinGecko cover November and December 2022.');
  const around = whole.filter(([m]) => m >= '2022-10' && m <= '2023-11' && m !== '2022-11');
  need(around.length === 13, exit, 'DeFiLlama and CoinGecko cover every month from October 2022 to November 2023.');
  const nextBusiest = around.reduce((a, r) => (r[1] > a[1] ? r : a));
  need(nov22 > nextBusiest[1], exit, `November 2022 turned over more a day (${pct(nov22)}) than any month from October 2022 to November 2023 (next, ${nextBusiest[0]}, ${pct(nextBusiest[1])}).`);
  need(dec22 * 2 < nov22, exit, `December 2022’s turnover (${pct(dec22)} a day) was under half of November’s (${pct(nov22)}).`);
  // And in dollars, so the rush isn't only SOL's falling price shrinking the ratio's denominator. The next November's
  // boom is the film's ending, so the comparison stops at October 2023.
  const usdOf = (m: string) => dollars.find(([k]) => k === m)?.[1] ?? 0;
  const novUsd = usdOf('2022-11');
  const decUsd = usdOf('2022-12');
  const aroundUsd = dollars.filter(([m]) => m >= '2022-10' && m <= '2023-10' && m !== '2022-11');
  need(aroundUsd.length === 12, exit, 'DeFiLlama covers every month from October 2022 to October 2023.');
  const nextUsd = aroundUsd.reduce((a, r) => (r[1] > a[1] ? r : a));
  need(novUsd > nextUsd[1], exit, `November 2022 traded more dollars a day (${musd(novUsd)}) than any month from October 2022 to October 2023 (next, ${nextUsd[0]}, ${musd(nextUsd[1])}).`);
  need(decUsd * 2 < novUsd, exit, `December 2022 traded under half of November’s dollars a day (${musd(decUsd)} against ${musd(novUsd)}).`);

  const quiet = 'And still, the road was quiet.';
  const year = whole.filter(([m]) => m >= '2023-01' && m <= '2023-10');
  need(year.length === 10, quiet, 'DeFiLlama has Solana DEX volume for every month from January to October 2023.');
  const busiest = year.reduce((a, r) => (r[1] > a[1] ? r : a));
  need(busiest[1] < dec23 * 0.4, quiet, `every month from January to October 2023 turned over under 40% of December’s ${pct(dec23)} a day (the busiest, ${busiest[0]}, ${pct(busiest[1])}).`);

  const fill = 'Then the road they’d kept open filled up.';
  need(dec23 > Math.max(...whole.filter(([m]) => m < '2023-12').map(([, v]) => v)), fill, 'December 2023 was the busiest month of Solana DEX turnover yet.');

  const shops = 'Cards took a bite of every sale; Solana took a speck.';
  need(SOLANA_PAY_USD < CARD_FEE_MAX / 100, shops, `a Solana Pay transaction ($${SOLANA_PAY_USD}) is a speck beside a card’s ${CARD_FEE_MAX * 100}% of even a $1 sale.`);
  const saga = 'Then the Bonk it came with was worth more than the phone.';
  need(SAGA.bonkUsd > SAGA.usd, saga, `30M BONK at most $${SAGA.bonkUsd} against the $${SAGA.usd} phone.`);

  const mean7 = new Map<string, number>();
  for (let i = 0; i < turnover.length; i++) {
    const w = turnover.slice(Math.max(0, i - 6), i + 1);
    mean7.set(turnover[i][0], w.reduce((s, [, v]) => s + v, 0) / w.length);
  }
  const traffic = (day: string) => mean7.get(day) ?? 0;
  const trafficMax = Math.max(...[...mean7].filter(([d]) => d >= '2023-12-01' && d <= '2023-12-31').map(([, v]) => v));
  need(trafficMax > 0, fill, 'DeFiLlama has Solana DEX volume for December 2023.');

  return {
    dataDate: h.dataDate,
    traffic,
    trafficMax,
    inspect: {
      dataDate: h.dataDate,
      turnoverADayNov2022: nov22,
      turnoverADayNextBusiestOct2022ToNov2023: { month: nextBusiest[0], turnover: nextBusiest[1] },
      turnoverADayDec2022: dec22,
      dexUsdADayNov2022: novUsd,
      dexUsdADayNextBusiestOct2022ToOct2023: { month: nextUsd[0], usd: nextUsd[1] },
      dexUsdADayDec2022: decUsd,
      turnoverADayBusiestJanToOct2023: { month: busiest[0], turnover: busiest[1] },
      turnoverADayDec2023: dec23,
      trafficMax,
      news: { ...NEWS, heliumHotspots: HELIUM_HOTSPOTS, cardFeeMax: CARD_FEE_MAX, solanaPayUsd: SOLANA_PAY_USD, saga: { day: NEWS.saga, ...SAGA } },
    },
  };
}
