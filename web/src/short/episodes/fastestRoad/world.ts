// Ep 1, The Fastest Road: its world. The first stretch of Solana's road runs along the California coast where it was
// named, seen from the beach below: the sea behind it, a headland far off on the left and sandstone bluffs on the right.
// Over the film it grows from a 4 a.m. sketch into a boomtown and then weathers a storm and a night. The light follows
// the story, not the clock: pre-dawn for the idea, dawn for the clock tower, morning for the opening, noon for the boom,
// storm violet for 2022 and night for FTX's fall. The road, its cars and its bots are the series' own (Rush Hour's
// world), so the week reads as one road; everything standing beside it is this episode's.

import { clamp, easeBack, easeOut, hash, lerp, setFont } from '../../engine/kit.ts';
import { drawGlow, drawLabel, drawLightGlow, drawLightShapes, withAlpha } from '../../history/toon.ts';
import * as Rd from '../rushHour/world.ts';

type G = CanvasRenderingContext2D;
const W = 1280;
const H = 720;
const TAU = Math.PI * 2;
export const { mix, ROAD, drawCar, drawBot, drawRoad, drawEngineer } = Rd;

// --- The light ---------------------------------------------------------------------------------------------------------

/** One moment's colours: the road's (Rush Hour's Sky) and the coast's. */
export interface Coast extends Rd.Sky {
  /** The moon, 0..1, at (sunX, sunY) when the sun is down. */
  moon: number;
  sea: string;
  seaLo: string;
  sand: string;
  sandLo: string;
  bluff: string;
  bluffLo: string;
  bluffTop: string;
  headland: string;
  palm: string;
  /** The colour shadows fall to, and how far the built things are dimmed toward it. */
  shade: string;
  dim: number;
}

const ROADS = {
  night: { deck: '#4b5088', deckLo: '#363a6b', asphalt: '#191c3c', line: '#8f92c6', rim: '#8f9bff', glass: '#26386a', glassLo: '#141c40', lit: 1 },
  predawn: { deck: '#8d8fb8', deckLo: '#666a96', asphalt: '#262a4e', line: '#c9c6e8', rim: '#c8b8e8', glass: '#4a5f94', glassLo: '#26365e', lit: 0.8 },
  dawn: { deck: '#eedcc8', deckLo: '#b9a391', asphalt: '#3a4560', line: '#f6e6c4', rim: '#ffdcb6', glass: '#6d8fb8', glassLo: '#38557d', lit: 0.3 },
  morning: { deck: '#f1e6d6', deckLo: '#c3b4a2', asphalt: '#3b4659', line: '#f6ead0', rim: '#fff2dc', glass: '#86b2dc', glassLo: '#46709f', lit: 0 },
  noon: { deck: '#f4f0e7', deckLo: '#cbc4b7', asphalt: '#3d495b', line: '#f8f0dc', rim: '#ffffff', glass: '#92c3ea', glassLo: '#4d80b3', lit: 0 },
  storm: { deck: '#a9a2bf', deckLo: '#7d7598', asphalt: '#2e2a4a', line: '#cfc8e6', rim: '#c9bfff', glass: '#5e6a9a', glassLo: '#323c66', lit: 0.6 },
};
/** Rush Hour's Sky has hills this coast doesn't; they take the coast's colours. */
const hills = (far: string, hill: string, ground: string) => ({ far, hill, near: hill, ground });

const NIGHT: Coast = {
  top: '#060a24', mid: '#111a48', low: '#2a2f66', sun: '#fff2cf', sunX: 1186, sunY: 96, sunR: 0, moon: 1, stars: 1, cloud: '#1b2150',
  ...ROADS.night, ...hills('#1b2452', '#2c2a52', '#2a2c52'),
  sea: '#13204f', seaLo: '#0a1238', sand: '#2a2c52', sandLo: '#1f2145', bluff: '#3b3764', bluffLo: '#2c2a52', bluffTop: '#4a4677',
  headland: '#1b2452', palm: '#0e1236', shade: '#0b1036', dim: 0.55,
};
const PREDAWN: Coast = {
  top: '#0d1a44', mid: '#2b3f76', low: '#9a7896', sun: '#ffe2c0', sunX: 600, sunY: 440, sunR: 0, moon: 0, stars: 0.6, cloud: '#5a5a8a',
  ...ROADS.predawn, ...hills('#3c4a78', '#5c4c6e', '#6a6584'),
  sea: '#2a3d70', seaLo: '#18255a', sand: '#6a6584', sandLo: '#4e4a6c', bluff: '#7a6584', bluffLo: '#5c4c6e', bluffTop: '#8f7894',
  headland: '#3c4a78', palm: '#1c2048', shade: '#141a46', dim: 0.35,
};
const DAWN: Coast = {
  top: '#13385a', mid: '#4f8aa3', low: '#f7b68c', sun: '#fff3dc', sunX: 600, sunY: 396, sunR: 46, moon: 0, stars: 0.1, cloud: '#f8d2b6',
  ...ROADS.dawn, ...hills('#6f93a4', '#b77d55', '#e4bf95'),
  sea: '#5b97ab', seaLo: '#2b6280', sand: '#e4bf95', sandLo: '#c9a27a', bluff: '#d49a6b', bluffLo: '#b77d55', bluffTop: '#f0c193',
  headland: '#6f93a4', palm: '#2b4a5c', shade: '#2a2c58', dim: 0.08,
};
const MORNING: Coast = {
  top: '#2563a8', mid: '#7cbde2', low: '#f4dcc0', sun: '#fff7e3', sunX: 330, sunY: 214, sunR: 38, moon: 0, stars: 0, cloud: '#fff8f0',
  ...ROADS.morning, ...hills('#7aa5b6', '#c08458', '#efd5ab'),
  sea: '#3f9dbb', seaLo: '#1f6e8f', sand: '#efd5ab', sandLo: '#d4b48a', bluff: '#e2a873', bluffLo: '#c08458', bluffTop: '#f6cc9c',
  headland: '#7aa5b6', palm: '#2e5a5c', shade: '#2a2c58', dim: 0,
};
const NOON: Coast = {
  top: '#1d6cc2', mid: '#5fb2e6', low: '#c4e8f4', sun: '#fffbeb', sunX: 1000, sunY: 92, sunR: 0, moon: 0, stars: 0, cloud: '#ffffff',
  ...ROADS.noon, ...hills('#86b3c4', '#c98d5c', '#f3dbb0'),
  sea: '#2a92c4', seaLo: '#156592', sand: '#f3dbb0', sandLo: '#d9ba8a', bluff: '#e9b17c', bluffLo: '#c98d5c', bluffTop: '#f9d3a4',
  headland: '#86b3c4', palm: '#2f6658', shade: '#2a2c58', dim: 0,
};
const STORM: Coast = {
  top: '#231d45', mid: '#4a3d74', low: '#7d6c98', sun: '#e8dcff', sunX: 1000, sunY: 92, sunR: 0, moon: 0, stars: 0, cloud: '#3e3566',
  ...ROADS.storm, ...hills('#4a4c78', '#664e62', '#8a7d92'),
  sea: '#3c4473', seaLo: '#262b55', sand: '#8a7d92', sandLo: '#6c6178', bluff: '#86677a', bluffLo: '#664e62', bluffTop: '#9a7c8c',
  headland: '#4a4c78', palm: '#1e2046', shade: '#1e1a40', dim: 0.3,
};
/** Night, pre-dawn, dawn, morning, noon, storm, night: `coastAt` takes a point between them. */
const LIGHTS: readonly Coast[] = [NIGHT, PREDAWN, DAWN, MORNING, NOON, STORM, NIGHT];
export const LIGHT = { night: 0, predawn: 1, dawn: 2, morning: 3, noon: 4, storm: 5, nightfall: 6 } as const;

export function coastAt(d: number): Coast {
  const i = clamp(Math.floor(d), 0, LIGHTS.length - 2);
  const p = clamp(d - i);
  const a = LIGHTS[i];
  const b = LIGHTS[i + 1];
  const out: Record<string, string | number> = {};
  for (const k of Object.keys(a) as (keyof Coast)[]) {
    const va = a[k];
    const vb = b[k];
    out[k] = typeof va === 'number' ? lerp(va, vb as number, p) : mix(va, vb as string, p);
  }
  return out as unknown as Coast;
}

/** A built thing's colour in this light: dimmed toward the shade at night and in the storm. */
export const lit = (s: Coast, c: string) => mix(c, s.shade, s.dim);

