// Ep 4, The Top: its world. Solana's road runs along a seaside town's shore (the series' raised road, on its pillars),
// seen from the land side, looking out to sea, through one season: the April dusk Ep 3 ended on, July sun, the autumn's
// turned leaves, the November cold, a December evening, the January night of the festival and a pearl-grey March dawn,
// then April. Behind the road: a promenade with a stall and lamps, the beach and the bay. The town climbs the hill on
// the left, its two on-ramps coming down to the road; across the bay, Ethereum's road runs along the far shore; a pier
// on the right carries a Ferris wheel and a small festival stage. What arrives stays (the steel plate on a pillar, the
// wheel's lights). The road, its cars and the builders are the series' own; the coast is this episode's. Everything is
// drawn in world space over any span, so the camera can pull far back along the coast.

import { clamp, easeOut, hash, lerp, setFont } from '../../engine/kit.ts';
import { drawGlow, drawLightGlow, GOLD, GOLD_HI, withAlpha } from '../../history/toon.ts';
import type { Valley } from '../buildersStayed/world.ts';
import * as Rd from '../rushHour/world.ts';

type G = CanvasRenderingContext2D;
const W = 1280;
const TAU = Math.PI * 2;
export const { mix, ROAD, drawCar, drawBot } = Rd;

// --- The light and the season --------------------------------------------------------------------------------------------

/** One moment of the season: the road's colours (Rush Hour's Sky), the fields Ep 2's builders read (Valley), and the
 *  coast's own. */
export interface Coast extends Valley {
  /** The sea at the horizon and at the shore, and its foam. */
  sea: string;
  seaLo: string;
  foam: string;
  sand: string;
  sandLo: string;
  /** The far shore across the bay. */
  shore: string;
  /** What the town's painted walls are tinted toward. */
  wall: string;
  /** The festival's lights: the wheel's bulbs, the stage, the pier's festoon, 0..1. */
  neon: number;
  /** Summer on the beach: umbrellas and towels, 0..1. */
  beach: number;
}

const JAM: Coast = {
  top: '#0d1434', mid: '#2c2f6c', low: '#8a5a8e', sun: '#ffc9a0', sunX: 1000, sunY: 380, sunR: 0, stars: 0.7, cloud: '#4b4a86',
  far: '#3a3c74', hill: '#262a5c', near: '#202450', ground: '#1b1e44', deck: '#7f84b8', deckLo: '#585c90', asphalt: '#23264a',
  line: '#c9c6e8', rim: '#a9b4ff', glass: '#3c5791', glassLo: '#1f2c5a', lit: 1, moon: 0, snow: '#cdd8f2', snowLo: '#8494c4',
  pine: '#1a2048', meadow: '#283058', leaf: '#2a3a50', window: '#ffd27a', cover: 0, leaves: 0.8, shade: '#0a0f2a', dim: 0.2,
  sea: '#4a3f80', seaLo: '#1e2454', foam: '#b8b4e0', sand: '#5a5078', sandLo: '#463e66', shore: '#2c2c62', wall: '#7a78b0',
  neon: 0.3, beach: 0,
};
const SUMMER: Coast = {
  top: '#2470c4', mid: '#6cb8e8', low: '#dff1f4', sun: '#fffbeb', sunX: 1010, sunY: 110, sunR: 34, stars: 0, cloud: '#ffffff',
  far: '#9cc8bb', hill: '#6aae6e', near: '#4f9a62', ground: '#4c9a60', deck: '#f4f0e7', deckLo: '#cbc4b7', asphalt: '#3d495b',
  line: '#f8f0dc', rim: '#ffffff', glass: '#92c3ea', glassLo: '#4d80b3', lit: 0, moon: 0, snow: '#ffffff', snowLo: '#d0dcee',
  pine: '#2d6a45', meadow: '#5cb06a', leaf: '#4f9a3e', window: '#ffe9b0', cover: 0, leaves: 1, shade: '#2a4a5a', dim: 0,
  sea: '#3fb5c9', seaLo: '#1f8fb2', foam: '#ffffff', sand: '#f4dca4', sandLo: '#e2c283', shore: '#7fb0a0', wall: '#fff4e4',
  neon: 0, beach: 1,
};
const AUTUMN: Coast = {
  top: '#3a4f8e', mid: '#c98a72', low: '#ffd6a2', sun: '#ffe2a8', sunX: 1080, sunY: 236, sunR: 40, stars: 0, cloud: '#ffd8c0',
  far: '#9a8aa8', hill: '#a8784a', near: '#86593a', ground: '#7d6a3c', deck: '#f2dcc4', deckLo: '#c4a68a', asphalt: '#3e3a50',
  line: '#ffe6c4', rim: '#ffd9a8', glass: '#c49aa8', glassLo: '#7a5a7a', lit: 0.15, moon: 0, snow: '#fff0e0', snowLo: '#d8b8b0',
  pine: '#3a5a40', meadow: '#9a8a42', leaf: '#e8892e', window: '#ffd98a', cover: 0, leaves: 0.8, shade: '#2a2040', dim: 0.05,
  sea: '#4f86a8', seaLo: '#2f6488', foam: '#fff0e0', sand: '#e6c896', sandLo: '#cfa874', shore: '#a07a6a', wall: '#ffe8d0',
  neon: 0, beach: 0.25,
};
const COLD: Coast = {
  top: '#4e5e80', mid: '#8e9ab2', low: '#d2d8e2', sun: '#f4f4f0', sunX: 860, sunY: 200, sunR: 0, stars: 0, cloud: '#c2c8d4',
  far: '#7a8498', hill: '#5e7268', near: '#4e6260', ground: '#56665e', deck: '#e0e2e6', deckLo: '#a8acb6', asphalt: '#3a4050',
  line: '#eceef0', rim: '#f0f4ff', glass: '#9aaac0', glassLo: '#5a6a88', lit: 0.3, moon: 0, snow: '#f4f6fa', snowLo: '#b8c0d0',
  pine: '#2f4a48', meadow: '#6a7e6a', leaf: '#9a6a4a', window: '#ffd98a', cover: 0, leaves: 0.3, shade: '#2a3048', dim: 0.1,
  sea: '#5e7890', seaLo: '#405a72', foam: '#eef2f6', sand: '#c8bea8', sandLo: '#a8a08c', shore: '#66788a', wall: '#e8e4e0',
  neon: 0, beach: 0,
};
const DECEMBER: Coast = {
  top: '#0c1434', mid: '#263868', low: '#5e6ea0', sun: '#eef2ff', sunX: 980, sunY: 118, sunR: 0, stars: 0.5, cloud: '#2a3460',
  far: '#2a3460', hill: '#22305a', near: '#1a2650', ground: '#1c2a4c', deck: '#6a7098', deckLo: '#4a5078', asphalt: '#1e2240',
  line: '#a8acd0', rim: '#a8b8ff', glass: '#2b3f72', glassLo: '#16204a', lit: 0.9, moon: 0.85, snow: '#cdd8f2', snowLo: '#8494c4',
  pine: '#13284a', meadow: '#22344e', leaf: '#3a2e44', window: '#ffd27a', cover: 0, leaves: 0, shade: '#0a0f2a', dim: 0.25,
  sea: '#22325c', seaLo: '#141f44', foam: '#8a98c8', sand: '#4e5476', sandLo: '#3a3e60', shore: '#1e2a56', wall: '#5a6496',
  neon: 0.6, beach: 0,
};
/** The festival's January night, with no moon: one would sit by the corner's date in the weekend's wide, and the gold
 *  lights already say night. */
