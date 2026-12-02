// Solana Wrapped: the 5-card collector deck behind each booster pack.
//
// Two packs, one card model. The Wallet Pack reads a computed WalletLife; the Solana 2026 Pack reads the
// live WorldData plus the optional RWA and Extinction Lab payloads. Every figure, rarity grade and serial
// is derived from those inputs: no randomness, no placeholder numbers. A missing payload swaps the card
// to an honest fallback built from what is loaded, never to an invented value.

import type {
  DailyPoint,
  DetectedEra,
  ExtinctionLabData,
  RwaBiomeData,
  TokenCategory,
  WalletLife,
  WorldData,
} from '../../../shared/types.ts';
import { PERSONAS } from '../../../shared/personas.ts';
import { ERA_CRYPTO_META } from '../world/cryptoMeta.ts';
import { fmtCompactUsd, fmtDateStr, fmtUsd } from '../world/terrain.ts';
import { formatBestTradeBig, formatHoldDuration, formatWorstTradeBig, isCrater } from '../wallet/stops.ts';
import { dexEconomics, dexFeeRate, dexFees24h, dexVolume24h, fmtFeeRate, fmtUsdShort, rankByVolume } from '../lab/labData.ts';

export type CardRarity = 'common' | 'uncommon' | 'rare' | 'holo';
export type WrappedPackKind = 'wallet' | 'solana';
export type CardAccent = 'amber' | 'teal' | 'sky' | 'coral' | 'gold';

export interface WrappedStat {
  label: string;
  value: string;
  tone?: 'default' | 'up' | 'down' | 'accent';
}

export interface WrappedBarItem {
  label: string;
  valueText: string;
  /** 0..100 width percent */
  pct: number;
  accent: CardAccent;
}

export interface WrappedCard {
  id: string;
  /** 1..5 */
  index: number;
  /** Always 5 */
  total: number;
  rarity: CardRarity;
  /** Short badge on the card frame, e.g. 'COMMON', 'UNCOMMON', 'RARE', 'HOLO RARE' or 'GENESIS FOIL' */
  rarityLabel: string;
  /** Collector card serial number, e.g. 'SOL-2026 · 01/05' or 'WLT-9AhK · 05/05' */
  serial: string;
  /** Card title (plain English, concise, 2-5 words) */
  title: string;
  /** Primary hero figure (e.g. '2022', '+1,420%', '$293.31', 'Ancient One') */
  heroValue: string;
  /** Short descriptor right under heroValue */
  heroSub: string;
  /** One crisp editorial takeaway sentence (max ~115 chars) */
  note: string;
  accent: CardAccent;
  /** Optional Kurzgesagt creature key from ART / AnimatedCreature (personaId or 'gecko' / 'jellyfish' / 'shrew' / 'grazer') */
  creature?: string;
  /** Whether to render the mini Solana terrain ridge header inside the card art window */
  showTerrain?: boolean;
  /** Optional hatch date for highlighting the wallet's trail on the mini terrain */
  highlightSinceDate?: string;
  /** Optional flat horizontal bar breakdown */
  bars?: WrappedBarItem[];
  /** Optional side-by-side split */
  split?: {
    left: { label: string; value: string; sub?: string; tone?: 'up' | 'down' | 'default' };
    right: { label: string; value: string; sub?: string; tone?: 'up' | 'down' | 'default' };
  };
  /** Up to 4 concise flat stats */
  stats: WrappedStat[];
  /** Optional trait chips (max 2) */
  traits?: string[];
  /** Source line for footer */
  source: string;
}

export type WrappedHoloTier = 'GENESIS FOIL' | 'APEX RARE' | 'FIELD RARE' | 'SPECIMEN' | 'SOLANA MASTER';

export interface WrappedDeck {
  kind: WrappedPackKind;
  packTitle: string;
  packSubtitle: string;
  packEdition: string;
  /** Short code on the sealed foil wrapper, e.g. '9AhK…sbkw' or 'EDITION 2026' */
  packStamp: string;
  accent: CardAccent;
  /** Honest rarity tier earned by the Holo finale card */
  holoTier: WrappedHoloTier;
  /** Exactly 5 cards, ordered 01 -> 05 (Holo finale last) */
  cards: [WrappedCard, WrappedCard, WrappedCard, WrappedCard, WrappedCard];
  /** Pre-composed X share copy */
  shareText: string;
  /** Address if wallet pack */
  address?: string;
  /** Persona id if wallet pack (for AnimatedCreature & PNG export) */
  personaId?: string;
  /** Share tagline for Card 05 */
  shareLine: string;
}

