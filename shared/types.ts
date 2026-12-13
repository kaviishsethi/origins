// The shared data contracts for Origins (docs/VISION.md). Pure types only: no runtime imports beyond
// the era/persona id unions, so this compiles under both server/tsconfig.json and web/tsconfig.json.
//
// Layering: eras.ts and personas.ts own their rule logic and id unions; this file owns the shapes the
// two lives (Solana's and a wallet's) travel through. eras.ts/personas.ts import these types back, so the
// `import type` edges here are type-only and safe to cycle.

import type { EraId } from './eras.ts';
import type { PersonaId } from './personas.ts';

// --- The world (Solana's life) ---

/** One day of SOL market history, aligned to a UTC calendar date. */
export interface DailyPoint {
  /** UTC date, 'YYYY-MM-DD'. */
  date: string;
  /** Epoch milliseconds of the day's sample. */
  ts: number;
  /** Closing price in USD. */
  price: number;
  /** Market cap in USD. */
  marketCap: number;
  /** 24h trading volume in USD. */
  volume: number;
  /** Solana DeFi TVL in USD on this UTC date (DeFiLlama, available from 2021-03-17). */
  tvlUsd?: number;
  /** Total Solana onchain DEX volume in USD on this UTC date (DeFiLlama, from 2022-09-14 once it covers Raydium and Orca). */
  dexVolumeUsd?: number;
  /** Total Solana circulating stablecoin supply in USD on this UTC date (DeFiLlama stablecoins). */
  stablecoinUsd?: number;
}

/**
 * The tunable era thresholds. Mirrors `ERA_THRESHOLDS` in eras.ts, but every field is a plain `number`
 * (not a literal) so the Show-the-rules UI can edit them live and re-run detection in the browser.
 */
export interface EraThresholds {
  birthDays: number;
  cambrianReturn90d: number;
  /** Percentile of 30-day volatility that counts as a full storm (weather, not an era). */
  devonianVolPercentile: number;
  volWindowDays: number;
  /** @deprecated Rank is never checked by any chapter rule; kept so older callers still type-check. */
  giantsMaxRank: number;
  /** @deprecated No longer read by the chapter rules. */
  giantsNearHigh: number;
  asteroidDrawdown: number;
  asteroidWindowDays: number;
  /** @deprecated No longer read by the chapter rules. */
  asteroidStabilizeDays: number;
  mammalsMultipleFromLow: number;
  iceAgeBelowHigh: number;
  iceAgeMinDays: number;
  /** @deprecated No longer read by the chapter rules. */
  summitCrestDays: number;
  minEraDays: number;
  /** A cycle peak is an all-time high no later day beats within this many days. */
  cyclePeakConfirmDays: number;
  /** Rebounds above the half-high line this short do not break a decline streak. */
  reboundToleranceDays: number;
}

/** Where a chapter sits in a market cycle: rise → crest → decline. */
export type ChapterPhase = 'hadean' | 'birth' | 'rise' | 'crest' | 'decline';

/** A pinned moment inside a chapter (first price, all-time low, an asteroid impact, a summit, today). */
export interface KeyMoment {
  kind: 'first-price' | 'atl' | 'impact' | 'summit' | 'today';
  date: string;
  ts: number;
  price: number;
  label: string;
  detail: string;
  /** The chapter the moment falls in. */
  eraId: EraId;
  /** For an impact: the 60-day high the crash fell from. */
  startDate?: string;
  /** For an impact: the drawdown as a positive percent (73.8 for −73.8%). */
  dropPct?: number;
}

/** One day of data-driven weather: storms from 30-day volatility, plant density from 24h volume. */
export interface WeatherSignal {
  date: string;
  /** Annualized 30-day realized volatility (1.63 = 163%). */
  vol30d: number;
  /** Storm intensity 0..1: 0 at the median volatility, 1 at the storm percentile and above. */
  storm: number;
  /** Plant density 0..1: 24h volume on a log scale between its 5th and 95th percentile. */
  volumeNorm: number;
}

/** One detected era: a contiguous stretch of days a rule classified into a named Earth era. */
export interface DetectedEra {
  id: EraId;
  /** e.g. 'Cambrian', 'Ice age'. */
  earthEra: string;
  /** e.g. 'Explosive growth'. */
  regime: string;
  /** The human-readable rule text (from ERA_RULES). */
  rule: string;
  startDate: string;
  endDate: string;
  startTs: number;
  endTs: number;
  /** Index of the first day in `daily` (inclusive). -1 for the pre-market Hadean era. */
  startIndex: number;
  /** Index of the last day in `daily` (inclusive). -1 for the pre-market Hadean era. */
  endIndex: number;
  /** Why this era fired. Generated from the same wording table as `rule`, so the two never disagree. */
  triggerReason: string;
  /** The value that triggered it, when there is a single representative number. */
  triggerValue?: number;
  fieldNotes: EraFieldNotes;
  phase: ChapterPhase;
  /** Market cycle number (1-based); 0 for the Hadean and First life. */
  cycle: number;
  keyMoments: KeyMoment[];
  /** Spot volume, market cap and ecosystem usage over the chapter (absent only on records built before it). */
  usage?: EraUsageMetrics;
}

/**
 * How much Solana was used in a chapter, from CoinGecko's daily SOL volume and market cap plus the tracked
 * ecosystem tokens. The pre-market Hadean has zeros and nulls.
 */
