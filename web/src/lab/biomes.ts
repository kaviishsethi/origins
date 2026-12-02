// The Extinction Lab's two deep biomes. Each terrain stands for one Solana story, drawn in an existing
// era palette with its own master flora and creatures (never redrawn):
//   launchpads · Volcanic Hatchery: five launch DEXes and how many of their tokens survive
//   rwa        · First Cities:      tokenized real-world assets against TradFi, and their life on Solana

import type { CreatureKey, FloraKey } from '../art/registry.ts';
import type { ParticleMode } from '../anim/index.ts';
import { FIRST_CITIES_PALETTE, PALETTES, type EraPalette } from '../world/palettes.ts';

export type BiomeId = 'launchpads' | 'rwa';

export interface Biome {
  id: BiomeId;
  /** The story, in trader words. */
  label: string;
  /** The terrain it is drawn as. */
  terrain: string;
  /** The switcher's second line. */
  tab: string;
  /** One line under the title. */
  blurb: string;
  palette: EraPalette;
  particles: ParticleMode;
  /** Badge glow in the switcher. */
  accent: string;
  flora: readonly FloraKey[];
  creatures: readonly CreatureKey[];
  /** The biome's set piece in BiomeBackdrop. */
  scenery: 'hatchery' | 'skyline';
  /** Ambient score chapter. */
  chapter: 'asteroid' | 'first-cities';
}

export const BIOMES: readonly Biome[] = [
  {
    id: 'launchpads',
    label: 'Token Launchpads',
    terrain: 'Volcanic Hatchery',
    tab: '5 Solana DEXes',
    blurb: 'Five launch venues, one question: of the tokens hatched here a month ago, how many still trade?',
    palette: PALETTES.asteroid,
    particles: 'embers',
    accent: '#ff7a3a',
    flora: ['lava-rocks'],
    creatures: [],
    scenery: 'hatchery',
    chapter: 'asteroid',
  },
  {
    id: 'rwa',
    label: 'RWAs vs. TradFi',
    terrain: 'First Cities',
    tab: '24/7 Onchain',
    blurb: 'Stocks, gold and dollars, rebuilt onchain: how big they are next to Wall Street, and what they do while it sleeps.',
    palette: FIRST_CITIES_PALETTE,
    particles: 'stars',
    accent: '#7a92ff',
    flora: ['first-cities'],
    creatures: ['shellback'],
    scenery: 'skyline',
    chapter: 'first-cities',
  },
];

export function isBiomeId(v: string | null | undefined): v is BiomeId {
  return v === 'launchpads' || v === 'rwa';
}

export function biomeById(id: BiomeId): Biome {
  return BIOMES.find((b) => b.id === id) ?? BIOMES[0];
}
