// Ep 7, Still Open: its world. Where Solana's road began, on Ep 1's coast, in its own winter. We look
// along the road's first mile, its five lanes (Ep 6's) running to the horizon through the steel gantry that took the
// place of the gate Ep 1's guards kept: the sea a flat sliver beyond the sea wall on the left, the city lit on its bluff
// on the right, no promenade and no beach (Ep 4 had those). A median splits the two lanes running toward us from the
// three running away; the sun comes up at the road's far end.
//
// On the gantry hang Ep 1's little BETA plaque, weathered, on its two chains from a bracket held by four bolts (over the
// median, so it can come straight down to a keeper standing there), and the keepers' flip board, DAYS WITHOUT A STOP,
// four flaps whose digits are gold because they're lit. Ep 1's keepers keep a lookout hut on the city's verge beyond
// the gantry's city-side leg, its window toward the gantry. The light: frost blue and slate at night, sodium-amber
// street lamps and the city's warm windows; December's hard frost under a clear black sky, rime on the roofs, the sea
// wall and the hut's window, never on the road or the gantry (in this run a frozen road means a halt); the blue hour
// before sunrise, then the sun's first rim. Ep 6 draws its close here too, by day (LIGHT.day), from Ep 1's clock tower.
//
// The world is built in metres and seen through a small perspective camera (Camera), so the film can look along the
// road, down past the bracket from high beside it, up at its bolt holes from the median, back from the tower, or low
// behind the keepers on the shoulder, all on one geometry. x runs across the road (the sea's side negative, the city's
// positive), y up from the road, z along it (positive toward the horizon of the main view: 'far'; negative, 'near');
// the gantry stands across z = 0. The camera keeps verticals vertical unless it's given a `pitch` (the hook looks down,
// the holes up), and `hz` (a shift lens) puts the horizon anywhere on the stage.
//
// Draw drawBackdrop (sky, sea, city, bluff, sea wall, the road, its paint and its lamps' pools), then drawStreet with
// everything standing on it (lamp posts, the gantry and what hangs on it, the hut, traffic, keepers), which sorts them far
// to near. Two scenes are drawn flat on the stage instead: the keepers' hut inside (drawHutInside) and Ep 1's notebook
// page in its window (drawHutPage). Type (BETA, DAYS WITHOUT A STOP, the count) shows only at 22 px or more on the
// 1280x720 stage, the dollar van's lone $ from about 12 px, and each only while its whole box is on it, so nothing is
// read cut.

import { clamp, easeInOut, easeOut, hash, lerp, setFont } from '../../engine/kit.ts';
import { drawLightGlow, GOLD_HI, withAlpha } from '../../history/toon.ts';
import * as F1 from '../fastestRoad/world.ts';

type G = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const W = 1280;
const H = 720;
/** Two '#rrggbb' colours mixed, as '#rrggbb'. */
function mix(a: string, b: string, p: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const m = (k: number) => Math.round(lerp((pa >> k) & 255, (pb >> k) & 255, p));
  return `#${((m(16) << 16) | (m(8) << 8) | m(0)).toString(16).padStart(6, '0')}`;
}
export type { KeeperLook } from '../fastestRoad/world.ts';

// --- The light ---------------------------------------------------------------------------------------------------------

/** One moment on the first mile: its sky, its road and its coast. */
export interface Mile {
  /** The sky from overhead to the horizon, and how bright its stars are, 0..1. */
  top: string;
  mid: string;
  low: string;
  stars: number;
  /** The headland on the sea's horizon, the verges, the road's surface and its lane paint. */
  far: string;
  ground: string;
  asphalt: string;
  line: string;
  /** Car glass, and how far the lights are on (headlamps, the hut's lamp), 0..1. */
  glass: string;
  lit: number;
  /** The warm glow low in the sky before sunrise, 0..1, its colour, and the sun's first rim showing, 0..1. */
  dawn: number;
  dawnC: string;
  sunrise: number;
  /** The sea (one flat colour, no glints). */
  sea: string;
  /** The sea wall: its face, its coping and the shade at its foot. */
  wall: string;
  wallTop: string;
  wallLo: string;
  /** The bluff's face and its darker strata. */
  bluff: string;
  bluffLo: string;
  /** The city on the bluff: the faces toward the road, the faces toward us, a lit window's light (gold: it is light)
   *  and how many of the windows are lit, 0..1. */
  city: string;
  cityLo: string;
  window: string;
  windows: number;
  /** The gantry's paint. */
  steel: string;
  steelLo: string;
  /** The keepers' hut: its boards, their shade, its roof. */
  hut: string;
  hutLo: string;
  roof: string;
  /** The street lamps' sodium amber, and how bright they burn, 0..1. */
  sodium: string;
  lamps: number;
  /** December's rime, 0..1 (only ever on roofs, the city-side wall's top and the hut's window): a flat, mid-value coat
   *  of frost blue over the roofs' tops and the wall's top, with a fringe of straight needles in the
   *  same tone off their edges and eaves (never a line along them); the amount is how far it has run in (RIME), down
   *  the coast from its far end, and it is set everywhere at 1. The road and the gantry stay bare at any amount. */
  rime: number;
  /** The colour shadows fall to, and how far built things are dimmed toward it. */
  shade: string;
  dim: number;
  /** The time on the clock tower's face (hours, 0..24), for its hands. */
  hour: number;
  /** The younger place, DEC 2020 to FEB 2024, 0..1 (1 then, 0 now): the road three lanes wide (lanes 1 to 3: it became
   *  five in July 2026, in Ep 6), the city on the bluff darker with fewer of its windows lit, the BETA plaque new. Only
   *  the film sets it; every LIGHT is now (0). */
  young: number;
}

/** November's night (and Ep 6's October one): frost blue and slate. */
const NIGHT: Mile = {
  top: '#03061a', mid: '#0c1738', low: '#2a3c66', stars: 1, far: '#0f1b3c', ground: '#1b2241', asphalt: '#181d37',
  line: '#535c84', glass: '#26386a', lit: 1,
  dawn: 0, dawnC: '#f0b48c', sunrise: 0, sea: '#41598a', wall: '#3a4567', wallTop: '#56648c', wallLo: '#252e4d',
  bluff: '#232a49', bluffLo: '#1a203b', city: '#2c3558', cityLo: '#212942', window: '#ffd27a', windows: 0.55,
  steel: '#4f5c80', steelLo: '#363f5e', hut: '#56637f', hutLo: '#424d69', roof: '#2b3350', sodium: '#ffad55', lamps: 1,
  rime: 0, shade: '#060a22', dim: 0.2, hour: 21.6, young: 0,
};
/** December's hard frost under a clear black sky: the stars sharp, rime on the roofs, the wall and the hut's window. */
const FROST: Mile = {
  ...NIGHT, top: '#010208', mid: '#060b20', low: '#1a2848', sea: '#34507f', wall: '#37435f', wallTop: '#53618a',
  city: '#29324f', cityLo: '#1f2640', windows: 0.6, rime: 1, dim: 0.22, hour: 23.2,
};
/** The blue hour before sunrise: the sky deep blue overhead and pale at the horizon, the lamps still on, the last of the
 *  stars, December's rime still on the roofs. */
const BLUE: Mile = {
  top: '#0a1946', mid: '#26468a', low: '#9fb4da', stars: 0.22, far: '#2c3e6c', ground: '#2b3558', asphalt: '#262d4d',
  line: '#77819f', glass: '#4a5f94', lit: 0.75,
  dawn: 0.55, dawnC: '#f3bc98', sunrise: 0, sea: '#3a5687', wall: '#55648b', wallTop: '#717fa6', wallLo: '#3e4a70',
  bluff: '#33406a', bluffLo: '#28335a', city: '#3b4774', cityLo: '#2e3960', window: '#ffd27a', windows: 0.35,
  steel: '#5d6b92', steelLo: '#45527a', hut: '#6a7799', hutLo: '#55617f', roof: '#3d4768', sodium: '#ffad55', lamps: 0.85,
  rime: 1, shade: '#121a3e', dim: 0.1, hour: 6.5, young: 0,
};
/** The sun's first rim on the horizon at the road's end. */
const RIM: Mile = { ...BLUE, low: '#b8c2de', dawn: 1, dawnC: '#f6c4a0', sunrise: 1, hour: 6.7 };
/** Ep 6's October afternoon (only Ep 6 uses it): the sea, the city on its bluff and the gantry in plain daylight, the
 *  street lamps off. */
const DAY: Mile = {
  top: '#4a86c8', mid: '#86b6e0', low: '#d4e6f2', stars: 0, far: '#8aa3bf', ground: '#93a07f', asphalt: '#5d6472',
  line: '#d8d4c8', glass: '#9cc0e0', lit: 0,
  dawn: 0, dawnC: '#f3bc98', sunrise: 0, sea: '#3d7ab6', wall: '#b9b3a6', wallTop: '#d8d2c5', wallLo: '#8f8a80',
  bluff: '#c9b08f', bluffLo: '#b89d7c', city: '#ddd4c6', cityLo: '#bcb2a5', window: '#ffd27a', windows: 0,
  steel: '#8592ad', steelLo: '#67728d', hut: '#a3aec3', hutLo: '#8592a8', roof: '#5f6880', sodium: '#ffad55', lamps: 0,
  rime: 0, shade: '#3a4560', dim: 0, hour: 15.7, young: 0,
};

const LIGHTS: readonly Mile[] = [NIGHT, FROST, BLUE, RIM, DAY];
/** The moments, as points `mileAt` takes: November's night (the hook, the stops, the thousand days, the sign),
 *  December's frost (the crash, the hut), the blue hour (the page, the close), the sun's first rim (the close's last
 *  words), and Ep 6's October afternoon (`day`, Ep 6's close only). */
export const LIGHT = { night: 0, frost: 1, blue: 2, rim: 3, day: 4 } as const;

/** The light at d, a point between two of the film's moments (LIGHT). */
export function mileAt(d: number): Mile {
  const i = clamp(Math.floor(d), 0, LIGHTS.length - 2);
  return mixLights(i, i + 1, clamp(d - i));
}

/** The light `p` of the way from one of the film's moments to any other (LIGHT), straight across. */
export function mixLights(from: number, to: number, p: number): Mile {
  const a = LIGHTS[from];
  const b = LIGHTS[to];
  const out: Record<string, string | number> = {};
  for (const k of Object.keys(a) as (keyof Mile)[]) {
    const va = a[k];
    const vb = b[k];
    out[k] = typeof va === 'number' ? lerp(va, vb as number, p) : mix(va, vb as string, p);
  }
  return out as unknown as Mile;
}

/** A built thing's colour in this light. */
export const lit = (s: Mile, c: string) => mix(c, s.shade, s.dim);

// --- The camera --------------------------------------------------------------------------------------------------------

/** A camera on the coast: where its eye is (metres), how far it has turned from looking along the road (far) toward the city
 *  (radians), its focal length (stage px) and where its straight-ahead line meets the stage: `cx` across, and `hz`, the
 *  horizon's height. Level, it keeps verticals vertical; only the hook and the holes tilt, by `pitch` (radians, down
 *  positive, 0 unless set: the hook looks down, the holes up), and then `hz` is where its line of sight meets the stage. */
export interface Camera {
  x: number;
  y: number;
  z: number;
  yaw: number;
  f: number;
  cx: number;
  hz: number;
  pitch?: number;
}

/** A point on the stage, and how far in front of the camera it is (metres; behind it if under NEAR). */
export interface OnStage {
  x: number;
  y: number;
  d: number;
}
/** Nothing nearer the camera than this is drawn. */
export const NEAR = 0.35;
type V3 = readonly [number, number, number];
/** A point in the camera's space: right, up and ahead of the eye. */
interface Cam3 {
  r: number;
  u: number;
  d: number;
}

function toCam(c: Camera, x: number, y: number, z: number): Cam3 {
  const dx = x - c.x;
  const dy = y - c.y;
  const dz = z - c.z;
  const cs = Math.cos(c.yaw);
  const sn = Math.sin(c.yaw);
  const r = dx * cs - dz * sn;
  const d = dx * sn + dz * cs;
  if (!c.pitch) return { r, u: dy, d };
  const cp = Math.cos(c.pitch);
  const sp = Math.sin(c.pitch);
  return { r, u: dy * cp + d * sp, d: d * cp - dy * sp };
}
/** The horizon's height on the stage (above `hz` when the camera looks down). */
const horizonY = (c: Camera) => c.hz - c.f * Math.tan(c.pitch ?? 0);
const stageOf = (c: Camera, p: Cam3) => ({ x: c.cx + (c.f * p.r) / p.d, y: c.hz - (c.f * p.u) / p.d });

/** Where a point of the world falls on the stage. */
export function project(c: Camera, x: number, y: number, z: number): OnStage {
  const p = toCam(c, x, y, z);
  return { ...stageOf(c, p), d: p.d };
}

/** Stage px per metre at a point (0 behind the camera). */
export function pxPerM(c: Camera, x: number, y: number, z: number): number {
  const d = toCam(c, x, y, z).d;
  return d > NEAR ? c.f / d : 0;
}

/** A polygon cut to what's in front of the camera. */
function clipNear(ps: Cam3[]): Cam3[] {
  const out: Cam3[] = [];
  for (let i = 0; i < ps.length; i++) {
    const a = ps[i];
    const b = ps[(i + 1) % ps.length];
    const ina = a.d >= NEAR;
    const inb = b.d >= NEAR;
    if (ina) out.push(a);
    if (ina !== inb) {
      const k = (NEAR - a.d) / (b.d - a.d);
      out.push({ r: lerp(a.r, b.r, k), u: lerp(a.u, b.u, k), d: NEAR });
    }
  }
  return out;
}

/** Adds a polygon of world points to the current path as one closed subpath on the stage, cut to what's in front of
 *  the camera; false if none is. */
function addPoly(g: G, c: Camera, pts: readonly V3[]): boolean {
  const cs = clipNear(pts.map((p) => toCam(c, p[0], p[1], p[2])));
  if (cs.length < 3) return false;
  cs.forEach((p, i) => {
    const s = stageOf(c, p);
    if (i) g.lineTo(s.x, s.y);
    else g.moveTo(s.x, s.y);
  });
  g.closePath();
  return true;
}

/** Traces a polygon of world points as a path on the stage, cut to what's in front of the camera; false if none is. */
function trace(g: G, c: Camera, pts: readonly V3[]): boolean {
  g.beginPath();
  return addPoly(g, c, pts);
}

function fill(g: G, c: Camera, pts: readonly V3[], color: string | CanvasGradient): void {
  if (!trace(g, c, pts)) return;
  g.fillStyle = color;
  g.fill();
}

/** A box's faces that look toward the camera, each filled by `paint(face)` (null skips it): x0..x1, y0..y1, z0..z1. */
type Face = 'near' | 'far' | 'sea' | 'city' | 'top' | 'bottom';
function box(g: G, c: Camera, b: { x0: number; x1: number; y0: number; y1: number; z0: number; z1: number }, paint: (f: Face) => string | null): void {
  const { x0, x1, y0, y1, z0, z1 } = b;
  const faces: [Face, boolean, V3[]][] = [
    ['far', c.z > z1, [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]],
    ['sea', c.x < x0, [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]]],
    ['city', c.x > x1, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]],
    ['bottom', c.y < y0, [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]]],
    ['top', c.y > y1, [[x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]]],
    ['near', c.z < z0, [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0]]],
  ];
  for (const [f, seen, pts] of faces) {
    if (!seen) continue;
    const color = paint(f);
    if (color) fill(g, c, pts, color);
  }
}

/** Runs `draw` with the stage mapped onto a flat piece of the world: one unit of the drawing along `u` and along `v`
 *  (metres; v points down the drawing) from `o`. Affine about `o`, so it suits things small against their distance.
 *  Returns false, drawing nothing, if `o` is behind the camera. */
function onPlane(g: G, c: Camera, o: V3, u: V3, v: V3, draw: () => void): boolean {
  const p0 = toCam(c, o[0], o[1], o[2]);
  if (p0.d < NEAR + 0.2) return false;
  const e = 0.25;
  const at = (k: V3, s: number) => stageOf(c, toCam(c, o[0] + k[0] * s, o[1] + k[1] * s, o[2] + k[2] * s));
  const [u0, u1, v0, v1] = [at(u, -e), at(u, e), at(v, -e), at(v, e)];
  const s0 = stageOf(c, p0);
  g.save();
  g.transform((u1.x - u0.x) / (2 * e), (u1.y - u0.y) / (2 * e), (v1.x - v0.x) / (2 * e), (v1.y - v0.y) / (2 * e), s0.x, s0.y);
  draw();
  g.restore();
  return true;
}

/** A canvas to draw a piece of art on before mapping it onto a wall of the world. */
let scratch: HTMLCanvasElement | null = null;
/** Canvas px per stage px: the film may draw the 1280x720 stage onto a bigger canvas, scaled by g's transform. */
const canvasScale = (g: G) => g.canvas.width / W;

/** Runs `draw` (given a context in the drawing's units) and maps its x0..x1 by y0..y1 onto an upright plane of the world
 *  through `o`: one unit of the drawing along the horizontal `u` (metres), and `u`'s length down per unit of the
 *  drawing's y. Exact in perspective while the camera doesn't tilt (no `pitch`: the plane's verticals stay vertical, so
 *  it is mapped in thin vertical slices), for things seen at a slant, such as a vehicle's end off to one side. */
function onWall(g: G, c: Camera, o: V3, u: V3, x0: number, x1: number, y0: number, y1: number, draw: (o: G) => void): void {
  const k = Math.hypot(u[0], u[1], u[2]);
  const at = (dx: number, dy: number) => toCam(c, o[0] + u[0] * dx, o[1] - k * dy, o[2] + u[2] * dx);
  const [p0, p1] = [at(x0, y0), at(x1, y0)];
  if (p0.d < NEAR + 0.2 || p1.d < NEAR + 0.2) return;
  // The film may draw the stage onto a bigger canvas (g's transform then scales it): work in that canvas's pixels.
  const m0 = g.getTransform();
  const kx = canvasScale(g);
  const res = Math.min((Math.max(c.f / p0.d, c.f / p1.d) * k * kx), 4096 / (x1 - x0), 4096 / (y1 - y0));
  const sw = Math.ceil((x1 - x0) * res);
  const sh = Math.ceil((y1 - y0) * res);
  if (sw < 2 || sh < 2) return;
  scratch ??= document.createElement('canvas');
  scratch.width = sw;
  scratch.height = sh;
  const og = scratch.getContext('2d')!;
  og.setTransform(res, 0, 0, res, -x0 * res, -y0 * res);
  draw(og);
  // Across the stage the wall's x runs projectively, so it's drawn in thin vertical slices, each mapped exactly at its
  // edges, cut at whole canvas pixels and clipped there: the slices meet edge to edge, with no seam and no overlap
  // (which would double a glow or an edge's antialiasing into stripes).
  const ax = stageOf(c, p0).x;
  const bx = stageOf(c, p1).x;
  const wallX = (X: number) => {
    const q = X - c.cx;
    return x0 + ((x1 - x0) * (c.f * p0.r - q * p0.d)) / (q * (p1.d - p0.d) - c.f * (p1.r - p0.r));
  };
  const toCanvas = (X: number) => m0.a * X + m0.e;
  const toStageX = (Xc: number) => (Xc - m0.e) / m0.a;
  const lo = toCanvas(Math.min(ax, bx));
  const hi = toCanvas(Math.max(ax, bx));
  const cuts = [lo];
  for (let X = 2 * Math.floor(lo / 2) + 2; X < hi; X += 2) cuts.push(X);
  cuts.push(hi);
  const edge = (i: number) =>
    i === 0 ? (ax < bx ? x0 : x1) : i === cuts.length - 1 ? (ax < bx ? x1 : x0) : wallX(toStageX(cuts[i]));
  const rowA = clamp(0, y0, y1);
  g.save();
  g.imageSmoothingQuality = 'high';
  let ua = edge(0);
  for (let i = 0; i + 1 < cuts.length; i++) {
    const ub = edge(i + 1);
    const u0 = Math.min(ua, ub);
    const u1 = Math.max(ua, ub);
    ua = ub;
    const s0 = (u0 - x0) * res;
    const ws = (u1 - u0) * res;
    if (ws <= 0) continue;
    // Exact along the drawing's row 0 (a vehicle's ground line) at both edges, with the slice's mean height scale,
    // so no row drifts between neighbouring slices.
    const a0 = stageOf(c, at(u0, rowA));
    const a1 = stageOf(c, at(u1, rowA));
    const vs = (stageOf(c, at(u0, y1)).y - stageOf(c, at(u0, y0)).y + stageOf(c, at(u1, y1)).y - stageOf(c, at(u1, y0)).y) / (2 * sh);
    const sa = Math.max(0, s0 - 3);
    const sb = Math.min(sw, s0 + ws + 3);
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.beginPath();
    g.rect(cuts[i], -1e5, cuts[i + 1] - cuts[i], 2e5);
    g.save();
    g.clip();
    g.setTransform(m0);
    g.transform((a1.x - a0.x) / ws, (a1.y - a0.y) / ws, 0, vs, a0.x, a0.y - vs * (rowA - y0) * res);
    g.drawImage(scratch, sa, 0, sb - sa, sh, sa - s0, 0, sb - sa, sh);
    g.restore();
  }
  g.restore();
}

/** How far type `size` tall (in the drawing's units under g's transform) shows, 0..1, given the box it fills: only at
 *  22 px or more on the stage, and only while the whole box is on the stage (fading over the last 10 px before an edge
 *  would cut it). */
function legibleHere(g: G, size: number, l: number, t: number, r: number, b: number): number {
  const m = new DOMMatrix().scaleSelf(1 / canvasScale(g)).multiplySelf(g.getTransform());
  const pts = [[l, t], [r, t], [r, b], [l, b]].map(([x, y]) => m.transformPoint(new DOMPoint(x, y)));
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const margin = Math.min(Math.min(...xs), W - Math.max(...xs), Math.min(...ys), H - Math.max(...ys));
  return clamp(Math.hypot(m.c, m.d) * size - 21) * clamp(margin / 10);
}

