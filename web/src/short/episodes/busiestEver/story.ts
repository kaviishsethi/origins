// Ep 6, Busiest Ever: the narration's claims, checked before the film plays. The voice says them out loud, so a claim
// the pinned figures no longer support stops the film and names the line, instead of airing it. No claim rests on SOL's
// price (the run says a price drop only in Eps 1 and 7); the /api/stories/solana snapshot gives the data's date. The
// road's traffic is trips, not trading: each scene's vehicles are Solana's non-vote transactions in its month on the
// broad count (failed ones included: each was still carried), pinned below with their sources, since the API doesn't
// carry them. Script: docs/stories/solana-stories-scripts.md (local only).

import type { SolanaHistoryData } from '../../../../../shared/types.ts';

const DAY_MS = 86_400_000;

/**
 * The news the film carries, each on its day. Western Union's USDPT, issued by Anchorage Digital Bank, went live on
 * Solana (May 4 2026, The Block). Solana's weekly non-vote transactions passed a billion for the first time in the week
 * to Jul 6 2026 (Blockworks via Solana Compass). SIMD-0286 raised the block compute limit from 60M to 100M units on
 * Jul 29 (same source). A routing bug at one hosting provider took 28.83% of staked SOL offline on Aug 12; finality
 * stops past 33.34% (Decrypt). Alpenglow replaced TowerBFT on mainnet on Oct 21 (The Block). Solana's last outage before
 * 2026 was on Feb 6 2024 (Solana Status, as Ep 4 pins it); its mainnet kept its "beta" label until Nov 16 2026
 * (Decrypt), which Ep 7 tells.
 */
export const NEWS = {
  westernUnion: '2026-05-04',
  billionWeek: '2026-07-06',
  widened: '2026-07-29',
  glitch: '2026-08-12',
  alpenglow: '2026-10-21',
  lastHalt: '2024-02-06',
  betaDropped: '2026-11-16',
} as const;

/**
 * Each scene's month of non-vote transactions on the broad count, the film's vehicle counts: February 3.40B (Solana,
 * State of Solana February 2026; The Block's monthly data agrees); May about 3.0B, April and May's average, since no broad
 * count for May alone is published: Q2's 9.8B (Blockworks, Solana Token Holder Report Q2 2026) less June's 3.77B
 * (OurCryptoTalk, from Blockworks); July 4.20B (Solana Compass); August 5.218B, the record month (Blockworks via
 * Cryptometer; Solana Compass rounds it to 5.2B); October 4.99B (Solana Compass, Dec 3 2026).
 */
export const COUNTS = {
  feb: 3.4e9,
  may: (9.8e9 - 3.77e9) / 2,
  jul: 4.2e9,
  aug: 5.218e9,
  oct: 4.99e9,
} as const;
export type Month = keyof typeof COUNTS;

/** February 2026's stablecoin volume on Solana, about $650B (Grayscale, from Allium data, via The Block): a flow, each
 *  dollar counted every time it crosses. */
export const DOLLARS_FEB = 650e9;
/** The first week of more than a billion non-vote transactions, ending Jul 6 2026 (Blockworks via Solana Compass). */
export const WEEK = { ending: NEWS.billionWeek, trips: 1e9 } as const;
/** The block compute limit before and after SIMD-0286, and the deck's lanes before and after July 29. */
export const CU = { before: 60e6, after: 100e6 } as const;
export const LANES = { before: 3, after: 5 } as const;
/** August's failed transactions on the broad count (2.19B of its 5.218B), drawn in every scene as Ep 3's grey bot boxes
 *  at that share, the only month's share pinned. */
export const FAILED_AUG = 2.19e9;
/** The near miss: the share of stake the glitch took offline, the share past which the chain stops finalizing (Decrypt),
 *  and the share Alpenglow stays live with unresponsive (Anza's 20+20 resilience: Solana, Chainstack). */
export const STAKE = { offline: 0.2883, stops: 0.3334, alpenglow: 0.4 } as const;
/** The booths: 24; seven hang from the hut that goes dark; the line is painted after the eighth; nine dim in October. */
export const BOOTHS = { all: 24, dark: 7, line: 8, dim: 9 } as const;

export interface Story {
  dataDate: string;
  counts: Record<Month, number>;
  /** The share of each scene's traffic drawn as bot boxes. */
  botShare: number;
  /** The board's count of days without a stop at the close (OCT 2026; it stays out of frame). */
  daysWithoutStop: number;
  inspect: Record<string, unknown>;
}

export class StoryError extends Error {}

function need(ok: unknown, line: string, claim: string): asserts ok {
  if (!ok) throw new StoryError(`The data no longer supports the line “${line}”: ${claim}`);
}

const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const month = (day: string) => day.slice(0, 7);
const bn = (x: number) => `${(x / 1e9).toFixed(3)}B`;

