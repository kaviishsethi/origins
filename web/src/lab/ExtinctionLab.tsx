// Origins ExtinctionLab — Solana's sectors as terrain in the same Kurzgesagt world.
//
// Five biomes, one per real Solana sector. Launchpads (the default) is the live survival study by
// DEX: the same launch cohort per venue measured at Day 1, 7, 30 and Today on an absolute 0–100%
// scale with 95% margins, real surviving and dead pools per habitat, a PNG, an embed, raw CSV/JSON and
// the Weekly Field Dispatch. The other four show CoinGecko's category pulse and the Solana tokens
// Origins tracks in that sector.

import { forwardRef, useEffect, useMemo, useRef, useState } from 'react';
import type { DexId, DexSurvivalReport, EcosystemCreature, ExtinctionLabData, SectorPulse, WorldData } from '../../../shared/types.ts';
import { sound } from '../anim/index.ts';
import { useViewport } from '../hooks/useViewport.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { formatTicker } from '../world/cryptoMeta.ts';
import { fmtCompactUsd, fmtDateStr, fmtPct, fmtUsd } from '../world/terrain.ts';
import { exportExtinctionLabPng } from '../export/mediaCards.ts';
import { BIOMES, CONSTITUENT_JUMP_PCT, biomeById, type Biome, type BiomeId } from './biomes.ts';
import { BiomeBackdrop } from './BiomeBackdrop.tsx';
import { DispatchPanel } from './DispatchPanel.tsx';
import { checkpoint, cohortWindow, margin, pct0, rankDexes } from './labData.ts';
import { embedSnippet, saveLabel, useCopy, useSave } from './share.ts';
import { useExtinctionLab, type Resource } from './useExtinctionLab.ts';
import '../styles/lab.css';

export interface ExtinctionLabProps {
  world: WorldData;
  /** Visiting /dispatch: open on the Launchpads biome and bring the dispatch into view. */
  focusDispatch?: boolean;
  onNavigate: (mode: AppMode) => void;
}

export function ExtinctionLab({ world, focusDispatch = false, onNavigate }: ExtinctionLabProps) {
  const { desktop, reducedMotion } = useViewport();
  const { lab, dispatch } = useExtinctionLab();
  const [biomeId, setBiomeId] = useState<BiomeId>('launchpads');
  const biome = biomeById(biomeId);
  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);
  useEffect(() => sound.setChapter(biome.id === 'defi' ? 'cambrian' : biome.id === 'rwa' ? 'first-cities' : 'asteroid'), [biome.id]);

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
              <SectorPanel biome={biome} world={world} dispatch={dispatch} />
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
    <div className="lab-biomes" role="tablist" aria-label="Solana sector biomes">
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
              <span className="lab-biome-terrain">{b.terrain}</span>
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
            <Icon d="M12 4v11M7 10l5 5 5-5M5 20h14" />
            {saveLabel(save.state)}
          </button>
          <button type="button" className="origins-pill lab-action" onClick={() => copyEmbed('embed', '/embed/extinction-lab', 'Solana Extinction Lab · Origins')}>
            <Icon d="M8 7l-5 5 5 5M16 7l5 5-5 5" />
            {copyLabel('embed', 'Copy embed')}
          </button>
          <a className="origins-pill lab-action" href="/api/survival.csv" download>
            <Icon d="M6 3h9l4 4v14H6zM9 13h7M9 17h7" />
            Download CSV
          </a>
          <a className="origins-pill lab-action" href="/api/world.json" download>
            <Icon d="M8 4c-2 0-2 2-2 4s-1 4-3 4c2 0 3 2 3 4s0 4 2 4M16 4c2 0 2 2 2 4s1 4 3 4c-2 0-3 2-3 4s0 4-2 4" />
            Download JSON
          </a>
          <button type="button" className="origins-pill lab-action lab-action-accent" onClick={onDispatch}>
            <Icon d="M4 5h16v14H4zM4 9h16M8 13h8M8 16h5" />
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
      <span className="lab-dex-foot">
        <span>
          <strong>{pct0(d.todayRatePct)}</strong> alive today
        </span>
        <span className="lab-dex-open">{selected ? 'Close pools' : 'Inspect pools →'}</span>
      </span>
    </button>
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

// --- Sector biomes ---------------------------------------------------------------------------

