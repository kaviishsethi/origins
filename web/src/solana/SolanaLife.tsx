// Origins SolanaLife — Solana's life, walked as a chapter film that stops on its milestones.
//
// The walk is a short list of stops built from the live eras and key moments (the hatch, the
// all-time low, each era's story, the asteroid impacts, the summits, today). Moving to a stop glides
// the camera over the real ground for about a second, then holds; a stop with a set piece (hatch,
// impact, summit) plays it once on arrival. Desktop snaps one screen of scroll per stop; keys and the
// bottom-left stepper step too. Portrait taps between the same stops.
//
// HUD: the Walk header across the top, the chapter readout below it, the story card on the left,
// the stepper at bottom-left and the chapter tools at bottom-right.

import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import {
  CRATER_HALF_PX,
  WorldScene,
  impactLeadDays,
  impactLeadPx,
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
import { ShortcutOverlay, isTypingTarget } from './ShortcutOverlay.tsx';
import { ChapterDataBoard, type ChartMark } from './ChapterDataBoard.tsx';
import { ArrowIcon } from '../ui/icons.tsx';
import {
  DAY_MS,
  FOCUS_FRAC,
  PARALLAX,
  SAFE,
  buildPriceSampler,
  cellHash,
  computeLogBounds,
  dayNumber,
  eraAt,
  fmtCompactUsd,
  fmtDate,
  fmtDateStr,
  fmtPct,
  fmtUsd,
  priceToY,
} from '../world/terrain.ts';
import { ERA_THRESHOLDS, collectKeyMoments, computeEraUsage, computeRuleOverlays, detectEras } from '../../../shared/eras.ts';
import type { CreatureKind, DetectedEra, EcosystemCreature, EraThresholds, EraUsageMetrics, KeyMoment, WorldData } from '../../../shared/types.ts';
import { sound } from '../anim/index.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { ERA_CRYPTO_META, catalystFor, type CatalystId, type ChapterCatalyst } from '../world/cryptoMeta.ts';
import { PALETTES } from '../world/palettes.ts';
import { ART } from '../art/registry.ts';
import type { FirstPersonStop, SolanaFirstPersonProps } from './SolanaFirstPerson.tsx';
import '../styles/first-person.css';

export interface SolanaLifeProps {
  world: WorldData;
  /** Switch to another top-level view (the Extinction Lab or your wallet). */
  onNavigate: (mode: AppMode) => void;
  /** Returning from Wallet mode: skip the intro and land straight on the life. */
  skipIntro?: boolean;
}

interface SolanaFilmProps extends SolanaLifeProps {
  /** The 3D Walk | 2D Film switch for the top bar (compact on a phone); absent when WebGL is unavailable. */
  viewSwitch?: (compact: boolean) => ReactNode;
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
 * accents, at least 42 days ahead of / 32 behind every stop's focus (so none touches the gecko), never
 * in an impact's landing zone (gecko → crater, from the same landing the scene draws) and 38 days from
 * the ATH flag, in frame of the chapter's stops, with species matched to the chapter.
 */
function buildCast(
  world: WorldData,
  eras: DetectedEra[],
  keyMoments: KeyMoment[],
  latestTs: number,
  desktop: boolean,
  impactZone: (n: number) => [number, number],
): WorldCreaturePlacement[] {
  const alive = world.creatures
    .filter((c) => !c.isFossil && c.bornDate && c.marketCapUsd > 0)
    .map((c) => ({ c, born: tsOf(c.bornDate!) }))
    .sort((x, y) => y.c.marketCapUsd - x.c.marketCapUsd);
  const maxMc = Math.max(1, ...alive.map((x) => x.c.marketCapUsd));
  const stopTs = keyMoments.filter((m) => STOP_MOMENTS.has(m.kind)).map((m) => m.ts);
  stopTs.push(latestTs);
  // Where the set pieces land: each meteor strikes ahead of the gecko (its zone runs from the gecko's
  // feet past the crater's far lip); the ATH flag stands ahead of it.
  const athMoment = keyMoments.filter((m) => m.kind === 'summit').reduce<KeyMoment | null>((a, m) => (!a || m.price > a.price ? m : a), null);
  const setPiecePts = athMoment ? [athMoment.ts + setPieceLeadDays(158, SET_PIECE_SPAN.summit, desktop) * DAY_MS] : [];
  const impactZones = keyMoments
    .filter((m) => m.kind === 'impact')
    .sort((a, b) => a.ts - b.ts)
    .map((m, n) => {
      const [d0, d1] = impactZone(n);
      return [m.ts + d0 * DAY_MS, m.ts + d1 * DAY_MS] as const;
    });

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
      impactZones.every(([z0, z1]) => ts < z0 || ts > z1) &&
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
  /** Short name for the stepper ("FTX collapse", "Solana Summer", "Today"). */
  name: string;
  /** The documented Solana news behind the stop (titles, dates and names only). */
  catalyst: ChapterCatalyst;
  /** The SOL move the stop is about, for the Data Board ("−52.1% in 60 days"); null before any market. */
  move: { pct: number; label: string } | null;
  /** The Data Board chart's note on the stop's own day ("All-time low"); absent for an era's rest stop. */
  mark?: string;
  /** A year range for an era stop, the day for a moment. */
  when: string;
  big: string;
  label: string;
  body: string;
  setPiece: SetPiece | null;
  /** Lowers the horizon (scene px) for a low-angle shot. */
  horizon: number;
  /** Where the gecko stands across the frame (fraction of W); absent = the default framing. */
  focusFrac?: number;
  /** A foreground push on the gecko (× its close-up scale) for an intimate shot. */
  geckoBoost?: number;
  today: boolean;
  /** The stop's own price (e.g. the official ATH), shown in the corner HUD while holding on it. */
  hudPrice?: number;
}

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
/** Portrait impacts stand the gecko a little left of centre, so the strike lands well clear of its snout. */
const IMPACT_FRAC_PORTRAIT = 0.44;

interface Shot {
  spanDays: number;
  horizon: number;
  focusFrac?: number;
  geckoBoost: number;
}
/**
 * Each impact gets its own shot, so two back-to-back impacts never repeat a frame: the first a
 * 260-day low angle; the second (the FTX collapse) an intimate 165-day close-up (145 on a phone) with a
 * larger foreground gecko stood further left and a horizon 40px deeper, so the crimson sky fills the
 * frame; a third a wide 360-day catastrophic panorama. A short landscape phone (844×390) stands that
 * close-up gecko right of centre instead, clear of the story card that fills the frame's left third.
 */
const SHORT_LANDSCAPE_SECOND_IMPACT_FRAC = 0.56;
function impactShot(n: number, desktop: boolean, shortLandscape = false): Shot {
  const k = n % 3;
  const low = desktop ? IMPACT_HORIZON.desktop : IMPACT_HORIZON.portrait;
  const frac = desktop ? undefined : IMPACT_FRAC_PORTRAIT;
  if (k === 1) return { spanDays: desktop ? 165 : 145, horizon: low + 40, focusFrac: desktop ? (shortLandscape ? SHORT_LANDSCAPE_SECOND_IMPACT_FRAC : 0.34) : frac, geckoBoost: 1.18 };
  return { spanDays: spanFor(k === 0 ? SET_PIECE_SPAN.impact : 360, desktop), horizon: low, focusFrac: frac, geckoBoost: 1 };
}
/**
 * The Age of giants frames its sauropod. Landscape stands the gecko at mid-frame (clear of the story
 * card) so the giant fits whole between it and the price ruler. A phone stands the gecko right of
 * centre, a touch smaller, on lower ground, so the sauropod behind it reads big and stays under the
 * copy; if the stop also plants the ATH flag, the gecko stays nearer centre so the flag keeps in frame.
 * A tablet keeps the default framing (its horizon already clears the copy).
 */
const GIANTS_SHOT = { desktopFrac: 0.5, phoneFrac: 0.59, phoneFlagFrac: 0.5, phoneAthFrac: 0.4, phoneBoost: 0.9, phoneHorizon: 90 } as const;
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
  o: { desktop: boolean; tablet: boolean; shortLandscape: boolean; windowDays: number; priceAt: (ts: number) => number; genesisTs: number; latestTs: number },
): Milestone[] {
  const span = (days: number) => spanFor(days, o.desktop);
  const out: Milestone[] = [];
  const atl = world.atl.price;
  // Counted across every chapter, so a Rules re-cut never produces two "First impact" stops.
  let impacts = 0;

  eras.forEach((era, i) => {
    const end = eras[i + 1]?.startTs ?? era.endTs;
    const isLast = i === eras.length - 1;
    const moments = keyMoments
      .filter((m) => STOP_MOMENTS.has(m.kind) && m.ts >= era.startTs && (m.ts < end || (isLast && m.ts <= end)))
      .sort((a, b) => a.ts - b.ts);
    const chapterMove = era.startIndex < 0 ? null : { pct: era.fieldNotes.returnPct, label: 'over the chapter' };

    if (moments.length === 0) {
      const hero = era.fieldNotes.heroStat;
      const catalyst = catalystFor('era', era.id);
      out.push({
        key: `era-${era.id}-${era.startDate}`,
        ts: era.id === 'hadean' ? era.startTs : eraRestTs(era.startTs, end, cast, span(SHOT.establishing)),
        spanDays: span(era.id === 'hadean' ? SHOT.wide : SHOT.establishing),
        era,
        name: catalyst.short,
        catalyst,
        move: chapterMove,
        when: yearRange(era.startTs, end),
        big: hero.value,
        label: hero.label,
        body: era.id === 'hadean' ? catalyst.lede : `${catalyst.lede} ${sentence(era.triggerReason)}`,
        setPiece: null,
        horizon: 0,
        today: false,
      });
      return;
    }

    for (const m of moments) {
      const date = fmtDateStr(m.date);
      const catalyst = catalystFor(m.kind, era.id, impacts);
      const base = { key: `${m.kind}-${m.date}`, ts: m.ts, era, when: date, today: false, spanDays: span(SHOT.close), setPiece: null, horizon: 0, hudPrice: m.price, name: catalyst.short, catalyst, move: chapterMove };
      if (m.kind === 'first-price') {
        out.push({
          ...base,
          spanDays: span(SET_PIECE_SPAN.hatch),
          setPiece: 'hatch',
          mark: 'First price',
          big: fmtUsd(m.price),
          label: 'first price on an exchange',
          body: catalyst.lede,
        });
      } else if (m.kind === 'atl') {
        const intraday = world.atl.date === m.date && world.atl.basis === 'intraday';
        out.push({
          ...base,
          mark: 'All-time low',
          big: fmtUsd(m.price),
          label: intraday ? 'all-time low (intraday)' : 'all-time low',
          body: catalyst.lede,
        });
      } else if (m.kind === 'summit') {
        const isAth = m.date === world.ath.date;
        const intraday = isAth && world.ath.basis === 'intraday';
        const mult = atl > 0 ? Math.round(m.price / atl).toLocaleString('en-US') : '—';
        out.push({
          ...base,
          spanDays: span(isAth ? SET_PIECE_SPAN.summit : SHOT.peak),
          setPiece: isAth ? 'summit' : null,
          mark: isAth ? 'All-time high' : 'Cycle peak',
          big: fmtUsd(m.price),
          label: isAth ? `all-time high${intraday ? ' (intraday)' : ''}` : 'cycle peak',
          body: isAth ? catalyst.lede : `${catalyst.lede} SOL peaks at ${mult}× its ${fmtUsd(atl)} low.`,
        });
      } else if (m.kind === 'impact') {
        const from = m.startDate ? o.priceAt(tsOf(m.startDate)) : NaN;
        const drop = m.dropPct ?? (from > 0 ? (1 - m.price / from) * 100 : NaN);
        const days = Math.round(o.windowDays);
        out.push({
          ...base,
          ...impactShot(impacts, o.desktop, o.shortLandscape),
          setPiece: 'impact',
          mark: 'Crash low',
          big: Number.isFinite(drop) ? `−${drop.toFixed(1)}%` : '—',
          label: `SOL in ${days} days`,
          move: Number.isFinite(drop) ? { pct: -drop, label: `in ${days} days` } : chapterMove,
          body: `${catalyst.lede} SOL falls from ${fmtUsd(from)} to ${fmtUsd(m.price)} in ${days} days.`,
        });
        impacts++;
      }
    }
  });

  const last = eraAt(o.latestTs, eras);
  if (last) {
    const live = world.livePrice;
    const catalyst = catalystFor('today', last.id);
    out.push({
      key: `today-${world.latestDate}`,
      ts: o.latestTs,
      spanDays: span(SHOT.wide),
      era: last,
      name: catalyst.short,
      catalyst,
      move: { pct: live.change24hPct, label: 'in 24h' },
      when: fmtDate(o.latestTs),
      big: fmtUsd(live.usd),
      label: `SOL today · ${fmtPct(live.change24hPct)} in 24h`,
      body: `${catalyst.lede} Day ${dayNumber(o.latestTs, o.genesisTs).toLocaleString('en-US')} of Solana’s life.`,
      setPiece: null,
      horizon: 0,
      today: true,
    });
  }
  // The Age of giants' first stop stands the gecko back so its hero sauropod fits whole in frame.
  const giants = out.find((m) => m.era.id === 'giants');
  if (giants && o.desktop) giants.focusFrac = GIANTS_SHOT.desktopFrac;
  else if (giants && !o.tablet) {
    giants.focusFrac = giants.setPiece === 'summit' ? GIANTS_SHOT.phoneFlagFrac : GIANTS_SHOT.phoneFrac;
    giants.geckoBoost = GIANTS_SHOT.phoneBoost;
    giants.horizon = Math.max(giants.horizon, GIANTS_SHOT.phoneHorizon);
  }
  // A phone's ATH summit stands the gecko left of centre so the planted flag (pole + cloth) lands
  // whole in frame and clear of the price ruler's tags.
  if (!o.desktop && !o.tablet) {
    for (const m of out) if (m.setPiece === 'summit' && m !== giants) m.focusFrac = GIANTS_SHOT.phoneAthFrac;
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

/** The Data Board opens this long after the camera arrives, so the world and its set piece read first. */
const BOARD_AUTO_OPEN_MS = 700;

/** Play film pacing per stop (glide included): a set piece (hatch, impact, ATH) gets room to finish and breathe. */
const FILM_DWELL_MS = { stop: 5400, setPiece: 6400 } as const;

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
  /** The gecko's x as a fraction of the frame, eased like the horizon. */
  frac: number;
  /** The gecko's foreground push, eased like the horizon. */
  boost: number;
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
 * opaque peak lands exactly on the terrain's colour handoff (a crossing sooner than that delays the
 * glide's start by the difference).
 */
function useGlide(
  to: Milestone,
  defaultFrac: number,
  sceneW: number,
  reducedMotion: boolean,
  holdSpan: number | undefined,
  boundaries: number[],
  onCrossSoon: (boundaryTs: number, forward: boolean) => void,
): Camera {
  const toFrac = to.focusFrac ?? defaultFrac;
  const toBoost = to.geckoBoost ?? 1;
  const camRef = useRef<Camera>({ focusTs: to.ts, spanDays: to.spanDays, horizon: to.horizon, frac: toFrac, boost: toBoost, walked: 0, facing: 1, v: 0, t: 1, arrived: to.key });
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
    const still = Math.abs(to.spanDays - from.spanDays) < 1 && Math.abs(to.horizon - from.horizon) < 1 && Math.abs(toFrac - from.frac) < 0.005 && Math.abs(toBoost - from.boost) < 0.005;
    if (reducedMotion || (days < 0.5 && still)) {
      commit({ ...from, focusTs: to.ts, spanDays: to.spanDays, horizon: to.horizon, frac: toFrac, boost: toBoost, v: 0, t: 1, arrived: to.key });
      return;
    }
    const duration = GLIDE_MS + Math.min(GLIDE_MS_EXTRA, days * 0.3);
    const widen = Math.min(GLIDE_WIDEN_MAX, days * 0.35);
    const facing: 1 | -1 = days < 0.5 ? from.facing : to.ts > from.focusTs ? 1 : -1;
    const focusAt = (t: number) => from.focusTs + (to.ts - from.focusTs) * easeInOut(t);

    // Schedule a wipe for every chapter boundary the glide crosses (bisection on the eased path). A
    // crossing earlier than the wipe's opaque peak (a short hop over a boundary) holds the glide's
    // start back, so the peak still lands exactly on the colour handoff.
    const timers: number[] = [];
    const forward = to.ts > from.focusTs;
    const crossings: Array<{ bTs: number; atMs: number }> = [];
    for (const bTs of boundsRef.current) {
      if (!(forward ? from.focusTs < bTs && to.ts >= bTs : from.focusTs >= bTs && to.ts < bTs)) continue;
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        if (forward ? focusAt(mid) < bTs : focusAt(mid) >= bTs) lo = mid;
        else hi = mid;
      }
      crossings.push({ bTs, atMs: hi * duration });
    }
    const delay = Math.max(0, ...crossings.map((c) => WIPE_PEAK_MS - c.atMs));
    for (const c of crossings) timers.push(window.setTimeout(() => crossRef.current(c.bTs, forward), c.atMs + delay - WIPE_PEAK_MS));

    let raf = 0;
    let start = 0;
    let lastNow = 0;
    let lastTs = from.focusTs;
    let walked = from.walked;
    const tick = (now: number) => {
      if (!start) start = lastNow = now + delay;
      if (now < start) {
        raf = requestAnimationFrame(tick);
        return;
      }
      const t = Math.min(1, (now - start) / duration);
      const e = easeInOut(t);
      const focusTs = focusAt(t);
      const spanDays = from.spanDays + (to.spanDays - from.spanDays) * e + widen * Math.sin(Math.PI * t);
      const horizon = from.horizon + (to.horizon - from.horizon) * e;
      const frac = from.frac + (toFrac - from.frac) * e;
      const boost = from.boost + (toBoost - from.boost) * e;
      const dPx = ((focusTs - lastTs) / DAY_MS) * (sceneW / spanDays);
      const dt = (now - lastNow) / 1000;
      walked += Math.abs(dPx);
      lastTs = focusTs;
      lastNow = now;
      commit({ focusTs, spanDays, horizon, frac, boost, walked, facing, v: t < 1 && dt > 0 ? dPx / dt : 0, t, arrived: t >= 1 ? to.key : null });
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [to.key, to.ts, to.spanDays, to.horizon, toFrac, toBoost, sceneW, reducedMotion]);

  return holdSpan !== undefined && cam.arrived === to.key ? { ...cam, spanDays: holdSpan } : cam;
}

// --- Portrait framing: tablets, and the Age of giants' hero ---------------------------------------

/** Portrait frames this wide (tablets) take the desktop-sized gecko, not the phone's 1.75×. */
const TABLET_MIN_W = 700;
/** On a portrait tablet the hero copy fills roughly the top half; the gecko's crest stays below it. */
const TABLET_COPY_FRAC = 0.52;
/** The deepest a tablet stop may lower its horizon (scene px). */
const TABLET_HORIZON_MAX = 300;
/** The rigged gecko's crest and side reach in rig units (WorldScene GECKO_BOUNDS: worst of both facings). */
const GECKO_CREST = 122;
const GECKO_REACH = 118;
/** The rigged gecko's full width, tail tip → snout (WorldScene GECKO_BOUNDS: 118 + 88). */
const GECKO_WIDTH = 206;

function useWindowSize(): { vw: number; vh: number } {
  const read = () => ({ vw: window.innerWidth, vh: window.innerHeight });
  const [size, setSize] = useState(read);
  useEffect(() => {
    const on = () => setSize((s) => {
      const n = read();
      return n.vw === s.vw && n.vh === s.vh ? s : n;
    });
    window.addEventListener('resize', on);
    return () => window.removeEventListener('resize', on);
  }, []);
  return size;
}

/** The portrait scene's CSS ↔ scene mapping (900×1600, `xMidYMax slice`) for a window size. */
function portraitFit(vw: number, vh: number) {
  const fit = Math.max(vw / 900, vh / 1600);
  const oy = vh - 1600 * fit;
  const visW = Math.min(900, vw / fit);
  return { fit, sceneY: (py: number) => (py - oy) / fit, visL: (900 - visW) / 2 + 0.03 * visW };
}

/** The gecko's scale for a held span: tighter than ~150 days it grows with the close-up (to 1.3×). */
const geckoScaleFor = (spanDays: number, big: boolean) => (big ? 1.75 : 1.3) * clamp(Math.sqrt(150 / spanDays), 1, 1.3);

/**
 * Portrait tablets: each stop lowers its horizon just enough that the ground sits below the copy band
 * and the gecko's crest clears the hero copy, eased by the glide like any other low-angle shot.
 */
function withTabletHorizons(milestones: Milestone[], world: WorldData, priceAt: (ts: number) => number, vw: number, vh: number, firstDailyTs: number): Milestone[] {
  const { fit, sceneY } = portraitFit(vw, vh);
  const { lo, hi } = computeLogBounds(world.daily);
  const { yTop, yBot } = SAFE.portrait;
  const clearY = sceneY(TABLET_COPY_FRAC * vh) + 16 / fit;
  const base = Math.max(0, sceneY(0.46 * vh) + 40 / fit - yTop);
  return milestones.map((m) => {
    const y0 = priceToY(priceAt(m.ts), lo, hi, yTop, yBot);
    const crest = m.ts < firstDailyTs ? 0 : GECKO_CREST * geckoScaleFor(m.spanDays, false) * (m.geckoBoost ?? 1);
    const need = clamp(Math.max(base, clearY + crest - y0), 0, TABLET_HORIZON_MAX);
    return need > m.horizon ? { ...m, horizon: Math.round(need) } : m;
  });
}

/** The hero giant is the biggest living token born in the Age of giants, or this long before it. */
const HERO_GIANT_LOOKBACK_DAYS = 180;
/** The sauropod's on-screen scale (scene px per art unit, before the portrait ×1.3) and its target x. */
const HERO_GIANT = { maxScale: 1.05, minScale: 0.5, targetFrac: 0.8, phoneWidthOverGecko: 1.05, phoneMaxScale: 1.4 } as const;

/** The visible scene-px frame for a window (`xMidYMax slice`, less the living push-in's crop). */
function visibleFrame(desktop: boolean, vw: number, vh: number, reducedMotion: boolean) {
  const W = desktop ? 1600 : 900;
  const H = desktop ? 900 : 1600;
  const fit = Math.max(vw / W, vh / H);
  const ox = (vw - W * fit) / 2;
  const oy = vh - H * fit;
  const crop = reducedMotion ? 0 : 1 - 1 / 1.045; // WorldScene PUSH_IN, origin 60% / 62%
  const sceneX = (px: number) => (px - ox) / fit;
  return { W, fit, sceneX, sceneY: (py: number) => (py - oy) / fit, l: sceneX(0.6 * vw * crop), r: sceneX(vw - 0.4 * vw * crop) };
}

/** A living token's card fields, as every cast member shows them. */
function tokenFields(c: EcosystemCreature, eras: DetectedEra[]): Pick<WorldCreaturePlacement, 'label' | 'detail' | 'metric'> {
  const bornEra = eraAt(tsOf(c.bornDate!), eras);
  return {
    label: `${c.symbol.toUpperCase()} · ${c.name}`,
    detail: `Born ${fmtDateStr(c.bornDate!)}${bornEra ? ` · ${bornEra.earthEra}` : ''}`,
    metric: `${fmtCompactUsd(c.marketCapUsd)} market cap`,
  };
}

/**
 * The Age of giants shows a giant. The chapter is short (~75 days), so the census may place nobody in
 * it: the hero is picked straight from the living tokens (the biggest born during the chapter or just
 * before it, else the biggest alive by its end) and stands as one full-opacity sauropod on the near
 * ground, whole in frame. Landscape: ahead of the gecko around 0.8W, between its snout and the price
 * ruler. Portrait: behind it, mirrored to face it, between the frame edge and its tail, low enough to
 * clear the hero copy. Any other giants-era cast standing where it stands steps aside.
 */
function withHeroGiant(
  world: WorldData,
  eras: DetectedEra[],
  cast: WorldCreaturePlacement[],
  milestones: Milestone[],
  o: { desktop: boolean; tablet: boolean; vw: number; vh: number; reducedMotion: boolean; priceAt: (ts: number) => number; copyBottomPx: number | null },
): WorldCreaturePlacement[] {
  const stop = milestones.find((m) => m.era.id === 'giants');
  if (!stop) return cast;
  const [a, b] = chapterBounds(stop.era, eras);
  const byCap = (x: EcosystemCreature, y: EcosystemCreature) => y.marketCapUsd - x.marketCapUsd;
  const alive = world.creatures.filter((c) => !c.isFossil && c.bornDate && c.marketCapUsd > 0 && tsOf(c.bornDate) <= b).sort(byCap);
  const token = alive.find((c) => tsOf(c.bornDate!) >= a - HERO_GIANT_LOOKBACK_DAYS * DAY_MS) ?? alive[0];
  if (!token) return cast;

  const [minX, , artW, artH] = ART.grazer.viewBox.split(/\s+/).map(Number);
  const extL = -minX; // art units left of its anchor (the tail, unmirrored: the master faces right)
  const extR = artW + minX; // art units right of it (the neck and head)
  const phone = !o.desktop && !o.tablet;
  const sc = o.desktop ? 1 : 1.3;
  const frame = visibleFrame(o.desktop, o.vw, o.vh, o.reducedMotion);
  const { W } = frame;
  const gx = W * (stop.focusFrac ?? (o.desktop ? FOCUS_FRAC.desktop : FOCUS_FRAC.portrait));
  // The ATH summit holds on its crane-out span, so the giant is placed for the frame the viewer holds on
  // (during the reveal it glides in from beyond the frame edge as the camera widens).
  const heldSpan = stop.setPiece === 'summit' ? spanFor(SUMMIT_REVEAL_SPAN, o.desktop) : stop.spanDays;
  const reach = GECKO_REACH * geckoScaleFor(heldSpan, phone) * (stop.geckoBoost ?? 1);
  const gap = 28 * sc;
  const pxPerDay = W / heldSpan;
  const tsAtX = (x: number) => stop.ts + ((x - gx) / pxPerDay) * DAY_MS;

  let s: number; // scene px per art unit
  let x: number;
  let flipX: boolean;
  if (o.desktop) {
    // Between the gecko's reach and the price ruler's tags (WorldScene: 68px inset, "$250" pill).
    const fs = Math.max(12, 11.5 / frame.fit);
    const rulerL = Math.min(frame.sceneX(o.vw - 68), frame.r - 12 / frame.fit) - (4 * fs * 0.6 + fs * (16 / 12)) - 16;
    // Clear of the gecko, and of the ATH flag's cloth when this stop plants it (WorldScene FLAG_LEAD_PX, art 120 wide × 1.1).
    const flagR = stop.setPiece === 'summit' ? gx + 158 + 120 * 1.1 : -Infinity;
    const lo = Math.max(gx + reach, flagR) + gap;
    s = clamp((rulerL - lo) / artW, HERO_GIANT.minScale, HERO_GIANT.maxScale);
    const half = (artW * s) / 2;
    const centre = clamp(HERO_GIANT.targetFrac * W, lo + half, Math.max(lo + half, rulerL - half));
    flipX = false; // head toward the gecko
    x = centre + ((extL - extR) / 2) * s;
  } else {
    const lo = frame.l + 14 * sc;
    // The gecko is drawn over the ground cast, so on a phone the giant may stand on under its lifted
    // tail (nose and chest tucked behind the tail tip, never past its feet) until it is a true giant:
    // at least 1.05× the gecko's own width, whole inside the frame's left edge.
    const geckoW = GECKO_WIDTH * geckoScaleFor(heldSpan, phone) * (stop.geckoBoost ?? 1);
    const clearHi = gx - reach - gap;
    const hi = phone ? Math.min(gx - 0.25 * reach, Math.max(clearHi, lo + HERO_GIANT.phoneWidthOverGecko * geckoW)) : clearHi;
    s = clamp((hi - lo) / artW, HERO_GIANT.minScale, phone ? HERO_GIANT.phoneMaxScale : 1);
    // Its back stays below the hero copy (the cast's obstacle band: the top 46%, or the tablet's 52%).
    const { lo: pLo, hi: pHi } = computeLogBounds(world.daily);
    const groundY = priceToY(o.priceAt(tsAtX(hi - (artW * s) / 2)), pLo, pHi, SAFE.portrait.yTop + stop.horizon, SAFE.portrait.yBot + stop.horizon);
    const copyPx = Math.max(o.copyBottomPx ?? 0, (o.tablet ? TABLET_COPY_FRAC : 0.46) * o.vh);
    const clearY = frame.sceneY(copyPx) + 24 / frame.fit;
    s = Math.max(HERO_GIANT.minScale, Math.min(s, (groundY - clearY) / artH));
    // Unmirrored (the master faces right): it stands left of the gecko, so its head turns inward to the
    // gecko and its tail to the frame edge, the way an edge giant opens into the frame. Same box as before:
    // its right edge stays pinned at `hi`, so its size and its clearance of the "$250" tag are unchanged.
    flipX = false;
    x = hi - extR * s;
  }
  const left = x - (flipX ? extR : extL) * s;
  const right = x + (flipX ? extL : extR) * s;
  const hero: WorldCreaturePlacement = {
    id: `giants:${token.id}`,
    name: 'grazer',
    ts: tsAtX(x),
    eraId: 'giants',
    scale: s / sc,
    dy: 0,
    depthPlane: 'ground',
    flipX,
    hero: true,
    ...tokenFields(token, eras),
  };
  const screenX = (c: WorldCreaturePlacement) => gx + ((c.ts - stop.ts) / DAY_MS) * pxPerDay * (c.depthPlane === 'mid' || c.depthPlane === 'far' ? PARALLAX.mid : 1);
  const rest = cast.filter(
    (c) => c.eraId !== 'giants' || (c.id !== hero.id && (screenX(c) < left - 40 * sc || screenX(c) > right + 40 * sc)),
  );
  return [...rest, hero];
}

// --- The life ------------------------------------------------------------------------------------

interface Inspecting {
  c: WorldCreaturePlacement;
  x: number;
  y: number;
}

const STOP_PARAM = 'stop';
/** The 0-based stop a `?stop=1..11` link names, else null (the film opens at its intro). */
function readStopParam(): number | null {
  const raw = new URLSearchParams(window.location.search).get(STOP_PARAM);
  if (raw === null || !/^\d{1,2}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && n <= 11 ? n - 1 : null;
}
/** Writes the current stop into the URL in place, keeping every other query param and the hash. */
function syncStopParam(index: number): void {
  const url = new URL(window.location.href);
  if (index <= 0) url.searchParams.delete(STOP_PARAM);
  else url.searchParams.set(STOP_PARAM, String(index + 1));
  const next = `${url.pathname}${url.search}${url.hash}`;
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) {
    window.history.replaceState(window.history.state, '', next);
  }
}

function SolanaFilm({ world, onNavigate, skipIntro = false, viewSwitch }: SolanaFilmProps) {
  const onSwitchWallet = useCallback(() => onNavigate('wallet'), [onNavigate]);
  const onLab = useCallback(() => onNavigate('lab'), [onNavigate]);
  const { desktop, reducedMotion } = useViewport();
  const { vw, vh } = useWindowSize();
  const tablet = !desktop && vw >= TABLET_MIN_W;
  /** A short landscape phone (e.g. 844×390): the desktop layout in a third of its height. */
  const shortLandscape = desktop && vh <= 480 && vw > vh;

  // A shared `/?stop=N` link opens straight on that chapter, past the intro film.
  const [deepStop] = useState(readStopParam);
  const [showIntro, setShowIntro] = useState(!skipIntro && deepStop === null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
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
  // Each chapter's usage (spot volume, market cap, tokens), straight from the eras when the server sent
  // it, else measured here from the same CoinGecko daily series.
  const usageByEra = useMemo(() => {
    const list: Array<EraUsageMetrics | undefined> = eras.every((e) => e.usage)
      ? eras.map((e) => e.usage)
      : computeEraUsage(world.daily, eras, world.creatures, thresholds);
    return new Map(eras.map((e, i) => [e, list[i]] as const));
  }, [eras, world.daily, world.creatures, thresholds]);
  const overlays = useMemo(
    () => (rulesOn ? computeRuleOverlays(world.daily, thresholds) : null),
    [rulesOn, thresholds, world.daily],
  );
  const ruleOverlays: WorldRuleOverlays | undefined =
    rulesOn && overlays ? { enabled: true, overlays, thresholds } : undefined;

  // Each impact's landing zone (days ahead of its stop: the gecko's feet → the crater's far lip), from
  // the same landing the scene draws, so the census never stands a creature in the crater.
  const impactZone = useCallback(
    (n: number): [number, number] => {
      const shot = impactShot(n, desktop, shortLandscape);
      const gs = (desktop || tablet ? 1.3 : 1.75) * clamp(Math.sqrt(150 / shot.spanDays), 1, 1.3) * shot.geckoBoost;
      const lead = impactLeadPx({ desktop, boxW: vw, boxH: vh, focusFrac: shot.focusFrac, geckoScale: gs, reducedMotion });
      const sc = desktop ? 1 : 1.3;
      const clear = (CRATER_HALF_PX + 70) * sc;
      return [Math.min(0, impactLeadDays(lead - clear, shot.spanDays, desktop)), impactLeadDays(lead + clear, shot.spanDays, desktop)];
    },
    [desktop, tablet, shortLandscape, vw, vh, reducedMotion],
  );
  const cast = useMemo(
    () => buildCast(world, eras, keyMoments, latestTs, desktop, impactZone),
    [world, eras, keyMoments, latestTs, desktop, impactZone],
  );
  const fossilBeds = useMemo(() => buildFossilBeds(world, eras), [world, eras]);
  const creatureById = useMemo(() => new Map(world.creatures.map((c) => [c.id, c])), [world.creatures]);

  const baseMilestones = useMemo(
    () =>
      buildMilestones(world, eras, keyMoments, cast, {
        desktop,
        tablet,
        shortLandscape,
        windowDays: thresholds.asteroidWindowDays,
        priceAt,
        genesisTs,
        latestTs,
      }),
    [world, eras, keyMoments, cast, desktop, tablet, shortLandscape, thresholds.asteroidWindowDays, priceAt, genesisTs, latestTs],
  );
  const milestones = useMemo(
    () => (tablet ? withTabletHorizons(baseMilestones, world, priceAt, vw, vh, firstDailyTs) : baseMilestones),
    [tablet, baseMilestones, world, priceAt, vw, vh, firstDailyTs],
  );
  const count = milestones.length;
  const [active, setActive] = useState(deepStop ?? 0);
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
  const cam = useGlide(stop, desktop ? FOCUS_FRAC.desktop : FOCUS_FRAC.portrait, desktop ? 1600 : 900, reducedMotion, craneSpan, boundaries, onCrossSoon);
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

  const indexRef = useRef(index);
  indexRef.current = index;
  /** The M shortcut calls the latest toggle (it re-binds the chapter bed to the live era). */
  const toggleSoundRef = useRef<() => void>(() => {});

  // ---- navigation: scroll snap (desktop), keys, stepper, taps (portrait) -----------------------
  const trackRef = useRef<HTMLDivElement>(null);
  // ---- the Chapter Data Board: opens itself ~700ms after the camera arrives at every stop it was
  // stepped to, except while the film plays or the intro runs. View world / Escape closes only the
  // current stop's board; the next stop opens its own.
  const [boardOpen, setBoardOpen] = useState(false);
  /** Set by every step (wheel, keys, stepper, film, deep link); spent when the board opens itself. */
  const boardArmRef = useRef(false);
  const goTo = useCallback(
    (i: number) => {
      const idx = clamp(i, 0, count - 1);
      boardArmRef.current = true;
      setBoardOpen(false);
      setActive(idx);
      const el = trackRef.current;
      if (el) el.scrollTo({ top: idx * el.clientHeight, behavior: 'auto' });
    },
    [count],
  );
  // A deep link lands on its stop once the scroll track exists (desktop snaps by scrollTop).
  useEffect(() => {
    if (deepStop !== null) goTo(deepStop);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // The address bar follows the walk: `/?stop=5` on stop 5, a clean `/` on stop 1.
  useEffect(() => {
    if (showIntro) return;
    syncStopParam(index);
  }, [index, showIntro]);

  // ---- Play film: the walk steps itself 01 → 11 with documentary pacing; any manual step pauses ----
  const [playing, setPlaying] = useState(false);
  /** A manual step (wheel, keys, stepper, taps): the viewer takes the camera back. */
  const userGo = useCallback(
    (i: number) => {
      setPlaying(false);
      goTo(i);
    },
    [goTo],
  );
  const togglePlay = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    if (indexRef.current >= count - 1) goTo(0); // from Today, the film starts over
    setPlaying(true);
  }, [playing, count, goTo]);
  const dwellMs = stop.setPiece ? FILM_DWELL_MS.setPiece : FILM_DWELL_MS.stop;
  useEffect(() => {
    if (!playing) return;
    const id = window.setTimeout(() => {
      if (indexRef.current >= count - 1) setPlaying(false); // Today breathes, then the film ends
      else goTo(indexRef.current + 1);
    }, dwellMs);
    return () => window.clearTimeout(id);
  }, [playing, index, count, dwellMs, goTo]);
  // Opening a drawer, the rules, a creature card or the Data Board hands control back to the viewer.
  useEffect(() => {
    if (fieldNotesOpen || rulesOn || inspecting || showIntro || shortcutsOpen || boardOpen) setPlaying(false);
  }, [fieldNotesOpen, rulesOn, inspecting, showIntro, shortcutsOpen, boardOpen]);
  const boardBlocked = showIntro || playing || fieldNotesOpen || rulesOn || shortcutsOpen || inspecting !== null;
  useEffect(() => {
    if (!arrived || boardBlocked || !boardArmRef.current) return;
    const id = window.setTimeout(() => {
      boardArmRef.current = false;
      setBoardOpen(true);
    }, BOARD_AUTO_OPEN_MS);
    return () => window.clearTimeout(id);
  }, [arrived, stop.key, boardBlocked]);
  /** View world (or Escape): back to this stop's world; the next stop still opens its own board. */
  const closeBoard = useCallback(() => {
    boardArmRef.current = false;
    setBoardOpen(false);
  }, []);
  /** The dock's Data pill, D or Enter: reopen the current stop's board (pauses the film). */
  const openBoard = useCallback(() => {
    boardArmRef.current = false;
    setPlaying(false);
    setBoardOpen(true);
  }, []);
  const onScroll = () => {
    const el = trackRef.current;
    if (!el || el.clientHeight === 0) return;
    setActive(clamp(Math.round(el.scrollTop / el.clientHeight), 0, count - 1));
  };

  useWheelStep(trackRef, (dir) => userGo(indexRef.current + dir), desktop && !showIntro && !boardOpen);
  const dialogOpen = fieldNotesOpen || shortcutsOpen || boardOpen;
  useEffect(() => {
    if (showIntro || dialogOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const t = e.target as HTMLElement | null;
      if (isTypingTarget(t)) return;
      if (e.key === 'Escape') {
        setInspecting(null);
        return;
      }
      if (e.key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      const letter = e.key.toLowerCase();
      if (letter === 'd' || (e.key === 'Enter' && t?.tagName !== 'BUTTON' && t?.tagName !== 'A')) {
        e.preventDefault();
        openBoard();
        return;
      }
      if (letter === 'f' || letter === 'r' || letter === 'm') {
        e.preventDefault();
        if (letter === 'f') setFieldNotesOpen(true);
        else if (letter === 'r') setRulesOn((on) => !on);
        else toggleSoundRef.current();
        return;
      }
      if (e.key === ' ') {
        if (t?.tagName === 'BUTTON') return; // a focused button owns Space
        e.preventDefault();
        togglePlay();
        return;
      }
      const fwd = e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown';
      const back = e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'PageUp';
      if (!fwd && !back) return;
      e.preventDefault();
      userGo(indexRef.current + (fwd ? 1 : -1));
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showIntro, dialogOpen, userGo, togglePlay, openBoard]);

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
  // A portrait hero giant stands below the giants stop's real copy (measured once that card shows).
  const giantsCopyBottom = !desktop && cardRect && card.era.id === 'giants' ? Math.round(cardRect.y + cardRect.h) : null;
  const castShown = useMemo(
    () => withHeroGiant(world, eras, cast, milestones, { desktop, tablet, vw, vh, reducedMotion, priceAt, copyBottomPx: giantsCopyBottom }),
    [world, eras, cast, milestones, desktop, tablet, vw, vh, reducedMotion, priceAt, giantsCopyBottom],
  );
  // The meteor never enters behind the HUD chrome along the top edge.
  const [cornerRect, cornerRef] = useOffsetRect();
  const [brandRect, brandRef] = useOffsetRect(true);
  const [worldsRect, worldsRef] = useOffsetRect(true);
  const [headActionsRect, headActionsRef] = useOffsetRect(true);
  const [eraPillRect, eraPillRef] = useOffsetRect(true);
  const skyObstacles = useMemo<HudObstacle[]>(
    () => [brandRect, worldsRect, headActionsRect, desktop ? cornerRect : eraPillRect].filter((r): r is NonNullable<typeof r> => r !== null),
    [desktop, brandRect, worldsRect, headActionsRect, cornerRect, eraPillRect],
  );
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
    focusFrac: cam.frac,
    desktop,
    paletteHold,
    activeEraId: era?.id,
    geckoPose,
    geckoScale: (desktop || tablet ? 1.3 : 1.75) * closeUp * cam.boost,
    geckoFacing: cam.facing,
    distanceWalked: cam.walked,
    hatchProgress: momentEffect?.kind === 'hatch' ? mp : 1,
    scrollVelocity: cam.v,
    stormIntensity: weather?.storm ?? 0,
    volumeNorm: weather?.volumeNorm ?? 0.3,
    momentEffect,
    creatures: castShown,
    fossils: fossilBeds,
    oneEraPerFrame: true,
    onInspectCreature,
    hudObstacles: obstacles,
    skyObstacles,
    ruleOverlays,
    showTodayFog: true,
    reducedMotion,
    className: 'origins-world',
    ariaLabel: era ? `${ERA_CRYPTO_META[era.id].marketName} (${era.earthEra}): Solana’s ground on ${fmtDate(cam.focusTs)}` : undefined,
  };

  const enter = () => {
    setShowIntro(false);
    goTo(0);
    boardArmRef.current = false; // entering the film is not a step: the world shows first
  };

  const toggleSound = () => {
    sound.toggleMute();
    if (era) sound.setChapter(era.id);
  };
  toggleSoundRef.current = toggleSound;

  const day = dayNumber(cam.focusTs, genesisTs);
  // Holding on a stop, the HUD shows that stop's own price (one ATH everywhere: $293.31, not the close).
  // Before the first daily price (the Hadean) there is no market: the HUD reads "SOL —".
  const solPrice = cam.focusTs < firstDailyTs ? NaN : arrived && stop.hudPrice !== undefined ? stop.hudPrice : priceAt(cam.focusTs);
  const eraIdx = era ? eras.indexOf(era) : -1;
  const eraEnd = era ? (eras[eraIdx + 1]?.startTs ?? era.endTs) : 0;
  const eraProgress = era && eraEnd > era.startTs ? (cam.focusTs - era.startTs) / (eraEnd - era.startTs) : 0;
  const inspected = inspecting ? creatureById.get(coinIdOf(inspecting.c.id)) : undefined;
  const names = milestones.map((m) => m.name);

  const closeShortcuts = useCallback(() => setShortcutsOpen(false), []);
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
      <ShortcutOverlay open={shortcutsOpen} onClose={closeShortcuts} />
    </>
  );

  const actions = (
    <ActionButtons
      onFieldNotes={() => setFieldNotesOpen(true)}
      onSurvival={onLab}
      onRules={() => setRulesOn((on) => !on)}
      rulesOn={rulesOn}
      playing={playing}
      playMs={dwellMs}
      playKey={index}
      onPlay={togglePlay}
      onData={openBoard}
      compact={!desktop}
    />
  );

  // ---- the Data Board for the stop the camera is at ----------------------------------------------
  const boardMarks = useMemo(() => stopMarks(stop), [stop]);
  const boardPrice = stopPrice(stop, world, firstDailyTs, priceAt);
  const board = (
    <ChapterDataBoard
      open={boardOpen}
      world={world}
      era={stop.era}
      usage={usageByEra.get(stop.era)}
      catalyst={stop.catalyst}
      when={stop.when}
      index={index}
      count={count}
      price={boardPrice}
      move={stop.move}
      marks={boardMarks}
      onClose={closeBoard}
      onPrev={() => userGo(index - 1)}
      onNext={() => userGo(index + 1)}
      onExplore={exploreLab}
    />
  );

  const topBar = (
    <TopBar
      muted={muted}
      onToggleSound={toggleSound}
      onNavigate={onNavigate}
      viewSwitch={viewSwitch}
      brandRef={brandRef}
      worldsRef={worldsRef}
      actionsRef={headActionsRef}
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
            {topBar}
            <CornerHud hudRef={cornerRef} era={era} progress={eraProgress} day={day} date={fmtDate(cam.focusTs)} price={solPrice} />
            <StoryCard
              key={card.key}
              cardRef={cardRef}
              m={card}
              index={cardIndex}
              count={count}
              hint={
                cardIndex === 0 ? (
                  <>
                    Scroll or press <ArrowIcon /> to walk through time
                  </>
                ) : null
              }
              onWallet={onSwitchWallet}
            />
            <StoryStepper index={index} count={count} label={stop.name} names={names} onGo={userGo} />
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
          {topBar}
          <MobileHud
            stop={card}
            heroRef={cardRef}
            index={cardIndex}
            count={count}
            era={era}
            day={day}
            date={fmtDate(cam.focusTs)}
            price={solPrice}
            onSwitchWallet={onSwitchWallet}
            onPrev={() => userGo(index - 1)}
            onNext={() => userGo(index + 1)}
            eraRef={eraPillRef}
            actions={actions}
          />
        </div>
      )}

      {overlaysUi}
      {board}
    </div>
  );
}

// --- The Data Board's inputs for a stop (shared by the film and the walk) ----------------------

/** The board chart's notes: the catalyst's news day, plus the stop's own mark unless it falls within 10 days. */
function stopMarks(stop: Milestone): ChartMark[] {
  const c = stop.catalyst;
  const out: ChartMark[] = c.eventDate && c.eventLabel ? [{ date: c.eventDate, label: c.eventLabel }] : [];
  const own = new Date(stop.ts).toISOString().slice(0, 10);
  const near = c.eventDate ? Math.abs(tsOf(c.eventDate) - tsOf(own)) < 10 * DAY_MS : false;
  if (stop.mark && !near) out.push({ date: own, label: stop.mark });
  return out;
}
function stopPrice(stop: Milestone, world: WorldData, firstDailyTs: number, priceAt: (ts: number) => number): number {
  return stop.today ? world.livePrice.usd : stop.ts < firstDailyTs ? NaN : (stop.hudPrice ?? priceAt(stop.ts));
}
function exploreLab(biome: 'launchpads' | 'rwa'): void {
  window.history.pushState(null, '', `/lab?biome=${biome}`);
  window.dispatchEvent(new PopStateEvent('popstate'));
}

// --- 3D Walk | 2D Film --------------------------------------------------------------------------

type LifeView = '3d' | '2d';

/** Three.js loads only here, the first time someone walks Solana's life. */
const SolanaFirstPerson = lazy(() =>
  import('./SolanaFirstPerson.tsx')
    .then((m) => ({ default: m.SolanaFirstPerson }))
    // The chunk failed to load (offline, a stale deploy): fall back to the film.
    .catch(() => ({ default: (p: SolanaFirstPersonProps) => <ChunkFailed onFallback={p.onFallback} /> })),
);
function ChunkFailed({ onFallback }: { onFallback: () => void }) {
  useEffect(() => onFallback(), [onFallback]);
  return null;
}

let webglProbe: boolean | null = null;
/** Whether this browser can start WebGL at all (probed once; the probe context is released). */
function webglAvailable(): boolean {
  if (webglProbe !== null) return webglProbe;
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') ?? c.getContext('webgl');
    webglProbe = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglProbe = false;
  }
  return webglProbe;
}

