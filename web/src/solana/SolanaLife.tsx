// Origins SolanaLife — Solana's life, walked as a chapter film that stops on its milestones.
//
// The walk is a short list of stops built from the live eras and key moments (the hatch, the
// all-time low, each era's story, the asteroid impacts, the summits, today). Moving to a stop glides
// the camera over the real ground for about a second, then holds; a stop with a set piece (hatch,
// impact, summit) plays it once on arrival. Desktop snaps one screen of scroll per stop; keys and the
// bottom-left stepper step too. Portrait taps between the same stops.
//
// HUD: top-left brand + Solana's life | Extinction Lab | Your wallet switch + sound; top-right the corner label; upper-left
// the story card for the stop; bottom-left the stepper; bottom-right the three tool pills.

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import {
  WorldScene,
  type HudObstacle,
  type WorldCreaturePlacement,
  type WorldFossilPlacement,
  type WorldMomentEffect,
  type WorldRuleOverlays,
  type WorldSceneProps,
} from '../world/WorldScene.tsx';
import { StoryStepper, useMomentClock, useWheelStep } from '../world/StoryStepper.tsx';
import { useViewport } from '../hooks/useViewport.ts';
import { FieldNotesDrawer } from './FieldNotesDrawer.tsx';
import { ShowRulesPanel } from './ShowRulesPanel.tsx';
import { IntroSequence } from './IntroSequence.tsx';
import {
  DAY_MS,
  PARALLAX,
  buildPriceSampler,
  cellHash,
  dayNumber,
  eraAt,
  fmtCompactUsd,
  fmtDate,
  fmtDateStr,
  fmtPct,
  fmtUsd,
} from '../world/terrain.ts';
import { ERA_THRESHOLDS, collectKeyMoments, computeRuleOverlays, detectEras, type EraId } from '../../../shared/eras.ts';
import type { CreatureKind, DetectedEra, EcosystemCreature, EraThresholds, KeyMoment, WorldData } from '../../../shared/types.ts';
import { sound } from '../anim/index.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { ERA_CRYPTO_META } from '../world/cryptoMeta.ts';
import { PALETTES } from '../world/palettes.ts';

export interface SolanaLifeProps {
  world: WorldData;
  /** Switch to another top-level view (the Extinction Lab or your wallet). */
  onNavigate: (mode: AppMode) => void;
  /** Returning from Wallet mode: skip the intro and land straight on the life. */
  skipIntro?: boolean;
}

const clamp = (v: number, lo: number, hi: number) => (v < lo ? lo : v > hi ? hi : v);
const tsOf = (date: string) => Date.parse(`${date}T00:00:00Z`);

// --- The cast: ecological placement and sizing -----------------------------------------------

/** Species-capped √marketCap scale ranges (gecko units). */
const SCALE_RANGE: Record<CreatureKind, [number, number]> = {
  grazer: [0.42, 0.72],
  jellyfish: [0.55, 1.05],
  trilobite: [0.55, 0.85],
  shrew: [0.55, 0.95],
};
const CAST_PER_CHAPTER = 4; // 1 hero + 3 accents
/** Least spacing between two creatures of one chapter. */
const MIN_GAP_DAYS = 30;
/** No creature stands closer than this to a stop's focus (days ahead / behind): none touches the gecko. */
const GECKO_CLEAR = { ahead: 42, behind: 32 } as const;
/** No creature stands this close (days) to an impact point or the ATH flag. */
const SET_PIECE_CLEAR_DAYS = 38;
/** The frame around a stop (days): ~60% of it behind the gecko, ~40% ahead. */
const FRAME_DAYS: [number, number] = [-150, 105];
/** Where a creature stands relative to a chapter's stop when its birth date is out of frame: ahead first. */
const SLOT_OFFSETS_DAYS = [56, 92, -60, -104, 128, -140, 74];
/** The hero (the chapter's biggest living token) reads a size up from the accents. */
const HERO_BOOST = 1.18;

/** The species a token is drawn as in a chapter: matched to the chapter, never a sauropod outside the Age of giants. */
function speciesFor(c: EcosystemCreature, eraId: string, seed: number): CreatureKind {
  switch (eraId) {
    case 'first-life':
    case 'cambrian':
      if (c.creatureKind === 'jellyfish' || c.creatureKind === 'trilobite') return c.creatureKind;
      return seed < 0.5 ? 'jellyfish' : 'trilobite';
    case 'giants':
      return 'grazer';
    case 'mammals':
    case 'first-cities':
    case 'ice-age':
      return 'shrew';
    default:
      return c.creatureKind === 'grazer' || c.creatureKind === 'jellyfish' ? 'shrew' : c.creatureKind;
  }
}

/** Spread `items` over their real dates: biggest first, never closer than `gapDays`, at most `max`. */
function pickSpread<T extends { ts: number; weight: number }>(items: T[], max: number, gapDays: number): T[] {
  const picked: T[] = [];
  for (const it of [...items].sort((a, b) => b.weight - a.weight)) {
    if (picked.length >= max) break;
    if (picked.every((p) => Math.abs(p.ts - it.ts) >= gapDays * DAY_MS)) picked.push(it);
  }
  return picked;
}

function chapterBounds(era: DetectedEra, eras: DetectedEra[]): [number, number] {
  const i = eras.indexOf(era);
  return [era.startTs, eras[i + 1]?.startTs ?? era.endTs];
}

/** Whether an offset from a stop's focus (ms, + is ahead) keeps a creature clear of the gecko. */
const clearOfGecko = (dMs: number) => dMs >= GECKO_CLEAR.ahead * DAY_MS || dMs <= -GECKO_CLEAR.behind * DAY_MS;

/** A set piece's scene-px lead ahead of the gecko, in days at that set piece's span. */
function setPieceLeadDays(leadPx: number, spanDays: number, desktop: boolean): number {
  const W = desktop ? 1600 : 900;
  const sc = desktop ? 1 : 1.3;
  return (leadPx * sc * spanFor(spanDays, desktop)) / W;
}

/** Placement ids are per chapter (one token can live through several); this recovers the coin id. */
const coinIdOf = (placementId: string) => placementId.slice(placementId.indexOf(':') + 1);

/**
 * Each chapter's census: the living tokens present during it (born before its end). Tokens born inside
 * the chapter come first, then the biggest earlier tokens still alive in that era. At most 1 hero + 3
 * accents, at least 42 days ahead of / 32 behind every stop's focus (so none touches the gecko) and
 * 38 days from every impact point and the ATH flag, in frame of the chapter's stops, with species
 * matched to the chapter.
 */
