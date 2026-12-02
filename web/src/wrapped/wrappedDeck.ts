// Solana Wrapped: the 5-card collector deck behind each booster pack.
//
// Two packs, one card model, one scope: the rolling last 12 months (365 days ending on the data's last
// day), like a year-in-review should be. The Wallet Pack reads a computed WalletLife and its
// yearInReview; the Solana Pack reads the live WorldData plus the optional RWA and Extinction Lab
// payloads. Every figure, rarity grade and serial is derived from those inputs: no randomness, no
// placeholder numbers, no hardcoded dates. A missing payload swaps the card to an honest fallback built
// from what is loaded, never to an invented value.

import type {
  DailyPoint,
  ExtinctionLabData,
  RwaBiomeData,
  TokenCategory,
  WalletLife,
  WalletYearInReview,
  WorldData,
} from '../../../shared/types.ts';
import { PERSONAS } from '../../../shared/personas.ts';
import { fmtCompactUsd, fmtDateStr, fmtUsd } from '../world/terrain.ts';
import { formatBestTradeBig, formatHoldDuration, formatWorstTradeBig, isCrater } from '../wallet/stops.ts';
import { dexEconomics, dexFeeRate, dexFees24h, dexVolume24h, fmtFeeRate, fmtUsdShort, rankByVolume } from '../lab/labData.ts';

export type CardRarity = 'common' | 'uncommon' | 'rare' | 'holo';
export type WrappedPackKind = 'wallet' | 'solana';
export type CardAccent = 'amber' | 'teal' | 'sky' | 'coral' | 'gold';

export interface WrappedStat {
  label: string;
  value: string;
  tone?: 'default' | 'up' | 'down' | 'accent';
}

export interface WrappedBarItem {
  label: string;
  valueText: string;
  /** 0..100 width percent */
  pct: number;
  accent: CardAccent;
}

/** One month of a 12-month rhythm chart, oldest first. */
export interface WrappedRhythmBar {
  label: string;
  value: number;
  valueText: string;
  highlight?: boolean;
}

/** A hero figure as a number, for a kinetic count-up that lands exactly on `heroValue`. */
export interface WrappedCountUp {
  prefix?: string;
  value: number;
  decimals?: number;
  suffix?: string;
}

export interface WrappedCard {
  id: string;
  /** 1..5 */
  index: number;
  /** Always 5 */
  total: number;
  rarity: CardRarity;
  /** Short badge on the card frame, e.g. 'COMMON', 'UNCOMMON', 'RARE', 'HOLO RARE' or 'GENESIS FOIL' */
  rarityLabel: string;
  /** Collector card serial number, e.g. 'SOL-2026 · 01/05' or 'WLT-9AhK · 05/05' */
  serial: string;
  /** Card title (plain English, concise, 2-5 words) */
  title: string;
  /** Primary hero figure (e.g. '412 trades', '$1.02T', '$142.10', 'Solana') */
  heroValue: string;
  /** Short descriptor right under heroValue */
  heroSub: string;
  /** One crisp editorial takeaway sentence (max ~115 chars) */
  note: string;
  accent: CardAccent;
  /** Optional Kurzgesagt creature key from ART / AnimatedCreature (personaId or 'gecko' / 'jellyfish' / 'shrew' / 'grazer') */
  creature?: string;
  /** Whether to render the mini Solana terrain ridge header inside the card art window */
  showTerrain?: boolean;
  /** How many trailing days of world.daily the terrain draws (365: the Wrapped year) */
  terrainDays?: number;
  /** Optional hatch date for highlighting the wallet's trail on the mini terrain */
  highlightSinceDate?: string;
  /** Optional flat horizontal bar breakdown */
  bars?: WrappedBarItem[];
  /** Optional 12-month rhythm bars, oldest month first */
  rhythm?: WrappedRhythmBar[];
  /** One line under the rhythm, e.g. '12-month onchain DEX volume · peak Feb' */
  rhythmCaption?: string;
  /** Numeric target for the hero count-up; formats back to exactly `heroValue` */
  countUp?: WrappedCountUp;
  /** Optional side-by-side split */
  split?: {
    left: { label: string; value: string; sub?: string; tone?: 'up' | 'down' | 'default' };
    right: { label: string; value: string; sub?: string; tone?: 'up' | 'down' | 'default' };
  };
  /** Up to 4 concise flat stats */
  stats: WrappedStat[];
  /** Optional trait chips (max 2) */
  traits?: string[];
  /** Source line for footer */
  source: string;
}

export type WrappedHoloTier = 'GENESIS FOIL' | 'APEX RARE' | 'FIELD RARE' | 'SPECIMEN' | 'SOLANA MASTER';

