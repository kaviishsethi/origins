// Ep 6, Busiest Ever: its world. Solana's road crosses a desert gorge on a long suspension bridge, seen from the side
// through 2026: a February noon, a May afternoon, July heat haze, the July night the deck was widened, the August night
// of the near miss and an October dusk, when the canyon's rim glows rose; and once, in July, from the top of the
// bridge's east tower, looking down the deck (the view from the tower, at the end of this file).
//
// Behind the bridge an escarpment rises to the canyon's rim. Small huts stand on the rim (the hosting companies), one
// window for each guard's machine they hold, and from under each window a dark wire runs down the rock to that guard's
// booth: seven booths hang from the biggest hut. Along the deck's far railing stand the road's guards from Eps 1 and 2
// in 24 small booths, each with a lamp. The deck carries three lanes until the night of July 29 and five after it: two
// lanes slide out from under its near edge, two-thirds wider (the far railing and its booths stay put). At the bridge's
// near end, on the plateau behind the road, stands Western Union's little mint. The road, its cars and the guards are
// the series' own; the canyon is this episode's. Everything is drawn in world space over any span, so the camera can
// travel along the bridge.
//
// Draw the side view back to front: drawSky, drawMesas, drawWall, drawHuts, drawWires, drawLand, drawHaze, drawBridge,
// drawDeck, drawMint, drawBooths (the painted line with them), drawForeground, then the traffic, far lane first: for
// each vehicle drawBeam first, then its ring's far half (drawRing 'back'), the vehicle (drawCar, drawBot, drawDollarVan,
// drawCrate), and its ring's near half ('front').
// Things carrying type take the shot's Frame: type shows only at 22 px or more on the stage and only while its whole
// box is in frame, so nothing is ever read cut.
// No thin white or cream strokes stand in for light, haze, water or motion: a flash is a soft round bloom, the haze
// bleaches, the river is one flat band, the wires are dark conduits, and the cars drive with `speed: 0` (no speed lines).

import { clamp, hash, lerp, setFont } from '../../engine/kit.ts';
import { drawGlow, withAlpha } from '../../history/toon.ts';
import * as F1 from '../fastestRoad/world.ts';
import * as Rd from '../rushHour/world.ts';

type G = CanvasRenderingContext2D;
type Pt = { x: number; y: number };
const TAU = Math.PI * 2;
/** The series' cars (Rush Hour's). */
export const { mix, drawCar } = Rd;
export type { CarLook } from '../rushHour/world.ts';
/** Ep 3's grey bot box, its empty window filled over again so it carries no glint (this film draws no thin light lines). */
export function drawBot(g: G, x: number, y: number, s: number, o: Parameters<typeof Rd.drawBot>[4], sky: Parameters<typeof Rd.drawBot>[5]): void {
  Rd.drawBot(g, x, y, s, o, sky);
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = '#262a38';
  g.beginPath();
  g.roundRect(13, -38, 19, 15, 3);
  g.fill();
  g.restore();
}

// --- The light ---------------------------------------------------------------------------------------------------------

/** One moment of 2026 in the canyon: the road's colours (Rush Hour's Sky) and the canyon's own. Rush Hour's `far`,
 *  `hill`, `near` and `ground` are here the mesas on the horizon, the plateau behind the road, the gorge's rock faces
 *  and the ground in front of the road. */
export interface Canyon extends Rd.Sky {
  /** The moon, 0..1, at (sunX, sunY) when the sun is down. */
  moon: number;
  /** The escarpment's rock, its lit bands (the caprock under the rim) and its shadowed bands. */
  wall: string;
  wallHi: string;
  wallLo: string;
  /** The inner gorge under the deck, in shade. */
  gorge: string;
  /** Alpenglow: the rose light on the rim at October's dusk, 0..1. */
  glow: number;
  river: string;
  riverLo: string;
  sage: string;
  /** The desert in flower, 0..1 (May's palette; nothing in this world draws flowers since the film's first review, but
   *  the field stays, as Ep 7's world builds a Canyon of its own). */
  bloom: number;
  /** July's heat haze, bleaching the far desert toward a pale ochre, 0..1. */
  haze: number;
  /** The bridge's paint. */
  steel: string;
  steelLo: string;
  /** The huts' walls, and the light in their windows (gold: it is light). */
  hut: string;
  window: string;
  /** The colour shadows fall to, and how far the built things are dimmed toward it. */
  shade: string;
  dim: number;
}

/** A desert night: indigo sky, moonlit low over the horizon so the buttes stand dark against it; rust rock. The base of
 *  July 29's and August 12's nights, and the end card's. */
const NIGHT: Canyon = {
  top: '#060824', mid: '#161d52', low: '#5c4079', sun: '#eef2ff', sunX: 1040, sunY: 150, sunR: 0, stars: 1, cloud: '#1b1d4a',
  far: '#150f2c', hill: '#3a2a4e', near: '#0e0818', ground: '#35284a', deck: '#4b5088', deckLo: '#363a6b', asphalt: '#191c3c',
  line: '#4e5388', rim: '#9f8cff', glass: '#26386a', glassLo: '#141c40', lit: 1, moon: 1,
  wall: '#4c2a3a', wallHi: '#613747', wallLo: '#391f31', gorge: '#2a1830', glow: 0, river: '#2a3672', riverLo: '#1a2352',
  sage: '#2f3648', bloom: 0, haze: 0, steel: '#41608f', steelLo: '#2c416b', hut: '#5e4a66', window: '#ffd27a',
  shade: '#0a0820', dim: 0.3,
};
/** February's noon: the clear desert day, terracotta in full sun, the river turquoise. */
const NOON: Canyon = {
  top: '#2876c2', mid: '#6db4e0', low: '#d4ebee', sun: '#fffbeb', sunX: 990, sunY: 84, sunR: 30, stars: 0, cloud: '#ffffff',
  far: '#d2a492', hill: '#d9a46c', near: '#a3533a', ground: '#dcab72', deck: '#f4efe6', deckLo: '#cbc2b4', asphalt: '#3d495b',
  line: '#f8f0dc', rim: '#ffffff', glass: '#92c3ea', glassLo: '#4d80b3', lit: 0, moon: 0,
  wall: '#c4623c', wallHi: '#e2995e', wallLo: '#a04c34', gorge: '#58303e', glow: 0, river: '#3dbbb3', riverLo: '#268c90',
  sage: '#8ea77a', bloom: 0, haze: 0, steel: '#2ea6a4', steelLo: '#1e7c82', hut: '#efdcbc', window: '#ffe9b0',
  shade: '#3a2a40', dim: 0,
};
/** May's afternoon: warmer, the sun lower. */
const BLOOM: Canyon = {
  top: '#3a7fc0', mid: '#8ac2e2', low: '#f6e2c6', sun: '#fff2d6', sunX: 1080, sunY: 156, sunR: 32, stars: 0, cloud: '#fff6ec',
  far: '#cca296', hill: '#c8a66c', near: '#a4583c', ground: '#c9a76e', deck: '#f4ece0', deckLo: '#cbbfae', asphalt: '#3d475a',
  line: '#f8eed8', rim: '#fff6e4', glass: '#9cc6e6', glassLo: '#5682b0', lit: 0, moon: 0,
  wall: '#c86840', wallHi: '#e9a46a', wallLo: '#a5513a', gorge: '#5a3040', glow: 0, river: '#40bbb1', riverLo: '#2a8c8e',
  sage: '#86ad74', bloom: 1, haze: 0, steel: '#2ea6a4', steelLo: '#1e7c82', hut: '#f0dcbc', window: '#ffe9b0',
  shade: '#3a2a40', dim: 0,
};
/** July's heat: the sky bleached toward a pale ochre, the far rock and the plateau under a pale ochre veil (drawHaze). */
const HAZE: Canyon = {
  top: '#9cbccc', mid: '#d8dcc8', low: '#f4e0b6', sun: '#ffffff', sunX: 860, sunY: 70, sunR: 38, stars: 0, cloud: '#ffffff',
  far: '#e4c8b4', hill: '#e2b27c', near: '#b4643e', ground: '#e6bc84', deck: '#f6f0e6', deckLo: '#d4c8b6', asphalt: '#46505e',
  line: '#faf2de', rim: '#ffffff', glass: '#a8cce4', glassLo: '#6a90b4', lit: 0, moon: 0,
  wall: '#d07a4a', wallHi: '#efb27a', wallLo: '#b06040', gorge: '#5e3442', glow: 0, river: '#58c2b6', riverLo: '#389a96',
  sage: '#a3a782', bloom: 0, haze: 1, steel: '#38aca8', steelLo: '#248888', hut: '#f4e4c8', window: '#ffe9b0',
  shade: '#4a3a44', dim: 0,
};
/** July 29's night, when the deck was widened: moonless, a glow of summer rust low in the sky behind the buttes. */
const SPARKS: Canyon = { ...NIGHT, mid: '#191c4c', low: '#663a62', moon: 0, wall: '#4f2a36', wallHi: '#633745' };
/** August 12's night, the near miss. */
const MISS: Canyon = { ...NIGHT };
/** October's dusk: the sun just set; the rim and the caprock under it lit rose (the alpenglow) above a face already in
 *  violet shadow, and the gorge in night. */
const DUSK: Canyon = {
  top: '#1b1f50', mid: '#5c4688', low: '#f2a490', sun: '#ffd6b8', sunX: 240, sunY: 300, sunR: 0, stars: 0.35, cloud: '#e8a0a8',
  far: '#a07090', hill: '#4e3458', near: '#3a2442', ground: '#46304e', deck: '#a99cba', deckLo: '#7d7096', asphalt: '#2a2846',
  line: '#dccce6', rim: '#ffc4c8', glass: '#7a6aa2', glassLo: '#3c3466', lit: 0.7, moon: 0,
  wall: '#563862', wallHi: '#89577a', wallLo: '#3e2850', gorge: '#1e1432', glow: 1, river: '#3c4c84', riverLo: '#253060',
  sage: '#5a5a6e', bloom: 0, haze: 0, steel: '#4c6c9c', steelLo: '#36527c', hut: '#dcaab4', window: '#ffd27a',
  shade: '#1a1030', dim: 0.18,
};

const LIGHTS: readonly Canyon[] = [NIGHT, NOON, BLOOM, HAZE, SPARKS, MISS, DUSK];
/** The year's moments, as points `canyonAt` takes: a desert night (the end card's), February's noon, May, July, the
 *  night of July 29, the August night of the near miss and October's dusk. */
export const LIGHT = { night: 0, noon: 1, bloom: 2, haze: 3, sparks: 4, miss: 5, dusk: 6 } as const;

/** The canyon at d, a point between two of the year's moments (LIGHT). */
export function canyonAt(d: number): Canyon {
  const i = clamp(Math.floor(d), 0, LIGHTS.length - 2);
  return mixLights(i, i + 1, clamp(d - i));
}

/** The canyon `p` of the way from one of the year's moments to any other (LIGHT), straight across. */
export function mixLights(from: number, to: number, p: number): Canyon {
  const a = LIGHTS[from];
  const b = LIGHTS[to];
  const out: Record<string, string | number> = {};
  for (const k of Object.keys(a) as (keyof Canyon)[]) {
    const va = a[k];
    const vb = b[k];
    out[k] = typeof va === 'number' ? lerp(va, vb as number, p) : mix(va, vb as string, p);
  }
  return out as unknown as Canyon;
}

/** A built thing's colour in this light. */
export const lit = (s: Canyon, c: string) => mix(c, s.shade, s.dim);

// --- Layout ----------------------------------------------------------------------------------------------------------------
//
// On the 1280x720 stage at zoom 1 the whole bridge fits across the frame: the rim and its huts in the upper third, the
// lamps and the deck in the lower middle, the deck's near edge well above the caption band (the bottom 90 px).

