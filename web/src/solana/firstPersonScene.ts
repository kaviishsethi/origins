// Origins 3D world: Solana's life as a playable, golden-hour valley you run through as a gecko.
//
// The trail is a paved promenade that curves gently across the valley floor. Distance d = 0 is
// Genesis (Mar 2020) and d = TRAIL_LEN is today. Its height is the smoothed log SOL price, so the run
// climbs the 2021 boom, drops into the 2022 craters and tops out at the Jan 2025 all-time high. The
// valley is open ±ROAM units either side of the trail, with soft hillside bounds beyond that. Each era
// tints the ground, sky, fog and light from its Kurzgesagt palette (world/palettes.ts), lifted toward
// golden hour, and fills its stretch with instanced, shadow-casting props.
//
// You play a stylised gecko: WASD/arrows move relative to the camera, Space jumps (coyote time and a
// jump buffer), Shift sprints. The camera orbits behind (drag or pointer lock to look, wheel to zoom)
// and zooms all the way in to first person (V toggles). G auto-glides along the trail.
//
// The Solana Living Museum (solanaMuseum.ts) stands along both sides of the promenade: 24 sculptures on
// small stone plazas. Each shows only a 1-line nameplate within ~55 units; within INSPECT_R the HUD
// offers Press E, and a click or tap on a sculpture inspects it too. glideToExhibit() flies the gecko
// to stand in front of one, and setVisited() turns its ground ring gold.
//
// This module owns no React. createFirstPersonScene() builds the scene into a host element and returns
// a small handle. It throws if WebGL cannot start, so the caller can fall back to the 2D film.
// dispose() cancels the frame loop, removes every listener and frees every geometry, material,
// texture and the WebGL context.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { EraId } from '../../../shared/eras.ts';
import { PALETTES } from '../world/palettes.ts';
import type { SculptureKind } from './solanaMuseum.ts';

/** World units from Genesis to today. */
export const TRAIL_LEN = 640;
const GATEWAY_D = TRAIL_LEN * 0.992;
export const GATEWAY_APPROACH_D = GATEWAY_D - 12;
const GATEWAY_LABEL = 'horizon-gateway';
/** Half-width of the explorable valley around the trail. */
export const ROAM = 48;
/** Trail height at the all-time high (y = 0 is $0.50). */
const PEAK_Y = 28;
const FLOOR_PRICE = 0.5;
const PROMENADE = 5;
/** How far before Genesis and past today you may run. */
const D_MIN = -8;
const D_MAX = TRAIL_LEN + 28;

// Movement (units, seconds).
const RUN = 17.5;
const SPRINT = 30;
const AUTO_SPEED = 12;
const ACCEL = 18;
const DECEL = 24;
const GRAVITY = 34;
const JUMP_V = 12.5;
const COYOTE_MS = 110;
const BUFFER_MS = 130;
/** Ledges up to this tall are stepped onto without a jump. */
const STEP = 0.55;
const BODY_R = 0.75;
const GECKO_SCALE = 1.15;

// Camera.
const CAM_DEFAULT = 9.2; // ≈ 8.5 back and 3.4 up at the default pitch
const CAM_MIN = 1.6; // closer than this is first person
const CAM_MAX = 14.5;
const PITCH_3RD = 0.37;
/** Third person aims this far (rad) above the boom, so the gecko sits low and the horizon reads. */
const VIEW_LIFT = 0.16;
const LOOK_K = 0.0042;
const GLIDE_MS = 1200;
const LABEL_FADE = { full: 90, none: 130 } as const;
/** Exhibit nameplates fade in between these distances from the gecko. */
const PLATE_FADE = { full: 46, none: 60 } as const;
/** Within this distance of an exhibit's centre the HUD offers Press E. */
const INSPECT_R = 14;
/** Radius of each exhibit's stone plaza. */
const EXHIBIT_R = 6.5;
/** A glide to an exhibit lands this far in front of it. */
const EXHIBIT_STAND = 9;
/** How far (rad) each exhibit turns from facing Genesis toward the promenade. */
const EXHIBIT_TURN = 0.45;
/** Clicks inspect exhibits up to this far from the camera. */
const CLICK_RANGE = 130;
/** The summit plaza stands left of the trail. */
const SPIRE_REL = -19;
/** Sculptures animate only while the camera is within this distance (fog hides the rest). */
const SCULPT_ANIM_R = 170;

// Flat accents allowed beside the era palettes.
const IVORY = '#f4f1ea';
const GOLD = '#f4b942';
const TEAL = '#4fd1a5';
const SKY = '#6ea8fe';
const CORAL = '#f07167';
const INDIGO = '#15122a';
const SUNLIGHT = '#ffd9a8';
const SHADE = '#5a5ca8';
const STONE = '#efe3c8';
const TERRACOTTA = '#c8643a';
/** Golden-hour sky every era is lifted toward (top, mid, horizon). */
const GOLDEN_SKY = ['#4a6fc0', '#f0b7a4', '#ffd49a'] as const;
const GOLDEN_MIX = 0.42;

// --- Inputs -----------------------------------------------------------------------------------------

export interface TrailEra {
  id: EraId;
  d0: number;
  d1: number;
}

export type LandmarkKind = 'genesis' | 'summer' | 'crater' | 'revival' | 'summit' | 'today';

export interface Landmark {
  key: string;
  kind: LandmarkKind;
  /** Where the monument (and its sign) stands. */
  d: number;
  /** The span its scattered pieces fill (jellyfish, gates, towers); defaults to around d. */
  span?: [number, number];
  label: string;
  /** Crater only: which side of the trail, and how big. */
  side?: -1 | 1;
  scale?: number;
}

/** One museum exhibit as the scene needs it (the story stays in the HUD). */
export interface ExhibitSpot {
  id: string;
  d: number;
  /** Offset from the trail centre (units, + is right of the trail). */
  rel: number;
  kind: SculptureKind;
  color: string;
  label: string;
}

export interface SceneInput {
  /** Trail height per world unit, index 0..TRAIL_LEN (buildTrailHeights). */
  heights: Float32Array;
  eras: TrailEra[];
  landmarks: Landmark[];
  exhibits: ExhibitSpot[];
  startD: number;
}

export interface ScenePose {
  /** Progress along the trail, clamped to 0..TRAIL_LEN. */
  d: number;
  /** World x (the trail centre is trailCenterX(d)). */
  x: number;
  /** Camera yaw (0 looks toward today). */
  yaw: number;
  /** Horizontal speed, units/s. */
  speed: number;
}

export interface SceneCallbacks {
  /** ~10 Hz: where the gecko stands. */
  onTick: (s: ScenePose) => void;
  onAuto: (on: boolean) => void;
  /** Once, the first time the gecko actually moves or jumps. */
  onFirstMove: () => void;
  /** The camera crossed between third and first person. */
  onView: (firstPerson: boolean) => void;
  onLock: (locked: boolean) => void;
  /** The GPU dropped the context: the caller falls back to 2D. */
  onContextLost: () => void;
  /** The exhibit within INSPECT_R of the gecko changed (null: none). */
  onNear: (id: string | null) => void;
  /** E near an exhibit, or a click / tap on one. */
  onInspect: (id: string) => void;
  /** The gecko passed through the gateway under its own movement or Auto-glide. */
  onReachEnd?: () => void;
}

export interface FirstPersonScene {
  /** Fly the gecko to trail distance d (~1.2 s), framing any monument there. */
  glideTo: (d: number) => void;
  setAuto: (on: boolean) => void;
  toggleAuto: () => void;
  /** While paused (the Data Board is open) input is ignored; glides still finish. */
  setPaused: (paused: boolean) => void;
  /** The touch thumbstick, analog: x +1 right, y +1 forward. */
  setStick: (v: { x: number; y: number }) => void;
  jump: () => void;
  setFirstPerson: (on: boolean) => void;
  setLabel: (key: string, text: string) => void;
  /** Fly the gecko to stand in front of an exhibit (~1.2 s). */
  glideToExhibit: (id: string) => void;
  /** Exhibits already inspected: their ground rings turn gold. */
  setVisited: (ids: readonly string[]) => void;
  dispose: () => void;
}

/**
 * Trail height per world unit from the log SOL price: 0 at $0.50 (and before any market), PEAK_Y at
 * the ATH. Two Gaussian passes (σ ≈ 5 units ≈ 20 days) keep every slope comfortable to run.
 */
export function buildTrailHeights(priceAtD: (d: number) => number, athPrice: number): Float32Array {
  const lo = Math.log(FLOOR_PRICE);
  const span = Math.max(1e-6, Math.log(Math.max(athPrice, FLOOR_PRICE * 2)) - lo);
  const raw = new Float32Array(TRAIL_LEN + 1);
  for (let i = 0; i <= TRAIL_LEN; i++) {
    const p = priceAtD(i);
    raw[i] = Number.isFinite(p) && p > 0 ? clamp(((Math.log(p) - lo) / span) * PEAK_Y, 0, PEAK_Y) : 0;
  }
  return gaussian(gaussian(raw, 5), 4);
}

const CX0 = 22 * Math.sin(0.6) + 9 * Math.sin(1.3);
/** World x of the trail centre at distance d: a gentle S-curve across the valley (0 at Genesis). */
export function trailCenterX(d: number): number {
  return 22 * Math.sin(d / 105 + 0.6) + 9 * Math.sin(d / 47 + 1.3) - CX0;
}
const trailSlope = (d: number) => (22 / 105) * Math.cos(d / 105 + 0.6) + (9 / 47) * Math.cos(d / 47 + 1.3);
/** The yaw that looks along the trail toward today. */
const trailHeading = (d: number) => -Math.atan(trailSlope(d));

function gaussian(src: Float32Array, sigma: number): Float32Array {
  const r = Math.ceil(sigma * 2.5);
  const w: number[] = [];
  for (let k = -r; k <= r; k++) w.push(Math.exp(-(k * k) / (2 * sigma * sigma)));
  const out = new Float32Array(src.length);
  for (let i = 0; i < src.length; i++) {
    let s = 0;
    let ws = 0;
    for (let k = -r; k <= r; k++) {
      const j = clamp(i + k, 0, src.length - 1);
      s += src[j] * w[k + r];
      ws += w[k + r];
    }
    out[i] = s / ws;
  }
  return out;
}

// --- Small math -------------------------------------------------------------------------------------

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}
const smooth = (t: number) => t * t * (3 - 2 * t);
const smoothstep = (a: number, b: number, v: number) => smooth(clamp((v - a) / (b - a), 0, 1));
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const wrapPi = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Frame-rate independent approach factor. */
const damp = (rate: number, dt: number) => 1 - Math.exp(-rate * dt);

