// The walkable-world kit shared by the Hatchery and First Cities: stage sizing (1 SVG unit = 1 CSS px,
// so every label's font-size is its real size), a terrain of plateaus joined by valleys, the rigged
// gecko walking that terrain by arc length, world keys, and the slide-over drawer.

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react';
import { RiggedGecko, sound, type GeckoPose } from '../anim/index.ts';
import { delay, type Tower } from './BiomeBackdrop.tsx';

const f1 = (n: number) => n.toFixed(1);

// --- Stage size -------------------------------------------------------------------------------

/**
 * The element's layout size in CSS px, kept current with a ResizeObserver. clientWidth/Height ignore
 * transforms, so a layer measured mid camera-dive (scaled) still lays out at its true size.
 */
export function useElementSize<T extends HTMLElement>(): [RefObject<T | null>, { w: number; h: number }] {
  const ref = useRef<T | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const read = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      setSize((s) => (s.w === w && s.h === h ? s : { w, h }));
    };
    read();
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

// --- Terrain ----------------------------------------------------------------------------------

export interface Terrain {
  /** Ground height at any x. */
  profile: (x: number) => number;
  /** The walkable line, sampled every few px, with cumulative arc length. */
  pts: Array<[number, number]>;
  cum: number[];
  /** Arc length of each stop. */
  stopS: number[];
  /** Valley bottoms between stops (lava veins, fountains). */
  valleys: Array<[number, number]>;
}

const cosEase = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

/**
 * Flat plateaus (±`flat` around each stop, one width for all or one per stop) joined by smooth valleys
 * `drop` px below the lower neighbour, so heights read as terraces and the gecko walks between them.
 */
export function buildTerrain(stops: Array<[number, number]>, flatIn: number | number[], drop: number, standX?: number[]): Terrain {
  const flatAt = (i: number) => (Array.isArray(flatIn) ? (flatIn[i] ?? 0) : flatIn);
  const valleys: Array<[number, number]> = [];
  for (let i = 0; i < stops.length - 1; i++) {
    valleys.push([(stops[i][0] + stops[i + 1][0]) / 2, Math.max(stops[i][1], stops[i + 1][1]) + drop]);
  }
  const profile = (x: number): number => {
    if (stops.length === 0) return 0;
    if (x <= stops[0][0] + flatAt(0)) return stops[0][1];
    for (let i = 0; i < stops.length - 1; i++) {
      const [ax, ay] = stops[i];
      const [bx, by] = stops[i + 1];
      const [vx, vy] = valleys[i];
      const fa = flatAt(i);
      const fb = flatAt(i + 1);
      if (x <= ax + fa) return ay;
      if (x < vx) return ay + (vy - ay) * cosEase((x - ax - fa) / Math.max(1, vx - ax - fa));
      if (x < bx - fb) return vy + (by - vy) * cosEase((x - vx) / Math.max(1, bx - fb - vx));
      if (x <= bx + fb) return by;
    }
    return stops[stops.length - 1][1];
  };
  const pts: Array<[number, number]> = [];
  const cum: number[] = [];
  // Where the gecko stands at each stop (beside its landmark, not on it); defaults to the stop itself.
  const stand = stops.map(([sx], i) => standX?.[i] ?? sx);
  const x0 = Math.min(stops[0]?.[0] ?? 0, ...stand);
  const x1 = Math.max(stops[stops.length - 1]?.[0] ?? 0, ...stand);
  let s = 0;
  for (let x = x0; x <= x1 + 0.01; x += 3) {
    const y = profile(x);
    if (pts.length) {
      const [px, py] = pts[pts.length - 1];
      s += Math.hypot(x - px, y - py);
    }
    pts.push([x, y]);
    cum.push(s);
  }
  const stopS = stand.map((sx) => cum[Math.min(cum.length - 1, Math.max(0, Math.round((sx - x0) / 3)))] ?? 0);
  return { profile, pts, cum, stopS, valleys };
}

