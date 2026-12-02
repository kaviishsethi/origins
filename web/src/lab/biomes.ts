// The Extinction Lab's five sector biomes. Each terrain stands for one real Solana sector, drawn in an
// existing era palette with its own master flora and creatures (never redrawn), and fed by the
// dispatch's CoinGecko category pulse plus the ecosystem tokens Origins already tracks.

import type { CreatureKey, FloraKey } from '../art/registry.ts';
import type { ParticleMode } from '../anim/index.ts';
import { FIRST_CITIES_PALETTE, PALETTES, STONE_PALETTE, type EraPalette } from '../world/palettes.ts';
import type { EcosystemCreature } from '../../../shared/types.ts';

export type BiomeId = 'launchpads' | 'defi' | 'meme' | 'ai-depin' | 'rwa';

export interface Biome {
  id: BiomeId;
  /** The sector, in trader words. */
  label: string;
  /** The terrain it is drawn as. */
  terrain: string;
  /** One line under the title. */
  blurb: string;
  palette: EraPalette;
  particles: ParticleMode;
  /** Badge glow in the switcher. */
  accent: string;
  flora: readonly FloraKey[];
  creatures: readonly CreatureKey[];
  /** Extra scenery from atmosphere.ts. */
  scenery: 'plume' | 'shafts' | 'sun' | 'mist' | 'skyline';
  /** CoinGecko category ids from the dispatch's sector pulse. */
  sectors: readonly string[];
  /** Which tracked Solana tokens live in this biome. */
  tokens: ((c: EcosystemCreature) => boolean) | null;
}

/** Tokens whose CoinGecko ids place them in AI & DePIN even when their category reads "other". */
const AI_DEPIN_IDS = new Set([
  'render-token',
  'helium',
  'helium-mobile',
  'hivemapper',
  'grass',
  'nosana',
  'io',
  'doublezero',
  'ai16z',
  'ai-rig-complex',
  'griffain',
  'shadow-token',
]);
/** Tokenised assets and liquid-staking tokens on Solana, by CoinGecko id. */
const RWA_STAKING_ID = /(xstock|hastra|onyc|ondo|jito|marinade|msol|sanctum|blazestake|jupiter-staked)/;

export const BIOMES: readonly Biome[] = [
  {
    id: 'launchpads',
    label: 'Launchpads',
    terrain: 'Volcanic Hatchery',
    blurb: 'Five launch venues, one question: of the tokens hatched here a month ago, how many still trade?',
    palette: PALETTES.asteroid,
    particles: 'embers',
    accent: '#ff7a3a',
    flora: ['lava-rocks'],
    creatures: [],
    scenery: 'plume',
    sectors: [],
    tokens: null,
  },
  {
    id: 'defi',
    label: 'DeFi & Lending',
    terrain: 'Coral Reef',
    blurb: 'Exchanges, lenders and oracles: the reef the rest of Solana feeds on.',
    palette: PALETTES.cambrian,
    particles: 'bubbles',
    accent: '#3cc0ee',
    flora: ['reef'],
    creatures: ['jellyfish'],
    scenery: 'shafts',
    sectors: ['decentralized-finance-defi'],
    tokens: (c) => c.category === 'defi',
  },
  {
    id: 'meme',
    label: 'Memecoins',
    terrain: 'Ember Plains',
    blurb: 'Fast, loud and short-lived: the savanna where most hatchlings are born and most fall.',
    palette: STONE_PALETTE,
    particles: 'embers',
    accent: '#ffb04a',
    flora: ['grass'],
    creatures: ['fire-starter', 'shrew'],
    scenery: 'sun',
    sectors: ['solana-meme-coins'],
    tokens: (c) => c.category === 'meme',
  },
  {
    id: 'ai-depin',
    label: 'AI & DePIN',
    terrain: 'Fern Highlands',
    blurb: 'GPU, wireless and data networks: the slow-growing forest of physical infrastructure.',
    palette: PALETTES.devonian,
    particles: 'stars',
    accent: '#a89cff',
    flora: ['fern', 'conifer'],
    creatures: ['grazer'],
    scenery: 'mist',
    sectors: ['ai-agents', 'depin'],
    tokens: (c) => c.category === 'infra' || AI_DEPIN_IDS.has(c.id),
  },
  {
    id: 'rwa',
    label: 'RWA & Staking',
    terrain: 'First Cities',
    blurb: 'Tokenised stocks, credit and staked SOL: the city built on bedrock yield.',
    palette: FIRST_CITIES_PALETTE,
    particles: 'stars',
    accent: '#7a92ff',
    flora: ['first-cities'],
    creatures: ['shellback'],
    scenery: 'skyline',
    sectors: ['real-world-assets-rwa', 'liquid-staking'],
    tokens: (c) => RWA_STAKING_ID.test(c.id),
  },
];

export function biomeById(id: BiomeId): Biome {
  return BIOMES.find((b) => b.id === id) ?? BIOMES[0];
}

/** A 24 h category move this large is almost always CoinGecko re-listing constituents, not price. */
export const CONSTITUENT_JUMP_PCT = 25;
