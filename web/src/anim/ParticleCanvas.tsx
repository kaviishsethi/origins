// ParticleCanvas — the one ambient particle + film-grain layer, drawn on a single <canvas> overlay.
// Replaces per-particle SVG and the full-screen feTurbulence grain filter.
//
// The canvas fills its positioned parent and never takes pointer events. Props are read through a ref,
// so changing intensity or scroll velocity every frame never restarts the loop.

import { useEffect, useRef, type ReactElement } from 'react';

import { INK } from '../world/palettes.ts';

export type ParticleMode = 'stars' | 'bubbles' | 'embers' | 'snow' | 'storm' | 'lava' | 'none';

export interface ParticleCanvasProps {
  mode: ParticleMode;
  /** 0..1, e.g. normalised 30-day volatility or volume: density, drift and storm flashes. */
  intensity: number;
  /** World scroll speed in px/s (positive = travelling forward). Particles drift against it by depth. */
  scrollVelocity: number;
  /** Tint for bubbles, embers, lava and the storm flash; each mode has a default. */
  accentColor?: string;
  /** Render one still frame and stop. */
  reducedMotion?: boolean;
  /** Tiled, jittered film grain (one 180×180 tile, re-offset at ~10 fps). */
  showGrain?: boolean;
  className?: string;
}

interface P {
  x: number;
  y: number;
  z: number; // depth 0 (far) .. 1 (near)
  r: number;
  ph: number;
  sp: number;
  life: number;
  max: number;
  halo: boolean;
}

