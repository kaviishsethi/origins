// The curated 2026 Solana news catalog behind the Solana Pack's news lines.
//
// Each entry is a dated fact linked to its primary source (a NEWS_PRIMARY_HOSTS domain), checked against it
// before it was added. A card shows an entry only when the entry's date falls inside the moment the card's
// data pins (see `newsIn` in wrappedDeck.ts), so a rolling window that no longer covers an event drops its line instead
// of attaching it to the wrong chart. Lines stay at eight words or fewer.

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

export type NewsId = 'pumpswap-jan5' | 'crash-feb5' | 'squeeze-aug19' | 'dtcc-nov12' | 'alpenglow-oct21' | 'solana-1-nov16';

/** Every catalog link points at the publisher of the fact itself, never an aggregator or repost. */
export const NEWS_PRIMARY_HOSTS = ['solana.com', 'dtcc.com', 'vaneck.com', 'coindesk.com', 'coinglass.com', 'glassnode.com'] as const;

export const NEWS_2026: Readonly<Record<NewsId, NewsItem>> = {
  'pumpswap-jan5': {
    id: 'pumpswap-jan5',
    date: '2026-01-05',
    kicker: 'MEMECOIN FRENZY',
    line: 'PumpSwap hit $1.2B in a day',
    source: 'CoinDesk',
    url: 'https://www.coindesk.com/markets/2026/01/06/solana-memecoin-frenzy-sends-pumpswap-trading-volume-to-record-usd1-2-billion',
  },
  'crash-feb5': {
    id: 'crash-feb5',
    date: '2026-02-05',
    kicker: 'FEB 5 · IMPACT',
    // VanEck measured BTC's Feb 5 move at −6.05σ.
    line: "BTC's −6σ crash day",
    source: 'VanEck',
    url: 'https://www.vaneck.com/us/en/blogs/digital-assets/matthew-sigel-what-triggered-bitcoins-major-selloff-in-february-2026',
  },
  'squeeze-aug19': {
    id: 'squeeze-aug19',
    date: '2026-08-19',
    kicker: 'AUG 19 · SQUEEZE',
    // $2.99B liquidated in all, $2.74B of it shorts: Glassnode's biggest short-liquidation day since 2019.
    line: 'Record $2.74B of shorts liquidated',
    source: 'CoinGlass · Glassnode',
    url: 'https://www.coinglass.com/LiquidationData',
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