function buildCast(world: WorldData, eras: DetectedEra[], keyMoments: KeyMoment[], latestTs: number, desktop: boolean): WorldCreaturePlacement[] {
  const alive = world.creatures
    .filter((c) => !c.isFossil && c.bornDate && c.marketCapUsd > 0)
    .map((c) => ({ c, born: tsOf(c.bornDate!) }))
    .sort((x, y) => y.c.marketCapUsd - x.c.marketCapUsd);
  const maxMc = Math.max(1, ...alive.map((x) => x.c.marketCapUsd));
  const stopTs = keyMoments.filter((m) => STOP_MOMENTS.has(m.kind)).map((m) => m.ts);
  stopTs.push(latestTs);
  // Where the set pieces land: each meteor strikes ahead of the gecko; the ATH flag stands ahead of it.
  const athMoment = keyMoments.filter((m) => m.kind === 'summit').reduce<KeyMoment | null>((a, m) => (!a || m.price > a.price ? m : a), null);
  const setPiecePts = [
    ...keyMoments.filter((m) => m.kind === 'impact').map((m) => m.ts + setPieceLeadDays(300, SET_PIECE_SPAN.impact, desktop) * DAY_MS),
    ...(athMoment ? [athMoment.ts + setPieceLeadDays(158, SET_PIECE_SPAN.summit, desktop) * DAY_MS] : []),
  ];

  const out: WorldCreaturePlacement[] = [];
  for (const era of eras) {
    if (era.id === 'hadean') continue;
    const [a, b] = chapterBounds(era, eras);
    const lo = a + 2 * DAY_MS;
    const hi = b - 2 * DAY_MS;
    if (hi <= lo) continue;
    const anchors = stopTs.filter((t) => t >= a && t < b);
    if (anchors.length === 0) anchors.push((a + b) / 2); // the era's own rest stop centres on its cast
    // Sauropods stand on the mid ridge (0.35× parallax): a world-day there moves 0.35× as far on
    // screen, so their clearances and slots are measured in screen days.
    const k = era.id === 'giants' ? PARALLAX.mid : 1;
    const inFrame = (ts: number) => anchors.some((t) => (ts - t) * k >= FRAME_DAYS[0] * DAY_MS && (ts - t) * k <= FRAME_DAYS[1] * DAY_MS);
    const slots = anchors.flatMap((t) => SLOT_OFFSETS_DAYS.map((d) => t + (d / k) * DAY_MS)).filter((t) => t >= lo && t <= hi);

    const picked: Array<{ c: EcosystemCreature; ts: number; born: number }> = [];
    const free = (ts: number) =>
      ts >= lo &&
      ts <= hi &&
      stopTs.every((t) => clearOfGecko((ts - t) * k)) &&
      setPiecePts.every((t) => Math.abs(ts - t) * k >= SET_PIECE_CLEAR_DAYS * DAY_MS) &&
      picked.every((p) => Math.abs(p.ts - ts) * k >= MIN_GAP_DAYS * DAY_MS);
    const place = (born: number | null): number | null => {
      const tries: number[] = [];
      if (born !== null && inFrame(born)) {
        tries.push(born);
        // Born right where the gecko stands: step it just clear of the stop, ahead first.
        const near = stopTs.find((t) => !clearOfGecko((born - t) * k));
        if (near !== undefined) tries.push(near + ((GECKO_CLEAR.ahead * 1.15) / k) * DAY_MS, near - ((GECKO_CLEAR.behind * 1.15) / k) * DAY_MS);
      }
      tries.push(...slots);
      return tries.find(free) ?? null;
    };

    const natives = alive.filter((x) => x.born >= a && x.born < b);
    const elders = alive.filter((x) => x.born < a);
    for (const { c, born } of [...natives, ...elders]) {
      if (picked.length >= CAST_PER_CHAPTER) break;
      const ts = place(born >= a ? born : null);
      if (ts !== null) picked.push({ c, ts, born });
    }

    picked.forEach(({ c, ts, born }, k) => {
      const h = cellHash(ts / DAY_MS, c.id.length * 131);
      const kind = speciesFor(c, era.id, h);
      const [slo, shi] = SCALE_RANGE[kind];
      const base = slo + (shi - slo) * Math.sqrt(c.marketCapUsd / maxMc);
      const scale = k === 0 ? shi * HERO_BOOST : base;
      const bornEra = eraAt(born, eras);
      out.push({
        id: `${era.id}:${c.id}`,
        name: kind,
        ts,
        eraId: era.id,
        scale,
        dy: kind === 'jellyfish' ? 120 + 90 * h : 0,
        depthPlane: kind === 'grazer' ? 'mid' : 'ground',
        flipX: h > 0.5,
        label: `${c.symbol.toUpperCase()} · ${c.name}`,
        detail: `Born ${fmtDateStr(c.bornDate!)}${bornEra ? ` · ${bornEra.earthEra}` : ''}`,
        metric: `${fmtCompactUsd(c.marketCapUsd)} market cap`,
      });
    });
  }
  return out;
}

function buildFossilBeds(world: WorldData, eras: DetectedEra[]): WorldFossilPlacement[] {
  const dated = world.fossils.filter((f) => f.bornDate);
  const byEra = new Map<DetectedEra, Array<{ f: EcosystemCreature; ts: number; weight: number }>>();
  for (const f of dated) {
    const ts = tsOf(f.bornDate!);
    const era = eraAt(ts, eras);
    if (!era) continue;
    const list = byEra.get(era) ?? [];
    list.push({ f, ts, weight: f.athUsd || 1 });
    byEra.set(era, list);
  }
  const out: WorldFossilPlacement[] = [];
  for (const [era, list] of byEra) {
    for (const { f, ts } of pickSpread(list, 4, 30)) {
      const h = cellHash(ts / DAY_MS, 0x5f);
      out.push({
        id: `fossil-${f.id}`,
        kind: h > 0.5 ? 'ammonite' : 'bone',
        ts,
        eraId: era.id,
        depth: 70 + 130 * cellHash(ts / DAY_MS, 0x60),
        scale: 0.8 + 0.4 * h,
        rotate: -30 + 60 * cellHash(ts / DAY_MS, 0x61),
        label: `${f.symbol.toUpperCase()} · fossil`,
      });
    }
  }
  return out;
}

// --- Milestones: the stops Solana's life walks between and holds on ------------------------------

type SetPiece = WorldMomentEffect['kind'];

interface Milestone {
  /** Unique per stop and date, so a re-cut era (Show the rules) replays its set piece. */
  key: string;
  ts: number;
  spanDays: number;
  era: DetectedEra;
  /** Short name for the stepper ("The hatch", "Cambrian explosion", "Today"). */
  name: string;
  /** A year range for an era stop, the day for a moment. */
  when: string;
  big: string;
  label: string;
  body: string;
  setPiece: SetPiece | null;
  /** Lowers the horizon (scene px) for a low-angle shot. */
  horizon: number;
  today: boolean;
  /** The stop's own price (e.g. the official ATH), shown in the corner HUD while holding on it. */
  hudPrice?: number;
}

