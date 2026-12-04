// Solana Wrapped: the collector deck behind the booster pack.
//
// One scope: the rolling last 12 months (365 days ending on the data's last day). The Solana Pack is nine
// cards: the year's market moments drawn as charts, each paired with a dated, primary-sourced news line
// from news2026.ts only when the news date falls on the moment the data pins, then the year's two protocol
// upgrades and a holo finale. The Wallet Pack is adaptive: every slide has an eligibility rule, a wallet
// that fails one simply does not get that slide, and the deck is renumbered 01/N … N/N. No slide is ever
// built to say that something did not happen.
//
// Dates: CoinGecko's daily point stamped 00:00 UTC is the previous UTC day's close, so every price date
// shown goes through `effectiveCloseDate`. DeFiLlama's DEX volume and TVL are already per UTC day.

import type { DailyPoint, ExtinctionLabData, RwaBiomeData, WalletLife, WorldData } from '../../../shared/types.ts';
import { PERSONAS } from '../../../shared/personas.ts';
import { fmtCompactUsd, fmtUsd } from '../world/terrain.ts';
import { dexEconomics, dexFeeRate, dexFees24h, dexVolume24h, fmtFeeRate, fmtUsdShort, rankByVolume } from '../lab/labData.ts';
import { NEWS_2026, type NewsId, type NewsItem } from './news2026.ts';

export type CardRarity = 'common' | 'uncommon' | 'rare' | 'holo';
export type WrappedPackKind = 'wallet' | 'solana';
export type CardAccent = 'amber' | 'teal' | 'sky' | 'coral' | 'gold';
/** A flat-vector tritone: [highlight, midtone, deep background]. */
export type CardPalette = readonly [string, string, string];
export type CardVisualKind = 'chart' | 'clock-rings' | 'solana-clock' | 'podium' | 'dual-client' | 'terrain' | 'rhythm' | 'bars' | 'split';
/** Which of the slide layouts a card wants (the renderer falls back to `visualKind` when it has none). */
export type CardLayout = 'giant-number' | 'chart-first' | 'podium' | 'dial' | 'ladder' | 'shield' | 'dual-client' | 'holo';

/** The wallet's first swap of the year, for a token emblem on a 24-hour dial marking the exact UTC minute. */
export interface WrappedFirstSwapVisual {
  symbol: string;
  hourUtc: number;
  minuteUtc: number;
  /** '3 Dec' */
  dateLabel: string;
  /** '$12.27' */
  valueText: string;
}

/** The best matched trade as a buy → sell price ladder. */
export interface WrappedLadderVisual {
  symbol: string;
  buyPrice: string;
  sellPrice: string;
  roiText: string;
  profitText: string;
  sinceYear: string;
}

/** The Spam Shield: a shield ringed by one dot per spam sender. */
export interface WrappedShieldVisual {
  blockedCount: number;
  sendersCount: number;
}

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

/** One bar of a rhythm chart (calendar months, or 24 UTC hours), oldest first. */
export interface WrappedRhythmBar {
  label: string;
  value: number;
  valueText: string;
  highlight?: boolean;
  partial?: boolean;
}

/** One sample of a card's moment chart. */
export interface WrappedChartPoint {
  /** Short date/time label for hover & axis, e.g. '14 Jan' or 'Sun 02:00 ET' */
  label: string;
  value: number;
  /** Formatted value for the hover caption, e.g. '$146.51' or '$8.4B' */
  valueText: string;
  /** Shades this column's background (crash window, rally window, NYSE-closed hours) */
  shaded?: boolean;
}

export interface WrappedChartPin {
  /** Index into points[] */
  index: number;
  /** Concise callout, e.g. '14 Jan · $146.51' */
  label: string;
  accent?: CardAccent;
}

export interface WrappedChart {
  /** 'line' = soft area + crisp curve; 'spikes' = dense vertical impulse bars */
  kind: 'line' | 'spikes';
  points: WrappedChartPoint[];
  pins: WrappedChartPin[];
  /** What the shaded columns mean, shown in the chart footer when not hovering */
  shadeNote?: string;
  yMin: number;
  yMax: number;
  yMinLabel: string;
  yMaxLabel: string;
  xStartLabel: string;
  xEndLabel: string;
}

/** A hero figure as a number, for a kinetic count-up that lands exactly on `heroValue`. */
export interface WrappedCountUp {
  prefix?: string;
  value: number;
  decimals?: number;
  suffix?: string;
}

/** Two concentric rings comparing a long duration with a short one (Alpenglow's finality). */
export interface WrappedRingCompare {
  outerLabel: string;
  outerValue: string;
  innerLabel: string;
  innerValue: string;
  multiplier: string;
}

export interface WrappedPodiumItem {
  symbol: string;
  name: string;
  /** Signed 1-year return, percent */
  pct: number;
  valueText: string;
}

export interface WrappedCard {
  id: string;
  /** UTC calendar date or month for the journey ridge. */
  focusDate?: string;
  /** 1-based position in the deck */
  index: number;
  /** Cards in the deck */
  total: number;
  rarity: CardRarity;
  /** Short badge on the card frame, e.g. 'COMMON', 'RARE', 'HOLO RARE' or 'GENESIS FOIL' */
  rarityLabel: string;
  /** Collector card serial number, e.g. 'SOL-2026 · 01/09' or 'WLT-9AhK · 05/06' */
  serial: string;
  /** 2–4 word upper-case kicker, e.g. '14 JAN · YEAR SUMMIT' */
  kicker?: string;
  /** Headline, ≤ 9 words */
  title: string;
  /** Primary hero figure (e.g. '$146.51', '$1.02T', '150ms') */
  heroValue: string;
  /** Short descriptor right under heroValue */
  heroSub: string;
  /** A dated news catalyst for this moment, ≤ 8 words (from news2026.ts) */
  newsTag?: string;
  /** Legacy paragraph; the decks keep it empty so the slide carries itself */
  note: string;
  accent: CardAccent;
  /** This card's own tritone, so no two adjacent cards read as the same dark box */
  palette?: CardPalette;
  /** Which bespoke graphic the card wants; legacy fields (chart, bars, rhythm) stay as fallbacks */
  visualKind?: CardVisualKind;
  ringCompare?: WrappedRingCompare;
  /** 24 UTC hour counts, index 0..23 (the Solana Clock) */
  clockHours?: number[];
  podium?: WrappedPodiumItem[];
  /** Optional creature key from ART / AnimatedCreature (personaId or 'gecko') */
  creature?: string;
  /** Whether to render the mini Solana terrain ridge inside the card art window */
  showTerrain?: boolean;
  /** How many trailing days of world.daily the terrain draws (365: the Wrapped year) */
  terrainDays?: number;
  /** Optional hatch date for highlighting the wallet's trail on the mini terrain */
  highlightSinceDate?: string;
  /** Optional flat horizontal bar breakdown */
  bars?: WrappedBarItem[];
  /** Optional moment chart (takes the card's art window) */
  chart?: WrappedChart;
  /** Optional rhythm bars, oldest first */
  rhythm?: WrappedRhythmBar[];
  /** One line under the rhythm */
  rhythmCaption?: string;
  /** Numeric target for the hero count-up; formats back to exactly `heroValue` */
  countUp?: WrappedCountUp;
  /** Optional side-by-side split */
  split?: {
    left: { label: string; value: string; sub?: string; tone?: 'up' | 'down' | 'default' };
    right: { label: string; value: string; sub?: string; tone?: 'up' | 'down' | 'default' };
  };
  /** Up to 4 concise flat stats, complementary to the hero (never a repeat of it) */
  stats: WrappedStat[];
  /** Optional trait chips (max 2) */
  traits?: string[];
  /** Source line for footer */
  source: string;
  /** The layout this slide is drawn with */
  layout?: CardLayout;
  firstSwapVisual?: WrappedFirstSwapVisual;
  ladderVisual?: WrappedLadderVisual;
  shieldVisual?: WrappedShieldVisual;
  /** One line tying a wallet moment back to the Solana pack, e.g. 'You traded the Feb 5 crash.' */
  callbackLine?: string;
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
  /** Cards in reveal order; the last is always the Holo finale */
  cards: WrappedCard[];
  /** The rolling 12-month window the deck covers, e.g. 'Dec 2025 – Dec 2026' */
  windowLabel: string;
  /** Pre-composed X share copy */
  shareText: string;
  /** Address if wallet pack */
  address?: string;
  /** Persona id if wallet pack (for AnimatedCreature & PNG export) */
  personaId?: string;
  /** Share tagline for the Holo finale */
  shareLine: string;
}

// ---------------------------------------------------------------------------
// Palettes: one tritone per slide type
// ---------------------------------------------------------------------------

export const PALETTES = {
  summit: ['#efa062', '#d96972', '#2b1b4a'],
  impact: ['#ed675c', '#ecae98', '#280d1d'],
  velocity: ['#efbd5b', '#599ee3', '#111934'],
  seasons: ['#789de4', '#ecc576', '#141d39'],
  podium: ['#59c4a2', '#c0d7b3', '#0e2623'],
  wallStreet: ['#72bcdb', '#e6c795', '#101e32'],
  alpenglow: ['#e788b5', '#efb4a5', '#281940'],
  solanaOne: ['#34d399', '#d99b26', '#0b1e20'],
  finale: ['#efb653', '#e8cd9c', '#20152f'],
  intro: ['#76aaf0', '#68c2bd', '#132442'],
  clock: ['#e8b65e', '#d57595', '#281937'],
  spam: ['#38d9a9', '#2b8a89', '#091b22'],
  hallOfFame: ['#eca271', '#dba044', '#302018'],
  stack: ['#f0c35a', '#6fcfb8', '#10233a'],
  flows: ['#a493f2', '#e5a6c6', '#1b1638'],
} as const satisfies Record<string, CardPalette>;

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

