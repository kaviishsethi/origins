// Origins terrain — Phase 2B.
//
// Pure log-scale SOL price sampling, smoothed mountain bands, slope math clamped to ±22°, ridge
// path builders, era lookup, and the small display helpers the HUD shares. Everything here is a
// pure function over `DailyPoint[]` and knows nothing about React or the art registry, so Phase 3's
// WalletLife reuses it verbatim (docs/VISION.md §5 "one engine, two lives").
//
// Geometry follows docs/storyboards/walk-v2.html exactly: the same viewBoxes, the same 5-strata
// offsets, the same smoothed far/mid mountain bands, the same ±22° slope clamp.

import type { DailyPoint, DetectedEra } from '../../../shared/types.ts';

export const DAY_MS = 86_400_000;

const f1 = (n: number) => n.toFixed(1);

// ---------------------------------------------------------------------------
// Log price scale
// ---------------------------------------------------------------------------

export interface LogBounds {
  /** log of the lowest price we draw (the all-time low, with headroom). */
  lo: number;
  /** log of the highest price we draw (the all-time high, with headroom). */
  hi: number;
  floor: number;
  ceil: number;
}

/** Log floor/ceiling from real data, with headroom so no rally or crash ever clips the frame. */
export function computeLogBounds(daily: DailyPoint[]): LogBounds {
  let min = Infinity;
  let max = -Infinity;
  for (const d of daily) {
    if (d.price > 0) {
      if (d.price < min) min = d.price;
      if (d.price > max) max = d.price;
    }
  }
  if (!Number.isFinite(min)) {
    min = 0.5;
    max = 1;
  }
  return { lo: Math.log(min * 0.5), hi: Math.log(max * 1.15), floor: min, ceil: max };
}

/** Map a price to a y position on the log scale. Higher price → higher on screen (smaller y). */
export function priceToY(
  price: number,
  lo: number,
  hi: number,
  yTop: number,
  yBot: number,
): number {
  const lp = Math.log(Math.max(1e-6, price));
  const t = (lp - lo) / (hi - lo);
  const c = t < 0 ? 0 : t > 1 ? 1 : t;
  return yBot - c * (yBot - yTop);
}

// ---------------------------------------------------------------------------
// Price sampling (log-space interpolation)
// ---------------------------------------------------------------------------

/**
 * A sampler that returns SOL's price at any instant. Prices interpolate in log space between
 * adjacent days (so a rally reads as a smooth exponential climb, not a jagged join-the-dots), and
 * hold flat past the first and last samples (the pre-market Hadean ground is flat).
 */
export function buildPriceSampler(daily: DailyPoint[]): (ts: number) => number {
  const n = daily.length;
  if (n === 0) return () => 1;
  const firstTs = daily[0].ts;
  const lastTs = daily[n - 1].ts;
  const first = daily[0].price;
  const last = daily[n - 1].price;
  const logs = daily.map((d) => Math.log(Math.max(1e-6, d.price)));

  return (ts: number) => {
    if (ts <= firstTs) return first;
    if (ts >= lastTs) return last;
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (daily[mid].ts <= ts) lo = mid;
      else hi = mid;
    }
    const a = daily[lo];
    const b = daily[hi];
    if (a.ts === b.ts) return a.price;
    const f = (ts - a.ts) / (b.ts - a.ts);
    return Math.exp(logs[lo] + (logs[hi] - logs[lo]) * f);
  };
}

/** A smoothed price (log-space moving average) used for the far and mid mountain bands. */
export function buildSmoother(daily: DailyPoint[]): (ts: number, windowMs: number) => number {
  const priceAt = buildPriceSampler(daily);
  return (ts: number, windowMs: number) => {
    let sum = 0;
    let count = 0;
    for (let k = -4; k <= 4; k++) {
      sum += Math.log(Math.max(1e-6, priceAt(ts + (k * windowMs) / 4)));
      count++;
    }
    return Math.exp(sum / count);
  };
}

// ---------------------------------------------------------------------------
// Viewport: the mapping from a focus timestamp to the on-screen world
// ---------------------------------------------------------------------------

