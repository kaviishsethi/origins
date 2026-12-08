// Ep 3, Rush Hour: its world. Solana is a highway across open country, seen over one day: an empty road at dawn after
// the crash, a busy one at midday, rush hour at sunset, and at dusk a glass city (Wall Street) waiting at its on-ramp.
// Cars are round, with a driver's big eyes at the window; bots are identical grey boxes with nobody inside. The light
// and palette come from the time of day.

import { clamp, hash, lerp, setFont } from '../../engine/kit.ts';
import { drawGlow, drawLabel, withAlpha } from '../../history/toon.ts';

type G = CanvasRenderingContext2D;
const W = 1280;
const H = 720;

// --- The time of day ---------------------------------------------------------------------------------------------------

/** One time of day's colours, and where its sun is. */
export interface Sky {
  top: string;
  mid: string;
  low: string;
  sun: string;
  sunX: number;
  sunY: number;
  sunR: number;
  stars: number;
  cloud: string;
  far: string;
  hill: string;
  near: string;
  ground: string;
  deck: string;
  deckLo: string;
  asphalt: string;
  line: string;
  /** The light catching the tops of things. */
  rim: string;
  glass: string;
  glassLo: string;
  /** How much is lit: windows, headlights. */
  lit: number;
}

const NIGHT: Sky = {
  top: '#050918', mid: '#10183f', low: '#272c60', sun: '#ffd9a0', sunX: 1000, sunY: 560, sunR: 0, stars: 1, cloud: '#1b2150',
  far: '#1c2250', hill: '#151a42', near: '#10143a', ground: '#0c1030', deck: '#4b5088', deckLo: '#363a6b', asphalt: '#191c3c',
  line: '#8f92c6', rim: '#8f9bff', glass: '#26386a', glassLo: '#141c40', lit: 1,
};
const DAWN: Sky = {
  top: '#1c2f57', mid: '#4f7f9c', low: '#f4c09a', sun: '#fff0d4', sunX: 640, sunY: 438, sunR: 44, stars: 0.3, cloud: '#f6cfb4',
  far: '#7c97a7', hill: '#58798c', near: '#3d5d71', ground: '#2e4c60', deck: '#ead6c3', deckLo: '#b49f8f', asphalt: '#38435a',
  line: '#f3e2bd', rim: '#ffd9b0', glass: '#6d8fb8', glassLo: '#38557d', lit: 0.35,
};
const MORNING: Sky = {
  top: '#2b62a3', mid: '#76b0d4', low: '#f5dcc2', sun: '#fff7e3', sunX: 360, sunY: 250, sunR: 38, stars: 0, cloud: '#fbf3ea',
  far: '#8fb8bb', hill: '#649d9d', near: '#457f84', ground: '#3a6e74', deck: '#f1e6d6', deckLo: '#c3b4a2', asphalt: '#3b4659',
  line: '#f6ead0', rim: '#fff2dc', glass: '#86b2dc', glassLo: '#46709f', lit: 0,
};
const NOON: Sky = {
  top: '#2a74c2', mid: '#6cb6e2', low: '#d3edf2', sun: '#fffbeb', sunX: 640, sunY: 110, sunR: 34, stars: 0, cloud: '#ffffff',
  far: '#9cc8bb', hill: '#67a896', near: '#418c7b', ground: '#367a69', deck: '#f4f0e7', deckLo: '#cbc4b7', asphalt: '#3d495b',
  line: '#f8f0dc', rim: '#ffffff', glass: '#92c3ea', glassLo: '#4d80b3', lit: 0,
};
const SUNSET: Sky = {
  top: '#2a1c50', mid: '#b5457b', low: '#ff9d55', sun: '#ffd37c', sunX: 560, sunY: 404, sunR: 62, stars: 0.1, cloud: '#ffb48a',
  far: '#9b5b86', hill: '#723f74', near: '#4e2b5b', ground: '#3d2250', deck: '#f4b78e', deckLo: '#c88367', asphalt: '#382b4b',
  line: '#ffd8a8', rim: '#ffc38a', glass: '#c87a9a', glassLo: '#6b3a6e', lit: 0.5,
};
const DUSK: Sky = {
  top: '#0b1231', mid: '#252c66', low: '#6c4f90', sun: '#ffd9a0', sunX: 1000, sunY: 520, sunR: 0, stars: 0.8, cloud: '#4b4a86',
  far: '#3a3c74', hill: '#2a2c5c', near: '#1e2148', ground: '#171a3c', deck: '#7f84b8', deckLo: '#585c90', asphalt: '#23264a',
  line: '#c9c6e8', rim: '#a9b4ff', glass: '#3c5791', glassLo: '#1f2c5a', lit: 1,
};
/** Night, dawn, morning, noon, sunset, dusk: `skyAt` takes a point between them. */
export const DAY: readonly Sky[] = [NIGHT, DAWN, MORNING, NOON, SUNSET, DUSK];

