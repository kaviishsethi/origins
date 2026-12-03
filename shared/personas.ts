// Personas for the wallet's life (docs/VISION.md §3). Each rule scores 0 to 1. The species is the strongest persona
// that clears its own qualification bar (a top score alone is not enough: 34% meme trades is not a Fire Starter);
// when none clears it, a fallback that the wallet's facts support. The next two scores become trait chips.
// Thresholds are starting points, still an open question: tune them on real wallets.
// Tone per docs/CHARACTER.md: friendly, badge-of-honour, never a roast.

import type { PersonaScore, TraitChip, WalletPersonaResult } from './types.ts';

export type PersonaId =
  | 'ancient-one'
  | 'survivor'
  | 'fossil-collector'
  | 'hatchling-hunter'
  | 'fire-starter'
  | 'grazer'
  | 'shellback'
  | 'mayfly';

export interface Persona {
  id: PersonaId;
  name: string;
  creature: string; // draft
  scoresHighWhen: string;
  shareLine: string;
  trait: string;
}

/** The wallet facts each persona rule reads (all shares are 0..1). */
export interface WalletPersonaInputs {
  hatchDate: string;
  /**
   * When the first Age of giants (the first cycle peak) began, from the detected chapters. "Ancient" is
   * measured against the data, never a fixed date; absent when no such chapter exists.
   */
  ancientBefore?: string;
  /** Hatched before an Asteroid impact began and was still active or holding after it. */
  survivedAsteroid: boolean;
  stillHoldsToday: boolean;
  fossilCount: number;
  totalTokensBought: number;
  hatchlingBuyShare: number;
  memeTradeShare: number;
  top100VolumeShare: number;
  medianHoldDays: number;
  neverSold: boolean;
  busiestMonthTrades: number;
}

export const PERSONA_THRESHOLDS = {
  /** A secondary persona surfaces as a trait chip only at this score or above. */
  traitMinScore: 0.35,
  /** A threshold persona (fossil, hatchling, fire, grazer, mayfly) is the species only at this score or above. */
  qualifyMinScore: 0.75,
  /** Ancient One is the species only at this score or above (hatched at least half a year before the giants). */
  ancientQualifyMinScore: 0.5,
  /** Fire Starter is never the species below this meme share of trades, whatever the other bars say. */
  fireStarterMinMemeShare: 0.5,
  /** Shellback qualifies on a never-sold wallet, or at this median hold. */
  shellbackQualifyHoldDays: 60,
  /** Fallback: a wallet still holding with holds this long reads as a Shellback. */
  fallbackShellbackHoldDays: 30,
  /** Fallback: a wallet with this share of volume in top-100 coins reads as a Grazer. */
  fallbackGrazerTop100Share: 0.4,
  fossilShareOfBought: 0.5,
  hatchlingShareOfBuys: 0.4,
  hatchlingWithinHours: 24,
  memeShareOfTrades: 0.6,
  top100ShareOfVolume: 0.7,
  shellbackMedianHoldDays: 90,
  mayflyMedianHoldHours: 24,
  mayflyBusiestMonthTrades: 100,
} as const;