/** Bold type centred on (x, baseline y) in the drawing's units, `size` tall, shown as far as it is legible; with Ep 1's
 *  soft dark halo when `halo`, or glowing `glowC` when it is light; `tracking` spaces its letters (drawing units). */
function planeText(g: G, s: string, x: number, y: number, size: number, color: string, weight: number, halo = false, glowC?: string, tracking = 0): void {
  setFont(g, size, weight, tracking);
  const w = g.measureText(s).width;
  const a = legibleHere(g, size, x - w / 2, y - size * 0.74, x + w / 2, y);
  if (a <= 0.01) return;
  const m = g.getTransform();
  const px = Math.hypot(m.c, m.d) * size;
  g.save();
  g.globalAlpha *= a;
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  if (halo || glowC) {
    g.shadowColor = glowC ?? 'rgba(2, 3, 13, 0.85)';
    g.shadowBlur = px * (glowC ? 0.35 : 0.45);
    g.shadowOffsetY = glowC ? 0 : 2;
  }
  g.fillStyle = color;
  g.fillText(s, x, y);
  g.restore();
}

/** A light's glow laid over the scene as the series lays light: the scene multiplied by `base` where it falls, then
 *  `tint` screened over it, both fading out from the middle (no ring and no rays), `r` px wide, `a` 0..1 strong. */
function warmGlow(g: G, x: number, y: number, r: number, a: number, tint: string, base: string): void {
  if (a <= 0.004 || r < 0.5) return;
  for (const [op, col, k] of [['multiply', base, Math.min(1, 1.6 * a)], ['screen', tint, Math.min(1, a)]] as const) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, withAlpha(col, k));
    gr.addColorStop(0.3, withAlpha(col, 0.55 * k));
    gr.addColorStop(1, withAlpha(col, 0));
    g.save();
    g.globalCompositeOperation = op;
    g.fillStyle = gr;
    g.fillRect(x - r, y - r, 2 * r, 2 * r);
    g.restore();
  }
}
/** The warm lights' colours: amber headlamps (each lit one a small dot with a hot core, no halo) and street lamps
 *  (dimmer than the board's gold digits), and the tail lamps: a dull dark red lens while the car drives, bright red
 *  only under the brakes, so bright red always means a halt. */
const AMBER = { lens: '#f2a858', core: '#ffe2a4', tint: '#ffb45e', base: '#ffb347' } as const;
const RED = { lens: '#6e2a36', brake: '#ff3b30', tint: '#ff4436', base: '#ff6a4a' } as const;

// --- The first mile ----------------------------------------------------------------------------------------------------

/** The five lanes' middles across the road (metres): two running toward the main view on the sea's side of the median,
 *  three running away from it on the city's. */
export const LANES = [-6.8, -3.6, 3.6, 6.8, 10.0] as const;
/** Which way each lane's traffic runs along z: -1 toward the main view, 1 away from it. */
export const LANE_DIR = [-1, -1, 1, 1, 1] as const;
/** The road across: the shoulders' outer edges, the carriageways' edges, the raised median and its height. */
export const ROAD = { seaEdge: -9.8, seaLine: -8.4, medianSea: -2.0, medianCity: 2.0, cityLine: 11.6, cityEdge: 13.0, kerb: 0.15 } as const;
/** The sea wall's road face, its top and thickness, the sea's level, and the bluff: its foot, the edge of its top and
 *  its height. */
export const COAST = { wall: -12.5, wallTop: 1.4, wallThick: 1.6, sea: -1.2, bluffFoot: 21, bluffEdge: 26, bluffH: 12 } as const;
/** The gantry across z = 0: its legs' middles, their width, and its beam. */
export const GANTRY = { seaLeg: -9.1, cityLeg: 12.3, leg: 0.9, y0: 8.2, y1: 9.4, z0: -0.45, z1: 0.45 } as const;
/** The plaque's bracket on the beam's face over the median, held by four bolts in a row. */
export const BRACKET = { w: 1.6, y0: 8.4, y1: 8.9, bolts: [-0.6, -0.2, 0.2, 0.6], boltY: 8.65, z: -0.5 } as const;
/** The little plaque, in Ep 1's proportions and small enough to tuck under an arm, on its two chains under the
 *  bracket; its word is on both faces. */
export const PLAQUE = { w: 1.6, h: 0.73, chain: 0.45, z: -0.53 } as const;
/** The keepers' flip board, hung right under the beam beside the plaque (city side), over the lanes running away. It
 *  has a face on each side, so the hut beyond the gantry sees the count too. */
export const BOARD = { x0: 5.0, x1: 8.9, y0: 5.5, y1: 8.0, z: -0.56, deep: 0.22 } as const;
/** The keepers' hut on the city's verge, 6 m beyond the gantry: a lookout's cabin on a concrete base (its floor at
 *  `floor`, its roof at `h`), its window toward the gantry level with the board, its door at the base toward the road.
 *  It stands where, from its window, the gantry's city leg hides Ep 1's tower behind it. */
export const HUT = { x0: 16.0, x1: 19.2, z0: 6.0, z1: 9.6, floor: 4.2, h: 7.0 } as const;
/** The hut's window on its face toward the gantry (metres). */
const HUT_PANE = { x0: 16.3, x1: 18.9, y0: 5.0, y1: 6.4 } as const;
/** The street lamps: one on each verge every 30 m, but none on the sea's within 50 m of the tower, which stands in
 *  their row (so none stands between it and Ep 6's cameras), and none on the city's in the 20 m past the gantry, where
 *  from the road its head would hide behind the board's corner, its arm reading as the board's bracket. */
export const LAMP_Z = Array.from({ length: 35 }, (_, i) => -645 + 30 * i);
export const LAMP_X = [-11.1, 13.9] as const;
export const lampHere = (x: number, z: number) => (x > 0 ? z < 0 || z > 20 : Math.abs(z - TOWER.z) > 50);
/** The lamps' arms reach this far over the road, at this height. */
export const LAMP = { arm: 2.4, y: 9.2 } as const;
const FAR = 3000;
/** Metres per unit of the series' side-view drawings (a car is 72 units, 3.6 m, long). */
export const UNIT = 0.05;

/** Where on the road a lane's middle is, and the median's top. */
export const laneX = (lane: number) => LANES[clamp(Math.round(lane), 0, 4)];

// --- The sky, the sea, the coast and the road ----------------------------------------------------------------------------

/** Where a direction in the sky (its bearing from straight down the road, and its height, radians) falls on the stage. */
function skyAt(c: Camera, bearing: number, alt: number): { x: number; y: number } | null {
  const a = bearing - c.yaw;
  if (Math.abs(a) > 1.45) return null;
  return { x: c.cx + c.f * Math.tan(a), y: horizonY(c) - (c.f * Math.tan(alt)) / Math.cos(a) };
}

/** The stage's top-left corner the series mark and the date chip sit in (cream type on no ground of its own), with
 *  100 px to spare past the mark's end, since whatever sits level with them reads as part of them: no star, rime or
 *  tape in it. */
const STAGE_CORNER = { x0: 0, y0: 0, x1: 400, y1: 120 } as const;

const STARS = Array.from({ length: 420 }, (_, i) => ({
  b: lerp(-1.5, 1.5, hash(i * 5 + 1)),
  a: lerp(0.03, 0.75, hash(i * 5 + 2) ** 0.7),
  r: lerp(0.5, 1.5, hash(i * 5 + 3) ** 3),
  k: lerp(0.35, 1, hash(i * 5 + 4)),
}));
/** Where the sun comes up: at the road's far end, a touch to the sea's side of it (radians), so from VIEW.close its
 *  dome stands in the clear sky between the far keeper and the bluff's far tip, which hides its right shoulder; and the
 *  half-width of its disc's top once up and how high its crown rises over the horizon (as shares of the lens: about
 *  170 by 34 px at VIEW.close's, a fifth as high as it is wide, its visible arc about a ninth of the frame wide). */
const SUN_B = -0.083;
const SUN_W = 0.191;
const SUN_H = 0.0764;

/** The sky: its gradient, the stars, the glow before sunrise and the sun's first rim (drawSunRim), all behind the land. */
function drawSky(g: G, s: Mile, c: Camera): void {
  const hy = horizonY(c);
  if (hy <= 0) return;
  const grad = g.createLinearGradient(0, hy - c.f * 0.9, 0, hy);
  grad.addColorStop(0, s.top);
  grad.addColorStop(0.62, s.mid);
  grad.addColorStop(1, s.low);
  g.fillStyle = grad;
  g.fillRect(0, 0, W, hy + 2);
  if (s.stars > 0.01) {
    for (const st of STARS) {
      const p = skyAt(c, st.b, st.a);
      if (!p || p.y > hy - 30 || p.y < -4 || p.x < -4 || p.x > W + 4) continue;
      if (p.x < STAGE_CORNER.x1 + 4 && p.y < STAGE_CORNER.y1 + 4) continue;
      g.fillStyle = withAlpha('#eef2ff', s.stars * st.k * clamp((hy - 30 - p.y) / 120));
      g.beginPath();
      g.arc(p.x, p.y, st.r, 0, TAU);
      g.fill();
    }
  }
  // Before sunrise, a low band along the horizon: warm orange at the line, dusky rose over it, the blue hour above.
  if (s.dawn > 0.01) {
    const band = 0.1 * c.f;
    const glow = g.createLinearGradient(0, hy - band, 0, hy);
    glow.addColorStop(0, withAlpha(DUSK.rose, 0));
    glow.addColorStop(0.45, withAlpha(DUSK.rose, 0.55 * s.dawn));
    glow.addColorStop(1, withAlpha(DUSK.orange, 0.9 * s.dawn));
    g.fillStyle = glow;
    g.fillRect(0, hy - band, W, band + 2);
  }
  drawSunRim(g, s, c);
}
/** The horizon's band before sunrise, and the sun's rim: flat and saturated, warm orange, darker than any lamp. */
const DUSK = { rose: '#c98a9c', orange: '#ee9a62', sun: '#ff9238' } as const;

/** The sun's first rim, `sunrise` 0..1 of it up: the top of its disc, a clear dome of warm orange rising on the horizon
 *  at the road's far end (never a flat bar, which reads as a lit barrier across the road) until its chord is SUN_W
 *  either side of it and its crown SUN_H of the lens up; flat, with no glow and no rays, darker than the keepers'
 *  lamps, which stay the brightest gold in frame. It is part of the sky, so everything nearer hides it (the headland,
 *  the bluff and its city, a lamp post, a keeper) and it is never over the land. The close keeps its lanes' last
 *  stretch, its posts and its keepers out of its way (sunBox). */
function drawSunRim(g: G, s: Mile, c: Camera): void {
  if (s.sunrise <= 0.01) return;
  const m = skyAt(c, SUN_B, 0);
  if (!m) return;
  const [half, crown] = [SUN_W * c.f, SUN_H * c.f];
  const r = (half * half + crown * crown) / (2 * crown);
  const up = crown * easeOut(clamp(s.sunrise * 1.4));
  const spread = Math.acos((r - up) / r);
  g.fillStyle = DUSK.sun;
  g.beginPath();
  g.arc(m.x, horizonY(c) + r - up, r, -Math.PI / 2 - spread, -Math.PI / 2 + spread);
  g.closePath();
  g.fill();
}

/** The sun's dome on the stage once it is up (drawSunRim). */
export function sunBox(c: Camera): { x0: number; y0: number; x1: number; y1: number } | null {
  const m = skyAt(c, SUN_B, 0);
  if (!m) return null;
  const hy = horizonY(c);
  return { x0: m.x - SUN_W * c.f, y0: hy - SUN_H * c.f, x1: m.x + SUN_W * c.f, y1: hy };
}

/** One building of the city on the bluff, on its top: x0..x1 across, z0..z1 along, h tall. */
interface Block {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  h: number;
  seed: number;
}
const CITY: Block[] = (() => {
  const out: Block[] = [];
  let i = 0;
  for (let z = -1400; z < 1400; i++) {
    const depth = lerp(10, 26, hash(i * 7 + 1));
    const rows = 1 + Math.floor(hash(i * 7 + 2) * 2.4);
    let x = COAST.bluffEdge + 2 + hash(i * 7 + 3) * 4;
    for (let r = 0; r < rows; r++) {
      const w = lerp(8, 18, hash(i * 7 + 4 + r));
      out.push({ x0: x, x1: x + w, z0: z, z1: z + depth, h: lerp(5, 16, hash(i * 7 + 6 + r) ** 1.4) + r * 5, seed: i * 13 + r });
      x += w + lerp(3, 9, hash(i * 7 + 9 + r));
    }
    z += depth + lerp(4, 12, hash(i * 7 + 5));
  }
  return out;
})();

/** A face of a building with its windows: lit ones warm, the rest dark. Each window is projected corner by corner, as
 *  the face is, so it stays on its face from any camera (a face seen at a slant foreshortens along its length). */
function drawBlockFace(g: G, s: Mile, c: Camera, o: V3, u: V3, wide: number, h: number, seed: number, face: string): void {
  const pts: V3[] = [o, [o[0] + u[0] * wide, o[1], o[2] + u[2] * wide], [o[0] + u[0] * wide, o[1] + h, o[2] + u[2] * wide], [o[0], o[1] + h, o[2]]];
  fill(g, c, pts, face);
  const px = pxPerM(c, o[0] + (u[0] * wide) / 2, o[1] + h / 2, o[2] + (u[2] * wide) / 2);
  if (px < 1.2) return;
  // A window `a` m along the face from o and `b` m down from its top.
  const at = (a: number, b: number): V3 => [o[0] + u[0] * a, o[1] + h - b, o[2] + u[2] * a];
  const cols = Math.floor((wide - 1.2) / 2.6);
  const rows = Math.floor((h - 1.4) / 3.1);
  const share = s.windows * (1 - 0.55 * clamp(s.young));
  for (const on of [true, false]) {
    g.beginPath();
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        if (hash(seed * 31 + r * 7 + k * 3) < share !== on) continue;
        const a = 1.2 + k * 2.6;
        const b = 1.4 + r * 3.1;
        addPoly(g, c, [at(a, b), at(a + 1.3, b), at(a + 1.3, b + 1.6), at(a, b + 1.6)]);
      }
    }
    g.fillStyle = on ? s.window : withAlpha(s.shade, 0.35);
    g.fill();
  }
}

/** December's rime (Mile.rime): a coating, never a light. `coat` is its one tone in every light, a flat, mid-value
 *  frost blue (never white, and well below the windows' gold), laid over the roof tops and the city-side wall's top (the
 *  bluff's lip), the sea wall left bare, with a fringe of straight needles in the same tone standing off their edges
 *  and no line along any edge. It runs in as a front down the coast from its far end, crossing the crash's frame
 *  (VIEW.frost) from the horizon to its foot at one pace, so it fills the far roofs first and each roof from its far
 *  edge: a point `drop` m below the frame's eye (`eye`: VIEW.frost's, drifted on to where it stands by "2023") and
 *  `out` m on along the road from it is reached once Mile.rime passes drop / (foot × out), where `foot` is that ratio
 *  at the frame's foot. A point higher than `low` m below the eye counts as `low` (a roof as high as the eye waits for
 *  the roofs below it). Each point's needles take `tip` of the way to grow, and all that lies nearer the eye than the
 *  frame's foot comes in over the last `tip`, so all of it is set at 1. On the stage each needle is `needle` px long,
 *  a needle every `gap` px (out to 150 m; both thin to two thirds toward the horizon). */
const RIME = {
  coat: '#6a8db0',
  eye: { y: 32, z: 21 },
  foot: 0.68,
  low: 3,
  tip: 0.03,
  needle: [6, 10],
  gap: [5, 8],
} as const;

/** How far the rime's needles have grown at a point of the world, 0..1 (RIME): `y` its height, `z` how far along the
 *  road. */
function rimeHere(s: Mile, y: number, z: number): number {
  const out = z - RIME.eye.z;
  const onset = out > 0 ? Math.max(RIME.eye.y - y, RIME.low) / (RIME.foot * out) : 1;
  return clamp((s.rime - Math.min(1 - RIME.tip, onset)) / RIME.tip);
}

/** The rime's coat over a strip of the world running along the road from z0 to z1, its two long edges at (x, y) = a
 *  and b: on each edge beyond where the front has reached at its height (so a sloped strip's front crosses it as the
 *  frame's does), and nearer the eye as it comes in over the frost's last `tip`. */
function coatStrip(g: G, s: Mile, c: Camera, a: readonly [number, number], b: readonly [number, number], z0: number, z1: number): void {
  if (s.rime <= 0.01) return;
  const rest = clamp((s.rime - (1 - RIME.tip)) / RIME.tip);
  const at = (p: readonly [number, number], z: number): V3 => [p[0], p[1], z];
  if (rest > 0.99) {
    fill(g, c, [at(a, z0), at(b, z0), at(b, z1), at(a, z1)], RIME.coat);
    return;
  }
  const r = s.rime - RIME.tip / 2;
  const from = (p: readonly [number, number]) =>
    r > 0 ? clamp(RIME.eye.z + Math.max(RIME.eye.y - p[1], RIME.low) / (RIME.foot * r), z0, z1) : z1;
  const [fa, fb] = [from(a), from(b)];
  if (fa < z1 || fb < z1) fill(g, c, [at(a, fa), at(b, fb), at(b, z1), at(a, z1)], RIME.coat);
  if (rest > 0.01 && (fa > z0 || fb > z0)) fill(g, c, [at(a, z0), at(b, z0), at(b, fb), at(a, fa)], withAlpha(RIME.coat, rest));
}

/** The rime's needle fringe along a straight edge of the world, as far as the front has run in (rimeHere): straight
 *  needles in the coat's tone standing up off the edge, each leaning away from the road (`away`, +1 toward the city,
 *  -1 toward the sea), its own length and tilt; no line along the edge, no caps, no crust. From o, `len` m along the
 *  unit u, spaced along the edge as it lies on the stage, so its far reaches cost little. */
function rimeEdge(g: G, s: Mile, c: Camera, o: V3, u: V3, len: number, away: number, seed: number): void {
  if (len <= 0 || s.rime <= 0.01) return;
  const at = (a: number): V3 => [o[0] + u[0] * a, o[1] + u[1] * a, o[2] + u[2] * a];
  // The stretch in front of the eye (depth runs straight along a straight edge).
  const lim = NEAR + 0.5;
  const [d0, d1] = [toCam(c, o[0], o[1], o[2]).d, toCam(c, ...at(len)).d];
  if (d0 < lim && d1 < lim) return;
  const a0 = d0 < lim ? (len * (lim - d0)) / (d1 - d0) : 0;
  const a1 = d1 < lim ? (len * (lim - d0)) / (d1 - d0) : len;
  const weight = (d: number) => clamp((150 / d) ** 0.4, 0.67, 1);
  const n = Math.hypot(0.5, 1);
  const up: V3 = [(away * 0.5) / n, 1 / n, 0];
  g.fillStyle = RIME.coat;
  g.beginPath();
  for (let a = a0 + 0.4 * hash(seed), i = 0; a < a1 && i < 3000; i++) {
    const b = at(a);
    const p = project(c, ...b);
    const wt = weight(p.d);
    const k = rimeHere(s, b[1], b[2]);
    if (k > 0) {
      const e = 0.02 * p.d;
      const q = project(c, b[0] + up[0] * e, b[1] + up[1] * e, b[2] + up[2] * e);
      const tilt = (hash(seed * 7.3 + i * 2.71) - 0.5) * 0.5;
      const v = Math.atan2(q.y - p.y, q.x - p.x) + tilt;
      const [dx, dy] = [Math.cos(v), Math.sin(v)];
      const L = lerp(RIME.needle[0], RIME.needle[1], hash(seed * 31.7 + i * 1.93)) * wt * k;
      const hw = 0.9 * wt;
      if (q.d > NEAR) {
        g.moveTo(p.x - dy * hw, p.y + dx * hw);
        g.lineTo(p.x + dy * hw, p.y - dx * hw);
        g.lineTo(p.x + dx * L, p.y + dy * L);
        g.closePath();
      }
    }
    // How many px a metre along the edge spans here, for the next needle's place.
    const dm = p.d / c.f;
    const ahead = project(c, ...at(a + dm <= a1 ? a + dm : a - dm));
    const rate = Math.hypot(ahead.x - p.x, ahead.y - p.y) / dm;
    a += (lerp(RIME.gap[0], RIME.gap[1], hash(seed * 3.1 + i * 0.77)) * wt) / Math.max(rate, 1e-3);
  }
  g.fill();
}

/** Rime on a flat roof at height y, x0..x1 by z0..z1: seen from above, the coat over its top (coatStrip) and the needle
 *  fringe round its four edges; from below its top, the fringe on the eaves of the faces in view. Its needles lean
 *  away from the road. */
function rimeRoof(g: G, s: Mile, c: Camera, r: { x0: number; x1: number; z0: number; z1: number }, y: number, seed: number): void {
  const above = c.y > y;
  if (above) coatStrip(g, s, c, [r.x0, y], [r.x1, y], r.z0, r.z1);
  const away = Math.sign((r.x0 + r.x1) / 2 - (ROAD.seaEdge + ROAD.cityEdge) / 2);
  if (above || c.x < r.x0) rimeEdge(g, s, c, [r.x0, y, r.z0], [0, 0, 1], r.z1 - r.z0, away, seed);
  if (above || c.x > r.x1) rimeEdge(g, s, c, [r.x1, y, r.z0], [0, 0, 1], r.z1 - r.z0, away, seed + 1);
  if (above || c.z < r.z0) rimeEdge(g, s, c, [r.x0, y, r.z0], [1, 0, 0], r.x1 - r.x0, away, seed + 2);
  if (above || c.z > r.z1) rimeEdge(g, s, c, [r.x0, y, r.z1], [1, 0, 0], r.x1 - r.x0, away, seed + 3);
}

