// Token Launchpads & DEXs (/lab?biome=dex): one full-bleed vertical story in four volcanic-caldera
// bands over five Solana venues, ordered by 30-day protocol volume (DeFiLlama):
//   1 · Volcanic twilight: who captures Solana DEX fees, the five venues' daily stacked chart
//       (Volume | Fees | Fee Rate | Share over 30D | 90D | 1Y).
//   2 · Venue deep dive: a venue's headline, figures, daily bars and its sortable Top 5 Pools.
//   3 · Fee Rate Map & Compare: 30-day volume against fees, and the sortable comparison table.
//   4 · Launch Survival: day 1/7/30/today survival with Wilson 95% intervals, and surviving launches.
// ?board=1…4, ?dex=orca (band 2), ?view=survival (band 4), ?chart=all|venue|map|compare, and
// ?metric= / ?days= deep-link the same states.

import { useEffect, useMemo, useState } from 'react';
import type { DexId, DexSurvivalReport, ExtinctionLabData } from '../../../shared/types.ts';
import { createRng } from '../world/atmosphere.ts';
import { downloadCsv } from './chartKit.tsx';
import {
  FeesChapter,
  MapChapter,
  SampleView,
  VenueChapter,
  dexDetailsPngMeta,
  marketCsvRows,
  marketPngMeta,
  survivalCsvRows,
  type MarketState,
  type Metric,
  type PoolSort,
} from './DexBoards.tsx';
import { checkpoint, isDexId, pct0, rankBy30d } from './labData.ts';
import { embedSnippet } from './share.ts';
import type { Resource } from './useExtinctionLab.ts';
import { Band, Crest, Horizon, SCENE_W, StarField, Story, hillPath, initialChapter, labParam, ridgePath, setLabParams, useDeepLinkJump, useScrolly, useWorldKeys, type BandTab } from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);

type ChapterId = 'fees' | 'venue' | 'map' | 'survival';
const CHAPTERS: ReadonlyArray<{ id: ChapterId; label: string; name: string }> = [
  { id: 'fees', label: 'All 5 DEXs', name: 'Who Captures Solana DEX Fees?' },
  { id: 'venue', label: 'Venue', name: 'Venue Deep Dive' },
  { id: 'map', label: 'Fee Rates', name: 'Fee Rate Map & Compare' },
  { id: 'survival', label: 'Survival', name: 'Launch Survival' },
];
const IDS = CHAPTERS.map((c) => c.id);
const TABS: BandTab[] = CHAPTERS.map((c) => ({ id: c.id, label: c.label }));
const METHOD = 'DeFiLlama reports protocol-wide daily volume and fees on complete UTC days. Fee share divides each venue’s fees by the five venues’ daily total. CoinGecko ranks each venue’s top pools by rolling 24-hour volume.';
const SOURCE = 'DeFiLlama · CoinGecko';

/** The band a link opens on: ?board wins, then the legacy view/chart params, then ?dex (a venue). */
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

