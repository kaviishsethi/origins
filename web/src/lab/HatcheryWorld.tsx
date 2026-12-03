// Layer 1A · Token Launchpads & DEXs (/lab?biome=launchpads): five Solana venues on terraces of cooled
// lava, ordered left to right by 30-day protocol volume (DeFiLlama; stable, unlike one day) with each
// terrace's height proportional to it, joined by a glowing stepping-stone trail. The rigged gecko walks
// between them (click a venue or the dock, ←/→, A/D, 1–5); the lens re-lights every beam for 30 d fees
// or volume. When the gecko arrives, the Observatory Sheet opens on that venue (DexBoards.tsx: Market,
// Venue, Sample), with the dock as its tabs; ?biome=launchpads&dex=…&view=… deep-links any of them.

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { DexId, DexSurvivalReport, ExtinctionLabData } from '../../../shared/types.ts';
import { ArtSharedDefs, ArtSprite } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas, type GeckoPose } from '../anim/index.ts';
import { ATMOSPHERE_DEFS, cracks, createRng, filmFinish, plume } from '../world/atmosphere.ts';
import { PALETTES } from '../world/palettes.ts';
import { Moon, SkyLayer, delay, ridgeBand, ridgeFn } from './BiomeBackdrop.tsx';
import { Seg, VENUE_COLOR, downloadCsv, useNarrow } from './chartKit.tsx';
import { MarketView, SampleView, VenueView, marketCsvRows, poolCsvRows, survivalCsvRows, venueLead, type DexView, type MarketState, type PoolSort } from './DexBoards.tsx';
import { ArrowLeftIcon, ArrowRightIcon, LabIcon } from './LabIcon.tsx';
import { checkpoint, dexWindow, economicsHeadline, fmtUsdShort, isDexId, pct0, rankBy30d } from './labData.ts';
import { embedSnippet } from './share.ts';
import type { Resource } from './useExtinctionLab.ts';
import {
  ObservatorySheet,
  SheetLead,
  TabDock,
  WalkingGecko,
  activateOnKey,
  buildTerrain,
  cameraTransform,
  groundBand,
  labParam,
  setLabParams,
  surfaceCap,
  useDataBoard,
  useElementSize,
  useWorldKeys,
  type SheetTab,
} from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);
const PAL = PALETTES.asteroid;

type Lens = 'fees' | 'volume';

/** How each venue's terrace is dressed (master art only); its cap, dock chip and chart color are VENUE_COLOR. */
const HABITAT: Record<DexId, { place: string }> = {
  meteora: { place: 'amber thermal ledge' },
  orca: { place: 'deep teal lagoon' },
  'pump-fun': { place: 'volcanic nest craters' },
  raydium: { place: 'coastal ridge' },
  pumpswap: { place: 'ember reef' },
};

const vol30 = (d: DexSurvivalReport) => dexWindow(d, '30d').vol ?? 0;

