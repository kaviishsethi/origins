// The films' shared drawing kit: the house palette and type, easing on the film clock, kinetic text and the frame
// finish. Every episode draws with these, so a title, a number and a caption move the same way in every film.

import { drawGrain } from './assets.ts';
import { STAGE_H as H, STAGE_W as W, type FrameState } from './types.ts';

export const FONT = 'Outfit, system-ui, -apple-system, sans-serif';
export const INK = '#15122a';
export const CREAM = '#fff3df';
export const GOLD = '#ffc145';
export const CORAL = '#ff7a5c';
export const TEAL = '#5fd3c0';
export const MUTED = 'rgba(255, 243, 223, 0.66)';

type G = CanvasRenderingContext2D;

// --- The clock --------------------------------------------------------------------------------------

export const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, p: number) => a + (b - a) * p;
/** 0→1 progress of t through [a, b]. */
export const prog = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
export const easeOut = (p: number) => 1 - (1 - p) ** 3;
export const easeInOut = (p: number) => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
export const easeBack = (p: number) => {
  const c = 1.70158;
  return 1 + (c + 1) * (p - 1) ** 3 + c * (p - 1) ** 2;
};
/** Deterministic 0..1 noise from an integer seed. */
export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

// --- Type -------------------------------------------------------------------------------------------

export function setFont(g: G, size: number, weight = 800, tracking = 0): void {
  g.font = `${weight} ${size}px ${FONT}`;
  g.letterSpacing = `${tracking}px`;
}

export interface TextOpts {
  weight?: number;
  align?: CanvasTextAlign;
  alpha?: number;
  tracking?: number;
  glow?: string;
}

/** One line of type with a soft shadow (or a coloured glow); returns its width. */
export function text(g: G, s: string, x: number, y: number, size: number, color: string, o: TextOpts = {}): number {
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
export function kinetic(g: G, s: string, x: number, y: number, size: number, color: string, t: number, t0: number, t1: number, o: TextOpts = {}): void {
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

export function wrap(g: G, s: string, maxW: number, size: number, weight: number): string[] {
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

export function roundRect(g: G, x: number, y: number, w: number, h: number, r: number): void {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.min(r, h / 2, w / 2));
}

// --- The frame --------------------------------------------------------------------------------------

/** An ink vignette toward the stage's edges. Painted over a frame it also dims what sits near the edges. */
export function vignette(g: G): void {
  const v = g.createRadialGradient(640, 380, 330, 640, 380, 860);
  v.addColorStop(0, 'rgba(21, 18, 42, 0)');
  v.addColorStop(1, 'rgba(21, 18, 42, 0.62)');
  g.fillStyle = v;
  g.fillRect(0, 0, W, H);
}

/** The last pass on a frame: the vignette over everything, then the film grain. */
export function finishFrame(g: G, t: number, state: FrameState): void {
  vignette(g);
  drawGrain(g, t, state, W, H);
}
