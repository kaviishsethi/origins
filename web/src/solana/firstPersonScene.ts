// Origins first-person world — Solana's life as a walkable, cel-shaded Three.js valley.
//
// The trail runs along -Z: distance d = 0 is Genesis (Mar 2020), d = TRAIL_LEN is today. Its height
// is the smoothed log SOL price, so the walk climbs the 2021 run, drops into the 2022 crater and tops
// out at the Jan 2025 all-time high. Every era tints the faceted ground, the sky dome, fog, lights and
// particles from its Kurzgesagt palette (world/palettes.ts), crossfading at the boundaries.
//
// This module owns no React. createFirstPersonScene() builds the scene into a host element and returns
// a small handle (glide, auto-walk, pause, touch pad, labels, dispose). It throws if WebGL cannot start,
// so the caller can fall back to the 2D film. dispose() cancels the frame loop, removes every listener
// and frees every geometry, material, texture and the WebGL context.

import * as THREE from 'three';
import type { EraId } from '../../../shared/eras.ts';
import { PALETTES } from '../world/palettes.ts';

/** World units from Genesis to today. */
export const TRAIL_LEN = 640;
/** Trail height at the all-time high (y = 0 is $0.50). */
const PEAK_Y = 28;
const FLOOR_PRICE = 0.5;
/** Half-width of the walkable corridor around the ridge. */
const CORRIDOR = 14;
const EYE = 2.6;
const WALK_SPEED = 9;
const AUTO_SPEED = 8.5;
const SPRINT = 1.8;
const TURN_RATE = 1.7;
const PITCH_MIN = (-42 * Math.PI) / 180;
const PITCH_MAX = (55 * Math.PI) / 180;
const LOOK_K = 0.0042;
const GLIDE_MS = 1200;
const LABEL_FADE = { full: 80, none: 112 } as const;
/** The summit spire stands left of the trail. */
const SPIRE_X = -19;

// Flat accents allowed beside the era palettes.
const IVORY = '#f4f1ea';
const GOLD = '#f4b942';
const TEAL = '#4fd1a5';
const SKY = '#6ea8fe';
const CORAL = '#f07167';
const INDIGO = '#15122a';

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

export interface Beacon {
  d: number;
  x: number;
  ticker: string;
  color: string;
}

export interface SceneInput {
  /** Trail height per world unit, index 0..TRAIL_LEN (buildTrailHeights). */
  heights: Float32Array;
  eras: TrailEra[];
  landmarks: Landmark[];
  beacons: Beacon[];
  startD: number;
}

export interface SceneCallbacks {
  /** ~10 Hz: where the walker stands and how fast it moves (units/s). */
  onTick: (s: { d: number; speed: number }) => void;
  onAuto: (on: boolean) => void;
  /** Once, the first time the walker actually moves. */
  onFirstMove: () => void;
  /** The GPU dropped the context: the caller falls back to 2D. */
  onContextLost: () => void;
}

export interface FirstPersonScene {
  glideTo: (d: number) => void;
  setAuto: (on: boolean) => void;
  toggleAuto: () => void;
  /** While paused (the Data Board is open) input is ignored; glides still finish. */
  setPaused: (paused: boolean) => void;
  /** The touch walk pad: move (+1 forward, -1 back), turn (+1 right, -1 left). */
  setPad: (pad: { move: number; turn: number }) => void;
  setLabel: (key: string, text: string) => void;
  dispose: () => void;
}

/**
 * Trail height per world unit from the log SOL price: 0 at $0.50 (and before any market), PEAK_Y at
 * the ATH. Two Gaussian passes (σ ≈ 5 units ≈ 20 days) keep every slope comfortable to walk.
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

/** Sun elevation (deg) and particle mood per era: low red suns at launch and the crash, a high moon at the ATH. */
const ERA_MOOD: Partial<Record<EraId, { sunEl: number; particles: ParticleMode }>> = {
  hadean: { sunEl: 7, particles: 'embers' },
  'first-life': { sunEl: 14, particles: 'bubbles' },
  cambrian: { sunEl: 26, particles: 'bubbles' },
  giants: { sunEl: 34, particles: 'motes' },
  asteroid: { sunEl: 9, particles: 'embers' },
  mammals: { sunEl: 22, particles: 'motes' },
  'first-cities': { sunEl: 38, particles: 'motes' },
  'ice-age': { sunEl: 11, particles: 'stars' },
};
const mood = (id: EraId) => ERA_MOOD[id] ?? { sunEl: 20, particles: 'motes' as ParticleMode };

