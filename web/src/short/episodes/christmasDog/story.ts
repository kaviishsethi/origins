// Ep 1, The Christmas Dog: the narration's claims, checked against one /api/stories/history snapshot. The voice says
// them out loud, so a claim the data no longer supports stops the film and names the line, instead of airing it.
// Script: docs/stories/solana-stories-scripts.md (local only). Facts the API doesn't carry are pinned below from the
// research dossier (docs/research/memecoin-history-2026-12-05.md).

import type { MemeHistoryData } from '../../../../../shared/types.ts';

const DAY_MS = 86_400_000;
const ID = { samo: 'samoyedcoin', bonk: 'bonk' } as const;

/** BONK's airdrop: Christmas Day 2022 (Decrypt, Jan 3 2023). */
export const AIRDROP_DAY = '2022-12-25';
/** The month FTX collapsed, and the week the #1 memecoin fell with it. */
const FTX = { before: '2022-11-01', after: '2022-11-15' } as const;
/**
 * BONK's first CoinGecko daily prices: $9.0e-8 on Dec 29 2022, $3.4e-6 on Jan 4 2023. Its market caps only start on
 * Jan 4, so the newborn BONK is drawn at Jan 4's market cap scaled by that price ratio (Jan 4's circulating supply).
 */
const BONK_PRICE = { first: 9.0e-8, crown: 3.4e-6 } as const;
/**
 * Solana's Saga phone sold out in the US on Dec 15 2023. It cost $599 and came with 30M BONK, worth $971 at BONK's
 * peak hour that day (CoinGecko hourly price; The Block reported $990 and called it an arbitrage).
 */
export const SAGA = { soldOutDay: '2023-12-15', priceUsd: 599, bonkUsd: 971 } as const;
/**
 * The news the film's alerts carry, each on its day: FTX filed for bankruptcy and Sam Bankman-Fried stepped down (Nov 11
 * 2022); he was arrested in the Bahamas on US charges (Dec 12 2022); Coinbase opened BONK trading (Dec 14 2023,
 * Blockworks), then Binance (Dec 15 2023, its listing notice).
 */
export const NEWS = { ftxBankrupt: '2022-11-11', sbfArrested: '2022-12-12', coinbase: '2023-12-14', binance: '2023-12-15' } as const;

export interface Story {
  dataDate: string;
  /** SAMO's 2021 peak: the outline the white dog stands in. */
  samoPeak: number;
  samoPeakDay: string;
  /** SAMO, the #1, before and after FTX, and on Christmas Day. */
  beforeFtx: number;
  afterFtx: number;
  christmas: number;
  /** The newborn BONK, implied from its first prices (see BONK_PRICE). */
  bonkBorn: number;
  /** BONK's first day as #1, and both dogs that day. */
  crownDay: string;
  crown: { bonk: number; samo: number };
  /** The white dog's crown back: the day, and both dogs that day. */
  lullDay: string;
  lull: { bonk: number; samo: number };
  /** BONK's crown back, when the light came back: the day, and both dogs that day. */
  returnDay: string;
  returned: { bonk: number; samo: number };
  /** BONK the day the phone sold out. */
  phoneDayBonk: number;
  /** BONK's first $1B hour (YYYY-MM-DD), and the white dog that day. */
  billionDay: string;
  billionSamo: number;
  inspect: Record<string, unknown>;
}

export class StoryError extends Error {}

function need(ok: unknown, line: string, claim: string): asserts ok {
  if (!ok) throw new StoryError(`The data no longer supports the line “${line}”: ${claim}`);
}

const ms = (day: string) => Date.parse(`${day.slice(0, 10)}T00:00:00Z`);
const daysBetween = (a: string, b: string) => Math.round((ms(b) - ms(a)) / DAY_MS);
const m = (usd: number) => `$${(usd / 1e6).toFixed(2)}M`;

