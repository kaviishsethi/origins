// Bare, frameless views for <iframe> embedding: no nav, no intro, fluid width, auto-refreshing.
//
//   /embed/extinction-lab            five DEXes: Day-30 and Today survival
//   /embed/extinction-lab?dex=<id>   one DEX: Day 1 → 7 → 30 → Today with alive/fossil counts
//   /embed/rwa                       RWAs vs. TradFi: scale, $NVDAx off-hours move, top Solana holders
//                                    (the Lab's snippet sizes it 680 px tall so the credit never clips)
//   /embed/era/<id>                  one chapter's ground, hero stat and four metrics
//
// Each carries the linked CoinGecko credit and a link back to the full view.

import type { ReactNode } from 'react';
import type { DexSurvivalReport, ExtinctionLabData, RwaBiomeData, WorldData } from '../../../shared/types.ts';
import type { EraId } from '../../../shared/eras.ts';
import { Attribution } from '../components/Attribution.tsx';
import { ExternalLinkIcon } from '../ui/icons.tsx';
import markUrl from '../art/gecko/mark.svg';
import { useApi } from '../lab/useExtinctionLab.ts';
import { SurvivalBars } from '../lab/HatcheryWorld.tsx';
import { DayNightChart } from '../lab/RwaBiome.tsx';
import { checkpoint, cohortWindow, fmtCount, fmtRate, fmtShare, isDexId, margin, pct0, rankDexes, rwaHeadline } from '../lab/labData.ts';
import { eraGround } from '../export/mediaCards.ts';
import { ERA_CRYPTO_META } from '../world/cryptoMeta.ts';
import { PALETTES } from '../world/palettes.ts';
import { fmtCompactUsd, fmtDateStr, fmtPct } from '../world/terrain.ts';
import '../styles/lab.css';

/** Embeds re-poll quietly every 10 minutes (the server caches the lab for hours). */
const REFRESH_MS = 10 * 60_000;

export function EmbedView() {
  const path = window.location.pathname.replace(/\/+$/, '');
  const era = /^\/embed\/era\/([\w-]+)$/.exec(path)?.[1];
  if (path === '/embed/extinction-lab' || path === '/embed/survival') {
    const dex = new URLSearchParams(window.location.search).get('dex');
    return <LabEmbed dex={isDexId(dex) ? dex : null} />;
  }
  if (path === '/embed/rwa') return <RwaEmbed />;
  if (era) return <EraEmbed id={era} />;
  return (
    <EmbedFrame open={{ href: '/', label: 'Open Origins' }}>
      <p className="embed-state">This embed does not exist. Try /embed/extinction-lab, /embed/rwa or /embed/era/asteroid.</p>
    </EmbedFrame>
  );
}

function EmbedFrame({ children, open, accent, className }: { children: ReactNode; open: { href: string; label: string }; accent?: string; className?: string }) {
  return (
    <div className={className ? `embed ${className}` : 'embed'} style={accent ? { ['--embed-accent' as string]: accent } : undefined}>
      <div className="embed-body">{children}</div>
      <footer className="embed-foot">
        <span className="embed-brand">
          <img src={markUrl} alt="" />
          Origins
        </span>
        <Attribution variant="footer" />
        <a className="embed-open" href={open.href} target="_blank" rel="noopener noreferrer">
          {open.label}
          <ExternalLinkIcon className="lab-arrow" />
        </a>
      </footer>
    </div>
  );
}

function Loading({ text, error, retry }: { text: string; error: string | null; retry: () => void }) {
  return error ? (
    <div className="embed-state" role="alert">
      <p>{error}</p>
      <button type="button" className="origins-pill origins-pill-sm" onClick={retry}>
        Try again
      </button>
    </div>
  ) : (
    <p className="embed-state" role="status">
      {text}
    </p>
  );
}

// --- Extinction Lab --------------------------------------------------------------------------

function LabEmbed({ dex }: { dex: DexSurvivalReport['dexId'] | null }) {
  const { data, error, retry } = useApi<ExtinctionLabData>('/api/extinction-lab', REFRESH_MS);
  const open = { href: '/lab', label: 'Open full Extinction Lab' };
  if (!data) {
    return (
      <EmbedFrame open={open}>
        <Loading text="Sampling Solana launches…" error={error} retry={retry} />
      </EmbedFrame>
    );
  }
  const d = dex ? data.dexes.find((x) => x.dexId === dex) : undefined;
  return <EmbedFrame open={open}>{d ? <DexDetail lab={data} d={d} /> : <AllDexes lab={data} />}</EmbedFrame>;
}