// ---------------------------------------------------------------------------
// Shared helpers
// ---------------------------------------------------------------------------

const TOTAL = 5;
const RARITY_LABEL: Record<Exclude<CardRarity, 'holo'>, string> = { common: 'COMMON', uncommon: 'UNCOMMON', rare: 'RARE' };
const SRC_CG = 'CoinGecko Pro';
const SRC_CG_LLAMA = 'CoinGecko Pro · DeFiLlama';
const SRC_LLAMA_CG = 'DeFiLlama · CoinGecko Pro';

const HABITAT_ACCENT: Record<TokenCategory, CardAccent> = {
  meme: 'coral',
  defi: 'sky',
  bluechip: 'amber',
  infra: 'teal',
  other: 'gold',
};

const pad2 = (n: number): string => String(n).padStart(2, '0');
const num = (n: number): string => n.toLocaleString('en-US');
const plural = (n: number, one: string, many = `${one}s`): string => `${num(n)} ${n === 1 ? one : many}`;
const ticker = (symbol: string): string => `$${symbol.replace(/^\$+/, '').toUpperCase()}`;
const clampPct = (n: number): number => (Number.isFinite(n) ? Math.max(0, Math.min(100, n)) : 0);
const signedPct = (n: number, digits = 1): string => `${n >= 0 ? '+' : '−'}${Math.abs(n).toFixed(digits)}%`;

/** The year the deck's data runs to (the live series' last day), so the edition is never hardcoded. */
const editionYear = (world: WorldData): string => (world.latestDate || world.generatedAt).slice(0, 4);

function serialFor(prefix: string, index: number): string {
  return `${prefix} · ${pad2(index)}/${pad2(TOTAL)}`;
}

/** Fill the fields every card shares. */
function card(prefix: string, index: number, rarity: CardRarity, rarityLabel: string | undefined, body: Omit<WrappedCard, 'id' | 'index' | 'total' | 'rarity' | 'rarityLabel' | 'serial'>): WrappedCard {
  return {
    id: `${prefix.toLowerCase()}-${pad2(index)}`,
    index,
    total: TOTAL,
    rarity,
    rarityLabel: rarityLabel ?? (rarity === 'holo' ? 'HOLO RARE' : RARITY_LABEL[rarity]),
    serial: serialFor(prefix, index),
    ...body,
  };
}

/** Bars scaled against the largest value, so the leader always fills the track. */
function relativeBars(items: Array<{ label: string; value: number; valueText: string; accent: CardAccent }>): WrappedBarItem[] {
  const max = Math.max(0, ...items.map((i) => i.value));
  return items.map((i) => ({ label: i.label, valueText: i.valueText, accent: i.accent, pct: max > 0 ? clampPct((i.value / max) * 100) : 0 }));
}

// ---------------------------------------------------------------------------
// Wallet Pack
// ---------------------------------------------------------------------------

export function computeWalletHoloTier(life: WalletLife): 'GENESIS FOIL' | 'APEX RARE' | 'FIELD RARE' | 'SPECIMEN' {
  if (life.extinctionsSurvived >= 1 && life.hatchDate < '2023-01-01') return 'GENESIS FOIL';
  if (life.persona.primary.score >= 0.85 || life.erasSurvived.length >= 5) return 'APEX RARE';
  if (life.persona.primary.score >= 0.55 || life.holdStats.totalTrades >= 25) return 'FIELD RARE';
  return 'SPECIMEN';
}

const shortAddress = (address: string): string => `${address.slice(0, 4)}…${address.slice(-4)}`;

