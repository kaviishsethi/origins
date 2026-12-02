// Layer 1A · Token Launchpads & DEXs (/lab?biome=launchpads): five Solana venues on terraces of cooled
// lava, ordered left to right by live 24 h swaps (the real usage story first) and joined by a glowing
// stepping-stone trail. The rigged gecko walks between them (click a venue or the dock, ←/→, A/D, 1–5);
// the lens re-lights every venue's beam for 24 h usage or Day-30 survival. When the gecko arrives, that
// venue's Data Board opens over the world: a conclusion built from its live numbers, the 24 h usage
// strip, then sustained 30-day survival (the countable 60-egg cohort, ±95% bars, an honest caveat) beside
// switchable views of real pools, launch waves and all five venues compared.

import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { CohortDecayWave, DexId, DexSurvivalReport, DexUsage24h, ExtinctionLabData, GraduationBridge } from '../../../shared/types.ts';
import { ArtSharedDefs, ArtSprite } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas, type GeckoPose } from '../anim/index.ts';
import { Attribution } from '../components/Attribution.tsx';
import { exportExtinctionLabPng } from '../export/mediaCards.ts';
import { ExternalLinkIcon } from '../ui/icons.tsx';
import { formatTicker } from '../world/cryptoMeta.ts';
import { ATMOSPHERE_DEFS, cracks, createRng, filmFinish, plume } from '../world/atmosphere.ts';
import { PALETTES } from '../world/palettes.ts';
import { fmtCompactUsd, fmtDateStr } from '../world/terrain.ts';
import { Moon, SkyLayer, delay, ridgeBand, ridgeFn } from './BiomeBackdrop.tsx';
import { ArrowLeftIcon, ArrowRightIcon, ICONS, LabIcon } from './LabIcon.tsx';
import { checkpoint, cohortWindow, dexConclusion, fmtCount, fmtTurnover, margin, pct0, rankByUsage, turnover } from './labData.ts';
import { Kpi } from './RwaBiome.tsx';
import { embedSnippet, saveLabel, useCopy, useSave } from './share.ts';
import type { Resource } from './useExtinctionLab.ts';
import {
  BoardReopen,
  DataBoard,
  WalkingGecko,
  activateOnKey,
  buildTerrain,
  cameraTransform,
  groundBand,
  surfaceCap,
  useDataBoard,
  useElementSize,
  useWorldKeys,
} from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);
const PAL = PALETTES.asteroid;

type Lens = 'survival' | 'activity';

/** Each venue's ground colour and how its terrace is dressed (master art only). */
const HABITAT: Record<DexId, { accent: string; place: string }> = {
  meteora: { accent: '#2fbf7a', place: 'emerald thermal ledge' },
  orca: { accent: '#25a6c0', place: 'deep teal lagoon' },
  'pump-fun': { accent: '#ff7a3a', place: 'volcanic nest craters' },
  raydium: { accent: '#4a8ee0', place: 'coastal ridge' },
  pumpswap: { accent: '#ff5a5a', place: 'ember reef' },
};

/** Terrace heights by rank: the busiest venue stands on the highest ledge. 0 = top of the band. */
const HEIGHTS = [0, 0.82, 0.38, 0.68, 0.24];

export function HatcheryWorld({
  lab,
  split,
  reducedMotion,
  keysEnabled,
  onMap,
  onFirstCities,
  onDispatch,
}: {
  lab: Resource<ExtinctionLabData>;
  split: boolean;
  reducedMotion: boolean;
  keysEnabled: boolean;
  onMap: () => void;
  onFirstCities: () => void;
  onDispatch: () => void;
}) {
  const data = lab.data;
  const ranked = useMemo(() => (data ? rankByUsage(data) : []), [data]);
  const names = useMemo(() => ranked.map((d) => d.name), [ranked]);
  const [index, setIndex] = useState(0);
  const [lens, setLens] = useState<Lens>('activity');
  const [view, setView] = useState<SideView>('pools');
  const board = useDataBoard(reducedMotion);

  /** From the world, walk and open on arrival; inside the board, turn the page. */
  const go = (i: number) => {
    const j = Math.max(0, Math.min(ranked.length - 1, i));
    if (j === index) {
      if (!board.open) board.show();
      return;
    }
    if (!board.open) board.arm();
    setIndex(j);
  };
  /** Put the board away so the reader watches the gecko walk there; it reopens on arrival. */
  const walkTo = (i: number) => {
    if (i === index) return;
    board.close();
    board.arm();
    setIndex(i);
  };
  useWorldKeys(keysEnabled && ranked.length > 0, ranked.length, index, go, board.open ? board.close : onMap);

  const d = ranked[index] ?? null;

  return (
    <div className={`lab-world lab-world-hatchery${split ? ' is-split' : ''}${board.open ? ' is-reading' : ''}`}>
      <HatcheryStage ranked={ranked} index={index} onPick={go} lens={lens} split={split} reducedMotion={reducedMotion} onArrive={board.arrive} />

      <header className="lab-world-head">
        <div className="lab-world-nav">
          <button type="button" className="origins-pill origins-pill-sm lab-back lab-arrowed" onClick={onMap}>
            <ArrowLeftIcon />
            World Map
          </button>
          <button type="button" className="origins-pill origins-pill-sm lab-arrowed" onClick={onFirstCities}>
            RWAs vs. Wall Street
            <ArrowRightIcon />
          </button>
        </div>
        <p className="lab-eyebrow">5 Solana venues · live CoinGecko data</p>
        <h1 className="lab-world-title">Token Launchpads & DEXs</h1>
      </header>

      {!board.open && (
        <div className="lab-world-hud" role="group" aria-label="Venues">
          {d && <BoardReopen name={d.name} onOpen={board.show} />}
          {!data && !lab.loading && (
            <div className="lab-state lab-hud-state" role="alert">
              <p>{lab.error ?? 'The venues are still warming up.'}</p>
              <button type="button" className="origins-btn origins-btn-primary" onClick={lab.retry}>
                Try again
              </button>
            </div>
          )}
          {!data && lab.loading && (
            <p className="lab-hud-state lab-muted" role="status">
              Reading 24h swaps and sampling 300 launches across five venues…
            </p>
          )}
          {ranked.length > 0 && (
            <div className="lab-hud-row">
              <LensToggle lens={lens} onLens={setLens} />
              {split ? (
                <div className="lab-steppers">
                  <button type="button" className="origins-icon-btn" aria-label="Previous venue" disabled={index === 0} onClick={() => go(index - 1)}>
                    <ArrowLeftIcon />
                  </button>
                  <button type="button" className="origins-icon-btn" aria-label="Next venue" disabled={index === ranked.length - 1} onClick={() => go(index + 1)}>
                    <ArrowRightIcon />
                  </button>
                </div>
              ) : (
                <HabitatDock ranked={ranked} index={index} onPick={go} lens={lens} />
              )}
            </div>
          )}
        </div>
      )}

      {board.open && data && d && (
        <DataBoard index={index} names={names} kicker={d.habitatTag} title={d.name} accent={HABITAT[d.dexId].accent} onStep={go} onClose={board.close} onMap={onMap}>
          <DexBoard key={d.dexId} d={d} lab={data} ranked={ranked} view={view} onView={setView} onWalk={walkTo} onDispatch={onDispatch} />
        </DataBoard>
      )}
    </div>
  );
}