/** What the art shows in each era, said once in plain words. */
const ERA_SCENE: Partial<Record<EraId, string>> = {
  'first-life': 'The lava cools into Solana’s ground.',
  cambrian: 'The reef fills with early Solana tokens. Tap any creature to inspect its CoinGecko data.',
  giants: 'Sauropods graze the high ground: the biggest tokens of the cycle.',
  asteroid: 'Dead tokens settle into the strata as fossils.',
  mammals: 'A new wave of tokens repopulates the ground.',
  'ice-age': 'Snowfall follows real 30-day volatility.',
};
const ORDINAL = ['First', 'Second', 'Third', 'Fourth', 'Fifth'];
const STOP_MOMENTS = new Set<KeyMoment['kind']>(['first-price', 'atl', 'impact', 'summit']);
/**
 * Kurzgesagt shot variety (days of horizon, desktop framing; a phone frames ~13% tighter): wide
 * panoramas open and close the film, the hatch is an intimate close-up, the impact a low-angle shot
 * whose sky dominates, and the ATH summit cranes out to reveal the whole mountain.
 */
const SHOT = { wide: 760, establishing: 380, close: 210, peak: 420 } as const;
const SET_PIECE_SPAN: Record<SetPiece, number> = { hatch: 75, impact: 260, summit: 150 };
/** The ATH crane-out: the span widens to this while the camera rises, so the full peak reads. */
const SUMMIT_REVEAL_SPAN = 500;
/** The impact's low angle: the ground drops this far (scene px) so the meteor's sky towers. */
const IMPACT_HORIZON = { desktop: 70, portrait: 120 } as const;
/** Phone framing: ~13% tighter, except the hatch close-up, which is already as tight as it goes. */
const spanFor = (days: number, desktop: boolean) => (desktop || days <= SET_PIECE_SPAN.hatch ? days : Math.round(days * 0.87));

const sentence = (s: string) => (/[.!?]$/.test(s) ? s : `${s}.`);
const pad2 = (n: number) => String(n).padStart(2, '0');

function yearRange(t0: number, t1: number): string {
  const a = new Date(t0).getUTCFullYear();
  const b = new Date(t1).getUTCFullYear();
  return a === b ? String(a) : `${a}–${b}`;
}

/**
 * Where an era's own stop rests: the focus that puts the most of its cast in frame ahead of the
 * gecko without standing on one; mid-era when it has no cast.
 */
function eraRestTs(t0: number, t1: number, cast: WorldCreaturePlacement[], spanDays: number): number {
  const margin = Math.min(30 * DAY_MS, (t1 - t0) / 4);
  const lo = t0 + margin;
  const hi = t1 - margin;
  const mid = (t0 + t1) / 2;
  const inEra = cast.filter((c) => c.ts >= t0 && c.ts <= t1);
  if (inEra.length === 0 || hi <= lo) return mid;
  const span = spanDays * DAY_MS;
  let best = mid;
  let bestScore = -Infinity;
  for (let k = 0; k <= 40; k++) {
    const f = lo + ((hi - lo) * k) / 40;
    let score = 0;
    for (const c of inEra) {
      if (!clearOfGecko(c.ts - f)) score -= 2;
      else if (c.ts > f - 0.55 * span && c.ts < f + 0.36 * span) score += 1;
    }
    score -= Math.abs(f - mid) / (t1 - t0); // ties go to the middle of the era
    if (score > bestScore) {
      bestScore = score;
      best = f;
    }
  }
  return best;
}

/** The walk's stops, all worded from the live eras, key moments and price: nothing is hardcoded. */
function buildMilestones(
  world: WorldData,
  eras: DetectedEra[],
  keyMoments: KeyMoment[],
  cast: WorldCreaturePlacement[],
  o: { desktop: boolean; windowDays: number; priceAt: (ts: number) => number; genesisTs: number; latestTs: number },
): Milestone[] {
  const span = (days: number) => spanFor(days, o.desktop);
  const out: Milestone[] = [];
  const atl = world.atl.price;
  // Counted across every chapter, so a Rules re-cut never produces two "First impact" stops.
  let impacts = 0;

  eras.forEach((era, i) => {
    const end = eras[i + 1]?.startTs ?? era.endTs;
    const isLast = i === eras.length - 1;
    const scene = ERA_SCENE[era.id] ?? '';
    const moments = keyMoments
      .filter((m) => STOP_MOMENTS.has(m.kind) && m.ts >= era.startTs && (m.ts < end || (isLast && m.ts <= end)))
      .sort((a, b) => a.ts - b.ts);

    if (moments.length === 0) {
      const hero = era.fieldNotes.heroStat;
      out.push({
        key: `era-${era.id}-${era.startDate}`,
        ts: era.id === 'hadean' ? era.startTs : eraRestTs(era.startTs, end, cast, span(SHOT.establishing)),
        spanDays: span(era.id === 'hadean' ? SHOT.wide : SHOT.establishing),
        era,
        name: era.earthEra,
        when: yearRange(era.startTs, end),
        big: hero.value,
        label: hero.label,
        body:
          era.id === 'hadean'
            ? `Solana’s mainnet launches on ${fmtDateStr(world.genesisDate)} into a molten world with no market yet.`
            : `${sentence(era.triggerReason)} ${scene}`.trim(),
        setPiece: null,
        horizon: 0,
        today: false,
      });
      return;
    }

    for (const m of moments) {
      const date = fmtDateStr(m.date);
      const base = { key: `${m.kind}-${m.date}`, ts: m.ts, era, when: date, today: false, spanDays: span(SHOT.close), setPiece: null, horizon: 0, hudPrice: m.price };
      if (m.kind === 'first-price') {
        out.push({
          ...base,
          spanDays: span(SET_PIECE_SPAN.hatch),
          setPiece: 'hatch',
          name: 'The hatch',
          big: fmtUsd(m.price),
          label: 'first price · life hatches',
          body: `On ${date}, SOL prints its first price at ${fmtUsd(m.price)}. The lava cools into Solana’s ground.`,
        });
      } else if (m.kind === 'atl') {
        const intraday = world.atl.date === m.date && world.atl.basis === 'intraday';
        out.push({
          ...base,
          name: 'All-time low',
          big: fmtUsd(m.price),
          label: 'all-time low',
          body: `On ${date}, SOL touches ${fmtUsd(m.price)}${intraday ? ' intraday' : ''}: the deepest valley of its whole history.`,
        });
      } else if (m.kind === 'summit') {
        const isAth = m.date === world.ath.date;
        const intraday = isAth && world.ath.basis === 'intraday';
        const mult = atl > 0 ? Math.round(m.price / atl).toLocaleString('en-US') : '—';
        out.push({
          ...base,
          spanDays: span(isAth ? SET_PIECE_SPAN.summit : SHOT.peak),
          setPiece: isAth ? 'summit' : null,
          name: isAth ? 'All-time high' : m.label,
          big: fmtUsd(m.price),
          label: isAth ? 'all-time high' : m.label.toLowerCase(),
          body: isAth
            ? `On ${date}, Solana sets a new all-time high of ${fmtUsd(m.price)}${intraday ? ' intraday' : ''}. The gecko plants a flag on the summit.`
            : `On ${date}, SOL peaks at ${fmtUsd(m.price)}: ${mult}× its ${fmtUsd(atl)} low. ${scene}`.trim(),
        });
      } else if (m.kind === 'impact') {
        const from = m.startDate ? o.priceAt(tsOf(m.startDate)) : NaN;
        const drop = m.dropPct ?? (from > 0 ? (1 - m.price / from) * 100 : NaN);
        const days = Math.round(o.windowDays);
        const nth = ORDINAL[impacts] ?? `Impact ${impacts + 1}`;
        out.push({
          ...base,
          spanDays: span(SET_PIECE_SPAN.impact),
          horizon: o.desktop ? IMPACT_HORIZON.desktop : IMPACT_HORIZON.portrait,
          setPiece: 'impact',
          name: `${nth} impact`,
          big: Number.isFinite(drop) ? `−${drop.toFixed(1)}%` : '—',
          label: `in ${days} days`,
          body:
            impacts === 0
              ? `First mass-extinction shock: SOL falls from ${fmtUsd(from)} to ${fmtUsd(m.price)} in ${days} days.`
              : `A ${nth.toLowerCase()} ${days}-day collapse drags SOL from ${fmtUsd(from)} to ${fmtUsd(m.price)}. ${scene}`.trim(),
        });
        impacts++;
      }
    }
  });

  const last = eraAt(o.latestTs, eras);
  if (last) {
    const live = world.livePrice;
    out.push({
      key: `today-${world.latestDate}`,
      ts: o.latestTs,
      spanDays: span(SHOT.wide),
      era: last,
      name: 'Today',
      when: fmtDate(o.latestTs),
      big: fmtUsd(live.usd),
      label: `SOL today · ${fmtPct(live.change24hPct)} in 24h`,
      body: `Day ${dayNumber(o.latestTs, o.genesisTs).toLocaleString('en-US')}. Ahead is fog: the unwritten future. Now drop your own egg onto this ground.`,
      setPiece: null,
      horizon: 0,
      today: true,
    });
  }
  // Never the same shot twice in a row: a plain stop framed like its neighbour is pushed wider or tighter.
  for (let i = 1; i < out.length; i++) {
    const a = out[i - 1];
    const b = out[i];
    if (b.setPiece || b.horizon !== a.horizon || Math.abs(b.spanDays - a.spanDays) / a.spanDays >= 0.2) continue;
    b.spanDays = Math.round(b.spanDays * (b.spanDays >= span(SHOT.establishing) ? 0.7 : 1.4));
  }
  return out;
}

