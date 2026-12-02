// Small read-only helpers over the Extinction Lab and First Cities payloads, shared by the Lab, its
// embeds and its PNG cards, so every surface prints the same number the same way.

import type { DexId, DexSurvivalReport, DexUsage24h, ExtinctionLabData, OffHoursAsset, RwaBiomeData, SolanaRwaAsset, SurvivalCohort } from '../../../shared/types.ts';
import { fmtCompactUsd, fmtDateStr } from '../world/terrain.ts';

export const DEX_IDS: readonly DexId[] = ['meteora', 'orca', 'pump-fun', 'raydium', 'pumpswap'];

export function isDexId(v: string | null | undefined): v is DexId {
  return !!v && (DEX_IDS as readonly string[]).includes(v);
}

/** Ranked by Day-30 survival, ties broken by Today (the server's own ranking rule). */
export function rankDexes(lab: ExtinctionLabData): DexSurvivalReport[] {
  return [...lab.dexes].sort((a, b) => b.day30RatePct - a.day30RatePct || b.todayRatePct - a.todayRatePct);
}

/** Ranked by live 24 h swaps (the real usage story first); venues without usage fall back to Day-30 survival. */
export function rankByUsage(lab: ExtinctionLabData): DexSurvivalReport[] {
  return [...lab.dexes].sort((a, b) => (b.usage24h?.swaps24h ?? -1) - (a.usage24h?.swaps24h ?? -1) || b.day30RatePct - a.day30RatePct);
}

/** Volume / TVL per day: the server's two-decimal ratio, or computed for labs built before it shipped. */
export function turnover(u: DexUsage24h): number {
  if (u.volumeToTvlRatio !== undefined) return u.volumeToTvlRatio;
  return u.tvlUsd > 0 ? u.volume24hUsd / u.tvlUsd : 0;
}

/** '21.3×' (one decimal), '0.42×' below one. */
export const fmtTurnover = (x: number): string => (Number.isFinite(x) ? `${x < 1 ? x.toFixed(2) : x.toFixed(1)}×` : '—');

/** A floor in trader shorthand, never rounded up: 233,412 → '233K+', 18,905 → '18K+', 2.15M → '2.1M+'. */
export function fmtFloorCount(n: number): string {
  if (!Number.isFinite(n)) return '—';
  if (n >= 1e6) return `${Math.floor(n / 1e5) / 10}M+`;
  if (n >= 1e3) return `${Math.floor(n / 1e3)}K+`;
  return Math.round(n).toLocaleString('en-US');
}

/** '21,277×': how many times the TradFi market is larger, whole and exact. */
export const fmtRunway = (n: number): string => (Number.isFinite(n) ? `${Math.round(n).toLocaleString('en-US')}×` : '—');

/**
 * One DEX board's conclusion, built only from its live numbers: 24 h usage first, sustained survival
 * second. Each rate is of the DEX's own sampled cohort.
 */
export function dexConclusion(d: DexSurvivalReport, lab: ExtinctionLabData): string {
  const vol = Math.round(lab.activeVolumeThresholdUsd).toLocaleString('en-US');
  const liq = Math.round(lab.liquidityThresholdUsd).toLocaleString('en-US');
  const survival = `${pct0(d.day30RatePct)} of its ${d.sampleSize} indexed launch pools still traded $${vol}+/day with $${liq}+ liquidity at day 30`;
  const u = d.usage24h;
  if (!u) return `${d.name}: ${survival}.`;
  const t = turnover(u);
  const turn = t > 0 ? ` (${fmtTurnover(t)} its TVL)` : '';
  return `${d.name} processed ${fmtCount(u.swaps24h)} swaps and ${fmtCompactUsd(u.volume24hUsd)} volume in 24h${turn}, while ${survival}.`;
}

export function checkpoint(d: DexSurvivalReport, ageLabel: string): SurvivalCohort | undefined {
  return d.checkpoints.find((c) => c.ageLabel === ageLabel);
}

/** '18 Oct – 1 Nov 2026' style launch window. */
export function cohortWindow(lab: ExtinctionLabData): string {
  return `${fmtDateStr(lab.cohortLaunchedFrom)} – ${fmtDateStr(lab.cohortLaunchedTo)}`;
}

/** A survival rate as a whole percent (rates are percent already, with one decimal). */
export const pct0 = (n: number): string => (Number.isFinite(n) ? `${Math.round(n)}%` : '—');

/** '±12.2' margin in points. */
export const margin = (n: number): string => (Number.isFinite(n) ? `±${n.toFixed(1)}` : '');