export function buildWalletWrappedDeck(life: WalletLife, world: WorldData): WrappedDeck {
  const prefix = `WLT-${life.address.slice(0, 4)}`;
  const year = editionYear(world);
  const hatchYear = life.hatchDate.slice(0, 4);
  const tier = computeWalletHoloTier(life);
  const persona = PERSONAS.find((p) => p.id === life.persona.primary.id);
  const shareLine = persona?.shareLine ?? '';
  const best = formatBestTradeBig(life.bestTrade);
  const eras = life.erasSurvived.length;
  const fossils = life.graveyard.totalBuried;
  const alive = life.aliveToday.holdingsCount;
  const hold = life.holdStats;

  // 01 — Origin & hatch era
  const eraTitle = ERA_CRYPTO_META[life.hatchEraId]?.marketName ?? life.hatchEraName;
  const firstToken = life.firstCreature ? ticker(life.firstCreature.symbol) : 'SOL';
  const c1 = card(prefix, 1, 'common', undefined, {
    title: eraTitle,
    heroValue: hatchYear,
    heroSub: `Hatched ${fmtDateStr(life.hatchDate)} · ${num(life.daysAlive)} days on Solana`,
    note:
      life.extinctionsSurvived > 0
        ? `Born in the ${eraTitle} and still here after ${plural(life.extinctionsSurvived, 'crash', 'crashes')}.`
        : `Born in the ${eraTitle}, first move into ${firstToken}.`,
    accent: 'sky',
    showTerrain: true,
    highlightSinceDate: life.hatchDate,
    stats: [
      { label: 'Eras lived', value: String(eras) },
      { label: 'First token', value: firstToken },
      { label: 'Crashes survived', value: String(life.extinctionsSurvived) },
    ],
    source: SRC_CG,
  });

  // 02 — Habitat & tempo
  const habitatBars: WrappedBarItem[] = [...life.habitats]
    .filter((h) => h.sharePct > 0)
    .sort((a, b) => b.sharePct - a.sharePct)
    .slice(0, 4)
    .map((h) => ({ label: h.habitatName, valueText: `${Math.round(h.sharePct)}%`, pct: clampPct(h.sharePct), accent: HABITAT_ACCENT[h.category] }));
  const neverTraded = hold.medianHoldDays === 0 && hold.totalTrades === 0;
  const topHabitat = habitatBars[0];
  const c2 = card(prefix, 2, 'uncommon', undefined, {
    title: life.primaryHabitatName,
    heroValue: neverTraded ? 'Diamond hold' : formatHoldDuration(hold.medianHoldDays),
    heroSub: `${hold.diamondLabel} · ${plural(hold.totalTrades, 'trade')}`,
    note: topHabitat
      ? `${topHabitat.valueText} of trades landed in ${topHabitat.label}; median hold ${neverTraded ? 'never ended' : formatHoldDuration(hold.medianHoldDays)}.`
      : 'No swaps logged: this wallet holds rather than trades.',
    accent: 'teal',
    bars: habitatBars.length ? habitatBars : undefined,
    stats: [
      { label: 'Held 30d+', value: `${Math.round(hold.heldOverMonthPct)}%` },
      { label: 'Peak month', value: plural(hold.busiestMonthTrades, 'trade') },
    ],
    source: SRC_CG,
  });

  // 03 — Summit & crater
  const crater = isCrater(life.worstTrade);
  const c3 = card(prefix, 3, 'rare', undefined, {
    title: 'Best & Worst Trade',
    heroValue: best,
    heroSub: life.bestTrade ? `Best: ${ticker(life.bestTrade.symbol)}` : 'Quiet trader',
    note: life.bestTrade
      ? crater
        ? `Peak call ${ticker(life.bestTrade.symbol)} at ${best}; deepest hole ${ticker(life.worstTrade!.symbol)} at ${formatWorstTradeBig(life.worstTrade)}.`
        : `Peak call ${ticker(life.bestTrade.symbol)} at ${best}, with no realized loss on the books.`
      : 'No realized trades yet: every position is still open.',
    accent: 'amber',
    split: {
      left: {
        label: 'Biggest Summit',
        value: best,
        sub: life.bestTrade ? ticker(life.bestTrade.symbol) : 'No realized gain',
        tone: 'up',
      },
      right: {
        label: 'Deepest Crater',
        value: formatWorstTradeBig(life.worstTrade),
        sub: crater ? ticker(life.worstTrade!.symbol) : 'Zero losses logged',
        tone: crater ? 'down' : 'default',
      },
    },
    stats: [
      { label: 'Alive today', value: fmtCompactUsd(life.aliveToday.totalValueUsd) },
      { label: 'Holdings', value: String(alive) },
    ],
    source: SRC_CG,
  });

  // 04 — The fossil record
  const bench = life.survivalBenchmark;
  const c4 = card(prefix, 4, 'rare', undefined, {
    title: 'Survival vs. Solana',
    heroValue: bench ? `${Math.round(bench.walletSurvivalPct)}%` : plural(fossils, 'fossil'),
    heroSub: bench
      ? `vs. ${Math.round(bench.solanaDay30AvgPct)}% Solana launch avg (${bench.deltaPts >= 0 ? '+' : '−'}${Math.abs(Math.round(bench.deltaPts))} pts)`
      : `${num(life.graveyard.diedWithinWeek)} died within 7 days`,
    note: bench
      ? `${num(bench.tokensStillAliveCount)} of ${num(bench.tokensBoughtCount)} picks still alive, ${bench.deltaPts >= 0 ? 'beating' : 'trailing'} the average Solana launch.`
      : fossils > 0
        ? `${plural(fossils, 'token')} bought here have since died; ${num(alive)} still breathe.`
        : 'Not a single fossil: every token this wallet bought is still alive.',
    accent: 'coral',
    bars: bench
      ? [
          { label: 'Your picks', valueText: `${Math.round(bench.walletSurvivalPct)}%`, pct: clampPct(bench.walletSurvivalPct), accent: 'teal' },
          { label: 'Solana Day-30 avg', valueText: `${Math.round(bench.solanaDay30AvgPct)}%`, pct: clampPct(bench.solanaDay30AvgPct), accent: 'amber' },
        ]
      : relativeBars([
          { label: 'Still alive', value: alive, valueText: num(alive), accent: 'teal' },
          { label: 'Buried fossils', value: fossils, valueText: num(fossils), accent: 'coral' },
        ]),
    stats: [
      { label: 'Buried fossils', value: String(fossils) },
      { label: 'Died < 7d', value: String(life.graveyard.diedWithinWeek) },
      { label: 'Still alive', value: String(alive) },
    ],
    source: SRC_CG,
  });

  // 05 — Holo finale: the species
  const traits = life.persona.traits.slice(0, 2).map((t) => t.label);
  const c5 = card(prefix, 5, 'holo', tier, {
    title: life.persona.primary.name,
    heroValue: life.persona.primary.name,
    heroSub: shareLine,
    note: `${plural(life.daysAlive, 'day')} on Solana across ${plural(eras, 'era')}, graded ${tier}.`,
    accent: 'gold',
    creature: life.persona.primary.id,
    showTerrain: true,
    highlightSinceDate: life.hatchDate,
    traits: traits.length ? traits : undefined,
    stats: [
      { label: 'Hatched', value: hatchYear },
      { label: 'Eras', value: String(eras) },
      { label: 'Fossils', value: String(fossils) },
      { label: 'Best', value: best },
    ],
    source: SRC_CG,
  });

  const shareText = [
    `Ripped my Solana Wrapped pack: ${life.persona.primary.name}, graded ${tier}.`,
    `Hatched ${hatchYear} · ${plural(eras, 'era')} · ${plural(fossils, 'fossil')} · best trade ${best}.`,
    shareLine ? `"${shareLine}"` : '',
    'Solana Wrapped by Origins · data: CoinGecko',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    kind: 'wallet',
    packTitle: 'Wallet Pack',
    packSubtitle: life.label ?? `Hatched ${fmtDateStr(life.hatchDate)}`,
    packEdition: `Solana Wrapped · ${year}`,
    packStamp: shortAddress(life.address),
    accent: 'gold',
    holoTier: tier,
    cards: [c1, c2, c3, c4, c5],
    shareText,
    address: life.address,
    personaId: life.persona.primary.id,
    shareLine,
  };
}