/** The city-side wall's rime: the coat over its top, the bluff's lip, a coping's width in from its edge, and the needle
 *  fringe along the coat's inland edge, leaning in over the city's ground. Only an eye above the lip sees it. The sea
 *  wall stays bare: its long coated coping read as a lit shoreline. */
function bluffRime(g: G, s: Mile, c: Camera): void {
  if (c.y <= COAST.bluffH || s.rime <= 0.01) return;
  const [x0, x1] = [COAST.bluffEdge, COAST.bluffEdge + COAST.wallThick];
  coatStrip(g, s, c, [x0, COAST.bluffH], [x1, COAST.bluffH], -FAR, FAR);
  rimeEdge(g, s, c, [x1, COAST.bluffH, c.z - 240], [0, 0, 1], 720, 1, 43);
}

/** Everything behind the road's furniture: sky, sea, the headland on the sea's horizon, the city on its bluff, the sea
 *  wall, the verges and the road with its paint, the median and the lamps' pools of light (none under the posts in
 *  `noLamps`, Scene.noLamps). */
export function drawBackdrop(g: G, s: Mile, c: Camera, noLamps?: Scene['noLamps']): void {
  drawSky(g, s, c);
  // The sea, one flat colour under the horizon (the land and the wall cover all but its band).
  const hy = Math.max(0, horizonY(c));
  g.fillStyle = s.sea;
  g.fillRect(0, hy, W, H - hy);
  // Ep 1's headland, low on the sea's horizon.
  fill(g, c, [[-2400, COAST.sea, 2600], [-2100, 30, 2600], [-1700, 52, 2600], [-1250, 38, 2600], [-900, 12, 2600], [-700, COAST.sea, 2600]], lit(s, s.far));
  // The bluff and the city on it, far to near. Seen from above its top (VIEW.frost), its land runs on to the horizon, so
  // no sea shows beyond the city; every lower framing sees it end 600 m out, behind the city.
  const [inland, along] = c.y > COAST.bluffH ? [100 * FAR, 100 * FAR] : [600, FAR];
  fill(g, c, [[COAST.bluffEdge, COAST.bluffH, along], [inland, COAST.bluffH, along], [inland, COAST.bluffH, -along], [COAST.bluffEdge, COAST.bluffH, -along]], lit(s, s.bluff));
  // The younger city was darker.
  const older = (col: string) => mix(col, s.shade, 0.35 * clamp(s.young));
  const blocks = CITY.filter((b) => toCam(c, (b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2).d > 4).sort((a, b) => b.z0 - a.z0);
  for (const b of blocks) {
    const y0 = COAST.bluffH;
    box(g, c, { x0: b.x0, x1: b.x1, y0, y1: y0 + b.h, z0: b.z0, z1: b.z1 }, (f) => (f === 'top' ? older(lit(s, s.city)) : null));
    if (c.x < b.x0) drawBlockFace(g, s, c, [b.x0, y0, b.z1], [0, 0, -1], b.z1 - b.z0, b.h, b.seed, older(lit(s, s.city)));
    if (c.z < b.z0) drawBlockFace(g, s, c, [b.x0, y0, b.z0], [1, 0, 0], b.x1 - b.x0, b.h, b.seed + 5, older(lit(s, s.cityLo)));
    if (s.rime > 0.01) rimeRoof(g, s, c, b, y0 + b.h, b.seed);
  }
  fill(g, c, [[COAST.bluffFoot, 0, FAR], [COAST.bluffEdge, COAST.bluffH, FAR], [COAST.bluffEdge, COAST.bluffH, -FAR], [COAST.bluffFoot, 0, -FAR]], lit(s, s.bluffLo));
  bluffRime(g, s, c);
  // The verges.
  const e = edgesOf(s);
  fill(g, c, [[e.cityEdge, 0, FAR], [COAST.bluffFoot, 0, FAR], [COAST.bluffFoot, 0, -FAR], [e.cityEdge, 0, -FAR]], lit(s, s.ground));
  fill(g, c, [[COAST.wall, 0, FAR], [e.seaEdge, 0, FAR], [e.seaEdge, 0, -FAR], [COAST.wall, 0, -FAR]], lit(s, s.ground));
  // The sea wall: its face to the road and its coping (bare in a frost: bluffRime).
  const wt = COAST.wallTop;
  fill(g, c, [[COAST.wall, 0, FAR], [COAST.wall, wt, FAR], [COAST.wall, wt, -FAR], [COAST.wall, 0, -FAR]], lit(s, s.wall));
  fill(g, c, [[COAST.wall, 0, FAR], [COAST.wall, 0.5, FAR], [COAST.wall, 0.5, -FAR], [COAST.wall, 0, -FAR]], lit(s, s.wallLo));
  if (c.y > wt) fill(g, c, [[COAST.wall - COAST.wallThick, wt, FAR], [COAST.wall, wt, FAR], [COAST.wall, wt, -FAR], [COAST.wall - COAST.wallThick, wt, -FAR]], lit(s, s.wallTop));
  drawRoad(g, s, c, noLamps);
}

/** The road's edges and edge lines at a moment: the five lanes', or the younger place's three (Mile.young), with the
 *  shoulders 1.4 m wide outside the edge lines either way. */
function edgesOf(s: Mile): { seaEdge: number; seaLine: number; cityLine: number; cityEdge: number } {
  const y = clamp(s.young);
  const seaLine = lerp(ROAD.seaLine, (LANES[0] + LANES[1]) / 2, y);
  const cityLine = lerp(ROAD.cityLine, (LANES[3] + LANES[4]) / 2, y);
  return { seaEdge: seaLine - 1.4, seaLine, cityLine, cityEdge: cityLine + 1.4 };
}

/** A strip of the road's surface at height y, x0..x1 across, from z0 to z1. */
const strip = (x0: number, x1: number, y: number, z0 = -FAR, z1 = FAR): V3[] => [[x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1]];

/** The road: asphalt, the shoulders, the raised median, the lane paint (muted, solid: no dashes) and the lamps' pools
 *  (but not those of the posts in `noLamps`). It stays dry in every light: in this run a frozen road means a halt. */
function drawRoad(g: G, s: Mile, c: Camera, noLamps?: Scene['noLamps']): void {
  const e = edgesOf(s);
  fill(g, c, strip(e.seaEdge, e.cityEdge, 0), s.asphalt);
  const shoulder = mix(s.asphalt, s.ground, 0.35);
  fill(g, c, strip(e.seaEdge, e.seaLine, 0), shoulder);
  fill(g, c, strip(e.cityLine, e.cityEdge, 0), shoulder);
  // The lamps' pools, flat on the road.
  if (s.lamps > 0.01) {
    for (const z of LAMP_Z) {
      for (const lx of LAMP_X) {
        if (!lampHere(lx, z) || noLamps?.some(([nx, nz]) => nx === lx && nz === z)) continue;
        const hx = lx + Math.sign(-lx + 1) * LAMP.arm;
        const d = toCam(c, hx, 0, z).d;
        if (d < 2) continue;
        onPlane(g, c, [hx, 0, z], [1, 0, 0], [0, 0, -1], () => {
          const pool = g.createRadialGradient(0, 0, 0, 0, 0, 7);
          pool.addColorStop(0, withAlpha(s.sodium, 0.13 * s.lamps));
          pool.addColorStop(0.55, withAlpha(s.sodium, 0.05 * s.lamps));
          pool.addColorStop(1, withAlpha(s.sodium, 0));
          g.fillStyle = pool;
          g.fillRect(-7, -7, 14, 14);
        });
      }
    }
  }
  // The paint: the carriageways' edges and the lines between lanes, wide and muted.
  const paint = (x: number, w: number) => fill(g, c, strip(x - w / 2, x + w / 2, 0.005), lit(s, s.line));
  for (const x of [e.seaLine, e.cityLine]) paint(x, 0.2);
  paint((LANES[2] + LANES[3]) / 2, 0.14);
  if (s.young < 0.5) for (const x of [(LANES[0] + LANES[1]) / 2, (LANES[3] + LANES[4]) / 2]) paint(x, 0.14);
  // The median: its kerbs and its top.
  const k = ROAD.kerb;
  if (c.x > ROAD.medianCity) fill(g, c, [[ROAD.medianCity, 0, -FAR], [ROAD.medianCity, k, -FAR], [ROAD.medianCity, k, FAR], [ROAD.medianCity, 0, FAR]], lit(s, s.wallLo));
  if (c.x < ROAD.medianSea) fill(g, c, [[ROAD.medianSea, 0, -FAR], [ROAD.medianSea, k, -FAR], [ROAD.medianSea, k, FAR], [ROAD.medianSea, 0, FAR]], lit(s, s.wallLo));
  fill(g, c, strip(ROAD.medianSea, ROAD.medianCity, k), lit(s, mix(s.wallTop, s.asphalt, 0.4)));
}

// --- The lamp posts --------------------------------------------------------------------------------------------------------

/** One street lamp: its post on the verge at (x, z), its arm reaching over the road, its sodium head. */
function drawLampPost(g: G, s: Mile, c: Camera, x: number, z: number): void {
  const dir = x < 0 ? 1 : -1;
  const pw = 0.2;
  box(g, c, { x0: x - pw / 2, x1: x + pw / 2, y0: 0, y1: LAMP.y, z0: z - pw / 2, z1: z + pw / 2 }, (f) => (f === 'top' || f === 'bottom' ? null : lit(s, f === 'near' ? s.steel : s.steelLo)));
  const hx = x + dir * LAMP.arm;
  const ax0 = Math.min(x, hx);
  const ax1 = Math.max(x, hx);
  box(g, c, { x0: ax0, x1: ax1, y0: LAMP.y - 0.14, y1: LAMP.y, z0: z - 0.07, z1: z + 0.07 }, (f) => (f === 'top' ? null : lit(s, s.steelLo)));
  box(g, c, { x0: hx - 0.42, x1: hx + 0.42, y0: LAMP.y - 0.26, y1: LAMP.y + 0.04, z0: z - 0.2, z1: z + 0.2 }, (f) => (f === 'bottom' ? null : lit(s, s.steel)));
  if (s.lamps > 0.01) {
    fill(g, c, [[hx - 0.36, LAMP.y - 0.27, z - 0.16], [hx + 0.36, LAMP.y - 0.27, z - 0.16], [hx + 0.36, LAMP.y - 0.27, z + 0.16], [hx - 0.36, LAMP.y - 0.27, z + 0.16]], withAlpha(AMBER.lens, s.lamps));
    const p = project(c, hx, LAMP.y - 0.3, z);
    if (p.d > NEAR) warmGlow(g, p.x, p.y, Math.min(110, (c.f / p.d) * 1.6), 0.3 * s.lamps * clamp(70 / p.d), AMBER.tint, AMBER.base);
  }
}

// --- Ep 1's clock tower ------------------------------------------------------------------------------------------------

/** Ep 1's clock tower, by the road on the sea's side 30 m short of the gantry (behind VIEW.road's eye, so the younger
 *  place never shows it), in Ep 1's shape and colours at Ep 1's scale (its stage px at 0.045 m, where a car is 72 px
 *  long): its middle (`x`, `z`), its roof's peak as Ep 1 drew it (`h`: seen from below, drawTower raises the point to
 *  keep Ep 1's pitch on the stage), and its stamp arm, hinged `armY` up on the shaft's road side and
 *  `armLen` long, out over the two lanes running toward the near end with the stamp over the nearer one. */
export const TOWER = { x: -11.4, z: -30, h: 428 * 0.045, armY: 110 * 0.045, armLen: 6.6 } as const;
/** Ep 1's px in metres, and the tower's parts in them (Ep 1's drawTower: heights up from its foot). */
const TP = 0.045;
const TW = {
  shaft: 36 * TP, shaftTop: 294 * TP, head: 46 * TP, head0: 290 * TP, head1: 364 * TP, roof: 54 * TP, roof0: 362 * TP,
  face: 324 * TP, faceR: 30 * TP, slots: [250, 198, 146, 94].map((y) => y * TP), slot: { w: 14 * TP, h: 28 * TP },
  arm: 14 * TP, deep: 0.5, stamp: 14 * TP, off: 0.5, peak: 66 * TP,
} as const;
/** Ep 1's roof's pitch: its point's height over its foot, for its width there. */
const ROOF_PITCH = 66 / 108;

/** The arm's frame, `arm` 0..1 (1 out over the lanes, 0 folded upright beside the shaft): its hinge at the top of its
 *  root, on a bracket `TW.off` out from the shaft's road face (so folded, it stands clear of the shaft with sky between),
 *  `a` along it outward, `b` across it from its top edge (down while it's out, away from the shaft once folded). */
function armFrame(arm: number): { o: V3; a: V3; b: V3 } {
  const k = clamp(arm);
  const th = (Math.PI / 2) * (1 - k * k * (3 - 2 * k));
  return { o: [TOWER.x + TW.shaft + TW.off, TOWER.armY, TOWER.z], a: [Math.cos(th), Math.sin(th), 0], b: [Math.sin(th), -Math.cos(th), 0] };
}

/** The tower: its shaft with four slit windows, the clock head with a face toward each end of the road (lit gold from
 *  inside after dark, as the lamps are; its hands at the light's hour, running with film time `t`), the red roof. */
function drawTower(g: G, s: Mile, c: Camera, t: number): void {
  const { x, z } = TOWER;
  const front = c.z < z;
  const zf = front ? z - TW.shaft : z + TW.shaft;
  const side = (f: Face, faceC: string, sideC: string) => (f === 'near' || f === 'far' ? lit(s, faceC) : f === 'sea' || f === 'city' ? lit(s, sideC) : null);
  box(g, c, { x0: x - TW.shaft, x1: x + TW.shaft, y0: 0, y1: TW.shaftTop, z0: z - TW.shaft, z1: z + TW.shaft }, (f) => side(f, '#e9d5bd', '#c3aa92'));
  const glow = clamp(s.lamps);
  onPlane(g, c, [x, 0, zf + (front ? -0.01 : 0.01)], [front ? 1 : -1, 0, 0], [0, -1, 0], () => {
    g.fillStyle = mix(lit(s, '#7b6a82'), '#ffd98a', glow * 0.7);
    for (const y of TW.slots) {
      g.beginPath();
      g.roundRect(-TW.slot.w / 2, -y, TW.slot.w, TW.slot.h, TW.slot.w / 2);
      g.fill();
    }
  });
  box(g, c, { x0: x - TW.head, x1: x + TW.head, y0: TW.head0, y1: TW.head1, z0: z - TW.head, z1: z + TW.head }, (f) => (f === 'bottom' ? null : side(f, '#f3e4d0', '#d2bea6')));
  if (c.y < TW.head0) {
    // Its underside where it overhangs the shaft, on the sides toward the camera.
    const [h, w, y] = [TW.head, TW.shaft, TW.head0];
    const under = lit(s, '#b79f88');
    const zs = front ? -1 : 1;
    fill(g, c, [[x - h, y, z + zs * h], [x + h, y, z + zs * h], [x + w, y, z + zs * w], [x - w, y, z + zs * w]], under);
    const xs = c.x > x ? 1 : -1;
    fill(g, c, [[x + xs * h, y, z - h], [x + xs * h, y, z + h], [x + xs * w, y, z + w], [x + xs * w, y, z - w]], under);
  }
  // The roof, Ep 1's (its drawTower's: 108 of its px wide at the foot, its point 66 over it, red, the shade's wedge
  // down a third of it): a pyramid whose point rises until its face toward the camera stands at Ep 1's pitch on the
  // stage (from the road below, a true 66 foreshortens to a flat cap). That face red with Ep 1's wedge on the edge
  // toward the seen side, the sides in shade, and from below the eave's underside, darker.
  const r = TW.roof;
  const zs = front ? -1 : 1;
  const zn = z + zs * r;
  const left = project(c, x - r, TW.roof0, zn);
  const right = project(c, x + r, TW.roof0, zn);
  const want = ROOF_PITCH * Math.abs(right.x - left.x);
  const stands = (h: number) => (left.y + right.y) / 2 - project(c, x, TW.roof0 + h, z).y;
  let [peak, hi] = [TW.peak, 4 * TW.peak];
  if (left.d > NEAR && right.d > NEAR && stands(peak) < want) {
    for (let i = 0; i < 20; i++) {
      const m = (peak + hi) / 2;
      if (stands(m) < want) peak = m;
      else hi = m;
    }
  }
  const apex: V3 = [x, TW.roof0 + peak, z];
  const base = (sx: number, sz: number): V3 => [x + sx * r, TW.roof0, z + sz * r];
  const xs = c.x > x ? 1 : -1;
  if (c.y < TW.roof0) {
    const eave = lit(s, '#8f3d32');
    const [h0, y] = [TW.head, TW.roof0];
    fill(g, c, [[x - r, y, zn], [x + r, y, zn], [x + r, y, z + zs * h0], [x - r, y, z + zs * h0]], eave);
    fill(g, c, [[x + xs * r, y, z - r], [x + xs * r, y, z + r], [x + xs * h0, y, z + r], [x + xs * h0, y, z - r]], eave);
  }
  for (const [p, q, n, col] of [
    [base(-1, -1), base(1, -1), [0, r, -peak], '#cf5f4b'],
    [base(1, 1), base(-1, 1), [0, r, peak], '#cf5f4b'],
    [base(-1, 1), base(-1, -1), [-peak, r, 0], '#a8483a'],
    [base(1, -1), base(1, 1), [peak, r, 0], '#a8483a'],
  ] as [V3, V3, V3, string][]) {
    const seen = (c.x - p[0]) * n[0] + (c.y - p[1]) * n[1] + (c.z - p[2]) * n[2] > 0;
    if (seen) fill(g, c, [p, q, apex], lit(s, col));
  }
  if ((c.y - TW.roof0) * r + (c.z - zn) * zs * peak > 0) fill(g, c, [apex, [x + xs * r * (20 / 54), TW.roof0, zn], [x + xs * r, TW.roof0, zn]], lit(s, '#a8483a'));
  // The face toward the camera, and its light.
  const fz = front ? z - TW.head - 0.01 : z + TW.head + 0.01;
  const hours = s.hour + t / 3600;
  const seconds = (((s.hour * 3600 + t) % 60) + 60) % 60;
  if (glow > 0.02) {
    const p = project(c, x, TW.face, fz);
    if (p.d > NEAR) drawLightGlow(g, p.x, p.y, (c.f / p.d) * TW.faceR * 2.2, 0.45 * glow);
  }
  onPlane(g, c, [x, TW.face, fz], [front ? 1 : -1, 0, 0], [0, -1, 0], () =>
    F1.clockFace(g, 0, 0, TW.faceR, hours, seconds, glow, lit(s, '#8c5a4e'), lit(s, '#f6ead6')),
  );
}

/** The stamp arm's paint: Ep 1's warm cream a shade down, the way the tower's shaded side is, so out against the sky it
 *  stands about 3:1 (in Ep 1's own cream it had the sky's brightness, a hairline on a phone): its face, its edges and
 *  end, its bolts, its top and its underside. */
const ARM_PAINT = { face: '#806a56', edge: '#6a5646', bolt: '#735f4d', top: '#8c7660', under: '#5f4c3e' } as const;

/** The stamp arm, `arm` 0..1 (see armFrame), Ep 1's bar with its bolts and its rubber stamp at rest under the end, on
 *  its bracket: a short block from the shaft's road face out under the hinge, in the arm's own paint (ARM_PAINT). */
function drawTowerArm(g: G, s: Mile, c: Camera, arm: number): void {
  const { o, a, b } = armFrame(arm);
  const L = TOWER.armLen;
  const d = TW.deep / 2;
  const x0 = TOWER.x + TW.shaft;
  const P = ARM_PAINT;
  box(g, c, { x0, x1: o[0] + TW.arm, y0: o[1] - 0.32, y1: o[1], z0: TOWER.z - 0.16, z1: TOWER.z + 0.16 }, (f) =>
    f === 'bottom' ? lit(s, P.under) : f === 'top' ? lit(s, P.top) : f === 'near' || f === 'far' ? lit(s, P.face) : lit(s, P.edge),
  );
  const at = (u: number, v: number, dz: number): V3 => [o[0] + a[0] * u + b[0] * v, o[1] + a[1] * u + b[1] * v, o[2] + dz];
  // Its long faces and its end, where they face the camera.
  const facing = (p: V3, n: V3) => (c.x - p[0]) * n[0] + (c.y - p[1]) * n[1] + (c.z - p[2]) * n[2] > 0;
  const top = at(0, 0, 0);
  if (facing(top, [-b[0], -b[1], 0])) fill(g, c, [at(0, 0, -d), at(L, 0, -d), at(L, 0, d), at(0, 0, d)], lit(s, P.top));
  const under = at(0, TW.arm, 0);
  if (facing(under, b)) fill(g, c, [at(0, TW.arm, -d), at(L, TW.arm, -d), at(L, TW.arm, d), at(0, TW.arm, d)], lit(s, P.under));
  if (facing(at(L, 0, 0), a)) fill(g, c, [at(L, 0, -d), at(L, TW.arm, -d), at(L, TW.arm, d), at(L, 0, d)], lit(s, P.edge));
  const front = c.z < TOWER.z;
  const oz = front ? -d - 0.01 : d + 0.01;
  onPlane(g, c, at(0, 0, oz), a, b, () => {
    g.fillStyle = lit(s, P.face);
    g.fillRect(0, 0, L, 12 * TP);
    g.fillStyle = lit(s, P.edge);
    g.fillRect(0, 10 * TP, L, 4 * TP);
    g.fillStyle = lit(s, P.bolt);
    for (let u = 30 * TP; u < L - 10 * TP; u += 40 * TP) g.fillRect(u, 2 * TP, 3 * TP, 8 * TP);
    // The stamp at rest, its knob right under the arm (Ep 1's drawStamp, in its px).
    g.save();
    g.translate(L - TW.stamp, 0);
    g.scale(TP, TP);
    const red = lit(s, '#cf5f4b');
    const redLo = lit(s, '#a8483a');
    g.fillStyle = redLo;
    g.fillRect(-4.5, 24, 9, 9);
    g.fillStyle = red;
    g.beginPath();
    g.arc(0, 20, 7.5, 0, TAU);
    g.fill();
    g.beginPath();
    g.roundRect(-22, 31, 44, 9, 3);
    g.fill();
    g.fillStyle = redLo;
    g.fillRect(-22, 38, 44, 2);
    g.fillStyle = lit(s, '#2a2238');
    g.fillRect(-19, 40, 38, 4);
    g.restore();
  });
}

// --- The gantry, the plaque and the board --------------------------------------------------------------------------------

/** The plaque's state: `swing` (radians, in the wind), `drop` 0..1 (0 bolted up; above 0 unbolted and lowered on its
 *  rope, 1 down at the hands of a keeper standing under it) and `gone` (taken away: only the four empty bolt holes are
 *  left in the beam). `undone` 0..1 is the city side's bolt (the hook's, Scene.reach) turning out under the wrench: up
 *  to 1 the wrench swings round on it, the bolt turning with the jaw; at 1 it's out, carried off in the jaw as the hand
 *  draws back, its hole left dark in the bracket. `unhooked`, once it's down: the plaque is off its chains (a keeper has
 *  it, Scene.tucked), and the bracket and the empty chains hang on at the rope's end. */
export interface PlaqueLook {
  swing?: number;
  drop?: number;
  gone?: boolean;
  undone?: number;
  unhooked?: boolean;
}

/** The flip board's state: the `count` it shows; while `flip` runs 0..1 its flaps turn over from `from` to `count`
 *  (run it over about 0.12 s, so no frame holds half a digit for long). */
export interface BoardLook {
  count: number;
  from?: number;
  flip?: number;
}

/** How high the bracket's top is: on the beam when the plaque is bolted up, at a keeper's hands once lowered. */
export const bracketTop = (drop: number) => lerp(BRACKET.y1, 2.6, easeOut(clamp(drop)));

/** One of the gantry's legs. */
function drawLeg(g: G, s: Mile, c: Camera, x: number): void {
  const h = GANTRY.leg / 2;
  box(g, c, { x0: x - h, x1: x + h, y0: 0, y1: GANTRY.y1, z0: -h, z1: h }, (f) => (f === 'near' || f === 'far' ? lit(s, s.steel) : f === 'top' || f === 'bottom' ? null : lit(s, s.steelLo)));
  // Its footing.
  box(g, c, { x0: x - h - 0.25, x1: x + h + 0.25, y0: 0, y1: 0.45, z0: -h - 0.25, z1: h + 0.25 }, (f) => (f === 'bottom' ? null : lit(s, f === 'top' ? s.wallTop : s.wall)));
}

/** The beam across the road from x0 to x1 (its legs' outer faces), and the four bolt holes where the plaque's bracket
 *  was. */
function drawBeam(g: G, s: Mile, c: Camera, plaque: PlaqueLook, x0: number, x1: number): void {
  const { y0, y1, z0, z1 } = GANTRY;
  box(g, c, { x0, x1, y0, y1, z0, z1 }, (f) => (f === 'bottom' ? lit(s, s.steelLo) : f === 'top' ? lit(s, s.steel) : f === 'near' || f === 'far' ? lit(s, s.steel) : lit(s, s.steelLo)));
  // Its panels' seams and its lower lip, flat and dark.
  if (c.z < z0) {
    for (let x = x0 + 2.4; x < x1 - 1; x += 2.4) fill(g, c, [[x - 0.05, y0, z0 - 0.01], [x + 0.05, y0, z0 - 0.01], [x + 0.05, y1, z0 - 0.01], [x - 0.05, y1, z0 - 0.01]], withAlpha(s.shade, 0.25));
    fill(g, c, [[x0, y0, z0 - 0.01], [x1, y0, z0 - 0.01], [x1, y0 + 0.22, z0 - 0.01], [x0, y0 + 0.22, z0 - 0.01]], withAlpha(s.shade, 0.3));
  }
  // Once the plaque is unbolted: the four empty holes, dark, straight in the steel, on the pale patch the bracket
  // kept out of the weather all those years, its size and no plate left behind, the weather's grime dark round its
  // edge: where the plaque hung, plain on a phone (about 2.4:1 to the beam).
  if (c.z < z0 && ((plaque.drop ?? 0) > 0 || plaque.gone)) {
    onPlane(g, c, [0, BRACKET.boltY, z0 - 0.02], [1, 0, 0], [0, -1, 0], () => {
      const [px0, py0, pw, ph] = [-BRACKET.w / 2, BRACKET.boltY - BRACKET.y1, BRACKET.w, BRACKET.y1 - BRACKET.y0];
      g.fillStyle = lit(s, mix(s.steel, s.shade, 0.35));
      g.beginPath();
      g.roundRect(px0 - 0.06, py0 - 0.06, pw + 0.12, ph + 0.12, 0.08);
      g.fill();
      g.fillStyle = lit(s, mix(s.steel, '#c3cce2', 0.72));
      g.beginPath();
      g.roundRect(px0, py0, pw, ph, 0.04);
      g.fill();
      for (const bx of BRACKET.bolts) {
        g.fillStyle = '#070a1c';
        g.beginPath();
        g.arc(bx, 0, 0.085, 0, TAU);
        g.fill();
      }
    });
  }
}

/** The walkway's railing along the beam's near edge, x0 to x1: dark posts and rails (keepers up there stand behind
 *  it). */
function drawRailing(g: G, s: Mile, c: Camera, x0: number, x1: number): void {
  const { y1 } = GANTRY;
  const rail = lit(s, s.steelLo);
  const rz = GANTRY.z0 + 0.06;
  for (const ry of [y1 + 0.5, y1 + 1.0]) fill(g, c, [[x0, ry - 0.05, rz], [x1, ry - 0.05, rz], [x1, ry + 0.05, rz], [x0, ry + 0.05, rz]], rail);
  for (let x = x0 + 0.1; x <= x1; x += 1.6) fill(g, c, [[x - 0.05, y1, rz], [x + 0.05, y1, rz], [x + 0.05, y1 + 1.0, rz], [x - 0.05, y1 + 1.0, rz]], rail);
}

/** A hex bolt's head on its washer, at (x, y) in the drawing's units (metres). */
function boltHead(g: G, s: Mile, x: number, y: number): void {
  g.fillStyle = lit(s, '#566080');
  g.beginPath();
  g.arc(x, y, 0.09, 0, TAU);
  g.fill();
  const hex = (r: number, from: number, n: number) => {
    g.beginPath();
    g.moveTo(x, y);
    for (let i = from; i <= from + n; i++) g.lineTo(x + Math.cos((i / 6) * TAU + 0.26) * r, y + Math.sin((i / 6) * TAU + 0.26) * r);
    g.closePath();
    g.fill();
  };
  g.fillStyle = lit(s, '#7d88a8');
  hex(0.068, 0, 6);
  // Its upper facets catch the light.
  g.fillStyle = lit(s, '#98a2c0');
  hex(0.068, 3, 3);
}

/** The plaque on its bracket and chains, drawn in the bracket's plane (metres, y down from the bracket's top middle):
 *  the bracket with its bolts, or what hangs from it (the chains and the plaque, plaqueFace; `bare`, the chains alone
 *  once the plaque is off them); `front` is the face toward the near end, the one with the bolts. */
function plaqueArt(g: G, s: Mile, part: 'bracket' | 'hang', swing: number, bolted: boolean, front = true, undone = 0, bare = false): void {
  const { w, chain } = PLAQUE;
  const bw = BRACKET.w;
  const bh = BRACKET.y1 - BRACKET.y0;
  if (part === 'bracket') {
    g.fillStyle = lit(s, '#3a4360');
    g.beginPath();
    g.roundRect(-bw / 2, 0, bw, bh, 0.05);
    g.fill();
    g.fillStyle = withAlpha(s.shade, 0.35);
    g.fillRect(-bw / 2, bh - 0.05, bw, 0.05);
    if (bolted && front)
      BRACKET.bolts.forEach((bx, i) => {
        const y = BRACKET.y1 - BRACKET.boltY;
        // The city side's bolt as the wrench turns it out: its hex is in the jaw (drawWrenchHand), its washer left on
        // the bracket until it's out, then its hole.
        if (i !== BRACKET.bolts.length - 1 || undone <= 0) return boltHead(g, s, bx, y);
        g.fillStyle = undone < 1 ? lit(s, '#566080') : '#070a1c';
        g.beginPath();
        g.arc(bx, y, undone < 1 ? 0.09 : 0.06, 0, TAU);
        g.fill();
      });
    return;
  }
  // The chains (links, not dashes) and the plaque, swinging from the bracket's foot.
  const cx = w / 2 - (12 / 88) * w;
  g.save();
  g.translate(0, bh);
  g.rotate(swing);
  for (const sx of [-cx, cx]) {
    g.fillStyle = lit(s, '#6c6478');
    for (let k = 0; k < Math.round(chain / 0.075); k++) {
      const y = 0.01 + k * 0.075;
      g.beginPath();
      if (k % 2) g.roundRect(sx - 0.016, y, 0.032, 0.085, 0.016);
      else g.roundRect(sx - 0.04, y, 0.08, 0.085, 0.032);
      g.fill();
    }
  }
  if (!bare) plaqueFace(g, s, chain);
  g.restore();
}

/** The plaque itself, its top edge `top` down the drawing (metres, y down) and its middle at x 0: its frame, its face
 *  with six years of weather on it, and its word. */
function plaqueFace(g: G, s: Mile, top: number): void {
  const { w, h } = PLAQUE;
  const cx = w / 2 - (12 / 88) * w;
  const u = w / 88;
  g.fillStyle = lit(s, '#5b4a54');
  g.beginPath();
  g.roundRect(-w / 2 - 2 * u, top - 2 * u, w + 4 * u, h + 4 * u, 7 * u);
  g.fill();
  const weather = 1 - clamp(s.young);
  g.fillStyle = lit(s, mix('#f7eedc', '#efe0c8', weather));
  g.beginPath();
  g.roundRect(-w / 2, top, w, h, 6 * u);
  g.fill();
  // Six years of weather (none on it when it was new): stains in the corners, a rust run under each chain's eye, a
  // chipped corner.
  g.save();
  g.globalAlpha *= weather;
  g.beginPath();
  g.roundRect(-w / 2, top, w, h, 6 * u);
  g.clip();
  g.fillStyle = withAlpha(lit(s, '#a8885e'), 0.4);
  g.beginPath();
  g.ellipse(-w / 2, top + h, 0.4, 0.22, 0, 0, TAU);
  g.ellipse(w / 2, top + h * 0.15, 0.25, 0.19, 0, 0, TAU);
  g.fill();
  g.fillStyle = withAlpha(lit(s, '#9a6a44'), 0.42);
  for (const sx of [-cx, cx]) {
    g.beginPath();
    g.moveTo(sx - 0.045, top);
    g.quadraticCurveTo(sx - 0.02, top + 0.27, sx + 0.01, top + 0.42);
    g.quadraticCurveTo(sx + 0.045, top + 0.22, sx + 0.055, top);
    g.closePath();
    g.fill();
  }
  g.restore();
  if (weather > 0.5) {
    g.fillStyle = lit(s, '#5b4a54');
    g.beginPath();
    g.moveTo(w / 2 - 0.19, top + h);
    g.lineTo(w / 2, top + h - 0.13);
    g.lineTo(w / 2, top + h);
    g.closePath();
    g.fill();
  }
  planeText(g, 'BETA', 0, top + h / 2 + 8 * u, 24 * u, lit(s, '#3a2230'), 800);
}

/** The plaque, bolted up or lowered on its rope: the bracket and what hangs from it each mapped about its own middle,
 *  so the camera looking down on them (the hook) sees each true. */
function drawPlaque(g: G, s: Mile, c: Camera, plaque: PlaqueLook): void {
  if (plaque.gone) return;
  const drop = clamp(plaque.drop ?? 0);
  const front = c.z < PLAQUE.z;
  const top = bracketTop(drop);
  const swing = (front ? 1 : -1) * (plaque.swing ?? 0);
  const bh = BRACKET.y1 - BRACKET.y0;
  const u: V3 = [front ? 1 : -1, 0, 0];
  for (const [part, down] of [['bracket', bh / 2], ['hang', bh + PLAQUE.chain + PLAQUE.h / 2]] as const) {
    onPlane(g, c, [0, top - down, PLAQUE.z], u, [0, -1, 0], () => {
      g.translate(0, -down);
      plaqueArt(g, s, part, swing, drop === 0, front, plaque.undone ?? 0, plaque.unhooked);
    });
  }
}

/** One flap's digit, in the tile's units: lit gold, a little dimmer once dawn comes up, so the keepers' hat lamps stay
 *  the hottest gold in the close. */
function flapDigit(g: G, s: Mile, ch: string, w: number, h: number, size: number): void {
  if (ch === ' ') return;
  const dim = 0.5 * clamp(s.dawn);
  planeText(g, ch, w / 2, h / 2 + size * 0.37, size, mix('#ffc145', '#d98a14', dim), 800, false, `rgba(255, 170, 40, ${0.9 * (1 - 1.2 * dim)})`);
}

/** One split flap w x h at the drawing's origin, turning `p` 0..1 from `from` to `to`. The split shows on the dark tile
 *  only, under the digit, so a digit at rest reads whole; mid-turn the static halves show the new top and the old
 *  bottom, and the half that turns over carries its own piece of tile and half of a digit. */
function drawFlap(g: G, s: Mile, from: string, to: string, p: number, w: number, h: number, size: number): void {
  const tile = lit(s, '#11162b');
  const turning = from !== to && p > 0 && p < 1;
  const top = p >= 1 || turning ? to : from;
  const bottom = p >= 1 ? to : from;
  const half = (upper: boolean, draw: () => void) => {
    g.save();
    g.beginPath();
    g.rect(0, upper ? 0 : h / 2, w, h / 2);
    g.clip();
    draw();
    g.restore();
  };
  const face = () => {
    g.fillStyle = tile;
    g.beginPath();
    g.roundRect(0, 0, w, h, 0.08);
    g.fill();
  };
  face();
  g.fillStyle = '#04060f';
  g.fillRect(0, h / 2 - 0.02, w, 0.04);
  if (top === bottom) flapDigit(g, s, top, w, h, size);
  else {
    half(true, () => flapDigit(g, s, top, w, h, size));
    half(false, () => flapDigit(g, s, bottom, w, h, size));
  }
  if (!turning) return;
  const upper = p < 0.5;
  const k = Math.abs(Math.cos(p * Math.PI));
  g.save();
  g.translate(0, h / 2);
  g.scale(1, k);
  g.translate(0, -h / 2);
  half(upper, () => {
    face();
    if (k > 0.25) flapDigit(g, s, upper ? from : to, w, h, size);
  });
  g.restore();
}

/** The count as the board's four flaps show it, leading blanks and all. */
const flaps = (n: number) => String(Math.max(0, Math.round(n))).padStart(4, ' ').slice(-4);

/** The board's face, drawn in its plane (metres, y down from its top-left corner). */
function boardFace(g: G, s: Mile, board: BoardLook): void {
  const bw = BOARD.x1 - BOARD.x0;
  const bh = BOARD.y1 - BOARD.y0;
  g.fillStyle = lit(s, '#2c3552');
  g.beginPath();
  g.roundRect(0, 0, bw, bh, 0.12);
  g.fill();
  g.fillStyle = lit(s, '#151a30');
  g.beginPath();
  g.roundRect(0.08, 0.08, bw - 0.16, bh - 0.16, 0.09);
  g.fill();
  const cream = lit(s, '#fff3df');
  // The header just over 22 px in the close (VIEW.close), set a hair tight so DAYS WITHOUT keeps clear of the frame.
  planeText(g, 'DAYS WITHOUT', bw / 2, 0.55, 0.48, cream, 800, false, undefined, -0.005);
  planeText(g, 'A STOP', bw / 2, 1.07, 0.48, cream, 800, false, undefined, -0.005);
  const now = flaps(board.count);
  const was = flaps(board.from ?? board.count);
  const fw = 0.76;
  const fh = 1.04;
  const gap = 0.1;
  const left = (bw - (4 * fw + 3 * gap)) / 2;
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(left + i * (fw + gap), 1.27);
    drawFlap(g, s, was[i], now[i], board.flip ?? 1, fw, fh, 0.8);
    g.restore();
  }
}

