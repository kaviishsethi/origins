// Ep 1, The Fastest Road: the narration's claims, checked against one /api/stories/solana snapshot (SOL's daily market
// cap from CoinGecko). The voice says them out loud, so a claim the data no longer supports stops the film and names the
// line, instead of airing it. Facts the API doesn't carry are pinned below with their sources. Script and sources:
// docs/stories/solana-stories-scripts.md (local only).

import type { SolanaHistoryData } from '../../../../../shared/types.ts';

const DAY_MS = 86_400_000;

/**
 * The news behind the film's alerts, dates and lines, each on its day: Solana's mainnet beta went live (Mar 16 2020,
 * Solana Foundation); Sam Bankman-Fried called it "10,000 times faster" than Ethereum (Jul 27 2020, The Block), the
 * cheering behind "one of Solana's loudest fans"; Circle's USDC came to Solana (Oct 21 2020, The Block); its first big
 * cartoon-ape collection, Degenerate Ape Academy, sold out (Aug 15 2021, Decrypt), the story's date as the apes' shop
 * opens; Solana halted
 * for about 17 hours after bots flooded a token sale (Sep 14 2021, Solana Foundation, Decrypt); it halted three more
 * times in 2022 (Apr 30, Jun 1 and Sep 30, Solana's outage reports); FTX halted withdrawals (Nov 8 2022, The Block). The
 * idea came at 4 a.m. "after two coffees and a beer" (Yakovenko on Acquired, Jul 2021); the whitepaper is from Nov 2017.
 * Bankman-Fried's firms held over $1B of SOL: about $1.2B on Alameda's books on Jun 30 2022 (CoinDesk).
 */
export const NEWS = {
  whitepaper: '2017-11-01',
  mainnetBeta: '2020-03-16',
  sbfQuote: '2020-07-27',
  usdc: '2020-10-21',
  apes: '2021-08-15',
  halt: '2021-09-14',
  halts2022: ['2022-04-30', '2022-06-01', '2022-09-30'],
  withdrawals: '2022-11-08',
} as const;

/** The days the hook's drop is measured over: "In four days, SOL lost 60%". */
export const DROP_DAYS = ['2022-11-06', '2022-11-10'] as const;
/** The gold line runs to the end of the episode's story. */
export const STORY_END = '2022-11-30';

export interface Story {
  dataDate: string;
  /** SOL's daily market cap from its first day to STORY_END: [day, usd]. */
  days: [string, number][];
  peak: { day: string; usd: number };
  /** The record before the 2021 halt, and the first day after it above that. */
  oldRecord: { day: string; usd: number };
  record: { day: string; usd: number };
  drop: { from: { day: string; usd: number }; to: { day: string; usd: number } };
  inspect: Record<string, unknown>;
}

export class StoryError extends Error {}

function need(ok: unknown, line: string, claim: string): asserts ok {
  if (!ok) throw new StoryError(`The data no longer supports the line “${line}”: ${claim}`);
}

const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const b = (usd: number) => `$${(usd / 1e9).toFixed(2)}B`;

export function buildStory(h: SolanaHistoryData): Story {
  const all = h.sol.usd.map((usd, i) => [isoDay(ms(h.sol.start) + i * DAY_MS), usd] as [string, number]);
  const days = all.filter(([d, usd]) => d <= STORY_END && usd > 0);
  const on = (day: string) => days.find(([d]) => d === day);
  const maxOf = (rows: [string, number][]) => rows.reduce((a, r) => (r[1] > a[1] ? r : a));
  need(days.length > 900 && days[days.length - 1][0] === STORY_END, 'the gold line', `CoinGecko has SOL’s market cap from 2020 to ${STORY_END}.`);

  const hook = 'Solana grew to be worth $77 billion.';
  const [peakDay, peakUsd] = maxOf(days);
  need(Math.round(peakUsd / 1e9) === 77, hook, `SOL’s highest market cap to ${STORY_END} was ${b(peakUsd)} (${peakDay}).`);
  need(peakDay.startsWith('2021-11'), hook, `the peak fell in ${peakDay.slice(0, 7)}, not November 2021.`);

  const record = 'Weeks later, the gold line hit a record anyway.';
  const [oldDay, oldUsd] = maxOf(days.filter(([d]) => d < NEWS.halt));
  const after = days.find(([d, usd]) => d > NEWS.halt && usd > oldUsd);
  need(after, record, `SOL passed its pre-halt record of ${b(oldUsd)} (${oldDay}) after ${NEWS.halt}.`);
  const weeks = (ms(after[0]) - ms(NEWS.halt)) / (7 * DAY_MS);
  need(weeks >= 2 && weeks <= 8, record, `the first close above ${b(oldUsd)} came ${weeks.toFixed(1)} weeks after the halt.`);

  const drop = 'In four days, SOL lost 60%.';
  const from = on(DROP_DAYS[0]);
  const to = on(DROP_DAYS[1]);
  need(from && to, drop, `CoinGecko has SOL’s market cap on ${DROP_DAYS.join(' and ')}.`);
  const lost = 1 - to[1] / from[1];
  need(lost >= 0.6 && lost < 0.65, drop, `SOL went from ${b(from[1])} to ${b(to[1])}, ${(lost * 100).toFixed(1)}% down.`);

  const story: Story = {
    dataDate: h.dataDate,
    days,
    peak: { day: peakDay, usd: peakUsd },
    oldRecord: { day: oldDay, usd: oldUsd },
    record: { day: after[0], usd: after[1] },
    drop: { from: { day: from[0], usd: from[1] }, to: { day: to[0], usd: to[1] } },
    inspect: {},
  };
  story.inspect = {
    dataDate: h.dataDate,
    solPeak: story.peak,
    recordBeforeTheHalt: story.oldRecord,
    firstRecordAfterTheHalt: { ...story.record, weeksAfter: Math.round(weeks * 10) / 10 },
    ftxWeek: { ...story.drop, lostPct: Math.round(lost * 1000) / 10 },
    news: NEWS,
  };
  return story;
}
