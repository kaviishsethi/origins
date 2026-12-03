// Token Launchpads & DEXs (/lab?biome=dex): a scrollytelling observatory over five Solana venues on
// terraces of cooled lava, ordered left to right by 30-day protocol volume (DeFiLlama). The hatchery
// stays live in the sticky stage while four chapters scroll beside it (below it on phones):
//   1 · Who captures Solana DEX fees: every terrace's height is its venue's value for the chapter's
//       metric (Volume | Fees | Fee Rate | Share) over its window (30D | 90D | 1Y), linear from zero;
//       scrubbing the daily chart re-heights them to that day.
//   2 · Venue deep dive: a venue pill, or its terrace in the world, walks the gecko onto it.
//   3 · Fee Rate Map & Compare: hovering a dot or row walks the gecko to that terrace.
//   4 · Launch Survival: each terrace raises a day-30 survival gauge with its Wilson 95% CI band.
// ?board=1…4, ?dex=orca (chapter 2), ?view=survival (chapter 4), ?chart=all|venue|map|compare, and
// ?metric= / ?days= deep-link the same states.

import { useEffect, useMemo, useRef, useState } from 'react';
import type { DexId, DexSurvivalReport, ExtinctionLabData } from '../../../shared/types.ts';
import { ArtSharedDefs, ArtSprite } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas, type GeckoPose } from '../anim/index.ts';
import { Attribution } from '../components/Attribution.tsx';
import { ATMOSPHERE_DEFS, cracks, createRng, filmFinish, plume } from '../world/atmosphere.ts';
import { PALETTES } from '../world/palettes.ts';
import { Moon, SkyLayer, delay, ridgeBand, ridgeFn } from './BiomeBackdrop.tsx';
import { VENUE_COLOR, downloadCsv } from './chartKit.tsx';
import {
  FeesChapter,
  MapChapter,
  SampleView,
  VenueChapter,
  dexDetailsPngMeta,
  marketCsvRows,
  marketPngMeta,
  pctTxt,
  survivalCsvRows,
  type MarketState,
  type Metric,
  type PoolSort,
} from './DexBoards.tsx';
import { checkpoint, dexWindow, fmtDay, dayTs, fmtFeeRate, fmtUsdShort, isDexId, pct0, rankBy30d } from './labData.ts';
import { embedSnippet } from './share.ts';
import type { Resource } from './useExtinctionLab.ts';
import {
  Chapter,
  ScrollyWorld,
  WalkingGecko,
  activateOnKey,
  buildTerrain,
  cameraTransform,
  groundBand,
  initialChapter,
  labParam,
  setLabParams,
  surfaceCap,
  useDeepLinkJump,
  useElementSize,
  useScrolly,
  useWorldKeys,
  type ChapterTab,
} from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);
const PAL = PALETTES.asteroid;

/** How each venue's terrace is dressed (master art only); its cap, rail pill and chart color are VENUE_COLOR. */
const HABITAT: Record<DexId, { place: string }> = {
  meteora: { place: 'amber thermal ledge' },
  orca: { place: 'deep teal lagoon' },
  'pump-fun': { place: 'volcanic nest craters' },
  raydium: { place: 'coastal ridge' },
  pumpswap: { place: 'ember reef' },
};

type ChapterId = 'fees' | 'venue' | 'map' | 'survival';
const CHAPTERS: ReadonlyArray<{ id: ChapterId; sign: string; title: string; accent: string }> = [
  { id: 'fees', sign: 'All 5 DEXs', title: 'Who Captures Solana DEX Fees?', accent: '#ffb347' },
  { id: 'venue', sign: 'Venue', title: 'Venue Deep Dive', accent: '#26b5a2' },
  { id: 'map', sign: 'Fee Rates', title: 'Fee Rate Map & Compare', accent: '#408ef0' },
  { id: 'survival', sign: 'Survival', title: 'Launch Survival', accent: '#ff8156' },
];
const IDS = CHAPTERS.map((c) => c.id);
const TABS: ChapterTab[] = CHAPTERS.map((c) => ({ id: c.id, label: c.sign, color: c.accent }));
const METHOD = 'DeFiLlama reports protocol-wide daily volume and fees on complete UTC days. Fee share divides each venue’s fees by the five venues’ daily total. CoinGecko ranks each venue’s top pools by rolling 24-hour volume.';
const SOURCE = 'DeFiLlama · CoinGecko';