const RARITY_LABEL: Record<Exclude<CardRarity, 'holo'>, string> = { common: 'COMMON', uncommon: 'UNCOMMON', rare: 'RARE' };
const SRC_CG = 'CoinGecko Pro';
const SRC_CG_LLAMA = 'CoinGecko Pro · DeFiLlama';
const SRC_LLAMA_CG = 'DeFiLlama · CoinGecko Pro';
const SRC_CG_HELIUS = 'CoinGecko Pro · Helius';
const SRC_HELIUS_CG = 'Helius · CoinGecko Pro';

/** The Wrapped year: the window's last day and the 364 before it. */
export const WRAPPED_YEAR_DAYS = 365;
const DAY_MS = 86_400_000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** FTX filed for bankruptcy on 11 Nov 2022. */
const FTX_FELL = '2022-11-11';

const BAR_ACCENTS = ['teal', 'sky', 'amber', 'coral'] as const;

const pad2 = (n: number): string => String(n).padStart(2, '0');
const num = (n: number): string => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;
const ticker = (symbol: string): string => `$${symbol.replace(/^\$+/, '').toUpperCase()}`;
const clampPct = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0);
const signedPct = (n: number, digits = 1): string => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}%`;
/** '+251%' above 100, '+18.3%' below. */
const returnPct = (n: number): string => signedPct(n, Math.abs(n) >= 100 ? 0 : 1);

const isoDay = (ts: number): string => new Date(ts).toISOString().slice(0, 10);
const isCompletedClose = (point: DailyPoint): boolean => point.ts % DAY_MS === 0;
const addDays = (date: string, days: number): string => isoDay(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS);
const daysBetween = (a: string, b: string): number => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);
const monthYear = (date: string): string => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`;
/** '14 Jan' */
const fmtShortDate = (date: string): string => `${Number(date.slice(8, 10))} ${MONTHS[Number(date.slice(5, 7)) - 1]}`;
/** 'Jan 14' (headline order) */
const fmtMonDay = (date: string): string => `${MONTHS[Number(date.slice(5, 7)) - 1]} ${Number(date.slice(8, 10))}`;
/** '14 JAN' (kicker order) */
const kickerDate = (date: string): string => fmtShortDate(date).toUpperCase();

/** A token price that stays readable below a cent: '$0.000266', '$0.41', '$146.51'. */
const fmtPrice = (n: number): string => (Math.abs(n) > 0 && Math.abs(n) < 0.01 ? `$${n.toPrecision(3)}` : fmtUsd(n, 2));

/**
 * The calendar day a CoinGecko daily point actually closed. The 00:00 UTC snapshot stamped 'YYYY-MM-DD' is
 * the previous UTC day's close; the live point (stamped mid-day, today) is today's price so far.
 */
export function effectiveCloseDate(point: DailyPoint): string {
  return isCompletedClose(point) ? addDays(point.date, -1) : point.date;
}

/** The catalog entry `id` when its date lies in [from, to], else null: news never attaches to the wrong moment. */
function newsIn(id: NewsId, from: string, to: string): NewsItem | null {
  const item = NEWS_2026[id];
  return item.date >= from && item.date <= to ? item : null;
}

/** The rolling 365-day window ending on `to` ('YYYY-MM-DD'). */
function rollingWindow(to: string): { from: string; to: string; label: string } {
  const from = addDays(to, -(WRAPPED_YEAR_DAYS - 1));
  return { from, to, label: `${monthYear(from)} – ${monthYear(to)}` };
}

/**
 * Parse a formatted hero figure ('$1.02T', '1,204 swaps', '$146.51', '+30.1%') back into a count-up target,
 * so the animation always lands on exactly the text shown. Non-numeric heroes get none.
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

/** A card before it knows its place in the deck. */
type CardBody = Omit<WrappedCard, 'id' | 'index' | 'total' | 'rarity' | 'rarityLabel' | 'serial'> & {
  id?: string;
  rarity?: CardRarity;
  rarityLabel?: string;
};

/**
 * Number a list of card bodies 01/N … N/N. Rarity climbs with position (common → uncommon → rare) unless a
 * body sets its own; a numeric hero gets its count-up parsed from its text unless it sets `countUp: undefined`.
 */
function numberCards(prefix: string, bodies: CardBody[]): WrappedCard[] {
  const total = bodies.length;
  return bodies.map((body, i) => {
    const index = i + 1;
    const rarity: CardRarity = body.rarity ?? (index / total <= 0.34 ? 'common' : index / total <= 0.67 ? 'uncommon' : 'rare');
    const countUp = 'countUp' in body ? body.countUp : countUpOf(body.heroValue);
    const { id, countUp: _c, rarity: _r, rarityLabel, ...rest } = body;
    return {
      id: id ?? `${prefix.toLowerCase()}-${pad2(index)}`,
      index,
      total,
      rarity,
      rarityLabel: rarityLabel ?? (rarity === 'holo' ? 'HOLO RARE' : RARITY_LABEL[rarity]),
      serial: `${prefix} · ${pad2(index)}/${pad2(total)}`,
      ...rest,
      ...(countUp ? { countUp } : {}),
    };
  });
}

/** Bars scaled against the largest magnitude, so the leader always fills the track. */
function relativeBars(items: Array<{ label: string; value: number; valueText: string; accent: CardAccent }>): WrappedBarItem[] {
  const max = Math.max(0, ...items.map((i) => Math.abs(i.value)));
  return items.map((i) => ({ label: i.label, valueText: i.valueText, accent: i.accent, pct: max > 0 ? Math.max(3, clampPct((Math.abs(i.value) / max) * 100)) : 0 }));
}

/** Rhythm bars with the single peak highlighted (none when every bar is zero). */
function rhythmBars(bars: Array<{ label: string; value: number; valueText: string }>): WrappedRhythmBar[] {
  let peak = -1;
  bars.forEach((m, i) => {
    if (m.value > 0 && (peak < 0 || m.value > bars[peak].value)) peak = i;
  });
  return bars.map((m, i) => ({ ...m, ...(i === peak ? { highlight: true } : {}) }));
}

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

/** The trailing 365 days of world.daily (the Wrapped year), shared by the deck, the card UI and the PNG. */
export function wrappedYearDaily(world: WorldData, days = WRAPPED_YEAR_DAYS): DailyPoint[] {
  const daily = world.daily;
  if (!daily.length) return daily;
  const from = addDays(daily[daily.length - 1].date, -(days - 1));
  return daily.filter((d) => d.date >= from);
}

/** The CoinGecko point carrying `date`'s close (the next day's 00:00 snapshot, or today's live point). */
export function closeOn(daily: DailyPoint[], date: string): DailyPoint | null {
  for (let i = daily.length - 1; i >= 0; i--) {
    const eff = effectiveCloseDate(daily[i]);
    if (eff === date) return daily[i];
    if (eff < date) break;
  }
  return null;
}

/**
 * SOL's close on the wallet's hatch day: the one number the age card's title and its chart pin both print.
 * The point comes from world.daily by true close date (the server's `hatchSolCloseUsd` follows the same rule
 * and only stands in when world.daily does not reach that day).
 */
export function hatchSolClose(life: WalletLife, world: WorldData): { price: number; point: DailyPoint | null } | null {
  const point = closeOn(world.daily, life.hatchDate);
  if (point && point.price > 0) return { price: point.price, point };
  const cached = life.yearInReview?.hatchSolCloseUsd;
  return typeof cached === 'number' && cached > 0 ? { price: cached, point: null } : null;
}

// ---------------------------------------------------------------------------
// Moment charts
// ---------------------------------------------------------------------------

/** Line and spike charts are thinned to about this many columns: crisp at card size, cheap to draw. */
const CHART_POINTS = 76;

/**
 * Thin a series to about `target` columns, one per equal bucket, without ever dropping a point in `keep`
 * (the pinned peaks, troughs and events). A bucket without a kept point keeps its maximum for spikes (so
 * a peak never shrinks) and its point farthest from the bucket mean for lines (so swings survive); the
 * first and last buckets keep the series' own ends. Shading follows the bucket's majority.
 */