function eraColors(id: EraId): EraColors {
  const p = PALETTES[id];
  const c = (h: string) => new THREE.Color(h);
  return { sky: [c(p.sky[0]), c(p.sky[1]), c(p.sky[2])], glow: c(p.glow), far: c(p.far), mid: c(p.mid), ground: p.ground.map(c) };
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

// --- Particles -------------------------------------------------------------------------------------

type ParticleMode = 'embers' | 'bubbles' | 'motes' | 'stars';
const PARTICLE_STYLE: Record<ParticleMode, { color: string; size: number; opacity: number }> = {
  embers: { color: CORAL, size: 0.55, opacity: 0.9 },
  bubbles: { color: IVORY, size: 0.7, opacity: 0.55 },
  motes: { color: GOLD, size: 0.45, opacity: 0.85 },
  stars: { color: IVORY, size: 0.9, opacity: 0.9 },
};

// --- The scene -------------------------------------------------------------------------------------

export function createFirstPersonScene(host: HTMLElement, input: SceneInput, cb: SceneCallbacks): FirstPersonScene {
  const { heights, eras, landmarks, beacons } = input;
  if (eras.length === 0) throw new Error('No eras to walk');

  // ---- renderer (throws when WebGL is unavailable: the caller falls back to 2D) ----
  const probe = document.createElement('canvas');
  const probeGl = probe.getContext('webgl2') ?? probe.getContext('webgl');
  if (!probeGl) throw new Error('WebGL unavailable');
  const dbg = probeGl.getExtension('WEBGL_debug_renderer_info');
  const gpu = dbg ? String(probeGl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
  probeGl.getExtension('WEBGL_lose_context')?.loseContext();
  /** Software rasterisers (headless SwiftShader, llvmpipe) get a lighter frame, never a crash. */
  const lite = /swiftshader|llvmpipe|software|basic render/i.test(gpu);

  const renderer = new THREE.WebGLRenderer({ antialias: !lite, powerPreference: 'high-performance' });
  renderer.setPixelRatio(lite ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setClearColor(INDIGO);
  const canvas = renderer.domElement;
  canvas.className = 'fp-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  host.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(70, 1, 0.1, 2400);
  camera.rotation.order = 'YXZ';
  const textures: THREE.Texture[] = [];
  const animators: Array<(t: number, dt: number, camD: number) => void> = [];

  const palettes = eras.map((e) => eraColors(e.id));
  const tmpA = new THREE.Color();
  const tmpB = new THREE.Color();
  const tmpVec = new THREE.Vector3();

  // ---- trail & ground heights ----
  const trailH = (d: number) => {
    const x = clamp(d, 0, TRAIL_LEN);
    const i = Math.floor(x);
    const f = x - i;
    const a = heights[Math.min(i, TRAIL_LEN)];
    const b = heights[Math.min(i + 1, TRAIL_LEN)];
    return a + (b - a) * f;
  };
  const craters = landmarks
    .filter((l) => l.kind === 'crater')
    .map((l) => ({ x: (l.side ?? 1) * (24 + 6 * (l.scale ?? 1)), d: l.d, r: 11 * (l.scale ?? 1) }));
  /** Height of the ground above the trail at (x, d), before craters. */
  const relief = (x: number, d: number) => {
    const ax = Math.abs(x);
    const side = x < 0 ? 0 : 1;
    if (ax <= 5) return 0;
    if (ax <= 17) {
      const s = (ax - 5) / 12;
      return s * s * 1.2 + (vnoise(x * 0.18, d * 0.18) - 0.5) * 0.6 * s;
    }
    const s = ax - 17;
    const ridge = 0.45 + 1.05 * fbm(side * 13 + d * 0.018, s * 0.02 + side * 5);
    const rise = smooth(Math.min(1, s / 26));
    const fall = Math.max(0, ax - 58) * 0.1 * ridge;
    return 1.2 + ridge * 15 * rise - fall + (fbm(x * 0.07, d * 0.07) - 0.5) * 3.2;
  };
  const groundY = (x: number, d: number) => {
    const base = trailH(d);
    let h = relief(x, d);
    for (const c of craters) {
      const r = Math.hypot(x - c.x, d - c.d) / c.r;
      if (r < 1.35) {
        const dish = -2.2 * (1 - r * r); // bowl below the trail
        const rim = 1.4 * Math.exp(-((r - 1) ** 2) / 0.02);
        const w = smoothstep(1.35, 0.95, r);
        h = h * (1 - w) + (r < 1 ? dish : 0) * w + rim;
      }
    }
    return base + h;
  };
  const inCrater = (x: number, d: number) => craters.some((c) => Math.hypot(x - c.x, d - c.d) < c.r * 0.92);

  /** The era palette colour at d (crossfaded). */
  const paletteMix = (d: number, pick: (p: EraColors) => THREE.Color, out: THREE.Color) => {
    const { a, b, t } = eraBlend(eras, d);
    return out.copy(pick(palettes[a])).lerp(pick(palettes[b]), t);
  };

  // ---- cel shading: a 3-step toon ramp shared by every lit material ----
  const ramp = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
  ramp.minFilter = THREE.NearestFilter;
  ramp.magFilter = THREE.NearestFilter;
  ramp.generateMipmaps = false;
  ramp.needsUpdate = true;
  textures.push(ramp);
  const toonCache = new Map<string, THREE.MeshToonMaterial>();
  const toon = (color: string, emissive = 0, extra: Partial<THREE.MeshToonMaterialParameters> = {}) => {
    const key = `${color}|${emissive}|${JSON.stringify(extra)}`;
    let m = toonCache.get(key);
    if (!m) {
      m = new THREE.MeshToonMaterial({ color, gradientMap: ramp, emissive: color, emissiveIntensity: emissive, ...extra });
      toonCache.set(key, m);
    }
    return m;
  };
  const glowMat = (color: string, opacity = 1) =>
    new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

  // ---- terrain: one faceted, vertex-coloured mesh, flat-shaded per triangle ----
  {
    const xsHalf = [0, 2.5, 5, 6.5, 9, 12, 15, 17, 20, 24, 28, 33, 38, 44, 50, 57, 65, 74, 84, 96, 110];
    const xs = [...xsHalf.slice(1).map((v) => -v).reverse(), ...xsHalf];
    const D0 = -240;
    const D1 = TRAIL_LEN + 240;
    const STEP = 2.5;
    const rows = Math.round((D1 - D0) / STEP);
    const cols = xs.length;
    // Grid points, jittered off the path for a hand-cut low-poly look (shared vertices stay shared).
    const gx = new Float32Array((rows + 1) * cols);
    const gd = new Float32Array((rows + 1) * cols);
    const gy = new Float32Array((rows + 1) * cols);
    for (let r = 0; r <= rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        let x = xs[c];
        let d = D0 + r * STEP;
        if (Math.abs(x) > 17) {
          const w = (xs[Math.min(c + 1, cols - 1)] - xs[Math.max(c - 1, 0)]) / 2;
          x += (hash2(r, c * 7 + 1) - 0.5) * w * 0.45;
          d += (hash2(r * 3 + 5, c) - 0.5) * STEP * 0.6;
        }
        gx[i] = x;
        gd[i] = d;
        gy[i] = groundY(x, d);
      }
    }
    const triCount = rows * (cols - 1) * 2;
    const pos = new Float32Array(triCount * 9);
    const col = new Float32Array(triCount * 9);
    const face = new THREE.Color();
    const lip = new THREE.Color();
    let k = 0;
    const tri = (i0: number, i1: number, i2: number) => {
      const cx = (gx[i0] + gx[i1] + gx[i2]) / 3;
      const cd = (gd[i0] + gd[i1] + gd[i2]) / 3;
      const cy = (gy[i0] + gy[i1] + gy[i2]) / 3 - trailH(cd);
      const ax = Math.abs(cx);
      const { a, b, t } = eraBlend(eras, cd);
      const g = (n: number) => tmpA.copy(palettes[a].ground[n]).lerp(tmpB.copy(palettes[b].ground[n]), t);
      if (ax < 5) {
        face.copy(g(1));
        face.lerp(lip.copy(g(0)), 0.38);
      } else if (inCrater(cx, cd)) {
        face.copy(g(3)).lerp(lip.copy(g(4)), 0.6);
        if (hash2(Math.round(cx * 3), Math.round(cd * 3)) > 0.86) face.set(CORAL); // glowing cracks
      } else {
        face.copy(g(1));
        if (cy > 1.5) face.lerp(lip.copy(g(2)), clamp((cy - 1.5) / 10, 0, 1));
        if (cy > 9) face.lerp(lip.copy(g(3)), clamp((cy - 9) / 14, 0, 0.7));
        // Sun-catching crests read lighter, Firewatch-style.
        if (hash2(Math.round(cx), Math.round(cd)) > 0.9 && cy > 4) face.lerp(lip.copy(g(0)), 0.25);
      }
      const j = 0.94 + hash2(Math.round(cx * 5), Math.round(cd * 5) + 999) * 0.12;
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
    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: ramp, side: THREE.DoubleSide });
    scene.add(new THREE.Mesh(geo, mat));

    // Glowing curb strips along both path edges.
    const curbGeo = (side: number) => {
      const n = Math.round(TRAIL_LEN / 1.5) + 1;
      const p = new Float32Array(n * 6);
      const idx: number[] = [];
      for (let i = 0; i < n; i++) {
        const d = (i / (n - 1)) * TRAIL_LEN;
        const x0 = side * 4.55;
        const x1 = side * 4.95;
        p.set([x0, groundY(x0, d) + 0.09, -d, x1, groundY(x1, d) + 0.09, -d], i * 6);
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
    const curbMat = new THREE.MeshBasicMaterial({ color: GOLD, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    scene.add(new THREE.Mesh(curbGeo(-1), curbMat), new THREE.Mesh(curbGeo(1), curbMat));
    animators.push((_t, _dt, camD) => paletteMix(camD, (p) => p.glow, curbMat.color));
  }

  // ---- sky dome, sun, distant ranges: they travel with the camera ----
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
        float h = normalize(vDir).y;
        vec3 c = mix(uHorizon, uMid, smoothstep(-0.02, 0.28, h));
        c = mix(c, uTop, smoothstep(0.28, 0.9, h));
        float s = max(dot(normalize(vDir), uSunDir), 0.0);
        c += uGlow * (pow(s, 6.0) * 0.32 + pow(s, 48.0) * 0.4);
        c = mix(c, uGlow, smoothstep(0.06, -0.02, h) * 0.18);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1600, 32, 16), skyMat);
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  scene.add(sky);

  const sunMat = new THREE.MeshBasicMaterial({ color: GOLD, fog: false });
  const sunHaloMat = new THREE.MeshBasicMaterial({ color: GOLD, fog: false, transparent: true, opacity: 0.22, depthWrite: false });
  const sunHalo2Mat = new THREE.MeshBasicMaterial({ color: GOLD, fog: false, transparent: true, opacity: 0.1, depthWrite: false });
  const sun = new THREE.Group();
  const sunDisc = new THREE.Mesh(new THREE.CircleGeometry(38, 48), sunMat);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(62, 48), sunHaloMat);
  const halo2 = new THREE.Mesh(new THREE.CircleGeometry(98, 48), sunHalo2Mat);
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

  scene.fog = new THREE.FogExp2(INDIGO, 0.0062);
  const hemi = new THREE.HemisphereLight(IVORY, INDIGO, 1.15);
  const key = new THREE.DirectionalLight(GOLD, 1.9);
  const fill = new THREE.DirectionalLight(SKY, 0.45);
  scene.add(hemi, key, fill, key.target, fill.target);

  // ---- particles: 600 points around the walker, mood per era ----
  const PCOUNT = lite ? 320 : 600;
  const pPos = new Float32Array(PCOUNT * 3);
  const pVel = new Float32Array(PCOUNT * 3);
  const pr = rng(42);
  for (let i = 0; i < PCOUNT; i++) {
    pPos.set([(pr() - 0.5) * 140, pr() * 46 - 6, (pr() - 0.5) * 180], i * 3);
  }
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
        pPos[v + 1] = 26 + pr() * 60; // stars hang high
      }
    }
  };

  // ---- labels: dark-glass badges, fading in within ~110 units ----
  interface Label {
    sprite: THREE.Sprite;
    tex: THREE.CanvasTexture | null;
    text: string;
    d: number;
    small: boolean;
  }
  const labels = new Map<string, Label>();
  const drawLabel = (l: Label) => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const fs = l.small ? 44 : 50;
    const font = `600 ${fs}px Outfit, system-ui, sans-serif`;
    ctx.font = font;
    const ls = fs * 0.06;
    const tw = ctx.measureText(l.text).width + ls * l.text.length;
    const padX = fs * 0.9;
    const w = Math.ceil(tw + padX * 2 + fs * 0.7);
    const h = Math.ceil(fs * 2);
    canvas.width = w;
    canvas.height = h;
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
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.arc(padX * 0.85, h / 2, fs * 0.16, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = IVORY;
    ctx.textBaseline = 'middle';
    ctx.fillText(l.text, padX * 0.85 + fs * 0.5, h / 2 + fs * 0.04);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.minFilter = THREE.LinearFilter;
    tex.generateMipmaps = false;
    l.tex?.dispose();
    l.tex = tex;
    l.sprite.material.map = tex;
    l.sprite.material.needsUpdate = true;
    l.sprite.userData.aspect = w / h;
  };
  const addLabel = (keyName: string, text: string, pos: THREE.Vector3, d: number, small = false) => {
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, fog: false, opacity: 0 }));
    sprite.position.copy(pos);
    sprite.renderOrder = 10;
    const l: Label = { sprite, tex: null, text, d, small };
    drawLabel(l);
    labels.set(keyName, l);
    scene.add(sprite);
  };
  // Redraw once Outfit has loaded (the first draw may use the fallback face).
  let fontsAlive = true;
  void document.fonts?.load('600 50px Outfit').then(() => {
    if (fontsAlive) labels.forEach(drawLabel);
  });

  const halos: THREE.Sprite[] = [];
  const haloSprite = (color: string, size: number, opacity = 0.6) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: dotTex, color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending }));
    s.scale.setScalar(size);
    halos.push(s);
    return s;
  };

  // ---- monuments ----
  const at = (x: number, d: number, lift = 0) => new THREE.Vector3(x, groundY(x, d) + lift, -d);
  const box = (w: number, h: number, dp: number) => new THREE.BoxGeometry(w, h, dp);
  for (const lm of landmarks) {
    const g = new THREE.Group();
    const r = rng(Math.round(lm.d * 97) + lm.kind.length * 13);
    const [s0, s1] = lm.span ?? [lm.d - 30, lm.d + 30];
    let signY = 14;
    let signX = 0;

    if (lm.kind === 'genesis') {
      const base = trailH(lm.d);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(15.5, 0.9, 6, 40, Math.PI), toon(GOLD, 0.35));
      arch.position.set(0, base, -lm.d);
      const archGlow = new THREE.Mesh(new THREE.TorusGeometry(15.5, 1.9, 6, 40, Math.PI), glowMat(GOLD, 0.16));
      archGlow.position.copy(arch.position);
      g.add(arch, archGlow);
      for (const sx of [-1, 1]) {
        const foot = new THREE.Mesh(box(3.2, 2.2, 3.2), toon('#a8361a'));
        foot.position.copy(at(sx * 15.5, lm.d, 1));
        g.add(foot);
      }
      // Volcanic crystal pillars around the start.
      for (let i = 0; i < 16; i++) {
        const side = i % 2 ? 1 : -1;
        const x = side * (17 + r() * 18);
        const d = s0 + r() * (s1 - s0);
        const h = 4 + r() * 9;
        const m = new THREE.Mesh(new THREE.CylinderGeometry(0.2 + r() * 0.5, 1 + r() * 1.2, h, 6), toon(r() > 0.5 ? CORAL : '#ffb52a', 0.45));
        m.position.copy(at(x, d, h / 2 - 0.6));
        m.rotation.set((r() - 0.5) * 0.5, r() * Math.PI, (r() - 0.5) * 0.5);
        g.add(m);
      }
      signY = 11; // inside the arch, so it reads from the very first frame
    } else if (lm.kind === 'summer') {
      // Bobbing translucent jellyfish overhead.
      const jellyColors = [CORAL, SKY, IVORY, TEAL];
      for (let i = 0; i < 12; i++) {
        const jelly = new THREE.Group();
        const radius = 1.8 + r() * 1.8;
        const color = jellyColors[i % jellyColors.length];
        const bellMat = new THREE.MeshLambertMaterial({ color, emissive: color, emissiveIntensity: 0.25, transparent: true, opacity: 0.72, side: THREE.DoubleSide, depthWrite: false });
        const bell = new THREE.Mesh(new THREE.SphereGeometry(radius, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), bellMat);
        jelly.add(bell);
        const tentMat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false });
        const tentacles: THREE.Mesh[] = [];
        for (let k = 0; k < 6; k++) {
          const len = 3 + r() * 4;
          const t = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.02, len, 4), tentMat);
          t.geometry.translate(0, -len / 2, 0);
          const a = (k / 6) * Math.PI * 2;
          t.position.set(Math.cos(a) * radius * 0.6, 0, Math.sin(a) * radius * 0.6);
          tentacles.push(t);
          jelly.add(t);
        }
        const x = (r() - 0.5) * 44;
        const d = s0 + ((i + r() * 0.8) / 12) * (s1 - s0);
        const y0 = trailH(d) + 9 + r() * 9;
        jelly.position.set(x, y0, -d);
        const ph = r() * Math.PI * 2;
        animators.push((t) => {
          jelly.position.y = y0 + Math.sin(t * 0.9 + ph) * 1.2;
          bell.scale.set(1 + Math.sin(t * 1.8 + ph) * 0.06, 1 - Math.sin(t * 1.8 + ph) * 0.08, 1 + Math.sin(t * 1.8 + ph) * 0.06);
          tentacles.forEach((tn, k) => (tn.rotation.x = Math.sin(t * 1.4 + ph + k) * 0.25));
        });
        g.add(jelly);
      }
      // Coral arches beside the trail.
      for (let i = 0; i < 6; i++) {
        const side = i % 2 ? 1 : -1;
        const d = s0 + ((i + 0.5) / 6) * (s1 - s0);
        const R = 4 + r() * 3;
        const a = new THREE.Mesh(new THREE.TorusGeometry(R, 0.7 + r() * 0.4, 5, 18, Math.PI), toon(i % 3 === 0 ? CORAL : '#f2cf92', 0.15));
        a.position.copy(at(side * (19 + r() * 6), d, -0.4));
        a.rotation.y = Math.PI / 2 + (r() - 0.5) * 0.6;
        g.add(a);
      }
    } else if (lm.kind === 'crater') {
      const c = craters.find((cr) => cr.d === lm.d);
      if (c) {
        const floor = groundY(c.x, c.d);
        const rim = new THREE.Mesh(new THREE.TorusGeometry(c.r, 1.1, 5, 36), toon('#4a1a3a'));
        rim.rotation.x = Math.PI / 2;
        rim.position.set(c.x, trailH(c.d) + 0.9, -c.d);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(c.r - 1.6, 0.32, 4, 48), glowMat(CORAL, 0.9));
        ring.rotation.x = Math.PI / 2;
        ring.position.set(c.x, trailH(c.d) + 0.4, -c.d);
        g.add(rim, ring);
        // The obsidian meteor monolith, tilted and smouldering.
        const s = lm.scale ?? 1;
        const meteor = new THREE.Mesh(new THREE.OctahedronGeometry(3.2 * s, 0), toon('#1c0818', 0.05));
        meteor.scale.set(1, 2.4, 1);
        meteor.position.set(c.x, floor + 5.5 * s, -c.d);
        meteor.rotation.set(0.25, 0.4, 0.55 * -(lm.side ?? 1));
        const core = haloSprite(CORAL, 22 * s, 0.75);
        core.position.copy(meteor.position);
        const crackMat = glowMat(CORAL, 0.95);
        for (let k = 0; k < 3; k++) {
          const crack = new THREE.Mesh(box(0.25, 6 * s, 0.25), crackMat);
          crack.position.set((k - 1) * 0.9 * s, 0, 2.3 * s * 0.6);
          crack.rotation.z = (k - 1) * 0.35;
          meteor.add(crack);
        }
        g.add(meteor, core);
        // Smoke puffs rising from the impact.
        const smokeMat = new THREE.MeshLambertMaterial({ color: '#8a3a5a', transparent: true, opacity: 0.5, depthWrite: false, flatShading: true });
        for (let k = 0; k < 7; k++) {
          const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(2.4 + r() * 2, 0), smokeMat);
          const ph = k / 7;
          const ox = (r() - 0.5) * 4;
          animators.push((t) => {
            const p = (t * 0.06 + ph) % 1;
            puff.position.set(c.x + ox + p * 6, floor + 6 + p * 34, -c.d - p * 3);
            puff.scale.setScalar(0.6 + p * 1.8);
          });
          g.add(puff);
        }
        // Tilted fossil obelisks on the far side of the trail.
        for (let k = 0; k < 6; k++) {
          const h = 6 + r() * 6;
          const ob = new THREE.Mesh(box(1.4, h, 1.4), toon('#2a0c24', 0.04));
          const d = c.d - 34 + k * 13 + r() * 5;
          ob.position.copy(at(-(lm.side ?? 1) * (16.5 + r() * 6), d, h / 2 - 1));
          ob.rotation.set((r() - 0.5) * 0.5, r() * Math.PI, (r() - 0.5) * 0.7);
          g.add(ob);
        }
        signX = c.x * 0.55;
        signY = 13;
      }
    } else if (lm.kind === 'revival') {
      for (let i = 0; i < 3; i++) {
        const d = s0 + ((i + 0.5) / 3) * (s1 - s0);
        const gate = new THREE.Group();
        const gm = toon(GOLD, 0.22);
        for (const sx of [-1, 1]) {
          const pil = new THREE.Mesh(box(2.2, 14, 2.2), gm);
          pil.position.copy(at(sx * 15.6, d, 6.5));
          gate.add(pil);
        }
        const base = Math.max(groundY(-15.6, d), groundY(15.6, d));
        const lintel = new THREE.Mesh(box(34, 1.7, 2.6), gm);
        lintel.position.set(0, base + 13.8, -d);
        const glow = new THREE.Mesh(box(30, 0.4, 0.4), glowMat(IVORY, 0.85));
        glow.position.set(0, base + 12.7, -d + 1.4);
        gate.add(lintel, glow);
        g.add(gate);
      }
      signY = 20;
    } else if (lm.kind === 'summit') {
      const x = SPIRE_X;
      const plinth = new THREE.Mesh(new THREE.CylinderGeometry(5, 6.5, 2.4, 6), toon('#965c28'));
      plinth.position.copy(at(x, lm.d, 0.6));
      const spire = new THREE.Mesh(new THREE.ConeGeometry(3.4, 34, 8), toon(GOLD, 0.4));
      spire.position.copy(at(x, lm.d, 18));
      const crownY = groundY(x, lm.d) + 33;
      const ringsG = new THREE.Group();
      ringsG.position.set(x, crownY, -lm.d);
      const rings = [4.5, 6.8, 9.2].map((R, k) => {
        const m = new THREE.Mesh(new THREE.TorusGeometry(R, 0.3, 4, 48), glowMat(k === 1 ? IVORY : GOLD, 0.9));
        ringsG.add(m);
        return m;
      });
      const crown = haloSprite(GOLD, 26, 0.55);
      crown.position.copy(ringsG.position);
      animators.push((t) => {
        rings[0].rotation.set(t * 0.6, t * 0.4, 0);
        rings[1].rotation.set(Math.PI / 2 + Math.sin(t * 0.3) * 0.4, 0, t * 0.5);
        rings[2].rotation.set(t * -0.25, Math.PI / 3, t * 0.2);
      });
      g.add(plinth, spire, ringsG, crown);
      signX = SPIRE_X + 7;
      signY = 11;
    } else if (lm.kind === 'today') {
      // Glass RWA vault towers with lit window strips.
      const winTex = makeWindowTexture();
      textures.push(winTex);
      for (let i = 0; i < 10; i++) {
        const side = i % 2 ? 1 : -1;
        const h = 20 + r() * 30;
        const w = 5 + r() * 5;
        const d = s0 + r() * (s1 - s0);
        const x = side * (22 + r() * 26);
        const tower = new THREE.Mesh(
          box(w, h, w),
          new THREE.MeshToonMaterial({
            color: i % 3 === 0 ? TEAL : i % 3 === 1 ? '#2f62a0' : SKY,
            gradientMap: ramp,
            transparent: true,
            opacity: 0.86,
            emissive: IVORY,
            emissiveMap: winTex,
            emissiveIntensity: 0.8,
          }),
        );
        tower.position.copy(at(x, d, h / 2 - 1));
        g.add(tower);
      }
      // Concentric Alpenglow rings arching over the trail ahead, pulsing in sequence.
      const ringColors = [TEAL, SKY, IVORY];
      for (let i = 0; i < 6; i++) {
        const d = TRAIL_LEN - 44 + i * 13;
        const m = glowMat(ringColors[i % 3], 0.7);
        const ring = new THREE.Mesh(new THREE.TorusGeometry(17, 0.38, 4, 64), m);
        ring.position.set(0, trailH(d) - 3, -d);
        animators.push((t) => (m.opacity = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 1.6 - i * 0.7))));
        g.add(ring);
      }
      signY = 17;
    }

    scene.add(g);
    addLabel(lm.key, lm.label, new THREE.Vector3(signX, groundY(signX, lm.d) + signY, -lm.d), lm.d);
  }

  // Floating token beacons ($RAY, $ORCA, $BONK, $JUP, $WIF).
  for (const b of beacons) {
    const y = trailH(b.d) + 7.5;
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), toon(b.color, 0.55));
    gem.position.set(b.x, y, -b.d);
    const glow = haloSprite(b.color, 7, 0.5);
    glow.position.copy(gem.position);
    const ph = b.d * 0.37;
    animators.push((t) => {
      gem.rotation.y = t * 1.2 + ph;
      gem.position.y = y + Math.sin(t * 1.3 + ph) * 0.6;
      glow.position.y = gem.position.y;
    });
    scene.add(gem, glow);
    addLabel(`beacon-${b.ticker}`, b.ticker, new THREE.Vector3(b.x, y + 2.8, -b.d), b.d, true);
  }
  halos.forEach((h) => scene.add(h));

  // ---- the walker ----
  let d = clamp(input.startD, 0, TRAIL_LEN);
  let x = 0;
  let yaw = 0;
  let pitch = -0.03;
  let vF = 0;
  let vS = 0;
  let camY = groundY(0, d) + EYE;
  let bobPhase = 0;
  let auto = false;
  let paused = false;
  let moved = 0;
  let firstMoveSent = false;
  let dragging = false;
  let lastDragAt = 0;
  let glide: { from: number; to: number; fromX: number; toX: number; fromYaw: number; toYaw: number; fromPitch: number; toPitch: number; t0: number } | null = null;
  const pad = { move: 0, turn: 0 };
  const keys = new Set<string>();

  const setAutoState = (on: boolean) => {
    if (on && d >= TRAIL_LEN - 1) {
      d = 0; // from today, the walk starts over
      x = 0;
    }
    if (on === auto) return;
    auto = on;
    if (on) glide = null;
    cb.onAuto(on);
  };

  const MOVE_CODES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyQ', 'KeyE', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);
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
      if (!e.repeat) setAutoState(!auto);
      return;
    }
    if (e.code === 'KeyL' && !e.repeat) {
      void canvas.requestPointerLock?.();
    }
  };
  const onKeyUp = (e: KeyboardEvent) => {
    keys.delete(e.code === 'ShiftLeft' || e.code === 'ShiftRight' ? 'Shift' : e.code);
  };
  const onBlur = () => {
    keys.clear();
    pad.move = 0;
    pad.turn = 0;
    dragging = false;
  };
  let lastPX = 0;
  let lastPY = 0;
  let dragId: number | null = null;
  const look = (dx: number, dy: number) => {
    yaw -= dx * LOOK_K;
    pitch = clamp(pitch - dy * LOOK_K * 0.85, PITCH_MIN, PITCH_MAX);
    lastDragAt = performance.now();
  };
  const onPointerDown = (e: PointerEvent) => {
    if (paused || document.pointerLockElement === canvas) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    dragging = true;
    dragId = e.pointerId;
    lastPX = e.clientX;
    lastPY = e.clientY;
    canvas.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent) => {
    if (document.pointerLockElement === canvas) {
      if (!paused) look(e.movementX, e.movementY);
      return;
    }
    if (!dragging || e.pointerId !== dragId || paused) return;
    look(e.clientX - lastPX, e.clientY - lastPY);
    lastPX = e.clientX;
    lastPY = e.clientY;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (e.pointerId !== dragId) return;
    dragging = false;
    dragId = null;
    canvas.releasePointerCapture?.(e.pointerId);
  };
  let disposed = false;
  const onContextLost = (e: Event) => {
    e.preventDefault();
    if (!disposed) cb.onContextLost();
  };
  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('webglcontextlost', onContextLost);

  const resize = () => {
    const w = Math.max(1, host.clientWidth);
    const h = Math.max(1, host.clientHeight);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // A tall phone frame widens its vertical field so the world still reads.
    camera.fov = w < h ? 78 : 68;
    camera.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  resize();

  // ---- the frame loop ----
  const clock = { last: performance.now(), t: 0, tickAt: 0 };
  let currentEra = -1;
  const sunDir = new THREE.Vector3();
  let sunEl = mood(eras[0].id).sunEl;
  const lmD = landmarks.map((l) => l.d).sort((a, b) => a - b);
  let raf = 0;

  const frame = (now: number) => {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - clock.last) / 1000));
    clock.last = now;
    clock.t += dt;

    // Input.
    const has = (c: string) => keys.has(c);
    const f = paused ? 0 : (has('KeyW') || has('ArrowUp') ? 1 : 0) - (has('KeyS') || has('ArrowDown') ? 1 : 0) + pad.move;
    const s = paused ? 0 : (has('KeyD') ? 1 : 0) - (has('KeyA') ? 1 : 0);
    const turn = paused ? 0 : (has('ArrowRight') || has('KeyE') ? 1 : 0) - (has('ArrowLeft') || has('KeyQ') ? 1 : 0) + pad.turn;
    if (f || s || turn) {
      if (auto) setAutoState(false);
      glide = null;
    }
    yaw -= turn * TURN_RATE * dt;

    const prevD = d;
    const prevX = x;
    if (glide) {
      const p = clamp((now - glide.t0) / GLIDE_MS, 0, 1);
      const e = easeInOutCubic(p);
      d = glide.from + (glide.to - glide.from) * e;
      x = glide.fromX + (glide.toX - glide.fromX) * e;
      yaw = glide.fromYaw + (glide.toYaw - glide.fromYaw) * e;
      pitch = glide.fromPitch + (glide.toPitch - glide.fromPitch) * e;
      vF = 0;
      vS = 0;
      if (p >= 1) glide = null;
    } else if (auto && !paused) {
      vF += (AUTO_SPEED - vF) * (1 - Math.exp(-dt * 3));
      d += vF * dt;
      x += (0 - x) * (1 - Math.exp(-dt * 0.8));
      // Gaze gently angles toward the next monument ahead, unless the viewer is looking around.
      if (now - lastDragAt > 1600) {
        const next = lmD.find((v) => v > d + 6 && v < d + 70);
        const lm = next !== undefined ? landmarks.find((l) => l.d === next) : undefined;
        const lx = lm?.kind === 'crater' ? craters.find((c) => c.d === lm.d)?.x ?? 0 : lm?.kind === 'summit' ? SPIRE_X : 0;
        const target = next !== undefined ? clamp(Math.atan2(-(lx - x), next - d) * 0.6, -0.45, 0.45) : 0;
        yaw += (target - yaw) * (1 - Math.exp(-dt * 1.2));
        pitch += (0.02 - pitch) * (1 - Math.exp(-dt * 1));
      }
      if (d >= TRAIL_LEN) {
        d = TRAIL_LEN;
        setAutoState(false);
      }
    } else {
      const speed = WALK_SPEED * (has('Shift') ? SPRINT : 1);
      const k = 1 - Math.exp(-dt * 8);
      vF += (clamp(f, -1, 1) * speed - vF) * k;
      vS += (s * speed * 0.8 - vS) * k;
      const sy = Math.sin(yaw);
      const cy = Math.cos(yaw);
      x += (-sy * vF + cy * vS) * dt;
      d += (cy * vF + sy * vS) * dt;
    }
    x = clamp(x, -CORRIDOR, CORRIDOR);
    d = clamp(d, 0, TRAIL_LEN);
    const step = Math.hypot(d - prevD, x - prevX);
    moved += step;
    if (!firstMoveSent && moved > 1) {
      firstMoveSent = true;
      cb.onFirstMove();
    }
    const speedNow = dt > 0 ? step / dt : 0;
    bobPhase += speedNow * dt * 0.9;
    const bob = Math.sin(bobPhase * 2) * 0.07 * Math.min(1, speedNow / WALK_SPEED);
    const eyeTarget = groundY(x, d) + EYE + bob;
    camY += (eyeTarget - camY) * (1 - Math.exp(-dt * 12));
    camera.position.set(x, camY, -d);
    camera.rotation.set(pitch, yaw, 0);

    // Era look: sky, fog, lights, sun, ranges, particles.
    const { a, b, t } = eraBlend(eras, d);
    const pa = palettes[a];
    const pb = palettes[b];
    const mix = (pick: (p: EraColors) => THREE.Color, out: THREE.Color) => out.copy(pick(pa)).lerp(pick(pb), t);
    mix((p) => p.sky[0], skyUniforms.uTop.value);
    mix((p) => p.sky[1], skyUniforms.uMid.value);
    mix((p) => p.sky[2], skyUniforms.uHorizon.value);
    mix((p) => p.glow, skyUniforms.uGlow.value);
    (scene.fog as THREE.FogExp2).color.copy(skyUniforms.uHorizon.value).lerp(skyUniforms.uMid.value, 0.25);
    renderer.setClearColor((scene.fog as THREE.FogExp2).color);
    hemi.color.copy(skyUniforms.uMid.value).lerp(tmpA.set(IVORY), 0.35);
    mix((p) => p.ground[4], hemi.groundColor);
    mix((p) => p.glow, key.color);
    sunMat.color.copy(skyUniforms.uGlow.value);
    sunHaloMat.color.copy(skyUniforms.uGlow.value);
    sunHalo2Mat.color.copy(skyUniforms.uGlow.value);
    mix((p) => p.far, farMat.color).lerp(skyUniforms.uHorizon.value, 0.45);
    mix((p) => p.mid, midMat.color).lerp(skyUniforms.uHorizon.value, 0.2);

    const eraNow = t < 0.5 ? a : b;
    if (eraNow !== currentEra) {
      currentEra = eraNow;
      setParticleMode(mood(eras[eraNow].id).particles);
    }
    const elTarget = mood(eras[a].id).sunEl + (mood(eras[b].id).sunEl - mood(eras[a].id).sunEl) * t;
    sunEl += (elTarget - sunEl) * (1 - Math.exp(-dt * 2));
    const el = (sunEl * Math.PI) / 180;
    sunDir.set(0.28, Math.sin(el), -Math.cos(el)).normalize();
    skyUniforms.uSunDir.value.copy(sunDir);
    sky.position.copy(camera.position);
    sun.position.copy(camera.position).addScaledVector(sunDir, 1400);
    sun.lookAt(camera.position);
    ranges.position.set(camera.position.x, trailH(d) - 20, camera.position.z);
    key.position.copy(camera.position).addScaledVector(sunDir, 100);
    key.target.position.copy(camera.position);
    fill.position.copy(camera.position).add(tmpVec.set(-60, 40, 60));
    fill.target.position.copy(camera.position);

    // Particles wrap in a box around the walker.
    for (let i = 0; i < PCOUNT; i++) {
      const v = i * 3;
      let px = pPos[v] + pVel[v] * dt;
      let py = pPos[v + 1] + pVel[v + 1] * dt;
      let pz = pPos[v + 2] + pVel[v + 2] * dt;
      if (pMode === 'bubbles') px += Math.sin(clock.t * 1.3 + i) * 0.01;
      const rx = px - camera.position.x;
      const rz = pz - camera.position.z;
      if (rx > 70) px -= 140;
      else if (rx < -70) px += 140;
      if (rz > 90) pz -= 180;
      else if (rz < -90) pz += 180;
      const top = pMode === 'stars' ? 90 : 42;
      const floorY = pMode === 'stars' ? 22 : -6;
      const ry = py - camY;
      if (ry > top) py -= top - floorY;
      else if (ry < floorY) py += top - floorY;
      pPos[v] = px;
      pPos[v + 1] = py;
      pPos[v + 2] = pz;
    }
    pGeo.attributes.position.needsUpdate = true;

    for (const fn of animators) fn(clock.t, dt, d);

    // Labels: scale with distance (a steady ~26px badge on screen), fade in within ~110 units.
    labels.forEach((l) => {
      const dist = camera.position.distanceTo(l.sprite.position);
      const ahead = l.d - d;
      const fade = smoothstep(LABEL_FADE.none, LABEL_FADE.full, dist) * smoothstep(-26, -6, ahead);
      const mat = l.sprite.material;
      mat.opacity += (fade - mat.opacity) * (1 - Math.exp(-dt * 6));
      l.sprite.visible = mat.opacity > 0.01;
      const h = clamp(dist * (l.small ? 0.034 : 0.05), l.small ? 0.5 : 0.8, l.small ? 4 : 6.5);
      l.sprite.scale.set(h * (l.sprite.userData.aspect ?? 6), h, 1);
    });

    renderer.render(scene, camera);

    if (now - clock.tickAt > 100) {
      clock.tickAt = now;
      cb.onTick({ d, speed: Math.abs(vF) });
    }
  };
  raf = requestAnimationFrame(frame);

  return {
    glideTo(target: number) {
      let to = clamp(target, 0, TRAIL_LEN);
      let toX = 0;
      let toYaw = 0;
      let toPitch = -0.03;
      // An off-trail monument by this spot: stand back from a crater and face it; stand across the
      // trail from the summit spire (on the ATH day itself) and look up at it.
      const near = landmarks.find((l) => (l.kind === 'crater' || l.kind === 'summit') && Math.abs(l.d - to) < 22);
      if (near?.kind === 'crater') {
        const fx = craters.find((c) => c.d === near.d)?.x ?? 0;
        to = clamp(near.d - 17, 0, TRAIL_LEN);
        toYaw = Math.atan2(-fx, near.d - to) * 0.85;
        toPitch = -0.06;
      } else if (near?.kind === 'summit') {
        to = clamp(near.d + 0.1, 0, TRAIL_LEN); // on the ATH day itself
        toX = 9;
        toYaw = Math.atan2(-(SPIRE_X - toX), near.d - to);
        toPitch = 0.3;
      }
      if (auto) setAutoState(false);
      glide = { from: d, to, fromX: x, toX, fromYaw: Math.atan2(Math.sin(yaw), Math.cos(yaw)), toYaw, fromPitch: pitch, toPitch, t0: performance.now() };
    },
    setAuto: setAutoState,
    toggleAuto: () => setAutoState(!auto),
    setPaused(p: boolean) {
      paused = p;
      if (p) {
        keys.clear();
        pad.move = 0;
        pad.turn = 0;
        if (auto) setAutoState(false);
        if (document.pointerLockElement === canvas) document.exitPointerLock();
      }
    },
    setPad(p) {
      pad.move = paused ? 0 : p.move;
      pad.turn = paused ? 0 : p.turn;
    },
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
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      canvas.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('pointercancel', onPointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      if (document.pointerLockElement === canvas) document.exitPointerLock();
      const geos = new Set<THREE.BufferGeometry>();
      const mats = new Set<THREE.Material>();
      scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.geometry) geos.add(m.geometry);
        const mm = m.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mm)) mm.forEach((x2) => mats.add(x2));
        else if (mm) mats.add(mm);
      });
      geos.forEach((g2) => g2.dispose());
      mats.forEach((m2) => m2.dispose());
      textures.forEach((t2) => t2.dispose());
      labels.forEach((l) => l.tex?.dispose());
      labels.clear();
      scene.clear();
      renderer.dispose();
      renderer.forceContextLoss();
      canvas.remove();
    },
  };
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
