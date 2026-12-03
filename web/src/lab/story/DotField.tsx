// A canvas field of real sampled pools, one dot each. Living dots glow in their venue's colour;
// a pool that stopped trading fades to a faint ring but stays in place, so the field stays countable.
// Layouts: 'cloud' (every pool mixed in one sunflower) or 'split' (one cluster per venue).
// Motion is transform-free canvas drawing, paused off-screen; reduced motion jumps straight to the end.

import { useEffect, useRef, useState } from 'react';
import { MOTION, useStoryTheme } from './biomeTheme.ts';
import { useOnScreen } from './useScrolly.ts';

export interface DotGroup {
  id: string;
  label: string;
  color: string;
  /** Pools sampled in this group. */
  n: number;
  /** Pools still alive at the step shown. */
  alive: number;
}

interface Dot {
  group: number;
  /** Rank inside its group: the lowest ranks are the last to fade. */
  rank: number;
  phase: number;
  x: number;
  y: number;
  a: number;
  fx: number;
  fy: number;
  fa: number;
  tx: number;
  ty: number;
  ta: number;
}

const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** n points of a sunflower spiral, radius 1. */
function sunflower(n: number): Array<[number, number]> {
  return Array.from({ length: n }, (_, i) => {
    const r = Math.sqrt((i + 0.5) / n);
    const t = i * GOLDEN;
    return [r * Math.cos(t), r * Math.sin(t)];
  });
}

/** A fixed pseudo-random order (mulberry32), so the same pools always sit in the same places. */
function shuffled(n: number, seed: number): number[] {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

function glowSprite(color: string, r: number, dpr: number): HTMLCanvasElement {
  const size = Math.ceil(r * 8 * dpr);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  const m = size / 2;
  const halo = g.createRadialGradient(m, m, 0, m, m, m);
  halo.addColorStop(0, color + '66');
  halo.addColorStop(0.35, color + '22');
  halo.addColorStop(1, color + '00');
  g.fillStyle = halo;
  g.fillRect(0, 0, size, size);
  const core = g.createRadialGradient(m - r * 0.35 * dpr, m - r * 0.35 * dpr, 0, m, m, r * dpr);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.45, color);
  core.addColorStop(1, color);
  g.fillStyle = core;
  g.beginPath();
  g.arc(m, m, r * dpr, 0, Math.PI * 2);
  g.fill();
  return c;
}