// --- The stage --------------------------------------------------------------------------------

/** Rig-space reach from the gecko's feet to its tail tip (tail path tip ≈ -114, plus pose squash headroom). */
const GECKO_TAIL = 126;
/** Minimum on-screen gap between the gecko's tail tip and the stage's left edge at stop 0. */
const EDGE_PAD = 24;
/** The camera's push-in on the active stop. */
const LANDING_ZOOM = 1.05;

function lensValue(d: DexSurvivalReport, lens: Lens, maxSwaps: number): number {
  if (lens === 'survival') return Math.max(0, Math.min(1, d.day30RatePct / 100));
  return maxSwaps > 0 ? (d.usage24h?.swaps24h ?? 0) / maxSwaps : 0;
}

function lensLabel(d: DexSurvivalReport, lens: Lens): [string, string] {
  return lens === 'survival' ? [pct0(d.day30RatePct), 'at day 30'] : [d.usage24h ? fmtCount(d.usage24h.swaps24h) : '—', 'swaps 24h'];
}

function HatcheryStage({
  ranked,
  index,
  onPick,
  lens,
  split,
  reducedMotion,
  onArrive,
}: {
  ranked: DexSurvivalReport[];
  index: number;
  onPick: (i: number) => void;
  lens: Lens;
  split: boolean;
  reducedMotion: boolean;
  onArrive: () => void;
}) {
  const [ref, { w, h }] = useElementSize<HTMLDivElement>();
  const n = ranked.length;

  const geo = useMemo(() => {
    if (!w || !h || n === 0) return null;
    // The world fills the screen; the right margin mirrors the left plus room for the camera's 5% push-in.
    const openR = w;
    const minGap = split ? 170 : 150;
    const layout = (mL: number) => {
      const mR = split ? 72 : mL + w * 0.03;
      const wW = Math.max(openR, mL + mR + (n - 1) * minGap);
      const g = n > 1 ? (wW - mL - mR) / (n - 1) : 0;
      const kk = Math.max(0.34, Math.min(0.95, g / 300, h / 920));
      return { worldW: wW, gap: g, k: kk, flat: g * 0.29, geckoScale: Math.max(0.4, Math.min(0.8, kk * 0.85)) };
    };
    // Stop 0 lands with the camera anchored on it (tx >= 0 there), so on screen the gecko's tail tip sits at
    // marginL - zoom * (flat + GECKO_TAIL * scale). Raise marginL until that clears EDGE_PAD; a wider margin
    // only shrinks gap, flat and scale, so one pass sized on the base layout is conservative.
    const baseL = split ? 84 : Math.max(90, openR * 0.07);
    const base = layout(baseL);
    const marginL = Math.max(baseL, LANDING_ZOOM * (base.flat + GECKO_TAIL * base.geckoScale) + EDGE_PAD);
    const { worldW, gap, k, flat, geckoScale } = layout(marginL);
    // Terraces live in the lower part of the frame: the tallest beam's badge stays under the title block
    // (≈250 px on desktop), and the lowest terrace clears the milestone HUD at the bottom.
    const top = split ? h * 0.66 : Math.max(h * 0.56, 420);
    const bottom = split ? h * 0.82 : Math.max(top + 50, Math.min(h - 215, top + h * 0.2));
    const stops: Array<[number, number]> = ranked.map((_, i) => [marginL + i * gap, top + HEIGHTS[i % HEIGHTS.length] * (bottom - top)]);
    // The gecko stops on each terrace's left edge; every habitat's creatures and foliage sit right of
    // centre (HabitatArt), so its nose stays ~45–60 px clear of them instead of standing in the fern.
    const terrain = buildTerrain(stops, flat, 30 * k, stops.map(([x]) => x - flat));
    const beamMax = split ? h * 0.1 : Math.min(130, h * 0.14);
    const rng = createRng(4711);
    const veins = cracks(rng, Math.max(2, Math.round(worldW / 420)), -w * 0.2, worldW + w * 0.2, terrain.profile, k);
    const far = ridgeFn(h * 0.5, 30 * k, 1.3);
    const mid = ridgeFn(h * 0.58, 24 * k, 2.9);
    return { openR, worldW, gap, stops, k, flat, geckoScale, terrain, beamMax, veins, far, mid };
  }, [w, h, n, split, ranked]);

  const maxSwaps = Math.max(0, ...ranked.map((d) => d.usage24h?.swaps24h ?? 0));
  const leader = 0;
  const lowest = n - 1;
  const arrivePose = (i: number): GeckoPose => (i === leader ? 'cheer' : i === lowest ? 'startled' : 'walk');

  // On a phone the viewport is narrower than a long walk, so the camera follows the gecko's live feet
  // (written straight to the DOM before each paint) instead of easing ahead of it to the destination.
  const follow = split && !reducedMotion;
  const camRef = useRef<SVGGElement>(null);
  const farRef = useRef<SVGGElement>(null);
  const shot = (ax: number, ay: number) => {
    const tx = geo && split ? Math.max(w - geo.worldW, Math.min(0, w / 2 - ax)) : geo ? (geo.openR / 2 - ax) * 0.08 : 0;
    return { cam: cameraTransform(tx, 0, ax, ay, reducedMotion ? 1 : LANDING_ZOOM), far: `translateX(${f1(tx * 0.3)}px)` };
  };
  const shotRef = useRef(shot);
  shotRef.current = shot;
  const feetRef = useRef<[number, number] | null>(null);
  const followRef = useRef(follow);
  followRef.current = follow;
  const aim = () => {
    const feet = feetRef.current;
    if (!followRef.current || !feet || !camRef.current || !farRef.current) return;
    const s = shotRef.current(feet[0], feet[1]);
    camRef.current.style.transform = s.cam;
    farRef.current.style.transform = s.far;
  };
  const onStep = (x: number, y: number) => {
    feetRef.current = [x, y];
    aim();
  };
  // Entering follow mode or a resized stage re-aims on the gecko's last feet (React just dropped the style).
  useLayoutEffect(aim, [follow, geo]);
  const still = geo && !follow ? shot(...(geo.stops[index] ?? [0, 0])) : null;

  return (
    <div ref={ref} className={`lab-stage${reducedMotion ? ' is-still' : ''}${follow ? ' is-follow' : ''}`}>
      {geo && (
        <svg className="lab-stage-svg" viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
          <g dangerouslySetInnerHTML={{ __html: ATMOSPHERE_DEFS }} />
          <ArtSharedDefs />
          <defs>
            <linearGradient id="hx-beam-survival" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="#14f195" stopOpacity=".85" />
              <stop offset="1" stopColor="#14f195" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="hx-beam-activity" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="#ffb347" stopOpacity=".9" />
              <stop offset="1" stopColor="#ff6a2a" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="hx-aura">
              <stop offset="0" stopColor="#fff1b0" stopOpacity=".7" />
              <stop offset="1" stopColor="#ff8a3a" stopOpacity="0" />
            </radialGradient>
          </defs>
          <SkyLayer id="hx" pal={PAL} w={w} h={h} horizon={h * 0.5} starCount={split ? 40 : 80} />
          <Moon id="hx" cx={split ? w * 0.82 : geo.openR * 0.62} cy={h * (split ? 0.3 : 0.17)} r={Math.min(62, h * 0.07)} kind="lava" />

          <g ref={farRef} className="lab-cam" style={still ? { transform: still.far } : undefined}>
            <path d={ridgeBand(geo.far, -w, geo.worldW + w, h)} fill={PAL.far} />
            {PAL.smoke && <g className="lab-bd-plume" dangerouslySetInnerHTML={{ __html: plume(geo.worldW * 0.86, h * 0.5, Math.max(0.6, geo.k * 1.4), PAL.smoke) }} />}
            <path d={ridgeBand(geo.mid, -w, geo.worldW + w, h)} fill={PAL.mid} />
          </g>

          <g ref={camRef} className="lab-cam" style={still ? { transform: still.cam } : undefined}>
            {PAL.ground.map((c, i) => (
              <path key={i} d={groundBand(geo.terrain.profile, -w, geo.worldW + w, h + 60, [0, 10, 56, 130, 230][i] * geo.k)} fill={c} />
            ))}
            <g className="lab-bd-cracks" dangerouslySetInnerHTML={{ __html: geo.veins }} />
            {geo.terrain.valleys.map(([vx, vy], i) => (
              <g key={i} className="lab-hx-lava" style={delay(i * 0.7)}>
                <ellipse cx={vx} cy={vy + 2} rx={geo.gap * 0.14} ry={9 * geo.k} fill="#ff6a2a" />
                <ellipse cx={vx} cy={vy + 1} rx={geo.gap * 0.07} ry={4 * geo.k} fill="#fff1b0" />
              </g>
            ))}
            <Trail terrain={geo.terrain} k={geo.k} />
            {geo.stops.map(([x, y], i) => (
              <StonePad key={i} x={x - geo.flat} y={y} k={geo.k} />
            ))}
            {ranked.map((d, i) => {
              const [x, y] = geo.stops[i];
              const v = lensValue(d, lens, maxSwaps);
              const [value, label] = lensLabel(d, lens);
              return (
                <Habitat
                  key={d.dexId}
                  d={d}
                  rank={i + 1}
                  x={x}
                  y={y}
                  k={geo.k}
                  flat={geo.flat}
                  profile={geo.terrain.profile}
                  beamMax={geo.beamMax}
                  v={v}
                  lens={lens}
                  value={value}
                  valueLabel={label}
                  active={i === index}
                  reducedMotion={reducedMotion}
                  onPick={() => onPick(i)}
                />
              );
            })}
            <WalkingGecko terrain={geo.terrain} index={index} arrivePose={arrivePose} scale={geo.geckoScale} reducedMotion={reducedMotion} onStep={onStep} onArrive={onArrive} />
          </g>
          <g pointerEvents="none" dangerouslySetInnerHTML={{ __html: filmFinish(w, h, true, false) }} />
        </svg>
      )}
      <ParticleCanvas mode="embers" intensity={0.8} scrollVelocity={0} reducedMotion={reducedMotion} showGrain />
    </div>
  );
}