/** The keepers' board, DAYS WITHOUT A STOP, on its hangers: a face toward each end of the road. */
function drawBoard(g: G, s: Mile, c: Camera, board: BoardLook): void {
  const { x0, x1, y0, y1, z, deep } = BOARD;
  const hang = lit(s, s.steelLo);
  for (const hx of [x0 + 0.5, x1 - 0.5]) box(g, c, { x0: hx - 0.05, x1: hx + 0.05, y0: y1, y1: GANTRY.y0, z0: z + 0.06, z1: z + 0.16 }, (f) => (f === 'top' || f === 'bottom' ? null : hang));
  box(g, c, { x0, x1, y0, y1, z0: z, z1: z + deep }, (f) => (f === 'near' || f === 'far' ? null : lit(s, s.steelLo)));
  if (c.z < z) onPlane(g, c, [x0, y1, z], [1, 0, 0], [0, -1, 0], () => boardFace(g, s, board));
  else if (c.z > z + deep) onPlane(g, c, [x1, y1, z + deep], [-1, 0, 0], [0, -1, 0], () => boardFace(g, s, board));
}

// --- The keepers' hut ----------------------------------------------------------------------------------------------------

/** A box on the stage or in a drawing's units. */
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** Rime on a pane, in its corners only, as the coast's is: in each corner a flat patch of the coat (RIME.coat) along
 *  the frame's two edges, thickest in the corner and thinning to nothing along each, its edge cut in straight facets as
 *  crystals grow, with straight needles in the same tone standing in off it onto the glass, longest where it is
 *  thickest; no line, no puffs, no fans, nothing white. A longer reach in the lower corners, a shorter in the upper,
 *  each corner's about `size`, `a` 0..1 how far grown; the pane x0..x1 by y0..y1 in the drawing's units, `size` 120
 *  drawing the needles at RIME's px. A corner whose rime would reach into any of `clear` grows only as far as keeps it
 *  out (down to under half its size), or is left bare. */
function rimeCorners(g: G, x0: number, y0: number, x1: number, y1: number, size: number, a: number, seed = 1, clear: readonly Box[] = []): void {
  if (a <= 0.01) return;
  g.save();
  g.beginPath();
  g.rect(x0, y0, x1 - x0, y1 - y0);
  g.clip();
  const px = size / 120;
  const grow = lerp(0.4, 1, a);
  const corners = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const;
  const hits = (ax0: number, ay0: number, ax1: number, ay1: number) =>
    clear.some((b) => Math.min(ax0, ax1) < b.x1 && Math.max(ax0, ax1) > b.x0 && Math.min(ay0, ay1) < b.y1 && Math.max(ay0, ay1) > b.y0);
  g.fillStyle = RIME.coat;
  corners.forEach(([cx, cy, sx, sy], i) => {
    const h = (q: number) => hash(seed * 17 + i * 5.3 + q * 0.61);
    // The lower corners gather more of it.
    const reach = 1.1 * size * lerp(0.8, 1.1, h(0)) * (sy < 0 ? 1.15 : 0.6) * lerp(0.5, 1, a);
    const [ru, rv] = [reach * lerp(0.85, 1.15, h(1)), reach * lerp(0.85, 1.15, h(2))];
    // Its edge, corner-local (u along the frame's top or foot, v along its side): from ru along the one edge round to
    // rv along the other, hugging both, about a fifth of the reach in on the diagonal, in facets between points each
    // pushed in or out by up to half its depth.
    const n = Math.round(clamp((ru + rv) / (30 * px), 5, 12));
    const edge = Array.from({ length: n + 1 }, (_, k) => {
      const q = (m: number) => hash(seed * 29 + i * 11 + k * 1.73 + m * 0.37);
      const t = k === 0 || k === n ? k / n : (k + (q(0) - 0.5) * 0.6) / n;
      const [u, v] = [ru * (1 - t) ** 2.2, rv * t ** 2.2];
      const [du, dv] = [-ru * (1 - t) ** 1.2, rv * t ** 1.2];
      const l = Math.hypot(du, dv) || 1;
      const [nu, nv] = [dv / l, -du / l];
      const off = (q(1) - 0.5) * Math.min(u, v);
      return { u: u + nu * off, v: v + nv * off, nu, nv, tu: du / l, tv: dv / l, thick: clamp(4.6 * Math.min(u / ru, v / rv)), q };
    });
    const longest = RIME.needle[1] * px * 2.4 * grow;
    const fit = [1, 0.8, 0.62, 0.46].find((f) => !edge.some((p) => hits(cx, cy, cx + sx * f * (p.u + longest), cy + sy * f * (p.v + longest))));
    if (fit === undefined) return;
    const to = (u: number, v: number): [number, number] => [cx + sx * fit * u, cy + sy * fit * v];
    g.beginPath();
    g.moveTo(cx, cy);
    for (const p of edge) g.lineTo(...to(p.u, p.v));
    g.closePath();
    g.fill();
    // The needles: off each facet's point onto the glass, and one between each pair, each leaning a little either way.
    g.beginPath();
    const needle = (u: number, v: number, nu: number, nv: number, tu: number, tv: number, thick: number, q: (m: number) => number, m: number) => {
      if (thick < 0.12) return;
      const L = lerp(RIME.needle[0], RIME.needle[1], q(m)) * px * lerp(0.6, 2.4, thick) * grow;
      const lean = (q(m + 1) - 0.5) * 0.7;
      const [du, dv] = [nu * Math.cos(lean) + tu * Math.sin(lean), nv * Math.cos(lean) + tv * Math.sin(lean)];
      const w = 1.1 * px;
      g.moveTo(...to(u - tu * w, v - tv * w));
      g.lineTo(...to(u + tu * w, v + tv * w));
      g.lineTo(...to(u + du * L, v + dv * L));
      g.closePath();
    };
    edge.forEach((p, k) => {
      needle(p.u, p.v, p.nu, p.nv, p.tu, p.tv, p.thick, p.q, 2);
      const r = edge[k + 1];
      if (!r) return;
      const [fu, fv] = [r.u - p.u, r.v - p.v];
      const fl = Math.hypot(fu, fv) || 1;
      needle((p.u + r.u) / 2, (p.v + r.v) / 2, fv / fl, -fu / fl, fu / fl, fv / fl, Math.min(p.thick, r.thick) * 0.7, p.q, 4);
    });
    g.fill();
  });
  g.restore();
}