export function DotField({
  groups,
  layout,
  reducedMotion,
  label,
}: {
  groups: DotGroup[];
  layout: 'cloud' | 'split';
  reducedMotion: boolean;
  /** Accessible summary of what the field shows right now. */
  label: string;
}) {
  const [wrapRef, onScreen] = useOnScreen<HTMLDivElement>();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const dots = useRef<Dot[]>([]);
  const size = useRef({ w: 0, h: 0, dpr: 1 });
  const morphStart = useRef(-1);
  const sprites = useRef(new Map<string, HTMLCanvasElement>());
  const [sized, setSized] = useState(0);
  // The draw loop reads the latest props from here, so it never needs restarting.
  const theme = useStoryTheme();
  const cfg = useRef({ groups, layout, reducedMotion, theme });
  cfg.current = { groups, layout, reducedMotion, theme };
  const shape = groups.map((g) => g.n).join(',');
  const alive = groups.map((g) => g.alive).join(',');

  // Build the dots once per sample shape.
  useEffect(() => {
    const list: Dot[] = [];
    groups.forEach((g, gi) => {
      const order = shuffled(g.n, 17 + gi * 31);
      for (let k = 0; k < g.n; k++) {
        list.push({ group: gi, rank: order[k], phase: ((gi * 61 + k * 37) % 100) / 15.9, x: 0, y: 0, a: 1, fx: 0, fy: 0, fa: 1, tx: 0, ty: 0, ta: 1 });
      }
    });
    dots.current = list;
    morphStart.current = -1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shape]);

  // Size the canvas to its box.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ro = new ResizeObserver(() => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
      size.current = { w: rect.width, h: rect.height, dpr };
      sprites.current.clear();
      morphStart.current = -1; // a resize re-lays the field without travel
      setSized((n) => n + 1);
    });
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  // Retarget on every step.
  useEffect(() => {
    const { w, h } = size.current;
    if (!w || !h) return;
    const list = dots.current;
    targets(list, groups, layout, w, h);
    const jump = morphStart.current < 0 || reducedMotion;
    for (const d of list) {
      d.ta = d.rank < groups[d.group].alive ? 1 : 0;
      if (jump) {
        d.x = d.tx;
        d.y = d.ty;
        d.a = d.ta;
      }
      d.fx = d.x;
      d.fy = d.y;
      d.fa = d.a;
    }
    morphStart.current = performance.now();
    draw(performance.now());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alive, layout, shape, reducedMotion, sized]);

  function draw(now: number) {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const { groups: gs, layout: lay, reducedMotion: still, theme: th } = cfg.current;
    const { w, h, dpr } = size.current;
    const total = gs.reduce((s, g) => s + g.n, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const r = dotRadius(w, h, total, lay, gs.length);
    const t = still ? 1 : Math.min(1, (now - morphStart.current) / MOTION.morphMs);
    for (const d of dots.current) {
      // Fading pools leave a little after the travel, staggered by rank, so death reads as a ripple.
      const delay = still ? 0 : (d.rank / 60) * 0.35;
      const k = ease(Math.min(1, Math.max(0, t * 1.35 - delay)));
      d.x = d.fx + (d.tx - d.fx) * ease(t);
      d.y = d.fy + (d.ty - d.fy) * ease(t);
      d.a = d.fa + (d.ta - d.fa) * k;
      const y = d.y + (still ? 0 : Math.sin(now / 1400 + d.phase) * 1.1 * d.a);
      if (d.a < 1) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = th.dead;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(d.x, y, r * 0.72, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (d.a > 0.01) {
        const color = gs[d.group].color;
        const key = `${color}:${r.toFixed(2)}`;
        let sprite = sprites.current.get(key);
        if (!sprite) {
          sprite = glowSprite(color, r, dpr);
          sprites.current.set(key, sprite);
        }
        const sz = sprite.width / dpr;
        ctx.globalAlpha = d.a;
        ctx.drawImage(sprite, d.x - sz / 2, y - sz / 2, sz, sz);
      }
    }
    ctx.globalAlpha = 1;
    if (lay === 'split') {
      const { colW, R, cy } = splitGeometry(w, h, gs.length);
      const small = w < 520;
      ctx.textAlign = 'center';
      gs.forEach((g, gi) => {
        const cx = colW * (gi + 0.5);
        const y = cy + R + 30;
        ctx.fillStyle = th.paper;
        ctx.font = `500 ${small ? 12 : 15}px Outfit, system-ui, sans-serif`;
        ctx.fillText(g.label, cx, y);
        ctx.fillStyle = th.mute;
        ctx.font = `${small ? 11 : 13}px ui-monospace, Menlo, monospace`;
        ctx.fillText(`${g.alive} / ${g.n}`, cx, y + 20);
      });
    }
  }

  // Animate while on screen; with reduced motion every step is drawn once and nothing moves.
  useEffect(() => {
    if (!onScreen || reducedMotion) return;
    let raf = 0;
    const loop = (now: number) => {
      draw(now);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [onScreen, reducedMotion]);

  return (
    <div ref={wrapRef} style={{ position: 'absolute', inset: 0 }}>
      <canvas ref={canvasRef} role="img" aria-label={label} />
    </div>
  );
}

function splitGeometry(w: number, h: number, cols: number) {
  const colW = w / cols;
  return { colW, R: Math.min(colW * 0.4, h * 0.28), cy: h * 0.44 };
}

function targets(list: Dot[], groups: DotGroup[], layout: 'cloud' | 'split', w: number, h: number): void {
  if (layout === 'cloud') {
    const pts = sunflower(list.length);
    const order = shuffled(list.length, 7);
    const R = Math.min(w, h) * 0.4;
    list.forEach((d, i) => {
      const [px, py] = pts[order[i]];
      d.tx = w / 2 + px * R;
      d.ty = h * 0.5 + py * R;
    });
    return;
  }
  const { colW, R, cy } = splitGeometry(w, h, groups.length);
  groups.forEach((g, gi) => {
    const pts = sunflower(g.n);
    const cx = colW * (gi + 0.5);
    // Survivors (lowest ranks) gather at the centre of their cluster.
    for (const d of list) {
      if (d.group !== gi) continue;
      const [px, py] = pts[d.rank];
      d.tx = cx + px * R;
      d.ty = cy + py * R;
    }
  });
}

function dotRadius(w: number, h: number, n: number, layout: 'cloud' | 'split', cols: number): number {
  if (layout === 'cloud') {
    const R = Math.min(w, h) * 0.4;
    return Math.max(2.5, Math.min(9, R * Math.sqrt(Math.PI / Math.max(1, n)) * 0.42));
  }
  const { R } = splitGeometry(w, h, cols);
  return Math.max(2, Math.min(8, R * Math.sqrt(Math.PI / Math.max(1, n / cols)) * 0.42));
}
