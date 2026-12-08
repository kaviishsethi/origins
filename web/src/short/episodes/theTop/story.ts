// Ep 4, The Top: the narration's claims, checked against one /api/stories/solana snapshot (SOL's daily market cap from
// CoinGecko, Solana's daily DEX volume from DeFiLlama). The voice says them out loud, so a claim the data no longer
// supports stops the film and names the line, instead of airing it. Every crowd claim holds twice: as turnover (a day's
// DEX volume over SOL's market cap, what the road's traffic shows) and in dollars. Script:
// docs/stories/solana-stories-scripts.md (local only). Facts the API doesn't carry are pinned below with their sources.

import type { SolanaHistoryData } from '../../../../../shared/types.ts';

const DAY_MS = 86_400_000;

/**
 * The news the film carries, each on its day: the US election (Nov 5 2024); Donald Trump launched TRUMP on Solana (Jan
 * 17 2025), three days before his inauguration (Jan 20); Phantom saw over 8M requests a minute and Coinbase delayed
 * Solana transfers on its own systems (Jan 19 2025, CryptoSlate, Cointelegraph); SOL's all-time high (Jan 19 2025,
 * CoinGecko). Solana's last outage was on Feb 6 2024 (Solana Status), before any of it.
 */
export const NEWS = {
  election: '2024-11-05',
  trump: '2025-01-17',
  inauguration: '2025-01-20',
  strain: '2025-01-19',
  ath: '2025-01-19',
  lastOutage: '2024-02-06',
} as const;
/** SOL's all-time high, intraday, on NEWS.ath (CoinGecko); still the record on Dec 5 2026. */
export const ATH_USD = 293.31;
/** July 2024 on DeFiLlama, whose Solana history starts in Oct 2021: the first month Solana's DEXes traded more than
 *  Ethereum's (Decrypt reported it on Aug 4 2024). Ethereum led again in August and September. */
export const FLIP = { month: '2024-07', solanaUsd: 62.0e9, ethereumUsd: 53.0e9 } as const;

export interface Story {
  dataDate: string;
  /** The traffic on the road, keyed by day: Solana's DEX volume over SOL's market cap, as a 7-day mean centred on the
   *  day, so a scene shows its own week. */
  traffic: (day: string) => number;
  /** The same, as a whole month's mean a day (`YYYY-MM`), for the beats whose lines compare months. */
  trafficMonth: (month: string) => number;
  /** The busiest 7-day mean, the TRUMP weekend's, which packs the road. */
  trafficMax: number;
  inspect: Record<string, unknown>;
}

export class StoryError extends Error {}

function need(ok: unknown, line: string, claim: string): asserts ok {
  if (!ok) throw new StoryError(`The data no longer supports the line “${line}”: ${claim}`);
}

type Row = readonly [string, number];
const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);
const dayAfter = (start: string, i: number) => isoDay(ms(start) + i * DAY_MS);
const between = (rows: readonly Row[], a: string, b: string) => rows.filter(([d]) => d >= a && d <= b);
const peak = (rows: readonly Row[]) => rows.reduce((m, r) => (r[1] > m[1] ? r : m));
const meanOf = (rows: readonly Row[]) => rows.reduce((s, [, x]) => s + x, 0) / rows.length;
const busd = (x: number) => `$${(x / 1e9).toFixed(2)}B`;

