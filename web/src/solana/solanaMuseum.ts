// Origins Solana Living Museum: the 24 exhibits along the 3D valley, Genesis (2020) to Solana 1.0 (2026).
//
// One typed catalogue, read by the 3D scene (sculptures, nameplates, proximity) and by the HUD (the
// placard and the Museum Directory). Exhibits stand in order along the trail: `trailT` (0..1 of the
// 640-unit valley) follows each event's date, nudged where events cluster so every plaza has room,
// and `sideOffset` puts it left (−) or right (+) of the golden promenade, clear of the craters, the
// summit terraces and the revival gates. Accents are the flat Kurzgesagt set from origins.css.

export type MuseumCategory = 'catalyst' | 'builder' | 'lore' | 'milestone';

export type SculptureKind = 'pavilion' | 'totem' | 'monolith' | 'beacon' | 'portal' | 'phone' | 'hat' | 'dragon' | 'crater';

/** Post and author snapshots from FxTwitter, captured December 2, 2026. */
export interface MuseumTweet {
  author: string;
  handle: string;
  verification: 'individual' | 'organization' | 'government' | null;
  createdAt: string;
  quote: string;
  sourceUrl: string;
  replyingTo?: string;
  engagement: { replies: number; reposts: number; likes: number };
}

interface ProofSources {
  relatedSources?: { label: string; url: string }[];
}

export type ExhibitProof = ProofSources & (
  | (MuseumTweet & { kind: 'tweet'; followUpQuote?: MuseumTweet })
  | {
      kind: 'onchain' | 'announcement' | 'document';
      author: string;
      handleOrDomain: string;
      timestamp: string;
      quote: string;
      proofTag: string;
      sourceUrl: string;
      sourceLabel: string;
    }
);

export interface MuseumExhibit {
  id: string;
  /** Index into MUSEUM_ERAS. */
  eraIndex: number;
  date: string;
  /** UTC event date used for the CoinGecko close. */
  exactDateIso: string;
  proof: ExhibitProof;
  category: MuseumCategory;
  title: string;
  /** The 1-line nameplate floating over the sculpture. */
  shortLabel: string;
  headline: string;
  /** 2–3 sentences, shown only on the placard. */
  story: string;
  /** The hero stat or quote on the placard banner. */
  metric: string;
  keyPlayers: string[];
  sculptureKind: SculptureKind;
  accentColor: string;
  /** 0..1 along the valley (Genesis → today). */
  trailT: number;
  /** World units left (−) or right (+) of the trail centre. */
  sideOffset: number;
}

export const MUSEUM_ERAS = ['Genesis · 2020', 'Solana Summer · 2021', 'Terra, Bear & FTX · 2022', 'Revival & Memecoins · 2023–24', 'All-Time High · 2025', 'Solana 1.0 · 2026'] as const;

export const CATEGORY_LABEL: Record<MuseumCategory, string> = {
  catalyst: 'Catalyst',
  builder: 'Builder',
  lore: 'CT Lore',
  milestone: 'Milestone',
};

const GOLD = '#f4b942';
const TEAL = '#4fd1a5';
const SKY = '#6ea8fe';
const CORAL = '#f07167';
const PINK = '#f7a8c4';

const T = (d: number) => d / 640;

