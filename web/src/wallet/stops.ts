// Origins wallet stops.
//
// Builds stops 01–11 (plus the stop-00 incubating scene) from a computed WalletLife and the shared
// WorldData. Every stop carries the instant the camera stands on, so the sky above a wallet moment is
// the Solana era that was actually active then (docs/VISION.md §3).
//
// Invariant: the walk only moves forward in time. Stop dates are non-decreasing; a dateless stop
// glides between its dated neighbours, and a dated stop that happened earlier than the previous stop
// holds the camera where it is (its own date stays in the copy).

import type { EraId } from '../../../shared/eras.ts';
import type {
  TokenCategory,
  WalletHabitatSlice,
  WalletHolding,
  WalletLife,
  WorldData,
} from '../../../shared/types.ts';
import type { CreatureKey } from '../art/registry.ts';
import type { WorldCreaturePlacement, WorldFossilPlacement, WorldMomentEffect } from '../world/WorldScene.tsx';
import { NIGHT_PALETTE, type EraPalette } from '../world/palettes.ts';
import { DAY_MS, FOCUS_FRAC, PARALLAX, eraAt, fmtCompactUsd, fmtDateStr, fmtUsd } from '../world/terrain.ts';
import { ERA_CRYPTO_META, SECTOR_NAMES, formatTicker } from '../world/cryptoMeta.ts';
import { PERSONAS } from '../../../shared/personas.ts';

export type WalletGeckoPose = 'walk' | 'hatch' | 'cheer' | 'startled' | 'none';

export interface WalletStop {
  /** '00' … '11'. */
  id: string;
  index: number;
  name: string;
  kicker: string;
  big: string;
  sub: string;
  /** One plain line on what the stop measures, in trading terms (absent when it adds nothing). */
  explain?: string;
  focusTs: number;
  spanDays: number;
  /** Where the gecko stands across the frame (fraction of W); absent = the default framing. */
  focusFrac?: number;
  geckoPose: WalletGeckoPose;
  /** The pinned set piece this stop plays, if any. */
  moment: WorldMomentEffect['kind'] | null;
  paletteOverride?: EraPalette;
  creatures: WorldCreaturePlacement[];
  fossils: WorldFossilPlacement[];
  chips: string[];
  share: boolean;
}

const parseDay = (date: string | undefined | null): number | null => {
  if (!date) return null;
  const ts = Date.parse(`${date}T00:00:00Z`);
  return Number.isFinite(ts) ? ts : null;
};

const clampTs = (ts: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, ts));

const plural = (n: number, one: string, many = `${one}s`): string => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;

export const ERA_COLORS: Record<EraId, string> = {
  hadean: '#ff6a2a',
  'first-life': '#3fc3c9',
  cambrian: '#3fa9f5',
  devonian: '#7a6cff',
  giants: '#5fbf3a',
  asteroid: '#ff4f5e',
  mammals: '#b9a98c',
  'first-cities': '#5a78ff',
  summit: '#ff9a3a',
  'ice-age': '#a9d8f0',
};

export const HABITAT_COLORS: Record<TokenCategory, string> = {
  meme: '#ff9a3a',
  defi: '#3fa9f5',
  bluechip: '#ffd23a',
  infra: '#7dffa0',
  other: '#c8b88c',
};

const HABITAT_NAMES: Record<TokenCategory, string> = {
  meme: 'Meme Plains',
  defi: 'DeFi Reef',
  bluechip: 'Blue-Chip Savanna',
  infra: 'Infra Peaks',
  other: 'Long Tail',
};

export function habitatName(category: TokenCategory): string {
  return HABITAT_NAMES[category];
}

const HABITAT_ORDER: TokenCategory[] = ['meme', 'defi', 'bluechip', 'infra', 'other'];

/** Every habitat lane in a fixed order, including zero-share lanes, so the legend never reshuffles. */
export function habitatLegend(habitats: WalletHabitatSlice[]): WalletHabitatSlice[] {
  const byCategory = new Map(habitats.map((h) => [h.category, h]));
  return HABITAT_ORDER.map(
    (category) =>
      byCategory.get(category) ?? {
        category,
        habitatName: HABITAT_NAMES[category],
        tradeCount: 0,
        sharePct: 0,
      },
  );
}