export function buildStory(h: SolanaHistoryData): Story {
  // The hook: February's stablecoin volume, the corner's FEB 2026.
  const hook = 'In one month, 650 billion digital dollars crossed Solana.';
  need(Math.round(DOLLARS_FEB / 1e9) === 650, hook, `February 2026’s stablecoin volume was $${(DOLLARS_FEB / 1e9).toFixed(0)}B.`);
  need(month(NEWS.westernUnion) > '2026-02', 'Next came Western Union, with a dollar of its own.', 'Western Union’s dollar went live after February.');

  // The billion-trip week: in July, the corner's JUL, and above July's weekly average on the same count.
  const week = 'For the first time, a billion trips hit the road in a week.';
  need(WEEK.trips >= 1e9 && month(WEEK.ending) === '2026-07', week, `The first billion-trip week ended ${WEEK.ending}.`);
  const overAverage = WEEK.trips / ((COUNTS.jul * 7) / 31);
  need(overAverage >= 1 && overAverage <= 1.3, week, `A billion trips is ${overAverage.toFixed(2)}× July’s weekly average, a peak week on July’s count.`);

  // The widening: three lanes to five is the block limit's 60M to 100M compute units; August's count beat July's.
  const wider = 'The road got wider, and the traffic grew into it.';
  need(Math.abs(CU.after / CU.before - LANES.after / LANES.before) < 1e-9, wider, `Five lanes for three is ${CU.after / 1e6}M compute units for ${CU.before / 1e6}M.`);
  need(month(NEWS.widened) === '2026-07' && COUNTS.aug > COUNTS.jul, wider, 'The limit rose in July, and August’s count beat July’s.');

  // The summer's peak: August, the busiest month on the broad count (and the title's "busiest ever"). The road fills by
  // half again from February to August and runs a little quieter in May; the picture shows it, the voice doesn't say it.
  const peak = 'At the summer’s peak, a glitch at one hosting company';
  need(Object.values(COUNTS).every((c) => c <= COUNTS.aug), peak, 'August 2026 carried the most non-vote transactions of the film’s months.');
  need(month(NEWS.glitch) === '2026-08', peak, 'The glitch was in August, the busiest month.');
  const growth = COUNTS.aug / COUNTS.feb;
  need(growth >= 1.4 && growth <= 1.65 && COUNTS.may < COUNTS.feb, 'At its busiest ever', `The road fills ${growth.toFixed(2)}× from February to August, and May runs quieter than February.`);

  // The near miss: 29%, just short of the third that stops agreement; seven of 24 lamps, the line after the eighth.
  const rule = 'But if a third of the guards’ votes went missing, the rest couldn’t agree on anything.';
  const miss = 'knocked out 29%: just short of a third.';
  need(Math.round(STAKE.offline * 100) === 29, miss, `The glitch took ${(STAKE.offline * 100).toFixed(2)}% of stake offline.`);
  need(STAKE.offline < STAKE.stops && Math.round(STAKE.stops * 3) === 1, miss, `${(STAKE.offline * 100).toFixed(2)}% is short of the ${(STAKE.stops * 100).toFixed(2)}% that stops finality.`);
  need(Math.abs(BOOTHS.dark / BOOTHS.all - STAKE.offline) < 0.01, miss, `${BOOTHS.dark} of ${BOOTHS.all} lamps is the share offline.`);
  need(Math.abs(BOOTHS.line / BOOTHS.all - STAKE.stops) < 0.01, rule, `The line after booth ${BOOTHS.line} of ${BOOTHS.all} is a third.`);

  // Alpenglow: nine of 24 lamps is nearly 40%, short of it.
  const glow = 'designed to keep agreeing with nearly 40% of their votes missing.';
  const nine = BOOTHS.dim / BOOTHS.all;
  need(nine < STAKE.alpenglow && STAKE.alpenglow - nine < 0.03 && nine > STAKE.stops, glow, `${BOOTHS.dim} of ${BOOTHS.all} lamps (${(nine * 100).toFixed(1)}%) is nearly 40%, past the old line.`);
  need(month(NEWS.alpenglow) === '2026-10', 'In October, the guards switched to Alpenglow', `Alpenglow went live ${NEWS.alpenglow}.`);
  need(ms(NEWS.betaDropped) > ms(NEWS.alpenglow), 'Yet back where it began, that little sign still said “beta”.', `Mainnet dropped “beta” on ${NEWS.betaDropped}, after October.`);

  // The picture's bot boxes: the failed share of August's count, about two in five.
  const botShare = FAILED_AUG / COUNTS.aug;
  need(botShare > 0.35 && botShare < 0.45, 'the grey bot boxes in the traffic', `${bn(FAILED_AUG)} of August’s ${bn(COUNTS.aug)} failed: about two in five.`);

  const daysWithoutStop = Math.round((ms('2026-10-31') - ms(NEWS.lastHalt)) / DAY_MS);

  return {
    dataDate: h.dataDate,
    counts: { ...COUNTS },
    botShare,
    daysWithoutStop,
    inspect: {
      dataDate: h.dataDate,
      stablecoinVolumeFeb2026: `$${(DOLLARS_FEB / 1e9).toFixed(0)}B`,
      nonVoteTransactions: Object.fromEntries(Object.entries(COUNTS).map(([k, v]) => [k, bn(v)])),
      billionWeek: { ...WEEK, overJulyWeeklyAverage: Number(overAverage.toFixed(3)) },
      computeLimit: { ...CU, lanes: LANES },
      failedShareAug: Number(botShare.toFixed(3)),
      stake: STAKE,
      lamps: BOOTHS,
      news: NEWS,
    },
  };
}