/** Two '#rrggbb' colours mixed, as '#rrggbb'. */
export function mix(a: string, b: string, p: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const m = (s: number) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, p));
  return `#${((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0')}`;
}

/** The sky at d, from 0 (night) through 1 (dawn) and 3 (noon) to 5 (dusk). */
export function skyAt(d: number): Sky {
  const i = clamp(Math.floor(d), 0, DAY.length - 2);
  const p = clamp(d - i);
  const a = DAY[i];
  const b = DAY[i + 1];
  const out: Record<string, string | number> = {};
  for (const k of Object.keys(a) as (keyof Sky)[]) {
    const va = a[k];
    const vb = b[k];
    out[k] = typeof va === 'number' ? lerp(va, vb as number, p) : mix(va, vb as string, p);
  }
  return out as unknown as Sky;
}

// --- Layout --------------------------------------------------------------------------------------------------------------

/** The horizon. */
export const HORIZON = 432;
/** The road: its far rail, the two lanes (where wheels touch), the near lip, and the foot of its side. */
export const ROAD = { rail: 498, far: 523, near: 546, lip: 553, base: 580 } as const;
/** Where people in front of the road stand. */
export const GROUND = 700;

// --- Sky, hills, road ----------------------------------------------------------------------------------------------------

const STARS = Array.from({ length: 110 }, (_, i) => ({ x: hash(i * 3 + 1) * W, y: hash(i * 3 + 2) * (HORIZON - 80), r: 0.6 + hash(i * 3 + 3) * 1.2 }));
/** Flat-bottomed clouds: x, y, width. */
const CLOUDS: [number, number, number][] = [[120, 120, 150], [520, 70, 110], [820, 160, 190], [1180, 96, 130], [1500, 140, 160]];

