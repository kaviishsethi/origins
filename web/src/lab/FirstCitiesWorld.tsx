// RWAs vs. Wall Street (/lab, the Data Biome's front door): a scrollytelling observatory. A twilight
// promenade stays live in the sticky stage while four chapters scroll beside it (below it on phones);
// the chapter the reader is on walks the gecko to its landmark and pans the camera there.
//   1 · The RWA Stack (glass vault towers): Scale ↔ Turnover re-heights the towers; a dumbbell row
//       lights its tower and a tower selects its row. Top Products Leaders folds out underneath.
//   2 · 24/7 vs. NYSE (clocktower): ▶ Play 168h, or scrubbing an hour, turns the clock hands, cycles the
//       sky (sunset → midnight → dawn) and lights the skyline brighter with off-hours volume.
//   3 · Solana RWAs (exchange plaza): the full paginated catalog; a tracked asset's row spotlights its
//       citizen on the plaza.
//   4 · Tokenized Gold (gold strata mountain): scrubbing the complete-day series sets the gold fill.
// ?board=1…4 (or stack|clock|plaza|gold; the old hall/mint ids still resolve) scrolls to a chapter.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { RwaBiomeData, SolanaRwaAsset, TradFiScaleItem } from '../../../shared/types.ts';
import { ART, ArtSharedDefs, ArtSprite } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas, type GeckoPose } from '../anim/index.ts';
import { ATMOSPHERE_DEFS, createRng, filmFinish } from '../world/atmosphere.ts';
import { FIRST_CITIES_PALETTE } from '../world/palettes.ts';
import { fmtCompactUsd, fmtDateStr } from '../world/terrain.ts';
import { Attribution } from '../components/Attribution.tsx';
import { Moon, SkyLayer, buildTowers, ridgeBand, ridgeFn } from './BiomeBackdrop.tsx';
import { SkyIcon } from './LabIcon.tsx';
import { fmtCount, fmtShare, fmtUsdShort } from './labData.ts';
import {
  CLASS_NAME,
  ClockBoard,
  ClockDetails,
  GoldBoard,
  GoldDetails,
  ProductsLeaders,
  SolanaBoard,
  SolanaDetails,
  StackBoard,
  StackDetails,
  exportGoldCsv,
  exportHourlyCsv,
  goldComplete,
  stackClasses,
  useCatalogQuery,
  type StackView,
} from './RwaBiome.tsx';
import { embedSnippet } from './share.ts';
import type { Resource } from './useExtinctionLab.ts';
import '../styles/rwa-boards.css';
import {
  Chapter,
  GroupedTowerRow,
  ScrollyWorld,
  WalkingGecko,
  activateOnKey,
  buildTerrain,
  cameraTransform,
  groundBand,
  initialChapter,
  setLabParams,
  surfaceCap,
  useDeepLinkJump,
  useElementSize,
  useScrolly,
  useWorldKeys,
  type ChapterTab,
} from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);
const PAL = FIRST_CITIES_PALETTE;

type ChapterId = 'stack' | 'clock' | 'plaza' | 'gold';
const CHAPTERS: ReadonlyArray<{ id: ChapterId; sign: string; title: string; accent: string; source: string; method: string }> = [
  {
    id: 'stack',
    sign: 'RWA Stack',
    title: 'The RWA Stack',
    accent: '#6ea8fe',
    source: 'CoinGecko · TradFi benchmarks',
    method: 'Onchain value is each CoinGecko RWA category’s market cap; the TradFi market is the cited benchmark (gold at the live tokenized gold price). Share = onchain ÷ TradFi; the multiple is TradFi ÷ onchain. Turnover = category 24h volume ÷ market cap. Top Products are CoinGecko’s largest tokenized Treasury funds and tokenized stocks by all-chain market cap; a dash means CoinGecko reports no 24h volume.',
  },
  {
    id: 'clock',
    sign: '24/7 vs. NYSE',
    title: '24/7 vs. NYSE',
    accent: '#f4b942',
    source: 'CoinGecko · NYSE',
    method: 'Each hour is tagged NYSE open or closed at its midpoint (weekends, holidays and early closes count as closed). Off-hours volume is the share of the top Solana pool’s 168 hourly candles traded while the NYSE was closed. Spread compares the Solana price with CoinGecko’s tokenized reference price.',
  },
  {
    id: 'plaza',
    sign: 'Solana RWAs',
    title: 'Solana RWAs',
    accent: '#4fd1a5',
    source: 'CoinGecko · DeFiLlama · Tokens.xyz',
    method: 'Verified Solana value uses chain-specific registry figures and CoinGecko’s SPL supply × price where available. DeFiLlama measures protocol TVL separately.',
  },
  {
    id: 'gold',
    sign: 'Gold',
    title: 'Tokenized Gold',
    accent: '#f4b942',
    source: 'CoinGecko',
    method: 'Market cap is CoinGecko’s tokenized-gold RWA series; its latest close is the gold value on The RWA Stack. Implied supply = market cap ÷ gold price per troy ounce, so “Indexed to 100” splits growth into new tokenized ounces and gold’s own price.',
  },
];
const IDS = CHAPTERS.map((c) => c.id);
const TABS: ChapterTab[] = CHAPTERS.map((c) => ({ id: c.id, label: c.sign, color: c.accent }));
/** Promenade heights: gentle, a city street rather than a mountain path. */
const HEIGHTS = [0.15, 0.5, 0.75, 0.3];
/** Room each district needs, relative to the others (the plaza holds seven citizens, the vault five towers). */
const WEIGHTS = [1.15, 0.8, 1.7, 0.95];
/** Where the gecko stands on each district's plateau, as a share of its half-width (beside the landmark). */
const STAND = [0.86, -0.62, -0.82, -0.78];
/** Startled by how small onchain still is at the Vault; cheering the citizens on the Plaza. */
const POSE: Record<ChapterId, GeckoPose> = { stack: 'startled', clock: 'walk', plaza: 'cheer', gold: 'walk' };