export const PERSONAS: readonly Persona[] = [
  { id: 'ancient-one', trait: 'Early arrival', name: 'Ancient One', creature: 'Coelacanth', scoresHighWhen: 'First transaction before the Age of giants (the first cycle peak); earlier scores higher', shareLine: 'I was here before the giants.' },
  { id: 'survivor', trait: 'Asteroid survivor', name: 'Survivor', creature: 'Cockroach', scoresHighWhen: 'Hatched before an Asteroid impact, active or holding after it, and still holds tokens today', shareLine: 'I survived the asteroid.' },
  { id: 'fossil-collector', trait: 'Fossil finder', name: 'Fossil Collector', creature: 'Archaeologist gecko', scoresHighWhen: 'At least 50% of tokens ever bought are now dead', shareLine: 'I dig.' },
  { id: 'hatchling-hunter', trait: 'Launch hunter', name: 'Hatchling Hunter', creature: 'Egg-thief raptor', scoresHighWhen: "At least 40% of buys within 24 hours of the token's pool launch", shareLine: 'I find them before they hatch.' },
  { id: 'fire-starter', trait: 'Meme trader', name: 'Fire Starter', creature: 'Fire-breather', scoresHighWhen: '60% or more of trades in memecoin categories', shareLine: 'I live in the meme plains.' },
  { id: 'grazer', trait: 'Steady grazer', name: 'Grazer', creature: 'Herd sauropod', scoresHighWhen: '70% or more of trade volume in top-100 coins', shareLine: 'Slow, steady, still standing.' },
  { id: 'shellback', trait: 'Patient holder', name: 'Shellback', creature: 'Tortoise', scoresHighWhen: 'Median hold over 90 days, or holds without ever selling', shareLine: 'Diamond shell.' },
  { id: 'mayfly', trait: 'Fast trader', name: 'Mayfly', creature: 'Mayfly', scoresHighWhen: 'Median hold under 24 hours, with 100+ trades in the busiest month', shareLine: 'I live fast.' },
];

// A hatch a full year (or more) before the threshold scores a perfect "ancient one".
const ANCIENT_SPAN_MS = 365 * 24 * 60 * 60 * 1000;

function clamp01(x: number): number {
  return x < 0 ? 0 : x > 1 ? 1 : x;
}

/** Format a number compactly for a chip: whole when large, one decimal when small. */
function fmt(n: number): string {
  return (n >= 10 ? String(Math.round(n)) : n.toFixed(1)).replace(/\.0$/, '');
}

/** A short, friendly chip label for a hold time ("3.2-day holds", "12-hour holds", "40-min holds"). */
function holdLabel(days: number): string {
  // Under an hour rounds to "0.1-hour", so step down to whole minutes (never "0-min").
  if (days < 1 / 24) return `${Math.max(1, Math.round(days * 24 * 60))}-min holds`;
  if (days < 1) return `${fmt(days * 24)}-hour holds`;
  return `${fmt(days)}-day holds`;
}

/**
 * Score every persona 0..1, reveal the strongest as the species, and turn the next two into trait chips.
 * Every wallet gets a distinct, honest result; a low score still reads as a badge, never a roast.
 */
