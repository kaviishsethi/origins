// Crypto terms for the natural-history world. Every geological era maps to the Solana market phase it
// was detected from, and every habitat to the plain trading sector it stands for, so a trader can
// read the scene at a glance. Tokens stay drawn as creatures (docs/CHARACTER.md); these are words only.

import type { EraId } from '../../../shared/eras.ts';
import type { TokenCategory } from '../../../shared/types.ts';

export interface EraCryptoMeta {
  /** A short label for pills and legends ("2022 Crash"). */
  shortLabel: string;
  /** The full market phase, for subtitles ("2022 Crash (Terra & FTX)"). */
  marketName: string;
  /** An all-caps badge ("CRASH"). */
  badge: string;
}

export const ERA_CRYPTO_META: Record<EraId, EraCryptoMeta> = {
  hadean: { shortLabel: 'Genesis', marketName: 'Solana Mainnet Genesis', badge: 'PRE-MARKET' },
  'first-life': { shortLabel: 'Launch', marketName: 'SOL Launch & $0.50 ATL', badge: 'EARLY MARKET' },
  cambrian: { shortLabel: '2021 Bull', marketName: '2021 Solana Bull Run', badge: 'BULL RUN' },
  giants: { shortLabel: '2021 Peak', marketName: '2021 Cycle Peak ($259)', badge: 'CYCLE PEAK' },
  asteroid: { shortLabel: '2022 Crash', marketName: '2022 Crash (Terra & FTX)', badge: 'CRASH' },
  mammals: { shortLabel: 'Recovery', marketName: '2023–24 Solana Recovery', badge: 'RECOVERY' },
  'first-cities': { shortLabel: '$293 ATH', marketName: '2025 All-Time High ($293)', badge: 'ALL-TIME HIGH' },
  'ice-age': { shortLabel: 'Bear', marketName: '2026 Bear Market', badge: 'BEAR MARKET' },
  // Legacy ids: kept so older records still render, never emitted by detectEras.
  devonian: { shortLabel: 'Volatility', marketName: 'High-Volatility Market', badge: 'VOLATILITY' },
  summit: { shortLabel: 'Summit', marketName: 'Market Summit', badge: 'SUMMIT' },
};

/** The trading sector each habitat stands for ("Meme Plains" is where memecoins live). */
export const SECTOR_NAMES: Record<TokenCategory, string> = {
  meme: 'Memecoins',
  defi: 'DeFi Tokens',
  bluechip: 'Blue-Chip Coins',
  infra: 'Infra Tokens',
  other: 'Long-Tail Tokens',
};

/** 'RAY' → '$RAY'; an existing '$' is never doubled; case is kept (mSOL stays mSOL); blank stays blank. */
export function formatTicker(symbol: string): string {
  const s = symbol.trim().replace(/^\$+/, '');
  return s ? `$${s}` : '';
}