const NIGHT: Coast = {
  top: '#050820', mid: '#0e1440', low: '#2a1f5e', sun: '#eef2ff', sunX: 250, sunY: 92, sunR: 0, stars: 1, cloud: '#181c46',
  far: '#161c48', hill: '#121840', near: '#0e1438', ground: '#10163a', deck: '#4b5088', deckLo: '#363a6b', asphalt: '#191c3c',
  line: '#8f92c6', rim: '#9f8cff', glass: '#26386a', glassLo: '#141c40', lit: 1, moon: 0, snow: '#cdd8f2', snowLo: '#8494c4',
  pine: '#0e1a3a', meadow: '#141c3e', leaf: '#2a2440', window: '#ffd27a', cover: 0, leaves: 0, shade: '#060a24', dim: 0.3,
  sea: '#141c50', seaLo: '#090f34', foam: '#5a68b0', sand: '#2c2c56', sandLo: '#22224a', shore: '#121a44', wall: '#3a4078',
  neon: 1, beach: 0,
};
const DAWN: Coast = {
  top: '#7c86a8', mid: '#c8c2d0', low: '#f6e4da', sun: '#ffeccc', sunX: 640, sunY: 350, sunR: 24, stars: 0, cloud: '#f2e6ea',
  far: '#a8a8bc', hill: '#8e98a0', near: '#848a96', ground: '#8a8e8e', deck: '#ece6e4', deckLo: '#c0b8b8', asphalt: '#4a4e5e',
  line: '#f4f0ec', rim: '#fff4ec', glass: '#b8c0d4', glassLo: '#7a84a0', lit: 0.2, moon: 0, snow: '#ffffff', snowLo: '#d8dce8',
  pine: '#5a6a6a', meadow: '#8a9a86', leaf: '#9aa078', window: '#ffe2b0', cover: 0, leaves: 0.3, shade: '#4a4a60', dim: 0.05,
  sea: '#b4b8cc', seaLo: '#8c94ae', foam: '#ffffff', sand: '#e0d2c4', sandLo: '#c6b6a8', shore: '#9a9cb0', wall: '#f4ece8',
  neon: 0, beach: 0,
};
const SPRING: Coast = {
  top: '#3d7cc0', mid: '#94c2e4', low: '#ecf4f2', sun: '#fffbe8', sunX: 860, sunY: 168, sunR: 32, stars: 0, cloud: '#ffffff',
  far: '#9cbcc4', hill: '#79ae8e', near: '#5a9478', ground: '#4e8c62', deck: '#f2eee6', deckLo: '#c8c2b6', asphalt: '#3f4a5c',
  line: '#f8f2df', rim: '#fffbe6', glass: '#94c6ea', glassLo: '#4f84b5', lit: 0, moon: 0, snow: '#ffffff', snowLo: '#c9d8ee',
  pine: '#2f6e4e', meadow: '#7cc07a', leaf: '#f7c6d9', window: '#ffe9b0', cover: 0, leaves: 0.7, shade: '#2d4a6a', dim: 0,
  sea: '#5ab4cc', seaLo: '#3490b0', foam: '#ffffff', sand: '#f0dcb0', sandLo: '#dcc292', shore: '#86b4a8', wall: '#fff6ea',
  neon: 0, beach: 0.1,
};

const LIGHTS: readonly Coast[] = [JAM, SUMMER, AUTUMN, COLD, DECEMBER, NIGHT, DAWN, SPRING];
/** The film's moments of the season, as points `coastAt` takes (fractions fall between two). */
export const LIGHT = { jam: 0, summer: 1, autumn: 2, cold: 3, december: 4, night: 5, dawn: 6, spring: 7 } as const;

/** The coast at d, a point between two of the season's moments (LIGHT). */
export function coastAt(d: number): Coast {
  const i = clamp(Math.floor(d), 0, LIGHTS.length - 2);
  return mixLights(i, i + 1, clamp(d - i));
}

/** The coast `p` of the way from one of the season's moments to any other (LIGHT), straight across. */
export function mixLights(from: number, to: number, p: number): Coast {
  const a = LIGHTS[from];
  const b = LIGHTS[to];
  const out: Record<string, string | number> = {};
  for (const k of Object.keys(a) as (keyof Coast)[]) {
    const va = a[k];
    const vb = b[k];
    out[k] = typeof va === 'number' ? lerp(va, vb as number, p) : mix(va, vb as string, p);
  }
  return out as unknown as Coast;
}

/** A built thing's colour in this light. */
export const lit = (s: Coast, c: string) => mix(c, s.shade, s.dim);

// --- Layout --------------------------------------------------------------------------------------------------------------

/** The sea's horizon. */
export const HORIZON = 352;
/** Where the sea meets the beach. */
export const SHORE = 452;
/** The promenade's edge over the beach, just behind the road's far rail. */
export const PROM = 478;
/** Where people in front of the road stand. */
export const GROUND = 700;
/** The far shore across the bay: where it meets the water, and Ethereum's road along its foot. */
export const FAR = { x0: 150, x1: 3200, water: 382, road: 377 } as const;
/** The town's street along the top of the hill, from far off left to where the hill comes down to the promenade. */
export const STREET = { y: 424, x1: 290 } as const;
/** An on-ramp from the town's street (at `xt`, `top`) down to the road's far side (at `xr`), heading right. */
export interface Ramp {
  xt: number;
  xr: number;
  top: number;
  label: string;
  /** Where its gate stands. */
  gate: number;
}
export const RAMPS: readonly Ramp[] = [
  { xt: 40, xr: 270, top: STREET.y, label: 'EXCHANGES', gate: 206 },
  { xt: 290, xr: 520, top: STREET.y, label: 'WALLETS', gate: 456 },
];
/** The ramp's surface at x: where wheels on it touch. */
export const rampY = (r: Ramp, x: number) => lerp(ROAD.rail, r.top, clamp((r.xr - x) / (r.xr - r.xt)) ** 1.6) + 22;
/** The ice-cream stall on the promenade, its middle at x. */
export const STALL = { x: 660, w: 104, h: 72 } as const;
/** The promenade's lamps. */
export const PROM_LAMPS = [560, 800, 1040, 1270, 1500] as const;
/** The pier: from its far end (its stage) out of frame to the right, its deck's top and the sea at its legs. */
export const PIER = { x0: 846, x1: 2200, deck: 414, water: 444 } as const;
/** The Ferris wheel on the pier: its hub, its radius and its cars. */
export const WHEEL = { x: 1146, y: 266, r: 116, cars: 12 } as const;
/** The pier's stage at its far end: the floor people stand on, and the top of the shell behind them. */
export const STAGE = { x0: 846, x1: 978, floor: 400, top: 316 } as const;
/** The pillar a builder plates in December, under the road. */
export const PLATE_PILLAR = 600;
/** The ground runs on this far below the stage, for shots that look past its bottom edge. */
const DEEP = 1700;
/** The sky reaches this far up, for shots pulled far back. */
const SKY_TOP = -1100;

// --- Sky -------------------------------------------------------------------------------------------------------------------

const STARS = Array.from({ length: 520 }, (_, i) => ({
  x: lerp(-1700, 3300, hash(i * 3 + 1)),
  y: lerp(SKY_TOP + 200, HORIZON - 30, hash(i * 3 + 2) ** 0.8),
  r: 0.6 + hash(i * 3 + 3) * 1.3,
}));
const CLOUDS: [number, number, number][] = [
  [-900, 120, 160], [-420, 60, 120], [120, 150, 170], [520, 82, 120], [860, 176, 200], [1240, 104, 140], [1720, 150, 170],
  [2240, 90, 150], [2760, 160, 190],
];
const CLOUD_SPAN = 4200;

