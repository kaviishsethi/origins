// The Live Shorts season: one Solana sector per episode. Episode 01 plays; the rest are in production
// (their data is pulled, the scripts are being written), so they carry a teaser instead of a film.

export type EpisodeStatus = 'live' | 'production';

export interface Episode {
  /** URL slug: /shorts/<slug>. */
  slug: string;
  number: number;
  sector: string;
  title: string;
  /** One line under the title. */
  teaser: string;
  sources: string;
  status: EpisodeStatus;
  /** The placeholder stage's accent. */
  accent: string;
}

export const EPISODES: readonly Episode[] = [
  {
    slug: 'great-filter',
    number: 1,
    sector: 'Launchpads & Memecoins',
    title: 'The Great Filter',
    teaser: 'A fortnight of Solana launches across five venues, followed from launch day to today. Most never make day 30.',
    sources: 'CoinGecko',
    status: 'live',
    accent: '#f4b942',
  },
  {
    slug: 'apps-eat-the-chain',
    number: 2,
    sector: 'DeFi & App Economy',
    title: 'Apps Eat the Chain',
    teaser: 'Where Solana’s fees end up: in the apps people use, or in the chain they run on.',
    sources: 'CoinGecko · DeFiLlama',
    status: 'production',
    accent: '#4fd1a5',
  },
  {
    slug: 'underwater-sol-bet',
    number: 3,
    sector: 'Public SOL Treasuries',
    title: 'Wall Street’s Underwater SOL Bet',
    teaser: 'The listed companies that put SOL on their balance sheets, marked to today’s price.',
    sources: 'CoinGecko',
    status: 'production',
    accent: '#6ea8fe',
  },
  {
    slug: 'unbundling-of-usdc',
    number: 4,
    sector: 'Stablecoins',
    title: 'The Unbundling of USDC',
    teaser: 'How USDC’s hold on Solana’s dollars is splitting across new issuers.',
    sources: 'CoinGecko · DeFiLlama',
    status: 'production',
    accent: '#8fb8ff',
  },
  {
    slug: 'while-wall-street-sleeps',
    number: 5,
    sector: 'RWAs & Tokenized Stocks',
    title: 'While Wall Street Sleeps',
    teaser: 'Tokenized stocks on Solana keep trading after the NYSE closes for the night.',
    sources: 'CoinGecko · DeFiLlama',
    status: 'production',
    accent: '#f07167',
  },
];

export function episodeBySlug(slug: string | null | undefined): Episode {
  return EPISODES.find((e) => e.slug === slug) ?? EPISODES[0];
}
