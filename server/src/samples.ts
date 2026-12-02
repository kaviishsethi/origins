// Three real Solana wallets for the sample picker (docs/VISION.md §3): an old survivor, a memecoin
// degen and a quiet everyday wallet. Each hatches in a different chapter (Asteroid, Cambrian, Mammals)
// and lives through several, so no demo is a one-era walk. All three were verified live against the
// CoinGecko Pro onchain API on 2026-12-02 (balances, pnl, and the full hatch scan). The two newer picks
// were found as long-term holders of 2021-era Solana tokens and screened for human-paced activity.
//
// Only the address and copy live here. Every number on screen is computed live from CoinGecko, so no
// stat can go stale or drift from the data.

export type SampleArchetype = 'elder' | 'degen' | 'explorer';

export interface SampleWallet {
  /** Base58 Solana address. This is all the app needs to rebuild the wallet's life. */
  address: string;
  /** Short name on the sample picker. */
  label: string;
  /** One line of flavour; deliberately no numbers. */
  tagline: string;
  archetype: SampleArchetype;
}

export const SAMPLE_WALLETS: readonly SampleWallet[] = [
  {
    address: '9AhKqLR67hwapvG8SA2JFXaCshXc9nALJjpKaHZrsbkw',
    label: 'The Elder',
    tagline: 'A pre-2023 wallet still holding a wide, living collection.',
    archetype: 'elder',
  },
  {
    address: 'ztXuoDC83evb4GGBjk18sWpeiQNaiGXKQ6DN9xyf77r',
    label: 'The Meme Hunter',
    tagline: 'Hatched on the eve of the first summit and has hunted the meme plains through every chapter since.',
    archetype: 'degen',
  },
  {
    address: '87n2LcaGQSezAKpLcf3xnUJV9k1BrHSpYf8sprZ7PJcc',
    label: 'The Explorer',
    tagline: 'A quiet everyday wallet that trades a few times a year and mostly lives on the DeFi reef.',
    archetype: 'explorer',
  },
];
