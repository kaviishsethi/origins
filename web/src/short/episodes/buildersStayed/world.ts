// Ep 2, The Builders Stayed: its world. Solana's road crosses an alpine valley on a viaduct (the series' raised road,
// Rush Hour's), seen over one year, from Christmas 2022 to Christmas 2023: snow at night, a clear February day, the
// spring thaw, a June storm, a summer market, autumn, and December snow again. What arrives over the year stays (the
// hotspots' lights on the hillside, the shops along the road), so the valley fills up as the story goes. The road, its
// cars and the keepers are the series' own; the valley and everything in it are this episode's.

import { clamp, easeInOut, easeOut, hash, lerp, setFont } from '../../engine/kit.ts';
import { drawGlow, drawLabel, drawLightGlow, withAlpha } from '../../history/toon.ts';
import * as Rd from '../rushHour/world.ts';

type G = CanvasRenderingContext2D;
const W = 1280;
const H = 720;
const TAU = Math.PI * 2;
export const { mix, ROAD, drawCar, drawRoad, drawEngineer, drawParcel, drawVan, drawName } = Rd;

// --- The light and the season --------------------------------------------------------------------------------------------

/** One moment of the year: the road's colours (Rush Hour's Sky) and the valley's. */
export interface Valley extends Rd.Sky {
  /** The moon, 0..1, at (sunX, sunY) when the sun is down. */
  moon: number;
  snow: string;
  snowLo: string;
  pine: string;
  meadow: string;
  /** The broadleaf trees' leaves: blossom, green or turning. */
  leaf: string;
  window: string;
  /** Snow lying on the valley floor, the hills, the trees and the roofs, 0..1 (the peaks keep theirs all year). */
  cover: number;
  /** Leaves on the broadleaf trees, 0 (bare) to 1. */
  leaves: number;
  /** The colour shadows fall to, and how far the built things are dimmed toward it. */
  shade: string;
  dim: number;
}

const XMAS: Valley = {
  top: '#060a1f', mid: '#14204a', low: '#2f3c70', sun: '#eef2ff', sunX: 1010, sunY: 118, sunR: 0, stars: 1, cloud: '#1e2a58',
  far: '#2c3768', hill: '#1d2752', near: '#151d44', ground: '#9fb0d8', deck: '#55608f', deckLo: '#3c4572', asphalt: '#1d2240',
  line: '#9aa2d0', rim: '#a8b8ff', glass: '#2b3f72', glassLo: '#16204a', lit: 1, moon: 1, snow: '#cdd8f2', snowLo: '#8494c4',
  pine: '#13284a', meadow: '#2a3f5a', leaf: '#3a2e44', window: '#ffd98a', cover: 1, leaves: 0, shade: '#0a0f2a', dim: 0.25,
};
const WINTER: Valley = {
  top: '#5d7da6', mid: '#a7bed6', low: '#e4ebf2', sun: '#fff8ea', sunX: 980, sunY: 150, sunR: 28, stars: 0, cloud: '#f2f5fa',
  far: '#7b8db0', hill: '#6e819f', near: '#5a6c8c', ground: '#eef3fa', deck: '#e6eaf1', deckLo: '#b6becd', asphalt: '#4a5468',
  line: '#f2f2ee', rim: '#ffffff', glass: '#9ab8d8', glassLo: '#5878a0', lit: 0.15, moon: 0, snow: '#f6f9fe', snowLo: '#b6c5dd',
  pine: '#2d5752', meadow: '#7c9a7a', leaf: '#5a4a50', window: '#ffe2a0', cover: 1, leaves: 0, shade: '#3a4a6a', dim: 0.05,
};
/** A cloudless February day: the year's deepest blue, so the freeze has colour to drain. */
const CLEAR: Valley = {
  top: '#0f47a8', mid: '#2f76d0', low: '#7fb6ee', sun: '#fff3d6', sunX: 980, sunY: 140, sunR: 30, stars: 0, cloud: '#e3efff',
  far: '#5d7fb6', hill: '#4f74a6', near: '#3f6290', ground: '#f4f9ff', deck: '#eaeef6', deckLo: '#aab8d0', asphalt: '#3e4a66',
  line: '#f8f6ee', rim: '#ffffff', glass: '#8cc4f0', glassLo: '#4a7fb8', lit: 0, moon: 0, snow: '#fbfdff', snowLo: '#9dbbe6',
  pine: '#1c5a4c', meadow: '#7c9a7a', leaf: '#5a4a50', window: '#ffe2a0', cover: 1, leaves: 0, shade: '#2a4a80', dim: 0,
};
const SPRING: Valley = {
  top: '#3f86d0', mid: '#8cc4ea', low: '#e8f4f0', sun: '#fffbe8', sunX: 300, sunY: 128, sunR: 34, stars: 0, cloud: '#ffffff',
  far: '#7f97b8', hill: '#78bb6e', near: '#5ca55c', ground: '#7fc06a', deck: '#f2eee4', deckLo: '#c9c2b2', asphalt: '#3f4a5c',
  line: '#f8f2df', rim: '#fffbe6', glass: '#94c6ea', glassLo: '#4f84b5', lit: 0, moon: 0, snow: '#ffffff', snowLo: '#c9d8ee',
  pine: '#2f6e4e', meadow: '#8fd07a', leaf: '#b5e08a', window: '#ffe9b0', cover: 0, leaves: 0.9, shade: '#2d4a6a', dim: 0,
};
const STORM: Valley = {
  top: '#232a45', mid: '#3f4a6b', low: '#6b7590', sun: '#dfe3f0', sunX: 900, sunY: 140, sunR: 0, stars: 0, cloud: '#3a4260',
  far: '#4a5470', hill: '#3d6a4e', near: '#2f5a42', ground: '#3a6a46', deck: '#a4a7b8', deckLo: '#777b90', asphalt: '#2c3044',
  line: '#c8cad8', rim: '#b8c4ff', glass: '#566a92', glassLo: '#2e3d62', lit: 0.5, moon: 0, snow: '#c9d0e0', snowLo: '#8790a8',
  pine: '#1f4036', meadow: '#3f7048', leaf: '#2f6a3a', window: '#ffd98a', cover: 0, leaves: 1, shade: '#141a30', dim: 0.3,
};
const SUMMER: Valley = {
  top: '#2c78c8', mid: '#74b8e6', low: '#f3ecd2', sun: '#fff8e0', sunX: 640, sunY: 96, sunR: 34, stars: 0, cloud: '#ffffff',
  far: '#8aa0bd', hill: '#6db15c', near: '#569e4c', ground: '#6cae55', deck: '#f4f0e6', deckLo: '#cbc4b5', asphalt: '#3d495b',
  line: '#f8f0dc', rim: '#ffffff', glass: '#92c3ea', glassLo: '#4d80b3', lit: 0, moon: 0, snow: '#ffffff', snowLo: '#d0dcee',
  pine: '#2d6a45', meadow: '#86c868', leaf: '#4f9a3e', window: '#ffe9b0', cover: 0, leaves: 1, shade: '#2a4a5a', dim: 0,
};
const AUTUMN: Valley = {
  top: '#3a3f78', mid: '#c27a6a', low: '#ffc98a', sun: '#ffe0a0', sunX: 1060, sunY: 300, sunR: 44, stars: 0, cloud: '#ffd2b0',
  far: '#8a7fa0', hill: '#ad7440', near: '#8c5832', ground: '#9a6a3a', deck: '#f2d9bf', deckLo: '#c29f83', asphalt: '#3e3a50',
  line: '#ffe2bc', rim: '#ffd7a0', glass: '#b88aa0', glassLo: '#6a4a6e', lit: 0.3, moon: 0, snow: '#fff0e0', snowLo: '#d8b8b0',
  pine: '#3a5a40', meadow: '#a8823e', leaf: '#e8892e', window: '#ffd98a', cover: 0, leaves: 0.75, shade: '#2a2040', dim: 0.05,
};
const DECEMBER: Valley = { ...XMAS, top: '#070b22', mid: '#18224e', low: '#3b3d76', window: '#ffd27a', cloud: '#232c5e' };

const LIGHTS: readonly Valley[] = [XMAS, WINTER, CLEAR, SPRING, STORM, SUMMER, AUTUMN, DECEMBER];
/** The film's moments of the year, as points `valleyAt` takes (fractions fall between two). */
export const LIGHT = { xmas: 0, winter: 1, clear: 2, spring: 3, storm: 4, summer: 5, autumn: 6, december: 7 } as const;

/** The valley at d, a point between two of the year's moments (LIGHT). */
export function valleyAt(d: number): Valley {
  const i = clamp(Math.floor(d), 0, LIGHTS.length - 2);
  return mixLights(i, i + 1, clamp(d - i));
}

/** The valley `p` of the way from one of the year's moments to any other (LIGHT), straight across, without passing
 *  through the moments between. */
export function mixLights(from: number, to: number, p: number): Valley {
  const a = LIGHTS[from];
  const b = LIGHTS[to];
  const out: Record<string, string | number> = {};
  for (const k of Object.keys(a) as (keyof Valley)[]) {
    const va = a[k];
    const vb = b[k];
    out[k] = typeof va === 'number' ? lerp(va, vb as number, p) : mix(va, vb as string, p);
  }
  return out as unknown as Valley;
}

/** A built thing's colour in this light. */
export const lit = (s: Valley, c: string) => mix(c, s.shade, s.dim);
/** Ground colour under the season's snow. */
const covered = (s: Valley, c: string, k = 1) => mix(c, s.snow, clamp(s.cover * k));

// --- Layout --------------------------------------------------------------------------------------------------------------

/** Where the valley floor meets the hills behind the road. */
export const FLOOR = 470;
/** Where people in front of the road stand. */
export const GROUND = 700;
/** The pass the road climbs to on the left, and its switchbacks up the mountain from the valley. */
export const PASS = { x: 300, y: 292 } as const;
const SWITCHBACKS: readonly [number, number][] = [[-30, 478], [196, 446], [70, 410], [236, 372], [128, 338], [PASS.x, PASS.y + 4]];
const BACK: readonly [number, number][] = [
  [-20, 250], [90, 176], [170, 118], [250, 172], [330, 146], [430, 92], [540, 158], [640, 126], [760, 66], [880, 146],
  [960, 112], [1060, 80], [1170, 156], [1300, 116],
];
const FRONT: readonly [number, number][] = [
  [-20, 330], [110, 246], [205, 228], [PASS.x, PASS.y], [392, 236], [470, 262], [560, 338], [690, 398], [800, 392],
  [930, 352], [1040, 372], [1150, 340], [1300, 360],
];
/** The village on the right shoulder: x, width, roof height, ground. */
export const CHALETS: readonly [number, number, number, number][] = [
  [868, 40, 22, 446], [924, 50, 26, 440], [990, 38, 20, 448], [1046, 54, 28, 438], [1116, 42, 22, 444], [1178, 48, 26, 440],
  [1236, 40, 22, 446], [600, 40, 22, 452], [656, 34, 18, 456],
];
/** The road's own dark posts along its far rail, where the festoon hangs. */
const POST_STEP = 92;
/** The ground runs on this far below the stage, for shots that look past its bottom edge (the close's, of the builders
 *  under the viaduct, looks furthest). */