// --- The camera: glide between stops, then hold -------------------------------------------------

/** Glide length: ~0.95s for a short hop, up to ~1.2s across a long era. */
const GLIDE_MS = 950;
const GLIDE_MS_EXTRA = 250;
/** How far (days) the camera pulls wide mid-glide on a long walk. */
const GLIDE_WIDEN_MAX = 220;
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

interface Camera {
  focusTs: number;
  spanDays: number;
  /** Horizon drop (scene px), eased between stops like the span. */
  horizon: number;
  /** Ground travelled (scene px), so the gecko's gait matches the glide. */
  walked: number;
  facing: 1 | -1;
  /** Scene px per second (wind, particles). */
  v: number;
  /** Glide progress 0..1 (1 while holding). */
  t: number;
  /** The stop the camera is holding on, or null mid-glide. */
  arrived: string | null;
}

/** The chapter wipe's opaque band crosses the frame's middle this long after it starts (0.6s sweep). */
const WIPE_PEAK_MS = 300;

/**
 * Glides the camera to `to` (eased, rAF) and reports when it holds there. `holdSpan` overrides the
 * held span (the summit crane-out), and the next glide starts from it, so leaving never jumps.
 * `onCrossSoon` fires WIPE_PEAK_MS before the focus crosses each of `boundaries`, so a chapter wipe's
 * opaque peak lands exactly on the terrain's colour handoff.
 */