export interface EraUsageMetrics {
  /** Mean daily spot trading volume, USD. */
  avgDailyVolumeUsd: number;
  peakDailyVolumeUsd: number;
  /** 'YYYY-MM-DD' of the peak volume day ('' before the first market). */
  peakVolumeDate: string;
  /** % change in mean daily volume vs the previous trading chapter; null for the first one. */
  volumeChangeVsPrevPct: number | null;
  startMarketCapUsd: number;
  endMarketCapUsd: number;
  peakMarketCapUsd: number;
  /** endMarketCapUsd − startMarketCapUsd. */
  marketCapDeltaUsd: number;
  /** Mean of daily volume / market cap × 100. */
  avgTurnoverPct: number;
  /** Tracked ecosystem tokens first priced during this chapter. */
  tokensBorn: number;
  /** How many of those still trade today (not fossils). */
  tokensAliveToday: number;
  /** Solana DeFi TVL over the chapter's days that DeFiLlama covers (absent before 2021-03-17). */
  avgDefiTvlUsd?: number;
  peakDefiTvlUsd?: number;
  peakDefiTvlDate?: string;
  startDefiTvlUsd?: number;
  endDefiTvlUsd?: number;
  /** Total Solana onchain DEX volume over the chapter's covered days (absent before 2022-09-14). */
  avgDailyDexVolumeUsd?: number;
  peakDailyDexVolumeUsd?: number;
  peakDailyDexVolumeDate?: string;
  /** One editorial sentence drawn only from the numbers above and the chapter's price story. */
  conclusion: string;
}

/** The stats card for one era (docs/VISION.md §3): return, drawdown, days, best/worst week, survival. */
export interface EraFieldNotes {
  days: number;
  startPrice: number;
  endPrice: number;
  /** Percent return from start to end. */
  returnPct: number;
  /** Maximum drawdown within the era, as a positive percent (e.g. 73.7 for -73.7%). */
  maxDrawdownPct: number;
  peakPrice: number;
  peakDate: string;
  troughPrice: number;
  troughDate: string;
  /** Best 7-day return, as a percent. */
  bestWeekPct: number;
  bestWeekDate: string;
  /** Worst 7-day return, as a percent (negative). */
  worstWeekPct: number;
  worstWeekDate: string;
  avgDailyVolumeUsd: number;
  /** Mean 30-day realized volatility across the era (annualized). */
  volatility30dAvg: number;
  /** Share of ecosystem tokens born in this era that are still alive today (0..1), when known. */
  aliveTokensShare?: number;
  /** The one number that tells this chapter's story (peak price, crash depth, surge…). */
  heroStat: { value: string; label: string };
}

/** 'bluechip' is reserved for verified top-100 market-cap coins; 'other' is the unranked long tail. */
export type TokenCategory = 'meme' | 'defi' | 'infra' | 'bluechip' | 'other';
export type CreatureKind = 'jellyfish' | 'trilobite' | 'shrew' | 'grazer';

/** A Solana ecosystem token, drawn as an animal (docs/CHARACTER.md §5). */
export interface EcosystemCreature {
  id: string;
  symbol: string;
  name: string;
  priceUsd: number;
  marketCapUsd: number;
  volume24hUsd: number;
  priceChange24hPct: number;
  athUsd: number;
  /** Percent below all-time high (negative). */
  athChangePct: number;
  athDate: string;
  category: TokenCategory;
  creatureKind: CreatureKind;
  isFossil: boolean;
  /** First priced day (CoinGecko market chart), or pool creation day for an onchain fossil. */
  bornDate?: string;
  /** The chapter the token was born in; its species follows from this. */
  bornEraId?: EraId;
  /** Onchain liquidity in USD, when known (fossils from pools). */
  liquidityUsd?: number;
}

/**
 * One checkpoint of the survival study. Every checkpoint measures the SAME launch cohort, so the
 * curve is one group of pools followed over time, not different pools at different ages.
 */
export interface SurvivalCohort {
  label: string;
  /** e.g. 'Day 1', 'Day 7', 'Day 30', 'Today'. */
  ageLabel: string;
  /** Days after launch this checkpoint measures; null for the live "today" check. */
  day: number | null;
  hoursMin: number;
  hoursMax: number;
  sampledPools: number;
  alivePools: number;
  fossilPools: number;
  survivalRatePct: number;
  /** 95% margin of error on survivalRatePct, in percentage points. */
  marginOfErrorPct: number;
  /** Today's liquidity of the pools alive at this checkpoint (the API has no historical reserves). */
  medianLiquidityUsd: number;
  /** Median traded USD on this checkpoint's day (24h volume for the today check). */
  medianVolume24hUsd: number;
}

/** The survival study: one launch cohort of Solana pools, followed from day 1 to today. */
export interface SurvivalStudy {
  generatedAt: string;
  liquidityThresholdUsd: number;
  /** A pool counts as trading on a day only with at least this much volume. */
  activeVolumeThresholdUsd: number;
  /** Pools in the cohort (every checkpoint uses the same pools). */
  sampleSize: number;
  /** 95% margin of error of the day-30 rate, in percentage points. */
  marginOfErrorPct: number;
  /** Launch window of the cohort, 'YYYY-MM-DD'. */
  cohortLaunchedFrom: string;
  cohortLaunchedTo: string;
  /** One sentence on how alive/dead is measured. */
  method: string;
  cohorts: SurvivalCohort[];
  headlineFinding: string;
  /** Estimated launches per day, extrapolated from the latest /new_pools page (an estimate, not a count). */
  newPoolsLast24h: number;
  /** e.g. '~41,000 pools/day (est. from latest launches)'. */
  newPoolsRateLabel: string;
}