const DEEP = H + 220;

// --- Sky -------------------------------------------------------------------------------------------------------------------

const STARS = Array.from({ length: 140 }, (_, i) => ({ x: hash(i * 3 + 1) * W, y: hash(i * 3 + 2) * 330, r: 0.6 + hash(i * 3 + 3) * 1.3 }));
const CLOUDS: [number, number, number][] = [[170, 132, 170], [560, 84, 120], [880, 168, 200], [1210, 104, 140], [1530, 150, 170]];

export function drawSky(g: G, s: Valley, t: number, storm = 0): void {
  const lg = g.createLinearGradient(0, 0, 0, FLOOR);
  lg.addColorStop(0, s.top);
  lg.addColorStop(0.6, s.mid);
  lg.addColorStop(1, s.low);
  g.fillStyle = lg;
  g.fillRect(0, 0, W, DEEP);
  if (s.stars > 0.01) {
    g.fillStyle = '#eef0ff';
    for (const [i, st] of STARS.entries()) {
      g.globalAlpha = s.stars * (0.45 + 0.4 * Math.sin(t * 1.3 + i)) * (1 - st.y / 360);
      g.beginPath();
      g.arc(st.x, st.y, st.r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  if (s.moon > 0.01) {
    drawGlow(g, '#dfe6ff', s.sunX, s.sunY, 150, 0.35 * s.moon);
    g.globalAlpha = s.moon;
    g.fillStyle = '#f3f5ff';
    g.beginPath();
    g.arc(s.sunX, s.sunY, 26, 0, TAU);
    g.fill();
    g.fillStyle = withAlpha('#c9cfee', 0.6);
    for (const [dx, dy, r] of [[-8, -6, 6], [7, 5, 4], [-3, 10, 3]]) {
      g.beginPath();
      g.arc(s.sunX + dx, s.sunY + dy, r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  if (s.sunR > 0.5) {
    drawGlow(g, s.sun, s.sunX, s.sunY, s.sunR * 6, 0.5);
    g.fillStyle = s.sun;
    g.beginPath();
    g.arc(s.sunX, s.sunY, s.sunR, 0, TAU);
    g.fill();
  }
  const span = W + 420;
  const tone = mix(s.cloud, '#2a3050', storm * 0.6);
  for (const [i, [x0, y, w]] of CLOUDS.entries()) {
    const x = ((((x0 - t * (5 + storm * 30)) % span) + span) % span) - 210;
    cloud(g, x, y + storm * 30, w * (1 + storm * 0.8), tone, s.top, i);
  }
}

function cloud(g: G, x: number, y: number, w: number, color: string, shadeTo: string, seed: number): void {
  g.save();
  g.beginPath();
  g.rect(x - w, y - w, w * 2, w + 8);
  g.clip();
  g.beginPath();
  g.roundRect(x - w / 2, y - 14, w, 22, 11);
  for (const [dx, dy, r] of [[-0.18, -14, 0.17], [0.1 + 0.05 * hash(seed), -16, 0.22], [0.32, -10, 0.12]]) {
    g.moveTo(x + (dx + r) * w, y + dy);
    g.arc(x + dx * w, y + dy, r * w, 0, TAU);
  }
  g.fillStyle = color;
  g.fill();
  g.clip();
  g.fillStyle = mix(color, shadeTo, 0.22);
  g.fillRect(x - w, y - 2, w * 2, 10);
  g.restore();
}

// --- Mountains, the pass and the hills -------------------------------------------------------------------------------------

/** A jagged line through the given peaks, with small teeth between them. */
function range(g: G, pts: readonly [number, number][], base: number, seed: number): void {
  g.beginPath();
  g.moveTo(pts[0][0], base);
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    if (i > 0) {
      const [px, py] = pts[i - 1];
      const mx = (px + x) / 2 + (hash(seed + i) - 0.5) * 24;
      const my = (py + y) / 2 + 10 + hash(seed + i * 3) * 14;
      g.lineTo(mx, my);
    }
    g.lineTo(x, y);
  }
  g.lineTo(pts[pts.length - 1][0], base);
  g.closePath();
}

/** Where the snow on a peak ends, below its top: the peaks keep theirs all year; winter brings it down the slopes. */
function snowcap(g: G, pts: readonly [number, number][], depth: number, color: string, seed: number): void {
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const l = pts[i - 1] ?? [x - 80, y + 80];
    const r = pts[i + 1] ?? [x + 80, y + 80];
    const d = depth * (0.7 + 0.5 * hash(seed + i * 7));
    const lx = lerp(x, l[0], d / Math.max(30, l[1] - y + 30));
    const rx = lerp(x, r[0], d / Math.max(30, r[1] - y + 30));
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(lx, y + d);
    for (let k = 1; k <= 4; k++) {
      const u = k / 5;
      g.lineTo(lerp(lx, rx, u), y + d * (k % 2 ? 0.72 : 1.05));
    }
    g.lineTo(rx, y + d);
    g.closePath();
    g.fill();
  }
}

/** The back range, the front range with its pass and switchbacks, and haze between them. Close shots that leave the
 *  mountain out of frame drop the switchbacks (`pass` false), which would float in the sky as a crack. */
export function drawMountains(g: G, s: Valley, pass = true): void {
  const back = mix(s.far, s.low, 0.35);
  g.fillStyle = back;
  range(g, BACK, FLOOR, 11);
  g.fill();
  snowcap(g, BACK, 46 + 50 * s.cover, mix(s.snow, s.low, 0.3), 3);
  haze(g, s, 150, 330, 0.3);
  g.fillStyle = s.far;
  range(g, FRONT, FLOOR, 23);
  g.fill();
  // The sunlit faces: a lighter wash on the left of every peak.
  g.save();
  range(g, FRONT, FLOOR, 23);
  g.clip();
  g.fillStyle = withAlpha(s.rim, 0.08);
  for (const [x, y] of FRONT) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x - 140, FLOOR);
    g.lineTo(x - 20, FLOOR);
    g.closePath();
    g.fill();
  }
  g.restore();
  snowcap(g, FRONT.slice(0, 7), 30 + 70 * s.cover, s.snowLo, 5);
  snowcap(g, FRONT.slice(0, 7), 18 + 54 * s.cover, s.snow, 5);
  if (pass) drawSwitchbacks(g, s);
  haze(g, s, 300, FLOOR, 0.28);
}

/** The road up to the pass, a thin zigzag narrowing as it climbs. */
function drawSwitchbacks(g: G, s: Valley): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let i = 1; i < SWITCHBACKS.length; i++) {
    const [x0, y0] = SWITCHBACKS[i - 1];
    const [x1, y1] = SWITCHBACKS[i];
    const w = lerp(9, 3, i / SWITCHBACKS.length);
    g.strokeStyle = lit(s, s.deckLo);
    g.lineWidth = w + 3;
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
    g.strokeStyle = mix(s.asphalt, s.snow, s.cover * 0.35);
    g.lineWidth = w;
    g.stroke();
  }
}

/** A point `u` (0 at the valley, 1 at the pass) along the switchbacks, with the scale a car has there. */
export function passPoint(u: number): { x: number; y: number; s: number; dir: 1 | -1 } {
  const segs = SWITCHBACKS.length - 1;
  const f = clamp(u) * segs;
  const i = Math.min(segs - 1, Math.floor(f));
  const p = f - i;
  const [x0, y0] = SWITCHBACKS[i];
  const [x1, y1] = SWITCHBACKS[i + 1];
  return { x: lerp(x0, x1, p), y: lerp(y0, y1, p), s: lerp(0.24, 0.1, clamp(u)), dir: x1 >= x0 ? 1 : -1 };
}

function haze(g: G, s: Valley, y0: number, y1: number, a: number): void {
  const hg = g.createLinearGradient(0, y0, 0, y1);
  hg.addColorStop(0, withAlpha(s.low, 0));
  hg.addColorStop(0.6, withAlpha(s.low, a));
  hg.addColorStop(1, withAlpha(s.low, 0));
  g.fillStyle = hg;
  g.fillRect(0, y0, W, y1 - y0);
}

const hillY = (x: number) => FLOOR - 26 - 18 * Math.sin(x * 0.0052 + 1.1) - 9 * Math.sin(x * 0.013 + 0.4);
const PINES = Array.from({ length: 70 }, (_, i) => {
  const x = hash(i * 5 + 1) * (W + 40) - 20;
  return { x, y: hillY(x) + 6 + hash(i * 5 + 2) * 22, h: 16 + hash(i * 5 + 3) * 16 };
}).sort((a, b) => a.y - b.y);
const BROADLEAF = [70, 250, 420, 540, 760, 830, 1000, 1110, 1250].map((x, i) => ({ x, y: hillY(x) + 22 + hash(i + 40) * 12, r: 12 + hash(i + 50) * 5 }));

/** The hills behind the road: the meadow (under snow in winter), pines, broadleaf trees and the village. */
export function drawHills(g: G, s: Valley, t: number, hotspots = 0): void {
  g.fillStyle = covered(s, s.hill, 0.9);
  g.beginPath();
  g.moveTo(0, DEEP);
  for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, hillY(x));
  g.lineTo(W, DEEP);
  g.closePath();
  g.fill();
  g.fillStyle = withAlpha(s.rim, 0.16);
  for (let x = 0; x <= W; x += 10) g.fillRect(x, hillY(x), 10, 2);
  for (const c of CHALETS) drawChalet(g, s, c, hotspots);
  for (const p of PINES) pine(g, s, p.x, p.y, p.h);
  for (const b of BROADLEAF) broadleaf(g, s, b.x, b.y, b.r, t);
  // The valley floor, under the road.
  g.fillStyle = covered(s, s.meadow);
  g.fillRect(0, FLOOR + 8, W, DEEP - FLOOR - 8);
  const fg = g.createLinearGradient(0, FLOOR, 0, FLOOR + 40);
  fg.addColorStop(0, withAlpha(s.low, 0.25));
  fg.addColorStop(1, withAlpha(s.low, 0));
  g.fillStyle = fg;
  g.fillRect(0, FLOOR, W, 40);
}

