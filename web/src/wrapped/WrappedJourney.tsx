// WrappedJourney: the living ridge under the Wrapped pack ("The Dig").
//
// An edge-to-edge geological cross-section of the real 365-day SOL close, in the active card's tritone,
// with the gecko living on it. Sealed: the visitor drags along the ridge to walk the gecko through the
// year (a readout pill at its feet prints the real close), clicks it or presses H to make it hop, and the
// rip makes it leap. Reveal and spread: the gecko walks to each card's moment on the curve and reacts
// there with a world-pinned set piece (flag on the summit, meteor on the crash, shells at the hatch...).
//
// Performance: the terrain is built once per data/size (useMemo); per frame, one rAF loop writes the
// gecko's transform, the walked-trail clip and the readout directly to the DOM. Only the small GeckoActor
// re-renders while the gecko is walking (the rig needs `distanceWalked` as a prop to drive its gait).
// Set pieces animate with the Web Animations API, so nothing here depends on stylesheet keyframes.

import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactElement,
  type Ref,
} from 'react';

import type { DailyPoint, WorldData } from '../../../shared/types.ts';
import { AnimatedCreature } from '../anim/AnimatedCreature.tsx';
import { HatchShells, RiggedGecko, type GeckoPose } from '../anim/RiggedGecko.tsx';
import { sound } from '../anim/index.ts';
import { ART, ArtSprite, type CreatureKey } from '../art/registry.ts';
import { isTypingTarget } from '../ui/keys.ts';
import { buildPriceSampler, computeLogBounds, fmtUsd, priceToY, slopeAngleDeg } from '../world/terrain.ts';
import { buildJourneyStops, type JourneyEffect, type JourneyStop } from './wrappedJourney.ts';
import { effectiveCloseDate, wrappedYearDaily, type CardPalette, type WrappedDeck } from './wrappedDeck.ts';

export interface WrappedJourneyProps {
  world: WorldData;
  deck: WrappedDeck;
  stage: 'sealed' | 'reveal' | 'spread';
  /** Active card index during reveal/spread. */
  activeIndex: number;
  /** Furthest card unlocked in reveal (beacons <= maxSeen are clickable). */
  maxSeen: number;
  /** Active card's tritone palette [bright, mid, deep]. */
  palette: CardPalette;
  /** True during the foil rip burst on Sealed stage (triggers hatch/leap!). */
  ripping?: boolean;
  /** True while wallet pack is scanning (0..100). */
  chargingPct?: number | null;
  /** Wallet persona creature id (for finale cameo beside the gecko!). */
  finaleCreature?: string;
  /** True when finale holo has flipped open. */
  finaleRevealed?: boolean;
  reducedMotion: boolean;
  /** Called when user clicks a seen beacon during reveal to jump to that card. */
  onJumpCard?: (index: number) => void;
  /**
   * Fired once per arrival on the frame a set piece peaks, for sound sync: 'impact' when the meteor
   * lands, 'summit' when the flag hits the ground. Immediate under reduced motion.
   */
  onEffectPeak?: (effect: JourneyEffect, cardId: string) => void;
  /**
   * Instant (ms) the visitor is hovering or keyboard-scrubbing on a chart above, or null. Draws a
   * reticle on the ridge at that day (clamped to the ridge's year) so the chart reads as this terrain.
   */
  scrubTs?: number | null;
  /** Bump to celebrate (e.g. the finale holo flips): the gecko, and the cameo if shown, hop in a golden burst. */
  celebrateTick?: number;
}

// Origins constants (docs/CHARACTER.md): gold trail, ink, ivory, and the squeeze's mint.
const GOLD = '#f4b942';
const INK = '#15122a';
const IVORY = '#f4f1ea';
const MINT = '#7be0b5';
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const CREATURE_KEYS: ReadonlySet<string> = new Set<CreatureKey>([
  'ancient-one', 'survivor', 'fossil-collector', 'hatchling-hunter', 'fire-starter', 'grazer',
  'shellback', 'mayfly', 'jellyfish', 'trilobite', 'shrew',
]);
/** Swimmers and fliers have their origin at the body centre (docs/CHARACTER.md §2): lift them off the ground. */
const AIRBORNE: ReadonlySet<string> = new Set(['ancient-one', 'mayfly', 'jellyfish']);

const HOP_MS = 1100;
const HATCH_SETTLE_MS = 700;
const IMPACT_LAND_MS = 480;
/** The flag's drop (460ms, cubic-bezier(0.3, 1.4, 0.5, 1)) first touches the ground at ~177ms. */
const SUMMIT_PLANT_MS = 180;
/** Beacons closer than this horizontally would crowd: they stack into lanes instead of overlapping. */
const BEACON_CROWD_PX = 22;
/** Below this width the flag is drawn compact, and beacons this close to its pole are moved clear of it. */
const COMPACT_W = 520;
/** A phone's compact flag + sunburst spans ~24px either side of the pole (sunburst radius 24). */
const FLAG_CLEAR_PX = 24;
/** A cleared beacon sits at least this far from the pole, on the ground, with no upward stem. */
const FLAG_NUDGE_PX = 14;

const beaconRadius = (s: number) => Math.max(4, 9 * s);