function useGlide(
  to: Milestone,
  sceneW: number,
  reducedMotion: boolean,
  holdSpan: number | undefined,
  boundaries: number[],
  onCrossSoon: (boundaryTs: number, forward: boolean) => void,
): Camera {
  const camRef = useRef<Camera>({ focusTs: to.ts, spanDays: to.spanDays, horizon: to.horizon, walked: 0, facing: 1, v: 0, t: 1, arrived: to.key });
  const [cam, setCam] = useState<Camera>(camRef.current);
  const crossRef = useRef(onCrossSoon);
  crossRef.current = onCrossSoon;
  const boundsRef = useRef(boundaries);
  boundsRef.current = boundaries;

  // Holding with an override (the crane-out): the next glide leaves from the span on screen.
  if (holdSpan !== undefined && camRef.current.arrived === to.key && camRef.current.spanDays !== holdSpan) {
    camRef.current = { ...camRef.current, spanDays: holdSpan };
  }

  useEffect(() => {
    const from = camRef.current;
    const days = Math.abs(to.ts - from.focusTs) / DAY_MS;
    const commit = (c: Camera) => {
      camRef.current = c;
      setCam(c);
    };
    if (reducedMotion || (days < 0.5 && Math.abs(to.spanDays - from.spanDays) < 1 && Math.abs(to.horizon - from.horizon) < 1)) {
      commit({ ...from, focusTs: to.ts, spanDays: to.spanDays, horizon: to.horizon, v: 0, t: 1, arrived: to.key });
      return;
    }
    const duration = GLIDE_MS + Math.min(GLIDE_MS_EXTRA, days * 0.3);
    const widen = Math.min(GLIDE_WIDEN_MAX, days * 0.35);
    const facing: 1 | -1 = days < 0.5 ? from.facing : to.ts > from.focusTs ? 1 : -1;
    const focusAt = (t: number) => from.focusTs + (to.ts - from.focusTs) * easeInOut(t);

    // Schedule a wipe for every chapter boundary the glide crosses (bisection on the eased path).
    const timers: number[] = [];
    const forward = to.ts > from.focusTs;
    for (const bTs of boundsRef.current) {
      if (!(forward ? from.focusTs < bTs && to.ts >= bTs : from.focusTs >= bTs && to.ts < bTs)) continue;
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        if (forward ? focusAt(mid) < bTs : focusAt(mid) >= bTs) lo = mid;
        else hi = mid;
      }
      timers.push(window.setTimeout(() => crossRef.current(bTs, forward), Math.max(0, hi * duration - WIPE_PEAK_MS)));
    }

    let raf = 0;
    let start = 0;
    let lastNow = 0;
    let lastTs = from.focusTs;
    let walked = from.walked;
    const tick = (now: number) => {
      if (!start) start = lastNow = now;
      const t = Math.min(1, (now - start) / duration);
      const e = easeInOut(t);
      const focusTs = focusAt(t);
      const spanDays = from.spanDays + (to.spanDays - from.spanDays) * e + widen * Math.sin(Math.PI * t);
      const horizon = from.horizon + (to.horizon - from.horizon) * e;
      const dPx = ((focusTs - lastTs) / DAY_MS) * (sceneW / spanDays);
      const dt = (now - lastNow) / 1000;
      walked += Math.abs(dPx);
      lastTs = focusTs;
      lastNow = now;
      commit({ focusTs, spanDays, horizon, walked, facing, v: t < 1 && dt > 0 ? dPx / dt : 0, t, arrived: t >= 1 ? to.key : null });
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [to.key, to.ts, to.spanDays, to.horizon, sceneW, reducedMotion]);

  return holdSpan !== undefined && cam.arrived === to.key ? { ...cam, spanDays: holdSpan } : cam;
}

// --- The life ------------------------------------------------------------------------------------

interface Inspecting {
  c: WorldCreaturePlacement;
  x: number;
  y: number;
}

export function SolanaLife({ world, onNavigate, skipIntro = false }: SolanaLifeProps) {
  const onSwitchWallet = useCallback(() => onNavigate('wallet'), [onNavigate]);
  const onLab = useCallback(() => onNavigate('lab'), [onNavigate]);
  const { desktop, reducedMotion } = useViewport();

  const [showIntro, setShowIntro] = useState(!skipIntro);
  const [rulesOn, setRulesOn] = useState(false);
  const [fieldNotesOpen, setFieldNotesOpen] = useState(false);
  const [thresholds, setThresholds] = useState<EraThresholds>({ ...ERA_THRESHOLDS });
  const [muted, setMutedState] = useState(sound.isMuted());
  const [inspecting, setInspecting] = useState<Inspecting | null>(null);

  useEffect(() => sound.onMuteChange(setMutedState), []);

  const genesisTs = tsOf(world.genesisDate);
  const latestTs = world.daily.length ? world.daily[world.daily.length - 1].ts : genesisTs + DAY_MS;
  const firstDailyTs = world.daily[0]?.ts ?? genesisTs;
  const priceAt = useMemo(() => buildPriceSampler(world.daily), [world.daily]);

  // Show the rules: re-cut the eras live, with the one ATH/ATL the whole app uses.
  const eras = useMemo(
    () =>
      rulesOn
        ? detectEras(world.daily, thresholds, world.creatures, { ath: world.ath, atl: world.atl })
        : world.eras,
    [rulesOn, thresholds, world],
  );
  const keyMoments = useMemo(() => (rulesOn ? collectKeyMoments(eras) : world.keyMoments), [rulesOn, eras, world.keyMoments]);
  const overlays = useMemo(
    () => (rulesOn ? computeRuleOverlays(world.daily, thresholds) : null),
    [rulesOn, thresholds, world.daily],
  );
  const ruleOverlays: WorldRuleOverlays | undefined =
    rulesOn && overlays ? { enabled: true, overlays, thresholds } : undefined;

  const cast = useMemo(() => buildCast(world, eras, keyMoments, latestTs, desktop), [world, eras, keyMoments, latestTs, desktop]);
  const fossilBeds = useMemo(() => buildFossilBeds(world, eras), [world, eras]);
  const creatureById = useMemo(() => new Map(world.creatures.map((c) => [c.id, c])), [world.creatures]);

  const milestones = useMemo(
    () =>
      buildMilestones(world, eras, keyMoments, cast, {
        desktop,
        windowDays: thresholds.asteroidWindowDays,
        priceAt,
        genesisTs,
        latestTs,
      }),
    [world, eras, keyMoments, cast, desktop, thresholds.asteroidWindowDays, priceAt, genesisTs, latestTs],
  );
  const count = milestones.length;
  const [active, setActive] = useState(0);
  const index = clamp(active, 0, count - 1);
  const stop = milestones[index];

  // ---- chapter wipe: a soft gradient band sweeps the frame as the camera crosses into a chapter ----
  // Timed off the glide itself (useGlide), so its opaque peak covers the terrain's colour handoff.
  const [wipe, setWipe] = useState<{ n: number; a: string; b: string } | null>(null);
  const boundaries = useMemo(() => eras.slice(1).map((e) => e.startTs), [eras]);
  const onCrossSoon = useCallback(
    (bTs: number, forward: boolean) => {
      const into = eraAt(forward ? bTs : bTs - 1, eras);
      if (!into) return;
      const sky = PALETTES[into.id].sky;
      setWipe((w) => ({ n: (w?.n ?? 0) + 1, a: sky[1], b: sky[2] }));
    },
    [eras],
  );

  // ---- the camera glides to the stop, then holds; a set piece plays once on arrival -----------
  // The ATH summit cranes out: while it plays, the held span widens to reveal the whole mountain.
  const [craneSpan, setCraneSpan] = useState<number | undefined>(undefined);
  const cam = useGlide(stop, desktop ? 1600 : 900, reducedMotion, craneSpan, boundaries, onCrossSoon);
  const arrived = cam.arrived === stop.key;
  const momentKind = arrived ? stop.setPiece : null;
  const momentP = useMomentClock(momentKind ? stop.key : null, momentKind, reducedMotion);
  const momentEffect: WorldMomentEffect | null = momentKind ? { kind: momentKind, progress: momentP, ts: stop.ts } : null;
  const reveal = momentKind === 'summit' ? easeInOut(clamp(momentP / 0.7, 0, 1)) : null;
  const nextCrane = reveal === null ? undefined : stop.spanDays + (spanFor(SUMMIT_REVEAL_SPAN, desktop) - stop.spanDays) * reveal;
  useEffect(() => setCraneSpan(nextCrane), [nextCrane]);

  const era = eraAt(cam.focusTs, eras);

  // ---- the story card follows the camera's live chapter: it swaps to the new stop the moment the
  // camera crosses into that stop's chapter (under the wipe), never ahead of the terrain.
  const [cardKey, setCardKey] = useState(stop.key);
  useEffect(() => {
    if (arrived || era?.id === stop.era.id) setCardKey(stop.key);
  }, [arrived, era?.id, stop.era.id, stop.key]);
  const cardIndex = Math.max(0, milestones.findIndex((m) => m.key === cardKey));
  const card = milestones.find((m) => m.key === cardKey) ?? stop;

  // Settle into the chapter's own palette at both ends of a glide (and while holding), so a stop that
  // sits just before an era boundary never holds a half-blended mud.
  const paletteHold = arrived ? 1 : clamp(Math.max(1 - cam.t / 0.18, (cam.t - 0.82) / 0.18), 0, 1);

  // ---- navigation: scroll snap (desktop), keys, stepper, taps (portrait) -----------------------
  const trackRef = useRef<HTMLDivElement>(null);
  const goTo = useCallback(
    (i: number) => {
      const idx = clamp(i, 0, count - 1);
      setActive(idx);
      const el = trackRef.current;
      if (el) el.scrollTo({ top: idx * el.clientHeight, behavior: 'auto' });
    },
    [count],
  );
  const onScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientHeight === 0) return;
    setActive(clamp(Math.round(el.scrollTop / el.clientHeight), 0, count - 1));
  };

  const indexRef = useRef(index);
  indexRef.current = index;
  useWheelStep(trackRef, (dir) => goTo(indexRef.current + dir), desktop && !showIntro);
  const dialogOpen = fieldNotesOpen;
  useEffect(() => {
    if (showIntro || dialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (e.key === 'Escape') {
        setInspecting(null);
        return;
      }
      const space = e.key === ' ';
      if (space && t?.tagName === 'BUTTON') return; // a focused button owns Space
      const fwd = e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown' || (space && !e.shiftKey);
      const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp' || (space && e.shiftKey);
      if (!fwd && !back) return;
      e.preventDefault();
      goTo(indexRef.current + (fwd ? 1 : -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIntro, dialogOpen, goTo]);

  // ---- sound: chapter beds and travel wind (set-piece hits play from the moment clock) ---------
  useEffect(() => {
    if (era) sound.setChapter(era.id);
  }, [era?.id, era]);
  useEffect(() => setInspecting(null), [stop.key]);

  const wipeEl = wipe && (
    <div
      key={wipe.n}
      className="origins-chapter-wipe"
      style={{ '--wipe-a': wipe.a, '--wipe-b': wipe.b } as CSSProperties}
      onAnimationEnd={() => setWipe(null)}
      aria-hidden
    />
  );
  useEffect(() => {
    sound.setScrollSpeed(Math.min(1, Math.abs(cam.v) / 2400));
  }, [cam.v]);

  // ---- the gecko -----------------------------------------------------------------------------
  const mp = momentEffect?.progress ?? 0;
  let geckoPose: NonNullable<WorldSceneProps['geckoPose']> = 'walk';
  if (momentEffect?.kind === 'hatch' && mp < 1) geckoPose = 'hatch';
  else if (era?.id === 'hadean' || cam.focusTs < firstDailyTs) geckoPose = 'none';
  else if (momentEffect?.kind === 'impact' && mp >= 0.34 && mp < 1) geckoPose = 'startled';
  else if (momentEffect?.kind === 'summit' && mp >= 0.45) geckoPose = 'cheer';

  // ---- data-driven weather at the focus day ----------------------------------------------------
  const dayIdx = Math.round((cam.focusTs - firstDailyTs) / DAY_MS);
  const weather = dayIdx >= 0 ? world.weather[Math.min(world.weather.length - 1, dayIdx)] : undefined;

  // The story card (desktop) and the hero copy band (phone, at least the top 46%) are hard obstacles
  // for the cast and its pills.
  const [cardRect, cardRef] = useOffsetRect();
  const obstacles = useMemo<HudObstacle[]>(() => {
    if (!cardRect) return [];
    if (desktop) return [cardRect];
    return [{ x: 0, y: 0, w: 1e5, h: Math.max(cardRect.y + cardRect.h, 0.46 * cardRect.parentH) }];
  }, [cardRect, desktop]);

  const lastPointer = useRef<{ x: number; y: number } | null>(null);
  const onInspectCreature = useCallback((c: WorldCreaturePlacement) => {
    const pt = lastPointer.current ?? { x: window.innerWidth / 2, y: window.innerHeight * 0.55 };
    setInspecting({ c, x: pt.x, y: pt.y });
  }, []);

  // The close-up pushes in on the gecko too: tighter than ~150 days, it grows (up to 1.3×) with the zoom.
  const closeUp = clamp(Math.sqrt(150 / cam.spanDays), 1, 1.3);

  const sceneProps: WorldSceneProps = {
    daily: world.daily,
    eras,
    focusTs: cam.focusTs,
    spanDays: cam.spanDays,
    horizonShift: cam.horizon,
    desktop,
    paletteHold,
    activeEraId: era?.id,
    geckoPose,
    geckoScale: (desktop ? 1.3 : 1.75) * closeUp,
    geckoFacing: cam.facing,
    distanceWalked: cam.walked,
    hatchProgress: momentEffect?.kind === 'hatch' ? mp : 1,
    scrollVelocity: cam.v,
    stormIntensity: weather?.storm ?? 0,
    volumeNorm: weather?.volumeNorm ?? 0.3,
    momentEffect,
    creatures: cast,
    fossils: fossilBeds,
    oneEraPerFrame: true,
    onInspectCreature,
    hudObstacles: obstacles,
    ruleOverlays,
    showTodayFog: true,
    reducedMotion,
    className: 'origins-world',
    ariaLabel: era ? `${era.earthEra}: Solana’s ground on ${fmtDate(cam.focusTs)}` : undefined,
  };

  const enter = () => {
    setShowIntro(false);
    goTo(0);
  };

  const toggleSound = () => {
    sound.toggleMute();
    if (era) sound.setChapter(era.id);
  };

  const day = dayNumber(cam.focusTs, genesisTs);
  // Holding on a stop, the HUD shows that stop's own price (one ATH everywhere: $293.31, not the close).
  // Before the first daily price (the Hadean) there is no market: the HUD reads "SOL —".
  const solPrice = cam.focusTs < firstDailyTs ? NaN : arrived && stop.hudPrice !== undefined ? stop.hudPrice : priceAt(cam.focusTs);
  const eraIdx = era ? eras.indexOf(era) : -1;
  const eraEnd = era ? (eras[eraIdx + 1]?.startTs ?? era.endTs) : 0;
  const eraProgress = era && eraEnd > era.startTs ? (cam.focusTs - era.startTs) / (eraEnd - era.startTs) : 0;
  const inspected = inspecting ? creatureById.get(coinIdOf(inspecting.c.id)) : undefined;
  const names = milestones.map((m) => m.name);

  const overlaysUi = (
    <>
      {inspecting && (
        <CreatureCard
          at={inspecting}
          creature={inspected}
          onClose={() => setInspecting(null)}
        />
      )}
      <FieldNotesDrawer era={era ?? null} world={world} open={fieldNotesOpen} onClose={() => setFieldNotesOpen(false)} />
      <ShowRulesPanel
        open={rulesOn}
        onClose={() => setRulesOn(false)}
        thresholds={thresholds}
        onChange={setThresholds}
        onReset={() => setThresholds({ ...ERA_THRESHOLDS })}
      />
    </>
  );

  const actions = (
    <ActionButtons
      onFieldNotes={() => setFieldNotesOpen(true)}
      onSurvival={onLab}
      onRules={() => setRulesOn((on) => !on)}
      rulesOn={rulesOn}
      compact={!desktop}
    />
  );

  return (
    <div className="origins-app">
      {showIntro && (
        <IntroSequence world={world} desktop={desktop} reducedMotion={reducedMotion} onEnter={enter} onWallet={onSwitchWallet} onLab={onLab} />
      )}

      {desktop ? (
        <div className="origins-scroll story-scroll" ref={trackRef} onScroll={onScroll}>
          <div
            className="origins-sticky"
            onPointerDownCapture={(e) => {
              lastPointer.current = { x: e.clientX, y: e.clientY };
            }}
          >
            <WorldScene {...sceneProps} />
            {wipeEl}
            <TopBar muted={muted} onToggleSound={toggleSound} onNavigate={onNavigate} />
            <CornerHud era={era} progress={eraProgress} day={day} date={fmtDate(cam.focusTs)} price={solPrice} />
            <StoryCard
              key={card.key}
              cardRef={cardRef}
              m={card}
              index={cardIndex}
              count={count}
              hint={cardIndex === 0 ? 'Scroll or press → to walk through time' : null}
              onWallet={onSwitchWallet}
            />
            <StoryStepper index={index} count={count} label={stop.name} names={names} onGo={goTo} />
            {actions}
          </div>
          <div className="story-track" style={{ height: `${(count - 1) * 100}dvh` }}>
            {milestones.map((m, i) => (
              // The track starts below the 100dvh sticky stage, so stop i snaps at scrollTop i × 100dvh.
              <span key={m.key} className="story-snap" style={{ top: `${(i - 1) * 100}dvh` }} aria-hidden />
            ))}
          </div>
        </div>
      ) : (
        <div
          className="origins-mobile"
          onPointerDownCapture={(e) => {
            lastPointer.current = { x: e.clientX, y: e.clientY };
          }}
        >
          <div className="origins-mobile-world">
            <WorldScene {...sceneProps} />
            {wipeEl}
          </div>
          <MobileHud
            stop={card}
            heroRef={cardRef}
            index={cardIndex}
            count={count}
            era={era}
            day={day}
            date={fmtDate(cam.focusTs)}
            price={solPrice}
            muted={muted}
            onToggleSound={toggleSound}
            onSwitchWallet={onSwitchWallet}
            onNavigate={onNavigate}
            onPrev={() => goTo(index - 1)}
            onNext={() => goTo(index + 1)}
            actions={actions}
          />
        </div>
      )}

      {overlaysUi}
    </div>
  );
}

// --- HUD pieces ------------------------------------------------------------------------------

function SpeakerIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
      {muted ? (
        <path d="M17 9l5 6M22 9l-5 6" />
      ) : (
        <>
          <path d="M16.5 8.5a5 5 0 0 1 0 7" />
          <path d="M19 6a8.5 8.5 0 0 1 0 12" />
        </>
      )}
    </svg>
  );
}

