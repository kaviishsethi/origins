// Origins palettes — Phase 2A.
//
// Exact Kurzgesagt era colours from docs/storyboards/walk-v2.html (the benchmark), keyed by
// EraId (shared/eras.ts). Each era has a 3-stop sky, a horizon glow, far/mid ridge colours and
// five ground strata (lip, surface, band, band, deep). lerpHex/lerpPalette crossfade every colour
// (in OKLab) as the camera scrolls across an era boundary.

import type { EraId } from '../../../shared/eras.ts';
import type { FloraKey } from '../art/registry.ts';

/** Darkest ink anywhere (docs/CHARACTER.md §3). Never pure black or grey. */
export const INK = '#15122a';

export type Particles = 'stars' | 'bubbles' | 'embers' | 'snow' | 'none';

export interface EraPalette {
  id: string;
  /** Sky gradient stops, top → horizon. */
  sky: [string, string, string];
  /** Horizon glow. */
  glow: string;
  /** Far mountain ridge. */
  far: string;
  /** Mid mountain ridge. */
  mid: string;
  /** Five ground strata: lip, surface, band, band, deep. */
  ground: [string, string, string, string, string];
  particles: Particles;
  /** Foreground flora assets for this era (docs/CHARACTER.md §6). */
  flora: readonly FloraKey[];
  /** Wisp cloud fill, or null. */
  cloud: string | null;
  /** Draw the sun. */
  sun: boolean;
  /** Volcanic smoke plume colour, or null. */
  smoke: string | null;
  /** Underwater light shafts. */
  shafts: boolean;
  /** Glowing crust cracks. */
  cracks: boolean;
  /** First Cities skyline. */
  skyline: boolean;
}

type Overrides = Partial<Omit<EraPalette, 'id' | 'sky' | 'glow' | 'far' | 'mid' | 'ground'>>;

function palette(
  id: string,
  sky: [string, string, string],
  glow: string,
  far: string,
  mid: string,
  ground: [string, string, string, string, string],
  o: Overrides = {},
): EraPalette {
  return {
    id,
    sky,
    glow,
    far,
    mid,
    ground,
    particles: 'none',
    flora: [],
    cloud: null,
    sun: false,
    smoke: null,
    shafts: false,
    cracks: false,
    skyline: false,
    ...o,
  };
}

const hadean = palette(
  'hadean',
  ['#12061f', '#3a0c3a', '#ff6a2a'],
  '#ffb347',
  '#5a1640',
  '#3a0c30',
  ['#fff0a0', '#ffb52a', '#ff8a1a', '#e0601a', '#a8361a'],
  { particles: 'stars', flora: ['lava-rocks'], cloud: '#5a1a4a', smoke: '#7a2a5a' },
);

const firstLife = palette(
  'first-life',
  ['#061a40', '#0c4a80', '#3fc3c9'],
  '#a8fff0',
  '#1a5a8a',
  '#164a78',
  ['#c8fff0', '#3fa89f', '#2f8f8a', '#237070', '#164c50'],
  { particles: 'bubbles', flora: ['reef'] },
);

const cambrian = palette(
  'cambrian',
  ['#05235e', '#0d5fc0', '#3cc0ee'],
  '#b8f6ff',
  '#2a72c0',
  '#1f58a8',
  ['#fff6d8', '#f2cf92', '#ddb072', '#bd8c58', '#8f6440'],
  { particles: 'bubbles', flora: ['reef'], shafts: true },
);

const devonian = palette(
  'devonian',
  ['#0a0826', '#241e66', '#6a5cf0'],
  '#c8bcff',
  '#2e2878',
  '#221c5c',
  ['#d8d0ff', '#4a3a8a', '#3e3078', '#322664', '#221848'],
  { particles: 'stars', flora: ['fern'], cloud: '#3a3290' },
);

const giants = palette(
  'giants',
  ['#1f6ab8', '#6ab8e0', '#e8f6c0'],
  '#fffbe0',
  '#8ab8b0',
  '#5a9a7a',
  ['#e2ff9a', '#5aa02e', '#4a8a26', '#3a721e', '#2a5a16'],
  { flora: ['cycad', 'conifer'], cloud: '#ffffff', sun: true },
);

const asteroid = palette(
  'asteroid',
  ['#120526', '#4a1060', '#ff5a2a'],
  '#ffc060',
  '#5a1848',
  '#3a0e36',
  ['#ff9a4a', '#4a1a3a', '#3a1230', '#2a0c24', '#1c0818'],
  { particles: 'stars', flora: ['lava-rocks'], cloud: '#6a1a4a', smoke: '#8a3a5a', cracks: true },
);

const mammals = palette(
  'mammals',
  ['#41608e', '#9eb2c6', '#f2ddb0'],
  '#fff2d0',
  '#9aa8b0',
  '#7a8a80',
  ['#fff0c0', '#a89660', '#928250', '#7a6c42', '#5e5232'],
  { flora: ['fern', 'conifer'], cloud: '#fff6e8', sun: true },
);

const summit = palette(
  'summit',
  ['#2a2aa0', '#e87a8a', '#ffd88a'],
  '#fff0b0',
  '#b07a9a',
  '#8a5a7a',
  ['#fff0a0', '#c8803a', '#b06e30', '#965c28', '#7a4a20'],
  { flora: ['grass', 'conifer'], cloud: '#ffd0c0', sun: true },
);

