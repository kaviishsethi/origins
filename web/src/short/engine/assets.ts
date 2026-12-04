// Shared raster helpers for films: master SVGs from web/src/art rasterised once into canvases a film can
// draw thousands of times a second, a warm additive glow, and the film grain every episode lays on top.
// Each file is placed as drawn (docs/CHARACTER.md §7): films add light around the art, never redraw it.

import type { FrameState } from './types.ts';

/** A raster of one master file; (x, y, w, h) is its viewBox, so (0, 0) stays the file's origin. */
export interface Sprite {
  img: HTMLCanvasElement;
  x: number;
  y: number;
  w: number;
  h: number;
}

export function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}

/** Rasterise at `res` px per unit. The file gets an explicit size so every browser draws it sharp. */
export async function loadSprite(url: string, res: number): Promise<Sprite> {
  const text = await fetch(url).then((r) => {
    if (!r.ok) throw new Error('Could not load the film’s art.');
    return r.text();
  });
  // Vite inlines small files as data URLs with single-quoted attributes.
  const vb = /viewBox=["']([^"']+)["']/.exec(text);
  if (!vb) throw new Error('An art file has no viewBox.');
  const [x, y, w, h] = vb[1].split(/[\s,]+/).map(Number);
  const c = makeCanvas(w * res, h * res);
  const sized = text.replace('<svg ', `<svg width="${c.width}" height="${c.height}" `);
  const blobUrl = URL.createObjectURL(new Blob([sized], { type: 'image/svg+xml' }));
  try {
    const img = new Image();
    img.src = blobUrl;
    await img.decode();
    c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
  return { img: c, x, y, w, h };
}

/** Additive warm glow, 64 px. */
export function glowSprite(): HTMLCanvasElement {
  const c = makeCanvas(64, 64);
  const g = c.getContext('2d')!;
  const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255, 214, 120, 0.95)');
  r.addColorStop(0.35, 'rgba(255, 150, 70, 0.4)');
  r.addColorStop(1, 'rgba(255, 110, 60, 0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  return c;
}

/** Make the type a film draws load before its first frame, or an export's opening titles fall back. */
export function loadFonts(fonts: readonly string[]): Promise<unknown> {
  return Promise.all(fonts.map((f) => document.fonts.load(f).catch(() => [])));
}

// --- grain -------------------------------------------------------------------------------------------

const GRAIN_TILE = 192;
let tiles: HTMLCanvasElement[] | null = null;
const patterns = new WeakMap<CanvasRenderingContext2D, CanvasPattern[]>();

function grainTiles(): HTMLCanvasElement[] {
  tiles ??= [0, 1, 2].map(() => {
    const c = makeCanvas(GRAIN_TILE, GRAIN_TILE);
    const g = c.getContext('2d')!;
    const img = g.createImageData(GRAIN_TILE, GRAIN_TILE);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = v;
      img.data[i + 1] = v;
      img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c;
  });
  return tiles;
}

/** Deterministic 0..1 noise from an integer seed. */
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};

/**
 * Film grain over the whole stage. On screen it boils at 24 fps. While exporting it holds still and
 * drops to a whisper: per-frame random noise is the one thing a video encoder cannot predict, and
 * boiling grain alone roughly triples a flat-vector film's file size. A still, faint layer keeps the
 * gradients from banding at almost no cost.
 */
export function drawGrain(g: CanvasRenderingContext2D, t: number, state: FrameState, w: number, h: number): void {
  let pats = patterns.get(g);
  if (!pats) {
    pats = grainTiles().map((c) => g.createPattern(c, 'repeat')!);
    patterns.set(g, pats);
  }
  const f = state.exporting ? 0 : Math.floor(t * 24);
  g.save();
  g.globalCompositeOperation = 'overlay';
  g.globalAlpha = state.exporting ? 0.025 : 0.075;
  g.fillStyle = pats[f % pats.length];
  g.translate(-hash(f) * GRAIN_TILE, -hash(f + 1) * GRAIN_TILE);
  g.fillRect(0, 0, w + GRAIN_TILE, h + GRAIN_TILE);
  g.restore();
}
