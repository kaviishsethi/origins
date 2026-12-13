// Guardrails for the Wrapped decks (web/src/wrapped/wrappedDeck.ts). Offline and deterministic: the world
// is a synthetic year shaped like the real 2026 one (a Jan 14 summit, the Feb 5 crash on the year's busiest
// DEX day, a Jun 6 floor and the Aug 19 squeeze), stamped the way CoinGecko stamps it, so the close-date
// alignment is tested against the same convention the live data uses. A short run of late-2022 points carries
// the holder’s hatch day (Nov 30 2022 closed at $14.16; the point stamped Nov 30 is Nov 29's $13.36 close).

import assert from 'node:assert/strict';
import { test } from 'node:test';
import { combineGoldTokenCharts } from '../src/rwa.ts';
import type { DailyPoint, RwaBiomeData, WalletLife, WalletYearInReview, WorldData } from '../../shared/types.ts';
import { PERSONAS, scorePersonas, type WalletPersonaInputs } from '../../shared/personas.ts';
import { NEWS_2026_LIST, NEWS_PRIMARY_HOSTS } from '../../web/src/wrapped/news2026.ts';
import { buildSolanaWrappedDeck, buildWalletWrappedDeck, effectiveCloseDate, type WrappedCard, type WrappedDeck } from '../../web/src/wrapped/wrappedDeck.ts';

const DAY = 86_400_000;
const iso = (ts: number): string => new Date(ts).toISOString().slice(0, 10);
const at = (date: string): number => Date.parse(`${date}T00:00:00Z`);

/** CoinGecko-stamped price anchors ('YYYY-MM-DD' of the 00:00 UTC snapshot), linearly interpolated between. */
const ANCHORS: Array<[string, number]> = [
  ['2025-12-03', 138.67],
  ['2026-01-15', 146.51], // the Jan 14 close
  ['2026-01-30', 117.9],
  ['2026-02-05', 92.06],
  ['2026-02-06', 78.4], // the Feb 5 close: −14.8%, and −33.5% on the week
  ['2026-02-07', 86.98],
  ['2026-06-07', 62.18], // the Jun 6 close: the year's floor
  ['2026-08-18', 75.97],
  ['2026-08-25', 98.87], // +30.1% on the week of the Aug 18 squeeze
  ['2026-09-26', 110],
  ['2026-12-02', 71.65],
];

function priceOn(date: string): number {
  const t = at(date);
  for (let i = 1; i < ANCHORS.length; i++) {
    const [d0, p0] = ANCHORS[i - 1];
    const [d1, p1] = ANCHORS[i];
    if (t <= at(d1)) return p0 + ((p1 - p0) * (t - at(d0))) / (at(d1) - at(d0));
  }
  return ANCHORS[ANCHORS.length - 1][1];
}

/** Late-2022 CoinGecko points around the holder’s hatch: stamped D, each is D − 1's close. */
const HATCH_2022: Array<[string, number]> = [
  ['2022-11-28', 12.4],
  ['2022-11-29', 12.9],
  ['2022-11-30', 13.36],
  ['2022-12-01', 14.16],
  ['2022-12-02', 13.6],
];

function makeWorld(lastDate = '2026-12-02'): WorldData {
  const daily: DailyPoint[] = HATCH_2022.map(([date, price]) => ({ date, ts: at(date), price, marketCap: price * 3.6e8, volume: 4e8 }) as DailyPoint);
  for (let t = at('2025-12-03'); t <= at(lastDate); t += DAY) {
    const date = iso(t);
    const live = date === lastDate;
    daily.push({
      date,
      ts: live ? t + 22 * 3_600_000 : t, // the last point is today's live price, mid-day
      price: priceOn(date),
      marketCap: priceOn(date) * 5.5e8,
      volume: date === '2026-02-06' ? 8.8e9 : 4e9,
      tvlUsd: 4.6e9,
      dexVolumeUsd: date === '2026-02-05' ? 8.4e9 : 2.8e9, // DeFiLlama: already the real UTC day
      stablecoinUsd: date === '2025-12-13' ? 16.3e9 : 12.1e9,
    });
  }
  return {
    generatedAt: `${lastDate}T22:05:00Z`,
    source: 'CoinGecko',
    genesisDate: '2020-03-16',
    firstMarketDate: '2020-04-10',
    latestDate: lastDate,
    livePrice: { usd: daily[daily.length - 1].price, change24hPct: -1 },
    daily,
    eras: [],
    creatures: [],
    fossils: [],
    survivalStudy: { cohorts: [], sampleSize: 0 },
    keyMoments: [],
    weather: [],
    ath: { price: 293, date: '2025-01-19', basis: 'intraday' },
    atl: { price: 0.5, date: '2020-05-11', basis: 'intraday' },
    topTokens1y: [
      { id: 'collector-crypt', symbol: 'CARDS', name: 'Collector Crypt', priceUsd: 0.17, marketCapUsd: 1.5e8, change1yPct: 251 },
      { id: 'raydium', symbol: 'RAY', name: 'Raydium', priceUsd: 1.33, marketCapUsd: 3.6e8, change1yPct: 18.3 },
      { id: 'grass', symbol: 'GRASS', name: 'Grass', priceUsd: 0.37, marketCapUsd: 2.7e8, change1yPct: 16 },
      { id: 'jupiter-exchange-solana', symbol: 'JUP', name: 'Jupiter', priceUsd: 0.24, marketCapUsd: 7.8e8, change1yPct: -4.9 },
      { id: 'pump-fun', symbol: 'PUMP', name: 'Pump.fun', priceUsd: 0.0029, marketCapUsd: 1e9, change1yPct: -11.1 },
    ],
    publicTreasuries: {
      totalHoldingsSol: 18_822_495,
      totalValueUsd: 1_081_966_706,
      marketCapDominancePct: 3.17,
      companiesCount: 24,
      topHolders: [
        { name: 'Forward Industries', symbol: 'FWDI', holdingsSol: 8_727_694, valueUsd: 501_690_883 },
        { name: 'DeFi Development Corp.', symbol: 'DFDV', holdingsSol: 2_600_948, valueUsd: 149_509_355 },
        { name: 'Upexi', symbol: 'UPXI', holdingsSol: 2_173_204, valueUsd: 124_921_501 },
        { name: 'Solana Company', symbol: 'HSDT', holdingsSol: 2_064_717, valueUsd: 118_685_382 },
        { name: 'Galaxy Digital', symbol: 'GLXY', holdingsSol: 760_835, valueUsd: 43_734_804 },
      ],
    },
  } as unknown as WorldData;
}

