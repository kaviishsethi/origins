// The walkable-world kit shared by both Data Worlds (Token Launchpads & DEXs, RWAs vs. Wall Street):
// stage sizing (1 SVG unit = 1 CSS px, so every label's font-size is its real size), a terrain of
// plateaus joined by valleys, the rigged gecko walking that terrain by arc length, world keys, deep
// links, the Observatory Sheet (with the dock as its tab bar) that opens when the gecko arrives, and
// the slide-over drawer.

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react';
import { RiggedGecko, sound, type GeckoPose } from '../anim/index.ts';
import { delay, type Tower } from './BiomeBackdrop.tsx';
import { CloseIcon } from '../ui/icons.tsx';
import { FONT, INK } from './chartKit.tsx';
import { downloadBlob, useCopy } from './share.ts';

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
 * that stop; on arrival it takes `arrivePose(index)` and calls `onArrive` (also when it was already
 * standing there, or snapped there by reduced motion or a resize). `onStep` hears the feet's world
 * position before every paint, so a camera can follow the gecko frame for frame.
 */
export function WalkingGecko({
  terrain,
  index,
  arrivePose,
  scale,
  reducedMotion,
  onStep,
  onArrive,
}: {
  terrain: Terrain;
  index: number;
  arrivePose: (index: number) => GeckoPose;
  scale: number;
  reducedMotion: boolean;
  onStep?: (x: number, y: number) => void;
  onArrive?: (index: number) => void;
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
  const arriveRef = useRef(onArrive);
  arriveRef.current = onArrive;

  useEffect(() => {
    // A resized stage is a new terrain: arc lengths changed, so stand on the stop instead of walking.
    if (terrainRef.current !== terrain || reducedMotion) {
      terrainRef.current = terrain;
      sRef.current = target;
      setFrame((f) => ({ ...f, s: target, walking: false }));
      arriveRef.current?.(index);
      return;
    }
    const from = sRef.current;
    const dS = target - from;
    if (Math.abs(dS) < 1) {
      arriveRef.current?.(index);
      return;
    }
    // A brisk ~0.6 s stroll between neighbours, never more than a second for a long jump.
    const dur = Math.max(520, Math.min(1000, 360 + (Math.abs(dS) / 1200) * 1000));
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
        arriveRef.current?.(index);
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

/** Left/Right, A/D and 1…n move between stops; Escape steps back. Off while a drawer owns the keyboard. */
export function useWorldKeys(enabled: boolean, count: number, index: number, go: (i: number) => void, onEscape: () => void) {
  const state = useRef({ index, go, onEscape, count });
  state.current = { index, go, onEscape, count };
  useEffect(() => {
    if (!enabled) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector('.obs-details[open]')) return;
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

// --- Milestone Data Board -----------------------------------------------------------------------

/**
 * When the board opens. Walking somewhere with the board closed arms it; the gecko's arrival opens it.
 * Entering a world arms it too, so the first milestone's board opens once the camera dive has landed.
 * Closing it ("View World", Escape, the backdrop) disarms it until the next walk.
 */
export function useDataBoard(reducedMotion: boolean) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLElement | SVGElement | null>(null);
  const armed = useRef(true);
  const first = useRef(true);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const arrive = useCallback(() => {
    if (!armed.current) return;
    armed.current = false;
    window.clearTimeout(timer.current);
    // The first board waits for the 550 ms camera dive; later ones open as the gecko settles.
    const wait = reducedMotion ? 0 : first.current ? 650 : 90;
    first.current = false;
    timer.current = window.setTimeout(() => setOpen(true), wait);
  }, [reducedMotion]);
  const arm = useCallback(() => {
    const active = document.activeElement;
    trigger.current = active instanceof HTMLElement || active instanceof SVGElement ? active : null;
    armed.current = true;
  }, []);
  const close = useCallback(() => {
    armed.current = false;
    window.clearTimeout(timer.current);
    setOpen(false);
  }, []);
  const show = useCallback(() => {
    const active = document.activeElement;
    trigger.current = active instanceof HTMLElement || active instanceof SVGElement ? active : null;
    armed.current = false;
    window.clearTimeout(timer.current);
    setOpen(true);
  }, []);
  return { open, arrive, arm, close, show, trigger };
}

// --- Deep links ---------------------------------------------------------------------------------

/** One query parameter of the current Lab URL. */
export function labParam(name: string): string | null {
  return typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get(name);
}

/** Rewrites Lab query parameters in place (replaceState), so Back still walks the layers, not every tab. */
export function setLabParams(params: Record<string, string | null>): void {
  const u = new URL(window.location.href);
  if (!u.pathname.startsWith('/lab')) return;
  for (const [k, v] of Object.entries(params)) {
    if (v === null) u.searchParams.delete(k);
    else u.searchParams.set(k, v);
  }
  const next = `${u.pathname}${u.search}${u.hash}`;
  if (next !== `${window.location.pathname}${window.location.search}${window.location.hash}`) window.history.replaceState(window.history.state, '', next);
}

// --- Observatory Sheet ----------------------------------------------------------------------------

export interface SheetTab {
  id: string;
  label: string;
  color: string;
}

/**
 * The world's milestone dock, which doubles as the sheet's tab bar: digits 1…n and a
 * short label. In reading mode the chips are tabs (`aria-selected`); a pick swaps the sheet at once
 * while the gecko walks behind it. `chips` is the phone sheet's scrollable 44 px row.
 */
export function TabDock({ tabs, index, onPick, reading, label, variant = 'dock' }: { tabs: SheetTab[]; index: number; onPick: (i: number) => void; reading: boolean; label: string; variant?: 'dock' | 'chips' }) {
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (variant === 'chips') current.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [index, variant]);
  return (
    <div className={variant === 'chips' ? 'obs-chips' : 'lab-dock'} role={reading ? 'tablist' : 'group'} aria-label={label}>
      {tabs.map((t, i) => (
        <button
          key={t.id}
          ref={i === index ? current : undefined}
          type="button"
          role={reading ? 'tab' : undefined}
          aria-selected={reading ? i === index : undefined}
          aria-current={!reading && i === index ? 'true' : undefined}
          className={`lab-dock-chip${i === index ? ' is-on' : ''}`}
          style={{ ['--hab' as string]: t.color } as CSSProperties}
          onClick={() => onPick(i)}
        >
          <span className="lab-dock-key" aria-hidden>
            {i + 1}
          </span>
          <span className="lab-dock-name">{t.label}</span>
        </button>
      ))}
    </div>
  );
}

/** The board's one-line finding, computed from live numbers. */
export function SheetLead({ children }: { children: ReactNode }) {
  return <h2 className="obs-lead">{children}</h2>;
}

export interface KpiItem {
  label: string;
  value: ReactNode;
}
/** Flat figures with short labels. */
export function KpiStrip({ items }: { items: KpiItem[] }) {
  return (
    <dl className="obs-kpis">
      {items.map((k) => (
        <div key={k.label}>
          <dt>{k.label}</dt>
          <dd className="obs-kpi-value">{k.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A signed change: up/down colors always carry their sign; under 0.05% it is a neutral '0.0%'. */
export function DeltaText({ d }: { d: { text: string; tone: 'up' | 'down' | null } }) {
  return <span className={d.tone ? `obs-${d.tone}` : 'obs-flat'}>{d.text}</span>;
}

type PngLegendEntry = { label: string; color: string; hollow?: boolean };

export type PngMeta = {
  slug: string;
  title: string;
  scope: string;
  legend?: PngLegendEntry[];
};

function chartLegend(chart: SVGSVGElement): PngLegendEntry[] {
  const rows = chart.closest('.obs-hero')?.querySelectorAll('.ck-legend > :is(span, button)');
  return Array.from(rows ?? []).flatMap((row) => {
    const label = row.textContent?.trim();
    if (!label || row.classList.contains('is-off')) return [];
    const dot = row.querySelector('i');
    if (dot) return [{ label, color: getComputedStyle(dot).backgroundColor }];
    // The RWA Stack uses a solid marker for onchain values and a ring for TradFi.
    if (/^[●○]/.test(label)) return [{ label: label.slice(1).trim(), color: INK.ivory, hollow: label.startsWith('○') }];
    return [];
  });
}

async function exportBoardPng(svg: SVGSVGElement, meta: PngMeta, source: string): Promise<void> {
  const chartW = Number(svg.getAttribute('width')) || svg.clientWidth;
  const chartH = Number(svg.getAttribute('height')) || svg.clientHeight;
  if (!chartW || !chartH) throw new Error('Chart unavailable');
  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
  clone.setAttribute('width', String(chartW));
  clone.setAttribute('height', String(chartH));
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
  await img.decode();

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');
  const pad = 24;
  const chartY = 98;
  const legend = meta.legend ?? chartLegend(svg);
  const small = `500 13px ${FONT}`;
  const titleFont = `750 26px ${FONT}`;
  const attribution = `Data provided by ${source}`;
  ctx.font = small;
  const entries = legend.map((entry) => ({ ...entry, width: ctx.measureText(entry.label).width + 18 }));
  const legendWidth = entries.reduce((sum, entry) => sum + entry.width, 0) + Math.max(0, entries.length - 1) * 22;
  const textWidth = Math.max(ctx.measureText(meta.scope).width, ctx.measureText(attribution).width);
  ctx.font = titleFont;
  const width = Math.ceil(2 * pad + Math.max(chartW, legendWidth, textWidth, ctx.measureText(meta.title).width));
  const footerY = chartY + chartH + (entries.length ? 64 : 20);
  const height = footerY + 42;
  canvas.width = width * 2;
  canvas.height = height * 2;
  ctx.scale(2, 2);
  ctx.fillStyle = INK.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#1d1935';
  ctx.fillRect(0, 0, width, 82);
  ctx.font = titleFont;
  ctx.fillStyle = INK.text;
  ctx.fillText(meta.title, pad, 36);
  ctx.font = small;
  ctx.fillStyle = INK.axis;
  ctx.fillText(meta.scope, pad, 60);
  ctx.drawImage(img, Math.floor((width - chartW) / 2), chartY, chartW, chartH);

  let x = pad;
  const legendY = chartY + chartH + 30;
  for (const entry of entries) {
    ctx.beginPath();
    ctx.arc(x + 5, legendY, 5, 0, Math.PI * 2);
    if (entry.hollow) {
      ctx.strokeStyle = entry.color;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    } else {
      ctx.fillStyle = entry.color;
      ctx.fill();
    }
    ctx.fillStyle = INK.text;
    ctx.fillText(entry.label, x + 18, legendY + 4);
    x += entry.width + 22;
  }
  ctx.fillStyle = INK.base;
  ctx.fillRect(pad, footerY, width - 2 * pad, 1);
  ctx.fillStyle = INK.axis;
  ctx.fillText(attribution, pad, footerY + 25);

  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('PNG encoding failed');
  downloadBlob(blob, `origins-${meta.slug}.png`);
}

export function ObservatorySheet({
  title,
  accent,
  tabs,
  index,
  onTab,
  narrow,
  dock,
  trigger,
  csvHref,
  csvDownload,
  boardExport,
  drawerPng = true,
  drawerPngMeta,
  onPng,
  method,
  embed,
  source,
  detailsOpen,
  onDetailsChange,
  detailsLabel = 'Learn more',
  onClose,
  children,
}: {
  title: string;
  accent: string;
  tabs: SheetTab[];
  index: number;
  onTab: (i: number) => void;
  narrow: boolean;
  dock?: ReactNode;
  trigger: RefObject<HTMLElement | SVGElement | null>;
  csvHref?: string;
  csvDownload?: () => void;
  boardExport?: { csvHref?: string; csvDownload?: () => void; png?: PngMeta };
  drawerPng?: boolean;
  drawerPngMeta?: PngMeta;
  /** Share-card fallback for boards with no chart. */
  onPng?: () => Promise<void>;
  method: ReactNode;
  embed: string;
  source: string;
  detailsOpen?: boolean;
  onDetailsChange?: (open: boolean) => void;
  detailsLabel?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const detailsButton = useRef<HTMLButtonElement>(null);
  const [pngError, setPngError] = useState(false);
  const [localOpen, setLocalOpen] = useState(false);
  const open = detailsOpen ?? localOpen;
  const setOpen = onDetailsChange ?? setLocalOpen;
  const touch = useRef<{ x: number; y: number } | null>(null);
  const tab = tabs[index];
  const next = (index + 1) % tabs.length;
  useLayoutEffect(() => {
    const node = wrap.current;
    const world = node?.closest('.lab-world');
    const before = trigger.current;
    const topbars = [...document.querySelectorAll<HTMLElement>('.origins-topbar, .lab-topbar')].filter((el) => !el.inert);
    topbars.forEach((el) => { el.inert = true; });
    if (!node?.contains(document.activeElement)) ref.current?.focus({ preventScroll: true });
    const onTabKey = (e: KeyboardEvent) => {
      if (e.key === 'Tab' && node && !document.querySelector('dialog:modal')) keepDialogFocus(e, node, ref.current);
    };
    document.addEventListener('keydown', onTabKey);
    return () => {
      document.removeEventListener('keydown', onTabKey);
      topbars.forEach((el) => { el.inert = false; });
      queueMicrotask(() => {
        if (node?.isConnected || !world?.isConnected) return;
        if (before && before !== document.body) before.focus({ preventScroll: true });
        if (document.activeElement === document.body) {
          const dataButton = before?.matches('.rwa-data-pill, .lab-data-pill');
          world.querySelector<HTMLElement>(dataButton ? '.rwa-data-pill, .lab-data-pill' : '.lab-dock-chip.is-on, .lab-steppers button:enabled')?.focus({ preventScroll: true });
        }
      });
    };
  }, [trigger]);
  const downloadPng = (drawer: boolean) => {
    const detailsChart = drawer && wrap.current?.querySelector<SVGSVGElement>('.obs-details-body svg[data-chart]');
    const chart = detailsChart || ref.current?.querySelector<SVGSVGElement>('.obs-body svg[data-chart]');
    if (chart) {
      const meta = (detailsChart ? drawerPngMeta : boardExport?.png) ?? {
        slug: chart.dataset.chart?.startsWith('origins-') ? chart.dataset.chart.slice('origins-'.length) : tab.id,
        title,
        scope: chart.getAttribute('aria-label') || 'Solana',
      };
      const attribution = source === 'DeFiLlama · CoinGecko' ? 'CoinGecko · DeFiLlama' : source;
      return exportBoardPng(chart, meta, attribution);
    }
    return onPng?.() ?? Promise.reject(new Error('Chart unavailable'));
  };
  return (
    <div ref={wrap} className="obs-wrap" role="dialog" aria-modal="true" aria-label={`${title} Data Board`}
      onClick={(e) => { if (e.currentTarget === e.target) onClose(); }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open && !e.defaultPrevented) {
          e.preventDefault();
          setOpen(false);
        }
      }}
      style={{ ['--hab' as string]: accent } as CSSProperties}>
      <section ref={ref} className="obs-sheet" tabIndex={-1} inert={open || undefined}>
        <header className="obs-head">
          <span className="obs-sheet-title">{title}</span>
          <div className="obs-tools">
            <button ref={detailsButton} type="button" className="obs-tool" aria-haspopup="dialog" onClick={() => setOpen(true)}>
              {detailsLabel}
            </button>
            <button type="button" className="obs-close" onClick={onClose}>View world</button>
          </div>
        </header>
        {narrow && <TabDock tabs={tabs} index={index} onPick={onTab} reading label={`${title} boards`} variant="chips" />}
        <div
          key={tab?.id ?? index}
          className="obs-body"
          onTouchStart={(e) => {
            const t = e.touches[0];
            const el = e.target as HTMLElement;
            touch.current = narrow && t && !el.closest('.ck-plot, .obs-scroll, input, .ck-seg, .obs-hscroll') ? { x: t.clientX, y: t.clientY } : null;
          }}
          onTouchEnd={(e) => {
            const s = touch.current;
            const t = e.changedTouches[0];
            touch.current = null;
            if (!s || !t) return;
            const dx = t.clientX - s.x;
            const dy = t.clientY - s.y;
            if (Math.abs(dx) > 64 && Math.abs(dx) > 2 * Math.abs(dy)) onTab(Math.max(0, Math.min(tabs.length - 1, index + (dx < 0 ? 1 : -1))));
          }}
        >
          {children}
        </div>
        <footer className="obs-footer">
          <span className="obs-src">Data: {source}</span>
          {boardExport && <div className="obs-board-export">
            {boardExport.png && <button type="button" className="obs-tool" onClick={() => void downloadPng(false).then(() => setPngError(false), () => setPngError(true))}>{pngError ? 'Retry PNG' : 'PNG'}</button>}
            <CsvControl href={boardExport.csvHref} download={boardExport.csvDownload} label="CSV" />
          </div>}
          <button type="button" className="obs-next" aria-label={`Next → ${tabs[next]?.label}`} onClick={() => onTab(next)}>
            Next →
          </button>
        </footer>
      </section>
      {open && (
        <>
          <div className="obs-details-scrim" aria-hidden="true" onClick={() => setOpen(false)} />
          <BoardDetails title={title} source={source} csvHref={csvHref} csvDownload={csvDownload} onPng={drawerPng ? () => downloadPng(true) : undefined} embed={embed}
            trigger={detailsButton} onClose={() => setOpen(false)}>
            {method}
          </BoardDetails>
        </>
      )}
      {dock}
    </div>
  );
}

function CsvControl({ href, download, label }: { href?: string; download?: () => void; label: string }) {
  if (href) return <a className="obs-tool" href={href} download>{label}</a>;
  return download ? <button type="button" className="obs-tool" onClick={download}>{label}</button> : null;
}

function BoardDetails({ title, source, csvHref, csvDownload, onPng, embed, onClose, trigger, children }: {
  title: string;
  source: string;
  csvHref?: string;
  csvDownload?: () => void;
  onPng?: () => Promise<void>;
  embed: string;
  onClose: () => void;
  trigger: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { copied, failed, copy } = useCopy();
  const [saving, setSaving] = useState<'idle' | 'busy' | 'done' | 'error'>('idle');
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.querySelector('button')?.focus({ preventScroll: true });
    return () => queueMicrotask(() => {
      if (!dialog?.isConnected) trigger.current?.focus({ preventScroll: true });
    });
  }, [trigger]);
  return (
    <dialog
      ref={ref}
      open
      className="obs-details obs-drawer"
      aria-modal="true"
      aria-labelledby="obs-details-title"
      onKeyDown={(e) => keepDialogFocus(e, e.currentTarget, ref.current)}
    >
      <div className="obs-details-panel">
        <header className="obs-details-head">
          <h2 id="obs-details-title">Learn more</h2>
          <button type="button" className="obs-close" onClick={onClose} aria-label="Close Learn more"><CloseIcon /></button>
        </header>
        <div className="obs-details-body">
          <h3>{title}</h3>
          <p className="obs-details-source">Data: {source}</p>
          <div className="obs-actions" role="group" aria-label="Export and share">
            {onPng && <button type="button" className="obs-tool" disabled={saving === 'busy'} onClick={async () => {
              setSaving('busy');
              try {
                await onPng();
                setSaving('done');
              } catch {
                setSaving('error');
              }
            }}>
              {saving === 'busy' ? 'Saving…' : saving === 'done' ? 'PNG saved' : saving === 'error' ? 'Retry PNG' : 'Download PNG'}
            </button>}
            <CsvControl href={csvHref} download={csvDownload} label="Download CSV" />
            <button type="button" className="obs-tool" onClick={() => copy('link', window.location.href)}>
              {copied === 'link' ? 'Link copied' : failed === 'link' ? 'Copy blocked' : 'Copy Link'}
            </button>
            <button type="button" className="obs-tool" onClick={() => copy('embed', embed)}>
              {copied === 'embed' ? 'Embed copied' : failed === 'embed' ? 'Copy blocked' : 'Copy Embed'}
            </button>
          </div>
          {children}
        </div>
      </div>
    </dialog>
  );
}

function keepDialogFocus(e: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'defaultPrevented' | 'preventDefault'>, root: HTMLElement, fallback?: HTMLElement | null) {
  if (e.key !== 'Tab' || e.defaultPrevented) return;
  const controls = [...root.querySelectorAll<HTMLElement>(
    'a[href], button:enabled, input:enabled:not([type="hidden"]), select:enabled, textarea:enabled, summary, [tabindex]',
  )].filter((el) =>
    el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]') &&
    (el.matches('summary') || !el.closest('details:not([open])')) &&
    el.getClientRects().length > 0 && getComputedStyle(el).visibility === 'visible',
  );
  const active = document.activeElement;
  if (controls.some((el) => el === active) && active !== (e.shiftKey ? controls[0] : controls.at(-1))) return;
  e.preventDefault();
  (e.shiftKey ? controls.at(-1) ?? fallback : controls[0] ?? fallback)?.focus();
}

// --- Drawer -----------------------------------------------------------------------------------

/** A slide-over panel on the right (a bottom sheet on phones). Escape closes it and returns focus. */
export function LabDrawer({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => dialog?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className="lab-drawer"
      aria-label={title}
      onKeyDown={(e) => keepDialogFocus(e, e.currentTarget, ref.current)}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      onClick={(e) => {
        if (e.target !== e.currentTarget) return;
        const box = e.currentTarget.getBoundingClientRect();
        if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom) onClose();
      }}
    >
      <div className="lab-drawer-head">
        <p className="lab-kicker">{title}</p>
        <button type="button" className="origins-icon-btn" onClick={onClose} aria-label={`Close ${title}`}>
          <CloseIcon />
        </button>
      </div>
      <div className="lab-drawer-body">{children}</div>
    </dialog>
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