// ---------------------------------------------------------------------------
// Solana 2026 Pack
// ---------------------------------------------------------------------------

function peakBy(daily: DailyPoint[], pick: (d: DailyPoint) => number | undefined): DailyPoint | null {
  let best: DailyPoint | null = null;
  for (const d of daily) {
    const v = pick(d);
    if (v !== undefined && Number.isFinite(v) && (!best || v > (pick(best) ?? 0))) best = d;
  }
  return best;
}

function latestWith(daily: DailyPoint[], pick: (d: DailyPoint) => number | undefined): DailyPoint | null {
  for (let i = daily.length - 1; i >= 0; i--) {
    const v = pick(daily[i]);
    if (v !== undefined && Number.isFinite(v) && v > 0) return daily[i];
  }
  return null;
}

/** The deepest crash-era DeFi TVL collapse (start → end of an asteroid era), from DeFiLlama usage. */
function crashTvlDrop(eras: DetectedEra[]): { pct: number; era: DetectedEra } | null {
  let worst: { pct: number; era: DetectedEra } | null = null;
  for (const era of eras) {
    if (era.id !== 'asteroid') continue;
    const start = era.usage?.startDefiTvlUsd ?? era.usage?.peakDefiTvlUsd;
    const end = era.usage?.endDefiTvlUsd;
    if (!start || end === undefined || start <= 0) continue;
    const pct = (end / start - 1) * 100;
    if (!worst || pct < worst.pct) worst = { pct, era };
  }
  return worst;
}

