// Ep 5, Wall Street Moves In: its world. A financial district through one year, April to December 2025. We look across
// the series' raised road (Rush Hour's, on its pillars at second-storey height) at the far side of a street: the
// district's old stone bank tower, JPMORGAN carved into its stone, with its garage and the film's only ramp; a row of
// four buildings to let; and NASDAQ's glass tower, its ticker band always running, its name never lit. Under the road
// run the street (where Ep 4's black sedans stay parked) and, on our side, a pavement with lamp posts and a café. One
// rule: a name lights when its tenant moves in, by buying SOL or by using the road, and what arrives stays (the lit
// names, the vault stacks). Gold is only ever light; names are plain text in cream. Everything is drawn in world space
// over any span, so the camera can take in the whole street.

import { clamp, easeInOut, easeOut, hash, lerp, setFont } from '../../engine/kit.ts';
import { drawGlow, drawLightGlow, withAlpha } from '../../history/toon.ts';
import * as Rd from '../rushHour/world.ts';
import * as Tp from '../theTop/world.ts';

type G = CanvasRenderingContext2D;
const W = 1280;
const H = 720;
const TAU = Math.PI * 2;
export const { mix, ROAD, drawCar, drawBot } = Rd;
const CREAM = '#fff3df';
const SOL_FACE = '#8f7cff';
const SOL_RIM = '#4b36a8';
const SOL_RING = '#c4b8ff';

// --- The light ---------------------------------------------------------------------------------------------------------------

/** One moment of the year on the street: the road's colours (Rush Hour's Sky) and the district's. */
export interface Street extends Rd.Sky {
  /** Limestone (the bank, the columned hall) and its shade. */
  stone: string;
  stoneLo: string;
  /** DeFi Development's brick, Upexi's, and Forward Industries' grey stone. */
  brick: string;
  brick2: string;
  granite: string;
  /** NASDAQ's glass, catching the sky, and its shade. */
  tower: string;
  towerLo: string;
  /** The district beyond, in the haze. */
  skyline: string;
  pave: string;
  paveLo: string;
  /** A lit window's light, and glass with nothing lit behind it. */
  window: string;
  dark: string;
  /** What built things fall toward in shadow, and how far (night). */
  shade: string;
  dim: number;
  /** The street's wet sheen, 0..1. */
  wet: number;
  /** Snow lying on ledges, roofs and cars, 0..1. */
  cover: number;
  snow: string;
}

const RAIN: Street = {
  top: '#3f4a5e', mid: '#66728a', low: '#a3acbb', sun: '#f2f4f8', sunX: 900, sunY: 120, sunR: 0, stars: 0, cloud: '#7c8698',
  far: '#7c8496', hill: '#6a7284', near: '#5a6274', ground: '#4c5466', deck: '#c3c7d0', deckLo: '#959aa6', asphalt: '#363b48',
  line: '#d8dbe2', rim: '#e4e8f0', glass: '#a9b6c8', glassLo: '#5f6f88', lit: 0.45,
  stone: '#bab3a3', stoneLo: '#8f897d', brick: '#8e5446', brick2: '#9c6a4c', granite: '#858a96', tower: '#7a8ca2',
  towerLo: '#4d5d76', skyline: '#8a92a3', pave: '#8f9199', paveLo: '#6c6f79', window: '#ffd38a', dark: '#2a303f',
  shade: '#1a2030', dim: 0.16, wet: 0.85, cover: 0, snow: '#eef2fa',
};
/** A bright May morning: warm sun on stone and pavement, a warm haze low in the sky, shadows in warm plum. */
const MAY: Street = {
  top: '#3a7fd4', mid: '#8fc3ea', low: '#ffe6c4', sun: '#fff3d0', sunX: 1500, sunY: 96, sunR: 34, stars: 0, cloud: '#fff6e6',
  far: '#c4c8d4', hill: '#b0b4c4', near: '#9c9cb2', ground: '#8c8aa2', deck: '#fbf0dc', deckLo: '#dcc6a4', asphalt: '#625a62',
  line: '#fff4dc', rim: '#fff6e4', glass: '#a6cbe4', glassLo: '#6680a6', lit: 0,
  stone: '#f9e6c4', stoneLo: '#dabb92', brick: '#cf6c4c', brick2: '#da945a', granite: '#d6c8b6', tower: '#9ccbea',
  towerLo: '#c9b4bc', skyline: '#d2d0d2', pave: '#f6e2bc', paveLo: '#dcbc90', window: '#ffe9b0', dark: '#5a4a5e',
  shade: '#7a5a72', dim: 0, wet: 0, cover: 0, snow: '#ffffff',
};
const GOLDEN: Street = {
  top: '#38457e', mid: '#d48a68', low: '#ffcf8c', sun: '#ffe7a8', sunX: -260, sunY: 300, sunR: 46, stars: 0, cloud: '#ffc79a',
  far: '#c49a8a', hill: '#a47c7a', near: '#8a6672', ground: '#76586a', deck: '#f6d8b8', deckLo: '#c8a086', asphalt: '#4a3e50',
  line: '#ffe6c4', rim: '#ffdcaa', glass: '#e8b49a', glassLo: '#8a6070', lit: 0.3,
  stone: '#f2cb9c', stoneLo: '#bb8f6e', brick: '#cc6c4c', brick2: '#d68c58', granite: '#cda68c', tower: '#eaa97c',
  towerLo: '#8c6878', skyline: '#c99d8c', pave: '#e2c2a2', paveLo: '#b8987f', window: '#ffd38a', dark: '#4c3a4c',
  shade: '#3a2840', dim: 0.06, wet: 0, cover: 0, snow: '#fff4e8',
};
const STORM: Street = {
  top: '#05081e', mid: '#111744', low: '#26285c', sun: '#eef2ff', sunX: 900, sunY: 100, sunR: 0, stars: 0, cloud: '#1a1e48',
  far: '#1a1f48', hill: '#141940', near: '#101438', ground: '#0e1234', deck: '#4b5088', deckLo: '#363a6b', asphalt: '#181b3a',
  line: '#8f92c6', rim: '#9f9cff', glass: '#26386a', glassLo: '#141c40', lit: 1,
  stone: '#4e5278', stoneLo: '#363a5c', brick: '#4e3a5a', brick2: '#54435c', granite: '#46496c', tower: '#27305e',
  towerLo: '#161b3e', skyline: '#1b2150', pave: '#2e3258', paveLo: '#22264a', window: '#ffd27a', dark: '#11152c',
  shade: '#060a24', dim: 0.3, wet: 1, cover: 0, snow: '#cdd8f2',
};
const COLD: Street = {
  top: '#2a3754', mid: '#506282', low: '#8796b0', sun: '#eef2ff', sunX: 900, sunY: 100, sunR: 0, stars: 0, cloud: '#5e6c88',
  far: '#5e6a86', hill: '#4e5a76', near: '#424d68', ground: '#38425c', deck: '#9aa2bc', deckLo: '#747c98', asphalt: '#2a3046',
  line: '#c8cde0', rim: '#c9d4f0', glass: '#7486a6', glassLo: '#3e4a68', lit: 0.75,
  stone: '#8a90a4', stoneLo: '#676d82', brick: '#6c4a54', brick2: '#705c60', granite: '#6c7288', tower: '#5a6e92',
  towerLo: '#38486a', skyline: '#5c6a88', pave: '#5c6278', paveLo: '#474c62', window: '#ffd38a', dark: '#20283e',
  shade: '#121830', dim: 0.2, wet: 0.9, cover: 0, snow: '#e6ecfa',
};
const DECEMBER: Street = {
  top: '#070e2a', mid: '#182452', low: '#3a467c', sun: '#eef2ff', sunX: 1640, sunY: 40, sunR: 0, stars: 0.35, cloud: '#1d2756',
  far: '#202c5a', hill: '#1a244e', near: '#141e44', ground: '#10183c', deck: '#6a7098', deckLo: '#4a5078', asphalt: '#1d2140',
  line: '#a8acd0', rim: '#bcc6ff', glass: '#2b3f72', glassLo: '#16204a', lit: 1,
  stone: '#5c628a', stoneLo: '#434870', brick: '#5c3f5a', brick2: '#604c60', granite: '#52587c', tower: '#2a386a',
  towerLo: '#18224a', skyline: '#212e5c', pave: '#3a4068', paveLo: '#2c3258', window: '#ffd27a', dark: '#141a36',
  shade: '#0a0f2a', dim: 0.24, wet: 0.3, cover: 1, snow: '#e4eafa',
};

const LIGHTS: readonly Street[] = [RAIN, MAY, GOLDEN, STORM, COLD, DECEMBER];
/** The year's moments, as points `streetAt` takes. */
export const LIGHT = { rain: 0, may: 1, golden: 2, storm: 3, cold: 4, december: 5 } as const;

export function streetAt(d: number): Street {
  const i = clamp(Math.floor(d), 0, LIGHTS.length - 2);
  return mixLights(i, i + 1, clamp(d - i));
}

/** The street `p` of the way from one of the year's moments to any other (LIGHT), straight across. */
export function mixLights(from: number, to: number, p: number): Street {
  const a = LIGHTS[from];
  const b = LIGHTS[to];
  const out: Record<string, string | number> = {};
  for (const k of Object.keys(a) as (keyof Street)[]) {
    const va = a[k];
    const vb = b[k];
    out[k] = typeof va === 'number' ? lerp(va, vb as number, p) : mix(va, vb as string, p);
  }
  return out as unknown as Street;
}

/** A built thing's colour in this light. */
export const lit = (s: Street, c: string) => mix(c, s.shade, s.dim);

/** Ep 4's helpers read the season as a Coast; the street fills in what a coast has that it doesn't. */
const coastOf = (s: Street): Tp.Coast => ({
  ...s, moon: 0, snowLo: s.snow, pine: s.far, meadow: s.ground, leaf: s.far, leaves: 0, sea: s.low, seaLo: s.mid, foam: s.rim,
  sand: s.pave, sandLo: s.paveLo, shore: s.far, wall: s.stone, neon: 0, beach: 0,
});

// --- Layout --------------------------------------------------------------------------------------------------------------------

/** Where the far side's buildings stand; the far kerb; the street's two lanes (where wheels touch); our kerb; and where
 *  people on our pavement stand. */
export const FOOT = 700;
export const KERB = 712;
export const LANE = { far: 738, near: 766 } as const;
export const NEAR_KERB = 776;
export const PAVE_Y = 806;
/** The world runs this far below the stage, and the sky this far up, for the camera's lowest and widest shots. */
const DEEP = 1500;
const SKY_TOP = -1500;
/** The street's buildings span this, and the camera keeps to the world around it. */
export const SPAN = { x0: 0, x1: 2070 } as const;

/** A rectangle in the world. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export type Tenant = 'defi' | 'upexi' | 'forward' | 'funds';
export type Bld = 'jpm' | Tenant | 'nasdaq';

/** Each building: its frontage, its roof, its name (lines centred on `nx`, at baselines `ny`), its door on the ground
 *  floor under the road, and for the treasuries the vault window above the road (vacant, it shows FOR LEASE). */
export interface Facade {
  x0: number;
  x1: number;
  top: number;
  name: readonly string[];
  nx: number;
  ny: readonly number[];
  door: Box;
  vault?: Box;
  /** The window that shows FOR LEASE while it's vacant (the vault window, or the hall's middle window). */
  lease?: Box;
}

export const NAME_SIZE = 38;
const NAME_LINE = 42;
const VAULT_Y = 356;
const VAULT_H = 124;
const DOOR_H = 84;

