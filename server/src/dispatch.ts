// The Weekly Field Dispatch: a short note written deterministically from computed CoinGecko and DeFiLlama
// facts (today's market phase, DEX economics, launch survival, Solana RWAs and sector moves). No LLM, no
// free text: every number in a sentence is a field of WorldData, ExtinctionLabData, RwaBiomeData or
// /coins/categories. The prose uses plain crypto terms only; the app's world names stay in the app.

import { cgGetUncached } from './coingecko.ts';
import type { CoinGeckoConfig } from './coingecko.ts';
import { economicsHeadline, extinctionCache, mondayOf, rankDexes, venueEconomics30d, wilson95 } from './extinction.ts';
import { getRwaData, rwaHeadline } from './rwa.ts';
import { WORLD_CACHE_VERSION } from './world.ts';
import type {
  DexSurvivalReport,
  ExtinctionHistoryPoint,
  ExtinctionLabData,
  FieldDispatchData,
  RwaBiomeData,
  SectorPulse,
  WorldData,
} from '../../shared/types.ts';

/** The tracked CoinGecko categories, each as a habitat. */
export const TRACKED_SECTORS: ReadonlyArray<{ id: string; habitatName: string }> = [
  { id: 'solana-meme-coins', habitatName: 'Tide Pools' },
  { id: 'decentralized-finance-defi', habitatName: 'Coral Reef' },
  { id: 'ai-agents', habitatName: 'Kelp Forest' },
  { id: 'depin', habitatName: 'Mycelium Network' },
  { id: 'real-world-assets-rwa', habitatName: 'Bedrock' },
  { id: 'liquid-staking', habitatName: 'Estuary' },
];

export const ATTRIBUTION = 'Data provided by CoinGecko (coingecko.com/en/api)';
const TWEET_MAX = 280;
const SECTORS_TTL_MS = 60 * 60_000;
/**
 * A category's market cap moving more than this in 24 h is almost always CoinGecko adding or removing
 * constituents, not the sector itself moving: it stays in the pulse with a note, never in the headline.
 */
export const ORGANIC_MOVE_MAX_PCT = 25;
const DISPATCH_TTL_MS = 60 * 60_000;

export interface RawCategory {
  id?: string;
  name?: string;
  market_cap?: number | null;
  market_cap_change_24h?: number | null;
  volume_24h?: number | null;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;
const MINUS = '−';

/** '+3.2%' / '−1.4%'. */
export function signedPct(v: number, digits = 1): string {
  const body = Math.abs(v).toFixed(digits);
  return `${v < 0 ? MINUS : '+'}${body}%`;
}

/** '$70.2B', '$688M', '$12.4K'. */
export function compactUsd(v: number): string {
  const abs = Math.abs(v);
  const [div, unit] = abs >= 1e12 ? [1e12, 'T'] : abs >= 1e9 ? [1e9, 'B'] : abs >= 1e6 ? [1e6, 'M'] : abs >= 1e3 ? [1e3, 'K'] : [1, ''];
  const scaled = v / div;
  return `$${scaled >= 100 || unit === '' ? Math.round(scaled).toLocaleString('en-US') : scaled.toFixed(1)}${unit}`;
}

const priceUsd = (v: number): string =>
  `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** The tracked sectors with real numbers, in TRACKED_SECTORS order. Categories without a market cap are skipped. */
export function buildSectorPulse(categories: RawCategory[]): SectorPulse[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const rows = TRACKED_SECTORS.flatMap((s) => {
    const c = byId.get(s.id);
    if (!c || typeof c.market_cap !== 'number' || !Number.isFinite(c.market_cap)) return [];
    return [{ meta: s, c, marketCap: c.market_cap }];
  });
  const total = rows.reduce((sum, r) => sum + r.marketCap, 0);
  return rows.map(({ meta, c, marketCap }) => {
    const change = round1(c.market_cap_change_24h ?? 0);
    return {
      id: meta.id,
      name: c.name ?? meta.id,
      habitatName: meta.habitatName,
      marketCapUsd: Math.round(marketCap),
      change24hPct: change,
      volume24hUsd: Math.round(c.volume_24h ?? 0),
      shareOfTrackedPct: total > 0 ? round1((marketCap / total) * 100) : 0,
      ...(Math.abs(change) > ORGANIC_MOVE_MAX_PCT
        ? {
            outlierNote: `CoinGecko reports ${signedPct(change)} in 24 h; a jump this size usually means the category's constituents changed, so it is not ranked as a sector move.`,
          }
        : {}),
    };
  });
}