function pine(g: G, s: Valley, x: number, y: number, h: number): void {
  const c = s.pine;
  g.fillStyle = c;
  g.beginPath();
  g.moveTo(x, y - h);
  g.lineTo(x + h * 0.36, y - h * 0.3);
  g.lineTo(x + h * 0.22, y - h * 0.3);
  g.lineTo(x + h * 0.44, y);
  g.lineTo(x - h * 0.44, y);
  g.lineTo(x - h * 0.22, y - h * 0.3);
  g.lineTo(x - h * 0.36, y - h * 0.3);
  g.closePath();
  g.fill();
  if (s.cover > 0.05) {
    g.fillStyle = withAlpha(s.snow, s.cover);
    g.beginPath();
    g.moveTo(x, y - h);
    g.lineTo(x + h * 0.2, y - h * 0.6);
    g.lineTo(x - h * 0.2, y - h * 0.6);
    g.closePath();
    g.fill();
    g.fillRect(x - h * 0.3, y - h * 0.32, h * 0.6, 2.5);
  }
}

function broadleaf(g: G, s: Valley, x: number, y: number, r: number, t: number): void {
  g.strokeStyle = mix('#4a3a3a', s.shade, 0.3);
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(x, y);
  g.lineTo(x, y - r * 1.4);
  g.moveTo(x, y - r * 0.9);
  g.lineTo(x - r * 0.6, y - r * 1.7);
  g.moveTo(x, y - r * 1.1);
  g.lineTo(x + r * 0.55, y - r * 1.9);
  g.stroke();
  if (s.cover > 0.05) {
    g.strokeStyle = withAlpha(s.snow, s.cover * 0.8);
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x - r * 0.62, y - r * 1.72);
    g.lineTo(x - r * 0.3, y - r * 1.3);
    g.moveTo(x + r * 0.57, y - r * 1.92);
    g.lineTo(x + r * 0.28, y - r * 1.5);
    g.stroke();
  }
  if (s.leaves < 0.03) return;
  const sway = Math.sin(t * 1.2 + x) * 1.5;
  g.globalAlpha = clamp(s.leaves * 1.4);
  g.fillStyle = s.leaf;
  for (const [dx, dy, k] of [[0, -1.75, 1], [-0.6, -1.45, 0.75], [0.6, -1.5, 0.8], [0.05, -2.2, 0.7]]) {
    g.beginPath();
    g.arc(x + dx * r + sway, y + dy * r, r * k * (0.55 + 0.45 * s.leaves), 0, TAU);
    g.fill();
  }
  g.fillStyle = withAlpha(s.rim, 0.25);
  g.beginPath();
  g.arc(x - r * 0.25 + sway, y - r * 2.1, r * 0.35, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
}

/** A chalet: walls, a steep roof (snowed on in winter), lit windows, and from spring a hotspot's aerial on the roof
 *  whose light comes on `hotspots` (0..1) into the year. */
function drawChalet(g: G, s: Valley, [x, w, rh, ground]: readonly [number, number, number, number], hotspots: number): void {
  const wallH = w * 0.52;
  const top = ground - wallH;
  g.fillStyle = lit(s, '#c98f62');
  g.fillRect(x - w / 2, top, w, wallH);
  g.fillStyle = lit(s, '#8a5a3c');
  g.fillRect(x - w / 2, top + wallH * 0.55, w, 2);
  const win = s.lit;
  for (const dx of [-0.22, 0.22]) {
    const wx = x + dx * w - 4;
    g.fillStyle = win > 0.1 ? mix('#3a3050', s.window, win) : lit(s, '#5a6a8a');
    g.fillRect(wx, top + wallH * 0.2, 8, 9);
    if (win > 0.1) drawGlow(g, s.window, wx + 4, top + wallH * 0.2 + 5, 14, 0.35 * win);
  }
  g.fillStyle = lit(s, '#6a3a32');
  g.beginPath();
  g.moveTo(x - w / 2 - 6, top + 2);
  g.lineTo(x, top - rh);
  g.lineTo(x + w / 2 + 6, top + 2);
  g.closePath();
  g.fill();
  if (s.cover > 0.05) {
    g.fillStyle = withAlpha(s.snow, s.cover);
    g.beginPath();
    g.moveTo(x - w / 2 - 6, top + 2);
    g.lineTo(x, top - rh - 2);
    g.lineTo(x + w / 2 + 6, top + 2);
    g.lineTo(x + w / 2 + 2, top + 5);
    g.lineTo(x, top - rh + 5);
    g.lineTo(x - w / 2 - 2, top + 5);
    g.closePath();
    g.fill();
  }
  if (hotspots <= 0.01) return;
  const k = clamp(hotspots * 3 - hash(x) * 2);
  if (k <= 0) return;
  const ax = x + w * 0.18;
  const ay = top - rh * 0.55;
  g.strokeStyle = lit(s, '#2a2e4a');
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(ax, ay);
  g.lineTo(ax, ay - 14 * k);
  g.stroke();
  hotspotLight(g, ax, ay - 14 * k, k, s.lit);
}

/** A hotspot's light: a steady gold point in a dark housing, so it shows on snow, grass and leaves alike, with a glow
 *  that's stronger after dark. `big` scales it. */
function hotspotLight(g: G, x: number, y: number, a: number, night: number, big = 1): void {
  drawGlow(g, HOTSPOT, x, y, 9 * big, a * lerp(0.3, 0.5, night));
  g.fillStyle = withAlpha('#2a2440', 0.65 * a);
  g.beginPath();
  g.arc(x, y, 3.4 * big, 0, TAU);
  g.fill();
  g.fillStyle = withAlpha(HOTSPOT, a);
  g.beginPath();
  g.arc(x, y, 2.1 * big, 0, TAU);
  g.fill();
}
export const HOTSPOT = '#ffd166';

/** A hotspot's signal as it lights, `u` 0..1 of the way out to radius `r`; a dark edge under the gold keeps it on snow. */
function signalRing(g: G, x: number, y: number, u: number, r: number, w: number, edge: boolean): void {
  const a = 0.9 * (1 - u);
  const rr = 4 + (r - 4) * easeOut(u);
  if (edge) {
    g.strokeStyle = withAlpha('#3a2a10', 0.35 * a);
    g.lineWidth = w + 3;
    g.beginPath();
    g.arc(x, y, rr, 0, TAU);
    g.stroke();
  }
  g.strokeStyle = withAlpha(HOTSPOT, a);
  g.lineWidth = w;
  g.beginPath();
  g.arc(x, y, rr, 0, TAU);
  g.stroke();
}

/** Where Helium's first hotspots go up: open ground past the third shop. */
export const HELIUM = { x: 800, y: 466 } as const;
/** The valley's hotspots beyond the village: on the hills and the floor, each lighting at its turn (`at`, 0..1) in a
 *  wave out from the first three, a little scattered. */
export const SPOTS = Array.from({ length: 260 }, (_, i) => {
  const x = hash(i * 9 + 1) * W;
  const top = hillY(x) + 4;
  const y = lerp(top, FLOOR + 22, hash(i * 9 + 2) ** 0.8);
  const d = Math.hypot(x - HELIUM.x, y - HELIUM.y);
  return { x, y, at: clamp(d / 820 + 0.08 * (hash(i * 9 + 3) - 0.5)), far: d > 120 };
});
/** The first three, each on a short mast, the middle one first: drawn three times the size. */
export const FIRST_SPOTS: readonly { x: number; y: number }[] = [
  { x: HELIUM.x, y: HELIUM.y },
  { x: HELIUM.x - 52, y: HELIUM.y - 4 },
  { x: HELIUM.x + 52, y: HELIUM.y + 2 },
];

/** A flood hotspot's mast: tall enough to lift its light over the valley's bushes, so it reads as an aerial and not a
 *  flower. */
const MAST = 26;
/** How long a flood hotspot's one small ring takes to spread and fade. */
const RING = 0.5;

/** The hotspots across the valley, each `ageOf(at)` s after it came on (at or under 0: not yet), each sending out one
 *  small ring as it lights, so the flood reads as rings rippling out across the valley. The first three, `firstAge(k)`
 *  s after each came on, send out two wide rings each: a wireless signal. They're marks more than objects: past a
 *  zoom of 1.8 (`zoom`, the shot's), the masts and lights keep their size on screen instead of growing into lollipops. */
export function drawHotspots(g: G, s: Valley, ageOf: (at: number) => number, firstAge: (k: number) => number, zoom = 1): void {
  const k = Math.min(1, 1.8 / zoom);
  g.strokeStyle = lit(s, '#2a2e4a');
  g.lineWidth = 1.5 * k;
  g.beginPath();
  for (const sp of SPOTS) {
    const age = ageOf(sp.at);
    if (age <= 0) continue;
    g.moveTo(sp.x, sp.y + 8);
    g.lineTo(sp.x, sp.y + 8 - MAST * k * easeOut(clamp(age / 0.25)));
  }
  g.stroke();
  // Each pops on at twice its size and settles, its ring spreading from it.
  for (const sp of SPOTS) {
    const age = ageOf(sp.at);
    if (age <= 0) continue;
    const top = sp.y + 8 - MAST * k * easeOut(clamp(age / 0.25));
    // No rings in the first three's own cluster, where theirs already rang out and the close shot would tangle them.
    if (age < RING && sp.far) signalRing(g, sp.x, top, age / RING, 16, 1.8, true);
    hotspotLight(g, sp.x, top, clamp(age / 0.2), s.lit, k * lerp(2.2, 1, easeOut(clamp(age / 0.45))));
  }
  for (const [k, sp] of FIRST_SPOTS.entries()) {
    const age = firstAge(k);
    if (age <= 0) continue;
    const up = easeOut(clamp(age / 0.25));
    g.strokeStyle = lit(s, '#2a2e4a');
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(sp.x, sp.y + 16);
    g.lineTo(sp.x, sp.y + 16 - 16 * up);
    g.stroke();
    // Three times the size while they're the first, the size of the rest once the rest have come.
    hotspotLight(g, sp.x, sp.y + 16 - 16 * up, clamp(age / 0.3), s.lit, lerp(3, k, easeInOut(clamp((age - 2.4) / 0.8))));
    for (const d of [0.1, 0.5]) if (age > d && age < d + 1.1) signalRing(g, sp.x, sp.y, (age - d) / 1.1, 96, 5, true);
  }
}

// --- The road's season ---------------------------------------------------------------------------------------------------