export function buildStory(h: SolanaHistoryData): Story {
  const capOf = new Map(h.sol.usd.map((usd, i) => [dayAfter(h.sol.start, i), usd] as const));
  const dollars: Row[] = h.dex.usd.map((usd, i) => [dayAfter(h.dex.start, i), usd] as const).filter(([d]) => (capOf.get(d) ?? 0) > 0);
  const turnover: Row[] = dollars.map(([d, usd]) => [d, usd / capOf.get(d)!] as const);
  /** A whole month's mean a day; the first covered month starts mid-month and the last may not be over. */
  const month = (rows: readonly Row[], m: string) => {
    const r = rows.filter(([d]) => d.startsWith(m));
    return m > h.dex.start.slice(0, 7) && m < h.dataDate.slice(0, 7) && r.length >= 28 ? meanOf(r) : 0;
  };
  const both = [
    ['turnover', turnover],
    ['dollars', dollars],
  ] as const;

  const flip = 'July 2024 was the first month Solana carried more trading than Ethereum.';
  const july = between(dollars, '2024-07-01', '2024-07-31').reduce((s, [, x]) => s + x, 0);
  need(FLIP.solanaUsd > FLIP.ethereumUsd && Math.abs(july / FLIP.solanaUsd - 1) < 0.05, flip, `Solana’s July 2024 DEX volume (${busd(july)} here) matches the pinned ${busd(FLIP.solanaUsd)} that passed Ethereum’s ${busd(FLIP.ethereumUsd)}.`);

  const doubled = 'After the American election, the traffic nearly doubled.';
  const [novT, novU] = both.map(([, rows]) => month(rows, '2024-11') / month(rows, '2024-10'));
  need(novT >= 1.75 && novT < 2.1 && novU >= 1.75, doubled, `November 2024 turned over ${novT.toFixed(2)}× October’s a day (the road’s traffic), and traded ${novU.toFixed(2)}× its dollars.`);

  const trump = 'Three days before his inauguration, Donald Trump launched his own coin on Solana.';
  need(ms(NEWS.inauguration) - ms(NEWS.trump) === 3 * DAY_MS, trump, `TRUMP launched on ${NEWS.trump}; the inauguration was ${NEWS.inauguration}.`);

  const weekend = 'That weekend, the crowd came';
  for (const [how, rows] of both) {
    const top = peak(rows);
    need(top[0] >= '2025-01-17' && top[0] <= '2025-01-20', weekend, `Solana’s busiest day in ${how} (${top[0]}) is the TRUMP weekend’s.`);
  }
  const record = 'and SOL’s price reached its all-time high: $293.';
  const capRows: Row[] = [...capOf].filter(([d]) => d <= NEWS.ath);
  need(peak(capRows)[0] === NEWS.ath && Math.floor(ATH_USD) === 293, record, `SOL’s market value was the highest yet on ${NEWS.ath}, the day its price reached its all-time high, $${ATH_USD} (CoinGecko).`);

  const held = 'The road itself never stopped.';
  need(NEWS.lastOutage < NEWS.trump, held, `Solana’s last outage (${NEWS.lastOutage}) came before the TRUMP weekend.`);

  const gone = 'The crowd did: by March, most of it had gone home.';
  for (const [how, rows] of both) need(month(rows, '2025-03') < 0.5 * month(rows, '2025-01'), gone, `March 2025 was under half as busy a day as January 2025, in ${how}.`);

  const top = 'That’s the thing about the top: you only see it once it’s behind you.';
  for (const [how, rows] of both) {
    const months = [...new Set(rows.map(([d]) => d.slice(0, 7)))].map((m) => [m, month(rows, m)] as const).filter(([, x]) => x > 0);
    const busiest = peak(months);
    need(busiest[0] === '2025-01', top, `January 2025 is the busiest month in ${how} (now ${busiest[0]}).`);
  }

  const mean7 = new Map<string, number>();
  for (let i = 0; i < turnover.length; i++) mean7.set(turnover[i][0], meanOf(turnover.slice(Math.max(0, i - 3), i + 4)));
  const traffic = (day: string) => mean7.get(day) ?? 0;
  const trafficMax = Math.max(...[...mean7].filter(([d]) => d >= '2025-01-01' && d <= '2025-01-31').map(([, v]) => v));

  return {
    dataDate: h.dataDate,
    traffic,
    trafficMonth: (m: string) => month(turnover, m),
    trafficMax,
    inspect: {
      dataDate: h.dataDate,
      julyUsd: july,
      novOverOct: { turnover: novT, dollars: novU },
      marchOverJanuary: Object.fromEntries(both.map(([how, rows]) => [how, month(rows, '2025-03') / month(rows, '2025-01')])),
      trafficMax,
      news: { ...NEWS, athUsd: ATH_USD, flip: FLIP },
    },
  };
}
