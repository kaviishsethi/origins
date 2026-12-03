// The Pump.fun story (/lab?biome=dex) as one continuous world. Scrolling down is time passing since
// launch. A swarm of every token Pump.fun hatched (one dot = 10,000 tokens) sinks with you; at each
// age, the tokens whose last trade fell there drop out and settle on that ledge, so the walls of
// the shaft fill up with the dead while the swarm thins. Graduates leave through a side tunnel. At
// the floor, a year of trading fees falls like snow into a gold mound.
//
// Data: CoinGecko Research's 18.67M-token lifespan table (pumpResearch.ts), our own live day-30
// check from /api/extinction-lab, and DeFiLlama daily fees from the same feed. Nothing is invented:
// every count drawn is a published or measured count, scaled by one stated factor.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { DexSurvivalReport, ExtinctionLabData, SurvivalCohort } from '../../../../shared/types.ts';
import { useViewport } from '../../hooks/useViewport.ts';
import { useApi } from '../useExtinctionLab.ts';
import { fmtCi, fmtInt, fmtPct, fmtUsd, NumbersDrawer } from './Charts.tsx';
import { PUMP_LIFESPAN, PUMP_STUDY_DAYS, PUMP_TOTAL } from './pumpResearch.ts';

const PALETTE = ['#9945ff', '#14f195', '#ffb547', '#4cc9f0', '#ff7a9a'];
const GRAD_COLOR = '#14f195';
const GOLD = '#ffc65c';
const DEAD = 'rgba(150, 136, 196, 0.5)';

// --- World layout (in screen heights, S) ---------------------------------------------------------
const NEST_Y = 0.8;
/** Ledge depth for a bucket whose last trading day is `day`: log time, so the first week gets room. */
const ledgeDepth = (day: number) => 1.75 + 1.1 * Math.log2(2 + day);
const SURVIVOR_Y = ledgeDepth(90) + 0.85;
const FEES_TOP = SURVIVOR_Y + 0.9;
const FEES_LEN = 1.7;
const FLOOR_Y = FEES_TOP + FEES_LEN + 0.55;
const WORLD_H = FLOOR_Y + 0.6;

/** The day the camera has reached, from its centre depth (inverse of ledgeDepth, clamped). */
function dayAt(depthS: number): number {
  return Math.max(0, Math.pow(2, (depthS - 1.75) / 1.1) - 2);
}