/** Snow lying on the road, `depth` 0..1, cleared between x0 and x1 (the plough's work); a snow cap on the far rail. */
export function drawRoadSnow(g: G, s: Valley, depth: number, x0 = 0, x1 = 0): void {
  if (depth <= 0.01) return;
  g.save();
  g.globalAlpha *= clamp(depth);
  g.fillStyle = withAlpha(s.snow, 0.94);
  const spans: [number, number][] = x1 > x0 ? [[0, x0], [x1, W]] : [[0, W]];
  for (const [a, b] of spans) {
    if (b - a < 1) continue;
    g.fillRect(a, ROAD.rail - 1, b - a, ROAD.lip - ROAD.rail + 1);
    g.fillStyle = withAlpha(s.snowLo, 0.5);
    for (let x = a; x < b; x += 26) g.fillRect(x + 6, ROAD.far - 1, 12, 2);
    g.fillStyle = withAlpha(s.snow, 0.94);
  }
  // Ridges thrown up along both edges of the cleared stretch.
  if (x1 > x0) {
    g.fillStyle = s.snow;
    g.beginPath();
    g.roundRect(x0, ROAD.rail - 3, x1 - x0, 6, 3);
    g.roundRect(x0, ROAD.lip - 6, x1 - x0, 6, 3);
    g.fill();
  }
  g.fillStyle = s.snow;
  g.fillRect(0, ROAD.rail - 13, W, 4);
  g.fillRect(0, ROAD.lip - 1, W, 3);
  g.restore();
}

/** The festoon of bulbs along the far rail, lit `on` (0..1), twinkling: gold, since gold is the light. */
export function drawFestoon(g: G, t: number, on: number): void {
  if (on <= 0.01) return;
  const cols = ['#ffd166', '#ffc145', '#ffe08a', '#ffcf70'];
  g.save();
  g.globalAlpha *= clamp(on * 1.5);
  g.strokeStyle = '#1a1f3a';
  g.lineWidth = 1.4;
  g.beginPath();
  for (let x = -POST_STEP; x < W + POST_STEP; x += POST_STEP) {
    g.moveTo(x, ROAD.rail - 22);
    g.quadraticCurveTo(x + POST_STEP / 2, ROAD.rail - 6, x + POST_STEP, ROAD.rail - 22);
  }
  g.stroke();
  g.fillStyle = '#1a1f3a';
  for (let x = 0; x < W + POST_STEP; x += POST_STEP) g.fillRect(x - 1.5, ROAD.rail - 26, 3, 16);
  g.restore();
  for (let x = -POST_STEP, k = 0; x < W + POST_STEP; x += POST_STEP) {
    for (let j = 1; j < 6; j++, k++) {
      const u = j / 6;
      const bx = x + u * POST_STEP;
      const by = ROAD.rail - 22 + 32 * u * (1 - u) + 4;
      const tw = 0.6 + 0.4 * Math.sin(t * 4 + k * 1.9);
      const c = cols[k % cols.length];
      const a = clamp(on * 2 - hash(k * 1.3)) * tw;
      if (a <= 0.02) continue;
      drawGlow(g, c, bx, by, 10, 0.5 * a);
      g.fillStyle = withAlpha(c, clamp(a + 0.2));
      g.beginPath();
      g.arc(bx, by, 2.6, 0, TAU);
      g.fill();
    }
  }
}

/** The road's lamps on its far rail, between the shops, lit after dark. */
export const ROAD_LAMPS = [150, 415, 585, 930, 1150] as const;

/** The road's lamps, each lit `on(k)` 0..1: a post up from the far rail, an arm over the road and a head whose light
 *  falls across the lanes. Drawn after the road and before its cars. */
export function drawRoadLamps(g: G, s: Valley, on: (k: number) => number): void {
  const foot = ROAD.rail - 6;
  const top = foot - 70;
  for (const [k, x] of ROAD_LAMPS.entries()) {
    const a = clamp(on(k));
    const hx = x + 16;
    const hy = top + 4;
    if (a > 0.01) {
      // The light falling from the head to the road's near edge.
      g.save();
      g.globalAlpha *= 0.16 * a;
      const cone = g.createLinearGradient(0, hy, 0, ROAD.lip);
      cone.addColorStop(0, '#fff1c4');
      cone.addColorStop(1, withAlpha('#fff1c4', 0));
      g.fillStyle = cone;
      g.beginPath();
      g.moveTo(hx - 5, hy + 3);
      g.lineTo(hx + 5, hy + 3);
      g.lineTo(hx + 34, ROAD.lip);
      g.lineTo(hx - 34, ROAD.lip);
      g.closePath();
      g.fill();
      g.restore();
    }
    g.fillStyle = lit(s, '#2a2e55');
    g.fillRect(x - 2, top, 4, foot - top);
    g.strokeStyle = lit(s, '#2a2e55');
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(x, top + 2);
    g.quadraticCurveTo(x + 2, top - 6, hx, top);
    g.stroke();
    g.fillStyle = mix(lit(s, '#4b4f7a'), '#fff1c4', a);
    g.beginPath();
    g.roundRect(hx - 7, hy - 3, 14, 6, 3);
    g.fill();
    if (a > 0.01) drawGlow(g, '#ffd98a', hx, hy + 2, 30, 0.6 * a);
  }
}

/** The ground in front of the road: a verge under snow, or grass, with a lit rim. */
export function drawVerge(g: G, s: Valley): void {
  const y0 = GROUND - 30;
  g.fillStyle = covered(s, mix(s.ground, s.meadow, 0.4));
  g.beginPath();
  g.moveTo(0, DEEP);
  for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, y0 - 6 * Math.sin(x * 0.006 + 0.8) - 3 * Math.sin(x * 0.021));
  g.lineTo(W, DEEP);
  g.closePath();
  g.fill();
  g.fillStyle = withAlpha(s.rim, 0.2);
  for (let x = 0; x <= W; x += 10) g.fillRect(x, y0 - 6 * Math.sin(x * 0.006 + 0.8) - 3 * Math.sin(x * 0.021), 10, 2);
}

// --- Weather -------------------------------------------------------------------------------------------------------------