/**
 * The big number for stop 05 and the share card. 'usd' mode (tokens arrived by transfer, so a % has
 * no cost basis) shows realised dollars; 'pct' mode shows the matched-price return.
 */
export function formatBestTradeBig(trade: WalletLife['bestTrade']): string {
  if (!trade) return 'No summit yet';
  if (trade.roiMode === 'usd') return `+${fmtCompactUsd(Math.max(0, trade.pnlUsd))}`;
  return `+${Math.round(trade.roiPct).toLocaleString('en-US')}%`;
}

/** A worst trade only counts as a loss when it actually lost something. */
export function isCrater(trade: WalletLife['worstTrade']): trade is NonNullable<WalletLife['worstTrade']> {
  return Boolean(trade && (trade.roiPct < 0 || trade.pnlUsd < 0));
}

/** A real asteroid: a loss that is not a scratch (the server flags < $5 or < 5% as minor). */
export function isRealImpact(trade: WalletLife['worstTrade']): boolean {
  return isCrater(trade) && !trade.isMinor;
}

/** The big number for stop 06, with a true minus sign and a clean no-loss fallback. */
export function formatWorstTradeBig(trade: WalletLife['worstTrade']): string {
  if (!isCrater(trade)) return 'Not a single crater';
  const roi = trade.roiPct;
  if (roi <= -10) return `−${Math.abs(Math.round(roi)).toLocaleString('en-US')}%`;
  if (roi < 0) return `−${Number(Math.abs(roi).toFixed(1)).toString()}%`;
  return fmtCompactUsd(-Math.abs(trade.pnlUsd));
}

/** Memecoin prices can sit far below a cent: keep two significant digits instead of $0.0000. */
export function fmtPriceUsd(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n >= 0.01) return fmtUsd(n, n >= 1 ? 2 : 4);
  return `$${Number(n.toPrecision(2)).toFixed(Math.min(20, 1 - Math.floor(Math.log10(n))))}`;
}

/** Human hold time: minutes under an hour, hours under a day, then days. */
export function formatHoldDuration(days: number): string {
  if (!Number.isFinite(days) || days <= 0) return 'under a minute';
  if (days < 1 / 24) return `${Math.max(1, Math.round(days * 24 * 60))} mins`;
  if (days < 1) return `${Math.round(days * 24)} hours`;
  if (days < 10) return `${days.toFixed(1).replace(/\.0$/, '')} days`;
  return `${Math.round(days).toLocaleString('en-US')} days`;
}

/** Month + year for a held stop's own date ("Mar 2023"). */
function fmtMonth(ts: number): string {
  return new Date(ts).toLocaleDateString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
}

function latestTs(world: WorldData): number {
  return world.daily.length ? world.daily[world.daily.length - 1].ts : Date.now();
}

/** The first Asteroid impact at or after the hatch (a pinned key moment, else the era's trough/start). */
function firstImpactAfter(world: WorldData, hatchTs: number): number | null {
  const impact = world.keyMoments.find((k) => k.kind === 'impact' && k.ts >= hatchTs);
  if (impact) return impact.ts;
  for (const era of world.eras) {
    if (era.id !== 'asteroid' || era.endTs < hatchTs) continue;
    return parseDay(era.fieldNotes.troughDate) ?? Math.max(era.startTs, hatchTs);
  }
  return null;
}

/** The species a token was when the wallet met it: its era's creature (docs/CHARACTER.md §5). */
function creatureForEra(eraId: EraId | undefined): CreatureKey {
  switch (eraId) {
    case 'hadean':
    case 'first-life':
      return 'trilobite';
    case 'cambrian':
    case 'devonian':
      return 'jellyfish';
    case 'giants':
    case 'summit':
      return 'grazer';
    default:
      return 'shrew';
  }
}

/** Per-species base scale so a scale of 1 reads as "a normal one" next to the gecko. */
const SPECIES_BASE: Partial<Record<CreatureKey, number>> = { grazer: 0.42, jellyfish: 1.05, trilobite: 1.25, shrew: 1.25 };
const SWIM_DY = 120;
/** Today's herd trails the gecko under the stop copy, so its swimmer hovers low, clear of the headline. */
const HERD_SWIM_DY = 22;