function SoundToggle({ muted, onToggle }: { muted: boolean; onToggle: () => void }) {
  return (
    <button
      className="origins-icon-btn origins-sound"
      onClick={onToggle}
      aria-pressed={!muted}
      aria-label={muted ? 'Turn sound on' : 'Mute sound'}
      title={muted ? 'Sound off' : 'Sound on'}
    >
      <SpeakerIcon muted={muted} />
    </button>
  );
}

function TopBar({ muted, onToggleSound, onNavigate }: { muted: boolean; onToggleSound: () => void; onNavigate: (mode: AppMode) => void }) {
  return (
    <div className="origins-topbar">
      <div className="origins-brand">
        <img src={markUrl} alt="" className="origins-brand-mark" />
        <div className="origins-brand-text">
          <span className="origins-brand-name">Origins</span>
          <span className="origins-brand-src"><Attribution variant="compact" /></span>
        </div>
      </div>
      <ModeSwitch mode="solana" onNavigate={onNavigate} />
      <SoundToggle muted={muted} onToggle={onToggleSound} />
    </div>
  );
}

/** The geological chapter paired with the market phase it was cut from ("Asteroid · 2022 Crash (Terra & FTX)"). */
function eraKicker(era: DetectedEra): string {
  return `${era.earthEra} · ${ERA_CRYPTO_META[era.id].marketName}`;
}