function SectorPanel({ biome, world, dispatch }: { biome: Biome; world: WorldData; dispatch: Resource<{ sectorPulse: SectorPulse[] }> }) {
  const [openId, setOpenId] = useState<string | null>(null);
  const pulses = biome.sectors.map((id) => dispatch.data?.sectorPulse.find((s) => s.id === id)).filter((s): s is SectorPulse => !!s);
  const tokens = useMemo(
    () => (biome.tokens ? world.creatures.filter((c) => !c.isFossil && biome.tokens!(c)).sort((a, b) => b.marketCapUsd - a.marketCapUsd) : []),
    [biome, world.creatures],
  );

  return (
    <>
      <section className={`lab-pulses${pulses.length > 1 ? ' is-pair' : ''}`} aria-label="CoinGecko category pulse">
        {pulses.length === 0 ? (
          <div className="lab-card lab-state" role={dispatch.loading ? 'status' : 'alert'}>
            {dispatch.loading ? (
              <p>Reading CoinGecko categories…</p>
            ) : (
              <>
                <p>{dispatch.error ?? 'No category data yet.'}</p>
                <button type="button" className="origins-pill origins-pill-sm" onClick={dispatch.retry}>
                  Try again
                </button>
              </>
            )}
          </div>
        ) : (
          pulses.map((s) => <PulseCard key={s.id} s={s} />)
        )}
      </section>

      <section className="lab-card lab-tokens" aria-label={`Solana ${biome.label} tokens`}>
        <div className="lab-tokens-head">
          <h2>Solana tokens alive in the {biome.terrain}</h2>
          <p className="lab-muted">{tokens.length} tracked by Origins · by market cap · tap a row to inspect</p>
        </div>
        {tokens.length === 0 ? (
          <p className="lab-muted">None of the Solana tokens Origins tracks sit in this sector yet.</p>
        ) : (
          <ul className="lab-token-list">
            {tokens.map((c) => (
              <TokenRow key={c.id} c={c} open={openId === c.id} onToggle={() => setOpenId((o) => (o === c.id ? null : c.id))} />
            ))}
          </ul>
        )}
        <p className="lab-footnote">
          Prices and market caps from CoinGecko’s Solana ecosystem list. <Attribution variant="footer" />
        </p>
      </section>
    </>
  );
}

function PulseCard({ s }: { s: SectorPulse }) {
  const jump = Math.abs(s.change24hPct) > CONSTITUENT_JUMP_PCT;
  const solanaOnly = s.id.startsWith('solana-');
  return (
    <article className="lab-card lab-pulse">
      <p className="lab-kicker">
        {s.habitatName} · {solanaOnly ? 'Solana only' : 'all chains'}
      </p>
      <h2>{s.name}</h2>
      <dl className="lab-pulse-stats">
        <div>
          <dt>Market cap</dt>
          <dd>{fmtCompactUsd(s.marketCapUsd)}</dd>
        </div>
        <div>
          <dt>24h change</dt>
          <dd className={s.change24hPct < 0 ? 'is-down' : 'is-up'}>{fmtPct(s.change24hPct)}</dd>
        </div>
        <div>
          <dt>24h volume</dt>
          <dd>{fmtCompactUsd(s.volume24hUsd)}</dd>
        </div>
        <div>
          <dt>Share of tracked</dt>
          <dd>{s.shareOfTrackedPct.toFixed(1)}%</dd>
        </div>
      </dl>
      <div className="lab-share-bar" aria-hidden>
        <span style={{ width: `${Math.max(1, Math.min(100, s.shareOfTrackedPct))}%` }} />
      </div>
      {jump && (
        <p className="lab-honesty">
          Includes CoinGecko category constituent update: a 24 h move this size usually means tokens joined the category, not that prices moved.
        </p>
      )}
    </article>
  );
}

function TokenRow({ c, open, onToggle }: { c: EcosystemCreature; open: boolean; onToggle: () => void }) {
  return (
    <li className={`lab-token${open ? ' is-open' : ''}`}>
      <button type="button" className="lab-token-row" aria-expanded={open} onClick={onToggle}>
        <span className="lab-ticker">{formatTicker(c.symbol.toUpperCase())}</span>
        <span className="lab-token-name">{c.name}</span>
        <span className="lab-token-num">{fmtPrice(c.priceUsd)}</span>
        <span className="lab-token-num lab-token-mc">{fmtCompactUsd(c.marketCapUsd)}</span>
        <span className={`lab-token-num ${c.priceChange24hPct < 0 ? 'is-down' : 'is-up'}`}>{fmtPct(c.priceChange24hPct)}</span>
      </button>
      {open && (
        <dl className="lab-token-detail">
          <div>
            <dt>24h volume</dt>
            <dd>{fmtCompactUsd(c.volume24hUsd)}</dd>
          </div>
          <div>
            <dt>All-time high</dt>
            <dd>
              {fmtPrice(c.athUsd)} · {fmtDateStr(c.athDate.slice(0, 10))}
            </dd>
          </div>
          <div>
            <dt>From ATH</dt>
            <dd className="is-down">{fmtPct(c.athChangePct)}</dd>
          </div>
          {c.bornDate && (
            <div>
              <dt>First priced</dt>
              <dd>{fmtDateStr(c.bornDate)}</dd>
            </div>
          )}
        </dl>
      )}
    </li>
  );
}

/** Token prices: cents for coins above $1, three significant digits below (BONK is $0.0000102, not $0.0000). */
function fmtPrice(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '—';
  if (n >= 1) return fmtUsd(n);
  return `$${n.toPrecision(3).replace(/0+$/, '').replace(/\.$/, '')}`;
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d={d} />
    </svg>
  );
}
