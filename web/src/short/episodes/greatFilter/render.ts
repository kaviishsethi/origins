// The Great Filter, drawn. One function, drawFrame(t), paints the whole 1280×720 stage for time t:
// nothing here keeps state between frames, so playback, scrubbing and the .webm export are the same film.
// The only input besides t is the engine's FrameState: an export draws the grain still and faint.
//
// The world is one long volcanic caldera seen at night, in three places the camera pans between:
//   A (x 0–1280)     basalt pillars in a lava lake, one per venue; each egg is one real pool
//   B (x 1280–2560)  two cliffs over a lava chasm and the graduation bridge between them
//   C (x 2560–3840)  a cooled plateau at dawn: the verdict
// Flat fills, three tones, no outlines (docs/CHARACTER.md). Glows, shadows, haze and grain are light the
// renderer adds; the master SVGs are placed as drawn.

import { drawGrain, type Sprite } from '../../engine/assets.ts';
import { STAGE_H as H, STAGE_W as W, type FrameState } from '../../engine/types.ts';
import type { Assets } from './assets.ts';
import { STAGES, fmtPct, fmtUsd, type Story, type Venue } from './story.ts';
import {
  ACTS,
  BARS_T,
  BRIDGE_T,
  PAN_B,
  PAN_C,
  PAN_S,
  POP_T,
  REWIND_T,
  RISE_T,
  STAGE_T,
  clamp,
  easeBack,
  easeInOut,
  easeOut,
  eggDelay,
  hash,
  lerp,
  prog,
} from './timeline.ts';

const LAVA_Y = 640;
const FONT = 'Outfit, system-ui, -apple-system, sans-serif';
const INK = '#15122a';
const CREAM = '#fff3df';
const GOLD = '#ffc145';
const CORAL = '#ff7a5c';
const TEAL = '#5fd3c0';
const MUTED = 'rgba(255, 243, 223, 0.66)';
const EGG_S = 0.2;
const FOSSIL_S = 0.155;

type G = CanvasRenderingContext2D;
type RGB = [number, number, number];

// ---------------------------------------------------------------------------------------------------
// Prepared layout: everything about the film that depends on the data but not on time.
// ---------------------------------------------------------------------------------------------------

interface Slot {
  x: number;
  y: number;
  row: number;
}

interface Heap {
  slots: Slot[];
  /** rankOfSlot[s]: which pool (by survival rank) sits in slot s. Ranks die from the top down. */
  rankOfSlot: number[];
  rows: number;
}

interface PillarPlan {
  v: Venue;
  i: number;
  x: number;
  w: number;
  heap: Heap;
  /** (time, alive count) moments the eggs react to. */
  keys: [number, number][];
  /** (time, pct) moments the pillar moves to. */
  pctKeys: [number, number][];
  focus: 'best' | 'worst' | null;
  focusX: number;
}

export interface Plan {
  story: Story;
  pillars: PillarPlan[];
  bridgeHeaps: { from: Heap; to: Heap } | null;
}

function buildHeap(n: number, width: number, seed: number): Heap {
  const slots: Slot[] = [];
  let cap = Math.max(3, Math.floor((width - 8) / 13.2));
  let row = 0;
  while (slots.length < n) {
    const c = Math.min(cap, n - slots.length);
    for (let k = 0; k < c; k++) slots.push({ x: (k - (c - 1) / 2) * 13.2 + (hash(seed + slots.length) - 0.5) * 1.6, y: -row * 10.4, row });
    row++;
    cap = Math.max(2, cap - 1);
  }
  // Scatter which pools sit where, so deaths ripple through the heap instead of peeling it row by row.
  const order = slots.map((_, s) => s).sort((a, b) => hash(seed * 31 + a) - hash(seed * 31 + b));
  const rankOfSlot = new Array<number>(n);
  order.forEach((s, rank) => (rankOfSlot[s] = rank));
  return { slots, rankOfSlot, rows: row };
}

export function planFilm(story: Story): Plan {
  const N = story.venues.length;
  const span = 996;
  const w = Math.min(176, span / N - 34);
  const pillars = story.venues.map((v, i): PillarPlan => {
    const focus = v === story.best ? 'best' : v === story.worst ? 'worst' : null;
    return {
      v,
      i,
      x: 232 + (span * (i + 0.5)) / N,
      w,
      heap: buildHeap(v.n, w, i * 101 + 7),
      keys: [
        [STAGE_T[1], v.alive[1]],
        [STAGE_T[2], v.alive[2]],
        [STAGE_T[3], v.alive[3]],
        [STAGE_T[4], v.alive[4]],
        [REWIND_T, v.alive[3]],
      ],
      pctKeys: [
        [STAGE_T[1], v.pct[1]],
        [STAGE_T[2], v.pct[2]],
        [STAGE_T[3], v.pct[3]],
        [STAGE_T[4], v.pct[4]],
        [REWIND_T, v.pct[3]],
      ],
      focus,
      focusX: story.best === story.worst ? 640 : focus === 'best' ? 850 : 430,
    };
  });
  const b = story.bridge;
  return {
    story,
    pillars,
    bridgeHeaps: b ? { from: buildHeap(b.from.n, 190, 501), to: buildHeap(b.to.n, 190, 777) } : null,
  };
}

// ---------------------------------------------------------------------------------------------------
// Small drawing kit.
// ---------------------------------------------------------------------------------------------------

const hexRgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, p: number) => `rgb(${a.map((v, i) => Math.round(lerp(v, b[i], p))).join(',')})`;

function sprite(g: G, s: Sprite, x: number, y: number, scale: number, rot = 0, alpha = 1, flip = false): void {
  if (alpha <= 0.002 || scale <= 0.001) return;
  g.save();
  g.translate(x, y);
  if (rot) g.rotate(rot);
  g.scale(flip ? -scale : scale, scale);
  g.globalAlpha *= alpha;
  g.drawImage(s.img, s.x, s.y, s.w, s.h);
  g.restore();
}

function glowAt(g: G, A: Assets, x: number, y: number, size: number, alpha: number): void {
  if (alpha <= 0.003) return;
  const a = g.globalAlpha;
  g.globalAlpha = a * Math.min(1, alpha);
  g.drawImage(A.glow, x - size / 2, y - size / 2, size, size);
  g.globalAlpha = a;
}

function setFont(g: G, size: number, weight = 800, tracking = 0): void {
  g.font = `${weight} ${size}px ${FONT}`;
  g.letterSpacing = `${tracking}px`;
}

interface TextOpts {
  weight?: number;
  align?: CanvasTextAlign;
  alpha?: number;
  tracking?: number;
  glow?: string;
}

function text(g: G, s: string, x: number, y: number, size: number, color: string, o: TextOpts = {}): number {
  const alpha = o.alpha ?? 1;
  setFont(g, size, o.weight ?? 800, o.tracking ?? 0);
  const w = g.measureText(s).width;
  if (alpha <= 0.003) return w;
  g.save();
  g.globalAlpha *= alpha;
  g.fillStyle = color;
  g.textAlign = o.align ?? 'left';
  g.textBaseline = 'alphabetic';
  g.shadowColor = o.glow ?? 'rgba(21, 18, 42, 0.55)';
  g.shadowBlur = o.glow ? size * 0.5 : 10;
  g.fillText(s, x, y);
  g.restore();
  return w;
}