/** Point and slope (degrees) at arc length `s`. */
export function terrainAt(t: Terrain, s: number): { x: number; y: number; slope: number } {
  const { pts, cum } = t;
  if (pts.length < 2) return { x: pts[0]?.[0] ?? 0, y: pts[0]?.[1] ?? 0, slope: 0 };
  let lo = 0;
  let hi = cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cum[mid] < s) lo = mid;
    else hi = mid;
  }
  const seg = Math.max(1e-6, cum[hi] - cum[lo]);
  const u = Math.max(0, Math.min(1, (s - cum[lo]) / seg));
  const [ax, ay] = pts[lo];
  const [bx, by] = pts[hi];
  return { x: ax + (bx - ax) * u, y: ay + (by - ay) * u, slope: (Math.atan2(by - ay, bx - ax) * 180) / Math.PI };
}

/** Filled band under the profile from x0 to x1, `dy` below the surface. */
export function groundBand(profile: (x: number) => number, x0: number, x1: number, bottom: number, dy: number): string {
  let d = `M${f1(x0)},${f1(profile(x0) + dy)}`;
  for (let x = x0 + 12; x < x1; x += 12) d += ` L${f1(x)},${f1(profile(x) + dy)}`;
  return `${d} L${f1(x1)},${f1(profile(x1) + dy)} L${f1(x1)},${f1(bottom)} L${f1(x0)},${f1(bottom)}Z`;
}

/** A thick cap following the surface over [x0, x1] (a plateau's moss, lagoon rim or ember crust). */
export function surfaceCap(profile: (x: number) => number, x0: number, x1: number, thick: number): string {
  const top: string[] = [];
  const bot: string[] = [];
  for (let x = x0; x <= x1 + 0.01; x += 6) {
    top.push(`${f1(x)},${f1(profile(x) - 1)}`);
    bot.unshift(`${f1(x)},${f1(profile(x) + thick)}`);
  }
  return `M${top.join(' L')} L${bot.join(' L')}Z`;
}

/** The camera: pan by (tx, ty) and zoom about (hx, hy). Written as a CSS transform so it eases. */
export function cameraTransform(tx: number, ty: number, hx: number, hy: number, zoom: number): string {
  return `translate(${f1(tx)}px, ${f1(ty)}px) translate(${f1(hx)}px, ${f1(hy)}px) scale(${zoom}) translate(${f1(-hx)}px, ${f1(-hy)}px)`;
}

// --- The walking gecko ------------------------------------------------------------------------

interface Puff {
  id: number;
  x: number;
  y: number;
}

/**
 * The rigged gecko on the terrain. Changing `index` walks it (rAF, eased, gait locked to distance) to
 * that stop; on arrival it takes `arrivePose(index)`. Reduced motion snaps it there. `onStep` hears the
 * feet's world position before every paint, so a camera can follow the gecko frame for frame.
 */