// --- Screen-space layout -------------------------------------------------------------------------
// Creatures beside the gecko are laid out in scene px (the frame the viewer sees), then turned into
// days for the stop's span, so nothing overlaps the gecko or leaves the visible frame on any device.

type Frame = 'desktop' | 'phone';
/** Scene width, scene scale and the gecko's scale per frame (buildViewport / WorldScene). */
const SCENE: Record<Frame, { W: number; sc: number; gecko: number; focusFrac: number; visR: number }> = {
  // visR: the right edge a viewer sees (a 390×844 phone's `slice` crops ~80 scene px a side; the
  // living push-in a little more), less a margin.
  desktop: { W: 1600, sc: 1, gecko: 1.3, focusFrac: FOCUS_FRAC.desktop, visR: 1560 },
  phone: { W: 900, sc: 1.3, gecko: 1.75, focusFrac: FOCUS_FRAC.portrait, visR: 804 },
};
/** The gecko's snout, rig units ahead of its centre (WorldScene GECKO_BOUNDS.right). */
const GECKO_SNOUT = 88;
/** Clear ground between neighbours (scene px × sc). */
const LAYOUT_GAP = 16;
/** Each species' art, viewBox x-extent (left, right) when facing right. */
const ART_X: Partial<Record<CreatureKey, [number, number]>> = {
  shrew: [-74, 56],
  trilobite: [-64, 74],
  jellyfish: [-52, 52],
  grazer: [-176, 158],
};
const artX = (name: CreatureKey, flipX: boolean): [number, number] => {
  const [l, r] = ART_X[name] ?? [-70, 70];
  return flipX ? [-r, -l] : [l, r];
};
/** Days per scene px on a layer (mid-plane sauropods move 0.35× the ground). */
const daysPerPx = (frame: Frame, spanDays: number, name: CreatureKey) =>
  spanDays / SCENE[frame].W / (name === 'grazer' ? PARALLAX.mid : 1);

/** Stop 02 on a phone stands the gecko left of centre, so its first coin fits beside it in 390px. */
const FIRST_FOCUS_FRAC = { desktop: undefined, phone: 0.42 } as const;
const FIRST_SPAN_DAYS = 280;

/** Days ahead of the gecko for the first coin: snout + the creature's own tail + a gap, in scene px. */
function firstCreatureLeadDays(name: CreatureKey, frame: Frame): number {
  const f = SCENE[frame];
  const [left] = artX(name, false);
  const px = GECKO_SNOUT * f.gecko + -left * (SPECIES_BASE[name] ?? 1) * f.sc + LAYOUT_GAP * f.sc;
  return px * daysPerPx(frame, FIRST_SPAN_DAYS, name);
}

/**
 * The first coin, a few steps ahead of the gecko. It carries the stop's own era, not the era at its own
 * instant: WorldScene draws one era per frame, so a creature tagged with the next chapter would vanish.
 */
function buildFirstCreature(life: WalletLife, ts: number, stopEraId: EraId | undefined): WorldCreaturePlacement[] {
  const first = life.firstCreature;
  if (!first) return [];
  const eraId = stopEraId;
  const name = creatureForEra(eraId);
  return [
    {
      id: `first-${first.symbol}`,
      name,
      ts,
      eraId,
      scale: SPECIES_BASE[name] ?? 1,
      dy: name === 'jellyfish' ? SWIM_DY : 0,
      depthPlane: name === 'grazer' ? 'mid' : 'ground',
      label: `${formatTicker(first.symbol)} · your first coin`,
      detail: `${first.name} · bought ${fmtDateStr(first.date)}`,
      metric: first.priceUsd > 0 ? fmtPriceUsd(first.priceUsd) : undefined,
    },
  ];
}