/** The hut's window toward the gantry, in its plane (metres, y down from its top-left as seen from the road): the warm
 *  room, the keepers at home in it as dark shapes, and in a frost the rime in its corners. */
function hutWindow(g: G, s: Mile, w: number, h: number, inside: number, home: number): void {
  g.fillStyle = lit(s, '#2a2f45');
  g.fillRect(-0.08, -0.08, w + 0.16, h + 0.16);
  const warm = g.createLinearGradient(0, 0, 0, h);
  warm.addColorStop(0, mix('#3a2c3a', '#ffcf86', inside));
  warm.addColorStop(1, mix('#2a2236', '#e3924a', inside));
  g.fillStyle = warm;
  g.fillRect(0, 0, w, h);
  if (inside > 0.05) {
    g.fillStyle = withAlpha('#3a2622', 0.85 * inside);
    for (const [kx, top] of ([[0.62, 0.55], [1.75, 0.62]] as const).slice(0, home)) {
      g.beginPath();
      g.arc(kx, top + 0.16, 0.15, 0, TAU);
      g.fill();
      g.beginPath();
      g.arc(kx, top + 0.06, 0.17, Math.PI, 0);
      g.fill();
      g.beginPath();
      g.roundRect(kx - 0.24, top + 0.3, 0.48, h - top - 0.3, [0.12, 0.12, 0, 0]);
      g.fill();
    }
  }
  rimeCorners(g, 0, 0, w, h, 0.42, s.rime, 3);
}

/** The keepers' hut: a lookout's cabin up on a concrete base, so its window sees the board level across the lanes; its
 *  boards, its flat roof (rimed in a frost), its lit window toward the gantry and the base's door toward the road.
 *  `inside`, 0..1, is how far its lamp is on; `home`, how many keepers show in its window (0..2). */
function drawHut(g: G, s: Mile, c: Camera, inside: number, home: number): void {
  const { x0, x1, z0, z1, floor, h } = HUT;
  const o = 0.15;
  box(g, c, { x0, x1, y0: 0, y1: floor, z0, z1 }, (f) => (f === 'bottom' || f === 'top' ? null : lit(s, f === 'near' ? s.wall : s.wallLo)));
  if (c.x < x0) fill(g, c, [[x0 - 0.01, 0, z0 + 1.0], [x0 - 0.01, 0, z0 + 1.9], [x0 - 0.01, 2.05, z0 + 1.9], [x0 - 0.01, 2.05, z0 + 1.0]], lit(s, mix(s.wallLo, s.shade, 0.45)));
  const cab = { x0: x0 - o, x1: x1 + o, y0: floor, y1: h, z0: z0 - o, z1: z1 + o };
  box(g, c, cab, (f) => (f === 'top' ? null : f === 'bottom' ? lit(s, mix(s.hutLo, s.shade, 0.4)) : lit(s, f === 'near' ? s.hut : s.hutLo)));
  // Its boards' seams, flat and dark.
  if (c.z < cab.z0) for (let y = floor + 0.45; y < h; y += 0.45) fill(g, c, [[cab.x0, y - 0.025, cab.z0 - 0.005], [cab.x1, y - 0.025, cab.z0 - 0.005], [cab.x1, y + 0.025, cab.z0 - 0.005], [cab.x0, y + 0.025, cab.z0 - 0.005]], withAlpha(s.shade, 0.18));
  if (c.z < cab.z0) onPlane(g, c, [HUT_PANE.x0, HUT_PANE.y1, cab.z0 - 0.01], [1, 0, 0], [0, -1, 0], () => hutWindow(g, s, HUT_PANE.x1 - HUT_PANE.x0, HUT_PANE.y1 - HUT_PANE.y0, inside, home));
  const rf = { x0: cab.x0 - 0.3, x1: cab.x1 + 0.3, y0: h, y1: h + 0.22, z0: cab.z0 - 0.3, z1: cab.z1 + 0.3 };
  box(g, c, rf, (f) => (f === 'bottom' ? lit(s, mix(s.roof, s.shade, 0.4)) : lit(s, s.roof)));
  // In a frost, the rime on its roof.
  if (s.rime > 0.01) rimeRoof(g, s, c, rf, rf.y1, 5);
}

// --- The traffic ---------------------------------------------------------------------------------------------------------

/** What drives on the road: anyone's car, or one of the run's own vehicles (Ep 3's grey bot box, Ep 4's pink trader's
 *  car, Ep 5's armoured van, Ep 6's van of digital dollars). */
export type Kind = 'car' | 'trader' | 'bot' | 'armored' | 'union';

/** One vehicle: its kind, its lane (0..4, LANES; it runs LANE_DIR's way), where its middle is along the road, its paint
 *  and driver (cars) and its brake lights, 0..1. It's drawn end-on only, as the series' traffic is: its front or its
 *  rear, never its side, and from above (the hook) its roof. */
export interface Vehicle {
  kind?: Kind;
  lane: number;
  z: number;
  color?: string;
  driver?: string;
  brake?: number;
}

/** Each kind's length (its own drawing's units: rear and front ends), width and height (metres). */
const SPEC: Record<Kind, { rear: number; front: number; wide: number; tall: number }> = {
  car: { rear: -36, front: 36, wide: 2.0, tall: 2.45 },
  trader: { rear: -36, front: 36, wide: 2.0, tall: 2.45 },
  bot: { rear: -37, front: 37, wide: 1.9, tall: 2.15 },
  armored: { rear: -54, front: 54, wide: 2.3, tall: 2.9 },
  union: { rear: -88, front: 48, wide: 2.2, tall: 3.1 },
};
/** The trader's car, as Ep 4 painted it. */
const TRADER = { color: '#ff9fb2', driver: '#b59cff' } as const;
/** Ep 6's van of digital dollars: its green (Ep 6's), and the cream $ on each end, its middle's height and its height
 *  (metres): on the front, on the box's face above the cab's roof; on the rear, on its doors. */
const DOLLAR_VAN = { paint: '#3fb860', mark: '#fff3df', front: { y: 2.71, h: 0.56 }, rear: { y: 1.95, h: 1.1 } } as const;
/** The traffic's paint: the series' cars, never gold (gold is only light here). */
export const CAR_COLORS = ['#d9645a', '#4fa69a', '#5b7fd6', '#8a6fd1', '#d8d2c4', '#6c7896', '#e07a9a', '#47a3c9'] as const;
const SKINS = ['#f1c9a5', '#e0a878', '#8d5a3b', '#c68e62', '#5e3a28'] as const;

/** A moment's traffic laid out by count, for the film to size from its data (a halt's cars are as many as its day's
 *  trading): `count` of anyone's cars along the stretch z0..z1 (metres: a framing's road, from its `near` out), one
 *  to each even share of it, nearest first, round `lanes` in turn (so no two line up across the road; lead with a
 *  lane running away from the camera and the nearest shows its brake lights), each wandering in its share by `seed`,
 *  never nearer the next in its lane than `gap` metres end to end (a stretch too short for `count` so spaced holds as
 *  many as fit): spaced out, never bumper to bumper. Their paint and drivers by `seed`, braked `brake` 0..1 (a halt
 *  stops them where they are: 1). */
export function spacedTraffic(o: { count: number; lanes: readonly number[]; z0: number; z1: number; seed?: number; brake?: number; gap?: number }): Vehicle[] {
  const seed = o.seed ?? 1;
  const nl = o.lanes.length;
  const room = Math.max(0, o.z1 - o.z0);
  const wander = 0.35;
  const len = (SPEC.car.front - SPEC.car.rear) * UNIT;
  const n = nl ? Math.min(Math.max(0, Math.round(o.count)), Math.floor((room * (nl - wander)) / (len + (o.gap ?? 8)))) : 0;
  return Array.from({ length: n }, (_, i) => {
    const h = hash(seed * 7.31 + i * 3.37 + 0.5);
    const z = o.z0 + (i + 0.5 + wander * (hash(seed * 3.1 + i * 29) - 0.5)) * (room / n);
    return { lane: o.lanes[i % nl], z, color: CAR_COLORS[Math.floor(h * CAR_COLORS.length)], driver: SKINS[Math.floor(hash(h * 991) * SKINS.length)], brake: o.brake ?? 0 };
  });
}

/** The end of a vehicle facing the camera (its front or its rear), in its plane: metres across from its middle, y down
 *  from the road. `low`, from above (the hook), leaves a car's cabin to its roof (drawRoof); `mark`, 0..1, how far the
 *  van of digital dollars' $ shows (dollarShows). */
function vehicleEnd(g: G, s: Mile, v: Vehicle, front: boolean, low = false, mark = 0): void {
  const kind = v.kind ?? 'car';
  const sp = SPEC[kind];
  const hw = sp.wide / 2;
  const paint = paintOf(v);
  const body = lit(s, paint);
  const lo = lit(s, mix(paint, '#1a1030', 0.3));
  const brake = v.brake ?? 0;
  // The wheels under it.
  g.fillStyle = '#121420';
  for (const sx of [-1, 1]) {
    g.beginPath();
    g.roundRect(sx * (hw - 0.18) - 0.17, -0.62, 0.34, 0.62, 0.1);
    g.fill();
  }
  const lights = (y: number, inset: number) => {
    for (const sx of [-1, 1]) {
      const x = sx * (hw - inset);
      if (front) {
        // Unlit by day, a pale glass; after dark, a small warm light: its amber lens and a hot core, with no halo.
        g.fillStyle = mix(lit(s, '#c9d1dc'), AMBER.lens, s.lit);
        g.beginPath();
        g.arc(x, y, 0.15, 0, TAU);
        g.fill();
        if (s.lit > 0.01) {
          g.fillStyle = withAlpha(AMBER.core, s.lit);
          g.beginPath();
          g.arc(x, y, 0.075, 0, TAU);
          g.fill();
        }
      } else {
        g.fillStyle = mix(lit(s, RED.lens), RED.brake, clamp(brake));
        g.beginPath();
        g.roundRect(x - 0.12, y - 0.16, 0.24, 0.32, 0.06);
        g.fill();
      }
    }
  };
  if ((kind === 'car' || kind === 'trader') && low) {
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(-hw, -1.4, sp.wide, 1.1, [0.42, 0.42, 0.3, 0.3]);
    g.fill();
    g.fillStyle = lo;
    g.fillRect(-hw, -0.72, sp.wide, 0.38);
    lights(-1.0, 0.3);
  } else if (kind === 'car' || kind === 'trader') {
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(-hw, -1.4, sp.wide, 1.1, [0.42, 0.42, 0.3, 0.3]);
    g.moveTo(-0.78, -1.32);
    g.bezierCurveTo(-0.76, -2.42, 0.76, -2.42, 0.78, -1.32);
    g.closePath();
    g.fill();
    g.fillStyle = lo;
    g.fillRect(-hw, -0.72, sp.wide, 0.38);
    g.fillStyle = lit(s, mix(s.glass, '#ffffff', 0.55));
    g.beginPath();
    g.moveTo(-0.6, -1.38);
    g.bezierCurveTo(-0.58, -2.22, 0.58, -2.22, 0.6, -1.38);
    g.closePath();
    g.fill();
    const driver = kind === 'trader' ? TRADER.driver : v.driver;
    if (driver) {
      g.fillStyle = front ? driver : mix(driver, '#1a1030', 0.55);
      g.beginPath();
      g.arc(0.12, -1.72, 0.27, 0, TAU);
      g.fill();
      if (front) {
        for (const ex of [0.02, 0.24]) {
          g.fillStyle = '#fffaf2';
          g.beginPath();
          g.arc(ex, -1.76, 0.075, 0, TAU);
          g.fill();
          g.fillStyle = '#0b0d24';
          g.beginPath();
          g.arc(ex, -1.75, 0.04, 0, TAU);
          g.fill();
        }
      }
    }
    lights(-1.0, 0.3);
  } else if (kind === 'bot') {
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(-hw, -2.15, sp.wide, 1.85, 0.25);
    g.fill();
    g.fillStyle = lo;
    g.fillRect(-hw, -0.75, sp.wide, 0.38);
    if (front) {
      g.fillStyle = lit(s, mix(s.glass, '#ffffff', 0.4));
      g.beginPath();
      g.roundRect(-0.6, -1.9, 1.2, 0.75, 0.15);
      g.fill();
    }
    lights(-1.0, 0.28);
  } else if (kind === 'union') {
    // Ep 6's van of digital dollars: its green box and, from the front, the cab under the box's face, the driver
    // behind the windscreen; a cream $ on each end once it is big enough to read (`mark`).
    const top = -sp.tall;
    const cab = -2.32;
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(-hw, top, sp.wide, -top - 0.3, [0.2, 0.2, 0.15, 0.15]);
    g.fill();
    g.fillStyle = lo;
    g.fillRect(-hw, -0.8, sp.wide, 0.45);
    if (front) {
      // The box's face above the cab's roof stands back from the cab: a shade darker.
      g.save();
      g.beginPath();
      g.roundRect(-hw, top, sp.wide, cab - top, [0.2, 0.2, 0, 0]);
      g.clip();
      g.fillStyle = lit(s, mix(paint, '#10301c', 0.2));
      g.fillRect(-hw, top, sp.wide, cab - top);
      g.restore();
      const screen = () => {
        g.beginPath();
        g.roundRect(-hw + 0.22, cab + 0.16, sp.wide - 0.44, 0.66, 0.12);
      };
      g.fillStyle = lit(s, mix(s.glass, '#ffffff', 0.45));
      screen();
      g.fill();
      if (v.driver) {
        // The driver, as the cars' are, seen down to the windscreen's sill.
        g.save();
        screen();
        g.clip();
        g.fillStyle = v.driver;
        g.beginPath();
        g.arc(0.32, cab + 0.74, 0.27, 0, TAU);
        g.fill();
        for (const ex of [0.22, 0.44]) {
          g.fillStyle = '#fffaf2';
          g.beginPath();
          g.arc(ex, cab + 0.68, 0.075, 0, TAU);
          g.fill();
          g.fillStyle = '#0b0d24';
          g.beginPath();
          g.arc(ex, cab + 0.69, 0.04, 0, TAU);
          g.fill();
        }
        g.restore();
      }
    }
    if (mark > 0.01) {
      const m = front ? DOLLAR_VAN.front : DOLLAR_VAN.rear;
      const size = m.h / 0.916;
      g.save();
      g.globalAlpha *= mark;
      setFont(g, size, 900, 0);
      g.fillStyle = lit(s, DOLLAR_VAN.mark);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('$', 0, -m.y + 0.062 * size);
      g.restore();
    }
    lights(-1.1, 0.26);
  } else {
    const top = -2.9;
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(-hw, top, sp.wide, -top - 0.3, [0.2, 0.2, 0.15, 0.15]);
    g.fill();
    g.fillStyle = lo;
    g.fillRect(-hw, -0.8, sp.wide, 0.45);
    if (front) {
      g.fillStyle = lit(s, mix(s.glass, '#ffffff', 0.45));
      g.beginPath();
      g.roundRect(-hw + 0.25, top + 0.55, sp.wide - 0.5, 0.7, 0.12);
      g.fill();
    } else {
      // The rear doors' seam and, high up, the armoured van's slit windows.
      g.fillStyle = withAlpha(s.shade, 0.35);
      g.fillRect(-0.025, top + 0.2, 0.05, -top - 1.15);
      g.fillStyle = lit(s, mix(s.glass, '#0b0d24', 0.3));
      g.fillRect(-0.75, top + 0.45, 0.5, 0.22);
      g.fillRect(0.25, top + 0.45, 0.5, 0.22);
    }
    lights(-1.1, 0.26);
  }
}

/** How far the van of digital dollars' $ shows on the end at z (0..1): only once it renders about 12 px tall (a smaller
 *  van carries it by its green alone), and whole on the stage, fading out over its last 10 px before an edge. */
function dollarShows(c: Camera, x: number, z: number, front: boolean): number {
  const m = front ? DOLLAR_VAN.front : DOLLAR_VAN.rear;
  const p = project(c, x, m.y, z);
  if (p.d < NEAR + 0.5) return 0;
  const px = (c.f / p.d) * m.h;
  const margin = Math.min(p.x - 0.34 * px, W - p.x - 0.34 * px, p.y - px / 2, H - p.y - px / 2);
  return clamp(px - 11) * clamp(margin / 10);
}

/** A vehicle's brake lights' glow: red only as it brakes, brighter and wider the harder. Driving, its tail lamps stay
 *  dark, and its headlamps never glow: each is a small warm dot (vehicleEnd), so no halo stacks up down a lane. */
function vehicleGlow(g: G, c: Camera, v: Vehicle, endZ: number, front: boolean): void {
  const brake = clamp(v.brake ?? 0);
  if (front || brake <= 0.01) return;
  const sp = SPEC[v.kind ?? 'car'];
  const x = laneX(v.lane);
  const y = v.kind === 'union' || v.kind === 'armored' ? 1.1 : 1.0;
  for (const sx of [-1, 1]) {
    const p = project(c, x + sx * (sp.wide / 2 - 0.3), y, endZ);
    if (p.d < NEAR + 0.5) continue;
    warmGlow(g, p.x, p.y, (c.f / p.d) * lerp(0.55, 1.1, brake), 0.7 * brake, RED.tint, RED.base);
  }
}

/** A vehicle's paint. */
const paintOf = (v: Vehicle) => {
  const kind = v.kind ?? 'car';
  return kind === 'trader' ? TRADER.color : kind === 'bot' ? '#8a92a5' : kind === 'armored' ? '#4b5a56' : kind === 'union' ? DOLLAR_VAN.paint : (v.color ?? CAR_COLORS[0]);
};

/** One vehicle, end-on, as the series draws its traffic: its shadow, its roof when the camera looks down on it, and
 *  the end toward the camera (its front or its rear, never its side) with its lights' glow. */
function drawVehicle(g: G, s: Mile, c: Camera, v: Vehicle): void {
  const kind = v.kind ?? 'car';
  const sp = SPEC[kind];
  const dir = LANE_DIR[clamp(Math.round(v.lane), 0, 4)];
  const x = laneX(v.lane);
  const len = (sp.front - sp.rear) * UNIT;
  const zs = v.z - len / 2;
  const zn = v.z + len / 2;
  const hw = sp.wide / 2;
  const car = kind === 'car' || kind === 'trader';
  const tall = car ? 1.4 : sp.tall - 0.3;
  fill(g, c, [[x - hw - 0.2, 0.01, zs - 0.25], [x + hw + 0.2, 0.01, zs - 0.25], [x + hw + 0.2, 0.01, zn + 0.25], [x - hw - 0.2, 0.01, zn + 0.25]], 'rgba(6, 4, 24, 0.38)');
  // From above (the hook) its roof too, unless it's so far off the stage that its flat maps would run wild.
  const above = (c.pitch ?? 0) > 0.3;
  if (above) {
    const m = project(c, x, tall, v.z);
    if (m.x < -W / 2 || m.x > 1.5 * W || m.y < -H / 2 || m.y > 1.5 * H) return;
    drawRoof(g, s, c, v, x, zs, zn, tall);
  }
  const nearFront = dir < 0;
  const endArt = (ez: number, ux: number, front: boolean) => {
    const mark = kind === 'union' ? dollarShows(c, x, ez, front) : 0;
    const draw = (og: G) => vehicleEnd(og, s, v, front, above, mark);
    if (c.pitch) onPlane(g, c, [x, 0, ez], [ux, 0, 0], [0, -1, 0], () => draw(g));
    else onWall(g, c, [x, 0, ez], [ux, 0, 0], -hw - 0.4, hw + 0.4, -4.5, 0.2, draw);
  };
  if (c.z < zs) {
    endArt(zs - 0.01, 1, nearFront);
    vehicleGlow(g, c, v, zs - 0.05, nearFront);
  } else if (c.z > zn) {
    endArt(zn + 0.01, -1, !nearFront);
    vehicleGlow(g, c, v, zn + 0.05, !nearFront);
  }
}

/** A vehicle's top as the camera looks down on it (the hook, from the gantry): the body's in its paint, a car's cabin
 *  roof between its front and rear glass. */
function drawRoof(g: G, s: Mile, c: Camera, v: Vehicle, x: number, zs: number, zn: number, tall: number): void {
  const sp = SPEC[v.kind ?? 'car'];
  const hw = sp.wide / 2;
  const len = zn - zs;
  const paint = paintOf(v);
  const front = LANE_DIR[clamp(Math.round(v.lane), 0, 4)] > 0 ? 1 : -1;
  onPlane(g, c, [x, tall, v.z], [1, 0, 0], [0, 0, 1], () => {
    g.fillStyle = lit(s, mix(paint, '#ffffff', 0.08));
    g.beginPath();
    g.roundRect(-hw, -len / 2, 2 * hw, len, 0.45);
    g.fill();
    if (v.kind && v.kind !== 'car' && v.kind !== 'trader') return;
    // The cabin: its glass toward each end and its roof between, set toward the rear.
    const mid = -front * 0.25;
    g.fillStyle = lit(s, mix(s.glass, '#ffffff', 0.35));
    g.beginPath();
    g.roundRect(-0.72, mid - 0.95, 1.44, 1.9, 0.4);
    g.fill();
    g.fillStyle = lit(s, mix(paint, '#1a1030', 0.12));
    g.beginPath();
    g.roundRect(-0.64, mid - 0.55, 1.28, 1.1, 0.3);
    g.fill();
  });
}

