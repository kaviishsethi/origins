// RWAs vs. Wall Street (/lab, the Data Biome's front door): one full-bleed vertical story in four
// Kurzgesagt bands, each a real chart in a centred editorial column over its own scene.
//   1 · Twilight city: onchain share, market size and turnover by asset class.
//   2 · Midnight Wall Street: the 168-hour price + volume chart. ▶ Play 168h, or scrubbing an hour,
//       shifts the band's whole sky through the Wall Street day, turns the clocktower's hands and lights
//       the skyline's windows with off-hours volume.
//   3 · The Solana deep: the full paginated, searchable catalog of every Solana RWA.
//   4 · The gold horizon: 365 complete days of tokenized gold, then on to the DEX story.
// ?board=1…4 (or stack|clock|plaza|gold; the old hall/mint ids still resolve) scrolls to a band.

import { memo, useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import type { RwaBiomeData } from '../../../shared/types.ts';
import { createRng } from '../world/atmosphere.ts';
import { buildTowers } from './BiomeBackdrop.tsx';
import {
  ClockBoard,
  ClockDetails,
  clockTimeline,
  GoldBoard,
  GoldDetails,
  ProductsLeaders,
  SolanaBoard,
  SolanaDetails,
  StackBoard,
  StackDetails,
  exportGoldCsv,
  exportHourlyCsv,
  exportReturnsCsv,
  exportStackCsv,
  goldViewTitle,
  type GoldView,
  goldComplete,
  useCatalogQuery,
  type StackView,
  type ClockMode,
  stackViewTitle,
} from './RwaBiome.tsx';
import { useSeriesToggle } from './chartKit.tsx';
import { snapshotUtc } from './labData.ts';
import { embedSnippet } from './share.ts';
import type { Resource } from './useExtinctionLab.ts';
import '../styles/rwa-boards.css';
import {
  Band,
  Crest,
  GroupedTowerRow,
  Horizon,
  SCENE_W,
  StarField,
  Story,
  cssVar,
  hillPath,
  initialChapter,
  setLabParams,
  labParam,
  useDeepLinkJump,
  useScrolly,
  useWorldKeys,
} from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);

type ChapterId = 'stack' | 'clock' | 'plaza' | 'gold';
const CHAPTERS: ReadonlyArray<{ id: ChapterId; label: string; name: string; source: string; method: string }> = [
  {
    id: 'stack',
    label: 'RWA Stack',
    name: 'The RWA Stack',
    source: 'CoinGecko · TradFi benchmarks',
    method: 'Onchain value is each CoinGecko RWA category’s market cap; the TradFi market is the cited benchmark (gold at the live tokenized gold price). Share = onchain ÷ TradFi; the multiple is TradFi ÷ onchain. Turnover = category 24h volume ÷ market cap. Top Products are CoinGecko’s largest tokenized Treasury funds and tokenized stocks by all-chain market cap; a dash means CoinGecko reports no 24h volume.',
  },
  {
    id: 'clock',
    label: '24/7 vs. NYSE',
    name: '24/7 vs. NYSE',
    source: 'CoinGecko · NYSE',
    method: 'The chart follows the NYSE core session, 9:30 a.m. to 4:00 p.m. New York time on trading days, with earlier closes on shortened sessions. Hourly volume is classified at each candle’s midpoint. Off-hours volume is the share of the top Solana pool’s 168 hourly candles traded while the NYSE was closed. Spread compares the Solana price with CoinGecko’s tokenized reference price.',
  },
  {
    id: 'plaza',
    label: 'Solana RWAs',
    name: 'Solana RWAs',
    source: 'CoinGecko · DeFiLlama · Tokens.xyz',
    method: 'Verified Solana value uses chain-specific registry figures and CoinGecko’s SPL supply × price where available. DeFiLlama measures protocol TVL separately.',
  },
  {
    id: 'gold',
    label: 'Gold',
    name: 'Tokenized Gold',
    source: 'CoinGecko',
    method: 'Market cap is CoinGecko’s tokenized-gold RWA series; its latest close is the gold value on The RWA Stack. Implied supply = market cap ÷ gold price per troy ounce, so “Indexed to 100” splits growth into new tokenized ounces and gold’s own price.',
  },
];
const IDS = CHAPTERS.map((c) => c.id);

