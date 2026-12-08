// The Solana Stories cast and light: the drawing kit the narrated history episodes share. A dark stage, a crowd of
// small creatures whose eyes follow whatever holds their attention, light that stands for that attention, and the
// coins as characters (a dog in a pink knit hat, a shiba with a bat, a Samoyed, a penguin, a gold coin, a book).
// Size always means market cap, drawn as honest area. Ported from the Ep 1 style frames (docs/stories, local only).

import { FONT, clamp, easeInOut, easeOut, hash, lerp, prog, setFont, text } from '../engine/kit.ts';
import { makeCanvas } from '../engine/assets.ts';
import { STAGE_H as H, STAGE_W as W } from '../engine/types.ts';

type G = CanvasRenderingContext2D;
export interface Pt {
  x: number;
  y: number;
}

// --- Palette ---------------------------------------------------------------------------------------------------------

export const NIGHT_TOP = '#04061a';
export const NIGHT_MID = '#0a0e2e';
export const NIGHT_LOW = '#0c1034';
export const FLOOR_EDGE = '#4a54c4';
export const LIGHT = '#ffe3a6';
export const LIGHT_HOT = '#fff2cf';
export const GOLD = '#ffc145';
export const GOLD_HI = '#ffe08a';
export const GOLD_LO = '#d98a14';
export const EYE = '#eef0ff';
export const PUPIL = '#0b0d24';
export const CROWD = ['#161b4c', '#1b1d55', '#201a50', '#141d4a', '#1d2358'];
export const FAR_CROWD = '#262d70';
export const CAPTION = '#fff6e6';

/** Seeded generator (Park–Miller), so a scene's crowd is the same on every frame and every export. */
export function rng(seed: number): () => number {
  let s = Math.max(1, Math.floor(seed)) % 2147483647;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

// --- Camera ----------------------------------------------------------------------------------------------------------

/** The camera looks at (x, y) on the stage at a zoom; 1 shows the whole 1280×720 stage. */
export interface Cam {
  x: number;
  y: number;
  zoom: number;
}
export const HOME: Cam = { x: W / 2, y: H / 2, zoom: 1 };

export function camLerp(a: Cam, b: Cam, p: number): Cam {
  // Zoom moves geometrically, so a 1→100 push feels even all the way in.
  return { x: lerp(a.x, b.x, p), y: lerp(a.y, b.y, p), zoom: a.zoom * (b.zoom / a.zoom) ** p };
}

export function withCam(g: G, cam: Cam, draw: () => void): void {
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(cam.zoom, cam.zoom);
  g.translate(-cam.x, -cam.y);
  draw();
  g.restore();
}

/** Stage point → screen point under a camera. */
export const toScreen = (cam: Cam, p: Pt): Pt => ({ x: W / 2 + (p.x - cam.x) * cam.zoom, y: H / 2 + (p.y - cam.y) * cam.zoom });

// --- Sprites ---------------------------------------------------------------------------------------------------------

const glowCache = new Map<string, HTMLCanvasElement>();
/** A soft round glow in one colour, 128 px, drawn at any size. */
export function glow(color: string): HTMLCanvasElement {
  let c = glowCache.get(color);
  if (!c) {
    c = makeCanvas(128, 128);
    const g = c.getContext('2d')!;
    const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, color);
    r.addColorStop(0.3, withAlpha(color, 0.45));
    r.addColorStop(1, withAlpha(color, 0));
    g.fillStyle = r;
    g.fillRect(0, 0, 128, 128);
    glowCache.set(color, c);
  }
  return c;
}

export function drawGlow(g: G, color: string, x: number, y: number, r: number, alpha: number): void {
  if (alpha <= 0.004 || r <= 0) return;
  g.save();
  g.globalAlpha *= Math.min(1, alpha);
  g.globalCompositeOperation = 'lighter';
  g.drawImage(glow(color), x - r, y - r, r * 2, r * 2);
  g.restore();
}

/** '#rrggbb' at an alpha, as rgba(). */
export function withAlpha(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
}

/**
 * The spotlights' colour. Light is added over the navy night, and a pale cream turns lavender there, so the beams are a
 * warm gold: attention has one colour, the same as the rays of attention.
 */
const BEAM_TINT = '#ffc872';
/**
 * The amber a light multiplies the scene by where it lands, in proportion to its strength, before screening its gold
 * over it. It takes the blue out of the night (gold over navy goes mauve, and when dim, brown) and keeps what is behind
 * the light, a city's windows and edges, visible through it.
 */
const BEAM_BASE = '#ffb347';
/**
 * How much stronger a light's base is than the light: solid wherever the light is over about 0.3, so only the soft rim
 * mixes with the night, and fading out exactly where the light does.
 */
const BASE_GAIN = 3.5;
/** How much extra light the cone's body carries, screened over it through its solid shape. */
const BOOST = 0.5;

/**
 * The widths a cone is drawn at, as fractions of a full cone; a beam uses the nearest and stretches it the rest of the
 * way. Each keeps a soft edge of about the same size in px: one cone squeezed sideways squeezed its feather too, and
 * a narrow light read as a solid plank.
 */
const CONE_WIDTHS = [1, 0.66, 0.44, 0.3, 0.2, 0.13, 0.08];
const coneSprites = new Map<number, HTMLCanvasElement>();
/**
 * A spotlight cone `k` of the full width, apex at the top centre, 512×1024: soft at the edges, fading toward the
 * floor, with a brighter core.
 */
function beam(k = 1): HTMLCanvasElement {
  const cached = coneSprites.get(k);
  if (cached) return cached;
  const c = makeCanvas(512, 1024);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  // The feather narrows a little with the cone: about 24 px a side at the narrowest.
  const soft = 0.55 + 0.45 * k;
  const cone = (topHalf: number, botHalf: number, a0: number, a1: number, blur: number) => {
    topHalf *= k;
    botHalf *= k;
    g.save();
    g.filter = `blur(${blur * soft}px)`;
    const lg = g.createLinearGradient(0, 0, 0, 1024);
    lg.addColorStop(0, withAlpha(BEAM_TINT, a0));
    lg.addColorStop(0.75, withAlpha(BEAM_TINT, a1));
    lg.addColorStop(1, withAlpha(BEAM_TINT, a1 * 0.5));
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(256 - topHalf, -40);
    g.lineTo(256 + topHalf, -40);
    g.lineTo(256 + botHalf, 1000);
    g.lineTo(256 - botHalf, 1000);
    g.closePath();
    g.fill();
    g.restore();
  };
  // The core runs almost to the edge, so the cone is an even plateau with a short feather (a wide dim skirt over the
  // navy reads grey whatever the blend).
  cone(40, 210, 0.7, 0.36, 22);
  cone(30, 185, 0.45, 0.14, 14);
  if (k < 1) {
    // The same feather on a narrower cone leaves its core fainter. Bring each row's peak (its centre) back up to the
    // full cone's, so a narrow light is as strong as a wide one, as an iris is.
    const full = beam(1).getContext('2d', { willReadFrequently: true })!.getImageData(256, 0, 1, 1024).data;
    const img = g.getImageData(0, 0, 512, 1024);
    const d = img.data;
    for (let y = 0; y < 1024; y++) {
      const own = d[(y * 512 + 256) * 4 + 3];
      if (own <= 0) continue;
      const gain = full[y * 4 + 3] / own;
      for (let i = y * 512 * 4 + 3; i < (y + 1) * 512 * 4; i += 4) d[i] = Math.min(255, Math.round(d[i] * gain));
    }
    g.putImageData(img, 0, 0);
  }
  coneSprites.set(k, c);
  return c;
}

const boostSprites = new Map<number, HTMLCanvasElement>();
/**
 * Extra light for the whole cone: its solid shape (the base's mask) in gold. It grows from 70% at the source to full
 * strength by 70% of the cone's length, where the cone's own light has thinned, then eases out over the last 15% above
 * the pool. Without it the cone's lower half reads brown, not light.
 */
function beamBoost(k = 1): HTMLCanvasElement {
  const cached = boostSprites.get(k);
  if (cached) return cached;
  const src = baseOf(beam(k));
  const c = makeCanvas(src.width, src.height);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(src, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  const n = parseInt(BEAM_TINT.slice(1), 16);
  const d = img.data;
  for (let y = 0; y < c.height; y++) {
    const smooth = (v: number) => v * v * (3 - 2 * v);
    const k = (0.7 + 0.3 * smooth(clamp(y / 700))) * (1 - smooth(clamp((y / 1000 - 0.85) / 0.15)));
    for (let i = y * c.width * 4; i < (y + 1) * c.width * 4; i += 4) {
      d[i] = (n >> 16) & 255;
      d[i + 1] = (n >> 8) & 255;
      d[i + 2] = n & 255;
      d[i + 3] = Math.round(d[i + 3] * k);
    }
  }
  g.putImageData(img, 0, 0);
  boostSprites.set(k, c);
  return c;
}

let poolSprite: HTMLCanvasElement | null = null;
/** A pool of spotlight on the floor, 128 px: an even light with a hot centre and a soft rim, drawn squashed flat. */
function poolLight(): HTMLCanvasElement {
  if (poolSprite) return poolSprite;
  const c = makeCanvas(128, 128);
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, withAlpha(BEAM_TINT, 0.95));
  r.addColorStop(0.3, withAlpha(BEAM_TINT, 0.6));
  r.addColorStop(0.65, withAlpha(BEAM_TINT, 0.3));
  r.addColorStop(1, withAlpha(BEAM_TINT, 0));
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  poolSprite = c;
  return c;
}

const baseCache = new Map<HTMLCanvasElement, HTMLCanvasElement>();
/** A light sprite's base: its shape in BEAM_BASE, at BASE_GAIN × its alpha. */
function baseOf(light: HTMLCanvasElement): HTMLCanvasElement {
  let c = baseCache.get(light);
  if (c) return c;
  c = makeCanvas(light.width, light.height);
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.drawImage(light, 0, 0);
  const img = g.getImageData(0, 0, c.width, c.height);
  const n = parseInt(BEAM_BASE.slice(1), 16);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    d[i] = (n >> 16) & 255;
    d[i + 1] = (n >> 8) & 255;
    d[i + 2] = n & 255;
    d[i + 3] = Math.min(255, d[i + 3] * BASE_GAIN);
  }
  g.putImageData(img, 0, 0);
  baseCache.set(light, c);
  return c;
}

/**
 * A dim spotlight is a narrower one at full strength, like an iris closing: warm light at low strength over the blue
 * night reads brown. So a beam's power only narrows the cone and its pool, to √power of their full width.
 */
const beamWidth = (power: number) => Math.sqrt(clamp(power));

/**
 * How lit (0.3 unlit .. 1) a character standing at `x`, `reach` wide either side, is under a beam: by how much of the
 * character's width the beam's pool covers. So a pool sliding off, or a cone narrowing to nothing, takes the
 * character's light with it, and what a character shows is always what its light does on screen.
 */
export function litUnder(b: Beam, x: number, reach = 0): number {
  if (b.power <= 0.004 || b.half <= 0.5) return 0.3;
  const w = 0.8 * b.half * beamWidth(b.power);
  const span = Math.max(reach, 0.25 * w);
  const covered = Math.max(0, Math.min(x + span, b.foot.x + w) - Math.max(x - span, b.foot.x - w)) / (2 * span);
  return 0.3 + 0.7 * covered;
}

/**
 * One edge of a beam's cone (`side` -1 its left, 1 its right) between world heights y0 and y1, as a Sweep lit toward
 * the cone's axis: where its light stops on a character it slides off. It follows drawBeam's cone, whose sprite runs
 * from 40 to 210 (of 256) half-widths between rows -40 and 1000, the foot at row 1000.
 */
export function beamEdge(b: Beam, side: -1 | 1, y0: number, y1: number): Sweep {
  const dx = b.foot.x - b.top.x;
  const dy = b.foot.y - b.top.y;
  const len = Math.hypot(dx, dy) || 1;
  const half = b.half * beamWidth(b.power);
  const axis = (y: number): Pt => ({ x: b.top.x + (dx * (y - b.top.y)) / dy, y });
  const at = (y: number): Pt => {
    const v = (y - b.top.y) / dy;
    const hw = (half * (40 + (170 * (1000 * v + 40)) / 1040)) / 210;
    const c = axis(y);
    return { x: c.x + (side * dy * hw) / len, y: c.y - (side * dx * hw) / len };
  };
  return { a: at(y0), b: at(y1), toward: axis((y0 + y1) / 2) };
}

/**
 * A round glow of light that stays gold over the navy night, like the spotlights: the scene is multiplied by amber
 * where it lands, then its gold is screened over. `alpha` is its strength at the centre.
 */