export function HatcheryWorld({
  lab,
  split,
  reducedMotion,
  keysEnabled,
  onMap,
  onFirstCities,
}: {
  lab: Resource<ExtinctionLabData>;
  split: boolean;
  reducedMotion: boolean;
  keysEnabled: boolean;
  onMap: () => void;
  onFirstCities: () => void;
  /** Kept for the shell's shared world contract; the brief lives on the map. */
  onDispatch?: () => void;
}) {
  const data = lab.data;
  const narrow = useNarrow();
  const ranked = useMemo(() => (data ? rankBy30d(data) : []), [data]);
  const headline = useMemo(() => (data ? economicsHeadline(data) : null), [data]);
  // The venue is held by id, so a deep link (?dex=pump-fun) resolves once the ranking arrives.
  const [dexId, setDexId] = useState<DexId | null>(() => {
    const q = labParam('dex');
    return isDexId(q) ? q : null;
  });
  const [view, setView] = useState<DexView>(() => {
    const q = labParam('view');
    return q === 'pools' || q === 'venue' ? 'pools' : q === 'survival' || q === 'sample' ? 'survival' : null;
  });
  const [lens, setLens] = useState<Lens>('fees');
  const [poolSort, setPoolSort] = useState<PoolSort>({ key: 'volume24hUsd', dir: -1 });
  const [market, setMarket] = useState<MarketState>(() => {
    const c = labParam('chart');
    const m = labParam('metric');
    const days = labParam('days');
    const win = labParam('window');
    const sort = labParam('sort');
    return {
      chart: c === 'all' || c === 'map' || c === 'compare' ? c : 'venue',
      metric: m === 'fees' || m === 'rate' || m === 'share' || m === 'volume' ? m : c === 'all' ? 'share' : 'volume',
      days: days === '365' ? 365 : days === '90' ? 90 : 30,
      win: win === '24h' || win === '7d' ? win : '30d',
      sort: { key: sort === 'fees' || sort === 'rate' || sort === 'name' ? sort : 'vol', dir: labParam('dir') === 'asc' ? 1 : -1 },
    };
  });
  const board = useDataBoard(reducedMotion);
  const index = Math.max(0, ranked.findIndex((d) => d.dexId === dexId));
  const d = ranked[index] ?? null;
  useEffect(() => {
    if (d) setLabParams({
      dex: d.dexId, view, chart: market.chart, metric: market.metric, days: String(market.days),
      window: market.chart === 'compare' ? market.win : null,
      sort: market.chart === 'compare' ? market.sort.key : null,
      dir: market.chart === 'compare' ? (market.sort.dir === 1 ? 'asc' : 'desc') : null,
    });
  }, [d, view, market]);

  /** From the world, walk and open on arrival; inside the sheet a tab swaps the board at once. */
  const pick = (i: number, reset: boolean) => {
    const j = Math.max(0, Math.min(ranked.length - 1, i));
    if (reset) setMarket((m) => ({ ...m, chart: 'venue', metric: 'volume', days: 30 }));
    if (j === index) {
      if (!board.open) board.show();
      return;
    }
    if (!board.open) board.arm();
    setDexId(ranked[j]?.dexId ?? null);
  };
  const go = (i: number) => pick(i, true);
  useWorldKeys(keysEnabled && ranked.length > 0, ranked.length, index, go, board.open ? board.close : onMap);

  const tabs: SheetTab[] = ranked.map((x) => ({ id: x.dexId, label: x.name, color: VENUE_COLOR[x.dexId] }));
  const setMarketState = (p: Partial<MarketState>) => setMarket((m) => ({ ...m, ...p }));
  const pump = data?.dexes.filter((x) => x.dexId === 'pump-fun' || x.dexId === 'pumpswap') ?? [];
  const pumpFees = pump.reduce((sum, x) => sum + (dexWindow(x, '30d').fees ?? 0), 0);
  const allFees = ranked.map((x) => dexWindow(x, '30d').fees);
  const totalFees = allFees.reduce<number>((sum, fees) => sum + (fees ?? 0), 0);
  const lead = pump.length === 2 && allFees.every((fees) => fees !== null) && totalFees > 0
    ? `Pump.fun + PumpSwap took ${Math.round((pumpFees / totalFees) * 100)}% of tracked Solana DEX fees (${fmtUsdShort(pumpFees)}) over 30 days.`
    : headline;

  return (
    <div className={`lab-world lab-world-hatchery${split ? ' is-split' : ''}${board.open ? ' is-reading' : ''}`}>
      <HatcheryStage reading={board.open} ranked={ranked} index={index} onPick={go} lens={lens} split={split} reducedMotion={reducedMotion} onArrive={board.arrive} />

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
              Reading 30 days of volume and fees across five venues…
            </p>
          )}
          {ranked.length > 0 && (
            <div className="lab-hud-row">
              {!board.open && <LensToggle lens={lens} onLens={setLens} />}
              {d && !board.open && (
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
                <TabDock tabs={tabs} index={index} onPick={go} reading={false} label="Walk to a venue" />
              )}
            </div>
          )}
        </div>
      )}

      {board.open && data && d && (
        <ObservatorySheet
          title={`${d.name} · DEX Economics`}
          accent={VENUE_COLOR[d.dexId]}
          tabs={tabs}
          index={index}
          onTab={go}
          narrow={narrow}
          trigger={board.trigger}
          dock={!narrow && (
            <div className="lab-world-hud">
              <TabDock tabs={tabs} index={index} onPick={go} reading label="Venues" />
            </div>
          )}
          csvDownload={view === 'pools' ? () => downloadCsv(`origins-${d.dexId}-top-pools`, poolCsvRows(d, poolSort))
            : view === 'survival' ? () => downloadCsv('origins-launch-survival', survivalCsvRows(data, ranked)) : undefined}
          boardExport={{
            csvDownload: () => downloadCsv(`origins-dex-${market.chart === 'venue' ? d.dexId : market.chart}`, marketCsvRows(data, ranked, d.dexId, market)),
            png: market.chart === 'map'
              ? ranked.some((venue) => { const { vol, fees } = dexWindow(venue, '30d'); return (vol ?? 0) > 0 && fees !== null; })
              : market.chart !== 'compare' && (data.dailyVenueSeries?.length ?? 0) > 1,
          }}
          drawerPng={view === 'survival' ? ranked.some((venue) => venue.sampleSize > 0) : Boolean(d.usage24h?.topPools?.length)}
          embed={embedSnippet(`/embed/extinction-lab?dex=${d.dexId}`, `${d.name} · DEX Economics · Origins`)}
          detailsOpen={view !== null}
          onDetailsChange={(open) => setView(open ? 'pools' : null)}
          detailsLabel={narrow ? 'Learn more' : 'Learn more (Pools & Survival) →'}
          source="DeFiLlama · CoinGecko"
          method={
            <>
              <Seg label="DEX analysis" value={view ?? 'pools'} onChange={setView} options={[[ 'pools', 'Top 5 Pools' ], [ 'survival', 'Launch Survival' ]]} />
              {view === 'pools' && <VenueView d={d} sort={poolSort} setSort={setPoolSort} />}
              {view === 'survival' && <SampleView d={d} lab={data} ranked={ranked} onPick={(i) => pick(i, false)} />}
              <h3>Methodology</h3>
              <p>DeFiLlama reports protocol-wide daily volume and fees on complete UTC days. Fee share divides each venue’s fees by the five venues’ daily total. CoinGecko ranks each venue’s top pools by rolling 24-hour volume.</p>
              <p className="obs-method-all">{data.method}</p>
            </>
          }
          onClose={board.close}
        >
          <SheetLead>{market.chart === 'venue' ? venueLead(d) : market.chart === 'all' ? lead : market.chart === 'map' ? 'Effective fee rates across the five tracked Solana DEXs.' : 'Volume, fees and effective fee rates across five Solana DEXs.'}</SheetLead>
          <MarketView lab={data} ranked={ranked} active={d.dexId} onPick={(i) => pick(i, false)} st={market} set={setMarketState} />
        </ObservatorySheet>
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

const lensRaw = (d: DexSurvivalReport, lens: Lens): number => (lens === 'fees' ? (dexWindow(d, '30d').fees ?? 0) : vol30(d));

function lensValue(d: DexSurvivalReport, lens: Lens, max: number): number {
  return max > 0 ? lensRaw(d, lens) / max : 0;
}

function lensLabel(d: DexSurvivalReport, lens: Lens): [string, string] {
  const w = dexWindow(d, '30d');
  if (lens === 'fees') return [w.fees === null ? '—' : fmtUsdShort(w.fees), 'fees 30d'];
  return [w.vol === null ? '—' : fmtUsdShort(w.vol, 2), 'vol 30d'];
}

function HatcheryStage({
  reading,
  ranked,
  index,
  onPick,
  lens,
  split,
  reducedMotion,
  onArrive,
}: {
  reading: boolean;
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
    // Terrace height is proportional to 30-day volume: the band's floor is zero volume, its top the leader.
    const vmax = Math.max(1, ...ranked.map(vol30));
    const stops: Array<[number, number]> = ranked.map((d, i) => [marginL + i * gap, bottom - (vol30(d) / vmax) * (bottom - top)]);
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
    <div ref={ref} inert={reading || undefined} aria-hidden={reading || undefined} className={`lab-stage${reducedMotion ? ' is-still' : ''}${follow ? ' is-follow' : ''}`}>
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
  const accent = VENUE_COLOR[d.dexId];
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
      aria-label={`${rank}. ${d.name}, ${HABITAT[d.dexId].place}: ${value} ${valueLabel}`}
      onClick={onPick}
      onKeyDown={activateOnKey(onPick)}
      style={{ ['--hab' as string]: accent }}
    >
      {/* Hit area: the whole terrace and the air above it. */}
      <rect x={x - flat} y={by - 30} width={flat * 2} height={y - by + 60} fill="transparent" />
      <ellipse className="lab-hab-ring" cx={x} cy={y + 2} rx={flat * 1.05} ry={14 * k} />
      <path d={surfaceCap(profile, x - flat, x + flat, 12 * k)} fill={accent} opacity=".9" />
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
          ['fees', '30d Fees'],
          ['volume', '30d Volume'],
        ] as const
      ).map(([id, label]) => (
        <button key={id} type="button" role="radio" aria-checked={lens === id} className={lens === id ? 'is-on' : undefined} onClick={() => onLens(id)}>
          {label}
        </button>
      ))}
    </div>
  );
}

// --- Embed survival bars (/embed/extinction-lab) -------------------------------------------------

const CHECKPOINTS = ['Day 1', 'Day 7', 'Day 30', 'Today'] as const;

/** Four checkpoint estimates on an absolute 0–100% scale, with Wilson bounds when supplied. */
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
        const lo = c.ciLowPct;
        const hi = c.ciHighPct;
        const labelY = Math.max(top - 4, Y(hi ?? r) - 6);
        return (
          <g key={k} className={k === 'Today' ? 'is-today' : k === 'Day 30' ? 'is-key' : undefined}>
            <rect x={x} y={Y(r)} width={colW} height={Math.max(1, bottom - Y(r))} rx={6} className="lab-bars-bar" />
            {lo != null && hi != null && <>
              <rect x={x - 3} y={Y(hi)} width={colW + 6} height={Math.max(1, Y(lo) - Y(hi))} rx={4} className="lab-bars-band" />
              <line x1={x + colW / 2} x2={x + colW / 2} y1={Y(hi)} y2={Y(lo)} className="lab-bars-whisker" />
            </>}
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
