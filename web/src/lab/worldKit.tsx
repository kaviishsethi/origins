// The walkable-world kit shared by both Data Worlds (Token Launchpads & DEXs, RWAs vs. Wall Street):
// stage sizing (1 SVG unit = 1 CSS px, so every label's font-size is its real size), a terrain of
// plateaus joined by valleys, the rigged gecko walking that terrain by arc length, world keys, deep
// links, the scrollytelling observatory (a sticky live world beside natively scrolling chapters; an
// IntersectionObserver picks the chapter the reader is on and the world reacts), and the slide-over drawer.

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
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || typing(e.target)) return;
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

// --- Scrollytelling observatory ------------------------------------------------------------------

export interface ChapterTab {
  id: string;
  /** Short rail label. */
  label: string;
  color: string;
}

const WIDE = '(min-width: 1024px)';
/** True at ≥ 1024 px: the world sticks beside the chapters instead of above them. */
export function useWide(): boolean {
  const [wide, setWide] = useState(() => typeof window !== 'undefined' && window.matchMedia(WIDE).matches);
  useEffect(() => {
    const mq = window.matchMedia(WIDE);
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

/**
 * Which chapter the reader is on. One IntersectionObserver watches a 2%-tall reading line (40% down on
 * desktop, just under the sticky world on phones); a chapter becomes active as it crosses that line,
 * and between chapters the last one holds. The page scrolls natively: `jump` only calls
 * `scrollIntoView`, and pauses the observer until that scroll settles so the gecko walks straight to
 * the picked landmark instead of visiting every chapter on the way.
 */
export function useScrolly(count: number, initial: number, reducedMotion: boolean) {
  const wide = useWide();
  const [active, setActive] = useState(initial);
  const nodes = useRef<Array<HTMLElement | null>>([]);
  const hold = useRef(0);
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        if (performance.now() < hold.current) return;
        for (const e of entries) {
          if (e.isIntersecting) setActive(Number((e.target as HTMLElement).dataset.chapter));
        }
      },
      { rootMargin: wide ? '-40% 0px -58% 0px' : '-56% 0px -42% 0px' },
    );
    nodes.current.slice(0, count).forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [count, wide]);
  useEffect(() => {
    const release = () => {
      hold.current = 0;
    };
    window.addEventListener('scrollend', release);
    window.addEventListener('wheel', release, { passive: true });
    window.addEventListener('touchstart', release, { passive: true });
    return () => {
      window.removeEventListener('scrollend', release);
      window.removeEventListener('wheel', release);
      window.removeEventListener('touchstart', release);
    };
  }, []);
  const jump = useCallback(
    (i: number, instant = false) => {
      const el = nodes.current[i];
      if (!el) return;
      hold.current = performance.now() + 1400;
      setActive(i);
      el.scrollIntoView({ block: 'start', behavior: instant || reducedMotion ? 'auto' : 'smooth' });
    },
    [reducedMotion],
  );
  const register = useCallback((i: number) => (el: HTMLElement | null) => {
    nodes.current[i] = el;
  }, []);
  return { active, jump, register, wide };
}

/**
 * The observatory layout: the live world in a sticky stage (left column ≥ 1024 px, a 34dvh band under
 * the top bar on phones) with the chapter rail pinned to its foot, and the chapters in normal document
 * flow beside or below it. Nothing ever covers the world.
 */
export function ScrollyWorld({
  className,
  stage,
  tabs,
  active,
  onJump,
  intro,
  children,
}: {
  className: string;
  stage: ReactNode;
  tabs: ChapterTab[];
  active: number;
  onJump: (i: number) => void;
  intro: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className={`scrolly ${className}`} style={{ ['--hab' as string]: tabs[active]?.color } as CSSProperties}>
      <div className="scrolly-stage">
        {stage}
        <nav className="scrolly-rail" aria-label="Chapters">
          {tabs.map((t, i) => (
            <button
              key={t.id}
              type="button"
              className={`scrolly-pill${i === active ? ' is-on' : ''}`}
              aria-current={i === active ? 'step' : undefined}
              aria-label={`${i + 1}. ${t.label}`}
              style={{ ['--hab' as string]: t.color } as CSSProperties}
              onClick={() => onJump(i)}
            >
              <span className="scrolly-pill-n" aria-hidden>
                {i + 1}
              </span>
              <span className="scrolly-pill-label">{t.label}</span>
            </button>
          ))}
        </nav>
      </div>
      <div className="scrolly-flow">
        {intro}
        {children}
      </div>
    </div>
  );
}

