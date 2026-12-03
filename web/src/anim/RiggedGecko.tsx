// RiggedGecko — the living gecko (docs/CHARACTER.md §4).
//
// Every shape is copied verbatim from the masters (walk.svg for the body, cheer.svg / startled.svg for the
// expressions, hatch.svg + egg.svg for the hatch set piece) and split into joints. Nothing is redrawn: the
// rig only moves the master's own paths. Origin (0, 0) is the middle of the feet.
//
// Motion model:
// - Continuous life (gait, breathing, blink, tail spring, look-around) runs in one rAF loop that writes
//   `transform` attributes directly, so React never re-renders per frame.
// - One-shot reactions (cheer hop, startled hop + sparks, turnaround) are GSAP tweens on a plain state
//   object the loop reads, so the two never fight over the same attribute.
// - The hatch set piece is a pure function of `hatchProgress`, so scrubbing backwards replays it exactly.

import { useEffect, useLayoutEffect, useRef, type ReactElement } from 'react';
import { gsap } from 'gsap';

import { INK } from '../world/palettes.ts';

export type GeckoPose = 'walk' | 'hatch' | 'cheer' | 'startled';

export interface RiggedGeckoProps {
  /** World position of the feet. */
  x?: number;
  y?: number;
  /** 1 unit = 1 px at scale 1. */
  scale?: number;
  /** Ground slope in degrees, clamped to ±22 (docs/CHARACTER.md §4). */
  slopeDeg?: number;
  /** 1 faces right (the file), -1 mirrors. Changes play a flat turnaround. */
  facing?: 1 | -1;
  /** Total distance travelled, in the same world units as `x`. Drives the gait phase 1:1 with the ground. */
  distanceWalked?: number;
  pose?: GeckoPose;
  /** 0..1, scroll-scrubbed hatch set piece (only read while pose === 'hatch'). */
  hatchProgress?: number;
  /** Change the number to replay the cheer hop while already cheering. */
  cheerTrigger?: number;
  /** Change the number to replay the startled hop while already startled. */
  startledTrigger?: number;
  /** Freeze ambient motion (gait, breathing, blink, look-around, hops); poses switch crisply. */
  reducedMotion?: boolean;
  className?: string;
}

// Locked palette (docs/CHARACTER.md §4) plus the egg and spark colours from hatch.svg / egg.svg / startled.svg.
const BASE = '#7cc63a';
const SHADE = '#4f9a26';
const DEEP = '#3d7a1f';
const LIGHT = '#c4f07a';
const SPOT = '#5aa82c';
const TAIL = '#62b030';
const TAIL_LIGHT = '#9ade55';
const BLUSH = '#ff9a8a';
const MOUTH = '#2f6a16';
const SPARK = '#ffd23a';
const SHELL = '#fff3df';
const SHELL_SHADE = '#f0d2a2';
const SHELL_SPOT = '#f5b878';

// Joints. Tail and head pivots match the rotations baked into cheer.svg / startled.svg, so the rig's
// full cheer and startled poses land exactly on those files.
const TAIL_PIVOT = '-34 -20';
const HEAD_PIVOT = '40 -30';
const HIPS = {
  farBack: [-20, -14],
  farFront: [28, -14],
  nearBack: [-26, -14],
  nearFront: [22, -13],
} as const;
type LegId = keyof typeof HIPS;
/** Diagonal-sequence walk: near hind, far fore, far hind, near fore. */
const GAIT_OFFSET: Record<LegId, number> = { nearBack: 0, farFront: 0.25, farBack: 0.5, nearFront: 0.75 };

const STRIDE = 20; // gecko units of ground travel per full gait cycle
const DUTY = 0.65; // share of the cycle a foot is planted
const REACH = (STRIDE * DUTY) / 2; // foot sweeps ±REACH while planted, so it moves exactly with the ground
const LEG_H = 14; // hip height above the toes
const STEP_LIFT = 4;

const SHADOW_RX = 54;
const SHADOW_RY = 6.5;
const SHADOW_OPACITY = 0.24;

/** Where the egg lands, behind the spot the gecko finally stands on. */
const EGG_X = -84;

// Near front leg: walk.svg shape, and the raised cheer.svg shape it morphs to.
const NF_WALK = { p: [22, -13, 30, -6, 32, 0], toes: [30, 0.5, 36, 1.5, 42, 0] };
const NF_CHEER = { p: [22, -14, 36, -16, 46, -24], toes: [48, -30, 51, -25, 50, -19] };

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const frac = (v: number) => v - Math.floor(v);
const smooth = (t: number) => t * t * (3 - 2 * t);
const easeOutBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const n2 = (v: number) => (Math.abs(v) < 0.005 ? '0' : v.toFixed(2));
/** Exponential approach that is frame-rate independent. */
const approach = (cur: number, target: number, rate: number, dt: number) =>
  cur + (target - cur) * (1 - Math.exp(-rate * dt));