/** One fossil per buried coin (up to 12), laid out under the stop's camera window. */
function buildGraveyardFossils(life: WalletLife, world: WorldData, focusTs: number, spanDays: number): WorldFossilPlacement[] {
  const total = life.graveyard.totalBuried;
  if (total <= 0) return [];
  const count = Math.min(12, total);
  const span = spanDays * DAY_MS;
  const eraId = eraAt(focusTs, world.eras)?.id;
  const out: WorldFossilPlacement[] = [];
  for (let i = 0; i < count; i++) {
    const f = count === 1 ? 0.5 : i / (count - 1);
    const fossil = life.graveyard.fossils[i];
    out.push({
      id: `grave-${i}`,
      kind: i % 2 === 0 ? 'bone' : 'ammonite',
      ts: focusTs + span * (-0.54 + 0.9 * f),
      eraId,
      depth: 54 + ((i * 43) % 142),
      scale: 0.68 + ((i * 17) % 5) * 0.1,
      rotate: ((i * 47) % 64) - 32,
      label: fossil ? `${formatTicker(fossil.symbol)} · dead coin · bought ${fmtDateStr(fossil.boughtDate)}` : undefined,
    });
  }
  return out;
}

/** The Fossil Collector digs: a few bones under its feet. No other persona gets any. */
function buildCollectorFossils(life: WalletLife, world: WorldData, focusTs: number): WorldFossilPlacement[] {
  if (life.persona.primary.id !== 'fossil-collector') return [];
  const eraId = eraAt(focusTs, world.eras)?.id;
  return [
    { id: 'dig-0', kind: 'bone', ts: focusTs - 34 * DAY_MS, eraId, depth: 70, scale: 0.9, rotate: -10 },
    { id: 'dig-1', kind: 'ammonite', ts: focusTs + 26 * DAY_MS, eraId, depth: 120, scale: 0.8, rotate: 18 },
    { id: 'dig-2', kind: 'bone', ts: focusTs + 70 * DAY_MS, eraId, depth: 64, scale: 0.75, rotate: 24 },
  ];
}

/** Money, not animals: stablecoins and fossils are never drawn as living creatures. */
export function livingHoldings(life: WalletLife): WalletHolding[] {
  return life.aliveToday.holdings
    .filter((h) => !h.isStablecoin && !h.isFossil && h.balanceUsd >= 0.01)
    .sort((a, b) => b.balanceUsd - a.balanceUsd);
}

/** Today's living herd: 1 hero + up to 4 accents, species by ecological variety, size by √balance. */
const ALIVE_SPECIES: CreatureKey[] = ['shrew', 'trilobite', 'jellyfish', 'shrew'];
/** A phone frame holds three creatures with clear ground between their pills; desktop holds five. */
const MAX_ALIVE = { desktop: 5, phone: 3 } as const;
/**
 * Stop 10's frame: the gecko stands left of centre and the herd steps ahead of it into the open right
 * of the frame (never back under the desktop story card), the last one just short of Today's fog.
 */
const ALIVE_FRAME: Record<Frame, { spanDays: number; focusFrac: number; size: [number, number] }> = {
  // A tight span keeps the gecko only ~3–4 months before today; the layout itself is in scene px.
  desktop: { spanDays: 220, focusFrac: 0.5, size: [0.5, 0.95] },
  phone: { spanDays: 200, focusFrac: 0.34, size: [0.42, 0.6] },
};
/** Days between the herd's last creature and Today's fog. */
const FOG_MARGIN_DAYS = 8;

interface AliveLayout {
  /** How far before today the gecko stands (ms). */
  backMs: number;
  /** Each creature's offset ahead of the gecko (ms) and its look. */
  items: Array<{ holding: WalletHolding; name: CreatureKey; scale: number; flipX: boolean; aheadMs: number }>;
}

