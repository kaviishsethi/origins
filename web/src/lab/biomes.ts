// The Extinction Lab's two living territories. Each stands for one Solana story, drawn in an existing
// era palette with its own master flora and creatures (never redrawn):
//   launchpads · Volcanic Hatchery: five launch DEXes and how many of their tokens survive
//   rwa        · First Cities:      tokenized real-world assets against TradFi, and their life on Solana

import { FIRST_CITIES_PALETTE, PALETTES, type EraPalette } from '../world/palettes.ts';

export type BiomeId = 'launchpads' | 'rwa';

export interface Biome {
  id: BiomeId;
  /** The story, in trader words. */
  label: string;
  /** The terrain it is drawn as. */
  terrain: string;
  /** Sky for the camera-dive iris and the world's own scene. */
  palette: EraPalette;
  /** Ambient score chapter. */
  chapter: 'asteroid' | 'first-cities';
}

export const BIOMES: readonly Biome[] = [
  { id: 'launchpads', label: 'Token Launchpads', terrain: 'Volcanic Hatchery', palette: PALETTES.asteroid, chapter: 'asteroid' },
  { id: 'rwa', label: 'RWAs vs. TradFi', terrain: 'First Cities', palette: FIRST_CITIES_PALETTE, chapter: 'first-cities' },
];

export function isBiomeId(v: string | null | undefined): v is BiomeId {
  return v === 'launchpads' || v === 'rwa';
}

export function biomeById(id: BiomeId): Biome {
  return BIOMES.find((b) => b.id === id) ?? BIOMES[0];
}