export function drawLightGlow(g: G, x: number, y: number, r: number, alpha: number): void {
  if (alpha <= 0.004 || r <= 0) return;
  const a = g.globalAlpha;
  g.save();
  g.globalCompositeOperation = 'multiply';
  g.globalAlpha = a * Math.min(1, 2 * alpha);
  g.drawImage(baseOf(glow(BEAM_TINT)), x - r, y - r, r * 2, r * 2);
  g.globalCompositeOperation = 'screen';
  g.globalAlpha = a * Math.min(1, alpha);
  g.drawImage(glow(BEAM_TINT), x - r, y - r, r * 2, r * 2);
  g.restore();
}

let lightCanvas: HTMLCanvasElement | null = null;
/**
 * Light drawn as shapes, such as rays of attention, laid over the scene the way the spotlights are: the scene is
 * multiplied by amber where the light is (at BASE_GAIN × its strength, so solid wherever it is over about 0.3), then the
 * gold is screened through the same shapes. Gold screened or added over the navy at part strength goes rose and mauve.
 * Each pass is one layer, so where lights cross they never add up past the light's own colour. `paint` draws every
 * shape into `m`, under g's transform, in `color`, at `strength(a)` for a light of strength a (0..1).
 */
export function drawLightShapes(g: G, paint: (m: G, color: string, strength: (a: number) => number) => void): void {
  const cw = g.canvas.width;
  const ch = g.canvas.height;
  if (!lightCanvas || lightCanvas.width !== cw || lightCanvas.height !== ch) lightCanvas = makeCanvas(cw, ch);
  const m = lightCanvas.getContext('2d')!;
  const passes = [
    ['multiply', BEAM_BASE, (a: number) => clamp(BASE_GAIN * a)],
    ['screen', BEAM_TINT, (a: number) => clamp(a)],
  ] as const;
  for (const [op, color, strength] of passes) {
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.globalCompositeOperation = 'source-over';
    m.globalAlpha = 1;
    m.clearRect(0, 0, cw, ch);
    m.save();
    m.setTransform(g.getTransform());
    paint(m, color, strength);
    m.restore();
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = op;
    g.drawImage(lightCanvas, 0, 0);
    g.restore();
  }
}

/**
 * A spotlight from `top` (often above the frame) to a pool of light centred on `foot`, `half` wide at the floor.
 * `power` 0..1 narrows it, like an iris, at full strength. The pool is drawn flat on the floor, grown to `poolA` of its
 * size. Drawn into a layer of its own (`inScene` false), it leaves out the drifting dust and the dark base, which
 * both need the scene beneath them.
 */