export function drawSky(g: G, s: Sky, t: number, camX = 0, clouds = true): void {
  const lg = g.createLinearGradient(0, 0, 0, HORIZON + 40);
  lg.addColorStop(0, s.top);
  lg.addColorStop(0.58, s.mid);
  lg.addColorStop(1, s.low);
  g.fillStyle = lg;
  g.fillRect(0, 0, W, H);
  if (s.stars > 0.01) {
    g.fillStyle = '#eef0ff';
    for (const [i, st] of STARS.entries()) {
      g.globalAlpha = s.stars * (0.45 + 0.4 * Math.sin(t * 1.3 + i)) * (1 - st.y / HORIZON);
      g.beginPath();
      g.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  if (s.sunR > 0.5) {
    drawGlow(g, s.sun, s.sunX, s.sunY, s.sunR * 6, 0.5);
    g.fillStyle = s.sun;
    g.beginPath();
    g.arc(s.sunX, s.sunY, s.sunR, 0, Math.PI * 2);
    g.fill();
  }
  // Clouds drift slowly and sit far back, so they barely move with the camera.
  if (!clouds) return;
  const span = W + 420;
  for (const [x0, y, w] of CLOUDS) {
    const x = ((((x0 - camX * 0.06 - t * 5) % span) + span) % span) - 210;
    cloud(g, x, y, w, s.cloud, s.top);
  }
}

function cloud(g: G, x: number, y: number, w: number, color: string, shadeTo: string): void {
  g.save();
  // Flat underneath.
  g.beginPath();
  g.rect(x - w, y - w, w * 2, w + 8);
  g.clip();
  g.beginPath();
  g.roundRect(x - w / 2, y - 14, w, 22, 11);
  for (const [dx, dy, r] of [[-0.18, -14, 0.17], [0.1, -16, 0.22], [0.32, -10, 0.12]]) {
    g.moveTo(x + (dx + r) * w, y + dy);
    g.arc(x + dx * w, y + dy, r * w, 0, Math.PI * 2);
  }
  g.fillStyle = color;
  g.fill();
  // Its underside, in the shade of the sky above.
  g.clip();
  g.fillStyle = mix(color, shadeTo, 0.22);
  g.fillRect(x - w, y - 2, w * 2, 10);
  g.restore();
}

/** A ridge of hills at `base`, moving at `par` of the camera's speed. */
function ridge(g: G, base: number, amp: number, seed: number, par: number, camX: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, ridgeY(x + camX * par, base, amp, seed));
  g.lineTo(W, H);
  g.closePath();
  g.fill();
}

const ridgeY = (wx: number, base: number, amp: number, seed: number) =>
  base - amp * (0.55 * Math.sin(wx * 0.0041 + seed) + 0.3 * Math.sin(wx * 0.0107 + seed * 2.3) + 0.15 * Math.sin(wx * 0.026 + seed * 4.1));

/** Hills in three layers, haze between them, and round trees on the middle one. */
export function drawHills(g: G, s: Sky, camX: number): void {
  ridge(g, HORIZON - 14, 26, 1.3, 0.12, camX, s.far);
  haze(g, s, HORIZON - 40, HORIZON + 20, 0.35);
  ridge(g, HORIZON + 26, 22, 4.1, 0.3, camX, s.hill);
  const tree = mix(s.hill, '#0b0f24', 0.18);
  for (let i = Math.floor((camX * 0.3 - 60) / 70); i * 70 < camX * 0.3 + W + 60; i++) {
    if (hash(i * 7 + 2) < 0.35) continue;
    const wx = i * 70 + hash(i * 7 + 3) * 40;
    const x = wx - camX * 0.3;
    const y = ridgeY(wx, HORIZON + 26, 22, 4.1) + 4;
    const r = 7 + hash(i * 7 + 4) * 6;
    g.fillStyle = tree;
    g.fillRect(x - 1.5, y - r - 4, 3, r + 4);
    g.beginPath();
    g.arc(x, y - r - 6, r, 0, Math.PI * 2);
    g.fill();
  }
  haze(g, s, HORIZON, HORIZON + 60, 0.2);
  ridge(g, HORIZON + 62, 16, 7.7, 0.55, camX, s.near);
}

function haze(g: G, s: Sky, y0: number, y1: number, a: number): void {
  const hg = g.createLinearGradient(0, y0, 0, y1);
  hg.addColorStop(0, withAlpha(s.low, 0));
  hg.addColorStop(0.6, withAlpha(s.low, a));
  hg.addColorStop(1, withAlpha(s.low, 0));
  g.fillStyle = hg;
  g.fillRect(0, y0, W, y1 - y0);
}

/** The road, raised on pillars: the far rail, the surface with its lane marks, and its concrete side. */
export function drawRoad(g: G, s: Sky, camX: number): void {
  const step = 300;
  for (let wx = Math.floor(camX / step) * step - step; wx < camX + W + step; wx += step) {
    const x = wx - camX;
    g.fillStyle = s.deckLo;
    g.fillRect(x - 18, ROAD.base - 2, 36, H - ROAD.base + 2);
    g.fillStyle = 'rgba(8, 6, 30, 0.16)';
    g.fillRect(x + 4, ROAD.base - 2, 14, H - ROAD.base + 2);
    g.fillStyle = s.deck;
    g.fillRect(x - 24, ROAD.base - 2, 48, 8);
  }
  // The far rail.
  g.fillStyle = s.deckLo;
  g.fillRect(0, ROAD.rail - 10, W, 4);
  for (let wx = Math.floor(camX / 46) * 46; wx < camX + W + 46; wx += 46) g.fillRect(wx - camX, ROAD.rail - 10, 3, 11);
  // The surface, seen from a little above, with an edge line each side and dashes between the lanes.
  g.fillStyle = s.asphalt;
  g.fillRect(0, ROAD.rail, W, ROAD.lip - ROAD.rail);
  g.fillStyle = withAlpha(s.line, 0.45);
  g.fillRect(0, ROAD.rail + 4, W, 2);
  g.fillRect(0, ROAD.lip - 5, W, 2);
  g.fillStyle = withAlpha(s.line, 0.85);
  const mid = (ROAD.far + ROAD.near) / 2 - 3;
  for (let wx = Math.floor(camX / 64) * 64; wx < camX + W + 64; wx += 64) g.fillRect(wx - camX, mid, 34, 3);
  // The side.
  g.fillStyle = s.deck;
  g.fillRect(0, ROAD.lip, W, ROAD.base - ROAD.lip);
  g.fillStyle = withAlpha(s.rim, 0.55);
  g.fillRect(0, ROAD.lip, W, 2);
  g.fillStyle = s.deckLo;
  g.fillRect(0, ROAD.base - 6, W, 6);
}

/** The ground in front of the road, where people stand. */
export function drawForeground(g: G, s: Sky, camX: number): void {
  g.fillStyle = s.ground;
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W + 10; x += 10) g.lineTo(x, ridgeY(x + camX, GROUND - 26, 8, 2.2));
  g.lineTo(W, H);
  g.closePath();
  g.fill();
  g.fillStyle = withAlpha(s.rim, 0.18);
  for (let x = 0; x <= W; x += 10) g.fillRect(x, ridgeY(x + camX, GROUND - 26, 8, 2.2), 10, 2);
}

// --- Traffic -------------------------------------------------------------------------------------------------------------

export interface CarLook {
  color: string;
  /** The driver at the window; a car with none is empty. */
  driver?: string;
  /** Brake lights, 0 to 1. */
  brake?: number;
  /** Headlights, 0 to 1. */
  lights?: number;
  /** The driver's look along x, -1 to 1. */
  look?: number;
  /** How fast it's going, for the speed lines, 0 to 1. */
  speed?: number;
  /** Glare on the window, 0 to 1: at 1 nobody can see who, if anyone, is inside. */
  glare?: number;
}