function hash2(ix: number, iz: number): number {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iz | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
function vnoise(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const e = hash2(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + e) * fx * fz;
}
function fbm(x: number, z: number): number {
  return vnoise(x, z) * 0.6 + vnoise(x * 2.1 + 17, z * 2.1 + 9) * 0.28 + vnoise(x * 4.3 + 3, z * 4.3 + 31) * 0.12;
}
/** A seeded PRNG for scattering props (stable across mounts). */
function rng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// --- Era palette sampling --------------------------------------------------------------------------

interface EraColors {
  sky: [THREE.Color, THREE.Color, THREE.Color];
  glow: THREE.Color;
  far: THREE.Color;
  mid: THREE.Color;
  ground: THREE.Color[];
}

type ParticleMode = 'embers' | 'bubbles' | 'motes' | 'stars';

/** Sun elevation (deg, low for long golden-hour shadows) and particle mood per era. */
const ERA_MOOD: Partial<Record<EraId, { sunEl: number; particles: ParticleMode }>> = {
  hadean: { sunEl: 12, particles: 'embers' },
  'first-life': { sunEl: 17, particles: 'bubbles' },
  cambrian: { sunEl: 24, particles: 'bubbles' },
  giants: { sunEl: 28, particles: 'motes' },
  asteroid: { sunEl: 11, particles: 'embers' },
  mammals: { sunEl: 21, particles: 'motes' },
  'first-cities': { sunEl: 26, particles: 'motes' },
  'ice-age': { sunEl: 15, particles: 'motes' },
};
const mood = (id: EraId) => ERA_MOOD[id] ?? { sunEl: 20, particles: 'motes' as ParticleMode };

function eraColors(id: EraId): EraColors {
  const p = PALETTES[id];
  const c = (h: string) => new THREE.Color(h);
  const lift = (h: string, i: number) => c(h).lerp(c(GOLDEN_SKY[i]), GOLDEN_MIX);
  return { sky: [lift(p.sky[0], 0), lift(p.sky[1], 1), lift(p.sky[2], 2)], glow: c(p.glow), far: c(p.far), mid: c(p.mid), ground: p.ground.map(c) };
}

/** Which two eras blend at distance d, and how far (crossfade ±12 units around each boundary). */
function eraBlend(eras: TrailEra[], d: number): { a: number; b: number; t: number } {
  const BAND = 12;
  let i = eras.findIndex((e) => d < e.d1);
  if (i < 0) i = eras.length - 1;
  const e = eras[i];
  if (i < eras.length - 1 && d > e.d1 - BAND) return { a: i, b: i + 1, t: smoothstep(e.d1 - BAND, e.d1 + BAND, d) };
  if (i > 0 && d < e.d0 + BAND) return { a: i - 1, b: i, t: smoothstep(e.d0 - BAND, e.d0 + BAND, d) };
  return { a: i, b: i, t: 0 };
}

const PARTICLE_STYLE: Record<ParticleMode, { color: string; size: number; opacity: number }> = {
  embers: { color: CORAL, size: 0.55, opacity: 0.9 },
  bubbles: { color: IVORY, size: 0.7, opacity: 0.5 },
  motes: { color: GOLD, size: 0.45, opacity: 0.8 },
  stars: { color: IVORY, size: 0.9, opacity: 0.9 },
};

// --- World structure -------------------------------------------------------------------------------

/** A round solid: blocks the gecko, or (when `stand`) can be stepped or jumped onto. */
interface Collider {
  x: number;
  d: number;
  r: number;
  top: number;
  stand: boolean;
}
/** A disc of ground pulled flat to the trail height (plazas). */
interface Flat {
  x: number;
  d: number;
  r: number;
}
/** A raised, flat-topped mound (the summit). */
interface Mound extends Flat {
  h: number;
}

// --- The scene -------------------------------------------------------------------------------------

export function createFirstPersonScene(host: HTMLElement, input: SceneInput, cb: SceneCallbacks): FirstPersonScene {
  const { heights, eras, landmarks } = input;
  if (eras.length === 0) throw new Error('No eras to walk');

  // ---- renderer (throws when WebGL is unavailable: the caller falls back to 2D) ----
  const probe = document.createElement('canvas');
  const probeGl = probe.getContext('webgl2') ?? probe.getContext('webgl');
  if (!probeGl) throw new Error('WebGL unavailable');
  const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  probeGl.getExtension('WEBGL_lose_context')?.loseContext();
  /** Software rasterisers (headless SwiftShader, llvmpipe) get a lighter frame without shadows. */
  const lite = /swiftshader|llvmpipe|software|basic render/i.test(gpu);

  const renderer = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: 'high-performance' });
  renderer.setPixelRatio(lite ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(INDIGO);
  renderer.shadowMap.enabled = !lite;
  // three r187 folded PCFSoftShadowMap into PCFShadowMap, which now filters softly (shadow.radius).
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const canvas = renderer.domElement;
  canvas.className = 'fp-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2400);
  camera.rotation.order = 'YXZ';
  const textures: THREE.Texture[] = [];
  const animators: Array<(t: number, dt: number) => void> = [];

  const palettes = eras.map((e) => eraColors(e.id));
  const tmpA = new THREE.Color();
  const tmpB = new THREE.Color();
  const tmpV = new THREE.Vector3();
  const cx = trailCenterX;

  // ---- trail & ground heights ----
  const trailH = (d: number) => {
    const x = clamp(d, 0, TRAIL_LEN);
    const i = Math.floor(x);
    const f = x - i;
    const a = heights[Math.min(i, TRAIL_LEN)];
    const b = heights[Math.min(i + 1, TRAIL_LEN)];
    return a + (b - a) * f;
  };
  /** A point `rel` units off the trail, measured square to it (for gates and colonnades). */
  const perp = (rel: number, d: number) => {
    const s = trailSlope(d);
    const n = Math.hypot(1, s);
    return { x: cx(d) + rel / n, d: d - (rel * s) / n };
  };

  const craters = landmarks
    .filter((l) => l.kind === 'crater')
    .map((l) => {
      const s = l.scale ?? 1;
      return { x: cx(l.d) + (l.side ?? 1) * (24 + 6 * s), d: l.d, r: 11 * s, side: l.side ?? 1, scale: s };
    });
  const summitLm = landmarks.find((l) => l.kind === 'summit');
  const plaza = summitLm ? { x: cx(summitLm.d) + SPIRE_REL, d: summitLm.d } : null;
  const summerLm = landmarks.find((l) => l.kind === 'summer');
  // Museum exhibits: each faces a walker arriving from Genesis, turned a little toward the promenade,
  // so a glide can frame it from its own side of the trail, clear of the colonnades lining the road.
  const exhibits = input.exhibits.map((e) => {
    const side = e.rel < 0 ? -1 : 1;
    return { ...e, x: cx(e.d) + e.rel, side, yaw: -side * EXHIBIT_TURN };
  });
  const exhibitById = new Map(exhibits.map((e) => [e.id, e]));
  const turquoisePlazas: Flat[] = [];
  if (summerLm) {
    const [s0, s1] = summerLm.span ?? [summerLm.d - 30, summerLm.d + 30];
    const r = rng(311);
    for (let i = 0; i < 5; i++) {
      const d = s0 + ((i + 0.5) / 5) * (s1 - s0);
      const side = i % 2 ? 1 : -1;
      const p = { x: cx(d) + side * (19 + r() * 9), d, r: 6 + r() * 2.5 };
      // Exhibits take the ground first.
      if (exhibits.every((e) => Math.hypot(p.x - e.x, p.d - e.d) > p.r + EXHIBIT_R + 3)) turquoisePlazas.push(p);
    }
  }
  const flats: Flat[] = [
    { x: cx(10), d: 10, r: 24 },
    { x: cx(TRAIL_LEN - 4), d: TRAIL_LEN - 4, r: 44 },
    ...turquoisePlazas,
    ...exhibits.map((e) => ({ x: e.x, d: e.d, r: EXHIBIT_R + 1.5 })),
  ];
  const mounds: Mound[] = plaza ? [{ ...plaza, r: 21, h: 3.4 }] : [];

  /** Height of the ground above the trail at trail-relative x, before plazas and craters. */
  const relief = (rel: number, d: number) => {
    const ax = Math.abs(rel);
    if (ax <= PROMENADE + 0.4) return 0;
    const n = fbm(rel * 0.06 + 40, d * 0.06) - 0.5;
    const edge = smooth(Math.min(1, (ax - PROMENADE - 0.4) / 9));
    if (ax <= 50) {
      const s = (ax - PROMENADE - 0.4) / (50 - PROMENADE - 0.4);
      return s * s * 2.6 + n * 3.2 * edge;
    }
    const s = ax - 50;
    const side = rel < 0 ? 0 : 1;
    const ridge = 0.5 + fbm(side * 13 + d * 0.018, s * 0.02 + side * 5);
    const rise = smooth(Math.min(1, s / 22));
    return 2.6 + n * 3.2 + ridge * 20 * rise - Math.max(0, ax - 95) * 0.12 * ridge;
  };
  const groundY = (x: number, d: number) => {
    let h = relief(x - cx(d), d);
    for (const f of flats) {
      const q = Math.hypot(x - f.x, d - f.d) / f.r;
      if (q < 1.3) h *= smoothstep(0.75, 1.3, q);
    }
    for (const m of mounds) {
      const q = Math.hypot(x - m.x, d - m.d) / m.r;
      if (q < 1.6) {
        const w = smoothstep(1.6, 0.7, q);
        h = h * (1 - w) + m.h * w;
      }
    }
    for (const c of craters) {
      const q = Math.hypot(x - c.x, d - c.d) / c.r;
      if (q < 1.35) {
        const dish = -4 * (1 - q * q); // a bowl below the trail
        const rim = 2 * Math.exp(-((q - 1) ** 2) / 0.02);
        const w = smoothstep(1.35, 0.95, q);
        h = h * (1 - w) + (q < 1 ? dish : 0) * w + rim;
      }
    }
    return trailH(d) + h;
  };
  const inCrater = (x: number, d: number) => craters.some((c) => Math.hypot(x - c.x, d - c.d) < c.r * 0.92);
  const at = (rel: number, d: number, lift = 0) => {
    const x = cx(d) + rel;
    return new THREE.Vector3(x, groundY(x, d) + lift, -d);
  };

  const colliders: Collider[] = [];
  /** Colliders are sorted by d once built; the widest radius bounds the early exit. */
  let maxR = Infinity;
  const solid = (x: number, d: number, r: number, top: number, stand: boolean) => colliders.push({ x, d, r, top, stand });
  /** Ground the feet rest on at (x, d): the terrain, or any standable top they can step or land on. */
  const floorAt = (x: number, d: number, feet: number) => {
    let y = groundY(x, d);
    for (const c of colliders) {
      if (c.d - maxR > d) break;
      if (!c.stand || c.top <= y || c.top > feet + STEP) continue;
      if (Math.abs(d - c.d) > c.r || Math.hypot(x - c.x, d - c.d) > c.r) continue;
      y = c.top;
    }
    return y;
  };
  /** Highest standable top at (x, d), whatever the feet height (glide landings). */
  const restAt = (x: number, d: number) => floorAt(x, d, Infinity);

  /** Keep scattered props off monuments, plazas and craters. */
  const keepClear: Flat[] = [
    ...craters.map((c) => ({ x: c.x, d: c.d, r: c.r * 1.3 })),
    ...turquoisePlazas.map((p) => ({ ...p, r: p.r + 2 })),
    ...(plaza ? [{ ...plaza, r: 22 }] : []),
    { x: cx(TRAIL_LEN - 4), d: TRAIL_LEN - 4, r: 46 },
    { x: cx(14), d: 14, r: 22 },
    ...exhibits.map((e) => ({ x: e.x, d: e.d, r: EXHIBIT_R + 2 })),
    // The arrival view: where a glide sets the gecko down and the camera behind it.
    ...exhibits.flatMap((e) =>
      [EXHIBIT_STAND, EXHIBIT_STAND + 5.5, EXHIBIT_STAND + 10.5].map((u) => ({ x: e.x + Math.sin(e.yaw) * u, d: e.d - Math.cos(e.yaw) * u, r: 3.2 })),
    ),
  ];
  const isClear = (x: number, d: number, r: number) => keepClear.every((k) => Math.hypot(x - k.x, d - k.d) > k.r + r);

  // ---- cel shading: a 4-step toon ramp shared by every lit material ----
  const ramp = new THREE.DataTexture(new Uint8Array([96, 158, 214, 255]), 4, 1, THREE.RedFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  textures.push(ramp);
  const toonCache = new Map<string, THREE.MeshToonMaterial>();
  const toon = (color: string, emissive = 0) => {
    const key = `${color}|${emissive}`;
    let m = toonCache.get(key);
    if (!m) {
      m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: color, emissiveIntensity: emissive });
      toonCache.set(key, m);
    }
    return m;
  };
  const glowMat = (color: string, opacity = 1) =>
    new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const shadowed = <T extends THREE.Object3D>(o: T, cast = true, receive = true) => {
    o.castShadow = cast && !lite;
    o.receiveShadow = receive && !lite;
    return o;
  };

  // ---- terrain: one faceted, vertex-coloured mesh following the curving trail ----
  {
    const xsHalf = [0, 2.5, 5, 5.4, 7, 9.5, 12.5, 16, 20, 24, 28, 32, 36, 40, 44, 48, 52, 57, 63, 70, 78, 88, 100, 115, 135, 160];
    const xs = [...xsHalf.slice(1).map((v) => -v).reverse(), ...xsHalf];
    const D0 = -240;
    const D1 = TRAIL_LEN + 240;
    const STEP_D = 2.5;
    const rows = Math.round((D1 - D0) / STEP_D);
    const cols = xs.length;
    const gx = new Float32Array((rows + 1) * cols);
    const gd = new Float32Array((rows + 1) * cols);
    const gy = new Float32Array((rows + 1) * cols);
    const gr = new Float32Array((rows + 1) * cols);
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        let rel = xs[c];
        let d = D0 + r * STEP_D;
        // Jittered off the promenade for a hand-cut low-poly look (shared vertices stay shared).
        if (Math.abs(rel) > 9) {
          const w = (xs[Math.min(c + 1, cols - 1)] - xs[Math.max(c - 1, 0)]) / 2;
          rel += (hash2(r, c * 7 + 1) - 0.5) * w * 0.45;
          d += (hash2(r * 3 + 5, c) - 0.5) * STEP_D * 0.6;
        }
        gr[i] = rel;
        gx[i] = cx(d) + rel;
        gd[i] = d;
        gy[i] = groundY(gx[i], d);
      }
    }
    const triCount = rows * (cols - 1) * 2;
    const pos = new Float32Array(triCount * 9);
    const col = new Float32Array(triCount * 9);
    const face = new THREE.Color();
    const lip = new THREE.Color();
    const stone = new THREE.Color(STONE);
    const turquoise = new THREE.Color('#7fd8cf');
    let k = 0;
    const tri = (i0: number, i1: number, i2: number) => {
      const fx = (gx[i0] + gx[i1] + gx[i2]) / 3;
      const fd = (gd[i0] + gd[i1] + gd[i2]) / 3;
      const rel = (gr[i0] + gr[i1] + gr[i2]) / 3;
      const lift = (gy[i0] + gy[i1] + gy[i2]) / 3 - trailH(fd);
      const ax = Math.abs(rel);
      const { a, b, t } = eraBlend(eras, fd);
      const g = (n: number) => tmpA.copy(palettes[a].ground[n]).lerp(tmpB.copy(palettes[b].ground[n]), t);
      let j = 0.94 + hash2(Math.round(fx * 5), Math.round(fd * 5) + 999) * 0.12;
      if (ax < PROMENADE) {
        // Paved stone, tile by tile.
        face.copy(stone).lerp(g(0), 0.22);
        j = (Math.floor((rel + PROMENADE) / 2.5) + Math.floor(fd / 2.5)) % 2 ? 0.95 : 1.03;
      } else if (inCrater(fx, fd)) {
        face.copy(g(3)).lerp(lip.copy(g(4)), 0.6);
        if (hash2(Math.round(fx * 3), Math.round(fd * 3)) > 0.84) face.set(CORAL); // glowing magma cracks
      } else if (turquoisePlazas.some((p) => Math.hypot(fx - p.x, fd - p.d) < p.r * 0.7)) {
        face.copy(turquoise);
      } else {
        face.copy(g(1));
        if (lift > 1.5) face.lerp(lip.copy(g(2)), clamp((lift - 1.5) / 10, 0, 1));
        if (lift > 9) face.lerp(lip.copy(g(3)), clamp((lift - 9) / 14, 0, 0.7));
        // Sun-catching crests read lighter, Firewatch-style.
        if (hash2(Math.round(fx), Math.round(fd)) > 0.9 && lift > 3) face.lerp(lip.copy(g(0)), 0.25);
      }
      for (const i of [i0, i1, i2]) {
        pos[k] = gx[i];
        pos[k + 1] = gy[i];
        pos[k + 2] = -gd[i];
        col[k] = face.r * j;
        col[k + 1] = face.g * j;
        col[k + 2] = face.b * j;
        k += 3;
      }
    };
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const i00 = r * cols + c;
        const i01 = i00 + 1;
        const i10 = i00 + cols;
        const i11 = i10 + 1;
        // Counter-clockwise from above (+Y up, d runs along -Z).
        if ((r + c) % 2 === 0) {
          tri(i00, i01, i11);
          tri(i00, i11, i10);
        } else {
          tri(i00, i01, i10);
          tri(i01, i11, i10);
        }
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp });
    scene.add(shadowed(new THREE.Mesh(geo, mat)));

    // Gold curbs along both promenade edges.
    const curbGeo = (side: number) => {
      const n = Math.round((TRAIL_LEN + 40) / 1.25) + 1;
      const p = new Float32Array(n * 6);
      const idx: number[] = [];
      for (let i = 0; i < n; i++) {
        const d = -10 + (i / (n - 1)) * (TRAIL_LEN + 40);
        const x0 = cx(d) + side * 4.9;
        const x1 = cx(d) + side * 5.4;
        p.set([x0, groundY(x0, d) + 0.1, -d, x1, groundY(x1, d) + 0.1, -d], i * 6);
        if (i < n - 1) {
          const a = i * 2;
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
      const g2 = new THREE.BufferGeometry();
      g2.setAttribute('position', new THREE.BufferAttribute(p, 3));
      g2.setIndex(idx);
      return g2;
    };
    const curbMat = new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(curbGeo(-1), curbMat), new THREE.Mesh(curbGeo(1), curbMat));
  }

  // ---- sky dome, sun, clouds and distant ranges ----
  const skyUniforms = {
    uTop: { value: new THREE.Color() },
    uMid: { value: new THREE.Color() },
    uHorizon: { value: new THREE.Color() },
    uGlow: { value: new THREE.Color() },
    uSunDir: { value: new THREE.Vector3(0, 0.3, -1).normalize() },
  };
  const skyMat = new THREE.ShaderMaterial({
    uniforms: skyUniforms,
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vDir = normalize(wp.xyz - cameraPosition);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uTop; uniform vec3 uMid; uniform vec3 uHorizon; uniform vec3 uGlow; uniform vec3 uSunDir;
      varying vec3 vDir;
      void main() {
        vec3 dir = normalize(vDir);
        float h = dir.y;
        vec3 c = mix(uHorizon, uMid, smoothstep(-0.02, 0.3, h));
        c = mix(c, uTop, smoothstep(0.3, 0.95, h));
        float s = max(dot(dir, uSunDir), 0.0);
        c += uGlow * (pow(s, 5.0) * 0.34 + pow(s, 40.0) * 0.45);
        c = mix(c, uGlow, smoothstep(0.08, -0.02, h) * 0.2);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 32, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  scene.add(sky);

  const sunMat = new THREE.MeshBasicMaterial({ color: GOLD, fog: false });
  const sunHaloMat = new THREE.MeshBasicMaterial({ color: GOLD, fog: false, transparent: true, opacity: 0.24, depthWrite: false });
  const sunHalo2Mat = new THREE.MeshBasicMaterial({ color: GOLD, fog: false, transparent: true, opacity: 0.1, depthWrite: false });
  const sun = new THREE.Group();
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(40, 48), sunMat);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(66, 48), sunHaloMat);
  const halo2 = new THREE.Mesh(new THREE.CircleGeometry(110, 48), sunHalo2Mat);
  halo.position.z = -1;
  halo2.position.z = -2;
  sun.add(halo2, halo, sunDisc);
  sun.renderOrder = -1;
  scene.add(sun);

  const ridgeRing = (radius: number, n: number, hMin: number, hMax: number, seed: number) => {
    const r = rng(seed);
    const pts: number[] = [];
    let prevTop = hMin + r() * (hMax - hMin);
    for (let i = 0; i < n; i++) {
      const a0 = (i / n) * Math.PI * 2;
      const a1 = ((i + 1) / n) * Math.PI * 2;
      const am = (a0 + a1) / 2;
      const peak = hMin + r() * r() * (hMax - hMin) * 1.3;
      const next = hMin + r() * (hMax - hMin) * 0.5;
      const P = (a: number, y: number) => [Math.sin(a) * radius, y, -Math.cos(a) * radius];
      const b0 = P(a0, -60);
      const b1 = P(a1, -60);
      const t0 = P(a0, prevTop);
      const tm = P(am, peak);
      const t1 = P(a1, next);
      pts.push(...b0, ...t0, ...tm, ...b0, ...tm, ...b1, ...b1, ...tm, ...t1);
      prevTop = next;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pts), 3));
    return g;
  };
  const farMat = new THREE.MeshBasicMaterial({ color: SKY, fog: false, side: THREE.DoubleSide });
  const midMat = new THREE.MeshBasicMaterial({ color: SKY, fog: false, side: THREE.DoubleSide });
  const ranges = new THREE.Group();
  const farRange = new THREE.Mesh(ridgeRing(1150, 70, 60, 300, 7), farMat);
  const midRange = new THREE.Mesh(ridgeRing(820, 90, 25, 150, 11), midMat);
  farRange.renderOrder = -1;
  midRange.renderOrder = -1;
  ranges.add(farRange, midRange);
  scene.add(ranges);

  // Drifting low-poly clouds: 28 clusters of faceted puffs, wrapping around the player.
  const CLOUDS = 28;
  const PUFFS = 5;
  const cloudMat = new THREE.MeshLambertMaterial({ color: '#fff7ec', emissive: '#ffe6cc', emissiveIntensity: 0.35, fog: false, flatShading: true });
  const cloudMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), cloudMat, CLOUDS * PUFFS);
  cloudMesh.frustumCulled = false;
  const cloudRng = rng(77);
  const clouds = Array.from({ length: CLOUDS }, () => ({
    x: (cloudRng() - 0.5) * 640,
    d: (cloudRng() - 0.5) * 820,
    y: 82 + cloudRng() * 60,
    v: 1.2 + cloudRng() * 2.4,
    s: 7 + cloudRng() * 9,
    puffs: Array.from({ length: PUFFS }, (_, k) => ({
      ox: (k - (PUFFS - 1) / 2) * (1.1 + cloudRng() * 0.5),
      oy: (cloudRng() - 0.3) * 0.7,
      oz: (cloudRng() - 0.5) * 1.2,
      r: k === 2 ? 1.5 : 0.8 + cloudRng() * 0.6,
      spin: cloudRng() * Math.PI,
    })),
  }));
  scene.add(cloudMesh);
  const cloudDummy = new THREE.Object3D();

  scene.fog = new THREE.FogExp2(INDIGO, 0.0036);
  const hemi = new THREE.HemisphereLight(IVORY, SHADE, 1.0);
  const key = new THREE.DirectionalLight(SUNLIGHT, 2.3);
  const rim = new THREE.DirectionalLight(SKY, 0.5);
  if (!lite) {
    key.castShadow = true;
    key.shadow.mapSize.set(2048, 2048);
    const sc = key.shadow.camera;
    sc.left = -55;
    sc.right = 55;
    sc.top = 55;
    sc.bottom = -55;
    sc.near = 1;
    sc.far = 420;
    sc.updateProjectionMatrix();
    key.shadow.bias = -0.0006;
    key.shadow.normalBias = 0.05;
    key.shadow.radius = 2.5;
  }
  scene.add(hemi, key, rim, key.target, rim.target);
  const SHADOW_TEXEL = 110 / 2048;

  // ---- particles: points around the player, mood per era ----
  const PCOUNT = lite ? 320 : 600;
  const pPos = new Float32Array(PCOUNT * 3);
  const pVel = new Float32Array(PCOUNT * 3);
  const pr = rng(42);
  for (let i = 0; i < PCOUNT; i++) pPos.set([(pr() - 0.5) * 140, pr() * 46 - 6, (pr() - 0.5) * 180], i * 3);
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  const dotTex = makeDotTexture();
  textures.push(dotTex);
  const pMat = new THREE.PointsMaterial({ size: 0.6, map: dotTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, color: GOLD });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  scene.add(points);
  let pMode: ParticleMode | null = null;
  const setParticleMode = (m: ParticleMode) => {
    if (m === pMode) return;
    pMode = m;
    const s = PARTICLE_STYLE[m];
    pMat.color.set(s.color);
    pMat.size = s.size;
    pMat.opacity = s.opacity;
    for (let i = 0; i < PCOUNT; i++) {
      const v = i * 3;
      if (m === 'embers') pVel.set([(pr() - 0.5) * 0.8, 1.2 + pr() * 2.2, (pr() - 0.5) * 0.8], v);
      else if (m === 'bubbles') pVel.set([(pr() - 0.5) * 0.3, 0.5 + pr() * 0.9, (pr() - 0.5) * 0.3], v);
      else if (m === 'motes') pVel.set([(pr() - 0.5) * 0.6, (pr() - 0.5) * 0.4, (pr() - 0.5) * 0.6], v);
      else {
        pVel.set([0, 0, 0], v);
        pPos[v + 1] = 26 + pr() * 60;
      }
    }
  };

  // ---- labels: dark-glass badges, fading in within ~130 units ----
  interface Label {
    sprite: THREE.Sprite;
    tex: THREE.CanvasTexture | null;
    text: string;
    d: number;
    /** An exhibit nameplate: smaller, accent dot, shown only near the gecko. */
    plate: { x: number; dot: string } | null;
  }
  const labels = new Map<string, Label>();
  const drawLabel = (l: Label) => {
    const c = document.createElement('canvas');
    const ctx = c.getContext('2d');
    if (!ctx) return;
    const fs = l.plate ? 44 : 50;
    const font = `600 ${fs}px Outfit, system-ui, sans-serif`;
    ctx.font = font;
    const ls = fs * 0.06;
    const tw = ctx.measureText(l.text).width + ls * l.text.length;
    const padX = fs * 0.9;
    const w = Math.ceil(tw + padX * 2 + fs * 0.7);
    const h = Math.ceil(fs * 2);
    c.width = w;
    c.height = h;
    ctx.font = font;
    (ctx as CanvasRenderingContext2D & { letterSpacing?: string }).letterSpacing = `${ls}px`;
    const r = h / 2;
    ctx.beginPath();
    ctx.roundRect(2, 2, w - 4, h - 4, r - 2);
    ctx.fillStyle = 'rgba(21, 18, 42, 0.78)';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(244, 241, 234, 0.28)';
    ctx.stroke();
    ctx.fillStyle = l.plate?.dot ?? GOLD;
    ctx.beginPath();
    ctx.arc(padX * 0.85, h / 2, fs * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = IVORY;
    ctx.textBaseline = 'middle';
    ctx.fillText(l.text, padX * 0.85 + fs * 0.5, h / 2 + fs * 0.04);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    l.tex?.dispose();
    l.tex = tex;
    l.sprite.material.map = tex;
    l.sprite.material.needsUpdate = true;
    l.sprite.userData.aspect = w / h;
  };
  const addLabel = (keyName: string, text: string, pos: THREE.Vector3, d: number, plate: Label['plate'] = null) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    sprite.position.copy(pos);
    sprite.renderOrder = 10;
    sprite.visible = false;
    const l: Label = { sprite, tex: null, text, d, plate };
    drawLabel(l);
    labels.set(keyName, l);
    scene.add(sprite);
  };
  let fontsAlive = true;
  void document.fonts?.load('600 50px Outfit').then(() => {
    if (fontsAlive) labels.forEach(drawLabel);
  });

  const haloSprite = (color: string, size: number, opacity = 0.6) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size);
    scene.add(s);
    return s;
  };

  // ---- instanced props: one InstancedMesh per (shape, material), every instance its own colour ----
  interface Batch {
    geo: THREE.BufferGeometry;
    mat: THREE.Material;
    m: THREE.Matrix4[];
    c: THREE.Color[];
    cast: boolean;
  }
  const batches: Batch[] = [];
  const batch = (geo: THREE.BufferGeometry, mat: THREE.Material, cast = true): Batch => {
    const b = { geo, mat, m: [], c: [], cast };
    batches.push(b);
    return b;
  };
  const dummy = new THREE.Object3D();
  dummy.rotation.order = 'YXZ';
  /** Place one instance: base position, rotation (x tilt, y spin, z tilt), scale, colour. */
  const put = (b: Batch, p: { x: number; y: number; z: number }, color: string | THREE.Color, s: [number, number, number], rot: [number, number, number] = [0, 0, 0]) => {
    dummy.position.set(p.x, p.y, p.z);
    dummy.rotation.set(rot[0], rot[1], rot[2]);
    dummy.scale.set(s[0], s[1], s[2]);
    dummy.updateMatrix();
    b.m.push(dummy.matrix.clone());
    b.c.push(color instanceof THREE.Color ? color.clone() : new THREE.Color(color));
  };
  const base = (g: THREE.BufferGeometry) => g.translate(0, 0.5, 0);
  const gCyl6 = base(new THREE.CylinderGeometry(1, 1, 1, 6));
  const gCyl10 = base(new THREE.CylinderGeometry(1, 1, 1, 10));
  const gCyl24 = base(new THREE.CylinderGeometry(1, 1, 1, 28));
  const gTaper = base(new THREE.CylinderGeometry(0.62, 1, 1, 7));
  const gBox = base(new THREE.BoxGeometry(1, 1, 1));
  const gCone = base(new THREE.ConeGeometry(1, 1, 7));
  const gCrystal = base(new THREE.ConeGeometry(1, 1, 6));
  const gRock = new THREE.IcosahedronGeometry(1, 0);
  const gBlob = new THREE.IcosahedronGeometry(1, 1);
  const gLeaf = new THREE.ConeGeometry(0.5, 1, 4).rotateX(Math.PI / 2).translate(0, 0, 0.5);
  const white = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: ramp });
  const lit = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const glowAdd = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
  const B = {
    cyl6: batch(gCyl6, white),
    cyl10: batch(gCyl10, white),
    terrace: batch(gCyl24, white),
    taper: batch(gTaper, white),
    box: batch(gBox, white),
    cone: batch(gCone, white),
    crystal: batch(gCrystal, white),
    rock: batch(gRock, white),
    blob: batch(gBlob, white),
    leaf: batch(gLeaf, white),
    lamp: batch(gBlob, lit, false),
    fissure: batch(gBox, glowAdd, false),
  };
  const P = (x: number, y: number, d: number) => ({ x, y, z: -d });

  /** A lantern post: bronze pole, glowing amber orb. */
  const lantern = (x: number, d: number) => {
    const y = groundY(x, d);
    put(B.cyl6, P(x, y, d), '#5a3a2a', [0.14, 3.2, 0.14]);
    put(B.box, P(x, y + 3.1, d), '#3a2a2a', [0.5, 0.18, 0.5]);
    put(B.lamp, P(x, y + 3.55, d), '#ffc062', [0.34, 0.42, 0.34]);
    solid(x, d, 0.3, y + 3.5, false);
  };
  /** A column with base and capital, `h` tall. */
  const column = (x: number, d: number, h: number, shaft: string, cap: string, r = 0.55) => {
    const y = groundY(x, d) - 0.2;
    put(B.box, P(x, y, d), cap, [r * 2.7, 0.6, r * 2.7], [0, trailHeading(d), 0]);
    put(B.cyl10, P(x, y + 0.6, d), shaft, [r, h - 1.1, r]);
    put(B.box, P(x, y + h - 0.5, d), cap, [r * 2.7, 0.5, r * 2.7], [0, trailHeading(d), 0]);
    solid(x, d, r * 1.35, y + h, h < 3);
    return y + h;
  };
  /** A beam from (x0, d0) to (x1, d1) at height y. */
  const beam = (x0: number, d0: number, x1: number, d1: number, y: number, color: string, w = 1.1, t = 0.7) => {
    const len = Math.hypot(x1 - x0, d1 - d0);
    const yaw = Math.atan2(x1 - x0, d1 - d0); // rotates +Z(−d) onto the beam
    put(B.box, P((x0 + x1) / 2, y, (d0 + d1) / 2), color, [w, t, len], [0, Math.PI - yaw, 0]);
  };
  /** A boulder you can jump onto. */
  const boulder = (x: number, d: number, s: number, color: string | THREE.Color, r: () => number) => {
    const y = groundY(x, d);
    put(B.rock, P(x, y + s * 0.35, d), color, [s * (1 + r() * 0.4), s * (0.7 + r() * 0.3), s * (1 + r() * 0.4)], [r(), r() * 6, r()]);
    solid(x, d, s * 0.95, y + s * 0.9, true);
  };

  // ---- monuments, era by era ----
  const toAnimate = (fn: (t: number, dt: number) => void) => animators.push(fn);
  for (const lm of landmarks) {
    const g = new THREE.Group();
    const r = rng(Math.round(lm.d * 97) + lm.kind.length * 13);
    const [s0, s1] = lm.span ?? [lm.d - 30, lm.d + 30];
    let signY = 14;
    let signRel = 0;

    if (lm.kind === 'genesis') {
      // The Genesis gate: terracotta piers, a gold arch over the promenade.
      const heading = trailHeading(lm.d);
      const archBase = trailH(lm.d);
      const arch = shadowed(new THREE.Mesh(new THREE.TorusGeometry(15.5, 1, 8, 44, Math.PI), toon(GOLD, 0.3)));
      arch.position.set(cx(lm.d), archBase, -lm.d);
      arch.rotation.y = heading;
      const archGlow = new THREE.Mesh(new THREE.TorusGeometry(15.5, 2, 6, 44, Math.PI), glowMat(GOLD, 0.14));
      archGlow.position.copy(arch.position);
      archGlow.rotation.y = heading;
      g.add(arch, archGlow);
      for (const side of [-1, 1]) {
        const q = perp(side * 15.5, lm.d);
        const y = groundY(q.x, q.d);
        put(B.box, P(q.x, y - 0.5, q.d), TERRACOTTA, [3.4, 3.4, 3.4], [0, heading, 0]);
        put(B.box, P(q.x, y + 2.9, q.d), GOLD, [3.8, 0.5, 3.8], [0, heading, 0]);
        solid(q.x, q.d, 2.2, y + 3.4, true);
      }
      // A carved terracotta colonnade lining the first stretch, lintels linking each pair.
      for (const side of [-1, 1]) {
        let prev: { x: number; d: number; top: number } | null = null;
        for (let d = 9; d <= 46; d += 5.2) {
          if (Math.abs(d - lm.d) < 3) {
            prev = null;
            continue;
          }
          const q = perp(side * 9.6, d);
          const top = column(q.x, q.d, 6.2, TERRACOTTA, '#e9b25a', 0.6);
          if (prev) beam(prev.x, prev.d, q.x, q.d, Math.min(prev.top, top) - 0.1, '#d98a4a', 1.2, 0.7);
          prev = { x: q.x, d: q.d, top };
        }
      }
      for (let d = -4; d <= 46; d += 8) {
        for (const side of [-1, 1]) {
          const q = perp(side * 6.3, d + (side > 0 ? 4 : 0));
          lantern(q.x, q.d);
        }
      }
      // Basalt crystal clusters with glowing amber tips.
      for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1;
        const d = s0 + 10 + r() * (s1 - s0);
        const x = cx(d) + side * (16 + r() * 28);
        if (!isClear(x, d, 3)) continue;
        const y = groundY(x, d);
        const n = 3 + Math.floor(r() * 3);
        for (let k = 0; k < n; k++) {
          const h = 2.5 + r() * 6;
          const rr = 0.5 + r() * 0.6;
          const ox = (r() - 0.5) * 3;
          const od = (r() - 0.5) * 3;
          const glow = r() > 0.55;
          put(B.crystal, P(x + ox, y - 0.4, d + od), glow ? '#ffb52a' : '#3a2440', [rr, h, rr], [(r() - 0.5) * 0.6, r() * 6, (r() - 0.5) * 0.6]);
        }
        solid(x, d, 2, y + 6, false);
      }
      signY = 7.5;
    } else if (lm.kind === 'summer') {
      // Giant translucent jellyfish bobbing overhead.
      const jellyColors = [CORAL, SKY, IVORY, TEAL];
      for (let i = 0; i < 14; i++) {
        const jelly = new THREE.Group();
        const radius = 2.6 + r() * 2.2;
        const color = jellyColors[i % jellyColors.length];
        const bellMat = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.3, transparent: true, opacity: 0.74, side: THREE.DoubleSide, depthWrite: false });
        const bell = new THREE.Mesh(new THREE.SphereGeometry(radius, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), bellMat);
        jelly.add(bell);
        const tentMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false });
        const tentacles: THREE.Mesh[] = [];
        for (let k = 0; k < 7; k++) {
          const len = 3.5 + r() * 5;
          const t = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.02, len, 4), tentMat);
          t.geometry.translate(0, -len / 2, 0);
          const a = (k / 7) * Math.PI * 2;
          t.position.set(Math.cos(a) * radius * 0.6, 0, Math.sin(a) * radius * 0.6);
          tentacles.push(t);
          jelly.add(t);
        }
        const d = s0 + ((i + r() * 0.8) / 14) * (s1 - s0);
        const x = cx(d) + (r() - 0.5) * 70;
        const y0 = trailH(d) + 11 + r() * 9;
        jelly.position.set(x, y0, -d);
        const ph = r() * Math.PI * 2;
        toAnimate((t) => {
          jelly.position.y = y0 + Math.sin(t * 0.9 + ph) * 1.4;
          bell.scale.set(1 + Math.sin(t * 1.8 + ph) * 0.07, 1 - Math.sin(t * 1.8 + ph) * 0.09, 1 + Math.sin(t * 1.8 + ph) * 0.07);
          tentacles.forEach((tn, k) => (tn.rotation.x = Math.sin(t * 1.4 + ph + k) * 0.25));
        });
        g.add(jelly);
      }
      // Cel-shaded palms and coral trees.
      for (let i = 0; i < 34; i++) {
        const side = i % 2 ? 1 : -1;
        const d = s0 + r() * (s1 - s0);
        const x = cx(d) + side * (8.5 + r() * 38);
        if (!isClear(x, d, 2)) continue;
        const y = groundY(x, d);
        if (r() < 0.6) {
          const h = 6 + r() * 4;
          const lean = (r() - 0.5) * 0.35;
          const spin = r() * 6;
          put(B.taper, P(x, y - 0.2, d), '#a8784a', [0.32, h, 0.32], [lean, spin, 0]);
          // The crown sits where the leaning trunk ends.
          const top = new THREE.Vector3(0, h, 0).applyEuler(new THREE.Euler(lean, spin, 0, 'YXZ'));
          for (let k = 0; k < 7; k++) {
            put(B.leaf, P(x + top.x, y - 0.2 + top.y, d - top.z), k % 2 ? '#3fae6a' : '#5cc878', [1.5, 0.22, 3.6 + r()], [0.45 + r() * 0.3, (k / 7) * Math.PI * 2 + r() * 0.3, 0]);
          }
          put(B.blob, P(x + top.x, y - 0.2 + top.y, d - top.z), '#8a5a32', [0.55, 0.45, 0.55]);
          solid(x, d, 0.55, y + h, false);
        } else {
          const h = 2.5 + r() * 2;
          put(B.taper, P(x, y - 0.2, d), '#f2cf92', [0.4, h, 0.4]);
          const n = 3 + Math.floor(r() * 3);
          const colors = [CORAL, '#ff9eb5', '#7fd8cf', '#ffb27a'];
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2 + r();
            const rr = 1.1 + r() * 0.9;
            put(B.blob, P(x + Math.cos(a) * 1.2, y + h + r() * 1.4, d + Math.sin(a) * 1.2), colors[(i + k) % 4], [rr, rr * 0.85, rr]);
          }
          solid(x, d, 0.7, y + h + 2, false);
        }
      }
      // Turquoise stone plazas with low rims you can step onto.
      for (const p of turquoisePlazas) {
        const y = trailH(p.d);
        put(B.terrace, P(p.x, y - 2, p.d), '#9fe5dc', [p.r, 2.35, p.r]);
        put(B.terrace, P(p.x, y - 2, p.d), '#e9f7f2', [p.r + 0.5, 2.15, p.r + 0.5]);
        solid(p.x, p.d, p.r, y + 0.35, true);
        lantern(p.x + p.r * 0.7, p.d + p.r * 0.7);
        lantern(p.x - p.r * 0.7, p.d - p.r * 0.7);
      }
    } else if (lm.kind === 'crater') {
      const c = craters.find((cr) => cr.d === lm.d);
      if (c) {
        const floor = groundY(c.x, c.d);
        const rimY = trailH(c.d) + 1.3;
        const rimMesh = shadowed(new THREE.Mesh(new THREE.TorusGeometry(c.r, 1.2, 6, 40), toon('#4a1a3a')));
        rimMesh.rotation.x = Math.PI / 2;
        rimMesh.position.set(c.x, rimY, -c.d);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(c.r - 2, 0.32, 4, 48), glowMat(CORAL, 0.9));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(c.x, rimY - 0.9, -c.d);
        g.add(rimMesh, ring);
        // Glowing magma fissures radiating across the bowl.
        for (let k = 0; k < 9; k++) {
          const a = (k / 9) * Math.PI * 2 + r() * 0.4;
          for (let s = 0; s < 3; s++) {
            const q = 0.2 + s * 0.22 + r() * 0.05;
            const fx = c.x + Math.cos(a) * c.r * q;
            const fd = c.d + Math.sin(a) * c.r * q;
            put(B.fissure, P(fx, groundY(fx, fd) - 0.05, fd), CORAL, [0.35, 0.22, c.r * 0.24], [0, Math.PI / 2 + a + (r() - 0.5) * 0.3, 0]);
          }
        }
        // The smoking obsidian meteor, tilted and smouldering.
        const s = c.scale;
        const meteor = shadowed(new THREE.Mesh(new THREE.OctahedronGeometry(3.2 * s, 0), toon('#1c0818', 0.05)));
        meteor.scale.set(1, 2.4, 1);
        meteor.position.set(c.x, floor + 5.5 * s, -c.d);
        meteor.rotation.set(0.25, 0.4, 0.55 * -c.side);
        const core = haloSprite(CORAL, 22 * s, 0.7);
        core.position.copy(meteor.position);
        const crackMat = glowMat(CORAL, 0.95);
        for (let k = 0; k < 3; k++) {
          const crack = new THREE.Mesh(new THREE.BoxGeometry(0.25, 6 * s, 0.25), crackMat);
          crack.position.set((k - 1) * 0.9 * s, 0, 2.3 * s * 0.6);
          crack.rotation.z = (k - 1) * 0.35;
          meteor.add(crack);
        }
        g.add(meteor);
        solid(c.x, c.d, 3.4 * s, floor + 12 * s, false);
        const smokeMat = new THREE.MeshLambertMaterial({ color: '#8a3a5a', transparent: true, opacity: 0.5, depthWrite: false, flatShading: true });
        for (let k = 0; k < 8; k++) {
          const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4 + r() * 2, 0), smokeMat);
          const ph = k / 8;
          const ox = (r() - 0.5) * 4;
          toAnimate((t) => {
            const p = (t * 0.06 + ph) % 1;
            puff.position.set(c.x + ox + p * 6, floor + 6 + p * 34, -c.d - p * 3);
            puff.scale.setScalar(0.6 + p * 1.8);
          });
          g.add(puff);
        }
        // Tilted, broken pillars around the rim; a few have fallen.
        for (let k = 0; k < 16; k++) {
          const a = r() * Math.PI * 2;
          const q = 1.15 + r() * 0.55;
          const x = c.x + Math.cos(a) * c.r * q;
          const d = c.d + Math.sin(a) * c.r * q;
          if (Math.abs(x - cx(d)) < 7.5) continue;
          const y = groundY(x, d);
          const fallen = r() < 0.3;
          const h = fallen ? 4 + r() * 3 : 3 + r() * 6;
          put(B.cyl6, P(x, y - (fallen ? -0.5 : 0.4), d), k % 3 ? '#3a1832' : '#5a2a48', [0.7, h, 0.7], fallen ? [Math.PI / 2, a, 0] : [(r() - 0.5) * 0.5, r() * 3, (r() - 0.5) * 0.5]);
          if (!fallen) solid(x, d, 0.9, y + h - 0.4, h < 3.2);
        }
        signRel = (c.x - cx(c.d)) * 0.55;
        signY = 13;
      }
    } else if (lm.kind === 'revival') {
      // The grand golden boulevard: colonnades both sides, lintels linking them, three triumphal gates.
      for (const side of [-1, 1]) {
        let prev: { x: number; d: number; top: number } | null = null;
        for (let d = s0; d <= s1; d += 6.5) {
          const q = perp(side * 7.4, d);
          const top = column(q.x, q.d, 7.5, GOLD, '#fff0c0', 0.55);
          if (prev) beam(prev.x, prev.d, q.x, q.d, Math.min(prev.top, top) - 0.1, '#f7d27a', 1.1, 0.6);
          prev = { x: q.x, d: q.d, top };
        }
      }
      for (let i = 0; i < 3; i++) {
        const d = s0 + ((i + 0.5) / 3) * (s1 - s0);
        const heading = trailHeading(d);
        let topY = -Infinity;
        for (const side of [-1, 1]) {
          const q = perp(side * 15.6, d);
          topY = Math.max(topY, column(q.x, q.d, 14.5, GOLD, '#fff0c0', 1.1));
        }
        put(B.box, P(cx(d), topY - 0.2, d), GOLD, [34, 1.8, 2.8], [0, heading, 0]);
        const glow = new THREE.Mesh(new THREE.BoxGeometry(30, 0.4, 0.4), glowMat(IVORY, 0.85));
        glow.position.set(cx(d), topY - 1.2, -d);
        glow.rotation.y = heading;
        g.add(glow);
      }
      // Flowering trees across the meadows.
      for (let i = 0; i < 30; i++) {
        const side = i % 2 ? 1 : -1;
        const d = s0 + r() * (s1 - s0);
        const x = cx(d) + side * (11 + r() * 36);
        if (!isClear(x, d, 2.5)) continue;
        const y = groundY(x, d);
        const h = 3 + r() * 2.5;
        put(B.taper, P(x, y - 0.2, d), '#7a5a3a', [0.36, h, 0.36], [(r() - 0.5) * 0.2, r() * 6, 0]);
        const bloom = ['#f7a8c4', '#fff0f4', '#ffc6a8', '#f6d7ff'][i % 4];
        for (let k = 0; k < 3; k++) {
          const rr = 1.5 + r() * 1.1;
          put(B.blob, P(x + (r() - 0.5) * 2.2, y + h + r() * 1.2, d + (r() - 0.5) * 2.2), bloom, [rr, rr * 0.82, rr]);
        }
        solid(x, d, 0.6, y + h + 2, false);
      }
      signY = 22;
    } else if (lm.kind === 'summit' && plaza) {
      // The terraced golden observatory: four broad steps up a mound, the spire, rotating crown rings.
      const y0 = groundY(plaza.x, plaza.d);
      const radii = [16, 12.5, 9, 6];
      radii.forEach((R, k) => {
        const top = y0 + 0.5 * (k + 1);
        put(B.terrace, P(plaza.x, top - 3.5, plaza.d), k % 2 ? GOLD : '#f2dcaa', [R, 3.5, R]);
        solid(plaza.x, plaza.d, R, top, true);
      });
      const deck = y0 + 2;
      for (let k = 0; k < 10; k++) {
        const a = (k / 10) * Math.PI * 2;
        lantern(plaza.x + Math.cos(a) * 11.5, plaza.d + Math.sin(a) * 11.5);
      }
      const spire = shadowed(new THREE.Mesh(new THREE.ConeGeometry(3.4, 34, 8), toon(GOLD, 0.35)));
      spire.position.set(plaza.x, deck + 17, -plaza.d);
      g.add(spire);
      solid(plaza.x, plaza.d, 3.6, deck + 34, false);
      const ringsG = new THREE.Group();
      ringsG.position.set(plaza.x, deck + 33, -plaza.d);
      const rings = [4.5, 6.8, 9.2].map((R, k) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(R, 0.3, 4, 48), glowMat(k === 1 ? IVORY : GOLD, 0.9));
        ringsG.add(m);
        return m;
      });
      const crown = haloSprite(GOLD, 26, 0.55);
      crown.position.copy(ringsG.position);
      toAnimate((t) => {
        rings[0].rotation.set(t * 0.6, t * 0.4, 0);
        rings[1].rotation.set(Math.PI / 2 + Math.sin(t * 0.3) * 0.4, 0, t * 0.5);
        rings[2].rotation.set(t * -0.25, Math.PI / 3, t * 0.2);
      });
      g.add(ringsG);
      signRel = SPIRE_REL + 8;
      signY = 13;
    } else if (lm.kind === 'today') {
      // A sunlit glass plaza: pale tiles, translucent RWA vault towers and a gold gateway.
      const tiles = { d0: TRAIL_LEN - 44, d1: TRAIL_LEN + 32 };
      const center = { x: cx(TRAIL_LEN - 4), d: TRAIL_LEN - 4 };
      for (let d = tiles.d0; d <= tiles.d1; d += 6) {
        for (let rel = -39; rel <= 39; rel += 6) {
          const x = cx(d) + rel;
          if (Math.hypot(x - center.x, d - center.d) > 44 * 0.74 || Math.abs(rel) < PROMENADE) continue;
          put(B.box, P(x, groundY(x, d) - 0.36, d), (Math.round(rel / 6) + Math.round(d / 6)) % 2 ? '#dfe8f2' : '#b9c9de', [5.8, 0.42, 5.8], [0, trailHeading(d), 0]);
        }
      }
      const winTex = makeWindowTexture();
      textures.push(winTex);
      for (let i = 0; i < 12; i++) {
        const side = i % 2 ? 1 : -1;
        const h = 18 + r() * 30;
        const w = 4.5 + r() * 4.5;
        const d = s0 + 16 + r() * (s1 - s0 - 16);
        const x = cx(d) + side * (17 + r() * 26);
        if (!isClear(x, d, w)) continue;
        const tower = shadowed(
          new THREE.Mesh(
            new THREE.BoxGeometry(w, h, w),
            new THREE.MeshToonMaterial({
              color: i % 3 === 0 ? TEAL : i % 3 === 1 ? '#7fb3ea' : SKY,
              gradientMap: ramp,
              transparent: true,
              opacity: 0.78,
              emissive: IVORY,
              emissiveMap: winTex,
              emissiveIntensity: 0.85,
            }),
          ),
        );
        tower.position.copy(at(x - cx(d), d, h / 2 - 0.4));
        tower.rotation.y = r() * 0.6;
        g.add(tower);
        solid(x, d, w * 0.66, groundY(x, d) + h, false);
        const cap = new THREE.Mesh(new THREE.BoxGeometry(w * 0.7, 0.5, w * 0.7), glowMat(i % 2 ? TEAL : IVORY, 0.8));
        cap.position.set(tower.position.x, tower.position.y + h / 2 + 0.3, tower.position.z);
        g.add(cap);
      }
      signRel = 21;
      signY = 13;
    }

    // A milestone plinth beside the promenade, standable.
    if (lm.d > 0 && lm.d < TRAIL_LEN) {
      const q = perp(6.7, lm.d);
      const y = groundY(q.x, q.d);
      put(B.box, P(q.x, y - 0.3, q.d), STONE, [1.5, 1.3, 1.5], [0, trailHeading(lm.d), 0]);
      put(B.box, P(q.x, y + 1, q.d), GOLD, [1.7, 0.22, 1.7], [0, trailHeading(lm.d), 0]);
      solid(q.x, q.d, 1, y + 1.22, true);
    }

    scene.add(g);
    addLabel(lm.key, lm.label, at(signRel, lm.d, signY), lm.d);
  }

  // One beveled frame, with a narrow luminous line following the opening.
  const gateway = new THREE.Group();
  gateway.position.set(cx(GATEWAY_D), trailH(GATEWAY_D), -GATEWAY_D);
  gateway.rotation.y = trailHeading(GATEWAY_D);
  scene.add(gateway);
  const spring = 3.2;
  const archProfile = (inner: number, outer: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(outer, -2);
    shape.lineTo(outer, spring);
    shape.absarc(0, spring, outer, 0, Math.PI, false);
    shape.lineTo(-outer, -2);
    shape.lineTo(-inner, -2);
    shape.lineTo(-inner, spring);
    shape.absarc(0, spring, inner, Math.PI, 0, true);
    shape.lineTo(inner, -2);
    shape.closePath();
    return shape;
  };
  const gatewayHalfWidth = 5.6;
  const arch = shadowed(new THREE.Mesh(
    new THREE.ExtrudeGeometry(archProfile(gatewayHalfWidth, 6.65), {
      depth: 1.35, curveSegments: 32, bevelThickness: 0.15, bevelSize: 0.15, bevelSegments: 2,
    }),
    toon('#d59a45', 0.18),
  ));
  arch.position.z = -0.675;
  gateway.add(arch);
  const inlay = new THREE.Mesh(
    new THREE.ShapeGeometry(archProfile(5.9, 6.04), 32),
    new THREE.MeshBasicMaterial({ color: '#fff1c7', side: THREE.DoubleSide }),
  );
  inlay.position.z = 0.84;
  gateway.add(inlay);
  const archHeading = gateway.rotation.y;
  const archCos = Math.cos(archHeading);
  const archSin = Math.sin(archHeading);
  const gatewayDepth = (x: number, d: number) => (x - gateway.position.x) * archSin - (d - GATEWAY_D) * archCos;
  const gatewayExitDepth = arch.position.z - 0.15;
  for (const side of [-1, 1]) {
    const leg = side * 6.15;
    const x = gateway.position.x + archCos * leg;
    const d = GATEWAY_D + archSin * leg;
    solid(x, d, 0.72, gateway.position.y + spring, false);
  }
  addLabel(GATEWAY_LABEL, 'TODAY · END OF THE TRAIL', at(0, GATEWAY_D, 10.8), GATEWAY_D);

  const moteRand = rng(3940);
  const motes = Array.from({ length: 28 }, () => ({
    x: (moteRand() < 0.5 ? -1 : 1) * (4.35 + moteRand() * 2.7),
    z: (moteRand() - 0.5) * 5,
    phase: moteRand(),
    speed: 0.06 + moteRand() * 0.07,
  }));
  const motePositions = new Float32Array(motes.length * 3);
  const moteGeometry = new THREE.BufferGeometry();
  const motePositionAttr = new THREE.BufferAttribute(motePositions, 3).setUsage(THREE.DynamicDrawUsage);
  moteGeometry.setAttribute('position', motePositionAttr);
  const moteMaterial = new THREE.PointsMaterial({
    color: '#ffc97c', size: 0.28, map: dotTex, transparent: true, opacity: 0.8, depthWrite: false,
  });
  const gatewayMotes = new THREE.Points(moteGeometry, moteMaterial);
  gatewayMotes.frustumCulled = false;
  gateway.add(gatewayMotes);
  toAnimate((t) => {
    gatewayMotes.visible = camera.position.distanceToSquared(gateway.position) < 85 ** 2;
    if (!gatewayMotes.visible) return;
    motes.forEach((mote, i) => {
      const rise = (t * mote.speed + mote.phase) % 1;
      const offset = i * 3;
      motePositions[offset] = mote.x + Math.sin(t + i) * 0.48;
      motePositions[offset + 1] = rise * 9.4;
      motePositions[offset + 2] = mote.z;
    });
    motePositionAttr.needsUpdate = true;
  });

  // ---- the Solana Living Museum: 24 bespoke sculptures on stone plazas beside the promenade ----
  // Each exhibit id gets its own landmark (buildExhibitSculpture). Static stone and gold go into the
  // shared instanced batches; moving pieces are meshes on shared geometries and cached materials, and
  // a sculpture's animation only runs while the camera is within SCULPT_ANIM_R of it.
  const ex = {
    box: new THREE.BoxGeometry(1, 1, 1),
    boxB: gBox,
    cylC: new THREE.CylinderGeometry(1, 1, 1, 18),
    cylB: new THREE.CylinderGeometry(1, 1, 1, 18).translate(0, 0.5, 0),
    coin: new THREE.CylinderGeometry(1, 1, 1, 20).rotateX(Math.PI / 2),
    coinHalf: new THREE.CylinderGeometry(1, 1, 1, 12, 1, false, 0, Math.PI).rotateX(Math.PI / 2),
    ball: new THREE.IcosahedronGeometry(1, 1),
    sphere: new THREE.SphereGeometry(1, 24, 16),
    gem: new THREE.OctahedronGeometry(1, 0),
    torus: new THREE.TorusGeometry(1, 0.12, 8, 40),
    torusFat: new THREE.TorusGeometry(1, 0.28, 10, 36),
    arch: new THREE.TorusGeometry(1, 0.3, 8, 20, Math.PI),
    ringFlat: new THREE.RingGeometry(0.93, 1, 48).rotateX(-Math.PI / 2),
    planetRing: new THREE.RingGeometry(1.35, 2.1, 48).rotateX(-Math.PI / 2),
    disc: new THREE.CircleGeometry(1, 32),
    plane: new THREE.PlaneGeometry(1, 1),
    /** Open light shaft widening upward from its base. */
    beamUp: new THREE.CylinderGeometry(1, 0.45, 1, 12, 1, true).translate(0, 0.5, 0),
    /** Open cone, apex at the origin, widening along +z. */
    beamCone: new THREE.ConeGeometry(1, 1, 14, 1, true).translate(0, -0.5, 0).rotateX(-Math.PI / 2),
    /** Open spotlight cone, apex at the origin, widening downward. */
    spot: new THREE.ConeGeometry(1, 1, 12, 1, true).translate(0, -0.5, 0),
    horn: new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0),
    dome: new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2),
    cuff: new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0),
    prism: new THREE.CylinderGeometry(1, 1, 1, 3),
    capsule: new THREE.CapsuleGeometry(0.5, 1, 4, 10),
    /** A drip hanging from its top (y 0 … −2). */
    drip: new THREE.CapsuleGeometry(0.5, 1, 3, 8).translate(0, -1, 0),
    /** A ray starting at the origin along +x. */
    ray: new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0, 0),
    /** A shallow parabolic dish, concave up, rim at y ≈ 0.27. */
    dish: new THREE.SphereGeometry(1, 20, 6, 0, Math.PI * 2, 0, 0.75).rotateX(Math.PI).translate(0, 1, 0),
    band: new THREE.CylinderGeometry(1, 1, 1, 16, 1, true),
    gear: gearGeometry(12),
    gearSmall: gearGeometry(9),
  };
  const glowCache = new Map<string, THREE.MeshBasicMaterial>();
  const glowShared = (color: string, opacity: number) => {
    const k = `${color}|${opacity}`;
    let m = glowCache.get(k);
    if (!m) {
      m = glowMat(color, opacity);
      m.side = THREE.DoubleSide;
      glowCache.set(k, m);
    }
    return m;
  };
  /** An unshared toon material, for pieces whose glow or opacity animates. */
  const toonOwn = (color: string, emissive = 0, extra: THREE.MeshToonMaterialParameters = {}) =>
    new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: color, emissiveIntensity: emissive, ...extra });
  const fade = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  const canvasTex = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) draw(ctx);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    textures.push(t);
    return t;
  };
  /** Text redraws once the display font has loaded. */
  const textRedraws: Array<() => void> = [];
  const textMat = (text: string, fg: string, bg: string | null, w = 512, h = 160) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    textures.push(tex);
    const draw = () => {
      const ctx = c.getContext('2d');
      if (!ctx) return;
      ctx.clearRect(0, 0, w, h);
      if (bg) {
        ctx.fillStyle = bg;
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, h * 0.18);
        ctx.fill();
      }
      let fs = h * 0.66;
      ctx.font = `800 ${fs}px Outfit, system-ui, sans-serif`;
      const tw = ctx.measureText(text).width;
      if (tw > w * 0.86) fs *= (w * 0.86) / tw;
      ctx.font = `800 ${fs}px Outfit, system-ui, sans-serif`;
      ctx.fillStyle = fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, w / 2, h / 2 + fs * 0.05);
      tex.needsUpdate = true;
    };
    draw();
    textRedraws.push(draw);
    return { mat: new THREE.MeshBasicMaterial({ map: tex, transparent: !bg, depthWrite: !!bg }), aspect: h / w };
  };
  /** Bake several posed pieces into one geometry (one draw call). */
  type V3 = [number, number, number];
  /** Geometry, position, scale, rotation and (optionally) the rotation's Euler order. */
  type Part = [THREE.BufferGeometry, V3, V3 | number, V3?, THREE.EulerOrder?];
  const pv = new THREE.Vector3();
  const pq = new THREE.Quaternion();
  const ps = new THREE.Vector3();
  const pe = new THREE.Euler();
  const pm = new THREE.Matrix4();
  const mergeParts = (parts: Part[]) => {
    const list = parts.map(([geo, p, s, r, order]) => {
      const gg = geo.index ? geo.toNonIndexed() : geo.clone();
      gg.clearGroups();
      pe.set(r?.[0] ?? 0, r?.[1] ?? 0, r?.[2] ?? 0, order ?? 'XYZ');
      if (typeof s === 'number') ps.setScalar(s);
      else ps.set(s[0], s[1], s[2]);
      gg.applyMatrix4(pm.compose(pv.set(p[0], p[1], p[2]), pq.setFromEuler(pe), ps));
      return gg;
    });
    const out = mergeGeometries(list);
    list.forEach((x) => x.dispose());
    if (!out) throw new Error('Could not merge sculpture parts');
    return out;
  };
  /** A bar of `geo` (unit, centred, along y) spanning a → b. */
  const strut = (geo: THREE.BufferGeometry, a: V3, b: V3, r: number): Part => {
    const va = new THREE.Vector3(...a);
    const dir = new THREE.Vector3(...b).sub(va);
    const len = dir.length();
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
    const e = new THREE.Euler().setFromQuaternion(q);
    return [geo, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], [r, len, r], [e.x, e.y, e.z]];
  };
  /** n evenly spaced points along a curve, flat xyz (for things that ride it without allocating). */
  const curvePts = (curve: THREE.Curve<THREE.Vector3>, n: number) => {
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) curve.getPointAt(i / (n - 1), pv).toArray(out, i * 3);
    return out;
  };
  const along = (pts: Float32Array, q: number, o: THREE.Vector3) => {
    const n = pts.length / 3 - 1;
    const f = clamp(q, 0, 1) * n;
    const i = Math.min(Math.floor(f), n - 1);
    const u = f - i;
    const k = i * 3;
    return o.set(pts[k] + (pts[k + 3] - pts[k]) * u, pts[k + 1] + (pts[k + 4] - pts[k + 1]) * u, pts[k + 2] + (pts[k + 5] - pts[k + 2]) * u);
  };
  const phoneTex = makePhoneScreenTexture();
  textures.push(phoneTex);
  const B2 = { pyr: batch(base(new THREE.ConeGeometry(1, 1, 4)), white), litBox: batch(gBox, lit, false) };

  interface Kit {
    g: THREE.Group;
    ph: number;
    /** The exhibit's accent colour (for the fallback sculpture). */
    color: string;
    /** −1 left of the trail, +1 right: local +x·side points away from the promenade. */
    side: number;
    /** Static, batched piece at a local point (+z faces the trail). */
    S: (b: Batch, l: V3, color: string, s: V3, rot?: V3) => void;
    /** A mesh at a local point; shadows on unless `cast` is false. */
    M: (geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], l?: V3, s?: V3 | number, rot?: V3, parent?: THREE.Object3D, cast?: boolean) => THREE.Mesh;
    G: (l?: V3, parent?: THREE.Object3D) => THREE.Group;
    halo: (color: string, size: number, opacity: number, l: V3, parent?: THREE.Object3D) => THREE.Sprite;
    plate: (text: string, fg: string, bg: string | null, l: V3, width: number, parent?: THREE.Object3D, rot?: V3) => THREE.Mesh;
    /** Solid at a local point (blocks the gecko); `stand` lets it be stepped or jumped onto. */
    block: (lx: number, lz: number, r: number, h: number, stand?: boolean) => void;
    anim: (fn: (t: number, dt: number) => void) => void;
  }

  /** Builds exhibit `id`'s sculpture into the kit's group; returns its nameplate height. */
  const buildExhibitSculpture = (id: string, k: Kit): number => {
    const { S, M, G, halo, plate, block, anim, ph } = k;
    switch (id) {
      case 'genesis-poh': {
        // A sundial arch of stone and gold, clockwork turning behind a 400 ms clock, and a 4 am coffee.
        S(B.box, [0, 0, 0], STONE, [7.6, 0.5, 2.6]);
        for (const sx of [-1, 1]) {
          S(B.box, [sx * 2.7, 0.5, 0], STONE, [1.1, 4.9, 1.3]);
          S(B.box, [sx * 2.7, 5.1, 0], GOLD, [1.35, 0.3, 1.55]);
          block(sx * 2.7, 0, 0.9, 5.4);
        }
        M(ex.arch, toon(STONE), [0, 5.4, 0], [2.7, 2.7, 1.3]);
        S(B.box, [0, 7.2, 0], GOLD, [0.8, 1.8, 1.5]);
        const gearA = M(ex.gear, toon(GOLD, 0.3), [-1.55, 3.4, -0.35], [1.3, 1.3, 1.4]);
        const gearB = M(ex.gearSmall, toon('#c98a1e', 0.25), [1.5, 6.1, -0.35], [0.95, 0.95, 1.4]);
        const gearC = M(ex.gearSmall, toon('#b0773a', 0.2), [1.75, 3.0, 0.5], [0.72, 0.72, 1.4]);
        M(ex.disc, toon(IVORY, 0.25), [0, 4.6, 0.2], 1.7);
        M(ex.disc, toon(IVORY, 0.25), [0, 4.6, -0.2], 1.7, [0, Math.PI, 0]);
        M(ex.torus, toon(GOLD, 0.35), [0, 4.6, 0], [1.75, 1.75, 3]);
        for (let h = 0; h < 12; h++) {
          const a = (h / 12) * Math.PI * 2;
          S(B.blob, [Math.cos(a) * 1.42, 4.6 + Math.sin(a) * 1.42, 0.24], h % 3 ? INDIGO : CORAL, [0.09, 0.09, 0.05]);
        }
        const hub = G([0, 4.6, 0.28]);
        const hourHand = G([0, 0, 0], hub);
        M(ex.box, toon(INDIGO), [0, 0.45, 0], [0.16, 0.9, 0.06], undefined, hourHand, false);
        hourHand.rotation.z = -Math.PI / 6;
        const tick = G([0, 0, 0.04], hub);
        M(ex.box, toon(CORAL, 0.4), [0, 0.6, 0], [0.07, 1.35, 0.05], undefined, tick, false);
        M(ex.ball, toon(GOLD, 0.4), [0, 0, 0.05], 0.14, undefined, hub, false);
        // The mug: coral ceramic, ivory stripe, coffee inside, a handle and three steam puffs.
        const mx = 4.2;
        const mz = 1.4;
        M(ex.cylB, toon(CORAL, 0.1), [mx, 0, mz], [0.85, 1.7, 0.85]);
        M(ex.cylB, toon(IVORY), [mx, 0.55, mz], [0.87, 0.32, 0.87]);
        M(ex.disc, toon('#5a3420', 0.1), [mx, 1.71, mz], 0.72, [-Math.PI / 2, 0, 0], undefined, false);
        M(ex.torusFat, toon(CORAL, 0.1), [mx + 0.9, 0.95, mz], [0.48, 0.48, 0.55]);
        plate('4 AM', INDIGO, null, [mx, 1.15, mz + 0.88], 1.1);
        block(mx, mz, 1, 1.7);
        const puffs = [0, 1, 2].map(() => {
          const m = fade('#ffffff', 0.7);
          return { m, mesh: M(ex.ball, m, [mx, 2, mz], 0.3, undefined, undefined, false) };
        });
        anim((t) => {
          const turn = t * 0.6;
          gearA.rotation.z = turn;
          gearB.rotation.z = -turn * (1.3 / 0.95) + 0.13;
          gearC.rotation.z = -turn * (1.3 / 0.72);
          // A 400 ms slot: the hand ticks forward in steps, a second sweeps in 2.4 s.
          tick.rotation.z = -Math.floor(t / 0.4) * (Math.PI / 3);
          hourHand.rotation.z = -Math.PI / 6 - t * 0.05;
          puffs.forEach((p, i) => {
            const q = (t * 0.4 + i / 3) % 1;
            p.mesh.position.set(mx + Math.sin(t * 1.4 + i * 2.1) * 0.28, 1.9 + q * 2.6, mz);
            p.mesh.scale.setScalar(0.22 + q * 0.5);
            p.m.opacity = 0.75 * (1 - q) * Math.min(1, q * 6);
          });
        });
        return 10.2;
      }

      case 'serum': {
        // An order book in crystal: emerald bids climbing from the left, coral asks from the right,
        // a glowing gold bridge spanning the spread between the best bid and ask.
        S(B.box, [0, 0, 0], STONE, [9.2, 0.35, 3]);
        const bars: Array<{ m: THREE.Mesh; h: number; k: number }> = [];
        for (const side of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const h = 1 + i * 0.85;
            const m = M(ex.boxB, toon(side < 0 ? '#3fbf7f' : CORAL, 0.28), [side * (4 - i * 0.75), 0.35, 0], [0.68, h, 2.2]);
            if (i < 4) bars.push({ m, h, k: i + (side > 0 ? 5 : 0) });
          }
          block(side * 2.5, 0, 1.9, 4.8);
        }
        const bridgeMat = toonOwn(GOLD, 0.5);
        M(ex.box, bridgeMat, [0, 4.9, 0], [2.4, 0.24, 1.3]);
        const gem = M(ex.gem, toon(GOLD, 0.55), [0, 6, 0], [0.4, 0.6, 0.4]);
        halo(GOLD, 3.6, 0.4, [0, 5.1, 0]);
        anim((t) => {
          for (const b of bars) b.m.scale.y = b.h * (1 + 0.07 * Math.sin(t * 1.9 + b.k * 1.3));
          bridgeMat.emissiveIntensity = 0.45 + 0.25 * Math.sin(t * 2.4);
          gem.rotation.y = t * 1.4;
          gem.position.y = 6 + Math.sin(t * 1.6) * 0.2;
        });
        return 8;
      }

      case 'sbf-3-tweet': {
        // A giant gold medallion stamped with a bold 3, cracked jaggedly in two, turning slowly.
        S(B.box, [0, 0, 0], STONE, [3.2, 0.9, 2]);
        S(B.box, [0, 0.9, 0], GOLD, [2.6, 0.25, 1.5]);
        block(0, 0, 1.7, 7.4);
        const coin = G([0, 4.2, 0]);
        const R = 2.7;
        const goldM = toon(GOLD, 0.32);
        M(ex.coinHalf, goldM, [0.07, 0, 0], [R, R, 0.55], [0, 0, -0.03], coin);
        M(ex.coinHalf, goldM, [-0.07, 0, 0], [R, R, 0.55], [0, 0, Math.PI + 0.03], coin);
        const crack = mergeParts([
          [ex.box, [0.02, 2.05, 0], [0.16, 1.3, 0.6], [0, 0, 0.35]],
          [ex.box, [-0.05, 0.8, 0], [0.16, 1.4, 0.6], [0, 0, -0.3]],
          [ex.box, [0.06, -0.55, 0], [0.16, 1.4, 0.6], [0, 0, 0.32]],
          [ex.box, [-0.03, -1.95, 0], [0.16, 1.5, 0.6], [0, 0, -0.25]],
        ]);
        M(crack, toon('#3a2410'), [0, 0, 0], 1, undefined, coin, false);
        const three = mergeParts([
          [ex.box, [0, 1.25, 0], [1.6, 0.4, 0.16]],
          [ex.box, [0.15, 0, 0], [1.1, 0.38, 0.16]],
          [ex.box, [0, -1.25, 0], [1.6, 0.4, 0.16]],
          [ex.box, [0.62, 0.62, 0], [0.38, 1.1, 0.16]],
          [ex.box, [0.62, -0.62, 0], [0.38, 1.1, 0.16]],
        ]);
        const relief = toon('#b9781c', 0.2);
        M(three, relief, [0, 0, 0.32], 1, undefined, coin);
        M(three, relief, [0, 0, -0.32], 1, [0, Math.PI, 0], coin);
        M(ex.torus, toon('#c98a1e', 0.25), [0, 0, 0.28], [R * 0.9, R * 0.9, 0.6], undefined, coin, false);
        M(ex.torus, toon('#c98a1e', 0.25), [0, 0, -0.28], [R * 0.9, R * 0.9, 0.6], undefined, coin, false);
        halo(GOLD, 7, 0.32, [0, 4.2, -0.6]);
        coin.rotation.z = 0.16;
        anim((t) => {
          coin.rotation.y = t * 0.45 + ph;
          coin.position.y = 4.2 + Math.sin(t * 1.2 + ph) * 0.15;
        });
        return 8.6;
      }

      case 'phantom-raydium-orca': {
        // A friendly ghost bobbing in an orbiting turquoise wave ring, a warm prism splitting light.
        S(B.cyl10, [-1, 0, 0], STONE, [1.6, 0.5, 1.6]);
        S(B.cyl10, [-1, 0.5, 0], GOLD, [1.75, 0.15, 1.75]);
        block(-1, 0, 1.7, 5.2);
        const ghost = G([-1, 3.4, 0]);
        const lav = toon('#ab9ff2', 0.22);
        M(ex.dome, lav, [0, 0.6, 0], [1.5, 1.6, 1.4], undefined, ghost);
        M(ex.cylC, lav, [0, -0.05, 0], [1.5, 1.3, 1.4], undefined, ghost);
        const scallops = mergeParts(Array.from({ length: 8 }, (_, i): Part => {
          const a = (i / 8) * Math.PI * 2;
          return [ex.ball, [Math.cos(a) * 1.12, -0.72, Math.sin(a) * 1.04], [0.44, 0.38, 0.44]];
        }));
        M(scallops, lav, [0, 0, 0], 1, undefined, ghost);
        for (const sx of [-1, 1]) M(ex.sphere, toon(INDIGO), [sx * 0.45, 0.7, 1.3], [0.17, 0.3, 0.12], undefined, ghost, false);
        M(ex.ball, toon('#ffffff', 0.6), [-0.6, 1.55, 0.95], [0.22, 0.14, 0.1], [0, 0, 0.5], ghost, false);
        const wave = G([-1, 3.4, 0]);
        const tilt = G([0, 0, 0], wave);
        tilt.rotation.x = -Math.PI / 2 + 0.32;
        M(ex.torusFat, toon('#3ec9c2', 0.35), [0, 0, 0], [2.5, 2.5, 0.7], undefined, tilt);
        const crests = mergeParts(Array.from({ length: 9 }, (_, i): Part => {
          const a = (i / 9) * Math.PI * 2;
          return [ex.horn, [Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0.1], [0.22, 0.6, 0.22], [Math.PI / 2, 0, 0]];
        }));
        M(crests, toon('#bff3ec', 0.3), [0, 0, 0], 1, undefined, tilt);
        // Raydium: a crystal prism on a plinth, white light in, a warm fan out.
        S(B.box, [3.4, 0, 0.6], STONE, [1.7, 1.2, 1.7]);
        S(B.box, [3.4, 1.2, 0.6], GOLD, [1.85, 0.15, 1.85]);
        block(3.4, 0.6, 1.2, 4.4);
        const prism = M(ex.prism, toon('#ffe1b0', 0.3), [3.4, 2.45, 0.6], [0.8, 1.7, 0.8]);
        M(ex.ray, glowShared('#ffffff', 0.5), [3.4, 2.45, 0.6], [2.4, 0.1, 0.1], [0, 0, Math.PI - 0.22], undefined, false);
        const fan = ['#f07167', '#ff9f5a', GOLD].map((c, i) =>
          M(ex.ray, glowShared(c, 0.55), [3.4, 2.45, 0.6], [3, 0.14, 0.14], [0, 0.35, 0.18 + i * 0.13], undefined, false),
        );
        anim((t) => {
          ghost.position.y = 3.4 + Math.sin(t * 1.6 + ph) * 0.35;
          ghost.rotation.y = Math.sin(t * 0.7) * 0.35;
          ghost.rotation.z = Math.sin(t * 1.6) * 0.05;
          wave.rotation.y = t * 0.8;
          prism.rotation.y = t * 0.5;
          fan.forEach((f, i) => (f.scale.y = f.scale.z = 0.12 + 0.05 * Math.sin(t * 3 + i)));
        });
        return 7.8;
      }

      case 'degen-apes': {
        // An open-air gallery: three wooden easels in a semicircle, pop-art canvases under spotlights.
        const easelGeo = mergeParts([
          [ex.box, [-0.95, 2.1, 0.25], [0.16, 4.4, 0.16], [-0.1, 0, -0.13]],
          [ex.box, [0.95, 2.1, 0.25], [0.16, 4.4, 0.16], [-0.1, 0, 0.13]],
          [ex.box, [0, 2.0, -0.6], [0.16, 4.2, 0.16], [0.32, 0, 0]],
          [ex.box, [0, 1.35, 0.42], [2.4, 0.14, 0.36]],
          [ex.box, [0, 4.15, 0.1], [0.16, 0.9, 0.16]],
          [ex.box, [0, 4.55, 0.45], [0.12, 0.12, 0.9]],
          [ex.cylC, [0, 4.5, 0.95], [0.2, 0.3, 0.2]],
        ]);
        const wood = toon('#8a5a3a');
        const frame = toon(GOLD, 0.25);
        const spotMat = glowMat('#ffe7b0', 0.16);
        spotMat.side = THREE.DoubleSide;
        const arts = [0, 1, 2].map((v) => new THREE.MeshBasicMaterial({ map: makeApeArt(v, canvasTex) }));
        [-0.72, 0, 0.72].forEach((a, i) => {
          const eg = G([Math.sin(a) * 3.2, 0, -Math.cos(a) * 3.2 + 1.2]);
          eg.rotation.y = -a;
          M(easelGeo, wood, [0, 0, 0], 1, undefined, eg);
          M(ex.box, [frame, frame, frame, frame, arts[i], frame], [0, 2.45, 0.36], [2.3, 1.9, 0.1], [-0.1, 0, 0], eg);
          M(ex.spot, spotMat, [0, 4.4, 0.95], [0.75, 2.4, 0.75], [0.42, 0, 0], eg, false);
          const w = { x: Math.sin(a) * 3.2, z: -Math.cos(a) * 3.2 + 1.2 };
          block(w.x, w.z, 1.1, 4.6);
        });
        S(B.box, [0, 0, -1.8], STONE, [1.2, 0.9, 1.2]);
        anim((t) => (spotMat.opacity = 0.13 + 0.05 * Math.sin(t * 1.7 + ph)));
        return 7;
      }

      case 'outage-17h': {
        // A comically big circuit breaker, its red lever thrown down to OFF, sparks popping off the top.
        for (let i = 0; i < 7; i++) S(B.box, [-2.1 + i * 0.7, 0, 0], i % 2 ? INDIGO : GOLD, [0.7, 0.25, 2.6]);
        S(B.box, [0, 0.25, 0], '#3b4060', [3.6, 5, 1.8]);
        S(B.box, [0, 0.75, 0.9], '#5a6088', [3, 4, 0.12]);
        S(B.box, [0, 5.25, 0], '#2c3148', [3.9, 0.3, 2.1]);
        S(B.cyl10, [1.1, 5.55, 0], '#6b7090', [0.25, 1.6, 0.25]);
        S(B.box, [0, 1.6, 0.97], INDIGO, [0.5, 2.8, 0.06]);
        block(0, 0, 2.2, 5.6);
        plate('ON', '#9fe7c4', '#1b1e30', [-1.05, 4.15, 0.99], 0.8);
        plate('OFF', '#ffffff', '#d63a3a', [-1.05, 1.5, 0.99], 0.95);
        plate('17h', '#ffb347', '#14122a', [1.05, 4.15, 0.99], 0.95);
        M(ex.cylC, toon('#8a90b0'), [0, 3, 1.15], [0.45, 0.9, 0.45], [0, 0, Math.PI / 2]);
        const lever = G([0, 3, 1.15]);
        M(ex.box, toon('#d63a3a', 0.15), [0, -1.2, 0], [0.38, 2.4, 0.38], undefined, lever);
        M(ex.ball, toon('#d63a3a', 0.25), [0, -2.45, 0], 0.55, undefined, lever);
        const warnMat = glowMat('#ffb347', 0.9);
        M(ex.ball, warnMat, [-1.2, 5.75, 0], 0.32, undefined, undefined, false);
        const sparkMat = glowMat('#ffc062', 0.95);
        const sparks = Array.from({ length: 8 }, (_, i) => ({
          m: M(ex.ball, sparkMat, [0, 0, 0], 0.11, undefined, undefined, false),
          vx: Math.cos(i * 2.39) * (1.2 + (i % 3) * 0.5),
          vz: Math.sin(i * 2.39) * (1.2 + (i % 3) * 0.5),
          vy: 3 + (i % 4) * 0.8,
        }));
        anim((t) => {
          const jig = Math.max(0, Math.sin(t * 1.3 + ph)) ** 8;
          lever.rotation.x = -0.6 + Math.sin(t * 28) * 0.07 * jig;
          warnMat.opacity = Math.sin(t * 9) > 0.2 ? 0.95 : 0.25;
          const cyc = t / 1.7 + ph;
          const q = (cyc % 1) * 1.7;
          const on = q < 0.7 && Math.floor(cyc) % 3 !== 1;
          for (const s of sparks) {
            s.m.visible = on;
            if (!on) continue;
            s.m.position.set(1.1 + s.vx * q, 7.1 + s.vy * q - 9 * q * q, s.vz * q);
          }
        });
        return 8.6;
      }

      case 'wormhole-bailout': {
        S(B.box, [0, 0, 0], STONE, [7.4, 0.5, 2.5]);
        S(B.box, [0, 0.5, 0], GOLD, [6.6, 0.16, 2]);
        block(0, 0, 2.7, 0.66, true);

        const portal = G([0, 4.1, 0]);
        const outer = 3.25;
        const inner = 2.35;
        const gap = 0.075;
        const start = -Math.PI / 2 + gap;
        const end = Math.PI / 2 - gap;
        const rim = new THREE.Shape();
        rim.absarc(0, 0, outer, start, end, false);
        rim.lineTo(0.4, 2.95);
        rim.lineTo(0.12, 2.67);
        rim.absarc(0, 0, inner, end, start, true);
        rim.lineTo(0.36, -2.64);
        rim.lineTo(0.13, -2.94);
        rim.closePath();
        const rimGeo = new THREE.ExtrudeGeometry(rim, {
          depth: 0.6,
          bevelSize: 0.06,
          bevelThickness: 0.07,
          bevelSegments: 1,
          curveSegments: 20,
          steps: 1,
        }).translate(0, 0, -0.3);
        const trim = new THREE.TorusGeometry(3.02, 0.055, 6, 30, end - start).rotateZ(start);
        const rimMat = toon(TEAL, 0.3);
        const trimMat = toon(GOLD, 0.45);
        for (const side of [-1, 1]) {
          const half = G([side * 0.09, side * 0.09, 0], portal);
          half.scale.x = side;
          M(rimGeo, rimMat, [0, 0, 0], 1, undefined, half);
          M(trim, trimMat, [0, 0, 0.37], 1, undefined, half, false);
          S(B.box, [side * 1.45, 0.66, 0], '#246b68', [1.5, 0.9, 1.2]);
          block(side * 2.6, 0, 1, 5.8);
        }
        M(ex.disc, fade('#154a53', 0.63), [0, 0, -0.35], 2.39, undefined, portal, false);
        halo(TEAL, 5.8, 0.4, [0, 0, -0.28], portal);

        // The gold bolt bridges the fracture. A glint sweeps across it as the metal lights up.
        const bolt = new THREE.Shape();
        bolt.moveTo(-0.9, 3.24);
        bolt.lineTo(0.06, 3.03);
        bolt.lineTo(-0.05, 3.35);
        bolt.lineTo(0.91, 2.85);
        bolt.lineTo(0.18, 2.92);
        bolt.lineTo(0.24, 2.6);
        bolt.closePath();
        const repairMat = toonOwn(GOLD, 0.65);
        const boltGeo = new THREE.ExtrudeGeometry(bolt, {
          depth: 0.17,
          bevelSize: 0.045,
          bevelThickness: 0.045,
          bevelSegments: 1,
          steps: 1,
        });
        M(boltGeo, repairMat, [0, 0, 0.34], 1, undefined, portal);
        const glint = halo('#fff2c2', 1.45, 0.6, [-0.65, 3.18, 0.57], portal);
        anim((t) => {
          const pulse = ((t * 0.65 + ph) % 1 + 1) % 1;
          const shine = Math.sin(pulse * Math.PI);
          repairMat.emissiveIntensity = 0.5 + 0.85 * shine;
          glint.position.set(-0.65 + pulse * 1.24, 3.18 - pulse * 0.29, 0.57);
          glint.material.opacity = 0.85 * shine;
        });
        return 8.3;
      }

      case 'built-in-the-bear': {
        // A warm-orange radar dish tracking the sky, beaming light, beside humming server racks.
        S(B.cyl10, [1.4, 0, 0], '#3a3f5c', [1.3, 1.0, 1.3]);
        S(B.cyl10, [1.4, 1, 0], '#4a5070', [0.35, 2.1, 0.35]);
        block(1.4, 0, 1.4, 3.2);
        const yaw = G([1.4, 3.1, 0]);
        const pitch = G([0, 0, 0], yaw);
        M(ex.ball, toon('#4a5070'), [0, 0, 0], 0.4, undefined, yaw);
        M(ex.dish, toonOwn('#ff8a3d', 0.2, { side: THREE.DoubleSide }), [0, 0, 0], 3.2, undefined, pitch);
        M(ex.cylB, toon('#4a5070'), [0, 0, 0], [0.08, 1.75, 0.08], undefined, pitch);
        M(ex.ball, toon(GOLD, 0.6), [0, 1.8, 0], 0.22, undefined, pitch, false);
        M(ex.beamUp, glowShared('#ffb347', 0.13), [0, 1.8, 0], [1.5, 20, 1.5], undefined, pitch, false);
        halo('#ffb347', 3.2, 0.5, [0, 1.8, 0], pitch);
        const racks = [-1.6, -2.85, -4.1];
        for (const x of racks) {
          S(B.box, [x, 0, 0], '#262a40', [1.1, 4.2, 1.4]);
          S(B.box, [x, 4.2, 0], GOLD, [1.2, 0.12, 1.5]);
          for (let r = 0; r < 4; r++) S(B.box, [x, 0.35 + r * 0.95, 0.71], '#353a58', [0.95, 0.07, 0.04]);
        }
        block(-2.85, 0, 2.0, 4.3);
        const ledN = racks.length * 2 * 8;
        const leds = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 0.1, 0.04), new THREE.MeshBasicMaterial({ color: '#ffffff' }), ledN);
        const ledOn = [new THREE.Color('#41d98a'), new THREE.Color(GOLD)];
        const ledOff = new THREE.Color('#1b1e30');
        const m4 = new THREE.Matrix4();
        let n = 0;
        for (const x of racks) for (let c = 0; c < 2; c++) for (let r = 0; r < 8; r++) leds.setMatrixAt(n++, m4.makeTranslation(x - 0.25 + c * 0.5, 0.5 + r * 0.44, 0.74));
        for (let i = 0; i < ledN; i++) leds.setColorAt(i, ledOff);
        leds.computeBoundingSphere();
        k.g.add(leds);
        let ledClock = -1;
        anim((t) => {
          yaw.rotation.y = Math.sin(t * 0.25 + ph) * 0.9;
          pitch.rotation.x = 0.6 + Math.sin(t * 0.4) * 0.12;
          const step = Math.floor(t * 8);
          if (step === ledClock) return;
          ledClock = step;
          for (let i = 0; i < ledN; i++) leds.setColorAt(i, hash2(i, Math.floor(step / (1 + (i % 3)))) > 0.35 ? ledOn[i % 5 === 0 ? 1 : 0] : ledOff);
          if (leds.instanceColor) leds.instanceColor.needsUpdate = true;
        });
        return 9;
      }

      case 'quic-qos': {
        // Four raised lanes: one jammed coral lane of crawling blocks, walled off from three teal
        // express lanes where light streaks zip past.
        const lanes = [
          { z: 2.4, h: 1.4 },
          { z: 0.8, h: 2.0 },
          { z: -0.8, h: 2.6 },
          { z: -2.4, h: 3.2 },
        ];
        lanes.forEach(({ z, h }, i) => {
          for (const x of [-4.2, 4.2]) {
            S(B.box, [x, 0, z], STONE, [0.5, h, 0.5]);
            block(x, z, 0.45, h);
          }
          S(B.box, [0, h, z], i === 0 ? '#7a3a44' : '#2d5d6e', [9.8, 0.25, 1.2]);
          for (const e of [-0.56, 0.56]) S(B.box, [0, h + 0.25, z + e], GOLD, [9.8, 0.1, 0.08]);
        });
        S(B.box, [0, 0, 1.6], '#3a2a48', [9.8, 2.1, 0.15]);
        S(B2.litBox, [0, 2.1, 1.6], GOLD, [9.8, 0.12, 0.2]);
        const jamMat = toonOwn(CORAL, 0.3);
        const jam = Array.from({ length: 6 }, () => M(ex.boxB, jamMat, [0, 1.65, 2.4], [0.9, 0.55, 0.8]));
        const zipMat = glowMat('#6ff2e0', 0.9);
        const zips = lanes.slice(1).flatMap(({ z, h }, li) =>
          [0, 1].map((j) => ({ m: M(ex.box, zipMat, [0, h + 0.4, z], [1.8, 0.12, 0.32], undefined, undefined, false), off: li * 1.7 + j * 4.8, v: 9 + li * 1.5 })),
        );
        halo('#6ff2e0', 5, 0.25, [0, 3.2, -0.8]);
        anim((t) => {
          // Stop-and-go: the jam creeps in pulses.
          const creep = t * 0.25 + Math.sin(t * 1.4) * 0.12;
          jam.forEach((m, i) => (m.position.x = -4.6 + ((creep + i * 1.55) % 9.3)));
          jamMat.emissiveIntensity = 0.25 + 0.25 * (0.5 + 0.5 * Math.sin(t * 3));
          for (const z of zips) {
            const x = -4.9 + ((t * z.v + z.off) % 9.8);
            z.m.position.x = x;
            z.m.scale.x = 1.8 * clamp((4.9 - Math.abs(x)) / 1.2, 0.1, 1);
          }
        });
        return 6.8;
      }

      case 'ftx-crater': {
        // A smoked-obsidian meteor shard jutting from a glowing, fractured magma rim, ash rising.
        M(ex.torusFat, toon('#4a1a3a'), [0, 0.15, 0], [3.6, 3.6, 2.2], [Math.PI / 2, 0, 0]);
        const coreMat = glowMat(CORAL, 0.6);
        M(ex.disc, coreMat, [0, 0.06, 0], 3.3, [-Math.PI / 2, 0, 0], undefined, false);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2 + 0.3;
          S(B.fissure, [Math.cos(a) * 4.3, 0.02, Math.sin(a) * 4.3], CORAL, [0.14, 0.06, 1.6 + (i % 3) * 0.4], [0, Math.PI / 2 - a, 0]);
        }
        const obsidian = toon('#1c0818', 0.06);
        const shard = M(ex.gem, obsidian, [0, 2.6, 0], [1.1, 3.1, 1.1], [0.25, 0.4, 0.45]);
        M(ex.gem, obsidian, [1.3, 1.1, 0.6], [0.5, 1.4, 0.5], [0.2, 0, -0.6]);
        M(ex.gem, obsidian, [-1.2, 0.9, -0.5], [0.45, 1.2, 0.45], [-0.3, 0.5, 0.7]);
        halo(CORAL, 9, 0.5, [0, 1.5, 0]);
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2 + 0.4;
          S(B.cyl6, [Math.cos(a) * 4.9, -0.2, Math.sin(a) * 4.9], i % 2 ? '#3a1832' : '#5a2a48', [0.45, 1 + (i % 3) * 0.9, 0.45], [i % 2 ? 0.3 : -0.2, i, 0]);
        }
        block(0, 0, 1.6, 5.6);
        const ashMat = glowMat('#ff9a5a', 0.85);
        const ash = Array.from({ length: 10 }, (_, i) => ({ m: M(ex.ball, ashMat, [0, 0, 0], 0.1, undefined, undefined, false), a: i * 2.39, r: 0.8 + (i % 4) * 0.7 }));
        anim((t) => {
          coreMat.opacity = 0.42 + 0.22 * Math.sin(t * 2.1 + ph);
          shard.rotation.y = 0.4 + Math.sin(t * 0.5) * 0.05;
          ash.forEach((p, i) => {
            const q = (t * 0.22 + i / 10) % 1;
            p.m.position.set(Math.cos(p.a) * p.r + Math.sin(t + i) * 0.3, 0.5 + q * 7.5, Math.sin(p.a) * p.r);
            p.m.scale.setScalar(0.13 * (1 - q) + 0.03);
          });
        });
        return 7.6;
      }

      case 'degods-bridge': {
        // A gold suspension bridge running off the valley edge, away from the promenade, toward a
        // floating pale-blue diamond. `u` runs along the bridge (negative is outward), `w` across it.
        const o = k.side;
        const at = (u: number, y: number, w: number): V3 => [-u * o, y, w];
        for (let i = 0; i < 13; i++) S(B.box, at(3.2 - i * 0.7, 0.8, 0), i % 2 ? '#9a6a42' : '#8a5a3a', [0.6, 0.18, 2.2]);
        S(B.box, at(3.4, 0, 0), STONE, [1, 0.8, 2.8]);
        for (const u of [1.4, -3.6]) {
          for (const w of [-1.25, 1.25]) {
            S(B.box, at(u, 0, w), GOLD, [0.35, 5.6, 0.35]);
            const p = at(u, 0, w);
            block(p[0], p[2], 0.4, 5.6);
          }
          S(B.box, at(u, 5.2, 0), GOLD, [0.4, 0.3, 2.85]);
        }
        const goldM = toon(GOLD, 0.3);
        const hangers: THREE.Vector3[] = [];
        let cablePts = new Float32Array(0);
        const v = (u: number, y: number, w: number) => new THREE.Vector3(...at(u, y, w));
        for (const w of [-1.25, 1.25]) {
          const curve = new THREE.CatmullRomCurve3([v(3.6, 0.9, w), v(1.4, 5.5, w), v(-1.1, 3.1, w), v(-3.6, 5.5, w), v(-7.5, 6.4, w * 0.6), v(-10.6, 7.2, w * 0.2)]);
          M(new THREE.TubeGeometry(curve, 56, 0.07, 5), goldM, [0, 0, 0], 1);
          if (w > 0) cablePts = curvePts(curve, 64);
          for (let i = 0; i < 6; i++) {
            const u = 1.0 - i * 0.8;
            const y = 5.5 - 2.4 * Math.sin(((1.4 - u) / 5) * Math.PI);
            hangers.push(v(u, y, w), v(u, 0.95, w));
          }
        }
        k.g.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(hangers), new THREE.LineBasicMaterial({ color: '#ffe1a0' })));
        const dPos = at(-11.5, 7.4, 0);
        const diamond = M(ex.gem, toon('#bfe3ff', 0.45), dPos, [1.1, 1.6, 1.1]);
        halo('#bfe3ff', 6, 0.45, dPos);
        const moteMat = glowMat('#ffe1a0', 0.9);
        const motes = [0, 1, 2].map(() => M(ex.ball, moteMat, [0, 0, 0], 0.13, undefined, undefined, false));
        // The signpost at the bridgehead faces walkers arriving from Genesis.
        const sp = at(3.4, 0, 2.2);
        S(B.box, sp, '#6b4a32', [0.22, 2.9, 0.22]);
        S(B.box, [sp[0], 2.15, sp[2] + 0.12], '#8a5a3a', [2, 0.5, 0.1]);
        S(B.box, [sp[0], 1.5, sp[2] + 0.12], '#8a5a3a', [1.7, 0.45, 0.1]);
        plate(o > 0 ? 'OFF-WORLD →' : '← OFF-WORLD', IVORY, null, [sp[0], 2.4, sp[2] + 0.18], 1.85);
        plate(o > 0 ? '← SOLANA' : 'SOLANA →', '#ffe1a0', null, [sp[0], 1.72, sp[2] + 0.18], 1.55);
        block(sp[0], sp[2], 0.3, 2.9);
        const mp = new THREE.Vector3();
        anim((t) => {
          diamond.rotation.y = t * 0.8;
          diamond.position.y = 7.4 + Math.sin(t * 1.1 + ph) * 0.35;
          motes.forEach((m, i) => {
            along(cablePts, (t * 0.18 + i / 3) % 1, mp);
            m.position.copy(mp);
          });
        });
        return 8.4;
      }

      case 'bonk-airdrop': {
        // A huge crimson gift box in gold ribbon, a big bow on top, dog-bone charms orbiting it.
        const gift = G();
        const crimson = toon('#c8323c', 0.12);
        const ribbon = toon(GOLD, 0.35);
        M(ex.boxB, crimson, [0, 0, 0], [3.4, 2.8, 3.4], undefined, gift);
        M(ex.boxB, ribbon, [0, 0, 0], [0.7, 2.84, 3.46], undefined, gift);
        M(ex.boxB, ribbon, [0, 0, 0], [3.46, 2.84, 0.7], undefined, gift);
        M(ex.boxB, toon('#b02a34', 0.12), [0, 2.7, 0], [3.65, 0.6, 3.65], undefined, gift);
        M(ex.boxB, ribbon, [0, 2.68, 0], [0.74, 0.64, 3.71], undefined, gift);
        M(ex.boxB, ribbon, [0, 2.68, 0], [3.71, 0.64, 0.74], undefined, gift);
        const bow = G([0, 3.3, 0], gift);
        for (const sx of [-1, 1]) M(ex.torusFat, ribbon, [sx * 0.78, 0.62, 0], [0.75, 0.68, 1.2], [0, 0, sx * -0.45], bow);
        M(ex.ball, ribbon, [0, 0.25, 0], 0.42, undefined, bow);
        plate('BONK!', '#c8323c', IVORY, [1.05, 1.55, 1.75], 1.1, gift, [0, 0, 0.15]);
        block(0, 0, 2.5, 3.9);
        const boneGeo = mergeParts([
          [ex.cylC, [0, 0, 0], [0.15, 1.1, 0.15], [0, 0, Math.PI / 2]],
          ...[-1, 1].flatMap((ex1) => [-1, 1].map((ey): Part => [ex.ball, [ex1 * 0.58, ey * 0.14, 0], 0.2])),
        ]);
        const boneMat = toon('#ff9a3c', 0.25);
        const bones = Array.from({ length: 5 }, () => M(boneGeo, boneMat, [0, 0, 0], 1.2));
        anim((t) => {
          const hop = Math.sin(t * 2.4 + ph);
          gift.scale.set(1 + hop * 0.025, 1 - hop * 0.03, 1 + hop * 0.025);
          bow.rotation.z = Math.sin(t * 2) * 0.12;
          bones.forEach((b, i) => {
            const a = t * 0.6 + (i / 5) * Math.PI * 2;
            b.position.set(Math.cos(a) * 3.7, 2.2 + Math.sin(t * 1.5 + i) * 0.45, Math.sin(a) * 3.7);
            b.rotation.set(0, -a, t * 1.8 + i);
          });
        });
        return 7.6;
      }

      case 'vitalik-tweet': {
        // A spinning sky-blue crystal octahedron atop a stone lighthouse, its gold beam sweeping the valley.
        S(B.cyl10, [0, 0, 0], '#d8cba8', [2.4, 0.5, 2.4]);
        S(B.taper, [0, 0.5, 0], STONE, [1.9, 4.6, 1.9]);
        S(B.cyl10, [0, 1.9, 0], TERRACOTTA, [1.75, 0.4, 1.75]);
        S(B.cyl10, [0, 3.6, 0], TERRACOTTA, [1.5, 0.4, 1.5]);
        S(B.cyl10, [0, 5.1, 0], GOLD, [1.7, 0.3, 1.7]);
        S(B.box, [0, 0, 2.9], STONE, [1.4, 1.1, 0.4]);
        plate('$8', INDIGO, IVORY, [0, 0.72, 3.11], 1.05);
        block(0, 0, 2.3, 7);
        block(0, 2.9, 0.6, 1.1);
        const gemG = G([0, 7.2, 0]);
        M(ex.gem, toonOwn('#8fc4ff', 0.3, { transparent: true, opacity: 0.8 }), [0, 0, 0], [1.4, 2.1, 1.4], undefined, gemG);
        M(ex.gem, toon(GOLD, 0.7), [0, 0, 0], [0.5, 0.75, 0.5], undefined, gemG, false);
        const sweep = G([0, 7.2, 0]);
        M(ex.beamCone, glowShared(GOLD, 0.12), [0, 0, 0], [1.7, 1.7, 18], undefined, sweep, false);
        halo(GOLD, 5, 0.5, [0, 7.2, 0]);
        anim((t) => {
          gemG.rotation.y = t * 0.7;
          gemG.position.y = 7.2 + Math.sin(t * 1.1 + ph) * 0.2;
          sweep.rotation.y = t * 0.6 + ph;
        });
        return 10.6;
      }

      case 'state-compression-helium': {
        // A white-and-teal lattice radio mast, its tip pulsing out concentric turquoise rings.
        const H = 10;
        const hw = (y: number) => 1.3 - 1.05 * (y / H);
        const whites: Part[] = [];
        const teal: Part[] = [];
        for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) whites.push(strut(ex.box, [sx * hw(0), 0, sz * hw(0)], [sx * hw(H), H, sz * hw(H)], 0.16));
        const corners = (y: number): V3[] => [[-hw(y), y, -hw(y)], [hw(y), y, -hw(y)], [hw(y), y, hw(y)], [-hw(y), y, hw(y)]];
        for (let l = 0; l <= 5; l++) {
          const y = l * 2;
          const c = corners(y);
          for (let j = 0; j < 4; j++) teal.push(strut(ex.box, c[j], c[(j + 1) % 4], 0.1));
          if (l < 5) {
            const c2 = corners(y + 2);
            for (let j = 0; j < 4; j++) whites.push(strut(ex.box, c[j], c2[(j + 1) % 4], 0.07));
          }
        }
        M(mergeParts(whites), toon(IVORY, 0.1));
        M(mergeParts(teal), toon('#3ec9c2', 0.3));
        S(B.cyl10, [0, H, 0], IVORY, [0.08, 1.3, 0.08]);
        const tipMat = glowMat('#6ff2e0', 0.95);
        M(ex.ball, tipMat, [0, H + 1.4, 0], 0.35, undefined, undefined, false);
        halo('#6ff2e0', 3.5, 0.6, [0, H + 1.4, 0]);
        block(0, 0, 1.5, H);
        const rings = [0, 1, 2].map(() => {
          const m = glowMat('#6ff2e0', 0.8);
          m.side = THREE.DoubleSide;
          return { m, mesh: M(ex.ringFlat, m, [0, H + 1.4, 0], 1, undefined, undefined, false) };
        });
        const hubMat = toonOwn('#3ec9c2', 0.3);
        for (let i = 0; i < 4; i++) {
          const a = (i / 4) * Math.PI * 2 + 0.8;
          M(ex.dome, hubMat, [Math.cos(a) * 3.9, 0, Math.sin(a) * 3.9], [0.5, 0.6, 0.5]);
        }
        anim((t) => {
          tipMat.opacity = 0.6 + 0.4 * Math.sin(t * 4);
          hubMat.emissiveIntensity = Math.sin(t * 4 - 1.5) > 0.6 ? 0.9 : 0.25;
          rings.forEach((r, i) => {
            const q = (t * 0.35 + i / 3) % 1;
            r.mesh.scale.setScalar(0.4 + q * 6.5);
            r.mesh.position.y = H + 1.4 - q * 1.2;
            r.m.opacity = 0.8 * (1 - q);
          });
        });
        return 12.6;
      }

      case 'mad-lads-backpack': {
        // A plump amber honey pot overflowing into a golden puddle where five little bots are stuck.
        M(ex.cylB, toon('#f0a020', 0.35), [0, 0, 0], [4.7, 0.08, 4.7], undefined, undefined, false);
        const honeyRings = [0, 1].map(() => {
          const m = fade('#ffd36a', 0.6);
          return { m, mesh: M(ex.ringFlat, m, [0, 0.1, 0], 1, undefined, undefined, false) };
        });
        const pot = toon('#e8901a', 0.25);
        M(ex.ball, pot, [0, 2.1, 0], [2.2, 2.0, 2.2]);
        M(ex.cylB, toon('#d87f12', 0.2), [0, 3.7, 0], [1.2, 0.7, 1.2]);
        M(ex.torusFat, toon(GOLD, 0.3), [0, 4.4, 0], 1.25, [Math.PI / 2, 0, 0]);
        M(ex.disc, toon('#ffc23a', 0.5), [0, 4.42, 0], 1.12, [-Math.PI / 2, 0, 0], undefined, false);
        M(ex.cylC, toon('#a86b3c'), [0.55, 5, 0.2], [0.12, 2.4, 0.12], [0, 0, -0.35]);
        M(ex.ball, toon('#a86b3c'), [0.98, 6.1, 0.2], 0.2);
        plate('BOT TRAP', INDIGO, IVORY, [0, 2.2, 2.3], 1.7);
        block(0, 0, 2.4, 4.6);
        const honey = toon('#ffb21e', 0.45);
        const drips = [0.6, 2.3, 4.1].map((a) => ({ a, m: M(ex.drip, honey, [Math.cos(a) * 1.28, 4.3, Math.sin(a) * 1.28], [0.22, 0.3, 0.22]) }));
        const metal = toon('#b8c0d8', 0.12);
        const botBody = mergeParts([
          [ex.box, [0, 0.35, 0], 0.75],
          [ex.cylC, [0, 0.95, 0], [0.04, 0.45, 0.04]],
        ]);
        const faceMat = new THREE.MeshBasicMaterial({ map: makeBotFaceTexture(canvasTex) });
        const tip = toon(CORAL, 0.6);
        const bots = Array.from({ length: 5 }, (_, i) => {
          const a = (i / 5) * Math.PI * 2 + 0.6;
          const bg = G([Math.cos(a) * 3.4, -0.12, Math.sin(a) * 3.4]);
          bg.rotation.set(0, Math.PI / 2 - a + (i % 2 ? 0.5 : -0.4), 0);
          const body = G([0, 0, 0], bg);
          M(botBody, metal, [0, 0, 0], 1, undefined, body);
          M(ex.plane, faceMat, [0, 0.38, 0.38], 0.6, undefined, body, false);
          M(ex.ball, tip, [0, 1.22, 0], 0.1, undefined, body, false);
          return { body, tilt: (i % 2 ? 1 : -1) * (0.18 + (i % 3) * 0.06) };
        });
        anim((t) => {
          honeyRings.forEach((r, i) => {
            const q = (t * 0.12 + i / 2) % 1;
            r.mesh.scale.setScalar(2.4 + q * 2.6);
            r.m.opacity = 0.6 * (1 - q);
          });
          drips.forEach((d, i) => {
            const q = (t * 0.3 + i / 3) % 1;
            d.m.scale.y = 0.15 + q * 0.7;
          });
          bots.forEach((b, i) => {
            const struggle = Math.max(0, Math.sin(t * 1.1 + i * 1.9)) ** 4;
            b.body.rotation.z = b.tilt + Math.sin(t * 16 + i) * 0.12 * struggle;
            b.body.rotation.x = Math.sin(t * 13 + i * 2) * 0.06 * struggle;
            b.body.position.y = struggle * 0.08;
          });
        });
        return 7.4;
      }

      case 'shopify-visa': {
        // A cobalt-and-gold payment card floating beside an emerald shopping-bag portal, glowing
        // transaction arcs zipping between them.
        const bag = '#2f9e6a';
        S(B.box, [2.2, 0, 0], bag, [3, 3.8, 1.6]);
        S(B.box, [2.2, 3.8, 0], '#38b07a', [3.05, 0.35, 1.65]);
        for (const z of [-0.45, 0.45]) M(ex.arch, toon('#1f6e4a'), [2.2, 4.15, z], [0.8, 0.95, 0.4]);
        const portal = new THREE.MeshBasicMaterial({ map: makePortalTexture(canvasTex), transparent: true });
        M(ex.plane, portal, [2.2, 1.75, 0.81], [2.1, 2.8, 1], undefined, undefined, false);
        const portalGlow = halo('#5ad1e6', 4.5, 0.35, [2.2, 1.9, 1.1]);
        block(2.2, 0, 1.8, 4.2);
        S(B.cyl10, [-1.9, 0, 0.3], STONE, [1, 0.9, 1]);
        S(B.cyl10, [-1.9, 0.9, 0.3], GOLD, [1.1, 0.12, 1.1]);
        block(-1.9, 0.3, 1.1, 1);
        const card = G([-1.9, 3.8, 0.3]);
        const cobalt = toon('#2f5bd3', 0.2);
        const cardFace = new THREE.MeshBasicMaterial({ map: makeCardTexture(canvasTex) });
        M(ex.box, [cobalt, cobalt, cobalt, cobalt, cardFace, cobalt], [0, 0, 0], [3.3, 2.1, 0.12], undefined, card);
        halo('#6ea8fe', 4, 0.3, [-1.9, 3.8, 0]);
        const arcMat = glowShared('#5ad1e6', 0.5);
        const arcs = [0.7, -0.1].map((z, i) => {
          const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.6, 4.1, z), new THREE.Vector3(0.5, 7 + i * 0.8, z), new THREE.Vector3(1.6, 2.6, z + 0.2));
          M(new THREE.TubeGeometry(curve, 28, 0.045, 5), arcMat, [0, 0, 0], 1, undefined, undefined, false);
          return curvePts(curve, 32);
        });
        const cometMat = glowMat('#c8f4ff', 0.95);
        const comets = [0, 1, 2, 3].map(() => M(ex.ball, cometMat, [0, 0, 0], 0.16, undefined, undefined, false));
        const cp = new THREE.Vector3();
        anim((t) => {
          card.rotation.set(-0.15 + Math.sin(t) * 0.05, 0.3 + Math.sin(t * 0.6 + ph) * 0.45, 0.12);
          card.position.y = 3.8 + Math.sin(t * 1.3) * 0.2;
          comets.forEach((c, i) => {
            along(arcs[i % 2], (t * 0.55 + i * 0.27) % 1, cp);
            c.position.copy(cp);
          });
          portalGlow.material.opacity = 0.28 + 0.12 * Math.sin(t * 2.2);
        });
        return 8.2;
      }

      case 'silly-dragon': {
        // A silly little emerald dragon in sunglasses, gold belly plates and stubby wings, dancing on stage.
        S(B.box, [0, 0, 0], '#2c3148', [5.2, 0.9, 3.6]);
        S(B.box, [0, 0.9, 0], GOLD, [5.4, 0.12, 3.8]);
        for (const x of [-2, -0.7, 0.7, 2]) S(B.lamp, [x, 1.08, 1.75], '#ffd27a', [0.2, 0.14, 0.12]);
        plate('BREAKPOINT', IVORY, null, [0, 0.45, 1.81], 3.2);
        block(0, 0, 3, 1.02, true);
        block(0, 0, 1.3, 5);
        const dg = G([0, 1.02, 0]);
        const em = toon('#3fae6a', 0.14);
        const goldM = toon(GOLD, 0.3);
        const bodyGeo = mergeParts([
          [ex.ball, [0, 1.55, 0], [1.15, 1.25, 1.0]],
          ...[-1, 1].flatMap((sx): Part[] => [
            [ex.cylB, [sx * 0.55, 0, 0.1], [0.38, 0.75, 0.42]],
            [ex.ball, [sx * 0.55, 0.08, 0.45], [0.45, 0.2, 0.55]],
          ]),
          [ex.ball, [0, 0.7, -1.0], 0.45],
          [ex.ball, [0.35, 0.45, -1.55], 0.32],
          [ex.ball, [0.75, 0.32, -1.95], 0.22],
        ]);
        M(bodyGeo, em, [0, 0, 0], 1, undefined, dg);
        M(ex.ball, goldM, [0, 1.45, 0.55], [0.75, 0.95, 0.55], undefined, dg);
        M(mergeParts([-0.38, 0, 0.38].map((y): Part => [ex.box, [0, 1.45 + y, 1.06 + (y ? -0.04 : 0)], [1.0 - Math.abs(y) * 0.6, 0.07, 0.1]])), toon('#c98a1e', 0.2), [0, 0, 0], 1, undefined, dg, false);
        const spikes = mergeParts([
          ...[0.5, 0.95, 1.4, 1.85].map((th): Part => [ex.horn, [0, 1.55 + 1.2 * Math.cos(th), -0.95 * Math.sin(th)], [0.18, 0.45, 0.18], [-th, 0, 0]]),
          [ex.horn, [0.95, 0.3, -2.12], [0.14, 0.4, 0.14], [-1.2, 0, -0.8]],
        ]);
        M(spikes, goldM, [0, 0, 0], 1, undefined, dg);
        M(ex.capsule, em, [-1.0, 1.8, 0.45], [0.2, 0.4, 0.2], [0.6, 0, 0.7], dg);
        const arm = G([1.0, 2.1, 0.35], dg);
        M(ex.capsule, em, [0, 0.35, 0], [0.2, 0.4, 0.2], undefined, arm);
        const wingShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(1.5, 0.95), new THREE.Vector2(1.25, 0.1), new THREE.Vector2(1.45, -0.35), new THREE.Vector2(0.7, -0.45)]);
        const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.08, bevelEnabled: false });
        const wingMat = toon('#7fd8a0', 0.2);
        const wings = [-1, 1].map((sx) => {
          const w = G([sx * 0.55, 2.4, -0.7], dg);
          M(wingGeo, wingMat, [0, 0, 0], 1, undefined, w);
          return { w, sx };
        });
        const head = G([0, 3.25, 0.25], dg);
        M(ex.ball, em, [0, 0, 0], [0.95, 0.85, 0.9], undefined, head);
        M(ex.ball, em, [0, -0.18, 0.75], [0.6, 0.42, 0.5], undefined, head);
        const ink = toon('#121020');
        M(mergeParts([[ex.ball, [-0.18, -0.08, 1.2], 0.06], [ex.ball, [0.18, -0.08, 1.2], 0.06]]), ink, [0, 0, 0], 1, undefined, head, false);
        M(ex.arch, ink, [0, -0.38, 1.05], [0.26, 0.2, 0.15], [0, 0, Math.PI], head, false);
        M(mergeParts([
          [ex.box, [-0.36, 0.18, 0.84], [0.52, 0.32, 0.1]],
          [ex.box, [0.36, 0.18, 0.84], [0.52, 0.32, 0.1]],
          [ex.box, [0, 0.24, 0.86], [0.3, 0.07, 0.07]],
          [ex.box, [-0.64, 0.22, 0.55], [0.06, 0.06, 0.6]],
          [ex.box, [0.64, 0.22, 0.55], [0.06, 0.06, 0.6]],
        ]), ink, [0, 0, 0], 1, undefined, head);
        M(mergeParts([[ex.box, [-0.44, 0.25, 0.9], [0.2, 0.04, 0.02]], [ex.box, [0.28, 0.25, 0.9], [0.2, 0.04, 0.02]]]), toon('#ffffff', 0.8), [0, 0, 0], 1, undefined, head, false);
        M(mergeParts([-1, 1].map((sx): Part => [ex.horn, [sx * 0.45, 0.55, -0.2], [0.14, 0.55, 0.14], [-0.4, 0, sx * -0.3]])), goldM, [0, 0, 0], 1, undefined, head);
        anim((t) => {
          const beat = t * 2.6 + ph;
          dg.position.y = 1.02 + Math.abs(Math.sin(beat)) * 0.18;
          dg.rotation.y = Math.sin(t * 1.3 + ph) * 0.35;
          head.rotation.z = Math.sin(beat) * 0.12;
          arm.rotation.z = -0.6 - Math.abs(Math.sin(beat * 1.5)) * 1.2;
          for (const { w, sx } of wings) {
            const f = 0.5 + Math.sin(t * 7) * 0.3;
            w.rotation.y = sx > 0 ? f : Math.PI - f;
          }
        });
        return 7.6;
      }

      case 'jito-saga': {
        // A giant tilted phone with a glowing screen, a fountain of spinning coins arcing out of it
        // onto a little auction pedestal.
        S(B.cyl10, [-1.2, 0, 0], STONE, [1.5, 1.2, 1.5]);
        S(B.cyl10, [-1.2, 1.2, 0], GOLD, [1.65, 0.18, 1.65]);
        block(-1.2, 0, 1.6, 7.4);
        const phone = G([-1.2, 4.6, 0]);
        M(ex.box, toon('#241e4a', 0.05), [0, 0, 0], [2.7, 5.2, 0.38], undefined, phone);
        M(ex.box, new THREE.MeshBasicMaterial({ map: phoneTex }), [0, 0, 0.2], [2.35, 4.7, 0.02], undefined, phone, false);
        phone.rotation.set(-0.28, 0.25, 0.18);
        S(B.box, [2.9, 0, 0.6], STONE, [1.8, 1.6, 1.8]);
        S(B.box, [2.9, 1.6, 0.6], GOLD, [2, 0.2, 2]);
        for (let i = 0; i < 7; i++) S(B.terrace, [2.6 + (i % 3) * 0.35, 1.8 + Math.floor(i / 3) * 0.12, 0.4 + (i % 2) * 0.4], i % 2 ? GOLD : '#f7cf6a', [0.36, 0.1, 0.36]);
        S(B.cyl10, [3.35, 1.85, 1.15], '#8a5a3a', [0.08, 0.95, 0.08], [0, 0, 1.25]);
        S(B.cyl10, [2.55, 1.75, 1.3], '#6b4a32', [0.2, 0.62, 0.2], [Math.PI / 2, 0, 0]);
        block(2.9, 0.6, 1.3, 1.8);
        const coinMat = toon(GOLD, 0.4);
        const coins = Array.from({ length: 9 }, () => M(ex.coin, coinMat, [0, 0, 0], [0.42, 0.42, 0.1]));
        anim((t) => {
          phone.position.y = 4.6 + Math.sin(t * 1.1 + ph) * 0.2;
          phone.rotation.y = 0.25 + Math.sin(t * 0.5 + ph) * 0.18;
          coins.forEach((c, i) => {
            const q = (t * 0.45 + i / 9) % 1;
            const sx = -0.8;
            const sy = 5.2;
            c.position.set(sx + (2.8 - sx) * q, sy + (2.2 - sy) * q + Math.sin(Math.PI * q) * 2.6, 0.7 + Math.sin(i * 2.1) * 0.35);
            c.rotation.set(t * 5 + i, t * 3 + i, 0);
          });
        });
        return 9;
      }

      case 'pump-jupiter': {
        // A glossy green-and-white capsule rocket angled for launch beside a spinning ringed Jupiter.
        S(B.cyl10, [-2, 0, 0.3], '#3b4060', [1.6, 0.25, 1.6]);
        S(B2.litBox, [-2, 0.25, 0.3], GOLD, [2.2, 0.04, 0.18]);
        block(-2, 0.3, 1.6, 5.4);
        const rocket = G([-2, 0, 0.3]);
        const rt = G([0, 0.4, 0], rocket);
        rt.rotation.z = 0.3;
        const green = toon('#4fd37a', 0.2);
        const ivory = toon(IVORY, 0.12);
        M(ex.cylB, green, [0, 2.6, 0], [0.95, 1.4, 0.95], undefined, rt);
        M(ex.dome, green, [0, 4.0, 0], 0.95, undefined, rt);
        M(ex.cylB, ivory, [0, 1.2, 0], [0.95, 1.4, 0.95], undefined, rt);
        M(ex.dome, ivory, [0, 1.2, 0], 0.95, [Math.PI, 0, 0], rt);
        M(ex.torus, toon(GOLD, 0.35), [0, 2.6, 0], 0.98, [Math.PI / 2, 0, 0], rt, false);
        M(ex.disc, toon(SKY, 0.5), [0, 3.35, 0.97], 0.33, undefined, rt, false);
        M(ex.torus, toon(GOLD, 0.35), [0, 3.35, 0.96], 0.36, undefined, rt, false);
        M(mergeParts([0, 1, 2].map((i): Part => {
          const a = (i / 3) * Math.PI * 2;
          return [ex.box, [Math.sin(a) * 1.0, 0.75, Math.cos(a) * 1.0], [0.12, 1.1, 0.75], [0, a, 0]];
        })), toon(CORAL, 0.2), [0, 0, 0], 1, undefined, rt);
        const puffs = Array.from({ length: 5 }, (_, i) => {
          const m = fade('#fff7ec', 0.8);
          return { m, mesh: M(ex.ball, m, [0, 0, 0], 0.3, undefined, rocket, false), a: i * 2.4 };
        });
        const jup = G([2.6, 5, -1.2]);
        const planetTex = makeJupiterTexture(canvasTex);
        const planet = M(ex.sphere, new THREE.MeshToonMaterial({ map: planetTex, gradientMap: ramp, emissive: '#ffffff', emissiveMap: planetTex, emissiveIntensity: 0.2 }), [0, 0, 0], 1.7, undefined, jup);
        const ringTilt = G([0, 0, 0], jup);
        ringTilt.rotation.set(0.38, 0, 0.22);
        M(ex.planetRing, toonOwn('#f4d58a', 0.35, { side: THREE.DoubleSide, transparent: true, opacity: 0.85 }), [0, 0, 0], 1.5, undefined, ringTilt, false);
        halo('#f4d58a', 7, 0.3, [2.6, 5, -1.2]);
        S(B.cyl10, [2.6, 0, -1.2], STONE, [0.9, 1.2, 0.9]);
        block(2.6, -1.2, 1, 1.2);
        anim((t) => {
          rt.position.set(Math.sin(t * 31) * 0.02, 0.4 + Math.abs(Math.sin(t * 2 + ph)) * 0.12, 0);
          puffs.forEach((p, i) => {
            const q = (t * 0.5 + i / 5) % 1;
            p.mesh.position.set(-0.4 + Math.sin(p.a) * q * 1.6, 0.3 + q * 0.5, Math.cos(p.a) * q * 1.6);
            p.mesh.scale.setScalar(0.3 + q * 0.7);
            p.m.opacity = 0.8 * (1 - q);
          });
          planet.rotation.y = t * 0.4;
          jup.position.y = 5 + Math.sin(t * 0.9 + ph) * 0.25;
          ringTilt.rotation.z = 0.22 + Math.sin(t * 0.6) * 0.05;
        });
        return 9;
      }

      case 'wif-sphere': {
        // A mini Vegas Sphere glowing in amber pixel bands, crowned with a huge knitted pink beanie.
        S(B.cyl10, [0, 0, 0], '#2c3148', [2.4, 0.7, 2.4]);
        S(B.terrace, [0, 0.62, 0], GOLD, [2.55, 0.1, 2.55]);
        const pix = makeVegasTexture(canvasTex);
        pix.wrapS = THREE.RepeatWrapping;
        pix.wrapT = THREE.RepeatWrapping;
        pix.repeat.set(3, 1);
        M(ex.sphere, new THREE.MeshToonMaterial({ map: pix, gradientMap: ramp, emissive: '#ffffff', emissiveMap: pix, emissiveIntensity: 0.9 }), [0, 3.1, 0], 2.6);
        halo('#ffb347', 9, 0.3, [0, 3.1, 0]);
        block(0, 0, 2.7, 7);
        const hat = G([0, 3.1, 0]);
        M(ex.cuff, toon('#e98aa9', 0.1), [0, 1.3, 0], [2.3, 0.8, 2.3], undefined, hat);
        M(ex.dome, toon('#f7a8c4', 0.12), [0, 2.05, 0], [2.25, 2.0, 2.25], undefined, hat);
        const pom = M(ex.ball, toon('#fff0f4', 0.15), [0, 4.15, 0], 0.75, undefined, hat);
        anim((t) => {
          pix.offset.y = (t * 0.06) % 1;
          pix.offset.x = (t * 0.015) % 1;
          hat.rotation.z = Math.sin(t * 1.1 + ph) * 0.05;
          hat.rotation.y = Math.sin(t * 0.4) * 0.2;
          pom.position.y = 4.15 + Math.abs(Math.sin(t * 2.2)) * 0.14;
        });
        return 9.6;
      }

      case 'paypal-firedancer': {
        // Twin flaming turbine rings spinning opposite ways, light streaks blasting through the core.
        S(B.box, [0, 0, 0], STONE, [3.2, 0.5, 2.2]);
        S(B.box, [0, 0.5, 0], '#3b4060', [0.8, 0.5, 0.8]);
        block(0, 0, 1.8, 7.6);
        const Y = 4.2;
        const outerBlades = mergeParts(Array.from({ length: 10 }, (_, i): Part => {
          const a = (i / 10) * Math.PI * 2;
          return [ex.box, [Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0], [0.8, 0.18, 0.08], [0.5, 0, a], 'ZYX'];
        }));
        const innerBlades = mergeParts(Array.from({ length: 8 }, (_, i): Part => {
          const a = (i / 8) * Math.PI * 2;
          return [ex.box, [Math.cos(a) * 1.3, Math.sin(a) * 1.3, 0], [1.1, 0.22, 0.08], [-0.5, 0, a], 'ZYX'];
        }));
        // The tunnel's axis turns ~50° off the arrival view so the rings read round and the streaks cross it.
        const tunnel = G([0, Y, 0]);
        tunnel.rotation.y = 0.9 * k.side;
        const outer = G([0, 0, 0], tunnel);
        M(ex.torus, toon('#ff7a2f', 0.45), [0, 0, 0], [3, 3, 5], undefined, outer);
        M(outerBlades, toon(GOLD, 0.35), [0, 0, 0], 1, undefined, outer);
        const inner = G([0, 0, 0], tunnel);
        M(ex.torus, toon(GOLD, 0.5), [0, 0, 0], [1.95, 1.95, 4], undefined, inner);
        M(innerBlades, toon('#ff7a2f', 0.4), [0, 0, 0], 1, undefined, inner);
        S(B.box, [0, 1, 0], '#3b4060', [0.5, 0.5, 0.5]);
        halo('#ff9a3c', 5.5, 0.6, [0, Y, 0]);
        const streakMat = glowMat('#ffd27a', 0.9);
        const streaks = Array.from({ length: 7 }, (_, i) => ({
          m: M(ex.box, streakMat, [0, 0, 0], [0.08, 0.08, 2.4], undefined, tunnel, false),
          y: Math.sin(i * 2.4) * 0.45,
          x: Math.cos(i * 2.4) * 0.45,
          off: i * 2.1,
        }));
        anim((t) => {
          outer.rotation.z = t * 2.2;
          inner.rotation.z = -t * 3.1;
          for (const s of streaks) {
            const z = -7 + ((t * 16 + s.off) % 14);
            s.m.position.set(s.x, s.y, z);
            s.m.scale.z = 2.4 * clamp((7 - Math.abs(z)) / 2, 0.05, 1);
          }
        });
        return 9;
      }

      case 'ath-summit': {
        // A royal gold crown hovering and turning around a beacon obelisk marked $293.
        S(B.box, [0, 0, 0], STONE, [3.4, 0.5, 3.4]);
        S(B.box, [0, 0.5, 0], '#e2d3b0', [2.6, 0.5, 2.6]);
        S(B.box, [0, 1, 0], '#f2e7cf', [1.2, 7, 1.2]);
        S(B2.litBox, [0, 3.6, 0.61], GOLD, [0.16, 4.2, 0.04]);
        S(B2.pyr, [0, 8, 0], GOLD, [0.95, 1.2, 0.95], [0, Math.PI / 4, 0]);
        plate('$293', GOLD, INDIGO, [0, 2.15, 0.62], 1.1);
        block(0, 0, 1.9, 9.2);
        const beacon = halo(GOLD, 5, 0.6, [0, 9.4, 0]);
        const crown = G([0, 5.2, 0]);
        const crownGold = toonOwn(GOLD, 0.4, { side: THREE.DoubleSide });
        M(ex.band, crownGold, [0, 0, 0], [1.7, 0.9, 1.7], undefined, crown);
        M(mergeParts(Array.from({ length: 8 }, (_, i): Part[] => {
          const a = (i / 8) * Math.PI * 2;
          return [
            [ex.horn, [Math.cos(a) * 1.7, 0.45, Math.sin(a) * 1.7], [0.32, 0.9, 0.32]],
            [ex.ball, [Math.cos(a) * 1.7, 1.42, Math.sin(a) * 1.7], 0.14],
          ];
        }).flat()), crownGold, [0, 0, 0], 1, undefined, crown);
        M(mergeParts(Array.from({ length: 8 }, (_, i): Part => {
          const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
          return [ex.ball, [Math.cos(a) * 1.76, 0, Math.sin(a) * 1.76], 0.18];
        })), toon(CORAL, 0.5), [0, 0, 0], 1, undefined, crown, false);
        anim((t) => {
          crown.rotation.y = t * 0.5;
          crown.position.y = 5.2 + Math.sin(t * 1.2 + ph) * 0.25;
          beacon.material.opacity = 0.45 + 0.25 * Math.sin(t * 2);
        });
        return 11.2;
      }

      case 'buidl-etfs': {
        // A white-stone Wall Street pediment, a bronze geometric bull charging out front and an amber
        // ticker scrolling overhead.
        S(B.box, [0, 0, -1.2], STONE, [7.4, 0.35, 3]);
        S(B.box, [0, 0.35, -1.2], '#f4ecd8', [6.8, 0.35, 2.6]);
        for (const x of [-2.7, -0.9, 0.9, 2.7]) {
          S(B.box, [x, 0.7, -1.2], '#f4ecd8', [0.9, 0.25, 0.9]);
          S(B.cyl10, [x, 0.95, -1.2], IVORY, [0.38, 3.75, 0.38]);
          S(B.box, [x, 4.7, -1.2], '#f4ecd8', [0.95, 0.3, 0.95]);
        }
        S(B.box, [0, 5, -1.2], '#f4ecd8', [7, 0.8, 2.2]);
        const ped = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-3.6, 0), new THREE.Vector2(3.6, 0), new THREE.Vector2(0, 1.5)]), { depth: 2, bevelEnabled: false }).translate(0, 0, -1);
        M(ped, toon(IVORY, 0.08), [0, 5.8, -1.2]);
        block(0, -1.2, 3.6, 7.3);
        const tick = makeTickerTexture(canvasTex);
        tick.wrapS = THREE.RepeatWrapping;
        const tickMat = new THREE.MeshBasicMaterial({ map: tick });
        M(ex.plane, tickMat, [0, 7.95, -1.18], [7.4, 0.62, 1], undefined, undefined, false);
        M(ex.plane, tickMat, [0, 7.95, -1.22], [7.4, 0.62, 1], [0, Math.PI, 0], undefined, false);
        for (const y of [7.58, 8.32]) S(B.box, [0, y, -1.2], GOLD, [7.6, 0.08, 0.14]);
        halo('#ffb347', 6, 0.22, [0, 7.95, -1]);
        S(B.box, [0, 0, 2], '#3b4060', [3.6, 0.3, 1.8], [0, 0.45, 0]);
        block(0, 2, 1.7, 2.8);
        const bull = G([0, 0.3, 2]);
        bull.rotation.y = 0.45;
        const bronze = toon('#b0773a', 0.15);
        M(mergeParts([
          [ex.box, [0, 1.55, 0], [2.4, 1.15, 1.15]],
          [ex.box, [0.55, 2.0, 0], [1.2, 0.85, 1.3], [0, 0, -0.2]],
          [ex.box, [-1.35, 1.85, 0], [0.1, 0.9, 0.1], [0, 0, 0.9]],
          ...[-1, 1].flatMap((sz): Part[] => [
            [ex.box, [0.85, 0.5, sz * 0.35], [0.3, 1.05, 0.3], [0, 0, -0.25]],
            [ex.box, [-0.85, 0.5, sz * 0.35], [0.3, 1.05, 0.3], [0, 0, 0.2]],
          ]),
        ]), bronze, [0, 0, 0], 1, undefined, bull);
        const bullHead = G([1.45, 1.75, 0], bull);
        M(mergeParts([[ex.box, [0.2, 0, 0], [0.75, 0.75, 0.75]], [ex.box, [0.55, -0.3, 0], [0.45, 0.42, 0.6]]]), bronze, [0, 0, 0], 1, undefined, bullHead);
        M(mergeParts([-1, 1].map((sz): Part => [ex.horn, [0.2, 0.3, sz * 0.4], [0.1, 0.65, 0.1], [sz * 0.9, 0, -0.4]])), toon(IVORY, 0.2), [0, 0, 0], 1, undefined, bullHead);
        anim((t) => {
          tick.offset.x = (t * 0.07) % 1;
          bullHead.rotation.z = -0.45 + Math.sin(t * 2 + ph) * 0.1;
        });
        return 10;
      }

      case 'solana-1-0': {
        // Two interlocking cores, emerald Agave and amber Firedancer, orbiting inside a white-and-glass
        // triumphal ring marked v1.0. The ring's arch is tall enough to walk under.
        S(B.box, [0, 0, 0], '#e2d3b0', [6.4, 0.3, 2]);
        for (const sx of [-1, 1]) {
          S(B.box, [sx * 2.6, 0.3, 0], STONE, [1.3, 1.6, 1.6]);
          block(sx * 2.6, 0, 1, 1.9);
        }
        plate('AGAVE', '#3fbf7f', null, [-2.6, 1.1, 0.82], 1.15);
        plate('FIREDANCER', '#ffb347', null, [2.6, 1.1, 0.82], 1.2);
        const C = 4.8;
        M(ex.torusFat, toon(IVORY, 0.2), [0, C, 0], [3.4, 3.4, 2]);
        block(0, 0, 1, 1.9);
        M(ex.torus, toon(GOLD, 0.45), [0, C, 0], [2.55, 2.55, 4], undefined, undefined, false);
        M(ex.disc, new THREE.MeshBasicMaterial({ color: SKY, transparent: true, opacity: 0.12, side: THREE.DoubleSide, depthWrite: false }), [0, C, 0], 2.5, undefined, undefined, false);
        S(B.box, [0, C + 3.95, 0], GOLD, [1.9, 0.75, 0.7]);
        plate('v1.0', INDIGO, null, [0, C + 4.33, 0.36], 1.5);
        plate('v1.0', INDIGO, null, [0, C + 4.33, -0.36], 1.5, undefined, [0, Math.PI, 0]);
        const orbit = (tiltX: number, tiltY: number, color: string, glow: string) => {
          const pivot = G([0, C, 0]);
          pivot.rotation.set(tiltX, tiltY, 0);
          M(ex.torus, glowShared(glow, 0.5), [0, 0, 0], [1.5, 1.5, 0.4], undefined, pivot, false);
          const spin = G([0, 0, 0], pivot);
          const core = M(ex.ball, toon(color, 0.7), [1.5, 0, 0], 0.6, undefined, spin);
          halo(glow, 2.6, 0.55, [1.5, 0, 0], spin);
          return { spin, core };
        };
        const agave = orbit(1.0, 0, '#3fbf7f', '#7fe0a8');
        const fire = orbit(-1.0, 0.7, '#ffb347', '#ffd27a');
        halo('#ffffff', 2.4, 0.5, [0, C, 0]);
        anim((t) => {
          agave.spin.rotation.z = t * 1.4;
          fire.spin.rotation.z = -t * 1.7 + 1.3;
          agave.core.rotation.y = t * 2;
          fire.core.rotation.y = -t * 2;
        });
        return 10.4;
      }

      default: {
        // An exhibit without its own sculpture yet: a gem over a plinth in its accent colour.
        S(B.cyl10, [0, -0.3, 0], STONE, [1.8, 1.5, 1.8]);
        S(B.cyl10, [0, 1.2, 0], GOLD, [2, 0.22, 2]);
        block(0, 0, 1.9, 1.5);
        const gem = M(ex.gem, toon(k.color, 0.45), [0, 4.4, 0], 1.1);
        anim((t) => {
          gem.position.y = 4.4 + Math.sin(t * 1.3 + ph) * 0.4;
          gem.rotation.y = t * 1.2 + ph;
        });
        return 7;
      }
    }
  };

  const ringColors: THREE.Color[] = [];
  const ringIdle = new THREE.Color('#d9d2ea');
  const ringGold = new THREE.Color(GOLD);
  const ringMix = new Float32Array(exhibits.length);
  const ringTarget = new Float32Array(exhibits.length);
  const ringMesh = new THREE.InstancedMesh(
    new THREE.RingGeometry(EXHIBIT_R - 0.75, EXHIBIT_R - 0.25, 56).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false }),
    Math.max(1, exhibits.length),
  );
  ringMesh.count = exhibits.length;
  ringMesh.renderOrder = 1;
  const proxyGeo = base(new THREE.CylinderGeometry(EXHIBIT_R - 0.5, EXHIBIT_R - 0.5, 11, 12));
  const proxyMat = new THREE.MeshBasicMaterial({ visible: false });
  const proxies: THREE.Mesh[] = [];
  /** Each sculpture's animation, run only while the camera is near it. */
  const sculptAnims: Array<{ x: number; d: number; fns: Array<(t: number, dt: number) => void> }> = [];

  exhibits.forEach((e, i) => {
    const y0 = groundY(e.x, e.d);
    const top = y0 + 0.15;
    const c = Math.cos(e.yaw);
    const s = Math.sin(e.yaw);
    /** Local (+z faces the trail) to world. */
    const W = (lx: number, ly: number, lz: number) => ({ x: e.x + lx * c + lz * s, y: top + ly, z: -e.d - lx * s + lz * c });
    // The plaza: a low stone disc with a gold lip, stepped onto without a jump.
    put(B.terrace, P(e.x, y0 - 2, e.d), '#e9dcc0', [EXHIBIT_R, 2.15, EXHIBIT_R]);
    put(B.terrace, P(e.x, y0 - 2.05, e.d), GOLD, [EXHIBIT_R + 0.3, 2.1, EXHIBIT_R + 0.3]);
    solid(e.x, e.d, EXHIBIT_R, top, true);
    dummy.position.set(e.x, top + 0.03, -e.d);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    ringMesh.setMatrixAt(i, dummy.matrix);
    ringColors.push(ringIdle.clone());
    ringMesh.setColorAt(i, ringColors[i]);

    const g = new THREE.Group();
    g.position.set(e.x, top, -e.d);
    g.rotation.y = e.yaw;
    const fns: Array<(t: number, dt: number) => void> = [];
    const kit: Kit = {
      g,
      ph: i * 1.7,
      color: e.color,
      side: e.side,
      S: (b, l, color, sc, rot = [0, 0, 0]) => put(b, W(l[0], l[1], l[2]), color, sc, [rot[0], e.yaw + rot[1], rot[2]]),
      M: (geo, mat, l = [0, 0, 0], sc = 1, rot = [0, 0, 0], parent = g, cast = true) => {
        const m = new THREE.Mesh(geo, mat);
        m.position.set(l[0], l[1], l[2]);
        if (typeof sc === 'number') m.scale.setScalar(sc);
        else m.scale.set(sc[0], sc[1], sc[2]);
        m.rotation.set(rot[0], rot[1], rot[2]);
        if (cast) shadowed(m, true, true);
        parent.add(m);
        return m;
      },
      G: (l = [0, 0, 0], parent = g) => {
        const gg = new THREE.Group();
        gg.position.set(l[0], l[1], l[2]);
        parent.add(gg);
        return gg;
      },
      halo: (color, size, opacity, l, parent = g) => {
        const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
        sp.scale.setScalar(size);
        sp.position.set(l[0], l[1], l[2]);
        parent.add(sp);
        return sp;
      },
      plate: (text, fg, bg, l, width, parent = g, rot = [0, 0, 0]) => {
        const { mat, aspect } = textMat(text, fg, bg);
        const m = new THREE.Mesh(ex.plane, mat);
        m.position.set(l[0], l[1], l[2]);
        m.rotation.set(rot[0], rot[1], rot[2]);
        m.scale.set(width, width * aspect, 1);
        parent.add(m);
        return m;
      },
      block: (lx, lz, r, h, stand = false) => {
        const w = W(lx, 0, lz);
        solid(w.x, -w.z, r, top + h, stand);
      },
      anim: (fn) => fns.push(fn),
    };
    const plateY = buildExhibitSculpture(e.id, kit);
    if (fns.length) sculptAnims.push({ x: e.x, d: e.d, fns });
    scene.add(g);
    addLabel(`ex-${e.id}`, e.label, new THREE.Vector3(e.x, top + plateY, -e.d), e.d, { x: e.x, dot: e.color });

    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.position.set(e.x, top, -e.d);
    proxy.userData.id = e.id;
    proxy.updateMatrixWorld(true);
    proxies.push(proxy);
  });
  toAnimate((t, dt) => {
    const camX = camera.position.x;
    const camD = -camera.position.z;
    for (const a of sculptAnims) {
      if (Math.abs(a.d - camD) > SCULPT_ANIM_R || Math.hypot(a.x - camX, a.d - camD) > SCULPT_ANIM_R) continue;
      for (const fn of a.fns) fn(t, dt);
    }
  });
  void document.fonts?.load('800 50px Outfit').then(() => {
    if (fontsAlive) textRedraws.forEach((f) => f());
  });
  if (ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
  ringMesh.computeBoundingSphere();
  scene.add(ringMesh);
  // Inspected exhibits' rings warm to gold over about a second.
  toAnimate((_t, dt) => {
    let dirty = false;
    for (let i = 0; i < exhibits.length; i++) {
      const goal = ringTarget[i];
      if (ringMix[i] === goal) continue;
      ringMix[i] = Math.abs(goal - ringMix[i]) < 0.01 ? goal : ringMix[i] + (goal - ringMix[i]) * damp(3, dt);
      ringColors[i].copy(ringIdle).lerp(ringGold, ringMix[i]);
      ringMesh.setColorAt(i, ringColors[i]);
      dirty = true;
    }
    if (dirty && ringMesh.instanceColor) ringMesh.instanceColor.needsUpdate = true;
  });

  // Filler along the whole valley: boulders, bushes and trees in each era's colours.
  {
    const r = rng(9001);
    for (let d = D_MIN - 30; d < TRAIL_LEN + 70; d += 3.1) {
      const { a } = eraBlend(eras, d);
      const id = eras[a].id;
      const barren = id === 'hadean' || id === 'asteroid';
      for (const side of [-1, 1]) {
        if (r() > 0.78) continue;
        const far = r() < 0.3;
        const rel = side * (far ? 50 + r() * 34 : 9 + r() * 38);
        const dd = d + r() * 3;
        const x = cx(dd) + rel;
        if (!isClear(x, dd, 2.5)) continue;
        const y = groundY(x, dd);
        const pal = palettes[a];
        const kind = r();
        if (kind < 0.36 || (barren && kind < 0.75)) {
          boulder(x, dd, 0.8 + r() * 1.6, tmpA.copy(pal.ground[3]).lerp(tmpB.set(SHADE), 0.25), r);
        } else if (kind < 0.62) {
          const s = 0.9 + r() * 1.1;
          put(B.blob, P(x, y + s * 0.3, dd), tmpA.copy(pal.ground[2]).lerp(tmpB.copy(pal.ground[1]), r()), [s * 1.3, s, s * 1.3]);
        } else if (barren) {
          const h = 2 + r() * 4;
          put(B.crystal, P(x, y - 0.3, dd), r() > 0.5 ? CORAL : '#ffb52a', [0.4 + r() * 0.4, h, 0.4 + r() * 0.4], [(r() - 0.5) * 0.5, r() * 6, (r() - 0.5) * 0.5]);
        } else {
          const h = 1.6 + r() * 1.4;
          const w = 1.6 + r() * 1.2;
          put(B.taper, P(x, y - 0.2, dd), '#6a4a32', [0.28, h, 0.28]);
          const leaf = tmpA.copy(pal.ground[2]).lerp(tmpB.set('#3f8f5a'), 0.45);
          put(B.cone, P(x, y + h - 0.4, dd), leaf, [w, w * 1.9, w]);
          put(B.cone, P(x, y + h + w * 1.1, dd), tmpB.copy(leaf).multiplyScalar(1.12), [w * 0.72, w * 1.5, w * 0.72]);
          solid(x, dd, 0.45, y + h + 3, false);
        }
      }
    }
  }

  // Build every batch into one InstancedMesh.
  let instanceCount = 0;
  for (const b of batches) {
    if (!b.m.length) continue;
    const mesh = new THREE.InstancedMesh(b.geo, b.mat, b.m.length);
    b.m.forEach((m, i) => {
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, b.c[i]);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
    shadowed(mesh, b.cast, b.mat !== glowAdd && b.mat !== lit);
    scene.add(mesh);
    instanceCount += b.m.length;
  }
  colliders.sort((p, q) => p.d - q.d);
  maxR = colliders.reduce((m, c) => Math.max(m, c.r), 0);

  // ---- the gecko ----
  const gecko = buildGecko(ramp, lite);
  scene.add(gecko.root);
  const blobMat = new THREE.MeshBasicMaterial({ color: '#1a1030', map: dotTex, transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const blob = new THREE.Mesh(new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2), blobMat);
  blob.renderOrder = 1;
  scene.add(blob);

  // Dust puffs (jump, landing, sprint footfalls) and sprint sparkles.
  const DUST = 36;
  const dustMat = new THREE.MeshToonMaterial({ color: '#f3e6cf', gradientMap: ramp, transparent: true, opacity: 0.78, depthWrite: false });
  const dustMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.5, 0), dustMat, DUST);
  dustMesh.frustumCulled = false;
  const dust = Array.from({ length: DUST }, () => ({ x: 0, y: -999, z: 0, vx: 0, vy: 0, vz: 0, life: 0, max: 1, s: 1 }));
  let dustNext = 0;
  const zeroM = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < DUST; i++) dustMesh.setMatrixAt(i, zeroM);
  scene.add(dustMesh);
  const puff = (n: number, x: number, y: number, z: number, power: number) => {
    for (let i = 0; i < n; i++) {
      const p = dust[dustNext];
      dustNext = (dustNext + 1) % DUST;
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5;
      const sp = (2 + Math.random() * 2.5) * power;
      Object.assign(p, { x, y: y + 0.15, z, vx: Math.cos(a) * sp, vy: 0.6 + Math.random() * 1.4 * power, vz: Math.sin(a) * sp, life: 0, max: 0.45 + Math.random() * 0.35, s: (0.5 + Math.random() * 0.5) * (0.6 + power * 0.5) });
    }
  };
  const SPARKS = 48;
  const sparkPos = new Float32Array(SPARKS * 3).fill(-9999);
  const sparkLife = new Float32Array(SPARKS);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
  const sparkMat = new THREE.PointsMaterial({ size: 0.5, map: dotTex, color: GOLD, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const sparks = new THREE.Points(sparkGeo, sparkMat);
  sparks.frustumCulled = false;
  scene.add(sparks);
  let sparkNext = 0;

  // ---- player state ----
  const startD = clamp(input.startD, D_MIN, D_MAX);
  let px = cx(startD);
  let pd = startD;
  let py = restAt(px, pd);
  let vx = 0;
  let vd = 0;
  let vy = 0;
  let grounded = true;
  let lastGroundedAt = performance.now();
  let jumpAt = -1e9;
  let heading = trailHeading(startD);
  let bank = 0;
  let stride = 0;
  let squash = 0;
  let squashV = 0;
  let sprintT = 0;
  let nextBlink = 2;
  let blinkT = 0;
  let footSide = 0;
  // Camera state: yaw/pitch targets (input) and smoothed values; boom length; pivot.
  let camYawT = heading;
  let camYaw = heading;
  let camPitchT = PITCH_3RD;
  let camPitch = PITCH_3RD;
  let distT = CAM_DEFAULT;
  let dist = CAM_DEFAULT;
  let boom = CAM_DEFAULT;
  const pivot = new THREE.Vector3(px, py + 1.4, -pd);
  let firstPerson = false;
  let auto = false;
  let paused = false;
  let moved = 0;
  let firstMoveSent = false;
  let lastLookAt = 0;
  let glide: {
    t0: number;
    duration: number;
    from: { x: number; d: number; y: number; heading: number; yaw: number; pitch: number; dist: number };
    to: { x: number; d: number; y: number; heading: number; yaw: number; pitch: number; dist: number };
    arc: number;
  } | null = null;
  const stick = { x: 0, y: 0 };
  const keys = new Set<string>();

  const markMoved = () => {
    if (!firstMoveSent) {
      firstMoveSent = true;
      cb.onFirstMove();
    }
  };
  const setAutoState = (on: boolean) => {
    if (on && pd >= TRAIL_LEN - 1) {
      // From today, the run starts over.
      pd = 0;
      px = cx(0);
      py = restAt(px, pd);
    }
    if (on === auto) return;
    auto = on;
    if (on) {
      glide = null;
      markMoved();
    }
    cb.onAuto(on);
  };
  const setFP = (on: boolean) => {
    distT = on ? 0 : CAM_DEFAULT;
    camPitchT = on ? 0.04 : PITCH_3RD;
  };
  const queueJump = () => {
    if (paused) return;
    jumpAt = performance.now();
    if (auto) setAutoState(false);
  };

  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
  /** The exhibit within INSPECT_R of the gecko, if any. */
  let nearId: string | null = null;
  const isTyping = (t: EventTarget | null) => {
    const el = t as HTMLElement | null;
    return !!el && (el.isContentEditable || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT');
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (paused || e.altKey || e.ctrlKey || e.metaKey || isTyping(e.target)) return;
    if (MOVE_CODES.has(e.code)) {
      e.preventDefault();
      if (!e.repeat) keys.add(e.code);
      return;
    }
    if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      keys.add('Shift');
      return;
    }
    if (e.code === 'Space') {
      if ((e.target as HTMLElement | null)?.tagName === 'BUTTON') return; // a focused button owns Space
      e.preventDefault();
      if (!e.repeat) queueJump();
      return;
    }
    if (e.repeat) return;
    if (e.code === 'KeyE') {
      if (nearId) {
        e.preventDefault();
        cb.onInspect(nearId);
      }
      return;
    }
    if (e.code === 'KeyG') setAutoState(!auto);
    else if (e.code === 'KeyV') setFP(!firstPerson);
    else if (e.code === 'KeyL') lockPointer();
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code === 'ShiftLeft' || e.code === 'ShiftRight' ? 'Shift' : e.code);
  };
  const onBlur = () => {
    keys.clear();
    stick.x = 0;
    stick.y = 0;
    dragId = null;
  };
  const lockPointer = () => {
    try {
      const r = canvas.requestPointerLock?.() as unknown;
      if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => {});
    } catch {
      // Pointer lock is optional (unsupported frames, headless).
    }
  };
  const locked = () => document.pointerLockElement === canvas;
  const setPaused = (p: boolean) => {
    paused = p;
    if (!p) return;
    keys.clear();
    stick.x = stick.y = 0;
    vx = vd = 0;
    jumpAt = -1e9;
    if (auto) setAutoState(false);
    if (locked()) document.exitPointerLock();
  };
  let lastPX = 0;
  let lastPY = 0;
  let downX = 0;
  let downY = 0;
  let dragId: number | null = null;
  const look = (dx: number, dy: number) => {
    camYawT -= dx * LOOK_K;
    camPitchT += dy * LOOK_K * 0.8;
    lastLookAt = performance.now();
  };
  // Click / tap to inspect: a ray against each exhibit's invisible hit cylinder.
  const raycaster = new THREE.Raycaster();
  raycaster.far = CLICK_RANGE;
  const ndc = new THREE.Vector2();
  /** Inspect the exhibit under the screen point (NDC), if one is in range. */
  const pick = (nx: number, ny: number) => {
    ndc.set(nx, ny);
    raycaster.setFromCamera(ndc, camera);
    const hit = raycaster.intersectObjects(proxies, false)[0];
    if (!hit) return false;
    cb.onInspect(hit.object.userData.id as string);
    return true;
  };
  const pickAt = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    return pick(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
  };
  const onPointerDown = (e: PointerEvent) => {
    if (paused) return;
    if (locked()) {
      // Free look: the reticle at the centre picks.
      if (e.button === 0) pick(0, 0);
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragId = e.pointerId;
    lastPX = downX = e.clientX;
    lastPY = downY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (locked()) {
      if (!paused) look(e.movementX, e.movementY);
      return;
    }
    if (e.pointerId !== dragId || paused) return;
    look(e.clientX - lastPX, e.clientY - lastPY);
    lastPX = e.clientX;
    lastPY = e.clientY;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== dragId) return;
    dragId = null;
    canvas.releasePointerCapture?.(e.pointerId);
    // A click or tap without a drag inspects the exhibit under it; otherwise a mouse click locks the
    // pointer for free look, like a game.
    if (e.type !== 'pointerup' || paused || Math.hypot(e.clientX - downX, e.clientY - downY) >= (e.pointerType === 'mouse' ? 4 : 10)) return;
    if (pickAt(e)) return;
    if (e.pointerType === 'mouse') lockPointer();
  };
  const onWheel = (e: WheelEvent) => {
    if (paused) return;
    e.preventDefault();
    const k = Math.exp(e.deltaY * (e.ctrlKey ? 0.01 : 0.0016));
    if (distT === 0) {
      if (e.deltaY > 0) {
        setFP(false);
        distT = 3;
      }
      return;
    }
    distT = clamp(distT * k, CAM_MIN * 0.9, CAM_MAX);
    if (distT < CAM_MIN) setFP(true);
  };
  const onLockChange = () => cb.onLock(locked());
  let disposed = false;
  const onContextLost = (e: Event) => {
    e.preventDefault();
    if (!disposed) cb.onContextLost();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  document.addEventListener('pointerlockchange', onLockChange);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('wheel', onWheel, { passive: false });
  canvas.addEventListener('webglcontextlost', onContextLost);

  let baseFov = 60;
  const resize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // A tall phone frame widens its vertical field so the world still reads.
    baseFov = w < h ? 72 : 60;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // ---- the frame loop ----
  const clock = { last: performance.now(), t: 0, tickAt: 0 };
  let currentMode: ParticleMode | null = null;
  const sunDir = new THREE.Vector3();
  const lightX = new THREE.Vector3();
  const lightY = new THREE.Vector3();
  const UP = new THREE.Vector3(0, 1, 0);
  const gatewayOnScreen = new THREE.Vector3();
  let sunEl = mood(eras[0].id).sunEl;
  let raf = 0;

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - clock.last) / 1000));
    clock.last = now;
    clock.t += dt;

    // ---- input ----
    const has = (c: string) => keys.has(c);
    let f = paused ? 0 : (has('KeyW') || has('ArrowUp') ? 1 : 0) - (has('KeyS') || has('ArrowDown') ? 1 : 0) + stick.y;
    let s = paused ? 0 : (has('KeyD') || has('ArrowRight') ? 1 : 0) - (has('KeyA') || has('ArrowLeft') ? 1 : 0) + stick.x;
    const wishLen = Math.hypot(f, s);
    if (wishLen > 1) {
      f /= wishLen;
      s /= wishLen;
    }
    if (wishLen > 0.05) {
      if (auto) setAutoState(false);
      glide = null;
    }
    const sprinting = has('Shift') && wishLen > 0.2 && !paused;

    // ---- movement ----
    const prevX = px;
    const prevD = pd;
    const wasGrounded = grounded;
    if (glide) {
      const p = clamp((now - glide.t0) / glide.duration, 0, 1);
      const e = easeInOutCubic(p);
      const A = glide.from;
      const Z = glide.to;
      px = A.x + (Z.x - A.x) * e;
      pd = A.d + (Z.d - A.d) * e;
      py = A.y + (Z.y - A.y) * e + Math.sin(Math.PI * p) * glide.arc;
      heading = A.heading + wrapPi(Z.heading - A.heading) * e;
      camYaw = camYawT = A.yaw + wrapPi(Z.yaw - A.yaw) * e;
      camPitch = camPitchT = A.pitch + (Z.pitch - A.pitch) * e;
      if (!firstPerson) distT = A.dist + (Z.dist - A.dist) * e;
      vx = vd = vy = 0;
      grounded = false;
      if (p >= 1) {
        glide = null;
        py = restAt(px, pd);
        grounded = true;
        lastGroundedAt = now;
        puff(8, px, py, -pd, 0.7);
        squash = 0.22;
      }
    } else if (!paused) {
      let tvx = 0;
      let tvd = 0;
      if (auto && !paused) {
        // Run along the trail, easing back to the centre from wherever you stand.
        const ahead = pd + 6;
        const tx = cx(ahead) - px;
        const td = ahead - pd;
        const n = Math.hypot(tx, td) || 1;
        tvx = (tx / n) * AUTO_SPEED;
        tvd = (td / n) * AUTO_SPEED;
        if (now - lastLookAt > 1600) camYawT += wrapPi(trailHeading(pd) - camYawT) * damp(1.4, dt);
        if (pd >= TRAIL_LEN) setAutoState(false);
      } else if (wishLen > 0.05) {
        // Camera-relative: forward is where the camera faces.
        const fx = -Math.sin(camYaw);
        const fd = Math.cos(camYaw);
        const speed = sprinting ? SPRINT : RUN;
        tvx = (fx * f + fd * s) * speed;
        tvd = (fd * f - fx * s) * speed;
        // Slope adaptation: slower uphill, a touch quicker downhill.
        const n = Math.hypot(tvx, tvd);
        if (n > 0 && grounded) {
          const rise = groundY(px + (tvx / n) * 1.2, pd + (tvd / n) * 1.2) - groundY(px, pd);
          const k = clamp(1 - (rise / 1.2) * 0.55, 0.6, 1.12);
          tvx *= k;
          tvd *= k;
        }
      }
      const accel = wishLen > 0.05 || (auto && !paused) ? ACCEL : DECEL;
      const k = damp(grounded ? accel : accel * 0.35, dt);
      vx += (tvx - vx) * k;
      vd += (tvd - vd) * k;

      // Jump: buffered presses, coyote time after leaving a ledge.
      if (now - jumpAt < BUFFER_MS && (grounded || now - lastGroundedAt < COYOTE_MS) && vy <= 0.01) {
        vy = JUMP_V;
        grounded = false;
        jumpAt = -1e9;
        lastGroundedAt = -1e9;
        squash = -0.24;
        squashV = 0;
        puff(6, px, py, -pd, 0.6);
        markMoved();
      }

      let nx = px + vx * dt;
      let nd = pd + vd * dt;
      // Solid props push the gecko out; standable ones it is above or can step onto are ignored.
      for (const c of colliders) {
        if (c.d - maxR > nd + BODY_R) break;
        if (c.d + c.r < nd - BODY_R) continue;
        if (c.stand && c.top <= py + STEP) continue;
        const dx = nx - c.x;
        const dz = nd - c.d;
        const dist2 = Math.hypot(dx, dz);
        const min = c.r + BODY_R;
        if (dist2 < min && dist2 > 1e-4) {
          nx = c.x + (dx / dist2) * min;
          nd = c.d + (dz / dist2) * min;
          const vn = (vx * dx + vd * dz) / dist2;
          if (vn < 0) {
            vx -= (vn * dx) / dist2;
            vd -= (vn * dz) / dist2;
          }
        }
      }
      // Soft hillside bounds: the valley is ±ROAM wide around the trail.
      const rel = nx - cx(nd);
      if (Math.abs(rel) > ROAM - 4) {
        const over = (Math.abs(rel) - (ROAM - 4)) / 4;
        const out = Math.sign(rel);
        if (vx * out > 0) vx *= 1 - clamp(over, 0, 1);
        if (Math.abs(rel) > ROAM) nx = cx(nd) + out * ROAM;
      }
      nd = clamp(nd, D_MIN, D_MAX);
      px = nx;
      pd = nd;

      // Vertical: gravity, step-ups, landings.
      const floor = floorAt(px, pd, py);
      if (grounded) {
        if (floor - py <= STEP && py - floor < 0.6) py = floor;
        else grounded = false;
      }
      if (!grounded) {
        vy -= GRAVITY * dt;
        py += vy * dt;
        if (py <= floor && vy <= 0) {
          const impact = clamp(-vy / 22, 0, 1);
          py = floor;
          grounded = true;
          if (impact > 0.25) {
            squash = 0.32 * impact;
            squashV = 0;
            puff(Math.round(6 + impact * 8), px, py, -pd, 0.6 + impact * 0.7);
          }
          vy = 0;
        }
      }
      if (grounded) {
        lastGroundedAt = now;
        vy = 0;
      }
      if (cb.onReachEnd) {
        const before = gatewayDepth(prevX, prevD);
        const after = gatewayDepth(px, pd);
        if (before > gatewayExitDepth && after <= gatewayExitDepth) {
          const fraction = (before - gatewayExitDepth) / (before - after);
          const dx = prevX + (px - prevX) * fraction - gateway.position.x;
          const dd = prevD + (pd - prevD) * fraction - GATEWAY_D;
          if (Math.abs(dx * archCos + dd * archSin) < gatewayHalfWidth) {
            setPaused(true);
            cb.onReachEnd();
          }
        }
      }
    }

    const step = Math.hypot(px - prevX, pd - prevD);
    const speedH = dt > 0 ? step / dt : 0;
    moved += step;
    if (moved > 1) markMoved();

    // ---- gecko pose ----
    const runN = clamp(speedH / RUN, 0, 1.8);
    if (speedH > 0.6 && !glide) {
      const target = firstPerson ? camYaw : Math.atan2(-(px - prevX), pd - prevD);
      const diff = wrapPi(target - heading);
      heading = wrapPi(heading + diff * damp(12, dt));
      bank += (clamp(diff * 0.9, -0.35, 0.35) * Math.min(1, runN) - bank) * damp(8, dt);
    } else {
      if (firstPerson && !glide) heading = wrapPi(heading + wrapPi(camYaw - heading) * damp(10, dt));
      bank += -bank * damp(6, dt);
    }
    sprintT += ((sprinting && speedH > RUN * 1.1 ? 1 : 0) - sprintT) * damp(5, dt);
    const prevStride = stride;
    // Advance the gait by ground distance and lengthen each stride as the gecko sprints.
    if (grounded && wasGrounded) stride += step * (0.84 - sprintT * 0.14);
    // Squash and stretch: a damped spring back to 1.
    squashV += (-squash * 170 - squashV * 13) * dt;
    squash += squashV * dt;
    if (grounded && runN > 0.2 && Math.floor(prevStride / Math.PI) !== Math.floor(stride / Math.PI)) {
      footSide ^= 1;
      if (sprintT > 0.5) puff(1, px + Math.cos(heading) * (footSide ? 0.4 : -0.4), py, -pd + Math.sin(heading) * 0.4, 0.35);
    }
    nextBlink -= dt;
    if (nextBlink <= 0) {
      blinkT = 0.14;
      nextBlink = 2.2 + Math.random() * 3.2;
    }
    blinkT = Math.max(0, blinkT - dt);
    gecko.pose({
      t: clock.t,
      stride,
      run: Math.min(1, runN),
      sprint: sprintT,
      air: grounded ? 0 : clamp(vy / JUMP_V, -1, 1),
      airborne: !grounded,
      gliding: !!glide,
      bank,
      squash,
      blink: blinkT > 0,
    });
    gecko.root.position.set(px, py, -pd);
    gecko.root.rotation.y = heading;

    const ground = groundY(px, pd);
    const floorHere = grounded ? py : Math.max(ground, floorAt(px, pd, py));
    const air = Math.max(0, py - floorHere);
    blob.position.set(px, floorHere + 0.04, -pd);
    blob.scale.setScalar(GECKO_SCALE * (1.25 - Math.min(0.5, air * 0.08)));
    blobMat.opacity = 0.38 * (1 - Math.min(0.7, air * 0.12)) * gecko.opacity;

    // ---- camera ----
    if (!glide) {
      camYaw += wrapPi(camYawT - camYaw) * damp(16, dt);
      camPitchT = clamp(camPitchT, distT === 0 ? -0.95 : -0.28, distT === 0 ? 1.0 : 1.15);
      camPitch += (camPitchT - camPitch) * damp(16, dt);
    }
    dist += (distT - dist) * damp(7, dt);
    const fpT = smoothstep(CAM_MIN + 0.8, CAM_MIN * 0.4, dist);
    const fpNow = distT === 0;
    if (fpNow !== firstPerson) {
      firstPerson = fpNow;
      cb.onView(firstPerson);
    }
    gecko.setOpacity(1 - smoothstep(CAM_MIN + 1.6, CAM_MIN, dist));
    // Spring-damped pivot: shoulder height, a little ahead of the gecko; the eyes in first person.
    const S = GECKO_SCALE;
    const hx = -Math.sin(heading);
    const hz = -Math.cos(heading);
    const tx3 = px + hx * 1.1;
    const ty3 = py + 1.45 * S;
    const tz3 = -pd + hz * 1.1;
    const txF = px + hx * 0.75 * S;
    const tyF = py + 1.05 * S;
    const tzF = -pd + hz * 0.75 * S;
    tmpV.set(tx3 + (txF - tx3) * fpT, ty3 + (tyF - ty3) * fpT, tz3 + (tzF - tz3) * fpT);
    pivot.lerp(tmpV, glide || fpT > 0.5 ? 1 : damp(14, dt));
    pivot.y = Math.max(pivot.y, tmpV.y - 0.8);
    const cp = Math.cos(camPitch);
    const lx = -Math.sin(camYaw) * cp;
    const ly = -Math.sin(camPitch);
    const lz = -Math.cos(camYaw) * cp;
    // Camera collision: shorten the boom where the terrain rises behind the gecko.
    let clear = dist;
    for (let i = 1; i <= 10 && dist > 0.5; i++) {
      const sDist = (dist * i) / 10;
      const qx = pivot.x - lx * sDist;
      const qy = pivot.y - ly * sDist;
      const qz = pivot.z - lz * sDist;
      if (qy < groundY(qx, -qz) + 0.45) {
        clear = Math.max(0.5, sDist - dist / 10);
        break;
      }
    }
    boom += (Math.min(dist, clear) - boom) * damp(clear < boom ? 22 : 4, dt);
    if (boom > dist) boom = dist;
    camera.position.set(pivot.x - lx * boom, pivot.y - ly * boom, pivot.z - lz * boom);
    camera.position.y = Math.max(camera.position.y, groundY(camera.position.x, -camera.position.z) + 0.35);
    camera.rotation.set(-(camPitch - VIEW_LIFT * (1 - fpT)), camYaw, 0);
    const fov = baseFov + sprintT * 7;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    // ---- era look: sky, fog, lights, sun, ranges, particles ----
    const { a, b, t } = eraBlend(eras, pd);
    const pa = palettes[a];
    const pb = palettes[b];
    const mix = (pick: (p: EraColors) => THREE.Color, out: THREE.Color) => out.copy(pick(pa)).lerp(pick(pb), t);
    mix((p) => p.sky[0], skyUniforms.uTop.value);
    mix((p) => p.sky[1], skyUniforms.uMid.value);
    mix((p) => p.sky[2], skyUniforms.uHorizon.value);
    mix((p) => p.glow, skyUniforms.uGlow.value);
    const fogColor = (scene.fog as THREE.FogExp2).color;
    fogColor.copy(skyUniforms.uHorizon.value).lerp(skyUniforms.uMid.value, 0.3);
    renderer.setClearColor(fogColor);
    hemi.color.copy(skyUniforms.uMid.value).lerp(tmpA.set(IVORY), 0.45);
    mix((p) => p.ground[4], hemi.groundColor).lerp(tmpA.set(SHADE), 0.55);
    mix((p) => p.glow, key.color).lerp(tmpA.set(SUNLIGHT), 0.6);
    sunMat.color.copy(skyUniforms.uGlow.value).lerp(tmpA.set(SUNLIGHT), 0.3);
    sunHaloMat.color.copy(skyUniforms.uGlow.value);
    sunHalo2Mat.color.copy(skyUniforms.uGlow.value);
    mix((p) => p.far, farMat.color).lerp(skyUniforms.uHorizon.value, 0.5);
    mix((p) => p.mid, midMat.color).lerp(skyUniforms.uHorizon.value, 0.28);
    cloudMat.color.set('#fff7ec').lerp(skyUniforms.uHorizon.value, 0.25);
    cloudMat.emissive.copy(skyUniforms.uGlow.value).multiplyScalar(0.5);

    const nearCrater = craters.some((c) => Math.abs(pd - c.d) < 46);
    const modeNow = nearCrater ? 'embers' : mood(eras[t < 0.5 ? a : b].id).particles;
    if (modeNow !== currentMode) {
      currentMode = modeNow;
      setParticleMode(modeNow);
    }
    const elTarget = mood(eras[a].id).sunEl + (mood(eras[b].id).sunEl - mood(eras[a].id).sunEl) * t;
    sunEl += (elTarget - sunEl) * damp(2, dt);
    const el = (sunEl * Math.PI) / 180;
    sunDir.set(0.72 * Math.cos(el), Math.sin(el), -0.7 * Math.cos(el)).normalize();
    skyUniforms.uSunDir.value.copy(sunDir);
    sky.position.copy(camera.position);
    sun.position.copy(camera.position).addScaledVector(sunDir, 1400);
    sun.lookAt(camera.position);
    ranges.position.set(camera.position.x, trailH(pd) - 20, camera.position.z);
    // The shadow frustum follows the gecko, snapped to whole shadow texels so edges never shimmer.
    lightX.crossVectors(UP, sunDir).normalize();
    lightY.crossVectors(sunDir, lightX);
    tmpV.set(px + hx * 12, py, -pd + hz * 12);
    const u = Math.round(tmpV.dot(lightX) / SHADOW_TEXEL) * SHADOW_TEXEL;
    const v = Math.round(tmpV.dot(lightY) / SHADOW_TEXEL) * SHADOW_TEXEL;
    const w = tmpV.dot(sunDir);
    key.target.position.copy(lightX).multiplyScalar(u).addScaledVector(lightY, v).addScaledVector(sunDir, w);
    key.position.copy(key.target.position).addScaledVector(sunDir, 200);
    rim.target.position.copy(pivot);
    rim.position.copy(pivot).add(tmpV.set(-sunDir.x * 60, 40, -sunDir.z * 60));

    // Particles wrap in a box around the camera.
    for (let i = 0; i < PCOUNT; i++) {
      const k = i * 3;
      let qx = pPos[k] + pVel[k] * dt;
      let qy = pPos[k + 1] + pVel[k + 1] * dt;
      let qz = pPos[k + 2] + pVel[k + 2] * dt;
      if (pMode === 'bubbles') qx += Math.sin(clock.t * 1.3 + i) * 0.01;
      const rx = qx - camera.position.x;
      const rz = qz - camera.position.z;
      if (rx > 70) qx -= 140;
      else if (rx < -70) qx += 140;
      if (rz > 90) qz -= 180;
      else if (rz < -90) qz += 180;
      const top = pMode === 'stars' ? 90 : 42;
      const floorY = pMode === 'stars' ? 22 : -6;
      const ry = qy - camera.position.y;
      if (ry > top) qy -= top - floorY;
      else if (ry < floorY) qy += top - floorY;
      pPos[k] = qx;
      pPos[k + 1] = qy;
      pPos[k + 2] = qz;
    }
    pGeo.attributes.position.needsUpdate = true;

    // Clouds drift east and wrap around the player.
    for (let i = 0; i < CLOUDS; i++) {
      const c = clouds[i];
      c.x += c.v * dt;
      if (c.x - px > 320) c.x -= 640;
      else if (c.x - px < -320) c.x += 640;
      if (c.d - pd > 410) c.d -= 820;
      else if (c.d - pd < -410) c.d += 820;
      for (let k = 0; k < PUFFS; k++) {
        const q = c.puffs[k];
        cloudDummy.position.set(c.x + q.ox * c.s, c.y + q.oy * c.s, -c.d + q.oz * c.s);
        cloudDummy.rotation.set(0, q.spin, 0);
        cloudDummy.scale.set(q.r * c.s, q.r * c.s * 0.62, q.r * c.s * 0.9);
        cloudDummy.updateMatrix();
        cloudMesh.setMatrixAt(i * PUFFS + k, cloudDummy.matrix);
      }
    }
    cloudMesh.instanceMatrix.needsUpdate = true;

    // Dust puffs and sprint sparkles.
    for (let i = 0; i < DUST; i++) {
      const p = dust[i];
      if (p.life >= p.max) continue;
      p.life += dt;
      const q = p.life / p.max;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 1 - damp(4, dt);
      p.vz *= 1 - damp(4, dt);
      const sc = q >= 1 ? 0 : p.s * Math.sin(Math.PI * Math.min(1, q * 1.4)) * (1 - q * 0.5);
      cloudDummy.position.set(p.x, p.y, p.z);
      cloudDummy.rotation.set(q * 2, q * 3, 0);
      cloudDummy.scale.setScalar(sc);
      cloudDummy.updateMatrix();
      dustMesh.setMatrixAt(i, cloudDummy.matrix);
    }
    dustMesh.instanceMatrix.needsUpdate = true;
    if (sprintT > 0.4 && speedH > RUN) {
      const k = sparkNext * 3;
      sparkLife[sparkNext] = 0;
      sparkNext = (sparkNext + 1) % SPARKS;
      sparkPos[k] = px - hx * 1.6 + (Math.random() - 0.5) * 0.9;
      sparkPos[k + 1] = py + 0.4 + Math.random() * 0.9;
      sparkPos[k + 2] = -pd - hz * 1.6 + (Math.random() - 0.5) * 0.9;
    }
    for (let i = 0; i < SPARKS; i++) {
      const k = i * 3;
      if (sparkPos[k + 1] < -9000) continue;
      sparkLife[i] += dt;
      sparkPos[k + 1] += dt * 0.8;
      if (sparkLife[i] > 0.55) sparkPos[k + 1] = -9999;
    }
    sparkGeo.attributes.position.needsUpdate = true;
    sparkMat.opacity = 0.9 * sprintT;

    for (const fn of animators) fn(clock.t, dt);

    // Labels: a steady badge size on screen, fading in within ~130 units.
    labels.forEach((l, keyName) => {
      const dd = camera.position.distanceTo(l.sprite.position);
      const gatewaySign = keyName === GATEWAY_LABEL;
      const fade = gatewaySign
        ? smoothstep(85, 55, dd) * smoothstep(-3, 6, l.d - pd)
        : l.plate
          ? smoothstep(PLATE_FADE.none, PLATE_FADE.full, Math.hypot(px - l.plate.x, pd - l.d))
          : smoothstep(LABEL_FADE.none, LABEL_FADE.full, dd) * smoothstep(-40, -12, l.d - pd);
      const mat = l.sprite.material;
      const plazaFade = keyName === 'today' ? smoothstep(GATEWAY_APPROACH_D - 4, GATEWAY_APPROACH_D - 18, pd) : 1;
      mat.opacity += (fade * plazaFade - mat.opacity) * damp(6, dt);
      const h = gatewaySign ? clamp(dd * 0.042, 0.85, 3.2) : clamp(dd * (l.plate ? 0.03 : 0.05), l.plate ? 0.5 : 0.8, l.plate ? 3 : 6.5);
      if (gatewaySign && mat.opacity > 0.01) {
        camera.updateMatrixWorld();
        gatewayOnScreen.copy(l.sprite.position).project(camera);
        const top = gatewayOnScreen.y + h / Math.max(dd, 1);
        const hudCeiling = baseFov === 72 ? 0.56 : 0.82;
        mat.opacity = Math.min(mat.opacity, smoothstep(hudCeiling, hudCeiling - 0.14, top));
      }
      l.sprite.visible = mat.opacity > 0.01;
      l.sprite.scale.set(h * (l.sprite.userData.aspect ?? 6), h, 1);
    });

    // The nearest exhibit within reach (24 of them: a plain scan).
    let near: string | null = null;
    let nearDist = INSPECT_R;
    for (const e of exhibits) {
      const q = Math.hypot(px - e.x, pd - e.d);
      if (q < nearDist) {
        nearDist = q;
        near = e.id;
      }
    }
    if (near !== nearId) {
      nearId = near;
      canvas.dataset.near = near ?? '';
      cb.onNear(near);
    }

    renderer.render(scene, camera);

    if (now - clock.tickAt > 100) {
      clock.tickAt = now;
      cb.onTick({ d: clamp(pd, 0, TRAIL_LEN), x: px, yaw: camYaw, speed: speedH });
      // A small read-only probe for automated checks (where the gecko is, how high it flies).
      canvas.dataset.d = pd.toFixed(2);
      canvas.dataset.air = (py - ground).toFixed(2);
      canvas.dataset.view = firstPerson ? '1st' : '3rd';
      canvas.dataset.gecko = gecko.root.visible ? 'visible' : 'hidden';
    }
    if (!wasGrounded && grounded) lastGroundedAt = now;
  };
  canvas.dataset.instances = String(instanceCount);
  canvas.dataset.shadows = renderer.shadowMap.enabled ? 'on' : 'off';
  raf = requestAnimationFrame(frame);

  /** Where a glide to d lands, and how the camera frames it. */
  const glidePlan = (target: number) => {
    const to = clamp(target, 0, TRAIL_LEN);
    const heading0 = trailHeading(to);
    let plan = { x: cx(to), d: to, heading: heading0, yaw: heading0, pitch: PITCH_3RD, dist: CAM_DEFAULT };
    const near = landmarks.find((l) => (l.kind === 'crater' || l.kind === 'summit') && Math.abs(l.d - to) < 22);
    const crater = near?.kind === 'crater' ? craters.find((c) => c.d === near.d) : undefined;
    if (crater) {
      // On the near rim, looking down into the bowl at the meteor.
      const side = Math.sign(crater.x - cx(crater.d)) || 1;
      const th = 0.6;
      const x = crater.x - side * crater.r * Math.cos(th);
      const d = crater.d - crater.r * Math.sin(th);
      const h = Math.atan2(-(crater.x - x), crater.d - d);
      plan = { x, d, heading: h, yaw: h, pitch: 0.42, dist: 12 };
    } else if (near?.kind === 'summit' && plaza) {
      // On the top terrace beside the spire, looking back over the valley.
      // On the ATH day itself, so the readout shows the all-time high.
      plan = { x: plaza.x + 8, d: plaza.d + 0.1, heading: Math.PI - 0.25, yaw: Math.PI - 0.42, pitch: 0.3, dist: 12.5 };
    } else if (to >= GATEWAY_APPROACH_D) {
      plan = { ...plan, pitch: 0.16, dist: 12 };
    }
    return plan;
  };

  const glideToPlan = (z: ReturnType<typeof glidePlan>) => {
    const toY = restAt(z.x, z.d);
    const span = Math.hypot(z.x - px, z.d - pd);
    if (auto) setAutoState(false);
    glide = {
      t0: performance.now(),
      duration: GLIDE_MS,
      from: { x: px, d: pd, y: py, heading, yaw: camYaw, pitch: camPitch, dist: distT || CAM_DEFAULT },
      to: { ...z, y: toY, pitch: firstPerson ? 0.04 : z.pitch },
      arc: Math.min(16, 1.5 + span * 0.06),
    };
  };

  return {
    glideTo(target: number) {
      glideToPlan(glidePlan(target >= TRAIL_LEN ? GATEWAY_APPROACH_D : target));
    },
    glideToExhibit(id: string) {
      const e = exhibitById.get(id);
      if (!e) return;
      // Stand in front of the sculpture, facing it; the camera looks past the gecko from the same side
      // of the trail.
      const x = e.x + Math.sin(e.yaw) * EXHIBIT_STAND;
      const d = e.d - Math.cos(e.yaw) * EXHIBIT_STAND;
      glideToPlan({ x, d, heading: e.yaw, yaw: e.yaw, pitch: 0.3, dist: 10.5 });
    },
    setVisited(ids: readonly string[]) {
      const on = new Set(ids);
      exhibits.forEach((e, i) => (ringTarget[i] = on.has(e.id) ? 1 : 0));
    },
    setAuto: setAutoState,
    toggleAuto: () => setAutoState(!auto),
    setPaused,
    setStick(v) {
      stick.x = paused ? 0 : clamp(v.x, -1, 1);
      stick.y = paused ? 0 : clamp(v.y, -1, 1);
    },
    jump: queueJump,
    setFirstPerson: setFP,
    setLabel(keyName: string, text: string) {
      const l = labels.get(keyName);
      if (!l || l.text === text) return;
      l.text = text;
      drawLabel(l);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      fontsAlive = false;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('pointerlockchange', onLockChange);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      if (locked()) document.exitPointerLock();
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) geos.add(m.geometry);
        const mm = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mm)) mm.forEach((x2) => mats.add(x2));
        else if (mm) mats.add(mm);
        if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      });
      geos.forEach((g2) => g2.dispose());
      mats.forEach((m2) => m2.dispose());
      textures.forEach((t2) => t2.dispose());
      labels.forEach((l) => l.tex?.dispose());
      labels.clear();
      proxyGeo.dispose();
      proxyMat.dispose();
      key.shadow.map?.dispose();
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
}