export const F: Record<Bld, Facade> = {
  // JPMorgan's block stands high enough that its cornice is above the corner's mark at the hook's end.
  jpm: {
    x0: 0, x1: 480, top: 268, name: ['JPMORGAN'], nx: 240, ny: [470],
    door: { x: 58, y: FOOT - 82, w: 116, h: 82 },
  },
  // The three treasuries stand tall enough that their cornices are out past the top of every wide shot, so the corner
  // sits on their plain walls, never on a roofline.
  defi: {
    x0: 500, x1: 800, top: 150, name: ['DEFI', 'DEVELOPMENT'], nx: 650, ny: [296, 296 + NAME_LINE],
    door: { x: 690, y: FOOT - DOOR_H, w: 46, h: DOOR_H },
    vault: { x: 594, y: VAULT_Y, w: 112, h: VAULT_H },
  },
  upexi: {
    x0: 820, x1: 1030, top: 150, name: ['UPEXI'], nx: 925, ny: [330],
    door: { x: 944, y: FOOT - DOOR_H, w: 46, h: DOOR_H },
    vault: { x: 873, y: VAULT_Y, w: 104, h: VAULT_H },
  },
  forward: {
    x0: 1050, x1: 1470, top: 150, name: ['FORWARD', 'INDUSTRIES'], nx: 1260, ny: [296, 296 + NAME_LINE],
    door: { x: 1278, y: FOOT - 90, w: 66, h: 90 },
    vault: { x: 1198, y: VAULT_Y, w: 124, h: VAULT_H },
  },
  funds: {
    x0: 1490, x1: 1790, top: 222, name: ['SOL FUNDS'], nx: 1640, ny: [334],
    door: { x: 1612, y: FOOT - DOOR_H, w: 56, h: DOOR_H },
  },
  nasdaq: {
    x0: 1810, x1: 2070, top: -220, name: ['NASDAQ'], nx: 1940, ny: [398],
    door: { x: 1912, y: FOOT - 84, w: 56, h: 84 },
  },
};
F.defi.lease = F.defi.vault;
F.upexi.lease = F.upexi.vault;
F.forward.lease = F.forward.vault;
/** The columned hall's middle bay, between its two middle columns, above the road. */
F.funds.lease = { x: 1606, y: 362, w: 68, h: 104 };

/** JPMorgan's tower over its base block, and the crown on it. */
const JPM_TOWER = { x0: 106, x1: 374, top: -40 } as const;
/** NASDAQ's podium band with its name, and the ticker band under it. */
const NQ_BAND = { y: 356, h: 54 } as const;
const NQ_TICKER = { y: 420, h: 34 } as const;

/** The film's only ramp: from JPMorgan's garage across the street's near lane, up in front of the bank to the road's
 *  near lane. Its surface at x, where wheels on it touch. */
export const RAMP = { x0: 168, x1: 566 } as const;
export const rampY = (x: number) => lerp(LANE.near, ROAD.near, easeInOut(clamp((x - RAMP.x0) / (RAMP.x1 - RAMP.x0))));

/** The lamp posts along our kerb, each in front of a pillar so it hides nothing the pillar doesn't. */
export const LAMPS = [600, 1200, 1800] as const;
/** The café terrace on our pavement, in front of NASDAQ: its round tables (their tops at `top`, their feet and the
 *  chairs' on the `floor`), open to the street. */
export const CAFE = { x0: 1838, x1: 2066, top: 760, floor: 810, tables: [1890, 2010] } as const;

// --- The sky and the district beyond ------------------------------------------------------------------------------------------

const STARS = Array.from({ length: 360 }, (_, i) => ({ x: lerp(-1400, 3400, hash(i * 3 + 1)), y: lerp(SKY_TOP + 300, 300, hash(i * 3 + 2)), r: 0.7 + hash(i * 3 + 3) * 1.2 }));
const CLOUDS = Array.from({ length: 16 }, (_, i) => ({ x: -1300 + i * 330 + hash(i * 1.7) * 160, y: -260 + hash(i * 2.9) * 300, w: 260 + hash(i * 4.1) * 260 }));

/** The sky over [x0, x1]: its colours down behind the buildings, stars on a clear night, the sun or the moon, and clouds,
 *  heavy (`storm` 0..1) or light. `flash` 0..1 is lightning lighting it from inside the clouds. */
export function drawSky(g: G, s: Street, t: number, x0: number, x1: number, storm: number, flash: number): void {
  const lg = g.createLinearGradient(0, -500, 0, FOOT);
  lg.addColorStop(0, s.top);
  lg.addColorStop(0.55, s.mid);
  lg.addColorStop(1, s.low);
  g.fillStyle = s.top;
  g.fillRect(x0, SKY_TOP, x1 - x0, 1001);
  g.fillStyle = lg;
  g.fillRect(x0, -500, x1 - x0, FOOT + 520);
  if (s.stars > 0.01) {
    g.fillStyle = '#eef0ff';
    for (const [i, st] of STARS.entries()) {
      if (st.x < x0 || st.x > x1) continue;
      g.globalAlpha = s.stars * (0.45 + 0.35 * Math.sin(t * 1.3 + i));
      g.fillRect(st.x, st.y, st.r * 1.6, st.r * 1.6);
    }
    g.globalAlpha = 1;
  }
  if (s.sunR > 0.5) {
    drawGlow(g, s.sun, s.sunX, s.sunY, s.sunR * 7, 0.5);
    g.fillStyle = s.sun;
    g.beginPath();
    g.arc(s.sunX, s.sunY, s.sunR, 0, TAU);
    g.fill();
  }
  // Clouds: long flat banks drifting slowly right; in a storm they thicken and darken, and lightning lights their bellies.
  const n = Math.round(lerp(8, 16, storm));
  for (let i = 0; i < n; i++) {
    const c = CLOUDS[i];
    const span = 5000;
    const x = ((((c.x + t * (6 + 14 * storm) + 1400) % span) + span) % span) - 1400;
    if (x + c.w < x0 || x - c.w > x1) continue;
    const y = c.y + storm * 60;
    const col = mix(s.cloud, '#dfe4ff', flash * 0.8);
    cloudBank(g, x, y, c.w * (1 + 0.4 * storm), col, mix(col, s.top, 0.35), i);
  }
  // Lightning lights the whole sky white behind everything standing in it.
  if (flash > 0.01) {
    g.fillStyle = withAlpha('#e4e8ff', 0.8 * flash);
    g.fillRect(x0, SKY_TOP, x1 - x0, FOOT - SKY_TOP);
  }
}

/** Scud: torn, flat storm cloud racing low over the rooftops on the wind, in three layers, the nearest highest and
 *  fastest (`a` 0..1 how much of it); lightning (`flash`) lights it from inside. It passes behind the street's
 *  buildings and in front of the district beyond. */
const SCUD = [0, 1, 2].flatMap((layer) =>
  Array.from({ length: 8 }, (_, i) => ({ layer, x: i * 560 + hash(layer * 31 + i * 3.7) * 260, w: 300 + hash(layer * 17 + i * 5.3) * 280 })),
);
const SCUD_LAYERS = [
  { y: 150, h: 30, v: 190 },
  { y: 196, h: 24, v: 140 },
  { y: 232, h: 18, v: 100 },
] as const;
export function drawScud(g: G, s: Street, t: number, x0: number, x1: number, a: number, flash: number): void {
  if (a <= 0.01) return;
  const span = 8 * 560;
  g.save();
  g.globalAlpha *= a;
  for (const c of SCUD) {
    const L = SCUD_LAYERS[c.layer];
    const x = ((((c.x + t * L.v) % span) + span) % span) - 1200;
    if (x + c.w < x0 || x - c.w > x1) continue;
    const body = mix(s.cloud, '#6a70ac', 0.5 - 0.1 * c.layer);
    const y = L.y + 10 * Math.sin(c.x * 0.013);
    // Darker on top, its belly lighter with the city's glow; lightning lights it all.
    const shade = g.createLinearGradient(0, y - L.h * 0.9, 0, y + L.h / 2);
    shade.addColorStop(0, mix(mix(body, s.top, 0.35), '#dfe2ff', 0.6 * flash));
    shade.addColorStop(1, mix(mix(body, '#9aa0d8', 0.22), '#dfe2ff', 0.6 * flash));
    // A flat underside and a ragged top, with a thinner tail streaming behind it.
    g.fillStyle = shade;
    g.beginPath();
    g.roundRect(x - c.w / 2, y - L.h / 2, c.w, L.h, L.h / 2);
    g.roundRect(x - c.w * 0.85, y, c.w * 0.45, L.h * 0.45, L.h * 0.22);
    for (const [dx, rx] of [[-0.24, 0.17], [0.02 + 0.08 * hash(c.x), 0.2], [0.26, 0.13]] as const) {
      g.moveTo(x + (dx + rx) * c.w, y - L.h * 0.2);
      g.ellipse(x + dx * c.w, y - L.h * 0.2, rx * c.w, L.h * 0.62, 0, 0, TAU);
    }
    g.fill();
  }
  g.restore();
}

function cloudBank(g: G, x: number, y: number, w: number, color: string, under: string, seed: number): void {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x - w / 2, y - 18, w, 30, 15);
  for (const [dx, dy, r] of [[-0.22, -14, 0.16], [0.04 + 0.06 * hash(seed), -22, 0.2], [0.28, -10, 0.13]] as const) {
    g.moveTo(x + (dx + r) * w, y + dy);
    g.arc(x + dx * w, y + dy, r * w, 0, TAU);
  }
  g.fill();
  g.fillStyle = under;
  g.fillRect(x - w / 2 + 12, y + 4, w - 24, 8);
}

/** The district beyond the street: towers in the haze, a few windows lit at night. */
const SKYLINE = Array.from({ length: 30 }, (_, i) => {
  const w = 90 + hash(i * 3.1) * 130;
  return { x: -1100 + i * 150 + hash(i * 1.9) * 60, w, top: -40 + hash(i * 5.3) * 280 };
});
export function drawSkyline(g: G, s: Street, x0: number, x1: number): void {
  for (const [i, b] of SKYLINE.entries()) {
    if (b.x + b.w < x0 || b.x > x1) continue;
    g.fillStyle = s.skyline;
    g.fillRect(b.x, b.top, b.w, FOOT - b.top);
    // A setback on the taller ones.
    if (b.top < 120) g.fillRect(b.x + b.w * 0.2, b.top - 40, b.w * 0.6, 42);
    if (s.lit > 0.5) {
      g.fillStyle = withAlpha(s.window, 0.5 * (s.lit - 0.5) * 2);
      for (let k = 0; k < 6; k++) {
        if (hash(i * 7 + k) < 0.45) continue;
        g.fillRect(b.x + 12 + hash(i * 11 + k) * (b.w - 30), b.top + 30 + hash(i * 13 + k) * 300, 8, 10);
      }
    }
  }
  // The haze that sits on the district.
  const hz = g.createLinearGradient(0, 100, 0, FOOT);
  hz.addColorStop(0, withAlpha(s.low, 0));
  hz.addColorStop(1, withAlpha(s.low, 0.55));
  g.fillStyle = hz;
  g.fillRect(x0, 100, x1 - x0, FOOT - 100);
}

// --- The buildings -------------------------------------------------------------------------------------------------------------

/** What has moved in, at a moment: each tenant's windows lit and its name up (0..1), its FOR LEASE board still in its
 *  window (0..1), the coins in its vault (the top one still dropping in while fractional) and its door lit. */
export interface Tenancy {
  lit: number;
  name: number;
  lease: number;
  coins: number;
  door: number;
  /** Its door swung open, 0..1 (absent: shut). */
  open?: number;
}
export interface StreetLook {
  defi: Tenancy;
  upexi: Tenancy;
  forward: Tenancy;
  /** The hall's count of days of money in, on its door (0: none shown); `bare`, its wall without its upper windows. */
  funds: Tenancy & { day: number; bare: boolean };
  /** JPMorgan's carved name lit, its frieze shown (with the name cut in it), its garage open and its windows lit, 0..1. */
  jpm: { name: number; frieze: number; garage: number; lit: number };
}

/** Lettering smaller than this on screen is left off rather than drawn illegibly. */
const MIN_TEXT = 21.5;
/** A sign shows only whole: it fades out over its last EDGE px before a frame edge would slice it, so a camera move
 *  takes a name out of the frame, or brings it in, whole (no still ever reads "ELOPMENT"), and over FADE s however fast
 *  the move (`swept`). CAP is the letters' height over their size. */
