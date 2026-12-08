// Ep 7, Every King Falls: the narration's claims, checked against one /api/stories/history snapshot. The voice says
// them out loud, so a claim the data no longer supports stops the film and names the line, instead of airing it.
// Script: docs/stories/solana-stories-scripts.md (local only). Launch times the API doesn't carry are pinned below
// from the research dossier (docs/research/memecoin-history-2026-12-05.md §3).

import type { MemeHistoryData } from '../../../../../shared/types.ts';

const DAY_MS = 86_400_000;
const CLUB_USD = 1e9;

const ID = {
  samo: 'samoyedcoin',
  bonk: 'bonk',
  wif: 'dogwifcoin',
  bome: 'book-of-meme',
  trump: 'official-trump',
  pengu: 'pudgy-penguins',
} as const;

/** Where each rush to $1B starts: BONK's airdrop (Decrypt), then each coin's first onchain pool (GeckoTerminal). */
const LAUNCH = {
  bonk: '2022-12-25T00:00:00Z',
  wif: '2023-11-20T20:10:04Z',
  bome: '2024-03-14T07:25:00Z',
  trump: '2025-01-18T02:07:00Z',
} as const;

/**
 * The news the film's alerts carry, each on its day (US dates): WIF's fans finished raising $690K for a Las Vegas Sphere
 * ad (Mar 13 2024, CoinDesk); Donald Trump launched TRUMP (LAUNCH.trump is 9:07 pm Eastern on Jan 17), three days
 * before his Jan 20 inauguration; Melania Trump launched MELANIA two days later, the night before it; Argentina's
 * president, Javier Milei, posted LIBRA (Feb 14 2025), which fell 87% in the two hours after its high ($4.56 at 22:44
 * UTC to $0.57; LIBRA/USDC pool minute candles, TRM Labs).
 */
export const NEWS = { sphere: '2024-03-13', trump: '2025-01-17', melania: '2025-01-19', libra: '2025-02-14' } as const;

/** Solana's daily DEX volume, from its record day to a month later (DeFiLlama /overview/dexs/solana, dossier §3). */
export const DEX_VOLUME = { fromUsd: 38.64e9, fromDay: '2025-01-18', toUsd: 4.71e9, toDay: '2025-02-17' } as const;

export interface ClubCoin {
  coinId: string;
  symbol: string;
  peakUsd: number;
  nowUsd: number;
}

export interface Story {
  dataDate: string;
  /** The eleven coins whose hourly market cap reached $1B, by peak time. */
  club: ClubCoin[];
  samoPeak: number;
  wifPeak: number;
  trumpPeak: number;
  /** Time from launch to the first $1B hour, and in calendar days (launch day to $1B day) for the labels. */
  rush: { bonkDays: number; wifDays: number; bomeDays: number; trumpHours: number };
  calendarDays: { bonk: number; wif: number; bome: number };
  /** Days since the newest coin first reached $1B, and that day (YYYY-MM-DD). */
  droughtDays: number;
  newestDay: string;
  today: { symbol: string; usd: number; kind: 'penguin' | 'coin' };
  rival: { symbol: string; usd: number; kind: 'penguin' | 'coin' };
  inspect: Record<string, unknown>;
}

export class StoryError extends Error {}

function need(ok: unknown, line: string, claim: string): asserts ok {
  if (!ok) throw new StoryError(`The data no longer supports the line “${line}”: ${claim}`);
}

const ms = (iso: string) => Date.parse(iso);

