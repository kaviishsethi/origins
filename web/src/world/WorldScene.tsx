// Origins WorldScene — the one living world both lives walk through (docs/VISION.md §5).
//
// Layer stack, back to front (each a real depth plane, docs audit §5 P1.1):
//   1. Sky SVG: gradient, horizon glow, a softly breathing sun (parallax 0).
//   2. Sky canvas: twinkling stars and shooting stars (ParticleCanvas), only in starry eras.
//   3. World SVG: clouds (0.05× + drift) · light shafts · skyline and smoke (far) · far ridge (0.15×)
//      · mid ridge (0.35×) with mid-distance giants · the real SOL ground (1×) with world-pinned
//      pebbles, pulsing cracks and fossils · set pieces · creatures · the rigged gecko · foreground
//      flora (1.35×, sized by 24h volume) · vignette.
//   4. Weather canvas: bubbles, snow, embers, storm rain and flashes, plus tiled film grain.
//
// Nothing is screen-pinned except the sun and the light shafts (both infinitely far): every other
// piece is anchored to a world instant, so the ground never slides beneath it. Every asset is placed
// from art/registry.ts via <ArtSprite>, <AnimatedCreature> or <RiggedGecko> — never redrawn.

import { useEffect, useId, useMemo, useRef, type CSSProperties, type ReactNode } from 'react';
import { ART, ArtSharedDefs, ArtSprite, type CreatureKey, type FloraKey } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas, RiggedGecko, type ParticleMode } from '../anim/index.ts';
import { INK, PALETTES, lerpPalette, type EraPalette } from './palettes.ts';
import {
  DEF_HOT,
  DEF_METEOR_TRAIL,
  DEF_SEAM,
  DEF_SOFT,
  DEF_SUN,
  DEF_VIGNETTE,
  createRng,
  fogEdge,
  lightShafts,
  meteor,
  plume,
  skyline,
  wisp,
} from './atmosphere.ts';
import {
  BANDS,
  DAY_MS,
  PARALLAX,
  STRATA_OFFSETS,
  buildViewport,
  cellHash,
  eraAt,
  layerXAtTs,
  parallaxMountainPath,
  parallaxRidgeY,
  ridgeAt,
  slopeAngleDeg,
  visibleCells,
  type TerrainViewport,
} from './terrain.ts';
import type { DailyPoint, DetectedEra, EraThresholds } from '../../../shared/types.ts';
import type { EraId, RuleOverlays } from '../../../shared/eras.ts';
import { formatTicker } from './cryptoMeta.ts';

// ---------------------------------------------------------------------------
// Placement contracts (shared with WalletLife)
// ---------------------------------------------------------------------------

export interface WorldCreaturePlacement {
  id: string;
  name: CreatureKey;
  ts: number;
  eraId?: EraId;
  scale: number;
  dy?: number;
  flipX?: boolean;
  depthPlane?: 'ground' | 'mid' | 'far';
  label: string;
  detail?: string;
  metric?: string;
}

export interface WorldFossilPlacement {
  id: string;
  kind: 'bone' | 'ammonite';
  ts: number;
  eraId?: EraId;
  depth?: number;
  scale?: number;
  rotate?: number;
  label?: string;
}

export interface WorldMomentEffect {
  kind: 'hatch' | 'impact' | 'summit';
  progress: number; // 0..1
  ts: number;
}

export interface WorldRuleOverlays {
  enabled: boolean;
  overlays: RuleOverlays;
  thresholds: EraThresholds;
}

export interface WorldSceneProps {
  daily: DailyPoint[];
  eras: DetectedEra[];
  focusTs: number;
  spanDays?: number;
  desktop: boolean;
  paletteOverride?: EraPalette;
  activeEraId?: EraId;
  geckoPose?: 'walk' | 'hatch' | 'cheer' | 'startled' | 'none';
  geckoScale?: number;
  geckoFacing?: 1 | -1;
  distanceWalked?: number;
  hatchProgress?: number;
  scrollVelocity?: number;
  stormIntensity?: number;
  volumeNorm?: number;
  momentEffect?: WorldMomentEffect | null;
  creatures?: WorldCreaturePlacement[];
  fossils?: WorldFossilPlacement[];
  oneEraPerFrame?: boolean;
  onInspectCreature?: (creature: WorldCreaturePlacement) => void;
  backProps?: ReactNode;
  frontProps?: ReactNode;
  ruleOverlays?: WorldRuleOverlays;
  showTodayFog?: boolean;
  /** The SOL log-price ruler ($250 · $50 · $10 · $1). Off for the intro's pre-market sea. */
  showPriceRuler?: boolean;
  showWalkTrail?: { fromTs: number; toTs: number };
  reducedMotion?: boolean;
  className?: string;
  ariaLabel?: string;
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const TRANSITION_DAYS = 20;
const VISIBLE_MARGIN = 120;
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v);
const seg = (p: number, a: number, b: number) => clamp01((p - a) / (b - a));
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const easeIn = (t: number) => t * t;
/** Damped spring settle 0 → 1 with a little overshoot (pop-ins). */
const spring = (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(9 * t));
const f1 = (n: number) => n.toFixed(1);