/** Falling snow in three depths; `wind` leans it. Frozen when `t` stands still. */
export function drawSnowfall(g: G, t: number, a: number, wind = 0.2): void {
  if (a <= 0.01) return;
  g.save();
  g.fillStyle = '#f4f7ff';
  for (const [layer, n, r, v] of [[0, 90, 1.3, 40], [1, 60, 2.1, 70], [2, 26, 3.2, 110]] as const) {
    g.globalAlpha = a * (0.45 + 0.2 * layer);
    for (let i = 0; i < n; i++) {
      const k = i + layer * 1000;
      const fall = (t * v + hash(k * 7.7) * (H + 40)) % (H + 40);
      const sway = Math.sin(t * 0.9 + k) * 10;
      const x = ((((hash(k * 3.1) * (W + 200) + fall * wind + sway) % (W + 200)) + W + 200) % (W + 200)) - 100;
      g.beginPath();
      g.arc(x, fall - 20, r, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}

/** Leaves falling and turning in the autumn air, `a` 0..1. */
export function drawLeaves(g: G, t: number, a: number, color: string): void {
  if (a <= 0.01) return;
  g.save();
  for (let i = 0; i < 46; i++) {
    const fall = (t * (40 + hash(i * 1.9) * 30) + hash(i * 7.3) * (H + 40)) % (H + 40);
    const x = ((hash(i * 3.7) * (W + 200) + fall * 0.6 + Math.sin(t * 1.4 + i) * 30) % (W + 200)) - 100;
    g.globalAlpha = a * 0.9;
    g.fillStyle = i % 3 ? color : mix(color, '#ffd166', 0.5);
    g.save();
    g.translate(x, fall - 20);
    g.rotate(t * 2 + i);
    g.beginPath();
    g.ellipse(0, 0, 5, 2.6, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  g.restore();
}

/** Frost creeping in from the frame's edges, `a` 0..1: the road frozen. */
export function drawFrost(g: G, a: number): void {
  if (a <= 0.01) return;
  g.save();
  const rg = g.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 760);
  rg.addColorStop(0, 'rgba(220, 235, 255, 0)');
  rg.addColorStop(0.7, `rgba(220, 235, 255, ${0.25 * a})`);
  rg.addColorStop(1, `rgba(235, 245, 255, ${0.6 * a})`);
  g.fillStyle = rg;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = `rgba(245, 250, 255, ${0.7 * a})`;
  g.lineWidth = 2.4;
  g.beginPath();
  for (let i = 0; i < 40; i++) {
    const side = i % 4;
    const u = hash(i * 3.3);
    const len = (52 + hash(i * 1.1) * 120) * a;
    const [x, y, dx, dy] = side === 0 ? [u * W, 0, 0, 1] : side === 1 ? [u * W, H, 0, -1] : side === 2 ? [0, u * H, 1, 0] : [W, u * H, -1, 0];
    const ang = Math.atan2(dy, dx) + (hash(i * 5.1) - 0.5) * 0.9;
    const ex = x + Math.cos(ang) * len;
    const ey = y + Math.sin(ang) * len;
    g.moveTo(x, y);
    g.lineTo(ex, ey);
    for (const b of [-0.7, 0.7]) {
      const mx = lerp(x, ex, 0.55);
      const my = lerp(y, ey, 0.55);
      g.moveTo(mx, my);
      g.lineTo(mx + Math.cos(ang + b) * len * 0.3, my + Math.sin(ang + b) * len * 0.3);
    }
  }
  g.stroke();
  g.restore();
}

// --- The builders' kit -----------------------------------------------------------------------------------------------------

/** A snowplough facing right, wheels on (x, y): a yellow cab with a beacon, and a blade throwing snow when `spray`. */
export function drawPlough(g: G, x: number, y: number, s: number, sky: Valley, t: number, spray: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(0, 1, 46, 4, 0, 0, TAU);
  g.fill();
  // Body and cab.
  g.fillStyle = lit(sky, '#f2b632');
  g.beginPath();
  g.roundRect(-44, -30, 62, 24, 5);
  g.fill();
  g.beginPath();
  g.roundRect(4, -52, 30, 46, [8, 10, 4, 4]);
  g.fill();
  g.fillStyle = mix(sky.glass, '#ffffff', 0.5);
  g.beginPath();
  g.roundRect(12, -46, 18, 16, 4);
  g.fill();
  g.fillStyle = lit(sky, '#c98a1c');
  g.fillRect(-44, -12, 78, 5);
  // The blade, angled ahead of the cab.
  g.fillStyle = lit(sky, '#e6e9f2');
  g.beginPath();
  g.moveTo(38, -30);
  g.quadraticCurveTo(58, -22, 54, 0);
  g.lineTo(44, 0);
  g.quadraticCurveTo(46, -18, 34, -26);
  g.closePath();
  g.fill();
  // Wheels.
  g.fillStyle = '#1c1d33';
  for (const wx of [-28, 20]) {
    g.beginPath();
    g.arc(wx, -4, 9, 0, TAU);
    g.fill();
    g.fillStyle = '#5a5f80';
    g.beginPath();
    g.arc(wx, -4, 3.5, 0, TAU);
    g.fill();
    g.fillStyle = '#1c1d33';
  }
  // The beacon on the cab's roof turns.
  const turn = (Math.sin(t * 9) + 1) / 2;
  g.fillStyle = mix('#ff9a2a', '#ffd166', turn);
  g.beginPath();
  g.roundRect(14, -60, 10, 8, 3);
  g.fill();
  g.restore();
  drawGlow(g, '#ffb347', x + 19 * s, y - 56 * s, 26 * s, 0.35 + 0.35 * turn);
  if (spray > 0.01) {
    g.save();
    g.fillStyle = withAlpha(sky.snow, 0.9);
    for (let i = 0; i < 18; i++) {
      const u = ((t * 2.2 + hash(i * 3.7)) % 1);
      const px = x + (56 + u * 70) * s;
      const py = y - (10 + Math.sin(u * Math.PI) * 46 + hash(i) * 10) * s;
      g.globalAlpha = spray * (1 - u);
      g.beginPath();
      g.arc(px, py, (2 + hash(i * 1.3) * 3) * s, 0, TAU);
      g.fill();
    }
    g.restore();
  }
}

/** What sets one builder apart, so the crew reads as four people (Ep 1's keepers): skin, build, hair, glasses and the
 *  colour of their winter scarf. */
export interface BuilderLook {
  skin: string;
  /** Body width, 1 = the series' engineer. */
  wide: number;
  hair: 'none' | 'beard' | 'bun' | 'curls';
  hairColor: string;
  glasses?: boolean;
  scarf: string;
}
/** Where a builder's free hand is, at s = 1 and facing right, from their feet: for a flag or a plug. */
export const BUILDER_HAND = { x: 17, y: -24 } as const;

/** A builder in winter gear, feet at (x, y), facing `face`: the keepers' blue overalls with gold straps and the gold hard
 *  hat with its lamp (lit `lamp` 0..1), a scarf, and a shovel that scoops every 1.2 s, a shovel stood upright to lean
 *  on, or empty hands. `back` turns them away from us, looking at what's beyond them: the back of their head, no face,
 *  and the lamp's glow without the lamp. */
export function drawBuilder(g: G, x: number, y: number, s: number, t: number, seed: number, lamp: number, sky: Valley, look: BuilderLook, tool: 'shovel' | 'lean' | 'none' = 'none', face: 1 | -1 = 1, back = false): void {
  const shovel = tool === 'shovel';
  const dig = shovel ? Math.sin((((t + seed * 0.37) % 1.2) / 1.2) * TAU) : 0;
  const bob = shovel ? Math.max(0, dig) * 2 : tool === 'lean' ? 0 : Math.abs(Math.sin(t * 2.2 + seed)) * 1.2;
  const bw = 13 * look.wide;
  g.save();
  g.translate(x, y - bob * s);
  g.scale(s * face, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(0, 1, bw + 1, 3, 0, 0, TAU);
  g.fill();
  if (shovel) {
    // The shovel, behind the body: its handle runs from the hands to the blade by the feet.
    const bx = bw + 9 + dig * 6;
    const by = -2 - Math.max(0, dig) * 16;
    g.strokeStyle = '#8a5a3c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(4, -26);
    g.lineTo(bx, by - 4);
    g.stroke();
    g.fillStyle = '#c9cede';
    g.beginPath();
    g.roundRect(bx - 4, by - 6, 12, 8, 2);
    g.fill();
    if (dig > 0.2 && sky.cover > 0.3) {
      g.fillStyle = sky.snow;
      g.beginPath();
      g.arc(bx + 2, by - 7, 4, 0, TAU);
      g.fill();
    }
  }
  if (tool === 'lean') {
    // The shovel stood on its blade in front, its handle up to the hands.
    g.strokeStyle = '#8a5a3c';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(bw + 6, -4);
    g.lineTo(bw + 2, -34);
    g.stroke();
    g.fillStyle = '#c9cede';
    g.beginPath();
    g.roundRect(bw + 1, -8, 10, 8, 2);
    g.fill();
  }
  if (look.hair === 'bun' && !back) {
    g.fillStyle = look.hairColor;
    g.beginPath();
    g.arc(-9, -46, 6, 0, TAU);
    g.fill();
  }
  g.fillStyle = lit(sky, '#3d5bd8');
  g.beginPath();
  g.roundRect(-bw, -30, bw * 2, 30, [10, 10, 6, 6]);
  g.fill();
  g.fillStyle = lit(sky, '#ffc145');
  g.fillRect(-bw + 4, -24, 3, 22);
  g.fillRect(bw - 7, -24, 3, 22);
  g.fillStyle = back && look.hair !== 'none' ? look.hairColor : look.skin;
  g.beginPath();
  g.arc(0, -38, 12, 0, TAU);
  g.fill();
  if (back && look.hair === 'bun') {
    // The bun on the back of the head, under the hat's brim.
    g.fillStyle = mix(look.hairColor, '#1a0c08', 0.25);
    g.beginPath();
    g.arc(0, -35, 6.5, 0, TAU);
    g.fill();
    g.strokeStyle = withAlpha('#ffd9b0', 0.35);
    g.lineWidth = 1.2;
    g.beginPath();
    g.arc(0, -35, 4.6, Math.PI * 1.1, Math.PI * 1.7);
    g.stroke();
  }
  if (look.hair === 'curls') {
    g.fillStyle = look.hairColor;
    for (const [dx, dy] of [[-11, -38], [11, -38], [-9, -31], [9, -31]]) {
      g.beginPath();
      g.arc(dx, dy, 4, 0, TAU);
      g.fill();
    }
  }
  if (look.hair === 'beard' && !back) {
    g.fillStyle = look.hairColor;
    g.beginPath();
    g.arc(0, -34, 11, 0.15 * Math.PI, 0.85 * Math.PI);
    g.lineTo(-9, -35);
    g.quadraticCurveTo(0, -31, 9, -35);
    g.closePath();
    g.fill();
  }
  // The scarf, wound at the neck with one end hanging in front.
  g.fillStyle = look.scarf;
  g.beginPath();
  g.roundRect(-bw + 2, -29, bw * 2 - 4, 6, 3);
  g.fill();
  if (!back) g.fillRect(4, -26, 5, 11);
  for (const ex of back ? [] : [-4.5, 4.5]) {
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(ex, -39, 3.4, 0, TAU);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex + 1, -38.6, 1.8, 0, TAU);
    g.fill();
  }
  if (look.glasses && !back) {
    g.strokeStyle = '#1c1d33';
    g.lineWidth = 1.4;
    for (const ex of [-4.5, 4.5]) {
      g.beginPath();
      g.arc(ex, -39, 4.6, 0, TAU);
      g.stroke();
    }
  }
  if (tool === 'lean') {
    g.fillStyle = look.skin;
    g.beginPath();
    g.arc(bw + 2, -30, 3.6, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#ffc145';
  g.beginPath();
  g.arc(0, -44, 13, Math.PI, 0);
  g.fill();
  g.fillRect(-16, -45, 32, 4);
  g.restore();
  const hy = y - 53 * s - bob * s;
  if (lamp > 0.02) drawLightGlow(g, x, hy, 9 * s, 0.6 * lamp);
  if (back) return;
  g.fillStyle = lamp > 0.05 ? '#fff6dc' : '#8a8fb0';
  g.beginPath();
  g.arc(x, hy, 3.2 * s, 0, TAU);
  g.fill();
}

/** An artist at an easel, feet at (x, y): a smock, a beret and a brush raised to the canvas. */
export function drawArtist(g: G, x: number, y: number, s: number, t: number, sky: Valley): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(6, 1, 26, 3, 0, 0, TAU);
  g.fill();
  // The easel and its canvas, on the right.
  g.strokeStyle = lit(sky, '#8a5a3c');
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(22, 0);
  g.lineTo(30, -44);
  g.moveTo(40, 0);
  g.lineTo(32, -44);
  g.stroke();
  g.fillStyle = lit(sky, '#fff6e6');
  g.fillRect(19, -50, 26, 22);
  g.fillStyle = '#ff9f7a';
  g.fillRect(23, -44, 8, 6);
  g.fillStyle = '#5fd3c0';
  g.fillRect(32, -40, 9, 8);
  g.fillStyle = lit(sky, '#8e5bd8');
  g.beginPath();
  g.roundRect(-12, -30, 24, 30, [10, 10, 6, 6]);
  g.fill();
  g.fillStyle = '#e0a878';
  g.beginPath();
  g.arc(0, -38, 11, 0, TAU);
  g.fill();
  for (const ex of [-1, 6]) {
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(ex, -39, 3.2, 0, TAU);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex + 1.4, -38.6, 1.7, 0, TAU);
    g.fill();
  }
  // The beret, tilted.
  g.fillStyle = '#e04f5f';
  g.beginPath();
  g.ellipse(-1, -47, 13, 5, -0.2, 0, TAU);
  g.fill();
  g.fillRect(-2, -54, 3, 4);
  // The brush arm, dabbing.
  const dab = Math.sin(t * 5) * 0.12;
  g.save();
  g.translate(9, -24);
  g.rotate(-1.0 + dab);
  g.fillStyle = lit(sky, '#8e5bd8');
  g.fillRect(-3, -2, 18, 6);
  g.fillStyle = '#8a5a3c';
  g.fillRect(14, 0, 12, 2);
  g.restore();
  g.restore();
}

/** A collector, feet at (x, y), facing left: a green coat, a knit hat, and a framed picture held up in front at `show`
 *  (0 at the chest, 1 held up to be seen). */
export function drawCollector(g: G, x: number, y: number, s: number, t: number, sky: Valley, show: number): void {
  const up = easeOut(clamp(show));
  g.save();
  g.translate(x, y - Math.abs(Math.sin(t * 2 + 1.3)) * s);
  g.scale(s, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(0, 1, 15, 3, 0, 0, TAU);
  g.fill();
  g.fillStyle = lit(sky, '#2f8f6a');
  g.beginPath();
  g.roundRect(-13, -30, 26, 30, [10, 10, 6, 6]);
  g.fill();
  g.fillStyle = '#c98a5a';
  g.beginPath();
  g.arc(0, -38, 11, 0, TAU);
  g.fill();
  for (const ex of [-6, 1]) {
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(ex, -39, 3.2, 0, TAU);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex - 1.3, -38.6, 1.7, 0, TAU);
    g.fill();
  }
  // The knit hat and its bobble.
  g.fillStyle = '#e8a33c';
  g.beginPath();
  g.arc(0, -44, 11.5, Math.PI, 0);
  g.fill();
  g.fillRect(-12, -45, 24, 4);
  g.beginPath();
  g.arc(0, -57, 3.5, 0, TAU);
  g.fill();
  // The framed picture, held out in front.
  const fy = lerp(-22, -50, up);
  g.fillStyle = '#d9a640';
  g.fillRect(-36, fy - 13, 26, 22);
  g.fillStyle = '#fff6e6';
  g.fillRect(-33, fy - 10, 20, 16);
  g.fillStyle = '#ff9f7a';
  g.beginPath();
  g.arc(-27, fy - 3, 4, 0, TAU);
  g.fill();
  g.fillStyle = '#6cc3ff';
  g.fillRect(-33, fy + 2, 20, 4);
  g.fillStyle = lit(sky, '#2f8f6a');
  g.fillRect(-14, lerp(-24, -40, up), 8, 5);
  g.restore();
}

/** A lever on a post by the road, upright (0) until it's thrown forward (1). */
export function drawLever(g: G, x: number, y: number, s: number, thrown: number, sky: Valley): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = lit(sky, '#4a5078');
  g.beginPath();
  g.roundRect(-14, -46, 28, 46, 4);
  g.fill();
  g.fillStyle = lit(sky, '#2e3356');
  g.fillRect(-14, -8, 28, 8);
  g.save();
  g.translate(0, -30);
  g.rotate(lerp(0, 0.8, easeOut(clamp(thrown))));
  g.fillStyle = '#c9cede';
  g.fillRect(-2.5, -40, 5, 40);
  g.fillStyle = '#e04f5f';
  g.beginPath();
  g.arc(0, -42, 7, 0, TAU);
  g.fill();
  g.restore();
  g.restore();
}

// --- Labels --------------------------------------------------------------------------------------------------------------

/** A label on a small dark panel, cream text, centred at (x, y): a sign in the world. */
export function drawPanel(g: G, x: number, y: number, word: string, size: number, a: number, accent = '#fff3df'): void {
  if (a <= 0.01) return;
  setFont(g, size, 800, 0.5);
  const w = g.measureText(word).width + size * 1.1;
  const h = size * 1.6;
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = '#1b1f3e';
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, size * 0.35);
  g.fill();
  g.strokeStyle = withAlpha(accent, 0.35);
  g.lineWidth = 1.5;
  g.stroke();
  g.restore();
  drawLabel(g, word, x, y + size * 0.36, size, a, accent);
}

// --- The shops along the road --------------------------------------------------------------------------------------------

/** The market's shops, standing behind the road's far rail: x and awning colour. */
export const SHOPS: readonly { x: number; awning: string }[] = [
  { x: 330, awning: '#e2574c' },
  { x: 500, awning: '#3e9e8f' },
  { x: 670, awning: '#e8a33c' },
];
export const SHOP = { w: 112, h: 76 } as const;

/** The window of the shop at x, for what stands in it. */
export function shopWindow(x: number): { x: number; y: number; w: number; h: number } {
  return { x: x - SHOP.w / 2 + 12, y: ROAD.rail + 2 - SHOP.h + 30, w: 50, h: 30 };
}

/** A board on two posts over the roof of the shop at x, `drop` 0..1 of the way down from above as it's hung. */
export function drawShopSign(g: G, s: Valley, x: number, word: string, size: number, accent = '#fff3df', drop = 1): void {
  if (drop <= 0.01) return;
  const top = ROAD.rail + 2 - SHOP.h;
  const sy = lerp(top - 120, top - 22, easeOut(clamp(drop)));
  setFont(g, size, 800, 0.5);
  const post = Math.min(30, (g.measureText(word).width + size * 1.1) / 2 - 8);
  g.strokeStyle = lit(s, '#3a3050');
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(x - post, sy + 10);
  g.lineTo(x - post, top - 4);
  g.moveTo(x + post, sy + 10);
  g.lineTo(x + post, top - 4);
  g.stroke();
  drawPanel(g, x, sy, word, size, clamp(drop * 3), accent);
}

/** A shop: walls, an awning, a lit window and a door; `open` 0..1 lights it; `sign` 0..1 drops its PAY WITH SOLANA board
 *  onto the roof (the builders hang it); snow on the roof in winter. */
export function drawShop(g: G, s: Valley, x: number, awning: string, open: number, sign: number, t: number): void {
  const foot = ROAD.rail + 2;
  const top = foot - SHOP.h;
  const l = x - SHOP.w / 2;
  g.fillStyle = lit(s, '#f1e2c8');
  g.fillRect(l, top, SHOP.w, SHOP.h);
  g.fillStyle = lit(s, '#d8c4a4');
  g.fillRect(l + SHOP.w - 14, top, 14, SHOP.h);
  // The window and the door.
  const glow = clamp(open);
  const win = shopWindow(x);
  g.fillStyle = mix(lit(s, s.glassLo), s.window, glow * 0.85);
  g.fillRect(win.x, win.y, win.w, win.h);
  g.fillStyle = lit(s, '#8a5a3c');
  g.fillRect(l + 74, top + 30, 20, SHOP.h - 30);
  if (glow > 0.02 && s.lit > 0.2) drawGlow(g, s.window, win.x + win.w / 2, win.y + win.h / 2, 40, 0.4 * glow * s.lit);
  // The awning: stripes.
  for (let k = 0; k < 7; k++) {
    g.fillStyle = k % 2 ? lit(s, '#fff6e6') : lit(s, awning);
    g.beginPath();
    g.moveTo(l - 4 + k * 17.1, top + 12);
    g.lineTo(l - 4 + (k + 1) * 17.1, top + 12);
    g.lineTo(l - 4 + (k + 1) * 17.1, top + 24);
    g.quadraticCurveTo(l - 4 + (k + 0.5) * 17.1, top + 30, l - 4 + k * 17.1, top + 24);
    g.closePath();
    g.fill();
  }
  g.fillStyle = lit(s, '#5a3a32');
  g.fillRect(l - 6, top - 4, SHOP.w + 12, 8);
  if (s.cover > 0.05) {
    g.fillStyle = withAlpha(s.snow, s.cover);
    g.beginPath();
    g.roundRect(l - 8, top - 9, SHOP.w + 16, 8, 4);
    g.fill();
  }
  drawShopSign(g, s, x, 'PAY WITH SOLANA', 14, '#fff3df', sign);
  void t;
}

/** A kiosk with ROBINHOOD over its hatch (plain text, no mark), and a shutter that rolls down `shut` 0..1. */
export function drawKiosk(g: G, s: Valley, x: number, shut: number): void {
  const foot = ROAD.rail + 2;
  const w = 92;
  const h = 70;
  const l = x - w / 2;
  g.fillStyle = lit(s, '#dfe8e2');
  g.fillRect(l, foot - h, w, h);
  g.fillStyle = lit(s, '#2f6b4f');
  g.fillRect(l - 12, foot - h - 20, w + 24, 20);
  setFont(g, 15, 800, 0.4);
  g.fillStyle = '#fff3df';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('ROBINHOOD', x, foot - h - 9.5);
  // The hatch, and SOL on the counter until the shutter comes down over it.
  const hx = l + 12;
  const hy = foot - h + 12;
  const hw = w - 24;
  const hh = 34;
  g.fillStyle = mix(lit(s, s.glassLo), s.window, 0.4);
  g.fillRect(hx, hy, hw, hh);
  drawSolMark(g, x, hy + hh - 10, 9);
  const down = easeOut(clamp(shut));
  g.fillStyle = lit(s, '#9aa3b2');
  g.fillRect(hx, hy, hw, hh * down);
  g.fillStyle = lit(s, '#7c8597');
  for (let yy = hy + 4; yy < hy + hh * down; yy += 5) g.fillRect(hx, yy, hw, 1.4);
  if (s.cover > 0.05) {
    g.fillStyle = withAlpha(s.snow, s.cover);
    g.fillRect(l - 6, foot - h - 22, w + 12, 5);
  }
}

/** A small SOL coin, face on. */
function drawSolMark(g: G, x: number, y: number, r: number): void {
  drawSolCoin(g, x, y, r);
}

/** A SOL coin, face on, in violet (gold in this film is only ever light). */
export function drawSolCoin(g: G, x: number, y: number, r: number): void {
  g.fillStyle = '#4b36a8';
  g.beginPath();
  g.arc(x, y + Math.max(1.5, r * 0.04), r, 0, TAU);
  g.fill();
  g.fillStyle = '#8f7cff';
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#c4b8ff';
  g.lineWidth = Math.max(1.2, r * 0.08);
  g.beginPath();
  g.arc(x, y, r * 0.76, 0, TAU);
  g.stroke();
  setFont(g, r * 0.62, 800, 0);
  g.fillStyle = '#fff3df';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SOL', x, y + r * 0.06);
}

// --- The storm: the SEC's label ------------------------------------------------------------------------------------------

/** A paper label, SECURITY in red, `w` by `h`, centred at (x, y) and turned `rot`: what the SEC stuck on SOL (an
 *  allegation in two lawsuits, so a label, not a ruling). `squash` flattens it as it's slapped on. The word is sized to
 *  the label's height, so a longer label leaves room at its ends. */
export function drawSecurityLabel(g: G, x: number, y: number, w: number, rot: number, squash = 0, h = w * 0.34): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(1 + 0.12 * squash, 1 - 0.25 * squash);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.roundRect(-w / 2 + 2, -h / 2 + 3, w, h, h * 0.18);
  g.fill();
  g.fillStyle = '#fff6e6';
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, h * 0.18);
  g.fill();
  g.strokeStyle = '#d43a3a';
  g.lineWidth = Math.max(1.5, h * 0.074);
  g.strokeRect(-w / 2 + h * 0.147, -h / 2 + h * 0.14, w - h * 0.294, h * 0.72);
  setFont(g, h * 0.44, 900, 1);
  g.fillStyle = '#d43a3a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SECURITY', 0, h * 0.04);
  g.restore();
}