const EDGE = 10;
const CAP = 0.76;
/** Something laid over the stage, in stage px, with how opaque it is: lettering treats its edges as frame edges, so none
 *  shows sliced by it. `coinsOnly` keeps out just a coin's SOL (from the corner's series mark and date, which a street
 *  sign may pass behind whole, but beside which a SOL would read as part of the mark). */
export interface Shield {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  a: number;
  coinsOnly?: boolean;
}
let shields: readonly Shield[] = [];
/** The smallest a coin's SOL is lettered at, on the stage. */
let coinText = MIN_TEXT;
/** The camera, for a sign's fade: stage px per world px, and the world point at the stage's middle. */
export interface Cam {
  zoom: number;
  focus: { x: number; y: number };
}
/** The camera at the frame being drawn (`cams[FADE_STEPS]`) and FADE_STEPS steps either side of it over FADE s, held
 *  at the ends of its shot, with the times they're at. */
export interface Sweep {
  times: readonly number[];
  cams: readonly Cam[];
}
export const FADE = 0.4;
export const FADE_STEPS = 24;
let sweep: Sweep | null = null;
/** Draws with the lettering kept out from under `covers`, and fading over the camera's moves as `moves` has them, for
 *  this drawing only; `coinMin` lets a coin's SOL, read up close earlier in the film, letter a little smaller than
 *  other lettering. */
export function shielded(covers: readonly Shield[], draw: () => void, coinMin = MIN_TEXT, moves: Sweep | null = null): void {
  shields = covers;
  coinText = coinMin;
  sweep = moves;
  try {
    draw();
  } finally {
    shields = [];
    coinText = MIN_TEXT;
    sweep = null;
  }
}
type P = { x: number; y: number };
/** How much of a sign to show, from how whole it is (`whole` of its corners on the stage) now and over the FADE s
 *  either side: through a camera move it eases out over the FADE s before the move takes it out of whole, and in over
 *  the FADE s after the move has it whole, rather than in the frame or two a fast move takes over its last EDGE px.
 *  It stands still in the world, or for one carried, its middle is at `moved` at a time. A cut ends it with its shot. */
export function swept(pts: readonly P[], whole: (pts: readonly P[]) => number, moved?: (t: number) => P): number {
  const now = whole(pts);
  if (!sweep) return now;
  const { times, cams } = sweep;
  const c = cams[FADE_STEPS];
  const here = moved?.(times[FADE_STEPS]) ?? { x: 0, y: 0 };
  const rel = pts.map((p) => ({ x: c.focus.x + (p.x - W / 2) / c.zoom - here.x, y: c.focus.y + (p.y - H / 2) / c.zoom - here.y }));
  const at = (i: number) => {
    const cam = cams[i];
    const mid = moved?.(times[i]) ?? { x: 0, y: 0 };
    return whole(rel.map((p) => ({ x: W / 2 + (p.x + mid.x - cam.focus.x) * cam.zoom, y: H / 2 + (p.y + mid.y - cam.focus.y) * cam.zoom })));
  };
  let ahead = 0;
  let behind = 0;
  for (let i = 1; i <= FADE_STEPS; i++) {
    ahead += at(FADE_STEPS + i);
    behind += at(FADE_STEPS - i);
  }
  return Math.min(now, ahead / FADE_STEPS, behind / FADE_STEPS);
}
/** How much of a sign (or, with `coin`, a coin's SOL) to show: 1 while its box (in world units, under the current
 *  transform) sits EDGE px or more inside the stage and clear of the shields over it, down to 0 at an edge or under
 *  one, a sign over a camera move as `swept` has it (a coin moves on its own, and its SOL goes with it frame by frame). */
function wholeOnStage(g: G, x0: number, y0: number, x1: number, y1: number, coin = false): number {
  const m = g.getTransform();
  const k = g.canvas.width / W;
  const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => ({ x: (m.a * x + m.c * y + m.e) / k, y: (m.b * x + m.d * y + m.f) / k }));
  const inside = (ps: readonly P[]) => clamp(Math.min(...ps.map((p) => Math.min(p.x, W - p.x, p.y, H - p.y))) / EDGE);
  let show = coin ? inside(pts) : swept(pts, inside);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const [bx0, by0, bx1, by1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  // Its clearance from each shield, negative where they overlap; a shield hides it as much as the shield is there.
  for (const s of shields) {
    if (s.coinsOnly && !coin) continue;
    const gap = Math.max(s.x0 - bx1, bx0 - s.x1, s.y0 - by1, by0 - s.y1);
    show *= 1 - s.a * (1 - clamp(gap / EDGE));
  }
  return show;
}

/** One of the street's lit names: cream, with the light around it. Each line centred on x at its baseline; a line wider
 *  than `maxW` is set condensed to fit, keeping its height. */
function litName(g: G, lines: readonly string[], x: number, ys: readonly number[], size: number, on: number, tracking = 1, maxW = Infinity): void {
  if (on <= 0.01) return;
  const px = Math.hypot(g.getTransform().a, g.getTransform().b);
  g.save();
  g.globalAlpha *= clamp(on);
  setFont(g, size, 800, tracking);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const fit = lines.map((ln) => Math.min(1, maxW / g.measureText(ln).width));
  const half = Math.max(...lines.map((ln, k) => (g.measureText(ln).width * fit[k]) / 2));
  const whole = wholeOnStage(g, x - half, Math.min(...ys) - CAP * size, x + half, Math.max(...ys));
  if (whole <= 0.01) {
    g.restore();
    return;
  }
  g.globalAlpha *= whole;
  const each = (draw: (ln: string, y: number) => void) =>
    lines.forEach((ln, k) => {
      g.save();
      g.translate(x, 0);
      g.scale(fit[k], 1);
      draw(ln, ys[k]);
      g.restore();
    });
  // The light: a warm halo behind the letters (gold is light), then the letters themselves.
  g.shadowColor = 'rgba(255, 193, 69, 0.85)';
  g.shadowBlur = size * 0.55 * px;
  g.fillStyle = CREAM;
  each((ln, y) => g.fillText(ln, 0, y));
  g.shadowBlur = 0;
  g.shadowColor = 'transparent';
  each((ln, y) => g.fillText(ln, 0, y));
  g.restore();
}

/** NASDAQ's name: lettered on its podium band and never lit, dim as JPMorgan's carved name is before December, only a
 *  little lighter than the band it's on (`band`); the ticker under it is its only light. */
function darkName(g: G, s: Street, text: string, x: number, y: number, size: number, band: string): void {
  g.save();
  setFont(g, size, 800, 2);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const half = g.measureText(text).width / 2;
  g.globalAlpha *= wholeOnStage(g, x - half, y - CAP * size, x + half, y + 2);
  g.fillStyle = withAlpha(s.shade, 0.45);
  g.fillText(text, x + 1, y + 1.5);
  g.fillStyle = mix(band, CREAM, 0.3);
  g.fillText(text, x, y);
  g.restore();
}

/** JPMorgan's name cut into its stone: shadowed letters with a lit lower edge; `on` lights them. */
function carvedName(g: G, s: Street, text: string, x: number, y: number, size: number, on: number): void {
  g.save();
  setFont(g, size, 700, 6);
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  const half = g.measureText(text).width / 2;
  g.globalAlpha *= wholeOnStage(g, x - half, y - CAP * size, x + half, y + 2);
  g.fillStyle = withAlpha(s.rim, 0.45);
  g.fillText(text, x, y + 2);
  g.fillStyle = mix(lit(s, s.stoneLo), '#1a1626', 0.45);
  g.fillText(text, x, y);
  g.restore();
  if (on > 0.01) litName(g, [text], x, [y], size, on, 6);
}

/** A window, lit warm (`on` 0..1) or dark glass catching the sky (`glint`), in its frame. */
function windowAt(g: G, s: Street, b: Box, on: number, frame: string, arch = false, glint = true): void {
  const shape = () => {
    g.beginPath();
    if (arch) g.roundRect(b.x, b.y, b.w, b.h, [b.w / 2, b.w / 2, 2, 2]);
    else g.rect(b.x, b.y, b.w, b.h);
  };
  g.fillStyle = frame;
  g.beginPath();
  if (arch) g.roundRect(b.x - 4, b.y - 4, b.w + 8, b.h + 6, [b.w / 2 + 4, b.w / 2 + 4, 2, 2]);
  else g.rect(b.x - 4, b.y - 4, b.w + 8, b.h + 6);
  g.fill();
  const glass = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h);
  glass.addColorStop(0, mix(s.dark, s.glass, 0.5));
  glass.addColorStop(1, s.dark);
  g.fillStyle = glass;
  shape();
  g.fill();
  if (on > 0.01) {
    g.save();
    g.globalAlpha *= clamp(on);
    const warm = g.createLinearGradient(0, b.y, 0, b.y + b.h);
    warm.addColorStop(0, mix(s.window, '#fff6dc', 0.35));
    warm.addColorStop(1, mix(s.window, '#e89a3a', 0.25));
    g.fillStyle = warm;
    shape();
    g.fill();
    g.restore();
  }
  // A glint of sky on dark glass.
  if (glint && on < 0.9) {
    g.save();
    shape();
    g.clip();
    g.fillStyle = withAlpha(s.rim, 0.18 * (1 - on));
    g.beginPath();
    g.moveTo(b.x + b.w * 0.15, b.y + b.h);
    g.lineTo(b.x + b.w * 0.45, b.y);
    g.lineTo(b.x + b.w * 0.62, b.y);
    g.lineTo(b.x + b.w * 0.32, b.y + b.h);
    g.closePath();
    g.fill();
    g.restore();
  }
}

/** The warm light a lit window throws into the night around it. */
function windowGlow(g: G, s: Street, b: Box, on: number): void {
  if (on <= 0.01 || s.lit <= 0.05) return;
  drawGlow(g, '#ffc46a', b.x + b.w / 2, b.y + b.h / 2, Math.max(b.w, b.h) * 1.1, 0.28 * on * s.lit);
}

/** A FOR LEASE board hung in a window, FOR over LEASE: dark, with a cream border and cream letters (left off when too
 *  small to read). It's as wide as it needs, so in the hall's narrow bay it hangs in front of the columns. */
function leaseBoard(g: G, s: Street, win: Box, a: number, zoom: number): void {
  if (a <= 0.01) return;
  const w = 96;
  const h = 68;
  const x = win.x + win.w / 2 - w / 2;
  const y = win.y + win.h * 0.52 - h / 2 + (1 - a) * 30;
  const whole = wholeOnStage(g, x, win.y + 8, x + w, y + h);
  if (whole <= 0.01) return;
  g.save();
  g.globalAlpha *= clamp(a * 2) * whole;
  // Its two cords.
  g.strokeStyle = withAlpha(s.rim, 0.5);
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(x + 10, y);
  g.lineTo(x + w / 2, win.y + 8);
  g.lineTo(x + w - 10, y);
  g.stroke();
  g.fillStyle = mix('#2c3040', s.shade, s.dim * 0.5);
  g.beginPath();
  g.roundRect(x, y, w, h, 4);
  g.fill();
  g.strokeStyle = mix(CREAM, s.shade, 0.2);
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(x + 3, y + 3, w - 6, h - 6, 3);
  g.stroke();
  // The lettering fades in, quickly, as a push brings it up past legible, rather than popping in.
  const size = 24;
  const big = clamp((size * zoom - MIN_TEXT) / 0.5);
  if (big > 0.01) {
    g.globalAlpha *= big;
    setFont(g, size, 800, 1);
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = mix(CREAM, s.shade, 0.15);
    g.fillText('FOR', x + w / 2, y + 30);
    g.fillText('LEASE', x + w / 2, y + 56);
  }
  g.restore();
}