/** The chapter a link opens on: ?board wins, then the legacy view/chart params, then ?dex (a venue). */
function linkedChapter(): number {
  const board = initialChapter(IDS, { pools: 'venue', sample: 'survival', all: 'fees', compare: 'map' });
  if (board >= 0) return board;
  const view = labParam('view');
  if (view === 'survival' || view === 'sample') return 3;
  if (view === 'pools' || view === 'venue') return 1;
  const chart = labParam('chart');
  if (chart === 'map' || chart === 'compare') return 2;
  if (chart === 'venue') return 1;
  if (chart === 'all') return 0;
  return isDexId(labParam('dex')) ? 1 : -1;
}

const isMetric = (m: string | null): m is Metric => m === 'volume' || m === 'fees' || m === 'rate' || m === 'share';
const parseDays = (d: string | null): MarketState['days'] => (d === '365' ? 365 : d === '90' ? 90 : 30);
const BASE: MarketState = { chart: 'all', metric: 'fees', days: 30, win: '30d', sort: { key: 'vol', dir: -1 } };

/**
 * Each venue's value for a metric over the last `days` complete UTC days (sums; rate and share from the
 * summed dollars), or on one day when `day` is set. Falls back to the rolling 30-day window without a
 * daily series.
 */
export function terraceValues(lab: ExtinctionLabData, ranked: DexSurvivalReport[], metric: Metric, days: number, day: number | null): Array<number | null> {
  const series = (lab.dailyVenueSeries ?? []).slice(-days);
  const pick = day !== null && series[day] ? [series[day]] : series;
  if (!pick.length) {
    const fees30 = ranked.reduce((t, d) => t + (dexWindow(d, '30d').fees ?? 0), 0);
    return ranked.map((d) => {
      const { vol, fees } = dexWindow(d, '30d');
      if (metric === 'volume') return vol;
      if (metric === 'fees') return fees;
      if (metric === 'rate') return vol && fees !== null ? (100 * fees) / vol : null;
      return fees !== null && fees30 ? (100 * fees) / fees30 : null;
    });
  }
  const vol = ranked.map((d) => pick.reduce((t, p) => t + (p.volumeByDex[d.dexId] ?? 0), 0));
  const fees = ranked.map((d) => pick.reduce((t, p) => t + (p.feesByDex[d.dexId] ?? 0), 0));
  const totalFees = fees.reduce((a, b) => a + b, 0);
  return ranked.map((_, i) => {
    if (metric === 'volume') return vol[i];
    if (metric === 'fees') return fees[i];
    if (metric === 'rate') return vol[i] ? (100 * fees[i]) / vol[i] : null;
    return totalFees ? (100 * fees[i]) / totalFees : null;
  });
}

function fmtMetric(metric: Metric, v: number | null): string {
  if (v === null) return '—';
  if (metric === 'rate') return fmtFeeRate(v);
  if (metric === 'share') return pctTxt(v);
  return fmtUsdShort(v, metric === 'volume' ? 2 : 1);
}
const METRIC_UNIT: Record<Metric, string> = { volume: 'volume', fees: 'fees', rate: 'fee rate', share: 'fee share' };

