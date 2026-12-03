// Era rules: the analytics core. Chapters are cut from the data, never hand-picked (docs/VISION.md §3).
// Thresholds are starting points; tune them here and nowhere else, since show-the-rules draws these exact values.
//
// Two layers, both pure and date-agnostic (the only literal date is GENESIS_DATE, Solana's Genesis):
//   1. Per-day signals (computeRuleOverlays): running all-time high, the half-high line, 60-day drawdown,
//      90-day return, 30-day volatility, and the weather they drive. Short shocks live here, not in eras.
//   2. Forward-only chapters (detectEras): the history is cut at data-defined cycle peaks (an all-time
//      high no later day beats within a year) and cycle lows (the minimum between two peaks). Each cycle
//      reads rise → crest → decline, and chapters are named in order, so the story never repeats itself:
//        Hadean · First life · Cambrian explosion · Age of giants · Asteroid · Mammals · First Cities · Ice age
//
// Every chapter's `rule` and `triggerReason` come from ONE wording table (CHAPTERS), so on-screen text
// can never contradict the rule that cut the chapter.

import type {
  ChapterPhase,
  DailyPoint,
  DetectedEra,
  EcosystemCreature,
  EraFieldNotes,
  EraThresholds,
  EraUsageMetrics,
  KeyMoment,
  WeatherSignal,
} from './types.ts';

/**
 * The eight forward-only chapters. 'devonian' and 'summit' are retired era ids, kept in the union only
 * so older palettes and records still type-check; detectEras never emits them (volatility is weather
 * now, and the summit is a key moment inside a crest).
 */
export type EraId =
  | 'hadean'
  | 'first-life'
  | 'cambrian'
  | 'giants'
  | 'asteroid'
  | 'mammals'
  | 'first-cities'
  | 'ice-age'
  | 'devonian'
  | 'summit';

export interface EraRule {
  id: EraId;
  earthEra: string;
  regime: string;
  rule: string;
}

/** Solana Genesis: the only fixed date in the codebase, the pre-market Hadean boundary (GLOSSARY.md). */
export const GENESIS_DATE = '2020-03-16';

export const ERA_THRESHOLDS = {
  birthDays: 90,
  cambrianReturn90d: 5.0, // +500%
  devonianVolPercentile: 0.95, // 30-day volatility at or above the 95th percentile is a full storm
  volWindowDays: 30,
  /** @deprecated Never checked: no chapter rule reads market-cap rank. */
  giantsMaxRank: 10,
  /** @deprecated Not read by the chapter rules. */
  giantsNearHigh: 0.9,
  // Calibrated against SOL's real 60-day drawdown: it peaks at ~73.8% and ~73.7% and never reaches 80%.
  // A clean 70% keeps the rule live without hardcoding dates.
  asteroidDrawdown: 0.7,
  asteroidWindowDays: 60,
  /** @deprecated Not read by the chapter rules. */
  asteroidStabilizeDays: 30,
  mammalsMultipleFromLow: 3,
  iceAgeBelowHigh: 0.5,
  iceAgeMinDays: 180,
  /** @deprecated Not read by the chapter rules. */
  summitCrestDays: 21,
  minEraDays: 14, // shorter chapters merge into their longer neighbour
  cyclePeakConfirmDays: 365,
  reboundToleranceDays: 7,
} as const;

/** The Show-the-rules sliders: exactly the thresholds that move chapter boundaries. */
export const ERA_SLIDERS: ReadonlyArray<{
  key: keyof EraThresholds;
  label: string;
  min: number;
  max: number;
  step: number;
}> = [
  { key: 'asteroidDrawdown', label: 'Asteroid crash depth', min: 0.3, max: 0.9, step: 0.01 },
  { key: 'asteroidWindowDays', label: 'Asteroid crash window (days)', min: 14, max: 180, step: 1 },
  { key: 'iceAgeBelowHigh', label: 'Decline line (share of the high)', min: 0.2, max: 0.8, step: 0.01 },
  { key: 'iceAgeMinDays', label: 'Ice age minimum length (days)', min: 30, max: 720, step: 5 },
  { key: 'cambrianReturn90d', label: 'Cambrian 90-day surge', min: 1, max: 20, step: 0.5 },
  { key: 'minEraDays', label: 'Shortest chapter (days)', min: 1, max: 90, step: 1 },
];

export const TUNABLE_ERA_KEYS: ReadonlyArray<keyof EraThresholds> = ERA_SLIDERS.map((slider) => slider.key);

// --- Number formatting (one place, so the rule, the reason and the hero stat print alike) ---

const MINUS = '−';

export function fmtUsd(v: number): string {
  if (!Number.isFinite(v)) return '$0';
  if (v >= 1) return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return `$${v.toPrecision(2)}`;
}

function fmtPct(fraction: number, digits = 0): string {
  const pct = fraction * 100;
  const body = Math.abs(pct).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
  return `${pct < 0 ? MINUS : '+'}${body}%`;
}

const pctOf = (fraction: number): string => `${Math.round(fraction * 100)}%`;

// --- The one wording table ---

/** What a chapter's reason can quote; every field is measured on the chapter's own days. */
interface ReasonStats {
  days: number;
  /** The chapter's representative number (90-day surge, crash depth, recovery multiple, days below…). */
  value: number;
  peakPrice: number;
  lowPrice: number;
  /** The birth chapter ran on past `birthDays` because the first rise was not a Cambrian. */
  extended: boolean;
  /** A crest with no decline after it: it runs to the cycle low (`toLow`), or to today. */
  openEnded: boolean;
  toLow: boolean;
}

interface ChapterWording {
  id: EraId;
  earthEra: string;
  regime: string;
  phase: ChapterPhase;
  rule: (c: EraThresholds) => string;
  reason: (c: EraThresholds, s: ReasonStats) => string;
}

const crestRule = (which: string) => (c: EraThresholds): string =>
  `${which} cycle peak (an all-time high unbeaten for ${c.cyclePeakConfirmDays} days), until the fall below ${pctOf(c.iceAgeBelowHigh)} of it`;

const crestReason = (label: string) => (_c: EraThresholds, s: ReasonStats): string =>
  `${label} of ${fmtUsd(s.peakPrice)}${
    s.toLow ? ', held to the cycle low (the fall was neither a crash nor an ice age)' : s.openEnded ? ', with no decline after it yet' : ''
  }`;