// --- The keepers ---------------------------------------------------------------------------------------------------------

/** Ep 1's four keepers, as Ep 1 drew them, and how tall each stands (metres). */
export const KEEPERS: readonly { look: F1.KeeperLook; h: number }[] = [
  { look: { skin: '#8d5a3b', wide: 1.18, hair: 'beard', hairColor: '#1c1416' }, h: 1.79 },
  { look: { skin: '#f1c9a5', wide: 0.9, hair: 'bun', hairColor: '#b0562e', glasses: true }, h: 1.58 },
  { look: { skin: '#e0a878', wide: 1.05, hair: 'none', hairColor: '#2a1c18' }, h: 1.88 },
  { look: { skin: '#5e3a28', wide: 0.95, hair: 'curls', hairColor: '#120c0e' }, h: 1.63 },
];

/** Where a keeper stands (metres; on the road, the median or, with `y`, up on the gantry), which of the four (KEEPERS),
 *  which way they face, their wrench's lift (Ep 1's) and their hard hat's lamp, 0..1. */
export interface KeeperSpot {
  who: number;
  x: number;
  z: number;
  y?: number;
  face?: 1 | -1;
  lift?: number;
  on?: number;
  /** To see them from any side: the way they face along the ground (radians: 0 toward the road's far end, π/2 toward
   *  the city), their wrench hanging at their side, their lamp a small light on the hat's crown (no beam). Unset, they
   *  face the camera as Ep 1 drew them (`face`, `lift`). */
  heading?: number;
  /** A turned keeper's wrench put away on their belt, out of sight, so their hands are free. */
  stowed?: boolean;
  /** A turned keeper's hands at work (metres), each in a work glove on a sleeve from the shoulder on its side: the
   *  first from the one on the stage's left, the second from the one on its right (null leaves that hand unseen, as
   *  Ep 1's figures are drawn). Drawn over them and anything they hold (Scene.tucked). */
  hands?: readonly (V3 | null)[];
  /** A rope through their hands, from where they hold it on down (the bracket's top corner): over them, under their
   *  gloves. */
  rope?: readonly V3[];
  /** Kneeling at the walkway's edge to work a rope over it (`y` the walkway's): drawn KNEEL lower than standing, in
   *  front of the railing, and cut off at the beam's near top edge, which hides their legs. */
  edge?: boolean;
}

/** How much lower a keeper kneeling at the walkway's edge (KeeperSpot.edge) is drawn than standing (metres). */
const KNEEL = 0.45;

/** The ground's height across the road: the median's top, or the road. */
const groundAt = (x: number) => (x > ROAD.medianSea && x < ROAD.medianCity ? ROAD.kerb : 0);

/** How a keeper is turned when drawn from any side (Ep 1 drew them only facing the camera): `body`, the way their front
 *  faces (radians: 0 toward the camera, π away from it, π/2 toward the stage's right), `head` the way their face turns
 *  (the body's unless set), `up` 0..1 how far they look up, their tea in hand, their wrench (Ep 1's) hanging at their
 *  side, and the hat's lamp lit, 0..1. */
interface Turn {
  body: number;
  head?: number;
  up?: number;
  mug?: boolean;
  wrench?: boolean;
  lamp?: number;
}

/** A turned head's lean back as it looks up, in the stage's plane (it shows as a tilt in profile; face on, its features
 *  rise instead). */
const headTilt = (turn: Turn) => -0.42 * clamp(turn.up ?? 0) * Math.sin(turn.head ?? turn.body);

/** A turned keeper's hat lamp, in their drawing's units (Ep 1's: feet at 0, 57 tall): on the hat's crown, a little
 *  forward and just proud of it, so it shows from any side, its top over the crown even from behind.  */
const HAT_LAMP = { front: 7, up: 12.1, r: 3.4 } as const;

/** A turned head's tip back toward the camera as they look up with their back to it (radians: 0.8 at the full look,
 *  steep so it reads as looking straight up rather than round), and how far it sinks into the collar as it tips (Ep 1's
 *  units). */
function tipBack(turn: Turn): { a: number; sink: number } {
  const a = 0.8 * clamp(turn.up ?? 0) * clamp(-Math.cos(turn.head ?? turn.body));
  return { a, sink: 9 * (1 - Math.cos(a)) };
}

/** Where a turned keeper's lamp is, and whether it's on the hat's near side (drawn over the hat) or its far side (drawn
 *  under it, its top showing over the crown); as they look up it tips back with the head, up over the crown (with
 *  their back to us, over onto the crown's top, toward us). */
function lampOf(turn: Turn): { x: number; y: number; near: boolean } {
  const ph = turn.head ?? turn.body;
  const tip = tipBack(turn);
  const a = Math.max(0.42 * clamp(turn.up ?? 0) * Math.abs(Math.cos(ph)), tip.a);
  const front = HAT_LAMP.front * Math.cos(a) - HAT_LAMP.up * Math.sin(a);
  const lx = front * Math.sin(ph);
  const ly = -6 - (HAT_LAMP.front * Math.sin(a) + HAT_LAMP.up * Math.cos(a));
  const r = headTilt(turn);
  return { x: lx * Math.cos(r) - ly * Math.sin(r), y: -38 + tip.sink + lx * Math.sin(r) + ly * Math.cos(r), near: front * Math.cos(ph) > 0 };
}

/** Ep 1's wrench, as its keepers and engineers hold it (Rd.drawEngineer's), in Ep 1's units with the hand at the
 *  origin and the wrench up along -y: the pale handle 4 wide and 22 long, the round head on its end and the open jaw,
 *  a blue slot in the head's far edge (its middle 28.5 from the hand). */
const WRENCH_JAW = 28.5;
/** A turned keeper's wrench hanging at their side (Ep 1's units): its hand this far up, tipped out this far at the jaw
 *  (radians), at this size of Ep 1's, so the jaw comes down to the foot. */
const HANG = { hand: 24, tip: 0.4, size: 0.85 } as const;
function ep1Wrench(g: G, steel: string, blue: string): void {
  g.fillStyle = steel;
  g.fillRect(-2, -22, 4, 22);
  g.beginPath();
  g.arc(0, -24, 6, 0, TAU);
  g.fill();
  g.fillStyle = blue;
  g.fillRect(-2, -32, 4, 7);
}

/** One of Ep 1's keepers drawn turned (Turn), in Ep 1's shapes and colours: blue overalls with their gold straps on
 *  both faces, their own face and hair, the gold hard hat and its lamp. Feet at (x, y), Ep 1's units scaled by `s`. */