/** Top eyelid as a circular segment of the eye, closed fraction b (0 open, 1 shut). */
function lidPath(cx: number, cy: number, r: number, b: number): string {
  if (b < 0.01) return '';
  const h = Math.min(2 * r, 2 * r * b);
  const yc = cy - r + h;
  const w = Math.sqrt(Math.max(0, r * r - (r - h) * (r - h)));
  return `M${n2(cx - w)},${n2(yc)} A${r},${r} 0 ${h > r ? 1 : 0} 1 ${n2(cx + w)},${n2(yc)} Z`;
}

function lidEdge(cx: number, cy: number, r: number, b: number): string {
  if (b < 0.05) return '';
  const yc = cy - r + 2 * r * b;
  const w = Math.sqrt(Math.max(0, r * r - (r - 2 * r * b) ** 2)) * 0.92;
  return `M${n2(cx - w)},${n2(yc)} Q${n2(cx)},${n2(yc + 1.6 * b)} ${n2(cx + w)},${n2(yc)}`;
}

/** Foot sweep for one leg at gait phase p: returns joint angle (deg) and vertical offset. */
function legPose(p: number, amount: number): { angle: number; dy: number } {
  let f: number;
  let lift = 0;
  if (p < DUTY) {
    f = REACH - 2 * REACH * (p / DUTY);
  } else {
    const s = (p - DUTY) / (1 - DUTY);
    f = -REACH + 2 * REACH * smooth(s);
    lift = -STEP_LIFT * Math.sin(Math.PI * s);
  }
  const a = -Math.atan((f * amount) / LEG_H);
  // Rotating about the hip lifts the toes by LEG_H·(1 − cos a); push the leg down to keep them planted.
  return { angle: (a * 180) / Math.PI, dy: lift * amount + LEG_H * (1 - Math.cos(a)) };
}

interface Placement {
  visible: boolean;
  x: number;
  y: number;
  rot: number;
  sx: number;
  sy: number;
  headTilt: number;
}

const STAND: Placement = { visible: true, x: 0, y: 0, rot: 0, sx: 1, sy: 1, headTilt: 0 };

/** Where the rigged gecko is during the hatch set piece (it takes over from hatch.svg at 0.72). */
function hatchPlacement(p: number): Placement {
  if (p < 0.72) return { ...STAND, visible: false };
  if (p < 0.86) {
    const u = (p - 0.72) / 0.14;
    const grow = 0.78 + 0.22 * (1 - (1 - clamp(u / 0.4)) ** 2);
    const arc = Math.sin(Math.PI * u);
    return {
      visible: true,
      x: lerp(EGG_X + 6, 0, u),
      y: lerp(-38, 0, u) - 110 * u * (1 - u),
      rot: -18 * (1 - u) * (1 - u) + 6 * u * (1 - u),
      sx: grow * (1 - 0.08 * arc),
      sy: grow * (1 + 0.1 * arc),
      headTilt: 0,
    };
  }
  if (p < 0.93) {
    const u = (p - 0.86) / 0.07;
    const d = 0.16 * Math.exp(-3 * u) * Math.cos(2.5 * Math.PI * u);
    return { ...STAND, sx: 1 + 0.7 * d, sy: 1 - d };
  }
  const u = clamp((p - 0.93) / 0.07);
  const s = Math.sin(Math.PI * u);
  return { ...STAND, sx: 1 - 0.02 * s, sy: 1 + 0.04 * s, headTilt: -7 * s };
}