// --- Visa's truck ------------------------------------------------------------------------------------------------------

/** An armoured truck facing right, wheels on (x, y), VISA on its side in plain text and USDC crates strapped on top;
 *  parked, its `hazard` lights blink (0..1 is how far they're on). */
export function drawTruck(g: G, x: number, y: number, s: number, sky: Valley, t: number, hazard = 0): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(0, 1, 56, 4, 0, 0, TAU);
  g.fill();
  // The box and the cab.
  g.fillStyle = lit(sky, '#25348a');
  g.beginPath();
  g.roundRect(-56, -62, 82, 56, 6);
  g.fill();
  g.fillStyle = lit(sky, '#2f43a8');
  g.beginPath();
  g.roundRect(24, -46, 34, 40, [4, 12, 4, 4]);
  g.fill();
  g.fillStyle = mix(sky.glass, '#ffffff', 0.5);
  g.beginPath();
  g.roundRect(36, -41, 18, 14, [3, 8, 2, 2]);
  g.fill();
  // A driver looking ahead.
  g.save();
  g.beginPath();
  g.roundRect(36, -41, 18, 14, [3, 8, 2, 2]);
  g.clip();
  g.fillStyle = '#e0a878';
  g.beginPath();
  g.arc(44, -29, 7, 0, TAU);
  g.fill();
  g.fillStyle = '#fffaf2';
  for (const ex of [43, 49]) {
    g.beginPath();
    g.arc(ex, -33, 2.6, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#0b0d24';
  for (const ex of [44, 50]) {
    g.beginPath();
    g.arc(ex, -32.8, 1.4, 0, TAU);
    g.fill();
  }
  g.restore();
  g.fillStyle = withAlpha(sky.rim, 0.5);
  g.fillRect(-56, -62, 82, 2.5);
  // Rivets and the name.
  g.fillStyle = lit(sky, '#1a2466');
  for (let k = 0; k < 6; k++) g.fillRect(-50 + k * 14, -14, 3, 3);
  setFont(g, 20, 900, 1.2);
  g.fillStyle = '#fff3df';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('VISA', -15, -34);
  // The crates on top.
  for (const cx of [-56, -14]) {
    g.fillStyle = lit(sky, '#2e7fd8');
    g.fillRect(cx, -86, 40, 24);
    g.fillStyle = lit(sky, '#1f5fae');
    g.fillRect(cx, -86, 40, 3);
    setFont(g, 13, 900, 0.2);
    g.fillStyle = '#fff3df';
    g.fillText('USDC', cx + 20, -73);
  }
  // Wheels, turning.
  for (const wx of [-36, 36]) {
    g.fillStyle = '#1a1c2a';
    g.beginPath();
    g.arc(wx, -6, 10, 0, TAU);
    g.fill();
    g.fillStyle = '#c9cede';
    g.beginPath();
    g.arc(wx + Math.cos(t * 9) * 3, -6 + Math.sin(t * 9) * 3, 2.4, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#fff1c4';
  g.beginPath();
  g.arc(57, -16, 3, 0, TAU);
  g.fill();
  const blink = hazard * (Math.sin(t * TAU * 1.4) > 0 ? 1 : 0.12);
  g.fillStyle = mix('#8a5a1c', '#ffb02e', blink);
  for (const [bx, by] of [[56, -22], [-55, -16]]) {
    g.beginPath();
    g.arc(bx, by, 2.6, 0, TAU);
    g.fill();
  }
  g.restore();
  if (sky.lit > 0.02) drawGlow(g, '#fff1c4', x + 64 * s, y - 16 * s, 22 * s, 0.55 * sky.lit);
  if (blink > 0.2) for (const [bx, by] of [[56, -22], [-55, -16]]) drawGlow(g, '#ffb02e', x + bx * s, y + by * s, 14 * s, 0.6 * blink);
}

/** A builder's flag, waved on a short pole held at (x, y): `wave` 0..1 is how hard. */
export function drawFlag(g: G, x: number, y: number, s: number, t: number, wave: number): void {
  const a = Math.sin(t * 9) * 0.5 * wave;
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.rotate(-0.35 + a);
  g.fillStyle = '#c9cede';
  g.fillRect(-1.5, -34, 3, 34);
  g.fillStyle = '#5ee39a';
  g.beginPath();
  g.moveTo(1.5, -34);
  g.quadraticCurveTo(14, -36 + Math.sin(t * 12) * 3, 24, -30);
  g.lineTo(1.5, -22);
  g.closePath();
  g.fill();
  g.restore();
}

// --- The phone -----------------------------------------------------------------------------------------------------------

/** Saga: a phone face on, its screen lit `on` 0..1, centred at (x, y), `h` tall. */
export function drawPhone(g: G, x: number, y: number, h: number, on: number): void {
  const w = h * 0.49;
  g.save();
  g.translate(x, y);
  g.fillStyle = '#16182c';
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, w * 0.18);
  g.fill();
  const sg = g.createLinearGradient(0, -h / 2, 0, h / 2);
  sg.addColorStop(0, mix('#2a2f55', '#7b5cff', on));
  sg.addColorStop(1, mix('#1d2040', '#19d3a0', on));
  g.fillStyle = sg;
  g.beginPath();
  g.roundRect(-w / 2 + w * 0.07, -h / 2 + w * 0.07, w * 0.86, h - w * 0.14, w * 0.12);
  g.fill();
  setFont(g, w * 0.22, 900, 1);
  g.fillStyle = withAlpha('#ffffff', 0.4 + 0.5 * on);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SAGA', 0, 0);
  g.restore();
}

/** A shop shelf with phone boxes on it: `left` of the six still there (0..6), and a price tag. */
export function drawShelf(g: G, x: number, y: number, s: number, left: number, sky: Valley): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = lit(sky, '#6a4a3a');
  g.fillRect(-150, 0, 300, 12);
  g.fillRect(-150, -112, 300, 10);
  g.fillStyle = lit(sky, '#4a3228');
  g.fillRect(-150, 12, 300, 4);
  for (let k = 0; k < 6; k++) {
    const keep = clamp(left - k);
    if (keep <= 0.01) continue;
    const bx = -128 + k * 44;
    g.save();
    g.globalAlpha *= keep;
    g.translate(0, -(1 - keep) * 30);
    g.fillStyle = '#f2efe8';
    g.fillRect(bx, -86, 36, 86);
    g.fillStyle = '#16182c';
    g.fillRect(bx + 8, -74, 20, 40);
    g.fillStyle = '#7b5cff';
    g.fillRect(bx + 10, -72, 16, 36);
    g.restore();
  }
  g.restore();
}

/** A small BONK coin, face on, radius r, in the dog's own orange (gold in this film is only ever light). */
export function drawBonkCoin(g: G, x: number, y: number, r: number, a = 1): void {
  if (a <= 0.01 || r <= 0.3) return;
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = '#b85a1e';
  g.beginPath();
  g.arc(x, y + r * 0.16, r, 0, TAU);
  g.fill();
  g.fillStyle = '#f08a3a';
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#ffb877';
  g.lineWidth = Math.max(1, r * 0.16);
  g.beginPath();
  g.arc(x, y, r * 0.62, 0, TAU);
  g.stroke();
  g.restore();
}

/** One Saga box standing on a counter, its foot at (x, y), `h` tall: white, the phone pictured on its face. */
export function drawSagaBox(g: G, x: number, y: number, h: number, lid: number): void {
  const w = h * 0.42;
  g.fillStyle = '#d9d4ca';
  g.fillRect(x + w / 2, y - h + 4, 6, h - 4);
  g.fillStyle = '#f2efe8';
  g.fillRect(x - w / 2, y - h, w, h);
  g.fillStyle = '#16182c';
  g.fillRect(x - w * 0.28, y - h * 0.86, w * 0.56, h * 0.47);
  g.fillStyle = '#7b5cff';
  g.fillRect(x - w * 0.22, y - h * 0.83, w * 0.44, h * 0.41);
  // The lid, flipped open when something comes out.
  const o = easeOut(clamp(lid));
  g.save();
  g.translate(x - w / 2, y - h);
  g.rotate(-2.1 * o);
  g.fillStyle = '#e6e2d8';
  g.fillRect(0, -5, w, 5);
  g.restore();
}

/** A sack of BONK: its area is the caller's honest scale. */
export function drawBonkSack(g: G, x: number, y: number, s: number): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  // Burlap, not gold: gold in this film is only ever light.
  g.fillStyle = '#9b6a43';
  g.beginPath();
  g.moveTo(-20, 0);
  g.quadraticCurveTo(-26, -26, -10, -34);
  g.lineTo(-6, -40);
  g.lineTo(6, -40);
  g.lineTo(10, -34);
  g.quadraticCurveTo(26, -26, 20, 0);
  g.closePath();
  g.fill();
  g.fillStyle = '#6e4a2e';
  g.fillRect(-9, -38, 18, 4);
  setFont(g, 9.5, 900, 0.4);
  g.fillStyle = '#fff3df';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('BONK', 0, -15);
  g.restore();
}
/** The sack's area at s = 1 (its outline), for honest sizes against the phone. */
export const SACK_AREA = 40 * 38 * 0.82;