export interface TerrainViewport {
  desktop: boolean;
  W: number;
  H: number;
  yTop: number;
  yBot: number;
  sc: number;
  t0: number;
  t1: number;
  lo: number;
  hi: number;
  priceAt(ts: number): number;
  smoothAt(ts: number, windowMs: number): number;
  xAtTs(ts: number): number;
  tsAtX(x: number): number;
  yForPrice(price: number): number;
  yAtTs(ts: number): number;
  /** The ground ridge surface, sampled left→right (one point per ~W/160 px). */
  surfacePts: Array<[number, number]>;
  /** The camera's focus instant and where it sits on screen (the gecko's x). */
  focusTs: number;
  focusX: number;
  /** Ground pixels per millisecond at the current zoom. */
  pxPerMs: number;
}

/**
 * Where the ground may sit. The lowest price lands at `yBot`, which keeps the ridge clear of the
 * bottom corners (~120px on desktop) where the stop stepper and the three tool pills sit over the strata.
 */
export const SAFE = {
  desktop: { yTop: 360, yBot: 675 },
  portrait: { yTop: 920, yBot: 1320 },
} as const;

/** The 5 strata offsets (lip, surface, band, band, deep), in gecko units × scene scale. */
export const STRATA_OFFSETS = [0, 11, 62, 140, 250] as const;

/**
 * Subterranean bedrock below the deep stratum: flat ribbons that follow the surface's curve, each a
 * shade further toward ink (`ink` = mix toward INK), so a high-ground frame's lower half reads as
 * layered rock instead of one flat fill. Offsets in gecko units × scene scale.
 */
export const DEEP_STRATA = [
  { dy: 360, ink: 0.1 },
  { dy: 480, ink: 0.18 },
  { dy: 630, ink: 0.26 },
] as const;

/** Where the gecko stands across the frame by default (fraction of W). */
export const FOCUS_FRAC = { desktop: 0.6, portrait: 0.55 } as const;

export function buildViewport(opts: {
  daily: DailyPoint[];
  focusTs: number;
  spanDays: number;
  desktop: boolean;
  /** The gecko's x as a fraction of W (a shot can stand it further left to open the frame ahead). */
  focusFrac?: number;
  /** Lowers the whole ground band by this many scene px (a low-angle shot: more sky). */
  horizonShift?: number;
}): TerrainViewport {
  const { daily, focusTs, spanDays, desktop } = opts;
  const C = desktop
    ? { W: 1600, H: 900, yTop: SAFE.desktop.yTop, yBot: SAFE.desktop.yBot, sc: 1 }
    : { W: 900, H: 1600, yTop: SAFE.portrait.yTop, yBot: SAFE.portrait.yBot, sc: 1.3 };
  const { W, H, sc } = C;
  const shift = opts.horizonShift ?? 0;
  const yTop = C.yTop + shift;
  const yBot = C.yBot + shift;
  const focusFrac = opts.focusFrac ?? (desktop ? FOCUS_FRAC.desktop : FOCUS_FRAC.portrait);

  const { lo, hi } = computeLogBounds(daily);
  const priceAt = buildPriceSampler(daily);
  const smoothAt = buildSmoother(daily);

  const spanMs = Math.max(DAY_MS, spanDays * DAY_MS);
  const t0 = focusTs - spanMs * focusFrac;
  const t1 = focusTs + spanMs * (1 - focusFrac);

  const xAtTs = (ts: number) => ((ts - t0) / (t1 - t0)) * W;
  const tsAtX = (x: number) => t0 + (x / W) * (t1 - t0);
  const yForPrice = (price: number) => priceToY(price, lo, hi, yTop, yBot);
  const yAtTs = (ts: number) => yForPrice(priceAt(ts));

  const N = 160;
  const surfacePts: Array<[number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const x = -40 + ((W + 80) / N) * i;
    surfacePts.push([x, yAtTs(tsAtX(x))]);
  }

  return {
    desktop,
    W,
    H,
    yTop,
    yBot,
    sc,
    t0,
    t1,
    lo,
    hi,
    priceAt,
    smoothAt,
    xAtTs,
    tsAtX,
    yForPrice,
    yAtTs,
    surfacePts,
    focusTs,
    focusX: W * focusFrac,
    pxPerMs: W / (t1 - t0),
  };
}

// ---------------------------------------------------------------------------
// Parallax: every depth layer is the same world seen at a different speed
// ---------------------------------------------------------------------------
//
// A layer with factor f moves f× as far on screen as the ground for the same camera move. Layer
// content is anchored to world time (never to screen x), so nothing slides under the ground.