export const CHAPTERS: readonly ChapterWording[] = [
  {
    id: 'hadean',
    earthEra: 'Hadean',
    regime: 'Before the first price',
    phase: 'hadean',
    rule: () => 'No market data',
    reason: (_c, s) => `No market data for ${s.days} days after Genesis`,
  },
  {
    id: 'first-life',
    earthEra: 'First life',
    regime: 'Birth',
    phase: 'birth',
    rule: (c) => `First ${c.birthDays} days of trading`,
    reason: (c, s) =>
      s.extended
        ? `First ${c.birthDays} days of trading, then on to the first cycle peak: no 90-day return reached ${fmtPct(c.cambrianReturn90d)}`
        : `First ${c.birthDays} days of trading`,
  },
  {
    id: 'cambrian',
    earthEra: 'Cambrian explosion',
    regime: 'Explosive growth',
    phase: 'rise',
    rule: (c) => `The first rise to a cycle peak, with a 90-day return over ${fmtPct(c.cambrianReturn90d)}`,
    reason: (_c, s) => `90-day return peaked at ${fmtPct(s.value)}`,
  },
  {
    id: 'giants',
    earthEra: 'Age of giants',
    regime: 'First summit',
    phase: 'crest',
    rule: crestRule('The first'),
    reason: crestReason('Cycle peak'),
  },
  {
    id: 'asteroid',
    earthEra: 'Asteroid',
    regime: 'Crash',
    phase: 'decline',
    rule: (c) =>
      `A fall below ${pctOf(c.iceAgeBelowHigh)} of the peak with a drop over ${pctOf(c.asteroidDrawdown)} within ${c.asteroidWindowDays} days, to the cycle low`,
    reason: (c, s) => `${c.asteroidWindowDays}-day drawdown reached ${(s.value * 100).toFixed(1)}%`,
  },
  {
    id: 'mammals',
    earthEra: 'Mammals',
    regime: 'Recovery',
    phase: 'rise',
    rule: (c) => `A recovery from a cycle low to a new cycle peak, up ${c.mammalsMultipleFromLow}× or more`,
    reason: (_c, s) => `Recovered ${Math.round(s.value)}× from the cycle low of ${fmtUsd(s.lowPrice)}`,
  },
  {
    id: 'first-cities',
    earthEra: 'First Cities',
    regime: 'New all-time high',
    phase: 'crest',
    rule: crestRule('A later'),
    reason: crestReason('New all-time high'),
  },
  {
    id: 'ice-age',
    earthEra: 'Ice age',
    regime: 'Long drawdown',
    phase: 'decline',
    rule: (c) =>
      `A fall below ${pctOf(c.iceAgeBelowHigh)} of the peak daily close lasting ${c.iceAgeMinDays}+ days, with no ${pctOf(c.asteroidDrawdown)} crash`,
    reason: (c, s) =>
      `${s.value} days below ${pctOf(c.iceAgeBelowHigh)} of its ${fmtUsd(s.peakPrice)} peak daily close`,
  },
];

const WORDING = new Map<EraId, ChapterWording>(CHAPTERS.map((w) => [w.id, w]));

/** The rule text for a chapter at the given thresholds. */
export function eraRuleText(id: EraId, thresholds?: Partial<EraThresholds>): string {
  const cfg: EraThresholds = { ...ERA_THRESHOLDS, ...thresholds };
  return WORDING.get(id)?.rule(cfg) ?? '';
}

/** The chapter rules at the shipped thresholds, in story order. */
export const ERA_RULES: readonly EraRule[] = CHAPTERS.map((w) => ({
  id: w.id,
  earthEra: w.earthEra,
  regime: w.regime,
  rule: w.rule(ERA_THRESHOLDS),
}));

// A fossil is a dead token (docs/VISION.md §3, "Every visual is a metric").
export const FOSSIL = { belowHigh: 0.95, minLiquidityUsd: 1_000, minVolume24hUsd: 1_000 } as const;

const DAYS_PER_YEAR = 365;
const DAY_MS = 86_400_000;

// --- Layer 1: per-day signals ---

/** Annualized realized log-return volatility over a rolling window, one value per day (0 until 2 returns exist). */
export function computeRollingVol30d(daily: DailyPoint[], windowDays = 30): number[] {
  const n = daily.length;
  const vol = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) {
    const start = Math.max(1, i - windowDays + 1);
    let sum = 0;
    let sumSq = 0;
    let count = 0;
    for (let j = start; j <= i; j++) {
      const prev = daily[j - 1].price;
      const cur = daily[j].price;
      if (prev <= 0 || cur <= 0) continue;
      const r = Math.log(cur / prev);
      sum += r;
      sumSq += r * r;
      count++;
    }
    if (count < 2) continue;
    const mean = sum / count;
    const variance = Math.max(0, (sumSq - count * mean * mean) / (count - 1));
    vol[i] = Math.sqrt(variance) * Math.sqrt(DAYS_PER_YEAR);
  }
  return vol;
}

/** A percentile of the positive values, skipping the first `skip` under-sampled days. */
function percentile(values: number[], p: number, skip = 30): number {
  const full = values.slice(skip).filter((v) => v > 0);
  if (full.length === 0) return Infinity;
  const sorted = [...full].sort((a, b) => a - b);
  return sorted[Math.min(sorted.length - 1, Math.floor(p * (sorted.length - 1)))];
}

const clamp01 = (x: number): number => (x < 0 ? 0 : x > 1 ? 1 : x);
const round3 = (x: number): number => Math.round(x * 1000) / 1000;

/** The data series the Show-the-rules overlay draws, plus the weather they drive. */
export interface RuleOverlays {
  ath: number[];
  halfAth: number[];
  drawdown60d: number[];
  crashMarkers: boolean[];
  return90d: number[];
  cambrianMarkers: boolean[];
  vol30d: number[];
  /** 30-day volatility at the storm percentile (`devonianVolPercentile`). */
  volThreshold: number;
  /** Days at or above the storm threshold. */
  volMarkers: boolean[];
  /** Indices of the cycle peaks (all-time highs unbeaten for `cyclePeakConfirmDays`). */
  cyclePeaks: number[];
  weather: WeatherSignal[];
}