const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const n1 = (v: number) => v.toFixed(1);
const shortDate = (iso: string) => `${Number(iso.slice(8, 10))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;

function playHop(): void {
  // Codex's engine adds playGeckoHop; fall back to the shared tap so the hop is never silent.
  const hop = (sound as unknown as { playGeckoHop?: () => void }).playGeckoHop;
  if (typeof hop === 'function') hop();
  else sound.playTap();
}

/** Run a set of WAAPI animations on mount (unless still); cancel them on unmount. */
function useAnimations(build: () => Array<Animation | undefined>, still: boolean, deps: unknown[]): void {
  useEffect(() => {
    if (still) return;
    const running = build();
    return () => running.forEach((a) => a?.cancel());
  }, [still, ...deps]);
}

// ---------------------------------------------------------------------------
// Terrain geometry (pure, built once per data and size)
// ---------------------------------------------------------------------------

interface Geometry {
  w: number;
  h: number;
  /** Gecko scale: 1 unit = `s` px. */
  s: number;
  x0: number;
  span: number;
  daily: DailyPoint[];
  xAt: (frac: number) => number;
  fracAtX: (x: number) => number;
  tsAt: (frac: number) => number;
  yAtTs: (ts: number) => number;
  slopeAt: (ts: number) => number;
  /** Ridge line (stroke). */
  line: string;
  /** Three strata fills, surface first. */
  strata: [string, string, string];
  ridgeTop: number;
}

function buildGeometry(daily: DailyPoint[], w: number, h: number): Geometry | null {
  if (w < 40 || h < 40 || daily.length < 2) return null;
  const s = clamp(Math.min(h / 340, w / 1150), 0.34, 0.54);
  const x0 = 118 * s + 10;
  const span = Math.max(1, w - 2 * x0);
  const firstTs = daily[0].ts;
  const lastTs = daily[daily.length - 1].ts;
  const sampler = buildPriceSampler(daily);
  const { floor, ceil } = computeLogBounds(daily);
  const range = Math.max(0.05, Math.log(ceil) - Math.log(floor));
  const lo = Math.log(floor) - range * 0.08;
  const hi = Math.log(ceil) + range * 0.08;
  const yTop = h * 0.56;
  const yBot = h * 0.84;

  const tsAt = (frac: number) => firstTs + clamp(frac) * (lastTs - firstTs);
  const xAtTs = (ts: number) => x0 + ((ts - firstTs) / (lastTs - firstTs)) * span;
  const yAtTs = (ts: number) => priceToY(sampler(ts), lo, hi, yTop, yBot);

  const pts: Array<[number, number]> = [[0, yAtTs(firstTs)]];
  for (const d of daily) pts.push([xAtTs(d.ts), yAtTs(d.ts)]);
  pts.push([w, yAtTs(lastTs)]);

  const shifted = (dy: number) => {
    let d = `M${pts.map(([x, y]) => `${n1(x)},${n1(y + dy)}`).join(' L')}`;
    d += ` L${n1(w)},${n1(h)} L0,${n1(h)} Z`;
    return d;
  };
  const dy1 = Math.max(8, h * 0.02);
  const dy2 = Math.max(24, h * 0.085);

  return {
    w,
    h,
    s,
    x0,
    span,
    daily,
    xAt: (frac) => x0 + clamp(frac) * span,
    fracAtX: (x) => clamp((x - x0) / span),
    tsAt,
    yAtTs,
    slopeAt: (ts) => slopeAngleDeg(ts, yAtTs, xAtTs),
    line: `M${pts.map(([x, y]) => `${n1(x)},${n1(y)}`).join(' L')}`,
    strata: [shifted(0), shifted(dy1), shifted(dy2)],
    ridgeTop: yTop,
  };
}

/** The daily point nearest an instant (binary search; the series is ascending). */
function nearestIndex(daily: DailyPoint[], ts: number): number {
  let lo = 0;
  let hi = daily.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (daily[mid].ts <= ts) lo = mid;
    else hi = mid;
  }
  return ts - daily[lo].ts <= daily[hi].ts - ts ? lo : hi;
}

const readoutText = (p: DailyPoint) => `${shortDate(effectiveCloseDate(p))} · ${fmtUsd(p.price)}`;

// ---------------------------------------------------------------------------
// The gecko actor: the only part that re-renders per frame, and only while walking
// ---------------------------------------------------------------------------

interface ActorHandle {
  setMotion: (dist: number, facing: 1 | -1) => void;
}

interface ActorProps {
  scale: number;
  pose: GeckoPose;
  /** Bump to replay the hatch settle (pose 'hatch' only). */
  hatchSeq: number;
  cheerTrigger: number;
  startledTrigger: number;
  reducedMotion: boolean;
  handle: Ref<ActorHandle>;
}

const GeckoActor = memo(function GeckoActor({ scale, pose, hatchSeq, cheerTrigger, startledTrigger, reducedMotion, handle }: ActorProps) {
  const [motion, setMotion] = useState<{ dist: number; facing: 1 | -1 }>({ dist: 0, facing: 1 });
  const [hatchP, setHatchP] = useState(1);

  useImperativeHandle(handle, () => ({
    setMotion: (dist, facing) =>
      setMotion((prev) => (prev.dist === dist && prev.facing === facing ? prev : { dist, facing })),
  }), []);

  // The hatch set piece's tail end: squash out of the shells, settle, head tilt (hatchProgress 0.86 → 1).
  useEffect(() => {
    if (pose !== 'hatch' || reducedMotion) {
      setHatchP(1);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const u = clamp((now - t0) / HATCH_SETTLE_MS);
      setHatchP(0.86 + 0.14 * u);
      if (u < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [pose, hatchSeq, reducedMotion]);

  return (
    <RiggedGecko
      className="wr-journey-gecko"
      scale={scale}
      facing={motion.facing}
      distanceWalked={motion.dist}
      pose={pose}
      hatchProgress={hatchP}
      cheerTrigger={cheerTrigger}
      startledTrigger={startledTrigger}
      reducedMotion={reducedMotion}
    />
  );
});

// ---------------------------------------------------------------------------
// Set pieces (flat vector, palette-driven, WAAPI motion)
// ---------------------------------------------------------------------------

/**
 * The ATH flag planted on the summit; `fresh` drops it in, `rays` adds the slow golden halo.
 * `compact` (phones) shrinks pole and sunburst so the halo stays inside the ridge band instead of
 * climbing into the pager row above it.
 */
function SummitFlag({ x, y, s, fresh, rays, still, compact }: { x: number; y: number; s: number; fresh: boolean; rays: boolean; still: boolean; compact: boolean }) {
  const plantRef = useRef<SVGGElement>(null);
  const raysRef = useRef<SVGGElement>(null);
  useAnimations(() => [
    fresh
      ? plantRef.current?.animate(
          [{ transform: `translateY(${compact ? -20 : -36}px)`, opacity: 0 }, { transform: 'translateY(0)', opacity: 1 }],
          { duration: 460, easing: 'cubic-bezier(0.3, 1.4, 0.5, 1)', fill: 'both' },
        )
      : undefined,
    rays
      ? raysRef.current?.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], {
          duration: 28000,
          iterations: Infinity,
        })
      : undefined,
  ], still, [fresh, rays, compact]);

  const fs = compact ? s * 0.6 : s; // flag scale: ~36px pole on a 390px phone, full size elsewhere
  const top = -150 * fs; // the flag's cloth sits near the pole top (flag.svg is 190 units tall)
  const rayLen = compact ? 24 : Math.max(56, 150 * s);
  return (
    <g className="wr-journey-flag" transform={`translate(${n1(x)} ${n1(y)})`}>
      {rays && (
        <g transform={`translate(${n1(28 * fs)} ${n1(top)})`} opacity={0.32}>
          <g ref={raysRef}>
            {Array.from({ length: 10 }, (_, i) => {
              const a = (i / 10) * Math.PI * 2;
              const b = a + 0.12;
              return (
                <polygon
                  key={i}
                  points={`0,0 ${n1(Math.cos(a) * rayLen)},${n1(Math.sin(a) * rayLen)} ${n1(Math.cos(b) * rayLen)},${n1(Math.sin(b) * rayLen)}`}
                  fill={GOLD}
                />
              );
            })}
          </g>
        </g>
      )}
      <g ref={plantRef}>
        <ArtSprite name="flag" scale={fs} shadow={Math.round(26 * fs)} />
      </g>
    </g>
  );
}

/** Meteor streak into the crash slope, then a coral shockwave. Remount (key) to replay per arrival. */
function ImpactFx({ x, y, s, h, still }: { x: number; y: number; s: number; h: number; still: boolean }) {
  const meteorRef = useRef<SVGGElement>(null);
  const ring1 = useRef<SVGGElement>(null);
  const ring2 = useRef<SVGGElement>(null);
  const flash = useRef<SVGGElement>(null);
  const dir: [number, number] = [0.56, 0.83];
  const travel = Math.max(220, h * 0.62);
  const r = Math.max(5, 12 * s);
  const trail = Math.max(70, 220 * s);
  const ringRx = Math.max(46, 150 * s);

  useAnimations(() => {
    const land = IMPACT_LAND_MS;
    return [
      meteorRef.current?.animate(
        [
          { transform: `translate(${n1(-dir[0] * travel)}px, ${n1(-dir[1] * travel)}px)`, opacity: 1 },
          { transform: 'translate(0px, 0px)', opacity: 1, offset: 0.86 },
          { transform: 'translate(0px, 0px)', opacity: 0 },
        ],
        { duration: land + 90, easing: 'cubic-bezier(0.55, 0, 0.9, 0.55)', fill: 'both' },
      ),
      ring1.current?.animate(
        [{ transform: 'scale(0.12)', opacity: 0.95 }, { transform: 'scale(1)', opacity: 0 }],
        { duration: 900, delay: land, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' },
      ),
      ring2.current?.animate(
        [{ transform: 'scale(0.12)', opacity: 0.7 }, { transform: 'scale(1.45)', opacity: 0 }],
        { duration: 1100, delay: land + 140, easing: 'cubic-bezier(0.2, 0.7, 0.3, 1)', fill: 'forwards' },
      ),
      flash.current?.animate(
        [{ transform: 'scale(0.3)', opacity: 1 }, { transform: 'scale(1)', opacity: 0 }],
        { duration: 420, delay: land, easing: 'ease-out', fill: 'forwards' },
      ),
    ];
  }, still, []);

  const nx = -dir[1];
  const ny = dir[0];
  const tail: [number, number] = [-dir[0] * trail, -dir[1] * trail];
  return (
    <g className="wr-journey-impact" transform={`translate(${n1(x)} ${n1(y)})`} pointerEvents="none">
      <ellipse cx={0} cy={2} rx={ringRx * 0.42} ry={Math.max(3, ringRx * 0.08)} fill={INK} opacity={0.28} />
      <g ref={ring2} opacity={0}>
        <ellipse rx={ringRx} ry={ringRx * 0.32} fill="none" style={{ stroke: 'var(--p1)' }} strokeWidth={2} vectorEffect="non-scaling-stroke" />
      </g>
      <g ref={ring1} opacity={still ? 0.45 : 0}>
        <ellipse rx={ringRx} ry={ringRx * 0.32} fill="none" style={{ stroke: 'var(--p1)' }} strokeWidth={4} vectorEffect="non-scaling-stroke" />
      </g>
      {!still && (
        <>
          <g ref={flash} opacity={0}>
            {Array.from({ length: 6 }, (_, i) => {
              const a = Math.PI + (i / 5) * Math.PI; // upper half fan
              const l = ringRx * 0.7;
              return (
                <line
                  key={i}
                  x1={n1(Math.cos(a) * l * 0.35)}
                  y1={n1(Math.sin(a) * l * 0.35)}
                  x2={n1(Math.cos(a) * l)}
                  y2={n1(Math.sin(a) * l)}
                  stroke={IVORY}
                  strokeWidth={3}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
              );
            })}
          </g>
          <g ref={meteorRef}>
            <polygon points={`${n1(nx * r)},${n1(ny * r)} ${n1(tail[0])},${n1(tail[1])} ${n1(-nx * r)},${n1(-ny * r)}`} style={{ fill: 'var(--p1)' }} />
            <polygon
              points={`${n1(nx * r * 0.5)},${n1(ny * r * 0.5)} ${n1(tail[0] * 0.6)},${n1(tail[1] * 0.6)} ${n1(-nx * r * 0.5)},${n1(-ny * r * 0.5)}`}
              fill={IVORY}
              opacity={0.75}
            />
            <circle r={r} style={{ fill: 'var(--p2)' }} />
            <circle cx={-r * 0.25} cy={-r * 0.3} r={r * 0.45} fill={IVORY} />
          </g>
        </>
      )}
    </g>
  );
}

/** Golden and mint shards rising out of the rally valley. */
function SqueezeFx({ x, y, s, still }: { x: number; y: number; s: number; still: boolean }) {
  const refs = useRef<Array<SVGGElement | null>>([]);
  const spread = Math.max(54, 170 * s);
  const shards = useMemo(
    () => Array.from({ length: 7 }, (_, i) => ({
      dx: ((i / 6) * 2 - 1) * spread,
      len: Math.max(26, (70 + ((i * 37) % 50)) * s),
      color: i % 2 ? MINT : GOLD,
    })),
    [spread, s],
  );
  useAnimations(() => refs.current.map((el, i) =>
    el?.animate(
      [
        { transform: 'translate(0px, 0px)', opacity: 0 },
        { transform: 'translate(8px, -28px)', opacity: 0.9, offset: 0.35 },
        { transform: 'translate(22px, -84px)', opacity: 0 },
      ],
      { duration: 2300, delay: i * 330, iterations: Infinity, easing: 'cubic-bezier(0.3, 0.6, 0.4, 1)', fill: 'both' },
    )), still, [shards]);
  return (
    <g className="wr-journey-squeeze" transform={`translate(${n1(x)} ${n1(y)})`} pointerEvents="none">
      {shards.map((sh, i) => (
        <g key={i} transform={`translate(${n1(sh.dx)} ${n1(-12 * s - (i % 3) * 10 * s)})`}>
          <g ref={(el) => { refs.current[i] = el; }} opacity={still ? 0.55 : 0}>
            <polygon points={`0,0 4,0 ${n1(4 + sh.len * 0.42)},${n1(-sh.len)} ${n1(sh.len * 0.42)},${n1(-sh.len)}`} fill={sh.color} />
          </g>
        </g>
      ))}
    </g>
  );
}

/** Twin speed rings rippling out from the gecko (rides inside the gecko group). */
function AlpenglowFx({ s, still }: { s: number; still: boolean }) {
  const a = useRef<SVGGElement>(null);
  const b = useRef<SVGGElement>(null);
  const kf = [{ transform: 'scale(0.45)', opacity: 0.85 }, { transform: 'scale(1.7)', opacity: 0 }];
  useAnimations(() => [
    a.current?.animate(kf, { duration: 1600, iterations: Infinity, easing: 'cubic-bezier(0.2, 0.6, 0.35, 1)' }),
    b.current?.animate(kf, { duration: 1600, delay: 800, iterations: Infinity, easing: 'cubic-bezier(0.2, 0.6, 0.35, 1)' }),
  ], still, []);
  const rx = 120 * s;
  const ry = 52 * s;
  return (
    <g className="wr-journey-alpenglow" transform={`translate(${n1(-10 * s)} ${n1(-26 * s)})`} pointerEvents="none">
      {[a, b].map((ref, i) => (
        <g key={i} ref={ref} opacity={still && !i ? 0.5 : 0}>
          <ellipse rx={rx} ry={ry} fill="none" style={{ stroke: 'var(--p1)' }} strokeWidth={i ? 2 : 3} vectorEffect="non-scaling-stroke" />
        </g>
      ))}
    </g>
  );
}

/** Foil shards: a tritone scatter that floats (finale) or bursts outward once (the rip). */
function FoilShards({ cx, cy, s, mode, still }: { cx: number; cy: number; s: number; mode: 'float' | 'burst'; still: boolean }) {
  const refs = useRef<Array<SVGGElement | null>>([]);
  const count = mode === 'burst' ? 10 : 7;
  const shards = useMemo(
    () => Array.from({ length: count }, (_, i) => {
      const a = (i / count) * Math.PI * 2 + 0.4;
      const d = (mode === 'burst' ? 150 : 95) * s * (0.75 + ((i * 53) % 40) / 100);
      return {
        x: Math.cos(a) * d,
        y: Math.sin(a) * d * 0.6,
        r: Math.max(4, (9 + (i % 3) * 4) * s),
        rot: (i * 47) % 360,
        fill: ['var(--p1)', 'var(--p2)', IVORY, GOLD][i % 4],
      };
    }),
    [count, mode, s],
  );
  useAnimations(() => refs.current.map((el, i) => {
    const sh = shards[i];
    if (!el || !sh) return undefined;
    return mode === 'burst'
      ? el.animate(
          [
            { transform: `translate(0px, 0px) rotate(0deg) scale(0.4)`, opacity: 1 },
            { transform: `translate(${n1(sh.x)}px, ${n1(sh.y - 30 * s)}px) rotate(${sh.rot}deg) scale(1)`, opacity: 0 },
          ],
          { duration: 820, delay: i * 18, easing: 'cubic-bezier(0.15, 0.8, 0.3, 1)', fill: 'both' },
        )
      : el.animate(
          [{ transform: 'translateY(-5px) rotate(-6deg)' }, { transform: 'translateY(5px) rotate(6deg)' }],
          { duration: 2600 + i * 230, direction: 'alternate', iterations: Infinity, easing: 'ease-in-out' },
        );
  }), still, [shards, mode]);

  if (mode === 'burst' && still) return null;
  return (
    <g className={`wr-journey-shards is-${mode}`} transform={`translate(${n1(cx)} ${n1(cy)})`} pointerEvents="none">
      {shards.map((sh, i) => (
        <g key={i} transform={mode === 'float' ? `translate(${n1(sh.x)} ${n1(sh.y)}) rotate(${sh.rot})` : undefined}>
          <g ref={(el) => { refs.current[i] = el; }} opacity={mode === 'float' ? 0.8 : 0}>
            <polygon points={`0,${n1(-sh.r)} ${n1(sh.r * 0.7)},${n1(sh.r * 0.6)} ${n1(-sh.r * 0.7)},${n1(sh.r * 0.6)}`} style={{ fill: sh.fill }} />
          </g>
        </g>
      ))}
    </g>
  );
}

/** A quick golden twinkle burst for celebrations. Remount (key) to replay; nothing under reduced motion. */
function GoldSparkle({ cx, cy, s, still }: { cx: number; cy: number; s: number; still: boolean }) {
  const refs = useRef<Array<SVGGElement | null>>([]);
  const sparks = useMemo(
    () => Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 - Math.PI / 2 + (i % 2) * 0.22;
      const d = (64 + (i % 3) * 22) * s;
      const r = Math.max(3, (i % 2 ? 7 : 11) * s);
      const k = r * 0.18;
      return {
        x: Math.cos(a) * d,
        y: Math.sin(a) * d * 0.8,
        d: `M0,${n1(-r)} Q${n1(k)},${n1(-k)} ${n1(r)},0 Q${n1(k)},${n1(k)} 0,${n1(r)} Q${n1(-k)},${n1(k)} ${n1(-r)},0 Q${n1(-k)},${n1(-k)} 0,${n1(-r)}Z`,
        fill: i % 3 === 2 ? IVORY : GOLD,
      };
    }),
    [s],
  );
  useAnimations(() => refs.current.map((el, i) => {
    const sp = sparks[i];
    if (!el || !sp) return undefined;
    return el.animate(
      [
        { transform: 'translate(0px, 0px) scale(0.2) rotate(0deg)', opacity: 0 },
        { transform: `translate(${n1(sp.x * 0.6)}px, ${n1(sp.y * 0.6)}px) scale(1.1) rotate(45deg)`, opacity: 1, offset: 0.35 },
        { transform: `translate(${n1(sp.x)}px, ${n1(sp.y)}px) scale(0.4) rotate(90deg)`, opacity: 0 },
      ],
      { duration: 760, delay: i * 22, easing: 'cubic-bezier(0.2, 0.8, 0.3, 1)', fill: 'both' },
    );
  }), still, [sparks]);
  if (still) return null;
  return (
    <g className="wr-journey-sparkle" transform={`translate(${n1(cx)} ${n1(cy)})`} pointerEvents="none" aria-hidden="true">
      {sparks.map((sp, i) => (
        <g key={i} ref={(el) => { refs.current[i] = el; }} opacity={0}>
          <path d={sp.d} fill={sp.fill} />
        </g>
      ))}
    </g>
  );
}

/** The wallet's earned species steps onto the ridge beside the gecko; `hopSeq` bumps make it hop. */
function FinaleCameo({ name, x, y, s, flip, slope, hopSeq, still }: { name: CreatureKey; x: number; y: number; s: number; flip: boolean; slope: number; hopSeq: number; still: boolean }) {
  const ref = useRef<SVGGElement>(null);
  const hopRef = useRef<SVGGElement>(null);
  useAnimations(() => [
    ref.current?.animate(
      [{ transform: `translateX(${flip ? 40 : -40}px)`, opacity: 0 }, { transform: 'translateX(0px)', opacity: 1 }],
      { duration: 620, delay: 120, easing: 'cubic-bezier(0.25, 1.2, 0.4, 1)', fill: 'both' },
    ),
  ], still, [name]);
  useAnimations(() => [
    hopSeq > 0
      ? hopRef.current?.animate(
          [
            { transform: 'translateY(0px)', easing: 'cubic-bezier(0.2, 0.7, 0.4, 1)' },
            { transform: `translateY(${n1(-40 * s)}px)`, offset: 0.42, easing: 'cubic-bezier(0.6, 0, 0.8, 0.4)' },
            { transform: 'translateY(0px)', offset: 0.8 },
            { transform: `translateY(${n1(-6 * s)}px)`, offset: 0.9 },
            { transform: 'translateY(0px)' },
          ],
          { duration: 620, delay: 90 },
        )
      : undefined,
  ], still, [hopSeq]);
  const lift = AIRBORNE.has(name) ? -60 * s : 0;
  return (
    <g className="wr-journey-cameo" ref={ref}>
      <g ref={hopRef}>
        <AnimatedCreature name={name} x={x} y={y + lift} scale={s} flipX={flip} rotate={lift ? 0 : slope * 0.6} phaseSeed="wrapped-finale" reducedMotion={still} />
      </g>
    </g>
  );
}

// ---------------------------------------------------------------------------
// The journey
// ---------------------------------------------------------------------------

interface Motion {
  frac: number;
  vel: number;
  target: number;
  dist: number;
  facing: 1 | -1;
  raf: number;
  last: number;
  day: number;
}

interface BeaconSpot {
  /** Dot centre. */
  x: number;
  y: number;
  /** Height of the dot above its own point on the ridge (0 unless stacked over a crowded neighbour). */
  lift: number;
  /** Touch radius: never reaches past halfway to the nearest other dot, so hit areas never overlap. */
  hitR: number;
  /** Nothing is stacked above it, so its upward stem has room. */
  top: boolean;
}

/**
 * Beacons that would crowd (closer than BEACON_CROWD_PX, or the active ring's width at large scale) go
 * into lanes, greedy by x: lane 0 sits on the ridge, each higher lane one step above whatever crowds it
 * from below. Every dot keeps its own date's x, so the timeline stays true.
 */
function layoutBeacons(geo: Geometry, stops: JourneyStop[]): BeaconSpot[] {
  const r = beaconRadius(geo.s);
  const crowd = Math.max(BEACON_CROWD_PX, r * 3.4);
  const step = Math.max(BEACON_CROWD_PX, r * 2 + 12);
  const ground = stops.map((stop) => ({ x: geo.xAt(stop.frac), y: geo.yAtTs(geo.tsAt(stop.frac)) }));
  const byX = ground.map((_, i) => i).sort((a, b) => ground[a].x - ground[b].x || a - b);

  const lane = new Array<number>(stops.length).fill(0);
  const laneEnd: number[] = []; // x of the last beacon placed in each lane
  for (const i of byX) {
    let k = laneEnd.findIndex((x) => ground[i].x - x >= crowd);
    if (k < 0) k = laneEnd.length;
    laneEnd[k] = ground[i].x;
    lane[i] = k;
  }

  const crowds = (i: number, j: number) => i !== j && Math.abs(ground[i].x - ground[j].x) < crowd;
  const dotY = ground.map((g) => g.y);
  for (const i of [...byX].sort((a, b) => lane[a] - lane[b])) {
    for (let j = 0; j < stops.length; j += 1) {
      if (lane[j] < lane[i] && crowds(i, j)) dotY[i] = Math.min(dotY[i], dotY[j] - step);
    }
  }

  return ground.map((g, i) => {
    let nearest = Infinity;
    for (let j = 0; j < stops.length; j += 1) {
      if (j !== i) nearest = Math.min(nearest, Math.hypot(g.x - ground[j].x, dotY[i] - dotY[j]));
    }
    return {
      x: g.x,
      y: dotY[i],
      lift: g.y - dotY[i],
      hitR: Math.max(r, Math.min(r * 2.4, nearest / 2)),
      top: !ground.some((_, j) => lane[j] > lane[i] && crowds(i, j)),
    };
  });
}

/**
 * Phones only: the compact summit flag and its sunburst take ~FLAG_CLEAR_PX either side of the pole,
 * where a neighbouring beacon (laned up over the summit's own dot, e.g. an impact three weeks later)
 * would tangle into the cloth. Such a beacon drops back onto the ground, at least FLAG_NUDGE_PX from the
 * pole and without its upward stem; hit radii are re-derived so touch targets still never overlap.
 */
function clearOfFlags(geo: Geometry, stops: JourneyStop[], spots: BeaconSpot[], maxSeen: number): BeaconSpot[] {
  if (spots.length !== stops.length) return spots;
  // Every seen summit, planted or about to be, so a beacon never jumps when the flag lands.
  const poles = stops.filter((st) => st.effect === 'summit' && st.index <= maxSeen).map((st) => spots[st.index].x);
  if (!poles.length) return spots;
  let moved = false;
  const next = spots.map((p, i) => {
    if (stops[i].effect === 'summit') return p;
    const pole = poles.find((x) => Math.abs(p.x - x) < FLAG_CLEAR_PX);
    if (pole === undefined) return p;
    moved = true;
    const dir = p.x >= pole ? 1 : -1;
    const x = Math.abs(p.x - pole) < FLAG_NUDGE_PX ? pole + dir * FLAG_NUDGE_PX : p.x;
    return { x, y: geo.yAtTs(geo.tsAt(geo.fracAtX(x))), lift: 0, hitR: p.hitR, top: false };
  });
  if (!moved) return spots;
  const r = beaconRadius(geo.s);
  return next.map((p, i) => {
    let nearest = Infinity;
    for (let j = 0; j < next.length; j += 1) {
      if (j !== i) nearest = Math.min(nearest, Math.hypot(p.x - next[j].x, p.y - next[j].y));
    }
    return { ...p, hitR: Math.max(r, Math.min(r * 2.4, nearest / 2)) };
  });
}

export function WrappedJourney({
  world,
  deck,
  stage,
  activeIndex,
  maxSeen,
  palette,
  ripping = false,
  chargingPct = null,
  finaleCreature,
  finaleRevealed = false,
  reducedMotion,
  onJumpCard,
  onEffectPeak,
  scrubTs = null,
  celebrateTick,
}: WrappedJourneyProps): ReactElement {
  const rootRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });

  useLayoutEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      setSize((p) => (Math.round(r.width) === p.w && Math.round(r.height) === p.h ? p : { w: Math.round(r.width), h: Math.round(r.height) }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const daily = useMemo(() => wrappedYearDaily(world), [world]);
  const geo = useMemo(() => buildGeometry(daily, size.w, size.h), [daily, size.w, size.h]);
  const stops = useMemo(() => buildJourneyStops(deck, world), [deck, world]);
  const geoRef = useRef(geo);
  geoRef.current = geo;

  const uid = useMemo(() => `wrj${Math.random().toString(36).slice(2, 8)}`, []);
  const sealed = stage === 'sealed';
  const active: JourneyStop | undefined = sealed ? undefined : stops[clamp(activeIndex, 0, stops.length - 1)];

  // ---- DOM handles written by the frame loop ------------------------------------------------
  const geckoRef = useRef<SVGGElement>(null);
  const clipRef = useRef<SVGRectElement>(null);
  const readoutRef = useRef<HTMLDivElement>(null);
  const scrubRef = useRef<SVGRectElement>(null);
  const actorRef = useRef<ActorHandle>(null);

  const mot = useRef<Motion>({ frac: 0.5, vel: 0, target: 0.5, dist: 0, facing: 1, raf: 0, last: 0, day: -1 }).current;

  // ---- Arrival (reveal/spread): which stop the gecko is standing on, and a replay counter -----
  const [arrived, setArrived] = useState<{ index: number; seq: number; facing: 1 | -1 } | null>(null);
  const [poseReady, setPoseReady] = useState(false);
  const arrivalSeq = useRef(0);
  const shellFacing = useRef(new Map<number, 1 | -1>());
  const onSettleRef = useRef<() => void>(() => {});
  onSettleRef.current = () => {
    if (sealed || !active) return;
    if (arrived?.index === active.index) return;
    arrivalSeq.current += 1;
    if (active.effect === 'hatch') shellFacing.current.set(active.index, mot.facing);
    setArrived({ index: active.index, seq: arrivalSeq.current, facing: mot.facing });
  };

  const paint = useCallback(() => {
    const g = geoRef.current;
    if (!g) return;
    const ts = g.tsAt(mot.frac);
    const x = g.xAt(mot.frac);
    const y = g.yAtTs(ts);
    geckoRef.current?.setAttribute('transform', `translate(${n1(x)} ${n1(y)}) rotate(${g.slopeAt(ts).toFixed(2)})`);
    clipRef.current?.setAttribute('width', n1(Math.max(0, x)));
    if (readoutRef.current) {
      const clampedX = clamp(x, 72, Math.max(72, g.w - 72));
      const pillY = Math.max(4, y - 54 * g.s - 34);
      readoutRef.current.style.transform = `translate(${n1(clampedX)}px, ${n1(pillY)}px) translateX(-50%)`;
    }
    const day = nearestIndex(g.daily, ts);
    if (day !== mot.day) {
      mot.day = day;
      const text = readoutText(g.daily[day]);
      if (readoutRef.current) readoutRef.current.textContent = text;
      scrubRef.current?.setAttribute('aria-valuenow', String(day));
      scrubRef.current?.setAttribute('aria-valuetext', text);
    }
    actorRef.current?.setMotion(mot.dist, mot.facing);
  }, [mot]);

  const step = useCallback((now: number) => {
    const g = geoRef.current;
    if (!g) {
      mot.raf = 0;
      return;
    }
    const dt = Math.min(0.05, (now - mot.last) / 1000);
    mot.last = now;
    // Speed-capped, critically damped approach (gain 6.5, response 24), so the gecko sprints crisply
    // between stops without overshooting or backing up facing the wrong way.
    const vmax = Math.max(0.55, 860 / g.span); // frac per second
    const gap = mot.target - mot.frac;
    const desired = clamp(gap * 6.5, -vmax, vmax);
    mot.vel += (desired - mot.vel) * (1 - Math.exp(-24 * dt));
    const before = mot.frac;
    mot.frac = clamp(mot.frac + mot.vel * dt);
    mot.dist += Math.abs(mot.frac - before) * g.span;
    if (Math.abs(mot.vel) * g.span > 12 && Math.sign(mot.vel) === Math.sign(gap)) mot.facing = mot.vel > 0 ? 1 : -1;
    const settled = Math.abs(mot.target - mot.frac) * g.span < 0.4 && Math.abs(mot.vel) * g.span < 8;
    if (settled) {
      mot.frac = mot.target;
      mot.vel = 0;
    }
    paint();
    if (settled) {
      mot.raf = 0;
      onSettleRef.current();
      return;
    }
    mot.raf = requestAnimationFrame(step);
  }, [mot, paint]);

  const goTo = useCallback((frac: number) => {
    mot.target = clamp(frac);
    if (reducedMotion || !geoRef.current) {
      if (mot.raf) cancelAnimationFrame(mot.raf);
      mot.raf = 0;
      mot.frac = mot.target;
      mot.vel = 0;
      paint();
      onSettleRef.current();
      return;
    }
    if (!mot.raf) {
      mot.last = performance.now();
      mot.raf = requestAnimationFrame(step);
    }
  }, [mot, paint, step, reducedMotion]);

  useEffect(() => () => cancelAnimationFrame(mot.raf), [mot]);

  // Re-place everything when the terrain changes size.
  useLayoutEffect(() => {
    mot.day = -1;
    paint();
  }, [geo, sealed, paint, mot]);

  // ---- Targets: the card's moment (reveal/spread), the scan (charging), or the visitor's drag ---
  useEffect(() => {
    if (sealed) {
      setArrived(null);
      if (chargingPct != null) goTo(clamp(chargingPct / 100));
      return;
    }
    if (!active) return;
    setArrived((a) => (a && a.index === active.index ? a : null));
    goTo(active.frac);
  }, [sealed, active, chargingPct, goTo]);

  // Impact waits for the meteor to land before the gecko startles.
  useEffect(() => {
    if (!arrived) {
      setPoseReady(false);
      return;
    }
    const wait = active?.effect === 'impact' && !reducedMotion ? IMPACT_LAND_MS : 0;
    if (!wait) {
      setPoseReady(true);
      return;
    }
    setPoseReady(false);
    const t = window.setTimeout(() => setPoseReady(true), wait);
    return () => window.clearTimeout(t);
  }, [arrived, active?.effect, reducedMotion]);

  // Set-piece peaks for sound sync: once per arrival, on the frame the meteor lands or the flag plants.
  // Keyed on the arrival counter only; leaving the stop before the peak cancels it.
  const peakRef = useRef({ onEffectPeak, active, reducedMotion });
  peakRef.current = { onEffectPeak, active, reducedMotion };
  const arrivedSeq = arrived?.seq;
  useEffect(() => {
    if (arrivedSeq == null) return;
    const { active: stop, reducedMotion: still } = peakRef.current;
    if (!stop || (stop.effect !== 'impact' && stop.effect !== 'summit')) return;
    const { effect, cardId } = stop;
    const wait = still ? 0 : effect === 'impact' ? IMPACT_LAND_MS : SUMMIT_PLANT_MS;
    const t = window.setTimeout(() => peakRef.current.onEffectPeak?.(effect, cardId), wait);
    return () => window.clearTimeout(t);
  }, [arrivedSeq]);

  // ---- Sealed play: hop (click / H) and the rip leap -------------------------------------
  const [hopSeq, setHopSeq] = useState(0);
  const [hopping, setHopping] = useState(false);
  const [ripSeq, setRipSeq] = useState(0);
  const hopTimer = useRef(0);

  const hop = useCallback((withSound: boolean) => {
    if (withSound) playHop();
    setHopSeq((n) => n + 1);
    setHopping(true);
    window.clearTimeout(hopTimer.current);
    hopTimer.current = window.setTimeout(() => setHopping(false), HOP_MS);
  }, []);
  useEffect(() => () => window.clearTimeout(hopTimer.current), []);

  useEffect(() => {
    if (!sealed) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'h' && e.key !== 'H') return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat || isTypingTarget(e.target)) return;
      hop(true);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sealed, hop]);

  useEffect(() => {
    if (!ripping || !sealed) return;
    hop(false); // the pack rip carries its own sound
    setRipSeq((n) => n + 1);
  }, [ripping, sealed, hop]);

  // Celebration (e.g. the finale holo flipping open): hop + golden burst on each increment. The
  // caller's moment carries its own sound; reduced motion skips it entirely.
  const [celebrateSeq, setCelebrateSeq] = useState(0);
  const lastCelebrate = useRef(celebrateTick);
  useEffect(() => {
    const prev = lastCelebrate.current;
    lastCelebrate.current = celebrateTick;
    if (celebrateTick == null || celebrateTick <= (prev ?? 0) || reducedMotion) return;
    hop(false);
    setCelebrateSeq((n) => n + 1);
  }, [celebrateTick, reducedMotion, hop]);

  // ---- Scrubbing the ridge (sealed) --------------------------------------------------------
  const dragging = useRef(false);
  const fracFromPointer = (e: ReactPointerEvent<SVGElement>) => {
    const g = geoRef.current;
    const rect = rootRef.current?.getBoundingClientRect();
    if (!g || !rect) return null;
    return g.fracAtX(e.clientX - rect.left);
  };
  const onScrubDown = (e: ReactPointerEvent<SVGRectElement>) => {
    if (!sealed || chargingPct != null) return;
    const f = fracFromPointer(e);
    if (f == null) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    goTo(f);
  };
  const onScrubMove = (e: ReactPointerEvent<SVGRectElement>) => {
    if (!dragging.current) return;
    const f = fracFromPointer(e);
    if (f != null) goTo(f);
  };
  const onScrubUp = (e: ReactPointerEvent<SVGRectElement>) => {
    dragging.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  };
  const onScrubKey = (e: ReactKeyboardEvent<SVGRectElement>) => {
    if (chargingPct != null || daily.length < 2) return;
    const dayFrac = 1 / (daily.length - 1);
    const by = e.shiftKey ? 7 : 1;
    let next: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = mot.target + by * dayFrac;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = mot.target - by * dayFrac;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = 1;
    if (next == null) return;
    e.preventDefault();
    e.stopPropagation();
    goTo(next);
  };

  // ---- Beacons ----------------------------------------------------------------------------
  const [tip, setTip] = useState<number | null>(null);
  const canJump = (i: number) => !sealed && !!onJumpCard && i <= maxSeen && i !== activeIndex;
  const jump = (i: number) => {
    if (canJump(i)) onJumpCard?.(i);
  };

  // ---- Pose ------------------------------------------------------------------------------
  const here = !sealed && active && arrived?.index === active.index ? active : undefined;
  // A hop (click, H, rip, celebration) borrows the cheer jump on any stage, then the stop's pose returns.
  const pose: GeckoPose = hopping ? 'cheer' : sealed ? 'walk' : here && poseReady ? here.geckoPose : 'walk';
  const arrivalKey = arrived?.seq ?? 0;
  const cheerTrigger = hopSeq + arrivalKey;

  const laidOut = useMemo(() => (geo && !sealed ? layoutBeacons(geo, stops) : []), [geo, sealed, stops]);
  const beacons = useMemo(
    () => (geo && geo.w < COMPACT_W ? clearOfFlags(geo, stops, laidOut, maxSeen) : laidOut),
    [geo, stops, laidOut, maxSeen],
  );

  const creature = finaleCreature && CREATURE_KEYS.has(finaleCreature) && finaleCreature in ART ? (finaleCreature as CreatureKey) : null;

  const rootStyle = {
    '--p1': palette[0],
    '--p2': palette[1],
    '--p3': palette[2],
    position: 'absolute',
    inset: 0,
    overflow: 'hidden',
    pointerEvents: 'none',
  } as CSSProperties;

  if (!geo) {
    return <div ref={rootRef} className={`wr-journey is-${stage}`} style={rootStyle} aria-hidden="true" />;
  }

  const { s, h, w } = geo;
  const at = (frac: number) => {
    const ts = geo.tsAt(frac);
    return { x: geo.xAt(frac), y: geo.yAtTs(ts), slope: geo.slopeAt(ts) };
  };
  const tipStop = tip != null ? stops[tip] : undefined;
  const tipPos = tip != null ? beacons[tip] ?? null : null;
  const trailW = Math.max(2.5, 6 * s);
  const showBeacons = !sealed && beacons.length === stops.length && stops.length > 0;
  const compact = w < COMPACT_W;

  // Elevation cue: a soft light rising from the active beacon, fading out well inside the ridge band
  // (never into the card or pager above), so the ridge reads as tied to the moment floating over it.
  const beam = (() => {
    if (!showBeacons) return null;
    const stop = stops[activeIndex];
    const p = beacons[activeIndex];
    if (!stop || !p) return null;
    const r = beaconRadius(s);
    const bottom = p.y - (p.top ? r * 3.4 : r * 1.9);
    const top = Math.max(geo.ridgeTop - h * 0.14, bottom - Math.max(90, 220 * s));
    return bottom - top >= 24 ? { x: p.x, top, bottom, accent: stop.accent, glowW: Math.max(8, 18 * s) } : null;
  })();

  // Set-piece anchors.
  // The meteor lands just ahead of the gecko, on the side it arrived facing.
  const impactAt = here?.effect === 'impact' ? at(clamp(here.frac + ((arrived?.facing ?? 1) * 90 * s) / geo.span)) : null;
  const cameo = here?.effect === 'finale' && finaleRevealed && creature
    ? (() => {
        const p = at(here.frac);
        const behind = p.x - 175 * s > geo.x0 * 0.6;
        return { ...at(geo.fracAtX(p.x + (behind ? -175 : 175) * s)), flip: !behind, mid: p };
      })()
    : null;

  // Chart scrub reticle: the hovered day, clamped into the ridge's year.
  const reticle = scrubTs != null && Number.isFinite(scrubTs)
    ? (() => {
        const first = daily[0].ts;
        const last = daily[daily.length - 1].ts;
        const ts = clamp(scrubTs, first, last);
        const x = geo.xAt((ts - first) / (last - first));
        const y = geo.yAtTs(ts);
        return { x, y, top: Math.min(y - 24, geo.ridgeTop - h * 0.14), bottom: y + Math.max(16, h * 0.06), r: Math.max(3.5, 6.5 * s) };
      })()
    : null;

  return (
    <div ref={rootRef} className={`wr-journey is-${stage}${reducedMotion ? ' is-still' : ''}`} style={rootStyle}>
      <svg
        className="wr-journey-svg"
        width={w}
        height={h}
        viewBox={`0 0 ${w} ${h}`}
        style={{ position: 'absolute', inset: 0, display: 'block', overflow: 'visible', pointerEvents: 'none' }}
      >
        <defs>
          <linearGradient id={`${uid}-glow`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--p1)', stopOpacity: 0 }} />
            <stop offset="0.72" style={{ stopColor: 'var(--p1)', stopOpacity: 0.2 }} />
            <stop offset="1" style={{ stopColor: 'var(--p1)', stopOpacity: 0 }} />
          </linearGradient>
          {beam && (
            <linearGradient id={`${uid}-beam`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={beam.accent} stopOpacity={0} />
              <stop offset="1" stopColor={beam.accent} stopOpacity={1} />
            </linearGradient>
          )}
          {reticle && (
            <>
              <linearGradient id={`${uid}-ret-up`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={IVORY} stopOpacity={0} />
                <stop offset="1" stopColor={IVORY} stopOpacity={0.95} />
              </linearGradient>
              <linearGradient id={`${uid}-ret-down`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={IVORY} stopOpacity={0.95} />
                <stop offset="1" stopColor={IVORY} stopOpacity={0} />
              </linearGradient>
            </>
          )}
          <clipPath id={`${uid}-walked`}>
            <rect ref={clipRef} x={0} y={0} width={0} height={h} />
          </clipPath>
        </defs>

        {/* Horizon glow behind the ridge */}
        <rect className="wr-journey-horizon" x={0} y={geo.ridgeTop - h * 0.28} width={w} height={h * 0.5} fill={`url(#${uid}-glow)`} />

        {/* Strata: crust (--p2), mid bed (p2 into p3), deep bed (p3 into ink) */}
        <path className="wr-journey-stratum is-crust" d={geo.strata[0]} style={{ fill: 'var(--p2)' }} />
        <path className="wr-journey-stratum is-mid" d={geo.strata[1]} style={{ fill: 'color-mix(in oklab, var(--p2) 38%, var(--p3))' }} />
        <path className="wr-journey-stratum is-deep" d={geo.strata[2]} style={{ fill: `color-mix(in oklab, var(--p3) 82%, ${INK})` }} />
        {/* The light sliver along the top edge (lit from above) */}
        <path className="wr-journey-crest" d={geo.line} fill="none" style={{ stroke: 'var(--p1)' }} strokeOpacity={0.55} strokeWidth={1.5} strokeLinejoin="round" />

        {/* The walked trail, revealed up to the gecko */}
        <g className="wr-journey-trail" clipPath={`url(#${uid}-walked)`}>
          <path d={geo.line} fill="none" stroke={GOLD} strokeOpacity={0.2} strokeWidth={trailW * 3} strokeLinejoin="round" strokeLinecap="round" />
          <path d={geo.line} fill="none" stroke={GOLD} strokeWidth={trailW} strokeLinejoin="round" strokeLinecap="round" />
        </g>

        {/* Scrub surface: the whole ground band under the sky (sealed only) */}
        {sealed && (
          <rect
            ref={scrubRef}
            className="wr-journey-scrub"
            x={0}
            y={geo.ridgeTop - h * 0.12}
            width={w}
            height={h - (geo.ridgeTop - h * 0.12)}
            fill="transparent"
            pointerEvents={chargingPct != null ? 'none' : 'all'}
            style={{ cursor: chargingPct != null ? 'default' : 'ew-resize', touchAction: 'pan-y' }}
            tabIndex={chargingPct != null ? -1 : 0}
            role="slider"
            aria-label="Walk the gecko through the year"
            aria-valuemin={0}
            aria-valuemax={Math.max(0, daily.length - 1)}
            onPointerDown={onScrubDown}
            onPointerMove={onScrubMove}
            onPointerUp={onScrubUp}
            onPointerCancel={onScrubUp}
            onKeyDown={onScrubKey}
          />
        )}

        {/* Elevation cue under the active beacon (behind beacons and gecko) */}
        {beam && (
          <g className="wr-journey-beam" pointerEvents="none" aria-hidden="true">
            <rect x={beam.x - beam.glowW / 2} y={beam.top} width={beam.glowW} height={beam.bottom - beam.top} rx={beam.glowW / 2} fill={`url(#${uid}-beam)`} opacity={0.16} />
            <rect x={beam.x - 0.75} y={beam.top} width={1.5} height={beam.bottom - beam.top} fill={`url(#${uid}-beam)`} opacity={0.55} />
          </g>
        )}

        {/* Milestone beacons */}
        {showBeacons && stops.map((stop) => {
          const p = beacons[stop.index];
          const seen = stop.index <= maxSeen;
          const isActive = stop.index === activeIndex;
          const clickable = canJump(stop.index);
          const r = beaconRadius(s);
          const stem = seen ? stop.accent : IVORY;
          return (
            <g
              key={stop.cardId}
              className={`wr-journey-beacon${seen ? ' is-seen' : ''}${isActive ? ' is-active' : ''}`}
              transform={`translate(${n1(p.x)} ${n1(p.y)})`}
              role={clickable ? 'button' : undefined}
              tabIndex={clickable ? 0 : undefined}
              aria-label={clickable ? `Jump to ${stop.label}` : undefined}
              pointerEvents={clickable ? 'all' : seen ? 'visiblePainted' : 'none'}
              style={{ cursor: clickable ? 'pointer' : 'default', outline: 'none' }}
              onClick={() => jump(stop.index)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                e.stopPropagation();
                jump(stop.index);
              }}
              onPointerEnter={() => seen && setTip(stop.index)}
              onPointerLeave={() => setTip((t) => (t === stop.index ? null : t))}
              onFocus={() => setTip(stop.index)}
              onBlur={() => setTip((t) => (t === stop.index ? null : t))}
            >
              <circle r={p.hitR} fill="transparent" />
              {p.lift > r && (
                <line y1={r * 1.2} y2={p.lift} stroke={stem} strokeOpacity={seen ? 0.6 : 0.24} strokeWidth={1.5} strokeLinecap="round" />
              )}
              {p.top && (
                <line y1={-r * 1.2} y2={-r * 3.2} stroke={stem} strokeOpacity={seen ? 0.9 : 0.3} strokeWidth={2} strokeLinecap="round" />
              )}
              {isActive && <circle r={r * 1.7} fill="none" stroke={IVORY} strokeWidth={2} />}
              <circle className="wr-journey-beacon-dot" r={r} fill={seen ? stop.accent : IVORY} fillOpacity={seen ? 1 : 0.32} />
            </g>
          );
        })}

        {/* World-pinned set pieces behind the gecko */}
        {!sealed && stops.map((stop) => {
          if (stop.index > maxSeen) return null;
          const isActive = stop.index === activeIndex;
          const standing = here?.index === stop.index;
          if (stop.effect === 'summit' && (!isActive || standing)) {
            const p = at(stop.frac);
            return <SummitFlag key={`flag-${stop.index}`} x={p.x} y={p.y} s={s} fresh={standing} rays={standing} still={reducedMotion} compact={compact} />;
          }
          // Mid-hop the rig leaves its hatch pose, so the shells stay on the ground until it lands.
          if (stop.effect === 'hatch' && (!standing || hopping)) {
            const p = at(stop.frac);
            return <HatchShells key={`shells-${stop.index}`} x={p.x} y={p.y} scale={s} facing={shellFacing.current.get(stop.index) ?? 1} opacity={0.9} />;
          }
          return null;
        })}
        {here?.effect === 'squeeze' && (() => {
          const p = at(here.frac);
          return <SqueezeFx key={`sq-${arrivalKey}`} x={p.x} y={p.y} s={s} still={reducedMotion} />;
        })()}
        {cameo && (
          <>
            <FoilShards cx={(cameo.x + cameo.mid.x) / 2} cy={Math.min(cameo.y, cameo.mid.y) - 110 * s} s={s} mode="float" still={reducedMotion} />
            <FinaleCameo name={creature as CreatureKey} x={cameo.x} y={cameo.y} s={s} flip={cameo.flip} slope={cameo.slope} hopSeq={celebrateSeq} still={reducedMotion} />
            {celebrateSeq > 0 && <GoldSparkle key={`cel-cameo-${celebrateSeq}`} cx={cameo.x} cy={cameo.y - 60 * s} s={s * 0.8} still={reducedMotion} />}
          </>
        )}

        {/* Chart scrub reticle (the day hovered on the card's chart above) */}
        {reticle && (
          <g className="wr-journey-reticle" pointerEvents="none" aria-hidden="true">
            <rect x={reticle.x - 3} y={reticle.top} width={6} height={reticle.y - reticle.top} rx={3} fill={`url(#${uid}-ret-up)`} opacity={0.22} />
            <rect x={reticle.x - 0.75} y={reticle.top} width={1.5} height={reticle.y - reticle.top} fill={`url(#${uid}-ret-up)`} />
            <rect x={reticle.x - 0.75} y={reticle.y} width={1.5} height={reticle.bottom - reticle.y} fill={`url(#${uid}-ret-down)`} opacity={0.6} />
            <circle cx={reticle.x} cy={reticle.y} r={reticle.r * 2.2} fill={GOLD} opacity={0.24} />
            <circle cx={reticle.x} cy={reticle.y} r={reticle.r} fill={IVORY} stroke={GOLD} strokeWidth={2} />
          </g>
        )}

        {/* The gecko: position and slope written by the frame loop */}
        <g ref={geckoRef} className="wr-journey-actor">
          {here?.effect === 'alpenglow' && <AlpenglowFx key={`ag-${arrivalKey}`} s={s} still={reducedMotion} />}
          <GeckoActor
            handle={actorRef}
            scale={s}
            pose={pose}
            hatchSeq={arrivalKey}
            cheerTrigger={cheerTrigger}
            startledTrigger={arrivalKey}
            reducedMotion={reducedMotion}
          />
          {ripSeq > 0 && <FoilShards key={`rip-${ripSeq}`} cx={0} cy={-30 * s} s={s} mode="burst" still={reducedMotion} />}
          {celebrateSeq > 0 && <GoldSparkle key={`cel-${celebrateSeq}`} cx={0} cy={-44 * s} s={s} still={reducedMotion} />}
          {(sealed || stage === 'reveal') && (
            <ellipse
              className="wr-journey-gecko-hit"
              // Reveal: body-sized only, so neighbouring beacons stay tappable around the gecko.
              cx={sealed ? -10 * s : 0}
              cy={-26 * s}
              rx={(sealed ? 110 : 62) * s}
              ry={(sealed ? 40 : 30) * s}
              fill="transparent"
              pointerEvents="all"
              role="button"
              tabIndex={0}
              aria-label={sealed ? 'Make the gecko hop (H)' : 'Make the gecko hop'}
              style={{ cursor: 'pointer' }}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={() => hop(true)}
              onKeyDown={(e) => {
                if (e.key !== 'Enter' && e.key !== ' ') return;
                e.preventDefault();
                e.stopPropagation();
                hop(true);
              }}
            />
          )}
        </g>

        {/* In front of the gecko */}
        {impactAt && <ImpactFx key={`impact-${arrivalKey}`} x={impactAt.x} y={impactAt.y} s={s} h={h} still={reducedMotion} />}
      </svg>

      {sealed && (
        <div
          ref={readoutRef}
          className="wr-journey-readout wr-tab"
          aria-hidden="true"
          style={{ position: 'absolute', left: 0, top: 0, pointerEvents: 'none', whiteSpace: 'nowrap' }}
        />
      )}
      {tipStop && tipPos && (
        <div
          className="wr-journey-tip"
          role="tooltip"
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
            transform: `translate(${n1(tipPos.x)}px, ${n1(tipPos.y - Math.max(28, 44 * s))}px) translate(-50%, -100%)`,
            '--tip': tipStop.accent,
          } as CSSProperties}
        >
          {tipStop.label}
        </div>
      )}
    </div>
  );
}