/** Parallax factors, back to front (docs audit §5 P1.1). */
export const PARALLAX = { clouds: 0.05, far: 0.15, mid: 0.35, ground: 1, fore: 1.35 } as const;

/** Screen x of a world instant on a layer moving at `factor`. */
export function layerXAtTs(vp: TerrainViewport, ts: number, factor: number): number {
  return vp.focusX + (ts - vp.focusTs) * vp.pxPerMs * factor;
}

/** The world instant drawn at screen x on a layer moving at `factor`. */
export function layerTsAtX(vp: TerrainViewport, x: number, factor: number): number {
  return vp.focusTs + (x - vp.focusX) / (vp.pxPerMs * factor);
}

/**
 * A far/mid mountain band on its own parallax layer. The silhouette comes from SOL's smoothed price
 * over the (wider) stretch of time that layer shows, plus world-anchored ripples, so ridges glide at
 * `factor`× the ground instead of being glued to the screen.
 */
export interface ParallaxBand {
  seed: number;
  amp: number;
  lift: number;
  factor: number;
  smoothDays: number;
}

/** The far/mid band designs every scene shares. */
export const BANDS: { far: ParallaxBand; mid: ParallaxBand } = {
  far: { seed: 1, amp: 0.35, lift: 130, factor: PARALLAX.far, smoothDays: 120 },
  mid: { seed: 2, amp: 0.6, lift: 70, factor: PARALLAX.mid, smoothDays: 50 },
};

/** Height of a parallax band's ridge at screen x. */
export function parallaxRidgeY(vp: TerrainViewport, x: number, band: ParallaxBand): number {
  const { yTop, sc } = vp;
  const ts = layerTsAtX(vp, x, band.factor);
  // Ripples in layer pixels, anchored to world time.
  const u = (ts / DAY_MS) * vp.pxPerMs * DAY_MS * band.factor;
  const n = Math.sin(u * 0.011 + band.seed) * 18 + Math.sin(u * 0.027 + band.seed * 3) * 9;
  const smY = vp.yForPrice(vp.smoothAt(ts, band.smoothDays * DAY_MS));
  return yTop - band.lift * sc + (smY - yTop) * band.amp + n * sc;
}

/**
 * A far/mid mountain band on its own parallax layer. The silhouette comes from SOL's smoothed price
 * over the (wider) stretch of time that layer shows, plus world-anchored ripples, so ridges glide at
 * `factor`× the ground instead of being glued to the screen.
 */
export function parallaxMountainPath(vp: TerrainViewport, band: ParallaxBand): string {
  const { W, H } = vp;
  const N = 80;
  const pts: string[] = [];
  for (let i = 0; i <= N; i++) {
    const x = -40 + ((W + 80) / N) * i;
    pts.push(`${f1(x)},${f1(parallaxRidgeY(vp, x, band))}`);
  }
  return `M${pts.join(' L')} L${f1(W + 40)},${f1(H)} L-40,${f1(H)}Z`;
}

/** Deterministic 0..1 hash of an integer cell (world-pinned decor). */
export function cellHash(i: number, salt: number): number {
  let h = (Math.imul(i | 0, 0x9e3779b1) ^ Math.imul(salt | 0, 0x85ebca6b)) >>> 0;
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d) >>> 0;
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39) >>> 0;
  h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Integer cells of `cellDays` width covering the visible span of a layer (plus a margin). */
export function visibleCells(vp: TerrainViewport, factor: number, cellDays: number, marginPx = 200): number[] {
  const a = layerTsAtX(vp, -marginPx, factor) / (cellDays * DAY_MS);
  const b = layerTsAtX(vp, vp.W + marginPx, factor) / (cellDays * DAY_MS);
  const out: number[] = [];
  for (let i = Math.floor(Math.min(a, b)); i <= Math.ceil(Math.max(a, b)); i++) out.push(i);
  return out;
}

// ---------------------------------------------------------------------------
// Slope, ridge and mountain path builders
// ---------------------------------------------------------------------------