/** The whole computed world: Solana's life, one object the server caches and the browser renders. */
export interface WorldData {
  generatedAt: string;
  source: 'CoinGecko';
  /** Solana Genesis (2020-03-16). */
  genesisDate: string;
  /** First day with a market price. */
  firstMarketDate: string;
  latestDate: string;
  livePrice: { usd: number; change24hPct: number };
  daily: DailyPoint[];
  eras: DetectedEra[];
  creatures: EcosystemCreature[];
  fossils: EcosystemCreature[];
  survivalStudy: SurvivalStudy;
  /** Every pinned moment across the chapters, in date order. */
  keyMoments: KeyMoment[];
  /** One weather signal per `daily` point. */
  weather: WeatherSignal[];
  /**
   * The one all-time high used everywhere. `basis` says whether it is CoinGecko's intraday high or the
   * highest daily close; `dailyClose` is the series' own peak when the two differ.
   */
  ath: { price: number; date: string; basis: 'intraday' | 'daily-close'; dailyClose?: { price: number; date: string } };
  atl: { price: number; date: string; basis: 'intraday' | 'daily-close'; dailyClose?: { price: number; date: string } };
  /** The five Solana-ecosystem tokens (≥$50M cap, no stables or wrappers) with the best 1-year return. Absent on older caches. */
  topTokens1y?: TopToken1y[];
  /** Public companies holding SOL on their balance sheet (CoinGecko Pro /companies/public_treasury/solana). */
  publicTreasuries?: SolanaPublicTreasuries;
}

/** One public company holding SOL (CoinGecko /companies/public_treasury/solana). */
export interface SolanaTreasuryHolder {
  name: string;
  symbol: string;
  holdingsSol: number;
  valueUsd: number;
}

/** Aggregate public-company SOL treasuries (CoinGecko /companies/public_treasury/solana). */
export interface SolanaPublicTreasuries {
  totalHoldingsSol: number;
  totalValueUsd: number;
  marketCapDominancePct: number;
  companiesCount: number;
  topHolders: SolanaTreasuryHolder[];
}

/** A Solana-ecosystem token ranked by its 1-year price change (CoinGecko /coins/markets). */
export interface TopToken1y {
  id: string;
  symbol: string;
  name: string;
  image?: string;
  priceUsd: number;
  marketCapUsd: number;
  change1yPct: number;
}

// --- The wallet's life ---

/** A token the wallet still holds today (stop 10). */
export interface WalletHolding {
  symbol: string;
  name: string;
  address: string;
  balanceUsd: number;
  priceUsd: number;
  isFossil: boolean;
  /** Money, not a creature: counted in the total value, never drawn as an animal. */
  isStablecoin: boolean;
}

/** A single buy or sell, used for the timeline and hold-time math (stop 08). */
export interface WalletTradeSummary {
  address: string;
  symbol: string;
  name: string;
  date: string;
  side: 'buy' | 'sell';
  priceUsd: number;
  valueUsd: number;
}

/** One slice of a wallet's habitat: trades grouped by token category (stop 04). */
export interface WalletHabitatSlice {
  category: TokenCategory;
  /** e.g. 'Meme Plains', 'DeFi Reef', 'Blue-Chip Savanna' (top-100 only), 'Long Tail'. */
  habitatName: string;
  tradeCount: number;
  /** Share of the wallet's trades, 0..100. */
  sharePct: number;
}

/** A token the wallet held that is now a fossil (stop 07). */
export interface WalletFossil {
  symbol: string;
  name: string;
  address: string;
  boughtDate: string;
  diedDate?: string;
  athChangePct?: number;
}

/** One persona's 0..1 score. */
export interface PersonaScore {
  id: PersonaId;
  name: string;
  score: number;
}

/** A short human-readable tag shown next to the reveal, e.g. '23 fossils'. */
export interface TraitChip {
  id: PersonaId;
  name: string;
  label: string;
}

/** The persona reveal (stop 09): the strongest species plus two trait chips. */
export interface WalletPersonaResult {
  primary: PersonaScore;
  traits: TraitChip[];
  /** All eight scores, descending, for show-the-rules and debugging. */
  scores: PersonaScore[];
}

/** A progress update while a wallet's life is being computed (stop 00, the incubating scene). */
export interface WalletProgressEvent {
  stage: 'hatching' | 'trades' | 'pnl' | 'balances' | 'scoring' | 'done';
  message: string;
  /** 0..100. */
  percent: number;
}

/** A wallet's whole life, carrying everything stops 01–11 need. */
export interface WalletLife {
  address: string;
  generatedAt: string;
  /** The wallet's first transaction (its hatch date), 'YYYY-MM-DD'. */
  hatchDate: string;
  hatchEraId: EraId;
  hatchEraName: string;
  daysAlive: number;
  /** The wallet's first token (stop 02). */
  firstCreature: {
    symbol: string;
    name: string;
    date: string;
    priceUsd: number;
    category: TokenCategory;
  } | null;
  /** The Solana eras the wallet lived through (stop 03). */
  erasSurvived: {
    eraId: EraId;
    earthEra: string;
    startDate: string;
    endDate: string;
    active: boolean;
  }[];
  /** Asteroid impacts the wallet was alive for: hatched before the crash began and active or holding after. */
  extinctionsSurvived: number;
  habitats: WalletHabitatSlice[];
  primaryHabitatName: string;
  /** The wallet's best trade (stop 05). */
  bestTrade: {
    symbol: string;
    name: string;
    address: string;
    pnlUsd: number;
    /** Matched-price return: (avg sell − avg buy) / avg buy. */
    roiPct: number;
    /** 'usd' when most sold tokens arrived by transfer: show pnlUsd, not a % that has no cost basis. */
    roiMode: 'pct' | 'usd';
    date?: string;
    avgBuyUsd?: number;
    avgSellUsd?: number;
  } | null;
  /** The wallet's worst trade (stop 06). */
  worstTrade: {
    symbol: string;
    name: string;
    address: string;
    pnlUsd: number;
    roiPct: number;
    date?: string;
    isDead: boolean;
    /** A scratch (under $5 or under 5%): not worth an asteroid. */
    isMinor: boolean;
  } | null;
  /** The tokens the wallet held that died (stop 07). */
  graveyard: {
    totalBuried: number;
    diedWithinWeek: number;
    fossils: WalletFossil[];
  };
  /** Hold-time stats (stop 08). */
  holdStats: {
    medianHoldDays: number;
    heldOverMonthPct: number;
    totalTrades: number;
    busiestMonthTrades: number;
    diamondLabel: string;
  };
  persona: WalletPersonaResult;
  /** What the wallet holds today (stop 10). */
  aliveToday: {
    totalValueUsd: number;
    holdingsCount: number;
    holdings: WalletHolding[];
  };
  dataCoverage: {
    tradesCount: number;
    transfersCount: number;
    windowsScanned: number;
    oldestActivityDate: string;
    /** Only the oldest indexed activity is known, not the first successful transaction. */
    hatchEstimated?: boolean;
    /** Helius contributed wallet data in addition to CoinGecko. */
    helius?: boolean;
    /** The provider reported more holdings or trade positions than we could retrieve. */
    holdingsPartial?: boolean;
    pnlPartial?: boolean;
  };
  /** How the wallet's picks survived, against Solana's own launch survival rate. */
  survivalBenchmark?: WalletSurvivalBenchmark;
  /** The rolling last 365 days, for Wallet Wrapped. Absent on lives cached before it existed. */
  yearInReview?: WalletYearInReview;
  /** Who funded the wallet with its first SOL, when Helius names the funder. */
  fundedBy?: WalletFundingSource | null;
}