export interface WrappedDeck {
  kind: WrappedPackKind;
  packTitle: string;
  packSubtitle: string;
  packEdition: string;
  /** Short code on the sealed foil wrapper, e.g. '9AhK…sbkw' or 'EDITION 2026' */
  packStamp: string;
  accent: CardAccent;
  /** Honest rarity tier earned by the Holo finale card */
  holoTier: WrappedHoloTier;
  /** Exactly 5 cards, ordered 01 -> 05 (Holo finale last) */
  cards: [WrappedCard, WrappedCard, WrappedCard, WrappedCard, WrappedCard];
  /** The rolling 12-month window the deck covers, e.g. 'Dec 2025 – Dec 2026' */
  windowLabel: string;
  /** Pre-composed X share copy */
  shareText: string;
  /** Address if wallet pack */
  address?: string;
  /** Persona id if wallet pack (for AnimatedCreature & PNG export) */
  personaId?: string;
  /** Share tagline for Card 05 */
  shareLine: string;
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

const TOTAL = 5;
const RARITY_LABEL: Record<Exclude<CardRarity, 'holo'>, string> = { common: 'COMMON', uncommon: 'UNCOMMON', rare: 'RARE' };
const SRC_CG = 'CoinGecko Pro';
const SRC_CG_LLAMA = 'CoinGecko Pro · DeFiLlama';
const SRC_LLAMA_CG = 'DeFiLlama · CoinGecko Pro';

/** The Wrapped year: the window's last day and the 364 before it. */
export const WRAPPED_YEAR_DAYS = 365;
const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const HABITAT_ACCENT: Record<TokenCategory, CardAccent> = {
  meme: 'coral',
  defi: 'sky',
  bluechip: 'amber',
  infra: 'teal',
  other: 'gold',
};

const pad2 = (n: number): string => String(n).padStart(2, '0');
const num = (n: number): string => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;
const ticker = (symbol: string): string => `$${symbol.replace(/^\$+/, '').toUpperCase()}`;
const clampPct = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0);
const signedPct = (n: number, digits = 1): string => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}%`;

const isoDay = (ts: number): string => new Date(ts).toISOString().slice(0, 10);
const monthYear = (date: string): string => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
const fmtShortDate = (date: string): string => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;

/** The rolling 365-day window ending on `to` ('YYYY-MM-DD'). */
function rollingWindow(to: string): { from: string; to: string; label: string } {
  const from = isoDay(Date.parse(`${to}T00:00:00Z`) - (WRAPPED_YEAR_DAYS - 1) * DAY_MS);
  return { from, to, label: `${monthYear(from)} – ${monthYear(to)}` };
}

/** The 12 calendar months ending in `to`'s month, oldest first, as 'YYYY-MM'. */
function twelveMonths(to: string): string[] {
  const y = Number(to.slice(0, 4));
  const m = Number(to.slice(5, 7)) - 1;
  return Array.from({ length: 12 }, (_, i) => isoDay(Date.UTC(y, m - 11 + i, 1)).slice(0, 7));
}

/** The newest month is partial unless the window ends on its last day. */
function partialMonthNote(to: string): string {
  const next = isoDay(Date.parse(`${to}T00:00:00Z`) + DAY_MS);
  return next.slice(0, 7) === to.slice(0, 7) ? ` · ${MONTHS[Number(to.slice(5, 7)) - 1]} to date` : '';
}

/**
 * Parse a formatted hero figure ('$1.02T', '1,204 trades', '$142.10', '+38%') back into a count-up target,
 * so the animation always lands on exactly the text shown. Non-numeric heroes ('Solana') get none.
 */
function countUpOf(text: string): WrappedCountUp | undefined {
  const match = /^([^\d]*?)(\d[\d,]*(?:\.(\d+))?)(.*)$/.exec(text);
  if (!match) return undefined;
  const value = Number(match[2].replace(/,/g, ''));
  if (!Number.isFinite(value)) return undefined;
  return {
    ...(match[1] ? { prefix: match[1] } : {}),
    value,
    ...(match[3] ? { decimals: match[3].length } : {}),
    ...(match[4] ? { suffix: match[4] } : {}),
  };
}

/** Compact USD that keeps two decimals in the trillions ('$1.02T'), else the shared compact format. */
const bigUsd = (n: number): string => (Math.abs(n) >= 1e12 ? `$${(n / 1e12).toFixed(2)}T` : fmtCompactUsd(n));

function serialFor(prefix: string, index: number): string {
  return `${prefix} · ${pad2(index)}/${pad2(TOTAL)}`;
}

/** Fill the fields every card shares; a numeric hero gets its count-up target parsed from its text. */
function card(prefix: string, index: number, rarity: CardRarity, rarityLabel: string | undefined, body: Omit<WrappedCard, 'id' | 'index' | 'total' | 'rarity' | 'rarityLabel' | 'serial'>): WrappedCard {
  // An explicit `countUp: undefined` opts out (a ticker such as '$1INCH' is not a number).
  const countUp = 'countUp' in body ? body.countUp : countUpOf(body.heroValue);
  const { countUp: _omit, ...rest } = body;
  return {
    id: `${prefix.toLowerCase()}-${pad2(index)}`,
    index,
    total: TOTAL,
    rarity,
    rarityLabel: rarityLabel ?? (rarity === 'holo' ? 'HOLO RARE' : RARITY_LABEL[rarity]),
    serial: serialFor(prefix, index),
    ...rest,
    ...(countUp ? { countUp } : {}),
  };
}

/** Bars scaled against the largest value, so the leader always fills the track. */
function relativeBars(items: Array<{ label: string; value: number; valueText: string; accent: CardAccent }>): WrappedBarItem[] {
  const max = Math.max(0, ...items.map((i) => i.value));
  return items.map((i) => ({ label: i.label, valueText: i.valueText, accent: i.accent, pct: max > 0 ? clampPct((i.value / max) * 100) : 0 }));
}

/** Rhythm bars with the single peak month highlighted (none when every month is zero). */
function rhythmBars(months: Array<{ label: string; value: number; valueText: string }>): WrappedRhythmBar[] {
  let peak = -1;
  months.forEach((m, i) => {
    if (m.value > 0 && (peak < 0 || m.value > months[peak].value)) peak = i;
  });
  return months.map((m, i) => ({ ...m, ...(i === peak ? { highlight: true } : {}) }));
}

// ---------------------------------------------------------------------------
// Wallet Pack
// ---------------------------------------------------------------------------

export function computeWalletHoloTier(life: WalletLife): 'GENESIS FOIL' | 'APEX RARE' | 'FIELD RARE' | 'SPECIMEN' {
  if (life.extinctionsSurvived >= 1 && life.hatchDate < '2023-01-01') return 'GENESIS FOIL';
  if (life.persona.primary.score >= 0.85 || life.erasSurvived.length >= 5) return 'APEX RARE';
  if (life.persona.primary.score >= 0.55 || life.holdStats.totalTrades >= 25) return 'FIELD RARE';
  return 'SPECIMEN';
}

const shortAddress = (address: string): string => `${address.slice(0, 4)}…${address.slice(-4)}`;

/** 'Meme Plains' → 'Meme': the habitat's short name for a stat cell. */
const shortHabitat = (name: string): string => name.replace(/ (Savanna|Plains|Reef|Peaks)$/, '');

/**
 * A life computed before the rolling year existed has no yearInReview. Rather than claim a silent year,
 * the deck says the year is unavailable and keeps to facts that hold for any span (today's holdings, the
 * ledger's best and worst trade).
 */
function emptyYear(window: { from: string; to: string }, life: WalletLife): WalletYearInReview {
  return {
    windowFrom: window.from,
    windowTo: window.to,
    tradesCount: 0,
    transfersCount: 0,
    volumeUsd: 0,
    activeDays: 0,
    activeMonths: 0,
    monthlyActivity: [],
    busiestMonth: null,
    biggestDay: null,
    topTokens: [],
    uniqueTokensTraded: 0,
    deadTokensTried: 0,
    habitats: life.habitats,
    primaryHabitatName: life.primaryHabitatName,
  };
}

export function buildWalletWrappedDeck(life: WalletLife, _world: WorldData): WrappedDeck {
  const prefix = `WLT-${life.address.slice(0, 4)}`;
  const window = rollingWindow(life.yearInReview?.windowTo ?? life.generatedAt.slice(0, 10));
  const known = life.yearInReview !== undefined;
  const yr = life.yearInReview ?? emptyYear(window, life);
  const year = window.to.slice(0, 4);
  const tier = computeWalletHoloTier(life);
  const persona = PERSONAS.find((p) => p.id === life.persona.primary.id);
  const shareLine = persona?.shareLine ?? '';
  const best = formatBestTradeBig(life.bestTrade);
  const portfolio = life.aliveToday.totalValueUsd;
  const traded = yr.tradesCount > 0;
  const moved = !traded && yr.transfersCount > 0;
  // A year without swaps has no sector of its own: show the wallet's lifetime home habitat, labelled so.
  const sector = traded
    ? { label: 'Top sector', value: shortHabitat(yr.primaryHabitatName) }
    : { label: 'Home habitat', value: shortHabitat(life.primaryHabitatName) };

  // 01 — The year at a glance, with its 12-month rhythm
  const rhythm = yr.monthlyActivity.length
    ? rhythmBars(
        yr.monthlyActivity.map((m) => {
          const value = traded ? m.trades : m.transfers;
          return { label: m.label, value, valueText: plural(value, traded ? 'trade' : 'move') };
        }),
      )
    : undefined;
  const c1 = card(prefix, 1, 'common', undefined, {
    title: 'Your Last 12 Months',
    heroValue: !known ? 'Year pending' : traded ? plural(yr.tradesCount, 'trade') : moved ? plural(yr.transfersCount, 'move') : 'Diamond Hold',
    heroSub: !known
      ? `The 12-month scan is not in this wallet's data yet · ${window.label}`
      : traded
        ? `${fmtCompactUsd(yr.volumeUsd)} traded across ${yr.activeMonths} of 12 months · ${window.label}`
        : moved
          ? `Active ${yr.activeMonths} of 12 months · zero DEX swaps`
          : `0 trades in 12 months · holding ${fmtCompactUsd(portfolio)} untouched`,
    note: !known
      ? 'Reload this wallet to scan its last 12 months.'
      : traded && yr.busiestMonth
        ? `${yr.busiestMonth.label} was your loudest month: ${plural(yr.busiestMonth.trades, 'trade')} on ${fmtCompactUsd(yr.busiestMonth.volumeUsd)}.`
        : moved && yr.busiestMonth
          ? `Tokens moved in ${plural(yr.activeMonths, 'month')}, peaking in ${yr.busiestMonth.label}, without a single swap.`
          : 'Not one move in a year: the bag sat still while the market churned.',
    accent: 'sky',
    rhythm: traded || moved ? rhythm : undefined,
    rhythmCaption:
      (traded || moved) && rhythm
        ? `12-month wallet ${traded ? 'trades' : 'transfers'}${yr.busiestMonth ? ` · peak month ${yr.busiestMonth.label}` : ''}${partialMonthNote(window.to)}`
        : undefined,
    stats: [
      ...(known ? [{ label: 'Active days', value: num(yr.activeDays) }] : []),
      { label: 'Wallet since', value: life.hatchDate.slice(0, 4) },
      { label: 'Alive bag', value: fmtCompactUsd(portfolio) },
    ],
    source: SRC_CG,
  });

  // 02 — Top tokens (the "top artists" of the year), else today's top holdings
  const topBars = relativeBars(
    yr.topTokens.slice(0, 4).map((t, i) => ({
      label: ticker(t.symbol),
      value: t.trades,
      valueText: `${plural(t.trades, 'swap')} · ${fmtCompactUsd(t.volumeUsd)}`,
      accent: (['teal', 'sky', 'amber', 'coral'] as const)[i],
    })),
  );
  const holdings = [...life.aliveToday.holdings].sort((a, b) => b.balanceUsd - a.balanceUsd);
  const topHolding = holdings.find((h) => !h.isStablecoin);
  const top = yr.topTokens[0];
  const c2 = top
    ? card(prefix, 2, 'uncommon', undefined, {
        title: 'Top Tokens This Year',
        heroValue: ticker(top.symbol),
        countUp: undefined,
        heroSub: `Most traded in 12 months · ${plural(top.trades, 'swap')} · ${yr.primaryHabitatName}`,
        note:
          yr.topTokens.length > 1
            ? `${ticker(top.symbol)} led ${plural(yr.uniqueTokensTraded, 'token')} you traded; ${ticker(yr.topTokens[1].symbol)} came second.`
            : `${ticker(top.symbol)} was the only token you traded all year.`,
        accent: 'teal',
        bars: topBars,
        stats: [{ label: 'Tokens tried', value: num(yr.uniqueTokensTraded) }, sector],
        source: SRC_CG,
      })
    : card(prefix, 2, 'uncommon', undefined, {
        title: 'Top Holdings Today',
        heroValue: ticker(topHolding?.symbol ?? 'SOL'),
        countUp: undefined,
        heroSub: `${known ? 'No token swaps in 12 months' : 'Largest position today'} · ${fmtCompactUsd(portfolio)} held`,
        note: holdings.length
          ? `${ticker(holdings[0].symbol)} is your biggest bag at ${fmtCompactUsd(holdings[0].balanceUsd)}.`
          : 'Nothing held today: an empty nest.',
        accent: 'teal',
        bars: holdings.length
          ? relativeBars(
              holdings.slice(0, 4).map((h, i) => ({
                label: ticker(h.symbol),
                value: h.balanceUsd,
                valueText: fmtCompactUsd(h.balanceUsd),
                accent: (['teal', 'sky', 'amber', 'coral'] as const)[i],
              })),
            )
          : undefined,
        stats: [{ label: 'Tokens tried', value: num(yr.uniqueTokensTraded) }, sector],
        source: SRC_CG,
      });

  // 03 — Peak day of the year, beside the ledger's best and worst trade
  const crater = isCrater(life.worstTrade);
  const peakDay = yr.biggestDay && yr.biggestDay.trades > 0 ? yr.biggestDay : null;
  const c3 = card(prefix, 3, 'rare', undefined, {
    title: 'Peak Day & Best Trade',
    heroValue: peakDay ? plural(peakDay.trades, 'trade') : best,
    heroSub: peakDay
      ? `Busiest day: ${fmtDateStr(peakDay.date)} · ${fmtCompactUsd(peakDay.volumeUsd)} vol`
      : life.bestTrade
        ? `Best trade: ${ticker(life.bestTrade.symbol)}`
        : 'No realized trade yet',
    note: life.bestTrade
      ? crater
        ? `Best call ${ticker(life.bestTrade.symbol)} at ${best}; deepest hole ${ticker(life.worstTrade!.symbol)} at ${formatWorstTradeBig(life.worstTrade)}.`
        : `Best call ${ticker(life.bestTrade.symbol)} at ${best}, with no realized loss on the books.`
      : 'No realized trades yet: every position is still open.',
    accent: 'amber',
    split: {
      left: {
        label: 'Best Trade',
        value: best,
        sub: life.bestTrade ? ticker(life.bestTrade.symbol) : 'No realized gain',
        tone: 'up',
      },
      right: {
        label: 'Deepest Crater',
        value: formatWorstTradeBig(life.worstTrade),
        sub: crater ? ticker(life.worstTrade!.symbol) : 'Zero craters',
        tone: crater ? 'down' : 'default',
      },
    },
    stats: [
      { label: 'Busiest month', value: yr.busiestMonth ? yr.busiestMonth.label : 'Quiet' },
      { label: 'Median hold', value: formatHoldDuration(life.holdStats.medianHoldDays) },
    ],
    source: SRC_CG,
  });

  // 04 — Survival vs. Solana, with this year's extinctions
  const bench = life.survivalBenchmark;
  const fossils = life.graveyard.totalBuried;
  const alive = life.aliveToday.holdingsCount;
  const yearDead = yr.deadTokensTried > 0 ? `${num(yr.deadTokensTried)} of ${plural(yr.uniqueTokensTraded, 'token')} traded this year already went extinct.` : null;
  const c4 = card(prefix, 4, 'rare', undefined, {
    title: 'Survival vs. Solana',
    heroValue: bench ? `${Math.round(bench.walletSurvivalPct)}%` : plural(fossils, 'fossil'),
    heroSub: bench
      ? `vs. ${Math.round(bench.solanaDay30AvgPct)}% Solana launch avg (${bench.deltaPts >= 0 ? '+' : '−'}${Math.abs(Math.round(bench.deltaPts))} pts)`
      : `${plural(alive, 'creature')} alive today`,
    note:
      yearDead ??
      (bench
        ? `${num(bench.tokensStillAliveCount)} of ${num(bench.tokensBoughtCount)} picks still alive, ${bench.deltaPts >= 0 ? 'beating' : 'trailing'} the average Solana launch.`
        : fossils > 0
          ? `${plural(fossils, 'token')} bought here have since died; ${num(alive)} still breathe.`
          : 'Not a single fossil: every token this wallet bought is still alive.'),
    accent: 'coral',
    bars: bench
      ? [
          { label: 'Your picks', valueText: `${Math.round(bench.walletSurvivalPct)}%`, pct: clampPct(bench.walletSurvivalPct), accent: 'teal' },
          { label: 'Solana Day-30 avg', valueText: `${Math.round(bench.solanaDay30AvgPct)}%`, pct: clampPct(bench.solanaDay30AvgPct), accent: 'amber' },
        ]
      : relativeBars([
          { label: 'Still alive', value: alive, valueText: num(alive), accent: 'teal' },
          { label: 'Buried fossils', value: fossils, valueText: num(fossils), accent: 'coral' },
        ]),
    stats: [
      ...(known ? [{ label: 'Died this year', value: num(yr.deadTokensTried) }] : []),
      { label: 'Buried fossils', value: num(fossils) },
      { label: 'Still alive', value: num(alive) },
    ],
    source: SRC_CG,
  });

  // 05 — Holo finale: the year's species
  const traits = life.persona.traits.slice(0, 2).map((t) => t.label);
  const yearCount = traded ? plural(yr.tradesCount, 'trade') : plural(yr.transfersCount, 'move');
  const c5 = card(prefix, 5, 'holo', tier, {
    title: `Your ${year} Species`,
    heroValue: life.persona.primary.name,
    heroSub: shareLine,
    note: known
      ? `${yearCount} across ${yr.activeMonths} of 12 months (${window.label}), graded ${tier}.`
      : `${window.label}, graded ${tier}.`,
    accent: 'gold',
    creature: life.persona.primary.id,
    showTerrain: true,
    terrainDays: WRAPPED_YEAR_DAYS,
    highlightSinceDate: life.hatchDate > window.from ? life.hatchDate : window.from,
    traits: traits.length ? traits : undefined,
    stats: [
      ...(known
        ? [
            { label: traded ? '12m Trades' : '12m Moves', value: num(traded ? yr.tradesCount : yr.transfersCount) },
            { label: 'Active Months', value: `${yr.activeMonths}/12` },
          ]
        : [{ label: 'Wallet since', value: life.hatchDate.slice(0, 4) }]),
      { label: traded ? 'Top Sector' : 'Home Habitat', value: sector.value },
      portfolio > 0 ? { label: 'Portfolio', value: fmtCompactUsd(portfolio) } : { label: 'Best Trade', value: best },
    ],
    source: SRC_CG,
  });

  const shareText = [
    `My Solana Wrapped ${year} (last 12 months): ${life.persona.primary.name}, graded ${tier}.`,
    known
      ? [
          yearCount,
          `active ${yr.activeMonths}/12 months`,
          top ? `top token ${ticker(top.symbol)}` : null,
          traded ? `${fmtCompactUsd(yr.volumeUsd)} traded` : null,
        ]
          .filter(Boolean)
          .join(' · ')
      : window.label,
    shareLine ? `"${shareLine}"` : '',
    'Solana Wrapped by Origins · data: CoinGecko',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    kind: 'wallet',
    packTitle: 'Wallet Pack',
    packSubtitle: life.label ?? `Your last 12 months · ${window.label}`,
    packEdition: `Solana Wrapped · ${year}`,
    packStamp: shortAddress(life.address),
    accent: 'gold',
    holoTier: tier,
    cards: [c1, c2, c3, c4, c5],
    windowLabel: window.label,
    shareText,
    address: life.address,
    personaId: life.persona.primary.id,
    shareLine,
  };
}