/** The egg and its shells, a pure function of hatch progress. */
function HatchSet({ p }: { p: number }): ReactElement {
  if (p < 0.45) {
    const fall = clamp(p / 0.18);
    let y = -260 + 260 * fall * fall;
    let sx = 1 - 0.04 * fall * fall;
    let sy = 1 + 0.08 * fall * fall;
    let rot = 0;
    if (p >= 0.18) {
      const v = (p - 0.18) / 0.27;
      const d = 0.2 * Math.exp(-6 * v) * Math.cos(5 * Math.PI * v);
      y = 0;
      sx = 1 + 0.6 * d;
      sy = 1 - d;
      rot = 10 * Math.exp(-3 * v) * Math.sin(6 * Math.PI * v);
      if (p > 0.3) {
        const w = (p - 0.3) / 0.15;
        rot += 2.5 * w * Math.sin(w * 40 * Math.PI);
      }
      if (p > 0.41) {
        const a = smooth((p - 0.41) / 0.04);
        sy -= 0.08 * a;
        sx += 0.05 * a;
      }
    }
    const crack = clamp((p - 0.3) / 0.11);
    const shadow = 0.35 + 0.65 * fall * fall;
    return (
      <g transform={`translate(${EGG_X} 0)`}>
        <ellipse cx={0} cy={2} rx={30 * shadow} ry={4.2 * shadow} fill={INK} opacity={0.22 * shadow} />
        <g transform={`translate(0 ${n2(y)}) rotate(${n2(rot)}) scale(${n2(sx)} ${n2(sy)})`}>
          {/* egg.svg, verbatim */}
          <ellipse cx="0" cy="-37" rx="28" ry="36" fill={SHELL} />
          <path d="M10,-71 C30,-57 30,-17 8,-2 C22,-15 24,-51 10,-71Z" fill={SHELL_SHADE} />
          <ellipse cx="-9" cy="-51" rx="8" ry="13" fill="#fff" opacity=".9" />
          <g fill={SHELL_SPOT}>
            <circle cx="8" cy="-29" r="5" />
            <circle cx="-5" cy="-17" r="3.5" />
            <circle cx="14" cy="-47" r="3" />
            <circle cx="-14" cy="-31" r="2.4" />
          </g>
          {crack > 0 && (
            <path
              d="M-26,-46 L-18,-55 L-10,-46 L-2,-57 L6,-46 L14,-55 L22,-46 L27,-49"
              fill="none"
              stroke={SHELL_SPOT}
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
              pathLength={1}
              strokeDasharray="1 1"
              strokeDashoffset={1 - crack}
            />
          )}
        </g>
      </g>
    );
  }

  // Split: hatch.svg's shell, inner body, peeking head and arms; the top shell flies off and lands behind.
  const q = clamp((p - 0.45) / 0.1);
  const burst = 0.1 * Math.exp(-4 * q) * Math.cos(3 * Math.PI * q);
  const push = p > 0.72 ? 0.08 * Math.sin(Math.PI * clamp((p - 0.72) / 0.06)) : 0;
  const shellSx = 1 - 0.5 * burst + 0.5 * push;
  const shellSy = 1 + burst - push;
  const inside = p < 0.72;
  const peek = easeOutBack(clamp((p - 0.5) / 0.12));
  const look = p > 0.62 && p < 0.72 ? 7 * Math.sin(2 * Math.PI * ((p - 0.62) / 0.1)) : 0;
  const arms = clamp((p - 0.58) / 0.06);

  const u = clamp((p - 0.45) / 0.17);
  const eu = 1 - (1 - u) ** 2;
  const bounce = p > 0.62 ? 6 * Math.exp(-6 * clamp((p - 0.62) / 0.06)) * Math.abs(Math.sin(Math.PI * clamp((p - 0.62) / 0.06) * 2)) : 0;
  const tx = lerp(0, -62, u);
  const ty = lerp(0, 83, u) - 100 * Math.sin(Math.PI * u) - bounce;
  const tr = lerp(-16, -368, eu);

  return (
    <g transform={`translate(${EGG_X} 0)`}>
      <ellipse cx={0} cy={2} rx={36} ry={4.6} fill={INK} opacity={0.22} />
      <ellipse cx={n2(tx + 2)} cy={2} rx={18 * u} ry={2.6 * u} fill={INK} opacity={0.22 * u} />
      {inside && <ellipse cx="-4" cy="-50" rx="20" ry="11" fill={BASE} />}
      {inside && (
        <g transform={`translate(0 ${n2(30 * (1 - peek))}) rotate(${n2(look)} -14 -70)`}>
          {/* hatch.svg's head, verbatim (walk.svg's head translated −54, −36) */}
          <g transform="translate(-54,-36)">
            <path d="M34,-34 C40,-50 72,-52 78,-38 C82,-28 70,-22 54,-22 C42,-22 32,-26 34,-34Z" fill={BASE} />
            <path d="M36,-28 C46,-24 66,-23 79,-34 C78,-26 68,-22 54,-22 C44,-22 37,-24 36,-28Z" fill={SHADE} />
            <path d="M42,-44 C52,-50 66,-50 74,-44" fill="none" stroke={LIGHT} strokeWidth="3.5" strokeLinecap="round" />
            <ellipse cx="54" cy="-28" rx="4.5" ry="2.5" fill={BLUSH} opacity=".55" />
            <circle cx="60" cy="-38" r="8.5" fill="#fff" />
            <circle cx="62" cy="-38" r="5" fill={INK} />
            <circle cx="60" cy="-40.5" r="2" fill="#fff" />
            <path d="M51,-45 Q60,-50 69,-45" fill="none" stroke={SHADE} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M63,-29 Q70,-24 77,-31" stroke={MOUTH} strokeWidth="2.4" fill="none" strokeLinecap="round" />
          </g>
        </g>
      )}
      <g transform={`scale(${n2(shellSx)} ${n2(shellSy)})`}>
        {/* hatch.svg's bottom shell, verbatim */}
        <path
          d="M-34,-46 L-24,-56 L-14,-46 L-4,-58 L6,-46 L16,-56 L26,-46 L34,-50 C36,-20 22,0 0,0 C-22,0 -36,-20 -34,-46Z"
          fill={SHELL}
        />
        <path d="M20,-50 C30,-34 28,-10 8,-1 C24,-4 35,-20 34,-48Z" fill={SHELL_SHADE} />
        <g fill={SHELL_SPOT}>
          <circle cx="-14" cy="-24" r="4" />
          <circle cx="6" cy="-14" r="3" />
          <circle cx="-22" cy="-8" r="2.6" />
          <circle cx="14" cy="-34" r="2.6" />
        </g>
        <ellipse cx="-18" cy="-30" rx="5" ry="10" fill="#fff" opacity=".8" />
      </g>
      {inside && arms > 0 && (
        <g opacity={n2(arms)} transform={`translate(0 ${n2(12 * (1 - arms))})`}>
          <g stroke={BASE} strokeWidth="7" strokeLinecap="round" fill="none">
            <path d="M-14,-58 Q-22,-52 -24,-47" />
            <path d="M14,-58 Q21,-52 22,-48" />
          </g>
          <g fill={BASE}>
            <circle cx="-27" cy="-46" r="4" />
            <circle cx="-22" cy="-44" r="4" />
            <circle cx="-17" cy="-45" r="4" />
            <circle cx="18" cy="-46" r="4" />
            <circle cx="23" cy="-44" r="4" />
            <circle cx="28" cy="-46" r="4" />
          </g>
        </g>
      )}
      <g transform={`translate(${n2(tx)} ${n2(ty)}) rotate(${n2(tr)} 2 -92)`}>
        {/* hatch.svg's top shell, verbatim (its own −16° tilt is folded into the spin) */}
        <path d="M-18,-84 C-14,-104 16,-104 22,-84 L14,-90 L6,-82 L-2,-91 L-10,-82Z" fill={SHELL} />
        <path d="M12,-100 C20,-96 22,-90 22,-84 L14,-90Z" fill={SHELL_SHADE} />
      </g>
    </g>
  );
}