export function drawBeam(g: G, top: Pt, foot: Pt, half: number, power: number, t: number, inScene = true, poolA = 1): void {
  if (power <= 0.004) return;
  // Above 1, power adds light to the cone (up close, the camera sees only its dimmer lower part).
  const extra = clamp(power - 1);
  const full = half;
  const s = beamWidth(power);
  half *= s;
  // Under 4 px wide at the floor it is a thread, not a light.
  if (half < 2) return;
  // Every width's sprites are made together, the first time any light is drawn, so an iris never stalls a frame.
  if (coneSprites.size < CONE_WIDTHS.length) for (const w of CONE_WIDTHS) beamBoost(w);
  // The sprite nearest this width, unless its soft edge would come out under about 20 px on screen: a small or narrow
  // beam with a short feather reads as a solid plank. A narrower sprite, stretched, has a wider feather. (edgePx is the
  // blur's 10–90% width; the amber base and the gold carry are solid from 0.3 of the light, so the edge seen is about
  // two thirds of it.)
  const zoomPx = (Math.abs(g.getTransform().d) * W) / g.canvas.width;
  const edgePx = (k: number) => (2.56 * 22 * (0.55 + 0.45 * k) * full * s * zoomPx) / (210 * k);
  let k = CONE_WIDTHS.reduce((a, b) => (Math.abs(Math.log(b / s)) < Math.abs(Math.log(a / s)) ? b : a));
  for (const w of CONE_WIDTHS) if (w < k && edgePx(k) < 30) k = w;
  const dx = foot.x - top.x;
  const dy = foot.y - top.y;
  const len = Math.hypot(dx, dy);
  // Where the light will land, and in proportion to it, the scene is first multiplied by the amber base; then the light
  // screens its gold over it. Outside the light nothing changes, so its edges carry no grey band. In a layer of its own
  // (`inScene` false) a beam is its light alone.
  g.save();
  const outer = g.globalAlpha;
  g.translate(top.x, top.y);
  g.rotate(Math.atan2(dy, dx) - Math.PI / 2);
  // The sprite's cone is k of the full width; stretched by s / k it spans s of it, with the feather it was drawn with.
  const cone = (sprite: HTMLCanvasElement, a: number) => {
    const w = full * (s / k) * (256 / 210);
    g.globalAlpha = outer * a;
    g.drawImage(sprite, -w, 0, w * 2, len * (1024 / 1000));
  };
  g.globalCompositeOperation = 'multiply';
  if (inScene) cone(baseOf(beam(k)), 1);
  g.globalCompositeOperation = 'screen';
  cone(beam(k), 1);
  // Extra light through its solid shape, so the whole cone reads as light rather than a brown veil.
  cone(beamBoost(k), BOOST);
  if (extra > 0) cone(beam(k), extra);
  g.restore();
  // The pool, flat on the floor: the same two passes. One still arriving grows from its centre at full strength (a faint
  // warm pool over the navy passes through grey-mauve).
  g.save();
  g.translate(foot.x, foot.y);
  g.scale(1, 0.17);
  const outerPool = g.globalAlpha;
  const reach = half * 1.35 * clamp(poolA);
  const pool = (sprite: HTMLCanvasElement, a: number) => {
    if (reach < 0.5) return;
    g.globalAlpha = outerPool * a;
    g.drawImage(sprite, -reach, -reach, reach * 2, reach * 2);
  };
  g.globalCompositeOperation = 'multiply';
  if (inScene) pool(baseOf(poolLight()), 1);
  g.globalCompositeOperation = 'screen';
  pool(poolLight(), 1);
  g.restore();
  if (!inScene) return;
  // Dust drifting in the cone.
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = '#fff4d8';
  for (let i = 0; i < 46; i++) {
    const u = (hash(i * 3.1) + t * (0.012 + hash(i) * 0.02)) % 1;
    const along = 0.08 + u * 0.88;
    const side = (hash(i * 7.7) * 2 - 1) * 0.85;
    const w = lerp(half * 0.12, half, along);
    const x = top.x + dx * along + side * w + Math.sin(t * 0.7 + i) * 3;
    const y = top.y + dy * along;
    const a = (0.12 + hash(i * 5.3) * 0.5) * Math.sin(Math.PI * u) * power;
    g.globalAlpha = a;
    g.beginPath();
    g.arc(x, y, 0.7 + hash(i * 2.9) * 1.6, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

// --- The world --------------------------------------------------------------------------------------------------------

/** The floor line of the stage, at stage x. */
export const floorY = (x: number) => 574 - 28 * (1 - ((x - 640) / 640) ** 2);

/** The night sky, the soft lights in it, and the stage floor. `ambient` lifts the room's glow (0..1). */
export function drawNight(g: G, t: number, ambient = 1, floor = true): void {
  const bg = g.createLinearGradient(0, -400, 0, H + 400);
  bg.addColorStop(0, NIGHT_TOP);
  bg.addColorStop(0.55, NIGHT_MID);
  bg.addColorStop(1, NIGHT_LOW);
  g.fillStyle = bg;
  g.fillRect(-W * 4, -H * 4, W * 9, H * 9);
  drawGlow(g, '#3b3c96', 660, 400, 620, 0.55 * ambient);
  // Bokeh: out-of-focus lights drifting in the dark.
  const r = rng(91);
  for (let i = 0; i < 18; i++) {
    const x = r() * W;
    const y = 30 + r() * 440;
    const s = 16 + r() * 44;
    const col = r() < 0.5 ? '#6f7bff' : '#c26bff';
    const a = (0.05 + r() * 0.08) * ambient;
    drawGlow(g, col, x + Math.sin(t * 0.13 + i) * 10, y + Math.cos(t * 0.11 + i * 2) * 6, s, a);
  }
  if (!floor) return;
  const fl = g.createLinearGradient(0, 546, 0, H + 200);
  fl.addColorStop(0, '#1a1f5c');
  fl.addColorStop(0.3, '#11153f');
  fl.addColorStop(1, '#06081c');
  g.fillStyle = fl;
  g.beginPath();
  g.moveTo(-W * 3, 574);
  g.quadraticCurveTo(640, 518, W * 4, 574);
  g.lineTo(W * 4, H * 5);
  g.lineTo(-W * 3, H * 5);
  g.closePath();
  g.fill();
  g.strokeStyle = withAlpha(FLOOR_EDGE, 0.35);
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(-W * 3, 574);
  g.quadraticCurveTo(640, 518, W * 4, 574);
  g.stroke();
}

// --- The crowd --------------------------------------------------------------------------------------------------------

export type Ears = 'pointy' | 'round' | 'antenna' | 'fluff' | null;

export interface Creature {
  x: number;
  y: number;
  r: number;
  fill: string;
  ears: Ears;
  seed: number;
  row: 0 | 1 | 2;
}

const EARS: Ears[] = ['pointy', 'round', 'antenna', null, null, 'pointy'];

/** Three rows of creatures in front of the stage: far (tiny, hazy), back, and near silhouettes cropped by the frame. */
export function makeCrowd(seed: number, gap: [number, number] = [560, 880]): Creature[] {
  const r = rng(seed);
  const out: Creature[] = [];
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)];
  for (let x = -260; x < W + 260; x += 13 + r() * 9) {
    if (x > gap[0] && x < gap[1]) continue;
    out.push({ x, y: 557 + Math.abs(x - 640) * 0.012 + r() * 4, r: 4.5 + r() * 2.5, fill: FAR_CROWD, ears: pick(EARS), seed: r() * 1000, row: 0 });
  }
  for (let x = -240; x < W + 240; x += 24 + r() * 16) {
    if (x > gap[0] + 10 && x < gap[1] - 10) continue;
    out.push({ x, y: 566 + Math.abs(x - 640) * 0.018 + r() * 8, r: 8 + r() * 4, fill: pick(CROWD), ears: pick(EARS), seed: r() * 1000, row: 1 });
  }
  const NEAR: [number, number, number, Ears][] = [
    [46, 742, 58, 'round'], [150, 730, 44, 'pointy'], [1238, 744, 60, 'antenna'], [1132, 734, 46, 'round'],
    [262, 676, 30, null], [1026, 680, 30, 'pointy'], [356, 652, 24, 'fluff'], [470, 646, 25, 'pointy'],
    [930, 652, 24, null], [560, 640, 17, 'antenna'], [866, 640, 18, 'round'], [988, 628, 16, 'pointy'], [212, 640, 18, 'round'],
    [-90, 700, 40, 'pointy'], [1370, 700, 40, 'round'],
  ];
  for (const [x, y, cr, ears] of NEAR) out.push({ x, y, r: cr, fill: pick(CROWD), ears, seed: r() * 1000, row: 2 });
  return out;
}

export interface CrowdLook {
  /** Where the crowd looks. */
  at: Pt;
  /** Where the light comes from, for the rim on each creature. */
  light: Pt | null;
  /** 0..1 how bright that light is. */
  power: number;
}

/** A crowd creature: a gumdrop body in the dark, a rim of light on the side facing the light, eyes on `look.at`. */
/**
 * `defocus` 0..1 pushes a big foreground creature out of focus, so it frames the subject instead of competing with it:
 * blurred, 30% darker, its eye whites dimmed.
 */
export function drawCreature(g: G, c: Creature, look: CrowdLook, t: number, opts: { eyes?: number; scale?: number; lift?: number; glow?: number; defocus?: number; stretch?: number } = {}): void {
  const k = opts.scale ?? 1;
  const soft = clamp(opts.defocus ?? 0);
  const fill = soft > 0 ? mixHex(c.fill, '#000000', 0.3 * soft) : c.fill;
  const eyeWhite = soft > 0 ? mixHex(EYE, '#8f94b8', soft) : EYE;
  const r = c.r * k;
  const h = r * 2.1;
  const x = c.x;
  const y = c.y - (opts.lift ?? 0);
  g.save();
  if (soft > 0) g.filter = `blur(${(3 * soft * g.canvas.width) / W}px)`;
  g.translate(x, y);
  // Squash and stretch about the feet, keeping its area.
  const stretch = opts.stretch ?? 1;
  if (stretch !== 1) g.scale(1 / stretch, stretch);
  g.fillStyle = fill;
  if (c.ears === 'pointy') {
    g.beginPath();
    g.moveTo(-r * 0.78, -h * 0.78);
    g.lineTo(-r * 0.6, -h * 1.2);
    g.lineTo(-r * 0.18, -h * 0.92);
    g.moveTo(r * 0.78, -h * 0.78);
    g.lineTo(r * 0.6, -h * 1.2);
    g.lineTo(r * 0.18, -h * 0.92);
    g.fill();
  } else if (c.ears === 'round') {
    g.beginPath();
    g.arc(-r * 0.62, -h * 0.9, r * 0.3, 0, Math.PI * 2);
    g.arc(r * 0.62, -h * 0.9, r * 0.3, 0, Math.PI * 2);
    g.fill();
  } else if (c.ears === 'antenna') {
    g.strokeStyle = fill;
    g.lineWidth = Math.max(1.5, r * 0.12);
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(0, -h);
    g.quadraticCurveTo(r * 0.2, -h * 1.25, r * 0.35, -h * 1.32);
    g.stroke();
    // Its bulb is cream, not gold (gold means light), and goes out when its owner's eyes close.
    g.fillStyle = withAlpha('#f3e6c8', 0.6 * clamp(opts.eyes ?? 1));
    g.beginPath();
    g.arc(r * 0.38, -h * 1.34, r * 0.14, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = fill;
  } else if (c.ears === 'fluff') {
    g.beginPath();
    for (const [cx, cy, cr] of [[-0.9, -0.35, 0.42], [0.9, -0.35, 0.42], [-0.72, -0.75, 0.4], [0.72, -0.75, 0.4], [-0.35, -1.0, 0.38], [0.35, -1.0, 0.38]]) {
      g.moveTo(cx * r + cr * r, cy * h);
      g.arc(cx * r, cy * h, cr * r, 0, Math.PI * 2);
    }
    g.fill();
  }
  const body = (dx = 0, dy = 0) => {
    g.beginPath();
    g.moveTo(dx - r, dy);
    g.bezierCurveTo(dx - r, dy - h * 0.62, dx - r * 0.62, dy - h, dx, dy - h);
    g.bezierCurveTo(dx + r * 0.62, dy - h, dx + r, dy - h * 0.62, dx + r, dy);
    g.closePath();
  };
  body();
  g.fill();
  // Rim light: a crescent inside the silhouette on the side facing the light, warm near it and cool far away. The
  // body is lit in the rim colour, then repainted shifted away from the light, which leaves only the lit edge.
  if (look.light && look.power > 0.01) {
    const near = clamp(1 - Math.abs(x - look.light.x) / 620);
    const lean = clamp((look.light.x - x) / 320, -1, 1);
    const d = clamp(r * 0.13, 0.7, 5);
    g.save();
    if (c.row > 0) {
      body();
      g.clip();
    }
    g.fillStyle = mixHex('#8f9cff', '#ffd6a0', near);
    g.globalAlpha = (0.3 + 0.35 * near) * clamp(look.power);
    body();
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = fill;
    body(-lean * d, d * (0.55 + 0.45 * (1 - Math.abs(lean))));
    g.fill();
    g.restore();
  }
  // Eyes: they blink now and then, and follow what holds the crowd's attention.
  const open = (opts.eyes ?? 1) * blinkOpen(t, c.seed);
  if (opts.glow && open > 0.02) drawGlow(g, '#9aa6ff', 0, -h * 0.6, r * 2.2, opts.glow * open);
  if (open > 0.02 && c.row === 0) {
    // The far crowd's eyes are too small for whites and pupils: a soft band, so they don't shimmer.
    g.fillStyle = withAlpha('#aab2ff', 0.42);
    g.beginPath();
    g.ellipse(-r * 0.34, -h * 0.6, r * 0.22, r * 0.22 * open, 0, 0, Math.PI * 2);
    g.ellipse(r * 0.34, -h * 0.6, r * 0.22, r * 0.22 * open, 0, 0, Math.PI * 2);
    g.fill();
  } else if (open > 0.02 && r > 3.2) {
    const dx = look.at.x - x;
    const dy = look.at.y - (y - h * 0.62);
    const d = Math.hypot(dx, dy) || 1;
    for (const s of [-1, 1]) {
      const ex = s * r * 0.34;
      const ey = -h * 0.6;
      g.fillStyle = eyeWhite;
      g.globalAlpha = 0.92;
      g.beginPath();
      g.ellipse(ex, ey, r * 0.24, r * 0.28 * open, 0, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
      if (open > 0.35) {
        const px = ex + (dx / d) * r * 0.1;
        const py = ey + (dy / d) * r * 0.1 * open;
        g.fillStyle = PUPIL;
        g.beginPath();
        g.arc(px, py, r * 0.14, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = soft > 0 ? eyeWhite : '#fff';
        g.beginPath();
        g.arc(px + r * 0.05, py - r * 0.06, r * 0.045, 0, Math.PI * 2);
        g.fill();
      }
    }
  }
  g.restore();
}

/** 1 while open, dipping to 0 for a 0.14 s blink every few seconds, out of step across the crowd. */
export function blinkOpen(t: number, seed: number): number {
  const period = 3 + hash(seed) * 4;
  const ph = (t + hash(seed * 1.7) * period) % period;
  return ph < 0.14 ? Math.abs(ph / 0.07 - 1) : 1;
}

/** Eyes alone, glowing in the dark: a creature's attention when the body is lost in the night. */
export function drawEyes(g: G, x: number, y: number, r: number, look: Pt, open: number, glowA = 0.5): void {
  if (open <= 0.02) return;
  drawGlow(g, '#9aa6ff', x, y, r * 4, glowA * open);
  const dx = look.x - x;
  const dy = look.y - y;
  const d = Math.hypot(dx, dy) || 1;
  for (const s of [-1, 1]) {
    const ex = x + s * r * 0.75;
    g.fillStyle = EYE;
    g.beginPath();
    g.ellipse(ex, y, r * 0.55, r * 0.62 * open, 0, 0, Math.PI * 2);
    g.fill();
    if (open > 0.35) {
      g.fillStyle = PUPIL;
      g.beginPath();
      g.arc(ex + (dx / d) * r * 0.22, y + (dy / d) * r * 0.22 * open, r * 0.3, 0, Math.PI * 2);
      g.fill();
    }
  }
}

// --- The cast -----------------------------------------------------------------------------------------------------------

export type Kind = 'wif' | 'bonk' | 'samo' | 'penguin' | 'coin' | 'book';

export interface Pose {
  /** Where the eyes look (stage coordinates). */
  look?: Pt;
  /** 0 open .. 1 shut. */
  blink?: number;
  /** Vertical squash and stretch about the feet; 1 is at rest. */
  squash?: number;
  /** Tilt about the feet, radians. */
  lean?: number;
  /** Where the light comes from (stage coordinates), for the rim. */
  light?: Pt | null;
  /** 0 dark .. 1 fully lit. */
  lit?: number;
  mood?: 'happy' | 'calm' | 'worried' | 'shock';
  /** A floor shadow under the feet. */
  shadow?: boolean;
  /** 0..1 opacity, to fade a character in or out. */
  alpha?: number;
  /**
   * A light sliding off sideways: lit only on the light's side of this line (with `lit` setting how dark the rest is),
   * rather than from the top down. See beamEdge.
   */
  sweep?: Sweep;
}

/**
 * A light's edge across a character, as a line through `a` and `b` (in the current transform's space), lit on the side
 * `toward` is on: where a cone sliding off a character stops lighting it.
 */
export interface Sweep {
  a: Pt;
  b: Pt;
  toward: Pt;
}

/** Hero body height in hero units; `size` is the on-screen height in stage px. */
const HERO_H = 104;

/** The gumdrop every hero is built on, in hero units: feet at (0, 0), top at (0, -104). */
const BODY = new Path2D('M-47.3 -3.9 C-50.4 -51.2 -34.1 -101.6 0 -103.9 C34.1 -101.6 50.4 -51.2 47.3 -3.9 C31 1.55 -31 1.55 -47.3 -3.9 Z');
const BONK_EARS = new Path2D('M-40 -66 L-33 -112 L-12 -92 Z M40 -66 L33 -112 L12 -92 Z');
const SAMO_EARS = new Path2D('M-38 -80 L-31 -122 L-12 -98 Z M38 -80 L31 -122 L12 -98 Z');

/** World px per hero unit for the hero being painted, so outlines stay thin on a giant. */
let unitPx = 1;

const areas = new Map<'bonk' | 'samo', number>();
/**
 * A hero's silhouette area at the same height (body and ears; the crown and props such as the bat excluded), measured
 * once by filling it and counting pixels. Two characters drawn at heights in the ratio √(value × areaB / areaA) show
 * their values as their areas, whatever their shapes: SAMO's fluff alone is about a third more area than BONK's body.
 */
export function heroArea(kind: 'bonk' | 'samo'): number {
  let a = areas.get(kind);
  if (a !== undefined) return a;
  const K = 4;
  const c = document.createElement('canvas');
  c.width = 140 * K;
  c.height = 140 * K;
  const g = c.getContext('2d', { willReadFrequently: true })!;
  g.setTransform(K, 0, 0, K, 70 * K, 130 * K);
  for (const p of kind === 'bonk' ? [BODY, BONK_EARS] : [SAMO_FLUFF, SAMO_EARS]) g.fill(p);
  const d = g.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) n += d[i] / 255;
  a = n / (K * K);
  areas.set(kind, a);
  return a;
}

/** Draw a hero with its feet at (x, y), `size` stage px tall. */
export function drawHero(g: G, kind: Kind, x: number, y: number, size: number, pose: Pose = {}): void {
  const alpha = clamp(pose.alpha ?? 1);
  if (size < 0.5 || alpha <= 0.01) return;
  const lit = clamp(pose.lit ?? 1);
  if (alpha > 0.99 && lit > 0.98) {
    paintHero(g, kind, x, y, size, pose);
    return;
  }
  // Fading or out of the light: paint into a layer first, so the character fades as one piece (no part shows through
  // another) and its shade tints toward the night's blue instead of greying or browning. The shadow stays out of the
  // layer, so it stays dark.
  if (pose.shadow !== false) {
    g.save();
    g.globalAlpha *= alpha;
    heroShadow(g, x, y, size);
    g.restore();
  }
  drawLayered(g, x - size * 0.95, y - size * 1.45, x + size * 0.95, y + size * 0.15, alpha, lit, (lg) => paintHero(lg, kind, x, y, size, { ...pose, shadow: false }), 0.7, pose.sweep);
}

/**
 * Where a character drawn by drawHero (feet at `y`, `size` tall, lit `lit`) has its top-down light edge, in the world y
 * of g's current transform: lit above it, night below. A crown it wears turns there too.
 */
export function heroEdgeY(g: G, y: number, size: number, lit: number): number {
  const s = Math.abs(g.getTransform().d) || 1;
  const px = g.canvas.width / 1280;
  const top = y - 1.45 * size;
  const span = 1.6 * size;
  const crisp = (2 * px) / s;
  const band = (8 * px) / s;
  return top - band + (span + crisp + band) * clamp((lit - 0.3) / 0.7);
}

/**
 * Paint something into a layer first, then put it on the stage at `alpha`: it fades as one piece (no part shows
 * through another), and out of the light (lit < 1) its colour drains and it takes the night's blue, like a character.
 * Light arriving (lit from 0.3 up to 1) lights it from the top down with a crisp edge, so a half-lit character is lit
 * above and dark below rather than a muddy blend of the two. (x0, y0)–(x1, y1) bounds it in the current transform's
 * space. `night` is how deep the unlit look's blue is: 0.7 for characters, 0.9 for props, so a dark parcel or box
 * never outshines the dark characters. With `sweep`, the light's edge runs along that line instead (a light sliding
 * off sideways), and `lit` sets only how dark the rest is.
 */
export function drawLayered(g: G, x0: number, y0: number, x1: number, y1: number, alpha: number, lit: number, paint: (lg: G) => void, night = 0.7, sweep?: Sweep): void {
  if (alpha <= 0.01) return;
  const m = g.getTransform();
  const corners = [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ].map(([px, py]) => ({ x: m.a * px + m.c * py + m.e, y: m.b * px + m.d * py + m.f }));
  const bx = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.x))));
  const by = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.y))));
  const bw = Math.min(g.canvas.width, Math.ceil(Math.max(...corners.map((p) => p.x)))) - bx;
  const bh = Math.min(g.canvas.height, Math.ceil(Math.max(...corners.map((p) => p.y)))) - by;
  if (bw < 1 || bh < 1) return;
  heroLayer ??= document.createElement('canvas');
  if (heroLayer.width < bw || heroLayer.height < bh) {
    heroLayer.width = Math.max(heroLayer.width, bw);
    heroLayer.height = Math.max(heroLayer.height, bh);
  }
  const lg = heroLayer.getContext('2d')!;
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.globalCompositeOperation = 'source-over';
  lg.globalAlpha = 1;
  lg.clearRect(0, 0, bw, bh);
  lg.setTransform(m.a, m.b, m.c, m.d, m.e - bx, m.f - by);
  paint(lg);
  if (lit <= 0.98) {
    lg.setTransform(1, 0, 0, 1, 0, 0);
    const layer = (c: HTMLCanvasElement | null): HTMLCanvasElement => {
      const l = c ?? document.createElement('canvas');
      if (l.width < bw || l.height < bh) {
        l.width = Math.max(l.width, bw);
        l.height = Math.max(l.height, bh);
      }
      return l;
    };
    // How much light has arrived, and how dark the rest is: the full night look at lit 0.3, darker below that.
    const f = sweep ? 1 : clamp((lit - 0.3) / 0.7);
    const k = Math.max(night, 1 - lit);
    if (f > 0.001) {
      litLayer = layer(litLayer);
      const cg = litLayer.getContext('2d')!;
      cg.globalCompositeOperation = 'copy';
      cg.drawImage(heroLayer, 0, 0, bw, bh, 0, 0, bw, bh);
    }
    // The night version: the colour drains first, then the night's blue comes in. A straight mix toward blue would
    // take an orange dog through grey-mauve on the way.
    drainLayer = layer(drainLayer);
    const dg = drainLayer.getContext('2d')!;
    dg.globalCompositeOperation = 'copy';
    dg.filter = `grayscale(${drainOf(k).toFixed(3)})`;
    dg.drawImage(heroLayer, 0, 0, bw, bh, 0, 0, bw, bh);
    dg.filter = 'none';
    lg.globalCompositeOperation = 'copy';
    lg.drawImage(drainLayer, 0, 0, bw, bh, 0, 0, bw, bh);
    lg.globalCompositeOperation = 'source-atop';
    lg.fillStyle = withAlpha(NIGHT_TINT, k);
    lg.fillRect(0, 0, bw, bh);
    if (f > 0.001 && litLayer) {
      // The true colours from the top down to the light's edge, then a narrow band of their grey, then the night
      // version: the edge passes through neutral grey. Blended straight into the night's blue, a warm colour goes
      // through rose and mauve, and any soft blend of a saturated colour into grey goes dusty (red turns rose), so the
      // lit edge itself is crisp: 2 stage px on screen. The grey then fades into the night over 8 px, whatever the
      // character's size (a band in proportion to a big layer read as a stripe of glare).
      const px = g.canvas.width / 1280;
      const crisp = 2 * px;
      const band = 8 * px;
      // A point on the light's edge, and the direction from the light into the dark, in the layer's pixels.
      let p = { x: 0, y: 0 };
      let n = { x: 0, y: 1 };
      if (sweep) {
        const at = (q: Pt) => ({ x: m.a * q.x + m.c * q.y + m.e - bx, y: m.b * q.x + m.d * q.y + m.f - by });
        const a = at(sweep.a);
        const b = at(sweep.b);
        const toward = at(sweep.toward);
        const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
        n = { x: -(b.y - a.y) / len, y: (b.x - a.x) / len };
        if ((toward.x - a.x) * n.x + (toward.y - a.y) * n.y > 0) n = { x: -n.x, y: -n.y };
        p = a;
      } else {
        const top = Math.min(...corners.map((q) => q.y)) - by;
        const span = Math.max(...corners.map((q) => q.y)) - by - top;
        p = { x: 0, y: top - band + (span + crisp + band) * f };
      }
      // Opaque up to d0 along n from the edge, clear from d1 on.
      const fade = (c: CanvasRenderingContext2D, d0: number, d1: number) => {
        const mask = c.createLinearGradient(p.x + n.x * d0, p.y + n.y * d0, p.x + n.x * d1, p.y + n.y * d1);
        mask.addColorStop(0, 'rgba(0, 0, 0, 1)');
        mask.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.globalCompositeOperation = 'destination-in';
        c.fillStyle = mask;
        c.fillRect(0, 0, bw, bh);
      };
      lg.globalCompositeOperation = 'source-atop';
      fade(dg, 0, band);
      lg.drawImage(drainLayer, 0, 0, bw, bh, 0, 0, bw, bh);
      const cg = litLayer.getContext('2d')!;
      fade(cg, -crisp, 0);
      lg.drawImage(litLayer, 0, 0, bw, bh, 0, 0, bw, bh);
    }
    lg.globalCompositeOperation = 'source-over';
  }
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha *= alpha;
  g.drawImage(heroLayer, 0, 0, bw, bh, bx, by, bw, bh);
  g.restore();
}