// ---------------------------------------------------------------------------
// Solana Pack
// ---------------------------------------------------------------------------

function peakBy(daily: DailyPoint[], pick: (d: DailyPoint) => number | undefined): DailyPoint | null {
  let best: DailyPoint | null = null;
  for (const d of daily) {
    const v = pick(d);
    if (v !== undefined && Number.isFinite(v) && (!best || v > (pick(best) ?? 0))) best = d;
  }
  return best;
}

function lowBy(daily: DailyPoint[], pick: (d: DailyPoint) => number | undefined): DailyPoint | null {
  let low: DailyPoint | null = null;
  for (const d of daily) {
    const v = pick(d);
    if (v !== undefined && Number.isFinite(v) && v > 0 && (!low || v < (pick(low) ?? Infinity))) low = d;
  }
  return low;
}

function latestWith(daily: DailyPoint[], pick: (d: DailyPoint) => number | undefined): DailyPoint | null {
  for (let i = daily.length - 1; i >= 0; i--) {
    const v = pick(daily[i]);
    if (v !== undefined && Number.isFinite(v) && v > 0) return daily[i];
  }
  return null;
}

const BUCKET_ROWS: Array<{ key: keyof NonNullable<RwaBiomeData['solanaCatalog']>['countsByBucket']; label: string; accent: CardAccent }> = [
  { key: 'stocks', label: 'Tokenized stocks', accent: 'sky' },
  { key: 'creditFunds', label: 'Credit & funds', accent: 'teal' },
  { key: 'treasuries', label: 'Treasuries', accent: 'amber' },
  { key: 'gold', label: 'Gold', accent: 'gold' },
];