/**
 * The cracked shell halves left resting on the ground after the hatch: HatchSet's final frame, placed
 * in world space by the scene (so they stay where the egg fell while the gecko walks on) and faded by
 * `opacity` as the camera leaves the stop. `x`/`y` are the gecko's hatch position (its feet).
 */
export function HatchShells({
  x,
  y,
  scale = 1,
  facing = 1,
  opacity = 1,
}: {
  x: number;
  y: number;
  scale?: number;
  facing?: 1 | -1;
  opacity?: number;
}): ReactElement | null {
  if (opacity <= 0.001) return null;
  return (
    <g
      transform={`translate(${n2(x)} ${n2(y)}) scale(${n2(scale * facing)} ${n2(scale)})`}
      opacity={n2(Math.min(1, opacity))}
      pointerEvents="none"
      data-art="hatch-shells"
    >
      <HatchSet p={1} />
    </g>
  );
}

interface Motion {
  // GSAP-tweened one-shots
  lift: number;
  sx: number;
  sy: number;
  spark0: number;
  spark1: number;
  spark2: number;
  face: number;
  // loop state
  phase: number;
  lastDist: number;
  vel: number;
  walk: number;
  cheer: number;
  startled: number;
  breath: number;
  tail: number;
  tailVel: number;
  idle: number;
  lookHead: number;
  lookPx: number;
  lookPy: number;
  lookTarget: [number, number, number];
  nextLook: number;
  blink: number;
  blinkAt: number;
  blinkStart: number;
  doubleBlink: boolean;
}

const LOOKS: [number, number, number][] = [
  [0, 0, 0],
  [-6, 1.2, -1.8], // up and ahead
  [3, -3, 0.6], // glance back
  [-2, 1, 0.4],
  [4, -1, 1.6], // down at the ground
];

const SPARKS = [
  { d: 'M48,-62 L42,-72', bx: 48, by: -62 },
  { d: 'M60,-66 L60,-78', bx: 60, by: -66 },
  { d: 'M72,-62 L78,-72', bx: 72, by: -62 },
] as const;

type Parts = Record<string, SVGElement>;