function ViewSwitch({ view, onChange, compact }: { view: LifeView; onChange: (v: LifeView) => void; compact: boolean }) {
  return (
    <div className="fp-view-switch" role="group" aria-label="View">
      <button type="button" aria-pressed={view === '3d'} onClick={(e) => { e.stopPropagation(); onChange('3d'); }}>
        {compact ? '3D' : '3D Walk'}
      </button>
      <button type="button" aria-pressed={view === '2d'} onClick={(e) => { e.stopPropagation(); onChange('2d'); }}>
        {compact ? '2D' : '2D Film'}
      </button>
    </div>
  );
}

/**
 * Solana's life: the first-person 3D walk by default, the 2D chapter film on request (`?view=2d`),
 * under reduced motion, or whenever WebGL cannot start or is lost.
 */
export function SolanaLife(props: SolanaLifeProps) {
  const { reducedMotion } = useViewport();
  const [failed, setFailed] = useState(false);
  const canWalk = !failed && webglAvailable();
  const [view, setView] = useState<LifeView>(() =>
    new URLSearchParams(window.location.search).get('view') === '2d' || reducedMotion || !webglAvailable() ? '2d' : '3d',
  );
  /** Leaving the walk for the film lands on the film itself, never its intro. */
  const [leftWalk, setLeftWalk] = useState(false);
  const choose = useCallback((v: LifeView) => {
    if (v === '2d') setLeftWalk(true);
    setView(v);
  }, []);
  const onFallback = useCallback(() => {
    setFailed(true);
    setLeftWalk(true);
    setView('2d');
  }, []);
  const viewSwitch = canWalk ? (compact: boolean) => <ViewSwitch view={view} onChange={choose} compact={compact} /> : undefined;

  if (view === '3d' && canWalk) {
    return (
      <Suspense fallback={<div className="fp-loading" aria-busy="true" aria-label="Loading Solana’s life" />}>
        <WalkView {...props} controls={(compact) => <WalkControls switcher={viewSwitch?.(compact)} />} onFallback={onFallback} />
      </Suspense>
    );
  }
  return <SolanaFilm {...props} skipIntro={props.skipIntro || leftWalk} viewSwitch={viewSwitch} />;
}

