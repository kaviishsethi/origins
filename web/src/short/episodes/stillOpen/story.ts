// Ep 7, Still Open: the narration's claims, checked before the film plays. The voice says them out loud, so a claim the
// data or the pinned sources no longer support stops the film and names the line, instead of airing it. Its one price
// claim rests on CoinGecko's daily market caps; its traffic is trading, from Solana's daily DEX volume (DeFiLlama, from
// Sep 14, 2022), both from /api/stories/solana, whose snapshot also gives the board its count. The halts and the sign
// are pinned below with their sources. Script: docs/stories/solana-stories-scripts.md (local only).

import type { SolanaHistoryData } from '../../../../../shared/types.ts';

const DAY_MS = 86_400_000;

/**
 * The road's halts, each a stop in block production while the label was up, and the news after the last. Dec 4 2020,
 * about 6 h (Solana Foundation, "Mainnet Beta Stall: Postmortem"); Sep 14 2021, 17 h (Solana Status); Apr 30, Jun 1 and
 * Sep 30 2022 (Solana Status, major or critical); Feb 25 2023 (Solana Status); Feb 6 2024, about 5 h, block production
 * resuming after an upgrade to v1.17.20 and a restart by validator operators (Solana Status, mb-020624). Solana
 * Status's feed lists no halt after it. Feb 6 2024 plus 1,000 days is Nov 2 2026 (Crypto Briefing). On Nov 16 2026 the
 * Solana Foundation retired "mainnet beta", crediting Alpenglow and Firedancer (The Block; Decrypt). The idea came at
 * four in the morning in 2017, as Ep 1 has it (Anatoly Yakovenko on Acquired, Jul 2021; the whitepaper is from Nov
 * 2017): "Nine years later" is the data date's year, which the crash line pins to December 2026.
 */
export const NEWS = {
  halts: ['2020-12-04', '2021-09-14', '2022-04-30', '2022-06-01', '2022-09-30', '2023-02-25', '2024-02-06'],
  thousand: '2026-11-02',
  betaDropped: '2026-11-16',
  idea: '2017',
} as const;
/** The crash days on the frost's coast, and the day "The board just added a day" turns to (DEC 4: 1,031 to 1,032). */
export const CRASH = { from: '2026-12-03', to: '2026-12-05', added: '2026-12-04' } as const;
/** The days November's hook traffic averages (Nov 1 to 25, before Thanksgiving week). */
const HOOK_DAYS = { from: '2026-11-01', to: '2026-11-25' } as const;

const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
/** Days from a to b. */
export const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY_MS);
/** The day n days after `day`. */
export const addDays = (day: string, n: number) => iso(ms(day) + n * DAY_MS);
const bn = (x: number) => `$${(x / 1e9).toFixed(2)}B`;

export interface Story {
  dataDate: string;
  /** The board's count at the close: days since the last halt, to the data date. */
  boardToday: number;
  /** Each halt's count, the days since the one before (284, 228, 32, 121, 148, 346). */
  runs: number[];
  /** Trading, in dollars a day, for each scene's traffic. Before Sep 14, 2022 there's no series: `trickle`. */
  trade: {
    hook: number;
    thousand: number;
    sign: number;
    crash: number;
    today: number;
    /** The halts after the series starts: Sep 30 2022, Feb 25 2023, Feb 6 2024. */
    halts: Record<string, number>;
    /** Each month's average, 'YYYY-MM', from Sep 2022 to the data date's month. */
    months: Record<string, number>;
    /** The heaviest month, the scale's top. */
    peak: { month: string; usd: number };
  };
  inspect: Record<string, unknown>;
}

export class StoryError extends Error {}

function need(ok: unknown, line: string, claim: string): asserts ok {
  if (!ok) throw new StoryError(`The data no longer supports the line “${line}”: ${claim}`);
}

/** A daily series' value on a day, or NaN off its ends. */
const on = (s: { start: string; usd: number[] }, day: string) => s.usd[daysBetween(s.start, day)] ?? NaN;
/** A daily series' average over a..b, both included. */
function mean(s: { start: string; usd: number[] }, a: string, b: string): number {
  const n = daysBetween(a, b) + 1;
  let sum = 0;
  for (let i = 0; i < n; i++) sum += on(s, addDays(a, i));
  return sum / n;
}

