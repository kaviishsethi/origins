// Layer 1B · RWAs vs. Wall Street (/lab?biome=rwa): a twilight promenade with five milestones the gecko
// walks between (click a landmark, ←/→, A/D, 1–5). The world fills the screen; when the gecko arrives,
// that milestone's board (RwaBiome.tsx) opens in the Observatory Sheet, whose tabs are the world's dock
// (?biome=rwa&board=stack|clock|plaza|hall|mint deep-links one), and "View world" puts it away:
//   1 · The RWA Stack (vault towers): five TradFi markets as glass monoliths at true linear scale, each
//     beside the sliver of it that is onchain.
//   2 · 24/7 vs. Wall Street (clocktower): the 7-day hourly chart. Scrubbing an hour, or the sky
//     preview, turns the whole sky: Wall Street daytime when the NYSE is open, twilight when it is shut.
//   3 · Solana RWAs (exchange plaza): one citizen per onchain-tracked Solana RWA, scaled by holder count;
//     its board pairs protocol TVL with the full live catalog.
//   4 · Top products (bond hall): a colonnade whose marquee names the top tokenized products.
//   5 · Tokenized gold (gold mint): the landmark keeps the 90-day strata art; the board reads the 1-year series.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { OffHoursPoint, RwaBiomeData, SolanaRwaAsset, TradFiScaleItem } from '../../../shared/types.ts';
import { ART, ArtSharedDefs, ArtSprite } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas, type GeckoPose } from '../anim/index.ts';
import { exportRwaPng } from '../export/mediaCards.ts';
import { ATMOSPHERE_DEFS, createRng, filmFinish } from '../world/atmosphere.ts';
import { FIRST_CITIES_PALETTE } from '../world/palettes.ts';
import { fmtCompactUsd } from '../world/terrain.ts';
import { Moon, SkyLayer, buildTowers, ridgeBand, ridgeFn } from './BiomeBackdrop.tsx';
import { useNarrow } from './chartKit.tsx';
import { ArrowLeftIcon, ArrowRightIcon, SkyIcon } from './LabIcon.tsx';
import { fmtCount, fmtShare, fmtUsdShort } from './labData.ts';
import { CLASS_NAME, ClockBoard, ClockDetails, GoldBoard, GoldDetails, LeadersBoard, LeadersDetails, SolanaBoard, SolanaDetails, StackBoard, StackDetails, exportGoldCsv, goldSeries, stackClasses, useCatalogQuery } from './RwaBiome.tsx';
import { embedSnippet } from './share.ts';
import type { Resource } from './useExtinctionLab.ts';
import '../styles/rwa-boards.css';
import {
  GroupedTowerRow,
  ObservatorySheet,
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
const PAL = FIRST_CITIES_PALETTE;

type DistrictId = 'stack' | 'clock' | 'plaza' | 'hall' | 'mint';
const DISTRICTS: ReadonlyArray<{ id: DistrictId; sign: string; title: string; accent: string; source: string; method: string }> = [
  {
    id: 'stack',
    sign: 'RWA Stack',
    title: 'The RWA Stack',
    accent: '#6ea8fe',
    source: 'CoinGecko · TradFi benchmarks',
    method: 'Onchain value is each CoinGecko RWA category’s market cap; the TradFi market is the cited benchmark (gold at the live tokenized gold price). Share = onchain ÷ TradFi; the multiple is TradFi ÷ onchain. Turnover = category 24h volume ÷ market cap.',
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
    id: 'hall',
    sign: 'Top Products',
    title: 'Top Products',
    accent: '#f07167',
    source: 'CoinGecko',
    method: 'Products are CoinGecko’s largest tokenized Treasury funds and tokenized stocks by all-chain market cap. 24h turnover = 24h volume ÷ market cap; a dash means CoinGecko reports no 24h volume.',
  },
  {
    id: 'mint',
    sign: 'Gold',
    title: 'Tokenized Gold',
    accent: '#f4b942',
    source: 'CoinGecko',
    method: 'Market cap is CoinGecko’s tokenized-gold RWA series; its latest close is the gold value on The RWA Stack. Implied supply = market cap ÷ gold price per troy ounce, so “Indexed to 100” splits growth into new tokenized ounces and gold’s own price.',
  },
];
const CLOCK = DISTRICTS.findIndex((d) => d.id === 'clock');
/** Promenade heights: gentle, a city street rather than a mountain path. */
const HEIGHTS = [0.1, 0.35, 0.6, 0.25, 0.4];
/** Room each district needs, relative to the others (the plaza holds seven citizens, the vault five towers). */
const WEIGHTS = [1.1, 0.75, 1.7, 0.8, 0.8];
/** Where the gecko stands on each district's plateau, as a share of its half-width (beside the landmark). */
const STAND = [0.85, -0.62, -0.8, -0.72, -0.7];
/** Startled by how small onchain still is at the Vault; cheering the citizens on the Plaza. */
const POSE: Record<DistrictId, GeckoPose> = { stack: 'startled', clock: 'walk', plaza: 'cheer', hall: 'walk', mint: 'walk' };
/**
 * The title block's bottom edge on desktop (top 76 + nav 50 + kicker 18 + one-line title 48, plus air):
 * no landmark or label may rise above it, so the header never touches the world's art.
 */
const HEAD_CLEAR = 250;

/** Wall Street time, for the clock face. */
function nyTime(ts: number): { h: number; m: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date(ts));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { h: get('hour') % 24, m: get('minute') };
}

