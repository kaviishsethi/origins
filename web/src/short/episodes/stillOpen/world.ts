// Ep 7, Still Open: its world. Where Solana's road began, on Ep 1's coast, six years on and in its own winter. We look
// along the road's first mile, its five lanes (Ep 6's) running to the horizon through the steel gantry that took the
// place of the gate Ep 1's guards kept: the sea a flat sliver beyond the sea wall on the left, the city lit on its bluff
// on the right, no promenade and no beach (Ep 4 had those). A median splits the two lanes running toward us from the
// three running away; the sun comes up at the road's far end.
//
// On the gantry hang Ep 1's little BETA plaque, weathered, on its two chains from a bracket held by four bolts (over the
// median, so it can come straight down to a keeper standing there), and the keepers' flip board, DAYS WITHOUT A STOP,
// four flaps whose digits are gold because they're lit. Ep 1's keepers keep a hut beyond the gantry's city-side leg,
// its window toward the gantry, with a lever in it (Ep 2's). The light: frost blue and slate at night, sodium-amber
// street lamps and the city's warm windows; December's hard frost under a clear black sky, rime on the roofs, the sea
// wall and the hut's window, never on the road or the gantry (in this run a frozen road means a halt); the blue hour
// before sunrise, then the sun's first rim.
//
// The world is built in metres and seen through a small perspective camera (Camera), so the film can look along the
// road, pull back down it, look at the gantry three-quarter from the shoulder or stand low in front of the keepers, all
// on one geometry. x runs across the road (the sea's side negative, the city's positive), y up from the road, z along
// it (positive toward the horizon of the main view: 'far'; negative, 'near'); the gantry stands across z = 0. The
// camera keeps verticals vertical: it never tilts, and `hz` (a shift lens) puts the horizon anywhere on the stage.
//
// Draw drawBackdrop (sky, sea, city, bluff, sea wall, the road, its paint and its lamps' pools), then drawStreet with
// everything standing on it (lamp posts, the gantry and what hangs on it, the hut, traffic, keepers), which sorts them far
// to near; drain() greys a halt, as Ep 1's did. Two scenes are drawn flat on the stage instead: the keepers' hut inside
// (drawHutInside) and Ep 1's kitchen of 2017 (drawKitchen). Type (BETA, DAYS WITHOUT A STOP, the count, WESTERN UNION)
// shows only at 22 px or more on the 1280x720 stage and only while its whole box is on it, so nothing is read cut.

import { clamp, easeInOut, easeOut, hash, lerp, setFont } from '../../engine/kit.ts';
import { drawGlow, drawLightGlow, drawLightShapes, withAlpha } from '../../history/toon.ts';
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
  /** December's rime, 0..1 (only ever on roofs, the sea wall and the hut's window), and its colour. */
  rime: number;
  frost: string;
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
  rime: 0, frost: '#dce8fb', shade: '#060a22', dim: 0.2, hour: 21.6, young: 0,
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
  rime: 0.45, frost: '#e6eefc', shade: '#121a3e', dim: 0.1, hour: 6.5, young: 0,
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
  rime: 0, frost: '#e6eefc', shade: '#3a4560', dim: 0, hour: 15.7, young: 0,
};

const LIGHTS: readonly Mile[] = [NIGHT, FROST, BLUE, RIM, DAY];
/** The moments, as points `mileAt` takes: November's night (the hook, the stops, the thousand days, the sign),
 *  December's frost, the blue hour, the sun's first rim, and Ep 6's October afternoon (`day`, Ep 6's close only). */
export const LIGHT = { night: 0, frost: 1, blue: 2, day: 4 } as const;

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
 *  horizon's height. Level, it keeps verticals vertical; only the hook looks down, by `pitch` (radians, 0 unless set),
 *  and then `hz` is where its line of sight meets the stage. */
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

/** Traces a polygon of world points as a path on the stage, cut to what's in front of the camera; false if none is. */
function trace(g: G, c: Camera, pts: readonly V3[]): boolean {
  const cs = clipNear(pts.map((p) => toCam(c, p[0], p[1], p[2])));
  if (cs.length < 3) return false;
  g.beginPath();
  cs.forEach((p, i) => {
    const s = stageOf(c, p);
    if (i) g.lineTo(s.x, s.y);
    else g.moveTo(s.x, s.y);
  });
  g.closePath();
  return true;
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
 *  drawing's y. Exact in perspective (the camera never tilts, so the plane's verticals stay vertical: it is mapped in
 *  thin vertical slices), for long things seen at a slant, such as a van's side. */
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
 *  soft dark halo when `halo`, or glowing `glowC` when it is light. */
function planeText(g: G, s: string, x: number, y: number, size: number, color: string, weight: number, halo = false, glowC?: string): void {
  setFont(g, size, weight, 0);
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
/** The warm lights' colours: amber headlamps and street lamps (dimmer than the board's gold digits), red tail lamps. */
const AMBER = { lens: '#f2a858', tint: '#ffb45e', base: '#ffb347' } as const;
const RED = { lens: '#b8323f', brake: '#ff3b30', tint: '#ff4436', base: '#ff6a4a' } as const;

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
 *  `floor`, its roof at `h`), its window toward the gantry level with the board, its door at the base toward the road. */
export const HUT = { x0: 13.8, x1: 17.0, z0: 6.0, z1: 9.6, floor: 4.2, h: 7.0 } as const;
/** The hut's window on its face toward the gantry (metres). */
const HUT_PANE = { x0: 14.1, x1: 16.7, y0: 5.0, y1: 6.4 } as const;
/** The street lamps: one on each verge every 30 m, but none on the sea's within 50 m of the tower, which stands in
 *  their row (so none stands between it and Ep 6's cameras). */
export const LAMP_Z = Array.from({ length: 35 }, (_, i) => -645 + 30 * i);
export const LAMP_X = [-11.1, 13.9] as const;
const lampHere = (x: number, z: number) => x > 0 || Math.abs(z - TOWER.z) > 50;
/** The lamps' arms reach this far over the road, at this height. */
const LAMP = { arm: 2.4, y: 9.2 } as const;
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

const STARS = Array.from({ length: 420 }, (_, i) => ({
  b: lerp(-1.5, 1.5, hash(i * 5 + 1)),
  a: lerp(0.03, 0.75, hash(i * 5 + 2) ** 0.7),
  r: lerp(0.5, 1.5, hash(i * 5 + 3) ** 3),
  k: lerp(0.35, 1, hash(i * 5 + 4)),
}));
/** Where the sun comes up: at the road's far end. */
const SUN_B = 0;

/** The sky: its gradient, the stars and the glow before sunrise (the sun's first rim is drawSunRim). */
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
      g.fillStyle = withAlpha('#eef2ff', s.stars * st.k * clamp((hy - 30 - p.y) / 120));
      g.beginPath();
      g.arc(p.x, p.y, st.r, 0, TAU);
      g.fill();
    }
  }
  if (s.dawn > 0.01) {
    const p = skyAt(c, SUN_B, 0);
    if (p) {
      g.save();
      g.translate(p.x, hy);
      g.scale(3.2, 1);
      const r = 260;
      const glow = g.createRadialGradient(0, 0, 0, 0, 0, r);
      glow.addColorStop(0, withAlpha(s.dawnC, 0.75 * s.dawn));
      glow.addColorStop(0.45, withAlpha(s.dawnC, 0.28 * s.dawn));
      glow.addColorStop(1, withAlpha(s.dawnC, 0));
      g.fillStyle = glow;
      g.fillRect(-r, -r, 2 * r, r);
      g.restore();
    }
  }
}

/** The sun's first rim on the horizon at the road's end, `sunrise` 0..1 of it showing: small and pale, so the keepers'
 *  lamps stay the brightest gold in frame. Drawn over the sea and the land, under everything standing on the road. */