/** A warm flat stone where the gecko stops, with a dark ink rim, so it reads against any ledge. */
function StonePad({ x, y, k }: { x: number; y: number; k: number }) {
  const s = Math.max(0.6, k);
  return (
    <g className="lab-hx-pad" aria-hidden>
      <ellipse cx={f1(x)} cy={f1(y + 4 * s)} rx={f1(40 * s)} ry={f1(8 * s)} fill="#0b0a24" opacity=".34" />
      <ellipse cx={f1(x)} cy={f1(y + 1.5 * s)} rx={f1(34 * s)} ry={f1(6.5 * s)} fill="#c9a77a" />
      <ellipse cx={f1(x - 6 * s)} cy={f1(y + 0.2 * s)} rx={f1(20 * s)} ry={f1(2.6 * s)} fill="#f0d9a8" opacity=".7" />
    </g>
  );
}

/** Glowing stepping stones along the walkable line. */
function Trail({ terrain, k }: { terrain: ReturnType<typeof buildTerrain>; k: number }) {
  const stones: Array<[number, number]> = [];
  const step = 26 * Math.max(0.7, k);
  let next = 0;
  terrain.pts.forEach(([x, y], i) => {
    if (terrain.cum[i] >= next) {
      stones.push([x, y]);
      next += step;
    }
  });
  return (
    <g className="lab-hx-trail" aria-hidden>
      {stones.map(([x, y], i) => (
        <ellipse key={i} cx={f1(x)} cy={f1(y + 3)} rx={f1(7 * Math.max(0.7, k))} ry={f1(2.6 * Math.max(0.7, k))} style={delay(i * 0.18)} />
      ))}
    </g>
  );
}

