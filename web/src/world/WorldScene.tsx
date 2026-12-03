// Origins WorldScene — the one living world both lives walk through (docs/VISION.md §5).
//
// Layer stack, back to front (each a real depth plane, docs audit §5 P1.1):
//   1. Sky SVG: gradient, horizon glow, a softly breathing sun (parallax 0).
//   2. Sky canvas: twinkling stars and shooting stars (ParticleCanvas), only in starry eras.
//   3. World SVG: clouds (0.05× + drift) · light shafts · skyline and smoke (far) · far ridge (0.15×)
//      · mid ridge (0.35×) with mid-distance giants · the real SOL ground (1×) with world-pinned
//      pebbles, pulsing cracks and fossils · set pieces · creatures · the rigged gecko · foreground
//      flora (1.35×, sized by 24h volume) · vignette.
//   4. Weather canvas: bubbles, snow, embers, storm rain and flashes, plus tiled film grain.
//
// Nothing is screen-pinned except the sun and the light shafts (both infinitely far): every other
// piece is anchored to a world instant, so the ground never slides beneath it. Every asset is placed
// from art/registry.ts via <ArtSprite>, <AnimatedCreature> or <RiggedGecko> — never redrawn.

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode, type RefObject } from 'react';
import { ART, ArtSharedDefs, ArtSprite, type CreatureKey, type FloraKey } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas, RiggedGecko, type ParticleMode } from '../anim/index.ts';
import { HatchShells } from '../anim/RiggedGecko.tsx';
import { INK, PALETTES, lerpHex, lerpPalette, type EraPalette } from './palettes.ts';
import {
  DEF_HOT,
  DEF_LAVA_MOON,
  DEF_METEOR_TRAIL,
  DEF_SEAM,
  DEF_SOFT,
  DEF_SUN,
  DEF_VIGNETTE,
  citySkyline,
  createRng,
  fogEdge,
  glacier,
  lavaMoon,
  lightShafts,
  meteor,
  plume,
  reefMound,
  ridgeCrater,
  treeline,
  wisp,
  type Tower,
} from './atmosphere.ts';
import {
  BANDS,
  DAY_MS,
  DEEP_STRATA,
  FOCUS_FRAC,
  PARALLAX,
  STRATA_OFFSETS,
  buildViewport,
  cellHash,
  eraAt,
  layerXAtTs,
  parallaxMountainPath,
  parallaxRidgeY,
  ridgeAt,
  slopeAngleDeg,
  visibleCells,
  type TerrainViewport,
} from './terrain.ts';
import type { DailyPoint, DetectedEra, EraThresholds } from '../../../shared/types.ts';
import type { EraId, RuleOverlays } from '../../../shared/eras.ts';
import { formatTicker } from './cryptoMeta.ts';

// ---------------------------------------------------------------------------
// Placement contracts (shared with WalletLife)
// ---------------------------------------------------------------------------

export interface WorldCreaturePlacement {
  id: string;
  name: CreatureKey;
  ts: number;
  eraId?: EraId;
  scale: number;
  dy?: number;
  flipX?: boolean;
  depthPlane?: 'ground' | 'mid' | 'far';
  label: string;
  detail?: string;
  metric?: string;
  /**
   * A chapter's hero (the Age of giants' sauropod): laid out before the rest of the cast, and free to
   * stand partly behind the gecko, which is drawn over the ground cast.
   */
  hero?: boolean;
}

export interface WorldFossilPlacement {
  id: string;
  kind: 'bone' | 'ammonite';
  ts: number;
  eraId?: EraId;
  depth?: number;
  scale?: number;
  rotate?: number;
  label?: string;
}

export interface WorldMomentEffect {
  kind: 'hatch' | 'impact' | 'summit';
  progress: number; // 0..1
  ts: number;
}

/** A HUD block the cast and pills must stay clear of, in CSS px of the scene box. */
export interface HudObstacle {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface WorldRuleOverlays {
  enabled: boolean;
  overlays: RuleOverlays;
  thresholds: EraThresholds;
}

export interface WorldSceneProps {
  daily: DailyPoint[];
  eras: DetectedEra[];
  focusTs: number;
  spanDays?: number;
  desktop: boolean;
  paletteOverride?: EraPalette;
  /** 0..1: how far to settle from the crossfade into the active chapter's own palette (1 on a held stop). */
  paletteHold?: number;
  /** The gecko's x as a fraction of the frame (default 0.6 desktop, 0.55 portrait). */
  focusFrac?: number;
  /** Lowers the ground band by this many scene px: a low-angle shot with more sky. */
  horizonShift?: number;
  /** The story card / hero copy: no creature or $TICKER pill is drawn underneath them. */
  hudObstacles?: HudObstacle[];
  /** HUD chrome along the top edge (corner HUD, header pills): the meteor never enters behind them. */
  skyObstacles?: HudObstacle[];
  /** Draw the one ATH flag when the walk reaches it (default true; Wallet shows it only on its summit stop). */
  showAthFlag?: boolean;
  activeEraId?: EraId;
  geckoPose?: 'walk' | 'hatch' | 'cheer' | 'startled' | 'none';
  geckoScale?: number;
  geckoFacing?: 1 | -1;
  distanceWalked?: number;
  hatchProgress?: number;
  scrollVelocity?: number;
  stormIntensity?: number;
  volumeNorm?: number;
  momentEffect?: WorldMomentEffect | null;
  creatures?: WorldCreaturePlacement[];
  fossils?: WorldFossilPlacement[];
  oneEraPerFrame?: boolean;
  onInspectCreature?: (creature: WorldCreaturePlacement) => void;
  backProps?: ReactNode;
  frontProps?: ReactNode;
  ruleOverlays?: WorldRuleOverlays;
  showTodayFog?: boolean;
  /** The SOL log-price ruler ($250 · $50 · $10 · $1). Off for the intro's pre-market sea. */
  showPriceRuler?: boolean;
  showWalkTrail?: { fromTs: number; toTs: number };
  reducedMotion?: boolean;
  className?: string;
  ariaLabel?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TRANSITION_DAYS = 20;
const VISIBLE_MARGIN = 120;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeIn = (t: number) => t * t;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
/** Damped spring settle 0 → 1 with a little overshoot (pop-ins). */
const spring = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t));
const f1 = (n: number) => n.toFixed(1);

/** Asteroid choreography (fractions of the set piece): glint → streak → flash → shockwave + shake → crater. */
const IMPACT = { streakEnd: 0.32, flashIn: 0.3, flashPeak: 0.34, flashOut: 0.46, shock: 0.34, shockEnd: 0.72, crater: 0.42 } as const;
/**
 * The impact's billowing dust: flat overlapping puffs (no outlines) in three tone layers that merge into
 * one silhouette per layer. Each is [outward dx, rise, final radius (14–48), layer, start delay]; puffs
 * near the core start first and roll farthest up, the low skirts roll out along the ground.
 */
const DUST_PUFFS: ReadonlyArray<readonly [dx: number, rise: number, r: number, layer: 0 | 1 | 2, delay: number]> = [
  [-196, 18, 30, 0, 0.12], [-150, 64, 40, 0, 0.06], [-88, 118, 46, 0, 0.02], [-24, 150, 48, 0, 0], [52, 132, 44, 0, 0.03],
  [118, 82, 42, 0, 0.05], [182, 30, 34, 0, 0.1], [232, 10, 22, 0, 0.16], [-246, 6, 20, 0, 0.18],
  [-170, 30, 28, 1, 0.1], [-112, 76, 36, 1, 0.05], [-50, 120, 38, 1, 0.02], [18, 104, 40, 1, 0.03], [86, 58, 34, 1, 0.06],
  [150, 22, 26, 1, 0.12], [-210, 0, 16, 1, 0.2], [206, 0, 18, 1, 0.2],
  [-128, 34, 22, 2, 0.08], [-64, 74, 26, 2, 0.04], [-6, 92, 24, 2, 0.05], [54, 64, 20, 2, 0.07], [108, 26, 16, 2, 0.11], [-178, 2, 14, 2, 0.15],
];
/** Dust tone layers, back to front: the palette's smoke shadow, dusty mauve, ember ochre (sun-lit tops). */
const DUST_MAUVE = '#a8687c';
const DUST_OCHRE = '#d9955a';
/** The impact set piece's length (StoryStepper MOMENT_MS.impact), to time the 150ms entry glint. */
const IMPACT_MS = 3800;
const IMPACT_GLINT = 150 / IMPACT_MS;
/** Creatures within this radius (scene px × sc) of the strike flinch when the shockwave lands. */
const FLINCH_RADIUS_PX = 560;
/** The meteor lands this far ahead of the gecko (scene px × sc), never on its head. */
const IMPACT_LEAD_PX = 300;
/** The ATH flag stands this far ahead of the gecko (scene px × sc), so the pole clears its head. */
const FLAG_LEAD_PX = 158;
/** The ATH flag's art bounds (pole at x=0, foot at y=0), from art/props/flag.svg's viewBox. */
const FLAG_BOUNDS = { left: -8, right: 120, top: -190, bottom: 4 } as const;
/** The rigged gecko's bounds in rig units (tail → snout, crest → toes) when facing right. */
const GECKO_BOUNDS = { left: -118, right: 88, top: -122, bottom: 8 } as const;
/** The living push-in's peak scale and its transform-origin (origins.css .origins-scene-cam). */
const PUSH_IN = 1.045;
const PUSH_ORIGIN = { x: 0.6, y: 0.62 } as const;
/** $TICKER pills and price tags keep this far (CSS px) inside the visible frame's sides. */
const PILL_INSET_PX = { desktop: 68, portrait: 24 } as const;
/**
 * Where an impact lands: scene px ahead of the gecko (already × sc), never on its head and inside the
 * visible frame (a phone's cropped sides, the living push-in). The one source of truth for both the
 * meteor and crater here and the cast clearance in SolanaLife, so a creature never stands in the crater.
 */
export function impactLeadPx(o: { desktop: boolean; boxW: number; boxH: number; focusFrac?: number; geckoScale: number; reducedMotion?: boolean }): number {
  const W = o.desktop ? 1600 : 900;
  const H = o.desktop ? 900 : 1600;
  const sc = o.desktop ? 1 : 1.3;
  const cw = o.boxW || W;
  const fit = Math.max(cw / W, (o.boxH || H) / H);
  const ox = (cw - W * fit) / 2;
  const crop = o.reducedMotion ? 0 : 1 - 1 / PUSH_IN;
  const visR = (cw - (1 - PUSH_ORIGIN.x) * cw * crop - ox) / fit;
  const focusX = W * (o.focusFrac ?? (o.desktop ? FOCUS_FRAC.desktop : FOCUS_FRAC.portrait));
  return Math.max(Math.min(IMPACT_LEAD_PX * sc, visR - 60 * sc - focusX), GECKO_BOUNDS.right * o.geckoScale + 70 * sc);
}
/** The same lead in world days at a held span. */
export const impactLeadDays = (leadPx: number, spanDays: number, desktop: boolean) => (leadPx * spanDays) / (desktop ? 1600 : 900);
/** The crater's half-width (scene px × sc, out to its burnt lip at full bloom): the cast keeps clear of it. */
export const CRATER_HALF_PX = 174;

