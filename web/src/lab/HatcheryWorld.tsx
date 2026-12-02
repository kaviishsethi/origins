// Layer 1A · Token Launchpads & DEXs (/lab?biome=launchpads): five Solana venues on terraces of cooled
// lava, ordered left to right by protocol-wide 24 h volume (DeFiLlama) and joined by a glowing
// stepping-stone trail. The rigged gecko walks between them (click a venue or the dock, ←/→, A/D, 1–5);
// the lens re-lights every venue's beam for 24 h fees or 24 h volume. When the gecko arrives at any venue,
// its one-screen Data Board opens over the world: one conclusion from its protocol economics, a hairline
// strip of volume, fees, effective fee rate and top-20 buy share, volume share against fee share across
// all five, and switchable views of top pools, the five-venue economics and the indexed sample.
// View world or Escape closes only this venue's board; the dock's Data pill reopens it.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { DexId, DexSurvivalReport, DexUsage24h, ExtinctionLabData, GraduationBridge } from '../../../shared/types.ts';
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
import {
  checkpoint,
  cohortWindow,
  dexBoardLine,
  dexEconomics,
  dexFeeRate,
  dexFees24h,
  dexVolume24h,
  economicsHeadline,
  fmtCount,
  fmtFeeRate,
  fmtTimes,
  fmtUsdShort,
  isProtocolWide,
  margin,
  pct0,
  pumpPairName,
  rankByVolume,
} from './labData.ts';
import { embedSnippet, saveLabel, useCopy, useSave } from './share.ts';
import type { Resource } from './useExtinctionLab.ts';
import {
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

type Lens = 'fees' | 'volume';

/** Each venue's ground colour and how its terrace is dressed (master art only). */
const HABITAT: Record<DexId, { accent: string; place: string }> = {
  meteora: { accent: '#2fbf7a', place: 'emerald thermal ledge' },
  orca: { accent: '#25a6c0', place: 'deep teal lagoon' },
  'pump-fun': { accent: '#ff7a3a', place: 'volcanic nest craters' },
  raydium: { accent: '#4a8ee0', place: 'coastal ridge' },
  pumpswap: { accent: '#ff5a5a', place: 'ember reef' },
};

/** Terrace heights by rank: the highest-volume venue stands on the highest ledge. 0 = top of the band. */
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
  const ranked = useMemo(() => (data ? rankByVolume(data) : []), [data]);
  const headline = useMemo(() => (data ? economicsHeadline(data) : null), [data]);
  const [index, setIndex] = useState(0);
  const [lens, setLens] = useState<Lens>('fees');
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
        <h1 className="lab-world-title">Token Launchpads & DEXs</h1>
        {headline && !board.open && <p className="lab-world-headline">{headline}</p>}
      </header>

      {!board.open && (
        <div className="lab-world-hud" role="group" aria-label="Venues">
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
              Reading 24h volume and fees across five venues…
            </p>
          )}
          {ranked.length > 0 && (
            <div className="lab-hud-row">
              <LensToggle lens={lens} onLens={setLens} />
              {d && (
                <button type="button" className="origins-pill origins-pill-sm lab-data-pill" onClick={board.show} title={`${d.name} Data Board`}>
                  <LabIcon d="M4 20V10M10 20V4M16 20v-7M22 20H2" />
                  Data
                </button>
              )}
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
        <DexBoard d={d} index={index} lab={data} ranked={ranked} view={view} onView={setView} onStep={go} onWalk={walkTo} onClose={board.close} onDispatch={onDispatch} />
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

const lensRaw = (d: DexSurvivalReport, lens: Lens): number => (lens === 'fees' ? (dexFees24h(d) ?? 0) : dexVolume24h(d));

function lensValue(d: DexSurvivalReport, lens: Lens, max: number): number {
  return max > 0 ? lensRaw(d, lens) / max : 0;
}

function lensLabel(d: DexSurvivalReport, lens: Lens): [string, string] {
  if (lens === 'fees') {
    const f = dexFees24h(d);
    return [f === null ? '—' : fmtUsdShort(f, 2), 'fees 24h'];
  }
  return [d.usage24h ? fmtUsdShort(dexVolume24h(d)) : '—', 'vol 24h'];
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

  const maxLens = Math.max(0, ...ranked.map((d) => lensRaw(d, lens)));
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
            <linearGradient id="hx-beam-volume" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="#6ea8fe" stopOpacity=".85" />
              <stop offset="1" stopColor="#6ea8fe" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="hx-beam-fees" x1="0" y1="1" x2="0" y2="0">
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
              const v = lensValue(d, lens, maxLens);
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
      aria-label={`${rank}. ${d.name}: ${fmtUsdShort(dexVolume24h(d))} volume${dexFees24h(d) !== null ? ` and ${fmtUsdShort(dexFees24h(d) ?? 0, 2)} fees` : ''} in 24 hours`}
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
          ['fees', '24h Fees'],
          ['volume', '24h Volume'],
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

// --- The Data Board: one screen, no outer scroll --------------------------------------------

const CHECKPOINTS = ['Day 1', 'Day 7', 'Day 30', 'Today'] as const;

type SideView = 'pools' | 'compare' | 'cohort';
const SIDE_VIEWS: ReadonlyArray<[SideView, string]> = [
  ['pools', 'Top Pools'],
  ['compare', 'Compare All 5'],
  ['cohort', 'Indexed Sample'],
];

const usd = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;

function DexBoard({
  d,
  index,
  lab,
  ranked,
  view,
  onView,
  onStep,
  onWalk,
  onClose,
  onDispatch,
}: {
  d: DexSurvivalReport;
  index: number;
  lab: ExtinctionLabData;
  ranked: DexSurvivalReport[];
  view: SideView;
  onView: (v: SideView) => void;
  /** Turn the page to another venue (the board stays open). */
  onStep: (i: number) => void;
  /** Close the board and walk the gecko there; that venue's board opens on arrival. */
  onWalk: (i: number) => void;
  onClose: () => void;
  onDispatch: () => void;
}) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus({ preventScroll: true });
    return () => prev?.focus?.({ preventScroll: true });
  }, []);
  const count = ranked.length;
  return (
    <div className="lab-board-wrap is-one" style={{ ['--hab' as string]: HABITAT[d.dexId].accent } as CSSProperties}>
      <button type="button" className="lab-board-scrim" aria-label="Close the Data Board and view the world" tabIndex={-1} onClick={onClose} />
      <section ref={ref} className="lab-board dex-board" role="dialog" aria-labelledby="dex-board-title" aria-describedby="dex-board-where" tabIndex={-1}>
        <header className="board-top">
          <p id="dex-board-where" className="board-where">
            <span className="board-where-name">{d.name}</span>
            <span className="board-where-count">
              {index + 1} / {count}
            </span>
          </p>
          <div className="board-top-actions">
            <button type="button" className="board-btn" onClick={onClose} title="Back to the world (Esc)">
              View world
            </button>
            <button type="button" className="board-btn board-btn-icon" onClick={() => onStep(index - 1)} disabled={index <= 0} aria-label="Previous DEX">
              <ArrowLeftIcon />
            </button>
            <button type="button" className="board-btn board-btn-icon" onClick={() => onStep(index + 1)} disabled={index >= count - 1} aria-label="Next DEX">
              <ArrowRightIcon />
            </button>
          </div>
        </header>

        <h2 id="dex-board-title" className="board-headline">
          {dexBoardLine(d, lab)}
        </h2>

        {d.usage24h ? <EconomicsStats d={d} u={d.usage24h} /> : <p className="lab-muted">Live 24h volume and fees are unavailable for {d.name} right now.</p>}

        <div key={d.dexId} className="dex-body">
          <section className="dex-col" aria-labelledby="dex-share-title">
            <ShareBars ranked={ranked} active={d.dexId} onPick={onWalk} lab={lab} />
          </section>
          <section className="dex-col dex-side" aria-label={`${d.name} details`}>
            <div className="board-series dex-tabs" role="tablist" aria-label={`${d.name} views`}>
              {SIDE_VIEWS.map(([id, label]) => (
                <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? 'is-on' : undefined} onClick={() => onView(id)}>
                  {label}
                </button>
              ))}
            </div>
            <div className="dex-panel" role="tabpanel" aria-label={SIDE_VIEWS.find(([id]) => id === view)?.[1]}>
              {view === 'pools' && <PoolList pools={d.aliveExamples} />}
              {view === 'compare' && <CompareMatrix lab={lab} ranked={ranked} active={d.dexId} onPick={onWalk} />}
              {view === 'cohort' && <CohortNote d={d} lab={lab} />}
            </div>
          </section>
        </div>

        <DexActions lab={lab} d={d} onDispatch={onDispatch} />
      </section>
    </div>
  );
}