/** One calendar month of a wallet's rolling year. */
export interface WalletYearMonth {
  /** 'YYYY-MM', e.g. '2026-02' */
  month: string;
  /** Short month label, e.g. 'Feb' */
  label: string;
  trades: number;
  transfers: number;
  volumeUsd: number;
}

/** A token the wallet traded in its rolling year. */
export interface WalletYearTopToken {
  symbol: string;
  name: string;
  address: string;
  trades: number;
  volumeUsd: number;
  isFossil: boolean;
}

/** A wallet's rolling last 365 days (Wallet Wrapped). */
export interface WalletYearInReview {
  /** Rolling 365-day start 'YYYY-MM-DD' */
  windowFrom: string;
  /** Rolling 365-day end 'YYYY-MM-DD' */
  windowTo: string;
  tradesCount: number;
  transfersCount: number;
  volumeUsd: number;
  activeDays: number;
  activeMonths: number;
  /** Exactly 12 consecutive months ending in windowTo's month, oldest first */
  monthlyActivity: WalletYearMonth[];
  busiestMonth: WalletYearMonth | null;
  biggestDay: { date: string; trades: number; volumeUsd: number } | null;
  /** Up to 5 most-traded non-SOL, non-stable tokens in the last 12 months (by trades desc, then volumeUsd desc) */
  topTokens: WalletYearTopToken[];
  uniqueTokensTraded: number;
  deadTokensTried: number;
  habitats: WalletHabitatSlice[];
  primaryHabitatName: string;
  /** The earliest non-dust swap in the window (routed legs grouped by tx_hash). */
  introSwap?: WalletIntroSwap | null;
  /** The DEX the wallet swapped on most, by grouped swap count. */
  homeDex?: WalletHomeDex | null;
  /** Non-dust trades + transfers per UTC hour, index 0..23. */
  hourlyBuckets?: number[];
  /** Non-dust trades + transfers per UTC weekday, index 0 = Sunday .. 6 = Saturday. */
  weekdayBuckets?: number[];
  /** Inbound dust transfers (spam pings) excluded from every count. */
  spamPingsBlocked?: number;
  /** Distinct senders of those dust transfers, when the sender is known. */
  spamSendersCount?: number;
  /** SOL's daily close on the wallet's hatch date. */
  hatchSolCloseUsd?: number;
  /** Best all-time trade on matched quantity only: tokens that arrived by transfer never inflate it. */
  matchedBestTrade?: WalletMatchedBestTrade | null;
  /** Native SOL held at the end of each week of the window, oldest first (Helius balance-at). Staked and wrapped SOL are not counted. */
  solStack?: WalletSolStackPoint[];
  /**
   * True when a swap feed was interrupted or reached its page limit. Swap counts are
   * lower bounds, and the month, day, hour, token and venue shapes are not the whole year's.
   */
  truncated?: boolean;
  /** True when a window's transfers overflowed: transfer, spam and gateway totals are lower bounds. */
  transfersTruncated?: boolean;
  /** The gateways (exchanges, bridges, payments, custodians) the wallet moved the most value with (Helius identity over the year's non-dust transfers), largest first, at most 4. */
  counterparties?: WalletCounterparty[];
}

export interface WalletSolStackPoint {
  /** 'YYYY-MM-DD': the balance at 23:59:59 UTC that day */
  date: string;
  sol: number;
}

export interface WalletCounterparty {
  /** Brand, e.g. 'Coinbase' (hot wallets and deposit addresses of one entity are merged) */
  name: string;
  /** Helius category, e.g. 'Centralized Exchange' */
  category: string;
  /** USD moved in and out with it in the window (inUsd + outUsd) */
  volumeUsd: number;
  /** USD it sent the wallet */
  inUsd: number;
  /** USD the wallet sent it */
  outUsd: number;
  transfers: number;
}

/** Who sent the wallet its first SOL (Helius funded-by). Only kept when the funder is a named entity. */
export interface WalletFundingSource {
  name: string;
  category: string | null;
  amountSol: number;
  date: string;
}

/** The wallet's first swap of the rolling year. */
export interface WalletIntroSwap {
  symbol: string;
  name: string;
  address: string;
  date: string;
  timestampIso: string;
  valueUsd: number;
  dex?: string;
}

/** The wallet's most-used DEX in the rolling year. */
export interface WalletHomeDex {
  dex: string;
  swaps: number;
  /** Share of swaps with a known DEX, 0..100. */
  sharePct: number;
}