/** A SOLD OUT banner flipping down over the shelf, `flip` 0..1. */
export function drawSoldOut(g: G, x: number, y: number, flip: number): void {
  if (flip <= 0.01) return;
  const k = easeOut(clamp(flip));
  g.save();
  g.translate(x, y);
  g.scale(1, Math.max(0.05, k));
  g.rotate(-0.06);
  g.fillStyle = '#e04f5f';
  g.beginPath();
  g.roundRect(-120, -26, 240, 52, 8);
  g.fill();
  g.strokeStyle = '#fff3df';
  g.lineWidth = 3;
  g.strokeRect(-112, -19, 224, 38);
  setFont(g, 30, 900, 2);
  g.fillStyle = '#fff3df';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SOLD OUT', 0, 2);
  g.restore();
}

// --- Helium's cable --------------------------------------------------------------------------------------------------------

/** The cable the builders run from the hillside down to the road, laid `u` 0..1 of the way, sagging between them. */
export function drawCable(g: G, from: { x: number; y: number }, to: { x: number; y: number }, u: number, s: Valley): void {
  if (u <= 0.01) return;
  const ex = lerp(from.x, to.x, u);
  const ey = lerp(from.y, to.y, u);
  g.strokeStyle = lit(s, '#2a2e4a');
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(from.x, from.y);
  g.quadraticCurveTo((from.x + ex) / 2, Math.max(from.y, ey) + 18, ex, ey);
  g.stroke();
}

// --- The till, close up ----------------------------------------------------------------------------------------------------

