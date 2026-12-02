// Three real Solana wallets for the sample picker (docs/VISION.md §3): an old survivor, a memecoin
// degen and a wide-ranging explorer. All three were verified live against the CoinGecko Pro onchain API
// on 2026-12-02 through getWalletLife. The Elder is a quiet year by design (its Wrapped is holdings, spam
// shield and Solana's price at its hatch); the other two were found as takers on popular Solana pools and
// screened for human-paced swapping across the whole rolling year, clean token names and live balances.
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
    tagline: 'Hatched in the ashes of the crash, now quiet, and still holding a wide, living collection.',
    archetype: 'elder',
  },
  {
    address: '52cFSFX4wGueSChgSm1f86hpUiTCdHVNeq6VNVJasLA7',
    label: 'The Meme Hunter',
    tagline: 'Rides the meme plains all year, chasing fresh launches and selling into the pumps.',
    archetype: 'degen',
  },
  {
    address: 'W9MECakkcc1SKYV4wjffHQdpzAeafKQZV8oHoDyGRfC',
    label: 'The Explorer',
    tagline: 'Samples a little of everything, swaps most days, and keeps a sprawling collection.',
    archetype: 'explorer',
  },
];