/** Wall Street time, for the clock face and the sky. */
function nyTime(ts: number): { h: number; m: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date(ts));
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  return { h: get('hour') % 24, m: get('minute') };
}

export function FirstCitiesWorld({
  rwa,
  reducedMotion,
  keysEnabled,
  onNext,
}: {
  rwa: Resource<RwaBiomeData>;
  reducedMotion: boolean;
  keysEnabled: boolean;
  /** The closing call to action: on to Token Launchpads & DEXs. */
  onNext: () => void;
}) {
  const data = rwa.data;
  const [deep] = useState(() => initialChapter(IDS, { hall: 'stack', mint: 'gold' }));
  const { active, jump, register } = useScrolly(CHAPTERS.length, Math.max(0, deep), reducedMotion);
  useDeepLinkJump(deep, Boolean(data), jump);
  useEffect(() => setLabParams({ board: active === 0 ? null : String(active + 1) }), [active]);
  useWorldKeys(keysEnabled, CHAPTERS.length, active, jump, () => undefined);

  // Band 1
  const [stackView, setStackView] = useState<StackView>(() => {
    const measure = labParam('measure');
    return measure === 'market-size' || measure === 'turnover' ? measure : 'scale';
  });
  // Band 2
  const [tickerId, setTickerId] = useState(() => labParam('ticker') ?? '');
  const [clockMode, setClockMode] = useState<ClockMode>(() => labParam('view') === 'compare' ? 'compare' : 'price');
  const returns = useSeriesToggle(labParam('hidden')?.split(','));
  const [hourIdx, setHourIdx] = useState<number | null>(null);
  // Band 3
  const catalog = useCatalogQuery(Boolean(data));
  // Band 4
  const [goldView, setGoldView] = useState<GoldView>(() => labParam('measure') === 'supply' ? 'supply' : 'cap');
  const [goldIdx, setGoldIdx] = useState<number | null>(null);

  const asset = data?.offHours.find((x) => x.coinId === tickerId || x.symbol.toLowerCase() === tickerId.toLowerCase()) ?? data?.offHours[0];
  const timeline = useMemo(() => asset ? clockTimeline(asset) : [], [asset]);
  const hour = hourIdx === null ? null : timeline[hourIdx];
  const maxVol = useMemo(() => Math.max(1, ...(asset?.hourlyVolume?.map((p) => p.volumeUsd) ?? [])), [asset]);
  const ny = hour ? nyTime(hour.ts) : null;
  const glow = hour ? (hour.nyseOpen ? 0.25 : 0.4 + 0.6 * Math.sqrt((hour.candle?.volumeUsd ?? 0) / maxVol)) : 0.85;
  const gold = useMemo(() => (data ? goldComplete(data) : []), [data]);

  const embed = embedSnippet('/embed/rwa', 'RWAs vs. Wall Street · Origins', 680);

  const loading = (
    <div className="lab-state" role={rwa.loading ? 'status' : 'alert'}>
      {rwa.loading ? (
        <p>Reading tokenized stocks, gold and dollars from CoinGecko…</p>
      ) : (
        <>
          <p>{rwa.error ?? 'This story is still loading.'}</p>
          <button type="button" className="origins-btn origins-btn-primary" onClick={rwa.retry}>
            Try again
          </button>
        </>
      )}
    </div>
  );

  const method = (c: (typeof CHAPTERS)[number], extra?: ReactNode) => (
    <>
      {data && extra}
      <h3>Methodology</h3>
      <p>{c.method}</p>
      {data?.method && <p className="obs-method-all">{data.method}</p>}
    </>
  );
  const [stack, clock, plaza, goldCh] = CHAPTERS;
  const products = data?.topProducts?.length ?? 0;

  return (
    <Story title="RWAs vs. Wall Street" chapters={CHAPTERS} active={active} onJump={jump}>
      <Band
        index={0}
        id={stack.id}
        viewParams={{ measure: stackView }}
        name={stack.name}
        tone="twilight"
        register={register(0)}
        scene={<TwilightScene />}
        source={stack.source}
        embed={embed}
        exports={
          data
            ? {
                png: {
                  slug: 'rwa-stack',
                  title: stackViewTitle(stackView),
                  scope: `Snapshot ${snapshotUtc(data.generatedAt)}${stackView === 'market-size' ? ' · Log scale, 10× per step' : ''}`,
                  legend: stackView === 'market-size' ? [
                    { label: 'Onchain value', color: '#f4f1ea' },
                    { label: 'TradFi benchmark', color: '#f4f1ea', hollow: true },
                  ] : undefined,
                },
                csvDownload: () => exportStackCsv(data, stackView),
              }
            : undefined
        }
        deepLabel={products ? `Top ${products} RWA Products & methodology` : 'Methodology'}
        deep={method(stack, (
          <>
            <StackDetails data={data!} />
            <ProductsLeaders data={data!} />
          </>
        ))}
      >
        {data ? <StackBoard data={data} view={stackView} onView={setStackView} /> : loading}
      </Band>

      <Band
        index={1}
        id={clock.id}
        viewParams={{ ticker: asset?.symbol ?? tickerId, view: clockMode, hidden: clockMode === 'compare' ? [...returns.hidden].join(',') : undefined }}
        name={clock.name}
        tone="midnight"
        register={register(1)}
        scene={<MidnightScene hour={ny ? ny.h + ny.m / 60 : null} elapsed={hour && asset ? (hour.ts - timeline[0].ts) / 3_600_000 : null} glow={glow} />}
        source={clock.source}
        embed={embed}
        exports={
          data && asset?.hourlyPoints.length
            ? {
                png: { slug: 'rwa-24-7-nyse', title: clockMode === 'compare' ? 'Tokenized stocks · Hourly returns indexed to 100' : `$${asset.symbol} price and off-hours trading`, scope: `${snapshotUtc(new Date(asset.hourlyPoints[0].ts).toISOString())} – ${snapshotUtc(new Date(asset.hourlyPoints.at(-1)!.ts).toISOString())}` },
                csvDownload: clockMode === 'compare' ? () => exportReturnsCsv(data.offHours, returns.hidden) : () => exportHourlyCsv(asset),
                csvLabel: clockMode === 'compare' ? 'Returns CSV' : 'Hourly CSV',
              }
            : undefined
        }
        deepLabel="Price sources & methodology"
        deep={method(clock, <ClockDetails data={data!} tickerId={asset?.coinId ?? ''} />)}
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
            mode={clockMode}
            onMode={(mode) => { setClockMode(mode); setHourIdx(null); }}
            returns={returns}
          />
        ) : (
          loading
        )}
      </Band>

      <Band
        index={2}
        id={plaza.id}
        viewParams={{ q: catalog.q.trim(), bucket: catalog.filter, sort: catalog.sort.key, dir: catalog.sort.dir === 1 ? 'asc' : 'desc', offset: String(catalog.offset) }}
        name={plaza.name}
        tone="deep"
        register={register(2)}
        scene={<DeepScene />}
        source={data && !data.solanaCatalog?.note.includes('Tokens.xyz') ? 'CoinGecko · DeFiLlama' : plaza.source}
        embed={embed}
        exports={data && catalog.page?.items.length ? {
          png: {
            slug: 'solana-rwa-catalog-page',
            title: 'Solana RWA catalog',
            scope: `Rows ${catalog.offset + 1}–${catalog.offset + catalog.page.items.length} of ${catalog.page.filteredCount} matches · ${snapshotUtc(data.generatedAt)}`,
          },
          pngLabel: 'Page PNG',
          csvHref: catalog.csvHref,
          csvLabel: 'Filtered CSV',
        } : undefined}
        deepLabel="Protocol TVL & methodology"
        deep={method(plaza, <SolanaDetails data={data!} />)}
      >
        {data ? <SolanaBoard data={data} query={catalog} /> : loading}
      </Band>

      <Band
        index={3}
        id={goldCh.id}
        viewParams={{ measure: goldView }}
        name={goldCh.name}
        tone="gold"
        register={register(3)}
        scene={<GoldScene />}
        source={goldCh.source}
        embed={embed}
        exports={
          data && gold.length > 1
            ? { png: { slug: 'tokenized-gold', title: `Tokenized gold · ${goldViewTitle(goldView)}`, scope: `${gold.length} complete days · ${gold[0].date} – ${gold[gold.length - 1].date} UTC` }, csvDownload: () => exportGoldCsv(data) }
            : undefined
        }
        deepLabel="Gold by window & methodology"
        deep={method(goldCh, <GoldDetails data={data!} />)}
        after={
          <button type="button" className="band-next" onClick={onNext}>
            Continue to Token Launchpads &amp; DEXs <span aria-hidden>→</span>
          </button>
        }
      >
        {data ? <GoldBoard data={data} view={goldView} onView={setGoldView} scrub={[goldIdx, setGoldIdx]} /> : loading}
      </Band>
    </Story>
  );
}