export function computeRuleOverlays(daily: DailyPoint[], thresholds?: Partial<EraThresholds>): RuleOverlays {
  const cfg: EraThresholds = { ...ERA_THRESHOLDS, ...thresholds };
  const n = daily.length;
  const price = daily.map((d) => d.price);

  const ath = new Array<number>(n).fill(0);
  const halfAth = new Array<number>(n).fill(0);
  const drawdown60d = new Array<number>(n).fill(0);
  const return90d = new Array<number>(n).fill(0);
  const window = Math.max(1, Math.round(cfg.asteroidWindowDays));
  let runningAth = -Infinity;
  for (let i = 0; i < n; i++) {
    runningAth = Math.max(runningAth, price[i]);
    ath[i] = runningAth;
    halfAth[i] = cfg.iceAgeBelowHigh * runningAth;
    let high = -Infinity;
    for (let j = Math.max(0, i - window + 1); j <= i; j++) high = Math.max(high, price[j]);
    drawdown60d[i] = high > 0 ? 1 - price[i] / high : 0;
    return90d[i] = i >= 90 && price[i - 90] > 0 ? price[i] / price[i - 90] - 1 : 0;
  }

  const vol30d = computeRollingVol30d(daily, cfg.volWindowDays);
  const volThreshold = percentile(vol30d, cfg.devonianVolPercentile);
  const volMedian = percentile(vol30d, 0.5);

  const crashMarkers = drawdown60d.map((d) => d >= cfg.asteroidDrawdown);
  const cambrianMarkers = return90d.map((r) => r >= cfg.cambrianReturn90d);
  const volMarkers = vol30d.map((v) => v >= volThreshold);

  // Cycle peaks: a new all-time high that no later day beats within the confirmation window.
  const cyclePeaks: number[] = [];
  const confirm = Math.max(1, Math.round(cfg.cyclePeakConfirmDays));
  for (let i = 0; i < n; i++) {
    if (i > 0 && price[i] <= ath[i - 1]) continue;
    let beaten = false;
    for (let j = i + 1; j < Math.min(n, i + confirm); j++) {
      if (price[j] > price[i]) {
        beaten = true;
        break;
      }
    }
    if (!beaten) cyclePeaks.push(i);
  }

  // Weather: storms from volatility, plant density from volume (log scale, robust to outliers).
  const logVol = daily.map((d) => (d.volume > 0 ? Math.log(d.volume) : 0));
  const lv5 = percentile(logVol, 0.05, 0);
  const lv95 = percentile(logVol, 0.95, 0);
  const weather: WeatherSignal[] = daily.map((d, i) => ({
    date: d.date,
    vol30d: round3(vol30d[i]),
    storm:
      Number.isFinite(volThreshold) && volThreshold > volMedian
        ? round3(clamp01((vol30d[i] - volMedian) / (volThreshold - volMedian)))
        : 0,
    volumeNorm:
      d.volume > 0 && Number.isFinite(lv95) && lv95 > lv5 ? round3(clamp01((logVol[i] - lv5) / (lv95 - lv5))) : 0,
  }));

  return {
    ath,
    halfAth,
    drawdown60d,
    crashMarkers,
    return90d,
    cambrianMarkers,
    vol30d,
    volThreshold,
    volMarkers,
    cyclePeaks,
    weather,
  };
}

// --- Layer 2: forward-only chapters ---

/** A chapter in progress: its wording id, phase, cycle and inclusive day range. */
interface Segment {
  id: EraId;
  phase: ChapterPhase;
  cycle: number;
  start: number;
  end: number;
  /** For crests: the cycle peak index. For declines and rises: the cycle peak they belong to. */
  peak: number;
  /** For rises after the first: the previous cycle low. */
  low?: number;
  extended?: boolean;
  openEnded?: boolean;
  toLow?: boolean;
}

/** Optional authoritative extremes (CoinGecko's intraday ATH/ATL), so key moments quote one ATH everywhere. */
export interface DetectErasOptions {
  ath?: { price: number; date: string };
  atl?: { price: number; date: string };
}

const RISE_IDS: EraId[] = ['cambrian', 'mammals'];
const CREST_IDS: EraId[] = ['giants', 'first-cities'];