export function buildStory(h: SolanaHistoryData): Story {
  const last = NEWS.halts[NEWS.halts.length - 1];
  const dexEnd = addDays(h.dex.start, h.dex.usd.length - 1);
  need(h.dataDate >= CRASH.to && dexEnd >= CRASH.to, 'The board just added a day.', `the data runs to ${h.dataDate} (DEX ${dexEnd}); the crash days run to ${CRASH.to}.`);

  // The stops: every halt in order, each run between them the board's climb.
  const runs = NEWS.halts.slice(1).map((d, i) => daysBetween(NEWS.halts[i], d));
  need(runs.every((r) => r > 0) && runs.join() === '284,228,32,121,148,346', 'Early on, Solana’s road kept stopping.', `the runs between halts are ${runs.join(', ')} days.`);

  // A thousand days, then fourteen more.
  need(addDays(last, 1000) === NEWS.thousand, 'A thousand days without a stop.', `${last} plus 1,000 days is ${addDays(last, 1000)}.`);
  need(daysBetween(NEWS.thousand, NEWS.betaDropped) === 14, 'Fourteen days later, the “beta” sign finally came down.', `Nov 2 to Nov 16 is ${daysBetween(NEWS.thousand, NEWS.betaDropped)} days.`);

  // The board's day: 1,031 to 1,032 on Dec 4, and the data date's count at the close.
  const added = daysBetween(last, CRASH.added);
  need(added === 1032 && daysBetween(last, CRASH.from) === 1031, 'The board just added a day.', `Dec 4 is day ${added} since ${last}.`);
  const boardToday = daysBetween(last, h.dataDate);

  // In December SOL's value fell to its lowest since 2023: December's lowest day so far below every day from 2024 on,
  // and the last day lower than it in 2023 ("since 2023", not "in three years": Dec 20, 2023 was lower).
  const crash = 'In December, SOL’s value fell to its lowest since 2023.';
  const dec = h.dataDate.slice(0, 7);
  need(dec === '2026-12', crash, `the data date is ${h.dataDate}, not in December 2026.`);
  let low = Infinity;
  let lowDay = '';
  for (let d = `${dec}-01`; d <= h.dataDate; d = addDays(d, 1)) {
    const v = on(h.sol, d);
    if (v < low) [low, lowDay] = [v, d];
  }
  need(Number.isFinite(low), crash, 'no December market cap in the data.');
  let lower = '';
  for (let d = addDays(`${dec}-01`, -1); d >= h.sol.start; d = addDays(d, -1)) {
    if (on(h.sol, d) < low) {
      lower = d;
      break;
    }
  }
  need(lower.slice(0, 4) === '2023', crash, `December’s low, ${bn(low)} on ${lowDay}, was last undercut on ${lower || 'no day'}.`);

  // The traffic, scene by scene, on one scale: each day's or month's DEX volume.
  const trade = {
    hook: mean(h.dex, HOOK_DAYS.from, HOOK_DAYS.to),
    thousand: on(h.dex, NEWS.thousand),
    sign: on(h.dex, NEWS.betaDropped),
    crash: mean(h.dex, CRASH.from, CRASH.to),
    today: on(h.dex, h.dataDate),
    halts: Object.fromEntries(NEWS.halts.filter((d) => d >= h.dex.start).map((d) => [d, on(h.dex, d)])),
    months: {} as Record<string, number>,
    peak: { month: '', usd: 0 },
  };
  const sums: Record<string, [number, number]> = {};
  h.dex.usd.forEach((v, i) => {
    const m = addDays(h.dex.start, i).slice(0, 7);
    const s = (sums[m] ??= [0, 0]);
    s[0] += v;
    s[1] += 1;
  });
  for (const [m, [s, n]] of Object.entries(sums)) trade.months[m] = s / n;
  for (const [m, v] of Object.entries(trade.months)) if (v > trade.peak.usd) trade.peak = { month: m, usd: v };
  const all = [trade.hook, trade.thousand, trade.sign, trade.crash, trade.today, ...Object.values(trade.halts)];
  need(all.every((v) => Number.isFinite(v) && v > 0), 'the traffic', 'a scene’s day is missing from the DEX series.');
  need(Object.keys(trade.halts).length === 3, 'Early on, Solana’s road kept stopping.', 'the DEX series no longer starts before Sep 30, 2022.');
  // The race's traffic has no steady climb to draw: its heaviest month is early (around January 2025), well above 2026's.
  need(trade.peak.month < '2025-07' && trade.peak.usd > 2 * trade.months['2026-11'], 'After that, it kept going.', `the heaviest month is ${trade.peak.month} (${bn(trade.peak.usd)}).`);

  return {
    dataDate: h.dataDate,
    boardToday,
    runs,
    trade,
    inspect: {
      dataDate: h.dataDate,
      halts: NEWS.halts,
      runs,
      thousandDays: NEWS.thousand,
      betaDropped: NEWS.betaDropped,
      boardToday,
      decemberLow: { day: lowDay, cap: bn(low), lastLower: lower, lastLowerCap: bn(on(h.sol, lower)) },
      dexPerDay: {
        hookNov1to25: bn(trade.hook),
        nov2: bn(trade.thousand),
        nov16: bn(trade.sign),
        crashDec3to5: bn(trade.crash),
        dataDate: bn(trade.today),
        halts: Object.fromEntries(Object.entries(trade.halts).map(([d, v]) => [d, bn(v)])),
        peakMonth: `${trade.peak.month}: ${bn(trade.peak.usd)}`,
      },
    },
  };
}