/** A SOL coin face on, violet (gold is only ever light), `r` in radius: a ring inside its rim, and SOL on its face
 *  wherever the lettering is big enough to read on the stage (measured along its shorter side, so a coin lying flat
 *  counts its foreshortened height); smaller, the face carries no lettering. */
export function drawSolCoin(g: G, x: number, y: number, r: number, turn = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(Math.max(0.08, Math.abs(turn)), 1);
  g.fillStyle = SOL_RIM;
  g.beginPath();
  g.arc(0, r * 0.08, r, 0, TAU);
  g.fill();
  g.fillStyle = SOL_FACE;
  g.beginPath();
  g.arc(0, 0, r, 0, TAU);
  g.fill();
  g.strokeStyle = SOL_RING;
  g.lineWidth = Math.max(1.2, r * 0.07);
  g.beginPath();
  g.arc(0, 0, r * 0.88, 0, TAU);
  g.stroke();
  const size = r * 0.8;
  const m = g.getTransform();
  const onStage = (size * Math.min(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d))) / (g.canvas.width / W);
  const big = clamp((onStage - (coinText - 1.5)) / 1.5);
  if (big > 0.01 && Math.abs(turn) > 0.45) {
    setFont(g, size, 800, 0);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Whole on stage by the letters' own ink, overshoots and all.
    const ink = g.measureText('SOL');
    const y = r * 0.06;
    const a = big * wholeOnStage(g, -ink.actualBoundingBoxLeft, y - ink.actualBoundingBoxAscent, ink.actualBoundingBoxRight, y + ink.actualBoundingBoxDescent, true);
    if (a > 0.01) {
      g.globalAlpha *= a;
      g.fillStyle = '#ffffff';
      g.fillText('SOL', 0, y);
    }
  }
  g.restore();
}

/** A vault's coins, seen from a little above: each rim RX by RY, TH thick. A stack's bottom coin sits STACK_DROP back
 *  from the front of its plinth, and the window leaves STACK_ROOM from there up to its head. */
export const COIN = { rx: 30, ry: 16, th: 8 } as const;
const STACK_DROP = 8;
export const STACK_ROOM = VAULT_H - 10 - STACK_DROP;
const RIM_HI = mix(SOL_RIM, SOL_FACE, 0.18);
const SEAM = '#21184f';

/** A vault's stack: `coins` of them on the sill, the last (fractional) one dropping into place. Each coin's edge shows,
 *  a shade apart from its neighbours, with a groove where two meet and the reeding of its rim, both left off where
 *  they'd be finer than the frame can draw (so the stack never breaks into lace); the top coin shows its face. */
function coinStack(g: G, x: number, sill: number, coins: number, zoom: number): void {
  if (coins <= 0.001) return;
  const { rx, ry, th } = COIN;
  const base = sill - STACK_DROP;
  const whole = Math.floor(coins + 1e-6);
  const top = base - whole * th;
  const edge = (y: number) => {
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI);
    g.lineTo(x - rx, y - th);
    g.ellipse(x, y - th, rx, ry, 0, Math.PI, 0, true);
    g.closePath();
  };
  if (whole > 0) {
    for (let k = 0; k < whole; k++) {
      g.fillStyle = k % 2 ? SOL_RIM : RIM_HI;
      edge(base - k * th);
      g.fill();
    }
    const px = zoom * th;
    // The reeding: short ridges across each coin's edge, crowding toward its sides as a rim turns away.
    if (px >= 7.5) {
      const n = Math.max(8, Math.round((rx * zoom * Math.PI) / 9));
      g.strokeStyle = withAlpha(SEAM, 0.42);
      g.lineWidth = 1.3 / zoom;
      g.beginPath();
      for (let k = 0; k < whole; k++) {
        const y = base - k * th;
        for (let j = 1; j < n; j++) {
          const a = (Math.PI * j) / n;
          if (Math.abs(Math.cos(a)) > 0.93) continue;
          const cx = x + rx * Math.cos(a);
          const dy = ry * Math.sin(a);
          g.moveTo(cx, y + dy - 1.6 / zoom);
          g.lineTo(cx, y - th + dy + 1.6 / zoom);
        }
      }
      g.stroke();
    }
    // The grooves where one coin sits on the next.
    if (px >= 6.5) {
      g.strokeStyle = withAlpha(SEAM, 0.7);
      g.lineWidth = 1.5 / zoom;
      g.beginPath();
      for (let k = 1; k < whole; k++) {
        const y = base - k * th;
        g.moveTo(x + rx, y);
        g.ellipse(x, y, rx, ry, 0, 0, Math.PI);
      }
      g.stroke();
    }
    // Round: the stack darkens toward its sides.
    const round = g.createLinearGradient(x - rx, 0, x + rx, 0);
    round.addColorStop(0, 'rgba(16, 8, 48, 0.4)');
    round.addColorStop(0.3, 'rgba(255, 255, 255, 0.07)');
    round.addColorStop(0.62, 'rgba(16, 8, 48, 0)');
    round.addColorStop(1, 'rgba(16, 8, 48, 0.45)');
    g.fillStyle = round;
    g.beginPath();
    g.ellipse(x, base, rx, ry, 0, 0, Math.PI);
    g.lineTo(x - rx, top);
    g.ellipse(x, top, rx, ry, 0, Math.PI, 0, true);
    g.closePath();
    g.fill();
    // The top coin's face, lying flat.
    g.save();
    g.translate(x, top);
    g.scale(1, ry / rx);
    drawSolCoin(g, 0, 0, rx, 1);
    g.restore();
  }
  const frac = coins - whole;
  if (frac > 0.001) {
    // The next coin drops in face on, SOL on its face, and tips flat onto the stack as the fraction reaches 1.
    const land = top - th;
    const fall = clamp(frac / 0.75) ** 2;
    const flat = easeInOut(clamp((frac - 0.6) / 0.4));
    const y = lerp(land - 44, land, fall);
    g.save();
    g.globalAlpha *= clamp(frac * 5);
    g.translate(x, y);
    g.scale(1, lerp(1, ry / rx, flat));
    drawSolCoin(g, 0, 0, rx, 1);
    g.restore();
  }
}

/** A vault window above the road: a heavy steel frame with rivets; inside, dark and to let (the FOR LEASE board), or
 *  lit warm with its stack of SOL on a plinth. (The film's end card draws one as its emblem.) */
export function vaultWindow(g: G, s: Street, b: Box, tn: Tenancy, zoom: number): void {
  const frame = lit(s, '#5d6474');
  g.fillStyle = frame;
  g.beginPath();
  g.roundRect(b.x - 9, b.y - 9, b.w + 18, b.h + 16, 12);
  g.fill();
  g.fillStyle = withAlpha(s.rim, 0.35);
  g.fillRect(b.x - 9, b.y - 9, b.w + 18, 2.5);
  windowAt(g, s, b, tn.lit, lit(s, '#454b5a'), false, false);
  // The plinth and the stack.
  const sill = b.y + b.h - 10;
  g.fillStyle = mix(lit(s, '#6b6f80'), s.window, 0.2 * tn.lit);
  g.fillRect(b.x + b.w / 2 - 40, sill, 80, 10);
  g.save();
  g.beginPath();
  g.rect(b.x, b.y, b.w, b.h);
  g.clip();
  coinStack(g, b.x + b.w / 2, sill, tn.coins, zoom);
  g.restore();
  // Rivets.
  g.fillStyle = lit(s, '#8a91a2');
  for (const [rx, ry] of [[b.x - 3, b.y - 3], [b.x + b.w + 3, b.y - 3], [b.x - 3, b.y + b.h + 2], [b.x + b.w + 3, b.y + b.h + 2]]) {
    g.beginPath();
    g.arc(rx, ry, 3.2, 0, TAU);
    g.fill();
  }
  leaseBoard(g, s, b, tn.lease, zoom);
}

/** A door on the ground floor: dark and shut, or lit from inside (`on`); `open` 0..1 swings it in, light spilling out. */
function doorAt(g: G, s: Street, d: Box, on: number, frame: string, open = 0): void {
  g.fillStyle = frame;
  g.fillRect(d.x - 6, d.y - 8, d.w + 12, d.h + 8);
  g.fillStyle = mix(s.dark, '#0c0e1a', 0.4);
  g.fillRect(d.x, d.y, d.w, d.h);
  if (on > 0.01) {
    g.save();
    g.globalAlpha *= clamp(on);
    const warm = g.createLinearGradient(0, d.y, 0, d.y + d.h);
    warm.addColorStop(0, '#ffe7b0');
    warm.addColorStop(1, '#f2a548');
    g.fillStyle = warm;
    g.fillRect(d.x, d.y, d.w, d.h);
    g.restore();
  }
  // The door leaf: glazed panels over a solid base; swung in, only its edge shows.
  const leaf = d.w * (1 - 0.85 * clamp(open));
  g.fillStyle = lit(s, '#3a3242');
  g.fillRect(d.x, d.y, leaf, d.h);
  g.fillStyle = on > 0.01 ? mix(s.dark, '#ffd890', 0.85 * clamp(on)) : mix(s.dark, s.glass, 0.25);
  if (leaf > 12) g.fillRect(d.x + 5, d.y + 6, leaf - 10, d.h * 0.55);
  if (on > 0.01) drawGlow(g, '#ffc46a', d.x + d.w / 2, d.y + d.h * 0.6, d.h * 1.1, 0.35 * on);
}

/** The ground floors under the road sit in its shadow; built things there are drawn this much toward the shade. */
const UNDER = 0.42;
const under = (s: Street, c: string) => mix(lit(s, c), s.shade, UNDER * (1 - 0.4 * s.dim));

/** A building's snow: a white cap along a ledge from x0 to x1 at y. */
function ledgeSnow(g: G, s: Street, x0: number, x1: number, y: number, depth = 6): void {
  if (s.cover <= 0.01) return;
  g.fillStyle = withAlpha(s.snow, 0.95 * s.cover);
  g.beginPath();
  g.roundRect(x0 - 2, y - depth, x1 - x0 + 4, depth + 1, [depth, depth, 0, 0]);
  g.fill();
}

function jpm(g: G, s: Street, t: number, k: StreetLook['jpm'], zoom: number, inGarage?: () => void): void {
  const f = F.jpm;
  const stone = lit(s, s.stone);
  const stoneLo = lit(s, s.stoneLo);
  // The tower, its piers and its crown.
  const tw = JPM_TOWER;
  g.fillStyle = stone;
  g.fillRect(tw.x0, tw.top, tw.x1 - tw.x0, f.top - tw.top);
  g.fillRect(tw.x0 + 26, tw.top - 60, tw.x1 - tw.x0 - 52, 62);
  g.fillRect(tw.x0 + 62, tw.top - 104, tw.x1 - tw.x0 - 124, 46);
  g.beginPath();
  g.moveTo(tw.x0 + 82, tw.top - 104);
  g.lineTo((tw.x0 + tw.x1) / 2, tw.top - 190);
  g.lineTo(tw.x1 - 82, tw.top - 104);
  g.closePath();
  g.fill();
  g.fillStyle = withAlpha(s.shade, 0.22);
  g.fillRect(tw.x1 - 30, tw.top, 30, f.top - tw.top);
  // Window strips between the piers: dark until the bank comes onto the road, then lit.
  for (let c = 0; c < 6; c++) {
    const x = tw.x0 + 24 + c * 40;
    for (let r = 0; r < 9; r++) {
      const y = tw.top + 30 + r * 46;
      windowAt(g, s, { x, y, w: 20, h: 30 }, k.lit * (hash(c * 7 + r * 3) < 0.8 ? 1 : 0.5), stoneLo);
    }
  }
  ledgeSnow(g, s, tw.x0 + 26, tw.x1 - 26, tw.top - 60, 7);
  ledgeSnow(g, s, tw.x0, tw.x1, tw.top, 6);
  // The base block: a cornice over a plain wall, which the corner stands over wherever the block is behind it, and a
  // row of four arched windows under the tower, standing on the frieze (their frames end at its top) with the carved
  // name. They end short of the block's right end, so none is in the hook's frame as it tilts up past the corner.
  g.fillStyle = stone;
  g.fillRect(f.x0, f.top, f.x1 - f.x0, FOOT - f.top);
  g.fillStyle = stoneLo;
  g.fillRect(f.x0 - 6, f.top - 6, f.x1 - f.x0 + 12, 14);
  ledgeSnow(g, s, f.x0 - 6, f.x1 + 6, f.top - 6, 7);
  for (let c = 0; c < 4; c++) windowAt(g, s, { x: 118 + c * 66, y: 386, w: 46, h: 36 }, k.lit, stoneLo, true);
  // The frieze, low on the block, so the name sits just over the road: the name's board, so it shows whole with its
  // name or not at all (without it, the block's plain stone), and fades with it (`frieze`).
  const frieze = k.frieze * wholeOnStage(g, f.x0, 424, f.x1, 482);
  if (frieze > 0.01) {
    g.save();
    g.globalAlpha *= frieze;
    g.fillStyle = stoneLo;
    g.fillRect(f.x0, 424, f.x1 - f.x0, 58);
    g.fillStyle = withAlpha(s.rim, 0.25);
    g.fillRect(f.x0, 424, f.x1 - f.x0, 2);
    carvedName(g, s, 'JPMORGAN', f.nx, f.ny[0], NAME_SIZE, k.name);
    g.restore();
  }
  // Under the road: rusticated stone and the garage.
  g.fillStyle = under(s, s.stone);
  g.fillRect(f.x0, ROAD.base, f.x1 - f.x0, FOOT - ROAD.base);
  g.fillStyle = withAlpha(s.shade, 0.25);
  for (let y = ROAD.base + 22; y < FOOT; y += 22) g.fillRect(f.x0, y, f.x1 - f.x0, 2);
  garage(g, s, f.door, k.garage, inGarage);
  for (const x of [230, 380]) windowAt(g, s, { x, y: 616, w: 34, h: 44 }, k.lit * 0.8, under(s, s.stoneLo));
}