export interface TillLook {
  /** The two sales' coins coming up on the counter, a stack of each at a time, 0..1. */
  stack: number;
  /** The card terminal's arm taking its two and a half coins, 0..1. */
  card: number;
  /** Solana's terminal taking its speck, 0..1. */
  sol: number;
  /** The magnifier over the speck, 0..1. */
  mag: number;
}

const COIN_RX = 21;
const COIN_RY = 7;
const COIN_STEP = 5.2;
/** The counter top, in the till's own units. */
const TILL = { top: 520 } as const;
/** The shot pushes in on the counter: the till's units at this scale about the middle of the counter top, which sits
 *  at `y` on screen, so the counter and its two sales fill the middle half of the frame. */
const TILL_SHOT = { zoom: 1.6, y: 548 } as const;
/** Each sale's hundred coins, five stacks of twenty, side by side in the middle: the card's on the left, Solana Pay's
 *  on the right, each terminal at its pile's outer edge. */
const PILE = { stacks: 5, per: 20, gap: 46, card: 425, sol: 855 } as const;
const CARD_X = 335;
const SOL_X = 945;
/** Where the card terminal's arm holds its bite up, in clear air above the terminal, for the rest of the shot. */
const BITE_AT = { x: CARD_X + 40, y: TILL.top - 235 } as const;

/** One coin seen from a little above, its rim showing, at (x, y): a blue USDC coin, or (`cash`) a plain silver dollar. */
function stackCoin(g: G, x: number, y: number, k = 1, cash = false): void {
  g.fillStyle = cash ? '#7d8494' : '#1b4f8f';
  g.beginPath();
  g.ellipse(x, y + 3, COIN_RX * k, COIN_RY * k, 0, 0, TAU);
  g.fill();
  g.fillStyle = cash ? '#cfd4de' : '#2f7fd8';
  g.beginPath();
  g.ellipse(x, y, COIN_RX * k, COIN_RY * k, 0, 0, TAU);
  g.fill();
  g.strokeStyle = cash ? '#f6f7fb' : '#e8f2ff';
  g.lineWidth = 1.4;
  g.beginPath();
  g.ellipse(x, y, COIN_RX * k * 0.72, COIN_RY * k * 0.72, 0, 0, TAU);
  g.stroke();
}

/** The first shop's till in close-up: two sales of a hundred coins each, one paid by card in plain dollars and one in
 *  USDC with Solana Pay.
 *  The card terminal on the left takes two and a half coins from its sale (the middle of a card's 1.5% to 3.5%) and holds
 *  them up; Solana's on the right takes a speck from the other, that only the magnifier shows. Screen space, pushed in
 *  on the counter against a plain wall. */
export function drawTill(g: G, s: Valley, t: number, o: TillLook): void {
  // A plain wall behind the counter: nothing but the two sales.
  const wall = g.createLinearGradient(0, 0, 0, H);
  // Sage, a mid tone, so the silver coins and the blue ones both stand out against it.
  wall.addColorStop(0, mix('#a9bea0', s.low, 0.08));
  wall.addColorStop(1, '#8ea887');
  g.fillStyle = wall;
  g.fillRect(0, 0, W, H);
  g.save();
  g.translate(W / 2, TILL_SHOT.y);
  g.scale(TILL_SHOT.zoom, TILL_SHOT.zoom);
  g.translate(-W / 2, -TILL.top);
  // The counter, edge to edge.
  const cx0 = W / 2 - W / 2 / TILL_SHOT.zoom - 10;
  const cw = W / TILL_SHOT.zoom + 20;
  g.fillStyle = '#9a6a44';
  g.fillRect(cx0, TILL.top, cw, 200);
  g.fillStyle = '#b98257';
  g.fillRect(cx0, TILL.top - 8, cw, 12);
  g.fillStyle = '#7a5034';
  g.fillRect(cx0, TILL.top + 4, cw, 4);
  // The two sales: coins come up a stack at a time; the card's take leaves its first stack 2.5 coins short.
  const taken = 2.5 * easeOut(clamp(o.card * 1.4));
  for (const card of [true, false]) {
    for (let k = 0; k < PILE.stacks; k++) {
      const up = clamp(o.stack * PILE.stacks - k);
      if (up <= 0) continue;
      const x = card ? PILE.card + k * PILE.gap : PILE.sol - k * PILE.gap;
      const n = card && k === 0 ? PILE.per - taken : PILE.per;
      const whole = Math.floor(n);
      for (let c = 0; c < whole; c++) stackCoin(g, x, TILL.top - 6 - c * COIN_STEP - (1 - up) * 30, 1, card);
      if (n - whole > 0.01) {
        // Half a coin, cut straight across.
        g.save();
        g.beginPath();
        g.rect(x - COIN_RX - 2, TILL.top - 40 - whole * COIN_STEP, COIN_RX + 2, 60);
        g.clip();
        stackCoin(g, x, TILL.top - 6 - whole * COIN_STEP, 1, card);
        g.restore();
      }
    }
  }
  // Their names on the counter's edge, above the captions.
  const labels = clamp(o.stack * 2);
  drawLabel(g, 'CARD', PILE.card + 2 * PILE.gap, TILL.top + 34, 22, labels, '#fff3df');
  drawLabel(g, 'SOLANA PAY', PILE.sol - 2 * PILE.gap, TILL.top + 34, 22, labels, '#fff3df');
  // The card terminal, a card on its screen, and its arm.
  const cx = CARD_X;
  g.fillStyle = '#2b2f4a';
  g.beginPath();
  g.roundRect(cx - 60, TILL.top - 150, 120, 150, 12);
  g.fill();
  g.fillStyle = '#5f6b9a';
  g.fillRect(cx - 44, TILL.top - 134, 88, 46);
  g.fillStyle = '#e8a33c';
  g.beginPath();
  g.roundRect(cx - 22, TILL.top - 125, 44, 28, 4);
  g.fill();
  g.fillStyle = '#2b2f4a';
  g.fillRect(cx - 22, TILL.top - 119, 44, 5);
  // The arm lifts two and a half coins off the card's first stack and holds them up in clear air above the
  // terminal, where its bite stays to be seen.
  if (o.card > 0.01) {
    const carry = easeInOut(clamp(o.card / 0.7));
    const px = lerp(PILE.card, BITE_AT.x, carry);
    const py = lerp(TILL.top - 6 - (PILE.per - 2.5) * COIN_STEP, BITE_AT.y, carry) - Math.sin(Math.PI * carry) * 30;
    const mx = cx + 40;
    const my = TILL.top - 120;
    const tx = px;
    const ty = py - 2 * COIN_STEP - 8;
    g.strokeStyle = '#9aa3c8';
    g.lineWidth = 8;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(mx, my);
    g.quadraticCurveTo((mx + tx) / 2 + 30, Math.min(my, ty) - 40, tx, ty);
    g.stroke();
    for (let c = 0; c < 3; c++) {
      if (c === 2) {
        g.save();
        g.beginPath();
        g.rect(px - COIN_RX - 2, py - 40, COIN_RX + 2, 80);
        g.clip();
        stackCoin(g, px, py - c * COIN_STEP, 1, true);
        g.restore();
      } else stackCoin(g, px, py - c * COIN_STEP, 1, true);
    }
  }
  // Solana Pay's terminal, a pay code on its screen, and its tiny pincer.
  const sxT = SOL_X;
  g.fillStyle = '#1d2a3f';
  g.beginPath();
  g.roundRect(sxT - 60, TILL.top - 150, 120, 150, 12);
  g.fill();
  const scr = g.createLinearGradient(0, TILL.top - 134, 0, TILL.top - 88);
  scr.addColorStop(0, '#7b5cff');
  scr.addColorStop(1, '#19d3a0');
  g.fillStyle = scr;
  g.fillRect(sxT - 44, TILL.top - 134, 88, 46);
  g.fillStyle = '#ffffff';
  g.fillRect(sxT - 19, TILL.top - 130, 38, 38);
  g.fillStyle = '#1d2a3f';
  for (let i = 0; i < 25; i++) {
    const corner = (i % 5 < 2 && i < 10) || (i % 5 > 2 && i < 10) || (i % 5 < 2 && i > 14);
    if (corner || hash(i * 2.7 + 5) > 0.5) g.fillRect(sxT - 17 + (i % 5) * 6.8, TILL.top - 128 + Math.floor(i / 5) * 6.8, 6, 6);
  }
  const pin = easeInOut(clamp(o.sol));
  const lastX = PILE.sol;
  const topY = TILL.top - 6 - (PILE.per - 1) * COIN_STEP;
  const tipX = lerp(sxT - 40, lastX + 6, Math.sin(Math.PI * pin));
  const tipY = lerp(TILL.top - 120, topY - 4, Math.sin(Math.PI * pin));
  g.strokeStyle = '#c9cede';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(sxT - 40, TILL.top - 120);
  g.quadraticCurveTo((sxT - 40 + tipX) / 2, tipY - 60, tipX, tipY);
  g.stroke();
  // The magnifier: the speck the pincer holds, blown up inside the glass.
  const m = easeOut(clamp(o.mag));
  if (m > 0.01) {
    const mx = tipX + 76;
    const my = tipY - 96;
    const r = 64 * m;
    g.save();
    g.beginPath();
    g.arc(mx, my, r, 0, TAU);
    g.fillStyle = 'rgba(235, 248, 255, 0.94)';
    g.fill();
    g.clip();
    // Inside the glass: the pincer's tip, magnified, and in it the speck: a blue flake off the coin's edge.
    g.strokeStyle = '#c9cede';
    g.lineWidth = 14;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(mx + 80, my - 80);
    g.lineTo(mx + 16, my - 16);
    g.stroke();
    g.fillStyle = '#1f5fae';
    g.beginPath();
    g.moveTo(mx - 22, my + 6);
    g.lineTo(mx - 6, my - 17);
    g.lineTo(mx + 19, my - 10);
    g.lineTo(mx + 15, my + 13);
    g.lineTo(mx - 7, my + 18);
    g.closePath();
    g.fill();
    g.fillStyle = '#2f7fd8';
    g.beginPath();
    g.moveTo(mx - 15, my + 4);
    g.lineTo(mx - 4, my - 11);
    g.lineTo(mx + 13, my - 6);
    g.lineTo(mx + 9, my + 8);
    g.closePath();
    g.fill();
    g.restore();
    g.strokeStyle = '#3a3050';
    g.lineWidth = 8;
    g.beginPath();
    g.arc(mx, my, r, 0, TAU);
    g.stroke();
    g.lineWidth = 12;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(mx + r * 0.72, my + r * 0.72);
    g.lineTo(mx + r * 0.72 + 50 * m, my + r * 0.72 + 50 * m);
    g.stroke();
  }
  g.restore();
}