/** Where the sky meets the land beyond the rim. */
export const HORIZON = 232;
/** The canyon's rim: the top of the escarpment behind the bridge, where the huts stand. */
export const RIM = 236;
/** The escarpment's foot: the level of the plateau the road crosses (behind the road on the land either side). */
export const BENCH = 410;
/** The river at the bottom of the gorge. */
export const RIVER = 702;
/** The bridge: where it leaves the land on each side of the gorge. */
export const BRIDGE = { x0: 150, x1: 1130 } as const;
/** The deck: its far railing (where the booths stand), the railing's height and the depth of the girder under the
 *  deck's near edge. */
export const DECK = { rail: 480, railH: 16, fascia: 12 } as const;
/** One lane's width across the deck, as the screen shows it (the deck is seen from a little above). */
export const LANE = 15;
/** The scale cars are drawn at on the deck: 40 px long, the series' car at 0.55. */
export const CAR_S = 0.55;
/** Where wheels in lane i touch (0 is the far lane, by the booths). */
export const laneY = (i: number) => DECK.rail + (i + 0.75) * LANE;
/** The deck's near edge with `lanes` lanes: three until July 29, five after (two-thirds wider). */
export const lipY = (lanes: number) => DECK.rail + lanes * LANE;
/** The booths: 24 along the far railing, `step` apart from the first at `first`. */
export const BOOTH = { w: 24, h: 30, first: 180, step: 40, count: 24 } as const;
export const BOOTHS: readonly number[] = Array.from({ length: BOOTH.count }, (_, k) => BOOTH.first + k * BOOTH.step);
/** A booth's lamp: its middle's height and its radius. */
export const LAMP = { y: DECK.rail - BOOTH.h - 15, r: 6 } as const;
/** The painted line after the eighth booth: a third of the 24, a short divider between it and the ninth, from the
 *  booths' roofs down to the curb, never out across the lanes. Its width fills the gap between the two booths. */
export const LINE_X = (BOOTHS[7] + BOOTHS[8]) / 2;
const LINE_W = BOOTH.step - BOOTH.w - 2;
/** The huts on the rim (the hosting companies): each holds the machines of the booths `first`..`first + count - 1`,
 *  one window apiece, and stands above them. The first holds seven: 7 of 24 is 29%. */
export interface Hut {
  first: number;
  count: number;
  /** Its middle, and its width. */
  x: number;
  w: number;
}
export const HUT_H = 22;
export const HUTS: readonly Hut[] = (() => {
  const out: Hut[] = [];
  let first = 0;
  for (const count of [7, 3, 4, 2, 5, 3]) {
    out.push({ first, count, x: (BOOTHS[first] + BOOTHS[first + count - 1]) / 2, w: count * 10 + 6 });
    first += count;
  }
  return out;
})();
/** The hut that holds booth k's machine. */
export const hutOf = (k: number) => HUTS.findIndex((h) => k >= h.first && k < h.first + h.count);
/** The bridge's towers, standing on the land at each end, and the main cable's lowest point at mid-span. */
export const TOWER = { x: [BRIDGE.x0 - 6, BRIDGE.x1 + 6] as const, top: 296 } as const;
const CABLE = { top: TOWER.top + 8, low: 410 } as const;
/** Western Union's mint, on the plateau just behind the road at the bridge's near end: its walls' extent, the ground it
 *  stands on, its height, and its press bay (where each crate is stamped, the crate's wheels on the bay's floor). */
export const MINT = { x0: 20, x1: 94, base: DECK.rail - 3, h: 56, bay: { x0: 43, x1: 81, top: DECK.rail - 39 } } as const;
/** The sky reaches this far up, and the ground this far down, for shots pulled far back. */
const SKY_TOP = -1100;
const DEEP = 1500;

/** The world a shot's frame sees, and its zoom: for a camera on (fx, fy) at zoom z on the 1280x720 stage,
 *  x0 = fx − 640 / z, x1 = fx + 640 / z, y0 = fy − 360 / z, y1 = fy + 360 / z. */
export interface Frame {
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  zoom: number;
  /** Boxes laid over the stage (in world units here; the corner's series mark and date, an alert card), each as opaque
   *  as `a`: type treats their edges as the frame's, so none shows sliced or under them. */
  shields?: readonly { x0: number; y0: number; x1: number; y1: number; a: number }[];
}

/** How far type `size` world px tall shows in this frame, 0..1: only at 22 px or more on the stage, and only while its
 *  box [l, r] x [t, b] is whole in the frame and clear of its shields (it fades out over the last 10 px before an edge
 *  would cut it). */
export function legible(frame: Frame, size: number, l: number, t: number, r: number, b: number): number {
  const margin = Math.min(l - frame.x0, frame.x1 - r, t - frame.y0, frame.y1 - b) * frame.zoom;
  let show = clamp(size * frame.zoom - 21) * clamp(margin / 10);
  for (const s of frame.shields ?? []) {
    const gap = Math.max(s.x0 - r, l - s.x1, s.y0 - b, t - s.y1) * frame.zoom;
    show *= 1 - s.a * (1 - clamp(gap / 10));
  }
  return show;
}

// --- The sky and the mesas -------------------------------------------------------------------------------------------------

const STARS = Array.from({ length: 520 }, (_, i) => ({
  x: lerp(-1700, 3300, hash(i * 3 + 1)),
  y: lerp(SKY_TOP + 200, HORIZON - 24, hash(i * 3 + 2) ** 0.8),
  r: 0.6 + hash(i * 3 + 3) * 1.3,
}));
/** A few flat-bottomed clouds, high over the desert: x, y, width. */
const CLOUDS: [number, number, number][] = [[-640, 110, 150], [-90, 64, 110], [1100, 128, 150], [860, 82, 120], [1420, 120, 160], [1980, 70, 130]];
const CLOUD_SPAN = 4200;

/** The sky over [x0, x1]: its colours down to the horizon, stars and the moon at night, the sun by day, and clouds. No
 *  star shows under the frame's shields (beside the corner's lettering one would read as a full stop). */