/** JPMorgan's garage: a steel roll-up door that rises (`open` 0..1) on a lit bay, with whatever waits `inside` it. */
function garage(g: G, s: Street, d: Box, open: number, inside?: () => void): void {
  g.fillStyle = under(s, s.stoneLo);
  g.fillRect(d.x - 8, d.y - 10, d.w + 16, d.h + 10);
  const warm = g.createLinearGradient(0, d.y, 0, d.y + d.h);
  warm.addColorStop(0, '#ffe2a4');
  warm.addColorStop(1, '#e89a44');
  g.fillStyle = open > 0.01 ? warm : mix(s.dark, '#0a0c18', 0.4);
  g.fillRect(d.x, d.y, d.w, d.h);
  if (inside) {
    g.save();
    g.beginPath();
    g.rect(d.x, d.y, d.w, d.h);
    g.clip();
    inside();
    g.restore();
  }
  const down = d.h * (1 - easeInOut(clamp(open)));
  g.fillStyle = under(s, '#6f7686');
  g.fillRect(d.x, d.y, d.w, down);
  g.fillStyle = withAlpha(s.shade, 0.35);
  for (let y = d.y + 9; y < d.y + down; y += 9) g.fillRect(d.x, y, d.w, 1.6);
  if (open > 0.05) drawGlow(g, '#ffc46a', d.x + d.w / 2, d.y + d.h * 0.7, d.w * 0.9, 0.4 * open);
}

/** A brick building: a cornice, its name band, the vault storey (narrow windows each side of the vault), and a ground
 *  floor with its door under the road. */
function brickBuilding(g: G, s: Street, f: Facade, brick: string, tn: Tenancy, zoom: number): void {
  const b = lit(s, brick);
  const bLo = mix(b, s.shade, 0.28);
  g.fillStyle = b;
  g.fillRect(f.x0, f.top, f.x1 - f.x0, FOOT - f.top);
  // Pilasters at the corners and a cornice. No sill course over the vault storey: riding past, it would run along the
  // corner's date.
  g.fillStyle = bLo;
  g.fillRect(f.x0, f.top, 12, ROAD.rail - f.top);
  g.fillRect(f.x1 - 12, f.top, 12, ROAD.rail - f.top);
  g.fillStyle = lit(s, s.stone);
  g.fillRect(f.x0 - 6, f.top - 8, f.x1 - f.x0 + 12, 14);
  ledgeSnow(g, s, f.x0 - 6, f.x1 + 6, f.top - 8, 7);
  const v = f.vault!;
  // Narrow windows each side of the vault, level with its middle, so in the gale's frame they stand below the corner.
  const side = (f.x1 - f.x0 - v.w - 24) / 2;
  for (const x0 of [f.x0 + 12, v.x + v.w + 12]) {
    const n = side > 110 ? 2 : 1;
    for (let k = 0; k < n; k++) {
      const w = 26;
      const h = 66;
      const x = x0 + ((k + 0.5) * (side - 12)) / n - w / 2 + 6;
      const win = { x, y: VAULT_Y + (VAULT_H - h) / 2, w, h };
      windowAt(g, s, win, tn.lit, lit(s, s.stone), true);
      windowGlow(g, s, win, tn.lit);
    }
  }
  vaultWindow(g, s, v, tn, zoom);
  windowGlow(g, s, v, tn.lit);
  litName(g, f.name, f.nx, f.ny, NAME_SIZE, tn.name, 1, f.x1 - f.x0 - 48);
  // The ground floor under the road.
  g.fillStyle = under(s, brick);
  g.fillRect(f.x0, ROAD.base, f.x1 - f.x0, FOOT - ROAD.base);
  doorAt(g, s, f.door, tn.door, under(s, s.stone), tn.open);
}

/** Forward Industries: the row's widest, a tall stone block, fins framing the windows each side of its vault. */
function forward(g: G, s: Street, tn: Tenancy, zoom: number): void {
  const f = F.forward;
  const st = lit(s, s.granite);
  const stLo = mix(st, s.shade, 0.25);
  g.fillStyle = st;
  g.fillRect(f.x0, f.top, f.x1 - f.x0, FOOT - f.top);
  g.fillStyle = stLo;
  g.fillRect(f.x0 - 6, f.top - 6, f.x1 - f.x0 + 12, 10);
  ledgeSnow(g, s, f.x0 - 6, f.x1 + 6, f.top - 6, 7);
  // Vertical fins framing the vault storey's windows, ending with their frames: below them the wall is plain down to the
  // road, and the corner sits on it in the queue's close shot, above the road's traffic.
  const win = { y: VAULT_Y + 6, w: 24, h: 56 };
  g.fillStyle = stLo;
  for (let x = f.x0 + 20; x < f.x1 - 10; x += 50) g.fillRect(x, VAULT_Y - 10, 6, win.y + win.h + 2 - (VAULT_Y - 10));
  // The windows each side of the vault.
  const v = f.vault!;
  for (let c = 0; c < 6; c++) {
    const x = c < 3 ? f.x0 + 30 + c * 44 : v.x + v.w + 22 + (c - 3) * 44;
    windowAt(g, s, { ...win, x }, tn.lit, stLo);
    windowGlow(g, s, { ...win, x }, tn.lit);
  }
  vaultWindow(g, s, v, tn, zoom);
  windowGlow(g, s, v, tn.lit);
  litName(g, f.name, f.nx, f.ny, NAME_SIZE, tn.name);
  g.fillStyle = under(s, s.granite);
  g.fillRect(f.x0, ROAD.base, f.x1 - f.x0, FOOT - ROAD.base);
  doorAt(g, s, f.door, tn.door, under(s, s.granite));
}

/** The columned hall: a pediment, its entablature with the name, six columns standing down to the street, tall windows
 *  between them above the road, and a counter on its door. */
function hall(g: G, s: Street, tn: StreetLook['funds'], zoom: number): void {
  const f = F.funds;
  const stone = lit(s, s.stone);
  const stoneLo = mix(stone, s.shade, 0.22);
  // The pediment.
  g.fillStyle = stone;
  g.beginPath();
  g.moveTo(f.x0 - 10, 290);
  g.lineTo((f.x0 + f.x1) / 2, f.top);
  g.lineTo(f.x1 + 10, 290);
  g.closePath();
  g.fill();
  g.fillStyle = stoneLo;
  g.beginPath();
  g.moveTo(f.x0 + 30, 282);
  g.lineTo((f.x0 + f.x1) / 2, f.top + 22);
  g.lineTo(f.x1 - 30, 282);
  g.closePath();
  g.fill();
  if (s.cover > 0.01) {
    g.strokeStyle = withAlpha(s.snow, 0.95 * s.cover);
    g.lineWidth = 7;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(f.x0 - 8, 287);
    g.lineTo((f.x0 + f.x1) / 2, f.top - 2);
    g.lineTo(f.x1 + 8, 287);
    g.stroke();
  }
  // The entablature.
  g.fillStyle = stone;
  g.fillRect(f.x0 - 10, 290, f.x1 - f.x0 + 20, 58);
  g.fillStyle = stoneLo;
  g.fillRect(f.x0 - 10, 344, f.x1 - f.x0 + 20, 6);
  // The wall behind the columns, the windows between them (none, `bare`), then the columns.
  g.fillStyle = mix(stoneLo, s.shade, 0.25);
  g.fillRect(f.x0, 350, f.x1 - f.x0, FOOT - 350);
  const cols = [1506, 1562, 1618, 1662, 1718, 1774];
  const mid = f.lease!;
  if (!tn.bare) {
    for (let i = 0; i < cols.length - 1; i++) {
      if (i === 2) continue;
      const win = { x: cols[i] + 13, y: 362, w: cols[i + 1] - cols[i] - 26, h: 104 };
      windowAt(g, s, win, tn.lit, stoneLo);
      windowGlow(g, s, win, tn.lit);
    }
    windowAt(g, s, mid, tn.lit, stoneLo);
    windowGlow(g, s, mid, tn.lit);
  }
  for (const cx of cols) {
    g.fillStyle = stone;
    g.fillRect(cx - 9, 350, 18, FOOT - 350);
    g.fillStyle = withAlpha(s.shade, 0.25);
    g.fillRect(cx + 3, 350, 6, FOOT - 350);
    g.fillStyle = stoneLo;
    g.fillRect(cx - 13, 350, 26, 8);
  }
  // The board hangs in front of the middle columns.
  leaseBoard(g, s, mid, tn.lease, zoom);
  litName(g, f.name, f.nx, f.ny, NAME_SIZE, tn.name);
  // Under the road: the shadowed hall front and its door between the middle columns, its counter above it.
  g.fillStyle = withAlpha(s.shade, UNDER * 0.9);
  g.fillRect(f.x0, ROAD.base, f.x1 - f.x0, FOOT - ROAD.base);
  doorAt(g, s, f.door, tn.door, under(s, s.stone));
  doorPlate(g, f.door, tn.name, tn.day, zoom);
}

/** The hall's plate over its door, just under the road and above the queue's umbrellas: its name, lit as it moves in
 *  (`name`), and from the first day of money in the count, DAY 1 to DAY 20, so a frame on the door and its queue says
 *  whose door it is. Lettering too small to read is left off. */
function doorPlate(g: G, d: Box, name: number, day: number, zoom: number): void {
  if (name <= 0.01) return;
  const w = 184;
  const h = 26;
  const x = d.x + d.w / 2 - w / 2;
  const y = d.y - 34;
  const whole = wholeOnStage(g, x, y, x + w, y + h);
  if (whole <= 0.01) return;
  g.save();
  g.globalAlpha *= whole * clamp(name);
  g.fillStyle = '#1b1d2c';
  g.beginPath();
  g.roundRect(x, y, w, h, 5);
  g.fill();
  g.strokeStyle = withAlpha(CREAM, 0.7);
  g.lineWidth = 1.5;
  g.beginPath();
  g.roundRect(x + 2, y + 2, w - 4, h - 4, 4);
  g.stroke();
  const size = 15;
  if (size * zoom >= MIN_TEXT) {
    const px = Math.hypot(g.getTransform().a, g.getTransform().b);
    setFont(g, size, 800, 0.5);
    g.textBaseline = 'alphabetic';
    g.textAlign = 'left';
    g.shadowColor = 'rgba(255, 193, 69, 0.85)';
    g.shadowBlur = size * 0.55 * px;
    g.fillStyle = CREAM;
    g.fillText('SOL FUNDS', x + 11, y + 19);
    g.shadowBlur = 0;
    g.shadowColor = 'transparent';
    g.fillText('SOL FUNDS', x + 11, y + 19);
    if (day > 0) {
      g.textAlign = 'right';
      g.fillText(`DAY ${Math.round(day)}`, x + w - 11, y + 19);
    }
  }
  g.restore();
}