// --- Layout --------------------------------------------------------------------------------------------------------------

/** The sea's horizon, and where the beach meets the water under the road. */
export const HZ = 396;
export const SHORE = 612;
/** Where people on the beach stand. */
export const GROUND = 706;
/** The clock tower, its arm over the road, the stamp at the arm's end, and the BETA plaque hanging from it. */
export const TOWER = { x: 880, top: 132, face: { y: 178, r: 30 } } as const;
export const ARM = { y: 392, x0: 586, x1: 844 } as const;
/** A keeper's ledge on the tower's left under the clock, out from the shaft, and where its keeper stands on it. */
export const LEDGE = { x0: TOWER.x - 92, x1: TOWER.x - 36, y: TOWER.top + 80, keeper: TOWER.x - 70 } as const;
export const STAMP_X = 600;
export const PLAQUE = { x: 700, y: 404, chain: 26, w: 88, h: 40 } as const;
/** The booth (the gate's, then the toll's) and the striped arm reaching left from it across the road. */
export const BOOTH = { x: 726, w: 60, h: 52 } as const;
/** The bluffs on the right, and the FTX building on top of them. */
export const BLUFF = { x: 1000, top: 352 } as const;
export const FTX = { x: 1150, w: 132, h: 138 } as const;

// --- Sky -------------------------------------------------------------------------------------------------------------------

const STARS = Array.from({ length: 120 }, (_, i) => ({ x: hash(i * 3 + 1) * W, y: hash(i * 3 + 2) * (HZ - 60), r: 0.6 + hash(i * 3 + 3) * 1.2 }));
/** Flat-bottomed clouds: x, y, width. */
const CLOUDS: [number, number, number][] = [[250, 150, 220], [1010, 120, 250], [690, 214, 160], [1480, 168, 200]];

/** The sky to the horizon: its gradient, stars, the sun or the moon, and the clouds drifting by. `storm` darkens and
 *  lowers the clouds. */