function EmbedHead({ kicker, title, sub }: { kicker: string; title: string; sub: string }) {
  return (
    <header className="embed-head">
      <p className="embed-kicker">{kicker}</p>
      <h1>{title}</h1>
      <p className="embed-sub">{sub}</p>
    </header>
  );
}

function AllDexes({ lab }: { lab: ExtinctionLabData }) {
  const ranked = rankDexes(lab);
  return (
    <>
      <EmbedHead
        kicker="Solana Extinction Lab · live"
        title="Which launchpad’s tokens survive?"
        sub={`Pools launched ${cohortWindow(lab)} · n = ${lab.totalSampledPools} · bars 0–100%, ±95% margin`}
      />
      <div className="embed-legend" aria-hidden>
        <span>
          <i className="is-d30" /> Still trading at day 30
        </span>
        <span>
          <i className="is-today" /> Alive today
        </span>
      </div>
      <ul className="embed-rows">
        {ranked.map((d) => (
          <li key={d.dexId}>
            <span className="embed-row-name">
              <strong>{d.name}</strong>
              <span>{d.habitatLabel}</span>
            </span>
            <span className="embed-row-bars">
              <HBar pct={d.day30RatePct} m={d.day30MarginPct} kind="d30" />
              <HBar pct={d.todayRatePct} m={checkpoint(d, 'Today')?.marginOfErrorPct ?? 0} kind="today" />
            </span>
            <span className="embed-row-num">
              <strong>{pct0(d.day30RatePct)}</strong>
              <span>{pct0(d.todayRatePct)} today</span>
            </span>
          </li>
        ))}
      </ul>
    </>
  );
}

function HBar({ pct, m, kind }: { pct: number; m: number; kind: 'd30' | 'today' }) {
  const c = (v: number) => `${Math.max(0, Math.min(100, v))}%`;
  return (
    <span className={`embed-hbar is-${kind}`} role="img" aria-label={`${pct0(pct)} ${margin(m)} points`}>
      <span className="embed-hbar-fill" style={{ width: c(pct) }} />
      <span className="embed-hbar-band" style={{ left: c(pct - m), width: c(Math.min(100, pct + m) - Math.max(0, pct - m)) }} />
    </span>
  );
}