/** NASDAQ: the street's only glass, catching the sky; its name on a podium band, never lit; the ticker band under it,
 *  always running (lights only, never a figure). */
function nasdaq(g: G, s: Street, t: number): void {
  const f = F.nasdaq;
  const gl = g.createLinearGradient(f.x0, f.top, f.x1, FOOT);
  gl.addColorStop(0, mix(s.tower, s.rim, 0.25));
  gl.addColorStop(0.5, s.tower);
  gl.addColorStop(1, s.towerLo);
  g.fillStyle = gl;
  // A slanted crown.
  g.beginPath();
  g.moveTo(f.x0, f.top + 60);
  g.lineTo(f.x1, f.top);
  g.lineTo(f.x1, FOOT);
  g.lineTo(f.x0, FOOT);
  g.closePath();
  g.fill();
  // Mullions and floor lines down to the ticker (behind the podium band), and a sheen of sky across the glass.
  g.fillStyle = withAlpha(s.towerLo, 0.6);
  for (let x = f.x0 + 26; x < f.x1; x += 26) g.fillRect(x, f.top + 60 * (1 - (x - f.x0) / (f.x1 - f.x0)), 2.5, NQ_TICKER.y - f.top);
  for (let y = f.top + 80; y < NQ_TICKER.y; y += 34) g.fillRect(f.x0, y, f.x1 - f.x0, 1.6);
  g.save();
  g.beginPath();
  g.rect(f.x0, f.top, f.x1 - f.x0, NQ_BAND.y - f.top);
  g.clip();
  g.fillStyle = withAlpha(s.rim, 0.14);
  g.beginPath();
  g.moveTo(f.x0 + 40, NQ_BAND.y);
  g.lineTo(f.x0 + 170, f.top);
  g.lineTo(f.x0 + 240, f.top);
  g.lineTo(f.x0 + 110, NQ_BAND.y);
  g.closePath();
  g.fill();
  g.restore();
  ledgeSnow(g, s, f.x0, f.x1, NQ_BAND.y, 6);
  // The podium band and the name on it: the name's board, so it shows whole with its name or not at all.
  const band = lit(s, '#3a4256');
  const podium = wholeOnStage(g, f.x0 - 8, NQ_BAND.y, f.x1 + 8, NQ_BAND.y + NQ_BAND.h);
  if (podium > 0.01) {
    g.save();
    g.globalAlpha *= podium;
    g.fillStyle = band;
    g.fillRect(f.x0 - 8, NQ_BAND.y, f.x1 - f.x0 + 16, NQ_BAND.h);
    darkName(g, s, f.name[0], f.nx, f.ny[0], NAME_SIZE, band);
    g.restore();
  }
  // The ticker: a black band with short lights streaming left, in white, teal, red and green.
  const tk = NQ_TICKER;
  g.fillStyle = '#0b0d16';
  g.fillRect(f.x0 - 8, tk.y, f.x1 - f.x0 + 16, tk.h);
  g.save();
  g.beginPath();
  g.rect(f.x0 - 4, tk.y + 6, f.x1 - f.x0 + 8, tk.h - 12);
  g.clip();
  const cols = ['#e8ecff', '#5fd3c0', '#ff6b78', '#7be08a', '#e8ecff'];
  const run = (t * 90) % 40;
  for (let k = -2; k < (f.x1 - f.x0) / 20 + 2; k++) {
    const x = f.x1 - k * 20 - run + 20;
    const kk = k + Math.floor((t * 90) / 40) * 2;
    if (hash(kk * 3.7) < 0.22) continue;
    g.fillStyle = cols[Math.floor(hash(kk * 1.3) * cols.length)];
    g.globalAlpha = 0.85;
    g.fillRect(x, tk.y + 11, 8 + hash(kk * 2.1) * 8, tk.h - 22);
  }
  g.restore();
  drawGlow(g, '#bfe8ff', f.nx, tk.y + tk.h / 2, 120, 0.12 + 0.12 * s.lit);
  // Under the road: the dark glass lobby.
  g.fillStyle = mix(s.towerLo, '#06081a', 0.55);
  g.fillRect(f.x0, ROAD.base, f.x1 - f.x0, FOOT - ROAD.base);
  g.fillStyle = withAlpha(s.rim, 0.08);
  for (let x = f.x0 + 40; x < f.x1; x += 56) g.fillRect(x, ROAD.base, 2, FOOT - ROAD.base);
}

/** The far side of the street, every building in its state at this moment. */
export function drawBuildings(g: G, s: Street, t: number, look: StreetLook, zoom: number, x0: number, x1: number, inGarage?: () => void): void {
  const vis = (f: Facade) => f.x1 + 20 >= x0 && f.x0 - 20 <= x1;
  if (vis(F.jpm)) jpm(g, s, t, look.jpm, zoom, inGarage);
  if (vis(F.defi)) brickBuilding(g, s, F.defi, s.brick, look.defi, zoom);
  if (vis(F.upexi)) brickBuilding(g, s, F.upexi, s.brick2, look.upexi, zoom);
  if (vis(F.forward)) forward(g, s, look.forward, zoom);
  if (vis(F.funds)) hall(g, s, look.funds, zoom);
  if (vis(F.nasdaq)) nasdaq(g, s, t);
  // Empty lots either side: plain low walls in the haze, so the street doesn't end in sky.
  g.fillStyle = mix(lit(s, s.stoneLo), s.low, 0.3);
  if (x0 < SPAN.x0) g.fillRect(x0, 420, SPAN.x0 - x0, FOOT - 420);
  if (x1 > SPAN.x1) g.fillRect(SPAN.x1, 440, x1 - SPAN.x1, FOOT - 440);
}

// --- Under the road ------------------------------------------------------------------------------------------------------------

/** The far pavement and its kerb, and the road's shadow falling over the ground floors behind the pillars. */
export function drawFarPavement(g: G, s: Street, x0: number, x1: number): void {
  const sh = g.createLinearGradient(0, ROAD.base, 0, FOOT);
  sh.addColorStop(0, withAlpha(s.shade, 0.55));
  sh.addColorStop(1, withAlpha(s.shade, 0.1));
  g.fillStyle = sh;
  g.fillRect(x0, ROAD.base, x1 - x0, FOOT - ROAD.base);
  g.fillStyle = under(s, s.pave);
  g.fillRect(x0, FOOT, x1 - x0, KERB - FOOT);
  g.fillStyle = lit(s, s.paveLo);
  g.fillRect(x0, KERB - 3, x1 - x0, 4);
  if (s.cover > 0.01) {
    g.fillStyle = withAlpha(s.snow, 0.8 * s.cover);
    g.fillRect(x0, FOOT, x1 - x0, 5);
  }
}

/** The road over [x0, x1]: Rush Hour's raised road tiled along the street, its pillars standing at the far kerb. */
export function drawRoad(g: G, s: Street, x0: number, x1: number): void {
  for (let k = Math.floor(x0 / W); k * W < x1; k++) {
    g.save();
    g.translate(k * W, 0);
    g.beginPath();
    g.rect(0, -2000, W, 4000);
    g.clip();
    Rd.drawRoad(g, s, k * W);
    g.restore();
  }
  // Each pillar's foot on the kerb.
  for (let x = Math.floor(x0 / 300) * 300; x <= x1 + 300; x += 300) {
    g.fillStyle = s.deckLo;
    g.fillRect(x - 24, H - 8, 48, 12);
  }
  if (s.cover > 0.01) {
    g.fillStyle = withAlpha(s.snow, 0.9 * s.cover);
    g.fillRect(x0, ROAD.rail - 13, x1 - x0, 4);
    g.fillRect(x0, ROAD.lip - 3, x1 - x0, 3);
  }
}

/** The street: asphalt with a flat wet sheen (no strips or glints), the lane line, and our kerb. */
export function drawStreet(g: G, s: Street, x0: number, x1: number): void {
  g.fillStyle = s.asphalt;
  g.fillRect(x0, KERB, x1 - x0, NEAR_KERB - KERB);
  if (s.wet > 0.01) {
    const sheen = g.createLinearGradient(0, KERB, 0, NEAR_KERB);
    sheen.addColorStop(0, withAlpha(s.low, 0.22 * s.wet));
    sheen.addColorStop(1, withAlpha(s.low, 0.05 * s.wet));
    g.fillStyle = sheen;
    g.fillRect(x0, KERB, x1 - x0, NEAR_KERB - KERB);
  }
  if (s.cover > 0.01) {
    g.fillStyle = withAlpha(s.snow, 0.55 * s.cover);
    g.fillRect(x0, KERB, x1 - x0, 6);
    g.fillRect(x0, NEAR_KERB - 7, x1 - x0, 7);
  }
  g.fillStyle = withAlpha(s.line, 0.55);
  for (let x = Math.floor(x0 / 70) * 70; x < x1; x += 70) g.fillRect(x, (LANE.far + LANE.near) / 2 - 12, 36, 2.5);
  g.fillStyle = lit(s, s.pave);
  g.fillRect(x0, NEAR_KERB, x1 - x0, 6);
}

/** Our pavement, from the kerb down past the stage's bottom edge. */
export function drawNearPavement(g: G, s: Street, x0: number, x1: number): void {
  g.fillStyle = lit(s, s.pave);
  g.fillRect(x0, NEAR_KERB + 6, x1 - x0, DEEP - NEAR_KERB);
  g.fillStyle = withAlpha(s.shade, 0.12);
  for (let x = Math.floor(x0 / 90) * 90; x < x1; x += 90) g.fillRect(x, NEAR_KERB + 10, 2, DEEP);
  g.fillRect(x0, NEAR_KERB + 46, x1 - x0, 2);
  if (s.cover > 0.01) {
    g.fillStyle = withAlpha(s.snow, 0.7 * s.cover);
    g.fillRect(x0, NEAR_KERB + 6, x1 - x0, DEEP);
  }
  if (s.wet > 0.01) {
    g.fillStyle = withAlpha(s.low, 0.12 * s.wet);
    g.fillRect(x0, NEAR_KERB + 6, x1 - x0, DEEP);
  }
}

/** The film's only ramp, JPMorgan's own: a private drive in the bank's stone, coursed like the rusticated base it rises
 *  out of and in the tower's shaded tones, so it never outshines the carved name; its side to us and a coping along its
 *  top, the drive kept clear of snow. */
export function drawRamp(g: G, s: Street): void {
  const y = (x: number) => rampY(x) - 2;
  const side = () => {
    g.beginPath();
    g.moveTo(RAMP.x0, NEAR_KERB + 4);
    for (let x = RAMP.x0; x <= RAMP.x1; x += 6) g.lineTo(x, y(x));
    g.lineTo(RAMP.x1, NEAR_KERB + 4);
    g.closePath();
  };
  const top = (dy: number) => {
    g.beginPath();
    for (let x = RAMP.x0; x <= RAMP.x1; x += 6) (x === RAMP.x0 ? g.moveTo(x, y(x) + dy) : g.lineTo(x, y(x) + dy));
  };
  g.fillStyle = under(s, s.stone);
  side();
  g.fill();
  // The bank's courses, on the same lines as its base.
  g.save();
  side();
  g.clip();
  g.fillStyle = withAlpha(s.shade, 0.25);
  for (let cy = ROAD.base - 44; cy < NEAR_KERB + 4; cy += 22) g.fillRect(RAMP.x0, cy, RAMP.x1 - RAMP.x0, 2);
  g.restore();
  // The coping: dressed stone in the tower's own tone.
  g.strokeStyle = lit(s, s.stone);
  g.lineWidth = 9;
  top(3);
  g.stroke();
}