export function WalkingGecko({
  terrain,
  index,
  arrivePose,
  scale,
  reducedMotion,
  onStep,
}: {
  terrain: Terrain;
  index: number;
  arrivePose: (index: number) => GeckoPose;
  scale: number;
  reducedMotion: boolean;
  onStep?: (x: number, y: number) => void;
}) {
  const target = terrain.stopS[index] ?? 0;
  const sRef = useRef(target);
  const distRef = useRef(0);
  const terrainRef = useRef(terrain);
  const [frame, setFrame] = useState({ s: target, dist: 0, facing: 1 as 1 | -1, walking: false });
  const [cheer, setCheer] = useState(0);
  const [puffs, setPuffs] = useState<Puff[]>([]);
  const poseRef = useRef(arrivePose);
  poseRef.current = arrivePose;

  useEffect(() => {
    // A resized stage is a new terrain: arc lengths changed, so stand on the stop instead of walking.
    if (terrainRef.current !== terrain || reducedMotion) {
      terrainRef.current = terrain;
      sRef.current = target;
      setFrame((f) => ({ ...f, s: target, walking: false }));
      return;
    }
    const from = sRef.current;
    const dS = target - from;
    if (Math.abs(dS) < 1) return;
    const dur = Math.max(480, Math.min(1900, (Math.abs(dS) / 430) * 1000));
    const facing: 1 | -1 = dS > 0 ? 1 : -1;
    sound.playTap();
    let raf = 0;
    let lastPuff = distRef.current;
    let puffId = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2;
      const s = from + dS * e;
      distRef.current += Math.abs(s - sRef.current);
      sRef.current = s;
      if (distRef.current - lastPuff > 54) {
        lastPuff = distRef.current;
        const at = terrainAt(terrain, s);
        const id = ++puffId + now;
        setPuffs((ps) => [...ps.slice(-5), { id, x: at.x - facing * 30 * scale, y: at.y }]);
      }
      setFrame({ s, dist: distRef.current, facing, walking: p < 1 });
      if (p < 1) raf = requestAnimationFrame(tick);
      else {
        const pose = poseRef.current(index);
        if (pose === 'cheer') sound.playSummit();
        setCheer((c) => c + 1);
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, terrain, reducedMotion, index, scale]);

  // Puffs fade out on their own (CSS); drop them from the DOM once they have.
  useEffect(() => {
    if (!puffs.length) return;
    const t = window.setTimeout(() => setPuffs((ps) => ps.slice(1)), 700);
    return () => window.clearTimeout(t);
  }, [puffs]);

  const at = terrainAt(terrain, frame.s);
  const stepRef = useRef(onStep);
  stepRef.current = onStep;
  useLayoutEffect(() => {
    stepRef.current?.(at.x, at.y);
  }, [at.x, at.y]);
  const pose: GeckoPose = frame.walking ? 'walk' : arrivePose(index);
  return (
    <g className="lab-walker" aria-hidden>
      {puffs.map((p) => (
        <circle key={p.id} className="lab-dust" cx={f1(p.x)} cy={f1(p.y - 4)} r={f1(9 * scale)} />
      ))}
      <ellipse className="lab-walker-shadow" cx={f1(at.x - frame.facing * 8 * scale)} cy={f1(at.y + 3 * scale)} rx={f1(62 * scale)} ry={f1(7 * scale)} />
      <RiggedGecko
        x={at.x}
        y={at.y}
        scale={scale}
        slopeDeg={frame.walking ? at.slope : 0}
        facing={frame.facing}
        distanceWalked={frame.dist}
        pose={pose}
        cheerTrigger={cheer}
        startledTrigger={cheer}
        reducedMotion={reducedMotion}
      />
    </g>
  );
}

// --- Keys -------------------------------------------------------------------------------------

function typing(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
}

/** ←/→, A/D and 1…n move between stops; Escape leaves. Off while a drawer owns the keyboard. */
export function useWorldKeys(enabled: boolean, count: number, index: number, go: (i: number) => void, onEscape: () => void) {
  const state = useRef({ index, go, onEscape, count });
  state.current = { index, go, onEscape, count };
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
      const s = state.current;
      const k = e.key.toLowerCase();
      if (k === 'arrowleft' || k === 'a') s.go(Math.max(0, s.index - 1));
      else if (k === 'arrowright' || k === 'd') s.go(Math.min(s.count - 1, s.index + 1));
      else if (/^[1-9]$/.test(k) && Number(k) <= s.count) s.go(Number(k) - 1);
      else if (k === 'escape') s.onEscape();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enabled]);
}

/** Enter/Space on an SVG landmark acts like a click. */
export function activateOnKey(fn: () => void) {
  return (e: ReactKeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      fn();
    }
  };
}

// --- Drawer -----------------------------------------------------------------------------------

