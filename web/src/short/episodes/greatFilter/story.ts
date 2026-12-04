// The Great Filter's script, computed from one live /api/extinction-lab response.
//
// Every number, name, date and caption the film shows comes from here, and everything here comes from
// the payload: nothing is typed in by hand. The renderer only draws what this returns.

import type { DexId, DexPoolSample, DexSurvivalReport, ExtinctionLabData } from '../../../../../shared/types.ts';

/** Launch, Day 1, Day 7, Day 30, Today. */
export const STAGES = ['LAUNCH', 'DAY 1', 'DAY 7', 'DAY 30', 'TODAY'] as const;
export type Five = [number, number, number, number, number];

export interface Venue {
  id: DexId;
  name: string;
  /** What the venue is, e.g. 'Bonding curves'. */
  tag: string;
  /** Pools in the cohort; one egg each. */
  n: number;
  /** Pools alive at Launch (all), Day 1, Day 7, Day 30 and Today. */
  alive: Five;
  /** The API's survival rate at each stage (Launch is 100). */
  pct: Five;
  /** 95% Wilson margin of the day-30 rate, in points. */
  day30Margin: number;
  /** Pools in the sample that are secondary liquidity for an established asset or xStock. */
  established: number;
  aliveExamples: DexPoolSample[];
  fossilExamples: DexPoolSample[];
}

export interface Comparison {
  /** '20×', or '+33 pts' when the lower rate is zero. */
  big: string;
  /** True when the second venue's rate is above the first's. */
  up: boolean;
}

export interface Story {
  generatedAt: string;
  /** Worst to best by day-30 survival (ties broken by Today), so the film reads as a rising staircase. */
  venues: Venue[];
  total: number;
  /** 'Oct 19 – Nov 2, 2026'. */
  cohortLabel: string;
  /** '$1k+ traded that day'. */
  dayRule: string;
  /** '$10k+ liquidity & $1k+ 24h volume'. */
  todayRule: string;
  best: Venue;
  worst: Venue;
  /** Best over worst at day 30. */
  spread: Comparison;
  aliveTodayTotal: number;
  /** Stage (1–4) where the worst venue loses the most pools: the gecko's startle. */
  collapseStage: number;
  bridge: { from: Venue; to: Venue; day30: Comparison } | null;
  /** Secondary-pool caveat for Raydium, Meteora and Orca, or null when their samples are all new launches. */
  footnote: string | null;
  /** The API's headline finding, first sentence. */
  headline: string;
  method: string;
  /** What "Inspect data" shows: the film's numbers, as computed. */
  inspect: Record<string, unknown>;
}

const round1 = (v: number) => Math.round(v * 10) / 10;

export function fmtPct(p: number): string {
  if (p === 0) return '0%';
  if (p < 10) return `${round1(p).toFixed(1).replace(/\.0$/, '')}%`;
  return `${Math.round(p)}%`;
}