export function drawSky(g: G, s: Canyon, t: number, x0: number, x1: number, frame?: Frame): void {
  const lg = g.createLinearGradient(0, 0, 0, HORIZON + 4);
  lg.addColorStop(0, s.top);
  lg.addColorStop(0.55, s.mid);
  lg.addColorStop(1, s.low);
  g.fillStyle = s.top;
  g.fillRect(x0, SKY_TOP, x1 - x0, -SKY_TOP + 1);
  g.fillStyle = lg;
  g.fillRect(x0, 0, x1 - x0, HORIZON + 10);
  if (s.stars > 0.01) {
    g.fillStyle = '#eef0ff';
    for (const [i, st] of STARS.entries()) {
      if (st.x < x0 || st.x > x1) continue;
      if (frame?.shields?.some((b) => b.a > 0.01 && st.x > b.x0 - 6 && st.x < b.x1 + 6 && st.y > b.y0 - 6 && st.y < b.y1 + 6)) continue;
      g.globalAlpha = s.stars * (0.45 + 0.4 * Math.sin(t * 1.3 + i)) * clamp((HORIZON - st.y) / 150);
      g.beginPath();
      g.arc(st.x, st.y, st.r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  if (s.moon > 0.01) {
    drawGlow(g, '#dfe6ff', s.sunX, s.sunY, 140, 0.32 * s.moon);
    g.globalAlpha = s.moon;
    g.fillStyle = '#f3f5ff';
    g.beginPath();
    g.arc(s.sunX, s.sunY, 22, 0, TAU);
    g.fill();
    g.fillStyle = withAlpha('#c9cfee', 0.6);
    for (const [dx, dy, r] of [[-7, -5, 5.5], [6, 5, 4], [-2, 9, 3]]) {
      g.beginPath();
      g.arc(s.sunX + dx, s.sunY + dy, r, 0, TAU);
      g.fill();
    }
    g.globalAlpha = 1;
  }
  if (s.sunR > 0.5) {
    drawGlow(g, s.sun, s.sunX, s.sunY, s.sunR * (6 + 3 * s.haze), 0.5 + 0.3 * s.haze);
    g.fillStyle = s.sun;
    g.beginPath();
    g.arc(s.sunX, s.sunY, s.sunR, 0, TAU);
    g.fill();
  }
  const clouds = 1 - 0.75 * s.stars;
  if (clouds > 0.05) {
    g.save();
    g.globalAlpha *= clouds;
    for (const [i, [cx, y, w]] of CLOUDS.entries()) {
      const x = ((((cx - t * 4 + 1700) % CLOUD_SPAN) + CLOUD_SPAN) % CLOUD_SPAN) - 1700;
      if (x + w < x0 || x - w > x1) continue;
      cloud(g, x, y, w, s.cloud, s.top, i);
    }
    g.restore();
  }
}

function cloud(g: G, x: number, y: number, w: number, color: string, shadeTo: string, seed: number): void {
  g.save();
  g.beginPath();
  g.rect(x - w, y - w, w * 2, w + 6);
  g.clip();
  g.beginPath();
  g.roundRect(x - w / 2, y - 12, w, 18, 9);
  for (const [dx, dy, r] of [[-0.18, -11, 0.15], [0.08 + 0.06 * hash(seed), -13, 0.19], [0.3, -8, 0.11]]) {
    g.moveTo(x + (dx + r) * w, y + dy);
    g.arc(x + dx * w, y + dy, r * w, 0, TAU);
  }
  g.fillStyle = color;
  g.fill();
  g.clip();
  g.fillStyle = mix(color, shadeTo, 0.2);
  g.fillRect(x - w, y - 1, w * 2, 8);
  g.restore();
}

/** The tallest butte's middle. */
export const TALL_BUTTE = 430;
/** The mesas on the horizon beyond the rim: middle, half the width of the flat top, height, and how far back (1 is the
 *  farthest, palest). */
const MESAS: [number, number, number, number][] = [
  [-560, 90, 40, 1], [-210, 34, 58, 0.5], [120, 130, 46, 1], [TALL_BUTTE, 30, 70, 0.45], [700, 170, 34, 1], [1010, 64, 52, 0.6],
  [1330, 110, 42, 1], [1660, 40, 66, 0.5], [2000, 140, 38, 1],
];

/** The distant desert beyond the rim: flat-topped mesas and buttes on the horizon, crisp against the lighter sky low
 *  over it, each a cliff band under its flat top over a skirt of fallen rock, the farthest a little paler; their cliffs
 *  catch the light (rose in October's alpenglow). A shot can leave out the one whose middle is `without`. */
export function drawMesas(g: G, s: Canyon, x0: number, x1: number, without?: number): void {
  for (const pass of [1, 0]) {
    for (const [mx, hw, h, back] of MESAS) {
      if ((back > 0.75 ? 1 : 0) !== pass || mx === without) continue;
      const foot = h * 1.1;
      if (mx + hw + foot < x0 || mx - hw - foot > x1) continue;
      const top = HORIZON - h;
      const ledge = top + h * 0.45;
      const cliff = () => {
        g.moveTo(mx - hw - h * 0.08, ledge);
        g.lineTo(mx - hw, top);
        g.lineTo(mx + hw, top);
        g.lineTo(mx + hw + h * 0.08, ledge);
      };
      g.fillStyle = mix(s.far, s.low, 0.05 + 0.25 * back);
      g.beginPath();
      g.moveTo(mx - hw - foot, HORIZON + 6);
      g.quadraticCurveTo(mx - hw - h * 0.3, HORIZON - h * 0.12, mx - hw - h * 0.08, ledge);
      cliff();
      g.quadraticCurveTo(mx + hw + h * 0.3, HORIZON - h * 0.12, mx + hw + foot, HORIZON + 6);
      g.closePath();
      g.fill();
      g.fillStyle = withAlpha(s.glow > 0.05 ? '#ffb0bc' : s.rim, 0.1 + 0.32 * s.glow);
      g.beginPath();
      cliff();
      g.closePath();
      g.fill();
    }
  }
}

// --- The escarpment and the gorge --------------------------------------------------------------------------------------------

/** A band of rock between y0 and y1 across [x0, x1], its edges wandering a little. */
function band(g: G, x0: number, x1: number, y0: number, y1: number, color: string, seed: number): void {
  const wav = (x: number, k: number) => 2.2 * Math.sin(x * 0.012 + seed + k) + 1.3 * Math.sin(x * 0.037 + seed * 2.1 + k);
  const a = Math.floor(x0 / 12) * 12 - 12;
  const b = x1 + 24;
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(a, y0 + wav(a, 0));
  for (let x = a; x <= b; x += 12) g.lineTo(x, y0 + wav(x, 0));
  for (let x = b; x >= a; x -= 12) g.lineTo(x, y1 + wav(x, 1.7));
  g.closePath();
  g.fill();
}

/** The canyon's two receding tones under the plateau's level, both flat: the inner gorge's far wall (the escarpment
 *  carried down to the river, in shade, a little paler with the distance) and its near walls (darker), which step down
 *  from the land on either side toward the river (drawLand). */
const gorgeFar = (s: Canyon) => mix(mix(s.wall, s.gorge, 0.45), s.low, 0.12);
const gorgeNear = (s: Canyon) => mix(s.near, s.gorge, 0.5);

/** The escarpment behind the bridge across [x0, x1]: its caprock under the rim, its strata, the grooves and streaks the
 *  rain left on it, the face darkening toward its foot; below the plateau's level the inner gorge's far wall carried
 *  down in one flat tone to the river, one flat band. At dusk the alpenglow washes the top third of the face rose over
 *  the rest in shadow. The land on either side of the gorge and its near walls (drawLand) are drawn over its lower
 *  part. */
export function drawWall(g: G, s: Canyon, x0: number, x1: number): void {
  g.fillStyle = s.wall;
  g.fillRect(x0, RIM - 1, x1 - x0, BENCH - RIM + 4);
  // The strata: the caprock, the undercut beneath it, and softer bands down the face (in shadow at dusk).
  const pale = 1 - 0.75 * s.glow;
  band(g, x0, x1, RIM, RIM + 25, s.wallHi, 0.4);
  band(g, x0, x1, RIM + 25, RIM + 30, s.wallLo, 0.4);
  band(g, x0, x1, RIM + 60, RIM + 67, mix(s.wall, s.wallLo, 0.75), 2.2);
  band(g, x0, x1, RIM + 92, RIM + 104, mix(s.wall, s.wallHi, 0.4 * pale), 3.9);
  band(g, x0, x1, RIM + 128, RIM + 133, mix(s.wall, s.wallLo, 0.7), 5.1);
  band(g, x0, x1, RIM + 152, BENCH, mix(s.wall, s.wallHi, 0.18 * pale), 6.3);
  // Grooves the rain cut down the face below the caprock.
  for (let i = Math.floor(x0 / 67) - 1; i * 67 < x1 + 67; i++) {
    if (hash(i * 4.9 + 0.3) < 0.45) continue;
    const gx = i * 67 + hash(i * 2.1) * 40;
    const top = RIM + 30 + hash(i * 5.3) * 30;
    const w = 3 + hash(i * 7.7) * 4;
    g.fillStyle = withAlpha(s.wallLo, 0.5);
    g.beginPath();
    g.moveTo(gx, top);
    g.lineTo(gx + w, top + 14);
    g.lineTo(gx + w * 0.7, BENCH);
    g.lineTo(gx - w * 0.5, BENCH);
    g.closePath();
    g.fill();
  }
  // The face darkening toward its foot.
  const foot = g.createLinearGradient(0, RIM + 40, 0, BENCH);
  foot.addColorStop(0, withAlpha(s.wallLo, 0));
  foot.addColorStop(1, withAlpha(s.wallLo, 0.4));
  g.fillStyle = foot;
  g.fillRect(x0, RIM + 40, x1 - x0, BENCH - RIM - 40);
  // Streaks of desert varnish running down from the caprock.
  for (let i = Math.floor(x0 / 83) - 1; i * 83 < x1 + 83; i++) {
    if (hash(i * 5.7) < 0.35) continue;
    const sx = i * 83 + hash(i * 3.3) * 40;
    const sw = 5 + hash(i * 6.1) * 10;
    const len = 40 + hash(i * 7.9) * 80;
    const vg = g.createLinearGradient(0, RIM + 30, 0, RIM + 30 + len);
    vg.addColorStop(0, withAlpha(s.wallLo, 0.42));
    vg.addColorStop(1, withAlpha(s.wallLo, 0));
    g.fillStyle = vg;
    g.fillRect(sx, RIM + 30, sw, len);
  }
  // The alpenglow: the last light washing the top third of the face rose, fading out just below it into the shadow.
  if (s.glow > 0.01) {
    const third = (BENCH - RIM) / 3;
    const ag = g.createLinearGradient(0, RIM, 0, RIM + third + 16);
    ag.addColorStop(0, withAlpha('#ff9eb0', 0.74 * s.glow));
    ag.addColorStop(third / (third + 16), withAlpha('#ff9eb0', 0.6 * s.glow));
    ag.addColorStop(1, withAlpha('#ff9eb0', 0));
    g.fillStyle = ag;
    g.fillRect(x0, RIM - 1, x1 - x0, third + 17);
  }
  // The inner gorge's far wall, carried down to the river; the river, one flat band; the canyon floor below it.
  g.fillStyle = gorgeFar(s);
  g.fillRect(x0, BENCH, x1 - x0, RIVER - 10 - BENCH);
  g.fillStyle = s.river;
  g.fillRect(x0, RIVER - 10, x1 - x0, 24);
  g.fillStyle = gorgeNear(s);
  g.fillRect(x0, RIVER + 14, x1 - x0, DEEP - RIVER - 14);
}

// --- The huts on the rim and their wires ---------------------------------------------------------------------------------------

/** The huts on the rim, each `power(h)` 0..1 (0 is the near miss's dead hut): a small flat-roofed hut with one window per
 *  guard's machine it holds, lit gold after dark while it has power. */
export function drawHuts(g: G, s: Canyon, power: (h: number) => number, x0: number, x1: number): void {
  for (const [i, h] of HUTS.entries()) {
    const l = h.x - h.w / 2;
    if (l + h.w + 4 < x0 || l - 4 > x1) continue;
    const top = RIM - HUT_H;
    const on = clamp(power(i));
    g.fillStyle = lit(s, s.hut);
    g.fillRect(l, top, h.w, HUT_H + 1);
    g.fillStyle = withAlpha(s.shade, 0.2);
    g.fillRect(l + h.w - 5, top, 5, HUT_H + 1);
    // The roof slab, overhanging a little.
    g.fillStyle = lit(s, mix(s.hut, s.wallLo, 0.55));
    g.fillRect(l - 2, top - 4, h.w + 4, 5);
    // A window per machine.
    const light = on * (0.2 + 0.8 * s.lit);
    for (let j = 0; j < h.count; j++) {
      const wx = l + 5 + j * 10;
      const wy = top + 6;
      g.fillStyle = mix(lit(s, mix(s.glassLo, '#141020', 0.45)), s.window, light);
      g.fillRect(wx, wy, 6, 9);
      if (light > 0.3) drawGlow(g, s.window, wx + 3, wy + 4.5, 13, 0.4 * light);
    }
  }
}

/** Where booth k's wire leaves its hut (under the window holding its guard's machine) and where it plugs into the top of
 *  the booth's lamp. */
function wireEnds(k: number): { a: Pt; b: Pt } {
  const h = HUTS[hutOf(k)];
  return { a: { x: h.x - h.w / 2 + 8 + (k - h.first) * 10, y: RIM + 1 }, b: { x: BOOTHS[k], y: LAMP.y - LAMP.r - 3 } };
}

/** A point `u` along booth k's wire, 0 at its hut and 1 at its lamp: it drops over the rim, down the rock, and leans out
 *  to its booth. */
function wireAt(k: number, u: number): Pt {
  const { a, b } = wireEnds(k);
  const c = { x: a.x, y: lerp(a.y, b.y, 0.6) };
  const v = 1 - u;
  return { x: v * v * a.x + 2 * v * u * c.x + u * u * b.x, y: v * v * a.y + 2 * v * u * c.y + u * u * b.y };
}

/** The 24 wires down the rock: unlit conduits, whatever their huts and lamps are doing, in the rock's own colour so they
 *  never web the frame (by day the shade of its grooves, a dull violet after dark, the night rock's). */
export function drawWires(g: G, s: Canyon, x0: number, x1: number): void {
  const N = 30;
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = mix(mix(s.wall, s.wallLo, 0.75), lit(s, '#5a4a74'), s.lit);
  g.lineWidth = 2;
  for (let k = 0; k < BOOTH.count; k++) {
    const pts = Array.from({ length: N + 1 }, (_, i) => wireAt(k, i / N));
    if (Math.max(pts[0].x, pts[N].x) < x0 - 10 || Math.min(pts[0].x, pts[N].x) > x1 + 10) continue;
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (const p of pts.slice(1)) g.lineTo(p.x, p.y);
    g.stroke();
  }
  g.restore();
}

// --- The land either side of the gorge -------------------------------------------------------------------------------------------

/** How a rock edge wanders. */
const rough = (y: number, seed: number) => 4 * Math.sin(y * 0.09 + seed) + 2.5 * Math.sin(y * 0.23 + seed * 2.7);
/** No wander where the bridge lands on the rock, so the deck meets it cleanly. */
const calm = (y: number) => clamp((Math.abs(y - (DECK.rail + 45)) - 60) / 30);
/** The gorge's two edges at height y: where the land on each side drops into it. The gorge opens toward us, so lower on
 *  the screen (nearer) its edges stand further apart, down to the river. */
export const edgeL = (y: number) => BRIDGE.x0 - (Math.min(y, RIVER) - DECK.rail) * 0.18 + rough(y, 1.3) * calm(y);
export const edgeR = (y: number) => BRIDGE.x1 + (Math.min(y, RIVER) - DECK.rail) * 0.18 - rough(y, 4.1) * calm(y);

/** The gorge's near walls below the deck, from the top: each ledge's height and how far in from the gorge's edge it
 *  reaches. Between the ledges the walls drop as cliffs, leaning in a little. */
const LEDGES: readonly (readonly [number, number])[] = [[560, 70], [610, 170], [655, 300]];

/** The inner edge of the gorge's near wall on one side (−1 left, 1 right), from the plateau's level down: a narrow face
 *  under the land's edge, then at each of LEDGES a ledge stepping in toward the river and a cliff below it. */
function nearWall(side: -1 | 1): Pt[] {
  const edge = side < 0 ? edgeL : edgeR;
  const out: Pt[] = [];
  const at = (y: number, w: number) => out.push({ x: edge(y) - side * w, y });
  let y = BENCH;
  let w = 8;
  for (const [ly, lw] of [...LEDGES, [DEEP, 0] as const]) {
    for (let yy = y; yy < ly; yy += 6) at(yy, w + 0.12 * (yy - y));
    at(ly, w + 0.12 * (ly - y));
    if (lw > 0) at(ly, lw);
    y = ly;
    w = lw;
  }
  return out;
}

/** The land on both sides of the gorge across [x0, x1]: the plateau behind the road (a few clumps of scrub), the ground
 *  in front of it where people stand, and the gorge's near walls stepping down from
 *  their edges toward the river, in one flat tone darker than the far wall behind them. Nothing stands on the ground
 *  below `bare` (world y: a shot passes the top of the caption band, so the band shows bare ground). */
export function drawLand(g: G, s: Canyon, x0: number, x1: number, bare = Infinity): void {
  for (const side of [-1, 1] as const) {
    const edge = side < 0 ? edgeL : edgeR;
    const outer = side < 0 ? x0 - 30 : x1 + 30;
    const inner = nearWall(side);
    const reach = side < 0 ? Math.max(...inner.map((p) => p.x)) : Math.min(...inner.map((p) => p.x));
    if (side < 0 ? x0 > reach + 4 : x1 < reach - 4) continue;
    const ys: number[] = [];
    for (let y = BENCH; y < DEEP; y += 6) ys.push(y);
    ys.push(DEEP);
    // The near wall, from the land's edge in to its ledges and cliffs.
    g.fillStyle = gorgeNear(s);
    g.beginPath();
    for (const y of ys) g.lineTo(edge(y), y);
    for (const p of [...inner].reverse()) g.lineTo(p.x, p.y);
    g.closePath();
    g.fill();
    // The land itself.
    g.save();
    g.beginPath();
    g.moveTo(outer, BENCH);
    for (const y of ys) g.lineTo(edge(y), y);
    g.lineTo(outer, DEEP);
    g.closePath();
    g.clip();
    const a = Math.min(outer, edge(DEEP)) - 10;
    const w = Math.abs(outer - edge(BENCH)) + 400;
    const left = side < 0 ? a : edge(DEEP) - 10;
    const pg = g.createLinearGradient(0, BENCH, 0, DECK.rail);
    pg.addColorStop(0, mix(s.hill, s.wallLo, 0.3));
    pg.addColorStop(1, s.hill);
    g.fillStyle = pg;
    g.fillRect(left, BENCH - 2, w, DECK.rail - BENCH + 3);
    g.fillStyle = s.ground;
    g.fillRect(left, DECK.rail, w, DEEP - DECK.rail);
    // A few clumps of scrub on the plateau (none behind the mint).
    clumps(g, s, left, left + w, [BENCH + 20, BENCH + 48], 170, 0.4, side, bare, false);
    g.restore();
  }
}

/** Clumps of two or three sage bushes (with the odd stone, `stones`) along rows `ys` on one side of the gorge across
 *  [a, b], a clump every `step` or so where `keep` lets one stand, none over the gorge or below `bare`. */
function clumps(g: G, s: Canyon, a: number, b: number, ys: readonly number[], step: number, keep: number, side: -1 | 1, bare: number, stones: boolean): void {
  for (const [r, y] of ys.entries()) {
    if (y > bare) continue;
    for (let i = Math.floor(a / step) - 1; i * step < b + step; i++) {
      const seed = i * 7.3 + r * 131 + (stones ? 57 : 0);
      if (hash(seed * 1.3) > keep) continue;
      const cx = i * step + hash(seed * 2.1) * step * 0.7;
      const n = 2 + Math.floor(hash(seed * 4.7) * 2);
      for (let j = 0; j < n; j++) {
        const size = (stones ? 4 + r * 1.6 : 3.5 + r * 1.2) + hash(seed * 3.9 + j) * 2.2;
        const bx = cx + (j - (n - 1) / 2) * size * 2.1 + (hash(seed * 5.3 + j) - 0.5) * 4;
        const by = y + (hash(seed * 6.1 + j) - 0.5) * 5;
        if (by > bare || (side < 0 ? bx > edgeL(by) - size * 1.8 : bx < edgeR(by) + size * 1.8)) continue;
        if (!stones && bx > MINT.x0 - 12 && bx < MINT.x1 + 12) continue;
        if (stones && j === n - 1 && hash(seed * 8.9) < 0.35) stone(g, s, bx, by, size);
        else bush(g, s, bx, by, size);
      }
    }
  }
}

/** A stone lying on the ground at (x, y). */
function stone(g: G, s: Canyon, x: number, y: number, size: number): void {
  g.fillStyle = lit(s, mix(s.wallLo, s.ground, 0.35));
  g.beginPath();
  g.ellipse(x, y - size * 0.3, size * 0.9, size * 0.45, 0, 0, TAU);
  g.fill();
  g.fillStyle = withAlpha(s.rim, 0.25 * (1 - 0.5 * s.lit));
  g.beginPath();
  g.ellipse(x - size * 0.2, y - size * 0.5, size * 0.45, size * 0.24, 0, 0, TAU);
  g.fill();
}

/** A sage bush standing at (x, y), r across. */
function bush(g: G, s: Canyon, x: number, y: number, r: number): void {
  g.fillStyle = withAlpha(s.shade, 0.18);
  g.beginPath();
  g.ellipse(x, y + 0.5, r * 1.3, r * 0.3, 0, 0, TAU);
  g.fill();
  g.fillStyle = mix(s.sage, s.shade, 0.25 + 0.5 * s.dim);
  g.beginPath();
  g.arc(x - r * 0.55, y - r * 0.55, r * 0.7, 0, TAU);
  g.arc(x + r * 0.55, y - r * 0.5, r * 0.65, 0, TAU);
  g.arc(x, y - r * 0.85, r * 0.8, 0, TAU);
  g.fill();
  g.fillStyle = withAlpha(mix(s.sage, '#ffffff', 0.25), 0.7 * (1 - 0.6 * s.lit));
  g.beginPath();
  g.arc(x - r * 0.2, y - r * 1.15, r * 0.4, 0, TAU);
  g.fill();
}

/** The ground in front of the road on both sides of the gorge, from the road's near edge (`lanes` decides where that is)
 *  down: a few clumps of sage and stones with bare ground between them, and nothing below `bare` (world y: the top of
 *  the shot's caption band). Drawn after the deck. */
export function drawForeground(g: G, s: Canyon, x0: number, x1: number, lanes = 3, bare = Infinity): void {
  const lip = lipY(lanes);
  const ys = [548, 580, 622, 690, 790].filter((y) => y >= lip + 12);
  for (const side of [-1, 1] as const) {
    const [a, b] = side < 0 ? [x0, Math.min(x1, BRIDGE.x0)] : [Math.max(x0, BRIDGE.x1), x1];
    if (b > a) clumps(g, s, a, b, ys, 190, 0.42, side, bare, true);
  }
}

// --- The bridge -----------------------------------------------------------------------------------------------------------------

/** The main cable's height at x between the towers. */
export function cableY(x: number): number {
  const mid = (TOWER.x[0] + TOWER.x[1]) / 2;
  const u = (x - mid) / ((TOWER.x[1] - TOWER.x[0]) / 2);
  return lerp(CABLE.low, CABLE.top, u * u);
}

/** The bridge's steel across [x0, x1]: a tower on the land at each end, the main cable hung between them and held down
 *  behind each tower, and its hangers between the booths down to the railing. Drawn before the deck: the towers stand
 *  behind the road. */
export function drawBridge(g: G, s: Canyon, x0: number, x1: number): void {
  const steel = lit(s, s.steel);
  const steelLo = lit(s, s.steelLo);
  // The backstays down to their anchor blocks on the plateau.
  g.lineCap = 'round';
  for (const [i, tx] of TOWER.x.entries()) {
    const ax = tx + (i === 0 ? -44 : 44);
    if (Math.max(tx, ax) < x0 - 20 || Math.min(tx, ax) > x1 + 20) continue;
    g.strokeStyle = steelLo;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(tx, CABLE.top);
    g.lineTo(ax, DECK.rail - 10);
    g.stroke();
    g.fillStyle = lit(s, s.deckLo);
    g.fillRect(ax - 9, DECK.rail - 13, 18, 12);
  }
  // The hangers, between the booths.
  g.strokeStyle = steelLo;
  g.lineWidth = 1.3;
  g.beginPath();
  for (let k = 0; k < BOOTH.count - 1; k++) {
    const hx = BOOTHS[k] + BOOTH.step / 2;
    if (hx < x0 - 4 || hx > x1 + 4) continue;
    g.moveTo(hx, cableY(hx));
    g.lineTo(hx, DECK.rail - DECK.railH);
  }
  g.stroke();
  // The main cable.
  const a = Math.max(x0 - 10, TOWER.x[0]);
  const b = Math.min(x1 + 10, TOWER.x[1]);
  if (b > a) {
    g.strokeStyle = steelLo;
    g.lineWidth = 3.4;
    g.beginPath();
    for (let x = a; x <= b; x += 8) g.lineTo(x, cableY(x));
    g.lineTo(b, cableY(b));
    g.stroke();
  }
  // The towers.
  for (const tx of TOWER.x) {
    if (tx < x0 - 20 || tx > x1 + 20) continue;
    const base = DECK.rail + 2;
    const top = TOWER.top;
    g.fillStyle = steel;
    g.beginPath();
    g.moveTo(tx - 9, base);
    g.lineTo(tx - 6, top + 8);
    g.lineTo(tx + 6, top + 8);
    g.lineTo(tx + 9, base);
    g.closePath();
    g.fill();
    g.fillStyle = steelLo;
    g.beginPath();
    g.moveTo(tx + 2, base);
    g.lineTo(tx + 2, top + 8);
    g.lineTo(tx + 6, top + 8);
    g.lineTo(tx + 9, base);
    g.closePath();
    g.fill();
    // Its struts (seen end-on) and the saddle on top that carries the cable.
    g.fillStyle = steelLo;
    for (const y of [top + 46, top + 104]) g.fillRect(tx - 8, y, 16, 6);
    g.fillRect(tx - 9, top, 18, 10);
    g.fillStyle = steel;
    g.fillRect(tx - 10, top - 3, 20, 4);
  }
}

/** The road over [x0, x1], on the land at either end and across the bridge between, `lanes` wide: three until July 29,
 *  five after, and in between while the two new lanes slide out from under the deck's near edge (their asphalt a shade
 *  newer and darker than the old). The far kerb, the lanes' dashes and the near edge line; on the bridge the far railing
 *  and the girder under the near edge, which rides out with the new lanes. */
export function drawDeck(g: G, s: Canyon, x0: number, x1: number, lanes = 3): void {
  const lip = lipY(lanes);
  const old = lipY(Math.min(lanes, 3));
  g.fillStyle = s.asphalt;
  g.fillRect(x0, DECK.rail, x1 - x0, old - DECK.rail);
  if (lanes > 3) {
    g.fillStyle = mix(s.asphalt, s.shade, 0.18);
    g.fillRect(x0, old, x1 - x0, lip - old);
  }
  // The far kerb, the edge lines and the dashes between the lanes (one more between each pair of lanes as they open).
  g.fillStyle = lit(s, s.deckLo);
  g.fillRect(x0, DECK.rail - 2, x1 - x0, 3);
  g.fillStyle = withAlpha(s.line, 0.5);
  g.fillRect(x0, DECK.rail + 2.5, x1 - x0, 1.4);
  g.fillRect(x0, lip - 3.5, x1 - x0, 1.4);
  g.fillStyle = withAlpha(s.line, 0.85);
  for (let i = 1; i < lanes - 0.4; i++) {
    const y = DECK.rail + i * LANE - 0.8;
    for (let x = Math.floor(x0 / 34) * 34; x < x1; x += 34) {
      const l = Math.max(x0, x);
      const r = Math.min(x1, x + 18);
      if (r > l) g.fillRect(l, y, r - l, 1.6);
    }
  }
  // The near side: on the bridge the girder under the deck's edge, on the land a kerb.
  const ba = Math.max(x0, BRIDGE.x0);
  const bb = Math.min(x1, BRIDGE.x1);
  if (bb > ba) {
    g.fillStyle = lit(s, s.deck);
    g.fillRect(ba, lip, bb - ba, DECK.fascia);
    g.fillStyle = lit(s, s.deckLo);
    g.fillRect(ba, lip + DECK.fascia - 3, bb - ba, 3);
    g.fillStyle = withAlpha(s.shade, 0.25);
    for (let x = Math.ceil(ba / 40) * 40; x < bb; x += 40) g.fillRect(x, lip + 2, 1.2, DECK.fascia - 4);
  }
  for (const [la, lb] of [[x0, Math.min(x1, BRIDGE.x0)], [Math.max(x0, BRIDGE.x1), x1]]) {
    if (lb <= la) continue;
    g.fillStyle = lit(s, s.deck);
    g.fillRect(la, lip, lb - la, 3);
    g.fillStyle = withAlpha(s.shade, 0.2);
    g.fillRect(la, lip + 3, lb - la, 2);
  }
  // The far railing along the bridge, behind the booths.
  const ra = Math.max(x0, BRIDGE.x0);
  const rb = Math.min(x1, BRIDGE.x1);
  if (rb > ra) {
    const top = DECK.rail - DECK.railH;
    g.fillStyle = lit(s, s.steelLo);
    for (let x = Math.ceil(ra / 20) * 20; x <= rb; x += 20) g.fillRect(x - 1, top, 2, DECK.railH);
    g.fillStyle = lit(s, s.steel);
    g.fillRect(ra, top - 1, rb - ra, 3);
    g.fillRect(ra, top + DECK.railH * 0.5, rb - ra, 1.6);
  }
}

// --- Western Union's mint ----------------------------------------------------------------------------------------------------

/** Western Union's mint (MINT): a small cream building with WESTERN UNION across its front in plain dark type (shown
 *  at 22 px or more, whole in frame) and a press bay facing the road, its steel ram `press` 0..1 of the way down (1: a
 *  crate struck under it). */
export function drawMint(g: G, s: Canyon, press: number, frame: Frame): void {
  const { x0, x1, base, h, bay } = MINT;
  const top = base - h;
  const w = x1 - x0;
  g.fillStyle = withAlpha(s.shade, 0.22);
  g.fillRect(x0 - 2, base - 1, w + 8, 3);
  g.fillStyle = lit(s, '#f4ead6');
  g.fillRect(x0, top, w, h);
  g.fillStyle = lit(s, '#ddd0b8');
  g.fillRect(x1 - 7, top, 7, h);
  // The roof slab and the name band under it.
  g.fillStyle = lit(s, '#c7b294');
  g.fillRect(x0 - 3, top - 4, w + 6, 5);
  g.fillStyle = lit(s, '#e9dcc2');
  g.fillRect(x0 + 3, top + 3, w - 13, 13);
  // The press bay: dark inside, the ram on its piston.
  g.fillStyle = lit(s, '#2a2436');
  g.fillRect(bay.x0, bay.top, bay.x1 - bay.x0, base - bay.top);
  const ramH = 6;
  const ramBottom = lerp(bay.top + 3 + ramH, base - 37 * CAR_S, clamp(press));
  g.fillStyle = lit(s, '#8f97a8');
  g.fillRect((bay.x0 + bay.x1) / 2 - 2, bay.top, 4, ramBottom - ramH - bay.top);
  g.fillStyle = lit(s, '#b5bccb');
  g.fillRect(bay.x0 + 3, ramBottom - ramH, bay.x1 - bay.x0 - 6, ramH);
  g.fillStyle = lit(s, '#6c7386');
  g.fillRect(bay.x0 + 3, ramBottom - 1.5, bay.x1 - bay.x0 - 6, 1.5);
  // The bay's frame.
  g.fillStyle = lit(s, '#c7b294');
  g.fillRect(bay.x0 - 2, bay.top - 2, bay.x1 - bay.x0 + 4, 2);
  g.fillRect(bay.x0 - 2, bay.top, 2, base - bay.top);
  g.fillRect(bay.x1, bay.top, 2, base - bay.top);
  // The name.
  setFont(g, 100, 800, 0);
  const size = Math.min(8.2, (0.86 * (w - 13) * 100) / g.measureText('WESTERN UNION').width);
  const a = legible(frame, size, x0 + 3, top + 3, x1 - 10, top + 16);
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  setFont(g, size, 800, 0);
  g.fillStyle = lit(s, '#1b1d36');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('WESTERN UNION', x0 + 3 + (w - 13) / 2, top + 9.8);
  g.restore();
}

// --- The booths ----------------------------------------------------------------------------------------------------------------

/** The booths along the far railing in [x0, x1], each with Ep 1's guard at its window and its lamp lit `on(k)` 0..1 (0 is
 *  dark, a little is dim) and flashing `flash(k)` 0..1 (a vote: a slow wave along the booths before October, all
 *  together after); and, as far as `line` 0..1 has painted it up from the curb, the line after the eighth booth, a bold
 *  coral divider between the two booths up to their roofs, bright under the lamps either side of it after dark (0: not
 *  painted). */
export function drawBooths(g: G, s: Canyon, t: number, on: (k: number) => number, flash: (k: number) => number, x0: number, x1: number, line = 0): void {
  if (line > 0.01 && LINE_X > x0 - 10 && LINE_X < x1 + 10) paintedLine(g, s, Math.max(clamp(on(7)), clamp(on(8))), clamp(line));
  for (let k = 0; k < BOOTH.count; k++) {
    const x = BOOTHS[k];
    if (x < x0 - 40 || x > x1 + 40) continue;
    booth(g, s, t, k, x, clamp(on(k)), clamp(flash(k)));
  }
}

/** The line after the eighth booth, a third: a coral divider as wide as the gap between the booths, painted `done` of
 *  the way from the curb up to the booths' roofs. It stops at the curb, so no vehicle ever drives across it. */
function paintedLine(g: G, s: Canyon, lamps: number, done: number): void {
  const top = DECK.rail - BOOTH.h - 4;
  const foot = DECK.rail + 1;
  const paint = '#ff5a4e';
  const h = (foot - top) * done;
  g.fillStyle = mix(lit(s, paint), paint, clamp(0.35 + lamps * s.lit));
  g.fillRect(LINE_X - LINE_W / 2, foot - h, LINE_W, h);
}

/** The brightest a lamp's flash gets: a warm cream, never white, inside its gold bloom. */
const FLASH_CORE = '#fff1cf';

/** The inside of a booth with no light after dark. */
const BOOTH_DARK = '#0d0b20';

function booth(g: G, s: Canyon, t: number, k: number, x: number, on: number, flash: number): void {
  const foot = DECK.rail;
  const top = foot - BOOTH.h;
  const l = x - BOOTH.w / 2;
  g.fillStyle = lit(s, '#f2e6d4');
  g.fillRect(l, top, BOOTH.w, BOOTH.h);
  g.fillStyle = lit(s, '#d6c5ae');
  g.fillRect(l + BOOTH.w - 6, top, 6, BOOTH.h);
  // The window and the guard in it: plain glass by day; after dark warm with the booth's light while its lamp is on,
  // and dark, the guard in shadow, while it is off.
  const wx = l + 3;
  const wy = top + 6;
  const ww = BOOTH.w - 10;
  const wh = 12;
  const inside = on * s.lit;
  const dark = s.lit * (1 - on);
  const glass = mix(lit(s, s.glass), '#ffffff', 0.3 * (1 - s.lit));
  g.fillStyle = mix(mix(glass, BOOTH_DARK, 0.55 * s.lit), '#ffe2a6', 0.85 * inside);
  g.fillRect(wx, wy, ww, wh);
  g.save();
  g.beginPath();
  g.rect(wx, wy, ww, wh);
  g.clip();
  // Ep 1's guard reads only the light's shade and dim from its sky.
  F1.drawGuard(g, wx + ww / 2 - 1, wy + wh + 9.5, 0.3, t, k * 1.7, 0, s as unknown as F1.Coast);
  if (dark > 0.01) {
    g.fillStyle = withAlpha(BOOTH_DARK, 0.6 * dark);
    g.fillRect(wx, wy, ww, wh);
  }
  g.restore();
  if (inside > 0.05) drawGlow(g, '#ffe2a6', wx + ww / 2, wy + wh / 2, 16, 0.3 * inside);
  g.fillStyle = withAlpha(s.shade, 0.25);
  g.fillRect(wx, wy + wh, ww, 1.4);
  // The roof.
  g.fillStyle = lit(s, '#cf5f4b');
  g.fillRect(l - 2, top - 4, BOOTH.w + 4, 5);
  lamp(g, s, x, on, flash);
}

/** A booth's lamp on its post: gold while lit, cold grey glass when dark; a flash is a soft round gold bloom around a
 *  core of warm cream (FLASH_CORE), laid over rather than added, so it never clips to white. */
function lamp(g: G, s: Canyon, x: number, on: number, flash: number): void {
  const y = LAMP.y;
  const r = LAMP.r;
  const roof = DECK.rail - BOOTH.h - 4;
  g.fillStyle = lit(s, '#4a4660');
  g.fillRect(x - 1, y + r - 1, 2, roof - (y + r - 1));
  if (on > 0.01) drawGlow(g, '#ffd98a', x, y, 20, (0.35 + 0.5 * s.lit) * on);
  if (flash > 0.01) lampFlash(g, s, x, y, 1, flash);
  g.fillStyle = mix(mix(lit(s, '#6a6784'), '#ffd98a', on), FLASH_CORE, flash);
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
  // Its cap.
  g.fillStyle = lit(s, '#3a3650');
  g.beginPath();
  g.arc(x, y - r * 0.35, r + 1, Math.PI * 1.08, Math.PI * 1.92);
  g.closePath();
  g.fill();
}

/** A lamp's flash at (x, y), at scale k: a gold bloom round a warm cream core. */
function lampFlash(g: G, s: Canyon, x: number, y: number, k: number, flash: number): void {
  drawGlow(g, '#ffc865', x, y, 48 * k, 0.9 * flash * (0.5 + 0.5 * s.lit));
  const core = g.createRadialGradient(x, y, 0, x, y, 18 * k);
  core.addColorStop(0, withAlpha(FLASH_CORE, 0.95 * flash));
  core.addColorStop(0.5, withAlpha(FLASH_CORE, 0.6 * flash));
  core.addColorStop(1, withAlpha(FLASH_CORE, 0));
  g.fillStyle = core;
  g.beginPath();
  g.arc(x, y, 18 * k, 0, TAU);
  g.fill();
}

/** The middle of booth k's lamp, for the camera and for anything that reaches it. */
export const lampAt = (k: number): Pt => ({ x: BOOTHS[k], y: LAMP.y });

// --- The traffic ---------------------------------------------------------------------------------------------------------------

/** The digital dollars' green. */
const DOLLAR = '#3fb860';
const DRIVER_EYE = '#fffaf2';

/** A van's body facing right in its own space (wheels on y = 0, scaled): a box of boxW x boxH behind a cab, the driver
 *  looking ahead from the cab's window. */
function vanBody(g: G, s: Canyon, paint: string, boxW: number, boxH: number, driver: string, lights: number): void {
  const rear = 22 - boxW;
  g.fillStyle = 'rgba(6, 4, 24, 0.28)';
  g.beginPath();
  g.ellipse((rear + 50) / 2, 1, (50 - rear) / 2, 4, 0, 0, TAU);
  g.fill();
  const body = () => {
    g.beginPath();
    g.roundRect(rear, -boxH - 6, boxW, boxH, [6, 6, 4, 8]);
    g.roundRect(16, -40, 32, 34, [4, 12, 8, 4]);
  };
  g.fillStyle = paint;
  body();
  g.fill();
  g.save();
  body();
  g.clip();
  g.fillStyle = mix(paint, '#2a1a30', 0.18);
  g.fillRect(rear - 4, -15, boxW + 60, 10);
  g.restore();
  // The cab's window, and the driver looking ahead (right).
  const win = () => {
    g.beginPath();
    g.roundRect(26, -36, 19, 14, [2, 8, 2, 2]);
  };
  g.fillStyle = mix(s.glass, '#ffffff', 0.55);
  win();
  g.fill();
  g.save();
  win();
  g.clip();
  g.fillStyle = driver;
  g.beginPath();
  g.arc(34, -24, 8, 0, TAU);
  g.fill();
  for (const ex of [32, 39]) {
    g.fillStyle = DRIVER_EYE;
    g.beginPath();
    g.arc(ex, -29, 3, 0, TAU);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex + 1, -28.8, 1.6, 0, TAU);
    g.fill();
  }
  g.restore();
  for (const wx of [rear + 18, 32]) {
    g.fillStyle = '#1a1c2a';
    g.beginPath();
    g.arc(wx, -7, 8, 0, TAU);
    g.fill();
    g.fillStyle = '#c9cede';
    g.beginPath();
    g.arc(wx, -7, 3, 0, TAU);
    g.fill();
  }
  g.fillStyle = '#fff1c4';
  g.beginPath();
  g.arc(47, -18, 3, 0, TAU);
  g.fill();
  drawHeadlamp(g, 47, -18, 1, lights);
  g.fillStyle = '#b8323f';
  g.fillRect(rear - 1, -24, 3, 8);
}

/** Half a van's length, and a crate's, at CAR_S (a car's is 20): what a ring round one reaches past. */
export const HALF = { car: 20, van: 27, crate: 11 } as const;

/** A van of digital dollars facing right, its wheels on (x, y), at scale k (the cars' CAR_S): green, a $ on its side
 *  (shown at 22 px or more, whole in frame). */
export function drawDollarVan(g: G, x: number, y: number, k: number, s: Canyon, frame: Frame, driver = '#ffcf9a'): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  vanBody(g, s, lit(s, DOLLAR), 68, 48, driver, s.lit);
  g.restore();
  const size = 38 * k;
  const cx = x - 12 * k;
  const cy = y - 30 * k;
  const a = legible(frame, size, x - 46 * k, y - 54 * k, x + 22 * k, y - 6 * k);
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  setFont(g, size, 900, 0);
  g.fillStyle = lit(s, '#fff3df');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('$', cx, cy + size * 0.04);
  g.restore();
}

/** Western Union's van facing right, its wheels on (x, y), at scale k: a cream box van with WESTERN UNION on its side in
 *  plain type and crates of its own digital dollars strapped on top (Ep 6 no longer drives it: its dollars come out of
 *  the mint; kept for Ep 7's world). Type shows at 22 px or more, whole in frame. */
export function drawUnionVan(g: G, x: number, y: number, k: number, s: Canyon, frame: Frame, driver = '#f1c9a5'): void {
  const boxW = 110;
  const boxH = 56;
  const rear = 22 - boxW;
  const roof = -boxH - 6;
  const crateH = 22;
  const crates = [rear + 8, rear + 56];
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  for (const cx of crates) {
    g.fillStyle = lit(s, DOLLAR);
    g.fillRect(cx, roof - crateH, 44, crateH);
    g.fillStyle = lit(s, mix(DOLLAR, '#10301c', 0.3));
    g.fillRect(cx, roof - crateH, 44, 3);
    g.fillRect(cx + 42, roof - crateH, 2, crateH);
  }
  g.strokeStyle = lit(s, '#5a4a3a');
  g.lineWidth = 1.6;
  g.beginPath();
  g.moveTo(rear + 4, roof - 6);
  g.lineTo(rear + 104, roof - 6);
  g.stroke();
  vanBody(g, s, lit(s, '#f4ead6'), boxW, boxH, driver, s.lit);
  g.restore();
  setFont(g, 100, 800, 0);
  const size = Math.min(21, (0.84 * boxW * 100) / g.measureText('WESTERN').width) * k;
  const l = x + rear * k;
  const name = legible(frame, size, l, y + roof * k, x + 22 * k, y - 6 * k);
  const crateSize = 20 * k;
  const crate = legible(frame, crateSize, l, y + (roof - crateH) * k, x + (rear + 100) * k, y + roof * k);
  g.save();
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  if (name > 0.01) {
    g.globalAlpha = name;
    setFont(g, size, 800, 0);
    g.fillStyle = lit(s, '#1b1d36');
    const mid = x + (rear + boxW / 2) * k;
    g.fillText('WESTERN', mid, y + (roof + 5) * k + size * 0.74);
    g.fillText('UNION', mid, y + (roof + 5) * k + size * 1.78);
  }
  if (crate > 0.01) {
    g.globalAlpha = crate;
    setFont(g, crateSize, 900, 0);
    g.fillStyle = lit(s, '#fff3df');
    for (const cx of crates) g.fillText('$', x + (cx + 22) * k, y + (roof - 4) * k);
  }
  g.restore();
}

/** A crate of Western Union's own digital dollar on two small casters, its wheels on (x, y), at scale k (the cars'
 *  CAR_S): green slats, a cream $ on its side (shown at 22 px or more, whole in frame). */
export function drawCrate(g: G, x: number, y: number, k: number, s: Canyon, frame: Frame): void {
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = 'rgba(6, 4, 24, 0.28)';
  g.beginPath();
  g.ellipse(0, 1, 23, 3.5, 0, 0, TAU);
  g.fill();
  g.fillStyle = lit(s, DOLLAR);
  g.beginPath();
  g.roundRect(-20, -37, 40, 30, 3);
  g.fill();
  g.fillStyle = lit(s, mix(DOLLAR, '#10301c', 0.32));
  g.fillRect(-20, -37, 40, 3.5);
  g.fillRect(-20, -27, 40, 2);
  g.fillRect(-20, -17, 40, 2);
  g.fillRect(-20, -37, 3.5, 30);
  g.fillRect(16.5, -37, 3.5, 30);
  for (const wx of [-12, 12]) {
    g.fillStyle = '#1a1c2a';
    g.beginPath();
    g.arc(wx, -4, 4, 0, TAU);
    g.fill();
  }
  g.restore();
  const size = 21 * k;
  const a = legible(frame, size, x - 20 * k, y - 37 * k, x + 20 * k, y - 7 * k);
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  setFont(g, size, 900, 0);
  g.fillStyle = lit(s, '#fff3df');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('$', x, y - 21.5 * k);
  g.restore();
}

/** The turquoise of a ring closing round a vehicle whose trip is final, and the dim teal of one left open. */
const RING = '#3ff0dd';
const RING_DIM = '#2b8f8a';

/** A ring on the road round a vehicle: how much of it is drawn, 0..1 (1: closed); how bright, 0..1 (1: closed and final,
 *  0: dim, open, waiting); how opaque; and how it's drawn: from the vehicle's tail round its near side and nose and back
 *  along its far side, or, `open`, both ways at once from the point opposite its gap, so what's missing is a stretch of
 *  its near side, centred below the vehicle (GAP_MID), the C of a trip still waiting, whose ends run round to meet as it
 *  closes. */
export interface RingLook {
  sweep: number;
  bright: number;
  a: number;
  open?: boolean;
}

/** Where an open ring's gap is centred (canvas angles, y down: 0 the nose, π/2 the near side): on the part nearest the
 *  camera, just below the vehicle's middle, so the ring reads broken open, both cut ends in front of it. A gap at the
 *  nose, with the headlights ahead, read as a speed swoosh, and one across the whole near side left two hooks. */
const GAP_MID = Math.PI / 2;

/** A ring on the road round a vehicle whose wheels' middle is at (x, y), `half` its half-length (HALF), its band `lw`
 *  world px wide: the far half (`back`, drawn before the vehicle) or the near half (`front`, after it), so the vehicle
 *  sits inside it. A ring being drawn shows its round leading end; an open one's ends are cut square. */
export function drawRing(g: G, x: number, y: number, half: number, ring: RingLook, pass: 'back' | 'front', lw: number): void {
  if (ring.a <= 0.01 || ring.sweep <= 0.005) return;
  const rx = half + 8;
  const ry = 6.8;
  const cy = y - 1;
  // Canvas angles, y down: π is the tail, π/2 the near side, 0 the nose, −π/2 (3π/2) the far side. The near half is
  // [0, π], the far half [π, 2π].
  const s = clamp(ring.sweep);
  const arcs: [number, number][] = [];
  if (s >= 0.999) arcs.push(pass === 'front' ? [0, Math.PI] : [Math.PI, TAU]);
  else if (ring.open) {
    // [lo, hi] centred opposite the gap; past 2π it runs on round the nose into the near half.
    const lo = GAP_MID + Math.PI * (1 - s);
    const hi = GAP_MID + Math.PI * (1 + s);
    if (pass === 'front') {
      if (lo < Math.PI) arcs.push([lo, Math.PI]);
      if (hi > TAU) arcs.push([0, hi - TAU]);
    } else if (Math.max(lo, Math.PI) < Math.min(hi, TAU)) arcs.push([Math.max(lo, Math.PI), Math.min(hi, TAU)]);
  } else {
    const end = Math.PI - TAU * s;
    if (pass === 'front' && end < Math.PI) arcs.push([Math.max(end, 0), Math.PI]);
    if (pass === 'back' && end < 0) arcs.push([end, 0]);
  }
  if (!arcs.length) return;
  const color = mix(RING_DIM, RING, ring.bright);
  const stroke = (style: string, width: number) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.beginPath();
    for (const [a0, a1] of arcs) {
      g.moveTo(x + rx * Math.cos(a0), cy + ry * Math.sin(a0));
      g.ellipse(x, cy, rx, ry, 0, a0, a1);
    }
    g.stroke();
  };
  g.save();
  g.lineCap = ring.open || s >= 0.999 ? 'butt' : 'round';
  // The glow round the band, a dim C's as wide as a closed ring's, only fainter.
  stroke(withAlpha(RING, 0.2 * (0.5 + 0.5 * ring.bright) * ring.a), lw * 2.4);
  stroke(withAlpha(color, ring.a * (0.62 + 0.38 * ring.bright)), lw);
  g.restore();
}