/** A round car facing right, its wheels touching (x, y). About 72 px long at s = 1. */
export function drawCar(g: G, x: number, y: number, s: number, o: CarLook, sky: Sky): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadowUnder(g, 36);
  if (o.speed) speedLines(g, o.speed, sky);
  const lo = mix(o.color, '#1a1030', 0.3);
  const shape = () => {
    g.beginPath();
    g.roundRect(-36, -28, 72, 22, [9, 13, 8, 8]);
    g.moveTo(-25, -26);
    g.bezierCurveTo(-24, -46, 13, -49, 21, -26);
    g.closePath();
  };
  g.fillStyle = o.color;
  shape();
  g.fill();
  g.save();
  shape();
  g.clip();
  g.fillStyle = lo;
  g.fillRect(-40, -13, 80, 10);
  g.strokeStyle = withAlpha(sky.rim, 0.6);
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(-22, -38);
  g.bezierCurveTo(-14, -46, 6, -47, 14, -40);
  g.stroke();
  g.restore();
  // The window, and whoever is driving.
  const win = () => {
    g.beginPath();
    g.moveTo(-19, -27);
    g.bezierCurveTo(-18, -40, 8, -43, 15, -27);
    g.closePath();
  };
  g.fillStyle = mix(sky.glass, '#ffffff', 0.55);
  win();
  g.fill();
  if (o.driver) {
    g.save();
    win();
    g.clip();
    g.fillStyle = o.driver;
    g.beginPath();
    g.arc(-3, -27, 10, 0, Math.PI * 2);
    g.fill();
    const lk = o.look ?? 0.6;
    for (const ex of [-7.5, 1.5]) {
      g.fillStyle = '#fffaf2';
      g.beginPath();
      g.arc(ex, -32, 3.6, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#0b0d24';
      g.beginPath();
      g.arc(ex + lk * 1.3, -31.6, 1.9, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();
  }
  if (o.glare) {
    g.save();
    win();
    g.clip();
    g.globalAlpha *= o.glare;
    const gl = g.createLinearGradient(-19, -42, 15, -27);
    gl.addColorStop(0, mix(sky.low, '#ffffff', 0.35));
    gl.addColorStop(1, mix(sky.mid, sky.top, 0.35));
    g.fillStyle = gl;
    g.fillRect(-22, -46, 40, 22);
    g.fillStyle = 'rgba(255, 255, 255, 0.5)';
    g.beginPath();
    g.moveTo(-6, -44);
    g.lineTo(1, -44);
    g.lineTo(-9, -26);
    g.lineTo(-16, -26);
    g.closePath();
    g.fill();
    g.restore();
  }
  g.fillStyle = 'rgba(255, 255, 255, 0.35)';
  g.beginPath();
  g.moveTo(5, -38);
  g.lineTo(9, -38);
  g.lineTo(2, -28);
  g.lineTo(-2, -28);
  g.closePath();
  g.fill();
  wheels(g);
  lights(g, o.lights ?? sky.lit, o.brake ?? 0);
  g.restore();
}

/** A bot: a grey box with an empty window and an aerial. Identical every time. */
export function drawBot(g: G, x: number, y: number, s: number, o: { brake?: number; lights?: number; blink?: number; speed?: number }, sky: Sky): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadowUnder(g, 37);
  if (o.speed) speedLines(g, o.speed, sky);
  g.strokeStyle = '#5c6376';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-22, -42);
  g.lineTo(-25, -54);
  g.stroke();
  const body = () => {
    g.beginPath();
    g.roundRect(-37, -43, 74, 37, 5);
  };
  g.fillStyle = '#8a92a5';
  body();
  g.fill();
  g.save();
  body();
  g.clip();
  g.fillStyle = '#727a8e';
  g.fillRect(-40, -15, 80, 10);
  g.fillStyle = withAlpha(sky.rim, 0.45);
  g.fillRect(-37, -43, 74, 2.5);
  g.restore();
  g.fillStyle = '#7b8396';
  g.fillRect(-31, -27, 38, 3);
  // Nobody at the window.
  g.fillStyle = '#262a38';
  g.beginPath();
  g.roundRect(13, -38, 19, 15, 3);
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, 0.22)';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(22, -36);
  g.lineTo(17, -26);
  g.stroke();
  g.fillStyle = withAlpha('#ff4d5e', 0.35 + 0.65 * (o.blink ?? 1));
  g.beginPath();
  g.arc(-25, -55, 2.8, 0, Math.PI * 2);
  g.fill();
  wheels(g);
  lights(g, o.lights ?? sky.lit, o.brake ?? 0);
  g.restore();
}

/** A trip for nothing: a red cross popping up over a car, `a` from 0 to 1. */
export function drawMiss(g: G, x: number, y: number, s: number, a: number): void {
  if (a <= 0.01) return;
  const k = s * (a < 0.6 ? lerp(0.4, 1.15, a / 0.6) : lerp(1.15, 1, (a - 0.6) / 0.4));
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = '#ff4d5e';
  g.beginPath();
  g.arc(0, 0, 11, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#fff6ee';
  g.lineWidth = 3.4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-4.5, -4.5);
  g.lineTo(4.5, 4.5);
  g.moveTo(4.5, -4.5);
  g.lineTo(-4.5, 4.5);
  g.stroke();
  g.restore();
}