function WalkControls({ switcher }: { switcher: ReactNode }) {
  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);
  return (
    <>
      {switcher}
      <SoundToggle muted={muted} onToggle={() => sound.toggleMute()} />
    </>
  );
}

/** The walk's milestones and Data Board: the film's own stops, worded from the same live data. */
function WalkView({ world, onNavigate, controls, onFallback }: SolanaLifeProps & { controls: (compact: boolean) => ReactNode; onFallback: () => void }) {
  const genesisTs = tsOf(world.genesisDate);
  const latestTs = world.daily.length ? world.daily[world.daily.length - 1].ts : genesisTs + DAY_MS;
  const firstDailyTs = world.daily[0]?.ts ?? genesisTs;
  const priceAt = useMemo(() => buildPriceSampler(world.daily), [world.daily]);
  const milestones = useMemo(
    () =>
      buildMilestones(world, world.eras, world.keyMoments, [], {
        desktop: true,
        tablet: false,
        shortLandscape: false,
        windowDays: ERA_THRESHOLDS.asteroidWindowDays,
        priceAt,
        genesisTs,
        latestTs,
      }),
    [world, priceAt, genesisTs, latestTs],
  );
  const usageByEra = useMemo(() => {
    const list: Array<EraUsageMetrics | undefined> = world.eras.every((e) => e.usage)
      ? world.eras.map((e) => e.usage)
      : computeEraUsage(world.daily, world.eras, world.creatures, ERA_THRESHOLDS);
    return new Map(world.eras.map((e, i) => [e, list[i]] as const));
  }, [world]);
  const stops = useMemo<FirstPersonStop[]>(() => milestones.map((m) => ({ key: m.key, ts: m.ts, name: m.name, eraId: m.era.id })), [milestones]);
  const [startStop] = useState(readStopParam);
  const renderBoard = (i: number, open: boolean, close: () => void, go: (i: number) => void) => {
    const s = milestones[i];
    if (!s) return null;
    return (
      <ChapterDataBoard
        open={open}
        world={world}
        era={s.era}
        usage={usageByEra.get(s.era)}
        catalyst={s.catalyst}
        when={s.when}
        index={i}
        count={milestones.length}
        price={stopPrice(s, world, firstDailyTs, priceAt)}
        move={s.move}
        marks={stopMarks(s)}
        onClose={close}
        onPrev={() => go(i - 1)}
        onNext={() => go(i + 1)}
        onExplore={exploreLab}
      />
    );
  };
  return (
    <SolanaFirstPerson
      world={world}
      stops={stops}
      startStop={startStop}
      onNavigate={onNavigate}
      controls={controls}
      onFallback={onFallback}
      renderBoard={renderBoard}
    />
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

function TopBar({ muted, onToggleSound, onNavigate, viewSwitch, brandRef, worldsRef, actionsRef }: {
  muted: boolean;
  onToggleSound: () => void;
  onNavigate: (mode: AppMode) => void;
  viewSwitch: SolanaFilmProps['viewSwitch'];
  brandRef: (el: HTMLElement | null) => void;
  worldsRef: (el: HTMLElement | null) => void;
  actionsRef: (el: HTMLElement | null) => void;
}) {
  const [compact, setCompact] = useState(() => window.matchMedia('(max-width: 760px)').matches);
  useEffect(() => {
    const query = window.matchMedia('(max-width: 760px)');
    const sync = () => setCompact(query.matches);
    sync();
    query.addEventListener('change', sync);
    return () => query.removeEventListener('change', sync);
  }, []);

  return (
    <header className="fp-top origins-topbar">
      <div ref={brandRef} className="fp-brand">
        <img src={markUrl} alt={compact ? 'Origins' : ''} className="fp-brand-mark" />
        {!compact && (
          <span className="fp-brand-text">
            <span className="fp-brand-name">Origins</span>
            <span className="fp-brand-src"><Attribution variant="compact" /></span>
          </span>
        )}
      </div>
      <div ref={worldsRef} className="fp-top-center">
        <ModeSwitch mode="solana" onNavigate={onNavigate} compact={compact} />
      </div>
      <div ref={actionsRef} className="fp-top-right">
        {viewSwitch?.(compact)}
        <SoundToggle muted={muted} onToggle={onToggleSound} />
      </div>
    </header>
  );
}

/** The geological chapter paired with the market phase it was cut from ("Asteroid · 2022 Crash (Terra & FTX)"). */
function eraKicker(era: DetectedEra): string {
  return `${era.earthEra} · ${ERA_CRYPTO_META[era.id].marketName}`;
}

/**
 * One unbreakable group: non-breaking spaces ("2 Dec 2026"), non-breaking hyphens ("ALL‑TIME") and a
 * word joiner after an en dash ("2023–24"), so a phone never splits a date, a range or a compound.
 */
const nb = (s: string) => s.replace(/ /g, '\u00A0').replace(/-/g, '\u2011').replace(/–/g, '–\u2060');
/** " · " bound to the group after it: a wrap may only fall before the dot, never strand it at a line end. */
const DOT = ' ·\u00A0';

/** The corner HUD's meta line with every group unbreakable: "day 1,234 · 2 Dec 2026 · SOL $142.10". */
const hudMeta = (day: number, date: string, price: number) =>
  [nb(`day ${day.toLocaleString('en-US')}`), nb(date), nb(`SOL ${Number.isFinite(price) ? fmtUsd(price) : '—'}`)].join(DOT);

/** The offset box, ignoring entrance transforms. Nested HUD pieces sit inside one positioned wrapper. */
function useOffsetRect(nested = false): [(HudObstacle & { parentH: number }) | null, (el: HTMLElement | null) => void] {
  const [rect, setRect] = useState<(HudObstacle & { parentH: number }) | null>(null);
  const roRef = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLElement | null) => {
    roRef.current?.disconnect();
    roRef.current = null;
    if (!el) return;
    const measure = () => {
      const wrapper = nested && el.offsetParent instanceof HTMLElement ? el.offsetParent : null;
      const parent = wrapper ? wrapper.offsetParent : el.offsetParent;
      const next = {
        x: el.offsetLeft + (wrapper?.offsetLeft ?? 0),
        y: el.offsetTop + (wrapper?.offsetTop ?? 0),
        w: el.offsetWidth,
        h: el.offsetHeight,
        parentH: parent?.clientHeight ?? window.innerHeight,
      };
      setRect((r) => (r && r.x === next.x && r.y === next.y && r.w === next.w && r.h === next.h && r.parentH === next.parentH ? r : next));
    };
    measure();
    if (typeof ResizeObserver !== 'undefined') {
      roRef.current = new ResizeObserver(measure);
      roRef.current.observe(el);
      if (el.offsetParent) roRef.current.observe(el.offsetParent);
    }
  }, [nested]);
  return [rect, ref];
}

