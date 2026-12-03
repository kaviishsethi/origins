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
import type { EraId } from '../../../shared/eras.ts';
import { PALETTES } from '../world/palettes.ts';
import type { SculptureKind } from './solanaMuseum.ts';

/** World units from Genesis to today. */
export const TRAIL_LEN = 640;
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
const RUN = 8.5;
const SPRINT = 15;
const AUTO_SPEED = 8.5;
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
      // A sunlit glass plaza: pale tiles, translucent RWA vault towers, Alpenglow rings over the road.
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
      // Concentric Alpenglow rings over the promenade, pulsing in sequence.
      const ringColors = [TEAL, SKY, IVORY];
      for (let i = 0; i < 6; i++) {
        const d = TRAIL_LEN - 20 + i * 9;
        const m = glowMat(ringColors[i % 3], 0.7);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(15 + i * 0.6, 0.4, 4, 64), m);
        ring.position.set(cx(d), trailH(d) - 2.5, -d);
        ring.rotation.y = trailHeading(d);
        toAnimate((t) => (m.opacity = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.6 - i * 0.7))));
        g.add(ring);
      }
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

  // ---- the Solana Living Museum: 24 sculptures on stone plazas beside the promenade ----
  // Static stone and gold go into the shared instanced batches; only the floating, spinning pieces
  // are their own meshes, on shared geometries and cached materials.
  const ex = {
    gem: new THREE.OctahedronGeometry(1, 0),
    torus: new THREE.TorusGeometry(1, 0.12, 8, 40),
    disc: new THREE.CircleGeometry(1, 32),
    plaque: new THREE.BoxGeometry(1, 1, 1),
    beam: new THREE.CylinderGeometry(0.55, 0.85, 1, 10, 1, true).translate(0, 0.5, 0),
    dome: new THREE.SphereGeometry(1, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2),
    brim: new THREE.TorusGeometry(1, 0.22, 8, 30),
    cuff: new THREE.CylinderGeometry(1, 1, 1, 14).translate(0, 0.5, 0),
    ball: new THREE.IcosahedronGeometry(1, 1),
    horn: new THREE.ConeGeometry(1, 1, 6).translate(0, 0.5, 0),
    head: new THREE.IcosahedronGeometry(1, 0),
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
  const phoneTex = makePhoneScreenTexture();
  textures.push(phoneTex);
  const phoneScreenMat = new THREE.MeshBasicMaterial({ map: phoneTex });
  const B2 = { pyr: batch(base(new THREE.ConeGeometry(1, 1, 4)), white), litBox: batch(gBox, lit, false) };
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

  exhibits.forEach((e, i) => {
    const y0 = groundY(e.x, e.d);
    const top = y0 + 0.15;
    const c = Math.cos(e.yaw);
    const s = Math.sin(e.yaw);
    /** Local (+z faces the trail) to world. */
    const W = (lx: number, ly: number, lz: number) => ({ x: e.x + lx * c + lz * s, y: top + ly, z: -e.d - lx * s + lz * c });
    const yawed = (r: [number, number, number] = [0, 0, 0]): [number, number, number] => [r[0], e.yaw + r[1], r[2]];
    /** Solid at a local point (blocks the gecko). */
    const block = (lx: number, lz: number, r: number, h: number) => {
      const w = W(lx, 0, lz);
      solid(w.x, -w.z, r, top + h, false);
    };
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
    const ph = i * 1.7;
    const accent = toon(e.color, 0.45);
    let plateY = 7;

    if (e.kind === 'pavilion') {
      // A sunlit colonnade kiosk: four columns, a roof with a glowing accent band, a floating crystal.
      for (const [lx, lz] of [[-3, -2.2], [3, -2.2], [-3, 2.2], [3, 2.2]]) {
        put(B.box, W(lx, 0, lz), STONE, [1.1, 0.4, 1.1], yawed());
        put(B.cyl10, W(lx, 0.4, lz), IVORY, [0.36, 4.2, 0.36]);
        block(lx, lz, 0.55, 5);
      }
      put(B.box, W(0, 4.6, 0), STONE, [7.6, 0.55, 5.8], yawed());
      put(B2.litBox, W(0, 5.15, 0), e.color, [7.8, 0.22, 6], yawed());
      put(B2.pyr, W(0, 5.26, 0), GOLD, [5.2, 1.9, 4], yawed([0, Math.PI / 4, 0]));
      put(B.box, W(0, 0, 0), STONE, [1.6, 1.1, 1.6], yawed());
      put(B.box, W(0, 1.1, 0), GOLD, [1.8, 0.18, 1.8], yawed());
      block(0, 0, 1.1, 1.3);
      const gem = shadowed(new THREE.Mesh(ex.gem, accent), true, false);
      gem.scale.set(0.75, 1.15, 0.75);
      g.add(gem);
      toAnimate((t) => {
        gem.position.y = 2.6 + Math.sin(t * 1.4 + ph) * 0.25;
        gem.rotation.y = t * 0.9 + ph;
      });
      plateY = 8.4;
    } else if (e.kind === 'totem') {
      // A floating plaque over a stepped pedestal, a warm halo ring behind it.
      put(B.box, W(0, 0, 0), STONE, [2.6, 0.8, 1.6], yawed());
      put(B.box, W(0, 0.8, 0), GOLD, [2, 0.3, 1.2], yawed());
      block(0, 0, 1.4, 1.1);
      const plaque = shadowed(new THREE.Mesh(ex.plaque, accent));
      plaque.scale.set(2.4, 3.2, 0.3);
      const face = new THREE.Mesh(ex.plaque, toon(IVORY, 0.25));
      face.scale.set(0.8, 0.72, 0.3);
      face.position.z = 0.42;
      plaque.add(face);
      const ring = new THREE.Mesh(ex.torus, glowShared(GOLD, 0.75));
      ring.scale.setScalar(2.7);
      ring.position.set(0, 3.5, -0.5);
      g.add(plaque, ring);
      toAnimate((t) => {
        plaque.position.y = 3.5 + Math.sin(t * 1.2 + ph) * 0.22;
        ring.rotation.z = t * 0.4;
      });
      plateY = 6.6;
    } else if (e.kind === 'monolith') {
      // A dark obelisk with a glowing seam and a gold capstone.
      put(B.box, W(0, 0, 0), STONE, [2.8, 0.5, 2.8], yawed());
      put(B.box, W(0, 0.5, 0), '#2a2550', [1.5, 7.2, 1.5], yawed());
      put(B2.litBox, W(0, 0.9, 0.77), e.color, [0.24, 6.2, 0.06], yawed());
      put(B2.pyr, W(0, 7.7, 0), GOLD, [1.1, 1.4, 1.1], yawed([0, Math.PI / 4, 0]));
      block(0, 0, 1.3, 9);
      const glow = haloSprite(e.color, 5, 0.45);
      glow.position.set(W(0, 8.4, 0).x, top + 8.4, W(0, 8.4, 0).z);
      plateY = 11;
    } else if (e.kind === 'beacon') {
      // A plinth, a slow light beam, a spinning gem and three rings rising through it.
      put(B.cyl10, W(0, -0.3, 0), STONE, [1.8, 1.5, 1.8]);
      put(B.cyl10, W(0, 1.2, 0), GOLD, [2, 0.22, 2]);
      block(0, 0, 1.9, 1.5);
      const beamM = new THREE.Mesh(ex.beam, glowShared(e.color, 0.16));
      beamM.scale.set(1, 26, 1);
      beamM.position.y = 1.4;
      const gem = shadowed(new THREE.Mesh(ex.gem, accent), true, false);
      gem.scale.setScalar(1.1);
      const rings = [0, 1, 2].map(() => {
        const m = new THREE.Mesh(ex.torus, glowShared(e.color, 0.8));
        m.rotation.x = Math.PI / 2;
        g.add(m);
        return m;
      });
      g.add(beamM, gem);
      toAnimate((t) => {
        gem.position.y = 4.4 + Math.sin(t * 1.3 + ph) * 0.4;
        gem.rotation.y = t * 1.2 + ph;
        rings.forEach((m, k) => {
          const q = (t * 0.25 + k / 3 + ph) % 1;
          m.position.y = 1.6 + q * 7;
          m.scale.setScalar(1.6 - q * 0.6);
        });
      });
      plateY = 9;
    } else if (e.kind === 'portal') {
      // A gold ring standing on a plinth, its inner disc pulsing, a gem orbiting.
      put(B.box, W(0, 0, 0), STONE, [5, 0.7, 1.6], yawed());
      put(B.box, W(0, 0.7, 0), GOLD, [5.2, 0.2, 1.8], yawed());
      block(-1.6, 0, 1, 7.5);
      block(1.6, 0, 1, 7.5);
      const ring = shadowed(new THREE.Mesh(ex.torus, toon(GOLD, 0.3)));
      ring.scale.set(3.2, 3.2, 3.2);
      ring.position.y = 4.2;
      const discMat = glowMat(e.color, 0.35);
      discMat.side = THREE.DoubleSide;
      const disc = new THREE.Mesh(ex.disc, discMat);
      disc.scale.setScalar(2.95);
      disc.position.y = 4.2;
      const orb = new THREE.Mesh(ex.gem, accent);
      orb.scale.setScalar(0.4);
      g.add(ring, disc, orb);
      toAnimate((t) => {
        discMat.opacity = 0.22 + 0.2 * (0.5 + 0.5 * Math.sin(t * 1.6 + ph));
        orb.position.set(Math.cos(t * 0.9 + ph) * 3.9, 4.2 + Math.sin(t * 0.9 + ph) * 3.9, 0);
        orb.rotation.y = t * 2;
      });
      plateY = 9.6;
    } else if (e.kind === 'phone') {
      // A giant tilted smartphone on a pedestal, its screen glowing.
      put(B.cyl10, W(0, -0.3, 0), STONE, [1.7, 1.3, 1.7]);
      put(B.cyl10, W(0, 1, 0), GOLD, [1.9, 0.22, 1.9]);
      block(0, 0, 1.8, 1.3);
      const phone = new THREE.Group();
      const body = shadowed(new THREE.Mesh(ex.plaque, toon('#241e4a', 0.05)));
      body.scale.set(2.7, 5.2, 0.38);
      const screen = new THREE.Mesh(ex.plaque, phoneScreenMat);
      screen.scale.set(2.35, 4.7, 0.02);
      screen.position.z = 0.2;
      phone.add(body, screen);
      phone.rotation.set(-0.28, 0, 0.12);
      g.add(phone);
      toAnimate((t) => {
        phone.position.y = 4.4 + Math.sin(t * 1.1 + ph) * 0.25;
        phone.rotation.y = Math.sin(t * 0.5 + ph) * 0.35;
      });
      plateY = 8.6;
    } else if (e.kind === 'hat') {
      // A giant knitted pink beanie with a pom-pom, floating over a gold pedestal.
      put(B.cyl10, W(0, -0.3, 0), GOLD, [1.8, 1.4, 1.8]);
      put(B.cyl10, W(0, 1.1, 0), '#fff0c0', [1.95, 0.2, 1.95]);
      block(0, 0, 1.9, 1.3);
      const hat = new THREE.Group();
      // A tall faceted crown (the toon facets read as knit ribs), a folded cuff and a pom-pom.
      const dome = shadowed(new THREE.Mesh(ex.dome, toon(e.color, 0.12)));
      dome.scale.set(2.2, 3, 2.2);
      dome.position.y = 0.55;
      const cuff = shadowed(new THREE.Mesh(ex.cuff, toon('#e98aa9', 0.1)));
      cuff.scale.set(2.42, 1.1, 2.42);
      const pom = shadowed(new THREE.Mesh(ex.ball, toon('#fff0f4', 0.15)));
      pom.scale.setScalar(0.85);
      pom.position.y = 3.7;
      hat.add(dome, cuff, pom);
      g.add(hat);
      toAnimate((t) => {
        hat.position.y = 2.6 + Math.sin(t * 1.3 + ph) * 0.35;
        hat.rotation.y = t * 0.35;
        hat.rotation.z = Math.sin(t * 0.9 + ph) * 0.08;
      });
      plateY = 8.2;
    } else if (e.kind === 'dragon') {
      // An emerald dragon's head on a podium, wearing a gold crown.
      put(B.box, W(0, 0, 0), STONE, [3, 0.7, 2.6], yawed());
      put(B.box, W(0, 0.7, 0), GOLD, [2.4, 0.5, 2], yawed());
      block(0, 0, 1.7, 5);
      const dragon = new THREE.Group();
      const emerald = toon('#3fae6a', 0.15);
      const head = shadowed(new THREE.Mesh(ex.head, emerald));
      head.scale.set(1.5, 1.35, 1.7);
      const snout = shadowed(new THREE.Mesh(ex.head, emerald));
      snout.scale.set(0.95, 0.75, 1.2);
      snout.position.set(0, -0.35, 1.5);
      const goldM = toon(GOLD, 0.35);
      for (const sx of [-1, 1]) {
        const horn = shadowed(new THREE.Mesh(ex.horn, goldM));
        horn.scale.set(0.28, 1.6, 0.28);
        horn.position.set(sx * 0.75, 0.9, -0.5);
        horn.rotation.set(-0.5, 0, sx * -0.35);
        const eye = new THREE.Mesh(ex.ball, toon(IVORY, 0.6));
        eye.scale.setScalar(0.24);
        eye.position.set(sx * 0.62, 0.25, 1.15);
        const pupil = new THREE.Mesh(ex.ball, toon(INDIGO));
        pupil.scale.setScalar(0.12);
        pupil.position.set(sx * 0.66, 0.25, 1.36);
        dragon.add(horn, eye, pupil);
      }
      // The crown: a ring of gold points.
      for (let k = 0; k < 7; k++) {
        const a = (k / 7) * Math.PI * 2;
        const pt = new THREE.Mesh(ex.horn, goldM);
        pt.scale.set(0.2, 0.7, 0.2);
        pt.position.set(Math.cos(a) * 0.7, 1.15, Math.sin(a) * 0.7 - 0.1);
        dragon.add(pt);
      }
      dragon.add(head, snout);
      dragon.position.y = 2.4;
      g.add(dragon);
      toAnimate((t) => {
        dragon.rotation.y = Math.sin(t * 0.6 + ph) * 0.3;
        dragon.rotation.x = Math.sin(t * 0.8 + ph) * 0.06;
      });
      plateY = 6.8;
    } else {
      // crater: a scorched pit with a glowing core, broken stubs and a tilted meteor shard.
      const rim = shadowed(new THREE.Mesh(ex.brim, toon('#4a1a3a')));
      rim.scale.set(3.6, 3.6, 2);
      rim.rotation.x = Math.PI / 2;
      rim.position.y = 0.15;
      const coreMat = glowMat(CORAL, 0.6);
      const core = new THREE.Mesh(ex.disc, coreMat);
      core.rotation.x = -Math.PI / 2;
      core.scale.setScalar(3.3);
      core.position.y = 0.06;
      const shard = shadowed(new THREE.Mesh(ex.gem, toon('#1c0818', 0.05)));
      shard.scale.set(1, 2.3, 1);
      shard.position.y = 2;
      shard.rotation.set(0.25, 0.4, 0.5);
      const halo = haloSprite(CORAL, 9, 0.55);
      halo.position.set(e.x, top + 1.5, -e.d);
      g.add(rim, core, shard);
      for (let k = 0; k < 5; k++) {
        const a = (k / 5) * Math.PI * 2 + 0.4;
        put(B.cyl6, W(Math.cos(a) * 4.6, -0.2, Math.sin(a) * 4.6), k % 2 ? '#3a1832' : '#5a2a48', [0.45, 1 + (k % 3) * 0.9, 0.45], [(k % 2 ? 0.3 : -0.2), k, 0]);
      }
      block(0, 0, 1.5, 4.5);
      toAnimate((t) => (coreMat.opacity = 0.42 + 0.22 * Math.sin(t * 2.1 + ph)));
      plateY = 6.4;
    }
    scene.add(g);
    addLabel(`ex-${e.id}`, e.label, new THREE.Vector3(e.x, top + plateY, -e.d), e.d, { x: e.x, dot: e.color });

    const proxy = new THREE.Mesh(proxyGeo, proxyMat);
    proxy.position.set(e.x, top, -e.d);
    proxy.userData.id = e.id;
    proxy.updateMatrixWorld(true);
    proxies.push(proxy);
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
      keys.add(e.code);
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
      const p = clamp((now - glide.t0) / GLIDE_MS, 0, 1);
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
    } else {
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
      const accel = wishLen > 0.05 || auto ? 10 : 8;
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
    stride += speedH * dt * (1.15 + sprintT * 0.35);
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
    labels.forEach((l) => {
      const dd = camera.position.distanceTo(l.sprite.position);
      const fade = l.plate
        ? smoothstep(PLATE_FADE.none, PLATE_FADE.full, Math.hypot(px - l.plate.x, pd - l.d))
        : smoothstep(LABEL_FADE.none, LABEL_FADE.full, dd) * smoothstep(-40, -12, l.d - pd);
      const mat = l.sprite.material;
      mat.opacity += (fade - mat.opacity) * damp(6, dt);
      l.sprite.visible = mat.opacity > 0.01;
      const h = clamp(dd * (l.plate ? 0.03 : 0.05), l.plate ? 0.5 : 0.8, l.plate ? 3 : 6.5);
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
    } else if (to >= TRAIL_LEN - 1) {
      plan = { ...plan, pitch: 0.24, dist: 10 };
    }
    return plan;
  };

  const glideToPlan = (z: ReturnType<typeof glidePlan>) => {
    const toY = restAt(z.x, z.d);
    const span = Math.hypot(z.x - px, z.d - pd);
    if (auto) setAutoState(false);
    glide = {
      t0: performance.now(),
      from: { x: px, d: pd, y: py, heading, yaw: camYaw, pitch: camPitch, dist: distT || CAM_DEFAULT },
      to: { ...z, y: toY, pitch: firstPerson ? 0.04 : z.pitch },
      arc: Math.min(16, 1.5 + span * 0.06),
    };
  };

  return {
    glideTo(target: number) {
      glideToPlan(glidePlan(target));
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
    setPaused(p: boolean) {
      paused = p;
      if (p) {
        keys.clear();
        stick.x = 0;
        stick.y = 0;
        if (auto) setAutoState(false);
        if (locked()) document.exitPointerLock();
      }
    },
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
      const swing = 0.7 * p.run + 0.15 * p.sprint;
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
