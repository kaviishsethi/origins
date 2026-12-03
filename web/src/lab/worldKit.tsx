// The story kit shared by both Data Worlds (RWAs vs. Wall Street, Token Launchpads & DEXs): element
// sizing, world keys, deep links, PNG export, and the full-bleed vertical story. Each chapter is one
// Band: a Kurzgesagt scene drawn edge to edge behind a centred 980 px editorial column (headline, the
// real chart, its exports and a "Deep dive" disclosure). An IntersectionObserver tracks the band being
// read, for the quick-jump rail and ?board= links. Also the Brief's slide-over drawer.

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react';
import { delay, type Tower } from './BiomeBackdrop.tsx';
import { createRng } from '../world/atmosphere.ts';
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
  return <h2 className="obs-lead" tabIndex={-1}>{children}</h2>;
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

async function exportBoardPng(chart: SVGSVGElement | HTMLTableElement, meta: PngMeta, source: string): Promise<void> {
  const svg = chart instanceof SVGSVGElement ? chart : null;
  const table = chart instanceof HTMLTableElement ? chart : null;
  const chartW = svg ? Number(svg.getAttribute('width')) || svg.clientWidth : 820;
  const tableRows = table ? Array.from(table.rows).filter((row) => row.cells.length === table.rows[0]?.cells.length) : [];
  const chartH = svg ? Number(svg.getAttribute('height')) || svg.clientHeight : tableRows.length * 46;
  if (!chartW || !chartH) throw new Error('Chart unavailable');
  const img = svg ? new Image() : null;
  if (svg && img) {
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.setAttribute('width', String(chartW));
    clone.setAttribute('height', String(chartH));
    img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(clone))}`;
    await img.decode();
  }

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable');
  const pad = 24;
  const chartY = 98;
  const legend = svg ? meta.legend ?? chartLegend(svg) : [];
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
  const chartX = Math.floor((width - chartW) / 2);
  if (img) ctx.drawImage(img, chartX, chartY, chartW, chartH);
  if (table) {
    const columns = table.rows[0]?.cells.length ?? 1;
    const columnWidth = chartW / columns;
    for (const [rowIndex, row] of tableRows.entries()) {
      const y = chartY + rowIndex * 46;
      ctx.fillStyle = INK.grid;
      ctx.fillRect(chartX, y + 44, chartW, 1);
      for (const [column, cell] of Array.from(row.cells).entries()) {
        const copy = cell.cloneNode(true) as HTMLElement;
        copy.querySelectorAll('[aria-hidden]').forEach((element) => element.remove());
        const secondary = copy.querySelector('small, [data-export-subtitle]');
        const subtitle = secondary?.textContent;
        secondary?.remove();
        ctx.textAlign = column === 0 ? 'left' : 'right';
        const x = chartX + (column === 0 ? 6 : (column + 1) * columnWidth - 10);
        ctx.font = `600 14px ${FONT}`;
        ctx.fillStyle = rowIndex ? INK.text : INK.axis;
        ctx.fillText(cell.dataset.exportLabel ?? copy.textContent?.trim() ?? '', x, y + 19, columnWidth - 16);
        if (subtitle) {
          ctx.font = small;
          ctx.fillStyle = INK.axis;
          ctx.fillText(subtitle, x, y + 36, columnWidth - 16);
        }
      }
    }
    ctx.textAlign = 'left';
  }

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

// --- The vertical story ----------------------------------------------------------------------------

interface ChapterDot {
  id: string;
  /** Accessible name for the jump control. */
  label: string;
}

/**
 * Which band the reader is on. One IntersectionObserver watches a 2%-tall reading line 40% down the
 * viewport; a band becomes active as it crosses that line. `jump` scrolls natively and pauses the
 * observer until that scroll settles, so the rail does not flicker through every band on the way.
 */
export function useScrolly(count: number, initial: number, reducedMotion: boolean) {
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
      { rootMargin: '-40% 0px -58% 0px' },
    );
    nodes.current.slice(0, count).forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [count]);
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
      if (!instant) (el.querySelector<HTMLElement>('.band-board h2') ?? el).focus({ preventScroll: true });
      el.scrollIntoView({ block: 'start', behavior: instant || reducedMotion ? 'auto' : 'smooth' });
    },
    [reducedMotion],
  );
  const register = useCallback((i: number) => (el: HTMLElement | null) => {
    nodes.current[i] = el;
  }, []);
  return { active, jump, register };
}

/** The story: a visually hidden title for the page outline, the bands, and the floating quick-jump rail. */
export function Story({ title, chapters, active, onJump, children }: { title: string; chapters: readonly ChapterDot[]; active: number; onJump: (i: number) => void; children: ReactNode }) {
  return (
    <div className="story">
      <h1 className="story-title">{title}</h1>
      <nav className="story-dots" aria-label="Chapters">
        {chapters.map(({ id, label }, i) => (
          <button
            key={id}
            type="button"
            aria-label={label}
            aria-current={i === active ? 'step' : undefined}
            title={label}
            onClick={() => onJump(i)}
          />
        ))}
      </nav>
      {children}
    </div>
  );
}

export interface BandExport {
  /** PNG of the band's first `svg[data-chart]`, with this title, scope and legend. */
  png?: PngMeta;
  pngLabel?: string;
  tablePng?: PngMeta;
  csvHref?: string;
  csvDownload?: () => void;
  csvLabel?: string;
}

/**
 * One full-bleed chapter. `scene` is the band's Kurzgesagt backdrop (edge to edge, behind everything,
 * never interactive); the column holds the board (its headline and real chart), the source and export
 * row, and a "Deep dive" disclosure with the methodology, extra tables and the link / embed copies.
 * `tone` names the band's palette in CSS (lab.css: .band-tone-…).
 */
export function Band({
  index,
  id,
  name,
  tone,
  register,
  scene,
  source,
  exports,
  viewParams,
  deepLabel,
  deep,
  embed,
  after,
  children,
}: {
  index: number;
  id: string;
  name: string;
  tone: string;
  register: (el: HTMLElement | null) => void;
  scene: ReactNode;
  source: string;
  exports?: BandExport;
  viewParams: Record<string, string | undefined>;
  deepLabel: string;
  deep: ReactNode;
  embed: string;
  /** Below the deep dive: the story's closing call to action. */
  after?: ReactNode;
  children: ReactNode;
}) {
  const ref = useRef<HTMLElement | null>(null);
  const [png, setPng] = useState<{ target: 'chart' | 'table'; status: 'busy' | 'error' } | null>(null);
  const { copied, failed, copy } = useCopy();
  const savePng = async (target: 'chart' | 'table' = 'chart') => {
    const candidates = ref.current?.querySelectorAll<SVGSVGElement | HTMLTableElement>('.band-board svg[data-chart], .band-board table[data-export-table]');
    const visible = Array.from(candidates ?? []).filter((node) => node.getClientRects().length);
    const chart = target === 'table'
      ? visible.find((node) => node instanceof HTMLTableElement)
      : visible.find((node) => node instanceof SVGSVGElement) ?? visible[0];
    const meta = chart instanceof HTMLTableElement ? exports?.tablePng ?? exports?.png : exports?.png;
    if (!chart || !meta) return;
    setPng({ target, status: 'busy' });
    try {
      await exportBoardPng(chart, meta, source === 'DeFiLlama · CoinGecko' ? 'CoinGecko · DeFiLlama' : source);
      setPng(null);
    } catch {
      setPng({ target, status: 'error' });
    }
  };
  const pngStatusLabel = (target: 'chart' | 'table') =>
    png?.target === target ? (png.status === 'busy' ? 'Saving…' : 'Retry PNG') : null;
  return (
    <section
      ref={(el) => {
        ref.current = el;
        register(el);
      }}
      id={`chapter-${id}`}
      data-chapter={index}
      className={`band band-tone-${tone}`}
      aria-label={name}
      tabIndex={-1}
    >
      <div className="band-scene" aria-hidden>
        {scene}
      </div>
      <div className="band-inner">
        <div className="band-board">{children}</div>
        <div className="band-foot">
          <span className="band-src">Data: {source}</span>
          <div className="band-exports">
            {exports?.png && (
              <button type="button" className="obs-tool" disabled={png?.status === 'busy'} onClick={() => void savePng()}>
                {pngStatusLabel('chart') ?? (exports.tablePng ? (
                  <>
                    <span className="obs-png-current-view">PNG</span>
                    <span className="obs-png-chart-label">{exports.pngLabel ?? 'Chart PNG'}</span>
                  </>
                ) : exports.pngLabel ?? 'PNG')}
              </button>
            )}
            {exports?.tablePng && (
              <button type="button" className="obs-tool obs-comparison-table-png" disabled={png?.status === 'busy'} onClick={() => void savePng('table')}>
                {pngStatusLabel('table') ?? 'Table PNG'}
              </button>
            )}
            {exports?.csvHref ? (
              <a className="obs-tool" href={exports.csvHref} download>
                {exports.csvLabel ?? 'CSV'}
              </a>
            ) : exports?.csvDownload ? (
              <button type="button" className="obs-tool" onClick={exports.csvDownload}>
                {exports.csvLabel ?? 'CSV'}
              </button>
            ) : null}
            <button type="button" className="obs-tool" onClick={() => copy('link', chapterLink(index, viewParams))}>
              {copied === 'link' ? 'Link copied' : failed === 'link' ? 'Copy blocked' : 'Copy view link'}
            </button>
          </div>
        </div>
        <details className="band-deep">
          <summary>Deep dive · {deepLabel}</summary>
          <div className="band-deep-body">
            {deep}
            <div className="obs-actions" role="group" aria-label="Share this chapter">
              <button type="button" className="obs-tool" onClick={() => copy('embed', embed)}>
                {copied === 'embed' ? 'Embed copied' : failed === 'embed' ? 'Copy blocked' : 'Copy embed'}
              </button>
            </div>
          </div>
        </details>
        {after}
      </div>
    </section>
  );
}

function chapterLink(index: number, params: Record<string, string | undefined>): string {
  const u = new URL('/lab', window.location.origin);
  u.searchParams.set('board', String(index + 1));
  for (const [name, value] of Object.entries(params)) {
    if (value) u.searchParams.set(name, value);
  }
  return u.toString();
}

// --- Scene kit: the backdrops are drawn on a 1440-wide canvas and sliced to the viewport ----------

/** Scene canvas width; every band backdrop scales to cover the band and crops at the sides. */
export const SCENE_W = 1440;

/** A deterministic star field across the top of a band (the twinkle is one CSS loop per layer). */
export const StarField = memo(function StarField({ seed, count, h, className }: { seed: number; count: number; h: number; className?: string }) {
  const stars = useMemo(() => {
    const rng = createRng(seed);
    return Array.from({ length: count }, () => ({ x: rng() * SCENE_W, y: rng() * h, r: rng() < 0.1 ? 1.7 : 0.7 + rng() * 0.6, o: 0.25 + rng() * 0.6, t: rng() < 0.25 }));
  }, [seed, count, h]);
  return (
    <svg className={`band-stars${className ? ` ${className}` : ''}`} viewBox={`0 0 ${SCENE_W} ${h}`} preserveAspectRatio="xMidYMin slice">
      <g>{stars.filter((s) => !s.t).map((s, i) => <circle key={i} cx={f1(s.x)} cy={f1(s.y)} r={s.r} fill="#f4f1ea" opacity={s.o.toFixed(2)} />)}</g>
      <g className="band-twinkle">{stars.filter((s) => s.t).map((s, i) => <circle key={i} cx={f1(s.x)} cy={f1(s.y)} r={s.r + 0.2} fill="#fff6dc" opacity={s.o.toFixed(2)} />)}</g>
    </svg>
  );
});

/** A smooth rolling horizon path across the scene canvas (`base` ± `amp`), closed down to `h`. */
export function hillPath(seed: number, base: number, amp: number, h: number, step = 60): string {
  const y = (x: number) => base + amp * Math.sin(x / 230 + seed) + amp * 0.5 * Math.sin(x / 97 + seed * 2.1);
  let d = `M0,${f1(y(0))}`;
  for (let x = step; x <= SCENE_W; x += step) {
    const xm = x - step / 2;
    d += ` Q${f1(xm)},${f1(y(xm))} ${f1(x)},${f1(y(x))}`;
  }
  return `${d} L${SCENE_W},${h} L0,${h}Z`;
}

/** A jagged ridge (canyon rims, caldera walls) across the scene canvas. */
export function ridgePath(seed: number, base: number, amp: number, h: number, step = 34): string {
  const rng = createRng(seed);
  let d = `M0,${f1(base + (rng() - 0.5) * amp)}`;
  for (let x = step; x <= SCENE_W + step; x += step) d += ` L${Math.min(SCENE_W, x)},${f1(base + (rng() - 0.5) * 2 * amp + Math.sin(x / 180 + seed) * amp * 0.6)}`;
  return `${d} L${SCENE_W},${h} L0,${h}Z`;
}

/** Horizon layers pinned to a band's foot, drawn on a SCENE_W × h canvas (cropped at the sides). */
export function Horizon({ h, className, children }: { h: number; className?: string; children: ReactNode }) {
  return (
    <svg className={`band-horizon${className ? ` ${className}` : ''}`} viewBox={`0 0 ${SCENE_W} ${h}`} preserveAspectRatio="xMidYMax slice" style={{ height: h }}>
      {children}
    </svg>
  );
}

/** A band's top edge: the previous band's ground curving down into this band's sky. */
export function Crest({ fill, seed = 1, h = 40 }: { fill: string; seed?: number; h?: number }) {
  const y = (x: number) => h * 0.45 + h * 0.3 * Math.sin(x / 260 + seed) + h * 0.12 * Math.sin(x / 90 + seed * 3);
  let d = `M0,0 L${SCENE_W},0 L${SCENE_W},${f1(y(SCENE_W))}`;
  for (let x = SCENE_W - 40; x >= 0; x -= 40) d += ` Q${f1(x + 20)},${f1(y(x + 20))} ${f1(x)},${f1(y(x))}`;
  return (
    <svg className="band-crest" viewBox={`0 0 ${SCENE_W} ${h}`} preserveAspectRatio="none" style={{ height: h }}>
      <path d={`${d}Z`} fill={fill} />
    </svg>
  );
}

/** Inline style for a CSS custom property. */
export const cssVar = (name: string, value: string | number): CSSProperties => ({ [name]: value }) as CSSProperties;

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
    const raf = requestAnimationFrame(() => {
      done.current = true;
      if (target > 0) jump(target, true);
    });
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
  const roundedRect = (x: number, y: number, width: number, height: number, maxRadius: number) => {
    const radius = Math.min(maxRadius, width / 2, height / 2);
    const arc = `a${radius},${radius} 0 0 1`;
    const across = width - radius * 2;
    const down = height - radius * 2;
    return `M${f1(x + radius)},${f1(y)}h${across}${arc} ${radius},${radius}v${down}${arc} ${-radius},${radius}h${-across}${arc} ${-radius},${-radius}v${-down}${arc} ${radius},${-radius}Z`;
  };
  const windowPath = (points: Array<{ x: number; y: number }>) =>
    points.map(({ x, y }) => roundedRect(x, y, ww, wh, 1.5 * sc)).join('');
  const caps = towers.map((tower) => {
    const x = tower.x + tower.w / 2;
    const top = baseY - tower.h;
    if (tower.cap === 'spire') return `M${x - 3 * sc},${top}L${x},${top - 46 * sc}L${x + 3 * sc},${top}Z`;
    if (tower.cap !== 'dome') return '';
    const radius = tower.w * 0.42;
    return `M${x - radius},${top}a${radius},${radius} 0 1 1 ${radius * 2},0a${radius},${radius} 0 1 1 ${-radius * 2},0Z`;
  }).join('');
  const bodies = (widthRatio: number) => towers.map((t) =>
    roundedRect(t.x, baseY - t.h, t.w * widthRatio, t.h + 400 * sc, 7 * sc),
  ).join('');
  return (
    <g>
      <path d={caps} fill={cap} />
      <path d={bodies(1)} fill={fill} />
      <path d={bodies(0.28)} fill="#fff" opacity=".06" />
      <g className="lab-fc-windows" fill="#ffd98a">
        <path d={windowPath(steady)} />
        {layers.map((ws, l) => ws.length ? (
          <path key={l} className="lab-bd-window" style={delay((l + 0.5) * (9 / FLICKER_LAYERS))} d={windowPath(ws)} />
        ) : null)}
      </g>
    </g>
  );
});