function shadowUnder(g: G, rx: number): void {
  g.fillStyle = 'rgba(6, 4, 24, 0.28)';
  g.beginPath();
  g.ellipse(0, 1, rx, 4, 0, 0, Math.PI * 2);
  g.fill();
}

function speedLines(g: G, v: number, sky: Sky): void {
  g.strokeStyle = withAlpha(sky.rim, 0.55 * clamp(v));
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  for (const [y, l] of [[-34, 26], [-22, 40], [-12, 22]] as const) {
    g.beginPath();
    g.moveTo(-44, y);
    g.lineTo(-44 - l * v, y);
    g.stroke();
  }
}

function wheels(g: G): void {
  for (const wx of [-21, 21]) {
    g.fillStyle = '#1a1c2a';
    g.beginPath();
    g.arc(wx, -7, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c9cede';
    g.beginPath();
    g.arc(wx, -7, 3, 0, Math.PI * 2);
    g.fill();
  }
}

function lights(g: G, head: number, brake: number): void {
  g.fillStyle = '#fff1c4';
  g.beginPath();
  g.arc(34, -20, 3.2, 0, Math.PI * 2);
  g.fill();
  if (head > 0.02) drawGlow(g, '#fff1c4', 40, -20, 18, 0.55 * head);
  g.fillStyle = brake > 0.05 ? '#ff3b4e' : '#b8323f';
  g.fillRect(-38, -24, 4, 8);
  if (brake > 0.02) drawGlow(g, '#ff3b4e', -40, -20, 22, 0.8 * brake);
}

// --- Signs, the toll, the city --------------------------------------------------------------------------------------------

/** A green road sign on a gantry over the road, its middle at x. */
export function drawSign(g: G, x: number, y: number, lines: readonly [string, string?], sky: Sky): void {
  setFont(g, 26, 800, 1.5);
  const w0 = g.measureText(lines[0]).width;
  setFont(g, 17, 700, 0.5);
  const w1 = lines[1] ? g.measureText(lines[1]).width : 0;
  const w = Math.max(w0, w1) + 44;
  const h = lines[1] ? 70 : 48;
  g.fillStyle = sky.deckLo;
  for (const px of [x - w / 2 - 22, x + w / 2 + 16]) g.fillRect(px, y, 6, ROAD.rail - y);
  g.fillRect(x - w / 2 - 22, y + h / 2 - 3, w + 44, 6);
  g.fillStyle = mix('#1f7a57', sky.top, 0.2);
  g.beginPath();
  g.roundRect(x - w / 2, y, w, h, 8);
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, 0.85)';
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x - w / 2 + 4, y + 4, w - 8, h - 8, 5);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  setFont(g, 26, 800, 1.5);
  g.fillText(lines[0], x, y + 34);
  if (lines[1]) {
    setFont(g, 17, 700, 0.5);
    g.fillStyle = '#e6f3ec';
    g.fillText(lines[1], x, y + 58);
  }
}

/** The glass city on the right: towers with lit windows, standing on the ground at `foot`, from x0 rightwards. */
const TOWERS: [number, number, number][] = [[0, 70, 150], [58, 56, 230], [104, 86, 300], [182, 62, 210], [232, 98, 370], [318, 60, 260], [366, 80, 200], [436, 64, 150]];
export function drawCity(g: G, x0: number, foot: number, sky: Sky): void {
  for (const [i, [dx, w, h]] of TOWERS.entries()) {
    const x = x0 + dx;
    const top = foot - h;
    const lg = g.createLinearGradient(0, top, 0, foot);
    lg.addColorStop(0, mix(sky.glass, sky.rim, 0.15));
    lg.addColorStop(1, sky.glassLo);
    g.fillStyle = lg;
    g.fillRect(x, top, w, h);
    // The lit side, and the edge of the roof.
    g.fillStyle = withAlpha(sky.rim, 0.14);
    g.fillRect(x, top, w * 0.32, h);
    g.fillStyle = withAlpha(sky.rim, 0.5);
    g.fillRect(x, top, w, 3);
    // Windows.
    for (let ry = top + 12, r = 0; ry < foot - 10; ry += 13, r++) {
      for (let cx = x + 7, c = 0; cx < x + w - 9; cx += 11, c++) {
        const on = hash(i * 1000 + r * 37 + c * 7) < sky.lit * 0.75;
        g.fillStyle = on ? '#ffd98a' : withAlpha('#0b0f2a', 0.28);
        g.fillRect(cx, ry, 6, 7);
      }
    }
    // A sheen across the glass.
    g.save();
    g.beginPath();
    g.rect(x, top, w, h);
    g.clip();
    g.fillStyle = 'rgba(255, 255, 255, 0.08)';
    g.beginPath();
    g.moveTo(x + w * 0.2, top);
    g.lineTo(x + w * 0.55, top);
    g.lineTo(x + w * 0.05, top + h * 0.6);
    g.lineTo(x - w * 0.3, top + h * 0.6);
    g.closePath();
    g.fill();
    g.restore();
    if (h > 350) {
      g.fillStyle = sky.glassLo;
      g.fillRect(x + w / 2 - 2, top - 46, 4, 46);
      g.fillStyle = '#ff4d5e';
      g.beginPath();
      g.arc(x + w / 2, top - 48, 3, 0, Math.PI * 2);
      g.fill();
    }
  }
}