/** The largest organic 24 h move: outliers (re-classifications) never headline. */
export function headlineMover(sectors: SectorPulse[]): SectorPulse | undefined {
  return [...sectors]
    .filter((s) => !s.outlierNote && Math.abs(s.change24hPct) <= ORGANIC_MOVE_MAX_PCT)
    .sort((a, b) => Math.abs(b.change24hPct) - Math.abs(a.change24hPct))[0];
}

/** One sentence on Solana RWAs: the RWA lab's own headline, so the page and the dispatch quote one set of numbers. */
export function rwaBullet(rwa: RwaBiomeData | null | undefined): string | null {
  if (!rwa || (rwa.tradfiScale.length === 0 && rwa.offHours.length === 0)) return null;
  return `Solana RWAs: ${rwaHeadline(rwa.tradfiScale, rwa.offHours)}`;
}

/** The most recent snapshot from an earlier week than `weekOf`, if any. */
export function priorWeek(history: ExtinctionHistoryPoint[], weekOf: string): ExtinctionHistoryPoint | undefined {
  return [...history].filter((h) => h.weekOf < weekOf).sort((a, b) => a.weekOf.localeCompare(b.weekOf)).at(-1);
}

/** Cut to `max` characters on a word boundary, with an ellipsis, only if needed. */
export function fitTweet(text: string, max = TWEET_MAX): string {
  if (text.length <= max) return text;
  const cut = text.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).trimEnd()}…`;
}

const r0 = (v: number): string => `${Math.round(v)}%`;

function day30Interval(d: DexSurvivalReport): string {
  const checkpoint = d.checkpoints.find((c) => c.day === 30);
  const n = checkpoint?.sampledPools ?? d.sampleSize;
  const { ciLowPct, ciHighPct } = wilson95(checkpoint?.alivePools ?? Math.round(n * d.day30RatePct / 100), n);
  return ciLowPct === null || ciHighPct === null
    ? `n=${n}`
    : `95% CI ${ciLowPct.toFixed(1)}–${ciHighPct.toFixed(1)}%, n=${n}`;
}

function dispatchEconomics(lab: ExtinctionLabData & { fetchedAt?: string }) {
  const days = lab.dailyVenueSeries?.slice(-30) ?? [];
  const end = days.at(-1)?.date;
  const complete = end && days.length === 30
    && lab.dexes.every((d) => d.usage24h && days.every((day) => day.volumeByDex[d.dexId] != null && day.feesByDex[d.dexId] != null))
    && Date.parse(end) - Date.parse(days[0].date) === 29 * 86_400_000;
  const measured = complete ? {
    ...lab,
    dexes: lab.dexes.map((d) => ({
      ...d,
      usage24h: d.usage24h && {
        ...d.usage24h,
        protocolVolume30dUsd: days.reduce((sum, day) => sum + (day.volumeByDex[d.dexId] ?? 0), 0),
        protocolFees30dUsd: days.reduce((sum, day) => sum + (day.feesByDex[d.dexId] ?? 0), 0),
      },
    })),
  } : lab;
  const venues = venueEconomics30d(measured);
  return {
    headline: economicsHeadline(measured),
    chart: venues ? { through: complete ? end : lab.fetchedAt?.slice(0, 10), venues } : null,
  };
}

type DispatchSnapshot = FieldDispatchData & { dexChart: ReturnType<typeof dispatchEconomics>['chart'] };

/** End a sentence with exactly one period (keeps '?', '!' and '…'). */
export function endSentence(text: string): string {
  const t = text.trimEnd();
  return /[.!?…]$/.test(t) ? t : `${t}.`;
}

/** Pure: the whole dispatch from already-computed inputs. Same inputs, same words. */
export function buildFieldDispatch(
  world: WorldData,
  lab: ExtinctionLabData,
  sectors: SectorPulse[],
  nowMs: number,
  rwa?: RwaBiomeData | null,
): DispatchSnapshot {
  const weekOf = mondayOf(nowMs);
  const weekLabel = `Week of ${weekOf}`;
  const era = world.eras[world.eras.length - 1];
  const ranked = rankDexes(lab.dexes);
  const hi: DexSurvivalReport | undefined = ranked[0];
  const lo: DexSurvivalReport | undefined = ranked[ranked.length - 1];
  const sol = world.livePrice;
  const mover = headlineMover(sectors);
  const outliers = sectors.filter((s) => s.outlierNote);
  const cities = rwaBullet(rwa);
  const prior = priorWeek(lab.weeklyHistory, weekOf);
  const eraName = era ? era.earthEra : 'Unknown';
  // The market phase in plain words ('long drawdown'), never the app's chapter name.
  const phase = era ? era.regime.toLowerCase() : '';
  const { headline: economics, chart: dexChart } = dispatchEconomics(lab);
  // The lab's own thresholds, so the dispatch can never quote a different rule than the one measured.
  const perDay = `${compactUsd(lab.activeVolumeThresholdUsd).replace('.0', '')}+/day`;
  const established = ranked.filter((r) => (r.establishedAssetPools ?? 0) > 0);
  const secondaryNote = established.length
    ? `Secondary pools for established tokens and xStocks in the sample: ${established.map((r) => `${r.name} ${r.establishedAssetPools}`).join(', ')}. `
    : '';

  const headline = economics
    ? economics
    : hi && lo && hi !== lo
      ? `${r0(hi.day30RatePct)} of indexed ${hi.name} pools still trade ${perDay} at day 30; ${lo.name}: ${r0(lo.day30RatePct)}`
      : hi
        ? `${r0(hi.day30RatePct)} of indexed ${hi.name} pools still trade ${perDay} at day 30`
        : era
          ? `Solana has been in a ${phase} since ${era.startDate}`
          : 'Solana market data is unavailable';

  const eraBullet = era
    ? endSentence(`Today: Solana has been in a ${phase} since ${era.startDate}. ${era.triggerReason}`)
    : 'Today: no market phase detected.';
  // Names each rate's venue so "X% and Y%" is never ambiguous: top-ranked first, bottom-ranked second.
  const aliveToday = hi && lo && hi !== lo ? `${r0(hi.todayRatePct)} (${hi.name}) and ${r0(lo.todayRatePct)} (${lo.name}) are alive today.` : '';

  const survivalBullet =
    hi && lo
      ? `Launchpads: ${hi.name} kept ${r0(hi.day30RatePct)} of indexed pools trading ${perDay} at day 30 (${day30Interval(hi)}). ` +
        (lo !== hi ? `${lo.name} kept ${r0(lo.day30RatePct)} (${day30Interval(lo)}). ` : '') +
        (aliveToday ? `${aliveToday} ` : '') +
        secondaryNote +
        `Cohort launched ${lab.cohortLaunchedFrom} to ${lab.cohortLaunchedTo}.`
      : 'Launchpads: no pools could be sampled this week.';

  const sectorBullet = mover
    ? `Sectors: ${mover.name} moved ${signedPct(mover.change24hPct)} in 24 h to ${compactUsd(mover.marketCapUsd)} market cap ` +
      `(${mover.shareOfTrackedPct}% of the ${sectors.length} tracked sectors), the largest organic move among them.` +
      (outliers.length
        ? ` Set aside: ${outliers.map((o) => `${o.name} (${signedPct(o.change24hPct)}, likely re-classification)`).join(', ')}.`
        : '')
    : sectors.length
      ? 'Sectors: no tracked sector moved organically enough to rank this week.'
      : 'Sectors: category data unavailable.';

  let deltaBullet: string;
  if (prior) {
    const deltas = ranked.flatMap((r) => {
      const before = prior.ratesByDex[r.dexId];
      return before ? [`${r.name} ${signedPct(r.day30RatePct - before.day30Pct, 1).replace('%', '')}`] : [];
    });
    deltaBullet = deltas.length
      ? `Week over week (vs. ${prior.weekOf}), day-30 survival in pts: ${deltas.join(', ')}.`
      : `Week over week: no DEX was measured in both this week and ${prior.weekOf}.`;
  } else {
    deltaBullet = `Baseline: this is the lab's first weekly snapshot (${lab.totalSampledPools} pools across ${ranked.length} venues); week-over-week shifts start next week.`;
  }

  const summaryParagraph = [
    `SOL trades at ${priceUsd(sol.usd)} (${signedPct(sol.change24hPct)} in 24 h)` +
      (era ? `, in a ${phase} since ${era.startDate}.` : '.'),
    economics ? endSentence(`DEX economics: ${economics}`) : '',
    hi && lo && hi !== lo
      ? `Across ${lab.totalSampledPools} indexed Solana pools launched ${lab.cohortLaunchedFrom} to ${lab.cohortLaunchedTo} on ${ranked.length} venues, ` +
        `day-30 survival ranged from ${r0(lo.day30RatePct)} on ${lo.name} (${day30Interval(lo)}) to ${r0(hi.day30RatePct)} on ${hi.name} (${day30Interval(hi)}); ${aliveToday}`
      : '',
    mover ? `${mover.name} had the largest organic 24 h move of the tracked sectors (${signedPct(mover.change24hPct)}).` : '',
  ]
    .filter(Boolean)
    .join(' ');

  const venueLines = ranked.map((r) => `${r.name} ${r0(r.day30RatePct)} (${day30Interval(r)})`);
  const xThread = [
    fitTweet(`Solana Field Dispatch, ${weekLabel.toLowerCase()} 🧵\n\n${headline}.\n\nSOL ${priceUsd(sol.usd)} (${signedPct(sol.change24hPct)} 24h).`),
    fitTweet(era ? `1/ Today: ${era.regime}, since ${era.startDate}.\n\n${era.triggerReason}` : '1/ Today: no market phase detected.'),
    fitTweet(
      venueLines.length
        ? `2/ Day 30 · ${perDay} · ${lab.cohortLaunchedFrom} to ${lab.cohortLaunchedTo}\n\n${venueLines.join('\n')}`
        : '2/ No pools could be sampled this week.',
    ),
    `${fitTweet(
      cities
        ? `3/ ${cities}`
        : mover
          ? `3/ Biggest sector move: ${mover.name} ${signedPct(mover.change24hPct)} in 24h, ${compactUsd(mover.marketCapUsd)} market cap.`
          : '3/ Sector data unavailable.',
      TWEET_MAX - ATTRIBUTION.length - 2,
    )}\n\n${ATTRIBUTION}`,
  ];

  return {
    generatedAt: new Date(nowMs).toISOString(),
    weekLabel,
    currentEraId: era?.id ?? 'hadean',
    currentEraName: eraName,
    solPriceUsd: sol.usd,
    solChange24hPct: round1(sol.change24hPct),
    headline,
    dexChart,
    summaryParagraph,
    bullets: [eraBullet, survivalBullet, ...(cities ? [cities] : []), sectorBullet, deltaBullet],
    sectorPulse: sectors,
    xThread,
  };
}