function drawSunRim(g: G, s: Mile, c: Camera): void {
  if (s.sunrise <= 0.01) return;
  const p = skyAt(c, SUN_B, 0);
  if (!p) return;
  const r = 0.032 * c.f;
  drawGlow(g, '#ffd9b0', p.x, c.hz - 2, r * 4, 0.3 * s.sunrise);
  g.save();
  g.beginPath();
  g.rect(p.x - r * 2, c.hz - r * 2, r * 4, r * 2);
  g.clip();
  g.fillStyle = withAlpha('#fff3df', s.sunrise);
  g.beginPath();
  g.arc(p.x, c.hz + r * (1 - 0.55 * s.sunrise), r, 0, TAU);
  g.fill();
  g.restore();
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

/** A face of a building with its windows: lit ones warm, the rest dark. */
function drawBlockFace(g: G, s: Mile, c: Camera, o: V3, u: V3, wide: number, h: number, seed: number, face: string): void {
  const pts: V3[] = [o, [o[0] + u[0] * wide, o[1], o[2] + u[2] * wide], [o[0] + u[0] * wide, o[1] + h, o[2] + u[2] * wide], [o[0], o[1] + h, o[2]]];
  fill(g, c, pts, face);
  const px = pxPerM(c, o[0] + (u[0] * wide) / 2, o[1] + h / 2, o[2] + (u[2] * wide) / 2);
  if (px < 1.2) return;
  onPlane(g, c, [o[0], o[1] + h, o[2]], u, [0, -1, 0], () => {
    const cols = Math.floor((wide - 1.2) / 2.6);
    const rows = Math.floor((h - 1.4) / 3.1);
    for (let r = 0; r < rows; r++) {
      for (let k = 0; k < cols; k++) {
        const on = hash(seed * 31 + r * 7 + k * 3) < s.windows * (1 - 0.55 * clamp(s.young));
        g.fillStyle = on ? s.window : withAlpha(s.shade, 0.35);
        g.fillRect(1.2 + k * 2.6, 1.4 + r * 3.1, 1.3, 1.6);
      }
    }
  });
}

/** Everything behind the road's furniture: sky, sea, the headland on the sea's horizon, the city on its bluff, the sea
 *  wall, the verges and the road with its paint, the median and the lamps' pools of light. */
export function drawBackdrop(g: G, s: Mile, c: Camera): void {
  drawSky(g, s, c);
  // The sea, one flat colour under the horizon (the land and the wall cover all but its band).
  const hy = Math.max(0, horizonY(c));
  g.fillStyle = s.sea;
  g.fillRect(0, hy, W, H - hy);
  // Ep 1's headland, low on the sea's horizon.
  fill(g, c, [[-2400, COAST.sea, 2600], [-2100, 30, 2600], [-1700, 52, 2600], [-1250, 38, 2600], [-900, 12, 2600], [-700, COAST.sea, 2600]], lit(s, s.far));
  // The bluff and the city on it, far to near.
  fill(g, c, [[COAST.bluffEdge, COAST.bluffH, FAR], [600, COAST.bluffH, FAR], [600, COAST.bluffH, -FAR], [COAST.bluffEdge, COAST.bluffH, -FAR]], lit(s, s.bluff));
  // The younger city was darker.
  const older = (col: string) => mix(col, s.shade, 0.35 * clamp(s.young));
  const blocks = CITY.filter((b) => toCam(c, (b.x0 + b.x1) / 2, 0, (b.z0 + b.z1) / 2).d > 4).sort((a, b) => b.z0 - a.z0);
  for (const b of blocks) {
    const y0 = COAST.bluffH;
    box(g, c, { x0: b.x0, x1: b.x1, y0, y1: y0 + b.h, z0: b.z0, z1: b.z1 }, (f) => (f === 'top' ? older(lit(s, mix(s.city, s.rime > 0 ? s.frost : s.city, 0.55 * s.rime))) : null));
    if (c.x < b.x0) drawBlockFace(g, s, c, [b.x0, y0, b.z1], [0, 0, -1], b.z1 - b.z0, b.h, b.seed, older(lit(s, s.city)));
    if (c.z < b.z0) drawBlockFace(g, s, c, [b.x0, y0, b.z0], [1, 0, 0], b.x1 - b.x0, b.h, b.seed + 5, older(lit(s, s.cityLo)));
  }
  fill(g, c, [[COAST.bluffFoot, 0, FAR], [COAST.bluffEdge, COAST.bluffH, FAR], [COAST.bluffEdge, COAST.bluffH, -FAR], [COAST.bluffFoot, 0, -FAR]], lit(s, s.bluffLo));
  // The verges.
  const e = edgesOf(s);
  fill(g, c, [[e.cityEdge, 0, FAR], [COAST.bluffFoot, 0, FAR], [COAST.bluffFoot, 0, -FAR], [e.cityEdge, 0, -FAR]], lit(s, s.ground));
  fill(g, c, [[COAST.wall, 0, FAR], [e.seaEdge, 0, FAR], [e.seaEdge, 0, -FAR], [COAST.wall, 0, -FAR]], lit(s, s.ground));
  // The sea wall: its face to the road, its coping and, in a frost, the rime on it.
  const wt = COAST.wallTop;
  fill(g, c, [[COAST.wall, 0, FAR], [COAST.wall, wt, FAR], [COAST.wall, wt, -FAR], [COAST.wall, 0, -FAR]], lit(s, s.wall));
  fill(g, c, [[COAST.wall, 0, FAR], [COAST.wall, 0.5, FAR], [COAST.wall, 0.5, -FAR], [COAST.wall, 0, -FAR]], lit(s, s.wallLo));
  if (c.y > wt) fill(g, c, [[COAST.wall - COAST.wallThick, wt, FAR], [COAST.wall, wt, FAR], [COAST.wall, wt, -FAR], [COAST.wall - COAST.wallThick, wt, -FAR]], lit(s, mix(s.wallTop, s.frost, 0.8 * s.rime)));
  if (s.rime > 0.01) fill(g, c, [[COAST.wall, wt - 0.35, FAR], [COAST.wall, wt, FAR], [COAST.wall, wt, -FAR], [COAST.wall, wt - 0.35, -FAR]], lit(s, mix(s.wall, s.frost, 0.55 * s.rime)));
  drawRoad(g, s, c);
  drawSunRim(g, s, c);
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

/** The road: asphalt, the shoulders, the raised median, the lane paint (muted, solid: no dashes) and the lamps' pools.
 *  It stays dry in every light: in this run a frozen road means a halt. */
function drawRoad(g: G, s: Mile, c: Camera): void {
  const e = edgesOf(s);
  fill(g, c, strip(e.seaEdge, e.cityEdge, 0), s.asphalt);
  const shoulder = mix(s.asphalt, s.ground, 0.35);
  fill(g, c, strip(e.seaEdge, e.seaLine, 0), shoulder);
  fill(g, c, strip(e.cityLine, e.cityEdge, 0), shoulder);
  // The lamps' pools, flat on the road.
  if (s.lamps > 0.01) {
    for (const z of LAMP_Z) {
      for (const lx of LAMP_X) {
        if (!lampHere(lx, z)) continue;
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
 *  long): its middle (`x`, `z`), its roof's peak (`h`), and its stamp arm, hinged `armY` up on the shaft's road side and
 *  `armLen` long, out over the two lanes running toward the near end with the stamp over the nearer one. */
export const TOWER = { x: -11.4, z: -30, h: 428 * 0.045, armY: 110 * 0.045, armLen: 6.6 } as const;
/** Ep 1's px in metres, and the tower's parts in them (Ep 1's drawTower: heights up from its foot). */
const TP = 0.045;
const TW = {
  shaft: 36 * TP, shaftTop: 294 * TP, head: 46 * TP, head0: 290 * TP, head1: 364 * TP, roof: 54 * TP, roof0: 362 * TP,
  face: 324 * TP, faceR: 30 * TP, slots: [250, 198, 146, 94].map((y) => y * TP), slot: { w: 14 * TP, h: 28 * TP },
  arm: 14 * TP, deep: 0.5, stamp: 14 * TP,
} as const;

/** The arm's frame, `arm` 0..1 (1 out over the lanes, 0 folded up against the shaft): its hinge at the top of its root,
 *  `a` along it outward, `b` across it from its top edge (down while it's out, away from the shaft once folded). */
function armFrame(arm: number): { o: V3; a: V3; b: V3 } {
  const k = clamp(arm);
  const th = (Math.PI / 2) * (1 - k * k * (3 - 2 * k));
  return { o: [TOWER.x + TW.shaft, TOWER.armY, TOWER.z], a: [Math.cos(th), Math.sin(th), 0], b: [Math.sin(th), -Math.cos(th), 0] };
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
  // The roof: a pyramid, its faces toward the ends of the road red, its sides in shade.
  const r = TW.roof;
  const apex: V3 = [x, TOWER.h, z];
  const base = (sx: number, sz: number): V3 => [x + sx * r, TW.roof0, z + sz * r];
  for (const [p, q, n, col] of [
    [base(-1, -1), base(1, -1), [0, r, -(TOWER.h - TW.roof0)], '#cf5f4b'],
    [base(1, 1), base(-1, 1), [0, r, TOWER.h - TW.roof0], '#cf5f4b'],
    [base(-1, 1), base(-1, -1), [-(TOWER.h - TW.roof0), r, 0], '#a8483a'],
    [base(1, -1), base(1, 1), [TOWER.h - TW.roof0, r, 0], '#a8483a'],
  ] as [V3, V3, V3, string][]) {
    const seen = (c.x - p[0]) * n[0] + (c.y - p[1]) * n[1] + (c.z - p[2]) * n[2] > 0;
    if (seen) fill(g, c, [p, q, apex], lit(s, col));
  }
  // The face toward the camera, and its light.
  const fz = front ? z - TW.head - 0.01 : z + TW.head + 0.01;
  const hours = s.hour + t / 3600;
  const seconds = (((s.hour * 3600 + t) % 60) + 60) % 60;
  if (glow > 0.02) {
    const p = project(c, x, TW.face, fz);
    if (p.d > NEAR) drawLightGlow(g, p.x, p.y, (c.f / p.d) * TW.faceR * 3.2, 0.45 * glow);
  }
  onPlane(g, c, [x, TW.face, fz], [front ? 1 : -1, 0, 0], [0, -1, 0], () =>
    F1.clockFace(g, 0, 0, TW.faceR, hours, seconds, glow, lit(s, '#8c5a4e'), lit(s, '#f6ead6')),
  );
}

/** The stamp arm, `arm` 0..1 (see armFrame), Ep 1's bar with its bolts and its rubber stamp at rest under the end. */
function drawTowerArm(g: G, s: Mile, c: Camera, arm: number): void {
  const { o, a, b } = armFrame(arm);
  const L = TOWER.armLen;
  const d = TW.deep / 2;
  const at = (u: number, v: number, dz: number): V3 => [o[0] + a[0] * u + b[0] * v, o[1] + a[1] * u + b[1] * v, o[2] + dz];
  // Its long faces and its end, where they face the camera.
  const facing = (p: V3, n: V3) => (c.x - p[0]) * n[0] + (c.y - p[1]) * n[1] + (c.z - p[2]) * n[2] > 0;
  const top = at(0, 0, 0);
  if (facing(top, [-b[0], -b[1], 0])) fill(g, c, [at(0, 0, -d), at(L, 0, -d), at(L, 0, d), at(0, 0, d)], lit(s, '#e6d4bf'));
  const under = at(0, TW.arm, 0);
  if (facing(under, b)) fill(g, c, [at(0, TW.arm, -d), at(L, TW.arm, -d), at(L, TW.arm, d), at(0, TW.arm, d)], lit(s, '#a8917b'));
  if (facing(at(L, 0, 0), a)) fill(g, c, [at(L, 0, -d), at(L, TW.arm, -d), at(L, TW.arm, d), at(L, 0, d)], lit(s, '#b79f88'));
  const front = c.z < TOWER.z;
  const oz = front ? -d - 0.01 : d + 0.01;
  onPlane(g, c, at(0, 0, oz), a, b, () => {
    g.fillStyle = lit(s, '#d9c3aa');
    g.fillRect(0, 0, L, 12 * TP);
    g.fillStyle = lit(s, '#b79f88');
    g.fillRect(0, 10 * TP, L, 4 * TP);
    g.fillStyle = lit(s, '#c7b098');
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
 *  rope, 1 down at the hands of a keeper standing under it) and `gone` (taken away: only its bracket's clean patch and
 *  the four empty bolt holes are left on the beam). */
export interface PlaqueLook {
  swing?: number;
  drop?: number;
  gone?: boolean;
}

/** The flip board's state: the `count` it shows; while `flip` runs 0..1 its flaps turn over from `from` to `count`. */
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

/** The beam across the road, the walkway's railing on it, and the bracket's patch where the plaque was. */
function drawBeam(g: G, s: Mile, c: Camera, plaque: PlaqueLook): void {
  const x0 = GANTRY.seaLeg - GANTRY.leg / 2;
  const x1 = GANTRY.cityLeg + GANTRY.leg / 2;
  const { y0, y1, z0, z1 } = GANTRY;
  box(g, c, { x0, x1, y0, y1, z0, z1 }, (f) => (f === 'bottom' ? lit(s, s.steelLo) : f === 'top' ? lit(s, s.steel) : f === 'near' || f === 'far' ? lit(s, s.steel) : lit(s, s.steelLo)));
  // Its panels' seams and its lower lip, flat and dark.
  if (c.z < z0) {
    for (let x = x0 + 2.4; x < x1 - 1; x += 2.4) fill(g, c, [[x - 0.05, y0, z0 - 0.01], [x + 0.05, y0, z0 - 0.01], [x + 0.05, y1, z0 - 0.01], [x - 0.05, y1, z0 - 0.01]], withAlpha(s.shade, 0.25));
    fill(g, c, [[x0, y0, z0 - 0.01], [x1, y0, z0 - 0.01], [x1, y0 + 0.22, z0 - 0.01], [x0, y0 + 0.22, z0 - 0.01]], withAlpha(s.shade, 0.3));
  }
  // Once the plaque is unbolted: its bracket's patch, cleaner than the weathered beam, and the four empty holes.
  if (c.z < z0 && ((plaque.drop ?? 0) > 0 || plaque.gone)) {
    const hw = BRACKET.w / 2;
    fill(g, c, [[-hw, BRACKET.y0, z0 - 0.015], [hw, BRACKET.y0, z0 - 0.015], [hw, BRACKET.y1, z0 - 0.015], [-hw, BRACKET.y1, z0 - 0.015]], lit(s, mix(s.steel, '#9aa6c6', 0.32)));
    onPlane(g, c, [0, BRACKET.boltY, z0 - 0.02], [1, 0, 0], [0, -1, 0], () => {
      for (const bx of BRACKET.bolts) {
        g.fillStyle = '#070a1c';
        g.beginPath();
        g.arc(bx, 0, 0.085, 0, TAU);
        g.fill();
      }
    });
  }
}

/** The walkway's railing along the beam's near edge: dark posts and rails (keepers up there stand behind it). */
function drawRailing(g: G, s: Mile, c: Camera): void {
  const x0 = GANTRY.seaLeg - GANTRY.leg / 2;
  const x1 = GANTRY.cityLeg + GANTRY.leg / 2;
  const { y1 } = GANTRY;
  const rail = lit(s, s.steelLo);
  const rz = GANTRY.z0 + 0.06;
  for (const ry of [y1 + 0.5, y1 + 1.0]) fill(g, c, [[x0, ry - 0.05, rz], [x1, ry - 0.05, rz], [x1, ry + 0.05, rz], [x0, ry + 0.05, rz]], rail);
  for (let x = x0 + 0.1; x <= x1; x += 1.6) fill(g, c, [[x - 0.05, y1, rz], [x + 0.05, y1, rz], [x + 0.05, y1 + 1.0, rz], [x - 0.05, y1 + 1.0, rz]], rail);
}

/** The plaque on its bracket and chains, drawn in the bracket's plane (metres, y down from the bracket's top middle);
 *  `front` is the face toward the near end, the one with the bolts. */
function plaqueArt(g: G, s: Mile, swing: number, bolted: boolean, front = true): void {
  const { w, h, chain } = PLAQUE;
  const bw = BRACKET.w;
  const bh = BRACKET.y1 - BRACKET.y0;
  // The bracket and its bolts.
  g.fillStyle = lit(s, '#3a4360');
  g.beginPath();
  g.roundRect(-bw / 2, 0, bw, bh, 0.05);
  g.fill();
  g.fillStyle = withAlpha(s.shade, 0.35);
  g.fillRect(-bw / 2, bh - 0.05, bw, 0.05);
  if (bolted && front) {
    for (const bx of BRACKET.bolts) {
      g.fillStyle = lit(s, '#7d88a8');
      g.beginPath();
      g.arc(bx, BRACKET.y1 - BRACKET.boltY, 0.07, 0, TAU);
      g.fill();
      g.fillStyle = withAlpha(s.shade, 0.4);
      g.beginPath();
      g.arc(bx + 0.015, BRACKET.y1 - BRACKET.boltY + 0.02, 0.035, 0, TAU);
      g.fill();
    }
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
  const u = w / 88;
  g.fillStyle = lit(s, '#5b4a54');
  g.beginPath();
  g.roundRect(-w / 2 - 2 * u, chain - 2 * u, w + 4 * u, h + 4 * u, 7 * u);
  g.fill();
  const weather = 1 - clamp(s.young);
  g.fillStyle = lit(s, mix('#f7eedc', '#efe0c8', weather));
  g.beginPath();
  g.roundRect(-w / 2, chain, w, h, 6 * u);
  g.fill();
  // Six years of weather (none on it when it was new): stains in the corners, a rust run under each chain's eye, a
  // chipped corner.
  g.save();
  g.globalAlpha *= weather;
  g.beginPath();
  g.roundRect(-w / 2, chain, w, h, 6 * u);
  g.clip();
  g.fillStyle = withAlpha(lit(s, '#a8885e'), 0.4);
  g.beginPath();
  g.ellipse(-w / 2, chain + h, 0.4, 0.22, 0, 0, TAU);
  g.ellipse(w / 2, chain + h * 0.15, 0.25, 0.19, 0, 0, TAU);
  g.fill();
  g.fillStyle = withAlpha(lit(s, '#9a6a44'), 0.42);
  for (const sx of [-cx, cx]) {
    g.beginPath();
    g.moveTo(sx - 0.045, chain);
    g.quadraticCurveTo(sx - 0.02, chain + 0.27, sx + 0.01, chain + 0.42);
    g.quadraticCurveTo(sx + 0.045, chain + 0.22, sx + 0.055, chain);
    g.closePath();
    g.fill();
  }
  g.restore();
  if (weather > 0.5) {
    g.fillStyle = lit(s, '#5b4a54');
    g.beginPath();
    g.moveTo(w / 2 - 0.19, chain + h);
    g.lineTo(w / 2, chain + h - 0.13);
    g.lineTo(w / 2, chain + h);
    g.closePath();
    g.fill();
  }
  planeText(g, 'BETA', 0, chain + h / 2 + 8 * u, 24 * u, lit(s, '#3a2230'), 800);
  g.restore();
}

/** The plaque, bolted up or lowered on its rope. */
function drawPlaque(g: G, s: Mile, c: Camera, plaque: PlaqueLook): void {
  if (plaque.gone) return;
  const drop = clamp(plaque.drop ?? 0);
  const front = c.z < PLAQUE.z;
  onPlane(g, c, [0, bracketTop(drop), PLAQUE.z], [front ? 1 : -1, 0, 0], [0, -1, 0], () => plaqueArt(g, s, (front ? 1 : -1) * (plaque.swing ?? 0), drop === 0, front));
}

/** One flap's digit, in the tile's units. */
function flapDigit(g: G, ch: string, w: number, h: number, size: number): void {
  if (ch !== ' ') planeText(g, ch, w / 2, h / 2 + size * 0.37, size, '#ffc145', 800, false, 'rgba(255, 170, 40, 0.9)');
}

/** One split flap w x h at the drawing's origin, turning `p` 0..1 from `from` to `to`. */
function drawFlap(g: G, s: Mile, from: string, to: string, p: number, w: number, h: number, size: number): void {
  const tile = lit(s, '#11162b');
  const half = (top: boolean, ch: string, k = 1) => {
    g.save();
    g.translate(0, h / 2);
    g.scale(1, k);
    g.translate(0, -h / 2);
    g.beginPath();
    g.rect(0, top ? 0 : h / 2, w, h / 2);
    g.clip();
    g.fillStyle = tile;
    g.beginPath();
    g.roundRect(0, 0, w, h, 0.08);
    g.fill();
    if (k > 0.25) flapDigit(g, ch, w, h, size);
    g.restore();
  };
  const turning = from !== to && p > 0 && p < 1;
  half(true, p >= 1 || turning ? to : from);
  half(false, p >= 1 ? to : from);
  if (turning) {
    if (p < 0.5) half(true, from, Math.cos(p * Math.PI));
    else half(false, to, -Math.cos(p * Math.PI));
  }
  g.fillStyle = '#04060f';
  g.fillRect(0, h / 2 - 0.02, w, 0.04);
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
  planeText(g, 'DAYS WITHOUT', bw / 2, 0.55, 0.47, cream, 800);
  planeText(g, 'A STOP', bw / 2, 1.07, 0.47, cream, 800);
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

/** Rime on a pane, in its corners only: flat pale patches in two tones (no lines, no glints), each corner's own reach
 *  about `size`, `a` 0..1 how thick; the pane x0..x1 by y0..y1 in the drawing's units. */
function rimeCorners(g: G, x0: number, y0: number, x1: number, y1: number, size: number, a: number, color: string, seed = 1): void {
  if (a <= 0.01) return;
  g.save();
  g.beginPath();
  g.rect(x0, y0, x1 - x0, y1 - y0);
  g.clip();
  const corners = [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]] as const;
  corners.forEach(([cx, cy, sx, sy], i) => {
    // The lower corners gather more of it.
    const k = size * lerp(0.7, 1.1, hash(seed * 17 + i)) * (sy < 0 ? 1.15 : 0.9) * lerp(0.45, 1, a);
    for (const [layer, alpha, scale] of [[0, 0.5, 1], [1, 0.75, 0.6]] as const) {
      g.fillStyle = withAlpha(color, alpha * clamp(a * 1.4));
      g.beginPath();
      g.moveTo(cx + k * scale * 0.62, cy);
      g.arc(cx, cy, k * scale * 0.62, 0, TAU);
      for (let j = 0; j < 5; j++) {
        const ang = (j / 4) * (Math.PI / 2);
        const r = k * scale * lerp(0.2, 0.34, hash(seed * 31 + i * 7 + j + layer * 3));
        const dist = k * scale * lerp(0.55, 0.78, hash(seed * 13 + i * 5 + j + layer));
        const px = cx + sx * Math.cos(ang) * dist;
        const py = cy + sy * Math.sin(ang) * dist;
        g.moveTo(px + r, py);
        g.arc(px, py, r, 0, TAU);
      }
      g.fill();
    }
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
  rimeCorners(g, 0, 0, w, h, 0.42, s.rime, s.frost, 3);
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
  box(g, c, { x0: cab.x0 - 0.3, x1: cab.x1 + 0.3, y0: h, y1: h + 0.22, z0: cab.z0 - 0.3, z1: cab.z1 + 0.3 }, (f) => (f === 'top' ? lit(s, mix(s.roof, s.frost, 0.9 * s.rime)) : f === 'bottom' ? lit(s, mix(s.roof, s.shade, 0.4)) : lit(s, s.roof)));
}

// --- The traffic ---------------------------------------------------------------------------------------------------------

/** What drives on the road: anyone's car, or one of the run's own vehicles (Ep 3's grey bot box, Ep 4's pink trader's
 *  car, Ep 5's armoured van, Ep 6's WESTERN UNION van with its crates of digital dollars). */
export type Kind = 'car' | 'trader' | 'bot' | 'armored' | 'union';

/** One vehicle: its kind, its lane (0..4, LANES; it runs LANE_DIR's way), where its middle is along the road, its paint
 *  and driver (cars) and its brake lights, 0..1. It's drawn from the front and the rear only, as the series' traffic
 *  is seen end-on: its side is a plain shaded face, and from above (the hook) its roof. */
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
/** The traffic's paint: the series' cars, never gold (gold is only light here). */
export const CAR_COLORS = ['#d9645a', '#4fa69a', '#5b7fd6', '#8a6fd1', '#d8d2c4', '#6c7896', '#e07a9a', '#47a3c9'] as const;
const SKINS = ['#f1c9a5', '#e0a878', '#8d5a3b', '#c68e62', '#5e3a28'] as const;

/** The end of a vehicle facing the camera (its front or its rear), in its plane: metres across from its middle, y down
 *  from the road. */
function vehicleEnd(g: G, s: Mile, v: Vehicle, front: boolean): void {
  const kind = v.kind ?? 'car';
  const sp = SPEC[kind];
  const hw = sp.wide / 2;
  const paint = kind === 'trader' ? TRADER.color : kind === 'bot' ? '#8a92a5' : kind === 'armored' ? '#4b5a56' : kind === 'union' ? '#f4ead6' : (v.color ?? CAR_COLORS[0]);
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
        // Unlit by day, a pale glass; after dark, amber.
        g.fillStyle = mix(lit(s, '#c9d1dc'), AMBER.lens, s.lit);
        g.beginPath();
        g.arc(x, y, 0.15, 0, TAU);
        g.fill();
      } else {
        g.fillStyle = mix(RED.lens, RED.brake, clamp(brake));
        g.beginPath();
        g.roundRect(x - 0.12, y - 0.16, 0.24, 0.32, 0.06);
        g.fill();
      }
    }
  };
  if (kind === 'car' || kind === 'trader') {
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
  } else {
    const top = kind === 'armored' ? -2.9 : -3.1;
    g.fillStyle = body;
    g.beginPath();
    g.roundRect(-hw, top, sp.wide, -top - 0.3, [0.2, 0.2, 0.15, 0.15]);
    g.fill();
    g.fillStyle = lo;
    g.fillRect(-hw, -0.8, sp.wide, 0.45);
    if (front) {
      g.fillStyle = lit(s, mix(s.glass, '#ffffff', 0.45));
      g.beginPath();
      g.roundRect(-hw + 0.25, top + (kind === 'armored' ? 0.55 : 1.25), sp.wide - 0.5, 0.7, 0.12);
      g.fill();
    } else {
      // The rear doors' seam and, high up, the armoured van's slit windows.
      g.fillStyle = withAlpha(s.shade, 0.35);
      g.fillRect(-0.025, top + 0.2, 0.05, -top - 1.15);
      if (kind === 'armored') {
        g.fillStyle = lit(s, mix(s.glass, '#0b0d24', 0.3));
        g.fillRect(-0.75, top + 0.45, 0.5, 0.22);
        g.fillRect(0.25, top + 0.45, 0.5, 0.22);
      }
    }
    if (kind === 'union') {
      // The crates of digital dollars on its roof, end-on.
      g.fillStyle = lit(s, '#3fb860');
      g.beginPath();
      g.roundRect(-0.7, -4.2, 1.4, 1.1, 0.06);
      g.fill();
      g.fillStyle = withAlpha(s.shade, 0.45);
      g.fillRect(-0.7, -3.72, 1.4, 0.1);
    }
    lights(-1.1, 0.26);
  }
}

/** A vehicle's lights' glow: its headlamps' amber after dark, its tail lamps' red, brighter and wider as it brakes. */
function vehicleGlow(g: G, s: Mile, c: Camera, v: Vehicle, endZ: number, front: boolean): void {
  const sp = SPEC[v.kind ?? 'car'];
  const x = laneX(v.lane);
  const y = v.kind === 'union' || v.kind === 'armored' ? 1.1 : 1.0;
  const brake = clamp(v.brake ?? 0);
  for (const sx of [-1, 1]) {
    const p = project(c, x + sx * (sp.wide / 2 - 0.3), y, endZ);
    if (p.d < NEAR + 0.5) continue;
    const px = c.f / p.d;
    if (front) warmGlow(g, p.x, p.y, px * 1.0, 0.34 * s.lit, AMBER.tint, AMBER.base);
    else warmGlow(g, p.x, p.y, px * lerp(0.55, 1.1, brake), lerp(0.22 * s.lit, 0.7, brake), RED.tint, RED.base);
  }
}

/** A vehicle's paint. */
const paintOf = (v: Vehicle) => {
  const kind = v.kind ?? 'car';
  return kind === 'trader' ? TRADER.color : kind === 'bot' ? '#8a92a5' : kind === 'armored' ? '#4b5a56' : kind === 'union' ? '#f4ead6' : (v.color ?? CAR_COLORS[0]);
};

/** One vehicle, end-on: its shadow, its side toward the camera as a plain shaded face (only its first stretch behind the
 *  end, never wider on the stage than a fifth of the end, so a near car keeps its depth without showing a long slab),
 *  its roof when the camera looks down on it, and the end toward the camera with its lights' glow. */
function drawVehicle(g: G, s: Mile, c: Camera, v: Vehicle): void {
  const kind = v.kind ?? 'car';
  const sp = SPEC[kind];
  const dir = LANE_DIR[clamp(Math.round(v.lane), 0, 4)];
  const x = laneX(v.lane);
  const len = (sp.front - sp.rear) * UNIT;
  const zs = v.z - len / 2;
  const zn = v.z + len / 2;
  const hw = sp.wide / 2;
  const paint = paintOf(v);
  const car = kind === 'car' || kind === 'trader';
  const tall = car ? 1.4 : sp.tall - 0.3;
  fill(g, c, [[x - hw - 0.2, 0.01, zs - 0.25], [x + hw + 0.2, 0.01, zs - 0.25], [x + hw + 0.2, 0.01, zn + 0.25], [x - hw - 0.2, 0.01, zn + 0.25]], 'rgba(6, 4, 24, 0.38)');
  const sideX = c.x > x ? x + hw : x - hw;
  if (Math.abs(c.x - x) > hw + 0.05 && (c.z < zs || c.z > zn)) {
    // From the end the camera sees, back along the side as far as a fifth of that end's width on the stage.
    const [ze, zf] = c.z < zs ? [zs, zn] : [zn, zs];
    const sx = (z: number) => project(c, sideX, 0.3, z).x;
    const endW = Math.abs(project(c, x + hw, 0.3, ze).x - project(c, x - hw, 0.3, ze).x);
    const maxW = 0.2 * endW;
    let zb = zf;
    if (Math.abs(sx(zf) - sx(ze)) > maxW) {
      let [lo, hi] = [0, 1];
      for (let i = 0; i < 12; i++) {
        const m = (lo + hi) / 2;
        if (Math.abs(sx(lerp(ze, zf, m)) - sx(ze)) > maxW) hi = m;
        else lo = m;
      }
      zb = lerp(ze, zf, lo);
    }
    fill(g, c, [[sideX, 0.3, ze], [sideX, 0.3, zb], [sideX, tall, zb], [sideX, tall, ze]], lit(s, mix(paint, '#1a1030', 0.4)));
  }
  if ((c.pitch ?? 0) > 0.3) drawRoof(g, s, c, v, x, zs, zn, tall);
  const nearFront = dir < 0;
  const endArt = (ez: number, ux: number, front: boolean) => {
    const draw = (og: G) => vehicleEnd(og, s, v, front);
    if (c.pitch) onPlane(g, c, [x, 0, ez], [ux, 0, 0], [0, -1, 0], () => draw(g));
    else onWall(g, c, [x, 0, ez], [ux, 0, 0], -hw - 0.4, hw + 0.4, -4.5, 0.2, draw);
  };
  if (c.z < zs) {
    endArt(zs - 0.01, 1, nearFront);
    vehicleGlow(g, s, c, v, zs - 0.05, nearFront);
  } else if (c.z > zn) {
    endArt(zn + 0.01, -1, !nearFront);
    vehicleGlow(g, s, c, v, zn + 0.05, !nearFront);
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
   *  the city), their wrench held down; a lit lamp then throws its beam ahead of them. Unset, they face the camera as
   *  Ep 1 drew them (`face`, `lift`). */
  heading?: number;
  /** With `heading`: 0..1, how far they've turned to look back up at the four bolt holes, their lamp and its beam
   *  swinging round with them. */
  turn?: number;
}

/** The ground's height across the road: the median's top, or the road. */
const groundAt = (x: number) => (x > ROAD.medianSea && x < ROAD.medianCity ? ROAD.kerb : 0);

/** How a keeper is turned when drawn from any side (Ep 1 drew them only facing the camera): `body`, the way their front
 *  faces (radians: 0 toward the camera, π away from it, π/2 toward the stage's right), `head` the way their face turns
 *  (the body's unless set), `up` 0..1 how far they look up, their tea in hand, their wrench (Ep 1's) held down at their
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

/** Where a turned keeper's lamp is, in their drawing's units (Ep 1's: feet at 0, 57 tall), and whether it shows (it
 *  hides behind the hat's dome once they face away). */
function lampOf(turn: Turn): { x: number; y: number; seen: boolean } {
  const ph = turn.head ?? turn.body;
  const a = 0.42 * clamp(turn.up ?? 0) * Math.abs(Math.cos(ph));
  const front = 9.4 * Math.cos(a) - 9 * Math.sin(a);
  const lx = front * Math.sin(ph);
  const ly = -6 - (9.4 * Math.sin(a) + 9 * Math.cos(a));
  const r = headTilt(turn);
  return { x: lx * Math.cos(r) - ly * Math.sin(r), y: -38 + lx * Math.sin(r) + ly * Math.cos(r), seen: front * Math.cos(ph) > -3 };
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
  // The wrench hangs at the side Ep 1 held it, on the far side of the body or the near.
  const wx = (bw + 1) * cb;
  const wrenchNear = -(bw + 1) * sb > -2;
  const wrench = () => {
    g.save();
    g.translate(wx, -13);
    g.rotate(Math.PI + 0.12 * Math.sign(wx || 1));
    g.fillStyle = '#c9cede';
    g.fillRect(-2, -20, 4, 20);
    g.beginPath();
    g.arc(0, -22, 5.5, 0, TAU);
    g.fill();
    g.fillStyle = '#3d5bd8';
    g.fillRect(-2, -30, 4, 7);
    g.restore();
  };
  if (turn.wrench && !wrenchNear) wrench();
  // The head's parts, in the head's frame (its middle at the origin), leaning back as they look up.
  const head = (draw: () => void) => {
    g.save();
    g.translate(0, -38);
    g.rotate(headTilt(turn));
    draw();
    g.restore();
  };
  const bunX = -8 * ch - 5 * sh;
  const bunNear = 8 * sh - 5 * ch > 0;
  const bun = () =>
    head(() => {
      g.fillStyle = look.hairColor;
      g.beginPath();
      g.arc(bunX, -8, 6, 0, TAU);
      g.fill();
    });
  if (look.hair === 'bun' && !bunNear) bun();
  // The body, its straps on whichever face is toward the camera.
  g.fillStyle = '#3d5bd8';
  g.beginPath();
  g.roundRect(-half, -30, half * 2, 30, [10, 10, 6, 6]);
  g.fill();
  if (Math.abs(cb) > 0.08) {
    const fz = cb > 0 ? bd : -bd;
    g.fillStyle = '#ffc145';
    for (const fx of [-(bw - 5.5), bw - 5.5]) g.fillRect(fx * cb + fz * sb - 1.5 * Math.abs(cb), -24, 3 * Math.abs(cb), 22);
  }
  // Their tea, held before them (hidden once they face away).
  if (turn.mug && 4 * sb + (bd + 3) * cb > 0) drawMug(g, -4 * cb + (bd + 3) * sb, -10, 1);
  head(() => {
    g.fillStyle = look.skin;
    g.beginPath();
    g.arc(0, 0, 12, 0, TAU);
    g.fill();
    // The back of the head, where it's turned toward the camera: the hemisphere behind the face, bounded by the half
    // ellipse that is its rim seen from here.
    if (hair && ch < 0.98) {
      g.save();
      if (sh < 0) g.scale(-1, 1);
      g.fillStyle = look.hairColor;
      g.beginPath();
      g.ellipse(0, 0, Math.abs(ch) * 12, 12, 0, -Math.PI / 2, Math.PI / 2, ch > 0);
      g.arc(0, 0, 12, Math.PI / 2, Math.PI * 1.5, false);
      g.closePath();
      g.fill();
      g.restore();
    }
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
    // The hard hat.
    g.fillStyle = '#ffc145';
    g.beginPath();
    g.arc(0, -6, 13, Math.PI, 0);
    g.fill();
    g.fillRect(-16, -7, 32, 4);
  });
  if (look.hair === 'bun' && bunNear) bun();
  if (turn.wrench && wrenchNear) wrench();
  // The lamp on the hat's front, lit or not.
  const lp = lampOf(turn);
  if (lp.seen) {
    g.fillStyle = (turn.lamp ?? 0) > 0.05 ? '#fff6dc' : '#8a8fb0';
    g.beginPath();
    g.arc(lp.x, lp.y, 3.2, 0, TAU);
    g.fill();
  }
  g.restore();
}

/** Where a keeper's feet are on the stage, and their drawing's scale. */
function keeperOnStage(c: Camera, k: KeeperSpot): { x: number; y: number; s: number } | null {
  const p = project(c, k.x, k.y ?? groundAt(k.x), k.z);
  if (p.d < NEAR + 0.3) return null;
  return { x: p.x, y: p.y, s: ((c.f / p.d) * KEEPERS[k.who % 4].h) / 57 };
}

/** A keeper; with their lamp lit, Ep 1's halo round them and the lamp the brightest gold there is. */
function drawKeeperAt(g: G, c: Camera, k: KeeperSpot, t: number): void {
  if (k.heading !== undefined) return drawKeeperTurnedAt(g, c, k);
  const p = keeperOnStage(c, k);
  if (!p) return;
  const on = k.on ?? 0;
  const seed = k.who * 1.7 + 0.3;
  if (on > 0.01) drawLightGlow(g, p.x, p.y - 36.5 * p.s, 38 * p.s, 0.5 * on);
  F1.drawKeeper(g, p.x, p.y, p.s, t, seed, on, k.lift ?? -0.6, k.face ?? 1, KEEPERS[k.who % 4].look);
  if (on > 0.01) drawLightGlow(g, p.x, p.y - 53 * p.s - Math.abs(Math.sin(t * 7 + seed)) * 2 * p.s, 15 * p.s, 0.8 * on);
}

/** Where the four bolt holes are, the middle of them: the keepers' last look back. */
const BOLT_HOLES: V3 = [0, BRACKET.boltY, GANTRY.z0];

/** A keeper seen from any side (KeeperSpot.heading): their lamp's beam ahead of them on the ground, or swung round
 *  onto the bolt holes as they turn, their halo, and the keeper as turned for this camera. */
function drawKeeperTurnedAt(g: G, c: Camera, k: KeeperSpot): void {
  const p = keeperOnStage(c, k);
  if (!p) return;
  const on = clamp(k.on ?? 0);
  const h = KEEPERS[k.who % 4].h;
  const base = k.y ?? groundAt(k.x);
  const turn = easeInOut(clamp(k.turn ?? 0));
  const H = k.heading ?? 0;
  let dH = Math.atan2(BOLT_HOLES[0] - k.x, BOLT_HOLES[2] - k.z) - H;
  dH -= TAU * Math.round(dH / TAU);
  const headH = H + dH * turn;
  const lampY = base + h * (53 / 57);
  const rise = Math.atan2(BOLT_HOLES[1] - lampY, Math.hypot(BOLT_HOLES[0] - k.x, BOLT_HOLES[2] - k.z));
  // A heading on the ground as the camera sees it on the stage (Turn's: 0 toward the camera, π/2 toward the right).
  const onStage = (wh: number) => {
    const [cs, sn] = [Math.cos(c.yaw), Math.sin(c.yaw)];
    const [fx, fz] = [Math.sin(wh), Math.cos(wh)];
    const [fr, fd] = [fx * cs - fz * sn, fx * sn + fz * cs];
    const [vr, vd] = [(k.x - c.x) * cs - (k.z - c.z) * sn, (k.x - c.x) * sn + (k.z - c.z) * cs];
    return Math.atan2(fr * vd - fd * vr, -(fr * vr + fd * vd));
  };
  const turned: Turn = { body: onStage(H + dH * 0.4 * turn), head: onStage(headH), up: clamp((turn * rise) / 0.75), wrench: true, lamp: on };
  // The beam: ahead and down onto the shoulder, swinging up onto the bolt holes as they turn.
  const lamp: V3 = [k.x + 0.16 * (h / 1.8) * Math.sin(headH), lampY, k.z + 0.16 * (h / 1.8) * Math.cos(headH)];
  const ahead: V3 = [Math.sin(H) * Math.cos(0.27), -Math.sin(0.27), Math.cos(H) * Math.cos(0.27)];
  const toHoles = [BOLT_HOLES[0] - lamp[0], BOLT_HOLES[1] - lamp[1], BOLT_HOLES[2] - lamp[2]];
  const nh = Math.hypot(toHoles[0], toHoles[1], toHoles[2]);
  const mixed = [0, 1, 2].map((i) => lerp(ahead[i], toHoles[i] / nh, turn));
  const nm = Math.hypot(mixed[0], mixed[1], mixed[2]);
  const dir: V3 = [mixed[0] / nm, mixed[1] / nm, mixed[2] / nm];
  const lp = lampOf(turned);
  const lampStage = { x: p.x + lp.x * p.s, y: p.y + lp.y * p.s };
  if (on > 0.01) {
    drawLampBeam(g, c, lamp, dir, on);
    if (!lp.seen) drawLightGlow(g, lampStage.x, lampStage.y, 16 * p.s, 0.75 * on);
  }
  drawTurned(g, p.x, p.y, p.s, KEEPERS[k.who % 4].look, turned);
  if (on > 0.01 && lp.seen) drawLightGlow(g, lampStage.x, lampStage.y, 14 * p.s, 0.8 * on);
}

/** A hard hat lamp's beam from `lamp` along `dir`: a soft cone of the series' light (no edge lines, no rays), and its
 *  pool where it lands, on the ground or on the gantry beam's face. */
function drawLampBeam(g: G, c: Camera, lamp: V3, dir: V3, on: number): void {
  const spread = 0.17;
  // Where it lands: the ground, or the beam's face toward the near end.
  let len = 11;
  let hit: 'ground' | 'beam' | null = null;
  if (dir[1] < -0.02) {
    const tg = -lamp[1] / dir[1];
    if (tg < len) [len, hit] = [tg, 'ground'];
  }
  if (dir[2] < -0.02) {
    const tb = (GANTRY.z0 - 0.02 - lamp[2]) / dir[2];
    const yb = lamp[1] + dir[1] * tb;
    const xb = lamp[0] + dir[0] * tb;
    if (tb > 0 && tb < len && yb > GANTRY.y0 && yb < GANTRY.y1 && xb > GANTRY.seaLeg && xb < GANTRY.cityLeg) [len, hit] = [tb, 'beam'];
  }
  const end: V3 = [lamp[0] + dir[0] * len, lamp[1] + dir[1] * len, lamp[2] + dir[2] * len];
  const a = project(c, lamp[0], lamp[1], lamp[2]);
  const b = project(c, end[0], end[1], end[2]);
  if (a.d < NEAR + 0.2 || b.d < NEAR + 0.2) return;
  const wa = (0.06 * c.f) / a.d;
  const wb = (len * Math.tan(spread) * c.f) / b.d;
  const L = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const [nx, ny] = [-(b.y - a.y) / L, (b.x - a.x) / L];
  drawLightShapes(g, (m, color, strength) => {
    const cone = m.createLinearGradient(a.x, a.y, b.x, b.y);
    cone.addColorStop(0, withAlpha(color, strength(0.5 * on)));
    cone.addColorStop(1, withAlpha(color, strength(hit ? 0.2 * on : 0)));
    m.fillStyle = cone;
    m.beginPath();
    m.moveTo(a.x + nx * wa, a.y + ny * wa);
    m.lineTo(b.x + nx * wb, b.y + ny * wb);
    m.lineTo(b.x - nx * wb, b.y - ny * wb);
    m.lineTo(a.x - nx * wa, a.y - ny * wa);
    m.closePath();
    m.fill();
    if (!hit) return;
    const r = len * Math.tan(spread) * (hit === 'ground' ? 1.5 : 1.2);
    onPlane(m, c, end, [1, 0, 0], hit === 'ground' ? [0, 0, -1] : [0, -1, 0], () => {
      const pool = m.createRadialGradient(0, 0, 0, 0, 0, r);
      pool.addColorStop(0, withAlpha(color, strength(0.55 * on)));
      pool.addColorStop(0.6, withAlpha(color, strength(0.25 * on)));
      pool.addColorStop(1, withAlpha(color, 0));
      m.fillStyle = pool;
      m.beginPath();
      m.ellipse(0, 0, hit === 'ground' ? r * 0.8 : r, hit === 'ground' ? r * 1.6 : r, 0, 0, TAU);
      m.fill();
    });
  });
}

/** Where a keeper's hand is (for the rope): beside them at the wrench's side, at shoulder height. */
export function keeperHand(k: KeeperSpot): V3 {
  const h = KEEPERS[k.who % 4].h;
  return [k.x + (k.face ?? 1) * 0.3 * (h / 1.8), (k.y ?? groundAt(k.x)) + 0.62 * h, k.z - 0.1];
}

/** The plaque tucked under a keeper's arm, once it is down (drawn with them). */
function drawTucked(g: G, s: Mile, c: Camera, k: KeeperSpot): void {
  const h = KEEPERS[k.who % 4].h;
  const face = k.face ?? 1;
  onPlane(g, c, [k.x - face * 0.15 * (h / 1.8), (k.y ?? groundAt(k.x)) + 0.5 * h, k.z - 0.05], [1, 0, 0], [0, -1, 0], () => {
    g.rotate(face * 0.18);
    const { w, h: ph } = PLAQUE;
    const u = w / 88;
    g.fillStyle = lit(s, '#5b4a54');
    g.beginPath();
    g.roundRect(-w / 2 - 2 * u, -ph / 2 - 2 * u, w + 4 * u, ph + 4 * u, 7 * u);
    g.fill();
    g.fillStyle = lit(s, '#efe0c8');
    g.beginPath();
    g.roundRect(-w / 2, -ph / 2, w, ph, 6 * u);
    g.fill();
    planeText(g, 'BETA', 0, 8 * u, 24 * u, lit(s, '#3a2230'), 800);
  });
}

/** A rope through the world: from the keepers' hands to the bracket's top. */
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
  traffic?: readonly Vehicle[];
  keepers?: readonly KeeperSpot[];
  /** The rope the plaque comes down on, through the world: from the keepers' hands (keeperHand) to the bracket's top
   *  (0, bracketTop(drop), PLAQUE.z). */
  rope?: readonly V3[];
  /** Which of `keepers` has the plaque tucked under an arm, once it's down (set the plaque `gone`). */
  tucked?: number;
  /** The hut's lamp, 0..1 (on unless set). Its window shows the keepers who aren't out among `keepers` (two fit). */
  hut?: number;
  /** Ep 1's clock tower's stamp arm: 1 out over the lanes, as Ep 1 stamps; 0 folded up against the shaft (the default:
   *  it has been folded since October 2026). */
  arm?: number;
  /** Film time, for the keepers' bob. */
  t?: number;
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
  const bx0 = GANTRY.seaLeg - GANTRY.leg / 2;
  const bx1 = GANTRY.cityLeg + GANTRY.leg / 2;
  for (const z of LAMP_Z) for (const x of LAMP_X) if (lampHere(x, z)) add(at(x, 3, z), () => drawLampPost(g, s, c, x, z));
  const arm = sc.arm ?? 0;
  const af = armFrame(arm);
  const towerD = at(TOWER.x, TOWER.h / 2, TOWER.z);
  add(towerD, () => drawTower(g, s, c, sc.t ?? 0));
  add(Math.min(towerD, at(af.o[0] + (af.a[0] * TOWER.armLen) / 2, af.o[1] + (af.a[1] * TOWER.armLen) / 2, TOWER.z)) - 0.5, () => drawTowerArm(g, s, c, arm));
  for (const x of [GANTRY.seaLeg, GANTRY.cityLeg]) add(at(x, 3, 0), () => drawLeg(g, s, c, x));
  add(Math.max(at(bx0, GANTRY.y0, 0), at(bx1, GANTRY.y0, 0)), () => drawBeam(g, s, c, plaque));
  add(at(clamp(c.x, bx0, bx1), GANTRY.y1, GANTRY.z0), () => drawRailing(g, s, c));
  add(at(0, bracketTop(plaque.drop ?? 0) - 1, PLAQUE.z), () => {
    drawPlaque(g, s, c, plaque);
    if (sc.rope && !plaque.gone) drawRope(g, s, c, sc.rope);
  });
  add(at((BOARD.x0 + BOARD.x1) / 2, (BOARD.y0 + BOARD.y1) / 2, BOARD.z), () => drawBoard(g, s, c, sc.board));
  const inHut = c.x > HUT.x0 && c.x < HUT.x1 && c.z > HUT.z0 && c.z < HUT.z1 && c.y < HUT.h;
  // The hut's window shows whoever of the four isn't out on the road (two at most fit in view).
  const home = clamp(4 - (sc.keepers?.length ?? 0), 0, 2);
  if (!inHut) add(at((HUT.x0 + HUT.x1) / 2, HUT.h / 2, (HUT.z0 + HUT.z1) / 2), () => drawHut(g, s, c, sc.hut ?? 1, home));
  for (const v of sc.traffic ?? []) add(at(laneX(v.lane), 1, v.z), () => drawVehicle(g, s, c, v));
  (sc.keepers ?? []).forEach((k, i) =>
    add(at(k.x, (k.y ?? 0) + 0.9, k.z), () => {
      if (i === sc.tucked) drawTucked(g, s, c, k);
      drawKeeperAt(g, c, k, sc.t ?? 0);
    }),
  );
  items.sort((a, b) => b.d - a.d);
  for (const it of items) it.draw();
}

/** A camera `p` of the way from one to another, for the film's moves (the hook's pull back along the road). */
export function mixCamera(a: Camera, b: Camera, p: number): Camera {
  return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), z: lerp(a.z, b.z, p), yaw: lerp(a.yaw, b.yaw, p), f: lerp(a.f, b.f, p), cx: lerp(a.cx, b.cx, p), hz: lerp(a.hz, b.hz, p), pitch: lerp(a.pitch ?? 0, b.pitch ?? 0, p) };
}

/** The film's framings. */
export const VIEW = {
  /** Close on the plaque over the passing cars, the board out of frame to the right: Ep 6's last shot (its October
   *  night) and this film's first frame, from which the hook pulls back along the road to `road`. */
  plaque: { x: -4.4, y: 7.0, z: -13, yaw: 0, f: 1000, cx: 640, hz: 272 },
  /** Along the road through the gantry: all five lanes to the horizon, the plaque over the median and the board beside
   *  and below it, the hut beyond the leg, the sea's sliver and the city on its bluff. The hook ends here, and the
   *  stops and the last halt hold here. */
  road: { x: 1.7, y: 5.0, z: -19.5, yaw: 0, f: 1000, cx: 640, hz: 300 },
  /** Three-quarter on the gantry from the city's shoulder, short of it: the week's vehicles pass under it. */
  days: { x: 19.5, y: 2.2, z: -15, yaw: -0.906, f: 1240, cx: 640, hz: 395 },
  /** The sign coming down: the beam's middle, two keepers up on it, a third on the median below. */
  sign: { x: 0.9, y: 5.5, z: -15, yaw: 0, f: 780, cx: 640, hz: 326 },
  /** The close: Ep 1's keepers big in frame under the bare gantry, the horizon over their heads. */
  close: { x: 0, y: 2.6, z: -12.6, yaw: 0, f: 600, cx: 640, hz: 336 },
} satisfies Record<string, Camera>;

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
 *  camera the world is drawn through it with, from the cabin back down the road at the board's far face (the cabin's
 *  window is level with the board, so the count is close: its digits about 60 px in the room, 95 px close). */
const HUT_IN = {
  room: { pane: { x0: 280, x1: 1000, y0: 34, y1: 400 }, mullion: 452, cam: { x: 16.4, y: 5.7, z: 8.6, yaw: -2.33, f: 1000, cx: 760, hz: 250 } },
  close: { pane: { x0: 60, x1: 1220, y0: 20, y1: 470 }, mullion: 300, cam: { x: 16.4, y: 5.7, z: 8.6, yaw: -2.33, f: 1600, cx: 740, hz: 318 } },
} as const satisfies Record<string, { pane: { x0: number; x1: number; y0: number; y1: number }; mullion: number; cam: Camera }>;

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

/** The world through the hut's pane, clipped to it, and the rime in the corners of its two lights. */
function hutPane(g: G, s: Mile, o: HutLook, f: (typeof HUT_IN)['room' | 'close']): void {
  const { x0, x1, y0, y1 } = f.pane;
  g.save();
  g.beginPath();
  g.rect(x0, y0, x1 - x0, y1 - y0);
  g.clip();
  drawBackdrop(g, s, f.cam);
  drawStreet(g, s, f.cam, { board: o.board, plaque: o.plaque ?? { gone: true }, traffic: o.traffic, t: o.t ?? 0 });
  g.restore();
  const rim = Math.min(f.mullion - x0, y1 - y0) * 0.5;
  rimeCorners(g, x0, y0, f.mullion, y1, rim, s.rime, s.frost, 5);
  rimeCorners(g, f.mullion, y0, x1, y1, (y1 - y0) * 0.3, s.rime, s.frost, 9);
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
  warmGlow(g, lampX, 70, 760, 0.16, '#ffc27a', '#ffcf8a');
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
 *  the room, the four keepers at their posts in depth with their tea (no wrenches): one at the pane, two at the table,
 *  one by the stove and its kettle. `close` (VIEW.boardClose) frames the board through the pane with the window keeper
 *  in the near foreground. */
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
    drawMug(g, 520, f.pane.y1, 3.2);
    hutKeeper(g, 3, 300, 624, 5.6, window);
    return;
  }
  const f = HUT_IN.room;
  hutRoom(g, 520, 150);
  hutPane(g, s, o, f);
  hutLamp(g, 150);
  drawMug(g, 520, f.pane.y1, 2.4);
  // At the pane.
  hutKeeper(g, 3, 420, 528, 3.5, window);
  // By the stove, its kettle on.
  hutStove(g, 1118, 612, 1.12);
  // At the table: one on its far side, one at its end on a stool.
  const ease = easeInOut(up);
  hutKeeper(g, 1, 610, 588, 3.9, { body: lerp(0.5, Math.PI / 2 + 0.45, ease), head: lerp(0.85, Math.PI - 0.5, ease), up: 0.85 * ease });
  hutTable(g, 470, 830, 560, 592, 686);
  drawMug(g, 560, 578, 2.2);
  drawMug(g, 745, 582, 2.3);
  g.fillStyle = '#3d2a2c';
  g.fillRect(866, 604, 58, 12);
  g.fillRect(872, 616, 10, 52);
  g.fillRect(908, 616, 10, 52);
  hutKeeper(g, 0, 895, 606, 4.3, { body: -Math.PI / 2 + 0.12, head: lerp(-Math.PI / 2 + 0.12, -(Math.PI - 0.45), ease), up: lerp(0.05, 0.9, ease) });
  hutKeeper(g, 2, 1060, 612, 4.5, { body: lerp(Math.PI / 2 + 0.2, Math.PI / 2 + 0.6, ease), head: lerp(Math.PI / 2 + 0.05, Math.PI + 0.6, ease), up: 0.8 * ease });
}

// --- The notebook page in the hut's window -------------------------------------------------------------------------------

/** Ep 1's page, drawn once at its own size. */
let sketch: HTMLCanvasElement | null = null;

/** Ep 1's notebook page (its drawSketch: the road, the gate and the waiting car in blue pen), yellowed, taped inside
 *  the hut's window and seen from outside, framed tight: the window's frame, the warm room behind the glass, a faint
 *  coffee cup's ring on the page and the rime only in the glass's corners. Flat on the stage. */
export function drawHutPage(g: G, s: Mile): void {
  if (!sketch) {
    sketch = document.createElement('canvas');
    sketch.width = W;
    sketch.height = H;
    F1.drawSketch(sketch.getContext('2d')!, 1, 1);
  }
  // The hut's boards round the window, in this light.
  g.fillStyle = lit(s, s.hut);
  g.fillRect(0, 0, W, H);
  g.fillStyle = withAlpha(s.shade, 0.18);
  for (let y = 22; y < H; y += 64) g.fillRect(0, y, W, 6);
  const pane = { x0: 92, x1: 1188, y0: 40, y1: 680 };
  g.fillStyle = lit(s, '#2a2f45');
  g.fillRect(pane.x0 - 26, pane.y0 - 26, pane.x1 - pane.x0 + 52, pane.y1 - pane.y0 + 52);
  // The warm room behind the glass, out of focus: the lamp's light and the dark shapes of the room.
  const warm = g.createLinearGradient(0, pane.y0, 0, pane.y1);
  warm.addColorStop(0, '#5a3c3c');
  warm.addColorStop(1, '#3a2a32');
  g.fillStyle = warm;
  g.fillRect(pane.x0, pane.y0, pane.x1 - pane.x0, pane.y1 - pane.y0);
  g.save();
  g.beginPath();
  g.rect(pane.x0, pane.y0, pane.x1 - pane.x0, pane.y1 - pane.y0);
  g.clip();
  warmGlow(g, 300, 140, 520, 0.3, '#ffc27a', '#ffcf8a');
  g.fillStyle = 'rgba(20, 12, 20, 0.55)';
  g.beginPath();
  g.roundRect(860, 430, 300, 260, 30);
  g.fill();
  g.restore();
  // The page, taped up a little askew: a crop of Ep 1's sketch, yellowed with age, a coffee ring on it.
  const crop = { x: 516, y: 382, w: 324, h: 252 };
  const pw = 800;
  const ph = (pw * crop.h) / crop.w;
  g.save();
  g.translate(640, 362);
  g.rotate(-0.035);
  g.fillStyle = 'rgba(10, 6, 14, 0.35)';
  g.fillRect(-pw / 2 + 10, -ph / 2 + 14, pw, ph);
  g.drawImage(sketch, crop.x, crop.y, crop.w, crop.h, -pw / 2, -ph / 2, pw, ph);
  g.globalCompositeOperation = 'multiply';
  g.fillStyle = '#ecd29c';
  g.fillRect(-pw / 2, -ph / 2, pw, ph);
  const age = g.createRadialGradient(0, 0, ph * 0.3, 0, 0, pw * 0.62);
  age.addColorStop(0, 'rgba(214, 176, 110, 0)');
  age.addColorStop(1, 'rgba(196, 150, 84, 0.55)');
  g.fillStyle = age;
  g.fillRect(-pw / 2, -ph / 2, pw, ph);
  g.globalCompositeOperation = 'source-over';
  // A coffee cup's ring, faint, where a mug stood on it that night.
  g.strokeStyle = 'rgba(122, 74, 40, 0.22)';
  g.lineWidth = 9;
  g.beginPath();
  g.arc(pw * 0.3, -ph * 0.2, 62, 0.4, 0.4 + TAU * 0.86);
  g.stroke();
  g.strokeStyle = 'rgba(122, 74, 40, 0.1)';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(pw * 0.3, -ph * 0.2, 54, 0, TAU);
  g.stroke();
  // The tape at its top corners.
  g.fillStyle = 'rgba(214, 200, 168, 0.55)';
  for (const [tx, rot] of [[-pw / 2 + 8, -0.6], [pw / 2 - 8, 0.6]] as const) {
    g.save();
    g.translate(tx, -ph / 2 + 4);
    g.rotate(rot);
    g.fillRect(-46, -14, 92, 28);
    g.restore();
  }
  g.restore();
  rimeCorners(g, pane.x0, pane.y0, pane.x1, pane.y1, 150, Math.max(s.rime, 0.6), s.frost, 11);
}