/** The ground's slope at an instant, in degrees, clamped to ±22° (docs/CHARACTER.md §4). */
export function slopeAngleDeg(
  ts: number,
  yAtTs: (ts: number) => number,
  xAtTs: (ts: number) => number,
  clampDeg = 22,
): number {
  const dt = 5 * DAY_MS;
  const dy = yAtTs(ts + dt) - yAtTs(ts - dt);
  const dx = xAtTs(ts + dt) - xAtTs(ts - dt);
  const a = (Math.atan2(dy, dx) * 180) / Math.PI;
  return Math.max(-clampDeg, Math.min(clampDeg, a));
}

/** Close a ridge point list into a filled shape down to `bottomY`. */
export function ridgePath(pts: Array<[number, number]>, bottomY: number): string {
  if (pts.length === 0) return '';
  const first = pts[0];
  const last = pts[pts.length - 1];
  let d = `M${pts.map(([x, y]) => `${f1(x)},${f1(y)}`).join(' L')}`;
  d += ` L${f1(last[0])},${f1(bottomY)} L${f1(first[0])},${f1(bottomY)} Z`;
  return d;
}

/** One ground stratum: the surface ridge pushed down `dy` and filled to `bottomY`. */
export function ridgeAt(vp: TerrainViewport, dy: number, bottomY: number): string {
  return ridgePath(
    vp.surfacePts.map(([x, y]) => [x, y + dy] as [number, number]),
    bottomY,
  );
}

/**
 * A smoothed far/mid mountain band (walk-v2 `band`). `amp` is how far it sinks from the horizon
 * toward the smoothed price, `lift` raises the whole band, `shift` offsets it along the x axis.
 */
export function mountainPath(
  vp: TerrainViewport,
  k: number,
  amp: number,
  shift: number,
  lift: number,
): string {
  const { W, H, yTop, sc } = vp;
  const N = 80;
  const pts: string[] = [];
  for (let i = 0; i <= N; i++) {
    const x = -40 + ((W + 80) / N) * i;
    const n = Math.sin(x * 0.011 + k) * 18 + Math.sin(x * 0.027 + k * 3) * 9;
    const smY = vp.yForPrice(vp.smoothAt(vp.tsAtX(x + shift), 40 * DAY_MS));
    const y = yTop - lift * sc + (smY - yTop) * amp + n * sc;
    pts.push(`${f1(x)},${f1(y)}`);
  }
  return `M${pts.join(' L')} L${f1(W + 40)},${f1(H)} L-40,${f1(H)}Z`;
}

// ---------------------------------------------------------------------------
// Era lookup
// ---------------------------------------------------------------------------

/**
 * The era active at an instant: era i owns `[era.startTs, nextEra.startTs)` (the same half-open
 * bounds as `chapterBounds`), so there is never a gap between two eras where a lookup could fall
 * through to the wrong chapter. Before the first era → the first; after the last start → the last.
 */
export function eraAt(ts: number, eras: DetectedEra[]): DetectedEra | undefined {
  if (eras.length === 0) return undefined;
  let found = eras[0];
  for (const e of eras) {
    if (ts >= e.startTs) found = e;
    else break;
  }
  return found;
}

/** 1-based day number since Solana Genesis (the HUD's "day 421"): Genesis itself is day 1. */
export function dayNumber(ts: number, genesisTs: number): number {
  return Math.max(1, Math.floor((ts - genesisTs) / DAY_MS) + 1);
}

// ---------------------------------------------------------------------------
// Display helpers shared by the HUD, field notes and the survival study
// ---------------------------------------------------------------------------

export function fmtUsd(n: number, digits = 2): string {
  if (!Number.isFinite(n)) return '—';
  const v = Math.abs(n);
  if (v >= 1000) return `$${n.toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
  if (v >= 1) return `$${n.toFixed(digits)}`;
  return `$${n.toFixed(Math.max(2, Math.min(4, digits)))}`;
}

export function fmtCompactUsd(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  if (abs >= 1e12) return `${sign}$${(abs / 1e12).toFixed(1)}T`;
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(1)}M`;
  if (abs >= 1e3) return `${sign}$${(abs / 1e3).toFixed(1)}K`;
  return `${sign}$${abs.toFixed(2)}`;
}

export function fmtPct(n: number, signed = true): string {
  if (!Number.isFinite(n)) return '—';
  const s = signed && n > 0 ? '+' : '';
  return `${s}${n.toLocaleString('en-US', { maximumFractionDigits: 1 })}%`;
}

export function fmtDate(ts: number): string {
  return new Date(ts).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function fmtDateStr(date: string): string {
  if (!date) return '';
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