function thin(points: WrappedChartPoint[], keep: number[], kind: WrappedChart['kind'], target = CHART_POINTS): { points: WrappedChartPoint[]; at: (i: number) => number } {
  const n = points.length;
  if (n <= target) return { points, at: (i) => i };
  const out: WrappedChartPoint[] = [];
  const bucketOf: number[] = new Array(n);
  for (let b = 0; b < target; b++) {
    const lo = Math.floor((b * n) / target);
    const hi = Math.floor(((b + 1) * n) / target);
    for (let i = lo; i < hi; i++) bucketOf[i] = b;
    let pick = keep.find((k) => k >= lo && k < hi);
    if (pick === undefined) {
      if (b === 0) pick = lo;
      else if (b === target - 1) pick = hi - 1;
      else {
        let mean = 0;
        for (let i = lo; i < hi; i++) mean += points[i].value;
        mean /= hi - lo;
        pick = lo;
        for (let i = lo; i < hi; i++) {
          const better = kind === 'spikes' ? points[i].value > points[pick].value : Math.abs(points[i].value - mean) > Math.abs(points[pick].value - mean);
          if (better) pick = i;
        }
      }
    }
    let shadedCount = 0;
    for (let i = lo; i < hi; i++) if (points[i].shaded) shadedCount++;
    const { shaded: _drop, ...rest } = points[pick];
    out.push(shadedCount * 2 > hi - lo ? { ...rest, shaded: true } : rest);
  }
  return { points: out, at: (i) => bucketOf[Math.max(0, Math.min(n - 1, i))] };
}

/** Build a chart: thin the series around its pins, then label its value range with `fmtAxis`. */
function momentChart(
  kind: WrappedChart['kind'],
  raw: WrappedChartPoint[],
  pins: WrappedChartPin[],
  fmtAxis: (n: number) => string,
  x: { start: string; end: string } | undefined,
  shadeNote?: string,
): WrappedChart | undefined {
  if (raw.length < 2) return undefined;
  const { points, at } = thin(raw, pins.map((p) => p.index), kind);
  const values = points.map((p) => p.value);
  const low = kind === 'spikes' ? 0 : Math.min(...values);
  const high = Math.max(...values);
  const roughStep = Math.max(high - low, Math.abs(high) * 0.01, 0.01) / 3;
  const scale = 10 ** Math.floor(Math.log10(roughStep));
  const step = ([1, 2, 2.5, 5, 10].find((n) => n * scale >= roughStep) ?? 10) * scale;
  const yMin = kind === 'spikes' ? 0 : Math.max(0, (Math.ceil(low / step) - 1) * step);
  const yMax = (Math.floor(high / step) + 1) * step;
  return {
    kind,
    points,
    pins: pins.map((p) => ({ ...p, index: at(p.index) })),
    ...(shadeNote && points.some((p) => p.shaded) ? { shadeNote } : {}),
    yMin,
    yMax,
    yMinLabel: fmtAxis(yMin),
    yMaxLabel: fmtAxis(yMax),
    xStartLabel: x?.start ?? points[0].label,
    xEndLabel: x?.end ?? points[points.length - 1].label,
  };
}

/** Compact currency labels that omit trailing zeros on whole ticks. */
const axisUsd = (n: number): string => fmtCompactUsd(n).replace(/\.0+(?=[KMBT]?$)/, '');

/** A run of CoinGecko daily points as price samples labelled by their true close date. */
function pricePoints(days: DailyPoint[], shade?: (i: number) => boolean): WrappedChartPoint[] {
  return days.map((d, i) => ({ label: fmtShortDate(effectiveCloseDate(d)), value: d.price, valueText: fmtUsd(d.price, 2), ...(shade?.(i) ? { shaded: true } : {}) }));
}

/** A price chart's x-axis ends, by true close date. */
const priceAxis = (days: DailyPoint[]): { start: string; end: string } => ({
  start: fmtShortDate(effectiveCloseDate(days[0])),
  end: fmtShortDate(effectiveCloseDate(days[days.length - 1])),
});

/** The 7-day window (by close) with the lowest (`dir` −1) or highest (+1) return. */
function extremeWeek(days: DailyPoint[], dir: 1 | -1): { from: number; to: number; pct: number } | null {
  let best: { from: number; to: number; pct: number } | null = null;
  let from = 0;
  for (let to = 1; to < days.length; to++) {
    const target = days[to].ts - 7 * DAY_MS;
    // The target advances with the closes, so the nearest start can only move forward.
    while (from + 1 < to && Math.abs(days[from + 1].ts - target) <= Math.abs(days[from].ts - target)) {
      from++;
    }
    const elapsed = days[to].ts - days[from].ts;
    if (elapsed < 5.5 * DAY_MS || elapsed > 8.5 * DAY_MS) continue;
    const a = days[from].price;
    const b = days[to].price;
    if (!(a > 0 && b > 0)) continue;
    const pct = (b / a - 1) * 100;
    if (!best || pct * dir > best.pct * dir) best = { from, to, pct };
  }
  return best;
}

/** The lowest (−1) or highest (+1) return between consecutive UTC closes. */
function extremeDay(days: DailyPoint[], dir: 1 | -1): { index: number; pct: number } | null {
  let best: { index: number; pct: number } | null = null;
  for (let i = 1; i < days.length; i++) {
    if (days[i].ts - days[i - 1].ts !== DAY_MS) continue;
    const a = days[i - 1].price;
    const b = days[i].price;
    if (!(a > 0 && b > 0)) continue;
    const pct = (b / a - 1) * 100;
    if (!best || pct * dir > best.pct * dir) best = { index: i, pct };
  }
  return best;
}


// ---------------------------------------------------------------------------
// Wallet Pack: 3–10 adaptive slides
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

/** Non-finale wallet slides, in the order they are kept when more than seven qualify. */
type WalletSlide = 'intro' | 'age' | 'nonstop' | 'stack' | 'top' | 'day' | 'homeDex' | 'flows' | 'spam' | 'hallOfFame' | 'rhythm' | 'clock';
// The year's habits (rhythm, clock) outrank the venue split, and Spam Shield (already gated on spam drowning
// out real activity) comes last.
const WALLET_PRIORITY: WalletSlide[] = ['intro', 'age', 'nonstop', 'stack', 'top', 'day', 'rhythm', 'flows', 'clock', 'hallOfFame', 'homeDex', 'spam'];
/** The order kept slides are dealt in: a story from first swap to the year's habits. */
const WALLET_ORDER: WalletSlide[] = ['intro', 'age', 'nonstop', 'stack', 'rhythm', 'top', 'day', 'homeDex', 'flows', 'clock', 'spam', 'hallOfFame'];
const MAX_WALLET_SLIDES = 9;
/** Slides that need the whole year's rows: first swap, months, day, hours, venue share, transfer totals (the token rank falls back to the bag). */
/** Slides built on transfer totals or on the hour mix of swaps and transfers. */
const PARTIAL_MOVES_UNSAFE: WalletSlide[] = ['clock', 'spam', 'flows'];
const PARTIAL_UNSAFE: WalletSlide[] = ['intro', 'rhythm', 'day', 'homeDex', 'clock', 'spam', 'flows'];

/** SOL amounts that stay readable from dust to whales: '0.214', '12.4', '1,204'. */
const fmtSol = (n: number): string =>
  n >= 100 ? Math.round(n).toLocaleString('en-US') : n >= 10 ? n.toFixed(1) : n >= 1 ? n.toFixed(2) : n.toFixed(3);
const axisSol = (n: number): string => `${fmtSol(n).replace(/\.0+$/, '')} SOL`;

/** UTC hours counted as night: 21:00–05:59. */
const isNightHour = (h: number): boolean => h >= 21 || h < 6;

/** The Solana pack's two market moments a wallet's own day can call back to (± 3 days). */
const CALLBACKS: Array<{ id: NewsId; line: string }> = [
  { id: 'crash-feb5', line: 'You traded the Feb 5 crash.' },
  { id: 'squeeze-aug19', line: 'You caught the Aug 19 squeeze.' },
];

/** The callback for the first of `dates` within 3 days of a Solana-pack moment, else undefined. */
function callbackFor(dates: Array<string | undefined>): string | undefined {
  for (const date of dates) {
    if (!date) continue;
    const hit = CALLBACKS.find((c) => Math.abs(daysBetween(NEWS_2026[c.id].date, date)) <= 3);
    if (hit) return hit.line;
  }
  return undefined;
}

