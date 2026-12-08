// Ep 5, Wall Street Moves In: the narration's claims, checked against one /api/stories/solana snapshot (SOL's daily market
// cap from CoinGecko, Solana's daily DEX volume from DeFiLlama). The voice says them out loud, so a claim the data no
// longer supports stops the film and names the line, instead of airing it. The road's traffic is turnover (a day's DEX
// volume over SOL's market cap) on Ep 4's scale, so the road runs on from April 2025 as Ep 4 left it. Script:
// docs/stories/solana-stories-scripts.md (local only). Facts the API doesn't carry are pinned below with their sources.

import type { SolanaHistoryData } from '../../../../../shared/types.ts';

const DAY_MS = 86_400_000;

/**
 * The news the film carries, each on its day. Janover (Nasdaq) bought its first SOL for its treasury (Apr 10 2025, The
 * Block) and renamed itself DeFi Development Corp. (Apr 22, Decrypt); Upexi (Nasdaq) raised $100M for a SOL treasury
 * (Apr 21, Decrypt). Anatoly Yakovenko and Max Resnick's "The Path to Decentralized Nasdaq" ends "Solana was created to
 * outcompete Nasdaq" (May 8, Anza). Forward Industries held 6,822,000 SOL, the largest SOL treasury (Sep 15, The Block).
 * Over $19B of leveraged positions were force-closed in 24 hours (Oct 10 to 11, Coinglass via Decrypt and CoinGecko),
 * mostly off Solana. Bitwise's spot SOL ETF opened on the NYSE (Oct 28) and US spot SOL ETFs took in money 20 trading
 * days in a row to Nov 24 (The Block, Nov 25). J.P. Morgan arranged a US commercial paper issue for Galaxy on Solana (Dec
 * 11, J.P. Morgan).
 */
export const NEWS = {
  janover: '2025-04-10',
  renamed: '2025-04-22',
  upexi: '2025-04-21',
  essay: '2025-05-08',
  forward: '2025-09-15',
  crash: '2025-10-10',
  funds: '2025-10-28',
  streakEnd: '2025-11-24',
  jpm: '2025-12-11',
} as const;
/** US spot SOL ETFs' run of days with money in, Oct 28 to Nov 24 2025 (The Block). */
export const STREAK_DAYS = 20;
/** The leveraged positions force-closed on Oct 10 to 11 2025: over $19B, the most ever (Coinglass, via Decrypt). */
const FORCE_CLOSED_USD = 19e9;
/**
 * The vaults' SOL as each stack stops in September: Forward Industries 6,822,000 on Sep 15 (The Block); DeFi
 * Development 2,564,212 on Oct 2, its last count before the crash (Decrypt); Upexi about 2,018,000 on Sep 10 (The
 * Block). The stacks are drawn at these heights, one coin a SOL_PER_COIN.
 */
export const HOLDINGS = { forward: 6_822_000, defi: 2_564_212, upexi: 2_018_000 } as const;
export const SOL_PER_COIN = 600_000;
/** Each treasury's own first count after the crash: Forward 6,910,568 on Nov 15 (Business Wire), DeFi Development
 *  2,609,829 on Nov 9 (its Q3 release), Upexi 2,106,989 on Oct 31 (The Block). None sold. */
const HOLDINGS_AFTER = { forward: 6_910_568, defi: 2_609_829, upexi: 2_106_989 } as const;

export interface Story {
  dataDate: string;
  /** The road's traffic: Solana's DEX volume over SOL's market cap, as a 7-day mean centred on the day. */
  traffic: (day: string) => number;
  /** The same for one day alone (the gale night's own). */
  trafficDay: (day: string) => number;
  /** A whole month's mean a day (`YYYY-MM`). */
  trafficMonth: (month: string) => number;
  /** A normal day before the crash: the mean of the 30 days before Oct 10 2025. */
  trafficNormal: number;
  /** Ep 4's scale: the TRUMP weekend's busiest week, which packed the road. */
  trafficMax: number;
  /** Coins in each vault once its stack stops. */
  coins: { forward: number; defi: number; upexi: number };
  inspect: Record<string, unknown>;
}

export class StoryError extends Error {}

function need(ok: unknown, line: string, claim: string): asserts ok {
  if (!ok) throw new StoryError(`The data no longer supports the line “${line}”: ${claim}`);
}

/** The narration's lines, as the voice says them. */
const LINE = {
  hook: 'Companies on the stock market were filling their vaults with SOL, not to trade it but to keep it.',
  anatoly: 'Solana’s co-founder, Anatoly Yakovenko, wrote that it was made to outcompete Nasdaq.',
  tenant: 'The largest tenant yet arrived in September.',
  crash: 'On October 10th, crypto crashed: $19 billion of bets, force-closed in a day.',
  funds: 'None of the big vaults sold, and before the month was out, new SOL funds opened: money flowed in 20 days in a row.',
  bank: 'And JPMorgan, America’s biggest bank, brought a company’s debt right onto the road.',
} as const;

type Row = readonly [string, number];
const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayAfter = (start: string, i: number) => isoDay(ms(start) + i * DAY_MS);
const between = (rows: readonly Row[], a: string, b: string) => rows.filter(([d]) => d >= a && d <= b);
const meanOf = (rows: readonly Row[]) => rows.reduce((s, [, x]) => s + x, 0) / Math.max(1, rows.length);
const pct = (x: number) => `${(x * 100).toFixed(2)}%`;
/** Weekdays from a to b, both counted: the US stock market's trading days, in a span with no market holiday. */
function weekdays(a: string, b: string): number {
  let n = 0;
  for (let t = ms(a); t <= ms(b); t += DAY_MS) if (new Date(t).getUTCDay() % 6 !== 0) n++;
  return n;
}