// --- The gecko -------------------------------------------------------------------------------------

interface GeckoPose {
  t: number;
  /** Stride phase (radians of leg swing). */
  stride: number;
  /** 0 standing … 1 running. */
  run: number;
  sprint: number;
  /** Vertical velocity, −1 falling … +1 rising. */
  air: number;
  airborne: boolean;
  gliding: boolean;
  bank: number;
  squash: number;
  blink: boolean;
}

/**
 * A stylised Kurzgesagt gecko from primitives: rounded sage torso, mint belly, big golden eyes that
 * blink, a six-segment tail that sways with speed and banking, and four splayed legs with toe pads.
 * Built facing −Z with its feet at y = 0.
 */
function buildGecko(ramp: THREE.Texture, lite: boolean) {
  const mats: THREE.MeshToonMaterial[] = [];
  const mat = (color: string, emissive = 0) => {
    const m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: color, emissiveIntensity: emissive });
    mats.push(m);
    return m;
  };
  const skin = mat('#5cc878', 0.06);
  const spots = mat('#4fd1a5', 0.08);
  const belly = mat('#c9f5d8', 0.08);
  const sclera = mat('#ffffff', 0.25);
  const iris = mat(GOLD, 0.3);
  const pupil = mat(INDIGO);
  const cheek = mat('#ff9eb5', 0.15);
  const sphere = new THREE.SphereGeometry(1, 20, 14);
  const lowSphere = new THREE.SphereGeometry(1, 12, 8);
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, pos: [number, number, number], scale: [number, number, number]) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(...pos);
    o.scale.set(...scale);
    o.castShadow = !lite;
    return o;
  };

  const root = new THREE.Group();
  const body = new THREE.Group(); // squash, bank, bob
  root.add(body);
  root.scale.setScalar(GECKO_SCALE);

  body.add(mesh(sphere, skin, [0, 0.6, 0.02], [0.5, 0.4, 0.78]));
  body.add(mesh(sphere, belly, [0, 0.48, 0], [0.42, 0.28, 0.66]));
  for (const [x, z, s] of [
    [0.16, -0.22, 0.12],
    [-0.12, 0.08, 0.1],
    [0.1, 0.32, 0.09],
    [-0.18, -0.36, 0.08],
  ] as const) {
    body.add(mesh(lowSphere, spots, [x, 0.97, z], [s, s * 0.35, s]));
  }

  // Head: a big rounded dome, a soft snout, cheeks and eyes.
  const head = new THREE.Group();
  head.position.set(0, 0.86, -0.68);
  body.add(head);
  head.add(mesh(sphere, skin, [0, 0, 0], [0.42, 0.34, 0.44]));
  head.add(mesh(sphere, skin, [0, -0.08, -0.3], [0.32, 0.22, 0.3]));
  head.add(mesh(sphere, belly, [0, -0.16, -0.18], [0.3, 0.14, 0.32]));
  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(side * 0.25, 0.16, -0.14);
    eye.rotation.y = side * -0.55;
    eye.add(mesh(sphere, sclera, [0, 0, 0], [0.19, 0.19, 0.19]));
    eye.add(mesh(sphere, iris, [0, 0.01, -0.12], [0.14, 0.14, 0.09]));
    eye.add(mesh(sphere, pupil, [0, 0.01, -0.19], [0.075, 0.09, 0.05]));
    eye.add(mesh(lowSphere, sclera, [side * -0.04, 0.06, -0.22], [0.03, 0.03, 0.02]));
    head.add(eye);
    eyes.push(eye);
    head.add(mesh(lowSphere, cheek, [side * 0.27, -0.1, -0.26], [0.07, 0.04, 0.05]));
  }

  // Tail: six tapering segments, each hinged at the end of the last.
  const tail: THREE.Group[] = [];
  let parent: THREE.Object3D = body;
  const radii = [0.27, 0.22, 0.18, 0.14, 0.1, 0.07];
  const lens = [0.36, 0.36, 0.34, 0.32, 0.3, 0.26];
  radii.forEach((r, i) => {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0.52 : 0, i === 0 ? 0.62 : lens[i - 1]);
    seg.add(mesh(sphere, i % 2 ? spots : skin, [0, 0, lens[i] / 2], [r, r * 0.8, lens[i] * 0.75]));
    parent.add(seg);
    tail.push(seg);
    parent = seg;
  });

  // Legs: splayed out to the side, each a hip pivot with a capsule and a toe-padded foot.
  const legs: Array<{ hip: THREE.Group; phase: number; front: boolean }> = [];
  const legGeo = new THREE.CapsuleGeometry(0.1, 0.36, 4, 8);
  for (const [x, z, front, phase] of [
    [-1, -0.36, true, 0],
    [1, -0.36, true, Math.PI],
    [-1, 0.36, false, Math.PI],
    [1, 0.36, false, 0],
  ] as const) {
    const splay = new THREE.Group();
    splay.position.set(x * 0.34, 0.54, z);
    splay.rotation.z = x * 0.8;
    const hip = new THREE.Group();
    splay.add(hip);
    hip.add(mesh(legGeo, skin, [0, -0.28, 0], [1, 1, 1]));
    const foot = new THREE.Group();
    foot.position.set(0, -0.58, 0);
    foot.rotation.z = -x * 0.8;
    foot.add(mesh(lowSphere, skin, [0, 0, -0.03], [0.14, 0.06, 0.16]));
    for (let k = -1; k <= 1; k++) foot.add(mesh(lowSphere, belly, [k * 0.08, -0.01, -0.17 + Math.abs(k) * 0.03], [0.05, 0.04, 0.05]));
    hip.add(foot);
    body.add(splay);
    legs.push({ hip, phase, front });
  }

  const api = {
    root,
    opacity: 1,
    setOpacity(o: number) {
      if (Math.abs(o - api.opacity) < 0.002) return;
      api.opacity = o;
      root.visible = o > 0.02;
      for (const m of mats) {
        m.opacity = o;
        const tr = o < 0.995;
        if (m.transparent !== tr) {
          m.transparent = tr;
          m.needsUpdate = true;
        }
      }
    },
    pose(p: GeckoPose) {
      const swing = 0.78 * p.run + 0.26 * p.sprint;
      const sq = p.squash;
      body.scale.set(1 + sq * 0.5, 1 - sq, 1 + sq * 0.5);
      body.rotation.z = p.bank;
      body.position.y = p.airborne ? 0 : Math.abs(Math.sin(p.stride)) * 0.06 * p.run;
      body.rotation.x = p.airborne ? -p.air * 0.18 : -0.04 * p.run;
      for (const l of legs) {
        if (p.gliding) l.hip.rotation.x = l.front ? -1.0 : 1.0;
        else if (p.airborne) l.hip.rotation.x = (l.front ? -0.7 : 0.6) * (0.5 + 0.5 * Math.max(0, p.air)) + (l.front ? 0.2 : -0.2) * Math.max(0, -p.air);
        else l.hip.rotation.x = Math.sin(p.stride + l.phase) * swing;
      }
      const amp = 0.12 + 0.22 * p.run;
      const freq = 2 + 7 * p.run;
      tail.forEach((seg, i) => {
        const k = (i + 1) / tail.length;
        seg.rotation.y = Math.sin(p.t * freq - i * 0.7) * amp * k - p.bank * 0.8 * k;
        seg.rotation.x = p.airborne ? -0.18 * Math.max(0, p.air) + 0.12 * Math.max(0, -p.air) : 0.05 + 0.04 * Math.sin(p.t * 1.4 - i);
      });
      head.rotation.x = Math.sin(p.t * 1.7) * 0.03 + (p.airborne ? -p.air * 0.12 : 0);
      head.rotation.y = Math.sin(p.t * 0.6) * 0.08 * (1 - p.run);
      const blink = p.blink ? 0.12 : 1;
      for (const e of eyes) e.scale.y = blink;
    },
  };
  return api;
}