/** Detect the chapters of a price history. Pure rules only — no hardcoded dates or hand-picked ranges. */
export function detectEras(
  daily: DailyPoint[],
  thresholds?: Partial<EraThresholds>,
  creatures?: EcosystemCreature[],
  options: DetectErasOptions = {},
): DetectedEra[] {
  const n = daily.length;
  if (n === 0) return [];

  const cfg: EraThresholds = { ...ERA_THRESHOLDS, ...thresholds };
  const price = daily.map((d) => d.price);
  const ov = computeRuleOverlays(daily, cfg);
  const tolerance = Math.max(0, Math.round(cfg.reboundToleranceDays));

  const argmin = (a: number, b: number): number => {
    let k = a;
    for (let i = a; i <= b; i++) if (price[i] < price[k]) k = i;
    return k;
  };
  const maxOver = (series: number[], a: number, b: number): number => {
    let m = -Infinity;
    for (let i = a; i <= b; i++) m = Math.max(m, series[i]);
    return m;
  };
  const daysBelow = (line: number, a: number, b: number): number => {
    let count = 0;
    for (let i = a; i <= b; i++) if (price[i] < line) count++;
    return count;
  };

  /**
   * The decline after a cycle peak: the first streak below the half-high line (rebounds of up to
   * `reboundToleranceDays` tolerated) that holds a crash (Asteroid) or lasts `iceAgeMinDays` (Ice age).
   */
  const findDecline = (peak: number, last: number): { start: number; id: 'asteroid' | 'ice-age' } | null => {
    const line = cfg.iceAgeBelowHigh * price[peak];
    let i = peak + 1;
    while (i <= last) {
      if (price[i] >= line) {
        i++;
        continue;
      }
      const start = i;
      let lastBelow = i;
      let j = i + 1;
      while (j <= last && j - lastBelow <= tolerance + 1) {
        if (price[j] < line) lastBelow = j;
        j++;
      }
      let crashed = false;
      for (let k = start; k <= lastBelow; k++) if (ov.crashMarkers[k]) crashed = true;
      if (crashed) return { start, id: 'asteroid' };
      if (daysBelow(line, start, lastBelow) >= cfg.iceAgeMinDays) return { start, id: 'ice-age' };
      i = lastBelow + 1;
    }
    return null;
  };

  const segments: Segment[] = [];
  const birthEnd = Math.min(n, Math.max(0, Math.round(cfg.birthDays))) - 1;
  if (birthEnd >= 0) segments.push({ id: 'first-life', phase: 'birth', cycle: 0, start: 0, end: birthEnd, peak: -1 });

  let cursor = birthEnd + 1;
  let prevLow: number | undefined;
  const peaks = ov.cyclePeaks;
  peaks.forEach((peak, k) => {
    const cycle = k + 1;
    const next = peaks[k + 1];
    const limit = next !== undefined ? next - 1 : n - 1;
    if (limit < cursor) return; // the whole cycle sits inside First life
    const low = argmin(Math.max(peak, cursor), limit);
    const declineEnd = next !== undefined ? low : n - 1;

    // Rise: from the last cycle low (or birth) to the day before the peak.
    if (peak - 1 >= cursor) {
      const riseId = RISE_IDS[Math.min(k, RISE_IDS.length - 1)];
      segments.push({ id: riseId, phase: 'rise', cycle, start: cursor, end: peak - 1, peak, low: prevLow });
    }

    const crestStart = Math.max(peak, cursor);
    const decline = findDecline(peak, declineEnd);
    const crestId = CREST_IDS[Math.min(k, CREST_IDS.length - 1)];
    if (decline && decline.start > crestStart) {
      segments.push({ id: crestId, phase: 'crest', cycle, start: crestStart, end: decline.start - 1, peak });
      segments.push({ id: decline.id, phase: 'decline', cycle, start: decline.start, end: declineEnd, peak });
    } else if (decline) {
      segments.push({ id: decline.id, phase: 'decline', cycle, start: crestStart, end: declineEnd, peak });
    } else {
      const final = next === undefined;
      segments.push({ id: crestId, phase: 'crest', cycle, start: crestStart, end: declineEnd, peak, openEnded: final, toLow: !final });
    }
    cursor = declineEnd + 1;
    prevLow = low;
  });
  if (cursor <= n - 1) {
    // No confirmed cycle peak yet: an open rise toward one.
    const k = peaks.length;
    segments.push({
      id: RISE_IDS[Math.min(k, RISE_IDS.length - 1)],
      phase: 'rise',
      cycle: k + 1,
      start: cursor,
      end: n - 1,
      peak: -1,
      low: prevLow,
    });
  }

  // A rise whose rule did not fire folds into the chapter before it, so the name never overclaims.
  for (let s = 0; s < segments.length; s++) {
    const seg = segments[s];
    if (seg.phase !== 'rise') continue;
    const qualifies =
      seg.id === 'cambrian'
        ? maxOver(ov.return90d, seg.start, seg.end) >= cfg.cambrianReturn90d
        : seg.low !== undefined && maxOver(price, seg.start, seg.end) / Math.max(1e-12, price[seg.low]) >= cfg.mammalsMultipleFromLow;
    if (qualifies) continue;
    const prev = segments[s - 1];
    if (prev) {
      prev.end = seg.end;
      if (prev.id === 'first-life') prev.extended = true;
    } else {
      segments[s] = { ...seg, id: 'first-life', phase: 'birth', cycle: 0, extended: true };
      continue;
    }
    segments.splice(s, 1);
    s--;
  }

  // Chapters shorter than minEraDays merge into their longer neighbour.
  for (;;) {
    let shortest = -1;
    for (let s = 0; s < segments.length; s++) {
      const len = segments[s].end - segments[s].start + 1;
      if (len >= cfg.minEraDays || segments.length === 1) continue;
      if (shortest < 0 || len < segments[shortest].end - segments[shortest].start + 1) shortest = s;
    }
    if (shortest < 0) break;
    const seg = segments[shortest];
    const left = segments[shortest - 1];
    const right = segments[shortest + 1];
    const toRight = right !== undefined && (left === undefined || right.end - right.start >= left.end - left.start);
    const target = toRight ? right : left;
    target.start = Math.min(target.start, seg.start);
    target.end = Math.max(target.end, seg.end);
    if (target.phase === 'crest' && seg.phase === 'crest') target.peak = seg.peak;
    segments.splice(shortest, 1);
  }

  // --- Key moments, measured once and filed under the chapter they fall in ---
  const indexOfDate = (date: string): number => {
    let best = -1;
    for (let i = 0; i < n; i++) if (daily[i].date <= date) best = i;
    return best;
  };
  const nearOfficial = (official: { price: number; date: string } | undefined, idx: number): boolean =>
    official !== undefined &&
    Number.isFinite(official.price) &&
    Math.abs(Date.parse(`${official.date}T00:00:00Z`) - Date.parse(`${daily[idx].date}T00:00:00Z`)) <= 3 * DAY_MS;

  let globalMax = 0;
  let globalMin = 0;
  for (let i = 0; i < n; i++) {
    if (price[i] > price[globalMax]) globalMax = i;
    if (price[i] < price[globalMin]) globalMin = i;
  }

  interface RawMoment extends Omit<KeyMoment, 'eraId'> {
    index: number;
  }
  const moments: RawMoment[] = [];
  const at = (i: number) => ({ date: daily[i].date, ts: daily[i].ts, index: i });

  moments.push({ kind: 'first-price', ...at(0), price: price[0], label: 'First price', detail: `${fmtUsd(price[0])} on the first trading day` });

  {
    const official = nearOfficial(options.atl, globalMin) ? options.atl! : undefined;
    const idx = official ? Math.max(0, indexOfDate(official.date)) : globalMin;
    moments.push({
      kind: 'atl',
      ...at(idx),
      price: official ? official.price : price[globalMin],
      label: 'All-time low',
      detail: official
        ? `${fmtUsd(official.price)} (intraday low); lowest daily close ${fmtUsd(price[globalMin])}`
        : `${fmtUsd(price[globalMin])} (daily close)`,
    });
  }

  for (const seg of segments) {
    if (seg.id !== 'asteroid') continue;
    let clusterBest = -1;
    let lastCrash = -Infinity;
    const flush = (): void => {
      if (clusterBest < 0) return;
      const t = clusterBest;
      const from = Math.max(0, t - Math.round(cfg.asteroidWindowDays) + 1);
      let peak = from;
      for (let i = from; i <= t; i++) if (price[i] > price[peak]) peak = i;
      const drop = ov.drawdown60d[t];
      moments.push({
        kind: 'impact',
        ...at(t),
        price: price[t],
        label: 'Asteroid impact',
        detail: `${MINUS}${(drop * 100).toFixed(1)}% in ${Math.round(cfg.asteroidWindowDays)} days (${fmtUsd(price[peak])} → ${fmtUsd(price[t])})`,
        startDate: daily[peak].date,
        dropPct: Math.round(drop * 1000) / 10,
      });
      clusterBest = -1;
    };
    for (let i = seg.start; i <= seg.end; i++) {
      if (!ov.crashMarkers[i]) continue;
      if (i - lastCrash > cfg.asteroidWindowDays) flush();
      if (clusterBest < 0 || ov.drawdown60d[i] > ov.drawdown60d[clusterBest]) clusterBest = i;
      lastCrash = i;
    }
    flush();
  }

  const crestPeaks = [...new Set(segments.filter((s) => s.phase === 'crest' || s.phase === 'decline').map((s) => s.peak))]
    .filter((p) => p >= 0)
    .sort((a, b) => a - b);
  crestPeaks.forEach((p, k) => {
    const isAth = p === globalMax;
    const official = isAth && nearOfficial(options.ath, p) && options.ath!.price >= price[p] ? options.ath! : undefined;
    moments.push({
      kind: 'summit',
      ...at(p),
      price: official ? official.price : price[p],
      label: isAth ? 'All-time high' : `Cycle ${k + 1} peak`,
      detail: official
        ? `${fmtUsd(official.price)} (intraday high); highest daily close ${fmtUsd(price[p])}`
        : `${fmtUsd(price[p])} (daily close)`,
    });
  });

  moments.push({ kind: 'today', ...at(n - 1), price: price[n - 1], label: 'Today', detail: `${fmtUsd(price[n - 1])} (latest close)` });

  // --- Assemble ---
  const eras: DetectedEra[] = segments.map((seg) => {
    const wording = WORDING.get(seg.id)!;
    const own = moments
      .filter((m) => m.index >= seg.start && m.index <= seg.end)
      .sort((a, b) => a.index - b.index || (a.kind === 'today' ? 1 : 0) - (b.kind === 'today' ? 1 : 0))
      .map(({ index: _index, ...m }) => ({ ...m, eraId: seg.id }));

    const peakPrice = seg.peak >= 0 ? price[seg.peak] : maxOver(price, seg.start, seg.end);
    const stats: ReasonStats = {
      days: seg.end - seg.start + 1,
      value: 0,
      peakPrice,
      lowPrice: seg.low !== undefined ? price[seg.low] : price[argmin(seg.start, seg.end)],
      extended: seg.extended === true,
      openEnded: seg.openEnded === true,
      toLow: seg.toLow === true,
    };
    const summit = own.find((m) => m.kind === 'summit');
    const impacts = own.filter((m) => m.kind === 'impact');
    const notes = computeFieldNotes(daily, seg.start, seg.end, ov.vol30d, creatures);
    let hero = notes.heroStat;

    switch (seg.id) {
      case 'first-life': {
        stats.value = cfg.birthDays;
        const atl = own.find((m) => m.kind === 'atl');
        hero = atl ? { value: fmtUsd(atl.price), label: 'all-time low' } : { value: fmtUsd(notes.troughPrice), label: 'chapter low' };
        break;
      }
      case 'cambrian':
        stats.value = maxOver(ov.return90d, seg.start, seg.end);
        hero = { value: fmtPct(stats.value), label: 'peak 90-day surge' };
        break;
      case 'giants':
      case 'first-cities':
        stats.value = summit?.price ?? peakPrice;
        stats.peakPrice = stats.value;
        hero = {
          value: fmtUsd(stats.value),
          label: summit?.label === 'All-time high' ? 'all-time high' : 'cycle peak',
        };
        break;
      case 'asteroid': {
        let worst = 0;
        for (let i = seg.start; i <= seg.end; i++) worst = Math.max(worst, ov.drawdown60d[i]);
        stats.value = impacts.length > 0 ? Math.max(...impacts.map((m) => (m.dropPct ?? 0) / 100)) : worst;
        hero = { value: `${MINUS}${(stats.value * 100).toFixed(1)}%`, label: `worst ${Math.round(cfg.asteroidWindowDays)}-day crash` };
        break;
      }
      case 'mammals':
        stats.value = maxOver(price, seg.start, seg.end) / Math.max(1e-12, stats.lowPrice);
        hero = { value: `${Math.round(stats.value)}×`, label: 'recovery from the cycle low' };
        break;
      case 'ice-age': {
        // Quote the same high the overlay's half line uses: the running peak daily close (never the intraday ATH).
        const high = seg.peak >= 0 ? Math.max(price[seg.peak], ov.ath[seg.peak]) : ov.ath[seg.start];
        stats.peakPrice = high;
        stats.value = daysBelow(cfg.iceAgeBelowHigh * high, seg.start, seg.end);
        hero = { value: stats.value.toLocaleString('en-US'), label: `days below ${pctOf(cfg.iceAgeBelowHigh)} of the high` };
        break;
      }
      default:
        break;
    }

    return {
      id: seg.id,
      earthEra: wording.earthEra,
      regime: wording.regime,
      rule: wording.rule(cfg),
      startDate: daily[seg.start].date,
      endDate: daily[seg.end].date,
      startTs: daily[seg.start].ts,
      endTs: daily[seg.end].ts,
      startIndex: seg.start,
      endIndex: seg.end,
      triggerReason: wording.reason(cfg, stats),
      triggerValue: stats.value,
      fieldNotes: { ...notes, heroStat: hero },
      phase: wording.phase,
      cycle: seg.cycle,
      keyMoments: own,
    };
  });

  // Prepend the pre-market Hadean when the first price comes after Genesis.
  if (daily[0].date > GENESIS_DATE) {
    const first = daily[0];
    const genesisTs = Date.parse(`${GENESIS_DATE}T00:00:00Z`);
    const endTs = first.ts - DAY_MS;
    const days = Math.round((Date.parse(`${first.date}T00:00:00Z`) - genesisTs) / DAY_MS);
    const wording = WORDING.get('hadean')!;
    const stats: ReasonStats = { days, value: days, peakPrice: 0, lowPrice: 0, extended: false, openEnded: false, toLow: false };
    eras.unshift({
      id: 'hadean',
      earthEra: wording.earthEra,
      regime: wording.regime,
      rule: wording.rule(cfg),
      startDate: GENESIS_DATE,
      endDate: new Date(endTs).toISOString().slice(0, 10),
      startTs: genesisTs,
      endTs,
      startIndex: -1,
      endIndex: -1,
      triggerReason: wording.reason(cfg, stats),
      triggerValue: days,
      fieldNotes: {
        days,
        startPrice: 0,
        endPrice: 0,
        returnPct: 0,
        maxDrawdownPct: 0,
        peakPrice: 0,
        peakDate: '',
        troughPrice: 0,
        troughDate: '',
        bestWeekPct: 0,
        bestWeekDate: '',
        worstWeekPct: 0,
        worstWeekDate: '',
        avgDailyVolumeUsd: 0,
        volatility30dAvg: 0,
        heroStat: { value: days.toLocaleString('en-US'), label: 'days before the first price' },
      },
      phase: 'hadean',
      cycle: 0,
      keyMoments: [],
    });
  }

  const usage = computeEraUsage(daily, eras, creatures, cfg);
  eras.forEach((era, i) => {
    era.usage = usage[i];
  });

  // Forward-only names: a regime that genuinely recurs (a third cycle, a second ice age) is numbered,
  // so no two chapters ever share a name.
  const seen = new Map<string, number>();
  for (const era of eras) {
    const count = (seen.get(era.earthEra) ?? 0) + 1;
    seen.set(era.earthEra, count);
    if (count > 1) era.earthEra = `${era.earthEra} ${toRoman(count)}`;
  }

  return eras;
}

