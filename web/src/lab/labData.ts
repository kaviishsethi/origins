// Small read-only helpers over the Extinction Lab payload, shared by the Lab, its embeds and its PNG.

import type { DexId, DexSurvivalReport, ExtinctionLabData, SurvivalCohort } from '../../../shared/types.ts';
import { fmtDateStr } from '../world/terrain.ts';

export const DEX_IDS: readonly DexId[] = ['meteora', 'orca', 'pump-fun', 'raydium', 'pumpswap'];

export function isDexId(v: string | null | undefined): v is DexId {
  return !!v && (DEX_IDS as readonly string[]).includes(v);
}

/** Ranked by Day-30 survival, ties broken by Today (the server's own ranking rule). */
export function rankDexes(lab: ExtinctionLabData): DexSurvivalReport[] {
  return [...lab.dexes].sort((a, b) => b.day30RatePct - a.day30RatePct || b.todayRatePct - a.todayRatePct);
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