/** An on-ramp coming down from a city on the right (at x1, height `top`) to join the road's far side at x0. */
export interface Ramp {
  x0: number;
  x1: number;
  top: number;
  /** Where the flat street at the ramp's top ends; without it the road stops at x1. */
  end?: number;
}
/** The ramp's surface at x: where wheels on it touch. */
export const rampY = (r: Ramp, x: number) => lerp(ROAD.rail, r.top, clamp((x - r.x0) / (r.x1 - r.x0)) ** 1.6) + 22;

/** The ramp and the street at its top, with a gate across the ramp at gateX: a booth with `label` and a striped arm,
 *  `open` from 0 (down) to 1 (up). */
export function drawRamp(g: G, r: Ramp, sky: Sky, label: string, gateX: number, open: number): void {
  const y = (x: number) => rampY(r, x) - 22;
  const end = r.end ?? r.x1;
  // The road's side, then its surface.
  g.fillStyle = sky.deckLo;
  g.beginPath();
  g.moveTo(r.x0, ROAD.lip);
  for (let x = r.x0; x <= end; x += 8) g.lineTo(x, y(x) + 30);
  for (let x = end; x >= r.x0; x -= 8) g.lineTo(x, y(x) + 52);
  g.closePath();
  g.fill();
  g.fillStyle = sky.asphalt;
  g.beginPath();
  g.moveTo(r.x0, ROAD.rail);
  for (let x = r.x0; x <= end; x += 8) g.lineTo(x, y(x));
  for (let x = end; x >= r.x0; x -= 8) g.lineTo(x, y(x) + 30);
  g.closePath();
  g.fill();
  // Marked as a road: an edge line each side and dashes down the middle.
  g.save();
  g.strokeStyle = withAlpha(sky.line, 0.75);
  for (const [dy, w, dash] of [[4, 2, []], [26, 2, []], [15, 3, [16, 14]]] as const) {
    g.lineWidth = w;
    g.setLineDash(dash);
    g.beginPath();
    g.moveTo(r.x0 + 6, y(r.x0 + 6) + dy);
    for (let x = r.x0 + 14; x <= end; x += 8) g.lineTo(x, y(x) + dy);
    g.stroke();
  }
  g.restore();
  drawGate(g, gateX, y(gateX), label, open, sky);
}

/** A gate standing on a road surface at (x, y): a booth with `label` and a striped arm across the road to its left, `open` from 0 (down) to 1 (up). */
export function drawGate(g: G, x: number, y: number, label: string, open: number, sky: Sky): void {
  // The booth, wide enough for its label to read on a phone.
  g.fillStyle = sky.deck;
  g.fillRect(x + 8, y - 48, 56, 48);
  g.fillStyle = mix(sky.glass, '#ffffff', 0.4);
  g.fillRect(x + 14, y - 42, 44, 12);
  g.fillStyle = sky.deckLo;
  g.fillRect(x + 4, y - 54, 64, 7);
  setFont(g, 20, 800, 1);
  g.fillStyle = '#1b1d36';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(label, x + 36, y - 8);
  g.save();
  g.translate(x + 6, y - 18);
  // Opening lifts the arm, which reaches left from its pivot.
  g.rotate(open * 1.25);
  g.fillStyle = '#fff3e6';
  g.fillRect(-92, -3.5, 92, 7);
  g.fillStyle = '#e8394d';
  for (let k = 0; k < 92; k += 18) g.fillRect(-k - 9, -3.5, 9, 7);
  g.restore();
}