/** Non-breaking spaces inside a date or number group, so a phone never wraps "2 Dec" from "2026". */
const nb = (s: string) => s.replace(/ /g, '\u00A0');
/** " · " that keeps its left neighbour on the line (a wrap may only fall after the dot). */
const DOT = '\u00A0· ';

/** "03 / 11 · Asteroid · 2022 Crash · 2022": the stop's year is dropped when the market name already says it. */
function stopKicker(m: Milestone, index: number, count: number): string {
  const market = ERA_CRYPTO_META[m.era.id].marketName;
  const years = m.when.match(/\d{4}/g) ?? [];
  const redundant = /^\d{4}(–\d{4})?$/.test(m.when) && years.every((y) => market.includes(y));
  return [`${pad2(index + 1)}\u00A0/\u00A0${pad2(count)}`, nb(m.era.earthEra), nb(market), ...(redundant ? [] : [nb(m.when)])].join(DOT);
}

/** The corner HUD's meta line with every group unbreakable: "day 1,234 · 2 Dec 2026 · SOL $142.10". */
const hudMeta = (day: number, date: string, price: number) =>
  [nb(`day ${day.toLocaleString('en-US')}`), nb(date), nb(`SOL ${Number.isFinite(price) ? fmtUsd(price) : '—'}`)].join(DOT);

/** An element's offset box (unaffected by its entrance transform), kept fresh as it resizes. */
function useOffsetRect(): [(HudObstacle & { parentH: number }) | null, (el: HTMLElement | null) => void] {
  const [rect, setRect] = useState<(HudObstacle & { parentH: number }) | null>(null);
  const roRef = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    roRef.current?.disconnect();
    roRef.current = null;
    if (!el) return;
    const measure = () => {
      const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight, parentH: el.offsetParent?.clientHeight ?? window.innerHeight };
      setRect((r) => (r && r.x === next.x && r.y === next.y && r.w === next.w && r.h === next.h && r.parentH === next.parentH ? r : next));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      roRef.current = new ResizeObserver(measure);
      roRef.current.observe(el);
    }
  }, []);
  return [rect, ref];
}

function CornerHud({
  era,
  progress,
  day,
  date,
  price,
}: {
  era: DetectedEra | undefined;
  progress: number;
  day: number;
  date: string;
  price: number;
}) {
  return (
    <div className="origins-corner">
      <div className="origins-corner-rule" aria-hidden>
        <span className="origins-corner-line">
          <span className="origins-corner-circle" style={{ left: `${(clamp(progress, 0, 1) * 100).toFixed(2)}%` }} />
        </span>
      </div>
      <div className="origins-corner-text">
        <span className="origins-corner-era">{era?.earthEra ?? '…'}</span>
        <span className="origins-corner-meta">{hudMeta(day, date, price)}</span>
      </div>
    </div>
  );
}