export const MUSEUM_EXHIBITS: readonly MuseumExhibit[] = [
  // ---- Era 0 · Genesis (2020) ----
  {
    id: 'genesis-poh',
    eraIndex: 0,
    date: 'Mar 16, 2020',
    exactDateIso: '2020-03-16',
    proof: {
      kind: 'document',
      author: 'Solana Foundation',
      handleOrDomain: '@solanaannouncements',
      timestamp: 'Mar 16, 2020 · Mainnet Beta',
      quote: 'Since we created our genesis block and used it to launch mainnet beta on March 16th, it has been quite the journey.',
      proofTag: 'Official announcement',
      sourceUrl: 'https://t.me/s/solanaannouncements/50',
      sourceLabel: 'Read the launch record',
      relatedSources: [
        { label: 'Read the Proof of History whitepaper source', url: 'https://github.com/solana-labs/whitepaper' },
      ],
    },
    category: 'milestone',
    title: 'Genesis & Proof of History',
    shortLabel: 'Genesis · Proof of History',
    headline: 'A cryptographic clock starts ticking.',
    story:
      'Anatoly “Toly” Yakovenko, Raj Gokal, Greg Fitzgerald and Stephen Akridge launch Solana Mainnet Beta. Its core idea, Proof of History, came to Toly at 4am after two coffees in November 2017: a verifiable clock that lets validators agree on time without talking. Blocks land every 400ms from day one.',
    metric: '400ms blocks · Mar 16, 2020',
    keyPlayers: ['Anatoly Yakovenko', 'Raj Gokal', 'Greg Fitzgerald', 'Stephen Akridge'],
    sculptureKind: 'portal',
    accentColor: GOLD,
    trailT: T(4),
    sideOffset: -17,
  },
  {
    id: 'serum',
    eraIndex: 0,
    date: 'Aug 2020',
    exactDateIso: '2020-08-31',
    proof: {
      kind: 'document',
      author: 'Project Serum',
      handleOrDomain: 'docs.projectserum.com',
      timestamp: 'Aug 31, 2020 · Serum launch',
      quote: 'Serum launched on the 31st of August 2020 and was one of the first major open source projects to build on Solana.',
      proofTag: 'Project documentation',
      sourceUrl: 'https://docs.projectserum.com/introduction/overview',
      sourceLabel: 'Read the Serum overview',
    },
    category: 'builder',
    title: 'Serum & the Early DeFi Outpost',
    shortLabel: 'Serum · First CLOB',
    headline: 'An order book that lives onchain.',
    story:
      'Serum brings Solana its first fully onchain central limit order book. Sub-second matching proves that the kind of trading people assumed needed a centralized exchange could run on a public chain, and early DeFi apps plug straight into its liquidity.',
    metric: 'First Onchain CLOB',
    keyPlayers: ['Serum'],
    sculptureKind: 'pavilion',
    accentColor: SKY,
    trailT: T(38),
    sideOffset: 19,
  },

  // ---- Era 1 · 2021 Solana Summer & Boom ----
  {
    id: 'sbf-3-tweet',
    eraIndex: 1,
    date: 'Jan 9, 2021',
    exactDateIso: '2021-01-09',
    proof: {
      kind: 'tweet',
      author: "SBF",
      handle: "SBF_FTX",
      verification: "individual",
      createdAt: '2021-01-09T17:51:53Z',
      quote: "@coinmamba I'll buy as much SOL has you have, right now, at $3.\n\nSell me all you want.\n\nThen go fuck off.",
      sourceUrl: 'https://x.com/SBF_FTX/status/1347964322459262977',
      replyingTo: "coinmamba",
      engagement: { replies: 769, reposts: 2327, likes: 13588 },
      followUpQuote: {
        author: "CoinMamba",
        handle: "coinmamba",
        verification: "individual",
        createdAt: '2022-11-11T16:44:24Z',
        quote: "@SBF_FTX I'll buy everything you have, right now, at $3.\n\nSell me all you want.\n\nThen go fuck off.",
        sourceUrl: 'https://x.com/coinmamba/status/1591109600820211712',
        replyingTo: "SBF_FTX",
        engagement: { replies: 956, reposts: 1797, likes: 11853 },
      },
      relatedSources: [
        { label: 'Read the archived coverage', url: 'https://decrypt.co/115237/solana-bear-sbf-dunked-on-last-laugh' },
      ],
    },
    category: 'lore',
    title: 'SBF’s “$3” Tweet',
    shortLabel: 'SBF’s $3 Tweet',
    headline: '“Sell me all you want.”',
    story:
      'Sam Bankman-Fried replies to a skeptic: “I’ll buy as much SOL as you have, right now, at $3. Sell me all you want.” Ten months later SOL trades near $260. The tweet becomes CT legend twice over: first as a call, later as an irony after FTX.',
    metric: '“Buy all you want at $3” → 86×',
    keyPlayers: ['Sam Bankman-Fried', 'Alameda Research'],
    sculptureKind: 'totem',
    accentColor: CORAL,
    trailT: T(76),
    sideOffset: -18,
  },
  {
    id: 'phantom-raydium-orca',
    eraIndex: 1,
    date: '2021',
    exactDateIso: '2021-07-14',
    proof: {
      kind: 'announcement',
      author: 'Phantom',
      handleOrDomain: 'phantom.com',
      timestamp: 'Jul 14, 2021 · Funding announcement',
      quote: "Phantom is the crypto wallet we've always wanted to use - a modern product that makes doing stuff with your crypto an enjoyable experience.",
      proofTag: 'Official announcement',
      sourceUrl: 'https://phantom.com/learn/blog/phantom-raises-usd9m-from-a16z-variant-jump-capital-and-more',
      sourceLabel: 'Read the Phantom announcement',
    },
    category: 'builder',
    title: 'Phantom, Raydium & Orca',
    shortLabel: 'Phantom · Raydium · Orca',
    headline: 'Crypto’s fastest on-ramp.',
    story:
      'Phantom ships a browser wallet simple enough for first-timers, while Raydium and Orca give it somewhere to go: AMMs where swaps settle in a blink for fractions of a cent. Together they turn Solana into crypto’s fastest retail onboarding funnel.',
    metric: '15M+ Phantom Monthly Users',
    keyPlayers: ['Phantom', 'Raydium', 'Orca'],
    sculptureKind: 'pavilion',
    accentColor: TEAL,
    trailT: T(104),
    sideOffset: 19,
  },
  {
    id: 'degen-apes',
    eraIndex: 1,
    date: 'Aug 2021',
    exactDateIso: '2021-08-14',
    proof: {
      kind: 'document',
      author: 'Degenerate Ape Academy',
      handleOrDomain: 'degenape.academy',
      timestamp: 'Aug 14, 2021 · Mint',
      quote: 'All 10,000 were minted on August 14th, 2021, at a cost of 6 SOL, when the price of SOL was around $40.',
      proofTag: 'Project history',
      sourceUrl: 'https://staging.degenape.academy/',
      sourceLabel: 'Read the Academy mint record',
    },
    category: 'lore',
    title: 'Degenerate Ape Academy & Magic Eden',
    shortLabel: 'Degen Apes · Magic Eden',
    headline: 'NFT Summer comes to Solana.',
    story:
      'Ten thousand cartoon apes sell out in about eight minutes, kicking off Solana’s NFT Summer. Magic Eden launches weeks later as the chain’s marketplace and grows fast enough to top OpenSea in daily volume.',
    metric: '10,000 Apes in 8 Min',
    keyPlayers: ['Degenerate Ape Academy', 'Magic Eden'],
    sculptureKind: 'monolith',
    accentColor: CORAL,
    trailT: T(128),
    sideOffset: -18,
  },
  {
    id: 'outage-17h',
    eraIndex: 1,
    date: 'Sep 14, 2021',
    exactDateIso: '2021-09-14',
    proof: {
      kind: 'tweet',
      author: "Solana Status",
      handle: "SolanaStatus",
      verification: "organization",
      createdAt: '2021-09-14T19:11:51Z',
      quote: "1/ Solana Mainnet Beta encountered a large increase in transaction load which peaked at 400,000 TPS. These transactions flooded the transaction processing queue, and lack of prioritization of network-critical messaging caused the network to start forking.",
      sourceUrl: 'https://x.com/SolanaStatus/status/1437856638279487493',
      engagement: { replies: 812, reposts: 1003, likes: 3945 },
    },
    category: 'lore',
    title: 'The 17-Hour Outage',
    shortLabel: 'The 17-Hour Outage',
    headline: 'Turn it off and on again.',
    story:
      'Bots chasing Grape Protocol’s IDO flood mainnet with about 400,000 transactions a second, and validators stall for roughly 17 hours until a coordinated restart. The “turn it off and on again” meme is born, and so is the engineering push that would fix the network’s front door.',
    metric: '400K TPS Bot Flood · 17h',
    keyPlayers: ['Grape Protocol', 'Raydium', 'Solana validators'],
    sculptureKind: 'beacon',
    accentColor: CORAL,
    trailT: T(146),
    sideOffset: 18,
  },

  // ---- Era 2 · 2022 Terra, Bear Builders & FTX ----
  {
    id: 'gcr-do-kwon',
    eraIndex: 2,
    date: 'Mar–May 2022',
    exactDateIso: '2022-03-14',
    proof: {
      kind: 'onchain',
      author: 'Cobie: LUNA Bet Escrow',
      handleOrDomain: '0x4Cbe…0152',
      timestamp: 'Mar 14–15, 2022 · Ethereum mainnet',
      quote: '0x4Cbe68d825d21cB4978F56815613eeD06Cf30152\n\n10,000,000 USDC from GCR · 10,000,000 USDT from Do Kwon',
      proofTag: 'Onchain escrow',
      sourceUrl: 'https://eth.blockscout.com/address/0x4Cbe68d825d21cB4978F56815613eeD06Cf30152?tab=token_transfers',
      sourceLabel: 'Inspect escrow on Blockscout',
      relatedSources: [
        { label: 'View GCR’s 10M USDC transfer', url: 'https://eth.blockscout.com/tx/0x6731c72b114a8bc52094616576732964546da40cb03faba331099aa2fc0ec3a3' },
        { label: 'View Do Kwon’s 10M USDT transfer', url: 'https://eth.blockscout.com/tx/0xbf998788055a539c556f8673d8eaa754d16c675123abf1ec71b3ea4d062ae767' },
      ],
    },
    category: 'lore',
    title: 'GCR vs. Do Kwon & the Terra Crater',
    shortLabel: 'GCR vs. Do Kwon',
    headline: 'A $10M bet, weeks before the fall.',
    story:
      'Trader GCR publicly offers Do Kwon a $10M bet that LUNA will trade lower within a year, and Kwon accepts. Weeks later UST loses its peg and around $40B of value evaporates, dragging the whole market, Solana included, into the bear.',
    metric: '$10M Public Bet · $40B Vaporized',
    keyPlayers: ['GCR', 'Do Kwon', 'Terra'],
    sculptureKind: 'crater',
    accentColor: CORAL,
    trailT: T(196),
    sideOffset: -18,
  },
  {
    id: 'built-in-the-bear',
    eraIndex: 2,
    date: 'Jun 2022',
    exactDateIso: '2022-10-19',
    proof: {
      kind: 'document',
      author: 'Helius',
      handleOrDomain: 'helius.dev',
      timestamp: 'Oct 19, 2022 · Public launch',
      quote: 'Helius was founded in 2022 by Mert Mumtaz, Nicolas Pennie, and Liam Vovk during the crypto bear market, with an exclusive focus on Solana.',
      proofTag: 'Company record',
      sourceUrl: 'https://www.helius.dev/about',
      sourceLabel: 'Read the Helius founding record',
      relatedSources: [
        { label: 'Read the launch-day interview', url: 'https://decrypt.co/112175/helius-seed-raise-solana-app-building?amp=1' },
      ],
    },
    category: 'builder',
    title: 'Built in the Bear: Helius, Jito, Drift & Kamino',
    shortLabel: 'Helius · Jito · Drift · Kamino',
    headline: 'The core stack, born in the ashes.',
    story:
      'While critics write Solana off, Mert Mumtaz, Nicolas Pennie and Liam Vovk found Helius to give developers reliable RPCs and infrastructure. Jito pioneers MEV-powered liquid staking, and Drift and Kamino build the perps and lending rails the next cycle will run on.',
    metric: 'Core Infra Born in the Bear',
    keyPlayers: ['Helius', 'Jito', 'Drift', 'Kamino'],
    sculptureKind: 'pavilion',
    accentColor: TEAL,
    trailT: T(222),
    sideOffset: -19,
  },
  {
    id: 'quic-qos',
    eraIndex: 2,
    date: '2022–2023',
    exactDateIso: '2022-09-01',
    proof: {
      kind: 'document',
      author: 'Solana Labs',
      handleOrDomain: 'github.com/solana-labs',
      timestamp: 'Sep 1, 2022 · Priority-fee RPC merged',
      quote: 'Add getRecentPrioritizationFees RPC endpoint',
      proofTag: 'Source code',
      sourceUrl: 'https://github.com/solana-labs/solana/pull/27278',
      sourceLabel: 'Read the priority-fee change',
      relatedSources: [
        { label: 'Read the QUIC and stake-weighting discussion', url: 'https://github.com/solana-labs/solana/issues/29921' },
      ],
    },
    category: 'catalyst',
    title: 'QUIC, Stake-Weighted QoS & Local Fee Markets',
    shortLabel: 'QUIC · Stake-Weighted QoS',
    headline: 'Fixing the front door.',
    story:
      'Validators swap raw UDP for QUIC, give staked senders weighted bandwidth, and price hot accounts in their own local fee markets. A single popular mint can no longer stall the chain, and after a last halt in February 2024 Solana settles into years of unbroken uptime.',
    metric: 'Multi-Year Uptime Streak',
    keyPlayers: ['Solana Labs', 'Anza', 'Jump Crypto'],
    sculptureKind: 'beacon',
    accentColor: SKY,
    trailT: T(236),
    sideOffset: 18,
  },
  {
    id: 'ftx-crater',
    eraIndex: 2,
    date: 'Nov 2022',
    exactDateIso: '2022-11-11',
    proof: {
      kind: 'document',
      author: 'U.S. Bankruptcy Court',
      handleOrDomain: 'deb.uscourts.gov',
      timestamp: 'Nov 11, 2022 · Chapter 11 filing',
      quote: 'FTX Trading Ltd.\nCase No. 22-11068 · District of Delaware',
      proofTag: 'Court record',
      sourceUrl: 'https://www.deb.uscourts.gov/node/12436',
      sourceLabel: 'Open the bankruptcy case',
    },
    category: 'milestone',
    title: 'The FTX Impact Crater',
    shortLabel: 'FTX Impact Crater',
    headline: 'The biggest backer implodes.',
    story:
      'FTX and Alameda collapse in a week, and SOL, their most visible bet, falls from its $260 peak to about $8 by year end. Leverage washes out completely, testing who believed in the technology rather than the trade.',
    metric: '$260 → $8 (−96%)',
    keyPlayers: ['FTX', 'Alameda Research'],
    sculptureKind: 'crater',
    accentColor: CORAL,
    trailT: T(254),
    sideOffset: 18,
  },
  {
    id: 'degods-bridge',
    eraIndex: 2,
    date: 'Dec 25, 2022',
    exactDateIso: '2022-12-25',
    proof: {
      kind: 'tweet',
      author: "DeGods",
      handle: "degods",
      verification: "organization",
      createdAt: '2022-12-25T23:30:29Z',
      quote: "DeGods will officially bridge to Ethereum in Q1 of 2023.\n\nThe bridge is not the destination. \n\nIt is on the path to get there.",
      sourceUrl: 'https://x.com/degods/status/1607156858019794944',
      engagement: { replies: 467, reposts: 815, likes: 3545 },
    },
    category: 'lore',
    title: 'DeGods & y00ts Bridge Out at $8',
    shortLabel: 'DeGods Bridge Out',
    headline: 'The bottom signal nobody forgot.',
    story:
      'On Christmas Day, with SOL near its $8 low, Frank announces that DeGods will migrate to Ethereum and y00ts to Polygon. Solana’s two biggest NFT brands leave at the exact generational bottom, one of CT’s most replayed timing lessons.',
    metric: 'Migrated at $8 SOL',
    keyPlayers: ['DeGods', 'y00ts', 'Frank'],
    sculptureKind: 'totem',
    accentColor: SKY,
    trailT: T(268),
    sideOffset: 18,
  },

  // ---- Era 3 · 2023–24 Revival & Memecoin Supercycle ----
  {
    id: 'bonk-airdrop',
    eraIndex: 3,
    date: 'Dec 25, 2022',
    exactDateIso: '2022-12-25',
    proof: {
      kind: 'document',
      author: 'BONK',
      handleOrDomain: 'bonkcoin.com',
      timestamp: 'Dec 25, 2022 · Airdrop launch',
      quote: 'airdrop a total of 50% of the entire supply (50 trillion tokens of the total 100 trillion) into 4 distinct groups.',
      proofTag: 'Token allocation paper',
      sourceUrl: 'https://www.bonkcoin.com/BONK-Paper.pdf#page=7',
      sourceLabel: 'Read the BONK paper',
    },
    category: 'lore',
    title: '$BONK Christmas Airdrop',
    shortLabel: '$BONK Airdrop',
    headline: 'A dog coin for the builders who stayed.',
    story:
      'The same Christmas Day, BONK airdrops half its supply straight to Solana developers, artists and NFT holders. With SOL at $8, the free dog coin brings wallets back onchain overnight and becomes the first spark of the revival.',
    metric: '50% Airdropped to Builders',
    keyPlayers: ['BONK'],
    sculptureKind: 'totem',
    accentColor: GOLD,
    trailT: T(282),
    sideOffset: 18,
  },
  {
    id: 'vitalik-tweet',
    eraIndex: 3,
    date: 'Dec 29, 2022',
    exactDateIso: '2022-12-29',
    proof: {
      kind: 'tweet',
      author: "vitalik.eth",
      handle: "VitalikButerin",
      verification: "individual",
      createdAt: '2022-12-29T22:32:08Z',
      quote: "Some smart people tell me there is an earnest smart developer community in Solana, and now that the awful opportunistic money people have been washed out, the chain has a bright future.\n\nHard for me to tell from outside, but I hope the community gets its fair chance to thrive🦾🦾",
      sourceUrl: 'https://x.com/VitalikButerin/status/1608591727316684804',
      engagement: { replies: 2936, reposts: 7851, likes: 34937 },
    },
    category: 'lore',
    title: 'Vitalik’s Tweet at $8 SOL',
    shortLabel: 'Vitalik’s Tweet',
    headline: 'Kind words at maximum pessimism.',
    story:
      'Ethereum co-founder Vitalik Buterin writes that Solana has an “earnest smart developer community” and, now that “the awful opportunistic money people have been washed out,” he hopes it has a bright future. Coming from a rival chain at the bottom, it lands as a blessing.',
    metric: '“A bright future” · Dec 29, 2022',
    keyPlayers: ['Vitalik Buterin'],
    sculptureKind: 'monolith',
    accentColor: SKY,
    trailT: T(296),
    sideOffset: -18,
  },
  {
    id: 'state-compression-helium',
    eraIndex: 3,
    date: 'Apr 18, 2023',
    exactDateIso: '2023-04-18',
    proof: {
      kind: 'document',
      author: 'Helium Documentation',
      handleOrDomain: 'docs.helium.com',
      timestamp: 'Apr 18, 2023 · Migration',
      quote: 'On April 18, 2023, Helium completed a migration to Solana.',
      proofTag: 'Project documentation',
      sourceUrl: 'https://docs.helium.com/network-data/legacy-blockchain-data/',
      sourceLabel: 'Read Helium’s migration record',
      relatedSources: [
        { label: 'Read Metaplex’s state compression documentation', url: 'https://www.metaplex.com/docs/smart-contracts/bubblegum' },
      ],
    },
    category: 'catalyst',
    title: 'State Compression & Helium’s 1M Hotspots',
    shortLabel: 'Compression · Helium',
    headline: 'A million assets for the price of a dinner.',
    story:
      'Merkle-tree compression cuts the cost of minting a million NFTs to about a hundred dollars. The same month Helium moves nearly a million wireless hotspots from its own L1 onto Solana, the first major network to migrate in.',
    metric: '~1M Hotspots Migrated',
    keyPlayers: ['Helium', 'Solana Labs', 'Metaplex'],
    sculptureKind: 'beacon',
    accentColor: TEAL,
    trailT: T(318),
    sideOffset: 18,
  },
  {
    id: 'mad-lads-backpack',
    eraIndex: 3,
    date: 'Apr 21, 2023',
    exactDateIso: '2023-04-21',
    proof: {
      kind: 'tweet',
      author: "Mad Lads",
      handle: "MadLads",
      verification: "organization",
      createdAt: '2023-04-21T23:28:43Z',
      quote: "HONEYPOT BITCH\nhttps://solscan.io/account/6Sj47sKP8wpCJ5XfBzFmzKvDk7VdvaXoLDa1KthxD57X",
      sourceUrl: 'https://x.com/MadLads/status/1649555795573440512',
      engagement: { replies: 479, reposts: 265, likes: 1279 },
    },
    category: 'builder',
    title: 'Mad Lads’ Bot Honeypot & Backpack',
    shortLabel: 'Mad Lads · Backpack',
    headline: 'The mint that trapped the bots.',
    story:
      'After a DDoS delays the Mad Lads mint by a day, Armani Ferrante’s Backpack team deploys a decoy contract that swallows the bots’ transactions while real collectors mint. Mad Lads becomes Solana’s flagship collection, and Tensor its traders’ marketplace.',
    metric: 'Decoy Contract Trapped Bots',
    keyPlayers: ['Backpack', 'Mad Lads', 'Tensor'],
    sculptureKind: 'pavilion',
    accentColor: CORAL,
    trailT: T(330),
    sideOffset: -19,
  },
  {
    id: 'shopify-visa',
    eraIndex: 3,
    date: 'Aug–Sep 2023',
    exactDateIso: '2023-09-05',
    proof: {
      kind: 'tweet',
      author: "Cuy Sheffield",
      handle: "cuysheffield",
      verification: "individual",
      createdAt: '2023-09-05T12:05:57Z',
      quote: "1/ We are excited to announce that Visa has expanded our stablecoin settlement capabilities to merchant acquirers launching pilots with @Worldpay_Global and @Nuvei utilizing the Solana blockchain\n\nhttps://www.businesswire.com/news/home/20230905549860/en/Visa-Expands-Stablecoin-Settlement-Capabilities-to-Merchant-Acquirers",
      sourceUrl: 'https://x.com/cuysheffield/status/1699031109080945049',
      engagement: { replies: 295, reposts: 1059, likes: 4820 },
      relatedSources: [
        { label: 'View the Shopify integration', url: 'https://apps.shopify.com/solana-pay' },
        { label: 'Read Visa’s U.S. bank settlement release', url: 'https://corporate.visa.com/en/sites/visa-perspectives/newsroom/visa-launches-stablecoin-settlement-in-the-united-states.html' },
      ],
    },
    category: 'catalyst',
    title: 'Shopify Pay & Visa USDC Settlement',
    shortLabel: 'Shopify · Visa USDC',
    headline: 'Payments giants pick Solana.',
    story:
      'Solana Pay launches as a native Shopify app on August 23, and on September 5 Visa expands its cross-border USDC settlement pilot to Solana. In December 2025 that pilot graduates to live U.S. bank settlement.',
    metric: 'Visa USDC Live on Solana',
    keyPlayers: ['Visa', 'Shopify', 'Circle'],
    sculptureKind: 'portal',
    accentColor: SKY,
    trailT: T(344),
    sideOffset: 18,
  },
  {
    id: 'silly-dragon',
    eraIndex: 3,
    date: 'Oct 31, 2023',
    exactDateIso: '2023-10-31',
    proof: {
      kind: 'document',
      author: 'Anatoly Yakovenko',
      handleOrDomain: 'Solana on YouTube',
      timestamp: 'Oct 31, 2023 · Breakpoint Amsterdam',
      quote: "I'm Anatoly, and I'm a silly dragon.",
      proofTag: 'Keynote footage',
      sourceUrl: 'https://www.youtube.com/watch?v=1X1Vk8XQ6OQ',
      sourceLabel: 'Watch the opening keynote',
    },
    category: 'lore',
    title: 'Toly’s “Silly Dragon” Suit',
    shortLabel: 'Toly the Silly Dragon',
    headline: '“I’m Anatoly, and I’m a silly dragon.”',
    story:
      'On Halloween at Breakpoint Amsterdam, Anatoly walks on stage in a green dragon suit and introduces himself as a silly dragon. The bit becomes instant community lore and inspires “The Toly,” a golden award for Solana builders.',
    metric: '“I’m a silly dragon”',
    keyPlayers: ['Anatoly Yakovenko', 'Breakpoint'],
    sculptureKind: 'dragon',
    accentColor: TEAL,
    trailT: T(354),
    sideOffset: -18,
  },
  {
    id: 'jito-saga',
    eraIndex: 3,
    date: 'Dec 7, 2023',
    exactDateIso: '2023-12-07',
    proof: {
      kind: 'tweet',
      author: "Jito",
      handle: "jito",
      verification: "organization",
      createdAt: '2023-12-07T16:08:44Z',
      quote: "WE ARE LIVE! 📢\n\nhttps://www.jito.network/airdrop/",
      sourceUrl: 'https://x.com/jito/status/1732794280618668363',
      engagement: { replies: 138, reposts: 209, likes: 1405 },
      relatedSources: [
        { label: 'Read the JTO distributor source', url: 'https://github.com/jito-foundation/distributor' },
      ],
    },
    category: 'catalyst',
    title: 'Jito Airdrop & the $5,000 Saga Phone',
    shortLabel: '$5K Saga Phone',
    headline: 'A phone worth more than a phone.',
    story:
      'Jito’s $JTO airdrop rewards early stakers just as the $599 Solana Saga sells out. Each phone came with 30M $BONK that was suddenly worth more than the hardware, so Sagas flip for up to $5,000 on eBay.',
    metric: '$599 Phone → $5,000 eBay',
    keyPlayers: ['Solana Mobile', 'Jito', 'BONK'],
    sculptureKind: 'phone',
    accentColor: GOLD,
    trailT: T(376),
    sideOffset: 18,
  },
  {
    id: 'pump-jupiter',
    eraIndex: 3,
    date: 'Jan 2024',
    exactDateIso: '2024-01-31',
    proof: {
      kind: 'announcement',
      author: 'Meow · Jupiter',
      handleOrDomain: 'discuss.jup.ag',
      timestamp: 'Jan 30, 2024 · Genesis post',
      quote: 'JUP is the governance token for the Jupiter ecosystem, which will be voting on a range of items crucial for the ecosystem',
      proofTag: 'Project announcement',
      sourceUrl: 'https://discuss.jup.ag/t/jup-the-genesis-post/478',
      sourceLabel: 'Read the JUP genesis post',
    },
    category: 'builder',
    title: 'Pump.fun, Jupiter ($JUP) & the DEX Flip',
    shortLabel: 'Pump.fun · Jupiter',
    headline: 'Anyone can launch; everyone can swap.',
    story:
      'Pump.fun launches on January 19 and makes creating a token a one-click affair. On January 31 Meow’s Jupiter airdrops $JUP to about a million wallets, and with Meteora’s pools Solana starts out-trading Ethereum in onchain DEX volume.',
    metric: '~1M Wallets · DEX Volume #1',
    keyPlayers: ['Pump.fun', 'Jupiter', 'Meteora', 'Anza', 'Pyth'],
    sculptureKind: 'pavilion',
    accentColor: TEAL,
    trailT: T(390),
    sideOffset: -19,
  },
  {
    id: 'wif-sphere',
    eraIndex: 3,
    date: 'Mar 2024',
    exactDateIso: '2024-03-10',
    proof: {
      kind: 'tweet',
      author: "Ansem 🐂🀄️",
      handle: "blknoiz06",
      verification: "individual",
      createdAt: '2024-03-10T04:18:41Z',
      quote: "iight bros, it's time, we're putting dogwifhat on the vegas sphere 🫨 https://wif-sphere.vercel.app",
      sourceUrl: 'https://x.com/blknoiz06/status/1766680047547494658',
      engagement: { replies: 675, reposts: 799, likes: 4542 },
      relatedSources: [
        { label: 'Open the original fundraiser', url: 'https://wif-sphere.vercel.app/' },
      ],
    },
    category: 'lore',
    title: '$WIF (“The Hat Stays On”) & the Vegas Sphere',
    shortLabel: '$WIF Hat',
    headline: 'The hat stays on.',
    story:
      'Dogwifhat runs from pennies to a $4.8B peak market cap. CT, led by KOLs like Ansem, crowdfunds about $690K in days to put the dog in its pink beanie on the Las Vegas Sphere.',
    metric: '$690K Crowdfunded · $4.8B Peak',
    keyPlayers: ['dogwifhat', 'Ansem'],
    sculptureKind: 'hat',
    accentColor: PINK,
    trailT: T(402),
    sideOffset: 18,
  },
  {
    id: 'paypal-firedancer',
    eraIndex: 3,
    date: 'May–Oct 2024',
    exactDateIso: '2024-05-29',
    proof: {
      kind: 'announcement',
      author: 'PayPal Newsroom',
      handleOrDomain: 'newsroom.paypal-corp.com',
      timestamp: 'May 29, 2024 · PYUSD on Solana',
      quote: 'PayPal USD Stablecoin Now Available on Solana Blockchain, Providing Faster, Cheaper Transactions for Consumers',
      proofTag: 'Official release',
      sourceUrl: 'https://newsroom.paypal-corp.com/2024-05-29-PayPal-USD-Stablecoin-Now-Available-on-Solana-Blockchain%2C-Providing-Faster%2C-Cheaper-Transactions-for-Consumers',
      sourceLabel: 'Read PayPal’s PYUSD release',
    },
    category: 'catalyst',
    title: 'PayPal PYUSD, Stripe & Firedancer 1M TPS',
    shortLabel: 'PYUSD · Firedancer',
    headline: 'Fintech arrives; the engine revs.',
    story:
      'PayPal brings PYUSD to Solana on May 29 and Stripe adds Solana USDC payouts. At Breakpoint Singapore in September, Jump Crypto’s Kevin Bowers demos the Firedancer client pushing past a million transactions a second.',
    metric: '1,000,000+ TPS Demo',
    keyPlayers: ['PayPal', 'Stripe', 'Jump Crypto', 'Firedancer'],
    sculptureKind: 'portal',
    accentColor: SKY,
    trailT: T(432),
    sideOffset: 18,
  },

  // ---- Era 4 · 2025 All-Time High & Wall Street Entry ----
  {
    id: 'ath-summit',
    eraIndex: 4,
    date: 'Jan 19, 2025',
    exactDateIso: '2025-01-19',
    proof: {
      kind: 'document',
      author: 'CoinGecko',
      handleOrDomain: 'assets.coingecko.com',
      timestamp: 'Jan 19, 2025 · Intraday high',
      quote: 'SOL leapt by 38.9% from $211 to a new all-time high of $293',
      proofTag: 'Market report',
      sourceUrl: 'https://assets.coingecko.com/reports/2025/CoinGecko-2025-Q1-Crypto-Industry-Report.pdf#page=26',
      sourceLabel: 'Read CoinGecko’s market report',
    },
    category: 'milestone',
    title: 'The $293.31 All-Time High',
    shortLabel: '$293.31 All-Time High',
    headline: 'The summit.',
    story:
      'Record retail demand during $TRUMP launch week drives SOL to an intraday all-time high of $293.31. The DEX rails take global-scale traffic in stride, with Seeker, Sanctum and Squads building the next layer alongside.',
    metric: '$293.31 All-Time High',
    keyPlayers: ['Seeker', 'Sanctum', 'Squads'],
    sculptureKind: 'monolith',
    accentColor: GOLD,
    trailT: T(462),
    sideOffset: 19,
  },
  {
    id: 'buidl-etfs',
    eraIndex: 4,
    date: 'Mar–Oct 2025',
    exactDateIso: '2025-03-25',
    proof: {
      kind: 'announcement',
      author: 'BlackRock / Securitize',
      handleOrDomain: 'prnewswire.com',
      timestamp: 'Mar 25, 2025 · BUIDL on Solana',
      quote: 'BlackRock and Securitize Debut New BUIDL Share Class on Solana Network',
      proofTag: 'Official release',
      sourceUrl: 'https://www.prnewswire.com/news-releases/blackrock-and-securitize-debut-new-buidl-share-class-on-solana-network-302410160.html',
      sourceLabel: 'Read the BUIDL release',
      relatedSources: [
        { label: 'Read the BSOL launch announcement', url: 'https://bitwiseinvestments.com/newsroom/bitwise-launches-bsol-first-spot-solana-etp-in-us' },
      ],
    },
    category: 'catalyst',
    title: 'BlackRock BUIDL & U.S. Spot Solana ETFs',
    shortLabel: 'BlackRock · Solana ETFs',
    headline: 'Wall Street walks in.',
    story:
      'BlackRock extends its BUIDL tokenized Treasury fund to Solana on March 25. On October 28 U.S. spot Solana ETFs with built-in staking, including Bitwise’s BSOL, open for trading: only the third crypto asset after Bitcoin and Ether.',
    metric: '3rd U.S. Spot Crypto ETF',
    keyPlayers: ['BlackRock', 'Bitwise', 'Securitize'],
    sculptureKind: 'pavilion',
    accentColor: GOLD,
    trailT: T(515),
    sideOffset: -19,
  },

  // ---- Era 5 · 2026 Solana 1.0 & Global Financial Rail ----
  {
    id: 'solana-1-0',
    eraIndex: 5,
    date: 'Oct–Nov 2026',
    exactDateIso: '2026-11-16',
    proof: {
      kind: 'tweet',
      author: "Anza",
      handle: "anza_xyz",
      verification: "organization",
      createdAt: '2026-11-16T10:37:49Z',
      quote: "Solana 1.0 is the protocol version, shared across clients. \n\nAgave keeps its own versioning as is.",
      sourceUrl: 'https://x.com/anza_xyz/status/2122277956794114313',
      engagement: { replies: 2, reposts: 9, likes: 52 },
      relatedSources: [
        { label: 'Read Solana’s Alpenglow specification', url: 'https://github.com/solana-foundation/solana-improvement-documents/blob/main/proposals/0326-alpenglow.md' },
        { label: 'Read DTCC’s tokenization release', url: 'https://www.dtcc.com/press-releases/2026/dtcc-tokenization-service-to-connect-with-solana' },
      ],
    },
    category: 'milestone',
    title: 'Solana 1.0, Alpenglow & 2,701 RWAs',
    shortLabel: 'Solana 1.0 · Alpenglow',
    headline: 'Mainnet-Beta graduates.',
    story:
      'A $1.02T DEX year, Visa bank settlement in USDC, 2,701 tokenized real-world assets worth $5.22B and DTCC tokenization plans turn Solana into a financial rail. Slots drop to 200ms on October 9, Alpenglow targets ~150ms finality on October 21, and at Breakpoint London on November 16 Solana 1.0 retires the Mainnet-Beta name with Agave and Firedancer both in production.',
    metric: '2,701 RWAs · ~150ms Target · v1.0',
    keyPlayers: ['Anza', 'Firedancer', 'Visa', 'DTCC'],
    sculptureKind: 'portal',
    accentColor: TEAL,
    trailT: T(604),
    sideOffset: -19,
  },
];