export function buildWalletWrappedDeck(life: WalletLife, world: WorldData): WrappedDeck {
  const prefix = `WLT-${life.address.slice(0, 4)}`;
  const yr = life.yearInReview ?? null;
  const window = yr
    ? { from: yr.windowFrom, to: yr.windowTo, label: `${monthYear(yr.windowFrom)} – ${monthYear(yr.windowTo)}` }
    : rollingWindow(life.generatedAt.slice(0, 10));
  const buckets = yr?.monthlyActivity ?? [];
  const activeMonths = buckets.filter((m) => m.trades + m.transfers > 0).length;
  const year = window.to.slice(0, 4);
  const tier = computeWalletHoloTier(life);
  const persona = PERSONAS.find((p) => p.id === life.persona.primary.id);
  const shareLine = persona?.shareLine ?? '';
  const portfolio = life.aliveToday.totalValueUsd;
  const trades = yr?.tradesCount ?? 0;
  const transfers = yr?.transfersCount ?? 0;
  const yearDaily = wrappedYearDaily(world);
  const slides = new Map<WalletSlide, CardBody>();
  const partial = yr?.truncated === true;
  /** Transfers overflowed (swaps may still be whole): transfer totals and anything mixing them are lower bounds. */
  const partialMoves = yr?.transfersTruncated === true;

  // Intro Token: the year's first non-dust swap, on a 24-hour dial.
  const intro = yr?.introSwap;
  if (intro) {
    const time = intro.timestampIso.slice(11, 16);
    slides.set('intro', {
      focusDate: intro.date,
      kicker: 'FIRST SWAP',
      title: `Your year began with ${ticker(intro.symbol)}.`,
      heroValue: ticker(intro.symbol),
      countUp: undefined,
      heroSub: `${fmtShortDate(intro.date)} · ${time} UTC · ${fmtCompactUsd(intro.valueUsd)}`,
      note: '',
      accent: 'sky',
      palette: PALETTES.intro,
      layout: 'dial',
      firstSwapVisual: {
        symbol: ticker(intro.symbol),
        hourUtc: Number(time.slice(0, 2)),
        minuteUtc: Number(time.slice(3, 5)),
        dateLabel: fmtShortDate(intro.date),
        valueText: fmtCompactUsd(intro.valueUsd),
      },
      stats: intro.dex ? [{ label: 'Swapped On', value: intro.dex }] : [],
      source: SRC_CG,
    });
  }

  // Solana Age: always. SOL's close on the hatch day (one number for title and pin), and how near FTX's fall.
  const hatch = hatchSolClose(life, world);
  {
    const sinceFtx = daysBetween(FTX_FELL, life.hatchDate);
    const chapter = sinceFtx >= 0 && sinceFtx <= 90 ? `${plural(sinceFtx, 'day')} after FTX fell` : `Chapter: ${life.hatchEraName}`;
    const from = addDays(life.hatchDate, -30);
    const span = world.daily.filter((d) => effectiveCloseDate(d) >= from);
    const pinI = hatch?.point ? span.indexOf(hatch.point) : -1;
    const endPrice = world.daily[world.daily.length - 1]?.price;
    slides.set('age', {
      focusDate: life.hatchDate,
      kicker: `HATCHED ${kickerDate(life.hatchDate)} ${life.hatchDate.slice(0, 4)}`,
      title: hatch ? `Born when SOL was ${fmtUsd(hatch.price, 2)}.` : `Born in ${monthYear(life.hatchDate)}.`,
      heroValue: plural(life.daysAlive, 'day'),
      heroSub: chapter,
      note: '',
      accent: 'amber',
      palette: PALETTES.summit,
      layout: 'chart-first',
      visualKind: 'chart',
      chart:
        span.length > 1
          ? momentChart('line', pricePoints(span), hatch && pinI >= 0 ? [{ index: pinI, label: `Hatched · ${fmtUsd(hatch.price, 2)}`, accent: 'gold' }] : [], axisUsd, priceAxis(span))
          : undefined,
      stats: [
        ...(endPrice ? [{ label: 'SOL Today', value: fmtUsd(endPrice, 2) }] : []),
        ...(life.fundedBy ? [{ label: 'First SOL From', value: life.fundedBy.name }] : []),
      ],
      source: life.fundedBy ? SRC_CG_HELIUS : SRC_CG,
    });
  }

  // SOL Stack: native SOL at each week's end (Helius), when the wallet held a real stack (1+ SOL at peak) that moved.
  const stack = yr?.solStack ?? [];
  const stackPeak = stack.reduce<(typeof stack)[number] | null>((best, p) => (!best || p.sol > best.sol ? p : best), null);
  const stackLow = Math.min(...stack.map((p) => p.sol));
  if (stack.length >= 8 && stackPeak && stackPeak.sol >= 1 && stackPeak.sol - stackLow >= 0.1 * stackPeak.sol) {
    const first = stack[0];
    const last = stack[stack.length - 1];
    const solToday = world.daily[world.daily.length - 1]?.price;
    const title = first.sol < 0.01 && last.sol > 0
      ? 'You built a SOL stack.'
      : last.sol >= first.sol * 1.25
        ? 'Your SOL stack grew.'
        : last.sol <= first.sol * 0.75
          ? 'Your SOL stack thinned.'
          : 'You held your SOL steady.';
    const peakI = stack.indexOf(stackPeak);
    slides.set('stack', {
      focusDate: stackPeak.date,
      kicker: 'SOL STACK · WEEKLY',
      title,
      heroValue: `${fmtSol(last.sol)} SOL`,
      heroSub: first.sol >= 0.01 ? `from ${fmtSol(first.sol)} SOL on ${fmtShortDate(first.date)}` : `from zero on ${fmtShortDate(first.date)}`,
      note: '',
      accent: 'gold',
      palette: PALETTES.stack,
      layout: 'chart-first',
      visualKind: 'chart',
      chart: momentChart(
        'line',
        stack.map((p) => ({ label: fmtShortDate(p.date), value: p.sol, valueText: `${fmtSol(p.sol)} SOL` })),
        peakI < stack.length - 1 ? [{ index: peakI, label: `Peak · ${fmtSol(stackPeak.sol)} SOL`, accent: 'gold' }] : [],
        axisSol,
        { start: monthYear(first.date), end: monthYear(last.date) },
      ),
      stats: [
        ...(peakI < stack.length - 1 ? [{ label: `Peak · ${fmtShortDate(stackPeak.date)}`, value: `${fmtSol(stackPeak.sol)} SOL` }] : []),
        ...(solToday && last.sol > 0 ? [{ label: 'Worth Today', value: fmtCompactUsd(last.sol * solToday) }] : []),
      ],
      source: SRC_HELIUS_CG,
    });
  }

  // Gateways: the exchanges, bridges and payment apps the wallet moved the most value with.
  const flows = yr?.counterparties ?? [];
  if (flows.length && flows[0].volumeUsd >= 50) {
    const lead = flows[0];
    slides.set('flows', {
      kicker: 'ON & OFF RAMPS',
      title: `${lead.name} was your gateway.`,
      heroValue: fmtCompactUsd(lead.volumeUsd),
      heroSub: lead.inUsd > 0 && lead.outUsd > 0
        ? `moved between ${lead.name} and your wallet`
        : lead.inUsd > 0 ? `sent to you from ${lead.name}` : `sent from your wallet to ${lead.name}`,
      note: '',
      accent: 'sky',
      palette: PALETTES.flows,
      layout: 'podium',
      visualKind: 'bars',
      bars: relativeBars(flows.map((f, i) => ({ label: f.name, value: f.volumeUsd, valueText: fmtCompactUsd(f.volumeUsd), accent: BAR_ACCENTS[i] }))),
      // A two-way gateway splits its total; a one-way one already says its direction above.
      stats: lead.inUsd > 0 && lead.outUsd > 0
        ? [{ label: `From ${lead.name}`, value: fmtCompactUsd(lead.inUsd) }, { label: `To ${lead.name}`, value: fmtCompactUsd(lead.outUsd) }]
        : [{ label: 'Transfers', value: num(lead.transfers) }],
      source: SRC_HELIUS_CG,
    });
  }

  // 12-Month Rhythm: at least 3 swaps or 5 moves.
  if (yr && (trades >= 3 || transfers >= 5) && yr.monthlyActivity.length) {
    const traded = trades > 0;
    slides.set('rhythm', {
      focusDate: yr.busiestMonth?.month,
      kicker: '12-MONTH RHYTHM',
      title: yr.busiestMonth ? `${yr.busiestMonth.label} was your loudest month.` : 'Your year, month by month.',
      heroValue: plural(activeMonths, 'month'),
      heroSub: activeMonths === buckets.length ? 'Active in every calendar month' : 'With onchain activity',
      note: '',
      accent: 'sky',
      palette: PALETTES.velocity,
      layout: 'chart-first',
      visualKind: 'rhythm',
      rhythm: buckets.map((m) => {
        const value = traded ? m.trades : m.transfers;
        const partial = (m.month === window.from.slice(0, 7) && !window.from.endsWith('-01'))
          || (m.month === window.to.slice(0, 7) && addDays(window.to, 1).startsWith(m.month));
        return {
          label: m.label,
          value,
          valueText: plural(value, traded ? 'swap' : 'move'),
          highlight: m.month === yr.busiestMonth?.month && value < (traded ? trades : transfers),
          partial,
        };
      }),
      rhythmCaption: `${traded ? 'Swaps' : 'Moves'} per month`,
      stats: [
        ...(partialMoves ? [] : [{ label: 'Active Days', value: num(yr.activeDays) }]),
        ...(traded && yr.volumeUsd > 0 ? [{ label: '12m Volume', value: fmtCompactUsd(yr.volumeUsd) }] : []),
      ],
      source: SRC_CG,
    });
  }

  // Top Tokens (≥ 2 traded), else the Bag Today (≥ 2 holdings worth $1+).
  // One row per ticker: native SOL and wSOL (or two mints of one stablecoin) are one position on a card.
  const byTicker = new Map<string, (typeof life.aliveToday.holdings)[number]>();
  for (const h of life.aliveToday.holdings) {
    const k = ticker(h.symbol);
    const prev = byTicker.get(k);
    byTicker.set(k, prev ? { ...(prev.balanceUsd >= h.balanceUsd ? prev : h), balanceUsd: prev.balanceUsd + h.balanceUsd } : h);
  }
  const held = [...byTicker.values()].filter((h) => h.balanceUsd >= 1).sort((a, b) => b.balanceUsd - a.balanceUsd);
  const anchor = held.find((h) => !h.isStablecoin) ?? held[0];
  if (yr && yr.topTokens.length >= 2 && !partial) {
    const top = yr.topTokens[0];
    slides.set('top', {
      kicker: 'TOP TOKENS',
      title: `${ticker(top.symbol)} led your swaps.`,
      // The bars carry each token's swap count, so the hero is the share: one fact per figure.
      heroValue: `${Math.round((top.trades / Math.max(1, trades)) * 100)}%`,
      heroSub: `of your swaps involved ${ticker(top.symbol)}`,
      note: '',
      accent: 'teal',
      palette: PALETTES.podium,
      layout: 'podium',
      visualKind: 'bars',
      // Ranked by swap count, so the bars draw swap counts: a volume bar would break the ranking's order.
      bars: relativeBars(yr.topTokens.slice(0, 4).map((t, i) => ({ label: ticker(t.symbol), value: t.trades, valueText: plural(t.trades, 'swap'), accent: BAR_ACCENTS[i] }))),
      stats: [
        { label: 'Tokens Tried', value: num(yr.uniqueTokensTraded) },
        { label: 'Top Sector', value: shortHabitat(yr.primaryHabitatName) },
      ],
      source: SRC_CG,
    });
  } else if (held.length >= 2 && portfolio > 0) {
    slides.set('top', {
      kicker: 'YOUR BAG TODAY',
      title: `${ticker(anchor.symbol)} anchored your bag.`,
      heroValue: fmtCompactUsd(portfolio),
      heroSub: `${ticker(anchor.symbol)} is ${Math.round((anchor.balanceUsd / portfolio) * 100)}% of it`,
      note: '',
      accent: 'teal',
      palette: PALETTES.podium,
      layout: 'podium',
      visualKind: 'bars',
      bars: relativeBars(held.slice(0, 4).map((h, i) => ({ label: ticker(h.symbol), value: h.balanceUsd, valueText: fmtCompactUsd(h.balanceUsd), accent: BAR_ACCENTS[i] }))),
      stats: [
        { label: 'Tokens Held', value: num(held.length) },
        { label: 'Home Habitat', value: shortHabitat(life.primaryHabitatName) },
      ],
      source: SRC_CG,
    });
  }

  // Your Day on Solana's Chart: the busiest swap day, pinned on SOL's year, with a callback to the Solana pack.
  const big = yr?.biggestDay;
  if (big && big.trades > 0) {
    const dayPoint = closeOn(yearDaily, big.date);
    const pinI = dayPoint ? yearDaily.indexOf(dayPoint) : -1;
    const callbackLine = callbackFor([big.date, intro?.date]);
    const dayVolume = fmtCompactUsd(big.volumeUsd);
    const priceVerb = dayPoint && isCompletedClose(dayPoint) ? 'closed' : 'traded';
    slides.set('day', {
      focusDate: big.date,
      kicker: `${kickerDate(big.date)} · YOUR PEAK`,
      title: 'Your loudest day on Solana.',
      heroValue: big.trades === trades ? dayVolume : plural(big.trades, 'swap'),
      heroSub: dayPoint ? `SOL ${priceVerb} at ${fmtUsd(dayPoint.price, 2)} that day` : big.trades === trades ? 'Swapped on your biggest day' : `${dayVolume} swapped that day`,
      note: '',
      accent: 'coral',
      palette: PALETTES.alpenglow,
      layout: 'chart-first',
      visualKind: 'chart',
      chart: momentChart(
        'line',
        pricePoints(yearDaily),
        pinI >= 0 ? [{ index: pinI, label: 'Your peak', accent: 'coral' }] : [],
        axisUsd,
        { start: monthYear(window.from), end: monthYear(window.to) },
      ),
      stats: big.volumeUsd > 0 && dayPoint && big.trades !== trades ? [{ label: 'Day Volume', value: fmtCompactUsd(big.volumeUsd) }] : [],
      ...(callbackLine ? { callbackLine } : {}),
      source: SRC_CG,
    });
  }

  // Home DEX: at least 5 swaps on one venue.
  const home = yr?.homeDex;
  const hasHome = !!home && home.swaps >= 5;
  if (home && hasHome) {
    const share = Math.round(home.sharePct);
    slides.set('homeDex', {
      kicker: 'HOME BASE',
      title: `${home.dex} was home base.`,
      heroValue: `${share}%`,
      heroSub: `of your swaps ran through ${home.dex}`,
      note: '',
      accent: 'teal',
      palette: PALETTES.wallStreet,
      layout: 'giant-number',
      visualKind: 'bars',
      bars: [
        { label: home.dex, valueText: plural(home.swaps, 'swap'), pct: clampPct(share), accent: 'teal' },
        { label: 'Everywhere else', valueText: `${100 - share}%`, pct: clampPct(100 - share), accent: 'sky' },
      ],
      stats: [],
      source: SRC_CG,
    });
  }

  // Solana Clock: at least 10 timestamped moves.
  const hours = yr?.hourlyBuckets;
  const hourTotal = hours?.reduce((a, b) => a + b, 0) ?? 0;
  if (hours && hours.length === 24 && hourTotal >= 10) {
    const peakHour = hours.reduce((best, v, h) => (v > hours[best] ? h : best), 0);
    const night = hours.reduce((s, v, h) => s + (isNightHour(h) ? v : 0), 0);
    const nightPct = Math.round((night / hourTotal) * 100);
    const label = `${pad2(peakHour)}:00`;
    slides.set('clock', {
      kicker: 'THE SOLANA CLOCK',
      title: nightPct >= 50 ? 'A night owl onchain.' : 'You move in daylight.',
      heroValue: `${label} UTC`,
      countUp: undefined,
      // No move count here: the rhythm card already counts the year, and two counts would disagree.
      heroSub: 'Your busiest hour of the day',
      note: '',
      accent: 'gold',
      palette: PALETTES.clock,
      layout: 'dial',
      visualKind: 'solana-clock',
      clockHours: [...hours],
      rhythm: rhythmBars(hours.map((v, h) => ({ label: pad2(h), value: v, valueText: plural(v, 'move') }))),
      rhythmCaption: 'Moves per UTC hour',
      stats: [{ label: 'After Dark', value: `${nightPct}%` }],
      source: SRC_CG,
    });
  }

  // Spam Shield: only when spam drowns out the wallet's real activity (≥ 50 pings and over 10× its swaps).
  const spam = yr?.spamPingsBlocked ?? 0;
  if (spam >= 50 && spam > 10 * Math.max(1, trades)) {
    const senders = yr?.spamSendersCount ?? 0;
    slides.set('spam', {
      kicker: 'SPAM SHIELD',
      title: 'Spam dust, blocked.',
      heroValue: num(spam),
      heroSub: 'spam transfers kept out of your year',
      note: '',
      accent: 'teal',
      palette: PALETTES.spam,
      layout: 'shield',
      shieldVisual: { blockedCount: spam, sendersCount: senders },
      stats: senders ? [{ label: 'Senders', value: num(senders) }] : [],
      source: SRC_CG,
    });
  }

  // Hall of Fame: the best matched (bought and sold) trade on record, as a buy → sell ladder.
  const hof = yr?.matchedBestTrade;
  const hofProfit = hof && hof.matchedPnlUsd > 0 ? `+${fmtCompactUsd(hof.matchedPnlUsd)}` : null;
  if (hof && hofProfit) {
    const roiText = `+${Math.round(hof.roiPct)}%`;
    slides.set('hallOfFame', {
      kicker: `HALL OF FAME · SINCE ${hof.sinceYear}`,
      title: hof.isStakingHold ? 'Your best staking hold.' : 'Your best matched trade.',
      heroValue: hofProfit,
      heroSub: `Matched profit on ${ticker(hof.symbol)}`,
      note: '',
      accent: 'gold',
      palette: PALETTES.hallOfFame,
      layout: 'ladder',
      ladderVisual: {
        symbol: ticker(hof.symbol),
        buyPrice: fmtPrice(hof.avgBuyUsd),
        sellPrice: fmtPrice(hof.avgSellUsd),
        roiText,
        profitText: hofProfit,
        sinceYear: hof.sinceYear,
      },
      stats: [{ label: 'Return', value: roiText, tone: 'up' }],
      source: SRC_CG,
    });
  }

  // A truncated year (more rows than the pipeline reads) only knows a lower bound on its counts, and its
  // oldest rows per window are missing: drop every slide built on the year's shape or totals, and say so once.
  if (partialMoves) {
    for (const s of PARTIAL_MOVES_UNSAFE) slides.delete(s);
    if (trades === 0) slides.delete('rhythm');
  }
  if (partial) {
    for (const s of PARTIAL_UNSAFE) slides.delete(s);
    slides.set('nonstop', {
      kicker: 'NONSTOP',
      title: 'More swaps than we could count.',
      heroValue: `${num(trades)}+`,
      heroSub: 'swaps in 12 months, and we stopped reading',
      note: '',
      accent: 'coral',
      palette: PALETTES.impact,
      layout: 'giant-number',
      stats: [],
      source: SRC_CG,
    });
  }

  const kept = WALLET_PRIORITY.filter((s) => slides.has(s)).slice(0, MAX_WALLET_SLIDES);
  const ordered: CardBody[] = WALLET_ORDER.filter((s) => kept.includes(s)).map((s) => ({ ...slides.get(s)!, id: s }));

  // Species finale: always last. Four personal facts, one per slot, never a placeholder.
  const traits = life.persona.traits.slice(0, 2).map((t) => t.label);
  const topToken = partial ? undefined : yr?.topTokens[0];
  const hasRhythm = kept.includes('rhythm');
  const hasBag = kept.includes('top') && (partial || (yr?.topTokens.length ?? 0) < 2);
  const pick = (...options: Array<WrappedStat | null | false | undefined>): WrappedStat | null => options.find((o): o is WrappedStat => !!o) ?? null;
  const finaleStats = [
    pick(
      topToken && { label: 'Top Token', value: ticker(topToken.symbol) },
      anchor && { label: 'Top Holding', value: ticker(anchor.symbol) },
      { label: 'Hatch Chapter', value: life.hatchEraName },
    ),
    pick(!partial && home && hasHome && { label: 'Home DEX', value: home.dex }, { label: 'Hatched', value: monthYear(life.hatchDate) }),
    pick(
      trades > 0 && { label: '12m Swaps', value: partial ? `${num(trades)}+` : num(trades) },
      hasRhythm && transfers > 0 && { label: '12m Moves', value: partialMoves ? `${num(transfers)}+` : num(transfers) },
      activeMonths > 0 && { label: 'Active Months', value: num(activeMonths) },
      life.erasSurvived.length > 0 && { label: 'Eras Lived', value: num(life.erasSurvived.length) },
      { label: 'Home Habitat', value: shortHabitat(life.primaryHabitatName) },
    ),
    pick(
      hof && { label: 'Best Trade', value: ticker(hof.symbol), tone: 'up' },
      hasBag && { label: 'Hatch Chapter', value: life.hatchEraName },
      portfolio > 0 && { label: 'Portfolio', value: fmtCompactUsd(portfolio) },
      { label: 'Home Habitat', value: shortHabitat(life.primaryHabitatName) },
    ),
  ].filter((s): s is WrappedStat => s !== null);
  ordered.push({
    id: 'finale',
    focusDate: window.to,
    rarity: 'holo',
    rarityLabel: tier,
    kicker: `YOUR ${year} SPECIES`,
    title: life.persona.primary.name,
    heroValue: persona?.creature ?? tier,
    countUp: undefined,
    heroSub: shareLine || `${tier} · ${window.label}`,
    note: '',
    accent: 'gold',
    palette: PALETTES.finale,
    layout: 'holo',
    visualKind: 'terrain',
    creature: life.persona.primary.id,
    showTerrain: true,
    terrainDays: WRAPPED_YEAR_DAYS,
    highlightSinceDate: life.hatchDate > window.from ? life.hatchDate : window.from,
    traits: traits.length ? traits : undefined,
    stats: finaleStats,
    source: SRC_CG,
  });

  const shareText = [
    `My Solana Wrapped ${year} (last 12 months): ${life.persona.primary.name}, graded ${tier}.`,
    [
      partial ? `${num(trades)}+ swaps` : trades > 0 ? plural(trades, 'swap') : transfers > 0 ? (partialMoves ? `${num(transfers)}+ moves` : plural(transfers, 'move')) : null,
      activeMonths > 0 ? `active in ${plural(activeMonths, 'calendar month')}` : null,
      topToken ? `top token ${ticker(topToken.symbol)}` : null,
      !partial && home && hasHome ? `home DEX ${home.dex}` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    shareLine ? `"${shareLine}"` : '',
    'Solana Wrapped by Origins · data: CoinGecko',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    kind: 'wallet',
    packTitle: 'My Solana Wrapped',
    packSubtitle: life.label ?? `Your last 12 months · ${window.label}`,
    packEdition: `Solana Wrapped · ${year}`,
    packStamp: shortAddress(life.address),
    accent: 'gold',
    holoTier: tier,
    cards: numberCards(prefix, ordered),
    windowLabel: window.label,
    shareText,
    address: life.address,
    personaId: life.persona.primary.id,
    shareLine,
  };
}

// ---------------------------------------------------------------------------
// Solana Pack: nine news + chart moments of the last 12 months
// ---------------------------------------------------------------------------

const VENUE_ACCENTS: CardAccent[] = ['coral', 'amber', 'sky', 'teal'];

/** Alpenglow's finality: TowerBFT's ~12.8 s against a ~150 ms target (Solana Foundation). */
const FINALITY_BEFORE_MS = 12_800;
const FINALITY_AFTER_MS = 150;

/** Card 05's fallback when CoinGecko's 1-year ranking is missing: the launchpad fee engine, else launch survival. */
function launchpadCard(world: WorldData, lab: ExtinctionLabData | null | undefined): CardBody {
  const econ = lab && lab.dexes.length ? dexEconomics(lab) : null;
  if (lab && econ && econ.pumpFees24hUsd !== null && econ.pumpFees24hUsd > 0) {
    const venues = [...lab.dexes].filter((d) => dexFees24h(d) !== null).sort((a, b) => (dexFees24h(b) ?? 0) - (dexFees24h(a) ?? 0)).slice(0, 4);
    return {
      kicker: 'LAUNCHPAD FEE ENGINE',
      title: 'The launchpads printed the fees.',
      heroValue: `${fmtUsdShort(econ.pumpFees24hUsd)}/day`,
      heroSub: 'Pump.fun + PumpSwap fees, last 24h',
      note: '',
      accent: 'coral',
      palette: PALETTES.podium,
      visualKind: 'bars',
      bars: relativeBars(venues.map((d, i) => {
        const rate = dexFeeRate(d);
        return { label: rate !== null ? `${d.name} · ${fmtFeeRate(rate)}` : d.name, value: dexFees24h(d) ?? 0, valueText: `${fmtUsdShort(dexFees24h(d) ?? 0)}/day`, accent: VENUE_ACCENTS[i % VENUE_ACCENTS.length] };
      })),
      stats: [
        ...(econ.pumpFeeSharePct !== null ? [{ label: 'Fee Share', value: `${Math.round(econ.pumpFeeSharePct)}%`, tone: 'accent' as const }] : []),
        { label: '24h DEX Vol', value: fmtUsdShort(econ.totalVolume24hUsd) },
      ],
      source: SRC_LLAMA_CG,
    };
  }
  if (lab && lab.dexes.length) {
    const top = rankByVolume(lab)[0];
    return {
      kicker: 'LAUNCHPAD VOLUME',
      title: `${top.name} led the launch venues.`,
      heroValue: fmtUsdShort(dexVolume24h(top)),
      heroSub: `24h volume, top of ${lab.dexes.length} venues`,
      note: '',
      accent: 'coral',
      palette: PALETTES.podium,
      visualKind: 'bars',
      bars: relativeBars(rankByVolume(lab).slice(0, 4).map((d, i) => ({ label: d.name, value: dexVolume24h(d), valueText: fmtUsdShort(dexVolume24h(d)), accent: VENUE_ACCENTS[i % VENUE_ACCENTS.length] }))),
      stats: [],
      source: SRC_LLAMA_CG,
    };
  }
  const study = world.survivalStudy;
  const cohorts = study.cohorts.filter((c) => c.sampledPools > 0);
  const day30 = cohorts.find((c) => c.day === 30) ?? cohorts[cohorts.length - 1];
  return {
    kicker: 'LAUNCH SURVIVAL',
    title: 'Most new tokens did not last.',
    heroValue: day30 ? `${Math.round(day30.survivalRatePct)}%` : num(study.sampleSize),
    heroSub: day30 ? `of new pools still alive at ${day30.ageLabel}` : 'new Solana pools tracked from launch',
    note: '',
    accent: 'coral',
    palette: PALETTES.podium,
    visualKind: 'bars',
    bars: cohorts.slice(0, 4).map((c, i) => ({ label: c.ageLabel, valueText: `${Math.round(c.survivalRatePct)}%`, pct: clampPct(c.survivalRatePct), accent: VENUE_ACCENTS[i % VENUE_ACCENTS.length] })),
    stats: [{ label: 'Pools Sampled', value: num(study.sampleSize) }],
    source: SRC_CG,
  };
}

export function buildSolanaWrappedDeck(world: WorldData, rwa?: RwaBiomeData | null, lab?: ExtinctionLabData | null): WrappedDeck {
  const yearDaily = wrappedYearDaily(world);
  const window = rollingWindow(yearDaily[yearDaily.length - 1]?.date ?? world.latestDate);
  const year = window.to.slice(0, 4);
  const prefix = `SOL-${year}`;
  const yearAxis = { start: monthYear(window.from), end: monthYear(window.to) };
  const eff = effectiveCloseDate;
  const cards: CardBody[] = [];

  // The year's market and onchain figures, all from the trailing 365 days.
  const startPrice = yearDaily[0]?.price ?? 0;
  const endPrice = yearDaily[yearDaily.length - 1]?.price ?? world.livePrice.usd;
  const yearReturnPct = startPrice > 0 ? (endPrice / startPrice - 1) * 100 : 0;
  const yearHigh = peakBy(yearDaily, (d) => d.price);
  const dexDays = yearDaily.filter((d) => d.dexVolumeUsd !== undefined && Number.isFinite(d.dexVolumeUsd) && d.dexVolumeUsd > 0);
  const haveDex = dexDays.length > 0;
  const partialDex = haveDex && dexDays.length < WRAPPED_YEAR_DAYS - 5;
  const dexCoverage = plural(dexDays.length, 'day');
  const totalDexVolUsd = dexDays.reduce((sum, d) => sum + (d.dexVolumeUsd ?? 0), 0);
  const peakDexDay = peakBy(dexDays, (d) => d.dexVolumeUsd);
  const tvlDays = yearDaily.filter((d) => d.tvlUsd !== undefined && Number.isFinite(d.tvlUsd) && d.tvlUsd > 0);
  const endTvl = tvlDays[tvlDays.length - 1]?.tvlUsd ?? null;
  const catalog = rwa?.solanaCatalog;
  const rwaTvl = rwa?.totalSolanaRwaTvlUsd;
  const catalogCap = catalog?.solanaMarketCapTotalUsd;
  const catalogCapText = catalogCap
    ? catalogCap >= 1e9 ? `$${(catalogCap / 1e9).toFixed(2)}B` : fmtCompactUsd(catalogCap)
    : null;
  const alpenglow = newsIn('alpenglow-oct21', window.from, window.to);
  const solanaOne = newsIn('solana-1-nov16', window.from, window.to);
  const speedup = `${Math.round(FINALITY_BEFORE_MS / FINALITY_AFTER_MS)}× target speedup`;

  // 01 — Summit: the year's highest close on the full 365-day line.
  if (yearHigh) {
    const date = eff(yearHigh);
    const day = Math.round((yearHigh.ts - yearDaily[0].ts) / DAY_MS);
    const news = newsIn('pumpswap-jan5', addDays(date, -14), date);
    cards.push({
      id: 'summit',
      focusDate: date,
      kicker: `${kickerDate(date)} · YEAR SUMMIT`,
      title: `Day ${day}: the year's summit.`,
      heroValue: fmtUsd(yearHigh.price, 2),
      heroSub: 'Yearly SOL high',
      ...(news ? { newsTag: news.line } : {}),
      note: '',
      accent: 'amber',
      palette: PALETTES.summit,
      layout: 'chart-first',
      visualKind: 'chart',
      chart: momentChart('line', pricePoints(yearDaily), [{ index: yearDaily.indexOf(yearHigh), label: fmtShortDate(date), accent: 'gold' }], axisUsd, yearAxis),
      stats: [
        { label: 'Opened At', value: fmtUsd(startPrice, 2) },
      ],
      source: news ? `${SRC_CG} · ${news.source}` : SRC_CG,
    });
  }

  // 02 — Impact: the worst daily close, and (when they coincide) the busiest DEX day.
  const closes = yearDaily.filter(isCompletedClose);
  const worstDay = extremeDay(closes, -1);
  const worstWeek = extremeWeek(closes, -1);
  if (worstDay) {
    const crash = closes[worstDay.index];
    const date = eff(crash);
    const sameDay = dexDays.length >= 7 && peakDexDay?.date === date;
    const headline = sameDay
      ? `${fmtMonDay(date)}: worst day, busiest ${partialDex ? 'reported DEX ' : ''}day.`
      : `${fmtMonDay(date)}: the year's worst day.`;
    const news = newsIn('crash-feb5', addDays(date, -1), addDays(date, 1));
    const lo = Math.max(0, worstDay.index - 15);
    const hi = Math.min(closes.length - 1, worstDay.index + 15);
    const zoom = closes.slice(lo, hi + 1);
    cards.push({
      id: 'impact',
      focusDate: date,
      kicker: `${kickerDate(date)} · ${sameDay ? 'CRASH & FRENZY' : 'IMPACT'}`,
      title: headline,
      heroValue: signedPct(worstDay.pct),
      heroSub: sameDay ? 'SOL on peak DEX day' : 'SOL’s sharpest daily close',
      ...(news ? { newsTag: news.line } : {}),
      note: '',
      accent: 'coral',
      palette: PALETTES.impact,
      layout: 'chart-first',
      visualKind: 'chart',
      chart: momentChart(
        'line',
        pricePoints(zoom, (i) => !!worstWeek && i + lo >= worstWeek.from && i + lo <= worstWeek.to),
        [{ index: worstDay.index - lo, label: 'Crash close', accent: 'coral' }],
        axisUsd,
        priceAxis(zoom),
        'Shaded = worst 7 days',
      ),
      stats: [
        ...(worstWeek ? [{ label: 'Worst Week', value: signedPct(worstWeek.pct), tone: 'down' as const }] : []),
        { label: 'Day Close', value: fmtUsd(crash.price, 2) },
      ],
      source: [sameDay ? SRC_CG_LLAMA : SRC_CG, news?.source].filter(Boolean).join(' · '),
    });
  }

  // 03 — Velocity: reported DEX volume as a spike skyline.
  {
    const volDays = haveDex ? dexDays : yearDaily;
    const volOf = (d: DailyPoint): number => (haveDex ? d.dexVolumeUsd ?? 0 : Number.isFinite(d.volume) ? d.volume : 0);
    const dateOf = (d: DailyPoint): string => (haveDex ? d.date : eff(d));
    const total = volDays.reduce((s, d) => s + volOf(d), 0);
    if (total > 0) {
      const peak = haveDex ? peakDexDay! : peakBy(yearDaily, (d) => d.volume)!;
      const months = new Map<string, number>();
      for (const d of volDays) months.set(dateOf(d).slice(0, 7), (months.get(dateOf(d).slice(0, 7)) ?? 0) + volOf(d));
      const [peakYm, peakMonthVol] = [...months.entries()].reduce((b, m) => (m[1] > b[1] ? m : b));
      cards.push({
        id: 'dex-velocity',
        focusDate: dateOf(peak),
        kicker: partialDex ? 'DEX VOLUME' : haveDex ? '12-MONTH DEX VOLUME' : '12-MONTH SOL VOLUME',
        title: haveDex ? 'Swapped on Solana DEXs.' : 'SOL traded on exchanges.',
        heroValue: bigUsd(total),
        heroSub: partialDex ? `${dexCoverage} of reported DEX volume` : `${MONTHS[Number(peakYm.slice(5, 7)) - 1]} peaked at ${bigUsd(peakMonthVol)}`,
        note: '',
        accent: 'amber',
        palette: PALETTES.velocity,
        layout: 'giant-number',
        visualKind: 'chart',
        chart: momentChart(
          'spikes',
          volDays.map((d) => ({ label: fmtShortDate(dateOf(d)), value: volOf(d), valueText: fmtCompactUsd(volOf(d)) })),
          [{ index: volDays.indexOf(peak), label: `${fmtShortDate(dateOf(peak))} · ${fmtCompactUsd(volOf(peak))}`, accent: 'gold' }],
          axisUsd,
          haveDex && dexDays.length < WRAPPED_YEAR_DAYS ? undefined : yearAxis,
        ),
        stats: [
          { label: partialDex ? `Daily Avg (${dexDays.length}d)` : 'Daily Avg', value: fmtCompactUsd(total / volDays.length) },
        ],
        source: haveDex ? SRC_LLAMA_CG : SRC_CG,
      });
    }
  }

  // 04 — Squeeze: the best 7-day rally, zoomed with the year low.
  const bestWeek = extremeWeek(closes, 1);
  const yearLow = lowBy(closes, (d) => d.price);
  if (bestWeek && yearLow) {
    const lowI = closes.indexOf(yearLow);
    const lowDate = eff(yearLow);
    const startDay = addDays(eff(closes[bestWeek.from]), 1); // the rally's first trading day
    const peak = closes[bestWeek.to];
    const squeezeNews = newsIn('squeeze-aug19', startDay, eff(peak));
    const bestDay = extremeDay(closes, 1);
    const lo = Math.max(0, Math.min(lowI, bestWeek.from) - 10);
    const hi = Math.min(closes.length - 1, Math.max(lowI, bestWeek.to) + 10);
    const span = closes.slice(lo, hi + 1);
    const lowMonth = MONTHS_LONG[Number(lowDate.slice(5, 7)) - 1];
    const afterLow = bestWeek.from >= lowI;
    cards.push({
      id: 'squeeze',
      focusDate: squeezeNews?.date ?? eff(peak),
      kicker: squeezeNews ? squeezeNews.kicker : `${kickerDate(startDay)} · BEST WEEK`,
      title: squeezeNews ? `${fmtMonDay(squeezeNews.date)}: historic short squeeze.` : `${fmtMonDay(startDay)}: the year's best week.`,
      heroValue: signedPct(bestWeek.pct),
      heroSub: afterLow ? `Best week off ${lowMonth}'s floor` : 'SOL\'s best 7 days of the year',
      ...(squeezeNews ? { newsTag: squeezeNews.line } : {}),
      note: '',
      accent: 'sky',
      palette: PALETTES.seasons,
      layout: 'chart-first',
      visualKind: 'chart',
      chart: momentChart(
        'line',
        pricePoints(span, (i) => i + lo >= bestWeek.from && i + lo <= bestWeek.to),
        [
          { index: lowI - lo, label: `${fmtShortDate(lowDate)} · ${fmtUsd(yearLow.price, 2)}`, accent: 'coral' },
          ...(bestWeek.to !== lowI ? [{ index: bestWeek.to - lo, label: `${fmtShortDate(eff(peak))} · ${fmtUsd(peak.price, 2)}`, accent: 'teal' as const }] : []),
        ],
        axisUsd,
        priceAxis(span),
        'Shaded = best 7 days',
      ),
      stats: [
        ...(bestDay ? [{ label: 'Best Day', value: signedPct(bestDay.pct), tone: 'up' as const }] : []),
      ],
      source: squeezeNews ? `${SRC_CG} · ${squeezeNews.source}` : SRC_CG,
    });
  }

  // 05 — Top 5 Solana tokens by 1-year return, else the launchpad fee engine.
  const top5 = (world.topTokens1y ?? []).filter((t) => Number.isFinite(t.change1yPct)).slice(0, 5);
  if (top5.length >= 2) {
    const lead = top5[0];
    const beat = top5.filter((t) => t.change1yPct > 0).length;
    // Collector Crypt tokenizes trading cards: a winner that fits a card pack, so the headline says so.
    const cardsWon = lead.id === 'collector-crypt';
    cards.push({
      id: 'podium',
      kicker: `${year} ECOSYSTEM WINNERS`,
      title: cardsWon ? 'Trading cards beat memes.' : `${ticker(lead.symbol)} won the year.`,
      heroValue: returnPct(lead.change1yPct),
      heroSub: `${ticker(lead.symbol)} led the year's token rankings`,
      note: '',
      accent: 'teal',
      palette: PALETTES.podium,
      layout: 'podium',
      visualKind: 'podium',
      podium: top5.map((t) => ({ symbol: ticker(t.symbol), name: t.name, pct: t.change1yPct, valueText: returnPct(t.change1yPct) })),
      bars: relativeBars(top5.map((t) => ({ label: ticker(t.symbol), value: t.change1yPct, valueText: returnPct(t.change1yPct), accent: t.change1yPct >= 0 ? 'teal' : 'coral' }))),
      stats: [
        { label: 'Gainers', value: `${beat} of ${top5.length}` },
        { label: 'Min Cap', value: '$50M' },
      ],
      source: SRC_CG,
    });
  } else {
    cards.push({ ...launchpadCard(world, lab), id: 'launchpads' });
  }

  // 06 — Wall Street came onchain: matched tokenized gold closes with the Solana RWA catalog.
  {
    const news = newsIn('dtcc-nov12', window.from, window.to);
    const gold = (rwa?.goldHistory365d?.length ? rwa.goldHistory365d : rwa?.goldHistory90d ?? []).filter((g) => Number.isFinite(g.marketCapUsd) && g.marketCapUsd > 0);
    const goldStart = gold[0]?.marketCapUsd ?? 0;
    const goldEnd = gold[gold.length - 1]?.marketCapUsd ?? 0;
    const goldMovePct = goldStart > 0 ? (goldEnd / goldStart - 1) * 100 : 0;
    const goldDays = gold.length > 1 ? daysBetween(gold[0].date, gold[gold.length - 1].date) : 0;
    const goldPeriod = goldDays >= 350 ? '1Y' : `${goldDays}d`;
    // Gold history is dated by the trading day each close ends, so its dates print as they are.
    const chart =
      gold.length > 1
        ? momentChart(
            'line',
            gold.map((g) => ({ label: fmtShortDate(g.date), value: g.marketCapUsd, valueText: fmtCompactUsd(g.marketCapUsd) })),
            [{ index: gold.length - 1, label: `Gold ${returnPct(goldMovePct)} · ${goldPeriod}`, accent: 'gold' }],
            axisUsd,
            { start: monthYear(gold[0].date), end: monthYear(gold[gold.length - 1].date) },
          )
        : undefined;
    cards.push({
      id: 'wall-street',
      kicker: '24/7 TOKENIZED MARKETS',
      title: 'Wall Street came onchain.',
      heroValue: catalog ? `${num(catalog.totalCount)} RWAs` : rwaTvl ? fmtCompactUsd(rwaTvl) : '24/7',
      heroSub: catalogCapText
        ? `${catalogCapText} Solana RWA Cap`
        : catalog && rwaTvl ? `${fmtCompactUsd(rwaTvl)} DeFiLlama TVL` : 'Tokenized assets on Solana',
      ...(news ? { newsTag: news.line } : {}),
      note: '',
      accent: 'teal',
      palette: PALETTES.wallStreet,
      layout: 'chart-first',
      visualKind: 'chart',
      chart,
      stats: [
        ...(goldEnd > 0 ? [{ label: 'Tokenized Gold', value: fmtCompactUsd(goldEnd) }] : []),
        ...(rwa?.totalTrackedIssuers ? [{ label: 'Issuers', value: num(rwa.totalTrackedIssuers) }] : []),
      ],
      source: [SRC_CG_LLAMA, catalog?.note?.includes('Solana Foundation Asset Registry') ? 'Tokens.xyz' : null, news?.source].filter(Boolean).join(' · '),
    });
  }

  // 07 — Alpenglow: finality from ~12.8 s to a ~150 ms target.
  if (alpenglow) {
    cards.push({
      id: 'alpenglow',
      focusDate: alpenglow.date,
      kicker: `${kickerDate(alpenglow.date)} · ALPENGLOW`,
      title: `${fmtMonDay(alpenglow.date)}: Alpenglow went live.`,
      // ~150 ms is Solana's target for Alpenglow finality, not a measured figure: the tilde and "Target" say so.
      heroValue: `~${FINALITY_AFTER_MS}ms`,
      heroSub: `Finality · ${speedup}`,
      newsTag: 'Replaced TowerBFT at epoch 1064',
      note: '',
      accent: 'coral',
      palette: PALETTES.alpenglow,
      layout: 'dial',
      visualKind: 'clock-rings',
      ringCompare: { outerLabel: 'Before · TowerBFT', outerValue: '12.8s', innerLabel: 'Target · Alpenglow', innerValue: `~${FINALITY_AFTER_MS}ms`, multiplier: speedup },
      stats: [],
      source: alpenglow.source,
    });
  }

  // 08 — Solana 1.0: the beta label retired, two production clients.
  if (solanaOne) {
    const years = (daysBetween(world.genesisDate, solanaOne.date) / 365.25).toFixed(1);
    cards.push({
      id: 'solana-one',
      focusDate: solanaOne.date,
      kicker: `${kickerDate(solanaOne.date)} · BREAKPOINT`,
      title: 'Mainnet-Beta retired.',
      heroValue: 'Solana 1.0',
      countUp: undefined,
      heroSub: `Dropped after ${years} years`,
      newsTag: `Breakpoint London · ${fmtMonDay(solanaOne.date)}`,
      note: '',
      accent: 'teal',
      palette: PALETTES.solanaOne,
      layout: 'dual-client',
      visualKind: 'dual-client',
      // Slot times reached 200 ms on Oct 9, 2026 (solana.com/upgrades/reduced-slot-times).
      bars: [
        { label: 'Agave (Rust)', valueText: 'Anza', pct: 100, accent: 'teal' },
        { label: 'Firedancer (C)', valueText: 'Jump Crypto', pct: 100, accent: 'amber' },
      ],
      stats: [
        { label: 'Firedancer Live', value: 'Dec 2025' },
        { label: 'Slot Time', value: '400→200ms · Oct 9' },
      ],
      source: solanaOne.source,
    });
  }

  // 09 — Holo finale: the year's thesis.
  const volLine = haveDex ? `${bigUsd(totalDexVolUsd)} swapped${partialDex ? ` across ${dexCoverage} of DEX data` : ''}` : null;
  const shareLine = [`SOL ${signedPct(yearReturnPct, 0)}`, volLine, alpenglow ? `Finality: ${speedup}` : null].filter(Boolean).join(' · ');
  const finaleStats = [
    haveDex ? { label: 'DEX Coverage', value: dexCoverage } : null,
    alpenglow ? { label: 'Finality Upgrade', value: 'Alpenglow' } : null,
    solanaOne ? { label: 'Production Clients', value: 'Agave + Firedancer' } : null,
    endTvl ? { label: 'DeFi TVL', value: fmtCompactUsd(endTvl) } : null,
    { label: 'SOL Today', value: fmtUsd(endPrice, 2) },
  ].filter((s): s is WrappedStat => s !== null);
  const move = signedPct(yearReturnPct, 0);
  const priceWords = yearReturnPct <= -40 && yearReturnPct >= -60 ? 'Price halved.' : yearReturnPct < 0 ? 'Price cooled.' : 'Price climbed.';
  cards.push({
    id: 'finale',
    focusDate: window.to,
    rarity: 'holo',
    rarityLabel: 'SOLANA MASTER',
    kicker: `SOLANA ${year} WRAPPED`,
    title: alpenglow ? `${priceWords} Finality got a faster target.` : `Solana's ${year}, wrapped.`,
    heroValue: move,
    countUp: undefined,
    heroSub: 'SOL over the rolling year',
    note: '',
    accent: 'gold',
    palette: PALETTES.finale,
    layout: 'holo',
    visualKind: 'terrain',
    creature: 'gecko',
    showTerrain: true,
    terrainDays: WRAPPED_YEAR_DAYS,
    stats: finaleStats.slice(0, 4),
    source: SRC_CG_LLAMA,
  });

  const shareText = [
    `Ripped the Solana Wrapped ${year} pack (last 12 months): SOLANA MASTER.`,
    shareLine,
    'Solana Wrapped by Origins · data: CoinGecko · DeFiLlama',
  ].join('\n');

  return {
    kind: 'solana',
    packTitle: `Solana ${year} Wrapped`,
    packSubtitle: `${window.label} · ${cards.length} moments from the last 12 months`,
    packEdition: `Solana Wrapped · ${year}`,
    packStamp: `EDITION ${year}`,
    accent: 'gold',
    holoTier: 'SOLANA MASTER',
    cards: numberCards(prefix, cards),
    windowLabel: window.label,
    shareText,
    shareLine,
  };
}