export function buildStory(h: MemeHistoryData): Story {
  const peak = (id: string) => h.peaks.find((p) => p.coinId === id);
  const firstReign = (id: string) => h.reigns.findIndex((r) => r.coinId === id);
  const club = h.peaks.filter((p) => p.peakUsd >= CLUB_USD).sort((a, b) => a.peakAt.localeCompare(b.peakAt));

  const hook = 'The internet crowned a dog. Then another dog. Then a dog in a knitted hat';
  need(h.reigns[0]?.coinId === ID.samo, hook, 'SAMO is the first #1 on record.');
  need(firstReign(ID.bonk) > 0 && firstReign(ID.wif) > firstReign(ID.bonk), hook, 'BONK, then WIF, took the crown after SAMO.');
  const samo = peak(ID.samo);
  need(samo && samo.peakUsd < CLUB_USD, hook, 'SAMO never reached $1B, so it stays out of the eleven.');
  const wif = peak(ID.wif);
  need(wif && wif.peakUsd >= 4.5e9 && wif.peakUsd < 5e9, 'worth almost five billion dollars', 'WIF peaked between $4.5B and $5B.');

  need(club.length === 11, 'On Solana, eleven have reached a billion dollars', `the club has ${club.length} coins.`);
  const fallen = club.every((p) => p.nowUsd < p.peakUsd * 0.1);
  need(fallen, 'Every one has since lost over ninety percent', 'each coin is below 10% of its peak.');

  const days = (id: keyof typeof LAUNCH) => {
    const p = peak(ID[id]);
    need(p?.first1bAt, 'Watch how fast that loop can spin',`${id.toUpperCase()} has a first $1B hour.`);
    return (ms(p.first1bAt) - ms(LAUNCH[id])) / DAY_MS;
  };
  const rush = { bonkDays: days('bonk'), wifDays: days('wif'), bomeDays: days('bome'), trumpHours: days('trump') * 24 };
  const calendar = (id: 'bonk' | 'wif' | 'bome') => Math.round((ms(peak(ID[id])!.first1bAt!.slice(0, 10)) - ms(LAUNCH[id].slice(0, 10))) / DAY_MS);
  const calendarDays = { bonk: calendar('bonk'), wif: calendar('wif'), bome: calendar('bome') };
  need(rush.bonkDays >= 330 && rush.bonkDays < 365, 'The dog with the bat took almost a year', `${rush.bonkDays.toFixed(0)} days.`);
  need(rush.wifDays >= 85 && rush.wifDays <= 110, 'The dog in the hat, three months', `${rush.wifDays.toFixed(0)} days.`);
  need(rush.bomeDays >= 1.5 && rush.bomeDays <= 2.5, 'A book of memes, two days', `${rush.bomeDays.toFixed(1)} days.`);
  need(rush.trumpHours > 0 && rush.trumpHours < 3, 'A billion in under three hours',`${rush.trumpHours.toFixed(1)} hours.`);

  const highest = club.reduce((a, b) => (b.peakUsd > a.peakUsd ? b : a));
  need(highest.coinId === ID.trump, 'It kept going, to nearly fifteen billion', 'TRUMP is the highest any Solana memecoin has gone.');
  need(highest.peakUsd >= 14e9 && highest.peakUsd < 15e9, 'It kept going, to nearly fifteen billion','TRUMP peaked between $14B and $15B.');

  const newest = club.filter((p) => p.first1bAt).reduce((a, b) => (b.first1bAt! > a.first1bAt! ? b : a));
  const droughtDays = Math.floor((ms(h.generatedAt) - ms(newest.first1bAt!)) / DAY_MS);
  need(droughtDays >= 600 && droughtDays < 730, 'In almost two years, no new Solana memecoin has reached a billion', `${droughtDays} days.`);

  const today = 'Today, a penguin and that same gold coin take turns wearing the crown';
  const pengu = peak(ID.pengu);
  const trump = peak(ID.trump);
  need(pengu && trump && (h.today.coinId === ID.pengu || h.today.coinId === ID.trump), today, 'today’s #1 is PENGU or TRUMP.');
  const since = firstReign(ID.pengu);
  need(since > 0 && h.reigns.slice(since).every((r) => r.coinId === ID.pengu || r.coinId === ID.trump), today, 'only PENGU and TRUMP have held #1 for a week since PENGU first took it.');
  const kindOf = (id: string) => (id === ID.pengu ? 'penguin' : 'coin') as 'penguin' | 'coin';
  const rivalPeak = h.today.coinId === ID.pengu ? trump : pengu;

  const story: Story = {
    dataDate: h.dataDate,
    club: club.map((p) => ({ coinId: p.coinId, symbol: p.symbol, peakUsd: p.peakUsd, nowUsd: p.nowUsd })),
    samoPeak: samo.peakUsd,
    wifPeak: wif.peakUsd,
    trumpPeak: highest.peakUsd,
    rush,
    calendarDays,
    droughtDays,
    newestDay: newest.first1bAt!.slice(0, 10),
    today: { symbol: h.today.symbol, usd: h.today.usd, kind: kindOf(h.today.coinId) },
    rival: { symbol: rivalPeak.symbol, usd: rivalPeak.nowUsd, kind: kindOf(rivalPeak.coinId) },
    inspect: {},
  };
  story.inspect = {
    dataDate: h.dataDate,
    club: story.club,
    wifPeakUsd: wif.peakUsd,
    samoPeakUsd: samo.peakUsd,
    trumpPeak: { usd: highest.peakUsd, at: highest.peakAt },
    timeToBillion: {
      BONK: `${rush.bonkDays.toFixed(1)} days from the airdrop (${LAUNCH.bonk})`,
      WIF: `${rush.wifDays.toFixed(1)} days from its first pool (${LAUNCH.wif})`,
      BOME: `${rush.bomeDays.toFixed(2)} days from its first pool (${LAUNCH.bome})`,
      TRUMP: `${rush.trumpHours.toFixed(2)} hours from its first pool (${LAUNCH.trump}) to its first $1B hourly snapshot`,
    },
    newestToBillion: { symbol: newest.symbol, at: newest.first1bAt, daysSince: droughtDays },
    today: h.today,
    trumpPeakOverItsValueToday: highest.peakUsd / trump.nowUsd,
    dexVolume: { ...DEX_VOLUME, source: 'DeFiLlama' },
  };
  return story;
}