interface Streak {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

/** Particles per million CSS px² at intensity 0 and 1. */
const DENSITY: Record<Exclude<ParticleMode, 'none'>, [number, number]> = {
  stars: [140, 220],
  bubbles: [25, 70],
  snow: [60, 260],
  embers: [20, 80],
  lava: [40, 120],
  storm: [120, 420],
};
const MAX_PARTICLES = 700;
const DEFAULT_ACCENT: Record<ParticleMode, string> = {
  stars: '#ffffff',
  bubbles: '#d6f6ff',
  snow: '#f4f8ff',
  embers: '#ffc145',
  lava: '#ff8a3a',
  storm: '#8a6cff',
  none: '#ffffff',
};
const GRAIN_TILE = 180;
const GRAIN_FPS = 10;
const MAX_DPR = 2;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const rand = (a: number, b: number) => a + Math.random() * (b - a);

function makeGrainTile(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = GRAIN_TILE;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(GRAIN_TILE, GRAIN_TILE);
  const ink = [1, 3, 5].map((i) => parseInt(INK.slice(i, i + 2), 16));
  for (let i = 0; i < img.data.length; i += 4) {
    const n = Math.random() * 2 - 1;
    // Light specks are white, dark specks are ink (never pure black; docs/CHARACTER.md §3).
    const [r, g, b] = n > 0 ? [255, 255, 255] : ink;
    img.data[i] = r;
    img.data[i + 1] = g;
    img.data[i + 2] = b;
    img.data[i + 3] = Math.round(Math.abs(n) * (n > 0 ? 18 : 22));
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/** Soft round glow sprite, cached per colour. */
const glowCache = new Map<string, HTMLCanvasElement>();
function glowSprite(color: string): HTMLCanvasElement {
  let c = glowCache.get(color);
  if (c) return c;
  c = document.createElement('canvas');
  c.width = c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    // White alpha falloff, then tinted with source-in, so any CSS colour works and edges never darken.
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.35, 'rgba(255,255,255,0.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, 64, 64);
  }
  glowCache.set(color, c);
  return c;
}

function spawn(mode: ParticleMode, w: number, h: number, initial: boolean): P {
  const z = Math.random();
  const p: P = { x: rand(0, w), y: rand(0, h), z, r: 1, ph: rand(0, Math.PI * 2), sp: rand(0.6, 1.6), life: 0, max: 1, halo: false };
  switch (mode) {
    case 'stars':
      p.r = 0.4 + 1.4 * z * z;
      p.halo = Math.random() < 0.06;
      break;
    case 'bubbles':
      p.r = 1.5 + 4.5 * z;
      if (!initial) p.y = h + p.r + rand(0, 40);
      break;
    case 'snow':
      p.r = 0.8 + 2.6 * z;
      if (!initial) p.y = -p.r - rand(0, 40);
      break;
    case 'embers':
    case 'lava': {
      const lava = mode === 'lava';
      p.r = (lava ? 1.4 : 0.9) + (lava ? 2.4 : 1.6) * z;
      p.max = lava ? rand(1.6, 3.2) : rand(2.5, 5);
      p.life = initial ? rand(0, p.max) : 0;
      p.y = initial ? rand(lava ? h * 0.55 : h * 0.2, h) : h + rand(0, 20);
      break;
    }
    case 'storm':
      p.r = 0.8 + 0.9 * z;
      if (!initial) p.y = -rand(10, 80);
      break;
  }
  return p;
}

export function ParticleCanvas(props: ParticleCanvasProps): ReactElement {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;
  const redrawRef = useRef<() => void>(() => {});

  // Mount once: the loop, resize and visibility handling live for the component's lifetime.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    let w = 0;
    let h = 0;
    let dpr = 1;
    let parts: P[] = [];
    let streaks: Streak[] = [];
    let mode: ParticleMode = 'none';
    let modeAlpha = 1;
    let wind = 0; // smoothed scroll velocity
    let flash = 0;
    let nextFlash = rand(3, 8);
    let grainX = 0;
    let grainY = 0;
    let grainClock = 0;
    let t = 0;
    let raf = 0;
    let last = 0;
    let grain: CanvasPattern | null = null;
    const tile = makeGrainTile();

    const target = () => {
      const pr = propsRef.current;
      if (pr.mode === 'none') return 0;
      const [lo, hi] = DENSITY[pr.mode];
      return Math.min(MAX_PARTICLES, Math.round(((w * h) / 1e6) * (lo + (hi - lo) * clamp(pr.intensity))));
    };

    const reseed = () => {
      mode = propsRef.current.mode;
      const n = target();
      parts = Array.from({ length: n }, () => spawn(mode, w, h, true));
      streaks = [];
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nw = Math.max(1, Math.round(rect.width));
      const nh = Math.max(1, Math.round(rect.height));
      const ndpr = Math.min(MAX_DPR, window.devicePixelRatio || 1);
      if (nw === w && nh === h && ndpr === dpr) return;
      // Keep particles in place proportionally instead of re-rolling the sky on every resize.
      const kx = w ? nw / w : 1;
      const ky = h ? nh / h : 1;
      for (const p of parts) {
        p.x *= kx;
        p.y *= ky;
      }
      w = nw;
      h = nh;
      dpr = ndpr;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      grain = ctx.createPattern(tile, 'repeat');
    };

    const step = (dt: number) => {
      const pr = propsRef.current;
      const k = clamp(pr.intensity);
      wind += (pr.scrollVelocity - wind) * clamp(dt * 4);
      if (pr.mode !== mode) {
        reseed();
        modeAlpha = 0;
      }
      modeAlpha = Math.min(1, modeAlpha + dt / 0.6);

      // Ease the population toward the density the current intensity asks for.
      const n = target();
      if (parts.length < n) parts.push(spawn(mode, w, h, false));
      else if (parts.length > n) parts.pop();

      for (let i = 0; i < parts.length; i++) {
        const p = parts[i];
        let respawn = false;
        switch (mode) {
          case 'stars':
            p.x -= wind * 0.02 * (0.4 + p.z) * dt;
            if (p.x < -4) p.x += w + 8;
            else if (p.x > w + 4) p.x -= w + 8;
            break;
          case 'bubbles':
            p.y -= (18 + 42 * p.z) * dt;
            p.x -= wind * (0.1 + 0.25 * p.z) * dt;
            respawn = p.y < -p.r * 2;
            break;
          case 'snow': {
            const vy = 20 + 70 * p.z + 30 * k;
            p.y += vy * dt;
            p.x += (Math.sin(t * 0.3 * p.sp + p.ph) * 10 + Math.tan((k * 35 * Math.PI) / 180) * vy) * dt;
            p.x -= wind * (0.05 + 0.35 * p.z) * dt;
            respawn = p.y > h + p.r * 2;
            break;
          }
          case 'embers':
          case 'lava':
            p.life += dt;
            p.y -= (mode === 'lava' ? 20 + 40 * p.z : 30 + 60 * p.z) * dt;
            p.x += Math.sin(t * p.sp * 1.5 + p.ph) * 14 * dt - wind * (0.1 + 0.3 * p.z) * dt;
            respawn = p.life > p.max || p.y < -10;
            break;
          case 'storm': {
            const speed = 600 + 600 * p.z;
            const ang = ((15 + 15 * k) * Math.PI) / 180;
            p.y += Math.cos(ang) * speed * dt;
            p.x -= (Math.sin(ang) * speed + wind * (0.1 + 0.4 * p.z)) * dt;
            respawn = p.y > h + 30;
            break;
          }
        }
        if (mode !== 'stars') {
          if (p.x < -40) p.x += w + 80;
          else if (p.x > w + 40) p.x -= w + 80;
        }
        if (respawn) parts[i] = spawn(mode, w, h, false);
      }

      if (mode === 'stars' && Math.random() < (0.06 + 0.12 * k) * dt) {
        const dir = Math.random() < 0.5 ? -1 : 1;
        streaks.push({ x: rand(w * 0.1, w * 0.9), y: rand(0, h * 0.4), vx: dir * 700, vy: 300, life: 0 });
      }
      streaks = streaks.filter((s) => {
        s.life += dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        return s.life < 0.9;
      });

      if (mode === 'storm' && k > 0.7) {
        nextFlash -= dt;
        if (nextFlash <= 0) {
          flash = 1;
          nextFlash = rand(4, 9) / (0.5 + k);
        }
      }
      flash = Math.max(0, flash - dt / 0.45);

      grainClock += dt;
      if (grainClock >= 1 / GRAIN_FPS) {
        grainClock = 0;
        grainX = Math.random() * GRAIN_TILE;
        grainY = Math.random() * GRAIN_TILE;
      }
    };

    const draw = () => {
      const pr = propsRef.current;
      const still = pr.reducedMotion === true;
      const accent = pr.accentColor ?? DEFAULT_ACCENT[mode];
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      ctx.globalCompositeOperation = 'source-over';

      switch (mode) {
        case 'stars': {
          ctx.fillStyle = '#ffffff';
          for (const p of parts) {
            const tw = still ? 0.8 : 0.55 + 0.45 * Math.sin(t * p.sp * 1.7 + p.ph);
            ctx.globalAlpha = modeAlpha * (0.35 + 0.6 * p.z) * tw;
            if (p.r < 0.9) ctx.fillRect(p.x, p.y, p.r * 1.6, p.r * 1.6);
            else {
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
              ctx.fill();
            }
            if (p.halo) {
              const s = p.r * 12;
              ctx.globalAlpha *= 0.4;
              ctx.drawImage(glowSprite('#ffffff'), p.x - s / 2, p.y - s / 2, s, s);
            }
          }
          ctx.lineCap = 'round';
          for (const s of streaks) {
            const a = Math.sin((Math.PI * s.life) / 0.9);
            const len = 0.16;
            const g = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * len, s.y - s.vy * len);
            g.addColorStop(0, 'rgba(255,255,255,0.9)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            ctx.globalAlpha = modeAlpha * a;
            ctx.strokeStyle = g;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x - s.vx * len, s.y - s.vy * len);
            ctx.stroke();
          }
          break;
        }
        case 'bubbles':
          for (const p of parts) {
            const x = p.x + Math.sin(t * p.sp * 1.4 + p.ph) * (2 + 3 * p.z);
            ctx.globalAlpha = modeAlpha * (0.16 + 0.2 * p.z);
            ctx.fillStyle = accent;
            ctx.beginPath();
            ctx.arc(x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
            ctx.globalAlpha = modeAlpha * (0.3 + 0.3 * p.z);
            ctx.strokeStyle = accent;
            ctx.lineWidth = 1;
            ctx.stroke();
            ctx.globalAlpha = modeAlpha * 0.85;
            ctx.fillStyle = '#ffffff';
            ctx.beginPath();
            ctx.arc(x - p.r * 0.35, p.y - p.r * 0.35, Math.max(0.6, p.r * 0.28), 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        case 'snow':
          ctx.fillStyle = accent;
          for (const p of parts) {
            ctx.globalAlpha = modeAlpha * (0.45 + 0.45 * p.z);
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        case 'embers':
        case 'lava': {
          const sprite = glowSprite(accent);
          const core = mode === 'lava' ? '#ffc145' : '#ffe6a0';
          ctx.globalCompositeOperation = 'lighter';
          for (const p of parts) {
            const fade = Math.sin(Math.PI * clamp(p.life / p.max));
            const flicker = still ? 0.85 : 0.6 + 0.4 * Math.sin(t * p.sp * 9 + p.ph);
            const a = modeAlpha * fade * flicker;
            const s = p.r * 7;
            ctx.globalAlpha = a * 0.55;
            ctx.drawImage(sprite, p.x - s / 2, p.y - s / 2, s, s);
            ctx.globalAlpha = a;
            ctx.fillStyle = core;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.r * 0.6, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.globalCompositeOperation = 'source-over';
          break;
        }
        case 'storm': {
          const k = clamp(pr.intensity);
          const ang = ((15 + 15 * k) * Math.PI) / 180;
          const dx = Math.sin(ang);
          const dy = Math.cos(ang);
          ctx.strokeStyle = '#d2dcff';
          ctx.lineCap = 'round';
          // Three depth buckets → three stroke calls for the whole sheet of rain.
          for (let b = 0; b < 3; b++) {
            ctx.globalAlpha = modeAlpha * (0.18 + 0.12 * b);
            ctx.lineWidth = 0.8 + 0.5 * b;
            ctx.beginPath();
            for (const p of parts) {
              if (Math.min(2, Math.floor(p.z * 3)) !== b) continue;
              const len = 14 + 22 * p.z;
              ctx.moveTo(p.x, p.y);
              ctx.lineTo(p.x + dx * len, p.y - dy * len);
            }
            ctx.stroke();
          }
          if (flash > 0 && !still) {
            // Double flicker, subtle (≤ 0.16 alpha) and never under reduced motion.
            const f = flash > 0.7 ? 1 : flash > 0.55 ? 0.3 : flash;
            ctx.globalAlpha = 0.16 * f;
            ctx.fillStyle = accent;
            ctx.fillRect(0, 0, w, h);
          }
          break;
        }
        case 'none':
          break;
      }

      if (pr.showGrain && grain) {
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = 'source-over';
        ctx.translate(-grainX, -grainY);
        ctx.fillStyle = grain;
        ctx.fillRect(grainX, grainY, w, h);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      ctx.globalAlpha = 1;
    };

    const loop = (now: number) => {
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      t += dt;
      step(dt);
      draw();
      raf = requestAnimationFrame(loop);
    };

    const start = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      const pr = propsRef.current;
      if (pr.mode !== mode || parts.length === 0 || (pr.reducedMotion && parts.length !== target())) {
        reseed();
        modeAlpha = pr.reducedMotion ? 1 : 0;
      }
      const idle = pr.mode === 'none' && !pr.showGrain;
      if (pr.reducedMotion || idle || document.hidden) {
        modeAlpha = 1;
        draw(); // one clean still frame
        return;
      }
      last = 0;
      raf = requestAnimationFrame(loop);
    };
    redrawRef.current = start;

    const ro = new ResizeObserver(() => {
      resize();
      if (!raf) start();
    });
    ro.observe(canvas);
    const onVis = () => start();
    document.addEventListener('visibilitychange', onVis);
    resize();
    start();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      redrawRef.current = () => {};
    };
  }, []);

  // Restart / redraw when a prop changes what the loop should be doing.
  // Under reduced motion the still frame also follows intensity; in motion the loop already reads it live.
  const { mode, reducedMotion, showGrain, accentColor } = props;
  const stillIntensity = reducedMotion ? props.intensity : 0;
  useEffect(() => {
    redrawRef.current();
  }, [mode, reducedMotion, showGrain, accentColor, stillIntensity]);

  return (
    <canvas
      ref={canvasRef}
      className={props.className}
      aria-hidden="true"
      style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }}
    />
  );
}