const initialDistrict = () => Math.max(0, DISTRICTS.findIndex((d) => d.id === labParam('board')));

export function FirstCitiesWorld({
  rwa,
  split,
  reducedMotion,
  keysEnabled,
  onMap,
  onHatchery,
}: {
  rwa: Resource<RwaBiomeData>;
  split: boolean;
  reducedMotion: boolean;
  keysEnabled: boolean;
  onMap: () => void;
  onHatchery: () => void;
  /** Kept for the shell's shared world contract; the RWA boards no longer link the weekly brief. */
  onDispatch?: () => void;
}) {
  const data = rwa.data;
  const narrow = useNarrow();
  const [index, setIndex] = useState(initialDistrict);
  const [tickerId, setTickerId] = useState('');
  const [hour, setHour] = useState<OffHoursPoint | null>(null);
  const [manualDay, setManualDay] = useState(false);
  const [scaleId, setScaleId] = useState<TradFiScaleItem['id']>('stablecoins');
  const [assetId, setAssetId] = useState('');
  const board = useDataBoard(reducedMotion);
  useEffect(() => setLabParams({ board: DISTRICTS[index].id }), [index]);

  const citizens = useMemo(() => (data ? [...data.solanaAssets].sort((a, b) => (b.holdersCount ?? -1) - (a.holdersCount ?? -1)) : []), [data]);
  const day = hour ? hour.nyseOpen : manualDay;
  const clockTs = hour?.ts ?? Date.now();
  const district = DISTRICTS[index];
  const catalog = useCatalogQuery(board.open && district.id === 'plaza');
  const selectedAsset = assetId || citizens[0]?.coinId || '';
  const ticker = tickerId || data?.offHours[0]?.coinId || '';
  const tabs: SheetTab[] = DISTRICTS.map((d) => ({ id: d.id, label: d.sign, color: d.accent }));

  /** From the world the gecko walks and the board opens on arrival; inside the board a tab swaps it at once. */
  const go = (i: number) => {
    const j = Math.max(0, Math.min(DISTRICTS.length - 1, i));
    if (j === index) {
      if (!board.open) board.show();
      return;
    }
    if (!board.open) board.arm();
    setIndex(j);
  };
  useWorldKeys(keysEnabled, DISTRICTS.length, index, go, board.open ? board.close : onMap);
  const toggleSky = () => {
    setHour(null);
    setManualDay((v) => !v);
  };

  return (
    <div className={`lab-world lab-world-city${split ? ' is-split' : ''}${board.open ? ' is-reading' : ''}`}>
      <CityStage
        reading={board.open}
        data={data}
        citizens={citizens}
        index={index}
        onPick={go}
        day={day}
        clockTs={clockTs}
        onSky={() => {
          toggleSky();
          if (index !== CLOCK) go(CLOCK);
        }}
        scaleId={scaleId}
        onScale={(id) => {
          setScaleId(id);
          go(0);
        }}
        assetId={selectedAsset}
        onAsset={(id) => {
          setAssetId(id);
          go(2);
        }}
        onArrive={board.arrive}
        split={split}
        reducedMotion={reducedMotion}
      />

      <header className="lab-world-head">
        <div className="lab-world-nav">
          <button type="button" className="origins-pill origins-pill-sm lab-back lab-arrowed" onClick={onMap}>
            <ArrowLeftIcon />
            World Map
          </button>
          <button type="button" className="origins-pill origins-pill-sm lab-arrowed" onClick={onHatchery}>
            Token Launchpads & DEXs
            <ArrowRightIcon />
          </button>
        </div>
        <h1 className="lab-world-title">RWAs vs. Wall Street</h1>
      </header>

      {!board.open && (
        <div className="lab-world-hud rwa-hud" role="group" aria-label="Milestones">
          {split ? (
            <div className="lab-steppers">
              <button type="button" className="origins-icon-btn" aria-label="Previous milestone" disabled={index === 0} onClick={() => go(index - 1)}>
                <ArrowLeftIcon />
              </button>
              <button type="button" className="origins-icon-btn" aria-label="Next milestone" disabled={index === DISTRICTS.length - 1} onClick={() => go(index + 1)}>
                <ArrowRightIcon />
              </button>
            </div>
          ) : (
            <TabDock tabs={tabs} index={index} onPick={go} reading={false} label="Walk to a milestone" />
          )}
          {!board.open && (
            <button type="button" className="rwa-data-pill" onClick={board.show} aria-label={`Open the ${district.title} Data Board`}>
              Data
            </button>
          )}
        </div>
      )}

      {board.open && (
        <ObservatorySheet
          title={district.title}
          accent={district.accent}
          tabs={tabs}
          index={index}
          onTab={go}
          narrow={narrow}
          trigger={board.trigger}
          dock={!narrow && (
            <div className="lab-world-hud rwa-hud">
              <TabDock tabs={tabs} index={index} onPick={go} reading label="Data boards" />
            </div>
          )}
          csvHref={district.id === 'plaza' ? catalog.csvHref : district.id === 'mint' ? undefined : '/api/rwa.csv'}
          csvDownload={district.id === 'mint' && data ? () => exportGoldCsv(data) : undefined}
          boardExport={district.id === 'plaza' ? { csvHref: catalog.csvHref } : undefined}
          onPng={() => (data ? exportRwaPng(data) : Promise.reject(new Error('No data yet.')))}
          embed={embedSnippet('/embed/rwa', 'RWAs vs. Wall Street · Origins', 680)}
          source={district.id === 'plaza' && !data?.solanaCatalog?.note.includes('Tokens.xyz') ? 'CoinGecko · DeFiLlama' : district.source}
          method={
            <>
              <h3>Methodology</h3>
              <p>{district.method}</p>
              {data && (
                <>
                  {district.id === 'stack' && <StackDetails data={data} />}
                  {district.id === 'clock' && <ClockDetails data={data} tickerId={ticker} />}
                  {district.id === 'plaza' && <SolanaDetails data={data} />}
                  {district.id === 'hall' && <LeadersDetails data={data} />}
                  {district.id === 'mint' && <GoldDetails data={data} />}
                  {data.method && <p className="obs-method-all">{data.method}</p>}
                </>
              )}
            </>
          }
          onClose={board.close}
        >
          {!data ? (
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
          ) : (
            <>
              {district.id === 'stack' && <StackBoard data={data} selected={scaleId} />}
              {district.id === 'clock' && <ClockBoard data={data} tickerId={ticker} onTicker={setTickerId} onHour={setHour} />}
              {district.id === 'plaza' && <SolanaBoard data={data} selected={selectedAsset} query={catalog} />}
              {district.id === 'hall' && <LeadersBoard data={data} />}
              {district.id === 'mint' && <GoldBoard data={data} />}
            </>
          )}
        </ObservatorySheet>
      )}
    </div>
  );
}