/** The palette at a focus instant, crossfading ~20 days across each era boundary. */
function resolvePalette(focusTs: number, eras: DetectedEra[], override?: EraPalette): EraPalette {
  if (override) return override;
  if (eras.length === 0) return PALETTES.hadean;
  let i = eras.findIndex((e) => focusTs >= e.startTs && focusTs <= e.endTs);
  if (i < 0) {
    // Between an era's last day and the next era's first, or outside the data.
    i = focusTs < eras[0].startTs ? 0 : eras.length - 1;
    for (let k = 0; k < eras.length - 1; k++) {
      if (focusTs > eras[k].endTs && focusTs < eras[k + 1].startTs) i = k;
    }
  }
  const base = PALETTES[eras[i].id];
  const next = eras[i + 1];
  if (next) {
    const start = next.startTs - TRANSITION_DAYS * DAY_MS;
    if (focusTs > start) {
      const t = (focusTs - start) / (TRANSITION_DAYS * DAY_MS);
      return lerpPalette(base, PALETTES[next.id], t > 1 ? 1 : t);
    }
  }
  return base;
}

/** Raw SVG string → one <g>. Builders return SVG markup; this injects it once. */
function Raw({ html, className }: { html: string; className?: string }): ReactNode {
  return <g className={className} dangerouslySetInnerHTML={{ __html: html }} />;
}

function priceLine(values: number[], daily: DailyPoint[], vp: TerrainViewport): string {
  let d = '';
  for (let i = 0; i < values.length; i++) {
    const v = values[i];
    if (v <= 0) continue;
    const x = vp.xAtTs(daily[i].ts);
    if (x < -60 || x > vp.W + 60) continue;
    d += `${d ? ' L' : 'M'}${x.toFixed(1)},${vp.yForPrice(v).toFixed(1)}`;
  }
  return d;
}

function markerRuns(markers: boolean[]): Array<[number, number]> {
  const runs: Array<[number, number]> = [];
  let start = -1;
  for (let i = 0; i < markers.length; i++) {
    if (markers[i] && start < 0) start = i;
    if (!markers[i] && start >= 0) {
      runs.push([start, i - 1]);
      start = -1;
    }
  }
  if (start >= 0) runs.push([start, markers.length - 1]);
  return runs;
}

export const RULE_COLORS = {
  crash: '#ff5a2a',
  surge: '#7dffa0',
  storm: '#c8a0ff',
} as const;

const assetHeight = (key: FloraKey) => Number(ART[key].viewBox.split(/\s+/)[3]) || 1;

/** Screen-space tiles that repeat every `period` px, shifted by a parallax offset. */
function tileOffsets(offset: number, period: number, W: number): number[] {
  const o = ((offset % period) + period) % period;
  const out: number[] = [];
  for (let x = o - period; x < W + period; x += period) out.push(x);
  return out;
}

/** SOL price ruler on the log-scale ground: the reference prices a trader reads the terrain by. */
const PRICE_TICKS = [250, 50, 10, 1] as const;
const INK_PILL = '#15122a';
const PILL_FONT = "Outfit, system-ui, -apple-system, 'Segoe UI', sans-serif";
/** Outfit 700 averages ~0.6em per glyph; close enough to size a pill without measuring the DOM. */
const pillWidth = (text: string, fontSize: number, padX: number) => text.length * fontSize * 0.6 + padX * 2;

/** The creature's `$TICKER` (its label's first segment), plus a short `$value` metric when it fits. */
function tickerPillText(c: WorldCreaturePlacement): string {
  const ticker = formatTicker(c.label.split(' · ')[0] ?? '');
  if (!ticker) return '';
  const metric = c.metric?.trim();
  return metric && metric.startsWith('$') && metric.length <= 9 ? `${ticker} · ${metric}` : ticker;
}

/** Top and bottom of a creature's art in its local viewBox units, so a pill can sit clear of it. */
function creatureExtent(name: CreatureKey): { top: number; bottom: number } {
  const [, minY = 0, , h = 0] = ART[name].viewBox.split(/\s+/).map(Number);
  return { top: minY, bottom: minY + h };
}

const SHAFT_HTML_CACHE = new Map<string, string>();
const SKYLINE_HTML_CACHE = new Map<string, string>();

// ---------------------------------------------------------------------------
// WorldScene
// ---------------------------------------------------------------------------