/** Word-by-word kinetic type: each word rises into place, then the line lifts away at t1. */
function kinetic(g: G, s: string, x: number, y: number, size: number, color: string, t: number, t0: number, t1: number, o: TextOpts = {}): void {
  if (t < t0 || t > t1 + 0.6) return;
  setFont(g, size, o.weight ?? 800, o.tracking ?? 0);
  const words = s.split(' ');
  const space = g.measureText(' ').width;
  const widths = words.map((w) => g.measureText(w).width);
  const total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
  let cx = o.align === 'center' ? x - total / 2 : o.align === 'right' ? x - total : x;
  const out = easeInOut(prog(t, t1, t1 + 0.45));
  words.forEach((w, i) => {
    const p = easeOut(prog(t, t0 + i * 0.07, t0 + i * 0.07 + 0.6));
    const dy = (1 - p) * size * 0.5 - out * size * 0.35;
    text(g, w, cx, y + dy, size, color, { ...o, align: 'left', alpha: (o.alpha ?? 1) * p * (1 - out) });
    cx += widths[i] + space;
  });
}

function wrap(g: G, s: string, maxW: number, size: number, weight: number): string[] {
  setFont(g, size, weight);
  const lines: string[] = [];
  let line = '';
  for (const word of s.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (g.measureText(next).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

function roundRect(g: G, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

// ---------------------------------------------------------------------------------------------------
// Camera and sky.
// ---------------------------------------------------------------------------------------------------

interface Cam {
  x: number;
  y: number;
  z: number;
}

function cameraAt(t: number): Cam {
  const settle = easeInOut(prog(t, 0.3, 4.9));
  let y = lerp(170, 360, settle);
  let z = lerp(1.24, 1, settle);
  z += 0.035 * easeInOut(prog(t, 6, 16.5));
  z += 0.03 * easeInOut(prog(t, 17, 18.6));
  const pb = easeInOut(prog(t, PAN_B, PAN_B + PAN_S));
  const pc = easeInOut(prog(t, PAN_C, PAN_C + PAN_S));
  z = lerp(z, 1, pb) - 0.07 * Math.sin(Math.PI * pb) - 0.07 * Math.sin(Math.PI * pc);
  y += -14 * Math.sin(Math.PI * pb) - 14 * Math.sin(Math.PI * pc);
  const x = 640 + 1280 * (pb + pc) + Math.sin(t * 0.37) * 3;
  y += Math.sin(t * 0.29 + 1) * 2.5;
  return { x, y, z };
}

const NIGHT: RGB[] = ['#110e29', '#291749', '#5a1f5e', '#b23a4e'].map(hexRgb);
const DAWN: RGB[] = ['#1a1846', '#352a68', '#7a3a72', '#ff9a6a'].map(hexRgb);

function drawSky(g: G, t: number, cam: Cam, dawn: number): number {
  const hz = 560 - (cam.y - 360) * 0.55;
  const sky = g.createLinearGradient(0, hz - 760, 0, hz);
  [0, 0.45, 0.8, 1].forEach((s, i) => sky.addColorStop(s, mix(NIGHT[i], DAWN[i], dawn)));
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  // The caldera's glow on the low sky, warming to a sunrise in the verdict.
  const glowX = 640 - (cam.x - 640) * 0.1 + dawn * 260;
  const r = g.createRadialGradient(glowX, hz, 0, glowX, hz, 720);
  r.addColorStop(0, `rgba(255, ${Math.round(lerp(110, 170, dawn))}, 70, ${0.42 + dawn * 0.15})`);
  r.addColorStop(1, 'rgba(255, 110, 70, 0)');
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = r;
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'source-over';
  return hz;
}

function drawStars(g: G, t: number, cam: Cam, dawn: number): void {
  const fade = 1 - dawn * 0.8;
  g.fillStyle = CREAM;
  for (let i = 0; i < 170; i++) {
    const sx = hash(i) * 1700;
    const x = ((((sx - cam.x * 0.04) % 1700) + 1700) % 1700) - 210;
    const y = hash(i + 500) * 480 - (cam.y - 360) * 0.12;
    const tw = 0.55 + 0.45 * Math.sin(t * (0.8 + hash(i + 900) * 2.4) + i);
    const r = 0.6 + hash(i + 1300) ** 3 * 1.9;
    g.globalAlpha = fade * tw * 0.85;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
    if (hash(i + 1700) > 0.955) {
      const s = r * 5;
      g.beginPath();
      g.moveTo(x - s, y);
      g.quadraticCurveTo(x, y, x, y - s);
      g.quadraticCurveTo(x, y, x + s, y);
      g.quadraticCurveTo(x, y, x, y + s);
      g.quadraticCurveTo(x, y, x - s, y);
      g.fill();
    }
  }
  g.globalAlpha = 1;
}

function ridge(x: number, seed: number): number {
  const h = 0.5 * Math.sin(x * 0.0042 + seed) + 0.3 * Math.sin(x * 0.0107 + seed * 2.1) + 0.2 * Math.abs(Math.sin(x * 0.026 + seed * 3.3));
  return 0.5 + 0.5 * h;
}

function drawFar(g: G, t: number, cam: Cam, hz: number, dawn: number): void {
  // The volcano: a far cone whose crater lights the whole caldera.
  const vx = 640 - (cam.x - 640) * 0.1;
  const base = hz + 30;
  const top = base - 250;
  g.fillStyle = mix(hexRgb('#2a1846'), hexRgb('#3a2660'), dawn);
  g.beginPath();
  g.moveTo(vx - 620, base + 40);
  g.bezierCurveTo(vx - 380, base - 40, vx - 170, top + 30, vx - 86, top);
  g.lineTo(vx - 40, top + 12);
  g.lineTo(vx + 36, top + 8);
  g.lineTo(vx + 88, top - 2);
  g.bezierCurveTo(vx + 170, top + 30, vx + 380, base - 40, vx + 620, base + 40);
  g.closePath();
  g.fill();
  g.fillStyle = mix(hexRgb('#22133c'), hexRgb('#2f1f52'), dawn);
  g.beginPath();
  g.moveTo(vx + 20, top + 10);
  g.lineTo(vx + 88, top - 2);
  g.bezierCurveTo(vx + 170, top + 30, vx + 380, base - 40, vx + 620, base + 40);
  g.lineTo(vx + 120, base + 40);
  g.closePath();
  g.fill();
  // Crater lip and its light.
  const pulse = 0.85 + 0.15 * Math.sin(t * 1.7);
  g.globalCompositeOperation = 'lighter';
  const cg = g.createRadialGradient(vx, top, 0, vx, top, 240);
  cg.addColorStop(0, `rgba(255, 140, 70, ${0.55 * pulse * (1 - dawn * 0.5)})`);
  cg.addColorStop(1, 'rgba(255, 90, 60, 0)');
  g.fillStyle = cg;
  g.fillRect(vx - 240, top - 240, 480, 480);
  g.globalCompositeOperation = 'source-over';
  g.globalAlpha = 1 - dawn * 0.85;
  g.fillStyle = '#ff7a4a';
  g.beginPath();
  g.ellipse(vx, top + 6, 84, 8, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#ffc145';
  g.beginPath();
  g.ellipse(vx - 6, top + 5, 46, 4, 0, 0, Math.PI * 2);
  g.fill();
  g.globalAlpha = 1;
  // Plume: flat puffs lifting off the crater, lit from below.
  for (let k = 0; k < 4; k++) {
    const p = (t * 0.045 + k / 4) % 1;
    const px = vx + p * 120 + Math.sin(p * 5 + k) * 16;
    const py = top - 20 - p * 300;
    const r = 26 + p * 70;
    g.globalAlpha = 0.2 * Math.sin(Math.PI * p) * (1 - dawn * 0.6);
    g.fillStyle = '#3c2560';
    g.beginPath();
    g.arc(px, py, r, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#5a2c62';
    g.beginPath();
    g.arc(px, py + r * 0.35, r * 0.72, 0, Math.PI);
    g.fill();
  }
  g.globalAlpha = 1;

  // Two ridges of the caldera wall, with haze between them.
  const layers = [
    { f: 0.22, base: hz + 40, amp: 120, dy: 0.25, c0: '#2b1a4a', c1: '#3d2a66', seed: 1.3 },
    { f: 0.45, base: hz + 96, amp: 78, dy: 0.45, c0: '#20133a', c1: '#2e1f50', seed: 4.1 },
  ];
  for (const L of layers) {
    const off = (cam.x - 640) * L.f;
    const by = L.base - (cam.y - 360) * L.dy;
    g.fillStyle = mix(hexRgb(L.c0), hexRgb(L.c1), dawn);
    g.beginPath();
    g.moveTo(-20, H + 40);
    for (let sx = -20; sx <= W + 20; sx += 18) g.lineTo(sx, by - L.amp * ridge(sx + off, L.seed));
    g.lineTo(W + 20, H + 40);
    g.closePath();
    g.fill();
    const haze = g.createLinearGradient(0, by - L.amp, 0, by + 60);
    haze.addColorStop(0, 'rgba(178, 58, 78, 0)');
    haze.addColorStop(1, `rgba(${dawn > 0.5 ? '255, 150, 110' : '178, 58, 78'}, 0.22)`);
    g.fillStyle = haze;
    g.fillRect(0, by - L.amp, W, H);
  }
}

// ---------------------------------------------------------------------------------------------------
// World: lava, embers, pillars, eggs.
// ---------------------------------------------------------------------------------------------------

function lavaY(x: number, t: number): number {
  return LAVA_Y + 3.5 * Math.sin(x * 0.021 + t * 1.3) + 2.5 * Math.sin(x * 0.047 - t * 0.9);
}

function drawLava(g: G, t: number, x0: number, x1: number): void {
  g.globalCompositeOperation = 'lighter';
  const glow = g.createLinearGradient(0, LAVA_Y - 190, 0, LAVA_Y);
  glow.addColorStop(0, 'rgba(255, 110, 60, 0)');
  glow.addColorStop(1, 'rgba(255, 120, 60, 0.34)');
  g.fillStyle = glow;
  g.fillRect(x0, LAVA_Y - 190, x1 - x0, 190);
  g.globalCompositeOperation = 'source-over';
  const bands: [number, string][] = [
    [0, '#ee4e2c'],
    [24, '#c8352b'],
    [56, '#9c2630'],
  ];
  for (const [dy, c] of bands) {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(x0, 900);
    for (let x = x0; x <= x1 + 16; x += 16) g.lineTo(x, lavaY(x + dy * 3, t + dy * 0.05) + dy);
    g.lineTo(x1 + 16, 900);
    g.closePath();
    g.fill();
  }
  // Molten streaks drifting along the surface.
  const c0 = Math.floor(x0 / 70);
  const c1 = Math.ceil(x1 / 70);
  for (let c = c0; c <= c1; c++) {
    const len = 18 + hash(c) * 60;
    const x = c * 70 + hash(c + 7) * 50 + Math.sin(t * 0.45 + c) * 14;
    const y = LAVA_Y + 10 + hash(c + 3) * 58;
    g.globalAlpha = 0.45 + 0.45 * hash(c + 11) * (0.7 + 0.3 * Math.sin(t * 2 + c));
    g.fillStyle = y < LAVA_Y + 30 ? '#ffd27a' : '#ffae47';
    roundRect(g, x, y, len, 3.5, 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // Bright lip along the surface.
  g.strokeStyle = 'rgba(255, 214, 122, 0.85)';
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  g.beginPath();
  for (let x = x0; x <= x1 + 16; x += 16) (x === x0 ? g.moveTo : g.lineTo).call(g, x, lavaY(x, t) + 1);
  g.stroke();
}

function drawEmbers(g: G, A: Assets, t: number, x0: number, x1: number): void {
  g.globalCompositeOperation = 'lighter';
  const c0 = Math.floor(x0 / 46);
  const c1 = Math.ceil(x1 / 46);
  for (let c = c0; c <= c1; c++) {
    // The verdict's plateau has cooled: few embers there.
    const cool = clamp((c * 46 - 2560) / 200);
    if (hash(c + 77) < cool * 0.8) continue;
    const sp = 0.07 + hash(c + 1) * 0.08;
    const p = (t * sp + hash(c)) % 1;
    const x = c * 46 + hash(c + 2) * 46 + Math.sin(t * 1.3 + c) * 12 * p;
    const y = LAVA_Y - 6 - p * 470;
    const a = Math.sin(Math.PI * p) * (0.5 + 0.5 * hash(c + 3));
    glowAt(g, A, x, y, 10 + hash(c + 4) * 10, a);
  }
  g.globalCompositeOperation = 'source-over';
}

/** A basalt column standing in the lava: light facet, front, shaded facet, lit from the lava below. */
function drawPillar(g: G, cx: number, top: number, w: number, seed: number): void {
  const l = cx - w / 2;
  const r = cx + w / 2;
  const bottom = LAVA_Y + 40;
  g.fillStyle = '#3a2656';
  g.beginPath();
  g.moveTo(l + 6, top);
  g.lineTo(r - 10, top - 2);
  g.lineTo(r, top + 9);
  g.lineTo(r + 5, bottom);
  g.lineTo(l - 5, bottom);
  g.lineTo(l, top + 10);
  g.closePath();
  g.fill();
  g.fillStyle = '#2a1b44';
  g.beginPath();
  g.moveTo(cx + w * 0.2, top + 3);
  g.lineTo(r - 10, top - 2);
  g.lineTo(r, top + 9);
  g.lineTo(r + 5, bottom);
  g.lineTo(cx + w * 0.25, bottom);
  g.closePath();
  g.fill();
  g.fillStyle = '#4a336e';
  g.beginPath();
  g.moveTo(l, top + 10);
  g.lineTo(l + 6, top);
  g.lineTo(l + w * 0.17, top + 1);
  g.lineTo(l + w * 0.15, bottom);
  g.lineTo(l - 5, bottom);
  g.closePath();
  g.fill();
  // Column joints.
  g.fillStyle = '#241638';
  for (let y = top + 52 + hash(seed) * 30; y < LAVA_Y - 6; y += 64 + hash(seed + y) * 20) {
    g.beginPath();
    g.moveTo(l - 1, y);
    g.lineTo(r + 2, y - 3);
    g.lineTo(r + 2, y);
    g.lineTo(l - 1, y + 3);
    g.closePath();
    g.fill();
  }
  // Lit top edge.
  g.strokeStyle = '#7a5aa8';
  g.lineWidth = 3;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(l + 7, top + 1);
  g.lineTo(r - 11, top - 1);
  g.stroke();
  // Lava light climbing the column.
  g.globalCompositeOperation = 'lighter';
  const lg = g.createLinearGradient(0, LAVA_Y, 0, LAVA_Y - 170);
  lg.addColorStop(0, 'rgba(255, 110, 60, 0.42)');
  lg.addColorStop(1, 'rgba(255, 110, 60, 0)');
  g.fillStyle = lg;
  g.fillRect(l - 6, Math.max(top, LAVA_Y - 170), w + 12, LAVA_Y - Math.max(top, LAVA_Y - 170));
  g.globalCompositeOperation = 'source-over';
}

const topFor = (pct: number) => LAVA_Y - 40 - pct * 2.2;

interface EggState {
  alive: boolean;
  /** Seconds since the last change of state (Infinity if it never changed). */
  since: number;
}

function eggState(keys: [number, number][], vi: number, rank: number, t: number): EggState {
  let alive = true;
  let at = -Infinity;
  const delay = eggDelay(vi, rank);
  for (const [kt, count] of keys) {
    const ts = kt + delay;
    if (t < ts) break;
    const next = rank < count;
    if (next !== alive) {
      alive = next;
      at = ts;
    }
  }
  return { alive, since: t - at };
}

/**
 * One heap of eggs, one per pool, at (x, y) = the heap's base centre. `appear(slot)` is 0..1 for the
 * pop-in. Living eggs glow; dying ones shake, crack, burst into embers and set into stone ammonites.
 */
function drawHeap(
  g: G,
  A: Assets,
  heap: Heap,
  x: number,
  y: number,
  s: number,
  t: number,
  state: (rank: number) => EggState,
  appear: (slot: number) => number,
  seed: number,
): void {
  const n = heap.slots.length;
  const states = new Array<EggState>(n);
  const pops = new Array<number>(n);
  for (let k = 0; k < n; k++) {
    states[k] = state(heap.rankOfSlot[k]);
    pops[k] = appear(k);
  }
  const eh = 37 * EGG_S * s;
  // Pass 1: light under the living.
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < n; k++) {
    const st = states[k];
    const p = pops[k];
    if (p <= 0) continue;
    const ex = x + heap.slots[k].x * s;
    const ey = y + heap.slots[k].y * s - eh;
    const flick = 0.75 + 0.25 * Math.sin(t * 2.3 + hash(seed + k) * 6.28);
    if (st.alive) {
      const rev = st.since < 0.9 ? 1 + 1.4 * (1 - st.since / 0.9) : 1;
      glowAt(g, A, ex, ey, 34 * s * rev, 0.42 * flick * p * rev);
    } else if (st.since < 0.5) {
      glowAt(g, A, ex, ey, 44 * s, 0.9 * (1 - st.since / 0.5));
    }
  }
  g.globalCompositeOperation = 'source-over';
  // Pass 2: eggs and fossils, back rows first.
  for (let k = n - 1; k >= 0; k--) {
    const st = states[k];
    const p = pops[k];
    if (p <= 0) continue;
    const bx = x + heap.slots[k].x * s;
    const by = y + heap.slots[k].y * s;
    const pop = easeBack(clamp(p));
    const lift = (1 - clamp(p)) * 10 * s;
    if (st.alive) {
      if (st.since < 0.6) {
        // Relit: the fossil fades as the egg swells back.
        sprite(g, A.fossil, bx, by - eh, FOSSIL_S * s, 0, 1 - st.since / 0.35);
        sprite(g, A.egg, bx, by, EGG_S * s * easeBack(prog(st.since, 0.12, 0.55)));
      } else sprite(g, A.egg, bx, by + lift, EGG_S * s * pop);
      continue;
    }
    const d = st.since;
    if (d < 0.56) {
      const shake = d < 0.3 ? Math.sin(d * 85) * 1.4 * s : 0;
      const squash = 1 - easeInOut(prog(d, 0.4, 0.56));
      sprite(g, A.egg, bx + shake, by, EGG_S * s * squash);
      if (d > 0.22 && squash > 0.05) {
        g.strokeStyle = '#7a3a26';
        g.lineWidth = 1.3 * s;
        g.lineCap = 'round';
        g.lineJoin = 'round';
        const cy = by - eh;
        const k2 = EGG_S * s * squash;
        g.beginPath();
        g.moveTo(bx + shake - 20 * k2, cy - 2 * k2);
        g.lineTo(bx + shake - 8 * k2, cy + 6 * k2);
        g.lineTo(bx + shake + 1 * k2, cy - 8 * k2);
        g.lineTo(bx + shake + 10 * k2, cy + 3 * k2);
        g.lineTo(bx + shake + 20 * k2, cy - 4 * k2);
        g.stroke();
      }
    }
    if (d > 0.44) {
      const f = d < 0.9 ? easeBack(prog(d, 0.44, 0.9)) : 1;
      sprite(g, A.fossil, bx, by - eh, FOSSIL_S * s * f, (hash(seed + k) - 0.5) * 0.8, 0.94);
    }
  }
  // Pass 3: ember bursts of the newly dead.
  g.globalCompositeOperation = 'lighter';
  for (let k = 0; k < n; k++) {
    const st = states[k];
    if (st.alive || st.since > 1.25 || st.since < 0.36 || pops[k] <= 0) continue;
    const u = st.since - 0.36;
    const ex = x + heap.slots[k].x * s;
    const ey = y + heap.slots[k].y * s - eh;
    for (let j = 0; j < 7; j++) {
      const a = -Math.PI / 2 + (hash(seed * 7 + k * 11 + j) - 0.5) * 2.6;
      const v = (34 + hash(k * 5 + j + seed) * 46) * s;
      const px = ex + Math.cos(a) * v * u;
      const py = ey + Math.sin(a) * v * u + 70 * u * u * s;
      glowAt(g, A, px, py, 9 * s, 1 - u / 0.9);
    }
    if (u < 0.4) {
      g.strokeStyle = `rgba(255, 214, 122, ${0.45 * (1 - u / 0.4)})`;
      g.lineWidth = 1.6 * s;
      g.beginPath();
      g.arc(ex, ey, (5 + u * 40) * s, 0, Math.PI * 2);
      g.stroke();
    }
  }
  g.globalCompositeOperation = 'source-over';
}

function aliveCount(keys: [number, number][], vi: number, n: number, t: number): number {
  let c = 0;
  for (let r = 0; r < n; r++) if (eggState(keys, vi, r, t).alive) c++;
  return c;
}

function pillarPct(p: PillarPlan, t: number): number {
  let v = 100;
  for (const [kt, pct] of p.pctKeys) v = lerp(v, pct, easeInOut(prog(t, kt + 0.2, kt + 1.3)));
  return v;
}

function drawGeckoShadow(g: G, x: number, y: number, w: number): void {
  g.fillStyle = 'rgba(21, 18, 42, 0.38)';
  g.beginPath();
  g.ellipse(x, y + 2, w, w * 0.12, 0, 0, Math.PI * 2);
  g.fill();
}

// ---------------------------------------------------------------------------------------------------
// Scene A: the pillars (Acts 1–3).
// ---------------------------------------------------------------------------------------------------

function drawSceneA(g: G, A: Assets, plan: Plan, t: number): void {
  const { story } = plan;
  const m = easeInOut(prog(t, 17.0, 18.5));
  const labelsIn = easeOut(prog(t, 4.4, 5.4));
  const marginIn = easeOut(prog(t, 18.2, 18.9));

  // Back pillars first, focus pillars over them.
  const order = [...plan.pillars].sort((a, b) => (a.focus ? 1 : 0) - (b.focus ? 1 : 0));
  for (const p of order) {
    const { v, i } = p;
    const rise = easeOut(prog(t, RISE_T + i * 0.14, RISE_T + 1.4 + i * 0.14));
    const pct = pillarPct(p, t);
    const x = p.focus ? lerp(p.x, p.focusX, m) : p.x;
    const s = p.focus ? lerp(1, 1.3, m) : 1;
    const dim = p.focus ? 1 : lerp(1, 0.16, m);
    const sink = p.focus ? 0 : m * 60;
    const top = lerp(LAVA_Y + 60, topFor(pct), rise) + sink;
    g.save();
    g.globalAlpha = dim;
    drawPillar(g, x, top, p.w * s, i * 13 + 5);
    // The heap's own warmth, scaled by how many still live.
    const live = aliveCount(p.keys, i, v.n, t);
    g.globalCompositeOperation = 'lighter';
    glowAt(g, A, x, top - 30 * s, 300 * s, (0.12 + 0.55 * (live / Math.max(1, v.n))) * rise);
    g.globalCompositeOperation = 'source-over';
    drawHeap(
      g,
      A,
      p.heap,
      x,
      top + 4,
      s,
      t,
      (rank) => eggState(p.keys, i, rank, t),
      (slot) => prog(t, POP_T + i * 0.3 + (p.heap.slots[slot].row / p.heap.rows) * 0.6 + hash(slot + i * 61) * 0.35, POP_T + 0.4 + i * 0.3 + (p.heap.slots[slot].row / p.heap.rows) * 0.6 + hash(slot + i * 61) * 0.35),
      i * 1000,
    );

    // Label above the heap: name, live rate, live count.
    const heapTop = top + 4 - (p.heap.rows * 10.4 + 16) * s;
    const la = labelsIn * (p.focus ? 1 : lerp(1, 0, m));
    if (la > 0) {
      const ly = heapTop - 10 * s;
      text(g, `${live} / ${v.n}`, x, ly, 13 * s, MUTED, { weight: 600, align: 'center', alpha: la });
      const pctStr = fmtPct(pct);
      const pw = text(g, pctStr, x, ly - 18 * s, 30 * s, p.focus === 'worst' && m > 0.5 ? CORAL : GOLD, {
        align: 'center',
        alpha: la,
      });
      if (p.focus && marginIn > 0 && v.day30Margin > 0) {
        text(g, `± ${fmtPct(v.day30Margin).replace('%', '')}`, x + pw / 2 + 6 * s, ly - 20 * s, 15 * s, MUTED, {
          weight: 700,
          alpha: marginIn * la,
        });
      }
      if (p.focus && marginIn > 0) {
        text(g, v.day30Margin > 0 ? 'alive at day 30 · 95% CI' : 'alive at day 30', x, ly + 16 * s, 11.5 * s, MUTED, { weight: 600, align: 'center', alpha: marginIn * la, tracking: 0.5 });
      }
      text(g, v.name, x, ly - 52 * s, 17 * s, CREAM, { weight: 700, align: 'center', alpha: la });

      // Each stage's toll floats up off the label.
      for (let k = 1; k < 5; k++) {
        const died = v.alive[k - 1] - v.alive[k];
        const u = prog(t, STAGE_T[k] + 0.45, STAGE_T[k] + 2.0);
        if (died === 0 || u <= 0 || u >= 1) continue;
        const a = Math.sin(Math.PI * u) * la;
        text(g, died > 0 ? `−${died}` : `+${-died}`, x, ly - 76 * s - u * 26 * s, 20 * s, died > 0 ? CORAL : TEAL, {
          align: 'center',
          alpha: a,
        });
      }
    }
    g.restore();
  }

  // Foreground: the gecko's rock (left) and a mirrored cluster framing the right.
  sprite(g, A.lavaRocks, 1250, 742, 0.95, 0, 1, true);
  sprite(g, A.lavaRocks, 150, 744, 1.0);
  // The gecko peeks up onto its rock, then watches; it startles when the worst venue collapses.
  const peek = easeBack(prog(t, 2.4, 3.1));
  if (peek > 0) {
    const gx = 112;
    const gy = 626 + (1 - peek) * 50;
    const ct = STAGE_T[story.collapseStage] + 0.5;
    const startled = t >= ct && t < ct + 1.8;
    const hop = startled ? Math.sin(Math.PI * prog(t, ct, ct + 0.42)) * 16 : 0;
    const breathe = 1 + 0.012 * Math.sin(t * 2.2);
    drawGeckoShadow(g, gx, 626, 62 * (1 - hop / 40));
    sprite(g, startled ? A.startled : A.walk, gx, gy - hop, 0.98 * breathe, 0, clamp(peek * 1.5));
  }
}

// ---------------------------------------------------------------------------------------------------
// Scene B: the graduation bridge (Act 4).
// ---------------------------------------------------------------------------------------------------

const BRIDGE = { p0: [360, 440], p1: [640, 250], p2: [920, 380] } as const;

function bez(u: number): [number, number, number] {
  const { p0, p1, p2 } = BRIDGE;
  const a = (1 - u) * (1 - u);
  const b = 2 * (1 - u) * u;
  const c = u * u;
  const dx = 2 * (1 - u) * (p1[0] - p0[0]) + 2 * u * (p2[0] - p1[0]);
  const dy = 2 * (1 - u) * (p1[1] - p0[1]) + 2 * u * (p2[1] - p1[1]);
  return [a * p0[0] + b * p1[0] + c * p2[0], a * p0[1] + b * p1[1] + c * p2[1], Math.atan2(dy, dx)];
}

function cliff(g: G, pts: number[][], top: number): void {
  g.save();
  g.beginPath();
  pts.forEach(([x, y], k) => (k ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = '#34224f';
  g.fill();
  g.clip();
  g.fillStyle = '#2a1b44';
  g.fillRect(-400, top + 120, 2400, 400);
  g.fillStyle = '#251839';
  g.fillRect(-400, top + 230, 2400, 400);
  g.fillStyle = '#5a3f7e';
  g.fillRect(-400, top - 4, 2400, 12);
  g.globalCompositeOperation = 'lighter';
  const lg = g.createLinearGradient(0, LAVA_Y, 0, LAVA_Y - 220);
  lg.addColorStop(0, 'rgba(255, 110, 60, 0.4)');
  lg.addColorStop(1, 'rgba(255, 110, 60, 0)');
  g.fillStyle = lg;
  g.fillRect(-400, LAVA_Y - 220, 2400, 260);
  g.restore();
}

function drawSceneB(g: G, A: Assets, plan: Plan, t: number): void {
  const { story } = plan;
  const b = story.bridge;
  // Brighter lava in the chasm.
  g.globalCompositeOperation = 'lighter';
  const cg = g.createRadialGradient(640, 660, 0, 640, 660, 420);
  cg.addColorStop(0, 'rgba(255, 130, 60, 0.5)');
  cg.addColorStop(1, 'rgba(255, 110, 60, 0)');
  g.fillStyle = cg;
  g.fillRect(200, 240, 880, 480);
  g.globalCompositeOperation = 'source-over';

  cliff(g, [[40, 720], [26, 560], [60, 470], [90, 440], [300, 440], [350, 446], [374, 482], [360, 560], [380, 720]], 440);
  cliff(g, [[930, 380], [1300, 380], [1340, 400], [1400, 720], [898, 720], [916, 560], [900, 430], [912, 392]], 380);

  if (b) {
    // The bridge: a stone arch that builds itself left to right, then carries a stream of light.
    const build = easeOut(prog(t, BRIDGE_T, BRIDGE_T + 1.3));
    g.save();
    g.beginPath();
    g.rect(330, 160, 620 * build + 10, 420);
    g.clip();
    g.fillStyle = '#3d2a5c';
    g.beginPath();
    g.moveTo(BRIDGE.p0[0] - 10, BRIDGE.p0[1]);
    g.quadraticCurveTo(BRIDGE.p1[0], BRIDGE.p1[1], BRIDGE.p2[0] + 10, BRIDGE.p2[1]);
    g.lineTo(BRIDGE.p2[0] + 4, BRIDGE.p2[1] + 40);
    g.quadraticCurveTo(640, 290, BRIDGE.p0[0] + 4, BRIDGE.p0[1] + 44);
    g.closePath();
    g.fill();
    g.fillStyle = '#2c1d46';
    g.beginPath();
    g.moveTo(BRIDGE.p0[0] + 4, BRIDGE.p0[1] + 44);
    g.quadraticCurveTo(640, 290, BRIDGE.p2[0] + 4, BRIDGE.p2[1] + 40);
    g.quadraticCurveTo(640, 276, BRIDGE.p0[0] + 4, BRIDGE.p0[1] + 30);
    g.closePath();
    g.fill();
    g.strokeStyle = '#7a5aa8';
    g.lineWidth = 3;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(BRIDGE.p0[0] - 6, BRIDGE.p0[1] + 2);
    g.quadraticCurveTo(BRIDGE.p1[0], BRIDGE.p1[1] + 2, BRIDGE.p2[0] + 6, BRIDGE.p2[1] + 2);
    g.stroke();
    g.globalCompositeOperation = 'lighter';
    g.strokeStyle = `rgba(255, 190, 100, ${0.3 * build * (0.8 + 0.2 * Math.sin(t * 3))})`;
    g.lineWidth = 10;
    g.beginPath();
    g.moveTo(BRIDGE.p0[0], BRIDGE.p0[1] - 4);
    g.quadraticCurveTo(BRIDGE.p1[0], BRIDGE.p1[1] - 4, BRIDGE.p2[0], BRIDGE.p2[1] - 4);
    g.stroke();
    g.restore();

    // Light crossing: dim embers leave the bonding curves and arrive bright on the graduated side.
    g.globalCompositeOperation = 'lighter';
    const flow = prog(t, BRIDGE_T + 1.0, BRIDGE_T + 1.6);
    for (let j = 0; j < 24 && flow > 0; j++) {
      const u = ((t - BRIDGE_T) / 3.2 + hash(j + 40)) % 1;
      const [px, py] = bez(u);
      const a = Math.sin(Math.PI * u) * flow;
      glowAt(g, A, px, py - 12 - Math.sin(t * 4 + j) * 3, 12 + 22 * u, a * (0.45 + 0.55 * u));
    }
    g.globalCompositeOperation = 'source-over';

    // The two cohorts, each egg one pool, at their day-30 state.
    const heaps = plan.bridgeHeaps!;
    const appear = (base: number) => (slot: number) => prog(t, base + hash(slot + 300) * 0.6, base + 0.4 + hash(slot + 300) * 0.6);
    drawHeap(g, A, heaps.from, 200, 444, 1, t, (r) => ({ alive: r < b.from.alive[3], since: Infinity }), appear(PAN_B + 0.3), 4000);
    drawHeap(g, A, heaps.to, 1100, 384, 1, t, (r) => ({ alive: r < b.to.alive[3], since: Infinity }), appear(PAN_B + 0.6), 5000);

    // The gecko crosses.
    const walk = easeInOut(prog(t, 26.2, 29.9));
    let gx: number;
    let gy: number;
    let rot = 0;
    if (walk <= 0) [gx, gy] = [310, 440];
    else if (walk >= 1) [gx, gy] = [985, 380];
    else {
      [gx, gy, rot] = bez(walk);
      rot = clamp(rot, -0.384, 0.384);
      gy -= Math.abs(Math.sin(t * 9)) * 2;
    }
    if (walk <= 0) gx = lerp(250, 310, easeOut(prog(t, 25.0, 26.2)));
    sprite(g, A.walk, gx, gy, 0.62, rot);

    // Labels ride with the cliffs.
    const la = easeOut(prog(t, PAN_B + 0.9, PAN_B + 1.7));
    const label = (v: Venue, x: number, y: number, color: string) => {
      text(g, v.name, x, y, 24, CREAM, { align: 'center', alpha: la });
      text(g, v.tag, x, y + 22, 13, MUTED, { weight: 600, align: 'center', alpha: la, tracking: 0.5 });
      text(g, fmtPct(v.pct[3]), x, y + 72, 46, color, { align: 'center', alpha: la });
      text(g, 'alive at day 30', x, y + 92, 12.5, MUTED, { weight: 600, align: 'center', alpha: la });
    };
    label(b.from, 200, 214, CORAL);
    label(b.to, 1100, 152, GOLD);
    const big = easeBack(prog(t, BRIDGE_T + 1.3, BRIDGE_T + 2.0));
    if (big > 0) {
      g.save();
      g.translate(640, 196);
      g.scale(big, big);
      text(g, b.day30.big, 0, 0, 78, GOLD, { align: 'center', glow: 'rgba(255, 170, 70, 0.55)' });
      g.restore();
    }
    const capA = easeOut(prog(t, BRIDGE_T + 1.8, BRIDGE_T + 2.4));
    text(g, b.day30.up ? 'day-30 survival after graduating' : "graduating didn't lift day-30 survival", 640, 228, 16, CREAM, {
      weight: 600,
      align: 'center',
      alpha: capA,
    });
    text(g, `alive today: ${fmtPct(b.from.pct[4])} → ${fmtPct(b.to.pct[4])}`, 640, 250, 13.5, MUTED, { weight: 600, align: 'center', alpha: capA });
  } else {
    text(g, 'Pump.fun → PumpSwap was not measured in this response.', 640, 300, 18, MUTED, { weight: 600, align: 'center' });
  }
}

// ---------------------------------------------------------------------------------------------------
// Scene C: the verdict (Act 5).
// ---------------------------------------------------------------------------------------------------

function drawSceneC(g: G, A: Assets, plan: Plan, t: number): void {
  const { story } = plan;
  // A cooled basalt plateau.
  g.save();
  g.beginPath();
  g.moveTo(-10, 760);
  g.lineTo(30, 660);
  g.lineTo(76, 618);
  g.lineTo(1400, 616);
  g.lineTo(1400, 760);
  g.closePath();
  g.fillStyle = '#2c1c48';
  g.fill();
  g.clip();
  g.fillStyle = '#5a3f7e';
  g.fillRect(-20, 612, 1440, 10);
  g.fillStyle = '#231539';
  g.fillRect(-20, 690, 1440, 80);
  g.restore();

  const rows = [...story.venues].reverse();
  const ceil = Math.max(10, Math.ceil(Math.max(...rows.map((v) => Math.max(v.pct[3], v.pct[4]))) / 10) * 10);
  const X0 = 120;
  const BX = 300;
  const BW = 540;
  const head = easeOut(prog(t, PAN_C + 0.9, PAN_C + 1.6));

  // Headline: survivors of the whole cohort.
  if (t > PAN_C + 0.7) {
    const p = easeOut(prog(t, PAN_C + 0.8, PAN_C + 1.5));
    const n = Math.round(story.aliveTodayTotal * easeOut(prog(t, PAN_C + 0.8, PAN_C + 2.0)));
    const nw = text(g, `${n}`, X0, 112 + (1 - p) * 20, 54, GOLD, { alpha: p, glow: 'rgba(255, 170, 70, 0.45)' });
    kinetic(g, `of ${story.total} launches survived.`, X0 + nw + 14, 112, 54, CREAM, t, PAN_C + 1.0, 99);
  }
  text(g, `alive today = ${story.todayRule} · launched ${story.cohortLabel}`, X0, 146, 15, MUTED, { weight: 600, alpha: head });

  // Legend.
  const lg = easeOut(prog(t, BARS_T - 0.2, BARS_T + 0.4));
  g.globalAlpha = lg;
  g.fillStyle = GOLD;
  roundRect(g, BX, 186, 18, 10, 5);
  g.fill();
  text(g, 'Day 30', BX + 26, 196, 13, CREAM, { weight: 700 });
  g.fillStyle = TEAL;
  roundRect(g, BX + 100, 186, 18, 10, 5);
  g.fill();
  text(g, 'Today', BX + 126, 196, 13, CREAM, { weight: 700 });
  text(g, `${ceil}%`, BX + BW, 196, 12, MUTED, { weight: 600, align: 'right' });
  g.globalAlpha = 1;

  rows.forEach((v, k) => {
    const y = 226 + k * 58;
    const a = easeOut(prog(t, BARS_T + k * 0.12, BARS_T + 0.5 + k * 0.12));
    const grow = easeInOut(prog(t, BARS_T + 0.15 + k * 0.12, BARS_T + 1.25 + k * 0.12));
    text(g, v.name, X0, y + 16, 21, CREAM, { weight: 700, alpha: a });
    g.globalAlpha = a;
    g.fillStyle = 'rgba(255, 243, 223, 0.08)';
    roundRect(g, BX, y + 2, BW, 18, 9);
    g.fill();
    const w30 = Math.max(4, (BW * v.pct[3] * grow) / ceil);
    const wT = Math.max(v.pct[4] > 0 ? 4 : 0, (BW * v.pct[4] * grow) / ceil);
    g.fillStyle = '#e09a20';
    roundRect(g, BX, y + 2, w30, 18, 9);
    g.fill();
    g.fillStyle = GOLD;
    roundRect(g, BX, y + 2, w30, 13, 7);
    g.fill();
    g.fillStyle = '#ffe08a';
    roundRect(g, BX + 6, y + 4, Math.max(0, w30 - 12), 3, 1.5);
    g.fill();
    if (wT > 0) {
      g.fillStyle = '#3aa99a';
      roundRect(g, BX, y + 25, wT, 10, 5);
      g.fill();
      g.fillStyle = TEAL;
      roundRect(g, BX, y + 25, wT, 7, 4);
      g.fill();
    }
    g.globalAlpha = 1;
    text(g, fmtPct(v.pct[3]), BX + w30 + 10, y + 17, 18, GOLD, { alpha: a * grow });
    text(g, fmtPct(v.pct[4]), BX + Math.max(wT, 0) + 10, y + 35, 13, '#b4fff2', { weight: 700, alpha: a * grow });
  });

  // The API's own headline finding, under the chart.
  // It sits where the dawn horizon is brightest, so it gets a dark glass plate to stay readable.
  const fa = easeOut(prog(t, BARS_T + 1.4, BARS_T + 2.0));
  if (fa > 0) {
    const lines = wrap(g, story.headline, 740, 15, 600);
    setFont(g, 15, 600);
    const lw = Math.max(...lines.map((line) => g.measureText(line).width));
    g.save();
    g.globalAlpha = fa;
    g.fillStyle = 'rgba(21, 18, 42, 0.72)';
    roundRect(g, X0 - 16, 510, lw + 32, lines.length * 21 + 16, 12);
    g.fill();
    g.restore();
    lines.forEach((line, k) => text(g, line, X0, 530 + k * 21, 15, CREAM, { weight: 600, alpha: fa * 0.9 }));
  }

  // Attribution on the plateau.
  const at = easeOut(prog(t, BARS_T + 1.8, BARS_T + 2.4));
  const aw = text(g, 'Data provided by CoinGecko · coingecko.com/en/api', X0, 596, 16, CREAM, { weight: 700, alpha: at });
  sprite(g, A.mark, X0 + aw + 24, 608, 0.5, 0, at);
  text(g, 'ORIGINS · EPISODE 01', X0 + aw + 64, 595, 12, GOLD, { weight: 700, alpha: at, tracking: 2.5 });

  // The gecko cheers beside a planted flag.
  const plant = easeBack(prog(t, BARS_T + 0.4, BARS_T + 1.0));
  sprite(g, A.flag, 1176, 616, 0.85 * plant);
  const hop = Math.abs(Math.sin(Math.max(0, t - BARS_T) * Math.PI * 1.25)) * 12 * prog(t, BARS_T, BARS_T + 0.3);
  drawGeckoShadow(g, 1030, 616, 62 * (1 - hop / 36));
  sprite(g, t > BARS_T ? A.cheer : A.walk, 1030, 616 - hop, 1.1);
  g.globalCompositeOperation = 'lighter';
  for (let j = 0; j < 10; j++) {
    const u = ((t - BARS_T) * 0.5 + hash(j + 900)) % 1;
    if (t < BARS_T) break;
    glowAt(g, A, 960 + hash(j + 901) * 260, 600 - u * 220, 10 + hash(j) * 10, Math.sin(Math.PI * u) * 0.8);
  }
  g.globalCompositeOperation = 'source-over';
}

// ---------------------------------------------------------------------------------------------------
// Screen-space type: chapter cards, the day clock, Act 3's receipts.
// ---------------------------------------------------------------------------------------------------

function chapter(g: G, t: number): void {
  for (let i = 1; i < ACTS.length; i++) {
    const a = ACTS[i];
    const p = easeOut(prog(t, a.start + 0.3, a.start + 0.9)) * (1 - easeInOut(prog(t, a.start + 3.2, a.start + 3.7)));
    if (p <= 0) continue;
    text(g, `0${i + 1} · ${a.title.toUpperCase()}`, 40, 46, 13, GOLD, { weight: 700, tracking: 3.5, alpha: p });
    g.fillStyle = GOLD;
    g.globalAlpha = p;
    roundRect(g, 40, 56, 46 * p, 3, 1.5);
    g.fill();
    g.globalAlpha = 1;
  }
}

function drawAct1(g: G, plan: Plan, t: number): void {
  const { story } = plan;
  kinetic(g, 'EPISODE 01', 640, 172, 15, GOLD, t, 0.5, 3.9, { align: 'center', weight: 700, tracking: 6 });
  kinetic(g, 'THE GREAT FILTER', 640, 252, 90, CREAM, t, 0.8, 4.0, { align: 'center', tracking: 2, glow: 'rgba(255, 150, 80, 0.45)' });
  kinetic(g, 'Solana Launchpad Survival · Live CoinGecko Data', 640, 298, 24, '#ffd9a8', t, 1.5, 4.0, { align: 'center', weight: 600 });
  kinetic(g, `${story.total} launches · ${story.cohortLabel}`, 640, 112, 36, CREAM, t, 4.5, 6.5, { align: 'center' });
  kinetic(g, `${story.venues.length} venues · followed from launch to today`, 640, 146, 16, MUTED, t, 4.8, 6.5, { align: 'center', weight: 600 });
}

const DAYS = [0, 1, 7, 30];

function drawClock(g: G, plan: Plan, t: number): void {
  const vis = easeOut(prog(t, 6.5, 7.1)) * (1 - easeInOut(prog(t, 16.6, 17.1)));
  if (vis <= 0) return;
  let stage = 0;
  for (let k = 0; k < 5; k++) if (t >= STAGE_T[k]) stage = k;
  let label: string;
  if (t >= STAGE_T[4]) label = 'TODAY';
  else {
    const k = Math.min(3, stage + 1);
    const d = Math.round(lerp(DAYS[k - 1], DAYS[k], easeInOut(prog(t, STAGE_T[k] - 1.0, STAGE_T[k]))));
    label = `DAY ${t < STAGE_T[0] ? 0 : stage === 3 ? 30 : d}`;
  }
  const pop = 1 + 0.14 * (1 - easeOut(prog(t, STAGE_T[stage], STAGE_T[stage] + 0.4)));
  g.save();
  g.translate(640, 86);
  g.scale(pop, pop);
  text(g, label, 0, 0, 52, CREAM, { align: 'center', alpha: vis, tracking: 1.5 });
  g.restore();

  // The rail: Launch → Day 1 → Day 7 → Day 30 → Today.
  const x0 = 430;
  const x1 = 850;
  const ry = 118;
  const nodeX = (k: number) => lerp(x0, x1, k / 4);
  let fill = 0;
  for (let k = 1; k < 5; k++) fill = Math.max(fill, (k - 1 + easeInOut(prog(t, STAGE_T[k] - 1.0, STAGE_T[k]))) / 4);
  g.globalAlpha = vis;
  g.fillStyle = 'rgba(255, 243, 223, 0.16)';
  roundRect(g, x0, ry - 2, x1 - x0, 4, 2);
  g.fill();
  g.fillStyle = GOLD;
  roundRect(g, x0, ry - 2, (x1 - x0) * fill, 4, 2);
  g.fill();
  for (let k = 0; k < 5; k++) {
    const on = t >= STAGE_T[k];
    g.fillStyle = on ? GOLD : '#4a336e';
    g.beginPath();
    g.arc(nodeX(k), ry, k === stage && on ? 7 : 5, 0, Math.PI * 2);
    g.fill();
    if (k === stage && on) {
      const ring = (t - STAGE_T[k]) % 1.4;
      g.strokeStyle = `rgba(255, 193, 69, ${0.7 * (1 - ring / 1.4)})`;
      g.lineWidth = 2;
      g.beginPath();
      g.arc(nodeX(k), ry, 7 + ring * 12, 0, Math.PI * 2);
      g.stroke();
    }
    text(g, STAGES[k], nodeX(k), ry + 24, 11, on ? CREAM : MUTED, { weight: 700, align: 'center', tracking: 1.5 });
  }
  g.globalAlpha = 1;
  const rule = stage === 0 ? 'every pool, launch day' : stage < 4 ? `alive = ${plan.story.dayRule}` : `alive = ${plan.story.todayRule}`;
  text(g, rule, 640, ry + 48, 14, MUTED, { weight: 600, align: 'center', alpha: vis });

  // Whole-cohort counter.
  const total = plan.pillars.reduce((s, p) => s + aliveCount(p.keys, p.i, p.v.n, t), 0);
  const tw = text(g, ` / ${plan.story.total} alive`, 1240, 76, 16, MUTED, { weight: 600, align: 'right', alpha: vis });
  text(g, `${total}`, 1240 - tw, 78, 40, GOLD, { align: 'right', alpha: vis });
}

function drawReceipts(g: G, A: Assets, plan: Plan, t: number): void {
  const { story } = plan;
  const vis = easeOut(prog(t, 18.3, 19.0)) * (1 - easeInOut(prog(t, PAN_B - 0.3, PAN_B + 0.3)));
  if (vis <= 0) return;
  kinetic(g, 'REWIND TO DAY 30', 640, 60, 13, GOLD, t, 17.4, PAN_B - 0.4, { align: 'center', weight: 700, tracking: 4 });
  kinetic(g, `${story.best.name} vs. ${story.worst.name}`, 640, 104, 42, CREAM, t, 17.6, PAN_B - 0.4, { align: 'center' });

  if (story.best !== story.worst) {
    const big = easeBack(prog(t, 19.0, 19.7));
    g.save();
    // The callout and its one-line caption sit clear above the caldera lip's orange rim (y ≈ 336).
    g.translate(640, 304);
    g.scale(big, big);
    text(g, story.spread.big, 0, 0, 62, GOLD, { align: 'center', alpha: vis, glow: 'rgba(255, 170, 70, 0.5)' });
    g.restore();
    const ca = easeOut(prog(t, 19.5, 20.1)) * vis;
    const pts = story.spread.big.endsWith('pts');
    text(g, pts ? 'higher survival at day 30' : 'more launches still trading at day 30', 640, 327, 15, CREAM, { weight: 600, align: 'center', alpha: ca });
  }

  // Receipts: real pools, by name, with today's liquidity and 24 h volume.
  const tag = (pool: { name: string; liquidityUsd: number; volume24hUsd: number }, x: number, y: number, alive: boolean, a: number) => {
    if (a <= 0) return;
    g.save();
    g.globalAlpha = a;
    g.translate((1 - a) * (alive ? 24 : -24), 0);
    g.fillStyle = 'rgba(42, 28, 71, 0.88)';
    roundRect(g, x, y, 262, 44, 22);
    g.fill();
    if (alive) {
      g.globalCompositeOperation = 'lighter';
      glowAt(g, A, x + 22, y + 22, 40, 0.6);
      g.globalCompositeOperation = 'source-over';
      sprite(g, A.egg, x + 22, y + 34, 0.27);
    } else sprite(g, A.fossil, x + 22, y + 22, 0.24);
    text(g, pool.name, x + 44, y + 20, 15, CREAM, { weight: 700 });
    text(g, `${fmtUsd(pool.liquidityUsd)} liquidity · ${fmtUsd(pool.volume24hUsd)} 24h vol`, x + 44, y + 36, 11.5, MUTED, { weight: 600 });
    g.restore();
  };
  const fossils = story.worst.fossilExamples.slice(0, 3);
  const alive = story.best.aliveExamples.slice(0, 3);
  const ha = easeOut(prog(t, 20.0, 20.5)) * vis;
  text(g, `FOSSILS · ${story.worst.name.toUpperCase()}`, 48, 290, 11.5, CORAL, { weight: 700, tracking: 2.5, alpha: ha });
  fossils.forEach((p, j) => tag(p, 48, 304 + j * 54, false, easeOut(prog(t, 20.2 + j * 0.25, 20.7 + j * 0.25)) * vis));
  text(g, `ALIVE TODAY · ${story.best.name.toUpperCase()}`, 1232, 290, 11.5, TEAL, { weight: 700, tracking: 2.5, alpha: ha, align: 'right' });
  if (alive.length === 0) text(g, 'No pool clears today’s bar', 1232, 322, 14, MUTED, { weight: 600, alpha: ha, align: 'right' });
  alive.forEach((p, j) => tag(p, 970, 304 + j * 54, true, easeOut(prog(t, 20.9 + j * 0.25, 21.4 + j * 0.25)) * vis));

  const ra = easeOut(prog(t, 21.8, 22.4)) * vis;
  text(g, `alive today = ${story.todayRule} · ± is the 95% Wilson interval`, 640, 690, 13.5, MUTED, { weight: 600, align: 'center', alpha: ra });
}

function drawFootnote(g: G, plan: Plan, t: number): void {
  const note = plan.story.footnote;
  if (!note) return;
  const a = easeOut(prog(t, BRIDGE_T + 2.6, BRIDGE_T + 3.2)) * (1 - easeInOut(prog(t, PAN_C - 0.3, PAN_C + 0.2)));
  text(g, `* ${note}`, 640, 696, 12.5, MUTED, { weight: 600, align: 'center', alpha: a });
}

// ---------------------------------------------------------------------------------------------------
// The frame.
// ---------------------------------------------------------------------------------------------------

function finish(g: G, t: number, state: FrameState): void {
  const v = g.createRadialGradient(640, 380, 330, 640, 380, 860);
  v.addColorStop(0, 'rgba(21, 18, 42, 0)');
  v.addColorStop(1, 'rgba(21, 18, 42, 0.62)');
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
  drawGrain(g, t, state, W, H);
}

/** Paint frame t. The context's transform must map the 1280×720 stage onto the canvas. */
export function drawFrame(g: G, A: Assets, plan: Plan, t: number, state: FrameState): void {
  const cam = cameraAt(t);
  const dawn = easeInOut(prog(t, PAN_C, PAN_C + 4));
  g.save();
  g.fillStyle = INK;
  g.fillRect(0, 0, W, H);
  const hz = drawSky(g, t, cam, dawn);
  drawStars(g, t, cam, dawn);
  drawFar(g, t, cam, hz, dawn);

  g.save();
  g.translate(W / 2, H / 2);
  g.scale(cam.z, cam.z);
  g.translate(-cam.x, -cam.y);
  const x0 = cam.x - W / 2 / cam.z - 20;
  const x1 = cam.x + W / 2 / cam.z + 20;
  drawLava(g, t, x0, x1);
  drawEmbers(g, A, t, x0, x1);
  if (x0 < 1420) drawSceneA(g, A, plan, t);
  if (x1 > 1180 && x0 < 2640) {
    g.save();
    g.translate(1280, 0);
    drawSceneB(g, A, plan, t);
    g.restore();
  }
  if (x1 > 2480) {
    g.save();
    g.translate(2560, 0);
    drawSceneC(g, A, plan, t);
    g.restore();
  }
  g.restore();

  drawAct1(g, plan, t);
  drawClock(g, plan, t);
  drawReceipts(g, A, plan, t);
  drawFootnote(g, plan, t);
  chapter(g, t);
  finish(g, t, state);
  g.restore();
}