/** Headlamps' amber: laid over the night road rather than added to it, so it stays warm, never washing to white. */
const HEADLAMP = '#ffb347';

/** A vehicle's headlights on the road ahead after dark, for a car or a van whose wheels are at (x, y), at scale k: a
 *  faint amber wash laid over the road, never a pale streak, even where a jam of them overlaps. Drawn before the
 *  traffic, so the beams lie on the road under the cars. */
export function drawBeam(g: G, s: Canyon, x: number, y: number, k: number, from: 'car' | 'van' = 'car'): void {
  if (s.lit < 0.05) return;
  const hx = x + (from === 'car' ? 34 : 47) * k;
  const hy = y - (from === 'car' ? 20 : 18) * k;
  const len = 84 * k;
  const beam = g.createLinearGradient(hx, 0, hx + len, 0);
  beam.addColorStop(0, withAlpha(HEADLAMP, 0.16 * s.lit));
  beam.addColorStop(1, withAlpha(HEADLAMP, 0));
  g.save();
  g.fillStyle = beam;
  g.beginPath();
  g.moveTo(hx, hy - 2 * k);
  g.lineTo(hx + len, hy - 8 * k);
  g.lineTo(hx + len, y + k);
  g.lineTo(hx, hy + 3 * k);
  g.closePath();
  g.fill();
  g.restore();
}

