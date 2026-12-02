// Origins ExtinctionLab: two deep Solana biomes drawn as terrain in the same Kurzgesagt world.
//
//   Token Launchpads · Volcanic Hatchery (the default): the live survival study by DEX. The same launch
//     cohort per venue measured at Day 1, 7, 30 and Today on an absolute 0–100% scale with 95% margins,
//     each DEX's live 24 h onchain usage, real surviving and dead pools per habitat, a PNG, an embed,
//     raw CSV/JSON and the Weekly Field Dispatch.
//   RWAs vs. TradFi · First Cities: tokenized assets against Wall Street (RwaBiome.tsx).
//
// `?biome=rwa` opens the city directly (the /embed/rwa card links here).

import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import type { DexId, DexSurvivalReport, DexUsage24h, ExtinctionLabData, WorldData } from '../../../shared/types.ts';
import { sound } from '../anim/index.ts';
import { useViewport } from '../hooks/useViewport.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { formatTicker } from '../world/cryptoMeta.ts';
import { fmtCompactUsd, fmtDateStr } from '../world/terrain.ts';
import { exportExtinctionLabPng } from '../export/mediaCards.ts';
import { BIOMES, biomeById, isBiomeId, type BiomeId } from './biomes.ts';
import { BiomeBackdrop } from './BiomeBackdrop.tsx';
import { DispatchPanel } from './DispatchPanel.tsx';
import { ICONS, LabIcon } from './LabIcon.tsx';
import { checkpoint, cohortWindow, fmtCount, margin, pct0, rankDexes } from './labData.ts';
import { RwaBiome } from './RwaBiome.tsx';
import { embedSnippet, saveLabel, useCopy, useSave } from './share.ts';
import { useExtinctionLab, type Resource } from './useExtinctionLab.ts';
import '../styles/lab.css';

export interface ExtinctionLabProps {
  /** Solana's world (the Lab's two biomes read their own feeds; kept for the shared app shell). */
  world: WorldData;
  /** Visiting /dispatch: open on the Launchpads biome and bring the dispatch into view. */
  focusDispatch?: boolean;
  onNavigate: (mode: AppMode) => void;
}

/** The biome named in `?biome=`, unless /dispatch asked for the launchpads. */
function initialBiome(focusDispatch: boolean): BiomeId {
  const q = new URLSearchParams(window.location.search).get('biome');
  return !focusDispatch && isBiomeId(q) ? q : 'launchpads';
}

export function ExtinctionLab({ focusDispatch = false, onNavigate }: ExtinctionLabProps) {
  const { desktop, reducedMotion } = useViewport();
  const { lab, dispatch, rwa } = useExtinctionLab();
  const [biomeId, setBiomeId] = useState<BiomeId>(() => initialBiome(focusDispatch));
  const biome = biomeById(biomeId);
  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);
  useEffect(() => sound.setChapter(biome.chapter), [biome.chapter]);
  // Keep the open biome in the address bar so a copied link reopens it (replaceState: no history spam).
  useEffect(() => {
    const url = new URL(window.location.href);
    if (biomeId === 'rwa') url.searchParams.set('biome', 'rwa');
    else url.searchParams.delete('biome');
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url);
  }, [biomeId]);

  const dispatchRef = useRef<HTMLElement>(null);
  const focused = useRef(false);
  useEffect(() => {
    if (!focusDispatch || focused.current || !dispatch.data || !lab.data) return;
    focused.current = true;
    dispatchRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' });
    dispatchRef.current?.focus({ preventScroll: true });
  }, [focusDispatch, dispatch.data, lab.data, reducedMotion]);

  const scrollToDispatch = () => {
    if (biomeId !== 'launchpads') setBiomeId('launchpads');
    window.setTimeout(() => dispatchRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'start' }), 0);
  };

  return (
    <div className="lab-app" data-biome={biome.id}>
      <BiomeBackdrop key={`${biome.id}-${desktop}`} biome={biome} desktop={desktop} reducedMotion={reducedMotion} />

      <div className="lab-scroll">
        <header className="lab-topbar">
          <div className="origins-brand lab-brand">
            <img src={markUrl} alt="" className="origins-brand-mark" />
            <div className="origins-brand-text">
              <span className="origins-brand-name">Origins</span>
              <span className="origins-brand-src">
                <Attribution variant="compact" />
              </span>
            </div>
          </div>
          <ModeSwitch mode="lab" onNavigate={onNavigate} compact={!desktop} />
          <button
            type="button"
            className="origins-icon-btn origins-sound"
            onClick={() => sound.toggleMute()}
            aria-pressed={!muted}
            aria-label={muted ? 'Turn sound on' : 'Mute sound'}
            title={muted ? 'Sound off' : 'Sound on'}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
              {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
            </svg>
          </button>
        </header>

        <main className="lab-main">
          <section className="lab-hero">
            <p className="lab-eyebrow">Solana Extinction Lab · live CoinGecko data</p>
            <h1>
              {biome.label} <span className="lab-hero-terrain">· {biome.terrain}</span>
            </h1>
            <p className="lab-hero-blurb">{biome.blurb}</p>
          </section>

          <BiomeSwitcher active={biomeId} onPick={setBiomeId} />

          <div key={biome.id} className="lab-panel" role="tabpanel" id={`lab-panel-${biome.id}`} aria-labelledby={`lab-tab-${biome.id}`}>
            {biome.id === 'launchpads' ? (
              <LaunchpadsPanel lab={lab} onDispatch={scrollToDispatch} reducedMotion={reducedMotion} />
            ) : (
              <RwaBiome rwa={rwa} />
            )}
          </div>

          {biome.id === 'launchpads' && <DispatchPanel ref={dispatchRef} dispatch={dispatch} />}
          {biome.id === 'launchpads' && lab.data && <Methodology lab={lab.data} />}
        </main>
      </div>
    </div>
  );
}