/** The sky over [x0, x1]: its colours down to the horizon, stars and the moon at night, the sun by day, and clouds. */
export function drawSky(g: G, s: Coast, t: number, x0: number, x1: number): void {
  const lg = g.createLinearGradient(0, 0, 0, HORIZON + 8);
  lg.addColorStop(0, s.top);
  lg.addColorStop(0.6, s.mid);
  lg.addColorStop(1, s.low);
  g.fillStyle = s.top;
  g.fillRect(x0, SKY_TOP, x1 - x0, -SKY_TOP + 1);
  g.fillStyle = lg;
  g.fillRect(x0, 0, x1 - x0, HORIZON + 8);
  if (s.stars > 0.01) {
    g.fillStyle = '#eef0ff';
    for (const [i, st] of STARS.entries()) {
      if (st.x < x0 || st.x > x1) continue;
      g.globalAlpha = s.stars * (0.45 + 0.4 * Math.sin(t * 1.3 + i)) * clamp((HORIZON - st.y) / 160);
      g.beginPath();
      g.arc(st.x, st.y, st.r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  // The moon, a flat pale disc with no halo; the sun with a small bloom of the series' gold light. Nothing gives off
  // white light.
  if (s.moon > 0.01) {
    g.globalAlpha = s.moon;
    g.fillStyle = '#f3f5ff';
    g.beginPath();
    g.arc(s.sunX, s.sunY, 24, 0, TAU);
    g.fill();
    g.fillStyle = withAlpha('#c9cfee', 0.6);
    for (const [dx, dy, r] of [[-7, -6, 6], [7, 5, 4], [-3, 10, 3]]) {
      g.beginPath();
      g.arc(s.sunX + dx, s.sunY + dy, r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  if (s.sunR > 0.5) {
    drawLightGlow(g, s.sunX, s.sunY, s.sunR * 3.5, 0.4);
    g.fillStyle = s.sun;
    g.beginPath();
    g.arc(s.sunX, s.sunY, s.sunR, 0, TAU);
    g.fill();
  }
  for (const [i, [cx, y, w]] of CLOUDS.entries()) {
    const x = ((((cx - t * 5 + 1700) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN) - 1700;
    if (x + w < x0 || x - w > x1) continue;
    cloud(g, x, y, w, s.cloud, s.top, i);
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

// --- The far shore and the sea ---------------------------------------------------------------------------------------------

const farTop = (x: number) => FAR.water - 34 - 16 * Math.sin(x * 0.0041 + 0.7) - 9 * Math.sin(x * 0.0113 + 2.1) - 3 * Math.sin(x * 0.031);

/** The far shore across the bay, low hills in the haze standing on the water, drawn over the sea. */
export function drawFarShore(g: G, s: Coast, x0: number, x1: number): void {
  const a = Math.max(x0, FAR.x0);
  const b = Math.min(x1, FAR.x1);
  if (b <= a) return;
  g.fillStyle = s.shore;
  g.beginPath();
  g.moveTo(a, FAR.water + 1);
  for (let x = a; x <= b + 8; x += 8) g.lineTo(x, x < FAR.x0 + 60 ? lerp(FAR.water, farTop(x), clamp((x - FAR.x0) / 60)) : farTop(x));
  g.lineTo(b, FAR.water + 1);
  g.closePath();
  g.fill();
  // Its lit edge, and the haze that sits on it.
  g.fillStyle = withAlpha(s.rim, 0.16);
  for (let x = Math.max(a, FAR.x0 + 60); x <= b; x += 8) g.fillRect(x, farTop(x), 8, 1.5);
  const hz = g.createLinearGradient(0, FAR.water - 50, 0, FAR.water);
  hz.addColorStop(0, withAlpha(s.low, 0));
  hz.addColorStop(1, withAlpha(s.low, 0.35));
  g.fillStyle = hz;
  g.fillRect(a, FAR.water - 50, b - a, 50);
  // A few lights along it at night.
  if (s.lit > 0.2) {
    for (let k = Math.ceil(a / 37); k * 37 < b; k++) {
      if (hash(k * 5.1) < 0.6) continue;
      const x = k * 37;
      g.fillStyle = withAlpha(s.window, s.lit * 0.8);
      g.fillRect(x, farTop(x) + 6 + hash(k * 3.3) * Math.max(0, FAR.water - farTop(x) - 12), 1.8, 1.8);
    }
  }
}

/** A car on Ethereum's road is this size against one on Solana's: half, across the bay. */
export const FAR_CAR_S = 0.5;

/** Ethereum's road along the far shore's foot, shown `a` (0..1), with its cars at `cars` (their x, driving right). */
export function drawFarRoad(g: G, s: Coast, x0: number, x1: number, a: number, cars: readonly { x: number; id: number }[]): void {
  const l = Math.max(x0, FAR.x0 + 40);
  const r = Math.min(x1, FAR.x1);
  if (a <= 0.01 || r <= l) return;
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = mix(s.shore, s.asphalt, 0.55);
  g.fillRect(l, FAR.road - 3, r - l, 6);
  g.fillStyle = withAlpha(s.line, 0.5);
  g.fillRect(l, FAR.road - 3, r - l, 1);
  const paints = ['#ff9f7a', '#8fd0ff', '#ffd166', '#c6b5ff', '#f3e6c8'];
  for (const c of cars) {
    if (c.x < l - 20 || c.x > r + 20) continue;
    Rd.drawCar(g, c.x, FAR.road + 2, FAR_CAR_S, { color: paints[Math.floor(hash(c.id * 2.3) * paints.length)], driver: '#ffc145', lights: s.lit, look: 0.5 }, s);
  }
  g.restore();
}

/** The sea from the horizon to the shore, in its colours: flat, with no strips or dashes on the water. */
export function drawSea(g: G, s: Coast, x0: number, x1: number): void {
  const sg = g.createLinearGradient(0, HORIZON, 0, SHORE);
  sg.addColorStop(0, s.sea);
  sg.addColorStop(1, s.seaLo);
  g.fillStyle = sg;
  g.fillRect(x0, HORIZON, x1 - x0, SHORE - HORIZON + 30);
  g.fillStyle = withAlpha(s.low, 0.55);
  g.fillRect(x0, HORIZON, x1 - x0, 1.5);
}

// --- The pier, its wheel and its stage --------------------------------------------------------------------------------------

/** A bulb on the pier (the wheel's rim, the stage's edge, the rail's string), its dot `dot` and its glow `glow` strong:
 *  every one in the series' warm gold, its light, never a rainbow or a white glow. */
function bulb(g: G, x: number, y: number, size: number, reach: number, glow: number, dot: number): void {
  drawLightGlow(g, x, y, reach, glow);
  g.fillStyle = withAlpha(GOLD_HI, clamp(dot));
  g.beginPath();
  g.arc(x, y, size, 0, TAU);
  g.fill();
}

/** The pier: its legs standing in the sea, its deck and rail, and a string of lights along it (`neon` 0..1). */
export function drawPier(g: G, s: Coast, t: number, x0: number, x1: number): void {
  const a = Math.max(x0, PIER.x0);
  const b = Math.min(x1, PIER.x1);
  if (b <= a) return;
  const wood = lit(s, '#8a6a5a');
  const woodLo = lit(s, '#5e4640');
  // The legs, and their shadows on the water.
  for (let x = Math.ceil(PIER.x0 / 34) * 34; x < b; x += 34) {
    if (x < a) continue;
    g.fillStyle = woodLo;
    g.fillRect(x - 2.5, PIER.deck + 8, 5, PIER.water - PIER.deck - 6);
    g.fillStyle = withAlpha(s.shade, 0.25);
    g.fillRect(x - 4, PIER.water + 1, 8, 2);
  }
  // Cross-braces between the legs.
  g.strokeStyle = withAlpha(woodLo, 0.8);
  g.lineWidth = 1.5;
  g.beginPath();
  for (let x = Math.ceil(PIER.x0 / 34) * 34; x + 34 < b; x += 34) {
    if (x < a) continue;
    g.moveTo(x, PIER.deck + 10);
    g.lineTo(x + 34, PIER.water - 4);
    g.moveTo(x + 34, PIER.deck + 10);
    g.lineTo(x, PIER.water - 4);
  }
  g.stroke();
  // The deck's edge and its rail.
  g.fillStyle = wood;
  g.fillRect(a, PIER.deck, b - a, 9);
  g.fillStyle = withAlpha(s.rim, 0.45);
  g.fillRect(a, PIER.deck, b - a, 1.5);
  g.fillStyle = woodLo;
  g.fillRect(a, PIER.deck - 13, b - a, 2);
  for (let x = Math.ceil(a / 18) * 18; x < b; x += 18) g.fillRect(x, PIER.deck - 13, 1.6, 13);
  // A string of lights along the rail.
  if (s.neon > 0.02) {
    for (let x = Math.ceil(a / 22) * 22; x < b; x += 22) {
      const tw = 0.7 + 0.3 * Math.sin(t * 5 + x * 0.3);
      bulb(g, x, PIER.deck - 15, 1.8, 9, 0.5 * s.neon * tw, s.neon * 1.4);
    }
  }
}

/** Where one of the wheel's cars hangs (its pivot on the rim) when the wheel has turned `rot`; car 0 is at the top at
 *  rot 0. */
export function wheelCar(k: number, rot: number): { x: number; y: number } {
  const a = -Math.PI / 2 + rot + (k * TAU) / WHEEL.cars;
  return { x: WHEEL.x + Math.cos(a) * WHEEL.r, y: WHEEL.y + Math.sin(a) * WHEEL.r };
}

export interface WheelLook {
  /** How far it has turned, radians. */
  rot: number;
  /** Riders in its cars, 0..1: that share of cars with one rider each; at 1 every car is packed, three to a car. */
  riders: number;
  /** How far car 0 swings on its pivot, radians. */
  swing?: number;
}

/** The Ferris wheel: its legs on the deck, its rim and spokes (bulbs lit by the season's `neon`), and its cars, each
 *  hanging level from the rim. */
export function drawWheel(g: G, s: Coast, t: number, o: WheelLook): void {
  const steel = lit(s, '#e9e2f2');
  const steelLo = lit(s, '#a49cba');
  // The legs: an A from the hub to the deck, front and back.
  g.strokeStyle = steelLo;
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(WHEEL.x - 72, PIER.deck);
  g.lineTo(WHEEL.x, WHEEL.y);
  g.lineTo(WHEEL.x + 72, PIER.deck);
  g.stroke();
  // The spokes, the rim.
  g.strokeStyle = steel;
  g.lineWidth = 1.6;
  g.beginPath();
  for (let k = 0; k < 24; k++) {
    const a = o.rot + (k * TAU) / 24;
    g.moveTo(WHEEL.x, WHEEL.y);
    g.lineTo(WHEEL.x + Math.cos(a) * WHEEL.r, WHEEL.y + Math.sin(a) * WHEEL.r);
  }
  g.stroke();
  g.lineWidth = 4;
  g.beginPath();
  g.arc(WHEEL.x, WHEEL.y, WHEEL.r, 0, TAU);
  g.stroke();
  g.lineWidth = 2;
  g.beginPath();
  g.arc(WHEEL.x, WHEEL.y, WHEEL.r - 9, 0, TAU);
  g.stroke();
  // Bulbs on the rim and along the spokes, chasing round at night.
  if (s.neon > 0.02) {
    for (let k = 0; k < 48; k++) {
      const a = o.rot + (k * TAU) / 48;
      const x = WHEEL.x + Math.cos(a) * (WHEEL.r - 4.5);
      const y = WHEEL.y + Math.sin(a) * (WHEEL.r - 4.5);
      const chase = 0.55 + 0.45 * Math.sin(t * 6 - k * 0.9);
      bulb(g, x, y, 2, 10, 0.45 * s.neon * chase, clamp(s.neon * 1.5) * (0.5 + 0.5 * chase));
    }
    for (let k = 0; k < 12; k++) {
      const a = o.rot + (k * TAU) / 12;
      for (let j = 1; j < 5; j++) {
        const rr = (WHEEL.r - 10) * (j / 5);
        g.fillStyle = withAlpha(GOLD_HI, clamp(s.neon * 1.2) * 0.8);
        g.beginPath();
        g.arc(WHEEL.x + Math.cos(a) * rr, WHEEL.y + Math.sin(a) * rr, 1.3, 0, TAU);
        g.fill();
      }
    }
  }
  // The hub.
  g.fillStyle = steelLo;
  g.beginPath();
  g.arc(WHEEL.x, WHEEL.y, 9, 0, TAU);
  g.fill();
  g.fillStyle = steel;
  g.beginPath();
  g.arc(WHEEL.x, WHEEL.y, 4, 0, TAU);
  g.fill();
  // The cars, a paint each: the top car (k = 0) is the wheel's only red one, so the red cabin in any shot is the one the
  // weekend's ride follows and the dawn leaves empty at the top.
  const paints = ['#ff6b6b', '#ffd166', '#5fd3c0', '#7ab8ff', '#ff9ff3', '#b59cff', '#7ab8ff', '#ffd166', '#5fd3c0', '#7ab8ff', '#ff9ff3', '#b59cff'];
  for (let k = 0; k < WHEEL.cars; k++) {
    const p = wheelCar(k, o.rot);
    const swing = k === 0 ? o.swing ?? 0 : Math.sin(t * 1.1 + k) * 0.04;
    const riders = o.riders >= 1 ? 3 : hash(k * 4.7) < o.riders ? 1 : 0;
    drawWheelCar(g, s, p.x, p.y, swing, lit(s, paints[k]), riders, k);
  }
}

const RIDER_SKINS = ['#ffc145', '#b59cff', '#5fd3c0', '#ff9f7a'];
function drawWheelCar(g: G, s: Coast, x: number, y: number, swing: number, paint: string, riders: number, k: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(swing);
  g.strokeStyle = lit(s, '#4a4660');
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, 7);
  g.stroke();
  // A rounded cabin with a roof, a window band and its riders' heads at the window.
  g.fillStyle = mix(paint, '#ffffff', 0.15);
  g.beginPath();
  g.roundRect(-11, 5, 22, 5, [4, 4, 0, 0]);
  g.fill();
  g.fillStyle = paint;
  g.beginPath();
  g.roundRect(-10, 10, 20, 15, [2, 2, 6, 6]);
  g.fill();
  g.fillStyle = mix(s.glass, '#ffffff', 0.35);
  g.fillRect(-8, 12, 16, 7.5);
  if (riders > 0) {
    g.save();
    g.beginPath();
    g.rect(-8, 12, 16, 7.5);
    g.clip();
    const xs = riders === 1 ? [-1.5 + (k % 3)] : [-4.9, 0, 4.9];
    for (const [j, hx] of xs.entries()) {
      const hy = 17.4 + (riders === 1 ? 0 : [0.4, -0.3, 0.2][j]);
      g.fillStyle = RIDER_SKINS[(k + j) % RIDER_SKINS.length];
      g.beginPath();
      g.arc(hx, hy, 3.5, 0, TAU);
      g.fill();
      // Eyes, looking out.
      for (const ex of [-1.1, 1.1]) {
        g.fillStyle = '#ffffff';
        g.beginPath();
        g.arc(hx + ex, hy - 0.5, 0.8, 0, TAU);
        g.fill();
        g.fillStyle = '#1b1830';
        g.beginPath();
        g.arc(hx + ex + 0.15, hy - 0.4, 0.42, 0, TAU);
        g.fill();
      }
    }
    g.restore();
  }
  if (s.neon > 0.3) drawLightGlow(g, 0, 15, 12, 0.25 * s.neon);
  g.restore();
}

/** The stage at the pier's end: a raised floor and a shell behind it, its bulbs and the light on its floor `on` 0..1. */
export function drawStage(g: G, s: Coast, t: number, on: number): void {
  const { x0, x1, floor, top } = STAGE;
  const cx = (x0 + x1) / 2;
  const rx = (x1 - x0) / 2;
  const shell = () => {
    g.beginPath();
    g.moveTo(x0, floor);
    g.ellipse(cx, floor, rx, floor - top, 0, Math.PI, 0);
    g.closePath();
  };
  // The shell: pale ribs, lit warm from below when the stage is on.
  g.fillStyle = lit(s, '#f2ece4');
  shell();
  g.fill();
  g.save();
  shell();
  g.clip();
  for (let k = 1; k < 6; k++) {
    g.strokeStyle = withAlpha(lit(s, '#c9bcd8'), 0.9);
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(cx, floor, rx * (k / 6), (floor - top) * (k / 6), 0, Math.PI, 0);
    g.stroke();
  }
  if (on > 0.01) {
    const lg = g.createRadialGradient(cx, floor, 4, cx, floor, rx * 1.2);
    lg.addColorStop(0, withAlpha('#ffe9b8', 0.75 * on));
    lg.addColorStop(1, withAlpha(GOLD, 0.12 * on));
    g.fillStyle = lg;
    g.fillRect(x0, top, x1 - x0, floor - top);
  }
  g.restore();
  g.strokeStyle = lit(s, '#5e5470');
  g.lineWidth = 3;
  shell();
  g.stroke();
  // Bulbs round its edge.
  const bulbs = Math.max(s.neon, on);
  if (bulbs > 0.02) {
    for (let k = 0; k <= 16; k++) {
      const a = Math.PI + (k / 16) * Math.PI;
      const x = cx + Math.cos(a) * rx;
      const y = floor + Math.sin(a) * (floor - top);
      bulb(g, x, y, 2.2, 10, 0.5 * bulbs * (0.75 + 0.25 * Math.sin(t * 4 + k)), bulbs * 1.5);
    }
  }
  // The floor and its front.
  g.fillStyle = lit(s, '#6a4e5a');
  g.fillRect(x0 - 6, floor, x1 - x0 + 12, PIER.deck - floor);
  g.fillStyle = lit(s, '#8a6a74');
  g.fillRect(x0 - 6, floor, x1 - x0 + 12, 3);
}

/** A microphone on a stand at (x, floor). */
/** A microphone on its stand, in polished steel so it catches the light under the road; its head toward the left. */
export function drawMic(g: G, s: Coast, x: number, floor: number, k: number): void {
  g.save();
  g.lineCap = 'round';
  g.strokeStyle = lit(s, '#c9cede');
  g.lineWidth = 2.6 * k;
  g.beginPath();
  g.moveTo(x, floor);
  g.lineTo(x, floor - 44 * k);
  g.lineTo(x - 8 * k, floor - 52 * k);
  g.stroke();
  g.lineWidth = 2 * k;
  g.beginPath();
  g.moveTo(x - 8 * k, floor);
  g.lineTo(x + 8 * k, floor);
  g.stroke();
  g.restore();
  // The head: a dark grille in a bright steel band.
  g.save();
  g.translate(x - 10 * k, floor - 55 * k);
  g.rotate(-0.6);
  g.fillStyle = lit(s, '#2a2e3e');
  g.beginPath();
  g.ellipse(0, 0, 4.2 * k, 5.6 * k, 0, 0, TAU);
  g.fill();
  g.strokeStyle = lit(s, '#eef1f8');
  g.lineWidth = 1.3 * k;
  g.stroke();
  g.fillStyle = lit(s, '#eef1f8');
  g.fillRect(-4.2 * k, -0.7 * k, 8.4 * k, 1.4 * k);
  g.restore();
}

// --- The beach and the promenade -----------------------------------------------------------------------------------------

/** Where the beach starts on the left, behind the town's hill. */
const BEACH_X0 = 280;
const UMBRELLAS = Array.from({ length: 30 }, (_, i) => ({
  x: BEACH_X0 + 40 + i * 58 + hash(i * 3.3) * 30,
  y: SHORE + 8 + hash(i * 5.1) * 14,
  c: ['#ff6b6b', '#ffd166', '#5fd3c0', '#7ab8ff', '#ff9ff3', '#ff9f43'][Math.floor(hash(i * 2.2) * 6)],
  on: hash(i * 7.7),
}));
const LITTER = Array.from({ length: 46 }, (_, i) => ({
  x: BEACH_X0 + 20 + hash(i * 1.9) * 1700,
  y: lerp(SHORE + 6, PROM + 10, hash(i * 2.7)),
  kind: Math.floor(hash(i * 3.9) * 3),
  rot: hash(i * 4.1) * TAU,
}));

/** The beach between the sea and the promenade: wet sand and the foam washing in and out, the dry sand, and in summer
 *  (the season's `beach`) umbrellas and towels; `litter` 0..1 strews it with cups and wrappers. */
export function drawBeach(g: G, s: Coast, t: number, x0: number, x1: number, litter: number): void {
  const a = Math.max(x0, BEACH_X0);
  const b = x1;
  if (b <= a) return;
  const sg = g.createLinearGradient(0, SHORE - 4, 0, PROM);
  sg.addColorStop(0, s.sandLo);
  sg.addColorStop(0.35, s.sand);
  sg.addColorStop(1, mix(s.sand, '#ffffff', 0.12));
  g.fillStyle = sg;
  g.fillRect(a, SHORE - 2, b - a, PROM - SHORE + 4);
  // The wash: a sheet of water running up the sand and back, its foamy edge.
  const wash = 3 + 3 * Math.sin(t * 0.9);
  g.fillStyle = withAlpha(s.seaLo, 0.55);
  g.beginPath();
  g.moveTo(a, SHORE - 2);
  for (let x = a; x <= b + 10; x += 10) g.lineTo(x, SHORE + wash + 2 * Math.sin(x * 0.03 + t * 1.3));
  g.lineTo(b, SHORE - 2);
  g.closePath();
  g.fill();
  g.strokeStyle = withAlpha(s.foam, 0.85);
  g.lineWidth = 1.8;
  g.beginPath();
  for (let x = a; x <= b + 10; x += 10) {
    const y = SHORE + wash + 2 * Math.sin(x * 0.03 + t * 1.3);
    if (x === a) g.moveTo(x, y);
    else g.lineTo(x, y);
  }
  g.stroke();
  // Summer: towels and umbrellas.
  if (s.beach > 0.02) {
    for (const u of UMBRELLAS) {
      if (u.on > s.beach || u.x < a - 30 || u.x > b + 30) continue;
      g.fillStyle = lit(s, mix(u.c, '#ffffff', 0.3));
      g.fillRect(u.x - 14, u.y + 4, 18, 5);
      g.strokeStyle = lit(s, '#5a4a40');
      g.lineWidth = 1.4;
      g.beginPath();
      g.moveTo(u.x, u.y + 6);
      g.lineTo(u.x + 2, u.y - 16);
      g.stroke();
      g.fillStyle = lit(s, u.c);
      g.beginPath();
      g.moveTo(u.x - 14, u.y - 13);
      g.quadraticCurveTo(u.x + 2, u.y - 30, u.x + 18, u.y - 13);
      g.closePath();
      g.fill();
      g.fillStyle = withAlpha('#ffffff', 0.7);
      g.beginPath();
      g.moveTo(u.x - 3, u.y - 15);
      g.quadraticCurveTo(u.x + 2, u.y - 27, u.x + 7, u.y - 15);
      g.closePath();
      g.fill();
    }
  }
  if (litter > 0.01) {
    g.save();
    g.globalAlpha *= clamp(litter);
    for (const l of LITTER) {
      if (l.x < a || l.x > b) continue;
      g.save();
      g.translate(l.x, l.y);
      g.rotate(l.rot);
      if (l.kind === 0) {
        g.fillStyle = lit(s, '#ff6b6b');
        g.fillRect(-2.5, -3.5, 5, 7);
        g.fillStyle = lit(s, '#ffffff');
        g.fillRect(-2.5, -3.5, 5, 1.6);
      } else if (l.kind === 1) {
        g.fillStyle = lit(s, '#f2f0ea');
        g.beginPath();
        g.moveTo(-4, -2);
        g.lineTo(3, -3);
        g.lineTo(4, 2);
        g.lineTo(-3, 3);
        g.closePath();
        g.fill();
      } else {
        g.fillStyle = lit(s, '#6ee7a8');
        g.fillRect(-3.5, -1.2, 7, 2.4);
      }
      g.restore();
    }
    g.restore();
  }
}

/** The promenade: its stone edge over the beach and its paving, up to the road's far rail. */
export function drawPromenade(g: G, s: Coast, x0: number, x1: number): void {
  const a = Math.max(x0, BEACH_X0 - 40);
  if (x1 <= a) return;
  g.fillStyle = lit(s, mix(s.deck, s.sand, 0.4));
  g.fillRect(a, PROM, x1 - a, ROAD.rail - PROM + 2);
  g.fillStyle = withAlpha(s.rim, 0.5);
  g.fillRect(a, PROM, x1 - a, 2);
  g.fillStyle = withAlpha(s.shade, 0.18);
  g.fillRect(a, PROM + 2, x1 - a, 2);
}

/** A promenade lamp at x: a post with a globe, lit `on` 0..1 in the series' gold light under a warm cream globe, kept
 *  small (a cream glow added over the navy goes lavender, a cold blob in a close). */
export function drawPromLamp(g: G, s: Coast, x: number, on: number): void {
  const foot = ROAD.rail - 6;
  g.fillStyle = lit(s, '#2a2e55');
  g.fillRect(x - 1.8, foot - 62, 3.6, 62);
  g.fillRect(x - 4, foot - 4, 8, 4);
  if (on > 0.02) drawLightGlow(g, x, foot - 66, 24, 0.5 * on);
  g.fillStyle = mix(lit(s, '#d8dcec'), '#ffe6b0', on);
  g.beginPath();
  g.arc(x, foot - 66, 6, 0, TAU);
  g.fill();
}

/** The ice-cream stall: a cart-sized hut with a striped awning and a cone on its roof. */
export function drawStall(g: G, s: Coast): void {
  const { x, w, h } = STALL;
  const foot = ROAD.rail - 2;
  const top = foot - h;
  const l = x - w / 2;
  g.fillStyle = lit(s, '#fbe7ee');
  g.fillRect(l, top + 14, w, h - 14);
  g.fillStyle = lit(s, '#efc9d6');
  g.fillRect(l + w - 12, top + 14, 12, h - 14);
  // The hatch and the counter.
  g.fillStyle = mix(lit(s, s.glassLo), s.window, 0.25 + 0.6 * s.lit);
  g.fillRect(l + 10, top + 24, w - 30, 26);
  g.fillStyle = lit(s, '#c78a5a');
  g.fillRect(l + 4, top + 50, w - 14, 6);
  // Tubs of ice cream in the hatch.
  for (const [k, c] of ['#ffb3c6', '#fff1c4', '#9de0c8', '#c9a27a'].entries()) {
    g.fillStyle = lit(s, c);
    g.beginPath();
    g.arc(l + 22 + k * 15, top + 48, 5, Math.PI, 0);
    g.fill();
  }
  if (s.lit > 0.2) drawLightGlow(g, l + w / 2 - 4, top + 38, 42, 0.35 * s.lit);
  // The awning.
  for (let k = 0; k < 7; k++) {
    g.fillStyle = k % 2 ? lit(s, '#fff6e6') : lit(s, '#ff7a9a');
    const ax = l - 6 + k * ((w + 12) / 7);
    const aw = (w + 12) / 7;
    g.beginPath();
    g.moveTo(ax, top + 12);
    g.lineTo(ax + aw, top + 12);
    g.lineTo(ax + aw, top + 22);
    g.quadraticCurveTo(ax + aw / 2, top + 28, ax, top + 22);
    g.closePath();
    g.fill();
  }
  g.fillStyle = lit(s, '#7a4a5a');
  g.fillRect(l - 8, top + 8, w + 16, 6);
  // The cone on the roof.
  const cx = x - 6;
  g.fillStyle = lit(s, '#e0a45a');
  g.beginPath();
  g.moveTo(cx - 11, top - 6);
  g.lineTo(cx + 11, top - 6);
  g.lineTo(cx, top + 9);
  g.closePath();
  g.fill();
  g.fillStyle = lit(s, '#ffb3c6');
  g.beginPath();
  g.arc(cx, top - 9, 11, Math.PI * 0.95, Math.PI * 0.05);
  g.closePath();
  g.fill();
  g.fillStyle = lit(s, '#fff6e6');
  g.beginPath();
  g.arc(cx - 4, top - 14, 3, 0, TAU);
  g.fill();
}


// --- The town and its on-ramps --------------------------------------------------------------------------------------------

/** The hill's face between the town's street and the road: down from the street to the promenade on its right flank. */
const flankY = (x: number) => (x <= STREET.x1 ? STREET.y : lerp(STREET.y, PROM + 2, easeOut(clamp((x - STREET.x1) / 270))));
const crestY = (x: number) => 312 - 10 * Math.sin(x * 0.006 + 1.3) - 6 * Math.sin(x * 0.017);
const PAINTS = ['#f6d7c3', '#cfe6e8', '#f3e2a9', '#e8c4d4', '#d7e3c3', '#f0ece2', '#c9d6f0', '#ffd0a8'];
const ROOFS = ['#c46a5a', '#5a7a9a', '#8a5a6a', '#6a8a7a', '#b07a4a', '#4a5a7a'];
interface House {
  x: number;
  w: number;
  h: number;
  roof: number;
  ground: number;
  paint: string;
  roofC: string;
  seed: number;
}
/** The town: three rows of houses on the hill, the front row on the street and two above, each ending where the hill
 *  comes down. */
const HOUSES: House[] = (() => {
  const out: House[] = [];
  for (let r = 2; r >= 0; r--) {
    const ground = STREET.y - r * 28;
    const end = STREET.x1 - 10 - r * 70;
    let x = -1800 + r * 23;
    let k = 0;
    while (x < end) {
      const seed = r * 1000 + k;
      const w = 36 + hash(seed * 1.3) * 22;
      if (x + w > end) break;
      out.push({
        x,
        w,
        h: 30 + hash(seed * 2.1) * 22,
        roof: 12 + hash(seed * 3.7) * 10,
        ground,
        paint: PAINTS[Math.floor(hash(seed * 4.3) * PAINTS.length)],
        roofC: ROOFS[Math.floor(hash(seed * 5.9) * ROOFS.length)],
        seed,
      });
      x += w + 3 + hash(seed * 6.1) * 8;
      k++;
    }
  }
  return out;
})();

/** The town on its hill: the hill behind, its houses in rows with their windows lit by the season's `lit`, and the
 *  hill's face under the street, down to the road and the promenade. */
export function drawTown(g: G, s: Coast, x0: number, x1: number): void {
  const right = STREET.x1 + 270;
  const a = x0;
  const b = Math.min(x1, right + 10);
  if (b <= a) return;
  // The hill behind the houses.
  g.fillStyle = s.hill;
  g.beginPath();
  g.moveTo(a, ROAD.rail + 2);
  for (let x = a; x <= b; x += 10) g.lineTo(x, x < STREET.x1 - 150 ? crestY(x) : lerp(crestY(x), flankY(x) - 4, easeOut(clamp((x - STREET.x1 + 150) / 330))));
  g.lineTo(b, ROAD.rail + 2);
  g.closePath();
  g.fill();
  g.fillStyle = withAlpha(s.rim, 0.15);
  for (let x = a; x < Math.min(b, STREET.x1 - 150); x += 10) g.fillRect(x, crestY(x), 10, 1.5);
  // Trees along the crest.
  const tree = lit(s, s.pine);
  for (let k = Math.floor(a / 34); k * 34 < Math.min(b, STREET.x1 - 170); k++) {
    if (hash(k * 2.9) < 0.4) continue;
    const x = k * 34 + hash(k * 1.1) * 14;
    const y = crestY(x) + 4;
    const r = 6 + hash(k * 3.3) * 5;
    g.fillStyle = tree;
    g.beginPath();
    g.arc(x, y - r, r, 0, TAU);
    g.fill();
  }
  // The houses.
  for (const hs of HOUSES) {
    if (hs.x + hs.w < a || hs.x > b) continue;
    drawHouse(g, s, hs);
  }
  // The hill's face below the street, and the flank down to the promenade.
  g.fillStyle = mix(s.hill, s.near, 0.35);
  g.beginPath();
  g.moveTo(a, STREET.y);
  for (let x = a; x <= b; x += 8) g.lineTo(x, flankY(x));
  g.lineTo(b, ROAD.rail + 2);
  g.lineTo(a, ROAD.rail + 2);
  g.closePath();
  g.fill();
  // The street's kerb.
  g.fillStyle = lit(s, mix(s.deck, s.hill, 0.3));
  g.fillRect(a, STREET.y - 1, Math.min(b, STREET.x1) - a, 4);
  // Low walls terracing the face.
  g.fillStyle = withAlpha(s.shade, 0.18);
  for (const y of [STREET.y + 26, STREET.y + 50]) {
    g.beginPath();
    g.moveTo(a, y);
    for (let x = a; x <= b; x += 8) g.lineTo(x, Math.max(y, flankY(x) + 3));
    g.lineTo(b, Math.max(y, flankY(b) + 3) + 3);
    for (let x = b; x >= a; x -= 8) g.lineTo(x, Math.max(y, flankY(x) + 3) + 3);
    g.closePath();
    g.fill();
  }
}

function drawHouse(g: G, s: Coast, hs: House): void {
  const { x, w, h, roof, ground, seed } = hs;
  const top = ground - h;
  const wall = lit(s, mix(hs.paint, s.wall, 0.35));
  g.fillStyle = wall;
  g.fillRect(x, top, w, h);
  g.fillStyle = withAlpha(s.shade, 0.12);
  g.fillRect(x + w - 6, top, 6, h);
  // A pitched roof, or a flat one with a parapet.
  g.fillStyle = lit(s, hs.roofC);
  if (hash(seed * 7.3) < 0.75) {
    g.beginPath();
    g.moveTo(x - 3, top + 1);
    g.lineTo(x + w / 2, top - roof);
    g.lineTo(x + w + 3, top + 1);
    g.closePath();
    g.fill();
  } else {
    g.fillRect(x - 2, top - 5, w + 4, 6);
  }
  // Windows in a grid; lit ones glow at night.
  const cols = Math.max(1, Math.floor((w - 8) / 13));
  const rows = Math.max(1, Math.floor((h - 10) / 15));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = x + 6 + c * ((w - 12) / cols) + ((w - 12) / cols - 7) / 2;
      const wy = top + 7 + r * 15;
      const on = hash(seed * 11 + r * 7 + c * 3) < s.lit * 0.8;
      g.fillStyle = on ? s.window : lit(s, mix(s.glassLo, hs.paint, 0.3));
      g.fillRect(wx, wy, 7, 8);
      if (on && s.lit > 0.5) drawLightGlow(g, wx + 3.5, wy + 4, 10, 0.25 * s.lit);
    }
  }
}

/** An on-ramp: its side and surface down from the town's street to the road, with an edge line each side and dashes
 *  down the middle. */
export function drawRamp(g: G, s: Coast, r: Ramp): void {
  const y = (x: number) => rampY(r, x) - 22;
  g.fillStyle = s.deckLo;
  g.beginPath();
  g.moveTo(r.xr, ROAD.lip);
  for (let x = r.xr; x >= r.xt; x -= 6) g.lineTo(x, y(x) + 30);
  for (let x = r.xt; x <= r.xr; x += 6) g.lineTo(x, Math.min(ROAD.lip, y(x) + 46));
  g.closePath();
  g.fill();
  g.fillStyle = s.asphalt;
  g.beginPath();
  g.moveTo(r.xr, ROAD.rail);
  for (let x = r.xr; x >= r.xt; x -= 6) g.lineTo(x, y(x));
  for (let x = r.xt; x <= r.xr; x += 6) g.lineTo(x, y(x) + 30);
  g.closePath();
  g.fill();
  g.save();
  g.strokeStyle = withAlpha(s.line, 0.7);
  for (const [dy, w, dash] of [[4, 2, []], [26, 2, []], [15, 3, [16, 14]]] as const) {
    g.lineWidth = w;
    g.setLineDash(dash);
    g.beginPath();
    g.moveTo(r.xt + 2, y(r.xt + 2) + dy);
    for (let x = r.xt + 8; x <= r.xr - 6; x += 6) g.lineTo(x, y(x) + dy);
    g.stroke();
  }
  g.restore();
}

/** The world the frame sees. */
export interface Frame {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  zoom: number;
}

/** A ramp's gate: a booth on its far side with its name on a board above it in 22 px letters, ending where the arm
 *  pivots so the arm, reaching right across the ramp, never crosses it; `open` 0 (down) to 1 (up); `stuck` 0..1 jams it,
 *  jiggling and flashing a red light. The board, its post and its name go together, at `shown`, and only while the
 *  frame holds the whole board with its name lettered 22 px or more: a board is never cut by the frame or left blank. */
export function drawGate(g: G, s: Coast, r: Ramp, t: number, open: number, stuck: number, frame: Frame, shown = 1): void {
  const x = r.gate;
  const y = rampY(r, x) - 22;
  const px = x + 16;
  g.fillStyle = lit(s, s.deck);
  g.fillRect(x - 28, y - 44, 44, 44);
  g.fillStyle = mix(lit(s, s.glass), '#ffffff', 0.35);
  g.fillRect(x - 23, y - 38, 34, 12);
  g.fillStyle = lit(s, s.deckLo);
  g.fillRect(x - 32, y - 49, 52, 6);
  // The board with its name, on a post from the booth's roof.
  setFont(g, 22, 800, 1);
  const tw = g.measureText(r.label).width + 22;
  const by = y - 90;
  const margin = Math.min(px - tw - frame.x0, frame.x1 - px, by - frame.y0, frame.y1 - by - 32) * frame.zoom;
  const sign = shown * clamp((22 * frame.zoom - 16) / 6) * clamp(margin / 10);
  if (sign > 0.01) {
    g.save();
    g.globalAlpha *= sign;
    g.fillStyle = lit(s, s.deckLo);
    g.fillRect(px - 14, by + 30, 3, y - 49 - by - 30);
    g.fillStyle = lit(s, '#1f3a6e');
    g.beginPath();
    g.roundRect(px - tw, by, tw, 32, 6);
    g.fill();
    g.strokeStyle = withAlpha('#ffffff', 0.8);
    g.lineWidth = 1.6;
    g.beginPath();
    g.roundRect(px - tw + 3, by + 3, tw - 6, 26, 4);
    g.stroke();
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(r.label, px - tw / 2, by + 17);
    g.restore();
  }
  // A red light on the booth flashes while it's stuck.
  if (stuck > 0.02) {
    const on = Math.sin(t * 10) > 0 ? 1 : 0.25;
    g.fillStyle = withAlpha('#ff4d5e', clamp(stuck) * on);
    g.beginPath();
    g.arc(x - 6, y - 53, 5.5, 0, TAU);
    g.fill();
    drawGlow(g, '#ff4d5e', x - 6, y - 53, 34, 0.85 * stuck * on);
  }
  // The arm.
  const jiggle = stuck * 0.08 * Math.sin(t * 23);
  g.save();
  g.translate(px, y - 16);
  g.rotate(-(open * 1.1) + jiggle);
  g.fillStyle = '#fff3e6';
  g.fillRect(0, -3.5, 80, 7);
  g.fillStyle = '#e8394d';
  for (let k = 0; k < 80; k += 18) g.fillRect(k, -3.5, 9, 7);
  g.restore();
}

// --- The road and the ground in front of it ---------------------------------------------------------------------------------

/** The road over [x0, x1], Rush Hour's raised road tiled along the coast. */
export function drawCoastRoad(g: G, s: Coast, x0: number, x1: number): void {
  for (let k = Math.floor(x0 / W); k * W < x1; k++) {
    g.save();
    g.translate(k * W, 0);
    g.beginPath();
    g.rect(0, -2000, W, 4000);
    g.clip();
    Rd.drawRoad(g, s, k * W);
    g.restore();
  }
}

/** The promenade's wall under the road, seen between its pillars: stone courses in the road's shadow. Drawn before the
 *  road. */
export function drawSeaWall(g: G, s: Coast, x0: number, x1: number): void {
  const top = ROAD.base - 4;
  g.fillStyle = mix(lit(s, s.deckLo), s.shade, 0.35);
  g.fillRect(x0, top, x1 - x0, DEEP - top);
  g.strokeStyle = withAlpha(s.shade, 0.3);
  g.lineWidth = 1.2;
  g.beginPath();
  for (let y = top + 14, r = 0; y < GROUND; y += 15, r++) {
    g.moveTo(x0, y);
    g.lineTo(x1, y);
    for (let x = Math.floor(x0 / 46) * 46 + (r % 2) * 23; x < x1; x += 46) {
      g.moveTo(x, y - 15);
      g.lineTo(x, y);
    }
  }
  g.stroke();
  const sh = g.createLinearGradient(0, top, 0, top + 40);
  sh.addColorStop(0, withAlpha(s.shade, 0.55));
  sh.addColorStop(1, withAlpha(s.shade, 0));
  g.fillStyle = sh;
  g.fillRect(x0, top, x1 - x0, 40);
}

/** A steel plate bolted onto the pillar at `x`: `on` 0..1 as it's lifted into place, `bolts` 0..4 of its bolts in. */
export function drawPlate(g: G, s: Coast, x: number, on: number, bolts: number): void {
  if (on <= 0.01) return;
  const y = 604 + (1 - easeOut(clamp(on))) * 30;
  g.save();
  g.globalAlpha *= clamp(on * 3);
  g.fillStyle = lit(s, '#9aa6b8');
  g.fillRect(x - 21, y, 42, 46);
  g.fillStyle = withAlpha(s.rim, 0.5);
  g.fillRect(x - 21, y, 42, 2);
  g.fillStyle = withAlpha(s.shade, 0.25);
  g.fillRect(x + 15, y, 6, 46);
  for (const [k, [bx, by]] of [[-14, 7], [14, 7], [-14, 39], [14, 39]].entries()) {
    const inn = clamp(bolts - k);
    g.fillStyle = lit(s, inn > 0.5 ? '#e9edf6' : '#6a7486');
    g.beginPath();
    g.arc(x + bx, y + by, 3.2, 0, TAU);
    g.fill();
    if (inn > 0 && inn < 1) drawGlow(g, '#fff1c4', x + bx, y + by, 10, 0.6 * (1 - inn));
  }
  g.restore();
}

const groundY = (x: number) => GROUND - 28 - 5 * Math.sin(x * 0.006 + 0.8) - 2.5 * Math.sin(x * 0.021);

/** The lawn in front of the road, where people stand, down past the stage's bottom edge. */
export function drawLawn(g: G, s: Coast, x0: number, x1: number): void {
  g.fillStyle = lit(s, s.meadow);
  g.beginPath();
  g.moveTo(x0, DEEP);
  for (let x = x0; x <= x1 + 10; x += 10) g.lineTo(x, groundY(x));
  g.lineTo(x1 + 10, DEEP);
  g.closePath();
  g.fill();
  g.fillStyle = withAlpha(s.rim, 0.22);
  for (let x = x0; x <= x1; x += 10) g.fillRect(x, groundY(x), 10, 2);
  // A paved path along it.
  g.fillStyle = lit(s, mix(s.deck, s.meadow, 0.45));
  g.fillRect(x0, GROUND + 6, x1 - x0, 14);
  g.fillStyle = withAlpha(s.rim, 0.2);
  g.fillRect(x0, GROUND + 6, x1 - x0, 1.5);
}

// --- Things that come and go ----------------------------------------------------------------------------------------------

/** A broom in the hands of an Ep 2 builder standing at (x, y) at scale k, facing `face`, its head swept back and forth
 *  on the ground in front of them (`sweep` −1..1). Drawn before the builder, so the handle runs behind the body. */
export function drawBroom(g: G, s: Coast, x: number, y: number, k: number, face: 1 | -1, sweep: number, wide = 1): void {
  const hx = (13 * wide + 13 + 7 * sweep) * face;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.strokeStyle = lit(s, '#8a5a3c');
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(4 * face, -26);
  g.lineTo(hx, -6);
  g.stroke();
  // The bristles: a fan splayed on the ground.
  g.fillStyle = lit(s, '#d9b45a');
  g.beginPath();
  g.moveTo(hx - 3, -7);
  g.lineTo(hx + 3, -7);
  g.lineTo(hx + 8 * face + 2, 0);
  g.lineTo(hx - 8 * face - 2, 0);
  g.closePath();
  g.fill();
  g.fillStyle = lit(s, '#a8823a');
  g.fillRect(hx - 4, -8, 8, 2.4);
  g.restore();
}

/** Where the promenade's rail opens for a row of parked cars: the rail is painted out over [x0, x1], with a bollard at
 *  each end. Drawn after the road. */
export function drawBay(g: G, s: Coast, x0: number, x1: number): void {
  g.fillStyle = lit(s, mix(s.deck, s.sand, 0.4));
  g.fillRect(x0, ROAD.rail - 11, x1 - x0, 11);
  for (const x of [x0, x1]) {
    g.fillStyle = s.deckLo;
    g.fillRect(x - 3, ROAD.rail - 14, 6, 15);
    g.fillStyle = withAlpha(s.rim, 0.5);
    g.fillRect(x - 3, ROAD.rail - 14, 6, 2);
  }
}

/** A gull standing at (x, y), wings folded, or flapping as it lands (`flap` 0..1). */
export function drawGull(g: G, s: Coast, x: number, y: number, k: number, t: number, flap: number, face: 1 | -1 = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(k * face, k);
  g.fillStyle = lit(s, '#f6f7fb');
  g.beginPath();
  g.ellipse(0, -9, 10, 6, -0.1, 0, TAU);
  g.fill();
  g.beginPath();
  g.arc(8, -16, 4.6, 0, TAU);
  g.fill();
  g.fillStyle = lit(s, '#f2b134');
  g.beginPath();
  g.moveTo(12, -16.5);
  g.lineTo(18, -15);
  g.lineTo(12, -14);
  g.closePath();
  g.fill();
  g.fillStyle = '#15122a';
  g.beginPath();
  g.arc(9.6, -17.2, 1.1, 0, TAU);
  g.fill();
  // The wing: folded along the back, or raised and beating.
  g.fillStyle = lit(s, '#9aa3b8');
  g.save();
  g.translate(-2, -12);
  g.rotate(-flap * (0.9 + 0.5 * Math.sin(t * 22)));
  g.beginPath();
  g.ellipse(-5, 0, 10, 3.6, -0.15, 0, TAU);
  g.fill();
  g.fillStyle = lit(s, '#3a3c4a');
  g.beginPath();
  g.ellipse(-13, 0.6, 3.2, 2.2, -0.15, 0, TAU);
  g.fill();
  g.restore();
  g.strokeStyle = lit(s, '#f2b134');
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-1, -4);
  g.lineTo(-1, 0);
  g.moveTo(2, -4);
  g.lineTo(2, 0);
  g.stroke();
  g.restore();
}

/** A long black sedan facing right, its wheels at (x, y): a driver in a dark suit, white collar and `tie` at the window.
 *  About 92 px long at k = 1. */
export function drawSedan(g: G, s: Coast, x: number, y: number, k: number, skin: string, lights: number, tie = '#7a2a3a'): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = 'rgba(6, 4, 24, 0.3)';
  g.beginPath();
  g.ellipse(0, 1, 46, 4, 0, 0, TAU);
  g.fill();
  const body = '#15151e';
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(-46, -26, 92, 20, [6, 10, 5, 5]);
  g.moveTo(-28, -25);
  g.lineTo(-18, -42);
  g.lineTo(18, -42);
  g.lineTo(30, -25);
  g.closePath();
  g.fill();
  // Chrome along the side, and the light on the roof.
  g.fillStyle = withAlpha(s.rim, 0.7);
  g.fillRect(-44, -15, 88, 1.6);
  g.fillRect(-18, -42, 36, 1.4);
  // The windows, and the driver: a dark suit, a white collar, a tie.
  g.fillStyle = mix(s.glass, '#0b0d24', 0.35);
  g.beginPath();
  g.moveTo(-24, -26);
  g.lineTo(-16, -39);
  g.lineTo(-1, -39);
  g.lineTo(-1, -26);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(2, -26);
  g.lineTo(2, -39);
  g.lineTo(16, -39);
  g.lineTo(26, -26);
  g.closePath();
  g.fill();
  g.save();
  g.beginPath();
  g.rect(2, -39, 24, 13);
  g.clip();
  g.fillStyle = '#23263a';
  g.beginPath();
  g.roundRect(5, -30, 16, 8, 3);
  g.fill();
  g.fillStyle = '#f4f4f0';
  g.beginPath();
  g.moveTo(10, -30);
  g.lineTo(13, -26);
  g.lineTo(16, -30);
  g.closePath();
  g.fill();
  g.fillStyle = tie;
  g.fillRect(12.4, -29, 1.4, 4);
  g.fillStyle = skin;
  g.beginPath();
  g.arc(13, -34, 4.4, 0, TAU);
  g.fill();
  g.fillStyle = '#0b0d24';
  g.fillRect(14, -35.5, 3.4, 1.6);
  g.restore();
  for (const wx of [-28, 28]) {
    g.fillStyle = '#0c0c12';
    g.beginPath();
    g.arc(wx, -6, 8, 0, TAU);
    g.fill();
    g.fillStyle = '#b8bccb';
    g.beginPath();
    g.arc(wx, -6, 3, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#fff1c4';
  g.fillRect(43, -22, 3, 5);
  if (lights > 0.02) drawGlow(g, '#fff1c4', 50, -19, 20, 0.6 * lights);
  g.fillStyle = '#b8323f';
  g.fillRect(-46, -22, 3, 5);
  g.restore();
}

/** A coin marked TRUMP on both faces: silver, giving off no light (gold is the series' light), `r` in radius, turned
 *  over by `angle` (0 face on). As it turns, its face narrows and its milled edge shows on the side turned to the viewer,
 *  so even edge on it reads as a coin, never a bare stroke. */
export function drawTrumpCoin(g: G, x: number, y: number, r: number, angle = 0): void {
  const face = Math.max(0.06, Math.abs(Math.cos(angle)));
  const edge = r * 0.18 * Math.abs(Math.sin(angle)) * Math.sign(Math.sin(2 * angle));
  g.save();
  g.translate(x, y);
  if (Math.abs(edge) > 0.5) {
    g.save();
    g.beginPath();
    g.ellipse(0, edge / 2, r, r * face, 0, 0, TAU);
    g.rect(-r, -Math.abs(edge) / 2, 2 * r, Math.abs(edge));
    g.fillStyle = '#7a839f';
    g.fill();
    g.clip();
    g.strokeStyle = '#5d6582';
    g.lineWidth = r * 0.04;
    g.beginPath();
    for (let k = 1; k < 16; k++) {
      const gx = r * Math.cos((Math.PI * k) / 16);
      g.moveTo(gx, -r);
      g.lineTo(gx, r);
    }
    g.stroke();
    g.restore();
  }
  g.translate(0, -edge / 2);
  g.scale(1, face);
  g.fillStyle = '#8e97b0';
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.fillStyle = '#eef1f8';
  g.beginPath();
  g.arc(0, 0, r * 0.86, 0, TAU);
  g.fill();
  g.strokeStyle = '#c3c9da';
  g.lineWidth = r * 0.05;
  g.beginPath();
  g.arc(0, 0, r * 0.74, 0, TAU);
  g.stroke();
  setFont(g, r * 0.5, 900, 0.5);
  g.fillStyle = '#1f2a5a';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('TRUMP', 0, r * 0.04);
  g.restore();
}

// --- Fireworks --------------------------------------------------------------------------------------------------------------

let glyphCache: { text: string; size: number; ready: boolean; pts: { x: number; y: number }[] } | null = null;

/** Points on a grid that fall inside `text` set large, centred on (0, 0): where a burst's sparks settle to spell it. */
function glyphPoints(text: string, size: number): { x: number; y: number }[] {
  const ready = typeof document !== 'undefined' && document.fonts?.check(`900 ${size}px Outfit`) === true;
  if (glyphCache && glyphCache.text === text && glyphCache.size === size && (glyphCache.ready || !ready)) return glyphCache.pts;
  const c = document.createElement('canvas');
  const w = Math.ceil(size * text.length * 0.75);
  const h = Math.ceil(size * 1.3);
  c.width = w;
  c.height = h;
  const cg = c.getContext('2d')!;
  setFont(cg, size, 900, 0);
  cg.textAlign = 'center';
  cg.textBaseline = 'middle';
  cg.fillStyle = '#fff';
  cg.fillText(text, w / 2, h / 2);
  const data = cg.getImageData(0, 0, w, h).data;
  const pts: { x: number; y: number }[] = [];
  const step = Math.max(4, Math.round(size / 18));
  for (let y = 0; y < h; y += step) for (let x = 0; x < w; x += step) if (data[(y * w + x) * 4 + 3] > 128) pts.push({ x: x - w / 2, y: y - h / 2 });
  glyphCache = { text, size, ready, pts };
  return pts;
}

/** A firework launched at `t0` from (x, base): it climbs to (x, y), and at the top bursts into a ring of sparks and, if
 *  given, `text` spelled in light that holds a moment, then drifts down and fades. */
export function drawFirework(g: G, t: number, t0: number, x: number, base: number, y: number, text = '', size = 120, color = '#ffd166'): void {
  const climb = 1.1;
  const u = t - t0;
  if (u < 0) return;
  if (u < climb) {
    // The rocket's trail of sparks.
    const p = easeOut(u / climb);
    const ry = lerp(base, y, p);
    for (let k = 0; k < 10; k++) {
      const ty = ry + k * 7;
      if (ty > base) break;
      g.fillStyle = withAlpha(GOLD_HI, 0.9 * (1 - k / 10));
      g.beginPath();
      g.arc(x + Math.sin(k * 1.7 + u * 20) * 1.2, ty, 2.2 - k * 0.15, 0, TAU);
      g.fill();
    }
    drawLightGlow(g, x, ry, 16, 0.6);
    return;
  }
  const b = u - climb;
  const life = text ? 3.6 : 2.2;
  if (b > life) return;
  const fade = 1 - clamp((b - (life - 0.9)) / 0.9);
  const fall = b * b * 9;
  // The flash, in the series' gold light: nothing gives off white light.
  if (b < 0.35) drawLightGlow(g, x, y, 160 * (1 - b / 0.35) + 40, 0.6 * (1 - b / 0.35));
  // The ring.
  for (let k = 0; k < 40; k++) {
    const a = (k / 40) * TAU + hash(k * 1.3) * 0.1;
    const sp = 120 + hash(k * 2.9) * 70;
    const d = sp * easeOut(clamp(b / 0.9));
    const px = x + Math.cos(a) * d;
    const py = y + Math.sin(a) * d + fall;
    const c = k % 3 === 0 ? GOLD_HI : k % 3 === 1 ? color : GOLD;
    g.fillStyle = withAlpha(c, 0.9 * fade * (0.6 + 0.4 * Math.sin(b * 30 + k)));
    g.beginPath();
    g.arc(px, py, 2, 0, TAU);
    g.fill();
  }
  if (!text) return;
  // The figure: sparks fly from the burst to their places in the letters, hold, then drift down.
  const pts = glyphPoints(text, size);
  const settle = easeOut(clamp(b / 0.55));
  drawLightGlow(g, x, y, size * 1.4, 0.35 * fade * settle);
  for (const [i, p] of pts.entries()) {
    const jx = (hash(i * 1.9) - 0.5) * 30 * (1 - settle);
    const jy = (hash(i * 2.7) - 0.5) * 30 * (1 - settle);
    const px = x + p.x * settle + jx;
    const py = y + p.y * settle + jy + fall * 0.25;
    const tw = 0.75 + 0.25 * Math.sin(b * 18 + i * 2.1);
    g.fillStyle = withAlpha(i % 7 === 0 ? GOLD_HI : color, fade * tw);
    g.beginPath();
    g.arc(px, py, size / 40, 0, TAU);
    g.fill();
  }
}