// --- Scenes ----------------------------------------------------------------------------------------
// Each scene fills its band edge to edge and stays behind the column. The grounds hand over: a band's
// front ground is the next band's crest, so the horizon flows from one band into the next.

const GROUND_TWILIGHT = '#0c1233';
const GROUND_MIDNIGHT = '#0b1230';
const GROUND_DEEP = '#082027';

/** A city skyline on the scene canvas: Kurzgesagt blocks with twinkling windows, plus a ground hill. */
const Skyline = memo(function Skyline({ seed, h, sc, n, fill, cap }: { seed: number; h: number; sc: number; n: number; fill: string; cap: string }) {
  const towers = useMemo(() => buildTowers(createRng(seed), -40, SCENE_W + 40, h, sc, n), [seed, h, sc, n]);
  return <GroupedTowerRow towers={towers} baseY={h} sc={sc} fill={fill} cap={cap} />;
});

/** Band 1: a starry twilight over the city, a crescent eclipse, and layered indigo towers at the foot. */
function TwilightScene() {
  const H = 210;
  return (
    <>
      <StarField seed={11} count={110} h={520} />
      <svg className="band-eclipse" viewBox="0 0 240 240">
        <defs>
          <radialGradient id="b1-corona">
            <stop offset=".42" stopColor="#ffe2a8" stopOpacity=".5" />
            <stop offset=".62" stopColor="#ffd27a" stopOpacity=".12" />
            <stop offset="1" stopColor="#ffd27a" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle className="band-halo" cx="120" cy="120" r="118" fill="url(#b1-corona)" />
        <circle cx="120" cy="120" r="58" fill="#fff1d0" />
        <circle cx="101" cy="108" r="55" fill="#141a3e" />
      </svg>
      <Cloud className="band-cloud" style={cssVar('--x', '8%')} />
      <Cloud className="band-cloud is-slow" style={cssVar('--x', '62%')} />
      <Horizon h={H}>
        <path d={hillPath(0.4, 96, 22, H)} fill="#202c66" />
        <g opacity=".85">
          <Skyline seed={2027} h={H - 28} sc={0.46} n={30} fill="#26347e" cap="#33449c" />
        </g>
        <path d={hillPath(2.2, 168, 10, H)} fill="#18215a" />
        <Skyline seed={77} h={H - 6} sc={0.36} n={34} fill="#1a2464" cap="#24307a" />
        <path d={hillPath(4.1, 194, 6, H)} fill={GROUND_TWILIGHT} />
      </Horizon>
    </>
  );
}