/** Wall Street time, for the clock face and the sky. */
function nyTime(ts: number): { h: number; m: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date(ts));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { h: get('hour') % 24, m: get('minute') };
}

/** The sky at a Wall Street hour: full day 08:30–17:00, a warm band at sunset and dawn, night between. */
function skyMix(hour: number): { day: number; dusk: number } {
  const ramp = (x: number, a: number, b: number) => Math.max(0, Math.min(1, (x - a) / (b - a)));
  const day = ramp(hour, 6.5, 8.5) * (1 - ramp(hour, 17, 19));
  const dusk = Math.max(0, 1 - Math.abs(hour - 18.2) / 2) + Math.max(0, 1 - Math.abs(hour - 6.3) / 1.6);
  return { day, dusk: Math.min(1, dusk) };
}

export function FirstCitiesWorld({
  rwa,
  split,
  reducedMotion,
  keysEnabled,
}: {
  rwa: Resource<RwaBiomeData>;
  split: boolean;
  reducedMotion: boolean;
  keysEnabled: boolean;
}) {
  const data = rwa.data;
  const [deep] = useState(() => initialChapter(IDS, { hall: 'stack', mint: 'gold' }));
  const { active, jump, register } = useScrolly(CHAPTERS.length, Math.max(0, deep), reducedMotion);
  useDeepLinkJump(deep, Boolean(data), jump);
  useEffect(() => setLabParams({ board: active === 0 ? null : String(active + 1) }), [active]);
  useWorldKeys(keysEnabled, CHAPTERS.length, active, jump, () => undefined);

  // Chapter 1
  const [stackView, setStackView] = useState<StackView>('scale');
  const [scaleId, setScaleId] = useState<TradFiScaleItem['id']>('stablecoins');
  const [stackHot, setStackHot] = useState<TradFiScaleItem['id'] | null>(null);
  // Chapter 2
  const [tickerId, setTickerId] = useState('');
  const [hourIdx, setHourIdx] = useState<number | null>(null);
  const [manualDay, setManualDay] = useState(false);
  // Chapter 3
  const [assetId, setAssetId] = useState('');
  const [assetHot, setAssetHot] = useState<string | null>(null);
  const catalog = useCatalogQuery(Boolean(data));
  // Chapter 4
  const [goldIdx, setGoldIdx] = useState<number | null>(null);

  const citizens = useMemo(() => (data ? [...data.solanaAssets].sort((a, b) => (b.holdersCount ?? -1) - (a.holdersCount ?? -1)) : []), [data]);
  const asset = data?.offHours.find((x) => x.coinId === tickerId) ?? data?.offHours[0];
  const hour = asset && hourIdx !== null ? (asset.hourlyPoints[hourIdx] ?? null) : null;
  const maxVol = useMemo(() => Math.max(1, ...(asset?.hourlyPoints.map((p) => p.volumeUsd ?? 0) ?? [])), [asset]);
  const nyseOpen = hour ? hour.nyseOpen : manualDay;
  const clockTs = hour?.ts ?? Date.now();
  const skyHour = hour ? (({ h, m }) => h + m / 60)(nyTime(hour.ts)) : manualDay ? 12.5 : 22;
  // Off-hours candles light the skyline in proportion to their volume (square root, so quiet hours still read).
  const glow = hour ? (hour.nyseOpen ? 0.3 : 0.45 + 0.55 * Math.sqrt((hour.volumeUsd ?? 0) / maxVol)) : manualDay ? 0.3 : 0.9;
  const gold = useMemo(() => (data ? goldComplete(data) : []), [data]);
  const goldMax = Math.max(1, ...gold.map((p) => p.marketCapUsd));
  const goldPt = gold[goldIdx ?? gold.length - 1];

  const embed = embedSnippet('/embed/rwa', 'RWAs vs. Wall Street · Origins', 680);
  const toChapter = (i: number) => {
    if (i !== active) jump(i);
  };

  const stage = (
    <CityStage
      data={data}
      citizens={citizens}
      index={active}
      onPick={toChapter}
      stackView={stackView}
      scaleId={scaleId}
      stackLit={stackHot}
      onScale={(id) => {
        setScaleId(id);
        toChapter(0);
      }}
      nyseOpen={nyseOpen}
      skyHour={skyHour}
      glow={glow}
      clockTs={clockTs}
      onSky={() => {
        setHourIdx(null);
        setManualDay((v) => !v);
        toChapter(1);
      }}
      assetId={assetHot ?? (assetId || citizens[0]?.coinId || '')}
      onAsset={(id) => {
        setAssetId(id);
        toChapter(2);
      }}
      goldLevel={goldPt ? goldPt.marketCapUsd / goldMax : 0}
      goldLabel={goldPt ? `${fmtUsdShort(goldPt.marketCapUsd)} · ${fmtDateStr(goldPt.date)}` : ''}
      split={split}
      reducedMotion={reducedMotion}
    />
  );

  const loading = (
    <div className="lab-state" role={rwa.loading ? 'status' : 'alert'}>
      {rwa.loading ? (
        <p>Reading tokenized stocks, gold and dollars from CoinGecko…</p>
      ) : (
        <>
          <p>{rwa.error ?? 'This world is still being built.'}</p>
          <button type="button" className="origins-btn origins-btn-primary" onClick={rwa.retry}>
            Try again
          </button>
        </>
      )}
    </div>
  );

  const method = (c: (typeof CHAPTERS)[number], extra: ReactNode) => (
    <>
      <p>{c.method}</p>
      {data && extra}
      {data?.method && <p className="obs-method-all">{data.method}</p>}
    </>
  );
  const [stack, clock, plaza, goldCh] = CHAPTERS;

  return (
    <ScrollyWorld
      className="lab-world lab-world-city"
      stage={stage}
      tabs={TABS}
      active={active}
      onJump={jump}
      intro={
        <header className="scrolly-intro">
          <h1 className="scrolly-title">RWAs vs. Wall Street</h1>
          <p className="scrolly-dek">How much of the real-world economy already trades onchain, when it trades, and where Solana stands. Scroll, and the world follows.</p>
          <p className="scrolly-credit">
            <Attribution variant="compact" />
          </p>
        </header>
      }
    >
      <Chapter
        index={0}
        id={stack.id}
        kicker={stack.title}
        accent={stack.accent}
        register={register(0)}
        source={stack.source}
        embed={embed}
        exports={
          data
            ? {
                png: {
                  slug: 'rwa-stack',
                  title: 'The RWA Stack',
                  scope: stackView === 'scale' ? 'Onchain value against the TradFi benchmark · log scale' : 'Daily turnover · 24h volume ÷ onchain value',
                },
                csvHref: '/api/rwa.csv',
              }
            : undefined
        }
        method={method(stack, <StackDetails data={data!} />)}
      >
        {data ? (
          <>
            <StackBoard data={data} view={stackView} onView={setStackView} selected={scaleId} onSelect={setScaleId} hot={stackHot} onHot={setStackHot} />
            <ProductsLeaders data={data} />
          </>
        ) : (
          loading
        )}
      </Chapter>

      <Chapter
        index={1}
        id={clock.id}
        kicker={clock.title}
        accent={clock.accent}
        register={register(1)}
        source={clock.source}
        embed={embed}
        exports={
          data && asset
            ? {
                png: { slug: 'rwa-24-7-nyse', title: '24/7 vs. NYSE', scope: `$${asset.symbol} hourly over 7 days · NYSE open hours shaded` },
                csvDownload: () => exportHourlyCsv(data),
                csvLabel: 'Hourly CSV',
              }
            : undefined
        }
        method={method(clock, <ClockDetails data={data!} tickerId={asset?.coinId ?? ''} />)}
      >
        {data ? (
          <ClockBoard
            data={data}
            tickerId={asset?.coinId ?? ''}
            onTicker={(id) => {
              setTickerId(id);
              setHourIdx(null);
            }}
            hourIdx={hourIdx}
            onHourIdx={setHourIdx}
            reducedMotion={reducedMotion}
          />
        ) : (
          loading
        )}
      </Chapter>

      <Chapter
        index={2}
        id={plaza.id}
        kicker={plaza.title}
        accent={plaza.accent}
        register={register(2)}
        source={data && !data.solanaCatalog?.note.includes('Tokens.xyz') ? 'CoinGecko · DeFiLlama' : plaza.source}
        embed={embed}
        exports={{ csvHref: catalog.csvHref, csvLabel: 'Catalog CSV' }}
        method={method(plaza, <SolanaDetails data={data!} />)}
      >
        {data ? <SolanaBoard data={data} selected={assetHot ?? assetId} query={catalog} onSpotlight={setAssetHot} /> : loading}
      </Chapter>

      <Chapter
        index={3}
        id={goldCh.id}
        kicker={goldCh.title}
        accent={goldCh.accent}
        register={register(3)}
        source={goldCh.source}
        embed={embed}
        exports={
          data && gold.length > 1
            ? { png: { slug: 'tokenized-gold', title: 'Tokenized Gold', scope: `${gold.length} complete days · ${fmtDateStr(gold[0].date)} – ${fmtDateStr(gold[gold.length - 1].date)}` }, csvDownload: () => exportGoldCsv(data) }
            : undefined
        }
        method={method(goldCh, <GoldDetails data={data!} />)}
      >
        {data ? <GoldBoard data={data} scrub={[goldIdx, setGoldIdx]} /> : loading}
      </Chapter>
    </ScrollyWorld>
  );
}