export function HatcheryWorld({
  lab,
  reducedMotion,
  keysEnabled,
  onBack,
}: {
  lab: Resource<ExtinctionLabData>;
  reducedMotion: boolean;
  keysEnabled: boolean;
  /** The closing call to action: back to RWAs vs. Wall Street. */
  onBack: () => void;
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
  const d = ranked[selected] ?? null;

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

  const pickVenue = (i: number) => setDexId(ranked[i]?.dexId ?? null);
  const embed = d ? embedSnippet(`/embed/extinction-lab?dex=${d.dexId}`, `${d.name} · DEX Economics · Origins`) : '';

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
      <h3>Methodology</h3>
      <p>{METHOD}</p>
      {extra && <p>{extra}</p>}
      {data && <p className="obs-method-all">{data.method}</p>}
    </>
  );

  return (
    <Story title="Token Launchpads & DEXs" tabs={TABS} active={active} onJump={jump}>
      <Band
        index={0}
        id="fees"
        name={CHAPTERS[0].name}
        tone="volcanic"
        register={register(0)}
        scene={<VolcanicScene />}
        source={SOURCE}
        embed={embed}
        exports={ready ? { png: marketPngMeta(ready.data, ranked, ready.d, fees), csvDownload: () => downloadCsv('origins-dex-all', marketCsvRows(ready.data, ranked, ready.d.dexId, fees)) } : undefined}
        deepLabel="Methodology"
        deep={method('The headline sums the latest 30 complete UTC days, the same window as the Weekly Data Brief. The CSV ends with a rolling_30d summary row per venue.')}
      >
        {ready ? <FeesChapter lab={ready.data} ranked={ranked} st={fees} set={(p) => setFees((m) => ({ ...m, ...p }))} scrub={[dayIdx, setDayIdx]} /> : waiting}
      </Band>

      <Band
        index={1}
        id="venue"
        name={CHAPTERS[1].name}
        tone="lava"
        register={register(1)}
        scene={<LavaScene />}
        source={SOURCE}
        embed={embed}
        exports={ready ? { png: marketPngMeta(ready.data, ranked, ready.d, venue), csvDownload: () => downloadCsv(`origins-dex-${ready.d.dexId}`, marketCsvRows(ready.data, ranked, ready.d.dexId, venue)) } : undefined}
        deepLabel="Methodology"
        deep={method('Fee rate is the venue’s 30-day fees divided by its 30-day volume. The pools CSV follows the table’s current sort.')}
      >
        {ready ? (
          <VenueChapter lab={ready.data} ranked={ranked} d={ready.d} onPick={pickVenue} st={venue} set={(p) => setVenue((m) => ({ ...m, ...p }))} poolSort={poolSort} setPoolSort={setPoolSort} />
        ) : (
          waiting
        )}
      </Band>

      <Band
        index={2}
        id="map"
        name={CHAPTERS[2].name}
        tone="caldera"
        register={register(2)}
        scene={<CalderaScene />}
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
        deepLabel="Methodology"
        deep={method('Dashed rays are constant fee rates: a venue above a ray keeps more of each dollar traded than that rate.')}
      >
        {ready ? (
          <MapChapter ranked={ranked} active={hotId ?? ready.d.dexId} onPick={pickVenue} onHot={setHotId} st={compare} set={(p) => setCompare((m) => ({ ...m, ...p }))} />
        ) : (
          waiting
        )}
      </Band>

      <Band
        index={3}
        id="survival"
        name={CHAPTERS[3].name}
        tone="dusk"
        register={register(3)}
        scene={<DuskScene />}
        source={SOURCE}
        embed={embed}
        exports={ready ? { png: dexDetailsPngMeta(ready.data, ranked, ready.d, 'survival'), csvDownload: () => downloadCsv('origins-launch-survival', survivalCsvRows(ready.data, ranked)) } : undefined}
        deepLabel="Wilson intervals & methodology"
        deep={method('Each checkpoint is a share of an indexed launch sample, so it carries a Wilson 95% score interval: with 0 of 60 survivors the interval still runs from 0.0% to 6.0%. The CSV lists all 20 venue × checkpoint rows with their bounds and the rule each one applies.')}
        after={
          <button type="button" className="band-next is-back" onClick={onBack}>
            <span aria-hidden>←</span> Back to RWAs vs. Wall Street
          </button>
        }
      >
        {ready ? <SampleView d={ready.d} lab={ready.data} ranked={ranked} onPick={pickVenue} /> : waiting}
      </Band>
    </Story>
  );
}

// --- Scenes ----------------------------------------------------------------------------------------
// A volcanic caldera from twilight to deep dusk. Each band's front ground is the next band's crest.

const GROUND_TWILIGHT = '#170b1d';
const GROUND_LAVA = '#1a0b1b';
const GROUND_CALDERA = '#120a18';

