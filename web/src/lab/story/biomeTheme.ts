// The Biome story's design tokens, for code that draws (canvas, SVG). The same values live as CSS
// variables on `.bs` in biome.css; nothing here or there reaches any page outside /lab.
//
// Art direction: flat vector, soft gradients, gentle glows on deep-space navy; tokens are small
// organisms in one ecosystem. One sans (Outfit, already loaded by the app) and a system mono for numbers.

import type { DexId } from '../../../../shared/types.ts';

export const BIOME = {
  space0: '#0a0e2c',
  space1: '#111842',
  space2: '#1a2358',
  line: 'rgba(214, 220, 255, 0.14)',
  paper: '#eef1ff',
  mute: '#a3a9d6',
  faint: '#6d74a8',
  /** Solana purple and green: the two brand accents. */
  violet: '#9945ff',
  mint: '#14f195',
  sun: '#ffb547',
  sky: '#4cc9f0',
  rose: '#ff7a9a',
  /** A pool that stopped trading: drawn, never removed, so the sample stays countable. */
  dead: 'rgba(163, 169, 214, 0.16)',
} as const;

/** One colour per venue, the same in every chapter. */
export const VENUE_COLOR: Record<DexId, string> = {
  'pump-fun': BIOME.violet,
  pumpswap: BIOME.mint,
  raydium: BIOME.sun,
  meteora: BIOME.sky,
  orca: BIOME.rose,
};

/** The order venues are drawn in, left to right (CoinGecko slugs). */
export const VENUE_ORDER: readonly DexId[] = ['pump-fun', 'pumpswap', 'raydium', 'meteora', 'orca'];

export const MOTION = {
  /** Dot-field morphs between steps. */
  morphMs: 1100,
  /** CSS transitions for chart marks. */
  markMs: 700,
} as const;