// --- Biome switcher ----------------------------------------------------------------------------

function BiomeSwitcher({ active, onPick }: { active: BiomeId; onPick: (id: BiomeId) => void }) {
  return (
    <div className="lab-biomes" role="tablist" aria-label="Extinction Lab biomes">
      {BIOMES.map((b) => {
        const on = b.id === active;
        return (
          <button
            key={b.id}
            id={`lab-tab-${b.id}`}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={`lab-panel-${b.id}`}
            className={`lab-biome${on ? ' is-on' : ''}`}
            style={{ ['--biome' as string]: b.accent }}
            onClick={() => onPick(b.id)}
          >
            <span className="lab-biome-badge" aria-hidden>
              <span style={{ background: `linear-gradient(180deg, ${b.palette.sky[1]}, ${b.palette.ground[1]})` }} />
            </span>
            <span className="lab-biome-text">
              <span className="lab-biome-label">{b.label}</span>
              <span className="lab-biome-terrain">
                {b.tab} · {b.terrain}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

// --- Launchpads: the survival study by DEX ----------------------------------------------------

function LaunchpadsPanel({ lab, onDispatch, reducedMotion }: { lab: Resource<ExtinctionLabData>; onDispatch: () => void; reducedMotion: boolean }) {
  const [selected, setSelected] = useState<DexId | null>(null);
  const inspectorRef = useRef<HTMLElement>(null);
  const { copied, failed, copy } = useCopy();
  const save = useSave();
  const data = lab.data;
  const ranked = useMemo(() => (data ? rankDexes(data) : []), [data]);

  useEffect(() => {
    if (selected) inspectorRef.current?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth', block: 'nearest' });
  }, [selected, reducedMotion]);

  if (!data) {
    return (
      <section className="lab-card lab-state" role={lab.loading ? 'status' : 'alert'}>
        {lab.loading ? (
          <p>Sampling 300 launches across five DEXes…</p>
        ) : (
          <>
            <p>{lab.error ?? 'The Extinction Lab is still warming up.'}</p>
            <button type="button" className="origins-btn origins-btn-primary" onClick={lab.retry}>
              Try again
            </button>
          </>
        )}
      </section>
    );
  }

  const dex = ranked.find((d) => d.dexId === selected) ?? null;
  const copyEmbed = (key: string, path: string, title: string) => copy(key, embedSnippet(path, title));
  const copyLabel = (key: string, idle: string) => (copied === key ? 'Copied!' : failed === key ? 'Copy blocked' : idle);

  return (
    <>
      <section className="lab-card lab-finding">
        <p className="lab-kicker">
          Launched {cohortWindow(data)} · n = {data.totalSampledPools} pools
        </p>
        <h2 className="lab-finding-text">{data.headlineFinding}</h2>
        <div className="lab-actions" role="group" aria-label="Share and download">
          <button type="button" className="origins-pill lab-action" onClick={() => save.run(() => exportExtinctionLabPng(data))} disabled={save.state === 'busy'}>
            <LabIcon d={ICONS.save} />
            {saveLabel(save.state)}
          </button>
          <button type="button" className="origins-pill lab-action" onClick={() => copyEmbed('embed', '/embed/extinction-lab', 'Solana Extinction Lab · Origins')}>
            <LabIcon d={ICONS.embed} />
            {copyLabel('embed', 'Copy embed')}
          </button>
          <a className="origins-pill lab-action" href="/api/survival.csv" download>
            <LabIcon d={ICONS.csv} />
            Download CSV
          </a>
          <a className="origins-pill lab-action" href="/api/world.json" download>
            <LabIcon d={ICONS.json} />
            Download JSON
          </a>
          <button type="button" className="origins-pill lab-action lab-action-accent" onClick={onDispatch}>
            <LabIcon d={ICONS.dispatch} />
            Weekly Dispatch
          </button>
        </div>
      </section>

      <section className="lab-dexes" aria-label="Survival by DEX, ranked by day-30 survival">
        {ranked.map((d, i) => (
          <DexCard key={d.dexId} d={d} rank={i + 1} selected={d.dexId === selected} onSelect={() => setSelected((s) => (s === d.dexId ? null : d.dexId))} />
        ))}
      </section>

      {dex && (
        <DexInspector
          ref={inspectorRef}
          d={dex}
          lab={data}
          onClose={() => setSelected(null)}
          embedLabel={copyLabel(`embed-${dex.dexId}`, `Copy ${dex.name} embed`)}
          onEmbed={() => copyEmbed(`embed-${dex.dexId}`, `/embed/extinction-lab?dex=${dex.dexId}`, `${dex.name} survival · Origins`)}
        />
      )}
    </>
  );
}

const CHECKPOINTS = ['Day 1', 'Day 7', 'Day 30', 'Today'] as const;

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
        const today = k === 'Today';
        const labelY = Math.max(top - 4, Y(Math.min(100, r + m)) - 6);
        return (
          <g key={k} className={today ? 'is-today' : k === 'Day 30' ? 'is-key' : undefined}>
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

function DexCard({ d, rank, selected, onSelect }: { d: DexSurvivalReport; rank: number; selected: boolean; onSelect: () => void }) {
  return (
    <button type="button" className={`lab-card lab-dex${selected ? ' is-selected' : ''}`} aria-pressed={selected} onClick={onSelect}>
      <span className="lab-dex-head">
        <span className="lab-dex-rank">#{rank}</span>
        <span className="lab-dex-name">{d.name}</span>
        <span className="lab-dex-habitat">{d.habitatLabel}</span>
      </span>
      <span className="lab-dex-tag">
        {d.habitatTag} · n = {d.sampleSize}
      </span>
      <span className="lab-dex-big">
        {pct0(d.day30RatePct)}
        <span className="lab-dex-margin"> {margin(d.day30MarginPct)} pts</span>
      </span>
      <span className="lab-dex-sub">still trading at day 30</span>
      <SurvivalBars d={d} />
      {d.usage24h && <UsageRow u={d.usage24h} />}
      <span className="lab-dex-foot">
        <span>
          <strong>{pct0(d.todayRatePct)}</strong> alive today
        </span>
        <span className="lab-dex-open">{selected ? 'Close pools' : 'Inspect pools →'}</span>
      </span>
    </button>
  );
}

/** The DEX's live 24 h activity across its top pools: swaps, traders*, volume and the buy/sell split. */
function UsageRow({ u }: { u: DexUsage24h }) {
  const buy = Math.max(0, Math.min(100, u.buySharePct));
  return (
    <span className="lab-usage" aria-label={`Last 24 hours across ${u.sampledTopPools} top pools: ${fmtCount(u.swaps24h)} swaps, ${fmtCount(u.uniqueTraders24h)} pool-level traders, ${fmtCompactUsd(u.volume24hUsd)} volume, ${Math.round(buy)}% buys`}>
      <span className="lab-usage-kicker" aria-hidden>
        Live 24h · top {u.sampledTopPools} pools
      </span>
      <span className="lab-usage-stats" aria-hidden>
        <span>
          <strong>{fmtCount(u.swaps24h)}</strong> swaps
        </span>
        <span>
          <strong>{fmtCount(u.uniqueTraders24h)}</strong> traders*
        </span>
        <span>
          <strong>{fmtCompactUsd(u.volume24hUsd)}</strong> vol
        </span>
      </span>
      <span className="lab-usage-split" aria-hidden>
        <span className="lab-usage-bar">
          <i style={{ width: `${buy}%` }} />
        </span>
        <span className="lab-usage-split-label">
          <b className="is-buy">{Math.round(buy)}% buys</b>
          <b className="is-sell">{Math.round(100 - buy)}% sells</b>
        </span>
      </span>
    </span>
  );
}

const usd0 = (n: number) => `$${Math.round(n).toLocaleString('en-US')}`;
const geckoTerminal = (address: string) => `https://www.geckoterminal.com/solana/pools/${address}`;


const DexInspector = forwardRef<
  HTMLElement,
  { d: DexSurvivalReport; lab: ExtinctionLabData; onClose: () => void; embedLabel: string; onEmbed: () => void }
>(function DexInspector({ d, lab, onClose, embedLabel, onEmbed }, ref) {
  const today = checkpoint(d, 'Today');
  return (
    <section ref={ref} className="lab-card lab-inspector" aria-label={`${d.name} habitat specimens`}>
      <div className="lab-inspector-head">
        <div>
          <p className="lab-kicker">Specimen drawer · {d.habitatLabel}</p>
          <h2>{d.name}</h2>
          <p className="lab-muted">
            {today ? `${today.alivePools} of ${today.sampledPools} pools alive today` : ''} · median liquidity {fmtCompactUsd(d.medianLiquidityUsd)} · alive needs{' '}
            {usd0(lab.liquidityThresholdUsd)}+ liquidity and {usd0(lab.activeVolumeThresholdUsd)}+ traded in 24 h
          </p>
        </div>
        <div className="lab-inspector-tools">
          <button type="button" className="origins-pill origins-pill-sm" onClick={onEmbed}>
            {embedLabel}
          </button>
          <button type="button" className="origins-icon-btn" onClick={onClose} aria-label={`Close ${d.name} pools`}>
            ✕
          </button>
        </div>
      </div>
      <div className="lab-inspector-cols">
        <PoolTable title="Still alive" tone="alive" pools={d.aliveExamples} note="Highest 24 h volume first" />
        <PoolTable title="Fossils" tone="fossil" pools={d.fossilExamples} note="Newest launch first" />
      </div>
    </section>
  );
});

function PoolTable({ title, tone, pools, note }: { title: string; tone: 'alive' | 'fossil'; pools: DexSurvivalReport['aliveExamples']; note: string }) {
  return (
    <div className={`lab-pools lab-pools-${tone}`}>
      <h3>
        <span className="lab-pools-dot" aria-hidden />
        {title} <span className="lab-muted">· {note}</span>
      </h3>
      {pools.length === 0 ? (
        <p className="lab-muted">None in this cohort.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th scope="col">Token</th>
              <th scope="col">Launched</th>
              <th scope="col" className="num">Liquidity</th>
              <th scope="col" className="num">24h vol</th>
              <th scope="col" className="num">Days traded</th>
            </tr>
          </thead>
          <tbody>
            {pools.map((p) => (
              <tr key={p.address}>
                <th scope="row">
                  <a href={geckoTerminal(p.address)} target="_blank" rel="noopener noreferrer" title={`${p.name} on GeckoTerminal`}>
                    <span className="lab-ticker">{formatTicker(p.baseSymbol) || '—'}</span>
                  </a>
                </th>
                <td>{fmtDateStr(p.createdAt.slice(0, 10))}</td>
                <td className="num">{fmtCompactUsd(p.liquidityUsd)}</td>
                <td className="num">{fmtCompactUsd(p.volume24hUsd)}</td>
                <td className="num">{p.activeDays}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Methodology({ lab }: { lab: ExtinctionLabData }) {
  return (
    <footer className="lab-card lab-method">
      <p className="lab-kicker">Method · n = {lab.totalSampledPools}</p>
      <p>{lab.method}</p>
      <p className="lab-muted">
        Updated {new Date(lab.generatedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'UTC' })} UTC · {lab.weeklyHistory.length}{' '}
        weekly snapshot{lab.weeklyHistory.length === 1 ? '' : 's'} so far · <Attribution variant="footer" />
      </p>
    </footer>
  );
}