const iceAge = palette(
  'ice-age',
  ['#2f62a0', '#79b4de', '#eaf8ff'],
  '#ffffff',
  '#b2d4ec',
  '#8cbcdc',
  ['#ffffff', '#d6ecf8', '#b6d8ee', '#94c2e2', '#6a9ec8'],
  { particles: 'snow', flora: ['ice'], cloud: '#ffffff', sun: true },
);



/** Share-card finale (docs/storyboards/walk-v2.html `night`). */
export const NIGHT_PALETTE = palette(
  'night',
  ['#06041a', '#1a1050', '#4a3aa0'],
  '#b8a8ff',
  '#2a2070',
  '#1e1858',
  ['#e0e6ff', '#5a6ab0', '#4a5a9e', '#3a4a88', '#263468'],
  { particles: 'stars', flora: ['ice'] },
);

/** Late-era accent: First Cities (wallet stops / SOL ETF hall & Firedancer tower). */
export const FIRST_CITIES_PALETTE = palette(
  'first-cities',
  ['#070c34', '#1a2880', '#5a78ff'],
  '#c0ccff',
  '#25358e',
  '#1a266a',
  ['#c0caff', '#3a4aa0', '#303e8c', '#263276', '#1a2254'],
  { particles: 'stars', flora: ['first-cities'], skyline: true },
);

/** Every EraId (the eight chapters plus the two retired ids), keyed by EraId (shared/eras.ts). */
export const PALETTES: Record<EraId, EraPalette> = {
  hadean,
  'first-life': firstLife,
  cambrian,
  devonian,
  giants,
  asteroid,
  mammals,
  summit,
  'first-cities': FIRST_CITIES_PALETTE,
  'ice-age': iceAge,
};

/** Late-era accent: Stone Age (embers, warm firelight). */
export const STONE_PALETTE = palette(
  'stone',
  ['#1c0f4c', '#7a2a78', '#ff8a4a'],
  '#ffd06a',
  '#7e3466',
  '#5a2050',
  ['#ffc080', '#c8582f', '#a8462a', '#863422', '#5e2418'],
  { particles: 'embers', flora: ['grass'], cloud: '#c85a7a', sun: true, smoke: '#4a1a3a' },
);

// ---------------------------------------------------------------------------
// Colour interpolation — the scroll crossfade between eras.
// ---------------------------------------------------------------------------

function clamp01(t: number): number {
  return t < 0 ? 0 : t > 1 ? 1 : t;
}

function hexToRgb(hex: string): [number, number, number] {
  let h = hex.replace('#', '').trim();
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length !== 6) return [0, 0, 0];
  const n = parseInt(h, 16);
  if (Number.isNaN(n)) return [0, 0, 0];
  return [(n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function rgbToHex(r: number, g: number, b: number): string {
  const c = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  return `#${c(r)}${c(g)}${c(b)}`;
}

// OKLab (Björn Ottosson): a perceptual space, so a teal → purple crossfade passes through clean
// blues instead of RGB's grey-olive mud.
const toLin = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
};
const toSrgb = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);

function rgbToOklab([r8, g8, b8]: [number, number, number]): [number, number, number] {
  const r = toLin(r8);
  const g = toLin(g8);
  const b = toLin(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToRgb([L, A, B]: [number, number, number]): [number, number, number] {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const ch = (v: number) => Math.max(0, Math.min(255, toSrgb(Math.max(0, v))));
  return [
    ch(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    ch(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    ch(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  ];
}

/** Interpolate between two hex colours in OKLab (t is clamped to [0, 1]). */
export function lerpHex(a: string, b: string, t: number): string {
  const k = clamp01(t);
  if (k === 0) return a;
  if (k === 1) return b;
  const A = rgbToOklab(hexToRgb(a));
  const B = rgbToOklab(hexToRgb(b));
  return rgbToHex(...oklabToRgb([A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k]));
}

type RGB3 = [string, string, string];
type Strata5 = [string, string, string, string, string];

function lerpRGB(a: RGB3, b: RGB3, k: number): RGB3 {
  return [lerpHex(a[0], b[0], k), lerpHex(a[1], b[1], k), lerpHex(a[2], b[2], k)];
}

function lerpStrata(a: Strata5, b: Strata5, k: number): Strata5 {
  return [
    lerpHex(a[0], b[0], k),
    lerpHex(a[1], b[1], k),
    lerpHex(a[2], b[2], k),
    lerpHex(a[3], b[3], k),
    lerpHex(a[4], b[4], k),
  ];
}

/** Crossfade every colour channel between two palettes; structural flags snap at t = 0.5. */
export function lerpPalette(a: EraPalette, b: EraPalette, t: number): EraPalette {
  const k = clamp01(t);
  const snap = <T>(x: T, y: T): T => (k < 0.5 ? x : y);
  return {
    id: snap(a.id, b.id),
    sky: lerpRGB(a.sky, b.sky, k),
    glow: lerpHex(a.glow, b.glow, k),
    far: lerpHex(a.far, b.far, k),
    mid: lerpHex(a.mid, b.mid, k),
    ground: lerpStrata(a.ground, b.ground, k),
    particles: snap(a.particles, b.particles),
    flora: snap(a.flora, b.flora),
    cloud: a.cloud && b.cloud ? lerpHex(a.cloud, b.cloud, k) : snap(a.cloud, b.cloud),
    sun: snap(a.sun, b.sun),
    smoke: a.smoke && b.smoke ? lerpHex(a.smoke, b.smoke, k) : snap(a.smoke, b.smoke),
    shafts: snap(a.shafts, b.shafts),
    cracks: snap(a.cracks, b.cracks),
    skyline: snap(a.skyline, b.skyline),
  };
}