export function RiggedGecko(props: RiggedGeckoProps): ReactElement {
  const {
    x = 0,
    y = 0,
    scale = 1,
    slopeDeg = 0,
    pose = 'walk',
    hatchProgress = 1,
    reducedMotion = false,
    className,
  } = props;
  const facing = props.facing ?? 1;

  const rootRef = useRef<SVGGElement>(null);
  const parts = useRef<Parts>({});
  const propsRef = useRef(props);
  propsRef.current = props;

  const m = useRef<Motion>({
    lift: 0,
    sx: 1,
    sy: 1,
    spark0: 1,
    spark1: 1,
    spark2: 1,
    face: facing,
    phase: 0,
    lastDist: props.distanceWalked ?? 0,
    vel: 0,
    walk: 0,
    cheer: pose === 'cheer' ? 1 : 0,
    startled: pose === 'startled' ? 1 : 0,
    breath: 0,
    tail: 0,
    tailVel: 0,
    idle: 0,
    lookHead: 0,
    lookPx: 0,
    lookPy: 0,
    lookTarget: [0, 0, 0],
    nextLook: 0,
    blink: 0,
    blinkAt: -1,
    blinkStart: -1,
    doubleBlink: false,
  }).current;

  // Collect the joint elements once.
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const map: Parts = { root };
    root.querySelectorAll<SVGElement>('[data-part]').forEach((el) => {
      map[el.dataset.part as string] = el;
    });
    parts.current = map;
  }, []);

  // One frame of the rig. `dt` = 0 renders a still frame (reduced motion).
  const frameRef = useRef<(dt: number, t: number) => void>(() => {});
  frameRef.current = (dt: number, t: number) => {
    const P = parts.current;
    if (!P.rig) return;
    const pr = propsRef.current;
    const still = pr.reducedMotion === true;
    const curPose = pr.pose ?? 'walk';
    const s = pr.scale ?? 1;

    // --- Gait phase from distance travelled (ground speed = foot speed) ---
    const dist = pr.distanceWalked ?? 0;
    const dd = dist - m.lastDist;
    m.lastDist = dist;
    if (dt > 0) {
      m.phase += Math.abs(dd) / (STRIDE * s);
      m.vel = approach(m.vel, dd / dt, 10, dt);
    }
    const moving = !still && curPose === 'walk' && Math.abs(m.vel) > 4 * s;
    const speed = clamp(Math.abs(m.vel) / (400 * s));

    // --- Blend weights (150–300 ms pose tweens; snap when still) ---
    const targetCheer = curPose === 'cheer' ? 1 : 0;
    const targetStartled = curPose === 'startled' ? 1 : 0;
    if (still || dt === 0) {
      m.walk = 0;
      m.cheer = targetCheer;
      m.startled = targetStartled;
    } else {
      m.walk = approach(m.walk, moving ? 1 : 0, 10, dt);
      m.cheer = approach(m.cheer, targetCheer, 14, dt);
      m.startled = approach(m.startled, targetStartled, 18, dt);
    }
    const w = m.walk;

    // --- Ambient: breathing, idle look-around, blink ---
    const ambient = still ? 0 : 1;
    const breathe = ambient * Math.sin((2 * Math.PI * t) / 3.2) * (1 - 0.6 * w);
    if (!still && dt > 0) {
      m.idle = moving || curPose !== 'walk' ? 0 : m.idle + dt;
      if (m.idle > 2.2 && t >= m.nextLook) {
        m.lookTarget = LOOKS[Math.floor(Math.random() * LOOKS.length)];
        m.nextLook = t + 1.6 + Math.random() * 1.8;
      } else if (m.idle <= 2.2) {
        m.lookTarget = moving ? [0, 0.8, 0] : LOOKS[0];
      }
      m.lookHead = approach(m.lookHead, m.lookTarget[0], 4, dt);
      m.lookPx = approach(m.lookPx, m.lookTarget[1], 9, dt);
      m.lookPy = approach(m.lookPy, m.lookTarget[2], 9, dt);

      if (m.blinkAt < 0) m.blinkAt = t + 3 + Math.random() * 3;
      if (curPose !== 'cheer' && m.blinkStart < 0 && t >= m.blinkAt) m.blinkStart = t;
      if (m.blinkStart >= 0) {
        const e = t - m.blinkStart; // 70 ms close, 40 ms hold, 110 ms open
        m.blink = e < 0.07 ? e / 0.07 : e < 0.11 ? 1 : e < 0.22 ? 1 - (e - 0.11) / 0.11 : 0;
        if (e >= 0.22) {
          m.blinkStart = -1;
          if (!m.doubleBlink && Math.random() < 0.15) {
            m.doubleBlink = true;
            m.blinkAt = t + 0.12;
          } else {
            m.doubleBlink = false;
            m.blinkAt = t + 3 + Math.random() * 3;
          }
        }
      }
    } else {
      m.blink = 0;
      m.lookHead = m.lookPx = m.lookPy = 0;
    }

    // --- Tail: damped spring toward pose + motion target (lags behind, overshoots a touch) ---
    const tailTarget =
      -10 * m.cheer +
      14 * m.startled +
      ambient * (2.5 * Math.sin(2 * Math.PI * m.phase) * w + 2.5 * Math.sin((2 * Math.PI * t) / 4.2) * (1 - w) - 5 * speed);
    if (still || dt === 0) {
      m.tail = tailTarget;
      m.tailVel = 0;
    } else {
      m.tailVel += ((tailTarget - m.tail) * 70 - m.tailVel * 9) * dt;
      m.tail += m.tailVel * dt;
    }

    // --- Placement: hatch set piece, then GSAP reactions on top ---
    const hp = curPose === 'hatch' ? hatchPlacement(clamp(pr.hatchProgress ?? 1)) : STAND;
    const lift = hp.y + m.lift;
    const sx = hp.sx * m.sx * (1 - 0.006 * breathe);
    const sy = hp.sy * m.sy;

    P.rig.setAttribute('opacity', hp.visible ? '1' : '0');
    P.rig.setAttribute('transform', `translate(${n2(hp.x)} ${n2(lift)}) rotate(${n2(hp.rot)}) scale(${n2(sx)} ${n2(sy)})`);

    const k = clamp(1 + lift / 100, 0.5, 1);
    P.shadow.setAttribute('opacity', hp.visible ? n2(SHADOW_OPACITY * k) : '0');
    P.shadow.setAttribute('transform', `translate(${n2(hp.x)} 0) scale(${n2(k)} ${n2(k)})`);

    // Root: position, slope, facing (face passes through 0 for a flat Kurzgesagt turn).
    const slope = clamp(pr.slopeDeg ?? 0, -22, 22);
    const face = Math.abs(m.face) < 0.02 ? 0.02 * Math.sign(m.face || 1) : m.face;
    P.root.setAttribute(
      'transform',
      `translate(${n2(pr.x ?? 0)} ${n2(pr.y ?? 0)}) rotate(${n2(slope)}) scale(${n2(s * face)} ${n2(s)})`,
    );

    // --- Body: stride bob (two per cycle), breathing about the belly line ---
    const bob = -(1 - Math.cos(4 * Math.PI * m.phase)) * 0.6 * w;
    P.body.setAttribute('transform', `translate(0 ${n2(bob)})`);
    const bsy = 1 + 0.018 * breathe;
    const bsx = 1 - 0.008 * breathe;
    P.torso.setAttribute('transform', `translate(0 -8) scale(${n2(bsx)} ${bsy.toFixed(4)}) translate(0 8)`);
    P.tail.setAttribute('transform', `rotate(${n2(m.tail)} ${TAIL_PIVOT})`);

    const nod = Math.sin(4 * Math.PI * m.phase - 0.8) * 1.6 * w;
    const headRot = -14 * m.cheer + m.lookHead + nod + hp.headTilt;
    P.head.setAttribute('transform', `translate(0 ${n2(-22 * 0.018 * breathe)}) rotate(${n2(headRot)} ${HEAD_PIVOT})`);

    // --- Eyes and mouth ---
    const wNormal = clamp(1 - m.cheer - m.startled);
    P.exNormal.setAttribute('opacity', n2(wNormal));
    P.exHappy.setAttribute('opacity', n2(m.cheer));
    P.exWide.setAttribute('opacity', n2(m.startled));
    const px = m.lookPx;
    const py = m.lookPy;
    P.pupil.setAttribute('transform', `translate(${n2(px)} ${n2(py)})`);
    P.catch.setAttribute('transform', `translate(${n2(px * 0.5)} ${n2(py * 0.5)})`);
    P.widePupil.setAttribute('transform', `translate(${n2(px * 1.4)} ${n2(py * 1.4)})`);
    const b = m.blink;
    P.lid.setAttribute('d', lidPath(60, -38, 8.8, b));
    P.lidEdge.setAttribute('d', lidEdge(60, -38, 8.5, b));
    P.wideLid.setAttribute('d', lidPath(60, -39, 10.8, b));
    P.wideLidEdge.setAttribute('d', lidEdge(60, -39, 10.5, b));

    // Sparks pop in with the startled hop.
    const sparkK = [m.spark0, m.spark1, m.spark2];
    SPARKS.forEach((sp, i) => {
      const v = Math.max(0, sparkK[i] * m.startled);
      P[`spark${i}`].setAttribute(
        'transform',
        `translate(${sp.bx} ${sp.by}) scale(${n2(v)}) translate(${-sp.bx} ${-sp.by})`,
      );
    });

    // --- Legs ---
    (Object.keys(HIPS) as LegId[]).forEach((id) => {
      const [hx, hy] = HIPS[id];
      const g = legPose(frac(m.phase + GAIT_OFFSET[id]), w);
      P[id].setAttribute('transform', `translate(0 ${n2(g.dy)}) rotate(${n2(g.angle)} ${hx} ${hy})`);
    });
    // Near front leg morphs into cheer.svg's raised arm.
    const c = m.cheer;
    const q = NF_WALK.p.map((v, i) => lerp(v, NF_CHEER.p[i], c));
    P.nfPath.setAttribute('d', `M${n2(q[0])},${n2(q[1])} Q${n2(q[2])},${n2(q[3])} ${n2(q[4])},${n2(q[5])}`);
    for (let i = 0; i < 3; i++) {
      P[`nfToe${i}`].setAttribute('cx', n2(lerp(NF_WALK.toes[2 * i], NF_CHEER.toes[2 * i], c)));
      P[`nfToe${i}`].setAttribute('cy', n2(lerp(NF_WALK.toes[2 * i + 1], NF_CHEER.toes[2 * i + 1], c)));
    }
  };

  // Loop (paused under reduced motion and in hidden tabs, where rAF does not fire).
  useEffect(() => {
    if (reducedMotion) return;
    let raf = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      frameRef.current(dt, now / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reducedMotion]);

  // Still frame whenever props change under reduced motion (and on first paint either way).
  useLayoutEffect(() => {
    if (reducedMotion || m.phase === 0) frameRef.current(0, performance.now() / 1000);
  });

  // Turnaround.
  useEffect(() => {
    if (reducedMotion) {
      gsap.killTweensOf(m, 'face');
      m.face = facing;
      return;
    }
    gsap.to(m, { face: facing, duration: 0.3, ease: 'power2.inOut', overwrite: 'auto' });
  }, [facing, reducedMotion, m]);

  // Pose reactions: anticipation → action → squash landing → settle.
  const { cheerTrigger, startledTrigger } = props;
  useEffect(() => {
    gsap.killTweensOf(m, 'lift,sx,sy,spark0,spark1,spark2');
    m.lift = 0;
    m.sx = m.sy = 1;
    m.spark0 = m.spark1 = m.spark2 = 1;
    if (reducedMotion) return;
    if (pose === 'cheer') {
      gsap
        .timeline()
        .to(m, { sy: 0.84, sx: 1.1, duration: 0.12, ease: 'power2.in' })
        .to(m, { lift: -30, sy: 1.12, sx: 0.92, duration: 0.22, ease: 'power2.out' })
        .to(m, { lift: 0, sy: 1.05, sx: 0.96, duration: 0.2, ease: 'power2.in' })
        .to(m, { sy: 0.86, sx: 1.1, duration: 0.06, ease: 'power1.out' })
        .to(m, { sy: 1, sx: 1, duration: 0.45, ease: 'elastic.out(1, 0.45)' });
    } else if (pose === 'startled') {
      m.spark0 = m.spark1 = m.spark2 = 0;
      gsap
        .timeline()
        .to(m, { lift: -16, sy: 1.1, sx: 0.94, duration: 0.13, ease: 'power2.out' }, 0.09)
        .to(m, { spark0: 1, duration: 0.28, ease: 'back.out(3)' }, 0.12)
        .to(m, { spark1: 1, duration: 0.28, ease: 'back.out(3)' }, 0.16)
        .to(m, { spark2: 1, duration: 0.28, ease: 'back.out(3)' }, 0.2)
        .to(m, { lift: 0, sy: 1, sx: 1, duration: 0.14, ease: 'power2.in' }, 0.22)
        .to(m, { sy: 0.88, sx: 1.08, duration: 0.05 }, 0.36)
        .to(m, { sy: 1, sx: 1, duration: 0.35, ease: 'elastic.out(1, 0.5)' }, 0.41);
    }
  }, [pose, cheerTrigger, startledTrigger, reducedMotion, m]);

  useEffect(() => () => void gsap.killTweensOf(m), [m]);

  const initial = `translate(${x} ${y}) rotate(${clamp(slopeDeg, -22, 22)}) scale(${scale * facing} ${scale})`;

  return (
    // The gecko is never a tap target: taps pass through to the creatures it walks in front of.
    <g ref={rootRef} data-part="root" className={className} transform={initial} data-art="gecko-rig" pointerEvents="none">
      {pose === 'hatch' && <HatchSet p={clamp(hatchProgress)} />}
      <g data-part="shadow">
        <ellipse cx={0} cy={2} rx={SHADOW_RX} ry={SHADOW_RY} fill={INK} />
      </g>
      <g data-part="rig">
        <g data-part="farBack">
          <path d="M-20,-14 Q-28,-6 -32,0" stroke={DEEP} strokeWidth="7" strokeLinecap="round" fill="none" />
          <circle cx="-34" cy="0" r="3.5" fill={DEEP} />
          <circle cx="-29" cy="1" r="3.5" fill={DEEP} />
        </g>
        <g data-part="farFront">
          <path d="M28,-14 Q34,-6 40,0" stroke={DEEP} strokeWidth="7" strokeLinecap="round" fill="none" />
          <circle cx="38" cy="0" r="3.5" fill={DEEP} />
          <circle cx="43" cy="1" r="3.5" fill={DEEP} />
        </g>
        <g data-part="body">
          <g data-part="tail">
            <path
              d="M-34,-24 C-62,-26 -92,-20 -104,-34 C-114,-46 -100,-60 -88,-52 C-96,-50 -100,-42 -94,-36 C-84,-26 -62,-14 -32,-12Z"
              fill={TAIL}
            />
            <path
              d="M-40,-22 C-64,-22 -88,-18 -100,-33"
              fill="none"
              stroke={TAIL_LIGHT}
              strokeWidth="3"
              strokeLinecap="round"
              opacity=".8"
            />
          </g>
          <g data-part="torso">
            <path
              d="M-42,-20 C-42,-40 -10,-46 18,-42 C38,-39 50,-30 48,-20 C46,-11 30,-8 12,-8 L-28,-8 C-38,-8 -42,-13 -42,-20Z"
              fill={BASE}
            />
            <path d="M-41,-16 C-30,-12 0,-11 46,-19 C44,-11 30,-8 12,-8 L-28,-8 C-36,-8 -40,-11 -41,-16Z" fill={SHADE} />
            <path d="M-34,-33 C-16,-42 14,-43 34,-36" fill="none" stroke={LIGHT} strokeWidth="4" strokeLinecap="round" />
            <g fill={SPOT}>
              <ellipse cx="-22" cy="-29" rx="5" ry="3" />
              <ellipse cx="-4" cy="-32" rx="5.5" ry="3" />
              <ellipse cx="15" cy="-31" rx="5" ry="3" />
            </g>
          </g>
          <g data-part="head">
            <path d="M34,-34 C40,-50 72,-52 78,-38 C82,-28 70,-22 54,-22 C42,-22 32,-26 34,-34Z" fill={BASE} />
            <path d="M36,-28 C46,-24 66,-23 79,-34 C78,-26 68,-22 54,-22 C44,-22 37,-24 36,-28Z" fill={SHADE} />
            <path d="M42,-44 C52,-50 66,-50 74,-44" fill="none" stroke={LIGHT} strokeWidth="3.5" strokeLinecap="round" />
            <ellipse cx="54" cy="-28" rx="4.5" ry="2.5" fill={BLUSH} opacity=".55" />
            {/* Normal (walk.svg) */}
            <g data-part="exNormal">
              <circle cx="60" cy="-38" r="8.5" fill="#fff" />
              <g data-part="pupil">
                <circle cx="62" cy="-38" r="5" fill={INK} />
              </g>
              <g data-part="catch">
                <circle cx="60" cy="-40.5" r="2" fill="#fff" />
              </g>
              <path data-part="lid" d="" fill={BASE} />
              <path data-part="lidEdge" d="" fill="none" stroke={SHADE} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M51,-45 Q60,-50 69,-45" fill="none" stroke={SHADE} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M67,-28 Q72,-28 76,-31" stroke={MOUTH} strokeWidth="2" fill="none" strokeLinecap="round" />
            </g>
            {/* Happy (cheer.svg) */}
            <g data-part="exHappy" opacity="0">
              <path d="M52,-37 Q60,-46 68,-37" fill="none" stroke={INK} strokeWidth="3.5" strokeLinecap="round" />
              <path d="M63,-29 Q70,-24 77,-31" stroke={MOUTH} strokeWidth="2.4" fill="none" strokeLinecap="round" />
            </g>
            {/* Wide (startled.svg) */}
            <g data-part="exWide" opacity="0">
              <circle cx="60" cy="-39" r="10.5" fill="#fff" />
              <g data-part="widePupil">
                <circle cx="62" cy="-39" r="3.2" fill={INK} />
                <circle cx="60.5" cy="-41.5" r="1.4" fill="#fff" />
              </g>
              <path data-part="wideLid" d="" fill={BASE} />
              <path data-part="wideLidEdge" d="" fill="none" stroke={SHADE} strokeWidth="2.5" strokeLinecap="round" />
              <path d="M49,-52 Q58,-58 69,-53" fill="none" stroke={SHADE} strokeWidth="2.5" strokeLinecap="round" />
              <ellipse cx="73" cy="-28" rx="2.6" ry="3.3" fill={MOUTH} />
              <g stroke={SPARK} strokeWidth="3.5" strokeLinecap="round">
                {SPARKS.map((sp, i) => (
                  <path key={i} data-part={`spark${i}`} d={sp.d} />
                ))}
              </g>
            </g>
          </g>
        </g>
        <g data-part="nearBack">
          <path d="M-26,-14 Q-36,-6 -40,0" stroke={BASE} strokeWidth="8" strokeLinecap="round" fill="none" />
          <circle cx="-44" cy="0" r="4" fill={BASE} />
          <circle cx="-38" cy="1.5" r="4" fill={BASE} />
          <circle cx="-32" cy="0.5" r="4" fill={BASE} />
        </g>
        <g data-part="nearFront">
          <path data-part="nfPath" d="M22,-13 Q30,-6 32,0" stroke={BASE} strokeWidth="8" strokeLinecap="round" fill="none" />
          <circle data-part="nfToe0" cx="30" cy="0.5" r="4" fill={BASE} />
          <circle data-part="nfToe1" cx="36" cy="1.5" r="4" fill={BASE} />
          <circle data-part="nfToe2" cx="42" cy="0" r="4" fill={BASE} />
        </g>
      </g>
    </g>
  );
}