function Cloud({ className, style }: { className: string; style: CSSProperties }) {
  return (
    <svg className={className} style={style} viewBox="0 0 150 46">
      <path d="M8 40h134c6 0 8-10 0-12-2-10-14-14-22-9-4-12-22-17-34-8-6-8-22-9-28 2-10-3-20 4-18 13-10 0-16 8-12 14Z" fill="#2a3474" opacity=".55" />
    </svg>
  );
}

/** The Wall Street sky through the day: [NY hour, top, bottom]. Night opens and closes the cycle. */
const SKY: ReadonlyArray<[number, string, string]> = [
  [0, '#1d2a5c', '#0f1b3d'],
  [5, '#1f2352', '#2c2a5e'],
  [6.8, '#3b3470', '#9a6a8a'],
  [9, '#2a55a8', '#4a78c4'],
  [15.5, '#2652a4', '#4573c0'],
  [18.3, '#4a3572', '#b0606a'],
  [20.2, '#2a2350', '#6a4068'],
  [22, '#1a2350', '#14204a'],
  [24, '#1d2a5c', '#0f1b3d'],
];
const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(',')})`;
};
function skyAt(h: number): { top: string; bottom: string; day: number } {
  let i = 0;
  while (i < SKY.length - 2 && SKY[i + 1][0] <= h) i++;
  const [h0, t0, b0] = SKY[i];
  const [h1, t1, b1] = SKY[i + 1];
  const t = Math.max(0, Math.min(1, (h - h0) / (h1 - h0)));
  const day = Math.max(0, Math.min(1, (h - 6.5) / 2)) * (1 - Math.max(0, Math.min(1, (h - 17.5) / 2)));
  return { top: mix(t0, t1, t), bottom: mix(b0, b1, t), day };
}

/**
 * Band 2: the sky follows the Wall Street hour being read (`hour`, null = the night the band opens on),
 * the clocktower shows that time, and `glow` (0–1) lights the skyline's windows. `elapsed` (hours since
 * the week's first candle) keeps the hands turning forward through the week instead of wrapping.
 */
function MidnightScene({ hour, elapsed, glow }: { hour: number | null; elapsed: number | null; glow: number }) {
  const H = 230;
  const sky = skyAt(hour ?? 23.5);
  // Hands turn continuously (hours since 2026, never wrapping), so playing the week eases them forward.
  const hours = hour !== null && elapsed !== null ? ((((hour - elapsed) % 24) + 24) % 24) + elapsed : 22.25;
  return (
    <>
      <div className="band-sky" style={{ background: `linear-gradient(${sky.top}, ${sky.bottom})` }} data-sky-hour={hour === null ? '' : hour.toFixed(2)} />
      <Crest fill={GROUND_TWILIGHT} seed={1.3} />
      <div className="band-fade" style={{ opacity: 1 - sky.day }}>
        <StarField seed={23} count={80} h={460} />
      </div>
      <div className="band-sun" style={{ opacity: sky.day, left: `${f1(10 + 80 * Math.max(0, Math.min(1, ((hour ?? 0) - 7) / 11)))}%` }} />
      <Horizon h={H} className="band-city">
        <path d={hillPath(1.7, 120, 16, H)} fill="#1a2458" opacity=".7" />
        <g className="band-glow" style={{ opacity: f1(glow) }}>
          <Skyline seed={404} h={H - 10} sc={0.5} n={30} fill="#141c4a" cap="#1c2660" />
        </g>
        <path d={hillPath(3.3, 214, 6, H)} fill={GROUND_MIDNIGHT} />
      </Horizon>
      <ClockTower hours={hours} night={1 - sky.day} />
    </>
  );
}

/** The clocktower on the band's left margin. */
function ClockTower({ hours, night }: { hours: number; night: number }) {
  return (
    <svg className="band-clocktower" viewBox="0 0 132 300" data-hours={hours.toFixed(2)}>
      <path d="M58 2h8v14h-8z" fill="#0b1230" />
      <path d="M62 10 96 60H28Z" fill="#0b1230" />
      <rect x="34" y="60" width="56" height="12" fill="#121a44" />
      <rect x="26" y="72" width="72" height="228" fill="#0b1230" />
      <rect x="26" y="72" width="9" height="228" fill="#18225a" />
      <circle cx="62" cy="112" r="34" fill="#ffd27a" opacity={f1(0.1 + 0.2 * night)} />
      <circle cx="62" cy="112" r="26" fill="#fff1d0" />
      <circle cx="62" cy="112" r="26" fill="none" stroke="#18225a" strokeWidth="4" />
      <g stroke="#1a2254" strokeWidth="2" strokeLinecap="round">
        <path d="M62 90v4M84 112h-4M62 134v-4M40 112h4" />
      </g>
      <g className="band-hand" style={{ transform: `rotate(${f1(hours * 30)}deg)`, transformOrigin: '62px 112px' }} data-hand="hour">
        <path d="M62 112V97" stroke="#0b1230" strokeWidth="3.6" strokeLinecap="round" />
      </g>
      <g className="band-hand" style={{ transform: `rotate(${f1(hours * 360)}deg)`, transformOrigin: '62px 112px' }} data-hand="minute">
        <path d="M62 112V91" stroke="#0b1230" strokeWidth="2.2" strokeLinecap="round" />
      </g>
      <circle cx="62" cy="112" r="2.6" fill="#0b1230" />
      <g fill="#ffd27a" opacity={f1(0.2 + 0.75 * night)}>
        {[164, 200, 236, 272].map((y) => (
          <g key={y}>
            <rect x="46" y={y} width="9" height="15" rx="4.5" />
            <rect x="69" y={y} width="9" height="15" rx="4.5" />
          </g>
        ))}
      </g>
    </svg>
  );
}

/** A sea turtle silhouette, drifting across the deep. */
function Turtle({ fill, rim }: { fill: string; rim: string }) {
  return (
    <svg viewBox="0 0 120 80">
      <path className="band-flipper is-back" d="M44 50C34 62 22 70 12 70c10-8 18-16 28-24Z" fill={rim} />
      <path d="M24 38c-8-4-14-2-18 2 6 2 12 4 20 4Z" fill={rim} />
      <path className="band-flipper" d="M70 30C78 14 92 6 104 6 96 16 86 26 76 36Z" fill={rim} />
      <path d="M90 34c6-4 14-4 20 0 4 4 0 10-8 10-6 0-10-2-12-4Z" fill={rim} />
      <ellipse cx="58" cy="40" rx="36" ry="21" fill={fill} />
      <path d="M58 22 72 30v18l-14 9-14-9V30ZM44 30l-16 4M72 30l16 4M44 48l-16-2M72 48l16-2" fill="none" stroke={rim} strokeWidth="2.4" strokeLinejoin="round" />
      <circle cx="105" cy="36" r="1.6" fill="#0b2b34" />
    </svg>
  );
}

const BUBBLES = Array.from({ length: 12 }, (_, i) => {
  const r = createRng(900 + i);
  return { left: `${f1(r() * 100)}%`, size: 3 + r() * 6, dur: 8 + r() * 8, delay: -r() * 12, bottom: 80 + r() * 140 };
});

/** Band 3: ocean surface at the top, light rays, drifting turtles and bubbles, a kelp seafloor. */
function DeepScene() {
  const H = 110;
  return (
    <>
      <svg className="band-crest band-surface" viewBox={`0 0 ${SCENE_W} 60`} preserveAspectRatio="none" style={{ height: 60 }}>
        <path d={`M0 0H${SCENE_W}V20${Array.from({ length: 18 }, (_, i) => ` Q${SCENE_W - (i + 0.5) * 80} ${i % 2 ? 6 : 34} ${SCENE_W - (i + 1) * 80} 20`).join('')}Z`} fill={GROUND_MIDNIGHT} />
        <path d={`M0 40${Array.from({ length: 18 }, (_, i) => ` Q${(i + 0.5) * 80} ${i % 2 ? 50 : 30} ${(i + 1) * 80} 40`).join('')}`} fill="none" stroke="#6fe0e8" strokeOpacity=".26" strokeWidth="1.5" />
      </svg>
      <div className="band-ray" style={{ left: '6%' }} />
      <div className="band-ray" style={{ left: '40%', width: 90, animationDelay: '-3s' }} />
      <div className="band-ray" style={{ left: '74%', width: 150, animationDelay: '-6s' }} />
      {[
        { lane: '4vw', bottom: 14, w: 132, dur: 70, delay: 0, fill: '#1d6670', rim: '#3a979a', o: 0.55 },
        { lane: '44vw', bottom: 48, w: 86, dur: 96, delay: -40, fill: '#175560', rim: '#2f8288', o: 0.42 },
        { lane: '72vw', bottom: 20, w: 150, dur: 58, delay: -24, fill: '#1f6a72', rim: '#45a3a4', o: 0.5 },
      ].map((t, i) => (
        <div key={i} className="band-turtle" style={{ ...cssVar('--turtle-lane', t.lane), left: t.lane, bottom: t.bottom, width: t.w, opacity: t.o, animationDuration: `${t.dur}s`, animationDelay: `${t.delay}s` }}>
          <Turtle fill={t.fill} rim={t.rim} />
        </div>
      ))}
      {BUBBLES.map((b, i) => (
        <span key={i} className="band-bubble" style={{ left: b.left, bottom: b.bottom, width: b.size, height: b.size, animationDuration: `${f1(b.dur)}s`, animationDelay: `${f1(b.delay)}s` }} />
      ))}
      <Horizon h={H}>
        <g fill="#0e3a40">
          <path className="band-kelp" d="M80 110c-10-30 10-50-2-78 8 18 16 42 10 78Z" />
          <path className="band-kelp" style={{ animationDelay: '-2s' }} d="M1290 110c-10-34 12-54 0-84 10 24 20 56 12 84Z" />
          <path className="band-kelp" style={{ animationDelay: '-4s' }} d="M1336 110c-6-22 8-36 0-58 8 16 14 38 10 58Z" />
          <path className="band-kelp" style={{ animationDelay: '-1s' }} d="M420 110c-6-20 8-32 0-50 8 14 12 32 8 50Z" />
        </g>
        <path d={hillPath(0.9, 76, 8, H)} fill="#0a2f35" />
        <path d={hillPath(2.6, 96, 5, H)} fill={GROUND_DEEP} />
      </Horizon>
    </>
  );
}

/** Band 4: a warm amber dusk over layered golden ranges. */
function GoldScene() {
  const H = 190;
  return (
    <>
      <Crest fill={GROUND_DEEP} seed={2.4} />
      <StarField seed={41} count={50} h={300} className="is-faint" />
      <div className="band-dusk" />
      <Horizon h={H}>
        <path d={hillPath(1.1, 70, 30, H, 90)} fill="#3b2a3a" />
        <path d={hillPath(2.9, 104, 24, H, 80)} fill="#6a4628" />
        <path d={hillPath(2.9, 104, 24, H, 80).replace(/ L1440,190 L0,190Z$/, '')} fill="none" stroke="#f4b942" strokeOpacity=".55" strokeWidth="2" />
        <path d={hillPath(4.6, 140, 16, H, 70)} fill="#3a2630" />
        <path d={hillPath(5.3, 172, 8, H)} fill="#1a1524" />
      </Horizon>
    </>
  );
}