// --- The stage --------------------------------------------------------------------------------

interface StageProps {
  reading: boolean;
  data: RwaBiomeData | null;
  citizens: SolanaRwaAsset[];
  index: number;
  onPick: (i: number) => void;
  day: boolean;
  clockTs: number;
  onSky: () => void;
  scaleId: TradFiScaleItem['id'];
  onScale: (id: TradFiScaleItem['id']) => void;
  assetId: string;
  onAsset: (id: string) => void;
  /** The gecko reached the active milestone (or was already standing there). */
  onArrive: () => void;
  split: boolean;
  reducedMotion: boolean;
}

function CityStage(p: StageProps) {
  const { index, split, reducedMotion, day, reading } = p;
  const [ref, { w, h }] = useElementSize<HTMLDivElement>();
  const n = DISTRICTS.length;
  // Handlers are fresh closures every parent render; read them through a ref so the memoized district
  // art below does not rebuild when only the sky (NYSE open/closed) changes.
  const cb = useRef(p);
  cb.current = p;

  const geo = useMemo(() => {
    if (!w || !h) return null;
    // The world fills the screen: no rail to leave room for, only the camera's 5% push-in at the edges.
    const openR = w;
    const marginL = split ? 155 : Math.max(236, w * 0.17);
    const marginR = split ? 90 : w * 0.15 + 30;
    // Centre-to-centre spacing follows each pair's share of room.
    const steps = WEIGHTS.slice(1).map((wt, i) => (wt + WEIGHTS[i]) / 2);
    const units = steps.reduce((a, b) => a + b, 0);
    // Desktop fits the open area exactly; phones scroll the camera along a wider street.
    const minUnit = split ? 250 : 0;
    const worldW = Math.max(openR, marginL + marginR + units * minUnit);
    const gap = (worldW - marginL - marginR) / units;
    // Landmarks live in the lower part of the frame: under the title block, above the milestone HUD.
    const top = split ? h * 0.68 : Math.max(h * 0.6, 440);
    const bottom = split ? h * 0.8 : Math.max(top + 40, Math.min(h - 215, top + h * 0.14));
    let cx = marginL;
    const stops: Array<[number, number]> = DISTRICTS.map((_, i) => {
      if (i > 0) cx += steps[i - 1] * gap;
      return [cx, top + HEIGHTS[i] * (bottom - top)];
    });
    const k = Math.max(0.34, Math.min(0.95, gap / 300, h / 920));
    const flats = WEIGHTS.map((wt) => gap * wt * 0.36);
    const terrain = buildTerrain(stops, flats, 14 * k, stops.map(([x], i) => x + STAND[i] * flats[i]));
    const rng = createRng(2027);
    const skyBase = h * (split ? 0.62 : 0.6);
    const towers = buildTowers(rng, -w * 0.3, worldW + w * 0.3, skyBase, Math.max(0.5, k), Math.round((worldW + w * 0.6) / 70));
    const far = ridgeFn(skyBase + 10, 10 * k, 0.7);
    // Nothing a landmark draws may rise above this line (the title block sits over it, top left).
    const ceil = split ? 150 : HEAD_CLEAR;
    return { openR, worldW, gap, stops, k, flats, terrain, skyBase, towers, far, ceil };
  }, [w, h, n, split]);

  const zoom = reducedMotion ? 1 : 1.05;
  const [ax, ay] = geo?.stops[index] ?? [0, 0];
  const tx = !geo ? 0 : split ? Math.max(w - geo.worldW, Math.min(0, w / 2 - ax)) : (geo.openR / 2 - ax) * 0.08;
  // Convert the viewport gutters into the camera's SVG coordinates.
  const gutter = split ? 24 : 56;
  const offset = tx + ax * (1 - zoom);
  const labelLeft = (gutter + 2 - offset) / zoom;
  const labelRight = (w - gutter - 2 - offset) / zoom;

  const { data, citizens, scaleId, assetId, clockTs } = p;
  const districts = useMemo(() => {
    if (!geo) return null;
    return DISTRICTS.map((d, i) => {
      const [x, y] = geo.stops[i];
      return (
        <District key={d.id} i={i} x={x} y={y} k={geo.k} flat={geo.flats[i]} profile={geo.terrain.profile} active={i === index} onPick={() => cb.current.onPick(i)} label={split && i !== index ? '' : districtStat(d.id, data)}>
          {d.id === 'stack' && data && <VaultTowers x={x} y={y} k={geo.k} ceil={geo.ceil} items={data.tradfiScale} selected={scaleId} onSelect={(id) => cb.current.onScale(id)} compact={split} labelLeft={index === 0 ? labelLeft : undefined} labelRight={labelRight} />}
          {d.id === 'clock' && <ClockTower x={x} y={y} k={geo.k} ceil={geo.ceil} day={day} ts={clockTs} onSky={() => cb.current.onSky()} compact={split} />}
          {d.id === 'plaza' && <Plaza x={x + geo.flats[i] * 0.16} y={y} k={geo.k} width={geo.flats[i] * 1.62} citizens={citizens} selected={assetId} onSelect={(id) => cb.current.onAsset(id)} reducedMotion={reducedMotion} />}
          {d.id === 'hall' && data && <BondHall x={x} y={y} k={geo.k} ceil={geo.ceil} data={data} />}
          {d.id === 'mint' && data && <GoldMint x={x} y={y} k={geo.k} gap={geo.flats[i] * 2.4} data={data} />}
        </District>
      );
    });
    // clockTs is minute-resolution for the face; while no hour is scrubbed it is "now", so key it to the minute.
  }, [geo, index, data, citizens, scaleId, assetId, day, Math.floor(clockTs / 60000), split, reducedMotion, labelLeft, labelRight]);

  const cam = cameraTransform(tx, 0, ax, ay, zoom);
  const farShift = tx * 0.35;

  return (
    <div ref={ref} inert={reading || undefined} aria-hidden={reading || undefined} className={`lab-stage${reducedMotion ? ' is-still' : ''}`}>
      {geo && (
        <svg className="lab-stage-svg" viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
          <g dangerouslySetInnerHTML={{ __html: ATMOSPHERE_DEFS }} />
          <ArtSharedDefs />
          <defs>
            <linearGradient id="fc-day" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#3f7fe6" />
              <stop offset=".6" stopColor="#8ec0ff" />
              <stop offset="1" stopColor="#ffe2a8" />
            </linearGradient>
            <linearGradient id="fc-glass" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0" stopColor="#dfe6ff" stopOpacity=".34" />
              <stop offset="1" stopColor="#9fb4ff" stopOpacity=".12" />
            </linearGradient>
          </defs>
          <SkyLayer id="fc" pal={PAL} w={w} h={h} horizon={geo.skyBase} starCount={split ? 50 : 90} />
          {/* NYSE open/closed is a crossfade of pre-mounted layers: only these wrappers' classes change on a
              toggle (opacity transitions), never gradient stops or per-element fills. The night sky and its
              stars are the SkyLayer beneath; the opaque day layer covers them. */}
          <g className={`lab-fc-layer${day ? ' is-on' : ''}`}>
            <rect width={w} height={h} fill="url(#fc-day)" />
            <circle cx={split ? w * 0.2 : w * 0.46} cy={h * 0.16} r={Math.min(120, h * 0.14)} fill="url(#origins-sun)" />
            <circle cx={split ? w * 0.2 : w * 0.46} cy={h * 0.16} r={Math.min(34, h * 0.04)} fill="#fff6dc" />
          </g>
          <g className={`lab-fc-layer${day ? '' : ' is-on'}`}>
            <Moon id="fc" cx={split ? w * 0.84 : w * 0.5} cy={h * (split ? 0.3 : 0.17)} r={Math.min(46, h * 0.05)} kind="pale" crescentFill={PAL.sky[0]} />
          </g>

          <g className="lab-cam" style={{ transform: `translateX(${f1(farShift)}px)` }}>
            <g className={`lab-fc-lit${day ? ' is-dim' : ''}`}>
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
              arrivePose={(i) => POSE[DISTRICTS[i].id]}
              scale={Math.max(0.4, Math.min(0.75, geo.k * 0.8))}
              reducedMotion={reducedMotion}
              onArrive={() => cb.current.onArrive()}
            />
          </g>
          <g pointerEvents="none" dangerouslySetInnerHTML={{ __html: filmFinish(w, h, true, false) }} />
        </svg>
      )}
      <ParticleCanvas mode="stars" intensity={day ? 0.15 : 0.7} scrollVelocity={0} reducedMotion={reducedMotion} showGrain />
    </div>
  );
}