function toRoman(n: number): string {
  const table: Array<[number, string]> = [[10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']];
  let out = '';
  for (const [v, s] of table) while (n >= v) {
    out += s;
    n -= v;
  }
  return out;
}

// --- Usage: spot volume, market cap and ecosystem per chapter ---

/** $1.2T, $3.4B, $560M, $12K, $950. */
export function fmtCompactUsd(v: number): string {
  if (!Number.isFinite(v)) return '$0';
  const sign = v < 0 ? MINUS : '';
  const a = Math.abs(v);
  const units: Array<[number, string]> = [[1e12, 'T'], [1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [size, unit] of units) {
    if (a >= size) {
      const x = a / size;
      return `${sign}$${x >= 10 ? Math.round(x) : x.toFixed(1)}${unit}`;
    }
  }
  return `${sign}$${Math.round(a)}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2020-03-16' → '16 Mar 2020'. */
function fmtDay(date: string): string {
  const [y, m, d] = date.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

const round1 = (v: number): number => Math.round(v * 10) / 10;
const round2 = (v: number): number => Math.round(v * 100) / 100;
const wholePct = (v: number): string => `${Math.round(Math.abs(v)).toLocaleString('en-US')}%`;
const times = (ratio: number): string => `${ratio >= 10 ? Math.round(ratio) : round1(ratio)}×`;

type UsageNumbers = Omit<EraUsageMetrics, 'conclusion'>;
type DefiNumbers = Pick<
  EraUsageMetrics,
  | 'avgDefiTvlUsd'
  | 'peakDefiTvlUsd'
  | 'peakDefiTvlDate'
  | 'startDefiTvlUsd'
  | 'endDefiTvlUsd'
  | 'avgDailyDexVolumeUsd'
  | 'peakDailyDexVolumeUsd'
  | 'peakDailyDexVolumeDate'
>;

/** Mean and peak of one optional daily metric over the days that carry it; null when none do. */
function coveredStats(seg: DailyPoint[], pick: (d: DailyPoint) => number | undefined) {
  const days = seg.filter((d) => {
    const v = pick(d);
    return typeof v === 'number' && Number.isFinite(v) && v > 0;
  });
  if (days.length === 0) return null;
  let sum = 0;
  let peak = days[0];
  for (const d of days) {
    sum += pick(d)!;
    if (pick(d)! > pick(peak)!) peak = d;
  }
  return { avg: Math.round(sum / days.length), peak: Math.round(pick(peak)!), peakDate: peak.date, first: pick(days[0])!, last: pick(days[days.length - 1])! };
}

/** DeFiLlama's TVL and onchain DEX volume over a chapter; only the fields its days cover. */
function measureDefi(seg: DailyPoint[]): DefiNumbers {
  const tvl = coveredStats(seg, (d) => d.tvlUsd);
  const dex = coveredStats(seg, (d) => d.dexVolumeUsd);
  return {
    ...(tvl
      ? {
          avgDefiTvlUsd: tvl.avg,
          peakDefiTvlUsd: tvl.peak,
          peakDefiTvlDate: tvl.peakDate,
          startDefiTvlUsd: Math.round(tvl.first),
          endDefiTvlUsd: Math.round(tvl.last),
        }
      : {}),
    ...(dex ? { avgDailyDexVolumeUsd: dex.avg, peakDailyDexVolumeUsd: dex.peak, peakDailyDexVolumeDate: dex.peakDate } : {}),
  };
}

function measureUsage(daily: DailyPoint[], era: DetectedEra, creatures?: EcosystemCreature[]): UsageNumbers {
  const born = (creatures ?? []).filter((c) => c.bornDate && c.bornDate >= era.startDate && c.bornDate <= era.endDate);
  const tokens = { tokensBorn: born.length, tokensAliveToday: born.filter((c) => !c.isFossil).length };
  if (era.startIndex < 0) {
    return {
      avgDailyVolumeUsd: 0,
      peakDailyVolumeUsd: 0,
      peakVolumeDate: '',
      volumeChangeVsPrevPct: null,
      startMarketCapUsd: 0,
      endMarketCapUsd: 0,
      peakMarketCapUsd: 0,
      marketCapDeltaUsd: 0,
      avgTurnoverPct: 0,
      ...tokens,
    };
  }
  const seg = daily.slice(era.startIndex, era.endIndex + 1);
  let volumeSum = 0;
  let peakVolume = 0;
  let peakVolumeDate = seg[0]?.date ?? '';
  let peakCap = 0;
  let turnoverSum = 0;
  let turnoverDays = 0;
  for (const d of seg) {
    const volume = Number.isFinite(d.volume) ? d.volume : 0;
    volumeSum += volume;
    if (volume > peakVolume) {
      peakVolume = volume;
      peakVolumeDate = d.date;
    }
    if (d.marketCap > 0) {
      peakCap = Math.max(peakCap, d.marketCap);
      turnoverSum += volume / d.marketCap;
      turnoverDays++;
    }
  }
  // CoinGecko can report a 0 market cap on early days: quote the first and last real ones.
  const capped = seg.filter((d) => d.marketCap > 0);
  const startCap = capped[0]?.marketCap ?? 0;
  const endCap = capped[capped.length - 1]?.marketCap ?? 0;
  return {
    avgDailyVolumeUsd: Math.round(seg.length > 0 ? volumeSum / seg.length : 0),
    peakDailyVolumeUsd: Math.round(peakVolume),
    peakVolumeDate,
    volumeChangeVsPrevPct: null,
    startMarketCapUsd: Math.round(startCap),
    endMarketCapUsd: Math.round(endCap),
    peakMarketCapUsd: Math.round(peakCap),
    marketCapDeltaUsd: Math.round(endCap - startCap),
    avgTurnoverPct: turnoverDays > 0 ? round2((turnoverSum / turnoverDays) * 100) : 0,
    ...tokens,
    ...measureDefi(seg),
  };
}

/** The volume change in words: 'rose 42%', 'fell 18%', or '3.1× the previous chapter's' past doubling. */
function volumeShift(pct: number | null): string {
  if (pct === null) return 'held steady';
  if (pct >= 100) return `grew to ${times(1 + pct / 100)} the previous chapter's`;
  return pct >= 0 ? `rose ${wholePct(pct)}` : `fell ${wholePct(pct)}`;
}

function capShift(delta: number): string {
  return delta >= 0 ? `adding ${fmtCompactUsd(delta)} in market cap` : `shedding ${fmtCompactUsd(-delta)} in market cap`;
}

interface ConclusionContext {
  firstMarketDate: string;
  launchYear: string;
  launchYearAvgVolume: number;
  isLatest: boolean;
  cfg: EraThresholds;
  /** The busiest onchain DEX volume day in the whole series, if any day carries DEX volume. */
  dexVolumeRecord?: { date: string; usd: number };
}

/** A crest chapter claims the series' DEX-volume record if it falls inside it or in its last-week run-up. */
const CREST_RUNUP_DAYS = 7;

/** One sentence per chapter, from its own numbers (and the chapter before it) only. */
function concludeEra(era: DetectedEra, u: UsageNumbers, prev: { era: DetectedEra; usage: UsageNumbers } | undefined, ctx: ConclusionContext): string {
  const vol = `${fmtCompactUsd(u.avgDailyVolumeUsd)}/day`;
  const n = era.fieldNotes;
  const pct = u.volumeChangeVsPrevPct;
  switch (era.id) {
    case 'hadean':
      return `Solana mainnet launched ${fmtDay(GENESIS_DATE)} — ${n.days} days before the first tracked exchange market on ${fmtDay(ctx.firstMarketDate)}.`;
    case 'first-life':
      return `SOL's first ${n.days} days averaged just ${vol} in spot trading, taking market cap from ${fmtCompactUsd(u.startMarketCapUsd)} to ${fmtCompactUsd(u.endMarketCapUsd)}.`;
    case 'cambrian':
    case 'mammals': {
      const move = era.id === 'mammals' ? `recovered ${n.heroStat.value} from its low` : `${n.returnPct >= 0 ? 'rose' : 'fell'} ${wholePct(n.returnPct)}`;
      return `SOL ${move} as daily spot volume ${volumeShift(pct)} (${vol}), ${capShift(u.marketCapDeltaUsd)}.`;
    }
    case 'giants':
    case 'first-cities': {
      const label = n.heroStat.label === 'all-time high' ? 'all-time high' : 'cycle peak';
      const change = pct === null ? '' : pct >= 0 ? `, up ${wholePct(pct)} on the chapter before,` : `, down ${wholePct(pct)} on the chapter before,`;
      const crest = `SOL crested at a ${n.heroStat.value} ${label} on ${vol} of spot volume${change} with market cap peaking at ${fmtCompactUsd(u.peakMarketCapUsd)}.`;
      const rec = ctx.dexVolumeRecord;
      const runupMs = Date.parse(era.startDate) - CREST_RUNUP_DAYS * 86_400_000;
      if (rec && rec.date <= era.endDate && Date.parse(rec.date) >= runupMs) {
        return `${crest} Onchain DEX volume hit Solana's record ${fmtCompactUsd(rec.usd)} on ${fmtDay(rec.date)}.`;
      }
      if (!u.peakDailyDexVolumeUsd || !u.peakDailyDexVolumeDate) return crest;
      return `${crest} Onchain DEX volume peaked at ${fmtCompactUsd(u.peakDailyDexVolumeUsd)} on ${fmtDay(u.peakDailyDexVolumeDate)}.`;
    }
    case 'asteroid': {
      const fromPrice = Math.max(n.peakPrice, prev?.era.fieldNotes.peakPrice ?? 0);
      const fromCap = Math.max(u.peakMarketCapUsd, prev?.usage.peakMarketCapUsd ?? 0);
      const drop = fromPrice > 0 ? (1 - n.endPrice / fromPrice) * 100 : 0;
      const erased = fmtCompactUsd(Math.max(0, fromCap - u.endMarketCapUsd));
      const fall =
        pct !== null && pct < 0
          ? `SOL dropped ${wholePct(drop)} — and daily trading volume contracted ${wholePct(pct)}, erasing ${erased} in market cap as speculative activity dried up.`
          : `SOL dropped ${wholePct(drop)} even as daily trading volume ${volumeShift(pct)}, erasing ${erased} in market cap in a wave of selling.`;
      // Like price and cap, TVL falls from the higher of this chapter's and the previous chapter's peak.
      const fromTvl = Math.max(u.startDefiTvlUsd ?? 0, u.peakDefiTvlUsd ?? 0, prev?.usage.peakDefiTvlUsd ?? 0);
      const endTvl = u.endDefiTvlUsd ?? 0;
      if (u.startDefiTvlUsd === undefined || !(endTvl > 0) || endTvl >= fromTvl) return fall;
      return `${fall} Solana DeFi TVL collapsed ${wholePct((1 - endTvl / fromTvl) * 100)}, from ${fmtCompactUsd(fromTvl)} to ${fmtCompactUsd(endTvl)}.`;
    }
    case 'ice-age': {
      const line = ctx.cfg.iceAgeBelowHigh === 0.5 ? 'half' : pctOf(ctx.cfg.iceAgeBelowHigh) + ' of';
      const [sits, averages] = ctx.isLatest ? ['sits', 'averages'] : ['sat', 'averaged'];
      const ratio = ctx.launchYearAvgVolume > 0 ? u.avgDailyVolumeUsd / ctx.launchYearAvgVolume : 0;
      const vsLaunch =
        ratio >= 1
          ? ` — ${times(ratio)} higher than the ${ctx.launchYear} launch year`
          : ratio > 0
            ? ` — ${wholePct((1 - ratio) * 100)} below the ${ctx.launchYear} launch year`
            : '';
      const spot = `Price ${sits} below ${line} its peak daily close, yet Solana still ${averages} ${fmtCompactUsd(u.avgDailyVolumeUsd)}/day in spot volume${vsLaunch}.`;
      const tvl = u.endDefiTvlUsd ? `DeFi TVL ${ctx.isLatest ? 'stands at' : 'ended at'} ${fmtCompactUsd(u.endDefiTvlUsd)}` : '';
      const dex = u.avgDailyDexVolumeUsd ? `onchain DEX volume ${averages} ${fmtCompactUsd(u.avgDailyDexVolumeUsd)}/day` : '';
      const defi = tvl && dex ? `${tvl} and ${dex}` : tvl || dex;
      return defi ? `${spot} ${defi.charAt(0).toUpperCase()}${defi.slice(1)}.` : spot;
    }
    default:
      return `SOL averaged ${vol} in spot volume over ${n.days} days, ${capShift(u.marketCapDeltaUsd)}.`;
  }
}

/**
 * Usage metrics for every chapter, aligned with `eras`: volume and market cap from `daily`, births from
 * `creatures`. The volume change compares each chapter with the trading chapter before it.
 */
export function computeEraUsage(
  daily: DailyPoint[],
  eras: DetectedEra[],
  creatures?: EcosystemCreature[],
  thresholds?: Partial<EraThresholds>,
): EraUsageMetrics[] {
  if (daily.length === 0) return [];
  const cfg: EraThresholds = { ...ERA_THRESHOLDS, ...thresholds };
  const launchYear = daily[0].date.slice(0, 4);
  const launchDays = daily.filter((d) => d.date.startsWith(launchYear));
  const launchYearAvgVolume =
    launchDays.reduce((sum, d) => sum + (Number.isFinite(d.volume) ? d.volume : 0), 0) / Math.max(1, launchDays.length);
  let record: DailyPoint | undefined;
  for (const d of daily) if ((d.dexVolumeUsd ?? 0) > (record?.dexVolumeUsd ?? 0)) record = d;
  const dexVolumeRecord = record?.dexVolumeUsd ? { date: record.date, usd: record.dexVolumeUsd } : undefined;
  let prev: { era: DetectedEra; usage: UsageNumbers } | undefined;
  return eras.map((era, i) => {
    const u = measureUsage(daily, era, creatures);
    if (era.startIndex >= 0 && prev && prev.usage.avgDailyVolumeUsd > 0) {
      u.volumeChangeVsPrevPct = round1((u.avgDailyVolumeUsd / prev.usage.avgDailyVolumeUsd - 1) * 100);
    }
    const conclusion = concludeEra(era, u, prev, {
      firstMarketDate: daily[0].date,
      launchYear,
      launchYearAvgVolume,
      isLatest: i === eras.length - 1,
      cfg,
      dexVolumeRecord,
    });
    if (era.startIndex >= 0) prev = { era, usage: u };
    return { ...u, conclusion };
  });
}

/** Every key moment across the chapters, in date order. */
export function collectKeyMoments(eras: DetectedEra[]): KeyMoment[] {
  return eras.flatMap((era) => era.keyMoments).sort((a, b) => a.ts - b.ts);
}

/** The chapter a date falls in (the last one starting on or before it). */
export function eraForDate(eras: DetectedEra[], date: string): DetectedEra | undefined {
  let hit: DetectedEra | undefined;
  for (const era of eras) if (era.startDate <= date) hit = era;
  return hit;
}

/** The stats card for one era. `startIndex`..`endIndex` are inclusive into `daily`. */
export function computeFieldNotes(
  daily: DailyPoint[],
  startIndex: number,
  endIndex: number,
  vol30d: number[],
  creatures?: EcosystemCreature[],
): EraFieldNotes {
  const seg = daily.slice(startIndex, endIndex + 1);
  const n = seg.length;
  const first = seg[0];
  const last = seg[n - 1];

  let peak = -Infinity;
  let peakDate = '';
  let trough = Infinity;
  let troughDate = '';
  let runPeak = -Infinity;
  let maxDrawdown = 0;
  let bestWeek = -Infinity;
  let bestWeekDate = '';
  let worstWeek = Infinity;
  let worstWeekDate = '';
  let volumeSum = 0;
  let volSum = 0;

  for (let k = 0; k < n; k++) {
    const p = seg[k].price;
    if (p > peak) {
      peak = p;
      peakDate = seg[k].date;
    }
    if (p < trough) {
      trough = p;
      troughDate = seg[k].date;
    }
    runPeak = Math.max(runPeak, p);
    if (runPeak > 0) maxDrawdown = Math.max(maxDrawdown, 1 - p / runPeak);

    if (k >= 7) {
      const weekRet = p / seg[k - 7].price - 1;
      if (weekRet > bestWeek) {
        bestWeek = weekRet;
        bestWeekDate = seg[k].date;
      }
      if (weekRet < worstWeek) {
        worstWeek = weekRet;
        worstWeekDate = seg[k].date;
      }
    }

    volumeSum += seg[k].volume;
    volSum += vol30d[startIndex + k] ?? 0;
  }

  let aliveTokensShare: number | undefined;
  if (creatures && creatures.length > 0) {
    const born = creatures.filter((c) => c.bornDate && c.bornDate >= first.date && c.bornDate <= last.date);
    if (born.length > 0) aliveTokensShare = born.filter((c) => !c.isFossil).length / born.length;
  }

  const returnPct = first.price > 0 ? (last.price / first.price - 1) * 100 : 0;
  return {
    days: n,
    startPrice: first.price,
    endPrice: last.price,
    returnPct,
    maxDrawdownPct: maxDrawdown * 100,
    peakPrice: peak,
    peakDate,
    troughPrice: trough,
    troughDate,
    bestWeekPct: bestWeek === -Infinity ? 0 : bestWeek * 100,
    bestWeekDate,
    worstWeekPct: worstWeek === Infinity ? 0 : worstWeek * 100,
    worstWeekDate,
    avgDailyVolumeUsd: n > 0 ? volumeSum / n : 0,
    volatility30dAvg: n > 0 ? volSum / n : 0,
    aliveTokensShare,
    heroStat: { value: fmtPct(returnPct / 100), label: 'return over the chapter' },
  };
}

/**
 * A fossil is a dead token: no real liquidity (under $1k), or no trading (24h volume under $1k) AND 95%+
 * below its high, or a zero price. A deep drawdown alone is not death: a big, liquid, busy token that
 * fell 95% is still alive. Missing data is never a fossil: absence is not death.
 */
export function isFossilToken(params: {
  athChangePct?: number | null;
  liquidityUsd?: number | null;
  priceUsd?: number | null;
  volume24hUsd?: number | null;
}): boolean {
  const { athChangePct, liquidityUsd, priceUsd, volume24hUsd } = params;
  if (liquidityUsd !== undefined && liquidityUsd !== null && liquidityUsd < FOSSIL.minLiquidityUsd) return true;
  if (
    volume24hUsd !== undefined &&
    volume24hUsd !== null &&
    volume24hUsd < FOSSIL.minVolume24hUsd &&
    athChangePct !== undefined &&
    athChangePct !== null &&
    athChangePct <= -FOSSIL.belowHigh * 100
  ) {
    return true;
  }
  if (priceUsd !== undefined && priceUsd !== null && priceUsd === 0) return true;
  return false;
}