export interface ChapterExport {
  /** PNG of the chapter's first `svg[data-chart]`, with this title, scope and legend. */
  png?: PngMeta;
  csvHref?: string;
  csvDownload?: () => void;
  csvLabel?: string;
}

/**
 * One scrollytelling chapter: a kicker, the board itself (its h2 finding, figures and hero visual),
 * the PNG / CSV row, and a collapsible "Methodology & details" with link and embed copies.
 */
export function Chapter({
  index,
  id,
  kicker,
  accent,
  register,
  source,
  exports,
  method,
  embed,
  children,
}: {
  index: number;
  id: string;
  kicker: string;
  accent: string;
  register: (el: HTMLElement | null) => void;
  source: string;
  exports?: ChapterExport;
  method: ReactNode;
  embed: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [png, setPng] = useState<'idle' | 'busy' | 'error'>('idle');
  const { copied, failed, copy } = useCopy();
  const savePng = async () => {
    const chart = ref.current?.querySelector<SVGSVGElement>('.chapter-board svg[data-chart]');
    if (!chart || !exports?.png) return;
    setPng('busy');
    try {
      await exportBoardPng(chart, exports.png, source === 'DeFiLlama · CoinGecko' ? 'CoinGecko · DeFiLlama' : source);
      setPng('idle');
    } catch {
      setPng('error');
    }
  };
  return (
    <section
      ref={(el) => {
        ref.current = el;
        register(el);
      }}
      id={`chapter-${id}`}
      data-chapter={index}
      className="chapter"
      aria-labelledby={`chapter-${id}-kicker`}
      style={{ ['--hab' as string]: accent } as CSSProperties}
    >
      <p id={`chapter-${id}-kicker`} className="chapter-kicker">
        <span aria-hidden className="chapter-n">{index + 1}</span>
        {kicker}
      </p>
      <div className="chapter-board">{children}</div>
      <footer className="chapter-foot">
        <span className="chapter-src">Data: {source}</span>
        {exports && (
          <div className="chapter-exports">
            {exports.png && (
              <button type="button" className="obs-tool" disabled={png === 'busy'} onClick={() => void savePng()}>
                {png === 'busy' ? 'Saving…' : png === 'error' ? 'Retry PNG' : 'PNG'}
              </button>
            )}
            {exports.csvHref ? (
              <a className="obs-tool" href={exports.csvHref} download>
                {exports.csvLabel ?? 'CSV'}
              </a>
            ) : exports.csvDownload ? (
              <button type="button" className="obs-tool" onClick={exports.csvDownload}>
                {exports.csvLabel ?? 'CSV'}
              </button>
            ) : null}
          </div>
        )}
      </footer>
      <details className="chapter-details">
        <summary>Methodology &amp; details</summary>
        <div className="chapter-details-body">
          {method}
          <div className="obs-actions" role="group" aria-label="Share this chapter">
            <button type="button" className="obs-tool" onClick={() => copy('link', chapterLink(index))}>
              {copied === 'link' ? 'Link copied' : failed === 'link' ? 'Copy blocked' : 'Copy link'}
            </button>
            <button type="button" className="obs-tool" onClick={() => copy('embed', embed)}>
              {copied === 'embed' ? 'Embed copied' : failed === 'embed' ? 'Copy blocked' : 'Copy embed'}
            </button>
          </div>
        </div>
      </details>
    </section>
  );
}

function chapterLink(index: number): string {
  const u = new URL(window.location.href);
  u.searchParams.set('board', String(index + 1));
  return u.toString();
}

/** `?board=` as a chapter index: 1-based numbers, or a chapter id (old board ids map through `alias`). */
export function initialChapter(ids: readonly string[], alias: Record<string, string> = {}): number {
  const q = labParam('board');
  if (!q) return -1;
  const n = Number(q);
  if (Number.isInteger(n) && n >= 1 && n <= ids.length) return n - 1;
  return ids.indexOf(alias[q] ?? q);
}

/**
 * Scrolls to the deep-linked chapter once, as soon as the chapters have their real height (data
 * loaded), so `?board=3` lands on the Solana catalog rather than wherever a loading card ended.
 */
export function useDeepLinkJump(target: number, ready: boolean, jump: (i: number, instant?: boolean) => void) {
  const done = useRef(false);
  useEffect(() => {
    if (done.current || !ready) return;
    done.current = true;
    if (target <= 0) return;
    const raf = requestAnimationFrame(() => jump(target, true));
    return () => cancelAnimationFrame(raf);
  }, [ready, target, jump]);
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