/** Lays the herd out left → right in scene px ahead of the gecko; whoever no longer fits is left out. */
function layoutAlive(life: WalletLife, frame: Frame): AliveLayout {
  const f = SCENE[frame];
  const af = ALIVE_FRAME[frame];
  const living = livingHoldings(life).slice(0, MAX_ALIVE[frame]);
  if (living.length === 0) return { backMs: 0, items: [] };
  const max = living[0].balanceUsd;
  const herdTotal = living.reduce((sum, h) => sum + h.balanceUsd, 0);
  const geckoX = af.focusFrac * f.W;
  let cursor = geckoX + GECKO_SNOUT * f.gecko + LAYOUT_GAP * f.sc;
  let rightmost = cursor;
  const items: AliveLayout['items'] = [];
  living.forEach((holding, i) => {
    // The hero is a giant only when it truly dominates the living herd.
    const name: CreatureKey = i === 0 && holding.balanceUsd / herdTotal >= 0.4 ? 'grazer' : ALIVE_SPECIES[i % ALIVE_SPECIES.length];
    const [lo, hi] = af.size;
    const size = lo + (hi - lo) * Math.sqrt(Math.max(0, holding.balanceUsd / max));
    const scale = size * (SPECIES_BASE[name] ?? 1);
    const flipX = i % 2 === 1;
    const [l, r] = artX(name, flipX);
    const s = scale * f.sc;
    const x = cursor - l * s;
    if (x + r * s > f.visR) return; // no room left in the frame
    cursor = x + r * s + LAYOUT_GAP * f.sc;
    rightmost = Math.max(rightmost, x + r * s);
    items.push({ holding, name, scale, flipX, aheadMs: (x - geckoX) * daysPerPx(frame, af.spanDays, name) * DAY_MS });
  });
  const groundDays = af.spanDays / f.W;
  return { backMs: ((rightmost - geckoX) * groundDays + FOG_MARGIN_DAYS) * DAY_MS, items };
}

function buildAliveCreatures(layout: AliveLayout, world: WorldData, focusTs: number, desktop: boolean): WorldCreaturePlacement[] {
  const eraId = eraAt(focusTs, world.eras)?.id;
  return layout.items.map(({ holding, name, scale, flipX, aheadMs }) => {
    return {
      id: `alive-${holding.address || holding.symbol}`,
      name,
      ts: focusTs + aheadMs,
      eraId,
      scale,
      dy: name === 'jellyfish' ? HERD_SWIM_DY : 0,
      flipX,
      depthPlane: name === 'grazer' ? 'mid' : 'ground',
      label: `${formatTicker(holding.symbol)} · ${holding.name}`,
      // Desktop pills read "$SAMO · $9.3K"; a phone pill is the ticker alone (the value would make it
      // wider than the gap to its neighbour) and the inspect card carries the value instead.
      detail: desktop ? `${fmtPriceUsd(holding.priceUsd)} each` : `${fmtPriceUsd(holding.priceUsd)} each · ${fmtCompactUsd(holding.balanceUsd)}`,
      metric: desktop ? fmtCompactUsd(holding.balanceUsd) : undefined,
    };
  });
}

function aliveSub(life: WalletLife): string {
  const living = livingHoldings(life).length;
  const stable = life.aliveToday.holdings.some((h) => h.isStablecoin && h.balanceUsd >= 0.01);
  if (living === 0) return stable ? 'all in stablecoins · no active tokens' : 'no active tokens yet';
  return `${plural(living, 'active token')}${stable ? ' + stablecoins' : ''}`;
}

/** Stop 00: the incubating scene, before the hatch date is known. */
export function buildIncubatingStop(world: WorldData): WalletStop {
  const now = latestTs(world);
  return {
    id: '00',
    index: 0,
    name: 'Incubating',
    kicker: 'Your egg is',
    big: 'incubating…',
    sub: 'connecting to CoinGecko…',
    focusTs: now - 120 * DAY_MS,
    spanDays: 300,
    geckoPose: 'none',
    moment: null,
    creatures: [],
    fossils: [],
    chips: [],
    share: false,
  };
}

/**
 * Stop 07's comparison: the wallet's bought tokens still trading against Solana's day-30 launch survival.
 * Null when the server could not measure it.
 */
export function survivalBadge(life: WalletLife): { line: string; footnote: string } | null {
  const b = life.survivalBenchmark;
  if (!b || b.tokensBoughtCount <= 0) return null;
  const cohort = b.benchmarkSource === 'launchpads' ? 'Solana 30-day launch avg' : 'Solana launch survival at day 30';
  return {
    line: `Your survival: ${Math.round(b.walletSurvivalPct)}% (${b.tokensStillAliveCount}/${b.tokensBoughtCount} bought tokens still trade) · ${cohort}: ${Math.round(b.solanaDay30AvgPct)}%`,
    footnote: 'Your picks include established coins; the Solana average counts only brand-new launches.',
  };
}