function drawTurned(g: G, x: number, y: number, s: number, look: F1.KeeperLook, turn: Turn): void {
  const ps = turn.body;
  const ph = turn.head ?? ps;
  const up = clamp(turn.up ?? 0);
  const bw = 13 * look.wide;
  const bd = 0.8 * bw;
  const [cb, sb] = [Math.cos(ps), Math.sin(ps)];
  const [ch, sh] = [Math.cos(ph), Math.sin(ph)];
  const half = bw * Math.abs(cb) + bd * Math.abs(sb);
  const hair = look.hair !== 'none';
  g.save();
  g.translate(x, y);
  g.scale(s, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(0, 1, half + 1, 3, 0, 0, TAU);
  g.fill();
  // The wrench (ep1Wrench, a shade smaller) hanging from the left hand outside their side, its jaw down by the foot
  // and tipped out a little, the night's work done: on the far side of the body or the near as they turn.
  const wSide = cb < 0 ? -1 : 1;
  const wrenchNear = -(bw - 1) * sb > -2;
  const wrench = () => {
    g.save();
    g.translate(wSide * (half + 1), -HANG.hand);
    g.rotate(wSide * (Math.PI - HANG.tip));
    g.scale(HANG.size, HANG.size);
    ep1Wrench(g, '#c9cede', '#3d5bd8');
    g.restore();
  };
  if (turn.wrench && !wrenchNear) wrench();
  // The lamp, lit gold as every bulb is (unlit, it isn't drawn, as Ep 1 draws none); on the hat's far side it goes
  // under the head, its top showing over the crown.
  const lp = lampOf(turn);
  const tip = tipBack(turn);
  const lamp = () => {
    if ((turn.lamp ?? 0) <= 0.05) return;
    g.fillStyle = mix('#8a8fb0', GOLD_HI, clamp(turn.lamp ?? 0));
    g.beginPath();
    g.arc(lp.x, lp.y, HAT_LAMP.r, 0, TAU);
    g.fill();
  };
  if (!lp.near) lamp();
  // The head's parts, in the head's frame (its middle at the origin), leaning back as they look up (and from behind,
  // sinking into the collar as it tips back toward us).
  const head = (draw: () => void) => {
    g.save();
    g.translate(0, -38 + tip.sink);
    g.rotate(headTilt(turn));
    draw();
    g.restore();
  };
  // The bun, at the back of the head under the hat's brim (Ep 1's, behind the head face on): behind the head, or on
  // it when the back of the head is toward the camera.
  const bunX = -8 * ch - 5 * sh;
  const bunNear = 8 * sh - 5 * ch > 0;
  const bun = () => {
    g.fillStyle = look.hairColor;
    g.beginPath();
    g.arc(bunX, -8, 6, 0, TAU);
    g.fill();
  };
  if (look.hair === 'bun' && !bunNear) head(bun);
  // The body, its straps on whichever face is toward the camera (none near profile, where they'd be slivers).
  g.fillStyle = '#3d5bd8';
  g.beginPath();
  g.roundRect(-half, -30, half * 2, 30, [10, 10, 6, 6]);
  g.fill();
  if (Math.abs(cb) > 0.42) {
    const fz = cb > 0 ? bd : -bd;
    g.fillStyle = '#ffc145';
    for (const fx of [-(bw - 5.5), bw - 5.5]) g.fillRect(fx * cb + fz * sb - 1.5 * Math.abs(cb), -24, 3 * Math.abs(cb), 22);
  }
  // Their tea, held before them (hidden once they face away).
  if (turn.mug && 4 * sb + (bd + 3) * cb > 0) drawMug(g, -4 * cb + (bd + 3) * sb, -10, 1);
  // The ears (Ep 1 drew none face on): only once the face is turned away by more than a third, at the head's sides or,
  // in profile, on it.
  const ears = ch < 0.5 ? [ph + Math.PI / 2, ph - Math.PI / 2].map((a) => ({ x: 11.4 * Math.sin(a), k: Math.cos(a) })).filter((e) => e.k > -0.35) : [];
  const ear = (e: { x: number }) => {
    g.fillStyle = look.skin;
    g.beginPath();
    g.ellipse(e.x, 1.5, 3, 4.2, 0, 0, TAU);
    g.fill();
  };
  head(() => {
    for (const e of ears) if (e.k <= 0.35) ear(e);
    g.fillStyle = look.skin;
    g.beginPath();
    g.arc(0, 0, 12, 0, TAU);
    g.fill();
    // The back of the head, where it's turned toward the camera: the hemisphere behind the face, bounded by the half
    // ellipse that is its rim seen from here; bare, it's the skin in the head's own shade.
    if (ch < 0.98 && (hair || ch < 0.5)) {
      g.save();
      if (sh < 0) g.scale(-1, 1);
      g.fillStyle = hair ? look.hairColor : mix(look.skin, '#2a1c2c', 0.22);
      g.beginPath();
      g.ellipse(0, 0, Math.abs(ch) * 12, 12, 0, -Math.PI / 2, Math.PI / 2, ch > 0);
      g.arc(0, 0, 12, Math.PI / 2, Math.PI * 1.5, false);
      g.closePath();
      g.fill();
      g.restore();
    }
    for (const e of ears) if (e.k > 0.35) ear(e);
    if (look.hair === 'bun' && bunNear) bun();
    if (look.hair === 'curls') {
      g.fillStyle = look.hairColor;
      for (const [fx, fy, fz] of [[-11, 0, -2], [11, 0, -2], [-9, 7, -3], [9, 7, -3]]) {
        if (-fx * sh + fz * ch < -7) continue;
        g.beginPath();
        g.arc(fx * ch + fz * sh, fy, 4, 0, TAU);
        g.fill();
      }
    }
    // The face, where it's toward the camera: eyes (rising as they look up), glasses, the beard.
    const rise = 3.6 * up * Math.abs(ch);
    const eyes = [-1, 1].map((sd) => {
      const a = ph + sd * 0.384;
      return { x: 11.7 * Math.sin(a), y: -1 - rise, k: Math.cos(a) };
    });
    if (look.hair === 'beard' && ch > -0.15) {
      g.save();
      g.beginPath();
      g.arc(0, 0, 12, 0, TAU);
      g.clip();
      g.translate(6.5 * sh, -rise * 0.6);
      g.scale(Math.max(0.3, ch), 1);
      g.fillStyle = look.hairColor;
      g.beginPath();
      g.arc(0, 4, 11, 0.15 * Math.PI, 0.85 * Math.PI);
      g.lineTo(-9, 3);
      g.quadraticCurveTo(0, 7, 9, 3);
      g.closePath();
      g.fill();
      g.restore();
    }
    const px = Math.abs(sh) < 0.25 ? 1 : 1.7 * Math.sign(sh);
    const py = 0.4 - 1.9 * up;
    for (const e of eyes) {
      if (e.k < 0.12) continue;
      const rx = 3.4 * clamp(e.k * 1.15, 0.3, 1);
      g.fillStyle = '#fffaf2';
      g.beginPath();
      g.ellipse(e.x, e.y, rx, 3.4, 0, 0, TAU);
      g.fill();
      g.fillStyle = '#0b0d24';
      g.beginPath();
      g.arc(e.x + clamp(px, -(rx - 1.4), rx - 1.4), e.y + py, 1.8, 0, TAU);
      g.fill();
      if (look.glasses) {
        g.strokeStyle = '#1c1d33';
        g.lineWidth = 1.4;
        g.beginPath();
        g.ellipse(e.x, e.y, 4.6 * (rx / 3.4), 4.6, 0, 0, TAU);
        g.stroke();
      }
    }
    // The hard hat, Ep 1's dome on its brim. Tipped back toward us (tipBack), its top comes round to face us: the
    // dome rounder and lower, the brim an ellipse round its foot, a shade darker, and the lamp over the crown.
    const [ca, sa] = [Math.cos(tip.a), Math.sin(tip.a)];
    g.fillStyle = mix('#ffc145', '#d4962f', clamp((sa - 0.15) * 3));
    g.fillRect(-16, -5 * ca - 2, 32, 4);
    if (16 * sa > 2) {
      g.beginPath();
      g.ellipse(0, -5 * ca, 16, 16 * sa, 0, 0, TAU);
      g.fill();
    }
    g.fillStyle = '#ffc145';
    g.beginPath();
    g.arc(0, -6 * ca, 13, Math.PI, 0);
    if (13 * sa > 0.5) g.ellipse(0, -6 * ca, 13, 13 * sa, 0, 0, Math.PI);
    g.fill();
  });
  if (turn.wrench && wrenchNear) wrench();
  if (lp.near) lamp();
  g.restore();
}

/** Where a keeper's feet are on the stage, and their drawing's scale. */
function keeperOnStage(c: Camera, k: KeeperSpot): { x: number; y: number; s: number } | null {
  const p = project(c, k.x, (k.y ?? groundAt(k.x)) - (k.edge ? KNEEL : 0), k.z);
  if (p.d < NEAR + 0.3) return null;
  return { x: p.x, y: p.y, s: ((c.f / p.d) * KEEPERS[k.who % 4].h) / 57 };
}

/** A hat lamp's glow, as a share of the lamp's own radius, and how strong: about the lamp's own size, so it stays a
 *  small light (no halo). */
const LAMP_GLOW = { r: 2.2, a: 0.85 } as const;

/** A keeper, their lamp lit as the close's are (drawKeeperTurnedAt): a small light on the hat, the hottest gold in the
 *  frame, its glow about its own size. Ep 1 is asked for an unlit lens (its lit one is cream, with a wider glow) and
 *  the gold bulb goes over it, in the same place and size. */
function drawKeeperAt(g: G, c: Camera, k: KeeperSpot, t: number): void {
  if (k.heading !== undefined) return drawKeeperTurnedAt(g, c, k);
  const p = keeperOnStage(c, k);
  if (!p) return;
  const on = k.on ?? 0;
  const seed = k.who * 1.7 + 0.3;
  F1.drawKeeper(g, p.x, p.y, p.s, t, seed, 0, k.lift ?? -0.6, k.face ?? 1, KEEPERS[k.who % 4].look);
  const lampY = p.y - 53 * p.s - Math.abs(Math.sin(t * 7 + seed)) * 2 * p.s;
  if (on <= 0.05) return;
  const r = 3.2 * p.s;
  g.fillStyle = mix('#8a8fb0', GOLD_HI, clamp(on));
  g.beginPath();
  g.arc(p.x, lampY, r, 0, TAU);
  g.fill();
  drawLightGlow(g, p.x, lampY, LAMP_GLOW.r * r, LAMP_GLOW.a * on);
}

/** A keeper seen from any side (KeeperSpot.heading), posed for this camera: facing along their heading, and how lit
 *  their lamp is. */
function turnedPose(c: Camera, k: KeeperSpot): { turned: Turn; on: number } {
  const on = clamp(k.on ?? 0);
  const H = k.heading ?? 0;
  // A heading on the ground as the camera sees it on the stage (Turn's: 0 toward the camera, π/2 toward the right).
  const [cs, sn] = [Math.cos(c.yaw), Math.sin(c.yaw)];
  const [fx, fz] = [Math.sin(H), Math.cos(H)];
  const [fr, fd] = [fx * cs - fz * sn, fx * sn + fz * cs];
  const [vr, vd] = [(k.x - c.x) * cs - (k.z - c.z) * sn, (k.x - c.x) * sn + (k.z - c.z) * cs];
  const body = Math.atan2(fr * vd - fd * vr, -(fr * vr + fd * vd));
  return { turned: { body, head: body, wrench: !k.stowed, lamp: on }, on };
}

/** A keeper of turnedPose, their lamp a small light on the hat, the hottest gold in the frame: its glow about its own
 *  size, behind the hat when the lamp is on its far side (no beam, no halo behind the head). */
function drawKeeperTurnedAt(g: G, c: Camera, k: KeeperSpot): void {
  const p = keeperOnStage(c, k);
  if (!p) return;
  const { turned, on } = turnedPose(c, k);
  const lp = lampOf(turned);
  const glow = () => drawLightGlow(g, p.x + lp.x * p.s, p.y + lp.y * p.s, LAMP_GLOW.r * HAT_LAMP.r * p.s, LAMP_GLOW.a * on);
  if (on > 0.01 && !lp.near) glow();
  drawTurned(g, p.x, p.y, p.s, KEEPERS[k.who % 4].look, turned);
  if (on > 0.01 && lp.near) glow();
}

/** Where the plaque is as a keeper tucks it under an arm (drawTucked), `p` 0..1 of the way there from where it hung at
 *  the rope's end (PlaqueLook.drop 1): its middle, and its turn in its own plane (radians). */
/** How a keeper holds the plaque tucked under an arm (metres): its middle `out` to their side, so their body hides only
 *  its end past the word, `up` over their feet, its foot clear of the ground and its top edge under the arm, `behind`
 *  them, and tipped `tip` (its far end a little low, as a board is carried). */
const TUCKED = { out: 1.09, up: 0.42, behind: 0.08, tip: 0.05 } as const;
function tuckPose(k: KeeperSpot, p: number): { mid: V3; turn: number } {
  const face = k.face ?? 1;
  const u = easeInOut(clamp(p));
  const hung: V3 = [0, bracketTop(1) - (BRACKET.y1 - BRACKET.y0) - PLAQUE.chain - PLAQUE.h / 2, PLAQUE.z];
  const held: V3 = [k.x - face * TUCKED.out, (k.y ?? groundAt(k.x)) + TUCKED.up, k.z + TUCKED.behind];
  return { mid: [lerp(hung[0], held[0], u), lerp(hung[1], held[1], u), lerp(hung[2], held[2], u)], turn: -face * TUCKED.tip * u };
}

/** A point on the plaque (metres in its own plane: x to the stage's right and y down, from its middle) as keeper `k`
 *  tucks it, `p` as tuckPose's: where their hands hold it. */
export function onTucked(k: KeeperSpot, p: number, x: number, y: number): V3 {
  const { mid, turn } = tuckPose(k, p);
  const [cs, sn] = [Math.cos(turn), Math.sin(turn)];
  return [mid[0] + x * cs - y * sn, mid[1] - (x * sn + y * cs), mid[2]];
}

/** The plaque tucked under a keeper's arm once it is down (TUCKED), on the side away from their wrench and drawn just
 *  behind them, its face to the camera, so its word still reads while it's carried and their arm comes down over it;
 *  `p` 0..1 of the way there from where it hung, still at the rope's end (PlaqueLook.drop 1), off its chains. */
function drawTucked(g: G, s: Mile, c: Camera, k: KeeperSpot, p = 1): void {
  const { mid, turn } = tuckPose(k, p);
  onPlane(g, c, mid, [1, 0, 0], [0, -1, 0], () => {
    g.rotate(turn);
    plaqueFace(g, s, -PLAQUE.h / 2);
  });
}

/** A keeper's hands at work (KeeperSpot.hands): each a work glove as the hook's (its fist and knuckles), on a sleeve of
 *  the overalls' blue a shade darker, so the arm reads over the body, from just in from the body's top corner on its
 *  side, as drawTurned shapes the body for this camera. */
function drawHands(g: G, s: Mile, c: Camera, k: KeeperSpot): void {
  const p = keeperOnStage(c, k);
  if (!p || !k.hands) return;
  const bw = 13 * KEEPERS[k.who % 4].look.wide;
  const body = turnedPose(c, k).turned.body;
  const half = bw * Math.abs(Math.cos(body)) + 0.8 * bw * Math.abs(Math.sin(body));
  const sleeve = lit(s, mix('#3d5bd8', '#141a4a', 0.22));
  const [glove, gloveHi] = [lit(s, '#2b2f48'), lit(s, '#41466a')];
  const u = p.s;
  k.hands.forEach((h, i) => {
    if (!h) return;
    const q = project(c, h[0], h[1], h[2]);
    if (q.d < NEAR + 0.1) return;
    const side = i === 0 ? -1 : 1;
    const [ax, ay] = [p.x + side * (half - 4.5) * u, p.y - 24 * u];
    const L = Math.hypot(q.x - ax, q.y - ay) || 1;
    const [nx, ny] = [-(q.y - ay) / L, (q.x - ax) / L];
    const [ra, rb] = [3.6 * u, 2.9 * u];
    g.fillStyle = sleeve;
    g.beginPath();
    g.moveTo(ax + nx * ra, ay + ny * ra);
    g.lineTo(q.x + nx * rb, q.y + ny * rb);
    g.lineTo(q.x - nx * rb, q.y - ny * rb);
    g.lineTo(ax - nx * ra, ay - ny * ra);
    g.closePath();
    g.fill();
    g.beginPath();
    g.arc(ax, ay, ra, 0, TAU);
    g.fill();
    // The glove: the fist round what it holds, its four knuckles toward the camera along the top.
    g.fillStyle = glove;
    g.beginPath();
    g.roundRect(q.x - 3.8 * u, q.y - 3.4 * u, 7.6 * u, 6.8 * u, 2.8 * u);
    g.fill();
    g.fillStyle = gloveHi;
    for (let j = 0; j < 4; j++) {
      g.beginPath();
      g.roundRect(q.x + (-3.4 + j * 1.75) * u, q.y - 3.0 * u, 1.55 * u, 1.9 * u, 0.7 * u);
      g.fill();
    }
  });
}

/** Clips to the stage above the beam's near top edge about x, where a keeper kneeling at the walkway's edge shows over
 *  it. */
function clipOverBeam(g: G, c: Camera, x: number): void {
  const a = project(c, x - 1.5, GANTRY.y1, GANTRY.z0);
  const b = project(c, x + 1.5, GANTRY.y1, GANTRY.z0);
  const n = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [ux, uy] = [((b.x - a.x) / n) * 4000, ((b.y - a.y) / n) * 4000];
  g.beginPath();
  g.moveTo(a.x - ux, a.y - uy);
  g.lineTo(b.x + ux, b.y + uy);
  g.lineTo(b.x + ux, b.y + uy - 8000);
  g.lineTo(a.x - ux, a.y - uy - 8000);
  g.closePath();
  g.clip();
}

/** A rope through the world: from a keeper's hands to the bracket's top corner. */
function drawRope(g: G, s: Mile, c: Camera, pts: readonly V3[]): void {
  const ps = pts.map((p) => project(c, p[0], p[1], p[2]));
  if (ps.some((p) => p.d < NEAR + 0.2)) return;
  g.strokeStyle = lit(s, '#8f7a58');
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (let i = 1; i < ps.length; i++) {
    g.lineWidth = Math.max(1.6, (0.045 * c.f) / ((ps[i - 1].d + ps[i].d) / 2));
    g.beginPath();
    g.moveTo(ps[i - 1].x, ps[i - 1].y);
    g.lineTo(ps[i].x, ps[i].y);
    g.stroke();
  }
}

// --- The scene -----------------------------------------------------------------------------------------------------------

/** What stands on the road at a moment, besides what always does (the lamp posts, the gantry, the hut and the tower). */
export interface Scene {
  board: BoardLook;
  plaque?: PlaqueLook;
  /** What drives on the road: as many cars as the moment's trading, which spacedTraffic lays out from a count. */
  traffic?: readonly Vehicle[];
  keepers?: readonly KeeperSpot[];
  /** Which of `keepers` has the plaque tucked under an arm, once it's down (set the plaque `gone`, or `unhooked` while
   *  its bracket still hangs at the rope's end), and how far they have tucked it, 0..1 (1 unless set): from the rope's
   *  end, where it came down, to under the arm. */
  tucked?: number;
  tuck?: number;
  /** The hut's lamp, 0..1 (on unless set). Its window shows the keepers who aren't out among `keepers` (two fit). */
  hut?: number;
  /** Ep 1's clock tower's stamp arm: 1 out over the lanes, as Ep 1 stamps; 0 folded up against the shaft (the default:
   *  it has been folded since October 2026). */
  arm?: number;
  /** The hook (VIEW.hook): a keeper's gloved hand reaching down from the walkway with a wrench, 0..1 from out of frame
   *  at the top right to its jaw on the right-hand bolt (the city side's), and how hard it heaves on it, 0..1 (the bolt
   *  holds fast). */
  reach?: number;
  strain?: number;
  /** Film time, for the keepers' bob. */
  t?: number;
  /** Where the gantry's legs stand, sea side then city side (GANTRY's unless set): VIEW.close's framing widens its span,
   *  so the near leg comes down in the sky well clear of the keepers' hats. */
  legs?: readonly [number, number];
  /** Lamp posts to leave out, each [x, z] from LAMP_X and LAMP_Z (only the post: a lit lamp's pool on the road goes
   *  only if drawBackdrop is given the same list). Ep 6's last framing drops the city verge's nearest, which would run
   *  down into its caption band. */
  noLamps?: readonly (readonly [number, number])[];
}

/** Everything standing on the road, sorted far to near: lamp posts, Ep 1's tower and its arm, the gantry's legs, beam,
 *  railing, plaque and board, the hut, the traffic and the keepers. Draw it over drawBackdrop. */
export function drawStreet(g: G, s: Mile, c: Camera, sc: Scene): void {
  const items: { d: number; draw: () => void }[] = [];
  const at = (x: number, y: number, z: number) => toCam(c, x, y, z).d;
  const add = (d: number, draw: () => void) => {
    if (d > NEAR) items.push({ d, draw });
  };
  const plaque = sc.plaque ?? {};
  const [seaLeg, cityLeg] = sc.legs ?? [GANTRY.seaLeg, GANTRY.cityLeg];
  const bx0 = seaLeg - GANTRY.leg / 2;
  const bx1 = cityLeg + GANTRY.leg / 2;
  for (const z of LAMP_Z) for (const x of LAMP_X) if (lampHere(x, z) && !sc.noLamps?.some(([nx, nz]) => nx === x && nz === z)) add(at(x, 3, z), () => drawLampPost(g, s, c, x, z));
  const arm = sc.arm ?? 0;
  const af = armFrame(arm);
  const towerD = at(TOWER.x, TOWER.h / 2, TOWER.z);
  add(towerD, () => drawTower(g, s, c, sc.t ?? 0));
  add(Math.min(towerD, at(af.o[0] + (af.a[0] * TOWER.armLen) / 2, af.o[1] + (af.a[1] * TOWER.armLen) / 2, TOWER.z)) - 0.5, () => drawTowerArm(g, s, c, arm));
  for (const x of [seaLeg, cityLeg]) add(at(x, 3, 0), () => drawLeg(g, s, c, x));
  add(Math.max(at(bx0, GANTRY.y0, 0), at(bx1, GANTRY.y0, 0)), () => drawBeam(g, s, c, plaque, bx0, bx1));
  const railD = at(clamp(c.x, bx0, bx1), GANTRY.y1, GANTRY.z0);
  add(railD, () => drawRailing(g, s, c, bx0, bx1));
  add(at(0, bracketTop(plaque.drop ?? 0) - 1, PLAQUE.z), () => drawPlaque(g, s, c, plaque));
  add(at((BOARD.x0 + BOARD.x1) / 2, (BOARD.y0 + BOARD.y1) / 2, BOARD.z), () => drawBoard(g, s, c, sc.board));
  const inHut = c.x > HUT.x0 && c.x < HUT.x1 && c.z > HUT.z0 && c.z < HUT.z1 && c.y < HUT.h;
  // The hut's window shows whoever of the four isn't out on the road (two at most fit in view).
  const home = clamp(4 - (sc.keepers?.length ?? 0), 0, 2);
  if (!inHut) add(at((HUT.x0 + HUT.x1) / 2, HUT.h / 2, (HUT.z0 + HUT.z1) / 2), () => drawHut(g, s, c, sc.hut ?? 1, home));
  for (const v of sc.traffic ?? []) add(at(laneX(v.lane), 1, v.z), () => drawVehicle(g, s, c, v));
  // A keeper at the walkway's edge goes just in front of the railing, the rest of them behind the beam's edge.
  (sc.keepers ?? []).forEach((k, i) => {
    add(k.edge ? railD - 0.01 : at(k.x, (k.y ?? 0) + 0.9, k.z), () => {
      if (k.edge) {
        g.save();
        clipOverBeam(g, c, k.x);
      }
      if (i === sc.tucked) drawTucked(g, s, c, k, sc.tuck);
      drawKeeperAt(g, c, k, sc.t ?? 0);
      if (k.edge) g.restore();
      if (k.rope) drawRope(g, s, c, k.rope);
      drawHands(g, s, c, k);
    });
  });
  if ((sc.reach ?? 0) > 0.001) add(NEAR + 0.01, () => drawWrenchHand(g, s, c, sc.reach ?? 0, sc.strain ?? 0, plaque.undone ?? 0));
  items.sort((a, b) => b.d - a.d);
  for (const it of items) it.draw();
}

/** The hook's hand (Scene.reach, Scene.strain): Ep 1's wrench (ep1Wrench) at a keeper's size, near a metre long, in a
 *  dark work glove at its end, the arm in the keepers' blue reaching down over the walkway's edge from the top right;
 *  its open jaw fitted on the city side's bolt (the right-hand one, seen from the near end), the bolt's hex in the
 *  jaw, just proud of the bracket, and its handle out toward the city, a little up; it heaves on it to undo it
 *  (anticlockwise, seen from the near end), and the bolt holds: a hair of play, no more. Drawn over everything (it's
 *  nearest the camera). */
function drawWrenchHand(g: G, s: Mile, c: Camera, reach: number, strain: number, undone = 0): void {
  const k = easeInOut(clamp(reach));
  const lean = clamp(strain);
  const out = clamp(undone);
  const bolt: V3 = [BRACKET.bolts[3], BRACKET.boltY, BRACKET.z - 0.07];
  // From out of frame at the top right, along the arm's own way, down onto the bolt.
  const off: V3 = [bolt[0] + 0.6, bolt[1] + 1.2, bolt[2] - 0.2];
  const o: V3 = [lerp(off[0], bolt[0], k), lerp(off[1], bolt[1], k), lerp(off[2], bolt[2], k)];
  // The handle's way in the bracket's plane (radians from the city's side, up positive): out toward the city, a little
  // up, swung down into place as it comes in; undoing turns it up, and a bolt that gives (PlaqueLook.undone) swings it
  // round to straight up.
  const th = 0.32 + 0.6 * (1 - k) + 0.035 * lean + 1.25 * easeInOut(out);
  // Ep 1's units in metres (a keeper 1.8 m tall is 57 of them), the hand at the handle's end, the glove round it.
  const u = 1.8 / 57;
  const L = (WRENCH_JAW - 5) * u;
  const [ux, uy] = [Math.cos(th), Math.sin(th)];
  const grip: V3 = [o[0] + ux * L, o[1] + uy * L + 0.012 * lean, o[2]];
  // The arm, from the glove out and up over the walkway's edge to the shoulder (out of frame) of a keeper kneeling at
  // the railing.
  const elbow: V3 = [grip[0] + 0.2, grip[1] + 0.42, grip[2] - 0.24 + 0.03 * lean];
  const shoulder: V3 = [grip[0] + 0.42, grip[1] + 1.05, grip[2] + 0.1 + 0.03 * lean];
  const sleeve = lit(s, '#3d5bd8');
  const limb = (a0: V3, b0: V3, wa: number, wb: number, color: string) => {
    // Cut where it comes within reach of the eye, so a sleeve reaching up past the camera shows the part before it.
    const lim = NEAR + 0.1;
    const [da, db] = [toCam(c, a0[0], a0[1], a0[2]).d, toCam(c, b0[0], b0[1], b0[2]).d];
    if (da < lim && db < lim) return;
    const cut = (p: V3, q: V3, dp: number, dq: number): V3 => {
      const t = (dp - lim) / (dp - dq);
      return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
    };
    const a = da < lim ? cut(b0, a0, db, da) : a0;
    const b = db < lim ? cut(a0, b0, da, db) : b0;
    const pa = project(c, a[0], a[1], a[2]);
    const pb = project(c, b[0], b[1], b[2]);
    const ra = (wa * c.f) / pa.d / 2;
    const rb = (wb * c.f) / pb.d / 2;
    const L2 = Math.hypot(pb.x - pa.x, pb.y - pa.y) || 1;
    const [nx, ny] = [-(pb.y - pa.y) / L2, (pb.x - pa.x) / L2];
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(pa.x + nx * ra, pa.y + ny * ra);
    g.lineTo(pb.x + nx * rb, pb.y + ny * rb);
    g.lineTo(pb.x - nx * rb, pb.y - ny * rb);
    g.lineTo(pa.x - nx * ra, pa.y - ny * ra);
    g.closePath();
    g.fill();
    for (const [p, r] of [[pa, ra], [pb, rb]] as const) {
      g.beginPath();
      g.arc(p.x, p.y, r, 0, TAU);
      g.fill();
    }
  };
  limb(elbow, shoulder, 0.19, 0.21, mix(sleeve, s.shade, 0.25));
  limb(grip, elbow, 0.15, 0.19, sleeve);
  // The wrench and the glove, flat in the bracket's plane (metres, y down), the handle along +x from the jaw's middle
  // on the bolt.
  onPlane(g, c, o, [1, 0, 0], [0, -1, 0], () => {
    g.save();
    g.rotate(-th);
    g.save();
    g.translate(WRENCH_JAW * u, 0);
    g.rotate(-Math.PI / 2);
    g.scale(u, u);
    ep1Wrench(g, lit(s, '#c9cede'), lit(s, '#3d5bd8'));
    g.restore();
    // The bolt's hex in the jaw, its flats on the jaw's (and carried off in it once it's out).
    if (k > 0.97 || out >= 1) {
      g.fillStyle = lit(s, '#7d88a8');
      g.beginPath();
      for (let i = 0; i < 6; i++) (i ? g.lineTo : g.moveTo).call(g, Math.cos((i / 6) * TAU) * 0.068, Math.sin((i / 6) * TAU) * 0.068);
      g.closePath();
      g.fill();
      g.fillStyle = lit(s, '#98a2c0');
      g.beginPath();
      g.moveTo(0, 0);
      for (let i = 3; i <= 6; i++) g.lineTo(Math.cos((i / 6) * TAU) * 0.068, Math.sin((i / 6) * TAU) * 0.068);
      g.closePath();
      g.fill();
    }
    // The glove round the handle's end, overhand: the fist with its knuckles on top (local -y is up the bracket here,
    // so it's drawn flipped), the thumb wrapped under the handle, heaving up as it strains; sized to Ep 1's handle.
    const glove = lit(s, '#2b2f48');
    const gloveHi = lit(s, '#41466a');
    g.translate(L, -0.008 * lean);
    g.scale(1.45, -1.45);
    g.fillStyle = glove;
    g.beginPath();
    g.roundRect(-0.07, -0.045, 0.14, 0.12, 0.045);
    g.fill();
    g.fillStyle = gloveHi;
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.roundRect(-0.062 + i * 0.033, 0.046, 0.03, 0.036, 0.014);
      g.fill();
    }
    g.fillStyle = glove;
    g.beginPath();
    g.ellipse(-0.045, -0.03, 0.05, 0.026, 0.25, 0, TAU);
    g.fill();
    g.restore();
  });
}

/** The film's framings, each with `near`: the z a car's middle must stay beyond (on the far side from the camera) for
 *  the whole car to stay above the caption band. Draw only cars beyond it for the whole shot, so none comes up from
 *  under the frame. The hut's two framings are drawHutInside's (HutLook.close for the board's line). */
export const VIEW = {
  /** The hook, NOV 2026 at night: up on the gantry 3.3 m out from the bracket, the eye just over its bolts and tipped
   *  42 degrees down, past the four bolts (Scene.reach, Scene.strain bring the keeper's hand and wrench in from the
   *  frame's top right onto the right-hand one) to the BETA plaque whole on its chains and the lanes far below (the
   *  eye this near the plaque's height keeps the road over seven times its distance, so the cars stay small); the
   *  city side's three lanes stream past the plaque's right, the sea side's two run behind it. The board out of frame,
   *  the corner's stamp on the beam's plain face between its seams, the sleeve leaving by the top right. It holds,
   *  then cuts to 2020. Cars beyond `near` keep their whole box above y 600. Lay November's cars out from `near` to
   *  about 80 m (spacedTraffic, `gap` 13, lanes 4, 2, 3; the beam hides the road past about z 49): that keeps those in
   *  view a car length or more apart on the stage, small and driving, never nose to tail. */
  hook: { camera: { x: 1.11, y: 8.76, z: -3.85, yaw: -0.01, f: 612, cx: 876, hz: 738, pitch: 0.73 }, near: 13.8 },
  /** Along the road through the gantry: the lanes to the horizon, the plaque over the median and the board beside it,
   *  big enough that both read on a phone, the city on its bluff behind the plaque and the sea's band. The stops, the
   *  last halt and the thousand days (the brake lights going out, the traffic pulling away) hold here. Its eye, 6.8 m
   *  up over the median's sea edge, keeps the walkway's railing below y 135, clear of the corner's stamp, and stands
   *  above the cars' roofs, so no lamp post's foot meets a car in lanes 0 to 3; in lane 4 (the five-lane road's outer
   *  city lane, from JUL 2026) one would, so here that lane stays empty. */
  road: { camera: { x: -2, y: 6.8, z: -24, yaw: 0, f: 1700, cx: 450, hz: 400 }, near: 28.5 },
  /** The sign coming down: two keepers up on the walkway behind the railing, a third on the median below, the plaque
   *  in the stage's right third so the board stays out of frame past its right edge. The one below stands beside the
   *  plaque's way down (x 1.25, z -0.6, `face` 1), so it comes down beside them with its word in view; tucked, it
   *  shows under their arm (Scene.tucked). */
  sign: { camera: { x: -3, y: 5.5, z: -15.5, yaw: 0, f: 800, cx: 866, hz: 340 }, near: 1.5 },
  /** The hold on the four empty bolt holes, looking up at them in the bare beam from the median against the night sky:
   *  no road in frame, the board out of it, the patch about half the frame wide, and the walkway's railing low enough
   *  to leave the sky above it for the alert (it stays there through a push of up to 1.25 on `f`). */
  holes: { camera: { x: 0.5, y: 1.75, z: -3.6, yaw: 0, f: 2400, cx: 810, hz: 500, pitch: -1.1 }, near: 0 },
  /** The close: low (0.72 m up) and close behind three of Ep 1's keepers on the median, from over the city lanes just
   *  off its kerb, looking with them down the five lanes to the horizon, where the sun's dome comes up at the road's
   *  far end in the clear sky beyond the far keeper, with sky between them. Their KeeperSpots, `on` 1, staggered in
   *  depth along the median's city half: the nearest about a third of the frame tall (who 0, x 1.4, z -7.71, `heading`
   *  0.1, turned enough from us to show Ep 1's braces on their back), the middle one (who 2, x 1.0, z -4.87, `heading`
   *  0.12), and the far one just short of the beam, right below the four empty bolt holes as the camera sees them (who
   *  1, x 0.65, z -1.02, `heading` -0.1), all three looking down the lanes. Its gantry stands wider (Scene.legs), so
   *  the near leg comes down in the sky well clear of the hats and the far one stays out past the frame's right edge.
   *  The board is up on the beam at the top right, its header about 20 px; the corner's stamp sits on the sky, the beam
   *  and its railing all below and to the right of it. With three out, drawStreet puts the fourth in the hut's lit
   *  window, whole, at the frame's right edge. Here `near` keeps the keepers the weight of the shot: no car's middle
   *  nearer than z 9, ten metres past the far keeper (a nearer one, big at the frame's right edge, outweighs them). */
  close: { camera: { x: 4.35, y: 0.72, z: -10.77, yaw: -0.27, f: 445, cx: 680, hz: 533 }, near: 9 },
  /** The crash, DEC 2026 in the hard frost (LIGHT.frost): 32 m up over the bluff's face and 16 m past the gantry, so
   *  the gantry, its board and the hut are all behind the eye, looking on down the road tipped 15 degrees down. The
   *  five dry lanes and their running traffic carry the shot, between the city's roofs on the right and the sea wall on
   *  the left, the sea and Ep 1's headland beyond, the clear black sky over all with the corner's stamp on it. The
   *  frost is Mile.rime rising from 0 (bare roofs) to FROST's 1: RIME runs its coat in over the roofs' tops and the
   *  city-side wall's top across this frame, from the far roofs to the nearest. */
  frost: { camera: { x: 24, y: 32, z: 16, yaw: -0.12, f: 900, cx: 640, hz: 409, pitch: 0.26 }, near: 76 },
} as const satisfies Record<string, { camera: Camera; near: number }>;

/** Ep 6's close, by day (LIGHT.day: Ep 6 alone uses it), with the board out of frame in both framings: `EP6_TOWER`, then
 *  on a cut in a caption gap `EP6_LAST`. Both look back down the road toward its near end, so the lanes running away
 *  from the camera (LANE_DIR < 0) are on the stage's right; `near` is the largest z a car's middle may have in them and
 *  stay above the caption band (draw only the cars already past it at the cut, so none comes up from under the frame). */