const VENUE_ACCENTS: CardAccent[] = ['coral', 'amber', 'sky', 'teal'];

/** The trailing 365 days of world.daily (the Wrapped year), shared by the deck, the card UI and the PNG. */
export function wrappedYearDaily(world: WorldData, days = WRAPPED_YEAR_DAYS): DailyPoint[] {
  const daily = world.daily;
  if (!daily.length) return daily;
  const to = daily[daily.length - 1].date;
  const from = isoDay(Date.parse(`${to}T00:00:00Z`) - (days - 1) * DAY_MS);
  return daily.filter((d) => d.date >= from);
}

export function buildSolanaWrappedDeck(world: WorldData, rwa?: RwaBiomeData | null, lab?: ExtinctionLabData | null): WrappedDeck {
  const yearDaily = wrappedYearDaily(world);
  const window = rollingWindow(yearDaily[yearDaily.length - 1]?.date ?? world.latestDate);
  const year = window.to.slice(0, 4);
  const prefix = `SOL-${year}`;

  // The year's market and onchain figures, all from the trailing 365 days.
  const startPrice = yearDaily[0]?.price ?? 0;
  const endPrice = yearDaily[yearDaily.length - 1]?.price ?? world.livePrice.usd;
  const yearReturnPct = startPrice > 0 ? (endPrice / startPrice - 1) * 100 : 0;
  const yearHigh = peakBy(yearDaily, (d) => d.price);
  const yearLow = lowBy(yearDaily, (d) => d.price);
  const dexDays = yearDaily.filter((d) => d.dexVolumeUsd !== undefined && Number.isFinite(d.dexVolumeUsd) && d.dexVolumeUsd > 0);
  const totalDexVolUsd = dexDays.reduce((sum, d) => sum + (d.dexVolumeUsd ?? 0), 0);
  const avgDailyDexUsd = dexDays.length ? totalDexVolUsd / dexDays.length : 0;
  const peakDexDay = peakBy(yearDaily, (d) => d.dexVolumeUsd);
  const peakTvl = peakBy(yearDaily, (d) => d.tvlUsd);
  const endTvl = latestWith(yearDaily, (d) => d.tvlUsd);
  const catalog = rwa?.solanaCatalog;
  const rwaTvl = rwa?.totalSolanaRwaTvlUsd;
  const move = yearReturnPct >= 0 ? `rose ${Math.abs(yearReturnPct).toFixed(0)}%` : `cooled ${Math.abs(yearReturnPct).toFixed(0)}%`;

  // 01 — The year in SOL
  const c1 = card(prefix, 1, 'common', undefined, {
    title: 'The Year in SOL',
    heroValue: fmtUsd(endPrice, 2),
    heroSub: `${signedPct(yearReturnPct)} over the last 12 months · ${window.label}`,
    note:
      yearHigh && yearLow
        ? `Price swung from ${fmtUsd(yearHigh.price, 2)} (${fmtShortDate(yearHigh.date)}) to ${fmtUsd(yearLow.price, 2)} (${fmtShortDate(yearLow.date)}), while onchain activity kept running.`
        : `SOL closed the 12 months at ${fmtUsd(endPrice, 2)}.`,
    accent: 'sky',
    showTerrain: true,
    terrainDays: WRAPPED_YEAR_DAYS,
    stats: [
      ...(yearHigh ? [{ label: '12m High', value: fmtUsd(yearHigh.price, 2) }] : []),
      ...(yearLow ? [{ label: '12m Low', value: fmtUsd(yearLow.price, 2) }] : []),
      { label: '12m Move', value: signedPct(yearReturnPct), tone: yearReturnPct >= 0 ? ('up' as const) : ('down' as const) },
    ],
    source: SRC_CG,
  });

  // 02 — Onchain DEX volume, with its 12-month rhythm (else SOL market volume when DeFiLlama is absent)
  const months = twelveMonths(window.to);
  const haveDex = totalDexVolUsd > 0;
  const monthly = months.map((ym) => {
    const value = yearDaily
      .filter((d) => d.date.startsWith(ym))
      .reduce((sum, d) => sum + ((haveDex ? d.dexVolumeUsd : d.volume) ?? 0), 0);
    return { label: MONTHS[Number(ym.slice(5, 7)) - 1], value, valueText: bigUsd(value) };
  });
  const rhythm = rhythmBars(monthly);
  const peakMonth = rhythm.find((m) => m.highlight);
  const totalMarketVol = yearDaily.reduce((sum, d) => sum + (Number.isFinite(d.volume) ? d.volume : 0), 0);
  const c2 = card(prefix, 2, 'uncommon', undefined, {
    title: haveDex ? 'Onchain DEX Volume' : 'SOL Market Volume',
    heroValue: bigUsd(haveDex ? totalDexVolUsd : totalMarketVol),
    heroSub: haveDex
      ? `Traded across Solana DEXs in 12 months · avg ${fmtCompactUsd(avgDailyDexUsd)}/day`
      : `SOL traded across markets in 12 months · ${window.label}`,
    note:
      haveDex && peakDexDay?.dexVolumeUsd
        ? `Busiest day hit ${fmtCompactUsd(peakDexDay.dexVolumeUsd)} on ${fmtDateStr(peakDexDay.date)}, while SOL ${move} on the year.`
        : `SOL ${move} over the 12 months.`,
    accent: 'amber',
    rhythm: peakMonth ? rhythm : undefined,
    rhythmCaption: peakMonth
      ? `12-month ${haveDex ? 'onchain DEX' : 'SOL market'} volume · peak month ${peakMonth.label}${partialMonthNote(window.to)}`
      : undefined,
    stats: [
      ...(haveDex && peakDexDay?.dexVolumeUsd
        ? [
            { label: 'Peak Day', value: fmtCompactUsd(peakDexDay.dexVolumeUsd) },
            { label: 'Peak Date', value: fmtDateStr(peakDexDay.date) },
          ]
        : []),
      ...(endTvl?.tvlUsd ? [{ label: 'DeFi TVL', value: fmtCompactUsd(endTvl.tvlUsd) }] : []),
    ],
    source: haveDex ? SRC_LLAMA_CG : SRC_CG,
  });

  // 03 — The fee engine (Extinction Lab, live DeFiLlama fees), else the launch survival study
  let c3: WrappedCard;
  const econ = lab && lab.dexes.length ? dexEconomics(lab) : null;
  if (lab && econ) {
    const byName = (id: string) => lab.dexes.find((d) => d.dexId === id);
    const rateOf = (id: string): string | null => {
      const d = byName(id);
      const r = d ? dexFeeRate(d) : null;
      return r === null ? null : fmtFeeRate(r);
    };
    const pumpRate = rateOf('pump-fun');
    const swapRate = rateOf('pumpswap');
    const orcaRate = rateOf('orca');
    const haveFees = lab.dexes.some((d) => dexFees24h(d) !== null);
    const venues = haveFees
      ? [...lab.dexes].filter((d) => dexFees24h(d) !== null).sort((a, b) => (dexFees24h(b) ?? 0) - (dexFees24h(a) ?? 0)).slice(0, 4)
      : rankByVolume(lab).slice(0, 4);
    const bars = relativeBars(
      venues.map((d, i) => {
        const fees = dexFees24h(d);
        const rate = dexFeeRate(d);
        const value = haveFees ? fees ?? 0 : dexVolume24h(d);
        return {
          label: rate !== null ? `${d.name} · ${fmtFeeRate(rate)}` : d.name,
          value,
          valueText: haveFees ? `${fmtUsdShort(value)}/day` : `${fmtUsdShort(value)} vol`,
          accent: VENUE_ACCENTS[i % VENUE_ACCENTS.length],
        };
      }),
    );
    const topVenue = rankByVolume(lab)[0];
    const heroValue = econ.pumpFees24hUsd !== null && econ.pumpFees24hUsd > 0
      ? `${fmtUsdShort(econ.pumpFees24hUsd)}/day`
      : topVenue
        ? fmtUsdShort(dexVolume24h(topVenue))
        : fmtUsdShort(econ.totalVolume24hUsd);
    const heroSub = pumpRate && swapRate && orcaRate
      ? `Pump.fun (${pumpRate}) + PumpSwap (${swapRate}) vs. Orca (${orcaRate}) fee rate`
      : topVenue
        ? `${topVenue.name} 24h volume, top of ${lab.dexes.length} venues`
        : `24h volume across ${lab.dexes.length} venues`;
    c3 = card(prefix, 3, 'rare', undefined, {
      title: 'Launchpad Fee Machine',
      heroValue,
      heroSub,
      note: econ.pumpFeeSharePct !== null
        ? `The launchpads take ${Math.round(econ.pumpFeeSharePct)}% of tracked DEX fees on ${fmtUsdShort(econ.pumpVolume24hUsd)} of daily volume.`
        : `${fmtUsdShort(econ.totalVolume24hUsd)} traded in 24h across ${lab.dexes.length} Solana venues.`,
      accent: 'coral',
      bars: bars.length ? bars : undefined,
      stats: [
        ...(econ.pumpFees30dUsd ? [{ label: 'Launchpad fees 30d', value: fmtUsdShort(econ.pumpFees30dUsd) }] : []),
        { label: '24h DEX volume', value: fmtUsdShort(econ.totalVolume24hUsd) },
        ...(econ.totalFees24hUsd !== null ? [{ label: '24h fees', value: fmtUsdShort(econ.totalFees24hUsd) }] : []),
      ].slice(0, 3),
      source: SRC_LLAMA_CG,
    });
  } else {
    const study = world.survivalStudy;
    const cohorts = study.cohorts.filter((c) => c.sampledPools > 0);
    const day30 = cohorts.find((c) => c.day === 30) ?? cohorts[cohorts.length - 1];
    c3 = card(prefix, 3, 'rare', undefined, {
      title: 'Launchpad Survival',
      heroValue: day30 ? `${Math.round(day30.survivalRatePct)}%` : num(study.sampleSize),
      heroSub: day30 ? `of new Solana pools still alive at ${day30.ageLabel} · ${num(study.sampleSize)} sampled` : `${num(study.sampleSize)} new pools sampled`,
      note: (() => {
        const today = cohorts.find((c) => c.day === null);
        if (day30 && today && today !== day30) return `${Math.round(day30.survivalRatePct)}% of new pools still trade at ${day30.ageLabel}; ${Math.round(today.survivalRatePct)}% make it to today.`;
        return day30 ? `${Math.round(day30.survivalRatePct)}% of new Solana pools are still trading at ${day30.ageLabel}.` : `${num(study.sampleSize)} new Solana pools tracked from launch day.`;
      })(),
      accent: 'coral',
      bars: cohorts.slice(0, 4).map((c, i) => ({
        label: c.ageLabel,
        valueText: `${Math.round(c.survivalRatePct)}%`,
        pct: clampPct(c.survivalRatePct),
        accent: VENUE_ACCENTS[i % VENUE_ACCENTS.length],
      })),
      stats: [{ label: 'Pools sampled', value: num(study.sampleSize) }],
      source: SRC_CG,
    });
  }

  // 04 — Wall Street onchain
  const rwaBars: WrappedBarItem[] | undefined = catalog
    ? relativeBars(
        BUCKET_ROWS.filter((r) => catalog.countsByBucket[r.key] > 0).map((r) => ({
          label: r.label,
          value: catalog.countsByBucket[r.key],
          valueText: plural(catalog.countsByBucket[r.key], 'asset'),
          accent: r.accent,
        })),
      )
    : rwa?.solanaProtocols?.length
      ? relativeBars(
          rwa.solanaProtocols.slice(0, 3).map((p, i) => ({
            label: p.name,
            value: p.solanaTvlUsd,
            valueText: fmtCompactUsd(p.solanaTvlUsd),
            accent: (['teal', 'sky', 'amber'] as const)[i],
          })),
        )
      : undefined;
  const spread = rwa?.spotSpread;
  const topProtocol = rwa?.solanaProtocols?.[0];
  const c4 = card(prefix, 4, 'rare', undefined, {
    title: 'Wall Street Onchain',
    heroValue: catalog ? `${num(catalog.totalCount)} RWAs` : '24/7 Markets',
    heroSub: rwaTvl
      ? `${fmtCompactUsd(rwaTvl)} Solana RWA TVL · Stocks, Treasuries & Gold trading 24/7`
      : 'Tokenized equities, Treasuries & gold live on Solana',
    note: spread
      ? `Onchain ${spread.symbol} tracks its reference price within ${Math.abs(spread.spreadPct).toFixed(2)}%, around the clock.`
      : topProtocol
        ? `${topProtocol.name} leads with ${fmtCompactUsd(topProtocol.solanaTvlUsd)} on Solana.`
        : 'Stocks, Treasuries and gold settle on Solana while Wall Street sleeps.',
    accent: 'teal',
    bars: rwaBars?.length ? rwaBars : undefined,
    stats: [
      ...(rwaTvl ? [{ label: 'RWA TVL', value: fmtCompactUsd(rwaTvl) }] : []),
      ...(rwa ? [{ label: 'Issuers tracked', value: num(rwa.totalTrackedIssuers) }] : []),
    ],
    source: SRC_CG_LLAMA,
  });

  // 05 — Holo finale: the year's master specimen
  const yearVolume = haveDex ? `${bigUsd(totalDexVolUsd)} traded onchain` : `${bigUsd(totalMarketVol)} of SOL traded`;
  const shareLine = `${yearVolume} in 12 months — price ${yearReturnPct >= 0 ? 'climbed' : 'cooled'}, rails scaled.`;
  const masterTraits = [
    haveDex ? `${bigUsd(totalDexVolUsd)} DEX Year` : null,
    catalog ? `${num(catalog.totalCount)} Solana RWAs` : '24/7 Onchain Rails',
  ].filter((t): t is string => !!t);
  const c5 = card(prefix, 5, 'holo', 'SOLANA MASTER', {
    title: `Solana · ${year} Wrapped`,
    heroValue: 'Solana',
    heroSub: shareLine,
    note: `${window.label}: SOL ${signedPct(yearReturnPct)}${peakTvl?.tvlUsd ? `, DeFi TVL peaked at ${fmtCompactUsd(peakTvl.tvlUsd)}` : ''}.`,
    accent: 'gold',
    creature: 'gecko',
    showTerrain: true,
    terrainDays: WRAPPED_YEAR_DAYS,
    traits: masterTraits,
    stats: [
      { label: '12m DEX Vol', value: haveDex ? bigUsd(totalDexVolUsd) : '—' },
      { label: 'Peak Day', value: peakDexDay?.dexVolumeUsd ? fmtCompactUsd(peakDexDay.dexVolumeUsd) : '—' },
      { label: 'Solana RWAs', value: catalog ? num(catalog.totalCount) : rwaTvl ? fmtCompactUsd(rwaTvl) : '—' },
      { label: 'DeFi TVL', value: endTvl?.tvlUsd ? fmtCompactUsd(endTvl.tvlUsd) : '—' },
    ],
    source: SRC_CG_LLAMA,
  });

  const shareText = [
    `Ripped the Solana Wrapped ${year} pack (last 12 months): SOLANA MASTER.`,
    [
      `SOL ${fmtUsd(endPrice, 2)} (${signedPct(yearReturnPct)})`,
      haveDex ? `${bigUsd(totalDexVolUsd)} DEX volume` : null,
      peakDexDay?.dexVolumeUsd ? `peak day ${fmtCompactUsd(peakDexDay.dexVolumeUsd)}` : null,
      catalog ? `${num(catalog.totalCount)} RWAs onchain` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    'Solana Wrapped by Origins · data: CoinGecko · DeFiLlama',
  ].join('\n');

  return {
    kind: 'solana',
    packTitle: `Solana ${year} Pack`,
    packSubtitle: `Solana's last 12 months in five cards · ${window.label}`,
    packEdition: `Solana Wrapped · ${year}`,
    packStamp: `EDITION ${year}`,
    accent: 'gold',
    holoTier: 'SOLANA MASTER',
    cards: [c1, c2, c3, c4, c5],
    windowLabel: window.label,
    shareText,
    shareLine,
  };
}