// --- Procedural textures ---------------------------------------------------------------------------

function makeDotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.85)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Horizontal lit window strips for the glass vault towers (emissive map). */
function makeWindowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 64, 256);
    for (let y = 10; y < 256; y += 21) {
      ctx.fillStyle = y % 2 ? '#ffffff' : '#c8d8ff';
      ctx.fillRect(8, y, 48, 5);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The Saga phone's glowing screen: a warm gradient, a clock line and a grid of app tiles. */
function makePhoneScreenTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    g.addColorStop(0, '#6ea8fe');
    g.addColorStop(0.55, '#f0b7a4');
    g.addColorStop(1, '#f4b942');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 256);
    ctx.fillStyle = 'rgba(244, 241, 234, 0.9)';
    ctx.beginPath();
    ctx.roundRect(34, 34, 60, 10, 5);
    ctx.fill();
    const tiles = ['#4fd1a5', '#f07167', '#f4f1ea', '#15122a', '#f4b942', '#6ea8fe'];
    for (let i = 0; i < 9; i++) {
      ctx.fillStyle = tiles[i % tiles.length];
      ctx.beginPath();
      ctx.roundRect(20 + (i % 3) * 32, 120 + Math.floor(i / 3) * 34, 24, 24, 7);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// --- Museum sculpture art ----------------------------------------------------------------------------

type TexMaker = (w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) => THREE.CanvasTexture;

/** A flat gear (faces ±z, centred): `teeth` square-ish teeth around a hub hole, radius 1. */
function gearGeometry(teeth: number): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  const n = teeth * 4;
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    const r = k % 4 < 2 ? 1 : 0.8;
    if (k === 0) s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  s.closePath();
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.26, 0, Math.PI * 2, true);
  s.holes.push(hole);
  return new THREE.ExtrudeGeometry(s, { depth: 0.25, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -0.125);
}