let heroLayer: HTMLCanvasElement | null = null;
let drainLayer: HTMLCanvasElement | null = null;
let litLayer: HTMLCanvasElement | null = null;

/**
 * What an unlit character, or the crown it wears, tints toward: the night's blue, deep enough that an unlit character
 * reads as shadow rather than pale stone, while its eyes and features still show. Mixed in by 1 - lit, so 70% at the
 * dimmest (lit 0.3), after the colour has drained (fully grey by half-lit), so every character goes the same blue.
 */
const NIGHT_TINT = '#2e3680';
/** Inner edges on an unlit thing: about 15% lighter than its night blue, so its shape still reads. */
const NIGHT_RIM = '#6f76ad';
const drainOf = (k: number) => clamp(k / 0.5);

/** A '#rrggbb' colour out of the light (k = 1 - lit): drained toward grey, then mixed toward the night's blue. */
export function nightHex(c: string, k: number): string {
  const p = parseInt(c.slice(1), 16);
  const [r, gr, b] = [(p >> 16) & 255, (p >> 8) & 255, p & 255];
  const y = 0.2126 * r + 0.7152 * gr + 0.0722 * b;
  const d = drainOf(k);
  const n = parseInt(NIGHT_TINT.slice(1), 16);
  const m = (v: number, s: number) => Math.round(lerp(lerp(v, y, d), (n >> s) & 255, k));
  return `rgb(${m(r, 16)}, ${m(gr, 8)}, ${m(b, 0)})`;
}