/** A headlamp after dark, its middle at (x, y), at scale k, `lit` 0..1: a small gold lamp in a soft amber glow just
 *  ahead of it, both laid over rather than added, so it is a warm dot even over a pale body, never a white glint. Drawn
 *  over the vehicle (over a car's own cream lamp). */
export function drawHeadlamp(g: G, x: number, y: number, k: number, lit: number): void {
  if (lit < 0.05) return;
  const gx = x + 5 * k;
  const r = 13 * k;
  const glow = g.createRadialGradient(gx, y, 0, gx, y, r);
  glow.addColorStop(0, withAlpha(HEADLAMP, 0.42 * lit));
  glow.addColorStop(1, withAlpha(HEADLAMP, 0));
  g.fillStyle = glow;
  g.beginPath();
  g.arc(gx, y, r, 0, TAU);
  g.fill();
  g.fillStyle = mix('#fff1c4', '#ffd27a', lit);
  g.beginPath();
  g.arc(x, y, 3.2 * k, 0, TAU);
  g.fill();
}

// --- The heat ------------------------------------------------------------------------------------------------------------------

/** The pale ochre July's heat bleaches the far desert toward. */
const HAZE_OCHRE = '#f4dcac';

/** July's heat haze over [x0, x1], with no lines: a pale ochre veil bleaching the sky low over the horizon, the mesas,
 *  the rim and the face, and the plateau behind the road, thickest at the horizon and thinning to nothing at the road
 *  (never over the bridge). Drawn after drawLand, before drawBridge. */