function StoryCard({
  m,
  index,
  count,
  hint,
  onWallet,
  cardRef,
}: {
  m: Milestone;
  index: number;
  count: number;
  hint: string | null;
  onWallet: () => void;
  cardRef: (el: HTMLElement | null) => void;
}) {
  return (
    <section ref={cardRef} className="story-card" aria-live="polite" aria-label={`Stop ${index + 1} of ${count}: ${m.name}`}>
      <p className="story-card-kicker">{stopKicker(m, index, count)}</p>
      <h2 className="story-card-big">{m.big}</h2>
      <p className="story-card-label">{m.label}</p>
      <p className="story-card-body">{m.body}</p>
      {m.today && (
        <button type="button" className="origins-btn origins-btn-primary story-card-cta" onClick={onWallet}>
          Walk your wallet →
        </button>
      )}
      {hint && <p className="story-card-hint">{hint}</p>}
    </section>
  );
}

function ActionButtons({
  onFieldNotes,
  onSurvival,
  onRules,
  rulesOn,
  compact,
}: {
  onFieldNotes: () => void;
  onSurvival: () => void;
  onRules: () => void;
  rulesOn: boolean;
  compact: boolean;
}) {
  const cls = compact ? 'origins-pill origins-pill-sm' : 'origins-pill';
  return (
    <nav className="origins-actions" aria-label="Chapter tools">
      <button className={cls} onClick={onFieldNotes}>
        <Icon d="M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7" />
        Field notes
      </button>
      <button className={cls} onClick={onSurvival}>
        <Icon d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        Survival
      </button>
      <button className={`${cls}${rulesOn ? ' origins-pill-on' : ''}`} onClick={onRules} aria-pressed={rulesOn}>
        <Icon d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M20 18h0M16 4v4M10 10v4M18 16v4" />
        Rules
      </button>
    </nav>
  );
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}

function CreatureCard({
  at,
  creature,
  onClose,
}: {
  at: Inspecting;
  creature: EcosystemCreature | undefined;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose();
    };
    // Next tick, so the tap that opened the card doesn't close it.
    const id = window.setTimeout(() => window.addEventListener('pointerdown', onDown), 0);
    return () => {
      window.clearTimeout(id);
      window.removeEventListener('pointerdown', onDown);
    };
  }, [onClose]);

  const W = 260;
  const left = clamp(at.x - W / 2, 12, window.innerWidth - W - 12);
  const above = at.y > 220;
  const top = above ? at.y - 16 : at.y + 20;
  const change = creature?.priceChange24hPct;
  return (
    <div
      ref={ref}
      className={`origins-creature-card${above ? ' is-above' : ''}`}
      style={{ left, top, width: W }}
      role="dialog"
      aria-label={at.c.label}
    >
      <div className="origins-creature-card-head">
        <strong>{creature ? creature.name : at.c.label}</strong>
        {creature && <span className="origins-creature-card-sym">{creature.symbol.toUpperCase()}</span>}
      </div>
      {at.c.detail && <p className="origins-creature-card-row">{at.c.detail}</p>}
      {creature && (
        <p className="origins-creature-card-row">
          {fmtCompactUsd(creature.marketCapUsd)} market cap ·{' '}
          <span className={change !== undefined && change < 0 ? 'is-down' : 'is-up'}>
            {change !== undefined ? fmtPct(change) : '—'} 24h
          </span>
        </p>
      )}
      <p className="origins-attribution"><Attribution variant="footer" /></p>
    </div>
  );
}

// --- Portrait (Harmony "Period Recap": segments, brand row, hero number, tap zones) -------------

function MobileHud(p: {
  stop: Milestone;
  heroRef: (el: HTMLElement | null) => void;
  index: number;
  count: number;
  era: DetectedEra | undefined;
  day: number;
  date: string;
  price: number;
  muted: boolean;
  onToggleSound: () => void;
  onSwitchWallet: () => void;
  onNavigate: (mode: AppMode) => void;
  onPrev: () => void;
  onNext: () => void;
  actions: ReactNode;
}) {
  const m = p.stop;
  return (
    <>
      <div className="origins-mobile-tap">
        <button className="origins-tap-zone" onClick={(e) => tapThrough(e, p.onPrev)} aria-label="Previous stop" disabled={p.index <= 0} />
        <button className="origins-tap-zone" onClick={(e) => tapThrough(e, p.onNext)} aria-label="Next stop" disabled={p.index >= p.count - 1} />
      </div>

      <div className="origins-mobile-top">
        <div className="origins-progress" aria-label={`Stop ${p.index + 1} of ${p.count}: ${m.name}`}>
          {Array.from({ length: p.count }, (_, i) => (
            <span key={i} className={i <= p.index ? 'origins-progress-on' : ''} />
          ))}
        </div>
        <div className="origins-mobile-brand">
          <span className="origins-mobile-badge">
            <img src={markUrl} alt="" className="origins-brand-mark" />
            <span className="origins-brand-name">Origins</span>
          </span>
          <div className="origins-mobile-actions">
            <SoundToggle muted={p.muted} onToggle={p.onToggleSound} />
            <ModeSwitch mode="solana" onNavigate={p.onNavigate} compact />
          </div>
        </div>
        <div className="origins-mobile-era">
          <span>{p.era?.earthEra ?? '…'}</span>
          <span className="origins-mobile-era-meta">{hudMeta(p.day, p.date, p.price)}</span>
        </div>
      </div>

      <div key={m.key} ref={p.heroRef} className="origins-mobile-hero" aria-live="polite">
        <span className="origins-kicker">{stopKicker(m, p.index, p.count)}</span>
        <span className="origins-mobile-big">{m.big}</span>
        <span className="origins-mobile-sub">{m.label}</span>
        <p className="origins-mobile-body">{m.body}</p>
        {m.today && (
          <button type="button" className="origins-btn origins-btn-primary story-card-cta" onClick={p.onSwitchWallet}>
            Walk your wallet →
          </button>
        )}
        {p.index === 0 && <p className="story-card-hint">Tap the right edge to walk through time</p>}
      </div>

      <div className="origins-mobile-bottom">
        {p.actions}
        <p className="origins-mobile-attribution"><Attribution variant="compact" /></p>
      </div>
    </>
  );
}

/** The edge tap strips sit over the scene: a tap on a creature inspects it; anywhere else (or a key) steps. */
function tapThrough(e: ReactMouseEvent, step: () => void): void {
  const creature =
    e.detail > 0
      ? document
          .elementsFromPoint(e.clientX, e.clientY)
          .map((el) => el.closest('[data-creature][role="button"]'))
          .find((el) => el !== null)
      : undefined;
  if (creature) creature.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  else step();
}
