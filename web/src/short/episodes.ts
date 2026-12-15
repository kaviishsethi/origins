// The Solana Stories season: the story of Solana in seven connected episodes, one stretch of the road each, from
// Anatoly Yakovenko's 4 a.m. idea in 2017 to today. The finale runs on live data. An episode plays once its film ships;
// until then it carries its opening line instead of a film.

export type EpisodeStatus = 'live' | 'production';

export interface Episode {
  /** URL slug: /stories/<slug>. */
  slug: string;
  /** The running order, 1 to 7; 7 is the finale. */
  number: number;
  era: string;
  /** The era in short, for the series map that opens every film. */
  years: string;
  title: string;
  /** One line under the title. */
  teaser: string;
  sources: string;
  /** The film's running time, m:ss, as its export plays. */
  runtime: string;
  status: EpisodeStatus;
  /** The placeholder stage's accent. */
  accent: string;
}

export const EPISODES: readonly Episode[] = [
  {
    slug: 'the-fastest-road',
    number: 1,
    era: '2017 to Nov 2022',
    years: '2017–22',
    title: 'The Fastest Road',
    teaser: 'It started as an idea at four in the morning. Four years later, Solana was worth $77 billion.',
    sources: 'CoinGecko · Solana Foundation · The Block · Decrypt',
    runtime: '2:10',
    status: 'live',
    accent: '#ff9a6b',
  },
  {
    slug: 'the-builders-stayed',
    number: 2,
    era: 'Dec 2022 to Dec 2023',
    years: '2023',
    title: 'The Builders Stayed',
    teaser: 'When FTX collapsed, Solana’s traders rushed for the exit. Many of its builders stayed anyway.',
    sources: 'CoinGecko · DeFiLlama · Solana Status · The Block · Decrypt · TechCrunch',
    runtime: '1:36',
    status: 'live',
    accent: '#6ea8fe',
  },
  {
    slug: 'rush-hour',
    number: 3,
    era: 'Dec 2023 to Jun 2024',
    years: '2024',
    title: 'Rush Hour',
    teaser: 'Solana came back from FTX as the fastest, cheapest road in crypto. Then came rush hour.',
    sources: 'CoinGecko · DeFiLlama · The Block · CoinDesk · The Defiant',
    runtime: '1:08',
    status: 'live',
    accent: '#4fd1a5',
  },
  {
    slug: 'the-top',
    number: 4,
    era: 'Jul 2024 to Apr 2025',
    years: '2024–25',
    title: 'The Top',
    teaser: 'Solana’s biggest crowd yet came all at once. The on-ramps buckled, but the road itself never stopped.',
    sources: 'CoinGecko · DeFiLlama · Cointelegraph · The Block · Decrypt · CryptoSlate',
    runtime: '1:01',
    status: 'live',
    accent: '#b48ef0',
  },
  {
    slug: 'wall-street-moves-in',
    number: 5,
    era: 'Apr to Dec 2025',
    years: '2025',
    title: 'Wall Street Moves In',
    teaser: 'Solana was built to outcompete Wall Street, and in 2025 Wall Street moved in anyway.',
    sources: 'CoinGecko · DeFiLlama · The Block · Decrypt · Anza · J.P. Morgan',
    runtime: '1:02',
    status: 'live',
    accent: '#4fd1c5',
  },
  {
    slug: 'busiest-ever',
    number: 6,
    era: 'Jan to Oct 2026',
    years: '2026',
    title: 'Busiest Ever',
    teaser: 'In 2026 Solana’s road carried more than it ever had, and at its busiest, it held.',
    sources: 'CoinGecko · Blockworks · Solana Compass · The Block · Decrypt · Cointelegraph',
    runtime: '1:12',
    status: 'live',
    accent: '#8fb8ff',
  },
  {
    slug: 'still-open',
    number: 7,
    era: 'Finale · Nov 2026 to today',
    years: 'Today',
    title: 'Still Open',
    teaser: 'After a thousand days without a stop, the little “beta” sign finally came down.',
    sources: 'CoinGecko · DeFiLlama · Solana Status · The Block · Decrypt',
    runtime: '0:57',
    status: 'live',
    accent: '#ffc145',
  },
];

export function episodeBySlug(slug: string | null | undefined): Episode {
  return EPISODES.find((e) => e.slug === slug) ?? EPISODES[0];
}
