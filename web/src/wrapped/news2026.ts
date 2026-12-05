// The curated 2026 Solana catalyst catalog behind the Solana Pack's news lines.
//
// Each entry is a dated protocol or ecosystem milestone linked to its primary publisher (a NEWS_PRIMARY_HOSTS
// domain), verified against it before it was added. A card shows an entry only when the entry's date falls
// inside the rolling window (see `newsIn` in wrappedDeck.ts), so an earlier window drops later milestones
// instead of attaching them to the wrong period. Lines stay at eight words or fewer.

export interface NewsItem {
  id: string;
  /** UTC date of the event, 'YYYY-MM-DD'. */
  date: string;
  /** 2–4 word card kicker, upper case. */
  kicker: string;
  /** The news line, ≤ 8 words. */
  line: string;
  /** Publisher(s), for the card's source footer. */
  source: string;
  url: string;
}

export type NewsId =
  | 'firedancer-dec12'
  | 'crash-feb5'
  | 'squeeze-aug19'
  | 'sec-tsv-sep17'
  | 'slots-200ms-oct9'
  | 'alpenglow-oct21'
  | 'samsung-usdc-nov2'
  | 'dtcc-nov12'
  | 'solana-1-nov16';

/** Every catalog link points at the publisher of the fact itself, never an aggregator or repost. */
export const NEWS_PRIMARY_HOSTS = ['solana.com', 'dtcc.com', 'sec.gov', 'vaneck.com', 'coinglass.com', 'glassnode.com'] as const;

export const NEWS_2026: Readonly<Record<NewsId, NewsItem>> = {
  'firedancer-dec12': {
    id: 'firedancer-dec12',
    date: '2025-12-12',
    kicker: 'DEC 12 · FIREDANCER',
    line: 'Firedancer launched on Solana mainnet',
    source: 'Solana Foundation',
    url: 'https://solana.com/news/solana-1-0-dropping-beta-and-what-comes-next',
  },
  // Kept for personal Wallet Wrapped peak-day callbacks only (not Solana Wrapped slides).
  'crash-feb5': {
    id: 'crash-feb5',
    date: '2026-02-05',
    kicker: 'FEB 5 · IMPACT',
    line: "BTC's −6σ crash day",
    source: 'VanEck',
    url: 'https://www.vaneck.com/us/en/blogs/digital-assets/matthew-sigel-what-triggered-bitcoins-major-selloff-in-february-2026',
  },
  'squeeze-aug19': {
    id: 'squeeze-aug19',
    date: '2026-08-19',
    kicker: 'AUG 19 · SQUEEZE',
    line: 'Record $2.74B of shorts liquidated',
    source: 'CoinGlass · Glassnode',
    url: 'https://www.coinglass.com/LiquidationData',
  },
  'sec-tsv-sep17': {
    id: 'sec-tsv-sep17',
    date: '2026-09-17',
    kicker: 'SEP 17 · TOKENIZED STOCKS',
    line: 'SEC cleared tokenized stock venues',
    source: 'SEC',
    url: 'https://www.sec.gov/rules/other/2026/innovation-exemption-tsvs.htm',
  },
  'slots-200ms-oct9': {
    id: 'slots-200ms-oct9',
    date: '2026-10-09',
    kicker: 'OCT 9 · 200MS SLOTS',
    line: 'SIMD-0525 · epoch 1053',
    source: 'Solana Foundation',
    url: 'https://solana.com/upgrades/reduced-slot-times',
  },
  'alpenglow-oct21': {
    id: 'alpenglow-oct21',
    date: '2026-10-21',
    kicker: 'OCT 21 · ALPENGLOW',
    // ~150 ms is the target; early readings ran higher.
    line: 'Alpenglow replaced TowerBFT (~150ms target)',
    source: 'Solana Foundation',
    url: 'https://solana.com/upgrades/alpenglow',
  },
  'samsung-usdc-nov2': {
    id: 'samsung-usdc-nov2',
    date: '2026-11-02',
    kicker: 'NOV 2 · PAYMENTS',
    line: 'Samsung Wallet added Solana USDC',
    source: 'Solana Foundation',
    url: 'https://solana.com/solutions/payments-tooling',
  },
  'dtcc-nov12': {
    id: 'dtcc-nov12',
    date: '2026-11-12',
    kicker: 'NOV 12 · DTCC',
    line: 'DTCC picked Solana for tokenized securities',
    source: 'DTCC',
    url: 'https://www.dtcc.com/press-releases/2026/dtcc-tokenization-service-to-connect-with-solana',
  },
  'solana-1-nov16': {
    id: 'solana-1-nov16',
    date: '2026-11-16',
    kicker: 'NOV 16 · BREAKPOINT',
    line: 'Mainnet-Beta retired at Breakpoint London',
    source: 'Solana Foundation',
    url: 'https://solana.com/news/solana-1-0-dropping-beta-and-what-comes-next',
  },
};

/** The catalog in date order. */
export const NEWS_2026_LIST: readonly NewsItem[] = Object.values(NEWS_2026).sort((a, b) => a.date.localeCompare(b.date));