function districtStat(id: DistrictId, data: RwaBiomeData | null): string {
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
  if (id === 'hall') {
    const tsy = data.tradfiScale.find((s) => s.id === 'treasuries')?.tokenizedUsd;
    const eq = data.tradfiScale.find((s) => s.id === 'equities')?.tokenizedUsd;
    return tsy && eq ? `Treasuries ${(tsy / eq).toFixed(1)}× stocks` : `${data.totalTrackedIssuers} issuers`;
  }
  const g = goldSeries(data);
  return g.length ? `${fmtUsdShort(g[g.length - 1].marketCapUsd)} gold` : '';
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
  children: ReactNode;
}) {
  const d = DISTRICTS[i];
  const name = `${i + 1} · ${d.sign}`;
  const bw = Math.max(name.length, label.length) * 6.6 + 24;
  return (
    <g className={`lab-hab lab-district${active ? ' is-active' : ''}`} style={{ ['--hab' as string]: d.accent }}>
      <g role="button" tabIndex={0} aria-pressed={active} aria-label={`${i + 1}. ${d.title}${label ? `: ${label}` : ''}. Open its Data Board`} onClick={onPick} onKeyDown={activateOnKey(onPick)}>
        <rect x={x - flat} y={y - 260 * k} width={flat * 2} height={300 * k} fill="transparent" />
        <ellipse className="lab-hab-ring" cx={x} cy={y + 2} rx={flat * 1.02} ry={12 * k} />
        <path d={surfaceCap(profile, x - flat, x + flat, 8 * k)} fill={d.accent} opacity=".55" />
      </g>
      {children}
      <g className="lab-hab-badge" style={{ transform: `translate(${f1(x)}px, ${f1(y + 44 * k + 26)}px)` }} pointerEvents="none">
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
    </g>
  );
}