let measureCtx: CanvasRenderingContext2D | null | undefined;
let fontFamily = '';
/** A label's rendered width in px (the badge's own font), with a generous estimate as the fallback. */
function textW(text: string, weight: number, size: number): number {
  if (measureCtx === undefined && typeof document !== 'undefined') {
    measureCtx = document.createElement('canvas').getContext('2d');
    fontFamily = getComputedStyle(document.documentElement).getPropertyValue('--font').trim() || 'system-ui, sans-serif';
  }
  const estimate = text.length * size * 0.62;
  if (!measureCtx) return estimate;
  measureCtx.font = `${weight} ${size}px ${fontFamily}`;
  // A font string the canvas rejects leaves its old font in place: never trust that width.
  return measureCtx.font.includes(`${size}px`) ? measureCtx.measureText(text).width : estimate;
}

function Habitat({
  d,
  rank,
  x,
  y,
  k,
  flat,
  profile,
  beamMax,
  v,
  lens,
  value,
  valueLabel,
  active,
  reducedMotion,
  onPick,
}: {
  d: DexSurvivalReport;
  rank: number;
  x: number;
  y: number;
  k: number;
  flat: number;
  profile: (x: number) => number;
  beamMax: number;
  v: number;
  lens: Lens;
  value: string;
  valueLabel: string;
  active: boolean;
  reducedMotion: boolean;
  onPick: () => void;
}) {
  const hab = HABITAT[d.dexId];
  const beamW = 22 * k;
  const by = y - beamMax * v - 26;
  const name = d.name;
  // Sized to the active lens's own text (canvas-measured in the badge's fonts) plus 16 px a side.
  const badgeW = Math.ceil(Math.max(textW(`${value} `, 800, 15) + textW(valueLabel, 600, 11), textW(`${rank} · ${name}`, 700, 12)) + 32);
  return (
    <g
      className={`lab-hab${active ? ' is-active' : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={active}
      aria-label={`${rank}. ${d.name}: ${pct0(d.day30RatePct)} still trading at day 30${d.usage24h ? `, ${fmtCount(d.usage24h.swaps24h)} swaps in 24 hours` : ''}`}
      onClick={onPick}
      onKeyDown={activateOnKey(onPick)}
      style={{ ['--hab' as string]: hab.accent }}
    >
      {/* Hit area: the whole terrace and the air above it. */}
      <rect x={x - flat} y={by - 30} width={flat * 2} height={y - by + 60} fill="transparent" />
      <ellipse className="lab-hab-ring" cx={x} cy={y + 2} rx={flat * 1.05} ry={14 * k} />
      <path d={surfaceCap(profile, x - flat, x + flat, 12 * k)} fill={hab.accent} opacity=".9" />
      <HabitatArt id={d.dexId} x={x} y={y} k={k} reducedMotion={reducedMotion} />
      <g className="lab-hab-beam" style={{ opacity: 0.3 + 0.7 * v }}>
        <ellipse cx={x} cy={y} rx={(40 + 50 * v) * k} ry={12 * k} fill="url(#hx-aura)" />
        <rect
          className="lab-hab-beam-bar"
          x={x - beamW / 2}
          y={y - beamMax}
          width={beamW}
          height={beamMax}
          rx={beamW / 2}
          fill={`url(#hx-beam-${lens})`}
          style={{ transform: `scaleY(${Math.max(0.04, v).toFixed(3)})` }}
        />
      </g>
      <g className="lab-hab-badge" style={{ transform: `translate(${f1(x)}px, ${f1(by)}px)` }}>
        <rect x={-badgeW / 2} y={-30} width={badgeW} height={44} rx={12} />
        <text className="lab-hab-badge-value" x={0} y={-12} textAnchor="middle">
          {value} <tspan className="lab-hab-badge-unit">{valueLabel}</tspan>
        </text>
        <text className="lab-hab-badge-name" x={0} y={6} textAnchor="middle">
          {rank} · {name}
        </text>
      </g>
    </g>
  );
}

/** Each habitat dressed in master art only (docs/CHARACTER.md §7): never redrawn, only placed. */
function HabitatArt({ id, x, y, k, reducedMotion }: { id: DexId; x: number; y: number; k: number; reducedMotion: boolean }) {
  switch (id) {
    case 'meteora':
      return (
        <g>
          <ArtSprite name="fern" x={x + 64 * k} y={y + 2} scale={0.32 * k} />
          <AnimatedCreature name="grazer" x={x + 84 * k} y={y + 1} scale={0.3 * k} phaseSeed="hx-meteora" reducedMotion={reducedMotion} />
        </g>
      );
    case 'orca':
      return (
        <g>
          <ellipse cx={x + 40 * k} cy={y + 5 * k} rx={72 * k} ry={14 * k} fill="#1a7f9c" />
          <ellipse cx={x + 30 * k} cy={y + 2 * k} rx={44 * k} ry={5 * k} fill="#6fe0e8" opacity=".35" />
          <ArtSprite name="reef" x={x + 82 * k} y={y + 4} scale={0.3 * k} />
          <AnimatedCreature name="jellyfish" x={x + 56 * k} y={y - 62 * k} scale={0.6 * k} depthPlane="mid" phaseSeed="hx-orca" reducedMotion={reducedMotion} />
        </g>
      );
    case 'pump-fun':
      return (
        <g>
          <ArtSprite name="lava-rocks" x={x + 86 * k} y={y + 2} scale={0.3 * k} />
          {[16, 38].map((dx, i) => (
            <g key={dx} className="lab-bd-egg" style={{ ...delay(i * 1.2), transformOrigin: `${f1(x + dx * k)}px ${f1(y)}px` }}>
              <ArtSprite name="egg" x={x + dx * k} y={y + 1} scale={(0.5 - i * 0.07) * k} shadow={16 * k} />
            </g>
          ))}
          <AnimatedCreature name="hatchling-hunter" x={x + 92 * k} y={y + 1} scale={0.44 * k} phaseSeed="hx-pump" reducedMotion={reducedMotion} />
        </g>
      );
    case 'raydium':
      return (
        <g>
          <ArtSprite name="reef" x={x + 102 * k} y={y + 4} scale={0.3 * k} flipX />
          <AnimatedCreature name="trilobite" x={x + 64 * k} y={y + 1} scale={0.66 * k} phaseSeed="hx-raydium" reducedMotion={reducedMotion} />
        </g>
      );
    case 'pumpswap':
      return (
        <g>
          <ellipse cx={x + 44 * k} cy={y + 2} rx={76 * k} ry={15 * k} fill="url(#origins-hot)" opacity=".55" />
          <ArtSprite name="bone" x={x + 40 * k} y={y - 4 * k} scale={0.42 * k} rotate={-12} />
          <ArtSprite name="ammonite" x={x + 116 * k} y={y - 8 * k} scale={0.3 * k} />
          <AnimatedCreature name="fire-starter" x={x + 80 * k} y={y + 1} scale={0.44 * k} phaseSeed="hx-pumpswap" reducedMotion={reducedMotion} />
        </g>
      );
  }
}

// --- HUD --------------------------------------------------------------------------------------

function LensToggle({ lens, onLens }: { lens: Lens; onLens: (l: Lens) => void }) {
  return (
    <div className="lab-lens" role="radiogroup" aria-label="Light the beams by">
      {(
        [
          ['activity', '24h usage'],
          ['survival', 'Day-30 survival'],
        ] as const
      ).map(([id, label]) => (
        <button key={id} type="button" role="radio" aria-checked={lens === id} className={lens === id ? 'is-on' : undefined} onClick={() => onLens(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

function HabitatDock({ ranked, index, onPick, lens }: { ranked: DexSurvivalReport[]; index: number; onPick: (i: number) => void; lens: Lens }) {
  return (
    <nav className="lab-dock" aria-label="Walk to a venue">
      {ranked.map((d, i) => {
        const [value, unit] = lensLabel(d, lens);
        return (
          <button
            key={d.dexId}
            type="button"
            className={`lab-dock-chip${i === index ? ' is-on' : ''}`}
            aria-current={i === index ? 'true' : undefined}
            style={{ ['--hab' as string]: HABITAT[d.dexId].accent }}
            onClick={() => onPick(i)}
          >
            <span className="lab-dock-key" aria-hidden>
              {i + 1}
            </span>
            <span className="lab-dock-name">{d.name}</span>
            <span className="lab-dock-value">
              {value} {unit}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

// --- The Data Board ---------------------------------------------------------------------------

const CHECKPOINTS = ['Day 1', 'Day 7', 'Day 30', 'Today'] as const;
type CheckpointLabel = (typeof CHECKPOINTS)[number];

type SideView = 'pools' | 'waves' | 'compare';

const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

function DexBoard({
  d,
  lab,
  ranked,
  view: requested,
  onView,
  onWalk,
  onDispatch,
}: {
  d: DexSurvivalReport;
  lab: ExtinctionLabData;
  ranked: DexSurvivalReport[];
  view: SideView;
  onView: (v: SideView) => void;
  onWalk: (i: number) => void;
  onDispatch: () => void;
}) {
  const hasWaves = Boolean(lab.cohortWaves?.length || lab.graduationBridge);
  const view: SideView = requested === 'waves' && !hasWaves ? 'pools' : requested;
  const walkToId = (id: DexId) => {
    const i = ranked.findIndex((r) => r.dexId === id);
    if (i >= 0) onWalk(i);
  };
  const views: Array<[SideView, string]> = [['pools', 'Real Pools'], ...(hasWaves ? ([['waves', 'Waves & Graduation']] as Array<[SideView, string]>) : []), ['compare', 'Compare All 5']];
  return (
    <>
      <h3 className="lab-board-lead">{dexConclusion(d, lab)}</h3>
      {d.usage24h ? <UsageKpis u={d.usage24h} /> : <p className="lab-muted">Live 24h usage is unavailable for {d.name} right now (CoinGecko could not be reached).</p>}

      <div className={`lab-board-cols${view === 'compare' ? ' is-wide' : ''}`}>
        <SurvivalColumn d={d} lab={lab} />
        <section className="lab-board-panel lab-board-side" aria-label={`${d.name} details`}>
          <div className="lab-tabs" role="tablist" aria-label={`${d.name} views`}>
            {views.map(([id, label]) => (
              <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? 'is-on' : undefined} onClick={() => onView(id)}>
                {label}
              </button>
            ))}
          </div>
          {view === 'pools' && (
            <div role="tabpanel" aria-label="Real pools">
              <PoolList title="Still alive" tone="alive" pools={d.aliveExamples} note="highest 24h volume first" />
              <PoolList title="Dead pools" tone="fossil" pools={d.fossilExamples} note="newest launch first" />
            </div>
          )}
          {view === 'waves' && (
            <div role="tabpanel" aria-label="Waves and graduation" className="lab-waves">
              {lab.cohortWaves?.length ? <VintageDecay d={d} waves={lab.cohortWaves} lab={lab} /> : null}
              {lab.graduationBridge && <BridgeCard b={lab.graduationBridge} active={d.dexId} ranked={ranked} onJump={walkToId} />}
            </div>
          )}
          {view === 'compare' && (
            <div role="tabpanel" aria-label="Compare all five venues">
              <CompareMatrix lab={lab} ranked={ranked} active={d.dexId} onPick={onWalk} />
            </div>
          )}
        </section>
      </div>

      <DexActions lab={lab} d={d} onDispatch={onDispatch} />
    </>
  );
}

/** Apples-to-apples live 24 h usage across the venue's top pools: four cards, compact value over the exact count. */
function UsageKpis({ u }: { u: DexUsage24h }) {
  const buy = Math.max(0, Math.min(100, u.buySharePct));
  const t = turnover(u);
  return (
    <dl className="lab-kpis is-four" aria-label={`Live 24 hours across the top ${u.sampledTopPools} pools`}>
      <Kpi
        label="24h Swaps"
        value={fmtCount(u.swaps24h)}
        sub={
          <>
            <span className="lab-kpi-split" aria-hidden>
              <i style={{ width: `${buy}%` }} />
            </span>
            <span className="lab-kpi-split-label">
              <b className="is-buy">{Math.round(buy)}% buys</b>
              <b className="is-sell">{Math.round(100 - buy)}% sells</b>
            </span>
          </>
        }
      />
      <Kpi label="24h Volume" value={fmtCompactUsd(u.volume24hUsd)} sub={`${usd(u.volume24hUsd)} · top ${u.sampledTopPools} pools`} />
      <Kpi label="Pool Traders*" value={fmtCount(u.uniqueTraders24h)} sub={`${u.uniqueTraders24h.toLocaleString('en-US')} · *pool-level`} />
      <Kpi label="TVL & Turnover" value={`${fmtTurnover(t)}/day`} sub={`volume ÷ ${fmtCompactUsd(u.tvlUsd)} TVL`} tone="mint" />
    </dl>
  );
}

/** Left column: the same launch cohort at four checkpoints, as countable eggs and ±95% bars, plus the caveats. */
function SurvivalColumn({ d, lab }: { d: DexSurvivalReport; lab: ExtinctionLabData }) {
  const [cp, setCp] = useState<CheckpointLabel>('Day 30');
  const c = checkpoint(d, cp);
  const when = cp === 'Today' ? 'today' : `at ${cp.toLowerCase()}`;
  const est = d.establishedAssetPools ?? 0;
  return (
    <section className="lab-board-panel" aria-label={`${d.name} sustained 30-day pool survival`}>
      <p className="lab-kicker">Sustained 30-day pool survival</p>
      <p className="lab-board-sub">
        {usd(lab.activeVolumeThresholdUsd)}+/day volume · {usd(lab.liquidityThresholdUsd)}+ liquidity · n = {d.sampleSize} launched {cohortWindow(lab)}
      </p>
      <div className="lab-cp" role="radiogroup" aria-label="Checkpoint">
        {CHECKPOINTS.map((k) => (
          <button key={k} type="button" role="radio" aria-checked={cp === k} className={cp === k ? 'is-on' : undefined} onClick={() => setCp(k)}>
            {k}
          </button>
        ))}
      </div>
      {c && (
        <>
          <p className="lab-insp-big">
            <strong>{pct0(c.survivalRatePct)}</strong>
            <span>
              {c.alivePools} of {c.sampledPools} still trading {when} · {margin(c.marginOfErrorPct)} pts
            </span>
          </p>
          <EggGrid alive={c.alivePools} total={c.sampledPools} label={`${c.alivePools} of ${c.sampledPools} ${d.name} launches alive ${when}`} />
        </>
      )}
      <SurvivalBars d={d} />
      <aside className="lab-caveat" aria-label="Caveats">
        <p>
          <b>Alive</b> means {usd(lab.liquidityThresholdUsd)}+ liquidity and {usd(lab.activeVolumeThresholdUsd)}+ traded that day, on pools GeckoTerminal indexes.
        </p>
        {est > 0 && (
          <p>
            <b>Note:</b> {est} of {d.sampleSize} sampled pools are secondary pools for established assets and tokenized stocks (SOL, USDC, xStocks like TSLAx), not brand-new launches.
          </p>
        )}
        {d.dexId === 'pump-fun' && (
          <p>
            <b>Indexing floor:</b> GeckoTerminal only indexes Pump.fun pools above its minimum activity floor, so bonding-curve tokens that never reach it are not in this sample. Unindexed failure is even higher.
          </p>
        )}
      </aside>
    </section>
  );
}

function DexActions({ lab, d, onDispatch }: { lab: ExtinctionLabData; d: DexSurvivalReport; onDispatch: () => void }) {
  const { copied, failed, copy } = useCopy();
  const save = useSave();
  const key = `embed-${d.dexId}`;
  return (
    <div className="lab-actions lab-board-actions" role="group" aria-label="Share and download">
      <button type="button" className="origins-pill origins-pill-sm lab-action" onClick={() => save.run(() => exportExtinctionLabPng(lab))} disabled={save.state === 'busy'}>
        <LabIcon d={ICONS.save} />
        {saveLabel(save.state)}
      </button>
      <button type="button" className="origins-pill origins-pill-sm lab-action" onClick={() => copy(key, embedSnippet(`/embed/extinction-lab?dex=${d.dexId}`, `${d.name} · Token Launchpads & DEXs · Origins`))}>
        <LabIcon d={ICONS.embed} />
        {copied === key ? 'Copied!' : failed === key ? 'Copy blocked' : 'Copy Embed'}
      </button>
      <a className="origins-pill origins-pill-sm lab-action" href="/api/survival.csv" download>
        <LabIcon d={ICONS.csv} />
        Download CSV
      </a>
      <a className="origins-pill origins-pill-sm lab-action" href="/api/world.json" download>
        <LabIcon d={ICONS.json} />
        Download JSON
      </a>
      <button type="button" className="origins-pill origins-pill-sm lab-action" onClick={onDispatch}>
        <LabIcon d={ICONS.dispatch} />
        Weekly Data Brief
      </button>
      <span className="lab-credit">
        <Attribution variant="footer" />
      </span>
    </div>
  );
}

/** The wave's honest age span as a pill ("31–45 days old" → "31–45d"), never rounded to one day mark. */
const waveTag = (w: CohortDecayWave) => {
  const m = /^(\d+)\s*[–-]\s*(\d+)\s*days?/.exec(w.label);
  return m ? `${m[1]}–${m[2]}d` : w.ageDaysLabel;
};

/** Three independent launch waves of the active DEX, each scored today on the alive-today rule. */
function VintageDecay({ d, waves, lab }: { d: DexSurvivalReport; waves: CohortDecayWave[]; lab: ExtinctionLabData }) {
  const rows = waves.map((w) => ({ w, p: w.dexes.find((x) => x.dexId === d.dexId) }));
  const liq = Math.round(lab.liquidityThresholdUsd).toLocaleString('en-US');
  const vol = Math.round(lab.activeVolumeThresholdUsd).toLocaleString('en-US');
  return (
    <section className="lab-vintage" aria-label={`${d.name} launch vintages`}>
      <h3 className="lab-usage-kicker">Launch vintages · alive today</h3>
      <ul>
        {rows.map(({ w, p }) => {
          const clamp = (n: number) => Math.max(0, Math.min(100, n));
          return (
            <li key={w.id}>
              <span className="lab-vintage-label">
                <b>{waveTag(w)}</b> {w.label}
              </span>
              {p ? (
                <>
                  <span className="lab-vintage-track" role="img" aria-label={`${w.label}: ${pct0(p.aliveTodayPct)} alive today, ${margin(p.marginPct)} points`}>
                    <i className="lab-vintage-fill" style={{ width: `${clamp(p.aliveTodayPct)}%` }} />
                    <i className="lab-vintage-band" style={{ left: `${clamp(p.aliveTodayPct - p.marginPct)}%`, width: `${clamp(p.aliveTodayPct + p.marginPct) - clamp(p.aliveTodayPct - p.marginPct)}%` }} />
                  </span>
                  <span className="lab-vintage-value">
                    <strong>{pct0(p.aliveTodayPct)}</strong> {margin(p.marginPct)}
                  </span>
                  <span className="lab-vintage-meta">
                    {p.aliveToday} / {p.sampleSize} alive · {p.medianVolume24hUsd < 0.01 ? 'no trades in 24 h' : `median ${fmtCompactUsd(p.medianVolume24hUsd)} 24h vol`}
                  </span>
                </>
              ) : (
                <span className="lab-vintage-meta">No {d.name} launches sampled in this wave.</span>
              )}
            </li>
          );
        })}
      </ul>
      <p className="lab-footnote">
        Three independent launch cohorts measured by the same rule today: ${liq}+ liquidity and ${vol}+ 24h volume.
      </p>
    </section>
  );
}

/** "7×", "3.8×", "12×": a whole multiple never carries a trailing ".0", matching the server summary. */
const fmtMultiple = (n: number) => {
  const r = n >= 10 ? Math.round(n) : Math.round(n * 10) / 10;
  return `${Number.isInteger(r) ? r : r.toFixed(1)}×`;
};

/** Pump.fun's bonding-curve nest next to PumpSwap's graduated reef: survival and live 24 h activity. */
function BridgeCard({ b, active, ranked, onJump }: { b: GraduationBridge; active: DexId; ranked: DexSurvivalReport[]; onJump: (id: DexId) => void }) {
  const name = (id: DexId, fallback: string) => ranked.find((r) => r.dexId === id)?.name ?? fallback;
  const sides = [
    { id: b.fromDexId, name: name(b.fromDexId, 'Pump.fun'), role: 'Bonding-curve launches', d30: b.fromDay30Pct, today: b.fromAliveTodayPct },
    { id: b.toDexId, name: name(b.toDexId, 'PumpSwap'), role: 'Graduated pools', d30: b.toDay30Pct, today: b.toAliveTodayPct },
  ];
  const chips = [
    { v: b.volumeMultiple, unit: 'vol' },
    { v: b.swapsMultiple, unit: 'swaps' },
    { v: b.tradersMultiple, unit: 'traders*' },
  ].filter((c): c is { v: number; unit: string } => c.v != null && Number.isFinite(c.v));
  return (
    <section className="lab-bridge" aria-label={`${sides[0].name} versus ${sides[1].name}`}>
      <h3 className="lab-usage-kicker">Pump.fun vs. PumpSwap · graduation</h3>
      <div className="lab-bridge-cols">
        {sides.map((s) => (
          <div key={s.id} className={`lab-bridge-col${s.id === active ? ' is-here' : ''}`} style={{ ['--hab' as string]: HABITAT[s.id].accent }}>
            <span className="lab-bridge-name">{s.name}</span>
            <span className="lab-bridge-role">{s.role}</span>
            <strong>{pct0(s.d30)}</strong>
            <span className="lab-bridge-stat">alive at day 30</span>
            <span className="lab-bridge-stat">
              <b>{pct0(s.today)}</b> alive today
            </span>
            {s.id !== active && (
              <button type="button" className="lab-bridge-jump lab-arrowed" onClick={() => onJump(s.id)}>
                Walk to {s.name}
                <ArrowRightIcon />
              </button>
            )}
          </div>
        ))}
      </div>
      {chips.length > 0 && (
        <p className="lab-bridge-chips" aria-label={`${sides[1].name} 24h activity relative to ${sides[0].name}`}>
          <span className="lab-bridge-chips-label">{sides[1].name} 24h vs {sides[0].name}</span>
          {chips.map((c) => (
            <span key={c.unit} className="lab-bridge-chip">
              <b>{fmtMultiple(c.v)}</b> {c.unit}
            </span>
          ))}
        </p>
      )}
      <p className="lab-footnote">
        {b.summary}
        {b.tradersMultiple != null && ' *Traders are pool-level.'}
      </p>
    </section>
  );
}

/** Kurzgesagt's Tail End: every launch in the cohort as one mark, eggs alive, fossils dim. */
function EggGrid({ alive, total, label }: { alive: number; total: number; label: string }) {
  const cols = 10;
  const rows = Math.max(1, Math.ceil(total / cols));
  const cell = 26;
  return (
    <svg className="lab-eggs" viewBox={`0 0 ${cols * cell} ${rows * cell}`} role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => {
        const cx = (i % cols) * cell + cell / 2;
        const cy = Math.floor(i / cols) * cell + cell / 2;
        return i < alive ? (
          <g key={i}>
            <circle cx={cx} cy={cy} r={10} fill="#14f195" opacity=".16" />
            <ArtSprite name="egg" x={cx} y={cy + 10} scale={0.26} />
          </g>
        ) : (
          <g key={i} opacity=".32">
            <ArtSprite name="ammonite" x={cx} y={cy} scale={0.19} />
          </g>
        );
      })}
    </svg>
  );
}

/** Four checkpoint columns on an absolute 0–100% scale, each with its ±95% margin band. */
export function SurvivalBars({ d, tall = false }: { d: DexSurvivalReport; tall?: boolean }) {
  const VW = 260;
  const VH = tall ? 190 : 150;
  const top = 18;
  const bottom = VH - 26;
  const left = 30;
  const colW = 36;
  const gap = (VW - left - 4 * colW) / 4;
  const Y = (p: number) => bottom - (Math.max(0, Math.min(100, p)) / 100) * (bottom - top);
  return (
    <svg className="lab-bars" viewBox={`0 0 ${VW} ${VH}`} role="img" aria-label={`${d.name}: ${CHECKPOINTS.map((k) => `${k} ${pct0(checkpoint(d, k)?.survivalRatePct ?? NaN)}`).join(', ')}`}>
      {[0, 50, 100].map((t) => (
        <g key={t}>
          <line x1={left - 4} x2={VW} y1={Y(t)} y2={Y(t)} className="lab-bars-grid" />
          <text x={left - 8} y={Y(t)} dy="0.35em" textAnchor="end" className="lab-bars-axis">
            {t}
          </text>
        </g>
      ))}
      {CHECKPOINTS.map((k, i) => {
        const c = checkpoint(d, k);
        if (!c) return null;
        const x = left + gap / 2 + i * (colW + gap);
        const r = c.survivalRatePct;
        const m = c.marginOfErrorPct;
        const labelY = Math.max(top - 4, Y(Math.min(100, r + m)) - 6);
        return (
          <g key={k} className={k === 'Today' ? 'is-today' : k === 'Day 30' ? 'is-key' : undefined}>
            <rect x={x} y={Y(r)} width={colW} height={Math.max(1, bottom - Y(r))} rx={6} className="lab-bars-bar" />
            <rect x={x - 3} y={Y(r + m)} width={colW + 6} height={Math.max(1, Y(r - m) - Y(r + m))} rx={4} className="lab-bars-band" />
            <line x1={x + colW / 2} x2={x + colW / 2} y1={Y(r + m)} y2={Y(r - m)} className="lab-bars-whisker" />
            <text x={x + colW / 2} y={labelY} textAnchor="middle" className="lab-bars-value">
              {pct0(r)}
            </text>
            <text x={x + colW / 2} y={VH - 8} textAnchor="middle" className="lab-bars-label">
              {k === 'Today' ? 'Today' : k.replace('Day ', 'D')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const geckoTerminal = (address: string) => `https://www.geckoterminal.com/solana/pools/${address}`;

/** Real pools as compact rows (no wide table, so nothing clips on a 390 px phone). */
function PoolList({ title, tone, pools, note }: { title: string; tone: 'alive' | 'fossil'; pools: DexSurvivalReport['aliveExamples']; note: string }) {
  return (
    <div className={`lab-pools lab-pools-${tone}`}>
      <h3>
        <span className="lab-pools-dot" aria-hidden />
        {title} <span className="lab-muted">· {note}</span>
      </h3>
      {pools.length === 0 ? (
        <p className="lab-muted">None in this cohort.</p>
      ) : (
        <ul className="lab-pool-rows">
          <li className="lab-pool-row is-head" aria-hidden>
            <span>Token</span>
            <span>Liquidity</span>
            <span>24h vol</span>
            <span>Days</span>
          </li>
          {pools.map((p) => (
            <li key={p.address} className="lab-pool-row">
              <span className="lab-pool-token">
                <a href={geckoTerminal(p.address)} target="_blank" rel="noopener noreferrer" title={`${p.name} on GeckoTerminal`}>
                  <span className="lab-ticker">{formatTicker(p.baseSymbol) || '—'}</span>
                  <ExternalLinkIcon className="lab-pool-ext" />
                </a>
                <small>{fmtDateStr(p.createdAt.slice(0, 10))}</small>
              </span>
              <span>{fmtCompactUsd(p.liquidityUsd)}</span>
              <span>{fmtCompactUsd(p.volume24hUsd)}</span>
              <span aria-label={`${p.activeDays} days traded`}>{p.activeDays}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** All five venues side by side: live 24 h usage first, then the four survival checkpoints. Rows walk there. */
function CompareMatrix({ lab, ranked, active, onPick }: { lab: ExtinctionLabData; ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void }) {
  const usage = (d: DexSurvivalReport) => {
    const u = d.usage24h;
    return {
      swaps: u ? fmtCount(u.swaps24h) : '—',
      volume: u ? fmtCompactUsd(u.volume24hUsd) : '—',
      turn: u ? fmtTurnover(turnover(u)) : '—',
      buys: u ? `${Math.round(u.buySharePct)}%` : '—',
      traders: u ? fmtCount(u.uniqueTraders24h) : '—',
    };
  };
  return (
    <>
      <div className="lab-matrix-wrap">
        <table className="lab-matrix">
          <thead>
            <tr>
              <th scope="col">Venue</th>
              <th scope="col" className="num">
                Swaps 24h
              </th>
              <th scope="col" className="num">
                Volume
              </th>
              <th scope="col" className="num">
                Turnover
              </th>
              <th scope="col" className="num">
                Buys
              </th>
              {CHECKPOINTS.map((k) => (
                <th key={k} scope="col" className="num">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranked.map((d, i) => {
              const u = usage(d);
              return (
                <tr key={d.dexId} className={d.dexId === active ? 'is-here' : undefined}>
                  <th scope="row">
                    <button type="button" className="lab-matrix-name" onClick={() => onPick(i)} style={{ ['--hab' as string]: HABITAT[d.dexId].accent }}>
                      {i + 1}. {d.name}
                      <small>{d.habitatTag}</small>
                    </button>
                  </th>
                  <td className="num is-key">{u.swaps}</td>
                  <td className="num">{u.volume}</td>
                  <td className="num">{u.turn}</td>
                  <td className="num">{u.buys}</td>
                  {CHECKPOINTS.map((k) => {
                    const c = checkpoint(d, k);
                    return (
                      <td key={k} className="num">
                        {c ? pct0(c.survivalRatePct) : '—'}
                        {c && <small>{margin(c.marginOfErrorPct)}</small>}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <ol className="lab-matrix-cards" aria-label="All five venues">
        {ranked.map((d, i) => {
          const u = usage(d);
          return (
            <li key={d.dexId} className={d.dexId === active ? 'is-here' : undefined} style={{ ['--hab' as string]: HABITAT[d.dexId].accent }}>
              <button type="button" className="lab-matrix-name" onClick={() => onPick(i)}>
                {i + 1}. {d.name}
                <small>{d.habitatTag}</small>
              </button>
              <dl className="lab-matrix-card-row is-usage">
                {(
                  [
                    ['Swaps 24h', u.swaps],
                    ['Volume', u.volume],
                    ['Turnover', u.turn],
                    ['Traders*', u.traders],
                  ] as const
                ).map(([k, v]) => (
                  <div key={k} className={k === 'Swaps 24h' ? 'is-key' : undefined}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              <dl className="lab-matrix-card-row">
                {CHECKPOINTS.map((k) => {
                  const c = checkpoint(d, k);
                  return (
                    <div key={k}>
                      <dt>{k}</dt>
                      <dd>
                        {c ? pct0(c.survivalRatePct) : '—'}
                        {c && <small>{margin(c.marginOfErrorPct)}</small>}
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </li>
          );
        })}
      </ol>
      <p className="lab-kicker lab-matrix-method">Method · n = {lab.totalSampledPools} launched {cohortWindow(lab)}</p>
      <p className="lab-muted">{lab.method}</p>
      <p className="lab-footnote">
        Ordered by live 24h swaps. *Traders are pool-level. Updated {new Date(lab.generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC ·{' '}
        {lab.weeklyHistory.length} weekly snapshot{lab.weeklyHistory.length === 1 ? '' : 's'} so far · <Attribution variant="footer" />
      </p>
    </>
  );
}