/** Three Kurzgesagt-style pop-art ape portraits for the gallery easels. */
function makeApeArt(v: number, tex: TexMaker): THREE.CanvasTexture {
  const looks = [
    { bg: '#f07167', ring: '#f4b942', fur: '#7a4b2a', face: '#e0b48a', extra: 'crown' },
    { bg: '#6ea8fe', ring: '#4fd1a5', fur: '#3b2f5a', face: '#c9a6e8', extra: 'shades' },
    { bg: '#f4b942', ring: '#f07167', fur: '#5a3a2a', face: '#f7a8c4', extra: 'phones' },
  ] as const;
  const L = looks[v % looks.length];
  return tex(256, 212, (c) => {
    c.fillStyle = L.bg;
    c.fillRect(0, 0, 256, 212);
    c.fillStyle = L.ring;
    for (let i = 0; i < 6; i++) {
      c.beginPath();
      c.moveTo(128, 106);
      c.arc(128, 106, 190, (i / 6) * Math.PI * 2, (i / 6) * Math.PI * 2 + Math.PI / 6);
      c.fill();
    }
    const disc = (x: number, y: number, r: number, col: string, sy = 1) => {
      c.fillStyle = col;
      c.beginPath();
      c.ellipse(x, y, r, r * sy, 0, 0, Math.PI * 2);
      c.fill();
    };
    disc(70, 112, 24, L.fur);
    disc(186, 112, 24, L.fur);
    disc(70, 112, 12, L.face);
    disc(186, 112, 12, L.face);
    disc(128, 112, 66, L.fur, 1.02);
    disc(128, 126, 48, L.face, 0.86);
    disc(128, 146, 28, L.face, 0.7);
    if (L.extra === 'shades') {
      c.fillStyle = '#15122a';
      c.fillRect(84, 92, 88, 8);
      c.beginPath();
      c.roundRect(86, 92, 38, 24, 8);
      c.roundRect(132, 92, 38, 24, 8);
      c.fill();
    } else {
      disc(106, 104, 11, '#f4f1ea');
      disc(150, 104, 11, '#f4f1ea');
      disc(108, 106, 6, '#15122a');
      disc(152, 106, 6, '#15122a');
    }
    disc(118, 146, 4, '#15122a');
    disc(138, 146, 4, '#15122a');
    c.strokeStyle = '#15122a';
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    c.arc(128, 156, 16, 0.2 * Math.PI, 0.8 * Math.PI);
    c.stroke();
    if (L.extra === 'crown') {
      c.fillStyle = '#f4b942';
      c.beginPath();
      c.moveTo(94, 56);
      for (let i = 0; i <= 4; i++) c.lineTo(94 + i * 17, i % 2 ? 40 : 18), c.lineTo(94 + i * 17 + 8.5, 56);
      c.lineTo(162, 56);
      c.closePath();
      c.fill();
    } else if (L.extra === 'phones') {
      c.strokeStyle = '#15122a';
      c.lineWidth = 9;
      c.beginPath();
      c.arc(128, 104, 74, Math.PI * 1.05, Math.PI * 1.95);
      c.stroke();
      disc(58, 112, 16, '#4fd1a5');
      disc(198, 112, 16, '#4fd1a5');
    }
    c.strokeStyle = 'rgba(21, 18, 42, 0.85)';
    c.lineWidth = 10;
    c.strokeRect(5, 5, 246, 202);
  });
}