/** The clocktower: its face shows Wall Street time for the hour being read; its pill turns the sky. */
function ClockTower({ x, y, k, ceil, day, ts, onSky, compact }: { x: number; y: number; k: number; ceil: number; day: boolean; ts: number; onSky: () => void; compact: boolean }) {
  const tw = 66 * k;
  // The spire's tip stays under `ceil`.
  const th = Math.max(120 * k, Math.min(290 * k, y - ceil - 54 * k));
  const top = y - th;
  const fy = top + 40 * k;
  const r = 27 * k;
  const { h, m } = nyTime(ts);
  const ha = ((h % 12) + m / 60) * 30;
  const ma = m * 6;
  const hand = (deg: number, len: number) => {
    const a = ((deg - 90) * Math.PI) / 180;
    return `M${f1(x)},${f1(fy)} L${f1(x + Math.cos(a) * len)},${f1(fy + Math.sin(a) * len)}`;
  };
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
      <path d={hand(ha, r * 0.55)} stroke="#15122a" strokeWidth={3.4 * k} strokeLinecap="round" className="lab-fc-hand" />
      <path d={hand(ma, r * 0.82)} stroke="#15122a" strokeWidth={2.2 * k} strokeLinecap="round" className="lab-fc-hand" />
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

/** Each tower stands for the TradFi benchmark itself (its height is `tradfiUsd`), so it carries that benchmark's name. */
const TOWER_NAME: Record<TradFiScaleItem['id'], string> = { stablecoins: 'US M2', 'private-credit': 'Credit', treasuries: 'Treasuries', gold: 'Gold', equities: 'US stocks' };

/** TradFi markets as glass monoliths at linear scale, each with the glowing sliver that is onchain. */
function VaultTowers({
  x,
  y,
  k,
  ceil,
  items,
  selected,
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
  selected: TradFiScaleItem['id'];
  onSelect: (id: TradFiScaleItem['id']) => void;
  compact: boolean;
  labelLeft?: number;
  labelRight: number;
}) {
  const list = stackClasses(items);
  // The tallest tower's three stacked labels (share, value, name: ~50 px) stay under `ceil`.
  const maxH = Math.max(90 * k, Math.min(290 * k, y - ceil - 52));
  const maxUsd = Math.max(1, ...list.map((s) => s.tradfiUsd));
  const mw = 42 * k;
  const gap = compact ? Math.max(12, 48 - mw) : Math.max(46, 26 * k);
  const total = list.length * mw + (list.length - 1) * gap;
  return (
    <g>
      {list.map((s, i) => {
        const mx = x - total / 2 + i * (mw + gap);
        const mh = (s.tradfiUsd / maxUsd) * maxH;
        const bh = Math.max(3, mh * (s.sharePct / 100));
        const on = s.id === selected;
        const pick = () => onSelect(s.id);
        // Labels stack above each tower; on a phone only the selected tower speaks.
        const speak = on || !compact;
        return (
          <g
            key={s.id}
            className={`lab-vault${on ? ' is-on' : ''}`}
            role="button"
            tabIndex={0}
            aria-pressed={on}
            aria-label={`${CLASS_NAME[s.id]}: ${fmtCompactUsd(s.tradfiUsd)} ${s.tradfiLabel}, of which ${fmtShare(s.sharePct)} is onchain`}
            onClick={pick}
            onKeyDown={activateOnKey(pick)}
          >
            {compact && <rect x={mx + (mw - 44) / 2} y={y - Math.max(44, mh)} width={44} height={Math.max(44, mh)} fill="transparent" />}
            <rect x={mx} y={y - mh} width={mw} height={mh + 4} rx={4 * k} fill="url(#fc-glass)" className="lab-vault-glass" />
            <rect x={mx + mw * 0.12} y={y - mh + 6} width={mw * 0.1} height={Math.max(0, mh - 12)} rx={2} fill="#fff" opacity=".22" />
            <rect x={mx + mw - 11 * k} y={y - bh} width={9 * k} height={bh} rx={1.5} fill="#f4b942" />
            <circle cx={mx + mw - 6.5 * k} cy={y - bh} r={9 * k} fill="#f4b942" opacity=".3" className="lab-vault-spark" />
            {speak && <VaultLabel x={mx + mw / 2} y={y - mh}
              share={on ? `${fmtShare(s.sharePct)} onchain` : null}
              value={fmtCompactUsd(s.tradfiUsd)} name={TOWER_NAME[s.id]}
              left={i === 0 || compact ? labelLeft : undefined} right={labelRight} />}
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

/** The bond hall: a lit colonnade whose marquee names the largest tokenized Treasury and stock. */
function BondHall({ x, y, k, ceil, data }: { x: number; y: number; k: number; ceil: number; data: RwaBiomeData }) {
  const products = data.topProducts ?? [];
  const leaders = (['treasuries', 'stocks'] as const)
    .map((b) => products.filter((p) => p.bucket === b).sort((a, c) => c.marketCapUsd - a.marketCapUsd)[0])
    .filter((p): p is NonNullable<typeof p> => !!p);
  const w = 132 * k;
  const h = Math.max(70 * k, Math.min(150 * k, y - ceil - 70));
  const colTop = y - h;
  const cols = 5;
  const colW = 10 * k;
  const pitch = (w - 24 * k) / (cols - 1);
  const marquee = leaders.map((p) => p.symbol).join('  ·  ');
  return (
    <g>
      <rect x={x - w / 2 - 10 * k} y={y - 8 * k} width={w + 20 * k} height={10 * k} rx={2} fill="#3a4aa0" />
      <rect x={x - w / 2 - 4 * k} y={y - 15 * k} width={w + 8 * k} height={8 * k} rx={2} fill="#4a5bc0" />
      <rect x={x - w / 2 + 6 * k} y={colTop} width={w - 12 * k} height={h - 15 * k} fill="#ffd98a" opacity=".16" className="lab-fc-window" />
      {Array.from({ length: cols }, (_, i) => (
        <rect key={i} x={x - w / 2 + 12 * k + i * pitch - colW / 2} y={colTop} width={colW} height={h - 15 * k} rx={2 * k} fill="#c0caff" opacity=".9" />
      ))}
      <rect x={x - w / 2 - 4 * k} y={colTop - 12 * k} width={w + 8 * k} height={12 * k} rx={2} fill="#4a5bc0" />
      <path d={`M${f1(x - w / 2 - 8 * k)},${f1(colTop - 12 * k)} L${f1(x)},${f1(colTop - 46 * k)} L${f1(x + w / 2 + 8 * k)},${f1(colTop - 12 * k)}Z`} fill="#2a3a9a" />
      <path d={`M${f1(x - w / 2 + 14 * k)},${f1(colTop - 16 * k)} L${f1(x)},${f1(colTop - 38 * k)} L${f1(x + w / 2 - 14 * k)},${f1(colTop - 16 * k)}Z`} fill="#c7a6ff" opacity=".35" />
      {marquee && (
        <g className="lab-mint-plaque" transform={`translate(${f1(x)} ${f1(colTop - 46 * k - 22)})`}>
          <rect x={-(marquee.length * 3.8 + 14)} y={-13} width={marquee.length * 7.6 + 28} height={24} rx={8} />
          <text x={0} y={4} textAnchor="middle" className="lab-mint-plaque-num">
            {marquee}
          </text>
        </g>
      )}
    </g>
  );
}

/** Tokenized gold's 90 days as a golden mound, with the issuer plaque beside it. */
function GoldMint({ x, y, k, gap, data }: { x: number; y: number; k: number; gap: number; data: RwaBiomeData }) {
  const hist = data.goldHistory90d;
  const w = gap * 0.62;
  const mh = 70 * k;
  const vals = hist.map((d) => d.marketCapUsd);
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  const span = Math.max(hi - lo, hi * 0.01);
  const X = (i: number) => x - w / 2 + (i / Math.max(1, hist.length - 1)) * w;
  const Y = (v: number) => y - mh * 0.35 - ((v - lo) / span) * mh * 0.65;
  const layer = (dy: number) =>
    hist.length >= 2 ? `M${f1(x - w / 2)},${f1(y + 4)} ${hist.map((d, i) => `L${f1(X(i))},${f1(Y(d.marketCapUsd) + dy)}`).join(' ')} L${f1(x + w / 2)},${f1(y + 4)}Z` : '';
  return (
    <g>
      <ellipse cx={x} cy={y} rx={w * 0.7} ry={22 * k} fill="url(#origins-hot)" opacity=".35" />
      {hist.length >= 2 && (
        <>
          <path d={layer(0)} fill="#ffd27a" />
          <path d={layer(12 * k)} fill="#f0b44a" />
          <path d={layer(26 * k)} fill="#c98a2e" />
          <path d={layer(42 * k)} fill="#8f5f22" />
          <path d={hist.map((d, i) => `${i ? 'L' : 'M'}${f1(X(i))},${f1(Y(d.marketCapUsd))}`).join(' ')} fill="none" stroke="#fff6dc" strokeWidth={2} />
        </>
      )}
    </g>
  );
}