// --- The stage --------------------------------------------------------------------------------

interface StageProps {
  data: RwaBiomeData | null;
  citizens: SolanaRwaAsset[];
  index: number;
  onPick: (i: number) => void;
  stackView: StackView;
  scaleId: TradFiScaleItem['id'];
  stackLit: TradFiScaleItem['id'] | null;
  onScale: (id: TradFiScaleItem['id']) => void;
  nyseOpen: boolean;
  /** Wall Street hour (0–24) the sky is drawn for. */
  skyHour: number;
  /** Skyline window brightness, 0–1. */
  glow: number;
  clockTs: number;
  onSky: () => void;
  assetId: string;
  onAsset: (id: string) => void;
  /** Gold fill on the strata mountain, 0–1 of the series' peak market cap. */
  goldLevel: number;
  goldLabel: string;
  split: boolean;
  reducedMotion: boolean;
}

function CityStage(p: StageProps) {
  const { index, split, reducedMotion, nyseOpen, skyHour, glow } = p;
  const [ref, { w, h }] = useElementSize<HTMLDivElement>();
  // Handlers are fresh closures every parent render; read them through a ref so the memoized district
  // art below does not rebuild when only the sky changes.
  const cb = useRef(p);
  cb.current = p;

  const geo = useMemo(() => {
    if (!w || !h) return null;
    // A street wider than the stage: the camera pans to centre the chapter's landmark.
    // The vault's five towers sit centred on the first stop: leave them room at the street's start.
    const marginL = split ? 150 : Math.max(190, w * 0.3);
    const marginR = split ? 120 : 170;
    const steps = WEIGHTS.slice(1).map((wt, i) => (wt + WEIGHTS[i]) / 2);
    const units = steps.reduce((a, b) => a + b, 0);
    const unit = split ? 250 : Math.max(300, w * 0.52);
    const worldW = Math.max(w, marginL + marginR + units * unit);
    const gap = (worldW - marginL - marginR) / units;
    // Landmarks stand in the lower half, above the chapter rail.
    const top = h * (split ? 0.6 : 0.56);
    const bottom = h * (split ? 0.72 : 0.68);
    let cx = marginL;
    const stops: Array<[number, number]> = CHAPTERS.map((_, i) => {
      if (i > 0) cx += steps[i - 1] * gap;
      return [cx, top + HEIGHTS[i] * (bottom - top)];
    });
    const k = Math.max(0.34, Math.min(0.95, gap / 300, h / (split ? 560 : 900)));
    const flats = WEIGHTS.map((wt) => gap * wt * 0.36);
    const terrain = buildTerrain(stops, flats, 14 * k, stops.map(([x], i) => x + STAND[i] * flats[i]));
    const rng = createRng(2027);
    const skyBase = h * (split ? 0.6 : 0.58);
    const towers = buildTowers(rng, -w * 0.3, worldW + w * 0.3, skyBase, Math.max(0.5, k), Math.round((worldW + w * 0.6) / 70));
    const far = ridgeFn(skyBase + 10, 10 * k, 0.7);
    // Nothing a landmark draws may rise above this line (the stage's top edge, plus air).
    const ceil = split ? 10 : 56;
    return { worldW, gap, stops, k, flats, terrain, skyBase, towers, far, ceil };
  }, [w, h, split]);

  const zoom = reducedMotion || split ? 1 : 1.04;
  const [ax, ay] = geo?.stops[index] ?? [0, 0];
  const tx = geo ? Math.max(w - geo.worldW, Math.min(0, w / 2 - ax)) : 0;
  // Convert the stage gutters into the camera's SVG coordinates.
  const gutter = split ? 14 : 24;
  const offset = tx + ax * (1 - zoom);
  const labelLeft = (gutter + 2 - offset) / zoom;
  const labelRight = (w - gutter - 2 - offset) / zoom;

  const { data, citizens, stackView, scaleId, stackLit, assetId, clockTs, goldLevel, goldLabel } = p;
  const minute = Math.floor(clockTs / 60000);
  const districts = useMemo(() => {
    if (!geo) return null;
    return CHAPTERS.map((d, i) => {
      const [x, y] = geo.stops[i];
      return (
        <District key={d.id} i={i} x={x} y={y} k={geo.k} flat={geo.flats[i]} profile={geo.terrain.profile} active={i === index} onPick={() => cb.current.onPick(i)} label={split ? '' : districtStat(d.id, data)} badge={!split}>
          {d.id === 'stack' && data && (
            <VaultTowers x={x} y={y} k={geo.k} ceil={geo.ceil} items={data.tradfiScale} view={stackView} selected={scaleId} lit={stackLit} onSelect={(id) => cb.current.onScale(id)} compact={split} labelLeft={index === 0 ? labelLeft : undefined} labelRight={labelRight} />
          )}
          {d.id === 'clock' && <ClockTower x={x} y={y} k={geo.k} ceil={geo.ceil} day={nyseOpen} ts={minute * 60000} onSky={() => cb.current.onSky()} compact={split} />}
          {d.id === 'plaza' && <Plaza x={x + geo.flats[i] * 0.16} y={y} k={geo.k} width={geo.flats[i] * 1.62} citizens={citizens} selected={assetId} onSelect={(id) => cb.current.onAsset(id)} reducedMotion={reducedMotion} />}
          {d.id === 'gold' && <GoldMountain x={x} y={y} k={geo.k} width={geo.flats[i] * 1.5} ceil={geo.ceil} level={goldLevel} label={goldLabel} />}
        </District>
      );
    });
  }, [geo, index, data, citizens, stackView, scaleId, stackLit, assetId, nyseOpen, minute, split, reducedMotion, labelLeft, labelRight, goldLevel, goldLabel]);

  const cam = cameraTransform(tx, 0, ax, ay, zoom);
  const farShift = tx * 0.35;
  const sky = skyMix(skyHour);
  const sunX = w * (0.2 + 0.6 * Math.max(0, Math.min(1, (skyHour - 7) / 11)));

  return (
    <div ref={ref} className={`lab-stage${reducedMotion ? ' is-still' : ''}`}>
      {geo && (
        <svg className="lab-stage-svg" viewBox={`0 0 ${w} ${h}`} width={w} height={h} data-sky-hour={skyHour.toFixed(2)}>
          <g dangerouslySetInnerHTML={{ __html: ATMOSPHERE_DEFS }} />
          <ArtSharedDefs />
          <defs>
            <linearGradient id="fc-day" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3f7fe6" />
              <stop offset=".6" stopColor="#8ec0ff" />
              <stop offset="1" stopColor="#ffe2a8" />
            </linearGradient>
            <linearGradient id="fc-dusk" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#2a2466" />
              <stop offset=".55" stopColor="#a8507e" />
              <stop offset="1" stopColor="#ffb26b" />
            </linearGradient>
            <linearGradient id="fc-glass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#dfe6ff" stopOpacity=".34" />
              <stop offset="1" stopColor="#9fb4ff" stopOpacity=".12" />
            </linearGradient>
          </defs>
          <SkyLayer id="fc" pal={PAL} w={w} h={h} horizon={geo.skyBase} starCount={split ? 50 : 90} />
          {/* The sky is pre-mounted layers (night beneath, then day, then the sunset/dawn glow on top) whose
              opacities follow the Wall Street hour, so playing the week only touches a few opacities a frame. */}
          <g className="lab-fc-layer is-live" style={{ opacity: 1 - sky.day }}>
            <Moon id="fc" cx={w * 0.82} cy={h * (split ? 0.22 : 0.16)} r={Math.min(40, h * 0.05)} kind="pale" crescentFill={PAL.sky[0]} />
          </g>
          <g className="lab-fc-layer is-live" style={{ opacity: sky.day }}>
            <rect width={w} height={h} fill="url(#fc-day)" />
            <circle cx={sunX} cy={h * 0.16} r={Math.min(110, h * 0.14)} fill="url(#origins-sun)" />
            <circle cx={sunX} cy={h * 0.16} r={Math.min(30, h * 0.04)} fill="#fff6dc" />
          </g>
          <g className="lab-fc-layer is-live" style={{ opacity: sky.dusk }}>
            <rect width={w} height={h} fill="url(#fc-dusk)" />
          </g>

          <g className="lab-cam" style={{ transform: `translateX(${f1(farShift)}px)` }}>
            <g className="lab-fc-lit is-live" style={{ opacity: glow }}>
              <GroupedTowerRow towers={geo.towers} baseY={geo.skyBase} sc={Math.max(0.5, geo.k)} />
            </g>
            <path d={ridgeBand(geo.far, -w, geo.worldW + w, h)} fill={PAL.far} />
          </g>

          <g className="lab-cam" style={{ transform: cam }}>
            {geo.terrain.valleys.map(([vx, vy], i) => (
              <ArtSprite key={i} name="first-cities" x={vx} y={vy + 6} scale={Math.min(0.5, geo.k * 0.5)} flipX={i % 2 === 1} />
            ))}
            {PAL.ground.map((c, i) => (
              <path key={i} d={groundBand(geo.terrain.profile, -w, geo.worldW + w, h + 60, [0, 8, 40, 100, 190][i] * geo.k)} fill={c} />
            ))}
            <Promenade terrain={geo.terrain} />
            {districts}
            <WalkingGecko
              terrain={geo.terrain}
              index={index}
              arrivePose={(i) => POSE[CHAPTERS[i].id]}
              scale={Math.max(0.36, Math.min(0.72, geo.k * 0.8))}
              reducedMotion={reducedMotion}
            />
          </g>
          <g pointerEvents="none" dangerouslySetInnerHTML={{ __html: filmFinish(w, h, true, false) }} />
        </svg>
      )}
      <ParticleCanvas mode="stars" intensity={0.15 + 0.55 * (1 - sky.day)} scrollVelocity={0} reducedMotion={reducedMotion} showGrain />
    </div>
  );
}