/** A struggling bot's screen face: > < eyes on dark glass. */
function makeBotFaceTexture(tex: TexMaker): THREE.CanvasTexture {
  return tex(64, 64, (c) => {
    c.fillStyle = '#1b1e30';
    c.beginPath();
    c.roundRect(4, 4, 56, 56, 12);
    c.fill();
    c.strokeStyle = '#6ff2e0';
    c.lineWidth = 5;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(14, 20), c.lineTo(26, 28), c.lineTo(14, 36);
    c.moveTo(50, 20), c.lineTo(38, 28), c.lineTo(50, 36);
    c.moveTo(24, 47), c.lineTo(40, 47);
    c.stroke();
  });
}

/** The shopping bag's glowing payment doorway, with a gold check. */
function makePortalTexture(tex: TexMaker): THREE.CanvasTexture {
  return tex(128, 172, (c) => {
    const g = c.createLinearGradient(0, 0, 0, 172);
    g.addColorStop(0, '#5ad1e6');
    g.addColorStop(1, '#15122a');
    c.fillStyle = '#c8f4ff';
    c.beginPath();
    c.moveTo(6, 172), c.lineTo(6, 64), c.arc(64, 64, 58, Math.PI, 0), c.lineTo(122, 172);
    c.fill();
    c.fillStyle = g;
    c.beginPath();
    c.moveTo(16, 172), c.lineTo(16, 64), c.arc(64, 64, 48, Math.PI, 0), c.lineTo(112, 172);
    c.fill();
    c.strokeStyle = '#f4b942';
    c.lineWidth = 12;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.moveTo(40, 92), c.lineTo(58, 110), c.lineTo(90, 72);
    c.stroke();
  });
}