/** Foreground framing props live only in the outer 22% of the visible frame on each side. */
const FORE_EDGE = 0.22;
/** The summit crane: the ground eases down this far (scene px × sc) so the camera rises. */
const SUMMIT_CRANE_PX = 95;
/** The smallest on-screen (CSS px) size of any in-scene label: $TICKER pills and the price ruler. */
const MIN_TYPE_PX = 11.5;
/** The meteor's entry glint sits at least this far (CSS px) inside the visible frame edge it enters by. */
const METEOR_ENTRY_INSET_PX = 28;
/**
 * The ideal approach angle (deg, motion direction): from the upper right, Kurzgesagt-steep, in a
 * landscape frame; a clean ~62° diagonal from the upper left in a portrait one (never a near-vertical
 * drop hugging the right edge), held to a 52–72° band there.
 */
const METEOR_ANGLE = { desktop: 122, portrait: 62 } as const;
const METEOR_BAND = { desktop: [60, 150], portrait: [52, 72] } as const;
/** Resting hatch shells fade out over this many days of camera travel away from the hatch. */
const SHELL_FADE_DAYS = 26;

/**
 * The palette at a focus instant, crossfading (in OKLab) ~20 days across each era boundary. `hold`
 * settles it into the focus chapter's own palette, so a stop that sits just before a boundary holds
 * its true colours instead of a half-blend.
 */
function resolvePalette(focusTs: number, eras: DetectedEra[], override: EraPalette | undefined, hold: number): EraPalette {
  if (override) return override;
  if (eras.length === 0) return PALETTES.hadean;
  // Era i owns [startTs, next.startTs), the same half-open bounds eraAt uses: no gaps, no flashes.
  let i = 0;
  for (let k = 0; k < eras.length; k++) if (focusTs >= eras[k].startTs) i = k;
  const base = PALETTES[eras[i].id];
  const next = eras[i + 1];
  if (next) {
    const start = next.startTs - TRANSITION_DAYS * DAY_MS;
    if (focusTs > start) {
      const t = (focusTs - start) / (TRANSITION_DAYS * DAY_MS);
      const k = (t > 1 ? 1 : t) * (1 - clamp01(hold));
      return k > 0 ? lerpPalette(base, PALETTES[next.id], k) : base;
    }
  }
  return base;
}

/** The scene box's CSS size, so pills and props can respect what `slice` and the push-in crop. */
function useBoxSize(ref: RefObject<HTMLDivElement | null>): { w: number; h: number } | null {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([e]) => {
      const { width: w, height: h } = e.contentRect;
      setBox((b) => (b && Math.abs(b.w - w) < 0.5 && Math.abs(b.h - h) < 0.5 ? b : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return box;
}

/** Raw SVG string → one <g>. Builders return SVG markup; this injects it once. */
function Raw({ html, className }: { html: string; className?: string }): ReactNode {
  return <g className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

function priceLine(values: number[], daily: DailyPoint[], vp: TerrainViewport): string {
  let d = '';
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v <= 0) continue;
    const x = vp.xAtTs(daily[i].ts);
    if (x < -60 || x > vp.W + 60) continue;
    d += `${d ? ' L' : 'M'}${x.toFixed(1)},${vp.yForPrice(v).toFixed(1)}`;
  }
  return d;
}

function markerRuns(markers: boolean[]): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  let start = -1;
  for (let i = 0; i < markers.length; i++) {
    if (markers[i] && start < 0) start = i;
    if (!markers[i] && start >= 0) {
      runs.push([start, i - 1]);
      start = -1;
    }
  }
  if (start >= 0) runs.push([start, markers.length - 1]);
  return runs;
}

export const RULE_COLORS = {
  crash: '#ff5a2a',
  surge: '#7dffa0',
  storm: '#c8a0ff',
} as const;

const assetHeight = (key: FloraKey) => Number(ART[key].viewBox.split(/\s+/)[3]) || 1;

/** Screen-space tiles that repeat every `period` px, shifted by a parallax offset. */
function tileOffsets(offset: number, period: number, W: number): number[] {
  const o = ((offset % period) + period) % period;
  const out: number[] = [];
  for (let x = o - period; x < W + period; x += period) out.push(x);
  return out;
}

/** SOL price ruler on the log-scale ground: the reference prices a trader reads the terrain by. */
const PRICE_TICKS = [250, 50, 10, 1] as const;
const INK_PILL = '#15122a';
const PILL_FONT = "Outfit, system-ui, -apple-system, 'Segoe UI', sans-serif";
/** Outfit 700 averages ~0.6em per glyph; close enough to size a pill without measuring the DOM. */
const pillWidth = (text: string, fontSize: number, padX: number) => text.length * fontSize * 0.6 + padX * 2;

/** The creature's `$TICKER` (its label's first segment), plus a short `$value` metric when it fits. */
function tickerPillText(c: WorldCreaturePlacement): string {
  const ticker = formatTicker(c.label.split(' · ')[0] ?? '');
  if (!ticker) return '';
  const metric = c.metric?.trim();
  return metric && metric.startsWith('$') && metric.length <= 9 ? `${ticker} · ${metric}` : ticker;
}

/** A creature's art bounds in its local viewBox units, so pills and obstacles can sit clear of it. */
function creatureExtent(name: CreatureKey): { left: number; right: number; top: number; bottom: number } {
  const [minX = 0, minY = 0, w = 0, h = 0] = ART[name].viewBox.split(/\s+/).map(Number);
  return { left: minX, right: minX + w, top: minY, bottom: minY + h };
}

const SHAFT_HTML_CACHE = new Map<string, string>();
const SKYLINE_TILE_CACHE = new Map<string, string>();

/** The Hadean meteor shower: start (fractions of W / yTop), streak size, and an intermittent cycle. */
const METEOR_SHOWER = [
  { x: 0.98, y: 0.05, len: 170, w: 6, dur: 5.2, delay: -0.4 },
  { x: 0.78, y: 0.0, len: 120, w: 4.5, dur: 6.8, delay: -2.9 },
  { x: 1.1, y: 0.22, len: 210, w: 7, dur: 7.6, delay: -5.1 },
  { x: 0.6, y: 0.04, len: 100, w: 4, dur: 5.9, delay: -1.7 },
  { x: 0.9, y: 0.3, len: 140, w: 5, dur: 8.4, delay: -6.6 },
] as const;

interface PillRect {
  x: number;
  y: number;
  w: number;
  h: number;
}
const overlaps = (a: PillRect, b: PillRect, pad: number) =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;

// ---------------------------------------------------------------------------
// Age of giants: cropped foreground fern framing
// ---------------------------------------------------------------------------

/** One frond spec: base offset, heading (deg, screen space: -90 is straight up), arch (deg over its length), length. */
type FrondSpec = readonly [bx: number, by: number, heading: number, arch: number, len: number];
interface FernSet {
  back: string;
  front: string;
  /** The drawing's bounds in local units (base near 0,0; fronds rise into -y). */
  box: PillRect;
}

/**
 * A flat fern frond: a tapered rachis plus pointed leaflets on both sides, longest a third of the way up,
 * shrinking to the tip and arching over. One filled path, no strokes. Also grows `box` by its points.
 */
function frondPath([bx, by, heading, arch, len]: FrondSpec, box: { x0: number; y0: number; x1: number; y1: number }): string {
  const N = 16;
  const step = len / N;
  const pts: Array<[number, number, number]> = [];
  let x = bx;
  let y = by;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const phi = ((heading + arch * t * t) * Math.PI) / 180;
    pts.push([x, y, phi]);
    x += Math.cos(phi) * step;
    y += Math.sin(phi) * step;
  }
  const grow = (px: number, py: number) => {
    box.x0 = Math.min(box.x0, px);
    box.y0 = Math.min(box.y0, py);
    box.x1 = Math.max(box.x1, px);
    box.y1 = Math.max(box.y1, py);
  };
  const n = (v: number) => v.toFixed(2);
  // Rachis: a tapered sliver from the base to the tip.
  const left: string[] = [];
  const right: string[] = [];
  for (let i = 0; i <= N; i++) {
    const [px, py, phi] = pts[i];
    const w = 0.022 * len * (1 - 0.9 * (i / N));
    left.push(`${n(px - Math.sin(phi) * w)},${n(py + Math.cos(phi) * w)}`);
    right.unshift(`${n(px + Math.sin(phi) * w)},${n(py - Math.cos(phi) * w)}`);
    grow(px, py);
  }
  let d = `M${left.join('L')}L${right.join('L')}Z`;
  // Leaflets, swept toward the tip.
  for (let i = 1; i < N; i++) {
    const t = i / N;
    const [px, py, phi] = pts[i];
    const l = len * 0.34 * (1 - t) ** 0.85 * (0.45 + 0.55 * Math.min(1, t / 0.28));
    for (const side of [-1, 1]) {
      const a = phi + side * (Math.PI / 180) * (58 - 18 * t);
      const tx = px + Math.cos(a) * l;
      const ty = py + Math.sin(a) * l;
      const mx = (px + tx) / 2;
      const my = (py + ty) / 2;
      const wx = -Math.sin(a) * l * 0.2;
      const wy = Math.cos(a) * l * 0.2;
      d += `M${n(px)},${n(py)}Q${n(mx + wx)},${n(my + wy)} ${n(tx)},${n(ty)}Q${n(mx - wx)},${n(my - wy)} ${n(px)},${n(py)}Z`;
      grow(tx, ty);
    }
  }
  return d;
}

/** A corner clump of fronds fanning up and inward (+x) from the corner; `mirror` flips it for the right corner. */
function fernSet(back: FrondSpec[], front: FrondSpec[], mirror: boolean): FernSet {
  const box = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity };
  const flip = (f: FrondSpec): FrondSpec => (mirror ? [-f[0], f[1], -180 - f[2], -f[3], f[4]] : f);
  const backD = back.map((f) => frondPath(flip(f), box)).join('');
  const frontD = front.map((f) => frondPath(flip(f), box)).join('');
  return { back: backD, front: frontD, box: { x: box.x0, y: box.y0, w: box.x1 - box.x0, h: box.y1 - box.y0 } };
}

/** Bottom-left and bottom-right clumps (different fans, so the frame never reads as mirrored). Built once. */
const FERNS = {
  l: fernSet(
    [[-10, 0, -96, 34, 100], [18, 6, -58, 46, 86]],
    [[0, 4, -76, 40, 92], [30, 10, -38, 40, 64]],
    false,
  ),
  r: fernSet(
    [[-6, 2, -88, 30, 96], [22, 8, -48, 44, 74]],
    [[6, 6, -68, 44, 88], [-18, 0, -104, 26, 70]],
    true,
  ),
} as const;
/** Dark-emerald foreground tones: the back fronds, then the nearer ones. */
const FERN_BACK = '#0d3a2b';
const FERN_FRONT = '#14513a';

// ---------------------------------------------------------------------------
// WorldScene
// ---------------------------------------------------------------------------