/** A cast-iron lamp post on our kerb, its lantern lit (`on` 0..1): a warm cream globe in the lit windows' own gold, and
 *  the series' gold light under it, small, so no lamp outshines the lit vaults. The light goes down first, so the globe
 *  over it keeps the windows' gold rather than taking the light's amber. */
export function drawLampPost(g: G, s: Street, x: number, on: number): void {
  const foot = NEAR_KERB + 14;
  const top = foot - 172;
  if (on > 0.02) drawLightGlow(g, x, top - 17, 35, 0.4 * on);
  g.fillStyle = lit(s, '#2a2e3c');
  g.fillRect(x - 3.5, top, 7, foot - top);
  g.fillRect(x - 8, foot - 14, 16, 14);
  g.fillRect(x - 12, top - 4, 24, 5);
  const dark = lit(s, '#4a5064');
  if (on > 0.02) {
    const globe = g.createLinearGradient(0, top - 30, 0, top - 4);
    globe.addColorStop(0, mix(dark, mix(s.window, '#fff6dc', 0.35), on));
    globe.addColorStop(1, mix(dark, mix(s.window, '#e89a3a', 0.25), on));
    g.fillStyle = globe;
  } else g.fillStyle = dark;
  g.beginPath();
  g.moveTo(x - 10, top - 4);
  g.lineTo(x - 13, top - 30);
  g.lineTo(x + 13, top - 30);
  g.lineTo(x + 10, top - 4);
  g.closePath();
  g.fill();
  g.fillStyle = lit(s, '#2a2e3c');
  g.beginPath();
  g.moveTo(x - 16, top - 30);
  g.lineTo(x, top - 42);
  g.lineTo(x + 16, top - 30);
  g.closePath();
  g.fill();
  if (s.cover > 0.01) {
    g.fillStyle = withAlpha(s.snow, s.cover);
    g.beginPath();
    g.ellipse(x, top - 40, 9, 4, 0, 0, TAU);
    g.fill();
  }
}

/** The café terrace, in three layers so whoever stands at a table stands behind it: 'back' the chairs, 'tables' the
 *  tables on their pedestals, 'front' the snow on their tops in winter. */
export function drawCafe(g: G, s: Street, layer: 'back' | 'tables' | 'front'): void {
  const { top, floor } = CAFE;
  if (layer === 'back') {
    for (const tx of CAFE.tables) {
      // A bistro chair: its back, its seat, and its legs down to the paving.
      g.fillStyle = lit(s, '#4a3c34');
      g.fillRect(tx - 15, top - 52, 4, 66);
      g.fillRect(tx + 11, top - 52, 4, 66);
      g.beginPath();
      g.roundRect(tx - 17, top - 56, 34, 8, 3);
      g.roundRect(tx - 19, top + 12, 38, 5, 2);
      g.fill();
      g.fillRect(tx - 16, top + 16, 3, floor - top - 16);
      g.fillRect(tx + 13, top + 16, 3, floor - top - 16);
    }
    return;
  }
  if (layer === 'tables') {
    for (const tx of CAFE.tables) {
      g.fillStyle = lit(s, '#3a3a44');
      g.fillRect(tx - 3, top, 6, floor - top);
      g.beginPath();
      g.ellipse(tx, floor, 15, 3.5, 0, 0, TAU);
      g.fill();
      g.fillStyle = lit(s, '#e4dfd2');
      g.beginPath();
      g.ellipse(tx, top, 36, 6, 0, 0, TAU);
      g.fill();
      g.fillStyle = withAlpha(s.shade, 0.3);
      g.beginPath();
      g.ellipse(tx, top + 2.5, 36, 3.5, 0, 0, Math.PI);
      g.fill();
    }
    return;
  }
  if (s.cover <= 0.01) return;
  g.fillStyle = withAlpha(s.snow, 0.9 * s.cover);
  for (const tx of CAFE.tables) {
    g.beginPath();
    g.ellipse(tx, top - 2, 32, 5, 0, 0, TAU);
    g.fill();
  }
}

/** A laptop open on a table top at (x, top), its lid's plain back to us; the screen's light on whoever faces it. */
export function drawLaptop(g: G, s: Street, x: number, top: number, glowA: number): void {
  if (glowA > 0.01) drawGlow(g, '#cfe4ff', x, top - 46, 46, 0.3 * glowA);
  g.fillStyle = lit(s, '#b9bdc8');
  g.beginPath();
  g.roundRect(x - 22, top - 31, 44, 30, 3);
  g.fill();
  g.fillStyle = withAlpha(s.rim, 0.45);
  g.fillRect(x - 22, top - 31, 44, 2);
  g.fillStyle = lit(s, '#8e93a0');
  g.fillRect(x - 25, top - 2, 50, 3.5);
}

// --- Vehicles ------------------------------------------------------------------------------------------------------------------

/** The deep green tie Ep 4's close dresses its drivers in (its DRIVER.tie). */
const DRIVER_TIE = '#1e5b47';
/** One of Ep 4's black sedans, parked facing left as Ep 4 left them, its wheels at (x, y), its headlight a small warm
 *  dot with no halo, day or night; snow on its roof in winter. */
export function drawParkedSedan(g: G, s: Street, x: number, y: number, k: number, skin: string, driver: boolean): void {
  g.save();
  g.translate(x, 0);
  g.scale(-1, 1);
  Tp.drawSedan(g, coastOf(s), 0, y, k, driver ? skin : '#15151e', 0, DRIVER_TIE);
  if (!driver) {
    // Nobody at the wheel: the window dark.
    g.fillStyle = mix(s.glass, '#0b0d24', 0.55);
    g.beginPath();
    g.moveTo(2 * k, y - 26 * k);
    g.lineTo(2 * k, y - 39 * k);
    g.lineTo(16 * k, y - 39 * k);
    g.lineTo(26 * k, y - 26 * k);
    g.closePath();
    g.fill();
  }
  g.restore();
  if (s.cover > 0.01) {
    g.fillStyle = withAlpha(s.snow, 0.95 * s.cover);
    g.beginPath();
    g.roundRect(x - 19 * k, y - 46 * k, 38 * k, 6 * k, 3 * k);
    g.roundRect(x - 44 * k, y - 29 * k, 18 * k, 4 * k, 2 * k);
    g.roundRect(x + 30 * k, y - 29 * k, 16 * k, 4 * k, 2 * k);
    g.fill();
  }
  if (s.wet > 0.3) {
    // Rain beading on the roof.
    g.fillStyle = withAlpha(s.rim, 0.35 * s.wet);
    g.fillRect(x - 17 * k, y - 43 * k, 34 * k, 1.5 * k);
  }
}

/** A moving van facing right, its wheels at (x, y): a cab and a tall cream box with a roll-up back, its headlight a small
 *  warm dot with no halo and its tail light unlit. `long` stretches the box (the biggest van yet). */
