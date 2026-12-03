// The Biome stories' design tokens for code that draws (canvas, SVG). The same values live as CSS
// variables on `.bs` / `.bs--rwa` in biome.css; nothing here or there reaches any page outside /lab.
//
// Two stories, one styling: flat vector, soft gradients, gentle glows, tokens as small organisms.
// Launches live in a plum night (the Hatchery); tokenized real-world assets in a deep-blue city.

import { createContext, useContext } from 'react';
import type { DexId } from '../../../../shared/types.ts';

export interface StoryTheme {
  id: 'launch' | 'rwa';
  space0: string;
  space1: string;
  line: string;
  paper: string;
  mute: string;
  faint: string;
  /** The story's two signature accents (gradients, highlights). */
  accentA: string;
  accentB: string;
  /** Supporting accents for multi-row charts. */
  accents: readonly string[];
  /** A pool that stopped trading: drawn, never removed, so the sample stays countable. */
  dead: string;
}

export const LAUNCH_THEME: StoryTheme = {
  id: 'launch',
  space0: '#120a26',
  space1: '#1d1240',
  line: 'rgba(226, 214, 255, 0.14)',
  paper: '#f1eeff',
  mute: '#aea6d6',
  faint: '#7a70a8',
  accentA: '#9945ff',
  accentB: '#14f195',
  accents: ['#9945ff', '#14f195', '#ffb547', '#4cc9f0', '#ff7a9a'],
  dead: 'rgba(174, 166, 214, 0.18)',
};

export const RWA_THEME: StoryTheme = {
  id: 'rwa',
  space0: '#061430',
  space1: '#0b2252',
  line: 'rgba(206, 226, 255, 0.14)',
  paper: '#eef5ff',
  mute: '#9fb6d8',
  faint: '#6884ad',
  accentA: '#ffc65c',
  accentB: '#3fd8c8',
  accents: ['#ffc65c', '#3fd8c8', '#7aa7ff', '#ff8f7a', '#c7b8ff', '#eef5ff', '#9fb6d8'],
  dead: 'rgba(159, 182, 216, 0.18)',
};

export const ThemeContext = createContext<StoryTheme>(LAUNCH_THEME);
export const useStoryTheme = (): StoryTheme => useContext(ThemeContext);

/** One colour per venue, the same in every launch chapter. */
export const VENUE_COLOR: Record<DexId, string> = {
  'pump-fun': '#9945ff',
  pumpswap: '#14f195',
  raydium: '#ffb547',
  meteora: '#4cc9f0',
  orca: '#ff7a9a',
};

/** The order venues are drawn in, left to right (CoinGecko slugs). */
export const VENUE_ORDER: readonly DexId[] = ['pump-fun', 'pumpswap', 'raydium', 'meteora', 'orca'];

export const MOTION = {
  /** Dot-field morphs between steps. */
  morphMs: 1100,
} as const;