async function getSectorPulse(cfg: CoinGeckoConfig): Promise<SectorPulse[]> {
  // The full category list is large; cache only the six reduced rows.
  return extinctionCache().getOrFetch(
    'origins:sectors:v2',
    SECTORS_TTL_MS,
    async () => buildSectorPulse(await cgGetUncached<RawCategory[]>(cfg, '/coins/categories', { order: 'market_cap_desc' })),
    { allowStaleOnError: true },
  );
}

let dispatchMemo: { key: string; at: number; value: DispatchSnapshot } | null = null;

/** The dispatch, cached 1 h in memory and rebuilt sooner when a new lab run lands. */
export async function getFieldDispatch(
  cfg: CoinGeckoConfig,
  world: WorldData,
  lab: ExtinctionLabData,
): Promise<DispatchSnapshot> {
  const now = Date.now();
  const [sectors, rwa] = await Promise.all([
    getSectorPulse(cfg).catch((): SectorPulse[] => []), // the dispatch still reads true without sectors
    getRwaData(cfg).catch(() => null), // ...and without First Cities
  ]);
  const value = buildFieldDispatch(world, lab, sectors, now, rwa);
  const key = JSON.stringify([WORLD_CACHE_VERSION, world.generatedAt, lab.generatedAt, rwa?.generatedAt, value.dexChart]);
  if (dispatchMemo && dispatchMemo.key === key && now - dispatchMemo.at < DISPATCH_TTL_MS) return dispatchMemo.value;
  dispatchMemo = { key, at: now, value };
  return value;
}