function districtStat(id: ChapterId, data: RwaBiomeData | null): string {
  if (!data) return '';
  if (id === 'stack') {
    const ex = stackClasses(data.tradfiScale).filter((x) => x.id !== 'stablecoins').reduce((t, x) => t + x.tokenizedUsd, 0);
    return ex ? `${fmtCompactUsd(ex)} ex-stables` : '';
  }
  if (id === 'clock') {
    const a = data.offHours[0];
    if (a?.offHoursVolumeSharePct !== undefined) return `${Math.round(a.offHoursVolumeSharePct)}% of vol off-hours`;
    return a ? `${Math.round(a.offHoursTimeSharePct)}% of hours closed` : '';
  }
  if (id === 'plaza') {
    const n = data.solanaCatalog?.totalCount;
    if (n) return `${n.toLocaleString('en-US')} tokens`;
    return data.totalSolanaRwaTvlUsd ? `${fmtUsdShort(data.totalSolanaRwaTvlUsd)} TVL` : '';
  }
  return '';
}

/** The glowing promenade the gecko walks. */
function Promenade({ terrain }: { terrain: ReturnType<typeof buildTerrain> }) {
  const d = terrain.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${f1(x)},${f1(y + 2)}`).join(' ');
  return (
    <g className="lab-fc-promenade" aria-hidden>
      <path d={d} className="lab-fc-promenade-glow" />
      <path d={d} className="lab-fc-promenade-line" />
    </g>
  );
}

function District({
  i,
  x,
  y,
  k,
  flat,
  profile,
  active,
  onPick,
  label,
  badge,
  children,
}: {
  i: number;
  x: number;
  y: number;
  k: number;
  flat: number;
  profile: (x: number) => number;
  active: boolean;
  onPick: () => void;
  label: string;
  badge: boolean;
  children: ReactNode;
}) {
  const d = CHAPTERS[i];
  const name = `${i + 1} · ${d.sign}`;
  const bw = Math.max(name.length, label.length) * 6.6 + 24;
  return (
    <g className={`lab-hab lab-district${active ? ' is-active' : ''}`} style={{ ['--hab' as string]: d.accent }}>
      <g role="button" tabIndex={0} aria-pressed={active} aria-label={`${i + 1}. ${d.title}${label ? `: ${label}` : ''}. Scroll to its chapter`} onClick={onPick} onKeyDown={activateOnKey(onPick)}>
        <rect x={x - flat} y={y - 260 * k} width={flat * 2} height={300 * k} fill="transparent" />
        <ellipse className="lab-hab-ring" cx={x} cy={y + 2} rx={flat * 1.02} ry={12 * k} />
        <path d={surfaceCap(profile, x - flat, x + flat, 8 * k)} fill={d.accent} opacity=".55" />
      </g>
      {children}
      {badge ? (
        <g className="lab-hab-badge" style={{ transform: `translate(${f1(x)}px, ${f1(y + 44 * k + 22)}px)` }} pointerEvents="none">
          <rect x={-bw / 2} y={-30} width={bw} height={label ? 44 : 28} rx={12} />
          <text className="lab-hab-badge-name" x={0} y={-12} textAnchor="middle">
            {name}
          </text>
          {label && (
            <text className="lab-hab-badge-unit" x={0} y={5} textAnchor="middle">
              {label}
            </text>
          )}
        </g>
      ) : null}
    </g>
  );
}

/** The clocktower: its face shows Wall Street time for the hour being read; its pill turns the sky. */
function ClockTower({ x, y, k, ceil, day, ts, onSky, compact }: { x: number; y: number; k: number; ceil: number; day: boolean; ts: number; onSky: () => void; compact: boolean }) {
  const tw = 66 * k;
  // The spire's tip stays under `ceil`.
  const th = Math.max(110 * k, Math.min(290 * k, y - ceil - 54 * k));
  const top = y - th;
  const fy = top + 40 * k;
  const r = 27 * k;
  // Hands turn continuously: angles count hours since 2026 (Wall Street time), never wrapping at 12, so
  // playing the week eases every hand forward instead of spinning it back across the top.
  const { h } = nyTime(ts);
  const offset = ((h - new Date(ts).getUTCHours() + 36) % 24) - 12;
  const hours = (ts - EPOCH) / 3_600_000 + offset;
  const ha = hours * 30;
  const ma = hours * 360;
  const label = day ? 'NYSE open' : 'NYSE closed';
  // Icon and label sit left-aligned behind a fixed 12 px inset; the pill hugs each label's width.
  const bw = day ? 104 : 113;
  return (
    <g>
      <path d={`M${f1(x - tw * 0.38)},${f1(top)} L${f1(x)},${f1(top - 54 * k)} L${f1(x + tw * 0.38)},${f1(top)}Z`} fill="#3a4cb4" />
      <rect x={x - tw / 2} y={top} width={tw} height={th + 8} rx={6 * k} fill="#2a3a9a" />
      <rect x={x - tw / 2} y={top} width={tw * 0.26} height={th + 8} rx={6 * k} fill="#fff" opacity=".07" />
      <circle cx={x} cy={fy} r={r * 1.6} fill="#ffd27a" opacity={day ? 0.1 : 0.22} />
      <circle cx={x} cy={fy} r={r} fill="#fff6dc" stroke="#ffd27a" strokeWidth={3 * k} />
      <g className="lab-fc-hand" style={{ transform: `rotate(${ha}deg)`, transformOrigin: `${f1(x)}px ${f1(fy)}px` }} data-hand="hour">
        <path d={`M${f1(x)},${f1(fy)} L${f1(x)},${f1(fy - r * 0.55)}`} stroke="#15122a" strokeWidth={3.4 * k} strokeLinecap="round" />
      </g>
      <g className="lab-fc-hand" style={{ transform: `rotate(${ma}deg)`, transformOrigin: `${f1(x)}px ${f1(fy)}px` }} data-hand="minute">
        <path d={`M${f1(x)},${f1(fy)} L${f1(x)},${f1(fy - r * 0.82)}`} stroke="#15122a" strokeWidth={2.2 * k} strokeLinecap="round" />
      </g>
      <circle cx={x} cy={fy} r={2.6 * k} fill="#15122a" />
      <g className={`lab-fc-windows${day ? ' is-dim' : ''}`}>
        {[0.42, 0.6, 0.78].map((f) => (
          <rect key={f} className="lab-fc-window" x={x - 8 * k} y={top + th * f} width={16 * k} height={10 * k} rx={2 * k} fill="#ffd98a" />
        ))}
      </g>
      <g
        className={`lab-fc-skypill${day ? ' is-day' : ''}`}
        role="button"
        tabIndex={0}
        aria-pressed={day}
        aria-label={day ? 'NYSE open: switch the sky to NYSE closed' : 'NYSE closed: switch the sky to NYSE open'}
        onClick={onSky}
        onKeyDown={activateOnKey(onSky)}
        transform={compact ? `translate(${f1(x + tw / 2 + bw / 2 + 8)} ${f1(fy)})` : `translate(${f1(x)} ${f1(fy + r + 22)})`}
      >
        <rect x={-bw / 2} y={-22} width={bw} height={44} style={{ fill: 'transparent', stroke: 'none' }} />
        <rect x={-bw / 2} y={-14} width={bw} height={28} rx={14} />
        <SkyIcon day={day} x={-bw / 2 + 12} y={-7} />
        <text x={-bw / 2 + 32} y={4.5}>
          {label}
        </text>
      </g>
    </g>
  );
}

const EPOCH = Date.UTC(2026, 0, 1);

/** Each tower stands for what it measures: the TradFi benchmark at Scale, the onchain class at Turnover. */
const TOWER_NAME: Record<TradFiScaleItem['id'], string> = { stablecoins: 'US M2', 'private-credit': 'Credit', treasuries: 'Treasuries', gold: 'Gold', equities: 'US stocks' };
const TURNOVER_NAME: Record<TradFiScaleItem['id'], string> = { stablecoins: 'Stables', 'private-credit': 'Credit', treasuries: 'Treasuries', gold: 'Gold', equities: 'Stocks' };
const turnoverPct = (v: number) => `${v < 1 ? v.toFixed(2) : v.toFixed(1)}%`;

/**
 * Glass monoliths at linear scale. Scale: each is its TradFi market, with the glowing sliver that is
 * onchain. Turnover: each is the onchain class's daily turnover. Heights change by an eased scaleY, so
 * the toggle visibly re-heights the skyline; the labels ride the same distance.
 */
function VaultTowers({
  x,
  y,
  k,
  ceil,
  items,
  view,
  selected,
  lit,
  onSelect,
  compact,
  labelLeft,
  labelRight,
}: {
  x: number;
  y: number;
  k: number;
  ceil: number;
  items: TradFiScaleItem[];
  view: StackView;
  selected: TradFiScaleItem['id'];
  lit: TradFiScaleItem['id'] | null;
  onSelect: (id: TradFiScaleItem['id']) => void;
  compact: boolean;
  labelLeft?: number;
  labelRight: number;
}) {
  const list = stackClasses(items);
  // The tallest tower's three stacked labels (share, value, name: ~50 px) stay under `ceil`.
  const maxH = Math.max(70 * k, Math.min(290 * k, y - ceil - 52));
  const val = (s: TradFiScaleItem) => (view === 'scale' ? s.tradfiUsd : (s.dailyTurnoverPct ?? 0));
  const maxV = Math.max(1e-9, ...list.map(val));
  const mw = 42 * k;
  const gap = compact ? Math.max(12, 48 - mw) : Math.max(40, 26 * k);
  const total = list.length * mw + (list.length - 1) * gap;
  return (
    <g data-view={view}>
      {list.map((s, i) => {
        const mx = x - total / 2 + i * (mw + gap);
        const mh = Math.max(3, (val(s) / maxV) * maxH);
        const on = s.id === selected;
        const hot = s.id === lit;
        const pick = () => onSelect(s.id);
        // Labels stack above each tower; on a phone only the selected (or lit) tower speaks.
        const speak = on || hot || !compact;
        const turnover = s.dailyTurnoverPct ?? 0;
        return (
          <g
            key={s.id}
            className={`lab-vault${on ? ' is-on' : ''}${hot ? ' is-hot' : ''}`}
            data-tower={s.id}
            data-height={mh.toFixed(1)}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={
              view === 'scale'
                ? `${CLASS_NAME[s.id]}: ${fmtCompactUsd(s.tradfiUsd)} ${s.tradfiLabel}, of which ${fmtShare(s.sharePct)} is onchain`
                : `${CLASS_NAME[s.id]}: ${turnoverPct(turnover)} daily turnover`
            }
            onClick={pick}
            onKeyDown={activateOnKey(pick)}
          >
            {compact && <rect x={mx + (mw - 44) / 2} y={y - Math.max(44, mh)} width={44} height={Math.max(44, mh)} fill="transparent" />}
            <g className="lab-vault-body" style={{ transform: `scaleY(${(mh / maxH).toFixed(4)})`, transformOrigin: `${f1(mx)}px ${f1(y)}px` }}>
              <rect x={mx} y={y - maxH} width={mw} height={maxH} rx={4 * k} fill="url(#fc-glass)" className="lab-vault-glass" />
              <rect x={mx + mw * 0.12} y={y - maxH + 6} width={mw * 0.1} height={Math.max(0, maxH - 12)} rx={2} fill="#fff" opacity=".22" />
              {view === 'scale' && <rect x={mx + mw - 11 * k} y={y - Math.max(3, maxH * (s.sharePct / 100))} width={9 * k} height={Math.max(3, maxH * (s.sharePct / 100))} rx={1.5} fill="#f4b942" />}
            </g>
            {view === 'scale' && <circle cx={mx + mw - 6.5 * k} cy={y - Math.max(3, mh * (s.sharePct / 100))} r={9 * k} fill="#f4b942" opacity=".3" className="lab-vault-spark" />}
            {speak && (
              <g className="lab-vault-lift" style={{ transform: `translateY(${f1(-mh)}px)` }}>
                <VaultLabel
                  x={mx + mw / 2}
                  y={y}
                  share={on || hot ? (view === 'scale' ? `${fmtShare(s.sharePct)} onchain` : `${fmtUsdShort(s.volume24hUsd ?? 0)} / 24h`) : null}
                  value={view === 'scale' ? fmtCompactUsd(s.tradfiUsd) : turnoverPct(turnover)}
                  name={view === 'scale' ? TOWER_NAME[s.id] : TURNOVER_NAME[s.id]}
                  left={i === 0 || compact ? labelLeft : undefined}
                  right={labelRight}
                />
              </g>
            )}
          </g>
        );
      })}
    </g>
  );
}

function VaultLabel({ x, y, share, value, name, left, right }: {
  x: number; y: number; share: string | null; value: string; name: string; left?: number; right: number;
}) {
  const ref = useRef<SVGGElement>(null);
  const [shift, setShift] = useState(0);
  useLayoutEffect(() => {
    const label = ref.current;
    if (!label || left === undefined) {
      setShift(0);
      return;
    }
    const measure = () => {
      const box = label.getBBox();
      setShift(Math.max(left - box.x, Math.min(0, right - box.x - box.width)));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(label);
    return () => observer.disconnect();
  }, [x, share, value, name, left, right]);
  return (
    <g ref={ref} transform={`translate(${shift} 0)`} textAnchor="middle" pointerEvents="none">
      {share && <text className="lab-vault-share" x={x} y={y - 36}>{share}</text>}
      <text className="lab-vault-value" x={x} y={y - 21}>{value}</text>
      <text className="lab-vault-name" x={x} y={y - 8}>{name}</text>
    </g>
  );
}

/**
 * One citizen per Solana RWA, scaled by holder count (size grows with the square root, so area tracks
 * holders), evenly spaced in two staggered rows: the larger back row on the raised plaza step, the front
 * row on the promenade. Each citizen owns one painted ≥44×44 px tap target in its own slot (the rows'
 * targets sit one above the other, never overlapping), so a tap always lands on the citizen under it.
 */
const HIT = 44;
function Plaza({
  x,
  y,
  k,
  width,
  citizens,
  selected,
  onSelect,
  reducedMotion,
}: {
  x: number;
  y: number;
  k: number;
  width: number;
  citizens: SolanaRwaAsset[];
  selected: string;
  onSelect: (id: string) => void;
  reducedMotion: boolean;
}) {
  const artRefs = useRef<Record<string, SVGGElement | null>>({});
  const maxH = Math.max(1, ...citizens.map((c) => c.holdersCount ?? 0));
  const fit = Math.max(0.45, Math.min(1.3, width / 300));
  // The biggest holders stand on the step behind (7 citizens: 3 back, 4 front).
  const back = Math.floor(citizens.length / 2);
  const step = Math.max(22 * k, HIT + 4);
  const rows = [citizens.slice(0, back), citizens.slice(back)];
  const span = Math.max(width * 0.92, (HIT + 2) * Math.max(rows[0].length, rows[1].length));
  const placed = rows.flatMap((row, r) => {
    const slot = span / Math.max(1, row.length);
    const gy = r === 0 ? y - step : y;
    return row.map((c, i) => {
      const name = c.kind === 'xstock' ? ('shellback' as const) : ('shrew' as const);
      const [, , vbW, vbH] = ART[name].viewBox.split(/\s+/).map(Number);
      const raw = (0.15 + 0.34 * Math.sqrt((c.holdersCount ?? 0) / maxH)) * fit * (name === 'shrew' ? 1.25 : 1);
      // Never wider than its slot, so neighbours never overlap.
      const s = Math.min(raw, (slot - 6) / vbW);
      return { c, name, s, w: vbW * s, h: vbH * s, px: x - span / 2 + slot * (i + 0.5), gy, slot, row: r };
    });
  });
  const backTop = Math.min(y - step, ...placed.filter((p) => p.row === 0).map((p) => p.gy - p.h));
  const tag = (c: SolanaRwaAsset) => `$${c.symbol}${c.holdersCount !== null ? ` · ${fmtCount(c.holdersCount)}` : ''}`;
  const pick = (id: string) => {
    onSelect(id);
    // Replay the creature's own hop and tap sound (its art is not a hit target here).
    artRefs.current[id]?.querySelector('[data-creature]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  };
  return (
    <g>
      <ellipse cx={x} cy={y + 3} rx={span * 0.6} ry={14 * k} fill="#c0caff" opacity=".18" />
      <rect x={x - span / 2 - 6} y={y - step} width={span + 12} height={step + 2} rx={6 * k} fill="#3a4aa0" />
      <rect x={x - span / 2 - 6} y={y - step} width={span + 12} height={3 * k} rx={1.5} fill="#c0caff" opacity=".5" />
      {placed.map((p) => {
        const on = p.c.coinId === selected;
        const ly = p.row === 0 ? p.gy - p.h - 16 : Math.min(p.gy - p.h - 16, backTop - 16);
        return (
          <g
            key={p.c.coinId}
            className={`lab-citizen${on ? ' is-on' : ''}`}
            data-citizen={p.c.coinId}
            ref={(el) => {
              artRefs.current[p.c.coinId] = el;
            }}
          >
            {on && <ellipse cx={p.px} cy={p.gy + 1} rx={p.w * 0.6} ry={6 * k} className="lab-citizen-ring" />}
            <g className="lab-citizen-art">
              <AnimatedCreature name={p.name} x={p.px} y={p.gy} scale={p.s} flipX={p.row === 0} phaseSeed={p.c.coinId} reducedMotion={reducedMotion} />
            </g>
            <circle cx={p.px} cy={p.gy - p.h - 7} r={on ? 4 : 2.6} className="lab-citizen-beacon" />
            {on && (
              <text className="lab-citizen-label" x={p.px} y={ly} textAnchor="middle">
                {tag(p.c)} holders
              </text>
            )}
          </g>
        );
      })}
      {/* Tap targets last, one per slot: the back row's above the step's edge, the front row's below it. */}
      {placed.map((p) => {
        const top = p.row === 0 ? Math.min(p.gy - HIT, p.gy - p.h - 10) : p.gy - HIT;
        const bottom = p.row === 0 ? p.gy : p.gy + 8;
        return (
          <rect
            key={p.c.coinId}
            className="lab-citizen-hit"
            x={f1(p.px - p.slot / 2 + 1)}
            y={f1(top)}
            width={f1(p.slot - 2)}
            height={f1(bottom - top)}
            role="button"
            tabIndex={0}
            aria-pressed={p.c.coinId === selected}
            aria-label={`${tag(p.c)} holders: inspect`}
            onClick={() => pick(p.c.coinId)}
            onKeyDown={activateOnKey(() => pick(p.c.coinId))}
          />
        );
      })}
    </g>
  );
}

/**
 * The Gold Strata Mountain: a rock silhouette whose gold seam fills to the scrubbed day's market cap
 * (linear from zero, as a share of the series' peak). The seam rises and falls by an eased translate.
 */
function GoldMountain({ x, y, k, width, ceil, level, label }: { x: number; y: number; k: number; width: number; ceil: number; level: number; label: string }) {
  const w = width;
  const mh = Math.max(60 * k, Math.min(210 * k, y - ceil - 40));
  const base = y + 4;
  const outline = `M${f1(x - w / 2)},${f1(base)} L${f1(x - w * 0.22)},${f1(y - mh * 0.7)} L${f1(x - w * 0.08)},${f1(y - mh * 0.6)} L${f1(x + w * 0.06)},${f1(y - mh)} L${f1(x + w * 0.24)},${f1(y - mh * 0.55)} L${f1(x + w / 2)},${f1(base)}Z`;
  const fillH = mh + 4;
  const lift = (1 - Math.max(0, Math.min(1, level))) * fillH;
  const band = (i: number) => y - mh + (fillH / 4) * i;
  return (
    <g className="lab-gold-mtn" data-level={level.toFixed(3)}>
      <defs>
        <clipPath id="fc-gold-mtn">
          <path d={outline} />
        </clipPath>
      </defs>
      <ellipse cx={x} cy={y} rx={w * 0.62} ry={20 * k} fill="url(#origins-hot)" opacity=".3" />
      <path d={outline} fill="#3b3470" />
      <g clipPath="url(#fc-gold-mtn)">
        <g className="lab-gold-seam" style={{ transform: `translateY(${f1(lift)}px)` }}>
          {['#ffd27a', '#f0b44a', '#c98a2e', '#8f5f22'].map((c, i) => (
            <rect key={c} x={x - w / 2} y={band(i)} width={w} height={fillH / 4 + 1} fill={c} />
          ))}
          <rect x={x - w / 2} y={y - mh} width={w} height={2.5} fill="#fff6dc" />
        </g>
      </g>
      <path d={outline} fill="none" stroke="#c0caff" strokeOpacity=".35" strokeWidth={1.5} />
      {label && (
        <g className="lab-mint-plaque" transform={`translate(${f1(x)} ${f1(y - mh - 22)})`}>
          <rect x={-(label.length * 3.6 + 14)} y={-13} width={label.length * 7.2 + 28} height={24} rx={8} />
          <text x={0} y={4} textAnchor="middle" className="lab-mint-plaque-num">
            {label}
          </text>
        </g>
      )}
    </g>
  );
}