export function drawHaze(g: G, s: Canyon, x0: number, x1: number): void {
  if (s.haze <= 0.01) return;
  const top = HORIZON - 160;
  const at = (y: number) => (y - top) / (DECK.rail - top);
  const veil = g.createLinearGradient(0, top, 0, DECK.rail);
  veil.addColorStop(0, withAlpha(HAZE_OCHRE, 0));
  veil.addColorStop(at(HORIZON), withAlpha(HAZE_OCHRE, 0.62 * s.haze));
  veil.addColorStop(at(RIM + 60), withAlpha(HAZE_OCHRE, 0.46 * s.haze));
  veil.addColorStop(at(BENCH), withAlpha(HAZE_OCHRE, 0.34 * s.haze));
  veil.addColorStop(1, withAlpha(HAZE_OCHRE, 0));
  g.fillStyle = veil;
  g.fillRect(x0, top, x1 - x0, DECK.rail - top);
}

// --- The view from the tower ---------------------------------------------------------------------------------------------------
//
// July's one shot from the top of the bridge's east tower, looking west down the deck: a pinhole camera standing on the
// tower's top crossbeam, with no tilt (verticals stay upright, the horizon sits high in the frame). Its world is the
// side view's given depth: X along the bridge (the side view's x), Y up from the deck, Z across it from the far kerb (0)
// toward the side view's camera. The beam the camera stands on fills the bottom of the frame, so the caption band shows
// plain steel; the camera is higher than both towers' tops and the escarpment's rim, so only sky and the distant mesas
// stand above the horizon.