export function WorldScene(props: WorldSceneProps) {
  const {
    daily,
    eras,
    focusTs,
    spanDays = 300,
    desktop,
    paletteOverride,
    paletteHold = 0,
    focusFrac,
    horizonShift,
    hudObstacles,
    skyObstacles,
    showAthFlag = true,
    activeEraId,
    geckoPose = 'walk',
    geckoScale,
    geckoFacing = 1,
    distanceWalked,
    hatchProgress,
    scrollVelocity = 0,
    stormIntensity = 0,
    volumeNorm = 0.5,
    momentEffect = null,
    creatures,
    fossils,
    oneEraPerFrame = true,
    onInspectCreature,
    backProps,
    frontProps,
    ruleOverlays,
    showTodayFog = false,
    showPriceRuler = true,
    showWalkTrail,
    reducedMotion = false,
    className,
    ariaLabel,
  } = props;

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const rootRef = useRef<HTMLDivElement>(null);
  const camRef = useRef<HTMLDivElement>(null);
  const box = useBoxSize(rootRef);

  const vp = useMemo(
    () => buildViewport({ daily, focusTs, spanDays, desktop, focusFrac, horizonShift }),
    [daily, focusTs, spanDays, desktop, focusFrac, horizonShift],
  );
  // Quantised so a slow hold ramp re-blends at most ~25 times, not every frame.
  const holdQ = Math.round(clamp01(paletteHold) * 24) / 24;
  const palette = useMemo(
    () => resolvePalette(focusTs, eras, paletteOverride, holdQ),
    [focusTs, eras, paletteOverride, holdQ],
  );
  const activeEra = useMemo(
    () => (activeEraId ? eras.find((e) => e.id === activeEraId) : undefined) ?? eraAt(focusTs, eras),
    [activeEraId, focusTs, eras],
  );

  const { W, H, yTop, yBot, sc, xAtTs, tsAtX, yAtTs } = vp;
  const viewBox = desktop ? '0 0 1600 900' : '0 0 900 1600';

  // ---- what the viewer actually sees: `xMidYMax slice` crops a phone's sides, and the living push-in
  // crops a little more around its origin. Everything below is in scene px.
  const cw = box?.w || W;
  const ch = box?.h || H;
  const fit = Math.max(cw / W, ch / H); // CSS px per scene px
  const ox = (cw - W * fit) / 2;
  const oy = ch - H * fit;
  const sceneX = (px: number) => (px - ox) / fit;
  const sceneY = (py: number) => (py - oy) / fit;
  const crop = reducedMotion ? 0 : 1 - 1 / PUSH_IN;
  const vis = {
    l: sceneX(PUSH_ORIGIN.x * cw * crop),
    r: sceneX(cw - (1 - PUSH_ORIGIN.x) * cw * crop),
    t: sceneY(PUSH_ORIGIN.y * ch * crop),
    b: sceneY(ch - (1 - PUSH_ORIGIN.y) * ch * crop),
  };
  const insetPx = desktop ? PILL_INSET_PX.desktop : PILL_INSET_PX.portrait;
  const safeL = Math.max(sceneX(insetPx), vis.l + 12 / fit);
  const safeR = Math.min(sceneX(cw - insetPx), vis.r - 12 / fit);
  const obstacles: PillRect[] = (hudObstacles ?? []).map((o) => {
    const pad = 10; // CSS px of breathing room around the card
    const x0 = sceneX(o.x - pad);
    const y0 = sceneY(o.y - pad);
    return { x: x0, y: y0, w: sceneX(o.x + o.w + pad) - x0, h: sceneY(o.y + o.h + pad) - y0 };
  });
  const hitsHud = (r: PillRect) => obstacles.some((o) => overlaps(r, o, 0));
  /** Scene px for a type size that renders at least MIN_TYPE_PX CSS px on this screen. */
  const typeAtLeast = (scenePx: number) => Math.max(scenePx, MIN_TYPE_PX / fit);
  // Fixed reference scale for the slow sky layers, so camera zoom never slides the clouds.
  const refPxPerDay = W / 300;
  const camDays = focusTs / DAY_MS;

  // ---- living hold: a slow GPU-composited push-in (scale 1 → 1.045 over 12s) whenever the camera
  // settles, eased back to 1 the moment it moves again. WAAPI on the cam div: zero React renders.
  const drift = useRef<{ anim: Animation | null; state: 'idle' | 'drifting' | 'relaxing' }>({ anim: null, state: 'idle' });
  useEffect(() => {
    const el = camRef.current;
    const d = drift.current;
    if (!el || typeof el.animate !== 'function') return;
    if (reducedMotion) {
      d.anim?.cancel();
      d.anim = null;
      d.state = 'idle';
      return;
    }
    const scaleNow = () => {
      const m = getComputedStyle(el).transform;
      const v = m && m !== 'none' ? Number(m.slice(m.indexOf('(') + 1).split(',')[0]) : 1;
      return Number.isFinite(v) && v > 0 ? v : 1;
    };
    const to = (from: number, target: number, duration: number, easing: string) => {
      d.anim?.cancel();
      d.anim = el.animate([{ transform: `scale(${from.toFixed(4)})` }, { transform: `scale(${target})` }], {
        duration,
        easing,
        fill: 'forwards',
      });
    };
    // The focus moved: if a hold was drifting, relax back to 1 (once, not every glide frame).
    if (d.state === 'drifting') {
      to(scaleNow(), 1, 700, 'cubic-bezier(.4,0,.2,1)');
      d.state = 'relaxing';
    }
    // Settled (no focus change for 160ms): start the push-in from wherever the scale is now.
    const id = window.setTimeout(() => {
      to(d.state === 'idle' ? 1 : scaleNow(), 1.045, 12000, 'cubic-bezier(.25,.1,.35,1)');
      d.state = 'drifting';
    }, 160);
    return () => window.clearTimeout(id);
  }, [focusTs, spanDays, reducedMotion]);
  useEffect(() => () => drift.current.anim?.cancel(), []);

  // ---- camera shake: a one-shot when an impact's shockwave lands, added on top of the drift ----
  const lastImpact = useRef(0);
  useEffect(() => {
    const p = momentEffect?.kind === 'impact' ? momentEffect.progress : 0;
    const crossed = lastImpact.current < IMPACT.shock && p >= IMPACT.shock;
    lastImpact.current = p;
    if (!crossed || reducedMotion) return;
    const amp = 16;
    const frames: Keyframe[] = [];
    for (let i = 0; i <= 14; i++) {
      const d = amp * Math.exp(-i / 4.5);
      const x = i === 14 ? 0 : (i % 2 ? -1 : 1) * d * (0.6 + 0.4 * Math.sin(i * 2.1));
      const y = i === 14 ? 0 : (i % 3 === 0 ? -1 : 1) * d * 0.6;
      frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` });
    }
    camRef.current?.animate(frames, { duration: 700, easing: 'linear', composite: 'add' });
    // Every visible creature inside the shockwave flinches for 300ms: a squash, a hop away, a settle.
    const k = vp.sc;
    camRef.current?.querySelectorAll<SVGGElement>('[data-flinch]').forEach((el) => {
      const dx = Number(el.dataset.flinch);
      if (!Number.isFinite(dx) || Math.abs(dx) > FLINCH_RADIUS_PX * k) return;
      const away = (dx < 0 ? -1 : 1) * 12 * k;
      el.animate(
        [
          { transform: 'translate(0px, 0px) scale(1, 1)' },
          { transform: `translate(${(away * 0.4).toFixed(1)}px, 0px) scale(1.12, 0.84)`, offset: 0.22 },
          { transform: `translate(${away.toFixed(1)}px, ${(-16 * k).toFixed(1)}px) scale(0.94, 1.08)`, offset: 0.55 },
          { transform: 'translate(0px, 0px) scale(1, 1)' },
        ],
        { duration: 300, easing: 'cubic-bezier(.3,.7,.4,1)' },
      );
    });
  }, [momentEffect, reducedMotion, vp.sc]);

  // ---- set pieces in play, and where the gecko stands (the cast and pills stay clear of both) ------
  const eraMoments = activeEra?.keyMoments ?? [];
  // A set piece only plays inside its own chapter (no Ice-age meteors).
  const effect =
    momentEffect &&
    (!oneEraPerFrame || !activeEra || (momentEffect.ts >= activeEra.startTs && momentEffect.ts < activeEra.endTs + DAY_MS))
      ? momentEffect
      : null;
  const impactP = effect?.kind === 'impact' ? effect.progress : -1;
  const summitP = effect?.kind === 'summit' ? effect.progress : -1;

  // Startled by the impact, it hops back a step away from the strike.
  const hopBack = impactP >= IMPACT.shock ? -26 * sc * geckoFacing * easeOut(seg(impactP, IMPACT.shock, 0.5)) : 0;
  const gx = xAtTs(focusTs) + hopBack;
  const gy = yAtTs(focusTs);
  const pose = geckoPose;
  const gScale = geckoScale ?? (desktop ? 1.3 : 1.75);
  // The rig's real bounds × its scale (≈268×168 at 1600w), mirrored with its facing.
  const geckoBox: PillRect | null =
    pose === 'none'
      ? null
      : {
          x: gx + (geckoFacing === 1 ? GECKO_BOUNDS.left : -GECKO_BOUNDS.right) * gScale,
          y: gy + GECKO_BOUNDS.top * gScale,
          w: (GECKO_BOUNDS.right - GECKO_BOUNDS.left) * gScale,
          h: (GECKO_BOUNDS.bottom - GECKO_BOUNDS.top) * gScale,
        };

  // The one ATH flag (the highest summit of the whole life): no flag on lesser cycle peaks.
  const athTs = useMemo(() => {
    let best: { ts: number; price: number } | null = null;
    for (const e of eras) for (const m of e.keyMoments) if (m.kind === 'summit' && (!best || m.price > best.price)) best = m;
    return best?.ts ?? null;
  }, [eras]);
  const flagX = (ts: number) => xAtTs(ts) + FLAG_LEAD_PX * sc;
  // The planted flag's real bounds (pole + cloth, from flag.svg's viewBox) × the scale it is drawn at.
  const flagScale = desktop ? 1.1 : 1.3;
  const flagBox = (ts: number): PillRect => {
    const fx = flagX(ts);
    const fy = yAtTs(tsAtX(fx));
    return { x: fx + FLAG_BOUNDS.left * flagScale, y: fy + FLAG_BOUNDS.top * flagScale, w: (FLAG_BOUNDS.right - FLAG_BOUNDS.left) * flagScale, h: (FLAG_BOUNDS.bottom - FLAG_BOUNDS.top) * flagScale };
  };

  // ---- clouds: 0.05× parallax plus a slow CSS drift; the pattern repeats every 6 cells ---------
  const CLOUD_CELL = 520 * sc;
  const CLOUD_PERIOD_CELLS = 6;
  const cloudPeriod = CLOUD_CELL * CLOUD_PERIOD_CELLS;
  const cloudOffset = -camDays * refPxPerDay * PARALLAX.clouds;
  const cloudsHtml = useMemo(() => {
    if (!palette.cloud) return '';
    let html = '';
    for (let k = 0; k < CLOUD_PERIOD_CELLS; k++) {
      const h1 = cellHash(k, 0x21);
      const h2 = cellHash(k, 0x22);
      const h3 = cellHash(k, 0x23);
      html += wisp(
        k * CLOUD_CELL + h1 * CLOUD_CELL * 0.5,
        60 * sc + h2 * yTop * 0.42,
        (260 + h3 * 300) * sc,
        (24 + h1 * 20) * sc,
        palette.cloud,
        0.4 + h2 * 0.35,
      );
    }
    return html;
  }, [palette.cloud, CLOUD_CELL, sc, yTop]);

  // ---- chapter landmarks: one signature Kurzgesagt set per chapter, on its own depth plane ------
  const landmark = paletteOverride ? paletteOverride.id : (activeEra?.id ?? palette.id);
  const farOffset = -camDays * refPxPerDay * PARALLAX.far;
  const wantSkyline = palette.skyline || landmark === 'first-cities';
  const skylineHtml = useMemo(() => {
    if (!wantSkyline) return '';
    const key = `${W}:${yTop}:${sc}`;
    let html = SKYLINE_TILE_CACHE.get(key);
    if (!html) {
      // One W-wide tile of contiguous towers, standing in front of the far ridge; the mid ridge hides
      // their feet, so the lit tops read as a city on the horizon.
      const rng = createRng(0x40);
      const towers: Tower[] = [];
      let x = 0;
      let k = 0;
      while (x < W) {
        const w = (22 + rng() * 32) * sc;
        const tall = rng();
        const h = (tall > 0.8 ? 190 + rng() * 70 : 80 + rng() * 110) * sc;
        towers.push({ x, baseY: yTop - 10 * sc, w, h, seed: k++ });
        x += w + (rng() < 0.3 ? 6 + rng() * 14 : 1) * sc;
      }
      html = citySkyline(towers, sc);
      SKYLINE_TILE_CACHE.set(key, html);
    }
    return html;
  }, [wantSkyline, W, yTop, sc]);

  const wantShafts = palette.shafts || landmark === 'first-life' || landmark === 'cambrian';
  const shaftsHtml = useMemo(() => {
    if (!wantShafts) return '';
    const key = `${W}:${H}:${sc}`;
    let html = SHAFT_HTML_CACHE.get(key);
    if (!html) {
      html = lightShafts(createRng(0x30), 'shared', 7, -W * 0.2, W * 1.2, H, sc);
      SHAFT_HTML_CACHE.set(key, html);
    }
    return html;
  }, [wantShafts, W, H, sc]);

  // Mid-plane landmarks, anchored to world time on the mid ridge (0.35×), so they glide with it.
  const midY = (x: number) => parallaxRidgeY(vp, x, BANDS.mid);
  const midCells = (cellDays: number, salt: number, density: number) => {
    const out: Array<{ i: number; x: number; h: number }> = [];
    for (const i of visibleCells(vp, PARALLAX.mid, cellDays, 260)) {
      if (cellHash(i, salt) > density) continue;
      const x = layerXAtTs(vp, (i + 0.2 + 0.6 * cellHash(i, salt + 1)) * cellDays * DAY_MS, PARALLAX.mid);
      if (x < -260 * sc || x > W + 260 * sc) continue;
      out.push({ i, x, h: cellHash(i, salt + 2) });
    }
    return out;
  };
  let backLandmark = ''; // before the mid ridge (its base is hidden by the ridge)
  let midLandmark = ''; // on the mid ridge
  const midSmoke: ReactNode[] = [];
  const herd: ReactNode[] = [];
  if (landmark === 'first-life' || landmark === 'cambrian') {
    for (const c of midCells(80, 0x81, 0.7)) midLandmark += reefMound(c.x, midY(c.x) + 14 * sc, (130 + 110 * c.h) * sc, sc, c.i);
  } else if (landmark === 'asteroid') {
    for (const c of midCells(120, 0x84, 0.6)) {
      const y = midY(c.x) + 8 * sc;
      const w = (42 + 34 * c.h) * sc;
      midLandmark += ridgeCrater(c.x, y, w, sc);
      midSmoke.push(
        <g key={`cs-${c.i}`} transform={`translate(${f1(c.x)} ${f1(y - w * 0.3)})`}>
          <g className={reducedMotion ? undefined : 'ws-curl'} style={reducedMotion ? undefined : { animationDelay: `${(-c.h * 6).toFixed(2)}s` }}>
            <Raw html={plume(0, 0, 0.42 * sc, palette.smoke ?? '#8a3a5a')} />
          </g>
        </g>,
      );
    }
  } else if (landmark === 'mammals') {
    const pts: Array<[number, number, number]> = [];
    const back: Array<[number, number, number]> = [];
    for (const i of visibleCells(vp, PARALLAX.mid, 9, 120)) {
      const x = layerXAtTs(vp, (i + cellHash(i, 0x87)) * 9 * DAY_MS, PARALLAX.mid);
      if (x < -60 || x > W + 60) continue;
      const h = (26 + 38 * cellHash(i, 0x88)) * sc;
      (cellHash(i, 0x89) < 0.4 ? back : pts).push([x, midY(x) + 8 * sc, h]);
    }
    midLandmark += treeline(back, '#8d9157') + treeline(pts, '#66713f');
  } else if (landmark === 'ice-age') {
    for (const c of midCells(95, 0x8a, 0.7)) {
      backLandmark += glacier(c.x, midY(c.x) + 20 * sc, (150 + 120 * c.h) * sc, (120 + 110 * cellHash(c.i, 0x8d)) * sc, sc);
    }
  } else if (landmark === 'giants') {
    // A small, far, hazy herd: clearly atmospheric depth, never a giant standing behind the gecko.
    for (const c of midCells(110, 0x8e, 0.65)) {
      if (Math.abs(c.x - vp.focusX) < 300 * sc) continue;
      herd.push(
        <AnimatedCreature
          key={`herd-${c.i}`}
          name="grazer"
          x={c.x}
          y={midY(c.x) + 7 * sc}
          scale={(0.16 + 0.05 * c.h) * sc}
          flipX={cellHash(c.i, 0x91) < 0.5}
          depthPlane="far"
          phaseSeed={`herd-${c.i}`}
          reducedMotion={reducedMotion}
        />,
      );
    }
  }

  // ---- the ground's world-pinned decor ----------------------------------------------------------
  const deepBase = palette.ground[4];
  const deepFills = useMemo(() => DEEP_STRATA.map((b) => lerpHex(deepBase, INK, b.ink)), [deepBase]);
  const pebbles: ReactNode[] = [];
  for (const i of visibleCells(vp, 1, 7, 40)) {
    if (cellHash(i, 0x51) < 0.45) continue;
    const ts = (i + cellHash(i, 0x52)) * 7 * DAY_MS;
    const x = xAtTs(ts);
    if (x < -40 || x > W + 40) continue;
    const dep = (22 + cellHash(i, 0x53) * 240) * sc;
    const rx = (5 + cellHash(i, 0x54) * 16) * sc;
    const surface = dep < 60 * sc;
    pebbles.push(
      <ellipse
        key={i}
        cx={f1(x)}
        cy={f1(yAtTs(ts) + dep)}
        rx={f1(rx)}
        ry={f1(rx * 0.42)}
        fill={surface ? palette.ground[0] : INK}
        opacity={surface ? 0.3 : 0.12}
      />,
    );
  }

  const cracks: ReactNode[] = [];
  if (palette.cracks || palette.id === 'hadean') {
    for (const i of visibleCells(vp, 1, 45, 300)) {
      if (cellHash(i, 0x61) < 0.35) continue;
      const t0 = (i + cellHash(i, 0x62) * 0.5) * 45 * DAY_MS;
      const d0 = (30 + cellHash(i, 0x63) * 90) * sc;
      const step = (4 + cellHash(i, 0x64) * 3) * DAY_MS;
      const pts: string[] = [];
      for (let j = 0; j < 7; j++) {
        const ts = t0 + j * step;
        pts.push(`${f1(xAtTs(ts))},${f1(yAtTs(ts) + d0 + (j % 2 ? 14 : -6) * sc)}`);
      }
      const d = pts.join(' ');
      cracks.push(
        <g
          key={i}
          className={reducedMotion ? undefined : 'ws-crack'}
          style={reducedMotion ? undefined : { animationDelay: `${(-cellHash(i, 0x65) * 3).toFixed(2)}s` }}
        >
          <polyline points={d} fill="none" stroke="#ff6a2a" strokeWidth={12 * sc} strokeOpacity=".25" strokeLinejoin="round" />
          <polyline points={d} fill="none" stroke="#ffb347" strokeWidth={3.5 * sc} strokeLinejoin="round" />
        </g>,
      );
    }
  }

  // ---- foreground flora at 1.35×, anchored to world time, lushness from 24h volume --------------
  // Species come strictly from the active chapter's palette (never from a tile's own date), so no
  // reef grows in the Hadean and no Mammal-age tree stands in the First Cities. They are framing
  // silhouettes: only in the outer 22% of the visible frame (free to crop off the edge), shaded
  // toward ink, sinking out of frame as they drift toward the centre, so none ever stands under the gecko.
  const floraKeys = paletteOverride?.flora ?? (activeEra ? PALETTES[activeEra.id].flora : palette.flora);
  const flora: ReactNode[] = [];
  if (floraKeys.length > 0) {
    const FLORA_CELL_DAYS = 150;
    const lush = 0.8 + 0.45 * clamp01(volumeNorm);
    const target = (H - yBot) * 1.3 * lush;
    for (const i of visibleCells(vp, PARALLAX.fore, FLORA_CELL_DAYS, 500)) {
      const ts = (i + 0.15 + 0.7 * cellHash(i, 0x71)) * FLORA_CELL_DAYS * DAY_MS;
      const x = layerXAtTs(vp, ts, PARALLAX.fore);
      if (x < -420 * sc || x > W + 420 * sc) continue;
      const key = floraKeys[Math.floor(cellHash(i, 0x72) * floraKeys.length) % floraKeys.length];
      const s = Math.max(0.6, Math.min(2.2, target / assetHeight(key)));
      const visW = vis.r - vis.l;
      const inward = Math.min(x - (vis.l + FORE_EDGE * visW), vis.r - FORE_EDGE * visW - x); // > 0: inside the middle 56%
      // Drifting toward the centre, a prop sinks below the frame's bottom edge at full opacity (never a
      // see-through ghost), and is gone by the time it is 6% inside the outer band.
      const sinkT = inward <= 0 ? 0 : inward / (0.06 * visW);
      if (sinkT >= 1) continue;
      const sink = easeIn(sinkT) * (assetHeight(key) * s + 12 * sc);
      const sway = 4.5 + 2.5 * cellHash(i, 0x74);
      flora.push(
        <g key={i} transform={`translate(${f1(x)} ${f1(H + 6 + sink)})`}>
          <g
            className={reducedMotion ? undefined : 'ws-sway-flora'}
            style={reducedMotion ? undefined : { animationDuration: `${sway.toFixed(2)}s`, animationDelay: `${(-cellHash(i, 0x75) * sway).toFixed(2)}s` }}
          >
            <ArtSprite name={key} scale={s} flipX={cellHash(i, 0x73) < 0.5} />
          </g>
        </g>,
      );
    }
  }

  // ---- one era per frame: only this chapter's cast, only what is on screen ---------------------
  // Hard obstacles: the gecko, the ATH flag and the HUD copy. A swimmer under the copy sinks until it
  // clears it; anything still buried fades out (and loses its pill) instead of hiding under a card.
  const inEra = (eraId?: EraId) => !oneEraPerFrame || !eraId || !activeEra || eraId === activeEra.id;
  // The meteor lands ahead of the gecko on the ground, never on its head, and inside the visible frame
  // (a phone crops its sides). Held in world time (days at the current zoom), so a cooled crater stays
  // put when the walk comes back.
  const leadPx = impactLeadPx({ desktop, boxW: cw, boxH: ch, focusFrac, geckoScale: gScale, reducedMotion });
  const impactLeadMs = leadPx / vp.pxPerMs;
  const impactX = impactP >= 0 ? xAtTs(effect!.ts + impactLeadMs) : null;
  const flagTs = showAthFlag && athTs !== null && eraMoments.some((m) => m.ts === athTs) && (effect?.kind === 'summit' && effect.ts === athTs ? summitP >= 0.25 : focusTs >= athTs) ? athTs : null;
  // ---- SOL price ruler: faint log-price reference lines, frosted ink tags at the right margin -----
  // Laid out first: the tags are hard obstacles for the cast and their $TICKER pills.
  const rulerLines: ReactNode[] = [];
  const rulerTags: ReactNode[] = [];
  const rulerBoxes: PillRect[] = [];
  for (const p of showPriceRuler ? PRICE_TICKS : []) {
    const lp = Math.log(p);
    if (lp < vp.lo || lp > vp.hi) continue; // priceToY clamps, so an off-range price would pile up
    const y = vp.yForPrice(p);
    if (y < yTop - 30 || y > yBot + 10) continue;
    const label = `$${p}`;
    const fs = typeAtLeast(12 * sc);
    const ph = fs * (20 / 12);
    const pw = pillWidth(label, fs, fs * (8 / 12));
    // Inside the visible frame (a phone's cropped sides, the push-in), never clipped at the edge.
    const px = safeR - pw;
    // A tag that would sit on the gecko is dropped: the hero is never labelled over.
    if (geckoBox !== null && overlaps({ x: px, y: y - ph / 2, w: pw, h: ph }, geckoBox, 4 * sc)) continue;
    rulerBoxes.push({ x: px, y: y - ph / 2, w: pw, h: ph });
    rulerLines.push(
      <line key={p} x1={0} x2={f1(px - 8 * sc)} y1={f1(y)} y2={f1(y)} stroke="#fff" opacity="0.11" strokeWidth={1.5 * sc} strokeDasharray="4 8" />,
    );
    // A frosted dark-ink pill at full strength: ≥8:1 even over Today's white fog and the Ice-age snow.
    rulerTags.push(
      <g key={p}>
        <rect x={f1(px)} y={f1(y - ph / 2)} width={f1(pw)} height={f1(ph)} rx={f1(ph / 2)} fill={INK_PILL} fillOpacity="0.78" />
        <text
          x={f1(px + pw / 2)}
          y={f1(y)}
          dy="0.35em"
          textAnchor="middle"
          fill="#f4f3ff"
          fontFamily={PILL_FONT}
          fontWeight={600}
          fontSize={f1(fs)}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {label}
        </text>
      </g>,
    );
  }
  const hitsRuler = (r: PillRect, pad: number) => rulerBoxes.some((o) => overlaps(r, o, pad));
  // The planted ATH flag (pole + cloth): a hard obstacle for the cast and their pills alike.
  const flagRect = flagTs !== null ? flagBox(flagTs) : null;

  // Craters (live or cooled) of this chapter: no ground creature stands in one.
  const craterZones: Array<[number, number]> = [];
  for (const m of eraMoments) {
    if (m.kind !== 'impact' || !(effect && effect.ts === m.ts ? impactP >= 0 : focusTs > m.ts)) continue;
    const cx = xAtTs(m.ts + impactLeadMs);
    craterZones.push([cx - CRATER_HALF_PX * sc, cx + CRATER_HALF_PX * sc]);
  }

  const groundCast: ReactNode[] = [];
  const midCast: ReactNode[] = [];
  const tickerPills: Array<{ id: string; text: string; x: number; top: number; bottom: number; ground: boolean }> = [];
  // Holding still, a creature blocked where it stands steps into the nearest open ground instead of
  // vanishing (so a chapter with living tokens never shows an empty frame); mid-glide it just fades.
  const holding = Math.abs(scrollVelocity) < 1e-3;
  const NUDGE_STEPS = [1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6].map((k) => k * 40 * sc);
  // Every creature already standing is an obstacle too (same depth plane, padded), so two never land
  // on top of each other and read as one blob with stacked pills. A hero is laid out first.
  const CAST_PAD = 16 * sc;
  const placedRects: Array<PillRect & { mid: boolean }> = [];
  const castOrder = [...(creatures ?? [])].sort((a, b) => Number(!!b.hero) - Number(!!a.hero));
  for (const c of castOrder) {
    if (!inEra(c.eraId)) continue;
    const mid = c.depthPlane === 'mid' || c.depthPlane === 'far';
    const factor = mid ? PARALLAX.mid : 1;
    const x0 = mid ? layerXAtTs(vp, c.ts, factor) : xAtTs(c.ts);
    if (x0 < -VISIBLE_MARGIN || x0 > W + VISIBLE_MARGIN) continue;
    const ext = creatureExtent(c.name);
    const s = c.scale * sc;
    const layout = (x: number) => {
      const groundY = mid ? parallaxRidgeY(vp, x, BANDS.mid) + 8 * sc : yAtTs(tsAtX(x));
      let y = mid ? groundY : groundY - (c.dy ?? 0) * sc;
      const left = x + (c.flipX ? -ext.right : ext.left) * s;
      const w = (ext.right - ext.left) * s;
      const rectAt = (yy: number): PillRect => ({ x: left, y: yy + ext.top * s, w, h: (ext.bottom - ext.top) * s });
      for (const o of obstacles) {
        if (y < groundY && overlaps(rectAt(y), o, 0)) y = Math.min(groundY, o.y + o.h - ext.top * s);
      }
      return { x, y, r: rectAt(y) };
    };
    const blocked = (r: PillRect) =>
      hitsHud(r) ||
      hitsRuler(r, 6 * sc) ||
      (!c.hero && geckoBox !== null && overlaps(r, geckoBox, (mid ? 40 : 0) * sc)) ||
      (flagRect !== null && overlaps(r, flagRect, (mid ? 20 : 6) * sc)) ||
      (!mid && craterZones.some(([l, rr]) => r.x < rr && r.x + r.w > l)) ||
      placedRects.some((o) => o.mid === mid && overlaps(r, o, CAST_PAD));
    let at = layout(x0);
    let hidden = blocked(at.r);
    if (hidden && holding) {
      for (const d of NUDGE_STEPS) {
        const x = x0 + d;
        if (x < vis.l + 40 * sc || x > vis.r - 40 * sc) continue;
        const cand = layout(x);
        // A creature stepping aside never steps onto any other, in either plane.
        if (blocked(cand.r) || placedRects.some((o) => overlaps(cand.r, o, CAST_PAD))) continue;
        at = cand;
        hidden = false;
        break;
      }
    }
    const { x, y, r } = at;
    if (!hidden) placedRects.push({ ...r, mid });
    const el = (
      <g
        key={c.id}
        className="ws-cast"
        data-flinch={impactX !== null && !hidden ? f1(x - impactX) : undefined}
        style={{ opacity: hidden ? 0 : 1 }}
        pointerEvents={hidden ? 'none' : undefined}
      >
        <AnimatedCreature
          name={c.name}
          x={x}
          y={y}
          scale={s}
          flipX={c.flipX}
          depthPlane={c.depthPlane ?? 'ground'}
          phaseSeed={c.id}
          label={c.label}
          onInspect={onInspectCreature && !hidden ? () => onInspectCreature(c) : undefined}
          reducedMotion={reducedMotion}
        />
      </g>
    );
    (mid ? midCast : groundCast).push(el);
    // A pill only labels a creature the viewer can see: never an orphan for one off-screen or hidden.
    const text = tickerPillText(c);
    if (text && !hidden && x > vis.l + 8 * sc && x < vis.r - 8 * sc) {
      tickerPills.push({ id: c.id, text, x, top: y + ext.top * s, bottom: y + ext.bottom * s, ground: !mid });
    }
  }

  // ---- Age of giants: dark fern fronds cropped along the two bottom corners of the visible frame ---
  // Each clump gets a budget: at most a fifth of the frame wide (the centre-bottom stays open) and a
  // third of it tall, and never higher than the lowest HUD card, ruler tag, gecko or standing creature
  // above its corner. A corner without room for a real frond is left bare rather than squeezed.
  const fernEls: ReactNode[] = [];
  if (landmark === 'giants') {
    const visW = vis.r - vis.l;
    const visH = vis.b - vis.t;
    const maxW = (desktop ? 0.2 : 0.26) * visW;
    const blockers: PillRect[] = [...obstacles, ...rulerBoxes, ...placedRects, ...(geckoBox ? [geckoBox] : []), ...(flagRect ? [flagRect] : [])];
    for (const side of ['l', 'r'] as const) {
      const set = FERNS[side];
      const x0 = side === 'l' ? vis.l : vis.r - maxW;
      let ceil = vis.b - (desktop ? 0.34 : 0.26) * visH;
      for (const o of blockers) if (o.x < x0 + maxW && o.x + o.w > x0) ceil = Math.max(ceil, o.y + o.h + 14 * sc);
      const maxH = vis.b - ceil;
      if (maxH < 70 * sc) continue;
      // The clump's base sits just past the corner, so the frame edge crops it cleanly.
      const k = Math.min(maxW / (set.box.w * 0.92), maxH / (set.box.h * 0.92));
      const tx = side === 'l' ? vis.l - (set.box.x + 0.08 * set.box.w) * k : vis.r - (set.box.x + 0.92 * set.box.w) * k;
      const ty = vis.b - (set.box.y + 0.92 * set.box.h) * k;
      fernEls.push(
        <g key={side} transform={`translate(${f1(tx)} ${f1(ty)}) scale(${k.toFixed(4)})`}>
          <g className={reducedMotion ? undefined : 'ws-sway-flora'} style={reducedMotion ? undefined : { animationDuration: side === 'l' ? '7.4s' : '8.1s' }}>
            <path d={set.back} fill={FERN_BACK} />
            <path d={set.front} fill={FERN_FRONT} />
          </g>
        </g>,
      );
    }
  }

  const fossilEls: ReactNode[] = [];
  for (const f of fossils ?? []) {
    if (!inEra(f.eraId)) continue;
    const x = xAtTs(f.ts);
    if (x < -VISIBLE_MARGIN || x > W + VISIBLE_MARGIN) continue;
    fossilEls.push(
      <g key={f.id}>
        {f.label && <title>{f.label}</title>}
        <ArtSprite
          name={f.kind}
          x={x}
          y={yAtTs(f.ts) + (f.depth ?? 60) * sc}
          scale={(f.scale ?? 1) * (desktop ? 1 : 1.2)}
          rotate={f.rotate ?? 0}
        />
      </g>,
    );
  }

  // ---- set pieces ---------------------------------------------------------------------------------

  // Craters stay (cooled) once an impact has landed; the ATH flag stays once planted. This chapter only.
  const craters: ReactNode[] = [];
  const flags: ReactNode[] = [];
  for (const m of eraMoments) {
    const x = xAtTs(m.ts);
    if (x < -300 || x > W + 300) continue;
    const live = effect && effect.ts === m.ts;
    if (m.kind === 'impact' && (live ? impactP >= IMPACT.crater : focusTs > m.ts)) {
      const cts = m.ts + impactLeadMs;
      const bloom = live ? easeOut(seg(impactP, IMPACT.crater, 0.8)) : 1;
      const heat = live ? 1 - 0.5 * seg(impactP, 0.7, 1) : 0.45;
      craters.push(
        <Crater key={`cr-${m.ts}`} x={xAtTs(cts)} y={yAtTs(cts)} sc={sc} bloom={bloom} heat={heat} smolder={!reducedMotion} />,
      );
    }
    if (m.kind === 'summit' && m.ts === flagTs) {
      const fx = flagX(m.ts);
      const fy = yAtTs(tsAtX(fx));
      const pop = live ? spring(seg(summitP, 0.25, 0.62)) : 1;
      flags.push(
        <g key={`fl-${m.ts}`} transform={`translate(${f1(fx)} ${f1(fy)})`}>
          <g transform={`translate(0 ${f1((1 - Math.min(1, pop)) * -70 * sc)}) scale(${(Math.max(0.001, pop) * flagScale).toFixed(3)})`}>
            {/* The cloth waves on a skewY about the pole, so the pole itself never moves. */}
            <g className={reducedMotion ? undefined : 'ac-flag-wave'}>
              <ArtSprite name="flag" shadow={34} />
            </g>
          </g>
        </g>,
      );
    }
  }

  // Impact: meteor streak (upper right in landscape, upper left in portrait) → blinding white-orange flash → shockwave ring, dust
  // and camera shake → a smoldering crater (the shake is the one-shot above).
  //
  // Where the streak breaks into the sky: a point 28px inside the visible top edge (or the right edge
  // in a landscape frame, the left in a portrait one) whose approach is closest to the ideal angle,
  // never inside (or with its upper streak behind) the HUD chrome.
  const sky: PillRect[] = (skyObstacles ?? []).map((o) => {
    const pad = 18;
    const x0 = sceneX(o.x - pad);
    const y0 = sceneY(o.y - pad);
    return { x: x0, y: y0, w: sceneX(o.x + o.w + pad) - x0, h: sceneY(o.y + o.h + pad) - y0 };
  });
  const inSky = (x: number, y: number) => sky.some((o) => x >= o.x && x <= o.x + o.w && y >= o.y && y <= o.y + o.h);
  const meteorEntry = (ix: number, iy: number): { ex: number; ey: number; ang: number } => {
    const inset = METEOR_ENTRY_INSET_PX / fit;
    const top = vis.t + inset;
    const left = vis.l + inset;
    const right = vis.r - inset;
    const ideal = desktop ? METEOR_ANGLE.desktop : METEOR_ANGLE.portrait;
    const [angLo, angHi] = desktop ? METEOR_BAND.desktop : METEOR_BAND.portrait;
    const cands: Array<[number, number]> = [];
    for (let k = 0; k <= 24; k++) cands.push([left + (right - left) * (k / 24), top]);
    for (let k = 1; k <= 12; k++) cands.push([desktop ? right : left, top + (iy - 260 * sc - top) * (k / 12)]);
    let best: { ex: number; ey: number; ang: number } | null = null;
    let bestErr = Infinity;
    for (const [ex, ey] of cands) {
      const dx = ix - ex;
      const dy = iy - ey;
      if (dy < 260 * sc) continue;
      const ang = (Math.atan2(dy, dx) * 180) / Math.PI;
      if (ang < angLo || ang > angHi) continue;
      // The entry and the upper third of the path stay in open sky; a trail that would run on up
      // behind the HUD off-frame is a last resort.
      if ([0, 0.12, 0.24, 0.36].some((t) => inSky(ex + dx * t, ey + dy * t))) continue;
      const len = Math.hypot(dx, dy);
      const trailHidden = [60, 130, 220].some((d) => inSky(ex - (dx / len) * d * sc, ey - (dy / len) * d * sc));
      const err = Math.abs(ang - ideal) + (trailHidden ? 1000 : 0);
      if (err < bestErr) {
        bestErr = err;
        best = { ex, ey, ang };
      }
    }
    if (best) return best;
    const rad = (ideal * Math.PI) / 180;
    const D = Math.max(0, (iy - top) / Math.sin(rad));
    const ex = Math.max(left, Math.min(right, ix - Math.cos(rad) * D));
    return { ex, ey: top, ang: (Math.atan2(iy - top, ix - ex) * 180) / Math.PI };
  };
  let meteorEl: ReactNode = null;
  let flashEl: ReactNode = null;
  let shockEl: ReactNode = null;
  if (impactP >= 0) {
    const its = effect!.ts + impactLeadMs;
    const ix = xAtTs(its);
    const iy = yAtTs(its);
    if (impactP < IMPACT.streakEnd + 0.02) {
      const { ex, ey, ang } = meteorEntry(ix, iy);
      const e = easeIn(seg(impactP, 0, IMPACT.streakEnd));
      const hx = ix + (ex - ix) * (1 - e);
      const hy = iy + (ey - iy) * (1 - e);
      // A crisp 150ms glint where it breaks into the sky, inside the visible frame.
      const glint = impactP < IMPACT_GLINT ? Math.sin(Math.PI * (impactP / IMPACT_GLINT)) : 0;
      meteorEl = (
        <g pointerEvents="none">
          {glint > 0 && (
            <g transform={`translate(${f1(ex)} ${f1(ey)}) scale(${(sc * (0.6 + 0.8 * glint)).toFixed(3)})`} opacity={glint.toFixed(3)}>
              <circle r={70} fill="url(#origins-hot)" />
              <path d="M0,-58 L7,-7 L58,0 L7,7 L0,58 L-7,7 L-58,0 L-7,-7Z" fill="#fff6c8" />
            </g>
          )}
          <circle cx={hx} cy={hy} r={(70 + 120 * e) * sc} fill="url(#origins-hot)" opacity={0.35 + 0.5 * e} />
          <Raw html={meteor(hx, hy, (420 + 300 * e) * sc, ang, (18 + 16 * e) * sc)} />
        </g>
      );
    }
    const fl =
      impactP < IMPACT.flashIn || impactP > IMPACT.flashOut
        ? 0
        : impactP < IMPACT.flashPeak
          ? seg(impactP, IMPACT.flashIn, IMPACT.flashPeak)
          : 1 - seg(impactP, IMPACT.flashPeak, IMPACT.flashOut);
    if (fl > 0) {
      flashEl = (
        <g pointerEvents="none">
          <circle cx={ix} cy={iy} r={W * 0.9} fill="url(#origins-hot)" opacity={fl} />
          <rect width={W} height={H} fill="#fff6e0" opacity={0.88 * fl * fl} />
        </g>
      );
    }
    if (impactP >= IMPACT.shock) {
      const k = seg(impactP, IMPACT.shock, IMPACT.shockEnd);
      const ring = easeOut(k);
      const dust = easeOut(seg(impactP, IMPACT.shock, 1));
      const dustCol = palette.smoke ?? '#8a3a5a';
      const dustFade = 1 - seg(impactP, 0.6, 1);
      shockEl = (
        <g pointerEvents="none">
          {k < 1 && (
            <>
              <ellipse cx={ix} cy={iy} rx={(30 + 520 * ring) * sc} ry={(10 + 120 * ring) * sc} fill="none" stroke="#fff1b0" strokeWidth={(14 * (1 - ring) + 2) * sc} opacity={0.9 * (1 - k)} />
              <ellipse cx={ix} cy={iy} rx={(20 + 340 * ring) * sc} ry={(8 + 80 * ring) * sc} fill="none" stroke="#ffb347" strokeWidth={6 * sc} opacity={0.7 * (1 - k)} />
            </>
          )}
          {dustFade > 0 &&
            ([dustCol, DUST_MAUVE, DUST_OCHRE] as const).map((fill, layer) => (
              // One opacity per tone layer, so overlapping puffs read as a single flat billow.
              <g key={layer} fill={fill} opacity={(layer === 0 ? 0.62 : layer === 1 ? 0.7 : 0.78) * dustFade}>
                {DUST_PUFFS.filter((d) => d[3] === layer).map(([dx, rise, r0, , delay], j) => {
                  const q = easeOut(clamp01((dust - delay) / (1 - delay)));
                  if (q <= 0) return null;
                  // Rolls outward and up, the higher puffs curling a little farther out as they climb.
                  const roll = 1 + 0.18 * (rise / 150) * q;
                  return <circle key={j} cx={f1(ix + dx * roll * q * sc)} cy={f1(iy - (8 + rise * q) * sc)} r={f1(r0 * (0.35 + 0.65 * q) * sc)} />;
                })}
              </g>
            ))}
        </g>
      );
    }
  }

  // Summit: a warm golden flare over the gecko, and the camera cranes smoothly up and holds there.
  const summitGlow = summitP >= 0 ? Math.sin(Math.PI * Math.min(1, summitP * 1.4)) * 0.6 + 0.4 * seg(summitP, 0.3, 1) : 0;
  const crane = summitP >= 0 ? SUMMIT_CRANE_PX * sc * easeInOutCubic(seg(summitP, 0, 0.7)) : 0;

  // ---- the gecko ---------------------------------------------------------------------------------
  const slope = slopeAngleDeg(focusTs, yAtTs, xAtTs);
  const hatchP = effect?.kind === 'hatch' ? effect.progress : (hatchProgress ?? 1);
  const walked = distanceWalked ?? (focusTs / DAY_MS) * refPxPerDay;

  // The hatch's cracked shells stay resting where the egg fell, fading only as the camera leaves.
  const hatchDone = useRef<{ ts: number; facing: 1 | -1 } | null>(null);
  if (effect?.kind === 'hatch') {
    hatchDone.current = effect.progress >= 1 ? { ts: effect.ts, facing: geckoFacing } : null;
  }
  let shellsEl: ReactNode = null;
  if (hatchDone.current && pose !== 'hatch') {
    const { ts: hts, facing: hf } = hatchDone.current;
    const away = Math.abs(focusTs - hts) / DAY_MS;
    const op = clamp01(1 - away / SHELL_FADE_DAYS);
    if (op > 0) shellsEl = <HatchShells x={xAtTs(hts)} y={yAtTs(hts)} scale={gScale} facing={hf} opacity={op} />;
  }

  // Summit sparkles: a few twinkling stars around the cheering gecko keep the ATH hold alive.
  const summitSparkles: ReactNode[] = [];
  if (summitP >= 0.5 && !reducedMotion) {
    const pts: Array<[number, number, number]> = [[-70, -150, 1], [64, -170, 0.8], [118, -110, 1.1], [-120, -90, 0.7], [20, -205, 0.9]];
    pts.forEach(([dx, dy, k], j) =>
      summitSparkles.push(
        <g key={j} transform={`translate(${f1(gx + dx * sc)} ${f1(gy + dy * sc)}) scale(${(k * sc).toFixed(2)})`}>
          <path className="ws-twinkle" style={{ animationDelay: `${(-j * 0.37).toFixed(2)}s` }} d="M0,-12 L3,-3 L12,0 L3,3 L0,12 L-3,3 L-12,0 L-3,-3Z" fill="#fff6c8" />
        </g>,
      ),
    );
  }

  // The ruler recedes during holds and brightens gently while the camera glides.
  const rulerOpacity = (0.55 + 0.45 * clamp01(Math.abs(scrollVelocity) / 900)).toFixed(2);

  // ---- $TICKER pills: never on the gecko, never on another pill, never under the HUD copy --------
  const pillFs = typeAtLeast(14 * sc);
  const pillH = pillFs * (24 / 14);
  const pillGap = 8 * sc;
  const pillTop = Math.max(vis.t + 8 * sc, desktop ? 84 * sc : H * 0.46);
  const pillBottom = Math.min(vis.b, H) - 8 * sc;
  const placedPills: Array<PillRect & { id: string; text: string; ground: boolean }> = [];
  for (const t of tickerPills) {
    const pw = pillWidth(t.text, pillFs, pillFs * (10 / 14));
    const clampX = (x: number) => Math.max(safeL, Math.min(safeR - pw, x));
    const cx = clampX(t.x - pw / 2);
    const above = t.top - pillGap - pillH;
    const below = t.bottom + pillGap;
    const sideR = clampX(t.x + 24 * sc);
    const sideL = clampX(t.x - pw - 24 * sc);
    // Preferred spots in order: above the art, nudged sideways, stacked higher, then below.
    const candidates: Array<[number, number]> = [
      [cx, above],
      [sideR, above],
      [sideL, above],
      [cx, above - pillH - pillGap],
      [sideR, above - pillH - pillGap],
      [sideL, above - pillH - pillGap],
      [cx, above - 2 * (pillH + pillGap)],
      [cx, below],
      [sideR, below],
      [sideL, below],
    ];
    let spot: PillRect | null = null;
    for (const [x, y] of candidates) {
      if (y < pillTop || y + pillH > pillBottom) continue;
      // A pill clamped far from its creature would label the wrong thing: drop it instead.
      if (Math.abs(x + pw / 2 - t.x) > pw * 0.5 + 40 * sc) continue;
      const r = { x, y, w: pw, h: pillH };
      if (geckoBox && overlaps(r, geckoBox, 4 * sc)) continue;
      if (hitsHud(r) || hitsRuler(r, 6 * sc)) continue;
      if (flagRect && overlaps(r, flagRect, 6 * sc)) continue;
      if (placedPills.some((p) => overlaps(r, p, 6 * sc))) continue;
      spot = r;
      break;
    }
    // No clean spot (a crowded frame): the creature is still tappable, it just goes unlabelled.
    if (spot) placedPills.push({ ...spot, id: t.id, text: t.text, ground: t.ground });
  }

  // ---- Show-the-rules overlays -------------------------------------------------------------------
  const overlays = ruleOverlays?.enabled ? ruleOverlays.overlays : undefined;
  const athPath = overlays ? priceLine(overlays.ath, daily, vp) : '';
  const halfAthPath = overlays ? priceLine(overlays.halfAth, daily, vp) : '';
  const bandRect = (runs: Array<[number, number]>, color: string, keyPrefix: string): ReactNode[] =>
    runs.map(([s, e], i) => {
      const x0 = xAtTs(daily[s].ts);
      const x1 = xAtTs(daily[e].ts);
      if (x1 < -40 || x0 > W + 40) return null;
      return <rect key={`${keyPrefix}-${i}`} x={x0} y={0} width={Math.max(2, x1 - x0)} height={H} fill={color} opacity={0.11} />;
    });

  const latestTs = daily.length ? daily[daily.length - 1].ts : Number.POSITIVE_INFINITY;
  const showFog = showTodayFog && vp.t1 > latestTs;

  // ---- particle layers ------------------------------------------------------------------------------
  const storm = clamp01(stormIntensity);
  const underwater = palette.particles === 'bubbles';
  let weatherMode: ParticleMode = 'none';
  let weatherIntensity = 0.5;
  if (storm > 0.6 && !underwater) {
    weatherMode = 'storm';
    weatherIntensity = storm;
  } else if (underwater) {
    weatherMode = 'bubbles';
    weatherIntensity = 0.35 + 0.65 * clamp01(volumeNorm);
  } else if (palette.particles === 'snow') {
    weatherMode = 'snow';
    weatherIntensity = 0.3 + 0.7 * storm;
  } else if (palette.particles === 'embers') {
    weatherMode = 'embers';
  } else if (palette.cracks || palette.id === 'hadean') {
    weatherMode = 'lava';
  }
  const pxVelocity = scrollVelocity;

  return (
    <div
      ref={rootRef}
      className={`origins-scene${className ? ` ${className}` : ''}`}
      role="group"
      aria-label={ariaLabel ?? 'Solana’s ground, drawn from its real price'}
    >
      <div className="origins-scene-cam" ref={camRef}>
        {/* 1 · sky -------------------------------------------------------------------------------- */}
        <svg className="origins-scene-layer" viewBox={viewBox} preserveAspectRatio="xMidYMax slice" aria-hidden>
          <defs dangerouslySetInnerHTML={{ __html: DEF_SUN }} />
          <defs>
            <linearGradient id={`origins-sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={palette.sky[0]} />
              <stop offset=".55" stopColor={palette.sky[1]} />
              <stop offset=".95" stopColor={palette.sky[2]} />
            </linearGradient>
            <radialGradient id={`origins-glow-${uid}`}>
              <stop offset="0" stopColor={palette.glow} stopOpacity=".85" />
              <stop offset="1" stopColor={palette.glow} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width={W} height={H} fill={`url(#origins-sky-${uid})`} />
          <ellipse cx={W / 2} cy={yTop - 20 * sc} rx={W * 0.75} ry={H * 0.22} fill={`url(#origins-glow-${uid})`} opacity=".7" />
          {palette.sun && (
            <g transform={`translate(${f1(W * 0.68)} ${f1(yTop - 70 * sc)})`}>
              <circle r={200 * sc} fill="url(#origins-sun)" className={reducedMotion ? undefined : 'ws-sun-halo'} />
              <circle r={46 * sc} fill="#fffdf0" />
            </g>
          )}
        </svg>

        {/* 2 · stars ------------------------------------------------------------------------------ */}
        {palette.particles === 'stars' && (
          <ParticleCanvas mode="stars" intensity={0.5} scrollVelocity={pxVelocity} reducedMotion={reducedMotion} />
        )}

        {/* 3 · the world ------------------------------------------------------------------------- */}
        <svg className="origins-scene-layer" viewBox={viewBox} preserveAspectRatio="xMidYMax slice" aria-hidden={!onInspectCreature}>
          <ArtSharedDefs />
          <defs dangerouslySetInnerHTML={{ __html: DEF_HOT + DEF_SUN + DEF_SOFT + DEF_METEOR_TRAIL + DEF_SEAM + DEF_VIGNETTE + DEF_LAVA_MOON }} />
          <defs>
            <linearGradient id={`origins-haze-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={palette.sky[2]} stopOpacity="0" />
              <stop offset=".65" stopColor={palette.sky[2]} stopOpacity=".75" />
              <stop offset="1" stopColor={palette.sky[2]} stopOpacity="0" />
            </linearGradient>
            {/* Foreground framing props: 30% of the way to ink (#15122a), flat, no blur. */}
            <filter id={`origins-fore-${uid}`} x="-5%" y="-5%" width="110%" height="110%" colorInterpolationFilters="sRGB">
              <feColorMatrix type="matrix" values="0.7 0 0 0 0.025  0 0.7 0 0 0.021  0 0 0.7 0 0.049  0 0 0 1 0" />
            </filter>
          </defs>

          {/* clouds (0.05×) + drift */}
          {cloudsHtml && (
            <g transform={`translate(${f1((((cloudOffset % cloudPeriod) + cloudPeriod) % cloudPeriod) - cloudPeriod)} 0)`}>
              <g
                className={reducedMotion ? undefined : 'ws-drift'}
                style={reducedMotion ? undefined : ({ '--ws-drift': `${(-cloudPeriod).toFixed(0)}px` } as CSSProperties)}
              >
                {[0, 1, 2].map((k) => (
                  <g key={k} transform={`translate(${f1(k * cloudPeriod)} 0)`}>
                    <Raw html={cloudsHtml} />
                  </g>
                ))}
              </g>
            </g>
          )}

          {/* underwater light shafts, swaying */}
          {shaftsHtml && <Raw html={shaftsHtml} className={reducedMotion ? undefined : 'ws-shafts'} />}

          {/* Hadean: a giant molten moon rising behind the horizon, and a diagonal meteor shower */}
          {landmark === 'hadean' && (
            <g pointerEvents="none">
              <g className={reducedMotion ? undefined : 'ws-moon-rise'}>
                <Raw html={lavaMoon(W * (desktop ? 0.7 : 0.62), yTop - (desktop ? 70 : 190) * sc, (desktop ? 175 : 150) * sc)} />
              </g>
              {!reducedMotion &&
                METEOR_SHOWER.map((m, j) => (
                  <g key={`ms-${j}`} transform={`translate(${f1(W * m.x)} ${f1(yTop * m.y)})`}>
                    <g
                      className="ws-shower"
                      style={{ animationDuration: `${m.dur}s`, animationDelay: `${m.delay}s`, '--ws-mx': `${f1(-0.53 * 900 * sc)}px`, '--ws-my': `${f1(0.85 * 900 * sc)}px` } as CSSProperties}
                    >
                      <Raw html={meteor(0, 0, m.len * sc, 122, m.w * sc)} />
                    </g>
                  </g>
                ))}
            </g>
          )}

          {/* far layer (0.15×): far ridge, then the First Cities skyline in front of it, smoke */}
          <path d={parallaxMountainPath(vp, BANDS.far)} fill={palette.far} />
          <rect x="0" y={yTop - 260 * sc} width={W} height={300 * sc} fill={`url(#origins-haze-${uid})`} opacity=".55" pointerEvents="none" />
          {skylineHtml &&
            tileOffsets(farOffset, W, W).map((x) => (
              <g key={`sk-${x.toFixed(0)}`} transform={`translate(${f1(x)} 0)`} pointerEvents="none">
                <Raw html={skylineHtml} />
              </g>
            ))}
          {palette.smoke &&
            tileOffsets(farOffset, W * 0.9, W).map((x, i) => (
              <g key={`sm-${i}`} transform={`translate(${f1(x + W * 0.2)} ${f1(yTop + 10 * sc)})`}>
                <g className={reducedMotion ? undefined : 'ws-smoke'} style={{ animationDelay: `${-i * 2.3}s` }}>
                  <Raw html={plume(0, 0, (landmark === 'hadean' ? 1.45 : 1) * sc, palette.smoke!)} />
                </g>
              </g>
            ))}

          {/* mid layer (0.35×): glacial peaks behind it, the mid ridge, its landmark, then giants */}
          {backLandmark && (
            <g pointerEvents="none">
              <Raw html={backLandmark} />
              {!reducedMotion && <ellipse className="ws-shimmer" cx={W / 2} cy={yTop - 90 * sc} rx={W * 0.62} ry={110 * sc} fill="url(#origins-soft)" />}
            </g>
          )}
          <path d={parallaxMountainPath(vp, BANDS.mid)} fill={palette.mid} />
          {midLandmark && <Raw html={midLandmark} />}
          {midSmoke.length > 0 && <g pointerEvents="none">{midSmoke}</g>}
          {herd.length > 0 && <g pointerEvents="none">{herd}</g>}
          {midCast}
          <rect x="0" y={yTop - 120 * sc} width={W} height={170 * sc} fill={`url(#origins-haze-${uid})`} opacity=".35" pointerEvents="none" />

          <g className={reducedMotion ? undefined : 'ws-crane'} style={{ transform: `translateY(${f1(crane)}px)` }}>
            {backProps}

            {/* the real ground: 5 strata from real log-scale prices */}
            {STRATA_OFFSETS.map((dy, i) => (
              <path key={i} d={ridgeAt(vp, dy * sc, H + 80)} fill={palette.ground[i]} />
            ))}
            {/* subterranean bedrock: flat ribbons a shade toward ink, following the surface's curve */}
            {DEEP_STRATA.map((band, i) => (
              <path key={`deep-${i}`} d={ridgeAt(vp, band.dy * sc, H + 80)} fill={deepFills[i]} />
            ))}
            {pebbles}
            {cracks}
            {fossilEls}
            {craters}

            {rulerLines.length > 0 && (
              <g pointerEvents="none" className="ws-ruler" style={{ opacity: rulerOpacity }}>
                {rulerLines}
              </g>
            )}

            {/* Show-the-rules thresholds */}
            {athPath && <path d={athPath} fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth={2.5} strokeDasharray="9 5" />}
            {halfAthPath && <path d={halfAthPath} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth={2} strokeDasharray="2 7" />}
            {overlays && bandRect(markerRuns(overlays.crashMarkers), RULE_COLORS.crash, 'crash')}
            {overlays && bandRect(markerRuns(overlays.cambrianMarkers), RULE_COLORS.surge, 'surge')}
            {overlays && bandRect(markerRuns(overlays.volMarkers), RULE_COLORS.storm, 'storm')}

            {showWalkTrail && <WalkTrail vp={vp} trail={showWalkTrail} />}

            {frontProps}
            {shellsEl}
            {flags}
            {meteorEl}
            {shockEl}
            {groundCast}

            {/* Today's fog is atmosphere, never a tap target: creatures behind it stay tappable. */}
            {showFog && (
              <g pointerEvents="none">
                <Raw html={fogEdge(`today-${uid}`, xAtTs(latestTs), W - xAtTs(latestTs), H)} />
              </g>
            )}

            {summitGlow > 0 && (
              <circle cx={gx} cy={gy - 60 * sc} r={340 * sc} fill="url(#origins-sun)" opacity={summitGlow} pointerEvents="none" />
            )}

            {summitSparkles}

            {pose !== 'none' && (
              <g className={pose === 'cheer' && !reducedMotion ? 'ws-cheer-bob' : undefined}>
              <RiggedGecko
                x={gx}
                y={gy}
                scale={gScale}
                slopeDeg={pose === 'hatch' ? 0 : slope}
                facing={geckoFacing}
                distanceWalked={walked / gScale}
                pose={pose}
                hatchProgress={hatchP}
                reducedMotion={reducedMotion}
              />
              </g>
            )}

            {flora.length > 0 && <g filter={`url(#origins-fore-${uid})`}>{flora}</g>}
          </g>

          {/* Age of giants: the corner fern framing, frame-fixed in front of everything but the labels. */}
          {fernEls.length > 0 && <g pointerEvents="none">{fernEls}</g>}

          {/* $TICKER pills: the creature IS the token. Above its art (below it when the top would clip
              into the HUD), and never a tap target, so a tap still lands on the creature. */}
          {placedPills.length > 0 && (
            <g pointerEvents="none">
              {[true, false].map((ground) => (
                // Ground pills ride the summit crane with the ground they label.
                <g
                  key={ground ? 'g' : 'm'}
                  className={ground && !reducedMotion ? 'ws-crane' : undefined}
                  style={ground ? { transform: `translateY(${f1(crane)}px)` } : undefined}
                >
                  {placedPills
                    .filter((t) => t.ground === ground)
                    .map((t) => (
                      <g key={`pill-${t.id}`}>
                        <rect
                          x={f1(t.x)}
                          y={f1(t.y)}
                          width={f1(t.w)}
                          height={f1(t.h)}
                          rx={f1(t.h / 2)}
                          fill={INK_PILL}
                          fillOpacity="0.78"
                          stroke="#fff"
                          strokeOpacity="0.22"
                          strokeWidth={1}
                        />
                        <text
                          x={f1(t.x + t.w / 2)}
                          y={f1(t.y + t.h / 2)}
                          dy="0.35em"
                          textAnchor="middle"
                          fill="#fff"
                          fontFamily={PILL_FONT}
                          fontWeight={700}
                          fontSize={f1(pillFs)}
                          style={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {t.text}
                        </text>
                      </g>
                    ))}
                </g>
              ))}
            </g>
          )}

          <rect width={W} height={H} fill="url(#origins-vig)" pointerEvents="none" />

          {/* The ruler's tags sit above the fog, the foreground props and the vignette at full
              strength (riding the summit crane with the ground), so they stay legible on white. */}
          {rulerTags.length > 0 && (
            <g pointerEvents="none" className={reducedMotion ? undefined : 'ws-crane'} style={{ transform: `translateY(${f1(crane)}px)` }}>
              {rulerTags}
            </g>
          )}
          {flashEl}
        </svg>

        {/* 4 · weather + grain -------------------------------------------------------------------- */}
        <ParticleCanvas
          mode={weatherMode}
          intensity={weatherIntensity}
          scrollVelocity={pxVelocity}
          reducedMotion={reducedMotion}
          showGrain={!reducedMotion}
        />
      </div>
    </div>
  );
}

/**
 * The impact crater, cut into the ground silhouette: a raised, burnt lip either side, a dark bowl
 * sunk below the surface line and a glowing lava cleft at its floor that cools with `heat`.
 */
function Crater({ x, y, sc, bloom, heat, smolder }: { x: number; y: number; sc: number; bloom: number; heat: number; smolder: boolean }) {
  const r = 120 * sc * (0.3 + 0.7 * bloom);
  const lip = 16 * sc * (0.4 + 0.6 * bloom);
  const deep = r * 0.34;
  // Burnt lip: two raised shoulders rising off the ground line, falling into the bowl.
  const lipPath =
    `M${f1(x - r * 1.45)},${f1(y + 2 * sc)} Q${f1(x - r * 1.12)},${f1(y - lip * 1.1)} ${f1(x - r * 0.92)},${f1(y - lip)} ` +
    `L${f1(x - r * 0.8)},${f1(y + 4 * sc)} L${f1(x + r * 0.8)},${f1(y + 4 * sc)} L${f1(x + r * 0.92)},${f1(y - lip)} ` +
    `Q${f1(x + r * 1.12)},${f1(y - lip * 1.1)} ${f1(x + r * 1.45)},${f1(y + 2 * sc)}Z`;
  const bowl = `M${f1(x - r * 0.92)},${f1(y - lip)} Q${f1(x - r * 0.6)},${f1(y + deep)} ${f1(x)},${f1(y + deep)} Q${f1(x + r * 0.6)},${f1(y + deep)} ${f1(x + r * 0.92)},${f1(y - lip)}Z`;
  const ledge = `M${f1(x - r * 0.62)},${f1(y)} Q${f1(x - r * 0.35)},${f1(y + deep * 0.85)} ${f1(x)},${f1(y + deep * 0.85)} Q${f1(x + r * 0.35)},${f1(y + deep * 0.85)} ${f1(x + r * 0.62)},${f1(y)}Z`;
  // A jagged cleft along the bowl floor.
  const cy = y + deep * 0.62;
  const cleft =
    `M${f1(x - r * 0.42)},${f1(cy)} L${f1(x - r * 0.2)},${f1(cy - 5 * sc)} L${f1(x - r * 0.05)},${f1(cy + 2 * sc)} ` +
    `L${f1(x + r * 0.14)},${f1(cy - 6 * sc)} L${f1(x + r * 0.4)},${f1(cy)} L${f1(x + r * 0.14)},${f1(cy + 6 * sc)} ` +
    `L${f1(x - r * 0.05)},${f1(cy + 9 * sc)} L${f1(x - r * 0.2)},${f1(cy + 5 * sc)}Z`;
  return (
    <g pointerEvents="none">
      <path d={lipPath} fill="#3a1630" />
      <path d={lipPath} fill={INK} opacity={0.35} transform={`translate(0 ${f1(lip * 0.45)})`} />
      <path d={bowl} fill={INK} opacity={0.92} />
      <path d={ledge} fill="#2a0c24" />
      <ellipse cx={x} cy={cy} rx={r * 0.5} ry={deep * 0.35} fill="url(#origins-hot)" opacity={0.75 * heat} className={smolder ? 'ws-crack' : undefined} />
      <path d={cleft} fill="#ff8a2a" opacity={0.35 + 0.65 * heat} />
      <path d={cleft} fill="#fff1b0" opacity={0.8 * heat} transform={`translate(${f1(x)} ${f1(cy)}) scale(0.55 0.4) translate(${f1(-x)} ${f1(-cy)})`} />
      {smolder && (
        <g transform={`translate(${f1(x)} ${f1(y - lip)})`}>
          <g className="ws-curl">
            <Raw html={plume(0, 0, 0.5 * sc * (0.4 + 0.6 * bloom), '#5a2a4a')} />
          </g>
        </g>
      )}
    </g>
  );
}

function WalkTrail({ vp, trail }: { vp: TerrainViewport; trail: { fromTs: number; toTs: number } }) {
  const { W, sc, tsAtX, xAtTs, yAtTs } = vp;
  const a = Math.max(trail.fromTs, tsAtX(0));
  const b = Math.min(trail.toTs, tsAtX(W));
  if (b <= a) return null;
  const N = 70;
  let d = '';
  for (let k = 0; k <= N; k++) {
    const ts = a + ((b - a) * k) / N;
    d += `${d ? ' L' : 'M'}${xAtTs(ts).toFixed(1)},${(yAtTs(ts) - 5 * sc).toFixed(1)}`;
  }
  return (
    <path
      d={d}
      fill="none"
      stroke="#fff"
      strokeOpacity=".8"
      strokeWidth={6 * sc}
      strokeDasharray={`1 ${17 * sc}`}
      strokeLinecap="round"
    />
  );
}