/** Profit on the quantity both bought and sold: min(bought, sold) × (avg sell − avg buy). */
export interface WalletMatchedBestTrade {
  symbol: string;
  name: string;
  matchedPnlUsd: number;
  roiPct: number;
  avgBuyUsd: number;
  avgSellUsd: number;
  /** The ledger is all-time: the year the wallet hatched, 'YYYY'. */
  sinceYear: string;
  /** A SOL staking wrapper (mSOL, jitoSOL, bSOL, INF): a long SOL hold, not a token trade. */
  isStakingHold?: boolean;
}

/** The wallet's token survival rate set against Solana's day-30 launch survival. */
export interface WalletSurvivalBenchmark {
  /** Non-stable, non-SOL tokens the wallet bought whose alive/dead state could be measured. */
  tokensBoughtCount: number;
  /** Of those, the ones alive today by the fossil rule. */
  tokensStillAliveCount: number;
  walletSurvivalPct: number;
  /** Pooled day-30 survival of the benchmark cohort (alive at day 30 / pools sampled). */
  solanaDay30AvgPct: number;
  /** walletSurvivalPct − solanaDay30AvgPct, in percentage points. */
  deltaPts: number;
  /** 'launchpads': the Extinction Lab's five-DEX cohort; 'survival-study': the world's single cohort. */
  benchmarkSource: 'launchpads' | 'survival-study';
  summary: string;
}

// --- The Extinction Lab (survival by launchpad / DEX) ---

/** The five Solana launchpads and DEXes the Extinction Lab follows (CoinGecko onchain `dexes` slugs). */
export type DexId = 'pump-fun' | 'pumpswap' | 'raydium' | 'meteora' | 'orca';

/** One real pool from a DEX's launch cohort, as shown in its alive or fossil examples. */
export interface DexPoolSample {
  address: string;
  /** Pool name as CoinGecko reports it, e.g. 'BONK / SOL'. */
  name: string;
  baseSymbol: string;
  /** Pool creation time, ISO 8601. */
  createdAt: string;
  liquidityUsd: number;
  volume24hUsd: number;
  priceUsd: number;
  /** Days since launch with at least the active-volume threshold traded. */
  activeDays: number;
  /** Alive today: liquidity and 24 h volume both at or above the lab's thresholds. */
  aliveToday: boolean;
}

/** One DEX's habitat: the same launch cohort measured at Day 1, Day 7, Day 30 and Today. */
export interface DexSurvivalReport {
  dexId: DexId;
  /** Display name, e.g. 'Pump.fun'. */
  name: string;
  /** Natural-history habitat, e.g. 'Hatchery'. */
  habitatLabel: string;
  /** What the venue is, e.g. 'Bonding curves'. */
  habitatTag: string;
  /** Pools in this DEX's cohort (every checkpoint uses the same pools). */
  sampleSize: number;
  /** Day 1, Day 7, Day 30 and Today, in that order. */
  checkpoints: SurvivalCohort[];
  day7RatePct: number;
  day30RatePct: number;
  todayRatePct: number;
  /** 95% margin of error of the day-30 rate, in percentage points. */
  day30MarginPct: number;
  /** Today's median liquidity across the whole cohort. */
  medianLiquidityUsd: number;
  /** Today's median 24 h volume across the whole cohort. */
  medianVolume24hUsd: number;
  /**
   * Pools in the sample whose base token is an established asset or xStock (SOL, USDC, TSLAx…): secondary
   * liquidity for an existing token, not a new launch. Absent on labs built before it was counted.
   */
  establishedAssetPools?: number;
  /** Up to 5 pools alive today, highest 24 h volume first. */
  aliveExamples: DexPoolSample[];
  /** Up to 5 pools dead today, newest launch first. */
  fossilExamples: DexPoolSample[];
  /** Live 24 h activity across the DEX's top pools (absent when CoinGecko could not be reached). */
  usage24h?: DexUsage24h;
}

/**
 * 24 h activity summed across a DEX's top pools (CoinGecko `/dexes/{dex}/pools`, page 1). Every count is
 * pool-level: a wallet trading in two pools counts in both, so `uniqueTraders24h` is pool-level trader
 * activity, not distinct wallets.
 */
export interface DexUsage24h {
  sampledTopPools: number;
  /** Sum of each pool's 24 h unique traders (pool-level trader activity). */
  uniqueTraders24h: number;
  /** buys24h + sells24h. */
  swaps24h: number;
  buys24h: number;
  sells24h: number;
  /** buys / swaps × 100. */
  buySharePct: number;
  volume24hUsd: number;
  tvlUsd: number;
  /** Capital efficiency: volume24hUsd / tvlUsd, two decimals (0 when TVL is 0). 20 = turns over its TVL 20×/day. */
  volumeToTvlRatio?: number;
  /** Protocol-wide totals across ALL pools on Solana (from DeFiLlama), never truncated to top 20. */
  protocolVolume24hUsd?: number;
  protocolVolume7dUsd?: number;
  protocolVolume30dUsd?: number;
  protocolFees24hUsd?: number;
  protocolFees7dUsd?: number;
  protocolFees30dUsd?: number;
  /** Protocol 24h fees / protocol 24h volume as a percentage (e.g. 1.25% on Pump.fun vs 0.08% on Orca). */
  effectiveFeeRatePct?: number;
  /** The DEX's 5 largest pools by 24 h volume, from the same CoinGecko top-20 page as the counts above. */
  topPools?: DexTopPool[];
}

/** One of a DEX's largest pools right now (CoinGecko `/dexes/{dex}/pools`). */
export interface DexTopPool {
  address: string;
  /** Pool name as CoinGecko reports it, e.g. 'SOL / USDC'. */
  name: string;
  baseSymbol: string;
  liquidityUsd: number;
  volume24hUsd: number;
  priceUsd: number;
}