/** Protocol totals (DeFiLlama: volume, fees, their ratio), then CoinGecko's top-20 pool buy share, on hairlines. */
function EconomicsStats({ d, u }: { d: DexSurvivalReport; u: DexUsage24h }) {
  const wide = isProtocolWide(d);
  const fees = dexFees24h(d);
  const rate = dexFeeRate(d);
  const buy = Math.max(0, Math.min(100, u.buySharePct));
  const stats: Array<{ label: string; value: string; sub: string }> = [
    {
      label: '24h Volume',
      value: fmtUsdShort(dexVolume24h(d)),
      sub: wide ? (u.protocolVolume30dUsd !== undefined ? `${fmtUsdShort(u.protocolVolume30dUsd)}/30d` : 'all pools') : `top ${u.sampledTopPools} pools`,
    },
    { label: '24h Fees', value: fees === null ? '—' : fmtUsdShort(fees, 2), sub: fees === null ? 'not reported' : u.protocolFees30dUsd !== undefined ? `${fmtUsdShort(u.protocolFees30dUsd)}/30d` : 'all pools' },
    { label: 'Fee Rate', value: rate === null ? '—' : fmtFeeRate(rate), sub: 'fees ÷ volume' },
    { label: 'Top-20 Buy Share', value: `${Math.round(buy)}%`, sub: `${fmtCount(u.swaps24h)} swaps · CoinGecko` },
  ];
  return (
    <dl className="board-stats" aria-label={`${d.name} 24 hour economics`}>
      {stats.map((s) => (
        <div className="board-stat" key={s.label}>
          <dt>{s.label}</dt>
          <dd className="board-stat-value">{s.value}</dd>
          <dd className="board-stat-sub">{s.sub}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Each venue's share of the five's 24 h volume beside its share of their 24 h fees. Rows walk there. */
function ShareBars({ ranked, active, onPick, lab }: { ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void; lab: ExtinctionLabData }) {
  const totalVol = ranked.reduce((s, d) => s + dexVolume24h(d), 0);
  const withFees = ranked.every((d) => dexFees24h(d) !== null);
  const totalFees = withFees ? ranked.reduce((s, d) => s + (dexFees24h(d) ?? 0), 0) : 0;
  const pct = (v: number, t: number) => (t > 0 ? (v / t) * 100 : 0);
  // Both bars share one scale, with the largest share filling the track.
  const top = Math.max(1, ...ranked.map((d) => Math.max(pct(dexVolume24h(d), totalVol), withFees ? pct(dexFees24h(d) ?? 0, totalFees) : 0)));
  const w = (p: number) => `${(p / top) * 100}%`;
  const e = dexEconomics(lab);
  return (
    <div className="lab-share">
      <h3 id="dex-share-title" className="dex-h3">
        Volume share vs. fee share
        <span className="lab-share-legend" aria-hidden>
          <span className="is-vol">Volume</span>
          <span className="is-fee">Fees</span>
        </span>
      </h3>
      <ul>
        {ranked.map((d, i) => {
          const v = pct(dexVolume24h(d), totalVol);
          const f = withFees ? pct(dexFees24h(d) ?? 0, totalFees) : null;
          return (
            <li key={d.dexId}>
              <button
                type="button"
                className={`lab-share-row${d.dexId === active ? ' is-here' : ''}`}
                style={{ ['--hab' as string]: HABITAT[d.dexId].accent }}
                onClick={() => onPick(i)}
                aria-label={`${d.name}: ${Math.round(v)}% of 24h volume${f === null ? '' : `, ${Math.round(f)}% of 24h fees`}. Walk there.`}
              >
                <span className="lab-share-name">{d.name}</span>
                <span className="lab-share-bars" aria-hidden>
                  <span className="lab-share-track is-vol">
                    <i style={{ width: w(v) }} />
                    <b>{Math.round(v)}%</b>
                  </span>
                  {f !== null && (
                    <span className="lab-share-track is-fee">
                      <i style={{ width: w(f) }} />
                      <b>{Math.round(f)}%</b>
                    </span>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {e.pumpFeeSharePct !== null && e.totalVolume24hUsd > 0 ? (
        <p className="lab-footnote">
          {pumpPairName(e)}: {Math.round(e.pumpFeeSharePct)}% of fees on {Math.round((e.pumpVolume24hUsd / e.totalVolume24hUsd) * 100)}% of volume
          {e.pumpFees30dUsd ? ` · ${fmtUsdShort(e.pumpFees30dUsd)} fees over 30d` : ''}.
        </p>
      ) : (
        !withFees && <p className="lab-footnote">Fee share appears once every venue's protocol fees are reported.</p>
      )}
    </div>
  );
}

/** The secondary methodology view: the indexed launch cohort and its honest caveats, never the headline. */
function CohortNote({ d, lab }: { d: DexSurvivalReport; lab: ExtinctionLabData }) {
  const est = d.establishedAssetPools ?? 0;
  return (
    <div className="lab-cohort-note">
      <p className="lab-board-sub">
        {usd(lab.activeVolumeThresholdUsd)}+/day volume · {usd(lab.liquidityThresholdUsd)}+ liquidity · n = {d.sampleSize} indexed pools launched {cohortWindow(lab)}
      </p>
      <SurvivalBars d={d} />
      <div className="lab-caveat" aria-label="Caveats">
        <p>
          Indexed sample only: alive means {usd(lab.liquidityThresholdUsd)}+ liquidity and {usd(lab.activeVolumeThresholdUsd)}+ traded that day, on pools GeckoTerminal indexes. It describes this sample, not
          the venue's economics.
        </p>
        {est > 0 && (
          <p>
            {est} of {d.sampleSize} sampled pools trade established assets and tokenized stocks (SOL, USDC, xStocks like TSLAx), not brand-new launches.
          </p>
        )}
        {(d.dexId === 'pump-fun' || d.dexId === 'pumpswap') && <p>Pump.fun bonding-curve tokens below GeckoTerminal's activity floor are missing from this sample.</p>}
      </div>
    </div>
  );
}

function DexActions({ lab, d, onDispatch }: { lab: ExtinctionLabData; d: DexSurvivalReport; onDispatch: () => void }) {
  const { copied, failed, copy } = useCopy();
  const save = useSave();
  const key = `embed-${d.dexId}`;
  return (
    <footer className="dex-foot" role="group" aria-label="Share and download">
      <span className="board-credit">
        <Attribution variant="footer" /> ·{' '}
        <a href="https://defillama.com/protocols/dexs/solana" target="_blank" rel="noopener noreferrer">
          DeFiLlama
        </a>
      </span>
      <span className="dex-foot-actions">
        <button type="button" className="board-btn" onClick={() => save.run(() => exportExtinctionLabPng(lab))} disabled={save.state === 'busy'}>
          <LabIcon d={ICONS.save} />
          {saveLabel(save.state)}
        </button>
        <button type="button" className="board-btn" onClick={() => copy(key, embedSnippet(`/embed/extinction-lab?dex=${d.dexId}`, `${d.name} · Token Launchpads & DEXs · Origins`))}>
          <LabIcon d={ICONS.embed} />
          {copied === key ? 'Copied' : failed === key ? 'Copy blocked' : 'Copy Embed'}
        </button>
        <a className="board-btn" href="/api/survival.csv" download>
          <LabIcon d={ICONS.csv} />
          CSV
        </a>
        <button type="button" className="board-btn" onClick={onDispatch}>
          <LabIcon d={ICONS.dispatch} />
          Weekly Data Brief
        </button>
      </span>
    </footer>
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

/** Real pools as compact rows (no wide table, so nothing clips on a 390 px phone), highest 24h volume first. */
function PoolList({ pools }: { pools: DexSurvivalReport['aliveExamples'] }) {
  if (pools.length === 0) return <p className="lab-muted">No live pools in this sample.</p>;
  return (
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
  );
}

/** All five venues' economics side by side: protocol volume and fees, their ratio, and top-20 buy share. Rows walk there. */
function CompareMatrix({ lab, ranked, active, onPick }: { lab: ExtinctionLabData; ranked: DexSurvivalReport[]; active: DexId; onPick: (i: number) => void }) {
  const cols = (d: DexSurvivalReport): Array<[string, string]> => {
    const u = d.usage24h;
    const fees = dexFees24h(d);
    const rate = dexFeeRate(d);
    return [
      ['24h Vol', u ? fmtUsdShort(dexVolume24h(d)) : '—'],
      ['30d Vol', u?.protocolVolume30dUsd !== undefined ? fmtUsdShort(u.protocolVolume30dUsd) : '—'],
      ['24h Fees', fees === null ? '—' : fmtUsdShort(fees, 2)],
      ['30d Fees', u?.protocolFees30dUsd !== undefined ? fmtUsdShort(u.protocolFees30dUsd) : '—'],
      ['Fee Rate', rate === null ? '—' : fmtFeeRate(rate)],
      ['Top-20 Buys', u ? `${Math.round(u.buySharePct)}%` : '—'],
    ];
  };
  const KEY = 'Fee Rate';
  const heads = ranked[0] ? cols(ranked[0]).map(([k]) => k) : [];
  return (
    <>
      <div className="lab-matrix-wrap">
        <table className="lab-matrix">
          <thead>
            <tr>
              <th scope="col">DEX</th>
              {heads.map((k) => (
                <th key={k} scope="col" className="num">
                  {k}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ranked.map((d, i) => (
              <tr key={d.dexId} className={d.dexId === active ? 'is-here' : undefined}>
                <th scope="row">
                  <button type="button" className="lab-matrix-name" onClick={() => onPick(i)} style={{ ['--hab' as string]: HABITAT[d.dexId].accent }}>
                    {i + 1}. {d.name}
                    <small>{d.habitatTag}</small>
                  </button>
                </th>
                {cols(d).map(([k, v]) => (
                  <td key={k} className={k === KEY ? 'num is-key' : 'num'}>
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <ol className="lab-matrix-cards" aria-label="All five DEXs">
        {ranked.map((d, i) => (
          <li key={d.dexId} className={d.dexId === active ? 'is-here' : undefined} style={{ ['--hab' as string]: HABITAT[d.dexId].accent }}>
            <button type="button" className="lab-matrix-name" onClick={() => onPick(i)}>
              {i + 1}. {d.name}
              <small>{d.habitatTag}</small>
            </button>
            <dl className="lab-matrix-card-row is-three">
              {cols(d).map(([k, v]) => (
                <div key={k} className={k === KEY ? 'is-key' : undefined}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ol>
      <p className="lab-footnote">
        Ordered by 24h volume. Volume and fees are protocol-wide (DeFiLlama, all pools); fee rate = 24h fees ÷ 24h volume; buys are CoinGecko's top-20 pools. Updated{' '}
        {new Date(lab.generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC.
      </p>
    </>
  );
}