/** A slide-over panel on the right (a bottom sheet on phones). Escape closes it and returns focus. */
export function LabDrawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      close.current();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      prev?.focus?.({ preventScroll: true });
    };
  }, []);
  return (
    <div className="lab-drawer-wrap">
      <button type="button" className="lab-drawer-scrim" aria-label={`Close ${title}`} tabIndex={-1} onClick={onClose} />
      <div ref={ref} className="lab-drawer" role="dialog" aria-label={title} tabIndex={-1}>
        <div className="lab-drawer-head">
          <p className="lab-kicker">{title}</p>
          <button type="button" className="origins-icon-btn" onClick={onClose} aria-label={`Close ${title}`}>
            <svg viewBox="0 0 14 14" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
              <path d="M3.5 3.5l7 7M10.5 3.5l-7 7" />
            </svg>
          </button>
        </div>
        <div className="lab-drawer-body">{children}</div>
      </div>
    </div>
  );
}

// --- City towers with grouped window flicker ---------------------------------------------------

/** How many shared twinkle phases the lit windows are bucketed into (one animated layer each). */
const FLICKER_LAYERS = 5;

/**
 * BiomeBackdrop's First Cities tower row, drawn so the twinkle costs FLICKER_LAYERS animated elements
 * instead of one per window: every tower body first, then the steady windows, then the twinkling ones
 * bucketed by phase into layers that each animate opacity once. A window a later (nearer) tower would
 * cover is dropped, so pulling windows above the bodies never shows one through a neighbour.
 * Windows sit in one `.lab-fc-windows` group, so the day sky dims them all with a single opacity.
 */
export const GroupedTowerRow = memo(function GroupedTowerRow({ towers, baseY, sc, fill = '#2a3a9a', cap = '#3a4cb4' }: { towers: Tower[]; baseY: number; sc: number; fill?: string; cap?: string }) {
  const ww = 5 * sc;
  const wh = 8 * sc;
  // The occlusion pass is O(windows × towers); memo (and the component memo) keep it off re-renders.
  const { steady, layers } = useMemo(() => {
    const steady: Array<{ x: number; y: number }> = [];
    const layers: Array<Array<{ x: number; y: number }>> = Array.from({ length: FLICKER_LAYERS }, () => []);
    towers.forEach((t, i) => {
      for (const w of t.windows) {
        const hidden = towers.slice(i + 1).some((o) => w.x + ww > o.x && w.x < o.x + o.w && w.y + wh > baseY - o.h);
        if (hidden) continue;
        if (w.phase === null) steady.push(w);
        else layers[Math.min(FLICKER_LAYERS - 1, Math.floor((w.phase / 9) * FLICKER_LAYERS))].push(w);
      }
    });
    return { steady, layers };
  }, [towers, baseY, ww, wh]);
  const win = (w: { x: number; y: number }, j: number) => <rect key={j} className="lab-fc-window" x={f1(w.x)} y={f1(w.y)} width={ww} height={wh} rx={1.5 * sc} fill="#ffd98a" />;
  return (
    <g>
      {towers.map((t, i) => {
        const top = baseY - t.h;
        return (
          <g key={i}>
            {t.cap === 'spire' && <path d={`M${f1(t.x + t.w / 2 - 3 * sc)},${f1(top)} L${f1(t.x + t.w / 2)},${f1(top - 46 * sc)} L${f1(t.x + t.w / 2 + 3 * sc)},${f1(top)}Z`} fill={cap} />}
            {t.cap === 'dome' && <circle cx={t.x + t.w / 2} cy={top} r={t.w * 0.42} fill={cap} />}
            <rect x={t.x} y={top} width={t.w} height={t.h + 400 * sc} rx={7 * sc} fill={fill} />
            <rect x={t.x} y={top} width={t.w * 0.28} height={t.h + 400 * sc} rx={7 * sc} fill="#fff" opacity=".06" />
          </g>
        );
      })}
      <g className="lab-fc-windows">
        {steady.map(win)}
        {layers.map((ws, l) =>
          ws.length ? (
            <g key={l} className="lab-bd-window" style={delay((l + 0.5) * (9 / FLICKER_LAYERS))}>
              {ws.map(win)}
            </g>
          ) : null,
        )}
      </g>
    </g>
  );
});