/** Stops 01–11, in story order, on a timeline that never moves backwards. */
export function buildWalletStops(life: WalletLife, world: WorldData, opts: { desktop?: boolean } = {}): WalletStop[] {
  const desktop = opts.desktop ?? true;
  const frame: Frame = desktop ? 'desktop' : 'phone';
  const now = latestTs(world);
  const alive = layoutAlive(life, frame);
  const hatchTs = Math.min(parseDay(life.hatchDate) ?? now, now);
  const clamp = (ts: number | null): number | null => (ts === null ? null : clampTs(ts, hatchTs, now));

  const survivedImpact = life.extinctionsSurvived > 0;
  const impactTs = survivedImpact ? firstImpactAfter(world, hatchTs) : null;
  const bestDate = parseDay(life.bestTrade?.date);
  const worstDate = parseDay(life.worstTrade?.date);
  const diedDate = parseDay(life.graveyard.fossils.find((f) => f.diedDate)?.diedDate);

  // Raw anchors: a number for a dated stop, null for a dateless one (filled by gliding below).
  const raw: Array<number | null> = [
    hatchTs, // 01 hatch
    clamp(parseDay(life.firstCreature?.date)) ?? hatchTs, // 02 first creature
    // 03 eras: the real impact when the wallet lived through one; otherwise it glides, so it never
    // pushes later dated stops forward.
    clamp(impactTs), // 03 eras
    null, // 04 habitat
    clamp(bestDate), // 05 summit
    clamp(worstDate), // 06 asteroid
    clamp(diedDate), // 07 graveyard
    null, // 08 hold time
    null, // 09 species
    now - alive.backMs, // 10 alive today: the gecko a few steps back, its herd ahead up to today
    now, // 11 share card
  ];

  // Glide dateless stops between their dated neighbours, then enforce forward-only time.
  const ts: number[] = [];
  for (let i = 0; i < raw.length; i++) {
    const own = raw[i];
    if (own !== null) {
      ts.push(own);
      continue;
    }
    let p = i - 1;
    while (p >= 0 && raw[p] === null) p--;
    let n = i + 1;
    while (n < raw.length && raw[n] === null) n++;
    const a = p >= 0 ? ts[p] : hatchTs;
    const b = n < raw.length ? (raw[n] as number) : now;
    const f = (i - p) / (n - p);
    ts.push(a + (Math.max(a, b) - a) * f);
  }
  for (let i = 1; i < ts.length; i++) ts[i] = Math.max(ts[i], ts[i - 1]);
  const [tHatch, tFirst, tEras, tHabitat, tBest, tWorst, tGrave, tHold, tSpecies, tAlive, tShare] = ts;

  /** When the camera holds past a stop's own date, keep that date honest in the copy. */
  const heldNote = (own: number | null, at: number) => (own !== null && at - own > 20 * DAY_MS ? ` · ${fmtMonth(own)}` : '');

  const hasTrades = life.habitats.some((h) => h.tradeCount > 0);
  const legend = habitatLegend(life.habitats);
  const primaryHabitat = legend.reduce((best, h) => (h.sharePct > best.sharePct ? h : best), legend[0]);
  // A median of 0 days is real (same-day flips), so it still counts whenever there were trades.
  const hasHolds = Number.isFinite(life.holdStats.medianHoldDays) && life.holdStats.totalTrades > 0;
  const fossilSymbols = life.graveyard.fossils.slice(0, 3).map((f) => formatTicker(f.symbol)).filter(Boolean).join(' · ');
  const firstEra = life.erasSurvived[0];
  const lastEra = life.erasSurvived[life.erasSurvived.length - 1];
  const cycleSpan = firstEra
    ? firstEra === lastEra
      ? ERA_CRYPTO_META[firstEra.eraId].shortLabel
      : `${ERA_CRYPTO_META[firstEra.eraId].shortLabel} to ${ERA_CRYPTO_META[lastEra.eraId].shortLabel}`
    : '';
  const sectorPct = Math.round(primaryHabitat.sharePct);
  const personaDef = PERSONAS.find((p) => p.id === life.persona.primary.id);
  const best = life.bestTrade;
  const worst = life.worstTrade;
  const realImpact = isRealImpact(worst);
  const erasCount = life.erasSurvived.length;

  type StopInput = Partial<WalletStop> & Pick<WalletStop, 'id' | 'name' | 'kicker' | 'big' | 'sub' | 'focusTs' | 'geckoPose'>;
  const stop = (s: StopInput): WalletStop => ({
    index: Number(s.id),
    spanDays: 280,
    moment: null,
    creatures: [],
    fossils: [],
    chips: [],
    share: false,
    ...s,
  });

  const bestSub = (() => {
    if (!best) return 'no winning trade yet';
    const detail = best.roiMode === 'usd' ? 'realised gain' : best.pnlUsd > 0 ? `+${fmtCompactUsd(best.pnlUsd)} realised` : 'realised';
    return `${formatTicker(best.symbol)} · ${best.name} (${detail})${heldNote(bestDate, tBest)}`;
  })();

  const worstSub = (() => {
    if (!isCrater(worst)) return 'no losing trades in your history';
    const what = worst.isMinor ? 'barely a scratch' : worst.isDead ? 'token now dead' : worst.name;
    return `${formatTicker(worst.symbol)} · ${what}${worst.isMinor ? '' : heldNote(worstDate, tWorst)}`;
  })();

  return [
    stop({
      id: '01',
      name: 'The hatch',
      kicker: 'First onchain tx',
      big: fmtDateStr(life.hatchDate),
      sub: `Hatched during the ${ERA_CRYPTO_META[life.hatchEraId].marketName} · ${life.hatchEraName}`,
      explain: 'Your wallet’s first Solana transaction, placed on SOL’s real price chart.',
      focusTs: tHatch,
      spanDays: 300,
      geckoPose: 'hatch',
      moment: 'hatch',
    }),
    stop({
      id: '02',
      name: 'First creature',
      kicker: 'First coin you bought',
      big: life.firstCreature ? formatTicker(life.firstCreature.symbol) : 'Still foraging',
      sub: life.firstCreature
        ? [
            life.firstCreature.priceUsd > 0 ? `Bought at ${fmtPriceUsd(life.firstCreature.priceUsd)}` : `Bought ${fmtDateStr(life.firstCreature.date)}`,
            `${SECTOR_NAMES[life.firstCreature.category]} (${life.firstCreature.name})`,
          ].join(' · ')
        : 'no token buys in your history yet',
      explain: life.firstCreature
        ? 'Your first token purchase on Solana, drawn as a living creature. Tap it for CoinGecko details.'
        : undefined,
      focusTs: tFirst,
      spanDays: FIRST_SPAN_DAYS,
      focusFrac: FIRST_FOCUS_FRAC[frame],
      geckoPose: 'walk',
      // The creature stands just clear of the gecko's snout (screen-space lead), inside the stop's own chapter.
      creatures: buildFirstCreature(
        life,
        Math.min(now, tFirst + firstCreatureLeadDays(creatureForEra(eraAt(tFirst, world.eras)?.id), frame) * DAY_MS),
        eraAt(tFirst, world.eras)?.id,
      ),
    }),
    stop({
      id: '03',
      name: 'Eras you lived',
      kicker: survivedImpact ? 'You survived the crash' : 'Market cycles lived',
      big: plural(erasCount, 'Solana era'),
      sub: survivedImpact
        ? `including ${plural(life.extinctionsSurvived, 'crash', 'crashes')}${cycleSpan ? ` · ${cycleSpan}` : ''}`
        : [cycleSpan, plural(life.daysAlive, 'day')].filter(Boolean).join(' · '),
      explain: 'Every Solana bull run, crash and recovery your wallet lived through.',
      focusTs: tEras,
      spanDays: 320,
      geckoPose: 'walk',
      // Replays the real historical impact the wallet lived through; never for a post-crash hatch.
      moment: survivedImpact ? 'impact' : null,
    }),
    stop({
      id: '04',
      name: 'Your habitat',
      kicker: 'Top trading sector',
      big: hasTrades ? SECTOR_NAMES[primaryHabitat.category] : 'Open country',
      sub: hasTrades ? `${primaryHabitat.habitatName} · ${sectorPct}% of your Solana trades` : 'no trades to group yet',
      explain: 'How your Solana trades split across memecoins, DeFi, blue-chips and long-tail tokens.',
      focusTs: tHabitat,
      spanDays: 300,
      geckoPose: 'walk',
    }),
    stop({
      id: '05',
      name: 'Your summit',
      kicker: 'Best realised trade',
      big: formatBestTradeBig(best),
      sub: bestSub,
      explain: best ? 'Your highest-profit Solana token trade, from CoinGecko wallet PnL.' : undefined,
      focusTs: tBest,
      geckoPose: best ? 'cheer' : 'walk',
      moment: best ? 'summit' : null,
    }),
    stop({
      id: '06',
      name: 'Your asteroid',
      kicker: isCrater(worst) && worst.isMinor ? 'Smallest dip' : 'Biggest loss',
      big: formatWorstTradeBig(worst),
      sub: worstSub,
      explain: isCrater(worst) ? 'Your toughest realised trade on Solana.' : undefined,
      focusTs: tWorst,
      geckoPose: realImpact ? 'startled' : 'walk',
      moment: realImpact ? 'impact' : null,
    }),
    stop({
      id: '07',
      name: 'Your graveyard',
      kicker: 'Dead coins (fossils)',
      big: plural(life.graveyard.totalBuried, 'dead coin'),
      sub:
        life.graveyard.totalBuried > 0
          ? [
              fossilSymbols,
              life.graveyard.diedWithinWeek > 0 ? `${life.graveyard.diedWithinWeek} died within a week of your buy` : '',
            ]
              .filter(Boolean)
              .join(' · ') || 'buried below the surface'
          : 'Zero dead tokens in your history',
      explain: 'Tokens you bought that later died: 95% or more below their high, or under $1k liquidity.',
      focusTs: tGrave,
      spanDays: 320,
      geckoPose: 'walk',
      fossils: buildGraveyardFossils(life, world, tGrave, 320),
    }),
    stop({
      id: '08',
      name: 'Diamond or paper',
      kicker: hasHolds ? 'Typical hold time' : 'Diamond or paper?',
      big: hasHolds ? formatHoldDuration(life.holdStats.medianHoldDays) : 'Still holding',
      sub: hasHolds
        ? `${life.holdStats.diamondLabel} · ${Math.round(life.holdStats.heldOverMonthPct)}% held over 30 days`
        : 'no buy-and-sell pairs to time yet',
      explain: hasHolds ? 'Median time between buying and selling a token on Solana.' : undefined,
      focusTs: tHold,
      geckoPose: 'walk',
    }),
    stop({
      id: '09',
      name: 'Your species',
      kicker: 'Your Solana species',
      big: life.persona.primary.name,
      sub: personaDef?.shareLine ?? '',
      explain: 'Classified by rules over your real trades, holds and market cycles.',
      focusTs: tSpecies,
      geckoPose: 'none',
      fossils: buildCollectorFossils(life, world, tSpecies),
      chips: life.persona.traits.map((trait) => trait.label),
    }),
    stop({
      id: '10',
      name: 'Alive today',
      kicker: 'Live wallet holdings',
      big: fmtUsd(life.aliveToday.totalValueUsd),
      sub: aliveSub(life),
      explain: 'Your current Solana tokens, sized by USD value. Tap any $TICKER to inspect it.',
      focusTs: tAlive,
      spanDays: ALIVE_FRAME[frame].spanDays,
      focusFrac: ALIVE_FRAME[frame].focusFrac,
      geckoPose: 'walk',
      creatures: buildAliveCreatures(alive, world, tAlive, desktop),
    }),
    stop({
      id: '11',
      name: 'Share card',
      kicker: 'Your walk, on one card',
      big: life.persona.primary.name,
      sub: `${plural(life.daysAlive, 'day')}, from ${fmtDateStr(life.hatchDate)} to today`,
      focusTs: tShare,
      spanDays: 260,
      geckoPose: 'none',
      paletteOverride: NIGHT_PALETTE,
      share: true,
    }),
  ];
}