function mulberry(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

type Fate = { kind: 'die'; ledge: number; slot: number } | { kind: 'grad'; slot: number } | { kind: 'live' };
interface Dot {
  ox: number;
  oy: number;
  /** Position inside the nest before hatching. */
  nx: number;
  ny: number;
  color: number;
  fate: Fate;
  phase: number;
  hero: boolean;
}
interface Ledge {
  y: number;
  side: 'left' | 'right';
  /** Where the ledge's flat top ends, measured from its wall. */
  reach: number;
  slots: Array<{ x: number; y: number }>;
}
interface Layout {
  W: number;
  S: number;
  perDot: number;
  r: number;
  dots: Dot[];
  ledges: Ledge[];
  tunnel: { x: number; y: number };
  mound: Array<{ x: number; y: number; sx: number }>;
  plankton: Array<{ x: number; y: number; z: number; r: number }>;
}

/**
 * A rounded mound of n balls resting on y0, centred on cx: rows narrow like a dome (not a
 * pyramid), with a little jitter so it reads as a pile, not a grid.
 */
function heap(n: number, cx: number, y0: number, r: number, maxW: number, seed = 1): Array<{ x: number; y: number }> {
  const rand = mulberry(seed);
  const step = r * 2.05;
  const rowH = step * 0.82;
  // Find the dome height whose area holds n balls within maxW.
  let base = Math.max(3, Math.min(Math.floor(maxW / step), Math.ceil(2.4 * Math.sqrt(n))));
  let rows = 1;
  const capOf = (row: number, rowsN: number) => Math.max(1, Math.floor(base * Math.sqrt(Math.max(0, 1 - Math.pow(row / rowsN, 2)))));
  for (;;) {
    let cap = 0;
    for (let i = 0; i < rows; i++) cap += capOf(i, rows);
    if (cap >= n) break;
    rows++;
    if (rows > 400) {
      base += 2;
      rows = 1;
    }
  }
  const out: Array<{ x: number; y: number }> = [];
  for (let row = 0; row < rows && out.length < n; row++) {
    const cap = capOf(row, rows);
    const w = (cap - 1) * step;
    for (let i = 0; i < cap && out.length < n; i++) {
      out.push({ x: cx - w / 2 + i * step + (rand() - 0.5) * r * 0.8, y: y0 - r - row * rowH + (rand() - 0.5) * r * 0.6 });
    }
  }
  return out;
}

function buildLayout(W: number, S: number): Layout {
  const narrow = W < 720;
  const perDot = narrow ? 20_000 : 10_000;
  const r = narrow ? 2.1 : 2.9;
  const rand = mulberry(42);
  const buckets = PUMP_LIFESPAN.buckets;
  const counts = buckets.map((b) => Math.round(b.tokens / perDot));
  const N = counts.reduce((s, c) => s + c, 0);
  // Graduates: about 1% of launches, which the study records among its first two buckets.
  const grads = Math.round((N * PUMP_LIFESPAN.graduationRateApproxPct) / 100);
  const fromD0 = Math.round((grads * counts[0]) / (counts[0] + counts[1]));
  const dieCounts = counts.slice(0, -1).map((c, i) => (i === 0 ? c - fromD0 : i === 1 ? c - (grads - fromD0) : c));

  const wall = narrow ? 18 : 46;
  const ledges: Ledge[] = dieCounts.map((n, i) => {
    const side = i % 2 === 0 ? 'left' : 'right';
    const reach = Math.min(W * (narrow ? 0.46 : 0.34), Math.max(W * 0.16, 2.4 * Math.sqrt(n) * r * 2.05 + 40));
    const y = ledgeDepth(buckets[i].lastDay ?? 90) * S;
    const cx = side === 'left' ? wall + reach / 2 : W - wall - reach / 2;
    return { y, side, reach, slots: heap(n, cx, y, r, reach - 24, i + 3) };
  });

  const fates: Fate[] = [];
  dieCounts.forEach((n, ledge) => {
    for (let s = 0; s < n; s++) fates.push({ kind: 'die', ledge, slot: s });
  });
  for (let s = 0; s < grads; s++) fates.push({ kind: 'grad', slot: s });
  for (let s = 0; s < counts[counts.length - 1]; s++) fates.push({ kind: 'live' });
  for (let i = fates.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [fates[i], fates[j]] = [fates[j], fates[i]];
  }

  const R = Math.min(W * (narrow ? 0.4 : 0.2), S * 0.31);
  const nest = heap(N, 0, 0, r, W * (narrow ? 0.8 : 0.42), 99);
  let heroes = 0;
  const dots: Dot[] = fates.map((fate, i) => {
    const rr = Math.sqrt((i + 0.5) / N);
    const th = i * 2.399963;
    const hero = (fate.kind === 'live' && heroes < 3) || (fate.kind === 'die' && fate.ledge === 0 && rand() < 0.004);
    if (hero && fate.kind === 'live') heroes++;
    return {
      ox: rr * R * Math.cos(th),
      oy: rr * R * Math.sin(th) * 0.78,
      nx: nest[i].x,
      ny: nest[i].y,
      color: Math.floor(rand() * PALETTE.length),
      fate,
      phase: rand() * Math.PI * 2,
      hero,
    };
  });

  const plankton = Array.from({ length: 140 }, () => ({ x: rand() * W, y: rand() * WORLD_H * S, z: 0.3 + rand() * 0.7, r: 0.6 + rand() * 1.6 }));
  return { W, S, perDot, r, dots, ledges, tunnel: { x: W - wall, y: ledgeDepth(0) * S - S * 0.18 }, mound: [], plankton };
}

/** One soft glow sprite per colour, drawn once. */
function sprites(r: number): Record<string, HTMLCanvasElement> {
  const out: Record<string, HTMLCanvasElement> = {};
  for (const c of [...PALETTE, GOLD, GRAD_COLOR]) {
    const s = Math.ceil(r * 4.4);
    const cv = document.createElement('canvas');
    cv.width = cv.height = s * 2;
    const g = cv.getContext('2d')!;
    const grd = g.createRadialGradient(s, s, 0, s, s, s);
    grd.addColorStop(0, `${c}aa`);
    grd.addColorStop(0.3, `${c}44`);
    grd.addColorStop(0.6, `${c}10`);
    grd.addColorStop(1, `${c}00`);
    g.fillStyle = grd;
    g.fillRect(0, 0, s * 2, s * 2);
    g.fillStyle = '#ffffff';
    g.globalAlpha = 0.85;
    g.beginPath();
    g.arc(s, s, r * 0.9, 0, Math.PI * 2);
    g.fill();
    g.globalAlpha = 1;
    g.fillStyle = c;
    g.beginPath();
    g.arc(s, s, r * 0.78, 0, Math.PI * 2);
    g.fill();
    out[c] = cv;
  }
  return out;
}

/** The shaft's wall edge at world y: a soft, slowly wandering rock face, with ledges jutting out. */
function wallX(y: number, side: 'left' | 'right', L: Layout, ledges = true): number {
  const { W, S } = L;
  const base = W < 720 ? 18 : 46;
  const wob = Math.sin(y / (S * 0.37) + (side === 'left' ? 0 : 2)) * 10 + Math.sin(y / (S * 0.11) + 1.3) * 4;
  let jut = 0;
  for (const l of ledges ? L.ledges : []) {
    if (l.side !== side) continue;
    const d = y - l.y;
    // Flat top at the ledge, then a rounded underside that tucks back into the wall.
    if (d > -6 && d < S * 0.16) jut = Math.max(jut, l.reach * (d < 0 ? 1 : Math.cos(((d / (S * 0.16)) * Math.PI) / 2)));
  }
  const x = base + Math.max(0, wob) + jut;
  return side === 'left' ? x : W - x;
}

function drawHero(g: CanvasRenderingContext2D, x: number, y: number, size: number, color: string, alive: boolean, look: number) {
  const body = alive ? color : '#5d5480';
  const grd = g.createRadialGradient(x - size * 0.3, y - size * 0.4, size * 0.1, x, y, size * 1.1);
  grd.addColorStop(0, alive ? '#ffffff' : '#8a80b0');
  grd.addColorStop(0.3, body);
  grd.addColorStop(1, body);
  g.globalAlpha = alive ? 1 : 0.7;
  g.fillStyle = grd;
  g.beginPath();
  g.ellipse(x, y, size, size * 0.9, 0, 0, Math.PI * 2);
  g.fill();
  if (alive) {
    g.fillStyle = '#fff';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(x + s * size * 0.36, y + size * 0.05, size * 0.2, size * 0.25, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = '#120a26';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(x + s * size * 0.36 + look * size * 0.06, y + size * 0.1, size * 0.1, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    g.strokeStyle = '#120a26';
    g.lineWidth = Math.max(1.2, size * 0.08);
    g.lineCap = 'round';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(x + s * size * 0.36, y + size * 0.02, size * 0.16, 0.15 * Math.PI, 0.85 * Math.PI);
      g.stroke();
    }
  }
  g.globalAlpha = 1;
}

interface FeeSeries {
  dates: string[];
  cumulative: number[];
  total: number;
}

function feeSeries(lab: ExtinctionLabData | null): FeeSeries | null {
  const s = lab?.dailyVenueSeries ?? [];
  if (s.length < 30) return null;
  let run = 0;
  const cumulative: number[] = [];
  for (const p of s) {
    run += (p.feesByDex['pump-fun'] ?? 0) + (p.feesByDex.pumpswap ?? 0);
    cumulative.push(run);
  }
  return { dates: s.map((p) => p.date), cumulative, total: run };
}

const cp = (d: DexSurvivalReport | undefined, age: string) =>
  d?.checkpoints.find((c) => c.ageLabel === age) as (SurvivalCohort & { ciLowPct?: number | null; ciHighPct?: number | null }) | undefined;

export function PumpDescent({ onWallet, onOtherStory }: { onWallet: () => void; onOtherStory: () => void }) {
  const { reducedMotion } = useViewport();
  const lab = useApi<ExtinctionLabData>('/api/extinction-lab');
  const section = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const meterDay = useRef<HTMLSpanElement>(null);
  const meterAlive = useRef<HTMLSpanElement>(null);
  const meterMark = useRef<HTMLDivElement>(null);
  // W and S (one screen height, the world's unit) set the layout; VH is the visible height right now.
  // Phones change height as their toolbars slide, so S stays put until the width changes or the
  // height jumps by more than a quarter (a rotation): otherwise the world would rescale mid-read.
  const [size, setSize] = useState(() => {
    const W = typeof window === 'undefined' ? 1280 : window.innerWidth;
    const VH = typeof window === 'undefined' ? 800 : window.innerHeight;
    return { W, S: VH, VH };
  });
  const [open, setOpen] = useState(false);
  const noteEls = useRef<Array<HTMLDivElement | null>>([]);
  const fees = useMemo(() => feeSeries(lab.data), [lab.data]);
  const pump = lab.data?.dexes.find((d) => d.dexId === 'pump-fun');
  const swap = lab.data?.dexes.find((d) => d.dexId === 'pumpswap');

  useEffect(() => {
    const onResize = () => {
      const W = window.innerWidth;
      const VH = (section.current?.closest('.bs') as HTMLElement | null)?.clientHeight || window.innerHeight;
      setSize((p) => (W !== p.W || Math.abs(VH - p.S) > p.S * 0.25 ? { W, S: VH, VH } : VH === p.VH ? p : { ...p, VH }));
    };
    onResize();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const L = useMemo(() => {
    const l = buildLayout(size.W, size.S);
    if (fees) {
      const n = Math.max(1, Math.round(fees.total / 1_000_000));
      const rnd = mulberry(7);
      l.mound = heap(n, size.W / 2, FLOOR_Y * size.S, l.r, size.W * 0.62, 11).map((m) => ({ ...m, sx: size.W * (0.12 + rnd() * 0.76) }));
    }
    return l;
  }, [size.W, size.S, fees]);

  // The render loop: reads the scroll position, draws the world, writes the depth meter.
  useEffect(() => {
    const cv = canvas.current;
    const sec = section.current;
    const scroller = sec?.closest('.bs') as HTMLElement | null;
    if (!cv || !sec || !scroller) return;
    const g = cv.getContext('2d')!;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const { W, S } = L;
    const VH = size.VH;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(VH * dpr);
    const spr = sprites(L.r);
    const sprS = spr[GOLD].width / 2;
    let raf = 0;
    let visible = true;
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      if (visible) loop();
    });
    io.observe(sec);
    // Share still trading once the camera passes each ledge, straight from the study's table.
    const goneAfter = PUMP_LIFESPAN.buckets.slice(0, -1).map((_, i) => (PUMP_LIFESPAN.buckets.slice(0, i + 1).reduce((s, x) => s + x.tokens, 0) / PUMP_TOTAL) * 100);

    const frame = (now: number) => {
      const top = sec.getBoundingClientRect().top - scroller.getBoundingClientRect().top;
      const camY = -top; // world y at the top of the screen
      const mid = camY + S * 0.5;
      const t = reducedMotion ? 0 : now / 1000;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Water: plum at the surface, near-black at the floor.
      const depth = clamp01(mid / (WORLD_H * S));
      const sky = g.createLinearGradient(0, 0, 0, S);
      const a = `hsl(${262 - depth * 8}, ${58 - depth * 30}%, ${20 - depth * 13}%)`;
      const b = `hsl(${258 - depth * 8}, ${60 - depth * 30}%, ${13 - depth * 9}%)`;
      sky.addColorStop(0, a);
      sky.addColorStop(1, b);
      g.fillStyle = sky;
      g.fillRect(0, 0, W, S);

      // Plankton: slow parallax specks that sell the depth.
      for (const p of L.plankton) {
        const y = (((p.y - camY * p.z) % (S * 1.2)) + S * 1.2) % (S * 1.2) - S * 0.1;
        g.globalAlpha = 0.18 + p.z * 0.3;
        g.fillStyle = '#d9ccff';
        g.beginPath();
        g.arc(p.x + Math.sin(t * 0.3 + p.y) * 6, y, p.r * p.z, 0, Math.PI * 2);
        g.fill();
      }
      g.globalAlpha = 1;

      // The surface: a lit hatchery mound under the open sky.
      if (camY < S * 1.4) {
        const ny = NEST_Y * S - camY;
        const glow = g.createRadialGradient(W / 2, ny, 10, W / 2, ny, W * 0.45);
        glow.addColorStop(0, 'rgba(153, 69, 255, 0.45)');
        glow.addColorStop(1, 'rgba(153, 69, 255, 0)');
        g.fillStyle = glow;
        g.fillRect(0, ny - W * 0.45, W, W * 0.9);
        g.fillStyle = '#2b1660';
        g.beginPath();
        g.ellipse(W / 2, ny + S * 0.08, W * (W < 720 ? 0.42 : 0.26), S * 0.08, 0, Math.PI, 0);
        g.fill();
        g.fillStyle = '#3a1f7a';
        g.beginPath();
        g.ellipse(W / 2, ny + S * 0.08, W * (W < 720 ? 0.36 : 0.22), S * 0.05, 0, Math.PI, 0);
        g.fill();
      }

      // Walls: three layers of rock, far ones paler and slower, the near one carrying the ledges.
      const step = 14;
      for (const [shade, inset, par] of [
        ['#1f1046', 70, 0.8],
        ['#170b36', 30, 0.9],
        ['#120828', 0, 1],
      ] as const) {
        for (const side of ['left', 'right'] as const) {
          g.fillStyle = shade;
          g.beginPath();
          const edge = side === 'left' ? 0 : W;
          g.moveTo(edge, -10);
          for (let sy = -10; sy <= VH + 10; sy += step) {
            const wy = camY * par + sy;
            const x = wallX(wy, side, L, par === 1) + (side === 'left' ? inset : -inset) * (par < 1 ? 1 : 0);
            g.lineTo(x, sy);
          }
          g.lineTo(edge, VH + 10);
          g.closePath();
          g.fill();
          if (par === 1) {
            // Rim light along the near face.
            g.strokeStyle = 'rgba(190, 160, 255, 0.22)';
            g.lineWidth = 1.5;
            g.beginPath();
            for (let sy = -10; sy <= VH + 10; sy += step) {
              const x = wallX(camY + sy, side, L);
              if (sy === -10) g.moveTo(x, sy);
              else g.lineTo(x, sy);
            }
            g.stroke();
          }
        }
      }

      // The graduation tunnel: a green-lit opening in the right wall.
      {
        const ty = L.tunnel.y - camY;
        if (ty > -S * 0.3 && ty < S * 1.3) {
          const gl = g.createRadialGradient(L.tunnel.x, ty, 4, L.tunnel.x, ty, S * 0.16);
          gl.addColorStop(0, 'rgba(20, 241, 149, 0.55)');
          gl.addColorStop(1, 'rgba(20, 241, 149, 0)');
          g.fillStyle = gl;
          g.fillRect(L.tunnel.x - S * 0.16, ty - S * 0.16, S * 0.32, S * 0.32);
          g.fillStyle = '#062a1e';
          g.beginPath();
          g.ellipse(L.tunnel.x + 6, ty, 22, S * 0.05, 0, 0, Math.PI * 2);
          g.fill();
        }
      }

      // The swarm and its dead.
      const swarmY = Math.min(mid, SURVIVOR_Y * S) - camY;
      const hatch = ease(clamp01(camY / (S * 0.75)));
      const heroes: Array<() => void> = [];
      for (const d of L.dots) {
        const bob = Math.sin(t * 1.2 + d.phase) * 2.2;
        const sx = W / 2 + d.ox + Math.cos(t * 0.5 + d.phase) * 2;
        const sy = swarmY + d.oy + bob;
        const nx = W / 2 + d.nx;
        const ny = NEST_Y * S - camY + d.ny;
        let x = nx + (sx - nx) * hatch;
        let y = ny + (sy - ny) * hatch;
        let color = PALETTE[d.color];
        let dead = false;
        let fade = 1;
        if (d.fate.kind === 'die') {
          const l = L.ledges[d.fate.ledge];
          const k = ease(clamp01((camY + S * 0.95 - l.y) / (S * 0.5)));
          if (k > 0) {
            const slot = l.slots[d.fate.slot];
            x += (slot.x - x) * k;
            y += (slot.y - camY - y) * k;
            dead = k > 0.55;
          }
        } else if (d.fate.kind === 'grad') {
          const k = ease(clamp01((camY + S * 0.95 - L.tunnel.y) / (S * 0.45)));
          if (k > 0) {
            x += (L.tunnel.x - x) * k;
            y += (L.tunnel.y - camY - y) * k;
            color = GRAD_COLOR;
            fade = 1 - clamp01((k - 0.8) / 0.2);
          }
        }
        if (y < -20 || y > VH + 20 || fade <= 0) continue;
        if (d.hero) {
          const look = Math.sin(t * 0.6 + d.phase);
          heroes.push(() => drawHero(g, x, y, W < 720 ? 9 : 13, color, !dead, look));
          continue;
        }
        if (dead) {
          g.fillStyle = DEAD;
          g.beginPath();
          g.arc(x, y, L.r * 0.95, 0, Math.PI * 2);
          g.fill();
        } else {
          g.globalAlpha = fade;
          g.drawImage(spr[color], x - sprS, y - sprS);
          g.globalAlpha = 1;
        }
      }
      heroes.forEach((h) => h());

      // A year of fees, falling like snow into a mound at the floor: grain i lands when the
      // scroll reaches i / N of the fee stretch, after a short fall from a random spot above.
      if (fees && L.mound.length) {
        const f = clamp01((mid - FEES_TOP * S) / (FEES_LEN * S));
        const N = L.mound.length;
        const win = 0.07;
        const until = Math.min(N, Math.ceil((f + win) * N));
        for (let i = 0; i < until; i++) {
          const m = L.mound[i];
          const k = clamp01((f - (i / N - win)) / win);
          if (k <= 0) continue;
          const landY = m.y - camY;
          const y = -12 + (landY + 12) * k * k;
          const x = m.sx + (m.x - m.sx) * k;
          if (y < -20 || y > VH + 20) continue;
          if (k < 1) g.drawImage(spr[GOLD], x - sprS, y - sprS);
          else {
            // Landed grains are solid, so the mound reads as grains, not a glow.
            g.fillStyle = (i * 7) % 5 === 0 ? '#ffe2a0' : GOLD;
            g.beginPath();
            g.arc(x, y, L.r * 0.95, 0, Math.PI * 2);
            g.fill();
          }
        }
      }

      // The floor of the shaft: a soft dune of sediment under the mound.
      {
        const fy = FLOOR_Y * S - camY;
        if (fy < VH + 40) {
          const dune = (x: number) => fy + 4 + Math.sin(x / 90) * 6 + Math.sin(x / 31) * 2;
          const fill = g.createLinearGradient(0, fy, 0, fy + S * 0.5);
          fill.addColorStop(0, '#1a0c38');
          fill.addColorStop(1, '#0c0519');
          g.fillStyle = fill;
          g.beginPath();
          g.moveTo(0, dune(0));
          for (let x = 20; x <= W; x += 20) g.lineTo(x, dune(x));
          g.lineTo(W, VH + 50);
          g.lineTo(0, VH + 50);
          g.closePath();
          g.fill();
          g.strokeStyle = 'rgba(190, 160, 255, 0.22)';
          g.lineWidth = 1.5;
          g.beginPath();
          g.moveTo(0, dune(0));
          for (let x = 20; x <= W; x += 20) g.lineTo(x, dune(x));
          g.stroke();
        }
      }

      // Depth meter.
      const day = dayAt(mid / S);
      if (meterDay.current) {
        meterDay.current.textContent =
          mid < ledgeDepth(0) * S - S * 0.4 ? 'Hatching' : mid > FEES_TOP * S ? 'The floor' : day >= 90 ? 'Day 90+' : `Day ${Math.floor(day)}`;
      }
      if (meterAlive.current) {
        const passed = L.ledges.filter((l) => mid >= l.y).length;
        const pct = 100 - (passed ? goneAfter[passed - 1] : 0);
        meterAlive.current.textContent =
          mid > FEES_TOP * S && fees
            ? `${fmtUsd(fees.cumulative[Math.min(fees.cumulative.length - 1, Math.floor(clamp01((mid - FEES_TOP * S) / (FEES_LEN * S)) * (fees.cumulative.length - 1)))])} in fees`
            : `${pct >= 10 ? Math.round(pct) : pct.toFixed(1)}% still trading`;
      }
      if (meterMark.current) meterMark.current.style.transform = `translateY(${clamp01(mid / (WORLD_H * S)) * 100}%)`;
    };

    const loop = () => {
      cancelAnimationFrame(raf);
      const tick = (now: number) => {
        frame(now);
        if (visible) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
    };
  }, [L, size.VH, fees, reducedMotion]);

  const S = size.S;
  const b = PUMP_LIFESPAN.buckets;
  const cum = (i: number) => (b.slice(0, i + 1).reduce((s, x) => s + x.tokens, 0) / PUMP_TOTAL) * 100;
  const pct = (n: number) => (n / PUMP_TOTAL) * 100;
  const perDay = PUMP_TOTAL / PUMP_STUDY_DAYS;
  const p30 = cp(pump, 'Day 30');
  const s30 = cp(swap, 'Day 30');
  const ledgeSide = (i: number) => (i % 2 === 0 ? 'left' : 'right');
  const Src = () => (
    <a className="pd-src" href={PUMP_LIFESPAN.url} target="_blank" rel="noreferrer">
      Data: {PUMP_LIFESPAN.source}
    </a>
  );

  const notes: Array<{ y: number; side: 'left' | 'right' | 'center'; body: ReactNode; id?: string }> = [
    {
      y: 0.16,
      side: 'center',
      body: (
        <>
          <p className="bs-kicker">A natural history of Pump.fun</p>
          <h1>Most of them die young.</h1>
          <p className="pd-lede">
            Between January 2024 and June 2026, <b>{(PUMP_TOTAL / 1e6).toFixed(2)} million</b> tokens hatched on Pump.fun, about {fmtInt(Math.round(perDay / 1000) * 1000)} a
            day. Here they all are: each dot is {fmtInt(L.perDot)} of them.
          </p>
          <p className="pd-cue">Scroll down. Every screen is more time since launch.</p>
        </>
      ),
    },
    {
      y: ledgeDepth(0) - 0.42,
      side: 'right',
      body: (
        <>
          <b className="pd-num">{fmtPct(pct(b[0].tokens))}</b>
          <p>never traded again after the day they were born: {(b[0].tokens / 1e6).toFixed(1)} million tokens.</p>
          <Src />
        </>
      ),
    },
    {
      y: ledgeDepth(0) + 0.12,
      side: 'right',
      body: (
        <>
          <p className="pd-tag" style={{ color: GRAD_COLOR }}>
            The way out
          </p>
          <p>
            About 1 in 100 fills its bonding curve and <b>graduates</b> to its own PumpSwap pool. The count above stops seeing a token when it graduates, so these sit among the
            first-day deaths.
          </p>
          {p30 && s30 && (
            <p className="pd-fine">
              Of the last month’s launches we followed, {s30.alivePools} of {s30.sampledPools} graduated pools were still trading at day 30, against {p30.alivePools} of{' '}
              {p30.sampledPools} that stayed on the curve.
            </p>
          )}
        </>
      ),
    },
    {
      y: ledgeDepth(1) - 0.35,
      side: 'left',
      body: (
        <>
          <b className="pd-num">{fmtPct(cum(1))}</b>
          <p>gone before their second day was over.</p>
        </>
      ),
    },
    {
      y: ledgeDepth(7) - 0.35,
      side: 'left',
      body: (
        <>
          <b className="pd-num">{fmtPct(cum(3))}</b>
          <p>gone within the first week.</p>
        </>
      ),
    },
    {
      y: ledgeDepth(30) - 0.4,
      side: 'right',
      body: (
        <>
          <b className="pd-num">{fmtPct(cum(5))}</b>
          <p>gone by day 30.</p>
          {p30 && (
            <div className="pd-check">
              <p className="pd-tag">Our own check, live</p>
              <SampleRow alive={p30.alivePools} n={p30.sampledPools} />
              <p className="pd-fine">
                We followed {p30.sampledPools} of last month’s launches with a stricter rule: $1,000 traded on a day around day 30. {p30.alivePools} passed (95% interval{' '}
                {fmtCi(p30.ciLowPct, p30.ciHighPct)}). The count above only needs one trade.
              </p>
            </div>
          )}
        </>
      ),
    },
    {
      y: ledgeDepth(90) - 0.4,
      side: 'right',
      body: (
        <>
          <b className="pd-num">{fmtPct(cum(7))}</b>
          <p>gone by day 90.</p>
        </>
      ),
    },
    {
      y: SURVIVOR_Y - 0.25,
      side: 'left',
      body: (
        <>
          <p className="pd-tag">Past day 90</p>
          <b className="pd-num">{fmtPct(pct(b[8].tokens))}</b>
          <p>
            still traded at least once after three months: {fmtInt(b[8].tokens)} tokens. Probably a few more, since graduates trading elsewhere are not counted.
          </p>
          <Src />
        </>
      ),
    },
    {
      y: FEES_TOP - 0.1,
      side: 'center',
      body: fees ? (
        <>
          <p className="pd-tag" style={{ color: GOLD }}>
            Meanwhile, at the bottom
          </p>
          <p>
            Every trade on the way down paid a fee. In the last year traders paid <b>{fmtUsd(fees.total)}</b> to Pump.fun and PumpSwap. Each gold grain is $1 million.
          </p>
          <span className="pd-src">Data: DeFiLlama</span>
        </>
      ) : (
        <p className="pd-fine">The year of fees did not load, so the floor stays empty.</p>
      ),
    },
  ];

  // Notes are pinned at world depths; where two would overlap (on a phone every note shares one
  // column), push the later one down just below the earlier one.
  useLayoutEffect(() => {
    const els = noteEls.current.slice(0, notes.length);
    const placed: Array<{ l: number; r: number; bottom: number }> = [];
    els.forEach((el, i) => {
      if (!el) return;
      let top = notes[i].y * S;
      el.style.top = `${top}px`;
      const box = el.getBoundingClientRect();
      for (const p of placed) if (box.left < p.r && box.right > p.l && top < p.bottom + 28) top = p.bottom + 28;
      el.style.top = `${top}px`;
      placed.push({ l: box.left, r: box.right, bottom: top + el.offsetHeight });
    });
  });

  return (
    <>
      <section ref={section} className="pd" style={{ height: WORLD_H * S }} aria-label="The Pump.fun descent: every token from launch to day 90 and beyond">
        {/* The gauge and the numbers button ride above the notes; the stage below holds the canvas. */}
        <div className="pd-hud" style={{ height: size.VH, marginBottom: -size.VH }}>
          <div className="pd-meter" aria-hidden>
            <div className="pd-meter-rail">
              <div ref={meterMark} className="pd-meter-mark" />
            </div>
            <div className="pd-meter-read">
              <span ref={meterDay}>Hatching</span>
              <span ref={meterAlive} />
            </div>
          </div>
          <button type="button" className="bs-numbers-btn pd-numbers" aria-haspopup="dialog" onClick={() => setOpen(true)}>
            See the numbers
          </button>
        </div>
        <div className="pd-stage" style={{ height: size.VH }}>
          <canvas ref={canvas} className="pd-canvas" style={{ width: size.W, height: size.VH }} aria-hidden />
        </div>
        {/* Chapter anchors for the top bar, spanning each stretch of the descent. */}
        {[
          ['hatch', 0, ledgeDepth(0)],
          ['week', ledgeDepth(0), ledgeDepth(7)],
          ['month', ledgeDepth(7), ledgeDepth(30)],
          ['deep', ledgeDepth(30), FEES_TOP - 0.3],
          ['fees', FEES_TOP - 0.3, WORLD_H],
        ].map(([id, a, z]) => (
          <div key={id as string} id={id as string} className="pd-anchor" style={{ top: (a as number) * S, height: ((z as number) - (a as number)) * S }} />
        ))}
        {notes.map((n, i) => (
          <div key={i} ref={(el) => void (noteEls.current[i] = el)} className={`pd-note pd-note--${n.side}`} style={{ top: n.y * S }}>
            {n.body}
          </div>
        ))}
        {/* Bucket labels on each ledge, opposite the pile's wall edge. */}
        {b.slice(0, -1).map((x, i) => (
          <div key={x.id} className={`pd-ledge-label pd-ledge-label--${ledgeSide(i)}`} style={{ top: ledgeDepth(x.lastDay ?? 90) * S + 10 }}>
            {x.label} · {fmtInt(x.tokens)}
          </div>
        ))}
      </section>
      <section id="you" className="pd-exit">
        <p className="bs-kicker">Your turn</p>
        <h2>How long did your tokens live?</h2>
        <p className="bs-lede">Paste any Solana address, read-only. Wallet Wrapped replays your last 12 months: what you traded, and what is still alive.</p>
        <button type="button" className="bs-cta" onClick={onWallet}>
          Open my Wallet Wrapped
        </button>
        <button type="button" className="bs-bridge-alt" onClick={onOtherStory}>
          Or read the story of tokens backed by real assets
        </button>
      </section>
      <NumbersDrawer open={open} onClose={() => setOpen(false)} title="The numbers · Pump.fun">
        <section>
          <h3>Every Pump.fun token, by how long it kept trading</h3>
          <p>
            {PUMP_LIFESPAN.source}: every token launched on Pump.fun from {PUMP_LIFESPAN.from} to {PUMP_LIFESPAN.to} that traded at least once ({fmtInt(PUMP_TOTAL)}), bucketed by
            the calendar days between its creation and its last bonding-curve trade. Trades after graduation are not seen, so graduates count as early deaths and the last bucket is
            likely understated. <a href={PUMP_LIFESPAN.url}>Read the study</a>.
          </p>
          <div className="bs-table-wrap">
            <table className="bs-table">
              <thead>
                <tr>
                  <th>Last trade</th>
                  <th>Tokens</th>
                  <th>Share</th>
                  <th>Gone by then</th>
                </tr>
              </thead>
              <tbody>
                {b.map((x, i) => (
                  <tr key={x.id}>
                    <td>{x.label}</td>
                    <td>{fmtInt(x.tokens)}</td>
                    <td>{fmtPct(pct(x.tokens))}</td>
                    <td>{i < b.length - 1 ? fmtPct(cum(i)) : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p>
            Drawn at {fmtInt(L.perDot)} tokens a dot. About 1% of launches graduate (the study’s estimate); they are drawn leaving through the side tunnel, taken from the first two
            buckets in proportion.
          </p>
        </section>
        {(p30 || s30) && (
          <section>
            <h3>Our live check (CoinGecko API)</h3>
            <p>
              Pools launched 31–45 days ago, sampled by creation time. Still trading at day 30 means $1,000+ traded on a day 28–32 and on 5+ days since launch. Brackets are 95%
              Wilson intervals.
            </p>
            <div className="bs-table-wrap">
              <table className="bs-table">
                <thead>
                  <tr>
                    <th>Sample</th>
                    <th>Day 1</th>
                    <th>Day 7</th>
                    <th>Day 30</th>
                  </tr>
                </thead>
                <tbody>
                  {[
                    ['On the bonding curve (Pump.fun)', pump],
                    ['Graduated (PumpSwap)', swap],
                  ].map(([label, d]) => (
                    <tr key={label as string}>
                      <td style={{ fontFamily: 'var(--bs-sans)' }}>{label as string}</td>
                      {['Day 1', 'Day 7', 'Day 30'].map((age) => {
                        const c = cp(d as DexSurvivalReport | undefined, age);
                        return (
                          <td key={age}>
                            {c ? `${c.alivePools}/${c.sampledPools} ` : '—'}
                            {c && <span className="bs-ci-cell">({fmtCi(c.ciLowPct, c.ciHighPct)})</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )}
        {fees && (
          <section>
            <h3>Fees (DeFiLlama)</h3>
            <p>
              Daily fees paid by traders on Pump.fun and PumpSwap, {fees.dates[0]} to {fees.dates[fees.dates.length - 1]}: {fmtUsd(fees.total)}. Drawn at $1 million a grain.
            </p>
          </section>
        )}
      </NumbersDrawer>
    </>
  );
}

/** A row of the live sample's pools: lit if still trading at day 30. */
function SampleRow({ alive, n }: { alive: number; n: number }) {
  return (
    <svg className="pd-sample" viewBox={`0 0 ${n * 9} 10`} role="img" aria-label={`${alive} of ${n} still trading`}>
      {Array.from({ length: n }, (_, i) => (
        <circle key={i} cx={i * 9 + 4.5} cy={5} r={3.2} fill={i < alive ? '#14f195' : 'rgba(150, 136, 196, 0.45)'} />
      ))}
    </svg>
  );
}