/** Counts in trader shorthand: 950, 18.7K, 2.1M. */
export function fmtCount(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1e9) return `${(n / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return Math.round(n).toLocaleString('en-US');
}

/** A tokenized share of a TradFi market: 1.30%, 0.02%, 0.0047% (two significant figures below 0.01%). */
export function fmtShare(pct: number): string {
  if (!Number.isFinite(pct)) return '—';
  if (pct > 0 && pct < 0.01) return `${Number(pct.toPrecision(2))}%`;
  return `${pct.toFixed(2)}%`;
}

/** A label mid-sentence: 'Global above-ground gold' → 'global above-ground gold', but 'US M2' stays. */
export const inSentence = (label: string): string => (/^[A-Z][A-Z0-9]/.test(label) ? label : label.charAt(0).toLowerCase() + label.slice(1));

/** How many times larger the TradFi market is: ×77, ×4,996. */
export const fmtMultiple = (n: number): string => (Number.isFinite(n) ? `×${Math.round(n).toLocaleString('en-US')}` : '—');

/** An hourly move rate: 0.92%/hr. */
export const fmtRate = (pct: number): string => (Number.isFinite(pct) ? `${pct.toFixed(2)}%/hr` : '—');

/** A signed move with a true minus: +2.1%, −0.54%. */
export function fmtSignedPct(pct: number, digits = 2): string {
  if (!Number.isFinite(pct)) return '—';
  const v = Math.abs(pct).toFixed(digits);
  return pct < 0 ? `−${v}%` : `+${v}%`;
}

/** 'Tue 1 Dec, 10:00–11:00 UTC' for an hour that ends at `iso`. */
export function fmtHourUtc(iso: string): string {
  const end = Date.parse(iso);
  if (!Number.isFinite(end)) return '';
  const start = new Date(end - 3_600_000);
  const day = start.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const hh = (d: Date) => `${String(d.getUTCHours()).padStart(2, '0')}:00`;
  return `${day}, ${hh(start)}–${hh(new Date(end))} UTC`;
}

/** The tokenized stock's 24 h change, read off its own hourly series (null when it is too short). */
export function change24hPct(a: OffHoursAsset): number | null {
  const pts = a.hourlyPoints;
  if (pts.length < 2) return null;
  const last = pts[pts.length - 1];
  const target = last.ts - 24 * 3_600_000;
  let prev = pts[0];
  for (const p of pts) if (p.ts <= target) prev = p;
  if (prev.ts > target + 2 * 3_600_000 || prev.price <= 0) return null;
  return ((last.price - prev.price) / prev.price) * 100;
}

/**
 * Holder concentration in three honest bands: the top 10 wallets, ranks 11–50 (CoinGecko's 11–30 and
 * 31–50 buckets, which the server folds together) and everyone else. Null when CoinGecko has no split.
 */
export function holderBands(a: SolanaRwaAsset): { top10: number; next: number; rest: number } | null {
  if (a.top10Pct === null || a.restPct === null) return null;
  const top10 = Math.max(0, Math.min(100, a.top10Pct));
  const rest = Math.max(0, Math.min(100 - top10, a.restPct));
  return { top10, next: Math.max(0, 100 - top10 - rest), rest };
}

/** 'raydium-clmm' → 'Raydium CLMM'. */
export function dexLabel(id: string | null): string {
  if (!id) return '—';
  return id
    .split('-')
    .map((w) => (/^(clmm|amm|cpmm|dlmm|v\d)$/i.test(w) ? w.toUpperCase() : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(' ');
}

/**
 * The Lab's one-breath finding, shared by the Hatchery headline and its PNG card. Each DEX's rate is of
 * its own cohort, so the sentence says "Meteora kept 63%" of its own launches, never "63% of 300".
 */
export function labHeadline(lab: ExtinctionLabData): string {
  const ranked = rankDexes(lab);
  const best = ranked[0];
  const worst = ranked[ranked.length - 1];
  if (!best || !worst || best === worst) return lab.headlineFinding;
  const per = new Set(ranked.map((d) => d.sampleSize)).size === 1 ? ` (${best.sampleSize} per DEX)` : '';
  return `Of ${lab.totalSampledPools} Solana launches${per}, ${best.name} kept ${pct0(best.day30RatePct)} of its launches trading at day 30. ${worst.name} kept ${pct0(worst.day30RatePct)}.`;
}

/**
 * First Cities' finding, worded like the server's `rwa.headlineFinding` (server/src/rwa.ts): the
 * closed-hours share of the clock beside the per-hour move in and out of session, never a "never close"
 * share of the move. One sentence on First Cities, /embed/rwa and the RWA PNG card.
 */
export function rwaHeadline(rwa: RwaBiomeData): string {
  const eq = rwa.tradfiScale.find((s) => s.id === 'equities');
  const lead = rwa.offHours[0];
  if (!lead) return rwa.headlineFinding;
  const rates =
    lead.offHoursAvgAbsMovePct > 0 && lead.nyseOpenAvgAbsMovePct > 0
      ? ` (${fmtRate(lead.offHoursAvgAbsMovePct)} off-hours vs ${fmtRate(lead.nyseOpenAvgAbsMovePct)} in session)`
      : '';
  const sleeps = `$${lead.symbol} kept trading through the ${Math.round(lead.offHoursTimeSharePct)}% of hours the NYSE was closed${rates}`;
  return eq ? `Tokenized stocks are ${fmtShare(eq.sharePct)} of US equities, and ${sleeps}.` : `${sleeps}.`;
}

/** The Solana RWA with the most onchain holders. */
export function topHolder(rwa: RwaBiomeData): SolanaRwaAsset | null {
  return [...rwa.solanaAssets].filter((a) => a.holdersCount !== null).sort((a, b) => (b.holdersCount ?? 0) - (a.holdersCount ?? 0))[0] ?? null;
}