/** The glowing amber moon over the caldera. */
function AmberMoon() {
  return (
    <svg className="band-moon" viewBox="0 0 250 250">
      <defs>
        <radialGradient id="dx-moon-glow">
          <stop offset=".38" stopColor="#ffb347" stopOpacity=".5" />
          <stop offset=".62" stopColor="#ff6a2a" stopOpacity=".12" />
          <stop offset="1" stopColor="#ff6a2a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="band-halo" cx="125" cy="125" r="124" fill="url(#dx-moon-glow)" />
      <circle cx="125" cy="125" r="62" fill="#ffd98a" />
      <circle cx="104" cy="108" r="11" fill="#f4b942" opacity=".6" />
      <circle cx="146" cy="140" r="15" fill="#f4b942" opacity=".5" />
      <circle cx="132" cy="96" r="6" fill="#f4b942" opacity=".55" />
    </svg>
  );
}

/** Embers rising from the foot of a band. */
const EMBERS = Array.from({ length: 14 }, (_, i) => {
  const r = createRng(300 + i);
  return { left: `${f1(4 + r() * 92)}%`, dur: 5 + r() * 5, delay: -r() * 8, bottom: 40 + r() * 90 };
});
function Embers() {
  return (
    <>
      {EMBERS.map((e, i) => (
        <span key={i} className="band-ember" style={{ left: e.left, bottom: e.bottom, animationDuration: `${f1(e.dur)}s`, animationDelay: `${f1(e.delay)}s` }} />
      ))}
    </>
  );
}

/** A lava seam glowing along a ridge line (drawn above the ridge it follows). */
function lavaLine(seed: number, base: number, amp: number) {
  return ridgePath(seed, base, amp, 0).replace(/ L1440,0 L0,0Z$/, '');
}

/** Band 1: a starry plum-crimson sky, the amber moon, and layered canyon ridges at the foot. */
function VolcanicScene() {
  const H = 200;
  return (
    <>
      <StarField seed={61} count={110} h={520} />
      <AmberMoon />
      <Horizon h={H}>
        <path d={ridgePath(5, 92, 20, H, 48)} fill="#3a1a34" />
        <path d={ridgePath(9, 136, 14, H, 40)} fill="#2a1228" />
        <path d={lavaLine(9, 136, 14)} fill="none" stroke="#ff8a3a" strokeOpacity=".35" strokeWidth="1.5" />
        <path d={ridgePath(13, 178, 8, H, 36)} fill={GROUND_TWILIGHT} />
      </Horizon>
      <Embers />
    </>
  );
}

/** Band 2: a subtle glowing lava horizon. */
function LavaScene() {
  const H = 170;
  return (
    <>
      <Crest fill={GROUND_TWILIGHT} seed={0.7} />
      <StarField seed={71} count={40} h={320} className="is-faint" />
      <div className="band-lava-glow" />
      <Horizon h={H}>
        <path d={ridgePath(21, 92, 16, H, 52)} fill="#3a1426" />
        <path d={lavaLine(23, 128, 10)} fill="none" stroke="#ffb347" strokeOpacity=".7" strokeWidth="2.5" className="band-seam" />
        <path d={ridgePath(23, 128, 10, H, 40)} fill="#24101f" />
        <path d={ridgePath(29, 156, 6, H, 36)} fill={GROUND_LAVA} />
      </Horizon>
      <Embers />
    </>
  );
}

/** Band 3: a distant volcano breathing a slow plume over the caldera floor. */
function CalderaScene() {
  const H = 210;
  const cx = SCENE_W * 0.82;
  return (
    <>
      <Crest fill={GROUND_LAVA} seed={1.9} />
      <StarField seed={83} count={50} h={360} className="is-faint" />
      <Horizon h={H}>
        <g className="band-plume" fill="#3a2440" opacity=".55">
          <circle cx={cx - 6} cy={52} r={22} />
          <circle cx={cx + 18} cy={34} r={28} />
          <circle cx={cx + 50} cy={20} r={24} />
        </g>
        <path d={`M${cx - 190},${H} L${cx - 24},84 Q${cx},76 ${cx + 24},84 L${cx + 200},${H}Z`} fill="#2c1530" />
        <ellipse cx={cx} cy={84} rx={24} ry={5} fill="#ff8a3a" opacity=".75" className="band-seam" />
        <path d={hillPath(3.7, 150, 10, H)} fill="#1e0f22" />
        <path d={ridgePath(37, 190, 6, H, 40)} fill={GROUND_CALDERA} />
      </Horizon>
    </>
  );
}

/** Band 4: a starry deep-caldera dusk and the crater rim. */
function DuskScene() {
  const H = 170;
  return (
    <>
      <Crest fill={GROUND_CALDERA} seed={3.1} />
      <StarField seed={97} count={120} h={620} />
      <Horizon h={H}>
        <path d={ridgePath(41, 104, 18, H, 44)} fill="#241634" />
        <path d={ridgePath(43, 142, 10, H, 38)} fill="#1a1128" />
        <path d={ridgePath(47, 160, 4, H, 30)} fill="#0f0b19" />
      </Horizon>
    </>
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