function CornerHud({
  hudRef,
  era,
  progress,
  day,
  date,
  price,
}: {
  hudRef: (el: HTMLElement | null) => void;
  era: DetectedEra | undefined;
  progress: number;
  day: number;
  date: string;
  price: number;
}) {
  return (
    <div ref={hudRef} className="origins-corner origins-film-corner">
      <div className="origins-corner-rule" aria-hidden>
        <span className="origins-corner-line">
          <span className="origins-corner-circle" style={{ left: `${(clamp(progress, 0, 1) * 100).toFixed(2)}%` }} />
        </span>
      </div>
      <div className="origins-corner-text">
        <span className="origins-corner-era">{era ? ERA_CRYPTO_META[era.id].marketName : '…'}</span>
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
  hint: ReactNode;
  onWallet: () => void;
  cardRef: (el: HTMLElement | null) => void;
}) {
  // Whisper-clean: the stop's title, its one big stat, one short sentence. The numbers live on the Data Board.
  return (
    <section ref={cardRef} className="story-card" aria-live="polite" aria-label={`Stop ${index + 1} of ${count}: ${m.catalyst.title}`}>
      <h2 className="story-card-title">
        {m.catalyst.title} {!/\b\d{4}\b/.test(m.catalyst.title) && <span>{m.when}</span>}
      </h2>
      <p className="story-card-big">{m.big}</p>
      <p className="story-card-label">{m.label}</p>
      <p className="story-card-body">{m.catalyst.lede}</p>
      {m.today && (
        <div className="story-card-ctas">
          <button type="button" className="origins-pill story-wallet-btn" onClick={onWallet}>
            Walk your wallet <ArrowIcon />
          </button>
        </div>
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
  playing,
  playMs,
  playKey,
  onPlay,
  onData,
  compact,
}: {
  onFieldNotes: () => void;
  onSurvival: () => void;
  onRules: () => void;
  rulesOn: boolean;
  playing: boolean;
  /** How long the film holds on the current stop (the progress line's fill time). */
  playMs: number;
  /** Restarts the progress line on each stop. */
  playKey: number;
  onPlay: () => void;
  /** Reopens the current stop's Data Board. */
  onData: () => void;
  compact: boolean;
}) {
  const cls = compact ? 'origins-pill origins-pill-sm' : 'origins-pill';
  const playLabel = playing ? 'Pause' : 'Play film';
  return (
    <nav className="origins-actions" aria-label="Chapter tools">
      <button
        className={`${cls} origins-play${compact ? ' origins-play-icon' : ''}${playing ? ' origins-pill-on' : ''}`}
        onClick={onPlay}
        aria-pressed={playing}
        aria-label={compact ? playLabel : undefined}
        title={`${playLabel} (Space)`}
      >
        <Icon d={playing ? 'M9 5v14M15 5v14' : 'M8 5.5v13l10.5-6.5z'} />
        {!compact && playLabel}
        {playing && <span key={playKey} className="origins-play-line" style={{ '--play-ms': `${playMs}ms` } as CSSProperties} aria-hidden />}
      </button>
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
      <button className={cls} onClick={onData} title="This stop's Data Board (D)">
        <Icon d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
        Data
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
  onSwitchWallet: () => void;
  onPrev: () => void;
  onNext: () => void;
  eraRef: (el: HTMLElement | null) => void;
  actions: ReactNode;
}) {
  const m = p.stop;
  return (
    <>
      <div className="origins-mobile-tap">
        <button className="origins-tap-zone" onClick={(e) => tapThrough(e, p.onPrev)} aria-label="Previous stop" disabled={p.index <= 0} />
        <button className="origins-tap-zone" onClick={(e) => tapThrough(e, p.onNext)} aria-label="Next stop" disabled={p.index >= p.count - 1} />
      </div>

      <div className="origins-mobile-top origins-film-mobile-top">
        <div className="origins-progress" aria-label={`Stop ${p.index + 1} of ${p.count}: ${m.name}`}>
          {Array.from({ length: p.count }, (_, i) => (
            <span key={i} className={i <= p.index ? 'origins-progress-on' : ''} />
          ))}
        </div>
        <div ref={p.eraRef} className="origins-mobile-era">
          <span>{p.era ? ERA_CRYPTO_META[p.era.id].shortLabel : '…'}</span>
          <span className="origins-mobile-era-meta">{hudMeta(p.day, p.date, p.price)}</span>
        </div>
      </div>

      <div key={m.key} ref={p.heroRef} className="origins-mobile-hero" aria-live="polite">
        <span className="origins-mobile-title">
          {m.catalyst.title} {!/\b\d{4}\b/.test(m.catalyst.title) && <span>{m.when}</span>}
        </span>
        <span className="origins-mobile-big">{m.big}</span>
        <span className="origins-mobile-sub">{m.label}</span>
        <p className="origins-mobile-body">{m.catalyst.lede}</p>
        {m.today && (
          <div className="story-card-ctas">
            <button type="button" className="origins-pill story-wallet-btn" onClick={p.onSwitchWallet}>
              Walk your wallet <ArrowIcon />
            </button>
          </div>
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