/** Ep 1's tower beside the lanes, its clock running and its stamp arm (Scene.arm, Ep 6's to drive: out, then folding on
 *  "no longer needed") out over the two lanes running away from the camera, where the busy traffic streams past under
 *  it. The lanes running toward the camera leave the frame by its left edge, above the caption band. */
export const EP6_TOWER = { light: LIGHT.day, camera: { x: -8.6, y: 1.9, z: -8, yaw: Math.PI, f: 560, cx: 560, hz: 470 }, near: -17 } as const;
/** "Yet back where it began, that little sign still said 'beta'": the wide from the road beyond the gantry, back toward
 *  the tower, the tower and the gantry over the lanes in one frame, the BETA plaque small on the beam but its word
 *  readable on a phone. Here the lanes running toward the camera keep their cars' middles at z <= `near` too. */
export const EP6_LAST = { light: LIGHT.day, camera: { x: -11.5, y: 1.8, z: 25, yaw: Math.PI, f: 1530, cx: 988, hz: 505 }, near: 1 } as const;

// --- Inside the keepers' hut ---------------------------------------------------------------------------------------------

/** The hut inside is drawn flat on the stage, as an illustration, in two framings: its big pane on the stage, and the
 *  camera the world is drawn through it with, a seated eye in the cabin looking back down the road at the board's far
 *  face (the cabin's window is level with the board, so the count is close: its digits about 55 px in the room, 95 px
 *  close). From there the gantry's city leg hides Ep 1's tower and its folded arm (the room's eye sits just nearer the
 *  glass so it does, the tower's roof above its pane), and the road shows under the board. Both panes' frames
 *  start right of x 400, clear of the stage's corner box (STAGE_CORNER), so the corner's stamp sits on the cabin's
 *  plain wall. `keeper` is where the window keeper stands at the glass and `others` where the rest of the room's
 *  keepers are (the kettle keeper, then the table's far and near seats): their feet, and Ep 1's units' scale, each hard
 *  hat with wall or sky round it, clear of every other. The rime keeps clear of all their heads. */
export const HUT_IN = {
  room: {
    pane: { x0: 420, x1: 1020, y0: 30, y1: 460 }, mullion: 640, cam: { x: 18.29, y: 5.2, z: 7.63, yaw: -2.4, f: 1000, cx: 640, hz: 255 },
    keeper: { x: 450, y: 552, s: 3.5 }, others: [{ x: 990, y: 626, s: 4.5 }, { x: 590, y: 626, s: 3.4 }, { x: 800, y: 628, s: 4.0 }],
  },
  close: {
    pane: { x0: 420, x1: 1240, y0: 20, y1: 470 }, mullion: 640, cam: { x: 18.62, y: 5.2, z: 8.0, yaw: -2.26, f: 1700, cx: 720, hz: 400 },
    keeper: { x: 430, y: 624, s: 5.6 }, others: [],
  },
} as const satisfies Record<string, { pane: Box; mullion: number; cam: Camera; keeper: Spot; others: readonly Spot[] }>;
/** A keeper's place drawn flat on the stage: their feet, and Ep 1's units' scale. */
interface Spot {
  x: number;
  y: number;
  s: number;
}

/** What's going on in the hut: the board, the plaque and the traffic outside (seen only through the pane), the window
 *  keeper's glance up at the board 0..1 (then back to the tea on the sill), all four looking up at it 0..1 (its
 *  thousandth day), `close` for VIEW.boardClose's framing (the board close through the pane, the window keeper in the
 *  near foreground), and film time. */
export interface HutLook {
  board: BoardLook;
  traffic: readonly Vehicle[];
  plaque?: PlaqueLook;
  glance?: number;
  up?: number;
  close?: boolean;
  /** Lamp posts to leave out of the road through the pane (Scene.noLamps). */
  noLamps?: Scene['noLamps'];
  t?: number;
}

/** A mug of tea, its foot at (x, y), `k` px to its drawing's unit (10 tall). */
function drawMug(g: G, x: number, y: number, k: number): void {
  g.fillStyle = '#d9d2c4';
  g.beginPath();
  g.roundRect(x - 4.5 * k, y - 10 * k, 9 * k, 10 * k, [1.5 * k, 1.5 * k, 2.5 * k, 2.5 * k]);
  g.fill();
  g.fillStyle = '#7a4a34';
  g.fillRect(x - 4.5 * k, y - 10 * k, 9 * k, 1.8 * k);
  g.fillStyle = '#d9d2c4';
  g.beginPath();
  g.arc(x + 5 * k, y - 5 * k, 3.3 * k, -Math.PI / 2, Math.PI / 2);
  g.arc(x + 5 * k, y - 5 * k, 1.5 * k, Math.PI / 2, -Math.PI / 2, true);
  g.closePath();
  g.fill();
}

/** The world through the hut's pane, clipped to it, and the rime in the corners of its two lights: kept to the corners
 *  and the sill, short of the board (a frosted board would read as frost on the gantry, a halt) and of the keepers'
 *  heads. */
const PANE_RIME = { left: 0.45, right: 0.24, board: 18 } as const;
function hutPane(g: G, s: Mile, o: HutLook, f: (typeof HUT_IN)['room' | 'close']): void {
  const { x0, x1, y0, y1 } = f.pane;
  g.save();
  g.beginPath();
  g.rect(x0, y0, x1 - x0, y1 - y0);
  g.clip();
  drawBackdrop(g, s, f.cam, o.noLamps);
  drawStreet(g, s, f.cam, { board: o.board, plaque: o.plaque ?? { gone: true }, traffic: o.traffic, noLamps: o.noLamps, t: o.t ?? 0 });
  g.restore();
  // The board's face toward the hut (drawBoard's), on the stage.
  const bz = BOARD.z + BOARD.deep;
  const bp = [BOARD.x0, BOARD.x1].flatMap((x) => [BOARD.y0, BOARD.y1].map((y) => project(f.cam, x, y, bz)));
  const pad = PANE_RIME.board;
  const board: Box = { x0: Math.min(...bp.map((p) => p.x)) - pad, y0: Math.min(...bp.map((p) => p.y)) - pad, x1: Math.max(...bp.map((p) => p.x)) + pad, y1: Math.max(...bp.map((p) => p.y)) + pad };
  const clear = [STAGE_CORNER, board, ...[f.keeper, ...f.others].map((k) => ({ x0: k.x - 20 * k.s, y0: k.y - 64 * k.s, x1: k.x + 20 * k.s, y1: k.y - 22 * k.s }))];
  rimeCorners(g, x0, y0, f.mullion, y1, Math.min(f.mullion - x0, y1 - y0) * PANE_RIME.left, s.rime, 5, clear);
  rimeCorners(g, f.mullion, y0, x1, y1, (y1 - y0) * PANE_RIME.right, s.rime, 9, clear);
  // The frame, its mullion and the sill.
  const wood = '#2d2026';
  g.fillStyle = wood;
  g.fillRect(x0 - 16, y0 - 16, x1 - x0 + 32, 16);
  g.fillRect(x0 - 16, y0, 16, y1 - y0);
  g.fillRect(x1, y0, 16, y1 - y0);
  g.fillRect(f.mullion - 7, y0, 14, y1 - y0);
  g.fillStyle = '#6a4a44';
  g.fillRect(x0 - 30, y1, x1 - x0 + 60, 20);
  g.fillStyle = 'rgba(14, 8, 18, 0.4)';
  g.fillRect(x0 - 30, y1 + 20, x1 - x0 + 60, 8);
}

/** The hut's warm boards under its lamp, from the top of the stage to the floor line, and the floor. */
function hutRoom(g: G, floorY: number, lampX: number): void {
  const wall = g.createLinearGradient(0, 0, 0, floorY);
  wall.addColorStop(0, '#3a2a33');
  wall.addColorStop(0.6, '#56403f');
  wall.addColorStop(1, '#46353a');
  g.fillStyle = wall;
  g.fillRect(0, 0, W, floorY);
  g.fillStyle = 'rgba(14, 8, 18, 0.16)';
  for (let x = 30; x < W; x += 76) g.fillRect(x, 0, 6, floorY);
  const floor = g.createLinearGradient(0, floorY, 0, H);
  floor.addColorStop(0, '#2a1f27');
  floor.addColorStop(1, '#221a22');
  g.fillStyle = floor;
  g.fillRect(0, floorY, W, H - floorY);
  // The lamp's warm light over the room (light, so it may be gold), laid as the series lays light.
  warmGlow(g, lampX, 70, 900, 0.16, '#ffc27a', '#ffcf8a');
}

/** The lamp hanging in the hut, its shade and its bulb. */
function hutLamp(g: G, x: number): void {
  g.fillStyle = '#1c151c';
  g.fillRect(x - 2, 0, 4, 34);
  g.beginPath();
  g.moveTo(x - 34, 62);
  g.quadraticCurveTo(x, 18, x + 34, 62);
  g.closePath();
  g.fill();
  g.fillStyle = '#ffe2a8';
  g.beginPath();
  g.ellipse(x, 62, 15, 6, 0, 0, Math.PI);
  g.fill();
  drawLightGlow(g, x, 66, 70, 0.55);
}

/** The stove and its kettle, on the floor at (x, y), `k` px per drawing unit. */
function hutStove(g: G, x: number, y: number, k: number): void {
  g.fillStyle = '#1d1a26';
  g.beginPath();
  g.roundRect(x, y - 112 * k, 106 * k, 112 * k, 6 * k);
  g.fill();
  g.fillStyle = '#2e2a3a';
  g.fillRect(x - 8 * k, y - 120 * k, 122 * k, 12 * k);
  g.fillStyle = '#ff9b4a';
  g.beginPath();
  g.roundRect(x + 26 * k, y - 70 * k, 54 * k, 30 * k, 5 * k);
  g.fill();
  warmGlow(g, x + 53 * k, y - 55 * k, 120 * k, 0.28, '#ff9b4a', '#ffb070');
  // The kettle: blue enamel, its spout and its handle.
  const kx = x + 53 * k;
  const ky = y - 120 * k;
  g.fillStyle = '#7d8fb3';
  g.beginPath();
  g.ellipse(kx, ky - 26 * k, 34 * k, 26 * k, 0, Math.PI, 0);
  g.lineTo(kx + 34 * k, ky);
  g.lineTo(kx - 34 * k, ky);
  g.closePath();
  g.fill();
  g.beginPath();
  g.moveTo(kx - 30 * k, ky - 22 * k);
  g.lineTo(kx - 58 * k, ky - 44 * k);
  g.lineTo(kx - 62 * k, ky - 38 * k);
  g.lineTo(kx - 30 * k, ky - 8 * k);
  g.closePath();
  g.fill();
  g.fillStyle = '#1d1a26';
  g.beginPath();
  g.arc(kx, ky - 46 * k, 22 * k, Math.PI * 1.1, Math.PI * 1.9);
  g.arc(kx, ky - 46 * k, 16 * k, Math.PI * 1.9, Math.PI * 1.1, true);
  g.closePath();
  g.fill();
}

/** The table in the room: its top (wider at the front), its front edge and its legs, the mugs on it. */
function hutTable(g: G, x0: number, x1: number, back: number, front: number, legs: number): void {
  const inset = 22;
  g.fillStyle = '#3d2a2c';
  for (const lx of [x0 + 18, x1 - 30]) g.fillRect(lx, front, 12, legs - front);
  g.fillStyle = '#7a5548';
  g.beginPath();
  g.moveTo(x0 + inset, back);
  g.lineTo(x1 - inset, back);
  g.lineTo(x1, front);
  g.lineTo(x0, front);
  g.closePath();
  g.fill();
  g.fillStyle = '#553a36';
  g.fillRect(x0, front, x1 - x0, 16);
}

/** One keeper of KEEPERS in the hut, turned (Turn), feet (or seat) at (x, y), `s` px per drawing unit. */
const hutKeeper = (g: G, who: number, x: number, y: number, s: number, turn: Turn) => drawTurned(g, x, y, s, KEEPERS[who].look, turn);

/** The keepers' hut inside, flat on the stage: its warm boards under the lamp; the big pane onto the road, the world
 *  dark and in full colour through it with the board's far face big in it, rime only in its lights' corners; and, in
 *  the room, the four keepers at their posts in depth with their tea (no wrenches): one standing at the pane, two
 *  seated at the table, one by the stove and its kettle in profile. `close` (VIEW.boardClose) frames the board through
 *  the pane with the window keeper in the near foreground. */
export function drawHutInside(g: G, s: Mile, o: HutLook): void {
  const up = clamp(o.up ?? 0);
  const glance = clamp(o.glance ?? 0);
  // The window keeper's look: out at the road, or up at the board (on a glance, or with everyone).
  const look = Math.max(glance, up);
  const window: Turn = { body: Math.PI - 0.55, head: lerp(Math.PI - 0.2, Math.PI / 2 + 0.2, easeInOut(look)), up: lerp(0.12, 0.95, easeInOut(look)) };
  if (o.close) {
    const f = HUT_IN.close;
    hutRoom(g, 600, 1000);
    hutPane(g, s, o, f);
    drawMug(g, f.mullion, f.pane.y1, 3.2);
    hutKeeper(g, 3, f.keeper.x, f.keeper.y, f.keeper.s, window);
    return;
  }
  // The room, far to near, four heights and turns: the window keeper standing at the glass under the board, three
  // quarters from behind; the kettle keeper standing by the stove in profile, tending it; then the table, one keeper
  // seated on its far side facing us with their tea, face and glasses whole, and one seated at its near end on a
  // stool, back to us, turned to talk to them. On `up` all four turn to look up at the board.
  const f = HUT_IN.room;
  const ease = easeInOut(up);
  hutRoom(g, 545, 1150);
  hutPane(g, s, o, f);
  hutLamp(g, 1150);
  drawMug(g, f.pane.x0 + 40, f.pane.y1, 2.2);
  hutKeeper(g, 3, f.keeper.x, f.keeper.y, f.keeper.s, window);
  hutStove(g, 1078, 598, 1.0);
  drawMug(g, 1172, 476, 2.0);
  hutKeeper(g, 2, f.others[0].x, f.others[0].y, f.others[0].s, { body: lerp(Math.PI / 2 + 0.06, Math.PI + 0.35, ease), head: lerp(Math.PI / 2 - 0.04, Math.PI + 0.55, ease), up: 0.8 * ease });
  hutKeeper(g, 1, f.others[1].x, f.others[1].y, f.others[1].s, { body: lerp(0.45, Math.PI - 0.45, ease), head: lerp(0.8, Math.PI / 2 + 0.35, ease), up: 0.85 * ease, mug: ease < 0.5 });
  hutTable(g, 380, 840, 578, 612, 690);
  drawMug(g, 452, 600, 2.4);
  const stool = f.others[2].x;
  g.fillStyle = '#3d2a2c';
  g.fillRect(stool - 60, 626, 120, 12);
  g.fillRect(stool - 48, 638, 12, 52);
  g.fillRect(stool + 36, 638, 12, 52);
  hutKeeper(g, 0, f.others[2].x, f.others[2].y, f.others[2].s, { body: Math.PI + 0.35, head: lerp(Math.PI + 0.95, Math.PI / 2 + 0.6, ease), up: lerp(0.05, 0.9, ease) });
}

// --- The notebook page in the hut's window -------------------------------------------------------------------------------

/** The part of Ep 1's page the hut's page shows, drawn at the resolution it's shown at (`k` canvas px per page px). */
let sketch: { k: number; canvas: HTMLCanvasElement } | null = null;

/** The notebook page in the hut's window, laid out on the stage as its shot opens: `crop`, the part of Ep 1's sketch
 *  it shows, `pw` wide with its middle at `at`, a little askew (`tilt`), its top and tape clear below the corner's
 *  stamp; the pane it hangs on (its top off the stage, so the stamp sits on plain pane), the frame `frame` wide round it
 *  and its sill along the foot, the room's wall beyond; `clock`, the clock drawn over the waiting car in the same pen
 *  (Ep 1's kitchen notebook has its road, gate and clock), reading four; `aim`, the car and its clock, which the push
 *  brings to `land` on the stage as it reaches `zoom`. */
const PAGE = {
  crop: { x: 516, y: 382, w: 324, h: 252 },
  pw: 560,
  at: { x: 650, y: 345 },
  tilt: -0.035,
  pane: { x0: 24, x1: 1186, y0: -60, y1: 640 },
  frame: 24,
  clock: { x: 592, y: 432, r: 22 },
  aim: { x: 592, y: 467 },
  land: { x: 560, y: 330 },
  zoom: 1.3,
} as const;

/** The clock on the page, in Ep 1's blue pen in the sketch's units: its face, the quarter marks and its hands at four. */
function sketchClock(g: G): void {
  const { x, y, r } = PAGE.clock;
  g.save();
  g.strokeStyle = '#3d5bb5';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();
  g.beginPath();
  for (let q = 0; q < 4; q++) {
    const [dx, dy] = [Math.sin((q * TAU) / 4), -Math.cos((q * TAU) / 4)];
    g.moveTo(x + dx * r * 0.72, y + dy * r * 0.72);
    g.lineTo(x + dx * r * 0.86, y + dy * r * 0.86);
  }
  const hand = (a: number, len: number) => {
    g.moveTo(x, y);
    g.lineTo(x + Math.sin(a) * len, y - Math.cos(a) * len);
  };
  hand(0, r * 0.62);
  hand((4 / 12) * TAU, r * 0.42);
  g.stroke();
  g.restore();
}

/** Ep 1's notebook page (its drawSketch: the road, the gate and the waiting car in blue pen, with its clock),
 *  yellowed, taped inside the hut's frosted window and seen from the room (PAGE): the night-blue pane behind it, the
 *  frame's sides and its sill in shot with the rime in the pane's lower corners as the window has it, the room's warm
 *  boards beyond. Flat on the stage. `push` is the camera's move in, 0 as the shot opens and 1 once it has landed on
 *  the car and its clock (PAGE.aim at PAGE.land, at PAGE.zoom); past 1 it eases on in about them. */
export function drawHutPage(g: G, s: Mile, push = 0): void {
  const { crop, pw, at, tilt, pane, frame, aim, land, zoom } = PAGE;
  const kp = pw / crop.w;
  const ph = crop.h * kp;
  const onPage = (x: number, y: number) => {
    const [lx, ly] = [(x - crop.x - crop.w / 2) * kp, (y - crop.y - crop.h / 2) * kp];
    return { x: at.x + lx * Math.cos(tilt) - ly * Math.sin(tilt), y: at.y + lx * Math.sin(tilt) + ly * Math.cos(tilt) };
  };
  const z = lerp(1, zoom, Math.max(0, push));
  const a = onPage(aim.x, aim.y);
  const p = clamp(push);
  const k = Math.ceil(kp * z * Math.hypot(g.getTransform().a, g.getTransform().b));
  if (sketch?.k !== k) {
    const canvas = document.createElement('canvas');
    canvas.width = crop.w * k;
    canvas.height = crop.h * k;
    const sg = canvas.getContext('2d')!;
    sg.setTransform(k, 0, 0, k, -crop.x * k, -crop.y * k);
    F1.drawSketch(sg, 1, 1);
    sketchClock(sg);
    sketch = { k, canvas };
  }
  g.save();
  g.translate(lerp(a.x, land.x, p) - a.x * z, lerp(a.y, land.y, p) - a.y * z);
  g.scale(z, z);
  // The room's wall, the night through the glass and the rime in the pane's corners.
  hutRoom(g, H, 1150);
  const sky = g.createLinearGradient(0, pane.y0, 0, pane.y1);
  sky.addColorStop(0, s.top);
  sky.addColorStop(1, mix(s.top, s.mid, 0.7));
  g.fillStyle = sky;
  g.fillRect(pane.x0, pane.y0, pane.x1 - pane.x0, pane.y1 - pane.y0);
  rimeCorners(g, pane.x0, pane.y0, pane.x1, pane.y1, 115, Math.max(s.rime, 0.6), 11, [STAGE_CORNER]);
  // The frame and the sill, the wood the hut's window has.
  g.fillStyle = '#2d2026';
  g.fillRect(pane.x0 - frame - 60, pane.y0 - frame, pane.x1 - pane.x0 + 2 * frame + 60, frame);
  g.fillRect(pane.x0 - frame - 60, pane.y0, frame + 60, pane.y1 - pane.y0);
  g.fillRect(pane.x1, pane.y0, frame, pane.y1 - pane.y0);
  g.fillStyle = '#6a4a44';
  g.fillRect(pane.x0 - frame - 60, pane.y1, pane.x1 - pane.x0 + 2 * frame + 90, 22);
  g.fillStyle = 'rgba(14, 8, 18, 0.4)';
  g.fillRect(pane.x0 - frame - 60, pane.y1 + 22, pane.x1 - pane.x0 + 2 * frame + 90, 8);
  // The page on the glass, yellowed with age; the tape over its top edge, in from its corners.
  g.translate(at.x, at.y);
  g.rotate(tilt);
  g.drawImage(sketch.canvas, -pw / 2, -ph / 2, pw, ph);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = '#ecd29c';
  g.fillRect(-pw / 2, -ph / 2, pw, ph);
  const age = g.createRadialGradient(0, 0, ph * 0.3, 0, 0, pw * 0.62);
  age.addColorStop(0, 'rgba(214, 176, 110, 0)');
  age.addColorStop(1, 'rgba(196, 150, 84, 0.55)');
  g.fillStyle = age;
  g.fillRect(-pw / 2, -ph / 2, pw, ph);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(222, 208, 176, 0.8)';
  for (const [tx, rot] of [[-pw / 2 + 120, -0.07], [pw / 2 - 120, 0.06]] as const) {
    g.save();
    g.translate(tx, -ph / 2);
    g.rotate(rot);
    g.fillRect(-40, -13, 80, 26);
    g.restore();
  }
  g.restore();
}