/** A van facing left, its wheels touching (x, y), with `label` on its side and a driver in the cab. */
export function drawVan(g: G, x: number, y: number, s: number, label: string, sky: Sky, driver = '#ffc145', paint = '#f2efe8'): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  shadowUnder(g, 46);
  const body = () => {
    g.beginPath();
    g.roundRect(-46, -40, 30, 34, [12, 4, 4, 8]);
    g.roundRect(-20, -54, 68, 48, [6, 6, 6, 4]);
  };
  g.fillStyle = paint;
  body();
  g.fill();
  g.save();
  body();
  g.clip();
  g.fillStyle = mix(paint, '#3a2a40', 0.16);
  g.fillRect(-50, -14, 100, 10);
  g.fillStyle = withAlpha(sky.rim, 0.6);
  g.fillRect(-20, -54, 68, 2.5);
  g.restore();
  // The cab's window, with the driver looking ahead (left).
  g.fillStyle = mix(sky.glass, '#ffffff', 0.55);
  g.beginPath();
  g.roundRect(-42, -36, 20, 14, [8, 2, 2, 2]);
  g.fill();
  g.save();
  g.beginPath();
  g.roundRect(-42, -36, 20, 14, [8, 2, 2, 2]);
  g.clip();
  g.fillStyle = driver;
  g.beginPath();
  g.arc(-31, -24, 8, 0, Math.PI * 2);
  g.fill();
  for (const ex of [-36, -29]) {
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(ex, -29, 3, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex - 1, -28.8, 1.6, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  setFont(g, 14, 800, 0.5);
  g.fillStyle = '#1b2350';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(label, 14, -26);
  for (const wx of [-30, 30]) {
    g.fillStyle = '#1a1c2a';
    g.beginPath();
    g.arc(wx, -7, 8, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#c9cede';
    g.beginPath();
    g.arc(wx, -7, 3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#fff1c4';
  g.beginPath();
  g.arc(-45, -18, 3, 0, Math.PI * 2);
  g.fill();
  if (sky.lit > 0.02) drawGlow(g, '#fff1c4', -52, -18, 18, 0.55 * sky.lit);
  g.restore();
}

/** A gift on a parachute: the box's bottom at (x, y); `chute` 0 (packed) to 1 (open). */
export function drawParcel(g: G, x: number, y: number, s: number, chute: number, paper: string, sky: Sky): void {
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  if (chute > 0.01) {
    const w = 46 * chute;
    g.strokeStyle = withAlpha('#fff6e6', 0.7 * chute);
    g.lineWidth = 1.5;
    g.beginPath();
    for (const k of [-1, -0.35, 0.35, 1]) {
      g.moveTo(k * 10, -26);
      g.lineTo(k * w, -74);
    }
    g.stroke();
    g.fillStyle = mix('#fff3df', sky.rim, 0.3);
    g.beginPath();
    g.moveTo(-w - 2, -72);
    g.bezierCurveTo(-w, -110 * chute - 10, w, -110 * chute - 10, w + 2, -72);
    for (let k = 3; k >= -3; k--) g.quadraticCurveTo((k + 0.5) * (w / 3.2), -66, (k * w) / 3.5, -72);
    g.closePath();
    g.fill();
    g.fillStyle = withAlpha(paper, 0.55);
    g.beginPath();
    g.moveTo(-w * 0.35, -74);
    g.bezierCurveTo(-w * 0.3, -104 * chute - 8, w * 0.3, -104 * chute - 8, w * 0.35, -74);
    g.closePath();
    g.fill();
  }
  const lo = mix(paper, '#1a1030', 0.3);
  g.fillStyle = paper;
  g.beginPath();
  g.roundRect(-14, -26, 28, 26, 3);
  g.fill();
  g.fillStyle = lo;
  g.fillRect(4, -26, 10, 26);
  g.fillStyle = '#fff3df';
  g.fillRect(-2.5, -26, 5, 26);
  g.fillRect(-14, -16, 28, 5);
  g.beginPath();
  g.ellipse(-6, -29, 6, 3.5, -0.5, 0, Math.PI * 2);
  g.ellipse(6, -29, 6, 3.5, 0.5, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** The coin factory by the road: a sawtooth roof, a big button pressed `press` (0 to 1), its sign and a count. */
export function drawFactory(g: G, x: number, ground: number, sky: Sky, t: number, press: number, sign: string, count: string): void {
  const wall = mix('#4fbf8f', sky.rim, 0.12);
  const wallLo = mix(wall, '#1a1030', 0.22);
  // The chimney, and its puffs.
  g.fillStyle = wallLo;
  g.fillRect(x + 150, ground - 210, 26, 80);
  for (let k = 0; k < 4; k++) {
    const u = (t * 0.45 + k / 4) % 1;
    g.fillStyle = withAlpha(mix('#ffffff', sky.low, 0.4), 0.55 * (1 - u));
    g.beginPath();
    g.arc(x + 163 + u * 30, ground - 216 - u * 90, 9 + u * 16, 0, Math.PI * 2);
    g.fill();
  }
  // The hall under a sawtooth roof.
  g.fillStyle = wall;
  g.beginPath();
  g.moveTo(x, ground);
  g.lineTo(x, ground - 130);
  for (let k = 0; k < 4; k++) {
    g.lineTo(x + k * 55, ground - 168);
    g.lineTo(x + (k + 1) * 55, ground - 130);
  }
  g.lineTo(x + 220, ground);
  g.closePath();
  g.fill();
  g.strokeStyle = '#10142e';
  g.lineWidth = 2;
  g.stroke();
  g.fillStyle = wallLo;
  for (let k = 0; k < 4; k++) {
    g.beginPath();
    g.moveTo(x + k * 55, ground - 168);
    g.lineTo(x + k * 55 + 8, ground - 168);
    g.lineTo(x + (k + 1) * 55, ground - 133);
    g.lineTo(x + (k + 1) * 55, ground - 130);
    g.closePath();
    g.fill();
  }
  g.fillRect(x + 160, ground - 130, 60, 130);
  // Windows, lit by the machines inside.
  for (let k = 0; k < 3; k++) {
    g.fillStyle = mix('#ffd98a', sky.glass, 0.25);
    g.fillRect(x + 18 + k * 46, ground - 112, 30, 24);
  }
  // The sign and its count.
  setFont(g, 26, 800, 1);
  const sw = g.measureText(sign).width + 36;
  g.fillStyle = '#1b2045';
  g.beginPath();
  g.roundRect(x + 110 - sw / 2, ground - 230, sw, 40, 10);
  g.fill();
  g.fillRect(x + 104, ground - 192, 12, 26);
  g.fillStyle = '#7dffb0';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText(sign, x + 110, ground - 201);
  if (count) {
    setFont(g, 18, 800, 0.5);
    const cw = g.measureText(count).width + 24;
    g.fillStyle = '#10142e';
    g.beginPath();
    g.roundRect(x + 110 - cw / 2, ground - 76, cw, 30, 8);
    g.fill();
    g.fillStyle = '#fff3df';
    g.fillText(count, x + 110, ground - 55);
  }
  // The button on its stand, out front.
  g.fillStyle = '#2a2f55';
  g.fillRect(x + 236, ground - 54, 30, 54);
  g.fillStyle = '#b81d32';
  g.beginPath();
  g.ellipse(x + 251, ground - 54, 24, 8, 0, 0, Math.PI * 2);
  g.fill();
  const up = 12 * (1 - press);
  g.fillStyle = '#ff4d5e';
  g.beginPath();
  g.ellipse(x + 251, ground - 58 - up, 20, 7, 0, 0, Math.PI * 2);
  g.fill();
  g.fillRect(x + 231, ground - 58 - up, 40, up);
  g.beginPath();
  g.ellipse(x + 251, ground - 58, 20, 7, 0, 0, Math.PI);
  g.fill();
}

/** A little engineer: a round body in overalls, a hard hat, a wrench held up `lift` (0 to 1). Feet at (x, y). */
export function drawEngineer(g: G, x: number, y: number, s: number, t: number, lift: number, seed: number): void {
  g.save();
  g.translate(x, y - Math.abs(Math.sin(t * 7 + seed)) * 2 * s);
  g.scale(s, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(0, 1, 14, 3, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3d5bd8';
  g.beginPath();
  g.roundRect(-13, -30, 26, 30, [10, 10, 6, 6]);
  g.fill();
  g.fillStyle = '#ffd3a8';
  g.beginPath();
  g.arc(0, -38, 12, 0, Math.PI * 2);
  g.fill();
  for (const ex of [-4.5, 4.5]) {
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(ex, -38, 3.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex + 1, -37.6, 1.8, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#ffc145';
  g.beginPath();
  g.arc(0, -44, 13, Math.PI, 0);
  g.fill();
  g.fillRect(-16, -45, 32, 4);
  // The wrench.
  g.save();
  g.translate(12, -20);
  g.rotate(-0.4 - lift * 1.6);
  g.fillStyle = '#c9cede';
  g.fillRect(-2, -22, 4, 22);
  g.beginPath();
  g.arc(0, -24, 6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3d5bd8';
  g.fillRect(-2, -32, 4, 7);
  g.restore();
  g.restore();
}

/** A street lamp standing at (x, ground), lit `on` (0 to 1). */
export function drawLamp(g: G, x: number, ground: number, on: number): void {
  g.fillStyle = '#2a2e55';
  g.fillRect(x - 3, ground - 170, 6, 170);
  g.beginPath();
  g.moveTo(x, ground - 170);
  g.quadraticCurveTo(x, ground - 190, x + 30, ground - 188);
  g.lineTo(x + 30, ground - 184);
  g.quadraticCurveTo(x + 4, ground - 186, x + 3, ground - 170);
  g.closePath();
  g.fill();
  g.fillStyle = on > 0.05 ? '#fff1c4' : '#4b4f7a';
  g.beginPath();
  g.roundRect(x + 22, ground - 186, 18, 7, 3);
  g.fill();
  if (on > 0.02) drawGlow(g, '#fff1c4', x + 31, ground - 180, 46, 0.8 * on);
}

/** A person's name and what they did, beside them. */
export function drawName(g: G, name: string, role: string, x: number, y: number, a: number, align: CanvasTextAlign = 'left'): void {
  if (a <= 0.01) return;
  drawLabel(g, name, x, y, 26, a, '#fff6e6', align, 800);
  drawLabel(g, role, x, y + 27, 20, a * 0.9, '#f3e6c8', align, 600);
}