/** The tower view's camera: where it stands (X, Y, Z), its focal length in stage px, and the horizon's height on the
 *  stage. It looks along −X. */
export interface TowerCam {
  X: number;
  Y: number;
  Z: number;
  f: number;
  hz: number;
}

/** The tower view's measures across the deck and down the gorge: the lanes' width, the far kerb's; the walkway behind
 *  it where the booths stand and the far railing; the near railing; the two main cables' Z; the towers' height and
 *  their top crossbeam (where the camera stands); the river's level, the escarpment's face and its rim. */
export const TV = {
  lane: 30,
  kerb: 4,
  walk: -16,
  near: 98,
  cables: [-20, 102] as const,
  top: DECK.rail - TOWER.top,
  beam: [166, 176] as const,
  river: DECK.rail - RIVER,
  wall: -340,
  rim: 150,
} as const;
/** The middle of lane i across the deck in the tower view (0 is the far lane, by the booths). */
export const towerLaneZ = (i: number) => TV.kerb + TV.lane * (i + 0.5);
/** The main cable's height above the deck at X. */
const cableH = (X: number) => DECK.rail - cableY(clamp(X, TOWER.x[0], TOWER.x[1]));

/** A vehicle in the tower view: its middle along the bridge, its lane, what it is, its paint, and a seed. */
export interface TowerVehicle {
  X: number;
  lane: number;
  kind: 'car' | 'van' | 'bot' | 'crate';
  paint: string;
  seed: number;
}

type P3 = readonly [number, number, number];
interface Pj {
  x: number;
  y: number;
  d: number;
}

/** The whole tower view: the sky and the mesas, the plateau beyond the gorge, the gorge's far wall and floor, the
 *  escarpment along the right with its huts (its wires too fine to see from here), the far tower, the deck with its
 *  booths (lit `on(k)`, flashing `flash(k)`) and the traffic, the cables and hangers, and the beam underfoot. `frame`
 *  is the stage itself (zoom 1, with its shields), for the vans' and crates' type. */