export function drawCoastSky(g: G, s: Coast, t: number, storm = 0): void {
  const lg = g.createLinearGradient(0, 0, 0, HZ);
  lg.addColorStop(0, s.top);
  lg.addColorStop(0.55, s.mid);
  lg.addColorStop(1, s.low);
  g.fillStyle = lg;
  g.fillRect(-W, -H, W * 3, HZ + H);
  if (s.stars > 0.01) {
    g.fillStyle = '#eef0ff';
    for (const [i, st] of STARS.entries()) {
      g.globalAlpha = s.stars * (0.45 + 0.4 * Math.sin(t * 1.3 + i)) * (1 - st.y / HZ);
      g.beginPath();
      g.arc(st.x, st.y, st.r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  if (s.moon > 0.01) {
    g.save();
    g.globalAlpha *= s.moon;
    drawGlow(g, s.sun, s.sunX, s.sunY, 110, 0.35);
    g.fillStyle = s.sun;
    g.beginPath();
    g.arc(s.sunX, s.sunY, 22, 0, TAU);
    g.fill();
    g.fillStyle = withAlpha('#c9c3e6', 0.5);
    g.beginPath();
    g.arc(s.sunX - 7, s.sunY - 4, 5, 0, TAU);
    g.arc(s.sunX + 6, s.sunY + 7, 3.5, 0, TAU);
    g.fill();
    g.restore();
  }
  if (s.sunR > 0.5) {
    drawGlow(g, s.sun, s.sunX, s.sunY, s.sunR * 5, 0.45);
    g.save();
    // At dawn the sun is half under the horizon.
    g.beginPath();
    g.rect(-W, -H, W * 3, HZ + H);
    g.clip();
    g.fillStyle = s.sun;
    g.beginPath();
    g.arc(s.sunX, s.sunY, s.sunR, 0, TAU);
    g.fill();
    g.restore();
  }
  const span = W + 520;
  for (const [i, [x0, y, w]] of CLOUDS.entries()) {
    const x = ((((x0 - t * (6 + storm * 30)) % span) + span) % span) - 260;
    cloud(g, x, y + storm * 40, w * (1 + storm * 0.5), s.cloud, s.top, i);
  }
  if (storm > 0.01) {
    // A low ceiling of storm cloud.
    g.save();
    g.globalAlpha *= storm;
    const sg = g.createLinearGradient(0, 0, 0, 220);
    sg.addColorStop(0, withAlpha(mix(s.top, '#120e28', 0.4), 0.85));
    sg.addColorStop(1, withAlpha(s.top, 0));
    g.fillStyle = sg;
    g.fillRect(-W, -H, W * 3, 220 + H);
    g.restore();
  }
}

function cloud(g: G, x: number, y: number, w: number, color: string, shadeTo: string, seed: number): void {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, w * 0.32, w * 0.16, 0, Math.PI, 0);
  g.ellipse(x + w * 0.24, y, w * 0.22, w * (0.11 + 0.03 * hash(seed)), 0, Math.PI, 0);
  g.ellipse(x - w * 0.26, y, w * 0.2, w * 0.1, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = withAlpha(mix(color, shadeTo, 0.5), 0.35);
  g.fillRect(x - w * 0.46, y - 4, w * 0.92, 4);
}

/** Rain: slanted streaks across the frame, `a` 0..1. */
export function drawRain(g: G, t: number, a: number): void {
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a * 0.5;
  g.strokeStyle = '#d9d2ff';
  g.lineWidth = 1.6;
  g.lineCap = 'round';
  g.beginPath();
  for (let i = 0; i < 140; i++) {
    const fall = (t * 900 + hash(i * 7.7) * H) % (H + 80);
    const x = ((hash(i * 3.1) * (W + 200) - fall * 0.3) % (W + 200) + W + 200) % (W + 200) - 100;
    const y = fall - 40;
    g.moveTo(x, y);
    g.lineTo(x - 9, y + 26);
  }
  g.stroke();
  g.restore();
}

// --- Sea, headland, bluffs, beach --------------------------------------------------------------------------------------

/** The sea from the horizon to the shore, and the far headland. */
export function drawSea(g: G, s: Coast): void {
  const sg = g.createLinearGradient(0, HZ, 0, SHORE);
  sg.addColorStop(0, s.sea);
  sg.addColorStop(1, s.seaLo);
  g.fillStyle = sg;
  g.fillRect(-W, HZ, W * 3, SHORE - HZ + 2);
  // The headland, far off on the left.
  g.fillStyle = s.headland;
  g.beginPath();
  g.moveTo(-W, HZ);
  g.lineTo(-W, HZ - 24);
  g.lineTo(0, HZ - 24);
  g.quadraticCurveTo(120, HZ - 42, 262, HZ - 8);
  g.lineTo(300, HZ);
  g.closePath();
  g.fill();
}

/** The sandstone bluffs on the right, with their palms. `broken` 0..1 takes a bite out of the top as the FTX building
 *  goes over. */
export function drawBluffs(g: G, s: Coast, t: number, broken = 0, wind = 0): void {
  const top = BLUFF.top;
  g.fillStyle = s.bluff;
  g.beginPath();
  g.moveTo(BLUFF.x, SHORE);
  g.lineTo(BLUFF.x + 40, top + 18);
  g.quadraticCurveTo(BLUFF.x + 110, top - 8, BLUFF.x + 170, top);
  if (broken > 0.01) {
    // The bite: the edge drops away in steps where the building stood.
    const b = easeOut(broken);
    g.lineTo(FTX.x - 70, top + 4);
    g.lineTo(FTX.x - 40, top + 4 + 70 * b);
    g.lineTo(FTX.x - 4, top + 36 * b);
    g.lineTo(FTX.x + 30, top + 96 * b);
    g.lineTo(FTX.x + 70, top + 50 * b);
    g.lineTo(W + 40, top + 40 * b);
  } else g.lineTo(W + 40, top - 10);
  g.lineTo(W + 40, SHORE);
  g.closePath();
  g.fill();
  // Its layers and gullies.
  g.save();
  g.clip();
  g.fillStyle = s.bluffLo;
  for (let k = 0; k < 7; k++) g.fillRect(BLUFF.x + 58 + k * 36, top + 30 + (k % 2) * 16, 16, SHORE - top);
  g.fillStyle = withAlpha(s.bluffLo, 0.6);
  for (let k = 0; k < 3; k++) g.fillRect(BLUFF.x, top + 70 + k * 46, W, 5);
  g.restore();
  g.fillStyle = s.bluffTop;
  g.fillRect(BLUFF.x + 44, top + 14, 120, 4);
  if (broken < 0.99) g.fillRect(BLUFF.x + 170, top - 12, W - BLUFF.x - 170, 4);
  palm(g, s, BLUFF.x + 92, top + 2, 84, t, wind, 0);
  palm(g, s, BLUFF.x + 150, top - 2, 66, t, wind, 1);
}

function palm(g: G, s: Coast, x: number, y: number, h: number, t: number, wind: number, seed: number): void {
  const sway = Math.sin(t * (1.2 + wind * 3) + seed * 2) * (2 + wind * 9);
  const tx = x + 4 + sway;
  g.strokeStyle = s.palm;
  g.lineCap = 'round';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x, y);
  g.quadraticCurveTo(x + 8, y - h * 0.6, tx, y - h);
  g.stroke();
  g.lineWidth = 4;
  for (const a of [-2.7, -2.2, -1.6, -1, -0.5]) {
    const f = a + Math.sin(t * (2 + wind * 4) + a * 3) * (0.05 + wind * 0.2);
    g.beginPath();
    g.moveTo(tx, y - h);
    g.quadraticCurveTo(tx + Math.cos(f) * 22, y - h + Math.sin(f) * 22 - 6, tx + Math.cos(f) * 40 + wind * 10, y - h + Math.sin(f) * 30 + 14);
    g.stroke();
  }
}

/** The beach in front of the road, where people stand. */
export function drawBeach(g: G, s: Coast): void {
  g.fillStyle = s.sand;
  g.fillRect(-W, SHORE, W * 3, H - SHORE + H);
  // Foam where the water reaches the sand.
  g.fillStyle = withAlpha(mix(s.sea, '#ffffff', 0.6), 0.5);
  g.fillRect(-W, SHORE - 3, W * 3, 3);
  g.fillStyle = s.sandLo;
  for (let i = 0; i < 26; i++) g.fillRect(hash(i * 4.1) * W, SHORE + 30 + hash(i * 1.7) * 80, 18 + hash(i) * 30, 2);
}

// --- The clock tower ---------------------------------------------------------------------------------------------------

/** A round clock face: its hands at `hours` (0..12, fractional) and `seconds`, the face `unlit` until `glow` 0..1 lights
 *  it gold from inside, hottest at the middle. */
export function clockFace(g: G, x: number, y: number, r: number, hours: number, seconds: number, glow: number, rim = '#8c5a4e', unlit = '#f6ead6'): void {
  g.fillStyle = rim;
  g.beginPath();
  g.arc(x, y, r * 1.14, 0, TAU);
  g.fill();
  if (glow > 0.01) {
    const lamp = g.createRadialGradient(x, y, 0, x, y, r);
    lamp.addColorStop(0, mix(unlit, '#fff1cf', glow));
    lamp.addColorStop(1, mix(unlit, '#ffc872', glow));
    g.fillStyle = lamp;
  } else g.fillStyle = unlit;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  const ink = '#2a2238';
  g.fillStyle = ink;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    const big = k % 3 === 0;
    g.save();
    g.translate(x + Math.sin(a) * r * 0.8, y - Math.cos(a) * r * 0.8);
    g.rotate(a);
    g.fillRect(-r * (big ? 0.035 : 0.02), -r * (big ? 0.09 : 0.05), r * (big ? 0.07 : 0.04), r * (big ? 0.18 : 0.1));
    g.restore();
  }
  const hand = (a: number, len: number, wid: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.roundRect(-wid / 2, -len, wid, len + wid, wid / 2);
    g.fill();
    g.restore();
  };
  hand(((hours % 12) / 12) * TAU, r * 0.5, r * 0.11);
  hand((hours % 1) * TAU, r * 0.74, r * 0.07);
  g.fillStyle = '#d2453c';
  hand((seconds / 60) * TAU, r * 0.82, r * 0.035);
  g.beginPath();
  g.arc(x, y, r * 0.08, 0, TAU);
  g.fill();
}

export interface TowerLook {
  /** How far it has risen out of the ground behind the road, 0..1 (overshooting a touch). */
  rise: number;
  hours: number;
  seconds: number;
  /** How far night has fallen, 0..1: the face goes dark with the tower until it's lit. */
  night?: number;
  /** The face lit gold from inside, 0..1. */
  glow: number;
  /** How far the arm has reached out over the road, 0..1, and px further on, back over the road, to carry the stamp. */
  arm: number;
  reach?: number;
  /** "PROOF OF HISTORY" across the tower, 0..1. */
  banner: number;
  /** The face punching out a touch as the stamp lands on a car, 1 falling to 0. */
  pulse?: number;
  /** The keeper's ledge under the clock (LEDGE). */
  ledge?: boolean;
}

/** The clock tower standing behind the road at TOWER.x, and its arm out over the road toward the stamp. */
export function drawTower(g: G, s: Coast, o: TowerLook): void {
  if (o.rise <= 0.001) return;
  const x = TOWER.x;
  const foot = ROAD.rail + 4;
  const lift = (1 - o.rise) * (foot - TOWER.top + 70);
  const top = TOWER.top + lift;
  g.save();
  g.beginPath();
  g.rect(x - 200, -H, 400, foot + H);
  g.clip();
  const wall = lit(s, '#e9d5bd');
  const wallLo = lit(s, '#c3aa92');
  g.fillStyle = wall;
  g.fillRect(x - 36, top + 76, 72, foot - top - 76);
  g.fillStyle = wallLo;
  g.fillRect(x + 18, top + 76, 18, foot - top - 76);
  for (let k = 0; k < 4; k++) {
    g.fillStyle = mix(lit(s, '#7b6a82'), '#ffd98a', o.glow * 0.7);
    g.beginPath();
    g.roundRect(x - 7, top + 120 + k * 52, 14, 28, 7);
    g.fill();
  }
  g.fillStyle = lit(s, '#f3e4d0');
  g.fillRect(x - 46, top + 6, 92, 74);
  g.fillStyle = lit(s, '#d2bea6');
  g.fillRect(x + 26, top + 6, 20, 74);
  g.fillStyle = lit(s, '#cf5f4b');
  g.beginPath();
  g.moveTo(x - 54, top + 8);
  g.lineTo(x, top - 58);
  g.lineTo(x + 54, top + 8);
  g.closePath();
  g.fill();
  g.fillStyle = lit(s, '#a8483a');
  g.beginPath();
  g.moveTo(x, top - 58);
  g.lineTo(x + 54, top + 8);
  g.lineTo(x + 20, top + 8);
  g.closePath();
  g.fill();
  if (o.ledge) {
    // A plank out from the shaft under the clock's corner, on a strut, drawn before the clock's light so it catches it.
    const ly = top + (LEDGE.y - TOWER.top);
    g.strokeStyle = lit(s, '#b79f88');
    g.lineWidth = 4;
    g.beginPath();
    g.moveTo(LEDGE.x0 + 10, ly + 3);
    g.lineTo(LEDGE.x1, ly + 34);
    g.stroke();
    g.fillStyle = lit(s, '#d9c3aa');
    g.fillRect(LEDGE.x0, ly, LEDGE.x1 - LEDGE.x0, 5);
    g.fillStyle = lit(s, '#b79f88');
    g.fillRect(LEDGE.x0, ly + 4, LEDGE.x1 - LEDGE.x0, 2);
  }
  const fy = top + (TOWER.face.y - TOWER.top);
  if (o.glow > 0.02) drawLightGlow(g, x, fy, 160, 0.7 * o.glow);
  // The face punches out as each stamp lands, with the tick, tying the stamp to the clock that gives it its time. (A
  // ring off it vanished against the tower's cream wall.)
  const pop = 1 + 0.12 * (o.pulse ?? 0) ** 2;
  clockFace(g, x, fy, TOWER.face.r * pop, o.hours, o.seconds, o.glow, lit(s, '#8c5a4e'), mix('#f6ead6', s.shade, s.dim * (o.night ?? 0)));
  g.restore();
  // The arm, sliding out of the tower's side over the road.
  if (o.arm > 0.001 && o.rise > 0.95) {
    const x0 = armEnd(o.arm) - (o.reach ?? 0);
    g.fillStyle = lit(s, '#d9c3aa');
    g.fillRect(x0, ARM.y, ARM.x1 - x0, 12);
    g.fillStyle = lit(s, '#b79f88');
    g.fillRect(x0, ARM.y + 10, ARM.x1 - x0, 4);
    for (let bx = ARM.x1 - 30; bx > x0 + 10; bx -= 40) {
      g.fillStyle = lit(s, '#c7b098');
      g.fillRect(bx, ARM.y + 2, 3, 8);
    }
  }
  if (o.banner > 0.01) {
    // A ribbon unrolling from the middle across the tower, under the face.
    const k = easeBack(clamp(o.banner));
    const by = top + 104;
    const half = 132 * k;
    g.save();
    g.globalAlpha *= clamp(o.banner * 3);
    g.fillStyle = lit(s, '#a8483a');
    for (const side of [-1, 1]) {
      g.beginPath();
      g.moveTo(x + side * half, by + 6);
      g.lineTo(x + side * (half + 26), by + 6);
      g.lineTo(x + side * (half + 14), by + 23);
      g.lineTo(x + side * (half + 26), by + 40);
      g.lineTo(x + side * half, by + 40);
      g.closePath();
      g.fill();
    }
    g.fillStyle = lit(s, '#fff3e0');
    g.beginPath();
    g.roundRect(x - half, by, half * 2, 40, 4);
    g.fill();
    g.restore();
    if (k > 0.6) drawLabel(g, 'PROOF OF HISTORY', x, by + 29, 23, clamp((k - 0.6) / 0.3) * clamp(o.banner * 3), '#3a2230', 'center', 800);
  }
}

/** The left end of the arm as it slides out over the road, `arm` 0..1. */
export const armEnd = (arm: number) => lerp(ARM.x1, ARM.x0, easeOut(arm));

/** The stamp under the arm's end at `x`: a rubber stamp's knob, neck and block, on a rod that runs down from the arm as
 *  it comes down, its inked face at `y` (where it meets a roof). `flash` 0..1 is the light of a stamp landing. At rest
 *  (y 436) the knob hangs right under the arm, no rod showing. */
export function drawStamp(g: G, s: Coast, y: number, flash: number, x = STAMP_X): void {
  const red = lit(s, '#cf5f4b');
  const redLo = lit(s, '#a8483a');
  const knob = y - 24;
  const rodTop = ARM.y + 14;
  if (knob - 7 > rodTop) {
    g.fillStyle = lit(s, '#9a8572');
    g.fillRect(x - 3, rodTop, 6, knob - 7 - rodTop);
  }
  g.fillStyle = redLo;
  g.fillRect(x - 4.5, knob + 4, 9, 9);
  g.fillStyle = red;
  g.beginPath();
  g.arc(x, knob, 7.5, 0, TAU);
  g.fill();
  g.beginPath();
  g.roundRect(x - 22, y - 13, 44, 9, 3);
  g.fill();
  g.fillStyle = redLo;
  g.fillRect(x - 22, y - 6, 44, 2);
  g.fillStyle = '#2a2238';
  g.fillRect(x - 19, y - 4, 38, 4);
  if (flash > 0.02) {
    g.save();
    g.globalAlpha *= flash;
    g.strokeStyle = '#fff1cf';
    g.lineWidth = 3;
    g.lineCap = 'round';
    for (const a of [-2.6, -2.1, -1.05, -0.5, 0.15, Math.PI - 0.15]) {
      g.beginPath();
      g.moveTo(x + Math.cos(a) * 32, y + Math.sin(a) * 16);
      g.lineTo(x + Math.cos(a) * (40 + 10 * flash), y + Math.sin(a) * (20 + 6 * flash));
      g.stroke();
    }
    g.restore();
  }
}

/** A time stamp over a car: a cream pill with dark type. */
export function drawPill(g: G, x: number, y: number, label: string, a: number): void {
  if (a <= 0.01) return;
  const k = easeBack(clamp(a * 1.6));
  setFont(g, 22, 800, 0.3);
  const w = g.measureText(label).width + 20;
  g.save();
  g.globalAlpha *= clamp(a * 2);
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = 'rgba(255, 246, 230, 0.95)';
  g.beginPath();
  g.roundRect(-w / 2, -21, w, 30, 10);
  g.fill();
  g.restore();
  drawLabel(g, label, x, y + 1, 22 * k, clamp(a * 2), '#1b1d36', 'center', 800);
}

/** The BETA plaque on its two chains under the arm: `drop` 0..1 lowers it in, `swing` is its angle in radians. */
export function drawPlaque(g: G, s: Coast, drop: number, swing: number): void {
  if (drop <= 0.001) return;
  const { x, y, chain, w, h } = PLAQUE;
  const len = chain * easeBack(clamp(drop));
  g.save();
  g.translate(x, y);
  g.rotate(swing);
  g.strokeStyle = lit(s, '#8a7f8e');
  g.lineWidth = 2.2;
  g.setLineDash([4, 3]);
  g.beginPath();
  g.moveTo(-w / 2 + 12, 0);
  g.lineTo(-w / 2 + 12, len);
  g.moveTo(w / 2 - 12, 0);
  g.lineTo(w / 2 - 12, len);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = lit(s, '#5b4a54');
  g.beginPath();
  g.roundRect(-w / 2 - 2, len - 2, w + 4, h + 4, 7);
  g.fill();
  g.fillStyle = lit(s, '#fff1dc');
  g.beginPath();
  g.roundRect(-w / 2, len, w, h, 6);
  g.fill();
  g.restore();
  // The word turns with it.
  g.save();
  g.translate(x, y);
  g.rotate(swing);
  drawLabel(g, 'BETA', 0, len + h / 2 + 8, 24, 1, lit(s, '#3a2230'), 'center', 800);
  g.restore();
}

// --- The booth -----------------------------------------------------------------------------------------------------------

/** The booth on the far side of the road at BOOTH.x, its window lit `light` (green when it takes a toll), and, unless
 *  `arm` is absent, the striped arm across the road, `arm` from 0 (down) to 1 (up). */
export function drawBooth(g: G, s: Coast, light: number, arm?: number): void {
  const x = BOOTH.x;
  const foot = ROAD.rail + 2;
  g.fillStyle = lit(s, '#f2e6d4');
  g.fillRect(x + 6, foot - BOOTH.h, BOOTH.w, BOOTH.h);
  g.fillStyle = lit(s, '#d6c5ae');
  g.fillRect(x + 6 + BOOTH.w - 12, foot - BOOTH.h, 12, BOOTH.h);
  g.fillStyle = lit(s, '#cf5f4b');
  g.fillRect(x + 2, foot - BOOTH.h - 8, BOOTH.w + 8, 9);
  g.fillStyle = mix(lit(s, s.glass), '#7dffb0', light);
  g.fillRect(x + 14, foot - BOOTH.h + 10, BOOTH.w - 26, 16);
  if (light > 0.02) drawGlow(g, '#7dffb0', x + 6 + BOOTH.w / 2, foot - BOOTH.h + 18, 50, 0.6 * light);
  // The coin slot.
  g.fillStyle = lit(s, '#3a2f3a');
  g.fillRect(x + 12, foot - 22, 14, 4);
  if (arm === undefined) return;
  g.save();
  g.translate(x + 4, foot - 26);
  g.rotate(arm * 1.15);
  g.fillStyle = '#fff3e6';
  g.fillRect(-84, -4, 84, 8);
  g.fillStyle = '#e8394d';
  for (let k = 0; k < 84; k += 17) g.fillRect(-k - 8.5, -4, 8.5, 8);
  g.restore();
}

/** The coin that pays the tolls: gold, with SOL on it, `spin` turning it edge-on. */
export function drawSolCoin(g: G, x: number, y: number, r: number, spin = 0, a = 1): void {
  if (a <= 0.01) return;
  const sx = Math.max(0.12, Math.abs(Math.cos(spin)));
  g.save();
  g.globalAlpha *= a;
  g.translate(x, y);
  g.scale(sx, 1);
  g.fillStyle = '#d98a14';
  g.beginPath();
  g.arc(0, 2, r, 0, TAU);
  g.fill();
  g.fillStyle = '#ffc145';
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.strokeStyle = '#ffe08a';
  g.lineWidth = Math.max(1.5, r * 0.1);
  g.beginPath();
  g.arc(0, 0, r * 0.76, 0, TAU);
  g.stroke();
  if (sx > 0.4) {
    setFont(g, r * 0.62, 800, 0);
    g.fillStyle = '#7a4a08';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('SOL', 0, r * 0.06);
  }
  g.restore();
}

/** The ribbon across the road for the opening, between two little posts; `cut` 0..1 drops its two halves. */
export function drawRibbon(g: G, x0: number, x1: number, y: number, cut: number): void {
  for (const px of [x0, x1]) {
    g.fillStyle = '#f2e6d4';
    g.fillRect(px - 3, y - 6, 6, ROAD.rail + 40 - y);
  }
  g.fillStyle = '#e8394d';
  const mid = (x0 + x1) / 2;
  if (cut <= 0.001) {
    g.fillRect(x0, y - 4, x1 - x0, 8);
    // The bow.
    g.beginPath();
    g.ellipse(mid - 12, y, 12, 8, -0.4, 0, TAU);
    g.ellipse(mid + 12, y, 12, 8, 0.4, 0, TAU);
    g.fill();
    return;
  }
  const k = easeOut(clamp(cut));
  for (const [px, side] of [[x0, 1], [x1, -1]] as const) {
    g.save();
    g.translate(px, y);
    g.rotate(side * k * 1.35);
    g.fillRect(side > 0 ? 0 : -(x1 - x0) / 2, -4, (x1 - x0) / 2, 8);
    g.restore();
  }
}

// --- The boomtown ------------------------------------------------------------------------------------------------------

export type KioskKind = 'dollar' | 'trading' | 'apes';
/** The boomtown's stops along the far side of the road: what each sells, where it stands, how wide it is. */
export const KIOSKS: readonly { kind: KioskKind; x: number }[] = [
  { kind: 'dollar', x: 150 },
  { kind: 'trading', x: 300 },
  { kind: 'apes', x: 462 },
];

/** A stop popping up behind the road, `pop` 0..1 (overshooting), windows lit `glow` 0..1. */
export function drawKiosk(g: G, s: Coast, kind: KioskKind, x: number, pop: number, glow: number, t: number): void {
  if (pop <= 0.001) return;
  const foot = ROAD.rail + 2;
  const k = easeBack(clamp(pop));
  g.save();
  g.translate(x, foot);
  g.scale(1, k);
  const warm = (c: string) => mix(lit(s, c), '#ffe3a6', glow * 0.65);
  if (kind === 'dollar') {
    // A kiosk with a striped awning and a round dollar sign on a pole.
    g.fillStyle = lit(s, '#f4ead8');
    g.fillRect(-44, -70, 88, 70);
    g.fillStyle = warm('#9ad4c6');
    g.fillRect(-32, -56, 64, 24);
    for (let i = 0; i < 6; i++) {
      g.fillStyle = lit(s, i % 2 ? '#ffffff' : '#2fb59a');
      g.beginPath();
      g.moveTo(-50 + i * 16.7, -72);
      g.lineTo(-50 + (i + 1) * 16.7, -72);
      g.lineTo(-50 + (i + 1) * 16.7, -84);
      g.lineTo(-50 + i * 16.7, -84);
      g.closePath();
      g.fill();
    }
    g.fillStyle = lit(s, '#8a7f8e');
    g.fillRect(-2, -122, 4, 40);
    g.fillStyle = lit(s, '#2fb59a');
    g.beginPath();
    g.arc(0, -126, 21, 0, TAU);
    g.fill();
    g.restore();
    drawLabel(g, '$', x, foot - 117 * k, 28 * k, clamp(pop * 2), '#ffffff', 'center', 800);
    return;
  }
  if (kind === 'trading') {
    // A booth with a screen of candles going up.
    g.fillStyle = lit(s, '#e7dcef');
    g.fillRect(-50, -78, 100, 78);
    g.fillStyle = lit(s, '#5a4f8a');
    g.fillRect(-56, -86, 112, 10);
    g.fillStyle = lit(s, '#1d2148');
    g.fillRect(-38, -66, 76, 44);
    const bars = [10, 16, 12, 22, 18, 28, 26, 34];
    bars.forEach((h, i) => {
      const up = i % 3 !== 2;
      g.fillStyle = up ? '#4fd1a5' : '#ff6b6b';
      const bh = h * (0.85 + 0.15 * Math.sin(t * 3 + i));
      g.fillRect(-32 + i * 8.5, -26 - bh, 5, bh * 0.7);
      g.fillRect(-30 + i * 8.5, -28 - bh, 1.5, bh * 0.9);
    });
    if (glow > 0.02) drawGlow(g, '#9ab6ff', 0, -44, 60, 0.35 * glow);
    g.restore();
    return;
  }
  // A small gallery with a pediment and three cartoon apes in frames.
  g.fillStyle = lit(s, '#f1e2cc');
  g.fillRect(-62, -74, 124, 74);
  g.fillStyle = lit(s, '#d9c4a6');
  g.beginPath();
  g.moveTo(-70, -74);
  g.lineTo(0, -104);
  g.lineTo(70, -74);
  g.closePath();
  g.fill();
  for (let i = 0; i < 3; i++) {
    const fx = -40 + i * 40;
    g.fillStyle = lit(s, '#b98a3e');
    g.fillRect(fx - 15, -64, 30, 36);
    g.fillStyle = warm(['#ffd6a0', '#c8e6ff', '#ffc8d6'][i]);
    g.fillRect(fx - 12, -61, 24, 30);
    ape(g, fx, -44, 9, lit(s, ['#8a5a3a', '#6e4a36', '#9a6a44'][i]));
  }
  g.restore();
}

/** A cartoon ape's face: round head, ears, a pale muzzle and two dots of eyes. */
function ape(g: G, x: number, y: number, r: number, fur: string): void {
  g.fillStyle = fur;
  g.beginPath();
  g.arc(x - r * 0.95, y, r * 0.38, 0, TAU);
  g.arc(x + r * 0.95, y, r * 0.38, 0, TAU);
  g.arc(x, y, r, 0, TAU);
  g.fill();
  g.fillStyle = '#e9c49a';
  g.beginPath();
  g.ellipse(x, y + r * 0.35, r * 0.62, r * 0.45, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#1b1020';
  g.beginPath();
  g.arc(x - r * 0.35, y - r * 0.18, r * 0.13, 0, TAU);
  g.arc(x + r * 0.35, y - r * 0.18, r * 0.13, 0, TAU);
  g.fill();
}

// --- FTX ---------------------------------------------------------------------------------------------------------------

export interface FtxLook {
  /** How far it has risen out of the bluff, 0..1. */
  rise: number;
  /** Cracks across its face, 0..1. */
  crack: number;
  /** Going over: 0 standing, 1 gone into the sea. */
  fall: number;
}

/** Where the building's roof is, for whoever stands on it: x, y and the angle it is tipping at. */
export function ftxRoof(o: FtxLook): { x: number; y: number; angle: number } {
  const { pivotX, pivotY, angle, drop } = ftxPose(o);
  const h = FTX.h * easeBack(clamp(o.rise));
  const rx = FTX.x - pivotX;
  const ry = BLUFF.top - h - pivotY;
  return { x: pivotX + rx * Math.cos(angle) - ry * Math.sin(angle), y: pivotY + rx * Math.sin(angle) + ry * Math.cos(angle) + drop, angle };
}

function ftxPose(o: FtxLook) {
  const f = clamp(o.fall);
  // It leans out over its right-hand foot and sinks behind the bluff, so it goes down where it stood, in shot.
  return { pivotX: FTX.x + FTX.w / 2, pivotY: BLUFF.top, angle: 0.3 * f, drop: 240 * f };
}

/** The FTX building: a glass tower on the bluff with its name in plain letters, cracking and going over. */
export function drawFtx(g: G, s: Coast, o: FtxLook, t: number): void {
  if (o.rise <= 0.001 || o.fall >= 1) return;
  const h = FTX.h * easeBack(clamp(o.rise));
  const { pivotX, pivotY, angle, drop } = ftxPose(o);
  g.save();
  g.translate(pivotX, pivotY + drop);
  g.rotate(angle);
  g.translate(-pivotX, -pivotY);
  const x0 = FTX.x - FTX.w / 2;
  const top = BLUFF.top - h;
  const glass = g.createLinearGradient(0, top, 0, BLUFF.top);
  glass.addColorStop(0, lit(s, '#a9c7f2'));
  glass.addColorStop(1, lit(s, '#5a78b8'));
  g.fillStyle = glass;
  g.fillRect(x0, top, FTX.w, h);
  g.fillStyle = withAlpha(lit(s, '#2a3a78'), 0.5);
  g.fillRect(x0 + FTX.w - 26, top, 26, h);
  // Floors of windows, lit at night.
  for (let row = 0; row * 18 + 40 < h; row++) {
    for (let col = 0; col < 5; col++) {
      const on = hash(row * 5 + col) < 0.55;
      g.fillStyle = on ? mix(lit(s, '#d6e6ff'), '#ffe3a6', s.dim * 1.4) : lit(s, '#4a63a4');
      g.fillRect(x0 + 12 + col * 22, top + 40 + row * 18, 14, 9);
    }
  }
  g.fillStyle = lit(s, '#1e2a5c');
  g.fillRect(x0 - 6, top - 8, FTX.w + 12, 10);
  // Its name, in plain letters on a band at the top.
  g.fillStyle = lit(s, '#16204a');
  g.fillRect(x0 + 10, top + 6, FTX.w - 20, 28);
  setFont(g, 24, 800, 4);
  g.fillStyle = lit(s, '#e8f0ff');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('FTX', FTX.x, top + 21);
  if (o.crack > 0.01) {
    g.strokeStyle = '#140f2a';
    g.lineWidth = 3;
    g.lineJoin = 'round';
    for (const [sx, sy, seed] of [[x0 + 30, top + 40, 1], [x0 + 96, top + 70, 2], [x0 + 60, top + 104, 3]] as const) {
      g.beginPath();
      g.moveTo(sx, sy);
      const n = Math.ceil(5 * clamp(o.crack));
      let cx = sx;
      let cy = sy;
      for (let k = 0; k < n; k++) {
        cx += (hash(seed * 9 + k) - 0.5) * 30;
        cy += 10 + hash(seed * 7 + k) * 12;
        g.lineTo(cx, cy);
      }
      g.stroke();
    }
  }
  g.restore();
  void t;
}

/** A sack of SOL, sitting at (x, y). */
export function drawSack(g: G, x: number, y: number, s: number, sky: Coast): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = lit(sky, '#c9a46a');
  g.beginPath();
  g.moveTo(-20, 0);
  g.quadraticCurveTo(-26, -26, -10, -34);
  g.lineTo(-6, -40);
  g.lineTo(6, -40);
  g.lineTo(10, -34);
  g.quadraticCurveTo(26, -26, 20, 0);
  g.closePath();
  g.fill();
  g.fillStyle = lit(sky, '#a8844e');
  g.fillRect(-9, -38, 18, 4);
  setFont(g, 13, 800, 0.5);
  g.fillStyle = lit(sky, '#5a3c14');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SOL', 0, -15);
  g.restore();
}

// --- People of the road -----------------------------------------------------------------------------------------------

/** A gate guard: navy uniform and peaked cap, a phone held to the ear, feet at (x, y). */
export function drawGuard(g: G, x: number, y: number, s: number, t: number, seed: number, phone: number, sky: Coast): void {
  g.save();
  g.translate(x, y - Math.abs(Math.sin(t * 3 + seed)) * 1.5 * s);
  g.scale(s, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(0, 1, 14, 3, 0, 0, TAU);
  g.fill();
  g.fillStyle = lit(sky, '#2d3a78');
  g.beginPath();
  g.roundRect(-13, -30, 26, 30, [10, 10, 6, 6]);
  g.fill();
  g.fillStyle = '#ffd3a8';
  g.beginPath();
  g.arc(0, -38, 12, 0, TAU);
  g.fill();
  for (const ex of [-4.5, 4.5]) {
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(ex, -38, 3.4, 0, TAU);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex + 1.2, -38, 1.8, 0, TAU);
    g.fill();
  }
  g.fillStyle = lit(sky, '#1d2656');
  g.beginPath();
  g.arc(0, -44, 12.5, Math.PI, 0);
  g.fill();
  g.fillRect(-15, -45, 30, 4);
  g.fillStyle = '#ffc145';
  g.fillRect(-3, -52, 6, 5);
  // The arm up, holding a phone to the ear; its screen lit.
  const k = easeOut(clamp(phone));
  g.save();
  g.translate(11, -26);
  g.rotate(lerp(0.3, -2.4, k));
  g.fillStyle = lit(sky, '#2d3a78');
  g.fillRect(-3.5, 0, 7, 16);
  g.restore();
  if (k > 0.05) {
    const px = lerp(14, 13, k);
    const py = lerp(-12, -40, k);
    g.fillStyle = '#15172a';
    g.beginPath();
    g.roundRect(px - 4, py - 8, 8, 15, 2);
    g.fill();
    g.fillStyle = '#9ad8ff';
    g.fillRect(px - 2.5, py - 6, 5, 9);
  }
  g.restore();
}

/** A speech bubble with `text`, its tail down to (x, y), `a` 0..1 popping it up. */
export function drawBubble(g: G, x: number, y: number, text: string, a: number): void {
  if (a <= 0.01) return;
  const k = easeBack(clamp(a * 1.5));
  setFont(g, 26, 800, 0);
  const w = Math.max(44, g.measureText(text).width + 24);
  g.save();
  g.globalAlpha *= clamp(a * 2);
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = '#fff6e6';
  g.beginPath();
  g.roundRect(-w / 2, -58, w, 40, 14);
  g.moveTo(-6, -19);
  g.lineTo(0, -6);
  g.lineTo(8, -19);
  g.fill();
  g.restore();
  drawLabel(g, text, x, y - 29 * k, 26 * k, clamp(a * 2), '#1b1d36', 'center', 800);
}

/** A keeper of the road: an engineer with a lamp on top of the hard hat, lit `on` 0..1. The lamp's glow stays small and
 *  above the brim: a big one washed the faces out into orange discs. */
export function drawKeeper(g: G, x: number, y: number, s: number, t: number, seed: number, on: number, lift = -0.6, face: 1 | -1 = 1, look?: KeeperLook): void {
  // The wrench held up beside the head, away from the face (a negative lift tips it outward), facing right or left.
  g.save();
  g.translate(x, 0);
  g.scale(face, 1);
  if (look) drawKeeperFigure(g, 0, y, s, t, lift + 0.06 * Math.sin(t * 1.3 + seed), seed, look);
  else drawEngineer(g, 0, y, s, t, lift + 0.06 * Math.sin(t * 1.3 + seed), seed);
  g.restore();
  drawKeeperLamp(g, x, y, s, t, seed, on);
}

/** What sets one keeper apart from another: skin, build and hair, so a crew reads as people rather than copies. */
export interface KeeperLook {
  skin: string;
  /** Body width, 1 = the series' engineer. */
  wide: number;
  hair: 'none' | 'beard' | 'bun' | 'curls';
  hairColor: string;
  glasses?: boolean;
}

/** A keeper drawn from a look: the series' engineer (blue overalls, gold hard hat, wrench) with their own face. */
function drawKeeperFigure(g: G, x: number, y: number, s: number, t: number, lift: number, seed: number, look: KeeperLook): void {
  const bw = 13 * look.wide;
  g.save();
  g.translate(x, y - Math.abs(Math.sin(t * 7 + seed)) * 2 * s);
  g.scale(s, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(0, 1, bw + 1, 3, 0, 0, TAU);
  g.fill();
  if (look.hair === 'bun') {
    g.fillStyle = look.hairColor;
    g.beginPath();
    g.arc(-9, -46, 6, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#3d5bd8';
  g.beginPath();
  g.roundRect(-bw, -30, bw * 2, 30, [10, 10, 6, 6]);
  g.fill();
  g.fillStyle = '#ffc145';
  g.fillRect(-bw + 4, -24, 3, 22);
  g.fillRect(bw - 7, -24, 3, 22);
  g.fillStyle = look.skin;
  g.beginPath();
  g.arc(0, -38, 12, 0, TAU);
  g.fill();
  if (look.hair === 'curls') {
    g.fillStyle = look.hairColor;
    for (const [dx, dy] of [[-11, -38], [11, -38], [-9, -31], [9, -31]]) {
      g.beginPath();
      g.arc(dx, dy, 4, 0, TAU);
      g.fill();
    }
  }
  if (look.hair === 'beard') {
    g.fillStyle = look.hairColor;
    g.beginPath();
    g.arc(0, -34, 11, 0.15 * Math.PI, 0.85 * Math.PI);
    g.lineTo(-9, -35);
    g.quadraticCurveTo(0, -31, 9, -35);
    g.closePath();
    g.fill();
  }
  for (const ex of [-4.5, 4.5]) {
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(ex, -39, 3.4, 0, TAU);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex + 1, -38.6, 1.8, 0, TAU);
    g.fill();
  }
  if (look.glasses) {
    g.strokeStyle = '#1c1d33';
    g.lineWidth = 1.4;
    for (const ex of [-4.5, 4.5]) {
      g.beginPath();
      g.arc(ex, -39, 4.6, 0, TAU);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(-0.6, -39.5);
    g.lineTo(0.6, -39.5);
    g.stroke();
  }
  g.fillStyle = '#ffc145';
  g.beginPath();
  g.arc(0, -44, 13, Math.PI, 0);
  g.fill();
  g.fillRect(-16, -45, 32, 4);
  // The wrench.
  g.save();
  g.translate(bw - 1, -20);
  g.rotate(-0.4 - lift * 1.6);
  g.fillStyle = '#c9cede';
  g.fillRect(-2, -22, 4, 22);
  g.beginPath();
  g.arc(0, -24, 6, 0, TAU);
  g.fill();
  g.fillStyle = '#3d5bd8';
  g.fillRect(-2, -32, 4, 7);
  g.restore();
  g.restore();
}

/** The lamp on a keeper's hard hat, lit `on`, bobbing with them. */
export function drawKeeperLamp(g: G, x: number, y: number, s: number, t: number, seed: number, on: number): void {
  const hy = y - 53 * s - Math.abs(Math.sin(t * 7 + seed)) * 2 * s;
  if (on > 0.02) drawLightGlow(g, x, hy, 9 * s, 0.6 * on);
  g.fillStyle = on > 0.05 ? '#fff6dc' : '#8a8fb0';
  g.beginPath();
  g.arc(x, hy, 3.2 * s, 0, TAU);
  g.fill();
}

// --- The kitchen, 4 a.m. ------------------------------------------------------------------------------------------------

export interface KitchenLook {
  /** The lamp over the table, 0..1. */
  lamp: number;
  hours: number;
  seconds: number;
  /** The coffees and the beer, each bumping up when named, 0..1. */
  coffee: number;
  beer: number;
}

/** The kitchen at 4 a.m. in Solana Beach: the moonlit sea in the window, the wall clock, the table under its lamp.
 *  Whoever sits at the table is drawn by the caller between `drawKitchenBack` and `drawKitchenTable`. */
export function drawKitchenBack(g: G, o: KitchenLook): void {
  const wall = g.createLinearGradient(0, 0, 0, H);
  wall.addColorStop(0, '#0a0f31');
  wall.addColorStop(1, '#161c4c');
  g.fillStyle = wall;
  g.fillRect(-W, -H, W * 3, H * 3);
  const wx = 104;
  const wy = 96;
  const ww = 330;
  const wh = 292;
  g.save();
  g.beginPath();
  g.roundRect(wx, wy, ww, wh, 12);
  g.clip();
  const sk = g.createLinearGradient(0, wy, 0, wy + wh * 0.68);
  sk.addColorStop(0, '#050a26');
  sk.addColorStop(1, '#1e2e6e');
  g.fillStyle = sk;
  g.fillRect(wx, wy, ww, wh);
  for (let i = 0; i < 46; i++) {
    g.fillStyle = withAlpha('#eef0ff', 0.25 + 0.55 * hash(i * 7 + 1));
    g.fillRect(wx + hash(i * 7 + 2) * ww, wy + hash(i * 7 + 3) * wh * 0.6, 1.6, 1.6);
  }
  const seaY = wy + wh * 0.68;
  drawGlow(g, '#fff2cf', wx + 232, wy + 72, 80, 0.32);
  g.fillStyle = '#fff2cf';
  g.beginPath();
  g.arc(wx + 232, wy + 72, 22, 0, TAU);
  g.fill();
  const sea = g.createLinearGradient(0, seaY, 0, wy + wh);
  sea.addColorStop(0, '#182a62');
  sea.addColorStop(1, '#0a1440');
  g.fillStyle = sea;
  g.fillRect(wx, seaY, ww, wh);
  g.restore();
  g.strokeStyle = '#2c3470';
  g.lineWidth = 12;
  g.beginPath();
  g.roundRect(wx, wy, ww, wh, 12);
  g.stroke();
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(wx + ww / 2, wy);
  g.lineTo(wx + ww / 2, wy + wh);
  g.moveTo(wx, wy + wh * 0.45);
  g.lineTo(wx + ww, wy + wh * 0.45);
  g.stroke();
  g.fillStyle = '#333c7c';
  g.fillRect(wx - 18, wy + wh + 4, ww + 36, 13);
  // The wall clock, warmed by the lamp once it's on.
  g.save();
  const cl = 0.35 + 0.4 * o.lamp;
  g.globalAlpha = 1;
  kitchenClock(g, 1062, 176, 62, o.hours, o.seconds, cl);
  g.restore();
}

/** The kitchen's wall clock: navy-rimmed, its face from night blue to cream with `lit`. */
function kitchenClock(g: G, x: number, y: number, r: number, hours: number, seconds: number, litK: number): void {
  g.fillStyle = '#262c5e';
  g.beginPath();
  g.arc(x, y, r * 1.14, 0, TAU);
  g.fill();
  g.fillStyle = mix('#39407c', '#f6ead6', litK);
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  const ink = mix('#1a1f4a', '#2a2238', litK);
  g.fillStyle = ink;
  for (let k = 0; k < 12; k++) {
    const a = (k / 12) * TAU;
    const big = k % 3 === 0;
    g.save();
    g.translate(x + Math.sin(a) * r * 0.8, y - Math.cos(a) * r * 0.8);
    g.rotate(a);
    g.fillRect(-r * (big ? 0.035 : 0.02), -r * (big ? 0.09 : 0.05), r * (big ? 0.07 : 0.04), r * (big ? 0.18 : 0.1));
    g.restore();
  }
  const hand = (a: number, len: number, wid: number) => {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.roundRect(-wid / 2, -len, wid, len + wid, wid / 2);
    g.fill();
    g.restore();
  };
  hand(((hours % 12) / 12) * TAU, r * 0.5, r * 0.11);
  hand((hours % 1) * TAU, r * 0.74, r * 0.07);
  g.fillStyle = '#d2453c';
  hand((seconds / 60) * TAU, r * 0.8, r * 0.03);
  g.beginPath();
  g.arc(x, y, r * 0.07, 0, TAU);
  g.fill();
}

/** The table, what's on it, and the lamp's light, drawn over whoever sits behind the table. */
export function drawKitchenTable(g: G, o: KitchenLook, t: number): void {
  g.fillStyle = '#8a5434';
  g.beginPath();
  g.moveTo(286, 496);
  g.lineTo(1094, 496);
  g.lineTo(1140, 548);
  g.lineTo(240, 548);
  g.closePath();
  g.fill();
  g.fillStyle = '#5e3523';
  g.fillRect(240, 548, 900, 34);
  g.fillStyle = '#b97b52';
  g.fillRect(240, 546, 900, 3);
  g.fillStyle = 'rgba(4, 5, 22, 0.86)';
  g.fillRect(240, 582, 900, 140);
  g.fillStyle = '#4a2a1d';
  g.fillRect(278, 582, 26, 140);
  g.fillRect(1076, 582, 26, 140);
  // The notebook: a road, a gate and a clock, in blue pen.
  g.fillStyle = '#f3e6c8';
  g.beginPath();
  g.moveTo(486, 512);
  g.lineTo(676, 512);
  g.lineTo(700, 538);
  g.lineTo(466, 538);
  g.closePath();
  g.fill();
  g.strokeStyle = '#3d5bb5';
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(482, 530);
  g.lineTo(640, 520);
  g.moveTo(486, 535);
  g.lineTo(652, 525);
  g.stroke();
  g.beginPath();
  g.ellipse(668, 522, 9, 6, 0, 0, TAU);
  g.stroke();
  g.beginPath();
  g.moveTo(668, 522);
  g.lineTo(668, 518);
  g.moveTo(668, 522);
  g.lineTo(672, 523);
  g.stroke();
  const bump = (k: number) => 1 + 0.16 * Math.sin(Math.PI * clamp(k)) * (1 - clamp(k) * 0.4);
  const mug = (x: number, y: number) => {
    const s = bump(o.coffee);
    g.save();
    g.translate(x, y);
    g.scale(s, s);
    g.fillStyle = '#efe9df';
    g.beginPath();
    g.roundRect(-17, -38, 34, 38, 5);
    g.fill();
    g.strokeStyle = '#efe9df';
    g.lineWidth = 5;
    g.beginPath();
    g.arc(19, -21, 8, -Math.PI / 2, Math.PI / 2);
    g.stroke();
    g.fillStyle = '#3a2216';
    g.beginPath();
    g.ellipse(0, -38, 15, 4, 0, 0, TAU);
    g.fill();
    g.fillStyle = 'rgba(40, 20, 50, 0.18)';
    g.fillRect(6, -36, 11, 36);
    g.restore();
  };
  mug(640, 520);
  mug(706, 528);
  g.save();
  const bs = bump(o.beer);
  g.translate(960, 528);
  g.scale(bs, bs);
  g.translate(-960, -528);
  g.fillStyle = '#6e3b1c';
  g.beginPath();
  g.roundRect(946, 458, 28, 70, 7);
  g.fill();
  g.beginPath();
  g.roundRect(954, 424, 12, 40, 4);
  g.fill();
  g.fillStyle = '#d9b06a';
  g.fillRect(952, 420, 16, 7);
  g.fillStyle = '#f3e6c8';
  g.fillRect(946, 482, 28, 22);
  g.fillStyle = 'rgba(255, 230, 190, 0.45)';
  g.fillRect(951, 462, 4, 60);
  g.restore();
  // The lamp's cone and pool, with the light recipe, once it is on.
  if (o.lamp > 0.01) {
    drawLightShapes(g, (m, color, strength) => {
      m.save();
      m.filter = 'blur(16px)';
      m.fillStyle = color;
      m.globalAlpha = strength(0.42 * o.lamp);
      m.beginPath();
      m.moveTo(668, 236);
      m.lineTo(812, 236);
      m.lineTo(1120, 560);
      m.lineTo(360, 560);
      m.closePath();
      m.fill();
      m.restore();
    });
    drawLightGlow(g, 740, 520, 340, 0.4 * o.lamp);
  }
  g.fillStyle = '#20265a';
  g.fillRect(739, 0, 3, 200);
  g.fillStyle = '#39428a';
  g.beginPath();
  g.moveTo(682, 238);
  g.bezierCurveTo(690, 178, 790, 178, 798, 238);
  g.closePath();
  g.fill();
  g.fillStyle = '#4b56a6';
  g.fillRect(733, 186, 14, 8);
  if (o.lamp > 0.01) drawGlow(g, '#fff2cf', 740, 240, 70, 0.75 * o.lamp);
  g.fillStyle = mix('#5a628f', '#fff1cf', o.lamp);
  g.beginPath();
  g.ellipse(740, 238, 58, 8, 0, 0, TAU);
  g.fill();
  // Steam over the coffees.
  g.strokeStyle = 'rgba(255, 246, 230, 0.35)';
  g.lineWidth = 2.4;
  for (const [i, [x, y]] of [[640, 474], [706, 482]].entries()) {
    const d = Math.sin(t * 1.6 + i * 2) * 4;
    g.beginPath();
    g.moveTo(x - 4, y);
    g.bezierCurveTo(x + 10 + d, y - 12, x - 12 - d, y - 22, x + 2 + d, y - 38);
    g.stroke();
  }
}

// --- Solana Beach --------------------------------------------------------------------------------------------------------

/** The town sign at Solana Beach: SOLANA over BEACH, green with a white border; `drop` 0..1 sends BEACH to the sand. */
export function drawTownSign(g: G, x: number, ground: number, drop: number, t: number): void {
  const top = ground - 250;
  g.fillStyle = '#8f8a86';
  for (const px of [x - 110, x + 104]) g.fillRect(px, top, 7, ground - top);
  panel(g, x, top + 10, 'SOLANA', 1);
  // BEACH unhooks at its left end first, swings, then falls flat on the sand.
  const k = clamp(drop);
  if (k <= 0.001) {
    panel(g, x, top + 84, 'BEACH', 1);
    return;
  }
  const hang = Math.min(1, k / 0.3);
  const fall = Math.max(0, (k - 0.3) / 0.7);
  g.save();
  const px = x + 110;
  const py = top + 84;
  g.translate(px, py + (ground - 30 - py) * fall * fall);
  g.rotate(hang * 0.5 + fall * 1.07);
  g.translate(-px, -py);
  panel(g, x, top + 84, 'BEACH', 1);
  g.restore();
  void t;
}

function panel(g: G, x: number, y: number, word: string, a: number): void {
  g.fillStyle = '#1f7a57';
  g.beginPath();
  g.roundRect(x - 118, y, 236, 66, 9);
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, 0.9)';
  g.lineWidth = 2.5;
  g.beginPath();
  g.roundRect(x - 113, y + 5, 226, 56, 6);
  g.stroke();
  drawLabel(g, word, x, y + 47, 38, a, '#ffffff', 'center', 800);
}

/** A surfboard planted upright in the sand at (x, ground). */
export function drawSurfboard(g: G, x: number, ground: number): void {
  g.save();
  g.translate(x, ground);
  g.rotate(0.12);
  g.fillStyle = '#ff9a6b';
  g.beginPath();
  g.ellipse(0, -96, 24, 104, 0, 0, TAU);
  g.fill();
  g.fillStyle = '#fff3e0';
  g.fillRect(-3, -196, 6, 196);
  g.fillStyle = '#5fd3c0';
  g.beginPath();
  g.ellipse(0, -96, 24, 104, 0, -0.3, 0.3);
  g.fill();
  g.restore();
}

/** The waves at the beach: lines of foam running up the sand and back. */
export function drawSurf(g: G, s: Coast, t: number, y: number): void {
  for (let k = 0; k < 3; k++) {
    const u = ((t * 0.32 + k / 3) % 1);
    const wy = y + u * 46;
    g.fillStyle = withAlpha('#ffffff', 0.55 * (1 - u));
    g.beginPath();
    g.moveTo(-W, wy);
    for (let x = -40; x <= W + 40; x += 40) g.quadraticCurveTo(x + 20, wy - 5 + Math.sin(x * 0.02 + k) * 3, x + 40, wy);
    g.lineTo(W + 40, wy + 4);
    g.lineTo(-W, wy + 4);
    g.closePath();
    g.fill();
  }
  void s;
}

// --- The notebook ---------------------------------------------------------------------------------------------------------

/** The notebook page filling the frame: cream paper with faint rules, and the idea sketched on it in blue pen (the road
 *  where the world's road will be, its gate and a waiting car), `ink` 0..1. */
export function drawSketch(g: G, paper: number, ink: number): void {
  if (paper > 0.01) {
    g.save();
    g.globalAlpha *= paper;
    g.fillStyle = '#f3e6c8';
    g.fillRect(-W, -H, W * 3, H * 3);
    g.fillStyle = 'rgba(61, 91, 181, 0.12)';
    for (let y = 40; y < H; y += 34) g.fillRect(0, y, W, 2);
    g.restore();
  }
  if (ink <= 0.01) return;
  g.save();
  g.globalAlpha *= ink;
  g.strokeStyle = '#3d5bb5';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const wob = (x: number, k: number) => Math.sin(x * 0.013 + k) * 2.5;
  for (const [y, k] of [[ROAD.rail, 1], [ROAD.lip, 2], [ROAD.base, 3]] as const) {
    g.beginPath();
    for (let x = -20; x <= W + 20; x += 20) (x === -20 ? g.moveTo : g.lineTo).call(g, x, y + wob(x, k));
    g.stroke();
  }
  g.setLineDash([22, 18]);
  g.beginPath();
  g.moveTo(-20, (ROAD.far + ROAD.near) / 2);
  g.lineTo(W + 20, (ROAD.far + ROAD.near) / 2);
  g.stroke();
  g.setLineDash([]);
  // The gate and a car waiting at it.
  g.strokeRect(BOOTH.x + 8, ROAD.rail - BOOTH.h, BOOTH.w, BOOTH.h);
  g.beginPath();
  g.moveTo(BOOTH.x + 4, ROAD.rail - 24);
  g.lineTo(BOOTH.x - 80, ROAD.rail - 24);
  g.stroke();
  g.beginPath();
  g.roundRect(BOOTH.x - 170, ROAD.far - 30, 72, 24, 9);
  g.moveTo(BOOTH.x - 150, ROAD.far - 30);
  g.quadraticCurveTo(BOOTH.x - 134, ROAD.far - 52, BOOTH.x - 112, ROAD.far - 30);
  g.stroke();
  for (const wx of [BOOTH.x - 154, BOOTH.x - 114]) {
    g.beginPath();
    g.arc(wx, ROAD.far - 6, 7, 0, TAU);
    g.stroke();
  }
  g.restore();
}