export function WorldScene(props: WorldSceneProps) {
  const {
    daily,
    eras,
    focusTs,
    spanDays = 300,
    desktop,
    paletteOverride,
    activeEraId,
    geckoPose = 'walk',
    geckoScale,
    geckoFacing = 1,
    distanceWalked,
    hatchProgress,
    scrollVelocity = 0,
    stormIntensity = 0,
    volumeNorm = 0.5,
    momentEffect = null,
    creatures,
    fossils,
    oneEraPerFrame = true,
    onInspectCreature,
    backProps,
    frontProps,
    ruleOverlays,
    showTodayFog = false,
    showPriceRuler = true,
    showWalkTrail,
    reducedMotion = false,
    className,
    ariaLabel,
  } = props;

  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const camRef = useRef<HTMLDivElement>(null);

  const vp = useMemo(
    () => buildViewport({ daily, focusTs, spanDays, desktop }),
    [daily, focusTs, spanDays, desktop],
  );
  const palette = useMemo(
    () => resolvePalette(focusTs, eras, paletteOverride),
    [focusTs, eras, paletteOverride],
  );
  const activeEra = useMemo(
    () => (activeEraId ? eras.find((e) => e.id === activeEraId) : undefined) ?? eraAt(focusTs, eras),
    [activeEraId, focusTs, eras],
  );

  const { W, H, yTop, yBot, sc, xAtTs, tsAtX, yAtTs } = vp;
  const viewBox = desktop ? '0 0 1600 900' : '0 0 900 1600';
  // Fixed reference scale for the slow sky layers, so camera zoom never slides the clouds.
  const refPxPerDay = W / 300;
  const camDays = focusTs / DAY_MS;

  // ---- camera shake: a one-shot when an impact lands (scrubbing past it forwards) --------------
  const lastImpact = useRef(0);
  useEffect(() => {
    const p = momentEffect?.kind === 'impact' ? momentEffect.progress : 0;
    const crossed = lastImpact.current < 0.45 && p >= 0.45;
    lastImpact.current = p;
    if (!crossed || reducedMotion) return;
    const amp = 14;
    const frames: Keyframe[] = [];
    for (let i = 0; i <= 12; i++) {
      const d = amp * Math.exp(-i / 4);
      const x = i === 12 ? 0 : (i % 2 ? -1 : 1) * d * (0.6 + 0.4 * Math.sin(i * 2.1));
      const y = i === 12 ? 0 : (i % 3 === 0 ? -1 : 1) * d * 0.6;
      frames.push({ transform: `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)` });
    }
    camRef.current?.animate(frames, { duration: 620, easing: 'linear' });
  }, [momentEffect, reducedMotion]);

  // ---- clouds: 0.05× parallax plus a slow CSS drift; the pattern repeats every 6 cells ---------
  const CLOUD_CELL = 520 * sc;
  const CLOUD_PERIOD_CELLS = 6;
  const cloudPeriod = CLOUD_CELL * CLOUD_PERIOD_CELLS;
  const cloudOffset = -camDays * refPxPerDay * PARALLAX.clouds;
  const cloudsHtml = useMemo(() => {
    if (!palette.cloud) return '';
    let html = '';
    for (let k = 0; k < CLOUD_PERIOD_CELLS; k++) {
      const h1 = cellHash(k, 0x21);
      const h2 = cellHash(k, 0x22);
      const h3 = cellHash(k, 0x23);
      html += wisp(
        k * CLOUD_CELL + h1 * CLOUD_CELL * 0.5,
        60 * sc + h2 * yTop * 0.42,
        (260 + h3 * 300) * sc,
        (24 + h1 * 20) * sc,
        palette.cloud,
        0.4 + h2 * 0.35,
      );
    }
    return html;
  }, [palette.cloud, CLOUD_CELL, sc, yTop]);

  // ---- far-layer furniture (skyline, smoke): periodic tiles at the far parallax -----------------
  const farOffset = -camDays * refPxPerDay * PARALLAX.far;
  const skylineHtml = useMemo(() => {
    if (!palette.skyline) return '';
    const key = `${W}:${yTop}:${sc}`;
    let html = SKYLINE_HTML_CACHE.get(key);
    if (!html) {
      html = skyline(createRng(0x40), 26, 0, W, yTop, sc);
      SKYLINE_HTML_CACHE.set(key, html);
    }
    return html;
  }, [palette.skyline, W, yTop, sc]);

  const shaftsHtml = useMemo(() => {
    if (!palette.shafts) return '';
    const key = `${W}:${H}:${sc}`;
    let html = SHAFT_HTML_CACHE.get(key);
    if (!html) {
      html = lightShafts(createRng(0x30), 'shared', 7, -W * 0.2, W * 1.2, H, sc);
      SHAFT_HTML_CACHE.set(key, html);
    }
    return html;
  }, [palette.shafts, W, H, sc]);

  // ---- the ground's world-pinned decor ----------------------------------------------------------
  const pebbles: ReactNode[] = [];
  for (const i of visibleCells(vp, 1, 7, 40)) {
    if (cellHash(i, 0x51) < 0.45) continue;
    const ts = (i + cellHash(i, 0x52)) * 7 * DAY_MS;
    const x = xAtTs(ts);
    if (x < -40 || x > W + 40) continue;
    const dep = (22 + cellHash(i, 0x53) * 240) * sc;
    const rx = (5 + cellHash(i, 0x54) * 16) * sc;
    const surface = dep < 60 * sc;
    pebbles.push(
      <ellipse
        key={i}
        cx={f1(x)}
        cy={f1(yAtTs(ts) + dep)}
        rx={f1(rx)}
        ry={f1(rx * 0.42)}
        fill={surface ? palette.ground[0] : INK}
        opacity={surface ? 0.3 : 0.12}
      />,
    );
  }

  const cracks: ReactNode[] = [];
  if (palette.cracks || palette.id === 'hadean') {
    for (const i of visibleCells(vp, 1, 45, 300)) {
      if (cellHash(i, 0x61) < 0.35) continue;
      const t0 = (i + cellHash(i, 0x62) * 0.5) * 45 * DAY_MS;
      const d0 = (30 + cellHash(i, 0x63) * 90) * sc;
      const step = (4 + cellHash(i, 0x64) * 3) * DAY_MS;
      const pts: string[] = [];
      for (let j = 0; j < 7; j++) {
        const ts = t0 + j * step;
        pts.push(`${f1(xAtTs(ts))},${f1(yAtTs(ts) + d0 + (j % 2 ? 14 : -6) * sc)}`);
      }
      const d = pts.join(' ');
      cracks.push(
        <g
          key={i}
          className={reducedMotion ? undefined : 'ws-crack'}
          style={reducedMotion ? undefined : { animationDelay: `${(-cellHash(i, 0x65) * 3).toFixed(2)}s` }}
        >
          <polyline points={d} fill="none" stroke="#ff6a2a" strokeWidth={12 * sc} strokeOpacity=".25" strokeLinejoin="round" />
          <polyline points={d} fill="none" stroke="#ffb347" strokeWidth={3.5 * sc} strokeLinejoin="round" />
        </g>,
      );
    }
  }

  // ---- foreground flora at 1.35×, anchored to world time, lushness from 24h volume --------------
  const flora: ReactNode[] = [];
  {
    const FLORA_CELL_DAYS = 150;
    const lush = 0.8 + 0.45 * clamp01(volumeNorm);
    const target = (H - yBot) * 1.3 * lush;
    for (const i of visibleCells(vp, PARALLAX.fore, FLORA_CELL_DAYS, 500)) {
      const ts = (i + 0.15 + 0.7 * cellHash(i, 0x71)) * FLORA_CELL_DAYS * DAY_MS;
      const x = layerXAtTs(vp, ts, PARALLAX.fore);
      if (x < -420 * sc || x > W + 420 * sc) continue;
      const cellEra = eraAt(ts, eras);
      const keys = (paletteOverride ?? (cellEra ? PALETTES[cellEra.id] : palette)).flora;
      if (keys.length === 0) continue;
      const key = keys[Math.floor(cellHash(i, 0x72) * keys.length) % keys.length];
      const s = Math.max(0.6, Math.min(2.2, target / assetHeight(key)));
      flora.push(
        <ArtSprite key={i} name={key} x={x} y={H + 6} scale={s} flipX={cellHash(i, 0x73) < 0.5} />,
      );
    }
  }

  // ---- one era per frame: only this chapter's cast, only what is on screen ---------------------
  const inEra = (eraId?: EraId) => !oneEraPerFrame || !eraId || !activeEra || eraId === activeEra.id;
  const groundCast: ReactNode[] = [];
  const midCast: ReactNode[] = [];
  const tickerPills: Array<{ id: string; text: string; x: number; top: number; bottom: number; ground: boolean }> = [];
  for (const c of creatures ?? []) {
    if (!inEra(c.eraId)) continue;
    const mid = c.depthPlane === 'mid' || c.depthPlane === 'far';
    const factor = mid ? PARALLAX.mid : 1;
    const x = mid ? layerXAtTs(vp, c.ts, factor) : xAtTs(c.ts);
    if (x < -VISIBLE_MARGIN || x > W + VISIBLE_MARGIN) continue;
    const y = mid ? parallaxRidgeY(vp, x, BANDS.mid) + 8 * sc : yAtTs(c.ts) - (c.dy ?? 0) * sc;
    const el = (
      <AnimatedCreature
        key={c.id}
        name={c.name}
        x={x}
        y={y}
        scale={c.scale * sc}
        flipX={c.flipX}
        depthPlane={c.depthPlane ?? 'ground'}
        phaseSeed={c.id}
        label={c.label}
        onInspect={onInspectCreature ? () => onInspectCreature(c) : undefined}
        reducedMotion={reducedMotion}
      />
    );
    (mid ? midCast : groundCast).push(el);
    const text = tickerPillText(c);
    if (text) {
      const ext = creatureExtent(c.name);
      const s = c.scale * sc;
      tickerPills.push({ id: c.id, text, x, top: y + ext.top * s, bottom: y + ext.bottom * s, ground: !mid });
    }
  }

  const fossilEls: ReactNode[] = [];
  for (const f of fossils ?? []) {
    if (!inEra(f.eraId)) continue;
    const x = xAtTs(f.ts);
    if (x < -VISIBLE_MARGIN || x > W + VISIBLE_MARGIN) continue;
    fossilEls.push(
      <g key={f.id}>
        {f.label && <title>{f.label}</title>}
        <ArtSprite
          name={f.kind}
          x={x}
          y={yAtTs(f.ts) + (f.depth ?? 60) * sc}
          scale={(f.scale ?? 1) * (desktop ? 1 : 1.2)}
          rotate={f.rotate ?? 0}
        />
      </g>,
    );
  }

  // ---- set pieces ---------------------------------------------------------------------------------
  const eraMoments = activeEra?.keyMoments ?? [];
  // A set piece only plays inside its own chapter (no Ice-age meteors).
  const effect =
    momentEffect &&
    (!oneEraPerFrame || !activeEra || (momentEffect.ts >= activeEra.startTs && momentEffect.ts < activeEra.endTs + DAY_MS))
      ? momentEffect
      : null;
  const impactP = effect?.kind === 'impact' ? effect.progress : -1;
  const summitP = effect?.kind === 'summit' ? effect.progress : -1;

  // Craters stay (cooled) once an impact has landed; flags stay once planted. This chapter only.
  const craters: ReactNode[] = [];
  const flags: ReactNode[] = [];
  for (const m of eraMoments) {
    const x = xAtTs(m.ts);
    if (x < -300 || x > W + 300) continue;
    const live = effect && effect.ts === m.ts;
    if (m.kind === 'impact' && (live ? impactP >= 0.5 : focusTs > m.ts)) {
      const bloom = live ? easeOut(seg(impactP, 0.5, 1)) : 1;
      const heat = live ? 1 - 0.55 * seg(impactP, 0.65, 1) : 0.45;
      craters.push(<Crater key={`cr-${m.ts}`} x={x} y={yAtTs(m.ts)} sc={sc} bloom={bloom} heat={heat} />);
    }
    if (m.kind === 'summit' && (live ? summitP >= 0.25 : focusTs >= m.ts)) {
      const fx = x + 86 * sc;
      const fy = yAtTs(tsAtX(fx));
      const pop = live ? spring(seg(summitP, 0.25, 0.62)) : 1;
      flags.push(
        <g key={`fl-${m.ts}`} transform={`translate(${f1(fx)} ${f1(fy)})`}>
          <g transform={`translate(0 ${f1((1 - Math.min(1, pop)) * -70 * sc)}) scale(${(Math.max(0.001, pop) * (desktop ? 1.1 : 1.3)).toFixed(3)})`}>
            <ArtSprite name="flag" shadow={34} />
          </g>
        </g>,
      );
    }
  }

  // Impact: meteor streak → flash → crater bloom (shake is the one-shot above).
  let meteorEl: ReactNode = null;
  let flashEl: ReactNode = null;
  if (impactP >= 0) {
    const ix = xAtTs(effect!.ts);
    const iy = yAtTs(effect!.ts);
    if (impactP < 0.47) {
      const e = easeIn(seg(impactP, 0, 0.45));
      const D = 1150 * sc * (1 - e);
      const hx = ix + 0.53 * D;
      const hy = iy - 0.85 * D;
      meteorEl = (
        <g>
          <circle cx={hx} cy={hy} r={(70 + 120 * e) * sc} fill="url(#origins-hot)" opacity={0.35 + 0.5 * e} />
          <Raw html={meteor(hx, hy, (380 + 260 * e) * sc, 122, (18 + 14 * e) * sc)} />
        </g>
      );
    }
    const fl = impactP < 0.42 || impactP > 0.62 ? 0 : impactP < 0.47 ? seg(impactP, 0.42, 0.47) : 1 - seg(impactP, 0.47, 0.62);
    if (fl > 0) {
      flashEl = (
        <g pointerEvents="none">
          <circle cx={ix} cy={iy} r={W * 0.9} fill="url(#origins-hot)" opacity={fl} />
          <rect width={W} height={H} fill="#fff6e0" opacity={0.85 * fl * fl} />
        </g>
      );
    }
  }

  // Summit: a warm golden flare over the gecko, and the camera cranes up a touch.
  const summitGlow = summitP >= 0 ? Math.sin(Math.PI * Math.min(1, summitP * 1.4)) * 0.6 + 0.35 * seg(summitP, 0.3, 1) : 0;
  const crane = summitP >= 0 ? 30 * sc * Math.sin(Math.PI * clamp01(summitP)) : 0;

  // ---- the gecko ---------------------------------------------------------------------------------
  const gx = xAtTs(focusTs);
  const gy = yAtTs(focusTs);
  const slope = slopeAngleDeg(focusTs, yAtTs, xAtTs);
  const pose = geckoPose;
  const hatchP = effect?.kind === 'hatch' ? effect.progress : (hatchProgress ?? 1);
  const gScale = geckoScale ?? (desktop ? 1.3 : 1.75);
  const walked = distanceWalked ?? (focusTs / DAY_MS) * refPxPerDay;

  // ---- SOL price ruler: faint log-price reference lines, ink tags at the right margin -------------
  const priceRuler: ReactNode[] = [];
  for (const p of showPriceRuler ? PRICE_TICKS : []) {
    const lp = Math.log(p);
    if (lp < vp.lo || lp > vp.hi) continue; // priceToY clamps, so an off-range price would pile up
    const y = vp.yForPrice(p);
    if (y < yTop - 30 || y > yBot + 10) continue;
    const label = `$${p}`;
    const fs = 12 * sc;
    const ph = 20 * sc;
    const pw = pillWidth(label, fs, 8 * sc);
    const px = W - 20 * sc - pw;
    priceRuler.push(
      <g key={p}>
        <line x1={0} x2={f1(px - 8 * sc)} y1={f1(y)} y2={f1(y)} stroke="#fff" opacity="0.11" strokeWidth={1.5 * sc} strokeDasharray="4 8" />
        <rect x={f1(px)} y={f1(y - ph / 2)} width={f1(pw)} height={f1(ph)} rx={f1(ph / 2)} fill={INK_PILL} opacity="0.58" />
        <text
          x={f1(px + pw / 2)}
          y={f1(y)}
          dy="0.35em"
          textAnchor="middle"
          fill="#fff"
          fontFamily={PILL_FONT}
          fontWeight={600}
          fontSize={f1(fs)}
          style={{ fontVariantNumeric: 'tabular-nums' }}
        >
          {label}
        </text>
      </g>,
    );
  }

  // ---- Show-the-rules overlays -------------------------------------------------------------------
  const overlays = ruleOverlays?.enabled ? ruleOverlays.overlays : undefined;
  const athPath = overlays ? priceLine(overlays.ath, daily, vp) : '';
  const halfAthPath = overlays ? priceLine(overlays.halfAth, daily, vp) : '';
  const bandRect = (runs: Array<[number, number]>, color: string, keyPrefix: string): ReactNode[] =>
    runs.map(([s, e], i) => {
      const x0 = xAtTs(daily[s].ts);
      const x1 = xAtTs(daily[e].ts);
      if (x1 < -40 || x0 > W + 40) return null;
      return <rect key={`${keyPrefix}-${i}`} x={x0} y={0} width={Math.max(2, x1 - x0)} height={H} fill={color} opacity={0.11} />;
    });

  const latestTs = daily.length ? daily[daily.length - 1].ts : Number.POSITIVE_INFINITY;
  const showFog = showTodayFog && vp.t1 > latestTs;

  // ---- particle layers ------------------------------------------------------------------------------
  const storm = clamp01(stormIntensity);
  const underwater = palette.particles === 'bubbles';
  let weatherMode: ParticleMode = 'none';
  let weatherIntensity = 0.5;
  if (storm > 0.6 && !underwater) {
    weatherMode = 'storm';
    weatherIntensity = storm;
  } else if (underwater) {
    weatherMode = 'bubbles';
    weatherIntensity = 0.35 + 0.65 * clamp01(volumeNorm);
  } else if (palette.particles === 'snow') {
    weatherMode = 'snow';
    weatherIntensity = 0.3 + 0.7 * storm;
  } else if (palette.particles === 'embers') {
    weatherMode = 'embers';
  } else if (palette.cracks || palette.id === 'hadean') {
    weatherMode = 'lava';
  }
  const pxVelocity = scrollVelocity;

  return (
    <div
      className={`origins-scene${className ? ` ${className}` : ''}`}
      role="group"
      aria-label={ariaLabel ?? 'Solana’s ground, drawn from its real price'}
    >
      <div className="origins-scene-cam" ref={camRef}>
        {/* 1 · sky -------------------------------------------------------------------------------- */}
        <svg className="origins-scene-layer" viewBox={viewBox} preserveAspectRatio="xMidYMax slice" aria-hidden>
          <defs dangerouslySetInnerHTML={{ __html: DEF_SUN }} />
          <defs>
            <linearGradient id={`origins-sky-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={palette.sky[0]} />
              <stop offset=".55" stopColor={palette.sky[1]} />
              <stop offset=".95" stopColor={palette.sky[2]} />
            </linearGradient>
            <radialGradient id={`origins-glow-${uid}`}>
              <stop offset="0" stopColor={palette.glow} stopOpacity=".85" />
              <stop offset="1" stopColor={palette.glow} stopOpacity="0" />
            </radialGradient>
          </defs>
          <rect width={W} height={H} fill={`url(#origins-sky-${uid})`} />
          <ellipse cx={W / 2} cy={yTop - 20 * sc} rx={W * 0.75} ry={H * 0.22} fill={`url(#origins-glow-${uid})`} opacity=".7" />
          {palette.sun && (
            <g transform={`translate(${f1(W * 0.24)} ${f1(yTop - 70 * sc)})`}>
              <circle r={200 * sc} fill="url(#origins-sun)" className={reducedMotion ? undefined : 'ws-sun-halo'} />
              <circle r={46 * sc} fill="#fffdf0" />
            </g>
          )}
        </svg>

        {/* 2 · stars ------------------------------------------------------------------------------ */}
        {palette.particles === 'stars' && (
          <ParticleCanvas mode="stars" intensity={0.5} scrollVelocity={pxVelocity} reducedMotion={reducedMotion} />
        )}

        {/* 3 · the world ------------------------------------------------------------------------- */}
        <svg className="origins-scene-layer" viewBox={viewBox} preserveAspectRatio="xMidYMax slice" aria-hidden={!onInspectCreature}>
          <ArtSharedDefs />
          <defs dangerouslySetInnerHTML={{ __html: DEF_HOT + DEF_SUN + DEF_SOFT + DEF_METEOR_TRAIL + DEF_SEAM + DEF_VIGNETTE }} />
          <defs>
            <linearGradient id={`origins-haze-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={palette.sky[2]} stopOpacity="0" />
              <stop offset=".65" stopColor={palette.sky[2]} stopOpacity=".75" />
              <stop offset="1" stopColor={palette.sky[2]} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* clouds (0.05×) + drift */}
          {cloudsHtml && (
            <g transform={`translate(${f1((((cloudOffset % cloudPeriod) + cloudPeriod) % cloudPeriod) - cloudPeriod)} 0)`}>
              <g
                className={reducedMotion ? undefined : 'ws-drift'}
                style={reducedMotion ? undefined : ({ '--ws-drift': `${(-cloudPeriod).toFixed(0)}px` } as CSSProperties)}
              >
                {[0, 1, 2].map((k) => (
                  <g key={k} transform={`translate(${f1(k * cloudPeriod)} 0)`}>
                    <Raw html={cloudsHtml} />
                  </g>
                ))}
              </g>
            </g>
          )}

          {/* underwater light shafts, swaying */}
          {shaftsHtml && <Raw html={shaftsHtml} className={reducedMotion ? undefined : 'ws-shafts'} />}

          {/* far layer (0.15×): skyline, far ridge, smoke */}
          {skylineHtml &&
            tileOffsets(farOffset, W, W).map((x) => (
              <g key={`sk-${x.toFixed(0)}`} transform={`translate(${f1(x)} 0)`}>
                <Raw html={skylineHtml} />
              </g>
            ))}
          <path d={parallaxMountainPath(vp, BANDS.far)} fill={palette.far} />
          <rect x="0" y={yTop - 260 * sc} width={W} height={300 * sc} fill={`url(#origins-haze-${uid})`} opacity=".55" pointerEvents="none" />
          {palette.smoke &&
            tileOffsets(farOffset, W * 0.9, W).map((x, i) => (
              <g key={`sm-${i}`} transform={`translate(${f1(x + W * 0.2)} ${f1(yTop + 10 * sc)})`}>
                <g className={reducedMotion ? undefined : 'ws-smoke'} style={{ animationDelay: `${-i * 2.3}s` }}>
                  <Raw html={plume(0, 0, sc, palette.smoke!)} />
                </g>
              </g>
            ))}

          {/* mid layer (0.35×): mid ridge, then giants in the hazy middle distance */}
          <path d={parallaxMountainPath(vp, BANDS.mid)} fill={palette.mid} />
          {midCast}
          <rect x="0" y={yTop - 120 * sc} width={W} height={170 * sc} fill={`url(#origins-haze-${uid})`} opacity=".35" pointerEvents="none" />

          <g transform={crane ? `translate(0 ${f1(crane)})` : undefined}>
            {backProps}

            {/* the real ground: 5 strata from real log-scale prices */}
            {STRATA_OFFSETS.map((dy, i) => (
              <path key={i} d={ridgeAt(vp, dy * sc, H + 80)} fill={palette.ground[i]} />
            ))}
            {pebbles}
            {cracks}
            {fossilEls}
            {craters}

            {priceRuler.length > 0 && <g pointerEvents="none">{priceRuler}</g>}

            {/* Show-the-rules thresholds */}
            {athPath && <path d={athPath} fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth={2.5} strokeDasharray="9 5" />}
            {halfAthPath && <path d={halfAthPath} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth={2} strokeDasharray="2 7" />}
            {overlays && bandRect(markerRuns(overlays.crashMarkers), RULE_COLORS.crash, 'crash')}
            {overlays && bandRect(markerRuns(overlays.cambrianMarkers), RULE_COLORS.surge, 'surge')}
            {overlays && bandRect(markerRuns(overlays.volMarkers), RULE_COLORS.storm, 'storm')}

            {showWalkTrail && <WalkTrail vp={vp} trail={showWalkTrail} />}

            {frontProps}
            {flags}
            {meteorEl}
            {groundCast}

            {/* Today's fog is atmosphere, never a tap target: creatures behind it stay tappable. */}
            {showFog && (
              <g pointerEvents="none">
                <Raw html={fogEdge(`today-${uid}`, xAtTs(latestTs), W - xAtTs(latestTs), H)} />
              </g>
            )}

            {summitGlow > 0 && (
              <circle cx={gx} cy={gy - 60 * sc} r={340 * sc} fill="url(#origins-sun)" opacity={summitGlow} pointerEvents="none" />
            )}

            {pose !== 'none' && (
              <RiggedGecko
                x={gx}
                y={gy}
                scale={gScale}
                slopeDeg={pose === 'hatch' ? 0 : slope}
                facing={geckoFacing}
                distanceWalked={walked / gScale}
                pose={pose}
                hatchProgress={hatchP}
                reducedMotion={reducedMotion}
              />
            )}

            {flora}
          </g>

          {/* $TICKER pills: the creature IS the token. Above its art (below it when the top would clip
              into the HUD), and never a tap target, so a tap still lands on the creature. */}
          {tickerPills.length > 0 && (
            <g pointerEvents="none">
              {tickerPills.map((t) => {
                const fs = 14 * sc;
                const ph = 24 * sc;
                const pw = pillWidth(t.text, fs, 10 * sc);
                const gap = 8 * sc;
                const lift = t.ground ? crane : 0;
                const above = t.top + lift - gap - ph;
                const py = above >= 84 * sc ? above : t.bottom + lift + gap;
                const px = Math.max(12 * sc, Math.min(W - 12 * sc - pw, t.x - pw / 2));
                return (
                  <g key={`pill-${t.id}`}>
                    <rect
                      x={f1(px)}
                      y={f1(py)}
                      width={f1(pw)}
                      height={f1(ph)}
                      rx={f1(ph / 2)}
                      fill={INK_PILL}
                      fillOpacity="0.78"
                      stroke="#fff"
                      strokeOpacity="0.22"
                      strokeWidth={1}
                    />
                    <text
                      x={f1(px + pw / 2)}
                      y={f1(py + ph / 2)}
                      dy="0.35em"
                      textAnchor="middle"
                      fill="#fff"
                      fontFamily={PILL_FONT}
                      fontWeight={700}
                      fontSize={f1(fs)}
                      style={{ fontVariantNumeric: 'tabular-nums' }}
                    >
                      {t.text}
                    </text>
                  </g>
                );
              })}
            </g>
          )}

          <rect width={W} height={H} fill="url(#origins-vig)" pointerEvents="none" />
          {flashEl}
        </svg>

        {/* 4 · weather + grain -------------------------------------------------------------------- */}
        <ParticleCanvas
          mode={weatherMode}
          intensity={weatherIntensity}
          scrollVelocity={pxVelocity}
          reducedMotion={reducedMotion}
          showGrain={!reducedMotion}
        />
      </div>
    </div>
  );
}

function Crater({ x, y, sc, bloom, heat }: { x: number; y: number; sc: number; bloom: number; heat: number }) {
  const r = 120 * sc * (0.3 + 0.7 * bloom);
  return (
    <g pointerEvents="none">
      <circle cx={x} cy={y} r={r * 2.2} fill="url(#origins-hot)" opacity={0.85 * heat} />
      <ellipse cx={x} cy={y + 6 * sc} rx={r} ry={r * 0.22} fill={INK} opacity={0.55} />
      <ellipse cx={x} cy={y + 4 * sc} rx={r * 0.86} ry={r * 0.16} fill="none" stroke="#ffb347" strokeWidth={4 * sc} opacity={0.4 + 0.6 * heat} />
      <ellipse cx={x} cy={y + 6 * sc} rx={r * 0.5} ry={r * 0.08} fill="#fff1b0" opacity={0.7 * heat} />
    </g>
  );
}

function WalkTrail({ vp, trail }: { vp: TerrainViewport; trail: { fromTs: number; toTs: number } }) {
  const { W, sc, tsAtX, xAtTs, yAtTs } = vp;
  const a = Math.max(trail.fromTs, tsAtX(0));
  const b = Math.min(trail.toTs, tsAtX(W));
  if (b <= a) return null;
  const N = 70;
  let d = '';
  for (let k = 0; k <= N; k++) {
    const ts = a + ((b - a) * k) / N;
    d += `${d ? ' L' : 'M'}${xAtTs(ts).toFixed(1)},${(yAtTs(ts) - 5 * sc).toFixed(1)}`;
  }
  return (
    <path
      d={d}
      fill="none"
      stroke="#fff"
      strokeOpacity=".8"
      strokeWidth={6 * sc}
      strokeDasharray={`1 ${17 * sc}`}
      strokeLinecap="round"
    />
  );
}