export function drawTowerView(g: G, s: Canyon, c: TowerCam, traffic: readonly TowerVehicle[], on: (k: number) => number, flash: (k: number) => number, frame: Frame): void {
  const W = 1280;
  const H = 720;
  const pj = (p: P3): Pj => {
    const d = Math.max(0.5, c.X - p[0]);
    return { x: W / 2 + (c.f * (c.Z - p[2])) / d, y: c.hz + (c.f * (c.Y - p[1])) / d, d };
  };
  const fog = (color: string, d: number) => mix(color, HAZE_OCHRE, clamp((d - 260) / 1100) * 0.55 * s.haze);
  const poly = (pts: readonly P3[], color: string) => {
    g.fillStyle = color;
    g.beginPath();
    for (const p of pts) {
      const q = pj(p);
      g.lineTo(q.x, q.y);
    }
    g.closePath();
    g.fill();
  };
  const near = c.X - 3;
  const yAt = (X: number, Y: number) => c.hz + (c.f * (c.Y - Y)) / (c.X - X);

  // The sky, bleached low over the horizon, and the mesas standing on it.
  const sky = g.createLinearGradient(0, 0, 0, c.hz);
  sky.addColorStop(0, s.top);
  sky.addColorStop(0.6, s.mid);
  sky.addColorStop(1, s.low);
  g.fillStyle = sky;
  g.fillRect(0, 0, W, c.hz + 2);
  for (const [mx, hw, h, back] of [[150, 70, 9, 1], [395, 26, 13, 0.5], [560, 96, 7, 1], [905, 46, 11, 0.6], [1160, 84, 8, 1]] as const) {
    g.fillStyle = mix(s.far, s.low, 0.15 + 0.3 * back);
    g.beginPath();
    g.moveTo(mx - hw - h * 1.6, c.hz + 1);
    g.lineTo(mx - hw, c.hz - h);
    g.lineTo(mx + hw, c.hz - h);
    g.lineTo(mx + hw + h * 1.6, c.hz + 1);
    g.closePath();
    g.fill();
  }
  // The plateau beyond the gorge, to the horizon, and its edge where the gorge's far wall drops to the floor.
  const rimW = yAt(BRIDGE.x0, 0);
  const footW = yAt(BRIDGE.x0, TV.river);
  const plateau = g.createLinearGradient(0, c.hz, 0, rimW);
  plateau.addColorStop(0, fog(mix(s.hill, s.low, 0.35), 2000));
  plateau.addColorStop(1, fog(s.hill, c.X - BRIDGE.x0));
  g.fillStyle = plateau;
  g.fillRect(0, c.hz, W, rimW - c.hz + 1);
  g.fillStyle = fog(gorgeNear(s), c.X - BRIDGE.x0);
  g.fillRect(0, rimW, W, footW - rimW + 1);
  g.fillStyle = fog(mix(s.near, s.wallLo, 0.5), c.X - BRIDGE.x0);
  for (const [y0, y1] of [[-34, -44], [-104, -110], [-160, -172]] as const) g.fillRect(0, yAt(BRIDGE.x0, y0), W, yAt(BRIDGE.x0, y1) - yAt(BRIDGE.x0, y0));
  g.fillStyle = fog(gorgeFar(s), c.X - BRIDGE.x0 - 200);
  g.fillRect(0, footW, W, H - footW);
  // The escarpment along the right: its face from the floor (the plateau's level past the gorge) up to its rim, the
  // plateau on top of it running back to the horizon, its strata, and the huts on the rim.
  const FAR = -6000;
  const faceTop: P3[] = [];
  for (let X = FAR; X <= near - 260; X += 120) faceTop.push([X, TV.rim, TV.wall]);
  const last = faceTop[faceTop.length - 1];
  poly([...faceTop, [last[0], TV.river, TV.wall], [BRIDGE.x0, TV.river, TV.wall], [BRIDGE.x0, 0, TV.wall], [FAR, 0, TV.wall]], fog(s.wall, 700));
  for (const [y0, y1, color] of [[TV.rim - 22, TV.rim, s.wallHi], [TV.rim - 27, TV.rim - 22, s.wallLo], [TV.rim - 92, TV.rim - 84, mix(s.wall, s.wallLo, 0.7)], [TV.rim - 150, TV.rim - 136, mix(s.wall, s.wallHi, 0.35)]] as const) {
    poly([[FAR, y0, TV.wall], [last[0], y0, TV.wall], [last[0], y1, TV.wall], [FAR, y1, TV.wall]], fog(color, 700));
  }
  {
    const a = pj([FAR, TV.rim, TV.wall]);
    const b = pj(last);
    g.fillStyle = fog(mix(s.hill, s.low, 0.2), 1500);
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.lineTo(W + 400, b.y);
    g.lineTo(W + 400, c.hz);
    g.lineTo(a.x, c.hz);
    g.closePath();
    g.fill();
  }
  for (const h of HUTS) {
    const hx0 = h.x - h.w / 2;
    const hx1 = h.x + h.w / 2;
    if (c.X - hx1 < 200) continue;
    const hz1 = TV.wall - 4;
    const d = c.X - h.x;
    box(g, pj, c, [hx0, hx1], [TV.rim, TV.rim + HUT_H], [TV.wall - 16, hz1], fog(lit(s, mix(s.hut, s.wallLo, 0.35)), d), fog(lit(s, s.hut), d), fog(lit(s, mix(s.hut, '#ffffff', 0.15)), d));
    // Its windows, on the face toward the bridge.
    const pane = fog(lit(s, mix(s.glassLo, '#141020', 0.45)), d);
    for (let j = 0; j < h.count; j++) {
      const wx = hx0 + 5 + j * 10;
      poly([[wx, TV.rim + 7, hz1], [wx + 6, TV.rim + 7, hz1], [wx + 6, TV.rim + 15, hz1], [wx, TV.rim + 15, hz1]], pane);
    }
  }
  // The heat haze low over the horizon.
  const veil = g.createLinearGradient(0, c.hz - 40, 0, c.hz + 150);
  veil.addColorStop(0, withAlpha(HAZE_OCHRE, 0));
  veil.addColorStop(0.25, withAlpha(HAZE_OCHRE, 0.55 * s.haze));
  veil.addColorStop(1, withAlpha(HAZE_OCHRE, 0));
  g.fillStyle = veil;
  g.fillRect(0, c.hz - 40, W, 190);

  // The far tower: its two legs, outside the deck, and its two crossbeams over it.
  const steel = lit(s, s.steel);
  const steelLo = lit(s, s.steelLo);
  const TX = TOWER.x[0];
  const dT = c.X - TX;
  for (const z of TV.cables) box(g, pj, c, [TX - 9, TX + 9], [TV.river * 0.4, TV.top], [z - 7, z + 7], fog(steelLo, dT), fog(steel, dT), fog(mix(steel, '#ffffff', 0.15), dT));
  for (const [y0, y1] of [[100, 110], [TV.top - 18, TV.top - 6]] as const) {
    box(g, pj, c, [TX - 7, TX + 7], [y0, y1], [TV.cables[0] - 7, TV.cables[1] + 7], fog(steelLo, dT), fog(steel, dT), fog(mix(steel, '#ffffff', 0.15), dT));
  }

  // The deck: its asphalt, the far walkway where the booths stand, the kerbs, the lane lines.
  const X0 = TX;
  poly([[X0, 0, TV.walk], [X0, 0, TV.near + 2], [near, 0, TV.near + 2], [near, 0, TV.walk]], fog(lit(s, s.deckLo), 600));
  poly([[X0, 0.2, 0], [X0, 0.2, TV.near - 2], [near, 0.2, TV.near - 2], [near, 0.2, 0]], fog(s.asphalt, 600));
  g.fillStyle = withAlpha(s.line, 0.55);
  for (const z of [TV.kerb + 1, TV.near - 5]) poly([[X0, 0.3, z], [X0, 0.3, z + 1.6], [near, 0.3, z + 1.6], [near, 0.3, z]], withAlpha(s.line, 0.55));
  for (let i = 1; i < 3; i++) {
    const z = TV.kerb + TV.lane * i;
    for (let X = Math.ceil(X0 / 34) * 34; X < near - 18; X += 34) {
      if (c.X - X > 2400) continue;
      poly([[X, 0.3, z - 0.9], [X + 18, 0.3, z - 0.9], [X + 18, 0.3, z + 0.9], [X, 0.3, z + 0.9]], fog(withAlpha(s.line, 0.85), c.X - X));
    }
  }
  // The railings: the far one behind the booths, the near one along the deck's edge.
  poly([[X0, 0, TV.walk], [near, 0, TV.walk], [near, 14, TV.walk], [X0, 14, TV.walk]], fog(steelLo, 500));
  poly([[X0, 0, TV.near], [near, 0, TV.near], [near, 10, TV.near], [X0, 10, TV.near]], fog(steel, 500));

  // The booths and the traffic, far to near.
  const items: { d: number; draw: () => void }[] = [];
  for (let k = 0; k < BOOTH.count; k++) {
    const X = BOOTHS[k];
    if (c.X - X < 30) continue;
    items.push({ d: c.X - X, draw: () => towerBooth(g, s, pj, c, fog, X, clamp(on(k)), clamp(flash(k))) });
  }
  for (const v of traffic) {
    if (c.X - v.X < 40 || v.X < X0 - 30) continue;
    items.push({ d: c.X - v.X, draw: () => towerVehicle(g, s, pj, c, fog, v, frame) });
  }
  items.sort((a, b) => b.d - a.d);
  for (const it of items) it.draw();

  // The hangers and the two main cables, over everything on the deck.
  g.lineCap = 'round';
  for (const z of TV.cables) {
    const foot = z < 0 ? 14 : 10;
    for (let k = 0; k < BOOTH.count - 1; k++) {
      const X = BOOTHS[k] + BOOTH.step / 2;
      if (c.X - X < 20) continue;
      const a = pj([X, cableH(X), z]);
      const b = pj([X, foot, z]);
      g.strokeStyle = fog(steelLo, a.d);
      g.lineWidth = Math.max(1, (1.3 * c.f) / a.d);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
    for (let X = TX; X < near - 8; X += 14) {
      const X2 = Math.min(X + 14, near - 8);
      const a = pj([X, cableH(X), z]);
      const b = pj([X2, cableH(X2), z]);
      g.strokeStyle = fog(steelLo, a.d);
      g.lineWidth = Math.max(1.4, (3 * c.f) / a.d);
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(b.x, b.y);
      g.stroke();
    }
  }

  // The beam underfoot: its top face from its far edge to the bottom of the frame, a row of bolts along the edge.
  const edge = c.hz + (c.f * (c.Y - TV.beam[1])) / (c.X - (TOWER.x[1] - 8));
  g.fillStyle = mix(steel, '#ffffff', 0.12);
  g.fillRect(0, edge, W, H - edge);
  g.fillStyle = withAlpha(s.shade, 0.18);
  g.fillRect(0, edge, W, 5);
  g.fillStyle = steelLo;
  for (let x = 40; x < W; x += 80) {
    g.beginPath();
    g.arc(x, edge + 14, 4.5, 0, TAU);
    g.fill();
  }
}

/** A box [X0, X1] x [Y0, Y1] x [Z0, Z1] in the tower view: its face across toward the camera (`side`), its face toward
 *  the camera along the bridge (`front`) and its top. */
function box(g: G, pj: (p: P3) => Pj, c: TowerCam, [X0, X1]: readonly [number, number], [Y0, Y1]: readonly [number, number], [Z0, Z1]: readonly [number, number], side: string, front: string, top: string): void {
  const quad = (pts: readonly P3[], color: string) => {
    g.fillStyle = color;
    g.beginPath();
    for (const p of pts) {
      const q = pj(p);
      g.lineTo(q.x, q.y);
    }
    g.closePath();
    g.fill();
  };
  const sz = Z1 <= c.Z ? Z1 : Z0 >= c.Z ? Z0 : null;
  if (sz !== null) quad([[X0, Y0, sz], [X1, Y0, sz], [X1, Y1, sz], [X0, Y1, sz]], side);
  quad([[X1, Y0, Z0], [X1, Y0, Z1], [X1, Y1, Z1], [X1, Y1, Z0]], front);
  if (Y1 < c.Y) quad([[X0, Y1, Z0], [X1, Y1, Z0], [X1, Y1, Z1], [X0, Y1, Z1]], top);
}

/** One booth in the tower view, on the walkway behind the far kerb: its walls and window toward the road, its red roof,
 *  its lamp on its post, lit and flashing as in the side view. */
function towerBooth(g: G, s: Canyon, pj: (p: P3) => Pj, c: TowerCam, fog: (color: string, d: number) => string, X: number, on: number, flash: number): void {
  const d = c.X - X;
  const Z0 = TV.walk + 2;
  const Z1 = -2;
  box(g, pj, c, [X - 12, X + 12], [0, BOOTH.h], [Z0, Z1], fog(lit(s, '#f2e6d4'), d), fog(lit(s, '#d6c5ae'), d), fog(lit(s, '#e9dcc8'), d));
  const glass = fog(mix(lit(s, s.glass), '#ffffff', 0.3 * (1 - s.lit)), d);
  const q = (pts: readonly P3[], color: string) => {
    g.fillStyle = color;
    g.beginPath();
    for (const p of pts) {
      const r = pj(p);
      g.lineTo(r.x, r.y);
    }
    g.closePath();
    g.fill();
  };
  q([[X - 9, 12, Z1], [X + 6, 12, Z1], [X + 6, 24, Z1], [X - 9, 24, Z1]], glass);
  box(g, pj, c, [X - 14, X + 14], [BOOTH.h, BOOTH.h + 4], [Z0 - 1, Z1 + 1], fog(lit(s, '#b9503f'), d), fog(lit(s, '#cf5f4b'), d), fog(lit(s, '#dc7461'), d));
  const zm = (Z0 + Z1) / 2;
  const post = [pj([X, BOOTH.h + 4, zm]), pj([X, BOOTH.h + 10, zm])];
  g.strokeStyle = fog(lit(s, '#4a4660'), d);
  g.lineWidth = Math.max(1, (2 * c.f) / d);
  g.beginPath();
  g.moveTo(post[0].x, post[0].y);
  g.lineTo(post[1].x, post[1].y);
  g.stroke();
  const L = pj([X, BOOTH.h + 15, zm]);
  const k = c.f / d;
  if (on > 0.01) drawGlow(g, '#ffd98a', L.x, L.y, 20 * k, (0.35 + 0.5 * s.lit) * on);
  if (flash > 0.01) lampFlash(g, s, L.x, L.y, k, flash);
  g.fillStyle = mix(mix(lit(s, '#6a6784'), '#ffd98a', on), FLASH_CORE, flash);
  g.beginPath();
  g.arc(L.x, L.y, Math.max(1.2, LAMP.r * k), 0, TAU);
  g.fill();
}

/** A vehicle in the tower view, driving toward the camera: a car (a body and a cabin, its windscreen toward us), a
 *  van of digital dollars (a green box behind a cab, a $ on its roof), a grey bot box with its red light, or a green
 *  crate (a $ on its lid); each on its shadow. Type shows at 22 px or more. */
function towerVehicle(g: G, s: Canyon, pj: (p: P3) => Pj, c: TowerCam, fog: (color: string, d: number) => string, v: TowerVehicle, frame: Frame): void {
  const d = c.X - v.X;
  const z = towerLaneZ(v.lane);
  const X = v.X;
  const tone = (col: string, k: number) => fog(lit(s, mix(col, k > 0 ? '#ffffff' : '#140c24', Math.abs(k))), d);
  const shadow = (half: number, w: number) => {
    const pts: P3[] = [[X - half - 2, 0.4, z - w - 2], [X + half + 2, 0.4, z - w - 2], [X + half + 2, 0.4, z + w + 2], [X - half - 2, 0.4, z + w + 2]];
    g.fillStyle = withAlpha(s.shade, 0.3);
    g.beginPath();
    for (const p of pts) {
      const q = pj(p);
      g.lineTo(q.x, q.y);
    }
    g.closePath();
    g.fill();
  };
  const glass = fog(mix(s.glass, '#ffffff', 0.35), d);
  const dollar = (Xm: number, Ytop: number, w: number) => {
    const a = pj([Xm, Ytop, z]);
    const size = (w * 1.3 * c.f) / d;
    const show = legible(frame, size, a.x - size / 2, a.y - size / 2, a.x + size / 2, a.y + size / 2);
    if (show <= 0.01) return;
    g.save();
    g.globalAlpha *= show;
    setFont(g, size, 900, 0);
    g.fillStyle = fog(lit(s, '#fff3df'), d);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('$', a.x, a.y);
    g.restore();
  };
  if (v.kind === 'car') {
    shadow(20, 9);
    box(g, pj, c, [X - 20, X + 20], [2, 10], [z - 9, z + 9], tone(v.paint, -0.25), tone(v.paint, 0), tone(v.paint, 0.18));
    box(g, pj, c, [X - 13, X + 5], [10, 17], [z - 7.5, z + 7.5], fog(mix(s.glassLo, '#141020', 0.3), d), glass, tone(v.paint, 0.12));
  } else if (v.kind === 'van') {
    shadow(27, 10);
    box(g, pj, c, [X - 27, X + 13], [2, 20], [z - 10, z + 10], tone(DOLLAR, -0.25), tone(DOLLAR, -0.05), tone(DOLLAR, 0.15));
    box(g, pj, c, [X + 13, X + 27], [2, 15], [z - 9.5, z + 9.5], tone(DOLLAR, -0.25), glass, tone(DOLLAR, 0.15));
    dollar(X - 7, 20, 10);
  } else if (v.kind === 'bot') {
    shadow(20, 9);
    box(g, pj, c, [X - 20, X + 20], [2, 18], [z - 9, z + 9], tone('#8a92a5', -0.25), tone('#8a92a5', -0.05), tone('#8a92a5', 0.15));
    const a = pj([X - 12, 24, z]);
    g.fillStyle = withAlpha('#ff4d5e', 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(v.seed * 7 + d * 0.01)));
    g.beginPath();
    g.arc(a.x, a.y, Math.max(1, (2.2 * c.f) / d), 0, TAU);
    g.fill();
  } else {
    shadow(11, 8);
    box(g, pj, c, [X - 11, X + 11], [1, 15], [z - 8, z + 8], tone(DOLLAR, -0.25), tone(DOLLAR, -0.05), tone(DOLLAR, 0.15));
    dollar(X, 15, 7);
  }
}