function DexDetail({ lab, d }: { lab: ExtinctionLabData; d: DexSurvivalReport }) {
  return (
    <>
      <EmbedHead
        kicker={`Solana Extinction Lab · ${d.habitatLabel}`}
        title={`${d.name}: ${pct0(d.day30RatePct)} still trade at day 30`}
        sub={`${d.habitatTag} · pools launched ${cohortWindow(lab)} · n = ${d.sampleSize}`}
      />
      <div className="embed-dex">
        <SurvivalBars d={d} tall />
        <table className="embed-table">
          <thead>
            <tr>
              <th scope="col">Checkpoint</th>
              <th scope="col" className="num">Alive</th>
              <th scope="col" className="num">Fossils</th>
              <th scope="col" className="num">Rate</th>
            </tr>
          </thead>
          <tbody>
            {d.checkpoints.map((c) => (
              <tr key={c.ageLabel}>
                <th scope="row">{c.ageLabel}</th>
                <td className="num">{c.alivePools}</td>
                <td className="num">{c.fossilPools}</td>
                <td className="num">
                  {pct0(c.survivalRatePct)} <span className="embed-muted">{margin(c.marginOfErrorPct)}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

// --- RWAs vs. TradFi -------------------------------------------------------------------------

function RwaEmbed() {
  const { data, error, retry } = useApi<RwaBiomeData>('/api/rwa', REFRESH_MS);
  const open = { href: '/lab?biome=rwa', label: 'Open RWA Biome' };
  if (!data) {
    return (
      <EmbedFrame open={open} accent="#7a92ff">
        <Loading text="Reading tokenized assets…" error={error} retry={retry} />
      </EmbedFrame>
    );
  }
  const lead = data.offHours[0];
  const holders = [...data.solanaAssets]
    .filter((a) => a.holdersCount !== null)
    .sort((a, b) => (b.holdersCount ?? 0) - (a.holdersCount ?? 0))
    .slice(0, 3);
  return (
    <EmbedFrame open={open} accent="#7a92ff" className="embed-rwa">
      <EmbedHead kicker="RWAs vs. TradFi · First Cities · live" title="Wall Street sleeps. Solana doesn’t." sub={rwaHeadline(data)} />
      <ul className="embed-rwa-scale">
        {data.tradfiScale.map((s) => (
          <li key={s.id}>
            <strong>{fmtShare(s.sharePct)}</strong>
            <span>
              {s.label}: {fmtCompactUsd(s.tokenizedUsd)} of {fmtCompactUsd(s.tradfiUsd)}
            </span>
          </li>
        ))}
      </ul>
      {lead && (
        <div className="embed-rwa-sleep">
          <DayNightChart a={lead} compact />
          <p className="embed-rwa-sleep-stat">
            <strong>{Math.round(lead.offHoursMoveSharePct)}%</strong> of ${lead.symbol}’s 7-day movement came with the NYSE closed, {Math.round(lead.offHoursTimeSharePct)}% of the hours ·{' '}
            {fmtRate(lead.nyseOpenAvgAbsMovePct)} open vs {fmtRate(lead.offHoursAvgAbsMovePct)} off-hours
          </p>
        </div>
      )}
      {holders.length > 0 && (
        <p className="embed-rwa-holders">
          Solana holders ·{' '}
          {holders.map((a, i) => (
            <span key={a.coinId}>
              {i > 0 && ' · '}
              <strong>${a.symbol}</strong> {fmtCount(a.holdersCount ?? 0)}
            </span>
          ))}
        </p>
      )}
    </EmbedFrame>
  );
}

// --- Era -------------------------------------------------------------------------------------

function EraEmbed({ id }: { id: string }) {
  const { data, error, retry } = useApi<WorldData>('/api/world', REFRESH_MS);
  const open = { href: '/', label: 'Explore on Origins' };
  if (!data) {
    return (
      <EmbedFrame open={open}>
        <Loading text="Reading Solana’s history…" error={error} retry={retry} />
      </EmbedFrame>
    );
  }
  const era = data.eras.find((e) => e.id === id);
  if (!era) {
    return (
      <EmbedFrame open={open}>
        <p className="embed-state">No chapter “{id}”. Chapters: {data.eras.map((e) => e.id).join(', ')}.</p>
      </EmbedFrame>
    );
  }
  const pal = PALETTES[era.id as EraId];
  const meta = ERA_CRYPTO_META[era.id];
  const f = era.fieldNotes;
  const premarket = era.startIndex < 0;
  // The ground keeps the top third as open sky for the title.
  const g = eraGround(era, data, 0, 64, 600, 136);
  const metrics: Array<[string, string]> = [
    ['Return', premarket ? '—' : fmtPct(f.returnPct)],
    ['Max drawdown', premarket ? '—' : `−${f.maxDrawdownPct.toFixed(1)}%`],
    ['Duration', `${f.days} days`],
    ['30-day volatility', premarket ? '—' : `${Math.round(f.volatility30dAvg * 100)}%`],
  ];
  return (
    <EmbedFrame open={open} accent={pal.glow}>
      <div className="embed-era-sky" style={{ background: `linear-gradient(180deg, ${pal.sky[0]}, ${pal.sky[1]} 62%, ${pal.sky[2]})` }}>
        <svg viewBox="0 0 600 200" preserveAspectRatio="none" aria-hidden className="embed-era-ground">
          {g.ridge.length ? (
            <>
              {g.ridge.map((d, i) => (
                <path key={i} d={d} fill={pal.ground[Math.min(4, i === 0 ? 0 : i + 1)]} />
              ))}
              <path d={g.line} fill="none" stroke="#fff" strokeOpacity=".7" strokeWidth="2" vectorEffect="non-scaling-stroke" />
            </>
          ) : (
            <path d="M0,130 Q300,105 600,132 L600,200 L0,200Z" fill={pal.ground[1]} />
          )}
        </svg>
        <div className="embed-era-title">
          <p className="embed-kicker">
            {meta.marketName} · {fmtDateStr(era.startDate)} – {fmtDateStr(era.endDate)}
          </p>
          <h1>{era.earthEra}</h1>
        </div>
      </div>
      <div className="embed-era-body">
        <div className="embed-era-hero">
          <strong>{f.heroStat.value}</strong>
          <span>{f.heroStat.label}</span>
        </div>
        <dl className="embed-era-metrics">
          {metrics.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      </div>
    </EmbedFrame>
  );
}