export function fmtUsd(v: number): string {
  if (v < 1) return '$0';
  if (v < 1000) return `$${Math.round(v)}`;
  if (v < 1e6) return `$${(v / 1e3).toFixed(v < 1e4 ? 1 : 0).replace(/\.0$/, '')}k`;
  if (v < 1e9) return `$${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  return `$${(v / 1e9).toFixed(1).replace(/\.0$/, '')}B`;
}

function cohortLabel(from: string, to: string): string {
  const d = (s: string) => new Date(`${s}T00:00:00Z`);
  const md = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const year = d(to).getUTCFullYear();
  const fromYear = d(from).getUTCFullYear();
  return `${md.format(d(from))}${fromYear !== year ? `, ${fromYear}` : ''} – ${md.format(d(to))}, ${year}`;
}

/** b's rate over a's, from alive counts so rounding in the API's percentages never compounds. */
function compare(a: { alive: number; n: number; pct: number }, b: { alive: number; n: number; pct: number }): Comparison {
  const ra = a.n > 0 ? a.alive / a.n : 0;
  const rb = b.n > 0 ? b.alive / b.n : 0;
  if (ra === 0) {
    const pts = Math.round(b.pct - a.pct);
    return { big: `${pts >= 0 ? '+' : '−'}${Math.abs(pts)} pts`, up: rb > ra };
  }
  const m = rb / ra;
  const shown = m >= 10 ? Math.round(m).toString() : m.toFixed(1).replace(/\.0$/, '');
  return { big: `${shown}×`, up: rb > ra };
}

function venueOf(d: DexSurvivalReport): Venue {
  const n = d.sampleSize;
  const cp = (day: number | null) => d.checkpoints.find((c) => c.day === day);
  const fromPct = (p: number) => Math.round((p / 100) * n);
  const d1 = cp(1);
  const d7 = cp(7);
  const d30 = cp(30);
  const today = cp(null);
  const a7 = d7?.alivePools ?? fromPct(d.day7RatePct);
  const a30 = d30?.alivePools ?? fromPct(d.day30RatePct);
  const aT = today?.alivePools ?? fromPct(d.todayRatePct);
  // A missing Day 1 checkpoint shows no change rather than an invented number.
  const a1 = d1?.alivePools ?? a7;
  return {
    id: d.dexId,
    name: d.name,
    tag: d.habitatTag,
    n,
    alive: [n, a1, a7, a30, aT],
    pct: [100, d1?.survivalRatePct ?? d7?.survivalRatePct ?? d.day7RatePct, d.day7RatePct, d.day30RatePct, d.todayRatePct],
    day30Margin: d.day30MarginPct,
    established: d.establishedAssetPools ?? 0,
    aliveExamples: d.aliveExamples,
    fossilExamples: d.fossilExamples,
  };
}

function firstSentence(s: string): string {
  const m = /^(.+?[.!?])(?=\s+[A-Z(]|\s*$)/.exec(s.trim());
  return m ? m[1] : s.trim();
}

export function buildStory(lab: ExtinctionLabData): Story | null {
  const venues = lab.dexes.filter((d) => d.sampleSize > 0).map(venueOf);
  if (venues.length === 0) return null;
  venues.sort((a, b) => a.pct[3] - b.pct[3] || a.pct[4] - b.pct[4]);
  const best = venues.find((v) => v.id === lab.highestSurvivalDex) ?? venues[venues.length - 1];
  const worst = venues.find((v) => v.id === lab.lowestSurvivalDex) ?? venues[0];
  const total = lab.totalSampledPools || venues.reduce((s, v) => s + v.n, 0);
  const aliveTodayTotal = venues.reduce((s, v) => s + v.alive[4], 0);

  let collapseStage = 1;
  for (let k = 1; k <= 4; k++) {
    if (worst.alive[k - 1] - worst.alive[k] > worst.alive[collapseStage - 1] - worst.alive[collapseStage]) collapseStage = k;
  }

  const at = (v: Venue, k: number) => ({ alive: v.alive[k], n: v.n, pct: v.pct[k] });
  const pump = venues.find((v) => v.id === 'pump-fun');
  const swap = venues.find((v) => v.id === 'pumpswap');
  const bridge = pump && swap ? { from: pump, to: swap, day30: compare(at(pump, 3), at(swap, 3)) } : null;

  const secondary = [...venues]
    .reverse()
    .filter((v) => (v.id === 'raydium' || v.id === 'meteora' || v.id === 'orca') && v.established > 0);
  const listed = secondary.map((v) => `${v.name} (${v.established})`);
  const footnote = listed.length
    ? `${listed.length > 1 ? `${listed.slice(0, -1).join(', ')} and ${listed[listed.length - 1]}` : listed[0]} ${
        listed.length > 1 ? 'samples include' : 'sample includes'
      } secondary pools for established tokens and xStocks, not new launches.`
    : null;

  const liq = fmtUsd(lab.liquidityThresholdUsd);
  const vol = fmtUsd(lab.activeVolumeThresholdUsd);
  const spread = compare(at(worst, 3), at(best, 3));
  const cohort = cohortLabel(lab.cohortLaunchedFrom, lab.cohortLaunchedTo);

  return {
    generatedAt: lab.generatedAt,
    venues,
    total,
    cohortLabel: cohort,
    dayRule: `${vol}+ traded that day`,
    todayRule: `${liq}+ liquidity & ${vol}+ 24h volume`,
    best,
    worst,
    spread,
    aliveTodayTotal,
    collapseStage,
    bridge,
    footnote,
    headline: firstSentence(lab.headlineFinding),
    method: lab.method,
    inspect: {
      generatedAt: lab.generatedAt,
      cohortLaunched: `${lab.cohortLaunchedFrom} → ${lab.cohortLaunchedTo}`,
      totalSampledPools: total,
      aliveTodayRule: `liquidity ≥ ${lab.liquidityThresholdUsd} USD and 24h volume ≥ ${lab.activeVolumeThresholdUsd} USD`,
      activeDayRule: `≥ ${lab.activeVolumeThresholdUsd} USD traded that day (daily OHLCV)`,
      aliveTodayTotal,
      venues: venues.map((v) => ({
        venue: v.name,
        pools: v.n,
        aliveDay1: v.alive[1],
        aliveDay7: v.alive[2],
        aliveDay30: v.alive[3],
        aliveToday: v.alive[4],
        day30Pct: v.pct[3],
        day30MarginPts: v.day30Margin,
        todayPct: v.pct[4],
        establishedAssetPools: v.established,
      })),
      best: { venue: best.name, day30Pct: best.pct[3], marginPts: best.day30Margin },
      worst: { venue: worst.name, day30Pct: worst.pct[3], marginPts: worst.day30Margin },
      day30Spread: spread.big,
      graduationBridge: bridge
        ? { from: `${bridge.from.name} ${bridge.from.pct[3]}%`, to: `${bridge.to.name} ${bridge.to.pct[3]}%`, day30: bridge.day30.big }
        : 'not measured in this response',
      headlineFinding: lab.headlineFinding,
    },
  };
}