export function buildStory(h: MemeHistoryData): Story {
  const top = (day: string) => {
    const i = daysBetween(h.top.start, day);
    need(i >= 0 && i < h.top.usd.length, 'the #1 line', `the data covers ${day}.`);
    return h.top.usd[i];
  };
  const series = (id: string) => {
    const s = h.crowned.find((c) => c.coinId === id);
    need(s, 'the cast', `${id} has a daily series.`);
    return (day: string) => {
      const i = daysBetween(s.start, day);
      need(i >= 0 && i < s.usd.length, 'the cast', `${s.symbol} has a market cap on ${day}.`);
      return s.usd[i];
    };
  };
  const samoAt = series(ID.samo);
  const bonkAt = series(ID.bonk);
  const peak = (id: string) => h.peaks.find((p) => p.coinId === id);
  const samo = peak(ID.samo);
  const bonk = peak(ID.bonk);
  need(samo && bonk, 'the cast', 'SAMO and BONK are both in the record.');

  const hook = 'This started as a gift. Within a year, it was worth a billion dollars.';
  need(bonk.first1bAt, hook, 'BONK has a first $1B hour.');
  const billionDay = bonk.first1bAt.slice(0, 10);
  need(daysBetween(AIRDROP_DAY, billionDay) < 365, hook, `${daysBetween(AIRDROP_DAY, billionDay)} days from the airdrop to $1B.`);

  const beforeFtx = top(FTX.before);
  const afterFtx = top(FTX.after);
  need(afterFtx < beforeFtx * 0.6, 'and dragged Solana down with it', `the #1 memecoin fell from ${m(beforeFtx)} to ${m(afterFtx)}.`);
  const christmas = top(AIRDROP_DAY);
  need(christmas < 12e6, 'By Christmas, Solana’s biggest memecoin was worth less than twelve million dollars', `${m(christmas)}.`);
  need(h.reigns[0]?.coinId === ID.samo && samo.peakAt < '2022', 'the old king', 'SAMO was the first #1 and peaked in 2021.');
  // The white dog is drawn at its own value on those days, so it has to be the #1 the narration talks about.
  need([FTX.before, FTX.after, AIRDROP_DAY].every((d) => samoAt(d) === top(d)), 'Solana’s biggest memecoin', 'SAMO was #1 through November and on Christmas Day.');

  const firstBonk = h.reigns.findIndex((r) => r.coinId === ID.bonk);
  const reign = h.reigns[firstBonk];
  need(reign && daysBetween(AIRDROP_DAY, reign.start) === 10, 'Ten days later, Bonk was Solana’s biggest memecoin', `BONK first took #1 on ${reign?.start}.`);
  const back = h.reigns[firstBonk + 1];
  const months = back ? daysBetween(reign.start, back.start) / 30.44 : 0;
  need(back?.coinId === ID.samo && months >= 5.5 && months < 7, 'Six months later, the old king had its crown back', `the next #1 after BONK was ${back?.symbol}, ${months.toFixed(1)} months later.`);
  const lullDays = h.top.usd.slice(daysBetween(h.top.start, back.start), daysBetween(h.top.start, back.end));
  need(Math.max(...lullDays) < christmas * 1.6, 'and it was as if Christmas had never happened', `the #1 stayed at ${m(Math.min(...lullDays))} to ${m(Math.max(...lullDays))}.`);

  const again = h.reigns[firstBonk + 2];
  need(again?.coinId === ID.bonk && again.start < billionDay, 'Then the light came back', `BONK took #1 back on ${again?.start}, before its first $1B hour.`);

  const firstBillion = h.peaks.filter((p) => p.first1bAt).reduce((a, b) => (b.first1bAt! < a.first1bAt! ? b : a));
  const billion = 'Just before its birthday, Coinbase listed it. That same day, Bonk became the first Solana memecoin worth a billion dollars';
  need(firstBillion.coinId === ID.bonk, billion, `the first was ${firstBillion.symbol}.`);
  need(billionDay.slice(5) < '12-25' && billionDay.slice(5) >= '12-01', billion, `BONK reached $1B on ${billionDay}.`);
  need(daysBetween(billionDay, SAGA.soldOutDay) === 1, 'The next day, Solana’s own phone sold out', `$1B on ${billionDay}, sold out on ${SAGA.soldOutDay}.`);
  need(billionDay === NEWS.coinbase, billion, `Coinbase listed BONK on ${NEWS.coinbase}; its first $1B hour was on ${billionDay}.`);
  need(NEWS.binance === SAGA.soldOutDay, 'The next day (Binance’s alert)', `Binance listed BONK on ${NEWS.binance}; the phone sold out on ${SAGA.soldOutDay}.`);

  const crownBonk = bonkAt(reign.start);
  const story: Story = {
    dataDate: h.dataDate,
    samoPeak: samo.peakUsd,
    samoPeakDay: samo.peakAt.slice(0, 10),
    beforeFtx,
    afterFtx,
    christmas,
    bonkBorn: crownBonk * (BONK_PRICE.first / BONK_PRICE.crown),
    crownDay: reign.start,
    crown: { bonk: crownBonk, samo: samoAt(reign.start) },
    lullDay: back.start,
    lull: { bonk: bonkAt(back.start), samo: samoAt(back.start) },
    returnDay: again.start,
    returned: { bonk: bonkAt(again.start), samo: samoAt(again.start) },
    phoneDayBonk: bonkAt(SAGA.soldOutDay),
    billionDay,
    billionSamo: samoAt(billionDay),
    inspect: {},
  };
  story.inspect = {
    dataDate: h.dataDate,
    samoPeak2021: { usd: samo.peakUsd, at: samo.peakAt },
    topSolanaMemecoin: { [FTX.before]: beforeFtx, [FTX.after]: afterFtx, [AIRDROP_DAY]: christmas },
    bonkBorn: { usd: Math.round(story.bonkBorn), how: 'BONK’s Jan 4 2023 market cap × its Dec 29 2022 price ÷ its Jan 4 price (CoinGecko daily prices)' },
    bonkFirstAtNumberOne: { day: reign.start, bonk: crownBonk, samo: story.crown.samo },
    samoBackAtNumberOne: { day: back.start, samo: story.lull.samo, bonk: story.lull.bonk },
    lullRangeUsd: [Math.min(...lullDays), Math.max(...lullDays)],
    bonkBackAtNumberOne: { day: again.start, bonk: story.returned.bonk, samo: story.returned.samo },
    bonkFirstBillionHour: bonk.first1bAt,
    samoOnThatDay: story.billionSamo,
    bonkOnPhoneDay: story.phoneDayBonk,
    saga: { ...SAGA, sources: 'The Block, Decrypt; BONK value from CoinGecko hourly price × 30M BONK' },
  };
  return story;
}
