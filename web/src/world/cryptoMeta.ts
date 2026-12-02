// Crypto terms for the natural-history world. Every geological era maps to the Solana market phase it
// was detected from, and every habitat to the plain trading sector it stands for, so a trader can
// read the scene at a glance. Tokens stay drawn as creatures (docs/CHARACTER.md); these are words only.
//
// The chapter catalysts are the documented Solana news behind each stop. They carry dates and names
// only: every price, volume and market cap shown beside them comes from the live CoinGecko series.

import type { EraId } from '../../../shared/eras.ts';
import type { KeyMoment, TokenCategory } from '../../../shared/types.ts';

export interface EraCryptoMeta {
  /** A short label for pills and legends ("2022 Crash"). */
  shortLabel: string;
  /** The plain Solana-history chapter title, which leads every HUD ("2022 Terra & FTX Crash"). */
  marketName: string;
  /** An all-caps badge ("CRASH"). */
  badge: string;
}

export const ERA_CRYPTO_META: Record<EraId, EraCryptoMeta> = {
  hadean: { shortLabel: 'Launch', marketName: 'Solana Launch (2020)', badge: 'PRE-MARKET' },
  'first-life': { shortLabel: 'Early DeFi', marketName: 'Early DeFi Roots (2020–21)', badge: 'EARLY MARKET' },
  cambrian: { shortLabel: 'Solana Summer', marketName: '2021 Solana Summer & Boom', badge: 'BULL RUN' },
  giants: { shortLabel: '2021 Peak', marketName: '2021 Cycle Peak ($259)', badge: 'CYCLE PEAK' },
  asteroid: { shortLabel: '2022 Crash', marketName: '2022 Terra & FTX Crash', badge: 'CRASH' },
  mammals: { shortLabel: 'Revival', marketName: '2023–24 Revival (BONK & Pump.fun)', badge: 'RECOVERY' },
  'first-cities': { shortLabel: '$TRUMP ATH', marketName: '2024–25 All-Time High ($TRUMP Launch)', badge: 'ALL-TIME HIGH' },
  'ice-age': { shortLabel: '2026 Bear', marketName: '2026 Bear Market: Usage vs. Price', badge: 'BEAR MARKET' },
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

// --- Chapter catalysts: the news behind each stop ---------------------------------------------------

export type CatalystId =
  | 'launch'
  | 'listing'
  | 'atl'
  | 'summer'
  | 'cycle-peak'
  | 'terra'
  | 'ftx'
  | 'crash'
  | 'revival'
  | 'trump'
  | 'bear'
  | 'today';

export interface ChapterCatalyst {
  id: CatalystId;
  /** The stop's plain headline ("Nov 2022: FTX Collapse"): kicker, stepper and board title. */
  title: string;
  /** The stepper's short name ("FTX collapse"). */
  short: string;
  /** The documented day of the news, annotated on the board's chart ('YYYY-MM-DD'). */
  eventDate?: string;
  /** The chart annotation ("FTX collapse"). */
  eventLabel?: string;
  /** One plain sentence of news for the world story card. */
  lede: string;
  /** Two or three factual bullets: what happened and why it mattered. */
  bullets: string[];
  /** Whether the board shows the live onchain usage proof (DEX swaps, tokenized stocks). */
  liveProof?: boolean;
}

export const CHAPTER_CATALYSTS: Record<CatalystId, ChapterCatalyst> = {
  launch: {
    id: 'launch',
    title: 'Mar 2020: Mainnet Beta Ships',
    short: 'Mainnet launch',
    eventDate: '2020-03-16',
    eventLabel: 'Mainnet Beta',
    lede: 'Solana’s Mainnet Beta goes live on 16 Mar 2020, weeks before SOL has any market.',
    bullets: [
      'Solana Mainnet Beta ships on 16 Mar 2020.',
      'No exchange lists SOL yet, so there is no price, volume or market cap to measure.',
    ],
  },
  listing: {
    id: 'listing',
    title: 'Apr 2020: SOL Lists on Exchanges',
    short: 'First listing',
    eventDate: '2020-04-10',
    eventLabel: 'First listing',
    lede: 'SOL lists on its first exchange on 10 Apr 2020 and prints its first price.',
    bullets: [
      'SOL’s first exchange listing goes live on 10 Apr 2020.',
      'From here on, CoinGecko records a daily price, spot volume and market cap.',
    ],
  },
  atl: {
    id: 'atl',
    title: 'May 2020: SOL’s All-Time Low',
    short: 'All-time low',
    eventDate: '2020-05-11',
    eventLabel: 'All-time low',
    lede: 'SOL sets its all-time low on 11 May 2020 while Serum and early Raydium lay its DeFi base.',
    bullets: [
      'SOL sets its all-time low on 11 May 2020.',
      'The Serum orderbook and early Raydium liquidity lay the base of Solana DeFi.',
    ],
  },
  summer: {
    id: 'summer',
    title: '2021: Solana Summer',
    short: 'Solana Summer',
    eventDate: '2021-08-26',
    eventLabel: 'Degen Ape mint',
    lede: 'Raydium, Orca and Degenerate Ape Academy pull mainstream retail onto Solana.',
    bullets: [
      'Raydium and Orca make onchain swapping on Solana fast and cheap.',
      'Degenerate Ape Academy kicks off Solana’s NFT mania in Aug 2021.',
      'Retail inflows turn Solana from a niche chain into a top-10 asset.',
    ],
  },
  'cycle-peak': {
    id: 'cycle-peak',
    title: 'Nov 2021: Cycle Peak',
    short: '2021 peak',
    eventLabel: 'Cycle peak',
    lede: 'Institutional backing and DeFi deposits peak as SOL tops its first cycle.',
    bullets: [
      'SOL tops its first market cycle in Nov 2021.',
      'Institutional backing and DeFi deposits on Solana reach their cycle highs.',
    ],
  },
  terra: {
    id: 'terra',
    title: 'May–Jun 2022: Terra/Luna Contagion',
    short: 'Terra/Luna shock',
    eventDate: '2022-05-09',
    eventLabel: 'Terra/Luna shock',
    lede: 'UST loses its dollar peg and LUNA collapses, dragging all of crypto down.',
    bullets: [
      'Terra’s UST stablecoin loses its peg in May 2022 and LUNA collapses.',
      'The fallout forces liquidations at Three Arrows Capital and Celsius in June.',
      'Risk leaves crypto broadly, and SOL falls with it.',
    ],
  },
  ftx: {
    id: 'ftx',
    title: 'Nov 2022: FTX Collapse',
    short: 'FTX collapse',
    eventDate: '2022-11-08',
    eventLabel: 'FTX collapse',
    lede: 'FTX and Alameda Research implode, bankrupting Solana’s largest backer.',
    bullets: [
      'FTX halts withdrawals on 8 Nov 2022 and files for bankruptcy days later.',
      'Alameda Research, Solana’s largest backer, goes down with it.',
      'Serum is forked by its community, and the open question is whether the chain survives.',
    ],
  },
  crash: {
    id: 'crash',
    title: '2022: Terra & FTX Crash',
    short: 'Market crash',
    lede: 'Two collapses, Terra/Luna and then FTX, wipe out most of SOL’s value.',
    bullets: [
      'Terra/Luna collapses in May 2022 and FTX in Nov 2022.',
      'Both shocks hit Solana’s backers and liquidity hard.',
    ],
  },
  revival: {
    id: 'revival',
    title: '2023–24: BONK, Jupiter & Pump.fun',
    short: 'Revival',
    eventDate: '2024-01-19',
    eventLabel: 'Pump.fun launch',
    lede: '$BONK, the Jito and Jupiter airdrops and Pump.fun bring wallets back to Solana.',
    bullets: [
      '$BONK rallies builders and traders at the bottom of the market.',
      'The Jito and Jupiter airdrops bring wallets back, and Firedancer demos a faster client.',
      'Pump.fun launches in Jan 2024 and sets off an explosion in onchain trading.',
    ],
  },
  trump: {
    id: 'trump',
    title: 'Jan 2025: $TRUMP Launch ATH',
    short: '$TRUMP ATH',
    eventDate: '2025-01-18',
    eventLabel: '$TRUMP launch',
    lede: 'The official $TRUMP memecoin launches on Solana, and SOL sets its all-time high.',
    bullets: [
      'The official $TRUMP memecoin launches exclusively on Solana on 18 Jan 2025.',
      'Hundreds of thousands of new wallets arrive on Solana overnight.',
      'SOL sets its all-time high the next day, on record single-day volume.',
    ],
    liveProof: true,
  },
  bear: {
    id: 'bear',
    title: '2026: Usage vs. Price',
    short: 'Bear market',
    lede: 'SOL slides into a bear market, yet onchain trading on Solana keeps running.',
    bullets: [
      'SOL trades below half its peak daily close.',
      'Onchain activity far exceeds 2022: millions of daily DEX swaps.',
      'Tokenized stocks such as $NVDAx and $SPYx trade on Solana around the clock.',
    ],
    liveProof: true,
  },
  today: {
    id: 'today',
    title: 'Today: Usage vs. Price',
    short: 'Today',
    lede: 'Price is down from its peak, but Solana is used more than ever.',
    bullets: [
      'SOL trades below half its peak daily close.',
      'Onchain activity far exceeds 2022: millions of daily DEX swaps across Solana’s DEXs.',
      'Tokenized stocks such as $NVDAx and $SPYx trade on Solana 24/7.',
    ],
    liveProof: true,
  },
};

/** The catalyst an era's own rest stop carries. */
const ERA_CATALYST: Partial<Record<EraId, CatalystId>> = {
  hadean: 'launch',
  'first-life': 'atl',
  cambrian: 'summer',
  giants: 'cycle-peak',
  asteroid: 'crash',
  mammals: 'revival',
  'first-cities': 'trump',
  'ice-age': 'bear',
};

/**
 * The news a stop carries: by the moment it marks (the first and second impacts are Terra and FTX),
 * else by its chapter. `nthImpact` counts impacts across the whole walk, 0-based.
 */
export function catalystFor(kind: KeyMoment['kind'] | 'era', eraId: EraId, nthImpact = 0): ChapterCatalyst {
  if (kind === 'today') return CHAPTER_CATALYSTS.today;
  if (kind === 'first-price') return CHAPTER_CATALYSTS.listing;
  if (kind === 'atl') return CHAPTER_CATALYSTS.atl;
  if (kind === 'impact') return CHAPTER_CATALYSTS[nthImpact === 0 ? 'terra' : nthImpact === 1 ? 'ftx' : 'crash'];
  if (kind === 'summit') return CHAPTER_CATALYSTS[eraId === 'giants' ? 'cycle-peak' : eraId === 'first-cities' ? 'trump' : ERA_CATALYST[eraId] ?? 'cycle-peak'];
  return CHAPTER_CATALYSTS[ERA_CATALYST[eraId] ?? 'crash'];
}