/** One complete UTC day of protocol-wide volume and fees per venue (DeFiLlama), every venue present. */
export interface DexDailyVenuePoint {
  /** 'YYYY-MM-DD' UTC; DeFiLlama keys each day by the day itself. */
  date: string;
  volumeByDex: Record<DexId, number | null>;
  feesByDex: Record<DexId, number | null>;
}

/** One weekly snapshot of every DEX's survival rates, keyed by the week's Monday (UTC). */
export interface ExtinctionHistoryPoint {
  /** Monday of the snapshot's UTC week, 'YYYY-MM-DD'. */
  weekOf: string;
  /** When this week's latest snapshot was taken, ISO 8601. */
  capturedAt: string;
  ratesByDex: Partial<Record<DexId, { day7Pct: number; day30Pct: number; todayPct: number; sampleSize: number }>>;
}

/** The Extinction Lab: per-DEX launch-cohort survival, plus its weekly history. */
export interface ExtinctionLabData {
  generatedAt: string;
  /** Launch window of every DEX's cohort, 'YYYY-MM-DD'. */
  cohortLaunchedFrom: string;
  cohortLaunchedTo: string;
  liquidityThresholdUsd: number;
  activeVolumeThresholdUsd: number;
  /** How pools are sampled and how alive/dead is measured. */
  method: string;
  headlineFinding: string;
  /** Ranked by Day 30 survival (ties broken by Today). */
  highestSurvivalDex: DexId;
  lowestSurvivalDex: DexId;
  dexes: DexSurvivalReport[];
  /** Oldest first, at most 52 weeks. */
  weeklyHistory: ExtinctionHistoryPoint[];
  totalSampledPools: number;
  /** Alive-today rates of three launch waves (14d, the core 30d cohort, 60d) across the same DEXes. */
  cohortWaves?: CohortDecayWave[];
  /** Pump.fun vs PumpSwap: survival and live 24 h usage side by side (absent unless both are measured). */
  graduationBridge?: GraduationBridge;
  /** Up to 365 complete UTC days of protocol-wide volume and fees per venue, oldest first (DeFiLlama). */
  dailyVenueSeries?: DexDailyVenuePoint[];
  /**
   * The DEX economics finding (30 d protocol fees and volume across the five venues), absent without
   * DeFiLlama data. The world, board and brief all quote this one string.
   */
  economicsHeadline?: string;
}

/** One DEX inside a launch wave, measured only on the alive-today rule. */
export interface CohortWaveDexPoint {
  dexId: string;
  dexName: string;
  sampleSize: number;
  aliveToday: number;
  aliveTodayPct: number;
  /** 95% margin of error of aliveTodayPct, in percentage points. */
  marginPct: number;
  medianVolume24hUsd: number;
}

/** A launch wave of one age band, e.g. pools launched 14–21 days ago. */
export interface CohortDecayWave {
  id: 'recent-14d' | 'core-30d' | 'veteran-60d';
  /** e.g. '14–21 days old'. */
  label: string;
  /** e.g. '14d'. */
  ageDaysLabel: string;
  /** 'YYYY-MM-DD'. */
  launchedFrom: string;
  launchedTo: string;
  /** Only DEXes with at least one sampled pool. */
  dexes: CohortWaveDexPoint[];
}

/** Bonding-curve launches (Pump.fun) next to graduated launches (PumpSwap). Separate cohorts, not the same tokens. */
export interface GraduationBridge {
  fromDexId: 'pump-fun';
  toDexId: 'pumpswap';
  fromDay30Pct: number;
  toDay30Pct: number;
  fromAliveTodayPct: number;
  toAliveTodayPct: number;
  /**
   * PumpSwap 24 h volume / Pump.fun 24 h volume: protocol-wide (DeFiLlama) when both sides have it, else
   * top-pool; null when either is unmeasured or zero.
   */
  volumeMultiple: number | null;
  /** PumpSwap 24 h swaps / Pump.fun 24 h swaps. */
  swapsMultiple: number | null;
  /** PumpSwap 24 h pool-level traders / Pump.fun 24 h pool-level traders. */
  tradersMultiple: number | null;
  /** PumpSwap protocol 24 h fees / Pump.fun protocol 24 h fees (DeFiLlama). */
  feesMultiple?: number | null;
  /** Pump.fun + PumpSwap protocol fees (DeFiLlama); null unless both sides are measured. */
  combinedFees24hUsd?: number | null;
  combinedFees30dUsd?: number | null;
  /** One factual sentence assembled only from the numbers above. */
  summary: string;
}

// --- The Weekly Field Dispatch ---

/** One tracked CoinGecko category, as a habitat in the dispatch. */
export interface SectorPulse {
  /** CoinGecko category id, e.g. 'solana-meme-coins'. */
  id: string;
  name: string;
  habitatName: string;
  marketCapUsd: number;
  change24hPct: number;
  volume24hUsd: number;
  /** This sector's share of the tracked sectors' combined market cap. */
  shareOfTrackedPct: number;
  /** Set when the 24 h change is too large to be an organic move (usually CoinGecko re-classifying constituents). */
  outlierNote?: string;
}

/** The deterministic weekly note: every sentence is assembled from computed CoinGecko facts. */
export interface FieldDispatchData {
  generatedAt: string;
  /** e.g. 'Week of 2026-11-30'. */
  weekLabel: string;
  currentEraId: EraId;
  currentEraName: string;
  solPriceUsd: number;
  solChange24hPct: number;
  headline: string;
  summaryParagraph: string;
  bullets: string[];
  sectorPulse: SectorPulse[];
  /** Four posts, each at most 280 characters, the last carrying CoinGecko attribution. */
  xThread: string[];
}

// --- First Cities: RWAs vs. TradFi ---