/** A soft contact shadow under a hero's feet: darkest under it and fading out, so it never reads as a hard platter. */
export function heroShadow(g: G, x: number, y: number, size: number): void {
  const rx = size * 0.52;
  const ry = size * 0.074;
  g.save();
  g.translate(x, y + size * 0.02);
  g.scale(1, ry / rx);
  const sg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
  sg.addColorStop(0, 'rgba(7, 9, 32, 0.65)');
  sg.addColorStop(0.55, 'rgba(7, 9, 32, 0.42)');
  sg.addColorStop(1, 'rgba(7, 9, 32, 0)');
  g.fillStyle = sg;
  g.beginPath();
  g.arc(0, 0, rx, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** A hero at full strength; `drawHero` fades and shades it. */
function paintHero(g: G, kind: Kind, x: number, y: number, size: number, pose: Pose): void {
  g.save();
  const s = size / HERO_H;
  unitPx = s;
  const sq = pose.squash ?? 1;
  if (pose.shadow !== false) heroShadow(g, x, y, size);
  g.save();
  g.translate(x, y);
  g.rotate(pose.lean ?? 0);
  g.scale(s / Math.sqrt(sq), s * sq);
  // Look and light, in hero units.
  const toLocal = (p: Pt): Pt => ({ x: (p.x - x) / s, y: (p.y - y) / s });
  const look = pose.look ? toLocal(pose.look) : null;
  const light = pose.light ? toLocal(pose.light) : null;
  const blink = clamp(pose.blink ?? 0);
  const mood = pose.mood ?? 'happy';
  switch (kind) {
    case 'wif':
      wif(g, look, blink, mood, light);
      break;
    case 'bonk':
      bonk(g, look, blink, mood, light);
      break;
    case 'samo':
      samo(g, look, blink, mood, light);
      break;
    case 'penguin':
      penguin(g, look, blink, mood, light);
      break;
    case 'coin':
      coinHero(g, look, blink, mood, light);
      break;
    case 'book':
      book(g, look, blink, mood, light);
      break;
  }
  g.restore();
  g.restore();
}

function vgrad(g: G, y0: number, y1: number, stops: [number, string][]): CanvasGradient {
  const lg = g.createLinearGradient(0, y0, 0, y1);
  for (const [o, c] of stops) lg.addColorStop(o, c);
  return lg;
}

/** Light on the edge facing `light`, shade on the far edge: two crescents clipped to the silhouette. */
function rimAndShade(g: G, body: Path2D, light: Pt | null, rim = '#fff4dc', rimW = 4, shadeW = 14, shadeA = 0.22, center: Pt = { x: 0, y: -52 }): void {
  const dir = light ? norm({ x: light.x - center.x, y: light.y - center.y }) : { x: 0.5, y: -0.86 };
  g.save();
  g.clip(body);
  const crescent = (dx: number, dy: number, color: string, a: number) => {
    const p = new Path2D();
    p.addPath(body);
    p.addPath(body, new DOMMatrix().translateSelf(dx, dy));
    g.globalAlpha = a;
    g.fillStyle = color;
    g.fill(p, 'evenodd');
  };
  crescent(dir.x * shadeW, dir.y * shadeW, '#2a0d22', shadeA);
  if (light) crescent(-dir.x * rimW, -dir.y * rimW, rim, 0.85);
  g.restore();
}

/**
 * A rim of light: an even line `w` wide just inside the outline, strongest where the outline faces `light` and gone
 * before the far side (a gradient across the shape, `r` its rough radius about `center`).
 */
function rimLine(g: G, body: Path2D, light: Pt | null, color: string, w: number, center: Pt, r: number): void {
  if (!light || w <= 0) return;
  const dir = norm({ x: light.x - center.x, y: light.y - center.y });
  const lg = g.createLinearGradient(center.x + dir.x * r, center.y + dir.y * r, center.x - dir.x * r * 0.2, center.y - dir.y * r * 0.2);
  lg.addColorStop(0, withAlpha(color, 0.9));
  lg.addColorStop(0.45, withAlpha(color, 0.75));
  lg.addColorStop(1, withAlpha(color, 0));
  g.save();
  g.clip(body);
  g.strokeStyle = lg;
  g.lineWidth = w * 2;
  g.lineJoin = 'round';
  g.stroke(body);
  g.restore();
}

function norm(p: Pt): Pt {
  const d = Math.hypot(p.x, p.y) || 1;
  return { x: p.x / d, y: p.y / d };
}

/** A pair of big eyes; `look` is in hero units. */
function eyes(g: G, cx: number, cy: number, gap: number, rx: number, ry: number, look: Pt | null, blink: number, pupil = PUPIL, white = '#fffaf2', mood: Pose['mood'] = 'happy'): void {
  const open = 1 - blink;
  const wide = mood === 'shock' ? 1.18 : 1;
  for (const sgn of [-1, 1]) {
    const ex = cx + sgn * gap;
    if (open < 0.12) {
      g.strokeStyle = pupil;
      g.lineWidth = 2.2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(ex - rx * 0.8, cy);
      g.quadraticCurveTo(ex, cy + ry * 0.35, ex + rx * 0.8, cy);
      g.stroke();
      continue;
    }
    g.fillStyle = white;
    g.beginPath();
    g.ellipse(ex, cy, rx * wide, ry * wide * open, 0, 0, Math.PI * 2);
    g.fill();
    const d = look ? norm({ x: look.x - ex, y: look.y - cy }) : { x: 0, y: 0.2 };
    const px = ex + d.x * rx * 0.32;
    const py = cy + d.y * ry * 0.3 * open;
    const pr = rx * (mood === 'shock' ? 0.46 : 0.62);
    g.save();
    g.beginPath();
    g.ellipse(ex, cy, rx * wide, ry * wide * open, 0, 0, Math.PI * 2);
    g.clip();
    g.fillStyle = pupil;
    g.beginPath();
    g.ellipse(px, py, pr, pr * 1.08, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#fff';
    g.beginPath();
    g.arc(px + pr * 0.45, py - pr * 0.5, pr * 0.38, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 0.75;
    g.beginPath();
    g.arc(px - pr * 0.35, py + pr * 0.45, pr * 0.15, 0, Math.PI * 2);
    g.fill();
    g.restore();
    if (mood === 'worried') {
      g.strokeStyle = pupil;
      g.lineWidth = 2;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(ex - rx * 0.9, cy - ry * 1.25 + sgn * -2);
      g.lineTo(ex + rx * 0.7, cy - ry * 1.25 + sgn * 2);
      g.stroke();
    }
  }
}

function mouth(g: G, x: number, y: number, w: number, mood: Pose['mood'], dark = '#5a1d38', tongue = '#ff7f98'): void {
  g.fillStyle = dark;
  g.beginPath();
  if (mood === 'shock') {
    g.ellipse(x, y + 2, w * 0.32, w * 0.42, 0, 0, Math.PI * 2);
    g.fill();
    return;
  }
  if (mood === 'worried') {
    g.strokeStyle = dark;
    g.lineWidth = 2.2;
    g.lineCap = 'round';
    g.moveTo(x - w * 0.45, y + 3);
    g.quadraticCurveTo(x, y - 3, x + w * 0.45, y + 3);
    g.stroke();
    return;
  }
  const open = mood === 'happy' ? 1 : 0.45;
  g.moveTo(x - w * 0.5, y);
  g.quadraticCurveTo(x, y + w * 0.75 * open, x + w * 0.5, y);
  g.quadraticCurveTo(x, y + w * 0.25 * open, x - w * 0.5, y);
  g.fill();
  if (mood === 'happy') {
    g.fillStyle = tongue;
    g.beginPath();
    g.ellipse(x, y + w * 0.38, w * 0.2, w * 0.13, 0, 0, Math.PI * 2);
    g.fill();
  }
}

function cheeks(g: G, x: number, y: number, gap: number, color = '#ff8aa0', a = 0.32): void {
  g.fillStyle = withAlpha(color, a);
  g.beginPath();
  g.ellipse(x - gap, y, 5.2, 3, 0, 0, Math.PI * 2);
  g.ellipse(x + gap, y, 5.2, 3, 0, 0, Math.PI * 2);
  g.fill();
}

// WIF: a round dog in a pink knit hat, the style frame's coordinates (feet at 720, 610) mapped onto hero units.
const WIF_K = 100 / 258;
const WIF = {
  earL: new Path2D('M630 430 C602 446 590 510 610 548 C630 534 646 492 656 450 Z'),
  earR: new Path2D('M810 430 C838 446 850 510 830 548 C810 534 794 492 784 450 Z'),
  body: new Path2D('M598 600 C590 478 632 348 720 342 C808 348 850 478 842 600 C800 614 640 614 598 600 Z'),
  hat: new Path2D('M622 444 C618 368 664 316 720 313 C776 316 822 368 818 444 Z'),
  ribs: new Path2D('M674 438 C668 394 680 354 702 333 M720 438 L720 318 M766 438 C772 394 760 354 738 333'),
  rim: new Path2D('M624 440 C620 370 664 320 718 314'),
};
function wif(g: G, look: Pt | null, blink: number, mood: Pose['mood'], light: Pt | null): void {
  g.save();
  g.scale(WIF_K, WIF_K);
  g.translate(-720, -610);
  const L = (p: Pt): Pt => ({ x: p.x / WIF_K + 720, y: p.y / WIF_K + 610 });
  const lk = look ? L(look) : null;
  const ear = vgrad(g, 430, 548, [[0, '#cf8a4f'], [1, '#9a5a2a']]);
  g.fillStyle = ear;
  g.fill(WIF.earL);
  g.fill(WIF.earR);
  g.fillStyle = vgrad(g, 342, 610, [[0, '#ffdca6'], [0.5, '#e9ae6a'], [1, '#a7632d']]);
  g.fill(WIF.body);
  rimAndShade(g, WIF.body, light ? L(light) : null, '#fff4dc', 10, 36, 0.22, { x: 720, y: 476 });
  const belly = g.createRadialGradient(720, 523, 0, 720, 540, 90);
  belly.addColorStop(0, '#fff3dc');
  belly.addColorStop(1, '#f6d3a0');
  g.fillStyle = belly;
  g.globalAlpha = 0.92;
  g.beginPath();
  g.ellipse(720, 540, 74, 58, 0, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  g.fillStyle = '#f6cf98';
  g.beginPath();
  g.ellipse(688, 600, 26, 11, 0, 0, Math.PI * 2);
  g.ellipse(752, 600, 26, 11, 0, 0, Math.PI * 2);
  g.fill();
  eyes(g, 720, 482, 30, 19, 22, lk, blink, '#1b1430', '#fffaf2', mood);
  g.fillStyle = '#3a2030';
  g.beginPath();
  g.ellipse(720, 508, 9.5, 7, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.45)';
  g.beginPath();
  g.ellipse(717, 505.5, 3, 1.8, 0, 0, Math.PI * 2);
  g.fill();
  mouth(g, 720, 520, 34, mood, '#6a2140');
  g.fillStyle = 'rgba(255, 138, 160, 0.32)';
  g.beginPath();
  g.ellipse(664, 512, 13, 7.5, 0, 0, Math.PI * 2);
  g.ellipse(776, 512, 13, 7.5, 0, 0, Math.PI * 2);
  g.fill();
  // The hat.
  g.fillStyle = vgrad(g, 313, 444, [[0, '#ffa6c2'], [1, '#e64a7c']]);
  g.fill(WIF.hat);
  g.strokeStyle = 'rgba(255, 189, 210, 0.5)';
  g.lineWidth = 3.5;
  g.lineCap = 'round';
  g.stroke(WIF.ribs);
  g.fillStyle = 'rgba(255, 255, 255, 0.22)';
  g.beginPath();
  g.ellipse(682, 350, 28, 12, -0.49, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#d43a6c';
  g.beginPath();
  g.roundRect(612, 428, 216, 34, 17);
  g.fill();
  g.strokeStyle = '#b92e5c';
  g.lineWidth = 3;
  g.beginPath();
  for (let x = 630; x <= 806; x += 16) {
    g.moveTo(x, 435);
    g.lineTo(x, 455);
  }
  g.stroke();
  if (light) {
    g.strokeStyle = 'rgba(255, 244, 220, 0.75)';
    g.lineWidth = 2.5;
    g.stroke(WIF.rim);
  }
  g.restore();
}

function bonk(g: G, look: Pt | null, blink: number, mood: Pose['mood'], light: Pt | null): void {
  const rimW = Math.min(4, 6 / unitPx);
  // Pointy ears, their lit edges rimmed like the body.
  g.fillStyle = '#e8853a';
  g.fill(BONK_EARS);
  rimLine(g, BONK_EARS, light, '#ffd08a', rimW, { x: 0, y: -90 }, 40);
  g.fillStyle = '#ffe2bd';
  g.beginPath();
  g.moveTo(-34, -78);
  g.lineTo(-31, -102);
  g.lineTo(-19, -90);
  g.moveTo(34, -78);
  g.lineTo(31, -102);
  g.lineTo(19, -90);
  g.fill();
  g.fillStyle = vgrad(g, -104, 2, [[0, '#ffc27a'], [0.55, '#f08a3a'], [1, '#b85a1e']]);
  g.fill(BODY);
  // A form shadow on the half away from the light, so a giant reads round: from nothing 55% of the way across the
  // body to #B4501E at 25% on its far edge.
  if (light) {
    const side = Math.sign(light.x) || 1;
    g.save();
    g.clip(BODY);
    const fs = g.createLinearGradient(-side * 4.7, 0, -side * 47.3, 0);
    fs.addColorStop(0, 'rgba(180, 80, 30, 0)');
    fs.addColorStop(1, 'rgba(180, 80, 30, 0.25)');
    g.fillStyle = fs;
    g.fillRect(-50, -110, 100, 115);
    g.restore();
  }
  // The shade on the far edge, then a warm rim from the spotlight: an even line inside the outline on the side facing
  // the light (about 6 world px at most, so about 4 px on screen when a giant is seen from far back).
  rimAndShade(g, BODY, light, '#ffd08a', 0);
  rimLine(g, BODY, light, '#ffd08a', rimW, { x: 0, y: -52 }, 50);
  // Cream face and belly, modelled in three flat steps: each lighter step smaller and nearer the light, so it reads
  // round however big the dog is.
  const patch = new Path2D();
  patch.ellipse(0, -36, 28, 30, 0, 0, Math.PI * 2);
  patch.ellipse(-14, -50, 16, 12, 0, 0, Math.PI * 2);
  patch.ellipse(14, -50, 16, 12, 0, 0, Math.PI * 2);
  g.fillStyle = '#ecc9a8';
  g.fill(patch);
  const pc = { x: 0, y: -40 };
  const toward = light ? norm({ x: light.x - pc.x, y: light.y - pc.y }) : { x: -0.5, y: -0.86 };
  g.save();
  g.clip(patch);
  for (const [inset, shift, color] of [[0.07, 2.6, '#f6dec0'], [0.16, 5.2, '#fff1d6']] as const) {
    g.save();
    g.translate(pc.x + toward.x * shift, pc.y + toward.y * shift);
    g.scale(1 - inset, 1 - inset);
    g.translate(-pc.x, -pc.y);
    g.fillStyle = color;
    g.fill(patch);
    g.restore();
  }
  g.restore();
  // Shiba brow dots.
  g.fillStyle = '#fff1d6';
  g.beginPath();
  g.ellipse(-12, -80, 4.5, 3, 0, 0, Math.PI * 2);
  g.ellipse(12, -80, 4.5, 3, 0, 0, Math.PI * 2);
  g.fill();
  eyes(g, 0, -68, 12, 7.2, 8.4, look, blink, '#1b1430', '#fffaf2', mood);
  g.fillStyle = '#2b1a20';
  g.beginPath();
  g.ellipse(0, -54, 4.2, 3, 0, 0, Math.PI * 2);
  g.fill();
  mouth(g, 0, -48, 13, mood, '#6a2140');
  cheeks(g, 0, -52, 21);
  // The bat, held up over the shoulder: the knob under the paw, the barrel clear of the head, so it reads at any size.
  g.save();
  g.translate(33, -30);
  g.rotate(0.36);
  g.fillStyle = vgrad(g, -80, 8, [[0, '#f8d6a2'], [0.55, '#d8955a'], [1, '#a5642c']]);
  g.beginPath();
  g.moveTo(-3.6, 5);
  g.bezierCurveTo(-4, -18, -10.5, -40, -10.5, -64);
  g.quadraticCurveTo(-10.5, -80, 0, -80);
  g.quadraticCurveTo(10.5, -80, 10.5, -64);
  g.bezierCurveTo(10.5, -40, 4, -18, 3.6, 5);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(92, 42, 12, 0.6)';
  g.lineWidth = Math.min(2.2, 2.6 / unitPx);
  g.stroke();
  g.fillStyle = 'rgba(255, 246, 224, 0.5)';
  g.beginPath();
  g.ellipse(-5, -58, 2.2, 15, 0.04, 0, Math.PI * 2);
  g.fill();
  // Grip tape above the paw, and the knob below it.
  g.fillStyle = '#3b2233';
  g.beginPath();
  g.roundRect(-4.4, -27, 8.8, 15, 2);
  g.fill();
  g.beginPath();
  g.ellipse(0, 7, 6.2, 3.6, 0, 0, Math.PI * 2);
  g.fill();
  // The paw.
  g.fillStyle = '#ffdcb0';
  g.beginPath();
  g.ellipse(0, -4, 8.5, 7, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(150, 80, 40, 0.35)';
  g.lineWidth = Math.min(1.5, 2 / unitPx);
  g.stroke();
  g.restore();
}

/**
 * One outline around a ring of overlapping circles, listed clockwise on screen from the bottom left, closed by a
 * gentle curve along `floor`: a fluffy silhouette that fills, shades and rims as a single shape.
 */
function scallopPath(circles: readonly (readonly [number, number, number])[], centre: Pt, floor: number): Path2D {
  type C = readonly [number, number, number];
  const meet = ([ax, ay, ar]: C, [bx, by, br]: C): Pt => {
    const dx = bx - ax;
    const dy = by - ay;
    const d = Math.hypot(dx, dy);
    const l = (ar * ar - br * br + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, ar * ar - l * l));
    const mx = ax + (dx * l) / d;
    const my = ay + (dy * l) / d;
    const p1 = { x: mx - (dy * h) / d, y: my + (dx * h) / d };
    const p2 = { x: mx + (dy * h) / d, y: my - (dx * h) / d };
    const far = (p: Pt) => Math.hypot(p.x - centre.x, p.y - centre.y);
    return far(p1) > far(p2) ? p1 : p2;
  };
  const ang = (c: C, p: Pt) => Math.atan2(p.y - c[1], p.x - c[0]);
  const n = circles.length;
  const first = circles[0];
  const last = circles[n - 1];
  const reach = (c: C) => Math.sqrt(Math.max(0, c[2] ** 2 - (floor - c[1]) ** 2));
  const start = { x: first[0] - reach(first), y: floor };
  const end = { x: last[0] + reach(last), y: floor };
  const p = new Path2D();
  p.moveTo(start.x, start.y);
  for (let i = 0; i < n; i++) {
    const c = circles[i];
    const a0 = i === 0 ? ang(c, start) : ang(c, meet(circles[i - 1], c));
    const a1 = i === n - 1 ? ang(c, end) : ang(c, meet(c, circles[i + 1]));
    p.arc(c[0], c[1], c[2], a0, a1, false);
  }
  p.quadraticCurveTo(0, floor + 3, start.x, start.y);
  p.closePath();
  return p;
}

/** SAMO's ruff and body as one shape. */
const SAMO_FLUFF = scallopPath(
  [[-30, -6, 13], [-42, -20, 15], [-47, -44, 15], [-42, -68, 14], [-26, -90, 15], [0, -98, 15], [26, -90, 15], [42, -68, 14], [47, -44, 15], [42, -20, 15], [30, -6, 13]],
  { x: 0, y: -52 },
  1.5,
);

function samo(g: G, look: Pt | null, blink: number, mood: Pose['mood'], light: Pt | null): void {
  const fur = vgrad(g, -116, 2, [[0, '#ffffff'], [0.62, '#eceefc'], [1, '#c6caee']]);
  g.fillStyle = fur;
  // Ears.
  g.fill(SAMO_EARS);
  g.fillStyle = '#ffc3d1';
  g.beginPath();
  g.moveTo(-31, -90);
  g.lineTo(-29, -112);
  g.lineTo(-19, -99);
  g.moveTo(31, -90);
  g.lineTo(29, -112);
  g.lineTo(19, -99);
  g.fill();
  g.fillStyle = fur;
  g.fill(SAMO_FLUFF);
  rimAndShade(g, SAMO_FLUFF, light, '#ffffff', 4, 16, 0.16);
  eyes(g, 0, -64, 13, 7.5, 8.6, look, blink, '#1b1430', '#ffffff', mood);
  g.fillStyle = '#201828';
  g.beginPath();
  g.ellipse(0, -50, 4.6, 3.3, 0, 0, Math.PI * 2);
  g.fill();
  mouth(g, 0, -44, 15, mood, '#4a2036');
  cheeks(g, 0, -48, 22, '#ff9ab0', 0.4);
}

function penguin(g: G, look: Pt | null, blink: number, mood: Pose['mood'], light: Pt | null): void {
  // Flippers.
  g.fillStyle = '#2b3ea8';
  g.beginPath();
  g.ellipse(-47, -40, 9, 24, 0.35, 0, Math.PI * 2);
  g.ellipse(47, -40, 9, 24, -0.35, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = vgrad(g, -104, 2, [[0, '#6f8cff'], [0.55, '#3f58d8'], [1, '#22308f']]);
  g.fill(BODY);
  rimAndShade(g, BODY, light, '#e6ecff');
  // White face and belly.
  g.fillStyle = '#f5f7ff';
  g.beginPath();
  g.ellipse(0, -30, 31, 30, 0, 0, Math.PI * 2);
  g.moveTo(0, -84);
  g.bezierCurveTo(26, -84, 32, -60, 26, -50);
  g.lineTo(-26, -50);
  g.bezierCurveTo(-32, -60, -26, -84, 0, -84);
  g.fill();
  eyes(g, 0, -66, 12, 7, 8.2, look, blink, '#141a40', '#ffffff', mood);
  // Beak.
  g.fillStyle = '#ffb43d';
  g.beginPath();
  g.moveTo(-8, -55);
  g.quadraticCurveTo(0, -60, 8, -55);
  g.quadraticCurveTo(0, -45, -8, -55);
  g.fill();
  cheeks(g, 0, -54, 21, '#ff8aa0', 0.38);
  // Feet.
  g.fillStyle = '#ffa733';
  g.beginPath();
  g.ellipse(-15, -1, 12, 5, 0, 0, Math.PI * 2);
  g.ellipse(15, -1, 12, 5, 0, 0, Math.PI * 2);
  g.fill();
}

function coinHero(g: G, look: Pt | null, blink: number, mood: Pose['mood'], light: Pt | null): void {
  const R = 50;
  const cy = -R - 1;
  const rim = new Path2D();
  rim.arc(0, cy, R, 0, Math.PI * 2);
  g.fillStyle = vgrad(g, cy - R, cy + R, [[0, '#ffe7a0'], [0.5, '#ffc145'], [1, '#c77a12']]);
  g.fill(rim);
  rimAndShade(g, rim, light, '#fff8dc', 4, 12, 0.25);
  g.fillStyle = vgrad(g, cy - R, cy + R, [[0, '#ffd56a'], [1, '#e8a02a']]);
  g.beginPath();
  g.arc(0, cy, R * 0.8, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(160, 90, 10, 0.55)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(0, cy, R * 0.8, 0, Math.PI * 2);
  g.stroke();
  // Milled edge.
  g.strokeStyle = 'rgba(150, 85, 8, 0.45)';
  g.lineWidth = 1.6;
  g.beginPath();
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    g.moveTo(Math.cos(a) * R * 0.88, cy + Math.sin(a) * R * 0.88);
    g.lineTo(Math.cos(a) * R * 0.97, cy + Math.sin(a) * R * 0.97);
  }
  g.stroke();
  g.fillStyle = 'rgba(255, 255, 255, 0.35)';
  g.beginPath();
  g.ellipse(-20, cy - 26, 14, 7, -0.6, 0, Math.PI * 2);
  g.fill();
  eyes(g, 0, cy - 6, 14, 8, 9.5, look, blink, '#3a2306', '#fffaf2', mood);
  mouth(g, 0, cy + 14, 14, mood, '#7a3c08', '#ff9a7a');
}

function book(g: G, look: Pt | null, blink: number, mood: Pose['mood'], light: Pt | null): void {
  // Pages, then the cover.
  g.fillStyle = '#fff3df';
  g.beginPath();
  g.roundRect(-30, -100, 70, 98, 6);
  g.fill();
  g.strokeStyle = 'rgba(160, 130, 90, 0.5)';
  g.lineWidth = 1;
  g.beginPath();
  for (let y = -92; y < -8; y += 6) {
    g.moveTo(34, y);
    g.lineTo(38, y + 2);
  }
  g.stroke();
  const cover = new Path2D();
  cover.roundRect(-40, -104, 70, 104, 7);
  g.fillStyle = vgrad(g, -104, 0, [[0, '#6fe3b8'], [0.6, '#2fae84'], [1, '#1c7a5c']]);
  g.fill(cover);
  rimAndShade(g, cover, light, '#e8fff4', 3, 10, 0.2);
  g.fillStyle = 'rgba(10, 60, 44, 0.45)';
  g.fillRect(-40, -104, 9, 104);
  g.strokeStyle = 'rgba(232, 255, 244, 0.5)';
  g.lineWidth = 2;
  g.strokeRect(-24, -92, 46, 18);
  eyes(g, -1, -54, 12, 7, 8.2, look, blink, '#0d2a20', '#ffffff', mood);
  mouth(g, -1, -38, 13, mood, '#0d3a2a', '#ff9ab0');
}

// --- Props -------------------------------------------------------------------------------------------------------------

// The band overlaps the body (no gap for the head to show through); a groove line marks where they meet.
const CROWN = new Path2D(
  'M-11 0 L-12.5 -11 L-5.5 -4.5 L0 -14 L5.5 -4.5 L12.5 -11 L11 0 Z M-10.5 -12 a2 2 0 1 1 -4 0 a2 2 0 1 1 4 0 Z M2.3 -15.2 a2.3 2.3 0 1 1 -4.6 0 a2.3 2.3 0 1 1 4.6 0 Z M14.5 -12 a2 2 0 1 1 -4 0 a2 2 0 1 1 4 0 Z M-11 -0.6 h22 v5.6 h-22 Z',
);

export interface CrownLook {
  rot?: number;
  alpha?: number;
  glow?: number;
  /** 0..1 how solid the gold is; below 1 a thin gold rim keeps the shape. */
  fill?: number;
  /** Vertical scale about the base: under 1 lies it flat on the floor. */
  squash?: number;
  /** 0..1 how lit its wearer is: unlit, it takes the same night-blue tint as the characters and loses its glow. */
  lit?: number;
  /** 0..1 a dark navy outline about 2 px wide, so it stands out against gold behind it (lit windows, say). */
  ink?: number;
  /** 0..1 how firmly it sits on a head: a soft shadow on the head under its band. */
  seat?: number;
  /**
   * Worn: its wearer's light edge, as the world y of a top-down edge (heroEdgeY) or as a sideways one (a Sweep). It is
   * gold on the light's side of it and night blue beyond, exactly where its wearer is, and glows only as far as it is lit.
   */
  edge?: number | Sweep;
}

/** The crown, its base centred on (x, y), `w` stage px wide. */
export function drawCrown(g: G, x: number, y: number, w: number, o: CrownLook = {}): void {
  const alpha = o.alpha ?? 1;
  const solid = clamp(o.fill ?? 1);
  if (alpha <= 0.003 || w <= 0.3) return;
  const k = w / 27;
  const lit = clamp(o.lit ?? 1);
  if (o.edge !== undefined) {
    // Split at its wearer's light edge, in the world. The crown runs about 20 units above its seat point and 6 below,
    // 13.5 either side.
    const edge = o.edge;
    const top = y - 20 * k;
    const bottom = y + 6 * k;
    let share: number;
    const lightSide = new Path2D();
    if (typeof edge === 'number') {
      share = clamp((edge - top) / (bottom - top));
      lightSide.rect(x - 60 * k, top - 40 * k, 120 * k, edge - (top - 40 * k));
    } else {
      const len = Math.hypot(edge.b.x - edge.a.x, edge.b.y - edge.a.y) || 1;
      const ux = (edge.b.x - edge.a.x) / len;
      const uy = (edge.b.y - edge.a.y) / len;
      // n points from the line into the light.
      let nx = -uy;
      let ny = ux;
      if ((edge.toward.x - edge.a.x) * nx + (edge.toward.y - edge.a.y) * ny < 0) {
        nx = -nx;
        ny = -ny;
      }
      const d = (x - edge.a.x) * nx + (y - 7 * k - edge.a.y) * ny;
      share = clamp(0.5 + d / (2 * (13.5 * k * Math.abs(nx) + 13 * k * Math.abs(ny))));
      const R = 4000;
      lightSide.moveTo(edge.a.x - ux * R, edge.a.y - uy * R);
      lightSide.lineTo(edge.a.x + ux * R, edge.a.y + uy * R);
      lightSide.lineTo(edge.a.x + ux * R + nx * R, edge.a.y + uy * R + ny * R);
      lightSide.lineTo(edge.a.x - ux * R + nx * R, edge.a.y - uy * R + ny * R);
      lightSide.closePath();
    }
    const rest = { ...o, edge: undefined };
    if (share >= 0.999) return drawCrown(g, x, y, w, { ...rest, lit: Math.max(lit, 0.99) });
    const dark = Math.min(lit, 0.3);
    if (share <= 0.001) return drawCrown(g, x, y, w, { ...rest, lit: dark, glow: 0 });
    drawGlow(g, GOLD, x, y - 7 * k, 34 * k, (o.glow ?? 0.6) * alpha * (0.3 + 0.7 * solid) * share);
    drawCrown(g, x, y, w, { ...rest, lit: dark, glow: 0 });
    g.save();
    g.clip(lightSide);
    drawCrown(g, x, y, w, { ...rest, lit: 1, glow: 0 });
    g.restore();
    return;
  }
  // It sits just above its wearer's head, and light arrives from the top down, so it takes the light as drawHero's
  // edge crosses it: at its tips at lit 0.42, at its band at 0.52. Unlit below that, darker under 0.3.
  const night = lit < 0.3 ? 1 - lit : 0.7 * (1 - clamp((lit - 0.42) / 0.1));
  const tint = (c: string) => (night > 0.005 ? nightHex(c, night) : c);
  drawGlow(g, GOLD, x, y - 7 * k, 34 * k, (o.glow ?? 0.6) * alpha * (0.3 + 0.7 * solid) * clamp((lit - 0.3) / 0.7) ** 2 * clamp(1 - night / 0.7));
  if (night > 0.005 && night < 0.695) {
    // Part lit, like its wearer: gold above an edge and night blue below it, never a blend (a part-drained gold reads
    // beige). The edge runs from its base (lit) up to its tips (unlit), with a 2-unit soft step.
    const edge = lerp(6, -18, night / 0.7);
    drawCrown(g, x, y, w, { ...o, lit: 0.3, glow: 0 });
    const band = (y0: number, y1: number, a: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(o.rot ?? 0);
      g.scale(k, k * (o.squash ?? 1));
      g.beginPath();
      g.rect(-30, y0, 60, y1 - y0);
      g.scale(1 / k, 1 / (k * (o.squash ?? 1)));
      g.rotate(-(o.rot ?? 0));
      g.translate(-x, -y);
      g.clip();
      drawCrown(g, x, y, w, { ...o, lit: 1, glow: 0, alpha: alpha * a });
      g.restore();
    };
    band(-30, edge - 1, 1);
    band(edge - 1, edge + 1, 0.5);
    return;
  }
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.rotate(o.rot ?? 0);
  g.scale(k, k * (o.squash ?? 1));
  const seat = clamp(o.seat ?? 0) * solid;
  if (seat > 0.01) {
    // Where it sits: a soft warm shadow on the head just under the band.
    g.save();
    g.globalCompositeOperation = 'multiply';
    g.globalAlpha *= 0.55 * seat;
    g.translate(0, 5.4);
    g.scale(1, 0.14);
    const sg = g.createRadialGradient(0, 0, 0, 0, 0, 13);
    sg.addColorStop(0, tint('#b4581c'));
    sg.addColorStop(0.6, tint('#b4581c'));
    sg.addColorStop(1, 'rgba(255, 255, 255, 0)');
    g.fillStyle = sg;
    g.beginPath();
    g.arc(0, 0, 13, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const fill = g.createLinearGradient(0, -16, 0, 5);
  fill.addColorStop(0, tint('#fff0b8'));
  fill.addColorStop(0.5, tint(GOLD));
  fill.addColorStop(1, tint('#e0901c'));
  g.lineJoin = 'round';
  g.save();
  g.globalAlpha *= solid;
  // A warm edge in proportion to the crown: 2.2% of its width, at least 1.2 world px, outside the gold (the stroke is
  // drawn first, so half of it shows). Inked, a 2 px navy line instead.
  const ink = clamp(o.ink ?? 0);
  const edge = tint('#7a4410');
  g.strokeStyle = edge;
  g.lineWidth = lerp((2 * Math.max(0.022 * w, 1.2)) / k, 4 / k, ink);
  g.stroke(CROWN);
  if (ink > 0.01) {
    g.strokeStyle = `rgba(20, 22, 52, ${ink})`;
    g.stroke(CROWN);
  }
  g.fillStyle = fill;
  g.fill(CROWN);
  // Unlit, its inner edges and groove catch a little night light instead of going dark: lines about 15% lighter than
  // its night-blue gold, so its prongs, balls and band still read as a crown in the dark.
  const moon = clamp((night - 0.35) / 0.35);
  if (moon > 0.01) {
    g.save();
    g.clip(CROWN);
    g.strokeStyle = withAlpha(NIGHT_RIM, moon);
    g.lineWidth = 2.4 / k;
    g.stroke(CROWN);
    g.restore();
  }
  // The groove where the band meets the body.
  const groove = (c: string, a: number) => {
    g.strokeStyle = c;
    g.globalAlpha = a;
    g.lineWidth = Math.max(0.022 * w, 1.2) / k;
    g.beginPath();
    g.moveTo(-10.4, 0.6);
    g.lineTo(10.4, 0.6);
    g.stroke();
  };
  const a0 = g.globalAlpha;
  if (moon < 1) groove(edge, a0 * 0.55 * (1 - moon));
  if (moon > 0.01) groove(NIGHT_RIM, a0 * moon);
  g.restore();
  if (solid < 1) {
    // About 2 px on screen at any size.
    g.strokeStyle = withAlpha(GOLD_HI, 0.9 * (1 - solid));
    g.lineWidth = 2 / k;
    g.stroke(CROWN);
  }
  g.restore();
}

/** A sparkle, `r` px. */
export function drawSparkle(g: G, x: number, y: number, r: number, alpha: number, color = '#fff6cf'): void {
  if (alpha <= 0.01 || r <= 0.2) return;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  g.translate(x, y);
  g.scale(r / 10, r / 10);
  g.beginPath();
  g.moveTo(0, -10);
  g.quadraticCurveTo(1.4, -1.4, 10, 0);
  g.quadraticCurveTo(1.4, 1.4, 0, 10);
  g.quadraticCurveTo(-1.4, 1.4, -10, 0);
  g.quadraticCurveTo(-1.4, -1.4, 0, -10);
  g.fill();
  g.restore();
}

/** A gold coin, radius r, with a spark trail behind it along (vx, vy). */
export function drawCoin(g: G, x: number, y: number, r: number, vx = 0, vy = 0, alpha = 1): void {
  if (alpha <= 0.01 || r <= 0.2) return;
  g.save();
  g.globalAlpha *= alpha;
  const sp = Math.hypot(vx, vy);
  if (sp > 0.01) {
    g.fillStyle = '#ffd36b';
    for (let k = 1; k <= 8; k++) {
      const f = 1 - k / 9;
      g.globalAlpha = alpha * 0.6 * f;
      g.beginPath();
      g.arc(x - (vx / sp) * k * r * 1.45, y - (vy / sp) * k * r * 1.45, r * 0.5 * f, 0, Math.PI * 2);
      g.fill();
    }
    g.globalAlpha = alpha;
  }
  drawGlow(g, GOLD, x, y, r * 2.6, 0.35);
  g.fillStyle = GOLD;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = GOLD_LO;
  g.lineWidth = Math.max(0.8, r * 0.15);
  g.beginPath();
  g.arc(x, y, r * 0.62, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#fff6d6';
  g.beginPath();
  g.arc(x - r * 0.32, y - r * 0.32, r * 0.22, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** A dashed circle: where something used to be, at honest area. */
export function drawGhost(g: G, x: number, y: number, r: number, alpha: number, t: number, color = GOLD): void {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha *= alpha;
  drawGlow(g, color, x, y, r * 1.08, 0.08);
  g.strokeStyle = withAlpha(color, 0.85);
  g.lineWidth = 2;
  g.setLineDash([10, 9]);
  g.lineDashOffset = -t * 12;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

/** A ray of attention from a creature's eyes to its target: thin, warm, additive. */
export function drawRay(g: G, from: Pt, to: Pt, alpha: number, width = 1.4): void {
  if (alpha <= 0.01) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  const lg = g.createLinearGradient(from.x, from.y, to.x, to.y);
  lg.addColorStop(0, withAlpha(LIGHT, 0.05 * alpha));
  lg.addColorStop(1, withAlpha(LIGHT, 0.55 * alpha));
  g.strokeStyle = lg;
  g.lineWidth = width;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(from.x, from.y);
  g.lineTo(to.x, to.y);
  g.stroke();
  g.restore();
}

// --- Type on the stage -------------------------------------------------------------------------------------------------

/** A small name tag on a dark pill, e.g. a ticker under a character. */
export function drawTag(g: G, s: string, x: number, y: number, alpha: number, color = GOLD, size = 13, ring = color): void {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha *= alpha;
  setFont(g, size, 800, 1.5);
  const w = g.measureText(s).width + size * 1.3;
  const h = size * 1.75;
  g.fillStyle = 'rgba(10, 10, 32, 0.72)';
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  g.fill();
  g.strokeStyle = withAlpha(ring, 0.45);
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(s, x + 0.75, y + 1);
  g.restore();
}

/** A label: bold type with a soft dark halo so it reads over light and dark alike. */
export function drawLabel(g: G, s: string, x: number, y: number, size: number, alpha: number, color = CAPTION, align: CanvasTextAlign = 'center', weight = 800): number {
  setFont(g, size, weight, 0);
  const w = g.measureText(s).width;
  if (alpha <= 0.01) return w;
  g.save();
  g.globalAlpha *= alpha;
  g.textAlign = align;
  g.textBaseline = 'alphabetic';
  g.shadowColor = 'rgba(2, 3, 13, 0.85)';
  g.shadowBlur = size * 0.45;
  g.shadowOffsetY = 2;
  g.fillStyle = color;
  g.fillText(s, x, y);
  g.restore();
  return w;
}

export interface CaptionChunk {
  text: string;
  start: number;
  end: number;
}

/**
 * The narration as captions: one short phrase at a time, low on the frame, so the film reads with the sound off.
 * Pass every phrase of the film in order. A phrase holds until the next one starts when that's soon (Whisper's word
 * ends run early), else 0.8 s after it's spoken; it fades in and out in about 0.1 s. A film may pass its cuts (in
 * order): then no phrase outlasts the first cut after its last word, so none carries into the next scene, and the
 * subtitler's rule holds: nothing appears, changes or leaves within 0.5 s of a cut; such a moment moves onto the cut.
 */
export function drawCaption(g: G, chunks: readonly CaptionChunk[], t: number, cuts: readonly number[] = []): void {
  // A phrase holds until the next one starts when the gap is under 1.5 s and no cut falls between. At that hand-over the
  // pill stays and resizes while the old words fade out in 0.06 s and the new ones fade in: the band never blinks empty,
  // and no frame shows two phrases. A phrase after a pause or a cut rises in on its own, and the last before a pause
  // fades 0.8 s after its end, or by the cut. A moment moved onto a cut is no hand-over: the old phrase leaves on the
  // cut and the new one rises in on it.
  const SWAP = 0.06;
  const SNAP = 0.5;
  const cutAfter = (c: CaptionChunk) => cuts.find((x) => x > c.end) ?? Infinity;
  const onCut = (x: number) => {
    let [at, near] = [x, SNAP];
    for (const k of cuts) if (Math.abs(k - x) < near) [at, near] = [k, Math.abs(k - x)];
    return at;
  };
  for (let i = 0; i < chunks.length; i++) {
    const c = chunks[i];
    const prev = chunks[i - 1];
    const next = chunks[i + 1];
    const from = c.start - 0.04;
    const holds = !!next && next.start - c.end < 1.5 && next.start - 0.04 <= cutAfter(c);
    const to = holds ? next.start - 0.04 : Math.min(c.end + 0.8, cutAfter(c));
    // Never so close to one cut at both ends that it would vanish.
    const snaps = onCut(to) > onCut(from);
    const t0 = snaps ? onCut(from) : from;
    const until = snaps ? onCut(to) : to;
    const held = holds && !cuts.includes(until);
    const handed = !!prev && c.start - prev.end < 1.5 && from <= cutAfter(prev) && !cuts.includes(t0);
    if (t < t0 || t >= until) continue;
    g.save();
    setFont(g, 30, 700, 0.2);
    const wOf = (x: CaptionChunk) => g.measureText(x.text).width;
    let w = wOf(c);
    let pill = 1;
    let text = 1;
    if (handed && t < t0 + SWAP) {
      const u = (t - t0) / SWAP;
      w = lerp(wOf(prev), w, 0.5 + u / 2);
      text = u;
    } else if (!handed) {
      pill = text = easeOut(prog(t, t0, t0 + 0.14));
    }
    if (held && t > until - SWAP) {
      const u = (t - (until - SWAP)) / SWAP;
      w = lerp(w, wOf(next), u / 2);
      text = Math.min(text, 1 - u);
    } else if (!held) {
      const out = 1 - prog(t, until - 0.1, until);
      pill = Math.min(pill, out);
      text = Math.min(text, out);
    }
    g.restore();
    const y = 672 + (handed ? 0 : (1 - easeOut(prog(t, t0, t0 + 0.24))) * 6);
    g.save();
    g.globalAlpha = pill;
    g.fillStyle = 'rgba(4, 4, 18, 0.42)';
    g.beginPath();
    g.roundRect(W / 2 - w / 2 - 18, y - 30, w + 36, 44, 14);
    g.fill();
    g.restore();
    drawLabel(g, c.text, W / 2, y, 30, text, CAPTION, 'center', 700);
    return;
  }
}

/** The series mark, top left. */
export function drawSeriesMark(g: G, label: string, alpha: number): void {
  if (alpha <= 0.01) return;
  g.save();
  // Cream, not gold: gold means light.
  g.globalAlpha *= alpha * 0.55;
  setFont(g, 18, 700, 2);
  g.fillStyle = '#f3e6c8';
  g.textBaseline = 'alphabetic';
  g.fillText(label, 52, 56);
  g.restore();
}

/** A full-stage veil of night, for cuts and the end card. */
export function veil(g: G, alpha: number, color = NIGHT_TOP): void {
  if (alpha <= 0.003) return;
  g.save();
  g.globalAlpha = clamp(alpha);
  g.fillStyle = color;
  g.fillRect(-W * 4, -H * 4, W * 9, H * 9);
  g.restore();
}

/** The radius of a circle whose area is `usd` at `pxPerUsd` square px per dollar. */
export const areaR = (usd: number, pxPerUsd: number) => Math.sqrt((usd * pxPerUsd) / Math.PI);

/** A gentle hover for things that float. */
export const bob = (t: number, seed: number, amp = 3) => Math.sin(t * 1.6 + seed * 6.28) * amp;

/** easeInOut over [a, b]. */
export const ease = (t: number, a: number, b: number) => easeInOut(prog(t, a, b));

// --- The stage the films are played on -------------------------------------------------------------------------------

/** Where the characters stand. */
export const FLOOR = 604;

/** Two '#rrggbb' colours mixed, as rgb(). */
export function mixHex(a: string, b: string, p: number): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const m = (s: number) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, p));
  return `rgb(${m(16)}, ${m(8)}, ${m(0)})`;
}

/** The stars above the stage, kept in screen space so they stay points at any zoom; on a dive they stream past. */
const STARS = (() => {
  const r = rng(5);
  return Array.from({ length: 170 }, (_, i) => ({ x: -400 + r() * 2080, y: -1120 + r() * 1080, s: 0.5 + r() * 1.3, a: 0.25 + 0.55 * r(), w: 0.8 + r(), i }));
})();
export function drawStars(g: G, cam: Cam, t: number, alpha: number): void {
  if (alpha <= 0.01) return;
  g.save();
  g.fillStyle = '#dfe4ff';
  const grow = clamp(cam.zoom ** 0.12, 0.85, 1.7);
  for (const s of STARS) {
    const p = toScreen(cam, s);
    if (p.x < -4 || p.x > W + 4 || p.y < -4 || p.y > H + 4) continue;
    g.globalAlpha = alpha * s.a * (0.75 + 0.25 * Math.sin(t * s.w + s.i));
    g.beginPath();
    g.arc(p.x, p.y, s.s * grow, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

export interface Beam {
  top: Pt;
  foot: Pt;
  half: number;
  power: number;
  /** How far its pool on the floor has grown, 0..1 (default 1): a light still coming down hasn't reached the floor. */
  pool?: number;
}
export interface Hero {
  kind: Kind;
  x: number;
  size: number;
  pose: Pose;
}
export interface StageSpec {
  cam: Cam;
  ambient: number;
  /** Where each creature looks. */
  look: (c: Creature) => Pt;
  light: Pt | null;
  power: number;
  eyes?: (c: Creature) => number;
  /** How brightly each creature's eyes glow. */
  glow?: (c: Creature) => number;
  /** How far out of focus each creature is (see drawCreature). */
  defocus?: (c: Creature) => number;
  /** A creature's hop: how far it is lifted (stage units) and stretched (1 at rest; under 1 squashed). */
  hop?: (c: Creature) => { lift: number; stretch: number } | null;
  beams: Beam[];
  heroes: Hero[];
  /** Behind the crowd. */
  back?: (g: G) => void;
  /** In front of the crowd and the light, behind the characters: rays of attention go here, so faces stay clear. */
  under?: (g: G) => void;
  /** In front of the characters, behind the near row. */
  mid?: (g: G) => void;
  /** In front of everything on the stage, the near row included. */
  front?: (g: G) => void;
  /** The stars' brightness. */
  sky?: number;
}

/** The night, the crowd in its three rows, the spotlights and the characters, under one camera. */
export function drawStage(g: G, crowd: readonly Creature[], t: number, sp: StageSpec): void {
  withCam(g, sp.cam, () => drawNight(g, t, sp.ambient));
  drawStars(g, sp.cam, t, sp.sky ?? 0.8);
  withCam(g, sp.cam, () => {
    sp.back?.(g);
    const row = (n: number) => {
      for (const c of crowd) {
        if (c.row !== n) continue;
        const hop = sp.hop?.(c);
        drawCreature(g, c, { at: sp.look(c), light: sp.light, power: sp.power }, t, { eyes: sp.eyes?.(c) ?? 1, glow: sp.glow?.(c), defocus: sp.defocus?.(c), lift: hop?.lift, stretch: hop?.stretch });
      }
    };
    row(0);
    row(1);
    for (const b of sp.beams) if (b.power > 0.005) drawBeam(g, b.top, b.foot, b.half, b.power, t, true, b.pool ?? 1);
    sp.under?.(g);
    for (const h of sp.heroes) drawHero(g, h.kind, h.x, FLOOR, h.size, h.pose);
    sp.mid?.(g);
    row(2);
    sp.front?.(g);
  });
}

/** A character's outline, dashed, `size` px tall with its feet at (x, y): what it used to be, at honest area. */
export function drawBodyGhost(g: G, x: number, y: number, size: number, alpha: number, t: number, color = GOLD, shape: 'body' | 'samo' = 'body'): void {
  if (alpha <= 0.01 || size < 1) return;
  const s = size / HERO_H;
  const outline = shape === 'samo' ? SAMO_FLUFF : BODY;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  g.scale(s, s);
  // SAMO's fluff dips 3 units below its feet; scaled up to a peak, that would hang the outline under the floor.
  if (shape === 'samo') g.translate(0, -3);
  // Filled faintly, ears too, so it reads as the character back then rather than an empty speech bubble.
  g.fillStyle = withAlpha(color, 0.07);
  g.fill(outline);
  g.strokeStyle = withAlpha(color, 0.85);
  g.lineWidth = 2 / s;
  g.setLineDash([10 / s, 9 / s]);
  g.lineDashOffset = (-t * 12) / s;
  g.lineJoin = 'round';
  g.stroke(outline);
  if (shape === 'samo') {
    // The ears, only where they stand out of the fluff.
    const outside = new Path2D();
    outside.rect(-400, -400, 800, 800);
    outside.addPath(SAMO_FLUFF);
    g.clip(outside, 'evenodd');
    g.fill(SAMO_EARS);
    g.stroke(SAMO_EARS);
  }
  g.restore();
}

/** A character's face, for eyes and rays to aim at. */
export const faceOf = (x: number, size: number): Pt => ({ x, y: FLOOR - size * 0.62 });
export const eyesOf = (c: Creature): Pt => ({ x: c.x, y: c.y - c.r * 2.1 * 0.6 });
/** A spotlight from above the frame onto the floor at x. */
export const beamAt = (x: number, half: number, power: number): Beam => ({ top: { x: x + 70, y: -260 }, foot: { x, y: FLOOR + 4 }, half, power });
/** A light switching on: a quick rise with one flicker. */
export const switchOn = (t: number, t0: number) => (t < t0 ? 0 : clamp((t - t0) / 0.06) * (t - t0 > 0.09 && t - t0 < 0.14 ? 0.55 : 1));

/** Something thrown in an arc from one point to another. */
export interface Flight {
  from: Pt;
  to: Pt;
  t0: number;
  dur: number;
  r: number;
}
export function flightAt(f: Flight, t: number, arc = 120): { p: Pt; v: Pt; a: number; u: number } | null {
  const u = (t - f.t0) / f.dur;
  if (u < 0 || u > 1) return null;
  const e = easeInOut(u);
  const mid = { x: (f.from.x + f.to.x) / 2, y: Math.min(f.from.y, f.to.y) - arc };
  const q = (a: number, b: number, c: number, s: number) => (1 - s) * (1 - s) * a + 2 * (1 - s) * s * b + s * s * c;
  const p = { x: q(f.from.x, mid.x, f.to.x, e), y: q(f.from.y, mid.y, f.to.y, e) };
  const e2 = Math.min(1, e + 0.03);
  const p2 = { x: q(f.from.x, mid.x, f.to.x, e2), y: q(f.from.y, mid.y, f.to.y, e2) };
  return { p, v: { x: p2.x - p.x, y: p2.y - p.y }, a: Math.min(1, u * 6, (1 - u) * 5), u };
}

/** A spark of the crowd's money: a bright point with a short tail. */
export function drawSpark(g: G, f: Flight, t: number, color: string): void {
  const s = flightAt(f, t);
  if (!s) return;
  const { p, v, a } = s;
  const len = Math.hypot(v.x, v.y) || 1;
  // A small glow, a thin tail fading out behind it, and a hot head painted on top, so it never burns to white.
  drawGlow(g, color, p.x, p.y, f.r * 3.5, 0.35 * a);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const tail = { x: p.x - (v.x / len) * f.r * 7, y: p.y - (v.y / len) * f.r * 7 };
  const lg = g.createLinearGradient(tail.x, tail.y, p.x, p.y);
  lg.addColorStop(0, withAlpha(color, 0));
  lg.addColorStop(1, withAlpha(color, 0.8 * a));
  g.strokeStyle = lg;
  g.lineWidth = f.r * 0.85;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(tail.x, tail.y);
  g.lineTo(p.x, p.y);
  g.stroke();
  g.restore();
  g.fillStyle = withAlpha(LIGHT_HOT, a);
  g.beginPath();
  g.arc(p.x, p.y, f.r * 0.8, 0, Math.PI * 2);
  g.fill();
}

/** A paper price tag on a string from (x, y), tied through a hole at its pointed left end so the hole never sits on the text. */
export interface TagHang {
  /** 1 hangs to the right of its string, -1 to the left (a mirror image, text unmirrored). */
  side?: 1 | -1;
  /** The string's length above the tag. */
  string?: number;
  /** The angle it hangs at, radians: negative swings it out, away from what it hangs on. */
  lean?: number;
}
export function drawPriceTag(g: G, x: number, y: number, s: string, a: number, t: number, seed: number, size = 18, o: TagHang = {}): void {
  if (a <= 0.01) return;
  const side = o.side ?? 1;
  g.save();
  g.globalAlpha *= clamp(a);
  g.translate(x, y);
  g.scale(side, 1);
  g.rotate((o.lean ?? 0.26) + Math.sin(t * 2.1 + seed) * 0.06 - (1 - clamp(a)) * 0.9);
  setFont(g, size, 800, 0.4);
  const h = size * 1.75;
  const top = o.string ?? 12;
  const mid = top + h / 2;
  const tip = -size * 0.75;
  const w = g.measureText(s).width + size * 1.2;
  g.fillStyle = '#fff3df';
  g.beginPath();
  g.moveTo(tip, mid);
  g.lineTo(tip + h * 0.4, top);
  g.lineTo(w, top);
  g.lineTo(w, top + h);
  g.lineTo(tip + h * 0.4, top + h);
  g.closePath();
  g.fill();
  g.fillStyle = '#15122a';
  g.beginPath();
  g.arc(0, mid, size * 0.14, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255, 243, 223, 0.8)';
  g.lineWidth = 1.3;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(0, mid);
  g.stroke();
  g.translate(size * 0.55, mid + size * 0.06);
  g.scale(side, 1);
  g.textAlign = side > 0 ? 'left' : 'right';
  g.textBaseline = 'middle';
  g.fillText(s, 0, 0);
  g.restore();
}

/** Where a crown sits on each character, as a fraction of its height above the feet. */
const CROWN_AT: Record<Kind, number> = { wif: 1.06, bonk: 0.94, samo: 0.96, penguin: 0.97, coin: 0.97, book: 0.97 };
export const crownSpot = (kind: Kind, x: number, size: number): Pt => ({ x, y: FLOOR - size * CROWN_AT[kind] });

export function drawVignette(g: G): void {
  const v = g.createRadialGradient(640, 380, 360, 640, 380, 880);
  v.addColorStop(0, 'rgba(2, 3, 13, 0)');
  v.addColorStop(1, 'rgba(2, 3, 13, 0.7)');
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
}

/**
 * Number blocks drawn inside the world can wait for the HUD pass, after the vignette, so its darkened corners never dim
 * them: queue them with onHud while drawing the world, then drawVignette and drawHud. Each keeps the transform and
 * opacity it was queued with. Only for the frame's own canvas, never an offscreen layer.
 */
let hudQueue: (() => void)[] = [];
export function onHud(g: G, draw: () => void): void {
  const m = g.getTransform();
  const a = g.globalAlpha;
  hudQueue.push(() => {
    g.save();
    g.setTransform(m);
    g.globalAlpha = a;
    draw();
    g.restore();
  });
}
/** Draws what onHud queued this frame, in order, and empties the queue. */
export function drawHud(): void {
  const queue = hudQueue;
  hudQueue = [];
  for (const draw of queue) draw();
}

/** The end card: the title spreading into place, the next episode, and where the numbers come from. */
export function drawEndCard(g: G, t: number, t0: number, title: string, next: string, credit: string): void {
  const a = easeOut(prog(t, t0, t0 + 0.9));
  if (a <= 0.01) return;
  const spread = lerp(16, 6, easeOut(prog(t, t0, t0 + 1.6)));
  text(g, title, W / 2 + spread / 2, 352, 64, CAPTION, { align: 'center', tracking: spread, alpha: a, glow: 'rgba(255, 193, 69, 0.35)' });
  const b = easeOut(prog(t, t0 + 1.1, t0 + 1.8));
  drawLabel(g, next, W / 2, 418, 26, b, '#cbbfa9', 'center', 700);
  // Low, clear of the spotlit prop above it, but above the band a player's controls cover.
  drawLabel(g, credit, W / 2, 640, 22, b * 0.75, CAPTION, 'center', 600);
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 'YYYY-MM-DD…' as 'Dec 25, 2022'. */
export const fmtDate = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
};
/** $4.30B, or $216M; `digits` adds decimals under $1B. */
export const fmtUsd = (usd: number, digits = 0) => (usd >= 1e9 ? `$${(usd / 1e9).toFixed(2)}B` : `$${(usd / 1e6).toFixed(digits)}M`);

export { FONT };