/** A cobalt payment card: gold chip, contactless arcs, a masked number. */
function makeCardTexture(tex: TexMaker): THREE.CanvasTexture {
  return tex(320, 204, (c) => {
    const g = c.createLinearGradient(0, 0, 320, 204);
    g.addColorStop(0, '#2f5bd3');
    g.addColorStop(1, '#1d2f86');
    c.fillStyle = g;
    c.fillRect(0, 0, 320, 204);
    c.fillStyle = 'rgba(244, 241, 234, 0.12)';
    c.beginPath();
    c.arc(290, 20, 120, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#f4b942';
    c.beginPath();
    c.roundRect(30, 62, 52, 40, 8);
    c.fill();
    c.strokeStyle = '#b9781c';
    c.lineWidth = 2;
    c.strokeRect(42, 70, 28, 24);
    c.strokeStyle = '#f4f1ea';
    c.lineWidth = 5;
    c.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      c.beginPath();
      c.arc(104, 82, 10 + i * 9, -0.6, 0.6);
      c.stroke();
    }
    c.fillStyle = '#f4f1ea';
    c.font = '700 28px Outfit, system-ui, sans-serif';
    c.fillText('••••  ••••  2026', 30, 150);
    c.fillStyle = '#f4b942';
    c.beginPath();
    c.arc(258, 172, 18, 0, Math.PI * 2);
    c.arc(282, 172, 18, 0, Math.PI * 2);
    c.fill();
  });
}