/** One asset class: its tokenized market cap on CoinGecko against a cited TradFi benchmark. */
export interface TradFiScaleItem {
  id: 'gold' | 'equities' | 'stablecoins' | 'treasuries' | 'private-credit';
  /** e.g. 'Tokenized gold'. */
  label: string;
  coingeckoCategoryId: string;
  tokenizedUsd: number;
  /** e.g. 'Global above-ground gold'. */
  tradfiLabel: string;
  tradfiUsd: number;
  /** tokenizedUsd / tradfiUsd × 100, three significant figures. */
  sharePct: number;
  /** tradfiUsd / tokenizedUsd: how many times the tokenized market could still grow. */
  headroomMultiple: number;
  /** e.g. 'World Gold Council, above-ground stocks'. */
  sourceCitation: string;
  /** CoinGecko category 24 h volume. */
  volume24hUsd?: number;
  /** volume24hUsd / tokenizedUsd × 100, two decimals: how fast the tokenized float turns over in a day. */
  dailyTurnoverPct?: number;
}

/** Regulatory slices of the stablecoin market, from CoinGecko categories. Shares are of all stablecoins. */
export interface StablecoinComplianceSummary {
  totalStablecoinsUsd: number;
  geniusActUsd: number;
  geniusActSharePct: number;
  micaUsd: number;
  micaSharePct: number;
  yieldBearingUsd: number;
  yieldBearingSharePct: number;
}

/** A leading tokenized product by market cap (all chains). */
export interface RwaProductLeader {
  id: string;
  symbol: string;
  name: string;
  bucket: 'treasuries' | 'stocks';
  priceUsd: number;
  marketCapUsd: number;
  volume24hUsd: number;
  change24hPct: number | null;
}

/** A DeFiLlama RWA protocol with TVL on Solana. */
export interface SolanaRwaProtocol {
  name: string;
  slug: string;
  solanaTvlUsd: number;
  totalTvlUsd: number;
  /** solanaTvlUsd / totalTvlUsd × 100, one decimal. */
  solanaSharePct: number;
  url?: string;
}

/** A tokenized stock's Solana price against CoinGecko's cross-venue tokenized reference price. */
export interface SpotReferenceSpread {
  symbol: string;
  referenceName: string;
  referencePriceUsd: number;
  onchainPriceUsd: number;
  /** (onchain / reference − 1) × 100, two decimals; positive is a premium. */
  spreadPct: number;
}

/** One hourly price sample of a tokenized stock, tagged with whether the NYSE was open. */
export interface OffHoursPoint {
  ts: number;
  price: number;
  nyseOpen: boolean;

}

/** A completed UTC-hour candle from the selected pool, stamped at the start of the hour. */
export interface OffHoursVolumeCandle {
  ts: number;
  volumeUsd: number;
  /** NYSE session at the midpoint of the hour. */
  nyseOpen: boolean;
  /** CoinGecko aggregate price sampled at the candle timestamp, when available. */
  price?: number;
}

/** While Wall Street sleeps: how much of a tokenized stock's 7-day movement came with the NYSE closed. */
export interface OffHoursAsset {
  coinId: string;
  /** e.g. 'NVDAx'. */
  symbol: string;
  name: string;
  priceUsd: number;
  marketCapUsd: number;
  /** Share of the summed |hourly return| that fell while the NYSE was closed. */
  offHoursMoveSharePct: number;
  /** Share of elapsed time across the displayed UTC window when the NYSE was closed. */
  offHoursTimeSharePct: number;
  offHoursAvgAbsMovePct: number;
  nyseOpenAvgAbsMovePct: number;
  /** Largest single hourly return with the NYSE closed, signed. */
  biggestOffHoursMovePct: number;
  /** ISO 8601 end of that hour. */
  biggestOffHoursMoveAt: string;
  hourlyPoints: OffHoursPoint[];
  hourlyVolume?: OffHoursVolumeCandle[];
  /** USD traded in the token's top Solana pool over the covered hours of the past week. */
  totalVolume7dUsd?: number;
  /** Identity of the selected Solana pool used for hourly volume. Older snapshots may omit it. */
  volumePool?: { address: string; name?: string };
  /** Share of totalVolume7dUsd traded while the NYSE was closed (compare with offHoursTimeSharePct). */
  offHoursVolumeSharePct?: number;
}

/** A tokenized asset on Solana: who holds it and how much it trades onchain. */
export interface SolanaRwaAsset {
  coinId: string;
  symbol: string;
  name: string;
  /** SPL mint address. */
  mint: string;
  kind: 'xstock' | 'rwa';
  marketCapUsd: number;
  /** Holder stats are null when CoinGecko has not indexed them. */
  holdersCount: number | null;
  top10Pct: number | null;
  restPct: number | null;
  /** Sum across the token's top Solana pools (pool-level, like DexUsage24h). */
  uniqueTraders24h: number;
  swaps24h: number;
  dexVolume24hUsd: number;
  dexLiquidityUsd: number;
  /** CoinGecko DEX id of the pool with the most 24 h volume, e.g. 'raydium-clmm'. */
  topDex: string | null;
  poolsSampled: number;
}

/** The First Cities biome: tokenized real-world assets against TradFi, and their life on Solana. */
export interface RwaBiomeData {
  generatedAt: string;
  method: string;
  headlineFinding: string;
  tradfiScale: TradFiScaleItem[];
  offHours: OffHoursAsset[];
  solanaAssets: SolanaRwaAsset[];
  /** Daily tokenized-gold market cap (CoinGecko /rwas/gold), oldest first: the last 90 days of goldHistory365d. */
  goldHistory90d: GoldHistoryPoint[];
  /** Up to 365 daily closes of tokenized gold, oldest first, dated by the trading day they close. */
  goldHistory365d?: GoldHistoryPoint[];
  totalTrackedIssuers: number;
  featuredIssuers: string[];
  stablecoinCompliance?: StablecoinComplianceSummary;
  topProducts?: RwaProductLeader[];
  /** DeFiLlama RWA protocols with ≥ $100k on Solana, largest first (top 10). */
  solanaProtocols?: SolanaRwaProtocol[];
  totalSolanaRwaTvlUsd?: number;
  spotSpread?: SpotReferenceSpread;
  solanaCatalog?: SolanaRwaCatalogSummary;
}