export function scorePersonas(
  inputs: WalletPersonaInputs,
  thresholds?: Partial<typeof PERSONA_THRESHOLDS>,
): WalletPersonaResult {
  const th = { ...PERSONA_THRESHOLDS, ...thresholds };
  const {
    hatchDate,
    ancientBefore,
    survivedAsteroid,
    stillHoldsToday,
    fossilCount,
    totalTokensBought,
    hatchlingBuyShare,
    memeTradeShare,
    top100VolumeShare,
    medianHoldDays,
    neverSold,
    busiestMonthTrades,
  } = inputs;

  const hatchMs = Date.parse(`${hatchDate}T00:00:00Z`);
  // Read the tunable threshold, not a module-level constant, so overrides actually move the line.
  const ancientMs = ancientBefore ? Date.parse(`${ancientBefore}T00:00:00Z`) : NaN;
  const fossilRatio = totalTokensBought > 0 ? fossilCount / totalTokensBought : 0;
  const medianHoldHours = Math.max(0, medianHoldDays) * 24;

  const scores: Record<PersonaId, number> = {
    'ancient-one': Number.isFinite(ancientMs) ? clamp01((ancientMs - hatchMs) / ANCIENT_SPAN_MS) : 0,
    // A wallet that missed every impact scores zero: a post-crash hatch must never claim it survived one.
    survivor: survivedAsteroid ? (stillHoldsToday ? 1 : 0.6) : 0,
    'fossil-collector': clamp01(fossilRatio / th.fossilShareOfBought),
    'hatchling-hunter': clamp01(hatchlingBuyShare / th.hatchlingShareOfBuys),
    'fire-starter': clamp01(memeTradeShare / th.memeShareOfTrades),
    grazer: clamp01(top100VolumeShare / th.top100ShareOfVolume),
    shellback: neverSold ? 1 : clamp01(medianHoldDays / th.shellbackMedianHoldDays),
    // A wallet that never sold cannot be a mayfly, however short its estimated hold time looks; a zero median is
    // "no measured hold", not an instant flip, so it scores nothing either.
    mayfly: neverSold || !(medianHoldDays > 0)
      ? 0
      : clamp01(th.mayflyMedianHoldHours / Math.max(1e-9, medianHoldHours)) *
        clamp01(busiestMonthTrades / th.mayflyBusiestMonthTrades),
  };

  const year = hatchDate.slice(0, 4);
  const labels: Record<PersonaId, string> = {
    'ancient-one': `since ${year}`,
    survivor: 'survived the asteroid',
    'fossil-collector': `${fossilCount} fossil${fossilCount === 1 ? '' : 's'}`,
    'hatchling-hunter': `${Math.round(hatchlingBuyShare * 100)}% at launch`,
    'fire-starter': `${Math.round(memeTradeShare * 100)}% meme trades`,
    grazer: `${Math.round(top100VolumeShare * 100)}% top-100`,
    shellback: neverSold ? 'never sold' : holdLabel(medianHoldDays),
    // Distinct from Shellback's label: a churner's chip reports its pace, not just its hold time.
    mayfly: busiestMonthTrades >= 10 ? `${Math.round(busiestMonthTrades)} trades/mo` : `${holdLabel(medianHoldDays)} · fast`,
  };

  const order = new Map(PERSONAS.map((p, i) => [p.id, i]));
  const ranked: PersonaScore[] = PERSONAS.map((p) => ({ id: p.id, name: p.name, score: scores[p.id] })).sort(
    (a, b) => b.score - a.score || order.get(a.id)! - order.get(b.id)!,
  );

  // A persona the wallet's own facts contradict can never be the species, not even as a fallback.
  const contradicted = (id: PersonaId): boolean =>
    (id === 'fire-starter' && memeTradeShare < th.fireStarterMinMemeShare) || scores[id] <= 0;
  const qualifies = (id: PersonaId): boolean => {
    if (contradicted(id)) return false;
    switch (id) {
      case 'ancient-one':
        return scores[id] >= th.ancientQualifyMinScore;
      case 'survivor':
        return survivedAsteroid;
      case 'shellback':
        return neverSold || medianHoldDays >= th.shellbackQualifyHoldDays;
      default:
        return scores[id] >= th.qualifyMinScore;
    }
  };
  const byId = (id: PersonaId): PersonaScore => ranked.find((r) => r.id === id)!;
  const fallback = (): PersonaScore => {
    if (stillHoldsToday && medianHoldDays >= th.fallbackShellbackHoldDays) return byId('shellback');
    if (top100VolumeShare >= th.fallbackGrazerTop100Share) return byId('grazer');
    // Fast exits alone are weak evidence of a churner when the wallet still holds assets.
    const best = ranked.find((r) => !contradicted(r.id) && (r.id !== 'mayfly' || !stillHoldsToday));
    if (best) return best;
    // Nothing scored: a wallet still holding is quietly holding; one that holds nothing kept to the herd.
    return byId(stillHoldsToday ? 'shellback' : 'grazer');
  };
  const primary = ranked.find((r) => qualifies(r.id)) ?? fallback();

  // The next two strong personas become trait chips (a 0.02 score is noise, not a trait), never two
  // chips with the same text.
  const traits: TraitChip[] = [];
  const seenLabels = new Set<string>();
  for (const r of ranked) {
    if (r.id === primary.id || r.score < th.traitMinScore) continue;
    const label = labels[r.id];
    if (seenLabels.has(label)) continue;
    seenLabels.add(label);
    traits.push({ id: r.id, name: r.name, label });
    if (traits.length === 2) break;
  }

  if (traits.length === 0) {
    const persona = PERSONAS.find((p) => p.id === primary.id)!;
    traits.push({ id: persona.id, name: persona.name, label: persona.trait });
  }

  return { primary, traits, scores: ranked };
}