export function HatcheryWorld({
  lab,
  split,
  reducedMotion,
  keysEnabled,
}: {
  lab: Resource<ExtinctionLabData>;
  split: boolean;
  reducedMotion: boolean;
  keysEnabled: boolean;
}) {
  const data = lab.data;
  const ranked = useMemo(() => (data ? rankBy30d(data) : []), [data]);
  const [deep] = useState(linkedChapter);
  const { active, jump, register } = useScrolly(CHAPTERS.length, Math.max(0, deep), reducedMotion);
  useDeepLinkJump(deep, ranked.length > 0, jump);
  useWorldKeys(keysEnabled && ranked.length > 0, CHAPTERS.length, active, jump, () => undefined);

  // The venue is held by id, so a deep link (?dex=pump-fun) resolves once the ranking arrives.
  const [dexId, setDexId] = useState<DexId | null>(() => {
    const q = labParam('dex');
    return isDexId(q) ? q : null;
  });
  const [hotId, setHotId] = useState<DexId | null>(null);
  const [fees, setFees] = useState<MarketState>(() => {
    const m = labParam('metric');
    return { ...BASE, metric: isMetric(m) ? m : 'fees', days: parseDays(labParam('days')) };
  });
  const [venue, setVenue] = useState<MarketState>({ ...BASE, chart: 'venue', metric: 'volume' });
  const [compare, setCompare] = useState<MarketState>(() => {
    const win = labParam('window');
    const sort = labParam('sort');
    return {
      ...BASE,
      chart: 'compare',
      win: win === '24h' || win === '7d' ? win : '30d',
      sort: { key: sort === 'fees' || sort === 'rate' || sort === 'name' ? sort : 'vol', dir: labParam('dir') === 'asc' ? 1 : -1 },
    };
  });
  const [poolSort, setPoolSort] = useState<PoolSort>({ key: 'volume24hUsd', dir: -1 });
  const [dayIdx, setDayIdx] = useState<number | null>(null);

  const selected = Math.max(0, ranked.findIndex((d) => d.dexId === dexId));
  const hot = hotId ? ranked.findIndex((d) => d.dexId === hotId) : -1;
  const d = ranked[selected] ?? null;
  // Chapter 3 lets a hover lead the gecko; everywhere else it stands on the selected venue.
  const geckoAt = active === 2 && hot >= 0 ? hot : selected;

  useEffect(() => {
    if (!d) return;
    setLabParams({
      board: active === 0 ? null : String(active + 1),
      dex: active === 0 ? null : d.dexId,
      metric: fees.metric === BASE.metric ? null : fees.metric,
      days: fees.days === BASE.days ? null : String(fees.days),
      window: active === 2 && compare.win !== '30d' ? compare.win : null,
      sort: active === 2 && compare.sort.key !== 'vol' ? compare.sort.key : null,
      dir: active === 2 && compare.sort.dir === 1 ? 'asc' : null,
      view: null,
      chart: null,
    });
  }, [d, active, fees.metric, fees.days, compare]);
  useEffect(() => setDayIdx(null), [fees.metric, fees.days]);

  const values = useMemo(() => (data ? terraceValues(data, ranked, fees.metric, fees.days, dayIdx) : []), [data, ranked, fees.metric, fees.days, dayIdx]);
  const series = data?.dailyVenueSeries?.slice(-fees.days) ?? [];
  const scrubDay = dayIdx !== null && series[dayIdx] ? fmtDay(dayTs(series[dayIdx].date)) : null;
  const unit = `${METRIC_UNIT[fees.metric]} · ${scrubDay ?? (fees.days === 365 ? '1Y' : `${fees.days}D`)}`;

  /** A pick from the world or a chapter: select the venue; from chapter 1, read it in chapter 2. */
  const pick = (i: number) => {
    const next = ranked[i];
    if (!next) return;
    setDexId(next.dexId);
    if (active === 0) jump(1);
  };
  const embed = d ? embedSnippet(`/embed/extinction-lab?dex=${d.dexId}`, `${d.name} · DEX Economics · Origins`) : '';

  const stage = (
    <HatcheryStage
      ranked={ranked}
      values={values}
      metric={fees.metric}
      unit={unit}
      index={geckoAt}
      chapter={active}
      onPick={pick}
      split={split}
      reducedMotion={reducedMotion}
    />
  );

  const waiting = (
    <div className="lab-state" role={lab.loading ? 'status' : 'alert'}>
      {lab.loading ? (
        <p>Reading 30 days of volume and fees across five venues…</p>
      ) : (
        <>
          <p>{lab.error ?? 'The venues are still warming up.'}</p>
          <button type="button" className="origins-btn origins-btn-primary" onClick={lab.retry}>
            Try again
          </button>
        </>
      )}
    </div>
  );
  const ready = data && d ? { data, d } : null;
  const method = (extra?: string) => (
    <>
      <p>{METHOD}</p>
      {extra && <p>{extra}</p>}
      {data && <p className="obs-method-all">{data.method}</p>}
    </>
  );

  return (
    <ScrollyWorld
      className="lab-world lab-world-hatchery"
      stage={stage}
      tabs={TABS}
      active={active}
      onJump={jump}
      intro={
        <header className="scrolly-intro">
          <h1 className="scrolly-title">Token Launchpads &amp; DEXs</h1>
          <p className="scrolly-dek">Five Solana venues, who earns the fees, what each one charges, and how many launches are still alive a month later. Scroll, and the terraces follow.</p>
          <p className="scrolly-credit">
            <Attribution variant="compact" />
          </p>
        </header>
      }
    >
      <Chapter
        index={0}
        id="fees"
        kicker={CHAPTERS[0].title}
        accent={CHAPTERS[0].accent}
        register={register(0)}
        source={SOURCE}
        embed={embed}
        exports={ready ? { png: marketPngMeta(ready.data, ranked, ready.d, fees), csvDownload: () => downloadCsv('origins-dex-all', marketCsvRows(ready.data, ranked, ready.d.dexId, fees)) } : undefined}
        method={method('Terrace heights in the world are each venue’s value for the chosen metric and window, linear from zero; scrubbing the chart sets them to that day.')}
      >
        {ready ? <FeesChapter lab={ready.data} ranked={ranked} st={fees} set={(p) => setFees((m) => ({ ...m, ...p }))} scrub={[dayIdx, setDayIdx]} /> : waiting}
      </Chapter>

      <Chapter
        index={1}
        id="venue"
        kicker={CHAPTERS[1].title}
        accent={d ? VENUE_COLOR[d.dexId] : CHAPTERS[1].accent}
        register={register(1)}
        source={SOURCE}
        embed={embed}
        exports={ready ? { png: marketPngMeta(ready.data, ranked, ready.d, venue), csvDownload: () => downloadCsv(`origins-dex-${ready.d.dexId}`, marketCsvRows(ready.data, ranked, ready.d.dexId, venue)) } : undefined}
        method={method()}
      >
        {ready ? (
          <VenueChapter lab={ready.data} ranked={ranked} d={ready.d} onPick={(i) => setDexId(ranked[i]?.dexId ?? null)} st={venue} set={(p) => setVenue((m) => ({ ...m, ...p }))} poolSort={poolSort} setPoolSort={setPoolSort} />
        ) : (
          waiting
        )}
      </Chapter>

      <Chapter
        index={2}
        id="map"
        kicker={CHAPTERS[2].title}
        accent={CHAPTERS[2].accent}
        register={register(2)}
        source={SOURCE}
        embed={embed}
        exports={
          ready
            ? {
                png: marketPngMeta(ready.data, ranked, ready.d, { ...compare, chart: 'map' }),
                csvDownload: () => downloadCsv('origins-dex-compare', marketCsvRows(ready.data, ranked, ready.d.dexId, compare)),
              }
            : undefined
        }
        method={method('Dashed rays are constant fee rates: a venue above a ray keeps more of each dollar traded than that rate.')}
      >
        {ready ? (
          <MapChapter ranked={ranked} active={ranked[geckoAt]?.dexId ?? ready.d.dexId} onPick={(i) => setDexId(ranked[i]?.dexId ?? null)} onHot={setHotId} st={compare} set={(p) => setCompare((m) => ({ ...m, ...p }))} />
        ) : (
          waiting
        )}
      </Chapter>

      <Chapter
        index={3}
        id="survival"
        kicker={CHAPTERS[3].title}
        accent={CHAPTERS[3].accent}
        register={register(3)}
        source={SOURCE}
        embed={embed}
        exports={ready ? { png: dexDetailsPngMeta(ready.data, ranked, ready.d, 'survival'), csvDownload: () => downloadCsv('origins-launch-survival', survivalCsvRows(ready.data, ranked)) } : undefined}
        method={method('Each checkpoint is a share of an indexed launch sample, so it carries a Wilson 95% score interval: with 0 of 60 survivors the interval still runs from 0.0% to 6.0%.')}
      >
        {ready ? <SampleView d={ready.d} lab={ready.data} ranked={ranked} onPick={(i) => setDexId(ranked[i]?.dexId ?? null)} /> : waiting}
      </Chapter>
    </ScrollyWorld>
  );
}