/** One daily close of tokenized gold (CoinGecko /rwas/gold/market_chart). */
export interface GoldHistoryPoint {
  /** 'YYYY-MM-DD': the UTC day this close ends (CoinGecko stamps it 00:00 UTC of the next day). */
  date: string;
  marketCapUsd: number;
  priceUsd?: number;
  /** marketCapUsd / priceUsd: troy ounces represented by tokenized gold. */
  impliedSupplyOz?: number;
}

export type SolanaRwaBucket = 'stocks' | 'treasuries' | 'gold' | 'credit-funds';

export interface SolanaRwaCatalogItem {
  id: string;
  symbol: string;
  name: string;
  bucket: SolanaRwaBucket;
  mint: string;
  priceUsd: number;
  marketCapUsd: number;
  volume24hUsd: number;
  change24hPct: number | null;
  geckoTerminalUrl: string;
  /**
   * What marketCapUsd measures: 'solana' = the SPL mint's supply × price (CoinGecko onchain tokens/multi),
   * 'global' = CoinGecko's all-chain coin market cap (Solana supply unavailable).
   */
  marketCapScope?: 'global' | 'solana';
  /** CoinGecko's all-chain market cap, kept beside a Solana-scoped marketCapUsd. */
  globalMarketCapUsd?: number;
  /** Liquidity and 24 h volume across the mint's Solana pools (CoinGecko onchain). */
  solanaPoolLiquidityUsd?: number;
  solanaVolume24hUsd?: number;
}

/** One leading tokenized equity on Solana from the Tokens.xyz registry. */
export interface SolanaEquityLeader {
  symbol: string;
  name: string;
  solanaValueUsd: number;
  volume24hUsd: number;
}

/** Summary of Solana tokenized equities (stocks & equity ETFs, excluding bond/treasury ETFs) from Tokens.xyz. */
export interface SolanaEquitiesSummary {
  totalCount: number;
  stocksCount: number;
  etfCount: number;
  solanaValueUsd: number;
  topEquities: SolanaEquityLeader[];
}

export interface SolanaRwaCatalogSummary {
  totalCount: number;
  countsByBucket: {
    stocks: number;
    treasuries: number;
    gold: number;
    creditFunds: number;
  };
  /** How marketCapUsd is scoped (Solana mint supply where measured, else global). */
  note: string;
  /** Sum of Solana-scoped market caps over every catalog token (not only the 60 items); absent when none was measured. */
  solanaMarketCapTotalUsd?: number;
  /** Catalog tokens whose marketCapUsd is Solana-scoped. */
  solanaScopedCount?: number;
  /** Full-registry Tokens.xyz equities summary computed before `items` is truncated for UI transfer. */
  equitiesSummary?: SolanaEquitiesSummary;
  /** Top assets sorted by marketCapUsd desc (capped at 60 items for fast UI). */
  items: SolanaRwaCatalogItem[];
}

// --- Solana Stories: the memecoin history ---

/** A run of at least 7 days as the biggest Solana memecoin; shorter runs fold into the reign before them. */
export interface MemeReign {
  coinId: string;
  symbol: string;
  /** First day at #1 (UTC, YYYY-MM-DD). */
  start: string;
  /** Exclusive: the next reign's first day, or the day after the data date for the current reign. */
  end: string;
  /** Days inside [start, end) this coin was actually the daily #1. */
  daysAtTop: number;
}

/** A coin's highest hourly market cap, for every coin that wore the crown or was ever worth $500M at a daily close. */
export interface MemePeak {
  coinId: string;
  symbol: string;
  name: string;
  peakUsd: number;
  /** ISO time (UTC) of the peak hour. */
  peakAt: string;
  /** ISO time (UTC) of the first hour at or above $1B; null if it never got there. */
  first1bAt: string | null;
  /** Market cap at the data date. */
  nowUsd: number;
}

/** One coin's daily market cap; usd[i] is day start + i, the last entry is the data date. */
export interface MemeSeries {
  coinId: string;
  symbol: string;
  start: string;
  usd: number[];
}

/** GET /api/stories/solana: Solana's own record, for the episodes about the network rather than its memecoins. */
export interface SolanaHistoryData {
  generatedAt: string;
  /** UTC day of SOL's last point (YYYY-MM-DD). */
  dataDate: string;
  /** SOL's daily market cap (CoinGecko); usd[i] is day start + i. */
  sol: { start: string; usd: number[] };
  /** Solana's daily DEX volume (DeFiLlama) from its first fully covered day; usd[i] is day start + i. */
  dex: { start: string; usd: number[] };
  method: string;
}

/** GET /api/stories/history: the record every Solana Stories history episode is cut from. */
export interface MemeHistoryData {
  generatedAt: string;
  /** UTC day of the last point (YYYY-MM-DD). */
  dataDate: string;
  /** Market cap of the biggest Solana memecoin each day; usd[i] is day start + i, the last entry is the data date. */
  top: { start: string; usd: number[] };
  /** Every coin that wore the crown, day by day, on the same repaired daily caps as `top`. */
  crowned: MemeSeries[];
  /** The biggest coin on the data date. */
  today: { coinId: string; symbol: string; usd: number };
  reigns: MemeReign[];
  /** By peak time. The $1B club is every entry with peakUsd >= 1e9. */
  peaks: MemePeak[];
  universe: {
    /** CoinGecko category id. */
    category: string;
    /** Coins listed in the category. */
    listed: number;
    /** Solana-native coins measured day by day. */
    measured: number;
    /** A coin is measured when its ATH price × supply, or its market cap today, reaches this. */
    minPeakUsd: number;
  };
  method: string;
}