/** The pinned facts behind each line, so a mistaken edit stops the film at the line it would make wrong. */
function checkPinned(): void {
  need([NEWS.janover, NEWS.renamed, NEWS.upexi].every((d) => d.startsWith('2025-04')), LINE.hook, 'DeFi Development (then Janover) and Upexi set up their SOL treasuries in April 2025.');
  need(NEWS.essay === '2025-05-08', LINE.anatoly, '“The Path to Decentralized Nasdaq” is dated May 8, 2025.');
  need(NEWS.forward.startsWith('2025-09') && HOLDINGS.forward > HOLDINGS.defi && HOLDINGS.forward > HOLDINGS.upexi, LINE.tenant, 'Forward Industries held the most SOL of the three treasuries by Sep 15, 2025.');
  need(NEWS.crash === '2025-10-10' && Math.floor(FORCE_CLOSED_USD / 1e9) === 19, LINE.crash, 'Over $19B of leveraged positions were force-closed on Oct 10 to 11, 2025.');
  for (const k of Object.keys(HOLDINGS) as (keyof typeof HOLDINGS)[]) need(HOLDINGS_AFTER[k] >= HOLDINGS[k], LINE.funds, `${k}’s first count after the crash shows as much SOL as before it, or more.`);
  need(NEWS.funds > NEWS.crash && NEWS.funds.startsWith('2025-10'), LINE.funds, 'The first new spot SOL fund opened on Oct 28, 2025: after the crash, before the month was out.');
  need(weekdays(NEWS.funds, NEWS.streakEnd) === STREAK_DAYS, LINE.funds, `${NEWS.funds} to ${NEWS.streakEnd} is ${STREAK_DAYS} trading days.`);
  need(NEWS.jpm === '2025-12-11', LINE.bank, 'J.P. Morgan issued Galaxy’s commercial paper on Solana on Dec 11, 2025.');
}

export function buildStory(h: SolanaHistoryData): Story {
  checkPinned();
  const capOf = new Map(h.sol.usd.map((usd, i) => [dayAfter(h.sol.start, i), usd] as const));
  const dollars: Row[] = h.dex.usd.map((usd, i) => [dayAfter(h.dex.start, i), usd] as const).filter(([d]) => (capOf.get(d) ?? 0) > 0);
  const turnover: Row[] = dollars.map(([d, usd]) => [d, usd / capOf.get(d)!] as const);
  const dayOf = new Map(turnover);
  const month = (m: string) => {
    const r = turnover.filter(([d]) => d.startsWith(m));
    return m < h.dataDate.slice(0, 7) && r.length >= 28 ? meanOf(r) : 0;
  };

  // The gale night: the road traded about twice a normal day, so its traffic doubles in the picture.
  const before = (rows: readonly Row[]) => meanOf(between(rows, isoDay(ms(NEWS.crash) - 30 * DAY_MS), isoDay(ms(NEWS.crash) - DAY_MS)));
  const galeDay = dayOf.get(NEWS.crash) ?? 0;
  const ratios = { turnover: galeDay / before(turnover), dollars: (new Map(dollars).get(NEWS.crash) ?? 0) / before(dollars) };
  for (const [how, r] of Object.entries(ratios)) need(r >= 1.8 && r <= 3.2, LINE.crash, `Solana’s DEX traded about twice a normal day on ${NEWS.crash} in ${how} (${r.toFixed(2)}× the 30 days before), as the road shows.`);

  const coins = {
    forward: Math.round(HOLDINGS.forward / SOL_PER_COIN),
    defi: Math.round(HOLDINGS.defi / SOL_PER_COIN),
    upexi: Math.round(HOLDINGS.upexi / SOL_PER_COIN),
  };

  const mean7 = new Map<string, number>();
  for (let i = 0; i < turnover.length; i++) mean7.set(turnover[i][0], meanOf(turnover.slice(Math.max(0, i - 3), i + 4)));
  const traffic = (day: string) => mean7.get(day) ?? 0;
  const trafficMax = Math.max(...[...mean7].filter(([d]) => d >= '2025-01-01' && d <= '2025-01-31').map(([, v]) => v));
  const scenes = {
    april: [month('2025-04'), LINE.hook],
    essay: [traffic(NEWS.essay), LINE.anatoly],
    forward: [traffic(NEWS.forward), LINE.tenant],
    normal: [before(turnover), LINE.crash],
    gale: [galeDay, LINE.crash],
    funds: [traffic(NEWS.funds), LINE.funds],
    november: [month('2025-11'), LINE.funds],
    december: [traffic(NEWS.jpm), LINE.bank],
  } as const;
  for (const [scene, [v, line]] of Object.entries(scenes)) need(v > 0, line, `DeFiLlama has Solana’s DEX volume for the ${scene} scene.`);
  need(trafficMax > galeDay, LINE.crash, 'The TRUMP weekend’s busiest week stays the busiest the road has carried.');

  return {
    dataDate: h.dataDate,
    traffic,
    trafficDay: (day: string) => dayOf.get(day) ?? 0,
    trafficMonth: month,
    trafficNormal: scenes.normal[0],
    trafficMax,
    coins,
    inspect: {
      dataDate: h.dataDate,
      gale: ratios,
      traffic: Object.fromEntries(Object.entries(scenes).map(([k, [v]]) => [k, pct(v)])),
      trafficMax: pct(trafficMax),
      holdings: HOLDINGS,
      holdingsAfter: HOLDINGS_AFTER,
      coins,
      news: { ...NEWS, streakDays: STREAK_DAYS },
    },
  };
}