export function drawMovingVan(g: G, s: Street, x: number, y: number, k: number, long = 1): void {
  const L = 96 * long;
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = 'rgba(6, 4, 24, 0.3)';
  g.beginPath();
  g.ellipse(0, 1, L * 0.55, 4, 0, 0, TAU);
  g.fill();
  const bx = -L / 2;
  // The box.
  g.fillStyle = lit(s, '#efe8da');
  g.beginPath();
  g.roundRect(bx, -66, L * 0.74, 58, 4);
  g.fill();
  g.fillStyle = withAlpha(s.rim, 0.55);
  g.fillRect(bx, -66, L * 0.74, 2.5);
  g.fillStyle = lit(s, '#3e6a8a');
  g.fillRect(bx, -30, L * 0.74, 8);
  g.fillStyle = withAlpha(s.shade, 0.18);
  for (let xx = bx + 14; xx < bx + L * 0.74 - 6; xx += 14) g.fillRect(xx, -62, 1.5, 30);
  // The cab.
  const cx = bx + L * 0.74 + 2;
  g.fillStyle = lit(s, '#3e6a8a');
  g.beginPath();
  g.roundRect(cx, -46, L * 0.26, 38, [4, 12, 4, 4]);
  g.fill();
  g.fillStyle = mix(s.glass, '#ffffff', 0.4);
  g.beginPath();
  g.roundRect(cx + 6, -42, L * 0.26 - 12, 14, [2, 8, 2, 2]);
  g.fill();
  g.fillStyle = '#f1c9a5';
  g.beginPath();
  g.arc(cx + L * 0.13, -31, 5, 0, TAU);
  g.fill();
  for (const wx of [bx + 18, bx + L * 0.55, cx + L * 0.14]) {
    g.fillStyle = '#16182a';
    g.beginPath();
    g.arc(wx, -7, 8, 0, TAU);
    g.fill();
    g.fillStyle = '#c9cede';
    g.beginPath();
    g.arc(wx, -7, 3, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#fff1c4';
  g.fillRect(cx + L * 0.26 - 3, -22, 3, 5);
  g.fillStyle = '#b8323f';
  g.fillRect(bx - 2, -24, 3, 7);
  if (s.cover > 0.01) {
    g.fillStyle = withAlpha(s.snow, 0.95 * s.cover);
    g.fillRect(bx, -71, L * 0.74, 6);
  }
  g.restore();
}

/** An armoured van facing right, its wheels at (x, y): slab sides in dark steel, a slit of windscreen, rivets, and its
 *  lamps on. About 104 px long at k = 1. */
export function drawArmoredVan(g: G, s: Street, x: number, y: number, k: number, rot = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(k, k);
  g.fillStyle = 'rgba(6, 4, 24, 0.32)';
  g.beginPath();
  g.ellipse(0, 1, 56, 4, 0, 0, TAU);
  g.fill();
  const body = '#4b5a56';
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(-52, -8);
  g.lineTo(-52, -58);
  g.lineTo(22, -58);
  g.lineTo(34, -42);
  g.lineTo(52, -38);
  g.lineTo(54, -8);
  g.closePath();
  g.fill();
  g.fillStyle = mix(body, '#0b0d24', 0.3);
  g.fillRect(-52, -18, 106, 10);
  g.fillStyle = withAlpha(s.rim, 0.5);
  g.fillRect(-52, -58, 74, 2.5);
  // Slab seams and rivets.
  g.fillStyle = mix(body, '#0b0d24', 0.25);
  for (const sx of [-26, 0]) g.fillRect(sx, -56, 2, 38);
  g.fillStyle = mix(body, '#ffffff', 0.35);
  for (const [rx, ry] of [[-48, -52], [-30, -52], [-4, -52], [18, -52], [-48, -24], [-30, -24], [-4, -24], [18, -24]]) {
    g.beginPath();
    g.arc(rx, ry, 1.8, 0, TAU);
    g.fill();
  }
  // A small barred window in the back, the windscreen slit, the driver.
  g.fillStyle = '#1a1e28';
  g.fillRect(-44, -46, 12, 9);
  g.fillStyle = mix(s.glass, '#ffffff', 0.3);
  g.beginPath();
  g.moveTo(24, -55);
  g.lineTo(33, -43);
  g.lineTo(24, -43);
  g.closePath();
  g.fill();
  for (const wx of [-32, 34]) {
    g.fillStyle = '#121420';
    g.beginPath();
    g.arc(wx, -8, 9, 0, TAU);
    g.fill();
    g.fillStyle = '#a8aebb';
    g.beginPath();
    g.arc(wx, -8, 3.4, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#fff1c4';
  g.fillRect(50, -34, 4, 6);
  drawGlow(g, '#fff1c4', 60, -31, 26, 0.65);
  g.fillStyle = '#b8323f';
  g.fillRect(-54, -36, 3, 8);
  if (s.cover > 0.01) {
    g.fillStyle = withAlpha(s.snow, 0.95 * s.cover);
    g.fillRect(-50, -62, 70, 5);
  }
  g.restore();
}

// --- People --------------------------------------------------------------------------------------------------------------------

export interface PersonLook {
  skin: string;
  /** Suit or coat, and its shade. */
  coat: string;
  hair: string;
  /** A suit's white shirt and tie (absent: a coat buttoned up). */
  tie?: string;
  /** The umbrella's canopy (absent: none). */
  brolly?: string;
}

export interface PersonPose {
  /** Which way they face, and how far their umbrella is open, 0..1. */
  face: 1 | -1;
  open: number;
  /** Their head tipped back to look up, 0..1. */
  up: number;
  /** A walking phase in radians (NaN: standing still). */
  walk: number;
  /** The wind leaning the umbrella over, −1..1; a gust past 1 wrenches it right back and presses its canopy flat. */
  wind: number;
  /** Something held out in the free hand. */
  carry?: (g: G, x: number, y: number) => void;
  /** Holding on in a gust, 0..1: the umbrella pulled in, the free hand up on its shaft, the body braced into the wind. */
  grip?: number;
}

/** A generic person, feet at (x, y), about 66 px tall at k = 1: a suit (or a coat), a big round head with the series'
 *  eyes, and an umbrella held over them. */
export function drawPerson(g: G, s: Street, x: number, y: number, k: number, look: PersonLook, p: PersonPose, t: number): void {
  const grip = clamp(p.grip ?? 0);
  g.save();
  g.translate(x, y);
  // Braced: leaning from the feet into the wind.
  if (grip > 0) g.rotate(-0.15 * grip * Math.sign(p.wind || 1));
  g.scale(k * p.face, k);
  const coat = lit(s, look.coat);
  const coatLo = mix(coat, '#0b0d24', 0.3);
  const legs = mix(coat, '#0b0d24', 0.2);
  // Legs: scissoring when walking.
  const sw = Number.isNaN(p.walk) ? 0 : Math.sin(p.walk);
  g.fillStyle = legs;
  for (const side of [-1, 1]) {
    g.save();
    g.translate(side * 4, -22);
    g.rotate(side * sw * 0.35);
    g.beginPath();
    g.roundRect(-3.5, 0, 7, 22, 3);
    g.fill();
    g.fillStyle = '#15151e';
    g.beginPath();
    g.roundRect(-4, 18, 11, 5, 2.5);
    g.fill();
    g.fillStyle = legs;
    g.restore();
  }
  // The body.
  g.fillStyle = coat;
  g.beginPath();
  g.roundRect(-11, -48, 22, 30, [9, 9, 5, 5]);
  g.fill();
  g.fillStyle = coatLo;
  g.fillRect(4, -46, 6, 27);
  if (look.tie) {
    g.fillStyle = '#f4f2ec';
    g.beginPath();
    g.moveTo(-5, -48);
    g.lineTo(0, -38);
    g.lineTo(5, -48);
    g.closePath();
    g.fill();
    g.fillStyle = look.tie;
    g.fillRect(-1.3, -46, 2.6, 12);
  }
  // The umbrella arm, raised to the shaft over their head; the other arm free. Holding on, the umbrella is pulled in
  // to the chest and the other hand is on its handle too.
  const bob = Number.isNaN(p.walk) ? 0 : Math.abs(Math.cos(p.walk)) * 1.2;
  const lean = p.wind * 0.35 * p.face;
  const hx = lerp(13, 12, grip);
  const hy = lerp(-53 - bob, -46, grip);
  g.strokeStyle = coat;
  g.lineCap = 'round';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(8, -44);
  g.lineTo(hx, hy + 1);
  g.stroke();
  g.fillStyle = look.skin;
  g.beginPath();
  g.arc(hx, hy, 3.2, 0, TAU);
  g.fill();
  const handle = { x: hx + 4.5 * Math.sin(lean), y: hy - 4.5 * Math.cos(lean) };
  const reach = (x: number, y: number) => ({ x: lerp(x, handle.x, grip), y: lerp(y, handle.y, grip) });
  const elbow = p.carry ? reach(-17, -40) : reach(-10, -26 + sw * 2);
  const hand = p.carry ? reach(-18, -40) : reach(-10, -25 + sw * 2);
  g.strokeStyle = coat;
  g.beginPath();
  g.moveTo(-8, -44);
  g.lineTo(elbow.x, elbow.y);
  g.stroke();
  g.fillStyle = look.skin;
  g.beginPath();
  g.arc(hand.x, hand.y, 3.2, 0, TAU);
  g.fill();
  if (p.carry) p.carry(g, -22, -48);
  // The umbrella: its shaft from the hand, its canopy opening out from a furled spike; leaning into the wind. Blown back
  // over the head, it goes behind it.
  const brolly = () => {
    if (!look.brolly || p.open <= 0.01) return;
    const o = easeOut(clamp(p.open));
    // A gust past 1 presses the canopy flatter and narrower.
    const pressed = clamp((Math.abs(p.wind) - 1.2) / 1.4);
    g.save();
    g.translate(hx, hy);
    g.rotate(lean);
    g.strokeStyle = '#1b1b24';
    g.lineWidth = 1.8;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(0, -26);
    g.stroke();
    const rw = lerp(4, 30, o) * (1 - 0.12 * pressed);
    const rh = lerp(14, 13, o) * (1 - 0.45 * pressed);
    g.fillStyle = lit(s, look.brolly);
    g.beginPath();
    g.moveTo(-rw, -22 + (1 - o) * 8);
    g.quadraticCurveTo(-rw * 0.9, -22 - rh * 1.6, 0, -24 - rh * 1.2);
    g.quadraticCurveTo(rw * 0.9, -22 - rh * 1.6, rw, -22 + (1 - o) * 8);
    // Scalloped hem.
    const n = 4;
    for (let i = n; i > 0; i--) {
      const ax = rw - ((n - i + 0.5) * 2 * rw) / n;
      g.quadraticCurveTo(ax, -18 + (1 - o) * 8, rw - ((n - i + 1) * 2 * rw) / n, -22 + (1 - o) * 8);
    }
    g.closePath();
    g.fill();
    g.fillStyle = withAlpha(s.rim, 0.3);
    g.beginPath();
    g.ellipse(-rw * 0.3, -22 - rh * 1.2, rw * 0.35, 3, -0.2, 0, TAU);
    g.fill();
    if (s.cover > 0.01) {
      g.fillStyle = withAlpha(s.snow, 0.9 * s.cover);
      g.beginPath();
      g.ellipse(0, -24 - rh * 1.1, rw * 0.5, 3.5, 0, 0, TAU);
      g.fill();
    }
    g.restore();
  };
  const behind = lean < -0.35;
  if (behind) brolly();
  // The head: tipped back to look up, eyes up.
  g.save();
  g.translate(0, -52);
  g.rotate(-0.62 * p.up);
  g.fillStyle = look.skin;
  g.beginPath();
  g.arc(0, -8, 9, 0, TAU);
  g.fill();
  g.fillStyle = look.hair;
  g.beginPath();
  g.arc(0, -10.5, 9.2, Math.PI * 1.02, Math.PI * 1.98);
  g.fill();
  for (const ex of [1.5, 6.5]) {
    const ey = -8 - 1.6 * p.up;
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(ex, ey, 2.6, 0, TAU);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex + 0.9, -8.4 - 2.6 * p.up, 1.35, 0, TAU);
    g.fill();
    // Holding on, they squint into the gust: the lids close down to a slit.
    if (grip > 0.01) {
      g.save();
      g.beginPath();
      g.arc(ex, ey, 2.7, 0, TAU);
      g.clip();
      g.fillStyle = look.skin;
      g.fillRect(ex - 3, ey - 3, 6, 3 * grip);
      g.fillRect(ex - 3, ey + 3 - 1.6 * grip, 6, 1.6 * grip);
      g.restore();
      g.strokeStyle = '#0b0d24';
      g.lineWidth = 0.9;
      g.beginPath();
      g.moveTo(ex - 2.6, ey - 3 + 3 * grip);
      g.lineTo(ex + 2.6, ey - 3 + 3 * grip);
      g.stroke();
    }
  }
  g.restore();
  if (!behind) brolly();
  void t;
  g.restore();
}

// --- Weather (screen space) ----------------------------------------------------------------------------------------------------

/** Falling snow in three depths, `a` 0..1. Frozen when `t` stands still. */
export function drawSnow(g: G, t: number, a: number, wind = 0.15): void {
  if (a <= 0.01) return;
  g.save();
  g.fillStyle = '#f4f7ff';
  for (const [layer, n, r, v] of [[0, 80, 1.4, 34], [1, 54, 2.3, 58], [2, 22, 3.4, 92]] as const) {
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

/** The bars of a betting slip's barcode, as [width, gap] pairs along it. */
const SLIP_BARS = [
  [1.2, 0.7], [0.6, 0.7], [0.6, 1.1], [1.6, 0.7], [0.6, 0.7], [1, 1.1], [0.6, 0.7], [1.6, 0.7], [1, 1.1], [0.6, 0.7],
  [1.2, 0.7], [0.6, 1.1], [1.6, 0.7],
] as const;
/** A betting slip: a paper ticket 40 by 26 (times `k`) with a torn-off stub, a bold line and two fine ones printed on
 *  it, and a barcode, at (x, y), turned `rot`. `lie` 1 lays it flat on the street, seen at a slant; 0 stands it up in
 *  the air, tumbling (`flip`), but never so edge-on that it thins to a dash. */
export function drawSlip(g: G, x: number, y: number, rot: number, flip: number, a: number, k = 1, lie = 0): void {
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  g.translate(x, y);
  g.scale(1, lerp(1, 0.42, lie));
  g.rotate(rot);
  g.scale(k, k * lerp(Math.max(0.5, Math.abs(Math.cos(flip))), 1, lie));
  g.fillStyle = '#f2efe6';
  g.beginPath();
  g.roundRect(-20, -13, 40, 26, 2.5);
  g.fill();
  g.fillStyle = '#e4dfd1';
  g.beginPath();
  g.roundRect(11, -13, 9, 26, [0, 2.5, 2.5, 0]);
  g.fill();
  g.fillStyle = '#c4bdab';
  for (let py = -11.2; py < 11.5; py += 3.2) g.fillRect(10.6, py, 0.9, 1.5);
  g.fillStyle = '#55607c';
  g.fillRect(-16, -8.5, 20, 3.2);
  g.fillStyle = '#a6adbd';
  g.fillRect(-16, -2.5, 23, 2);
  g.fillRect(-16, 1.5, 16, 2);
  g.fillStyle = '#3c4150';
  let bx = -16;
  for (const [w, gap] of SLIP_BARS) {
    g.fillRect(bx, 5.5, w, 4.5);
    bx += w + gap;
  }
  g.restore();
}

/** A road car's driver (Rush Hour's car, its wheels at (x, y), scale s) gone wide-eyed: `wide` 0..1, a little over as
 *  the eyes snap open. Bigger whites with small pupils glancing up and back, laid over the driver's own eyes inside
 *  the car's window. */
export function drawWideEyes(g: G, x: number, y: number, s: number, wide: number): void {
  if (wide <= 0.01) return;
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  // Rush Hour's window, so the eyes stay inside it.
  g.beginPath();
  g.moveTo(-19, -27);
  g.bezierCurveTo(-18, -40, 8, -43, 15, -27);
  g.closePath();
  g.clip();
  const r = 3.6 + 2.2 * wide;
  for (const [ex, out] of [[-7.5, -1], [1.5, 1]] as const) {
    const cx = ex + 0.9 * out * Math.min(1, wide);
    const cy = -32 - 0.3 * wide;
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(cx, cy, r, 0, TAU);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(cx - 0.9 * Math.min(1, wide), cy - 1.1 * Math.min(1, wide), lerp(1.9, 1, clamp(wide)), 0, TAU);
    g.fill();
  }
  g.restore();
}