function months(fill: (i: number) => { trades: number; transfers: number }): WalletYearInReview['monthlyActivity'] {
  const labels = ["Dec '25", 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', "Dec '26"];
  return labels.map((label, i) => ({ month: `${i === 0 ? '2025-12' : `2026-${String(i).padStart(2, '0')}`}`, label, volumeUsd: 0, ...fill(i) }));
}

function makeLife(over: Partial<WalletLife>, yr: Partial<WalletYearInReview> | null): WalletLife {
  const base = {
    address: '11111111111111111111111111111111',
    generatedAt: '2026-12-02T22:00:00Z',
    hatchDate: '2022-11-30',
    hatchEraId: 'ice-age',
    hatchEraName: 'The Ice Age',
    daysAlive: 1463,
    firstCreature: null,
    erasSurvived: [{ eraId: 'ice-age', earthEra: 'Ice Age', startDate: '2022-11-08', endDate: '2023-10-01', active: true }],
    extinctionsSurvived: 1,
    habitats: [],
    primaryHabitatName: 'Meme Plains',
    bestTrade: null,
    worstTrade: null,
    graveyard: { totalBuried: 0, diedWithinWeek: 0, fossils: [] },
    holdStats: { medianHoldDays: 0, heldOverMonthPct: 0, totalTrades: 0, busiestMonthTrades: 0, diamondLabel: '' },
    persona: { primary: { id: 'survivor', name: 'Survivor', score: 0.7 }, traits: [{ id: 'survivor', name: 'Survivor', label: 'Born in the Ice Age' }], scores: [] },
    aliveToday: { totalValueUsd: 0, holdingsCount: 0, holdings: [] },
    dataCoverage: { tradesCount: 0, transfersCount: 0, windowsScanned: 0, oldestActivityDate: '2022-11-30' },
    ...over,
  };
  const year: WalletYearInReview | undefined =
    yr === null
      ? undefined
      : {
          windowFrom: '2025-12-03',
          windowTo: '2026-12-02',
          tradesCount: 0,
          transfersCount: 0,
          volumeUsd: 0,
          activeDays: 0,
          activeMonths: 0,
          monthlyActivity: months(() => ({ trades: 0, transfers: 0 })),
          busiestMonth: null,
          biggestDay: null,
          topTokens: [],
          uniqueTokensTraded: 0,
          deadTokensTried: 0,
          habitats: [],
          primaryHabitatName: 'Meme Plains',
          introSwap: null,
          homeDex: null,
          hourlyBuckets: new Array(24).fill(0),
          spamPingsBlocked: 0,
          matchedBestTrade: null,
          ...yr,
        };
  return { ...base, ...(year ? { yearInReview: year } : {}) } as unknown as WalletLife;
}

const holding = (symbol: string, balanceUsd: number, isStablecoin = false) => ({ symbol, name: symbol, address: symbol, balanceUsd, priceUsd: 1, isFossil: false, isStablecoin });
const token = (symbol: string, trades: number, volumeUsd: number) => ({ symbol, name: symbol, address: symbol, trades, volumeUsd, isFossil: false });

/** A busy trader: swaps, a home DEX, a clock, spam and a matched best trade. */
const ACTIVE = makeLife(
  { address: '11111111111111111111111111111112', hatchDate: '2024-10-21', daysAlive: 772, aliveToday: { totalValueUsd: 900, holdingsCount: 3, holdings: [holding('SOL', 600), holding('JUP', 200), holding('USDC', 100, true)] } },
  {
    tradesCount: 376,
    transfersCount: 1573,
    volumeUsd: 9_400,
    activeDays: 140,
    activeMonths: 13,
    monthlyActivity: months((i) => ({ trades: i === 1 ? 148 : 19, transfers: i === 1 ? 373 : 100 })),
    busiestMonth: { month: '2026-01', label: 'Jan', trades: 148, transfers: 373, volumeUsd: 0 },
    biggestDay: { date: '2026-02-05', trades: 16, volumeUsd: 99.98 },
    topTokens: [token('PAYAI', 40, 900), token('BONK', 22, 300), token('WIF', 10, 120)],
    uniqueTokensTraded: 61,
    introSwap: { symbol: 'PAYAI', name: 'PayAI', address: 'p', date: '2025-12-03', timestampIso: '2025-12-03T14:08:21.000Z', valueUsd: 12.27, dex: 'Raydium' },
    homeDex: { dex: 'Raydium', swaps: 147, sharePct: 39.1 },
    hourlyBuckets: Array.from({ length: 24 }, (_, h) => (h === 2 ? 60 : 16)),
    spamPingsBlocked: 718,
    spamSendersCount: 165,
    hatchSolCloseUsd: 166.11, // the Oct 21 2024 close: the point stamped Oct 22 (outside this world's daily)
    matchedBestTrade: { symbol: 'STORE', name: 'Solana Spaces', matchedPnlUsd: 1823.82, roiPct: 54.7, avgBuyUsd: 0.000266, avgSellUsd: 0.000412, sinceYear: '2024' },
  },
);

/** A holder: no swaps all year, transfers and spam only, a real bag. */
const HOLDER = makeLife(
  { aliveToday: { totalValueUsd: 63_900, holdingsCount: 3, holdings: [holding('BERN', 47_100), holding('SOL', 16_000), holding('USDC', 800, true)] } },
  {
    transfersCount: 72,
    activeDays: 30,
    activeMonths: 9,
    monthlyActivity: months((i) => ({ trades: 0, transfers: i % 4 === 0 ? 0 : i === 11 ? 18 : i === 1 ? 5 : 7 })),
    busiestMonth: { month: '2026-11', label: 'Nov', trades: 0, transfers: 18, volumeUsd: 0 },
    hourlyBuckets: Array.from({ length: 24 }, (_, h) => (h % 3 === 0 ? 8 : 1)),
    spamPingsBlocked: 2433,
    spamSendersCount: 66,
    hatchSolCloseUsd: 14.16,
  },
);

/** A dormant wallet: zero swaps, zero moves, one small holding. */
const DORMANT = makeLife({ hatchDate: '2023-04-21', daysAlive: 1321, extinctionsSurvived: 0, aliveToday: { totalValueUsd: 4, holdingsCount: 1, holdings: [holding('SOL', 4)] } }, {});

/** A life cached before the rolling year existed. */
const LEGACY = makeLife({}, null);

/** Just the RWA fields the Solana pack reads: 12 months of tokenized gold, the Tokens.xyz catalog + equities, TVL and issuers. */
const RWA = {
  goldHistory90d: [],
  goldHistory365d: Array.from({ length: 365 }, (_, i) => ({ date: iso(at('2025-12-02') + i * DAY), marketCapUsd: 2.38e9 + (i / 364) * (5.1e9 - 2.38e9) })),
  totalTrackedIssuers: 34,
  totalSolanaRwaTvlUsd: 591.7e6,
  solanaCatalog: {
    totalCount: 2705,
    solanaMarketCapTotalUsd: 5.24e9,
    note: 'Solana Foundation Asset Registry',
    equitiesSummary: {
      totalCount: 1139,
      stocksCount: 987,
      etfCount: 152,
      solanaValueUsd: 1.11e9,
      topEquities: [
        { symbol: 'NVDAX', name: 'NVIDIA', solanaValueUsd: 62_466_334, volume24hUsd: 19_284_312 },
        { symbol: 'TSLAX', name: 'Tesla xStock', solanaValueUsd: 55_893_050, volume24hUsd: 10_643_880 },
        { symbol: 'SPYX', name: 'SP500', solanaValueUsd: 48_831_680, volume24hUsd: 5_294_527 },
        { symbol: 'MSTRX', name: 'MicroStrategy', solanaValueUsd: 46_866_111, volume24hUsd: 3_570_979 },
        { symbol: 'SPCXX', name: 'SpaceX', solanaValueUsd: 45_326_215, volume24hUsd: 6_226_647 },
      ],
    },
  },
  offHours: [],
} as unknown as RwaBiomeData;

const world = makeWorld();
const solana = buildSolanaWrappedDeck(world, RWA);
const wallets: Array<[string, WrappedDeck]> = [ACTIVE, HOLDER, DORMANT, LEGACY].map((l, i) => [['active', 'holder', 'dormant', 'legacy'][i], buildWalletWrappedDeck(l, world)]);
const allDecks: Array<[string, WrappedDeck]> = [['solana', solana], ...wallets];

/** Every visible string on a card. */
function cardText(c: WrappedCard): string[] {
  return [
    c.kicker ?? '',
    c.title,
    c.heroValue,
    c.heroSub,
    c.newsTag ?? '',
    c.note,
    ...c.stats.flatMap((s) => [s.label, s.value]),
    ...(c.bars ?? []).flatMap((b) => [b.label, b.valueText]),
    ...(c.traits ?? []),
  ];
}

/** Words a reader reads: separators such as '·', '→' and '+' do not count. */
const words = (s: string): number => s.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;

const FILLER = /\b(no summit|zero craters|not a single crater|no realized gain|no realized trade|nothing yet|no swaps|zero swaps|not one move)\b/i;

test('no deck ever says that something did not happen, or shows a placeholder value', () => {
  for (const [name, deck] of allDecks) {
    for (const c of deck.cards) {
      for (const text of cardText(c)) assert.doesNotMatch(text, FILLER, `${name} ${c.serial}: "${text}"`);
      assert.ok(c.title.trim() && c.heroValue.trim() && c.heroSub.trim(), `${name} ${c.serial} has an empty headline field`);
      for (const s of c.stats) assert.ok(s.value.trim() && s.value !== '—' && !s.value.includes('NaN'), `${name} ${c.serial}: stat ${s.label}="${s.value}"`);
      assert.equal(c.note, '', `${name} ${c.serial}: the note paragraph stays empty`);
    }
  }
});

test('every card of both decks stays within 15 words (title, sub line and news), and the hero is never repeated in its stats', () => {
  for (const [name, deck] of allDecks) {
    for (const c of deck.cards) {
      const n = words([c.title, c.heroSub, c.newsTag ?? '', c.note].join(' '));
      assert.ok(n <= 15, `${name} ${c.serial} "${c.title}" runs ${n} words`);
    }
  }
  for (const c of solana.cards.slice(0, -1)) {
    assert.ok(words(c.title) <= 9, `${c.serial} headline "${c.title}" exceeds 9 words`);
    if (c.newsTag) assert.ok(words(c.newsTag) <= 8, `${c.serial} news "${c.newsTag}"`);
    assert.ok(!c.stats.some((s) => s.value === c.heroValue), `${c.serial} repeats its hero ${c.heroValue} in its stats`);
  }
});

test('every card carries its own 3-color tritone, never the Solana purple or green', () => {
  for (const [name, deck] of allDecks) {
    assert.doesNotMatch(JSON.stringify(deck), /9945ff|14f195/i, `${name} deck`);
    deck.cards.forEach((c, i) => {
      assert.ok(c.palette && c.palette.length === 3, `${name} ${c.serial} palette`);
      for (const hex of c.palette!) assert.match(hex, /^#[0-9a-f]{6}$/i);
      const next = deck.cards[i + 1];
      if (next) assert.notDeepEqual(c.palette, next.palette, `${name} ${c.serial} and the next card share a palette`);
    });
  }
});

test("effectiveCloseDate maps CoinGecko's 00:00 UTC snapshot to the previous day's close; the live point keeps today", () => {
  const snap = world.daily.find((d) => d.date === '2026-02-06')!;
  assert.equal(effectiveCloseDate(snap), '2026-02-05');
  assert.equal(effectiveCloseDate(world.daily[world.daily.length - 1]), '2026-12-02');
});

test('the Solana pack is nine catalyst + data cards with zero price-swing filler', () => {
  assert.equal(solana.cards.length, 9);
  const [stables, velocity, treasuries, equities, slots, alpenglow, wallSt, solanaOne, finale] = solana.cards;
  assert.equal(velocity.id, 'dex-velocity');
  assert.equal(velocity.chart?.kind, 'spikes');
  assert.equal(velocity.chart?.yMaxLabel, '$10B');
  assert.match(velocity.chart!.pins[0].label, /\$8\.4B/);

  assert.equal(stables.id, 'stablecoin-rails');
  assert.equal(stables.title, 'Dollars moved onto Solana.');
  assert.equal(stables.heroValue, '$12.1B');
  assert.equal(stables.newsTag, 'Samsung Wallet added Solana USDC');
  assert.ok(stables.stats.some((s) => s.label === '12m Peak' && s.value === '$16.3B'));

  assert.equal(equities.id, 'tokenized-equities');
  assert.equal(equities.title, 'Stocks traded round the clock.');
  assert.equal(equities.heroValue, '1,139');
  assert.equal(equities.heroSub, '$1.11B in tokenized equities');
  assert.equal(equities.newsTag, 'SEC cleared tokenized stock venues');
  assert.equal(equities.bars?.length, 5);
  assert.equal(equities.bars?.[0].label, '$NVDAX');
  assert.match(equities.source, /Tokens\.xyz/);

  assert.equal(wallSt.id, 'wall-street');
  assert.equal(wallSt.title, 'Wall Street came onchain.');
  assert.equal(wallSt.heroValue, '2,705 RWAs');
  assert.equal(wallSt.heroSub, '$5.24B Solana RWA Cap');
  assert.equal(wallSt.newsTag, 'DTCC picked Solana for tokenized securities');
  assert.ok((wallSt.chart?.points.length ?? 0) > 30, 'a 12-month tokenized-gold line, not a 7-day snapshot');
  assert.deepEqual(wallSt.stats.map((s) => `${s.label} ${s.value}`), ['Tokenized Gold $5.1B', 'Issuers 34']);

  assert.equal(treasuries.id, 'public-treasuries');
  assert.equal(treasuries.title, 'Public companies stacked SOL.');
  assert.equal(treasuries.heroValue, '18.8M SOL');
  assert.match(treasuries.heroSub, /3\.17% of total SOL supply/);
  assert.equal(treasuries.bars?.length, 5);
  assert.equal(treasuries.bars?.[0].label, 'FWDI');

  assert.equal(slots.id, 'slot-speed');
  assert.equal(slots.title, 'Oct 9: slot times halved.');
  assert.equal(slots.heroValue, '200ms');
  assert.equal(slots.newsTag, 'SIMD-0525 · epoch 1053');

  assert.equal(alpenglow.id, 'alpenglow');
  assert.equal(alpenglow.heroValue, '~150ms', 'a target, marked as one');
  assert.match(alpenglow.heroSub, /85× target speedup/);
  assert.equal(alpenglow.layout, 'dial');
  assert.equal(alpenglow.ringCompare?.multiplier, '85× target speedup');

  assert.equal(solanaOne.id, 'solana-one');
  assert.equal(solanaOne.title, 'Mainnet-Beta retired.');
  assert.equal(solanaOne.heroValue, '6.7 yrs');
  assert.ok(solanaOne.stats.some((s) => s.label === 'Firedancer Live' && s.value === 'Dec 12, 2025'));
  assert.ok(!cardText(solanaOne).some((t) => /fee/i.test(t)), 'no 24h launchpad-fee snapshot on the Solana 1.0 card');

  assert.equal(finale.rarity, 'holo');
  assert.equal(finale.title, 'From Beta to Wall Street rails.');
  assert.equal(finale.heroValue, 'Solana 1.0');
  assert.match(solana.shareText, /85× target speedup/);
  assert.match(solana.shareText, /1,139 tokenized equities/);
  assert.equal(finale.stats.length, 4);
  assert.ok(finale.stats.some((s) => s.label === 'Finality Upgrade' && s.value === 'Alpenglow'));

  const text = solana.cards.flatMap(cardText).join(' ');
  for (const must of ['Samsung Wallet', 'Tokens.xyz', 'DTCC', '200ms', 'Alpenglow', '150ms', 'Solana 1.0', 'Firedancer']) {
    assert.ok(text.includes(must) || solana.cards.some((c) => c.source.includes(must)), `missing "${must}"`);
  }
  assert.doesNotMatch(text, /short squeeze|Price halved/i, 'no SOL price-swing filler in Solana Wrapped');
});

test('news never attaches outside its window: a year ending before Alpenglow has no upgrade cards', () => {
  const early = buildSolanaWrappedDeck(makeWorld('2026-06-30'));
  const text = early.cards.flatMap(cardText).join(' ');
  assert.ok(!text.includes('Alpenglow') && !text.includes('Solana 1.0') && !text.includes('200ms'));
  early.cards.forEach((c, i) => {
    assert.equal(c.index, i + 1);
    assert.equal(c.total, early.cards.length);
  });
});

test('the wallet pack is adaptive: ineligible slides are omitted and the rest numbered 1..N', () => {
  for (const [name, deck] of wallets) {
    assert.ok(deck.cards.length <= 10, `${name}: ${deck.cards.length} cards`);
    deck.cards.forEach((c, i) => {
      assert.equal(c.index, i + 1, `${name} card ${i}`);
      assert.equal(c.total, deck.cards.length, `${name} card ${i}`);
      assert.match(c.serial, new RegExp(`${String(i + 1).padStart(2, '0')}/${String(deck.cards.length).padStart(2, '0')}$`));
    });
    const finale = deck.cards[deck.cards.length - 1];
    assert.equal(finale.rarity, 'holo', `${name} ends on the holo`);
    assert.equal(finale.stats.length, 4, `${name} finale stats`);
  }
  const [active, holder, dormant, legacy] = wallets.map(([, d]) => d);
  assert.equal(active.cards.length, 9, 'every slide this busy wallet earns, and the finale');
  assert.equal(active.packTitle, 'My Solana Wrapped');
  assert.equal(active.cards[0].title, 'Your year began with $PAYAI.');
  assert.equal(active.cards[0].layout, 'dial');
  assert.deepEqual(active.cards[0].firstSwapVisual, { symbol: '$PAYAI', hourUtc: 14, minuteUtc: 8, dateLabel: '3 Dec', valueText: '$12.27' });
  assert.ok(!active.cards.some((c) => c.kicker === 'SPAM SHIELD'), '718 pings against 376 swaps is not a spam story');
  const rhythm = active.cards.find((c) => c.id === 'rhythm');
  assert.ok(rhythm?.rhythm && active.cards.some((c) => c.id === 'clock'), 'rhythm and clock outrank spam');
  assert.equal(rhythm.rhythm.reduce((sum, bar) => sum + bar.value, 0), ACTIVE.yearInReview?.tradesCount);
  assert.equal(rhythm.heroValue, '13 months');
  assert.deepEqual(rhythm.rhythm.filter((bar) => bar.partial).map((bar) => bar.label), ["Dec '25", "Dec '26"]);
  assert.deepEqual(rhythm.rhythm.filter((bar) => bar.highlight).map((bar) => bar.valueText), ['148 swaps']);
  assert.equal(active.cards.find((c) => c.kicker?.endsWith('YOUR PEAK'))?.callbackLine, 'You traded the Feb 5 crash.');
  const hof = active.cards.find((c) => c.kicker?.startsWith('HALL OF FAME'));
  assert.equal(hof?.layout, 'ladder');
  assert.deepEqual(hof?.ladderVisual, { symbol: '$STORE', buyPrice: '$0.000266', sellPrice: '$0.000412', roiText: '+55%', profitText: '+$1.8K', sinceYear: '2024' });
  const activeFinale = active.cards[active.cards.length - 1];
  assert.equal(activeFinale.title, 'Survivor');
  assert.deepEqual(activeFinale.stats.map((s) => s.label), ['Top Token', 'Home DEX', '12m Swaps', 'Best Trade']);
  assert.ok(active.cards.some((c) => c.title === 'Your loudest day on Solana.' && c.chart?.pins.length === 1));
  assert.ok(active.cards.some((c) => c.heroValue === '+$1.8K' && c.heroSub.includes('$STORE')));
  assert.ok(holder.cards.length >= 5 && holder.cards.length <= 8, `holder: ${holder.cards.length}`);
  assert.ok(holder.cards.some((c) => c.title === '$BERN anchored your bag.'));
  assert.ok(!holder.cards.some((c) => c.kicker === 'FIRST SWAP' || c.kicker === 'HOME BASE'), 'a holder gets no swap slides');
  assert.ok(holder.cards.some((c) => c.title === 'Born when SOL was $14.16.' && /19 days after FTX fell/.test(c.heroSub)));
  const shield = holder.cards.find((c) => c.kicker === 'SPAM SHIELD');
  assert.equal(shield?.layout, 'shield');
  assert.deepEqual(shield?.shieldVisual, { blockedCount: 2433, sendersCount: 66 });
  assert.deepEqual(holder.cards[holder.cards.length - 1].stats.map((s) => s.label), ['Top Holding', 'Hatched', '12m Moves', 'Hatch Chapter']);
  assert.deepEqual(dormant.cards.map((c) => c.kicker?.split(' ')[0]), ['HATCHED', 'YOUR'], 'a dormant wallet keeps only what is true: its age and its species');
  assert.ok(legacy.cards.length >= 2);
});

/** The first number in a price label ('Hatched · $14.16' → '$14.16'). */
const priceIn = (text: string): string | undefined => /\$[\d,]+(?:\.\d+)?/.exec(text)?.[0];

test("the age card's title and its chart pin print the same SOL close, on every wallet", () => {
  let pinned = 0;
  for (const [name, deck] of wallets) {
    const age = deck.cards.find((c) => c.kicker?.startsWith('HATCHED'));
    assert.ok(age, `${name} has an age card`);
    assert.equal(age.layout, 'chart-first');
    const pin = age.chart?.pins[0];
    if (!pin) continue;
    pinned++;
    assert.equal(priceIn(age.title), priceIn(pin.label), `${name}: "${age.title}" vs pin "${pin.label}"`);
  }
  assert.ok(pinned >= 2, 'the fixtures exercise the pinned case');
  const holderAge = wallets.find(([n]) => n === 'holder')![1].cards.find((c) => c.kicker?.startsWith('HATCHED'))!;
  assert.equal(holderAge.title, 'Born when SOL was $14.16.');
  assert.equal(holderAge.chart?.pins[0].label, 'Hatched · $14.16');
});

test('every news link points at a primary source', () => {
  for (const item of NEWS_2026_LIST) {
    const host = new URL(item.url).hostname.replace(/^www\.|^insights\./, '');
    assert.ok((NEWS_PRIMARY_HOSTS as readonly string[]).includes(host), `${item.id}: ${item.url}`);
    assert.equal(new URL(item.url).protocol, 'https:');
    assert.ok(words(item.line) <= 8, `${item.id}: "${item.line}"`);
  }
  const squeeze = NEWS_2026_LIST.find((n) => n.id === 'squeeze-aug19')!;
  assert.equal(squeeze.date, '2026-08-19');
  assert.match(squeeze.line, /\$2\.74B/);
  assert.match(NEWS_2026_LIST.find((n) => n.id === 'alpenglow-oct21')!.line, /target/);
  assert.ok(!NEWS_2026_LIST.some((n) => /faster than FTX/i.test(n.line)));
});

/** Dates and chart axes locate observations. Figures are the data values printed about them. */
function metrics(text: string): string[] {
  const month = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*';
  const date = new RegExp(`\\b(?:${month} (?:20\\d{2}|'\\d{2}|\\d{1,2}(?!\\d|:\\d))|\\d{1,2} ${month}(?: '[0-9]{2})?)\\b`, 'gi');
  const factual = text.replace(date, '').replace(/Solana 1\.0/g, 'Solana');
  return (factual.match(/(?<![\p{L}\d])(?:\d{1,2}:\d{2}|\$?\d[\d,]*(?:\.\d+)?(?:[KMBT](?![a-z])|%|×|ms(?![a-z])|[sdhY](?![a-z])|σ)?)/gu) ?? [])
    .map((figure) => figure.replaceAll(',', '').replace(/(\.\d*?[1-9])0+(?=\D|$)|\.0+(?=\D|$)/, '$1'));
}

function figureSlots(c: WrappedCard): Array<[string, string]> {
  const slots: Array<[string, string]> = [
    ['title', c.title], ['hero', c.heroValue], ['sub line', c.heroSub], ['news', c.newsTag ?? ''],
    ['callback', c.callbackLine ?? ''],
    ...c.stats.map((s): [string, string] => [s.label, s.value]),
    ...(c.traits?.map((trait): [string, string] => ['trait', trait]) ?? []),
    ...(c.chart?.pins.map((pin): [string, string] => ['pin', pin.label]) ?? []),
    ...(c.rhythm?.filter((bar) => bar.highlight && c.visualKind === 'rhythm').map((bar): [string, string] => ['peak bar', bar.valueText]) ?? []),
  ];
  if (c.ringCompare) slots.push(['baseline ring', c.ringCompare.outerValue]);
  if (c.ladderVisual) slots.push(['buy price', c.ladderVisual.buyPrice], ['sell price', c.ladderVisual.sellPrice]);
  for (const bar of c.podium ?? c.bars ?? []) {
    // The podium's lead figure and the hero are alternative presentations of the same slot.
    if (c.podium && bar.valueText === c.heroValue && bar === c.podium[0]) continue;
    slots.push(['ranking bar', bar.valueText]);
  }
  return slots;
}

function assertUniqueFigures(name: string, deck: WrappedDeck) {
  const seen = new Map<string, { card: string; slot: string }>();
  for (const c of deck.cards) {
    for (const [slot, text] of figureSlots(c)) {
      for (const m of metrics(text)) {
        const previous = seen.get(m);
        const hatch = c.id === 'age' && previous?.card === c.id && previous.slot === 'title' && slot === 'pin'
          && m === metrics(priceIn(c.title) ?? '')[0];
        assert.ok(!previous || hatch, `${name}: "${m}" in ${previous?.card} ${previous?.slot} and ${c.id} ${slot}`);
        seen.set(m, { card: c.id, slot });
      }
    }
  }
}

test('printed figures are unique within and across Solana and wallet moments, except for the hatch close', () => {
  for (const [name, deck] of [...allDecks, ['solana-no-rwa', buildSolanaWrappedDeck(world)]] as Array<[string, WrappedDeck]>) {
    assertUniqueFigures(name, deck);
  }
});

test('Gold history excludes dates without a valid close from each major token', () => {
  const timestamps = ['2025-12-03', '2025-12-04', '2025-12-05', '2025-12-06'].map(at);
  const [a, b, c, d] = timestamps;
  const { history } = combineGoldTokenCharts(
    { market_caps: [[a, 4e8], [b, 1.6e9], [c, 1.7e9], [d, 1.8e9]] },
    { market_caps: [[b, 1.8e9], [c, 0], [d, 2.2e9]] },
  );
  assert.deepEqual(history, [
    { date: '2025-12-03', marketCapUsd: 3.4e9 },
    { date: '2025-12-05', marketCapUsd: 4e9 },
  ]);
  const card = buildSolanaWrappedDeck(world, { ...RWA, goldHistory365d: history }).cards.find((c) => c.id === 'wall-street');
  assert.equal(card?.chart?.pins[0].label, 'Gold +17.6% · 2d');
});

const PERSONA_BASE: WalletPersonaInputs = {
  hatchDate: '2024-10-21',
  ancientBefore: '2021-08-01',
  survivedAsteroid: false,
  stillHoldsToday: true,
  fossilCount: 0,
  totalTokensBought: 50,
  hatchlingBuyShare: 0,
  memeTradeShare: 0,
  top100VolumeShare: 0,
  medianHoldDays: 10,
  neverSold: false,
  busiestMonthTrades: 20,
};

test('scorePersonas never names a Fire Starter below half meme trades, and different activity patterns return distinct species', () => {
  for (const meme of [0, 0.1, 0.2, 0.3, 0.34, 0.42, 0.45, 0.49]) {
    for (const hatchling of [0, 0.15, 0.35]) {
      for (const hold of [0, 1, 17, 45]) {
        for (const fossils of [0, 17, 30]) {
          const r = scorePersonas({ ...PERSONA_BASE, memeTradeShare: meme, hatchlingBuyShare: hatchling, medianHoldDays: hold, fossilCount: fossils });
          assert.notEqual(r.primary.id, 'fire-starter', `meme ${meme} hatchling ${hatchling} hold ${hold} fossils ${fossils}`);
          assert.ok(r.traits.length >= 1 && r.traits.length <= 2 && r.traits.every((t) => t.label.trim()));
        }
      }
    }
  }
  // Quiet holder: no swaps all year, 42% meme trades on record, still holding. A holder, with the memes as a trait.
  const elder = scorePersonas({ ...PERSONA_BASE, hatchDate: '2022-11-30', memeTradeShare: 0.42, medianHoldDays: 0, busiestMonthTrades: 23 });
  assert.equal(elder.primary.id, 'shellback');
  assert.equal(elder.scores.find((s) => s.id === 'mayfly')?.score, 0);
  const liveElder = scorePersonas({ ...PERSONA_BASE, hatchDate: '2022-11-30', memeTradeShare: 0.423, medianHoldDays: 3.5 / 86400, busiestMonthTrades: 23 });
  assert.equal(liveElder.primary.id, 'shellback');
  assert.deepEqual(elder.traits.map((t) => t.label), ['42% meme trades']);
  // Heavy meme trader: 60%+ meme trades is a Fire Starter.
  const meme = scorePersonas({ ...PERSONA_BASE, memeTradeShare: 0.65, medianHoldDays: 7.6 });
  assert.equal(meme.primary.id, 'fire-starter');
  assert.deepEqual(meme.traits.map((t) => t.label), ['Meme trader']);
  // Mixed activity: 34% memes, 15% launch buys, 17-day holds. Not a Fire Starter; the memes still show as a trait.
  const explorer = scorePersonas({ ...PERSONA_BASE, memeTradeShare: 0.34, hatchlingBuyShare: 0.152, fossilCount: 8, medianHoldDays: 17.4 });
  assert.equal(explorer.primary.id, 'hatchling-hunter');
  assert.ok(explorer.traits.some((t) => t.label === '34% meme trades'));
  // Long holds read as a Shellback when nothing else clears its bar.
  assert.equal(scorePersonas({ ...PERSONA_BASE, memeTradeShare: 0.3, medianHoldDays: 45 }).primary.id, 'shellback');
});

test('each persona returns one or two non-empty traits', () => {
  const base = { ...PERSONA_BASE, medianHoldDays: 0, busiestMonthTrades: 0 };
  const cases: Partial<WalletPersonaInputs>[] = [
    { hatchDate: '2020-04-01' },
    { survivedAsteroid: true }, { fossilCount: 50 }, { hatchlingBuyShare: 0.9 },
    { memeTradeShare: 0.9 }, { top100VolumeShare: 0.9 }, { neverSold: true },
    { medianHoldDays: 0.1, busiestMonthTrades: 100 },
  ];
  const results = cases.map((input) => scorePersonas({ ...base, ...input }));
  assert.deepEqual(results.map((r) => r.primary.id), PERSONAS.map((p) => p.id));
  for (const { traits } of results) {
    assert.ok(traits.length >= 1 && traits.length <= 2);
    assert.ok(traits.every((trait) => trait.label.trim()));
  }
});

test('Helius cards: a moving SOL stack and named counterparties get a card each; a flat dust stack does not', () => {
  const yr = ACTIVE.yearInReview as WalletYearInReview;
  const weeks = Array.from({ length: 53 }, (_, i) => ({ date: new Date(Date.parse(`${yr.windowFrom}T00:00:00Z`) + i * 7 * 86_400_000).toISOString().slice(0, 10), sol: 2 + (i === 30 ? 10 : i / 10) }));
  const rich: WalletLife = {
    ...ACTIVE,
    fundedBy: { name: 'Coinbase', category: 'Centralized Exchange', amountSol: 1, date: ACTIVE.hatchDate },
    yearInReview: { ...yr, solStack: weeks, counterparties: [{ name: 'Coinbase', category: 'Centralized Exchange', volumeUsd: 4200, inUsd: 3000, outUsd: 1200, transfers: 7 }] },
  };
  const deck = buildWalletWrappedDeck(rich, world);
  const stack = deck.cards.find((c) => c.id === 'stack');
  assert.equal(stack?.title, 'Your SOL stack grew.');
  assert.equal(stack?.heroValue, `${weeks[52].sol.toFixed(2)} SOL`);
  assert.equal(stack?.chart?.pins[0]?.label, 'Peak · 12.0 SOL');
  const flows = deck.cards.find((c) => c.id === 'flows');
  assert.equal(flows?.title, 'Coinbase was your gateway.');
  assert.equal(flows?.heroValue, '$4.2K');
  assert.deepEqual(flows?.stats.map((s) => s.value), ['$3.0K', '$1.2K']);
  assert.ok(deck.cards.find((c) => c.id === 'age')?.stats.some((s) => s.label === 'First SOL From' && s.value === 'Coinbase'));
  assert.ok(deck.cards.length <= 10);
  assert.equal(deck.cards[deck.cards.length - 1].rarity, 'holo');

  const dust: WalletLife = { ...ACTIVE, yearInReview: { ...yr, solStack: weeks.map((w) => ({ ...w, sol: 0.02 })), counterparties: [] } };
  const plain = buildWalletWrappedDeck(dust, world);
  assert.ok(!plain.cards.some((c) => c.id === 'stack' || c.id === 'flows'));
});

test('a truncated year quietly skips swap totals and rankings but keeps the independently priced bag', () => {
  const yr = ACTIVE.yearInReview as WalletYearInReview;
  const deck = buildWalletWrappedDeck({ ...ACTIVE, yearInReview: { ...yr, truncated: true } }, world);
  const ids = deck.cards.map((c) => c.id);
  for (const unsafe of ['intro', 'rhythm', 'day', 'homeDex', 'clock', 'spam', 'flows']) assert.ok(!ids.includes(unsafe), unsafe);
  assert.ok(!deck.cards.some((c) => c.kicker === 'TOP TOKENS'), 'no token rank from a partial year');
  assert.ok(deck.cards.some((c) => c.kicker === 'YOUR BAG TODAY'));
  assert.doesNotMatch(deck.cards.flatMap(cardText).join(' '), /partial history|swaps we could verify|376\+/i);
  const finale = deck.cards[deck.cards.length - 1];
  assert.ok(!finale.stats.some((s) => s.label === '12m Swaps'));
  assert.ok(!finale.stats.some((s) => s.label === 'Top Token' || s.label === 'Home DEX'));
  assert.doesNotMatch(deck.shareText, /swaps|home DEX|partial|incomplete/i);
});

test('missing transfers leave complete swap totals intact and stay out of a transfer-only pack', () => {
  for (const life of [ACTIVE, HOLDER]) {
    const deck = buildWalletWrappedDeck({ ...life, yearInReview: { ...life.yearInReview!, transfersTruncated: true } }, world);
    assert.doesNotMatch(deck.shareText, /moves|partial|incomplete/i);
    assert.ok(!deck.cards.at(-1)?.stats.some(s => s.label === '12m Moves'));
    if (life === ACTIVE) assert.match(deck.shareText, /376 swaps/);
    else assert.ok(!deck.cards.some(c => c.id === 'rhythm'));
  }
});

test('an incomplete scan never invents heavy activity, an exact birthday, or a winning holding', () => {
  const life = {
    ...HOLDER,
    dataCoverage: { ...HOLDER.dataCoverage, hatchEstimated: true, holdingsPartial: true },
    yearInReview: { ...HOLDER.yearInReview!, tradesCount: 0, truncated: true },
  };
  const deck = buildWalletWrappedDeck(life, world);
  assert.ok(!deck.cards.some(card => card.id === 'top'));
  assert.doesNotMatch(deck.shareText, /\d+\+? swaps/);
  assert.doesNotMatch(deck.cards.flatMap(cardText).join(' '), /partial history|indexed activity|at least/i);
  assert.match(deck.cards.find(card => card.id === 'age')?.kicker ?? '', /FIRST SEEN/);
  assert.ok(!deck.cards.at(-1)?.stats.some(s => s.label === 'Top Holding' || s.label === 'Hatched'));
});

test('the bag combines native and wrapped SOL but keeps different mints with the same ticker separate', () => {
  const holdings = [
    { ...holding('SOL', 30), address: '11111111111111111111111111111111' },
    { ...holding('WSOL', 10), address: 'So11111111111111111111111111111111111111112' },
    { ...holding('TOK', 35), address: 'first' },
    { ...holding('TOK', 25), address: 'second' },
  ];
  const deck = buildWalletWrappedDeck({ ...HOLDER, aliveToday: { totalValueUsd: 100, holdingsCount: 4, holdings } }, world);
  const bag = deck.cards.find(card => card.id === 'top');
  assert.equal(bag?.heroSub, '$SOL is 40% of it');
  assert.equal(bag?.bars?.length, 3);
});