/** The deepest crash-era price drawdown, when no TVL series covers the crash. */
function crashPriceDrop(eras: DetectedEra[]): DetectedEra | null {
  let worst: DetectedEra | null = null;
  for (const era of eras) {
    if (era.id === 'asteroid' && (!worst || era.fieldNotes.maxDrawdownPct > worst.fieldNotes.maxDrawdownPct)) worst = era;
  }
  return worst;
}

const fmtDropPct = (pct: number): string => `${pct < 0 ? '−' : '+'}${Math.abs(Math.round(pct))}%`;

function yearsLive(world: WorldData): number | null {
  const a = Date.parse(`${world.genesisDate}T00:00:00Z`);
  const b = Date.parse(`${world.latestDate}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return null;
  return Math.floor(((b - a) / (365.25 * 86_400_000)) * 10) / 10;
}

const BUCKET_ROWS: Array<{ key: keyof NonNullable<RwaBiomeData['solanaCatalog']>['countsByBucket']; label: string; accent: CardAccent }> = [
  { key: 'stocks', label: 'Tokenized stocks', accent: 'sky' },
  { key: 'creditFunds', label: 'Credit & funds', accent: 'teal' },
  { key: 'treasuries', label: 'Treasuries', accent: 'amber' },
  { key: 'gold', label: 'Gold', accent: 'gold' },
];

const VENUE_ACCENTS: CardAccent[] = ['coral', 'amber', 'sky', 'teal'];

export function buildSolanaWrappedDeck(world: WorldData, rwa?: RwaBiomeData | null, lab?: ExtinctionLabData | null): WrappedDeck {
  const year = editionYear(world);
  const prefix = `SOL-${year}`;
  const daily = world.daily;
  const genesisYear = world.genesisDate.slice(0, 4);
  const years = yearsLive(world);
  const athText = fmtUsd(world.ath.price, 2);
  const change = world.livePrice.change24hPct;

  // 01 — Genesis to today
  const athDrawPct = world.ath.price > 0 ? (world.livePrice.usd / world.ath.price - 1) * 100 : null;
  const c1 = card(prefix, 1, 'common', undefined, {
    title: 'Solana Genesis to Today',
    heroValue: fmtUsd(world.livePrice.usd, 2),
    heroSub: `${num(daily.length)} trading days · ${world.eras.length} market eras since ${genesisYear}`,
    note:
      world.atl.price > 0
        ? `${Math.round(world.livePrice.usd / world.atl.price).toLocaleString('en-US')}× its ${fmtDateStr(world.atl.date)} low${athDrawPct !== null && athDrawPct < 0 ? `, ${Math.abs(Math.round(athDrawPct))}% under its ATH` : ''}.`
        : `Live SOL price across ${num(daily.length)} days of history.`,
    accent: 'sky',
    showTerrain: true,
    stats: [
      { label: 'All-time low', value: fmtUsd(world.atl.price, 2) },
      { label: 'All-time high', value: athText },
      { label: '24h move', value: signedPct(change), tone: change >= 0 ? 'up' : 'down' },
    ],
    source: SRC_CG,
  });

  // 02 — Peak mania & comeback
  const peakDex = peakBy(daily, (d) => d.dexVolumeUsd);
  const tvlNow = latestWith(daily, (d) => d.tvlUsd);
  const tvlDrop = crashTvlDrop(world.eras);
  const priceDrop = tvlDrop ? null : crashPriceDrop(world.eras);
  const peakDexValue = peakDex?.dexVolumeUsd;
  const c2 = card(prefix, 2, 'uncommon', undefined, {
    title: 'Peak Mania & Comeback',
    heroValue: peakDexValue ? fmtCompactUsd(peakDexValue) : athText,
    heroSub: peakDex && peakDexValue
      ? `Single-day onchain DEX record on ${fmtDateStr(peakDex.date)} · SOL ATH ${athText}`
      : `SOL all-time high on ${fmtDateStr(world.ath.date)}`,
    note: tvlDrop && tvlNow?.tvlUsd
      ? `DeFi TVL fell ${Math.abs(Math.round(tvlDrop.pct))}% in the ${ERA_CRYPTO_META.asteroid.shortLabel} and sits at ${fmtCompactUsd(tvlNow.tvlUsd)} today.`
      : priceDrop
        ? `SOL fell ${Math.round(priceDrop.fieldNotes.maxDrawdownPct)}% in the ${ERA_CRYPTO_META.asteroid.shortLabel}, then climbed to ${athText}.`
        : `From the depths to a ${athText} all-time high.`,
    accent: 'amber',
    split: {
      left: tvlDrop
        ? { label: `${ERA_CRYPTO_META.asteroid.shortLabel} TVL`, value: fmtDropPct(tvlDrop.pct), sub: `${fmtDateStr(tvlDrop.era.startDate)} → ${fmtDateStr(tvlDrop.era.endDate)}`, tone: 'down' }
        : priceDrop
          ? { label: `${ERA_CRYPTO_META.asteroid.shortLabel} drawdown`, value: `−${Math.round(priceDrop.fieldNotes.maxDrawdownPct)}%`, sub: 'SOL price, peak to trough', tone: 'down' }
          : { label: 'All-time low', value: fmtUsd(world.atl.price, 2), sub: fmtDateStr(world.atl.date), tone: 'default' },
      right: tvlNow?.tvlUsd
        ? { label: 'DeFi TVL Today', value: fmtCompactUsd(tvlNow.tvlUsd), sub: fmtDateStr(tvlNow.date), tone: 'up' }
        : { label: 'All-time high', value: athText, sub: fmtDateStr(world.ath.date), tone: 'up' },
    },
    stats: [
      { label: 'SOL ATH', value: athText },
      ...(peakDex ? [{ label: 'Record day', value: fmtDateStr(peakDex.date) }] : []),
    ],
    source: SRC_CG_LLAMA,
  });

  // 03 — The fee engine (Extinction Lab), else the launch survival study
  let c3: WrappedCard;
  const econ = lab && lab.dexes.length ? dexEconomics(lab) : null;
  if (lab && econ) {
    const byName = (id: string) => lab.dexes.find((d) => d.dexId === id);
    const rateOf = (id: string): string | null => {
      const d = byName(id);
      const r = d ? dexFeeRate(d) : null;
      return r === null ? null : fmtFeeRate(r);
    };
    const pumpRate = rateOf('pump-fun');
    const swapRate = rateOf('pumpswap');
    const orcaRate = rateOf('orca');
    const haveFees = lab.dexes.some((d) => dexFees24h(d) !== null);
    const venues = haveFees
      ? [...lab.dexes].filter((d) => dexFees24h(d) !== null).sort((a, b) => (dexFees24h(b) ?? 0) - (dexFees24h(a) ?? 0)).slice(0, 4)
      : rankByVolume(lab).slice(0, 4);
    const bars = relativeBars(
      venues.map((d, i) => {
        const fees = dexFees24h(d);
        const rate = dexFeeRate(d);
        const value = haveFees ? fees ?? 0 : dexVolume24h(d);
        return {
          label: rate !== null ? `${d.name} · ${fmtFeeRate(rate)}` : d.name,
          value,
          valueText: haveFees ? `${fmtUsdShort(value)}/day` : `${fmtUsdShort(value)} vol`,
          accent: VENUE_ACCENTS[i % VENUE_ACCENTS.length],
        };
      }),
    );
    const topVenue = rankByVolume(lab)[0];
    const heroValue = econ.pumpFees24hUsd !== null && econ.pumpFees24hUsd > 0
      ? `${fmtUsdShort(econ.pumpFees24hUsd)}/day`
      : topVenue
        ? fmtUsdShort(dexVolume24h(topVenue))
        : fmtUsdShort(econ.totalVolume24hUsd);
    const heroSub = pumpRate && swapRate && orcaRate
      ? `Pump.fun (${pumpRate}) + PumpSwap (${swapRate}) vs. Orca (${orcaRate}) fee rate`
      : topVenue
        ? `${topVenue.name} 24h volume, top of ${lab.dexes.length} venues`
        : `24h volume across ${lab.dexes.length} venues`;
    c3 = card(prefix, 3, 'rare', undefined, {
      title: 'Launchpad Fee Machine',
      heroValue,
      heroSub,
      note: econ.pumpFeeSharePct !== null
        ? `The launchpads take ${Math.round(econ.pumpFeeSharePct)}% of tracked DEX fees on ${fmtUsdShort(econ.pumpVolume24hUsd)} of daily volume.`
        : `${fmtUsdShort(econ.totalVolume24hUsd)} traded in 24h across ${lab.dexes.length} Solana venues.`,
      accent: 'coral',
      bars: bars.length ? bars : undefined,
      stats: [
        { label: '24h DEX volume', value: fmtUsdShort(econ.totalVolume24hUsd) },
        ...(econ.totalFees24hUsd !== null ? [{ label: '24h fees', value: fmtUsdShort(econ.totalFees24hUsd) }] : []),
      ],
      source: SRC_LLAMA_CG,
    });
  } else {
    const study = world.survivalStudy;
    const cohorts = study.cohorts.filter((c) => c.sampledPools > 0);
    const day30 = cohorts.find((c) => c.day === 30) ?? cohorts[cohorts.length - 1];
    c3 = card(prefix, 3, 'rare', undefined, {
      title: 'Launchpad Survival',
      heroValue: day30 ? `${Math.round(day30.survivalRatePct)}%` : num(study.sampleSize),
      heroSub: day30 ? `of new Solana pools still alive at ${day30.ageLabel} · ${num(study.sampleSize)} sampled` : `${num(study.sampleSize)} new pools sampled`,
      note: (() => {
        const today = cohorts.find((c) => c.day === null);
        if (day30 && today && today !== day30) return `${Math.round(day30.survivalRatePct)}% of new pools still trade at ${day30.ageLabel}; ${Math.round(today.survivalRatePct)}% make it to today.`;
        return day30 ? `${Math.round(day30.survivalRatePct)}% of new Solana pools are still trading at ${day30.ageLabel}.` : `${num(study.sampleSize)} new Solana pools tracked from launch day.`;
      })(),
      accent: 'coral',
      bars: cohorts.slice(0, 4).map((c, i) => ({
        label: c.ageLabel,
        valueText: `${Math.round(c.survivalRatePct)}%`,
        pct: clampPct(c.survivalRatePct),
        accent: VENUE_ACCENTS[i % VENUE_ACCENTS.length],
      })),
      stats: [{ label: 'Pools sampled', value: num(study.sampleSize) }],
      source: SRC_CG,
    });
  }

  // 04 — Wall Street onchain
  const catalog = rwa?.solanaCatalog;
  const rwaTvl = rwa?.totalSolanaRwaTvlUsd;
  const rwaBars: WrappedBarItem[] | undefined = catalog
    ? relativeBars(
        BUCKET_ROWS.filter((r) => catalog.countsByBucket[r.key] > 0).map((r) => ({
          label: r.label,
          value: catalog.countsByBucket[r.key],
          valueText: plural(catalog.countsByBucket[r.key], 'asset'),
          accent: r.accent,
        })),
      )
    : rwa?.solanaProtocols?.length
      ? relativeBars(
          rwa.solanaProtocols.slice(0, 3).map((p, i) => ({
            label: p.name,
            value: p.solanaTvlUsd,
            valueText: fmtCompactUsd(p.solanaTvlUsd),
            accent: (['teal', 'sky', 'amber'] as const)[i],
          })),
        )
      : undefined;
  const spread = rwa?.spotSpread;
  const topProtocol = rwa?.solanaProtocols?.[0];
  const c4 = card(prefix, 4, 'rare', undefined, {
    title: 'RWAs on Solana',
    heroValue: catalog ? `${num(catalog.totalCount)} RWAs` : '24/7 Markets',
    heroSub: rwaTvl
      ? `${fmtCompactUsd(rwaTvl)} Solana RWA TVL · Stocks, Treasuries & Gold trading 24/7`
      : 'Tokenized equities, Treasuries & gold live on Solana',
    note: spread
      ? `Onchain ${spread.symbol} tracks its reference price within ${Math.abs(spread.spreadPct).toFixed(2)}%, around the clock.`
      : topProtocol
        ? `${topProtocol.name} leads with ${fmtCompactUsd(topProtocol.solanaTvlUsd)} on Solana.`
        : 'Stocks, Treasuries and gold settle on Solana while Wall Street sleeps.',
    accent: 'teal',
    bars: rwaBars?.length ? rwaBars : undefined,
    stats: [
      ...(rwaTvl ? [{ label: 'RWA TVL', value: fmtCompactUsd(rwaTvl) }] : []),
      ...(rwa ? [{ label: 'Issuers tracked', value: num(rwa.totalTrackedIssuers) }] : []),
    ],
    source: SRC_CG_LLAMA,
  });

  // 05 — Holo finale: the master specimen
  const firstClose = daily[0]?.price;
  const masterStats: WrappedStat[] = [
    { label: 'SOL ATH', value: athText },
    { label: 'DeFi TVL', value: tvlNow?.tvlUsd ? fmtCompactUsd(tvlNow.tvlUsd) : '—' },
    { label: 'Solana RWAs', value: catalog ? num(catalog.totalCount) : rwaTvl ? fmtCompactUsd(rwaTvl) : '—' },
    { label: 'Peak DEX Day', value: peakDexValue ? fmtCompactUsd(peakDexValue) : '—' },
  ];
  const masterTraits = [catalog || rwaTvl ? '24/7 RWA Rails' : null, years !== null ? `${years} Years Live` : null].filter((t): t is string => !!t);
  const shareLine = firstClose ? `From a ${fmtUsd(firstClose, 2)} first close to 24/7 Wall Street onchain.` : 'From genesis to 24/7 Wall Street onchain.';
  const c5 = card(prefix, 5, 'holo', 'SOLANA MASTER', {
    title: `Solana · Edition ${year}`,
    heroValue: 'Solana',
    heroSub: shareLine,
    note: `${num(daily.length)} days, ${world.eras.length} eras, one chain still standing at ${fmtUsd(world.livePrice.usd, 2)}.`,
    accent: 'gold',
    creature: 'gecko',
    showTerrain: true,
    traits: masterTraits.length ? masterTraits : undefined,
    stats: masterStats,
    source: SRC_CG_LLAMA,
  });

  const shareText = [
    `Ripped the Solana ${year} pack: SOLANA MASTER.`,
    [
      `SOL ${fmtUsd(world.livePrice.usd, 2)}`,
      `ATH ${athText}`,
      peakDexValue ? `peak DEX day ${fmtCompactUsd(peakDexValue)}` : null,
      catalog ? `${num(catalog.totalCount)} RWAs onchain` : null,
    ]
      .filter(Boolean)
      .join(' · '),
    'Solana Wrapped by Origins · data: CoinGecko · DeFiLlama',
  ].join('\n');

  return {
    kind: 'solana',
    packTitle: `Solana ${year} Pack`,
    packSubtitle: years !== null ? `${years} years of Solana in five cards` : 'Solana in five cards',
    packEdition: `Solana Wrapped · ${year}`,
    packStamp: `EDITION ${year}`,
    accent: 'gold',
    holoTier: 'SOLANA MASTER',
    cards: [c1, c2, c3, c4, c5],
    shareText,
    shareLine,
  };
}