/** Jupiter's golden-teal cloud bands and a coral storm. */
function makeJupiterTexture(tex: TexMaker): THREE.CanvasTexture {
  return tex(256, 128, (c) => {
    const bands = ['#f4d58a', '#e8b25c', '#7fd8cf', '#f4ecd8', '#d9934a', '#4fb8b0', '#f4d58a', '#e8b25c', '#f4ecd8', '#7fd8cf'];
    bands.forEach((b, i) => {
      c.fillStyle = b;
      c.fillRect(0, (i / bands.length) * 128, 256, 128 / bands.length + 1);
    });
    c.fillStyle = '#f07167';
    c.beginPath();
    c.ellipse(170, 80, 20, 9, 0, 0, Math.PI * 2);
    c.fill();
  });
}

/** The Sphere's LED skin: amber pixel bands with dark gaps between the pixels. */
function makeVegasTexture(tex: TexMaker): THREE.CanvasTexture {
  return tex(128, 64, (c) => {
    c.fillStyle = '#7a3a12';
    c.fillRect(0, 0, 128, 64);
    const cols = ['#ffb347', '#ffd27a', '#ff8a3d', '#ffc062', '#f07167'];
    for (let y = 0; y < 32; y++) {
      for (let x = 0; x < 64; x++) {
        const band = Math.floor((y + Math.sin(x * 0.2) * 3 + 32) / 4) % cols.length;
        c.fillStyle = cols[band];
        c.globalAlpha = 0.8 + 0.2 * (((x * 7 + y * 13) % 5) / 4);
        c.fillRect(x * 2, y * 2, 2, 2);
        c.globalAlpha = 1;
        c.fillStyle = 'rgba(90, 40, 10, 0.35)';
        c.fillRect(x * 2 + 1.5, y * 2, 0.5, 2);
      }
    }
  });
}

/** An amber stock ticker that tiles horizontally. */
function makeTickerTexture(tex: TexMaker): THREE.CanvasTexture {
  return tex(1024, 86, (c) => {
    c.fillStyle = '#15122a';
    c.fillRect(0, 0, 1024, 86);
    c.font = '700 44px Outfit, system-ui, sans-serif';
    c.textBaseline = 'middle';
    const items = ['SOL ▲ 4.2%', 'BUIDL ▲', 'SOL ETF ▲', 'TVL ▲ 8.1%', 'STAKED ▲'];
    let x = 24;
    for (const it of items) {
      c.fillStyle = '#ffb347';
      c.fillText(it, x, 45);
      x += c.measureText(it).width + 34;
      c.fillStyle = '#4fd1a5';
      c.fillText('•', x - 24, 45);
    }
  });
}