// --- The stage --------------------------------------------------------------------------------

/** Rig-space reach from the gecko's feet to its tail tip (tail path tip ≈ -114, plus pose squash headroom). */
const GECKO_TAIL = 126;
/** Minimum on-screen gap between the gecko's tail tip and the stage's left edge at stop 0. */
const EDGE_PAD = 20;

/** Eases an array of numbers toward its target (rAF); reduced motion jumps. */
function useTween(target: number[], ms: number, still: boolean): number[] {
  const [cur, setCur] = useState(target);
  const curRef = useRef(cur);
  curRef.current = cur;
  const key = target.map((v) => v.toFixed(4)).join(',');
  useEffect(() => {
    const from = curRef.current;
    if (still || from.length !== target.length) {
      setCur(target);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const p = Math.min(1, (now - t0) / ms);
      const e = 1 - (1 - p) ** 3;
      setCur(target.map((v, i) => from[i] + (v - from[i]) * e));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, ms, still]);
  return cur;
}

function HatcheryStage({
  ranked,
  values,
  metric,
  unit,
  index,
  chapter,
  onPick,
  split,
  reducedMotion,
}: {
  ranked: DexSurvivalReport[];
  values: Array<number | null>;
  metric: Metric;
  unit: string;
  index: number;
  chapter: number;
  onPick: (i: number) => void;
  split: boolean;
  reducedMotion: boolean;
}) {
  const [ref, { w, h }] = useElementSize<HTMLDivElement>();
  const n = ranked.length;
  const survival = chapter === 3;
  const max = Math.max(1e-12, ...values.map((v) => v ?? 0));
  const heights = useTween(values.map((v) => (v ?? 0) / max), 520, reducedMotion);

  // Horizontal layout only depends on the stage size: all five terraces always fit the stage.
  const layout = useMemo(() => {
    if (!w || !h || n === 0) return null;
    const lay = (mL: number) => {
      // The last terrace's habitat art reaches right of its centre: keep it inside the stage.
      const mR = split ? 52 : Math.max(mL * 0.75, 116);
      const gap = n > 1 ? (w - mL - mR) / (n - 1) : 0;
      const k = Math.max(split ? 0.3 : 0.34, Math.min(0.95, gap / 300, h / 920));
      return { gap, k, flat: gap * 0.3, geckoScale: Math.max(split ? 0.28 : 0.36, Math.min(0.7, k * 0.85)) };
    };
    // Stop 0's gecko faces right with its tail behind it: keep the tail tip EDGE_PAD inside the stage.
    const baseL = split ? 56 : Math.max(80, w * 0.08);
    const base = lay(baseL);
    const marginL = Math.max(baseL, base.flat + GECKO_TAIL * base.geckoScale + EDGE_PAD);
    const { gap, k, flat, geckoScale } = lay(marginL);
    // Terrace tops span `top` (the leader) to `floor` (zero): a true linear scale on screen.
    const top = h * (split ? 0.44 : 0.4);
    const floor = Math.min(h * (split ? 0.72 : 0.74), h - (split ? 70 : 120));
    const beamMax = split ? h * 0.2 : Math.min(150, h * 0.2);
    const xs = ranked.map((_, i) => marginL + i * gap);
    const far = ridgeFn(h * 0.5, 30 * k, 1.3);
    const mid = ridgeFn(h * 0.6, 24 * k, 2.9);
    return { gap, k, flat, geckoScale, top, floor, beamMax, xs, far, mid };
  }, [w, h, n, split, ranked]);

  const geo = useMemo(() => {
    if (!layout) return null;
    const stops: Array<[number, number]> = layout.xs.map((x, i) => [x, layout.floor - (heights[i] ?? 0) * (layout.floor - layout.top)]);
    // The gecko stops on each terrace's left edge; every habitat's creatures sit right of centre.
    const terrain = buildTerrain(stops, layout.flat, 26 * layout.k, stops.map(([x]) => x - layout.flat));
    const veins = cracks(createRng(4711), Math.max(2, Math.round(w / 420)), -w * 0.2, w * 1.2, terrain.profile, layout.k);
    return { stops, terrain, veins };
  }, [layout, heights, w]);

  const arrivePose = (i: number): GeckoPose => (survival ? 'startled' : i === 0 ? 'cheer' : i === n - 1 ? 'startled' : 'walk');
  // Chapters 2–3 push in on the venue being read; 1 and 4 frame all five terraces.
  const zoom = reducedMotion || chapter === 0 || survival ? 1 : split ? 1.28 : 1.07;
  const [ax, ay] = geo?.stops[index] ?? [w / 2, h / 2];
  const tx = Math.max(w - ax - zoom * (w - ax), Math.min(zoom * ax - ax, w / 2 - ax));
  const cam = cameraTransform(zoom === 1 ? 0 : tx, 0, ax, ay, zoom);

  return (
    <div ref={ref} className={`lab-stage${reducedMotion ? ' is-still' : ''}${survival ? ' is-survival' : ''}`} data-chapter={chapter}>
      {layout && geo && (
        <svg className="lab-stage-svg" viewBox={`0 0 ${w} ${h}`} width={w} height={h}>
          <g dangerouslySetInnerHTML={{ __html: ATMOSPHERE_DEFS }} />
          <ArtSharedDefs />
          <defs>
            <radialGradient id="hx-aura">
              <stop offset="0" stopColor="#fff1b0" stopOpacity=".7" />
              <stop offset="1" stopColor="#ff8a3a" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="hx-lava" x1="0" y1="1" x2="0" y2="0">
              <stop offset="0" stopColor="#ff6a2a" />
              <stop offset="1" stopColor="#ffd27a" />
            </linearGradient>
          </defs>
          <SkyLayer id="hx" pal={PAL} w={w} h={h} horizon={h * 0.5} starCount={split ? 40 : 80} />
          <Moon id="hx" cx={w * 0.8} cy={h * (split ? 0.2 : 0.14)} r={Math.min(56, h * 0.07)} kind="lava" />

          <g className="lab-cam" style={{ transform: `translateX(${f1((zoom === 1 ? 0 : tx) * 0.3)}px)` }}>
            <path d={ridgeBand(layout.far, -w, w * 2, h)} fill={PAL.far} />
            {PAL.smoke && <g className="lab-bd-plume" dangerouslySetInnerHTML={{ __html: plume(w * 0.86, h * 0.5, Math.max(0.6, layout.k * 1.4), PAL.smoke) }} />}
            <path d={ridgeBand(layout.mid, -w, w * 2, h)} fill={PAL.mid} />
          </g>

          <g className="lab-cam" style={{ transform: cam }}>
            {PAL.ground.map((c, i) => (
              <path key={i} d={groundBand(geo.terrain.profile, -w, w * 2, h + 60, [0, 10, 56, 130, 230][i] * layout.k)} fill={c} />
            ))}
            <g className="lab-bd-cracks" dangerouslySetInnerHTML={{ __html: geo.veins }} />
            {geo.terrain.valleys.map(([vx, vy], i) => (
              <g key={i} className="lab-hx-lava" style={delay(i * 0.7)}>
                <ellipse cx={vx} cy={vy + 2} rx={layout.gap * 0.14} ry={9 * layout.k} fill="#ff6a2a" />
                <ellipse cx={vx} cy={vy + 1} rx={layout.gap * 0.07} ry={4 * layout.k} fill="#fff1b0" />
              </g>
            ))}
            <Trail terrain={geo.terrain} k={layout.k} />
            {geo.stops.map(([x, y], i) => (
              <StonePad key={i} x={x - layout.flat} y={y} k={layout.k} />
            ))}
            {ranked.map((d, i) => {
              const [x, y] = geo.stops[i];
              return (
                <Habitat
                  key={d.dexId}
                  d={d}
                  rank={i + 1}
                  x={x}
                  y={y}
                  k={layout.k}
                  flat={layout.flat}
                  profile={geo.terrain.profile}
                  beamMax={layout.beamMax}
                  value={fmtMetric(metric, values[i] ?? null)}
                  unit={unit}
                  survival={survival}
                  active={i === index}
                  showBadge={!split || i === index}
                  reducedMotion={reducedMotion}
                  onPick={() => onPick(i)}
                />
              );
            })}
            <WalkingGecko terrain={geo.terrain} index={index} arrivePose={arrivePose} scale={layout.geckoScale} reducedMotion={reducedMotion} />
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
  value,
  unit,
  survival,
  active,
  showBadge,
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
  value: string;
  unit: string;
  survival: boolean;
  active: boolean;
  showBadge: boolean;
  reducedMotion: boolean;
  onPick: () => void;
}) {
  const accent = VENUE_COLOR[d.dexId];
  const name = d.name;
  // Survival mode: a glass gauge on the terrace, lava filled to the day-30 rate, the Wilson band over it.
  const c30 = checkpoint(d, 'Day 30');
  const rate = c30?.sampledPools ? c30.survivalRatePct : null;
  const lo = c30?.ciLowPct ?? null;
  const hi = c30?.ciHighPct ?? null;
  const gw = Math.max(16, 22 * k);
  const gTop = y - beamMax - 6;
  const G = (p: number) => y - 6 - (Math.max(0, Math.min(100, p)) / 100) * beamMax;
  const badgeY = survival ? gTop - 18 : y - 64 * k - 18;
  const line1 = survival ? (rate === null ? '—' : `${pct0(rate)} day 30`) : value;
  const line2 = survival ? (lo !== null && hi !== null ? `CI ${lo.toFixed(1)}–${hi.toFixed(1)}%` : 'no CI') : unit;
  const badgeW = Math.ceil(Math.max(textW(line1, 800, 14), textW(line2, 600, 11), textW(`${rank} · ${name}`, 700, 12)) + 26);
  return (
    <g
      className={`lab-hab${active ? ' is-active' : ''}`}
      role="button"
      tabIndex={0}
      aria-pressed={active}
      aria-label={`${rank}. ${d.name}, ${HABITAT[d.dexId].place}: ${line1}, ${line2}. Read this venue`}
      data-terrace={d.dexId}
      data-y={y.toFixed(1)}
      onClick={onPick}
      onKeyDown={activateOnKey(onPick)}
      style={{ ['--hab' as string]: accent }}
    >
      {/* Hit area: the whole terrace and the air above it. */}
      <rect x={x - flat} y={badgeY - 34} width={flat * 2} height={y - badgeY + 64} fill="transparent" />
      <ellipse className="lab-hab-ring" cx={x} cy={y + 2} rx={flat * 1.05} ry={14 * k} />
      <path d={surfaceCap(profile, x - flat, x + flat, 12 * k)} fill={accent} opacity=".9" />
      <HabitatArt id={d.dexId} x={x} y={y} k={k} reducedMotion={reducedMotion} />
      {survival && (
        <g className="lab-hx-gauge" data-survival={rate === null ? '' : rate.toFixed(1)}>
          <rect x={x - gw / 2} y={gTop} width={gw} height={beamMax + 2} rx={gw / 2} className="lab-hx-gauge-glass" />
          {rate !== null && <rect x={x - gw / 2 + 3} y={G(rate)} width={gw - 6} height={Math.max(3, y - 6 - G(rate))} rx={(gw - 6) / 2} fill="url(#hx-lava)" />}
          {lo !== null && hi !== null && (
            <>
              <rect x={x - gw / 2 - 5} y={G(hi)} width={gw + 10} height={Math.max(2, G(lo) - G(hi))} rx={4} className="lab-hx-gauge-ci" />
              <line x1={x - gw / 2 - 5} x2={x + gw / 2 + 5} y1={G(hi)} y2={G(hi)} className="lab-hx-gauge-whisker" />
            </>
          )}
        </g>
      )}
      {showBadge && (
        <g className="lab-hab-badge" style={{ transform: `translate(${f1(x)}px, ${f1(badgeY)}px)` }}>
          <rect x={-badgeW / 2} y={-44} width={badgeW} height={58} rx={12} />
          <text className="lab-hab-badge-value" x={0} y={-25} textAnchor="middle">
            {line1}
          </text>
          <text className="lab-hab-badge-unit" x={0} y={-10} textAnchor="middle">
            {line2}
          </text>
          <text className="lab-hab-badge-name" x={0} y={6} textAnchor="middle">
            {rank} · {name}
          </text>
        </g>
      )}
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
