// The Biome (/lab) as one chaptered scroll story: one question per screen, the data moving as you read.
//
//   a  Born      how many pools appear, and the 300 we followed (a dot field of real sampled pools)
//   b  Death     the same dots fading at day 1, 7 and 30 (day 90 is not measured), then split by launchpad
//   c  Survivors venue, graduation and first-days trading, each with its 95% Wilson interval
//   d  Stocks    tokenized equity: liquidity, life around the NYSE clock, the reference price, the scale
//   e  You       the bridge into Wallet Wrapped
//
// Only real numbers from /api/extinction-lab, /api/rwa and the world's launch-rate estimate; anything the
// pipeline does not measure is an empty state that says so. Every chapter has a "see the numbers" panel.

import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { DexSurvivalReport, ExtinctionLabData, RwaBiomeData, SurvivalCohort, WorldData } from '../../../../shared/types.ts';
import markUrl from '../../art/gecko/mark.svg';
import { Attribution } from '../../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../../components/ModeSwitch.tsx';
import { useViewport } from '../../hooks/useViewport.ts';
import { useApi, useRwaData, type Resource } from '../useExtinctionLab.ts';
import { BIOME, VENUE_COLOR, VENUE_ORDER } from './biomeTheme.ts';
import { EmptyState, IntervalChart, LogBars, NightDayLine, SeeTheNumbers, fmtCi, fmtInt, fmtPct, fmtUsd, overlaps, type IntervalRow } from './Charts.tsx';
import { DotField, type DotGroup } from './DotField.tsx';
import { Organism } from './Organism.tsx';
import { useActiveStep, useScrollProgress } from './useScrolly.ts';
import './biome.css';

const CHAPTERS = [
  { id: 'born', label: 'Born' },
  { id: 'death', label: 'Death' },
  { id: 'survivors', label: 'Survivors' },
  { id: 'stocks', label: 'Stocks' },
  { id: 'you', label: 'You' },
] as const;
type ChapterId = (typeof CHAPTERS)[number]['id'];

const CHECKS = ['Day 1', 'Day 7', 'Day 30'] as const;

const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const share = (a: number, n: number) => (n > 0 ? (a / n) * 100 : 0);

function venuesOf(lab: ExtinctionLabData): DexSurvivalReport[] {
  return VENUE_ORDER.map((id) => lab.dexes.find((d) => d.dexId === id)).filter((d): d is DexSurvivalReport => !!d && d.sampleSize > 0);
}
/** A checkpoint with the Wilson interval the API attaches to every cohort row. */
const cp = (d: DexSurvivalReport, age: string) =>
  d.checkpoints.find((c) => c.ageLabel === age) as (SurvivalCohort & { ciLowPct?: number | null; ciHighPct?: number | null }) | undefined;
function pooled(venues: DexSurvivalReport[], age: string) {
  let alive = 0;
  let n = 0;
  for (const d of venues) {
    const c = cp(d, age);
    if (!c) continue;
    alive += c.alivePools;
    n += c.sampledPools;
  }
  return { alive, n, pct: share(alive, n) };
}
const day30Row = (d: DexSurvivalReport): IntervalRow => {
  const c = cp(d, 'Day 30');
  return { id: d.dexId, label: d.name, color: VENUE_COLOR[d.dexId], pct: c?.survivalRatePct ?? 0, lo: c?.ciLowPct ?? null, hi: c?.ciHighPct ?? null, count: `${c?.alivePools ?? 0} / ${d.sampleSize}` };
};
const listOf = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? ''));

/** Chains of venues whose intervals overlap their neighbour's, best first. */
function clusters(rows: IntervalRow[]): IntervalRow[][] {
  const sorted = [...rows].sort((a, b) => b.pct - a.pct);
  const out: IntervalRow[][] = [];
  for (const r of sorted) {
    const last = out[out.length - 1];
    if (last && last.some((x) => overlaps(x, r))) last.push(r);
    else out.push([r]);
  }
  return out;
}

export function BiomeStory({ world, onNavigate }: { world: WorldData; onNavigate: (mode: AppMode) => void }) {
  const { reducedMotion, desktop } = useViewport();
  const lab = useApi<ExtinctionLabData>('/api/extinction-lab');
  const rwa = useRwaData();
  const scroller = useRef<HTMLDivElement>(null);
  const progress = useScrollProgress(scroller);
  const current = useCurrentChapter();

  // `?biome=rwa` (the old First Cities link) opens on the stocks chapter.
  const jumped = useRef(false);
  useEffect(() => {
    if (jumped.current || !rwa.data) return;
    jumped.current = true;
    if (new URLSearchParams(window.location.search).get('biome') === 'rwa') {
      document.getElementById('stocks')?.scrollIntoView({ behavior: 'auto' });
    }
  }, [rwa.data]);

  const go = (id: ChapterId) => document.getElementById(id)?.scrollIntoView({ behavior: reducedMotion ? 'auto' : 'smooth' });

  return (
    <div className="bs" ref={scroller}>
      <div className="bs-stars" aria-hidden />
      <div className="bs-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden />
      <header className="bs-top">
        <div className="bs-brand">
          <img src={markUrl} alt="" />
          <span>
            Origins · Biome
            <small>
              <Attribution variant="compact" />
            </small>
          </span>
        </div>
        <nav className="bs-top-mid" aria-label="Chapters">
          {CHAPTERS.map((c) => (
            <button key={c.id} type="button" className="bs-chip" aria-current={current === c.id} onClick={() => go(c.id)}>
              {c.label}
            </button>
          ))}
        </nav>
        <ModeSwitch mode="lab" onNavigate={onNavigate} compact={!desktop} />
      </header>

      <main>
        <Cover lab={lab.data} />
        <Born lab={lab} world={world} reducedMotion={reducedMotion} />
        <Death lab={lab} reducedMotion={reducedMotion} />
        <Survivors lab={lab} />
        <Stocks rwa={rwa} lab={lab.data} />
        <Bridge onNavigate={onNavigate} />
      </main>

      <footer className="bs-footer">
        <Attribution variant="footer" />
        <span>
          Open data: <a href="/api/survival.csv">survival.csv</a> · <a href="/api/rwa.csv">rwa.csv</a> · <a href="/api/extinction-lab">extinction-lab.json</a>
        </span>
      </footer>
    </div>
  );
}

function useCurrentChapter(): ChapterId {
  const [id, setId] = useState<ChapterId>('born');
  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) if (e.isIntersecting) setId(e.target.id as ChapterId);
      },
      { rootMargin: '-50% 0px -50% 0px' },
    );
    CHAPTERS.forEach((c) => {
      const el = document.getElementById(c.id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, []);
  return id;
}

// --- Cover ---------------------------------------------------------------------------------------

function Cover({ lab }: { lab: ExtinctionLabData | null }) {
  return (
    <section className="bs-cover" aria-label="Introduction">
      <div className="bs-cover-inner">
        <CoverArt />
        <p className="bs-kicker">A natural history of Solana tokens</p>
        <h1>Most of them die young.</h1>
        <p className="bs-lede">
          Thousands of tokens hatch on Solana every day. We followed {lab ? fmtInt(lab.totalSampledPools) : 'a sample of'} real pools from birth to
          today, to see which ones live.
        </p>
        <p className="bs-scroll-cue">Scroll to begin</p>
      </div>
    </section>
  );
}

function CoverArt() {
  const row: Array<{ c: string; s: number; alive: boolean; look: number }> = [
    { c: BIOME.violet, s: 58, alive: true, look: 1 },
    { c: BIOME.mint, s: 84, alive: true, look: 0.4 },
    { c: BIOME.sun, s: 120, alive: true, look: 0 },
    { c: BIOME.sky, s: 74, alive: false, look: 0 },
    { c: BIOME.rose, s: 52, alive: false, look: 0 },
  ];
  return (
    <div aria-hidden style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 6, height: 150, marginBottom: 28 }}>
      <div style={{ position: 'absolute', left: '10%', right: '10%', bottom: -6, height: 40, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(153,69,255,0.35), transparent)' }} />
      {row.map((o, i) => (
        <Organism key={i} color={o.c} size={o.s} alive={o.alive} look={o.look} />
      ))}
    </div>
  );
}

// --- Shared chapter frame -----------------------------------------------------------------------

function Chapter({
  id,
  n,
  kicker,
  question,
  graphic,
  steps,
  numbers,
  stepKey,
}: {
  id: ChapterId;
  n: number;
  kicker: string;
  question: string;
  graphic: (step: number) => ReactNode;
  steps: ReactNode[];
  numbers: ReactNode;
  stepKey: unknown;
}) {
  const [ref, step] = useActiveStep<HTMLDivElement>(stepKey);
  return (
    <section id={id} className="bs-chapter" aria-labelledby={`${id}-q`}>
      <div className="bs-chapter-head">
        <p className="bs-kicker">
          Chapter {n} · {kicker}
        </p>
        <h2 id={`${id}-q`}>{question}</h2>
      </div>
      <div className="bs-scrolly">
        <div ref={ref} className="bs-steps">
          {steps.map((s, i) => (
            <div key={i} className={`bs-step${i === step ? ' is-active' : ''}`} data-step={i}>
              <div className="bs-step-card">{s}</div>
            </div>
          ))}
        </div>
        <div className="bs-sticky">
          <div className="bs-graphic">{graphic(step)}</div>
        </div>
      </div>
      {numbers}
    </section>
  );
}

function LabUnavailable({ lab }: { lab: Resource<ExtinctionLabData> }) {
  if (lab.loading) return <p className="bs-fine">Counting pools with CoinGecko…</p>;
  return (
    <EmptyState title="The survival data could not load.">
      {lab.error ?? 'CoinGecko did not answer.'}{' '}
      <button type="button" className="bs-chip" onClick={lab.retry}>
        Try again
      </button>
    </EmptyState>
  );
}

function Legend({ venues }: { venues: DexSurvivalReport[] }) {
  return (
    <div className="bs-legend" aria-hidden>
      {venues.map((d) => (
        <span key={d.dexId} style={{ color: VENUE_COLOR[d.dexId] }}>
          <i style={{ background: VENUE_COLOR[d.dexId] }} />
          <span style={{ color: BIOME.mute }}>{d.name}</span>
        </span>
      ))}
    </div>
  );
}

const SAMPLING_PLAIN =
  'How we sampled: for each launchpad we took about 60 pools, the newest ones in four evenly spaced launch-hour slices of the window, never the most traded. ' +
  'Only pools CoinGecko’s GeckoTerminal has indexed can be sampled, so the many Pump.fun tokens that fail before they are ever indexed are missing: Pump.fun’s real death rate is higher than shown. ' +
  'Sixty pools per venue is small, which is why every rate comes with a 95% interval.';

// --- a · Born ------------------------------------------------------------------------------------

function Born({ lab, world, reducedMotion }: { lab: Resource<ExtinctionLabData>; world: WorldData; reducedMotion: boolean }) {
  const data = lab.data;
  const venues = data ? venuesOf(data) : [];
  const groups: DotGroup[] = venues.map((d) => ({ id: d.dexId, label: d.name, color: VENUE_COLOR[d.dexId], n: d.sampleSize, alive: d.sampleSize }));
  const rate = world.survivalStudy?.newPoolsLast24h;
  const steps: ReactNode[] = [
    rate ? (
      <>
        <span className="bs-big">~{fmtInt(rate)}</span>
        <p>new pools appear on Solana every day.</p>
        <p className="bs-fine">An estimate from the spacing of CoinGecko’s latest /new_pools page, not a count. Most are new tokens being born.</p>
      </>
    ) : (
      <EmptyState title="No launch-rate estimate right now.">CoinGecko’s /new_pools page did not answer, so we will not guess how many are born each day.</EmptyState>
    ),
    data ? (
      <>
        <p>
          We can’t follow them all, so we followed <span className="bs-hl">{fmtInt(data.totalSampledPools)}</span>, born between{' '}
          <span className="bs-hl">{fmtDay(data.cohortLaunchedFrom)}</span> and <span className="bs-hl">{fmtDay(data.cohortLaunchedTo)}</span>.
        </p>
        <p className="bs-fine">About 60 on each of five launchpads and exchanges. Each dot is one real pool.</p>
      </>
    ) : (
      <LabUnavailable lab={lab} />
    ),
    data ? (
      <p>
        On day zero every one of them is alive: trading, with a price and someone on the other side. Keep scrolling and watch what happens to them.
      </p>
    ) : (
      <LabUnavailable lab={lab} />
    ),
  ];
  return (
    <Chapter
      id="born"
      n={1}
      kicker="Born"
      question="How many tokens are born on Solana?"
      stepKey={!!data}
      steps={steps}
      graphic={() =>
        data ? (
          <>
            <DotField groups={groups} layout="cloud" reducedMotion={reducedMotion} label={`${data.totalSampledPools} sampled pools, all alive at launch`} />
            <Legend venues={venues} />
          </>
        ) : null
      }
      numbers={
        data && (
          <SeeTheNumbers source="CoinGecko onchain API: /onchain/pools/megafilter and /new_pools">
            <section>
              <h3>The sample</h3>
              <p>{SAMPLING_PLAIN}</p>
              <div className="bs-table-wrap">
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>Venue</th>
                      <th>What it is</th>
                      <th>Pools sampled</th>
                      <th>Pools for established tokens</th>
                    </tr>
                  </thead>
                  <tbody>
                    {venues.map((d) => (
                      <tr key={d.dexId}>
                        <td>
                          <i className="bs-swatch" style={{ background: VENUE_COLOR[d.dexId] }} />
                          {d.name}
                        </td>
                        <td style={{ fontFamily: 'var(--bs-sans)' }}>{d.habitatTag}</td>
                        <td>{d.sampleSize}</td>
                        <td>{d.establishedAssetPools ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="bs-source">
                Launch window {data.cohortLaunchedFrom} to {data.cohortLaunchedTo}. Launch rate: {world.survivalStudy?.newPoolsRateLabel ?? 'not available'}.
                “Established tokens” are pools for SOL, USDC, xStocks and similar, not new launches.
              </p>
            </section>
          </SeeTheNumbers>
        )
      }
    />
  );
}

// --- b · Death -----------------------------------------------------------------------------------

function Death({ lab, reducedMotion }: { lab: Resource<ExtinctionLabData>; reducedMotion: boolean }) {
  const data = lab.data;
  const venues = data ? venuesOf(data) : [];
  const at = (age: string): DotGroup[] =>
    venues.map((d) => ({ id: d.dexId, label: d.name, color: VENUE_COLOR[d.dexId], n: d.sampleSize, alive: cp(d, age)?.alivePools ?? 0 }));
  const p = Object.fromEntries(CHECKS.map((c) => [c, pooled(venues, c)])) as Record<(typeof CHECKS)[number], ReturnType<typeof pooled>>;
  const veteran = data?.cohortWaves?.find((w) => w.id === 'veteran-60d');
  const vet = veteran ? veteran.dexes.reduce((s, d) => ({ a: s.a + d.aliveToday, n: s.n + d.sampleSize }), { a: 0, n: 0 }) : null;
  const d30 = venues.map(day30Row).sort((a, b) => b.pct - a.pct);

  const gone = (age: (typeof CHECKS)[number]) => fmtPct(100 - p[age].pct);
  const steps: ReactNode[] = data
    ? [
        <>
          <span className="bs-big">{gone('Day 1')}</span>
          <p>had gone quiet by day 1: they did not trade $1,000 on launch day or the day after.</p>
        </>,
        <>
          <span className="bs-big">{gone('Day 7')}</span>
          <p>were gone by day 7.</p>
          <p className="bs-fine">Still trading at day 7 means $1,000+ on a day 6–8 and on at least 3 days since launch.</p>
        </>,
        <>
          <span className="bs-big">{gone('Day 30')}</span>
          <p>
            were gone by day 30. {fmtInt(p['Day 30'].alive)} of {fmtInt(p['Day 30'].n)} were still trading.
          </p>
          <p className="bs-fine">Day 30 needs $1,000+ on a day 28–32 and on 5+ days since launch, so one stray trade never counts as life.</p>
        </>,
        <>
          <p className="bs-kicker" style={{ color: BIOME.mute }}>
            Day 90
          </p>
          <EmptyState title="Not measured yet.">
            These pools are only 31–45 days old, so nobody can know their day 90. The oldest pools we sample are a separate group launched 60–75 days
            ago, checked only on whether they are alive today
            {vet && vet.n > 0 ? `: ${vet.a} of ${vet.n} (${fmtPct(share(vet.a, vet.n))}) are.` : '.'}
          </EmptyState>
        </>,
        <>
          <p>Split by launchpad, the same day-30 survivors look very different.</p>
          <p>
            <span className="bs-hl" style={{ color: d30[0] ? VENUE_COLOR[d30[0].id as keyof typeof VENUE_COLOR] : undefined }}>
              {d30[0]?.label}
            </span>{' '}
            kept {d30[0] ? fmtPct(d30[0].pct) : '—'};{' '}
            <span className="bs-hl" style={{ color: d30.at(-1) ? VENUE_COLOR[d30.at(-1)!.id as keyof typeof VENUE_COLOR] : undefined }}>
              {d30.at(-1)?.label}
            </span>{' '}
            kept {d30.at(-1) ? fmtPct(d30.at(-1)!.pct) : '—'}.
          </p>
          <p className="bs-fine">Whether those gaps are real is the next chapter.</p>
        </>,
      ]
    : [<LabUnavailable key="x" lab={lab} />];

  const fieldFor = (step: number): { groups: DotGroup[]; layout: 'cloud' | 'split'; caption: ReactNode } => {
    if (step <= 0) return { groups: at('Day 1'), layout: 'cloud', caption: <><b>Day 1</b> · {p['Day 1'].alive} of {p['Day 1'].n} still trading</> };
    if (step === 1) return { groups: at('Day 7'), layout: 'cloud', caption: <><b>Day 7</b> · {p['Day 7'].alive} of {p['Day 7'].n}</> };
    if (step <= 3) return { groups: at('Day 30'), layout: 'cloud', caption: <><b>Day 30</b> · {p['Day 30'].alive} of {p['Day 30'].n}</> };
    return { groups: at('Day 30'), layout: 'split', caption: <><b>Day 30</b>, by launchpad</> };
  };

  return (
    <Chapter
      id="death"
      n={2}
      kicker="Death"
      question="How many are still alive a month later?"
      stepKey={!!data}
      steps={steps}
      graphic={(step) => {
        if (!data) return null;
        const f = fieldFor(step);
        return (
          <>
            <p className="bs-field-caption">{f.caption}</p>
            <DotField groups={f.groups} layout={f.layout} reducedMotion={reducedMotion} label={`Sampled pools still trading: ${f.groups.map((g) => `${g.label} ${g.alive} of ${g.n}`).join(', ')}`} />
            {f.layout === 'cloud' && <Legend venues={venues} />}
          </>
        );
      }}
      numbers={
        data && (
          <SeeTheNumbers source="CoinGecko onchain API: daily OHLCV per pool (/onchain/networks/solana/pools/{address}/ohlcv/day), megafilter for today">
            <section>
              <h3>Still trading, by checkpoint</h3>
              <p>The same pools at every checkpoint. Brackets are 95% Wilson intervals. “Alive today” is a stricter, live test: $10,000+ liquidity and $1,000+ traded in the last 24 hours.</p>
              <div className="bs-table-wrap">
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>Venue</th>
                      {CHECKS.map((c) => (
                        <th key={c}>{c}</th>
                      ))}
                      <th>Day 90</th>
                      <th>Alive today</th>
                    </tr>
                  </thead>
                  <tbody>
                    {venues.map((d) => (
                      <tr key={d.dexId}>
                        <td>
                          <i className="bs-swatch" style={{ background: VENUE_COLOR[d.dexId] }} />
                          {d.name}
                        </td>
                        {[...CHECKS, 'Today'].flatMap((c, i) => {
                          const k = cp(d, c);
                          const cell = (
                            <td key={c}>
                              {k ? `${fmtPct(k.survivalRatePct)} ` : '—'}
                              {k && <span className="bs-ci-cell">({fmtCi(k.ciLowPct ?? null, k.ciHighPct ?? null)})</span>}
                            </td>
                          );
                          return i === 3 ? [<td key="d90" className="bs-ci-cell">not measured</td>, cell] : [cell];
                        })}
                      </tr>
                    ))}
                    <tr>
                      <td>All venues pooled</td>
                      {CHECKS.map((c) => (
                        <td key={c}>
                          {fmtPct(p[c].pct)} <span className="bs-ci-cell">({p[c].alive}/{p[c].n})</span>
                        </td>
                      ))}
                      <td className="bs-ci-cell">not measured</td>
                      <td>{(() => {
                        const t = pooled(venues, 'Today');
                        return `${fmtPct(t.pct)} (${t.alive}/${t.n})`;
                      })()}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>
            {data.cohortWaves && data.cohortWaves.length > 0 && (
              <section>
                <h3>Alive today, by launch age</h3>
                <p>Three separate groups of pools, launched at different times, all checked on the alive-today test only. They are not the same pools growing older.</p>
                <div className="bs-table-wrap">
                  <table className="bs-table">
                    <thead>
                      <tr>
                        <th>Venue</th>
                        {data.cohortWaves.map((w) => (
                          <th key={w.id}>{w.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {venues.map((d) => (
                        <tr key={d.dexId}>
                          <td>{d.name}</td>
                          {data.cohortWaves!.map((w) => {
                            const x = w.dexes.find((y) => y.dexId === d.dexId);
                            return <td key={w.id}>{x ? `${x.aliveToday}/${x.sampleSize}` : '—'}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            <section>
              <h3>Method</h3>
              <p>{data.method}</p>
            </section>
          </SeeTheNumbers>
        )
      }
    />
  );
}

// --- c · Survivors -------------------------------------------------------------------------------

function Survivors({ lab }: { lab: Resource<ExtinctionLabData> }) {
  const data = lab.data;
  const venues = data ? venuesOf(data) : [];
  const venueRows = venues.map(day30Row);
  const groups = clusters(venueRows);
  const pump = venues.find((d) => d.dexId === 'pump-fun');
  const swap = venues.find((d) => d.dexId === 'pumpswap');
  const gradRows = pump && swap ? [day30Row(pump), day30Row(swap)] : [];
  const cut = data?.launchDayCut;
  const cutRows: IntervalRow[] = (cut ?? []).map((b, i) => ({
    id: b.id,
    label: b.label,
    color: [BIOME.faint, BIOME.sky, BIOME.mint, BIOME.sun][i] ?? BIOME.sky,
    pct: b.day30Pct,
    lo: b.ciLowPct,
    hi: b.ciHighPct,
    count: `${b.day30Alive} / ${b.pools}`,
  }));
  const cutSorted = [...cutRows].filter((r) => r.count.split(' / ')[1] !== '0').sort((a, b) => b.pct - a.pct);
  const cutTop = cutSorted[0];
  const cutLow = cutSorted.at(-1);
  const established = venues.filter((d) => (d.establishedAssetPools ?? 0) > 0).sort((a, b) => (b.establishedAssetPools ?? 0) - (a.establishedAssetPools ?? 0));

  const venueCopy = (
    <>
      <p>At day 30, by venue:</p>
      {groups.map((g, i) => (
        <p key={i}>
          {g.length > 1 ? (
            <>
              <span className="bs-hl">{listOf(g.map((r) => `${r.label} (${fmtPct(r.pct)})`))}</span>:{' '}
              {g.length === 2 ? 'their intervals overlap' : 'each interval overlaps the next'}, so their order is <span className="bs-hl">not distinguishable</span> at this sample
              size.
            </>
          ) : (
            <>
              <span className="bs-hl">{g[0].label}</span> ({fmtPct(g[0].pct)}){i === 0 ? ' stands clear of the rest.' : ' is clearly apart from its neighbours.'}
            </>
          )}
        </p>
      ))}
      {groups.length > 1 && <p className="bs-fine">Groups that do not overlap each other are a real difference; inside a group, the order could be chance.</p>}
      {established[0] && (
        <p className="bs-fine">
          Caveat: {established[0].name}’s sample includes {established[0].establishedAssetPools} pools for established tokens (SOL, USDC, xStocks), which tend to
          live longer than new launches.
        </p>
      )}
    </>
  );

  const gradCopy =
    pump && swap ? (
      <>
        <p>
          Graduation: a Pump.fun token starts on a bonding curve and, if it sells enough, graduates to its own PumpSwap pool. Do graduates live longer?
        </p>
        <p>
          Bonding-curve launches kept <span className="bs-hl">{fmtPct(gradRows[0].pct)}</span> at day 30; graduated launches kept{' '}
          <span className="bs-hl">{fmtPct(gradRows[1].pct)}</span>.{' '}
          {overlaps(gradRows[0], gradRows[1]) ? (
            <>
              The intervals overlap: <span className="bs-hl">not distinguishable</span> yet.
            </>
          ) : (
            'The intervals do not overlap: the difference is real.'
          )}
        </p>
        <p className="bs-fine">These are two separate samples, not the same tokens before and after graduating. The data has no per-token graduation flag.</p>
      </>
    ) : (
      <EmptyState title="Graduation can’t be compared right now.">It needs both the Pump.fun and PumpSwap samples, and one is missing.</EmptyState>
    );

  const steps: ReactNode[] = data
    ? [
        venueCopy,
        gradCopy,
        <>
          <p>Does a token that starts with deep liquidity live longer?</p>
          <EmptyState title="Starting liquidity isn’t in the data.">
            CoinGecko’s onchain API reports a pool’s liquidity today, not on the day it launched, so we can’t cut by it. The closest thing we can measure
            is how much traded in the first two days.
          </EmptyState>
        </>,
        cut && cutTop && cutLow ? (
          <>
            <p>By trading in the first two days (launch day and the next), all venues pooled:</p>
            <p>
              <span className="bs-hl">{cutTop.label}</span> kept {fmtPct(cutTop.pct)} at day 30; <span className="bs-hl">{cutLow.label}</span> kept{' '}
              {fmtPct(cutLow.pct)}.{' '}
              {overlaps(cutTop, cutLow) ? (
                <>
                  The intervals overlap, so even this gap is <span className="bs-hl">not distinguishable</span>.
                </>
              ) : (
                'Those two intervals do not overlap.'
              )}
              {cutSorted.length > 2 && cutSorted.slice(1, -1).some((r) => overlaps(r, cutTop)) && (
                <>
                  {' '}
                  {(() => {
                    const mid = cutSorted.slice(1, -1).filter((r) => overlaps(r, cutTop)).map((r) => r.label);
                    return `${listOf(mid)} ${mid.length > 1 ? 'overlap' : 'overlaps'} the top band, so the middle bands are not distinguishable from it.`;
                  })()}
                </>
              )}
            </p>
            <p className="bs-fine">
              Partly built in: a pool that barely traded at launch also has fewer active days to count toward day 30. And each band mixes venues differently.
            </p>
          </>
        ) : (
          <EmptyState title="The first-days cut isn’t built yet.">This snapshot of the survival data was made before the cut existed; it appears after the next refresh.</EmptyState>
        ),
      ]
    : [<LabUnavailable key="x" lab={lab} />];

  return (
    <Chapter
      id="survivors"
      n={3}
      kicker="Who survives"
      question="Who survives, and can we tell?"
      stepKey={!!data}
      steps={steps}
      graphic={(step) => {
        if (!data) return null;
        if (step === 1 && gradRows.length) return <IntervalChart rows={gradRows} max={Math.max(20, ...venueRows.map((r) => Math.ceil((r.hi ?? 0) / 10) * 10))} title="Day 30 still trading: bonding curve vs graduated" />;
        if (step === 2) return <StartingLiquidityArt />;
        if (step >= 3 && cutRows.length) return <IntervalChart rows={cutRows} title="Day 30 still trading, by first-two-days volume" />;
        return <IntervalChart rows={venueRows} title="Day 30 still trading, by venue, with 95% intervals" />;
      }}
      numbers={
        data && (
          <SeeTheNumbers source="CoinGecko onchain API: daily OHLCV per pool; DeFiLlama for protocol-wide volume in the graduation summary">
            <section>
              <h3>Day 30, by venue</h3>
              <div className="bs-table-wrap">
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>Venue</th>
                      <th>Still trading</th>
                      <th>Rate</th>
                      <th>95% interval</th>
                      <th>Established-token pools</th>
                    </tr>
                  </thead>
                  <tbody>
                    {venues.map((d) => {
                      const r = day30Row(d);
                      return (
                        <tr key={d.dexId}>
                          <td>
                            <i className="bs-swatch" style={{ background: r.color }} />
                            {d.name}
                          </td>
                          <td>{r.count}</td>
                          <td>{fmtPct(r.pct)}</td>
                          <td className="bs-ci-cell">{fmtCi(r.lo, r.hi)}</td>
                          <td>{d.establishedAssetPools ?? '—'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
            {data.graduationBridge && (
              <section>
                <h3>Graduation</h3>
                <p>{data.graduationBridge.summary}</p>
              </section>
            )}
            <section>
              <h3>Day 30, by first-two-days volume</h3>
              {cut ? (
                <div className="bs-table-wrap">
                  <table className="bs-table">
                    <thead>
                      <tr>
                        <th>Traded in first two days</th>
                        <th>Still trading</th>
                        <th>Rate</th>
                        <th>95% interval</th>
                        {venues.map((d) => (
                          <th key={d.dexId}>{d.name}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {cut.map((b) => (
                        <tr key={b.id}>
                          <td>{b.label}</td>
                          <td>
                            {b.day30Alive} / {b.pools}
                          </td>
                          <td>{fmtPct(b.day30Pct)}</td>
                          <td className="bs-ci-cell">{fmtCi(b.ciLowPct, b.ciHighPct)}</td>
                          {venues.map((d) => {
                            const x = d.launchDayBands?.find((y) => y.id === b.id);
                            return <td key={d.dexId}>{x ? `${x.day30Alive}/${x.pools}` : '—'}</td>;
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState title="Not in this snapshot.">The cut appears after the survival data next refreshes.</EmptyState>
              )}
            </section>
            <section>
              <h3>Starting liquidity</h3>
              <EmptyState title="Not available.">The API has no historical reserves; only today’s liquidity is known.</EmptyState>
            </section>
          </SeeTheNumbers>
        )
      }
    />
  );
}

function StartingLiquidityArt() {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }} aria-hidden>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 28, opacity: 0.9 }}>
        <Organism color={BIOME.sky} size={90} look={1} />
        <svg width="140" height="90" viewBox="0 0 140 90">
          <path d="M6 45 H120" stroke={BIOME.mute} strokeWidth="2" strokeDasharray="4 7" strokeLinecap="round" />
          <path d="M112 36 L124 45 L112 54" stroke={BIOME.mute} strokeWidth="2" fill="none" strokeLinecap="round" />
          <text x="70" y="28" textAnchor="middle" fill={BIOME.faint} fontSize="13" fontFamily="var(--bs-sans)">
            day 0 liquidity: unknown
          </text>
        </svg>
        <Organism color={BIOME.sky} size={90} alive={false} />
      </div>
    </div>
  );
}

// --- d · Stocks ----------------------------------------------------------------------------------

function Stocks({ rwa, lab }: { rwa: Resource<RwaBiomeData>; lab: ExtinctionLabData | null }) {
  const data = rwa.data;
  const xstocks = data ? data.solanaAssets.filter((a) => a.kind === 'xstock') : [];
  const rwas = data ? data.solanaAssets.filter((a) => a.kind === 'rwa') : [];
  const lead = data?.offHours[0];
  const leadAsset = lead ? data?.solanaAssets.find((a) => a.coinId === lead.coinId) : undefined;
  const stocksScale = data?.tradfiScale.find((t) => t.id === 'equities');
  const venues = lab ? venuesOf(lab) : [];
  const launchMedian = venues.length ? [...venues.map((d) => d.medianLiquidityUsd)].sort((a, b) => a - b)[Math.floor(venues.length / 2)] : null;
  const liqRows = [
    ...venues.map((d) => ({ id: d.dexId, label: `${d.name} launch`, value: d.medianLiquidityUsd, color: VENUE_COLOR[d.dexId] })),
    ...[...xstocks, ...rwas].map((a) => ({ id: a.coinId, label: a.symbol, value: a.dexLiquidityUsd, color: a.kind === 'xstock' ? BIOME.paper : BIOME.mute })),
  ].filter((r) => r.value > 0);
  const xLiq = xstocks.map((a) => a.dexLiquidityUsd).filter((v) => v > 0);
  const catalog = data?.solanaCatalog;

  const steps: ReactNode[] = data
    ? [
        <>
          <p>Not every token on Solana is a launch. Some are shares of real companies.</p>
          <p>
            <span className="bs-hl">xStocks</span> are tokenized stocks: {lead ? <>{lead.symbol} tracks {lead.name.replace(/ xStock$/i, '')}</> : 'each tracks a listed share'}.
            {catalog ? (
              <>
                {' '}
                The Solana asset registry lists <span className="bs-hl">{fmtInt(catalog.countsByBucket.stocks)}</span> tokenized stocks and{' '}
                {fmtInt(catalog.countsByBucket.treasuries)} tokenized treasuries.
              </>
            ) : null}
          </p>
        </>,
        xLiq.length && launchMedian !== null ? (
          <>
            <p>
              Their liquidity lives on a different scale. The typical pool from our launch sample holds <span className="bs-hl">{fmtUsd(launchMedian)}</span>{' '}
              today; the {xstocks.length} biggest xStocks hold <span className="bs-hl">{fmtUsd(Math.min(...xLiq))}–{fmtUsd(Math.max(...xLiq))}</span> across their top
              Solana pools.
            </p>
            <p className="bs-fine">Both are today’s liquidity (log scale). The launch figure is the median venue’s median pool, dead pools included.</p>
          </>
        ) : (
          <EmptyState title="No liquidity comparison right now.">It needs both the launch sample and the xStock pools.</EmptyState>
        ),
        lead ? (
          <>
            <p>And they do not die the way launches do. They trade when Wall Street sleeps.</p>
            <p>
              Over the last 7 days the NYSE was closed <span className="bs-hl">{fmtPct(lead.offHoursTimeSharePct)}</span> of the hours. {lead.symbol} made{' '}
              <span className="bs-hl">{fmtPct(lead.offHoursMoveSharePct)}</span> of its price movement then
              {lead.offHoursVolumeSharePct !== undefined ? (
                <>
                  , and <span className="bs-hl">{fmtPct(lead.offHoursVolumeSharePct)}</span> of its Solana volume
                </>
              ) : null}
              .
            </p>
          </>
        ) : (
          <EmptyState title="No hourly prices right now.">CoinGecko’s hourly xStock prices did not load.</EmptyState>
        ),
        <>
          <p>How close is the token to the stock itself?</p>
          <EmptyState title="We can’t compare with the exchange price.">
            The pipeline has no Nasdaq or NYSE quote for the underlying shares, so a token-versus-stock chart would be invented.
          </EmptyState>
          {data.spotSpread ? (
            <p style={{ marginTop: 12 }}>
              What we can show: on Solana, {data.spotSpread.symbol} traded at <span className="bs-hl">{fmtUsd2(data.spotSpread.onchainPriceUsd)}</span>, against{' '}
              {fmtUsd2(data.spotSpread.referencePriceUsd)} for CoinGecko’s cross-venue tokenized reference: a{' '}
              <span className="bs-hl">{Math.abs(data.spotSpread.spreadPct).toFixed(2)}%</span> {data.spotSpread.spreadPct >= 0 ? 'premium' : 'discount'}.
            </p>
          ) : null}
        </>,
        stocksScale ? (
          <>
            <p>
              All tokenized stocks together are worth <span className="bs-hl">{fmtUsd(stocksScale.tokenizedUsd)}</span>.
            </p>
            <p>
              That is <span className="bs-hl">{stocksScale.sharePct}%</span> of the {stocksScale.tradfiLabel} ({fmtUsd(stocksScale.tradfiUsd)}). Still a seedling.
            </p>
            <p className="bs-fine">Tokenized side: CoinGecko category market cap, all chains. Benchmark: {stocksScale.sourceCitation}.</p>
          </>
        ) : (
          <EmptyState title="No scale figure right now.">The tokenized-stocks category did not load.</EmptyState>
        ),
      ]
    : [
        rwa.loading ? (
          <p className="bs-fine">Loading tokenized assets from CoinGecko…</p>
        ) : (
          <EmptyState title="Tokenized asset data could not load.">
            {rwa.error ?? 'CoinGecko did not answer.'}{' '}
            <button type="button" className="bs-chip" onClick={rwa.retry}>
              Try again
            </button>
          </EmptyState>
        ),
      ];

  return (
    <Chapter
      id="stocks"
      n={4}
      kicker="Tokenized equity"
      question="What about tokens backed by real companies?"
      stepKey={!!data}
      steps={steps}
      graphic={(step) => {
        if (!data) return null;
        if (step === 1 && liqRows.length) return <LogBars rows={liqRows} title="Today’s liquidity: launch pools vs tokenized assets" />;
        if (step === 2 && lead) return <NightDayLine points={lead.hourlyPoints} title={`${lead.symbol} hourly price over the last 7 days, NYSE hours shaded`} />;
        if (step === 3 && data.spotSpread) return <SpreadArt symbol={data.spotSpread.symbol} spread={data.spotSpread.spreadPct} />;
        if (step === 4 && stocksScale) return <ScaleArt sharePct={stocksScale.sharePct} />;
        return <StocksArt />;
      }}
      numbers={
        data && (
          <SeeTheNumbers source="CoinGecko: /coins/markets (xstocks-ecosystem), /coins/{id}/market_chart hourly, onchain token info and pools, /coins/categories">
            <section>
              <h3>Tokenized assets on Solana</h3>
              <div className="bs-table-wrap">
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Market cap</th>
                      <th>Holders</th>
                      <th>Solana liquidity</th>
                      <th>24 h DEX volume</th>
                      <th>24 h traders*</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.solanaAssets.map((a) => (
                      <tr key={a.coinId}>
                        <td>
                          {a.symbol} <span className="bs-ci-cell">{a.kind === 'xstock' ? 'xStock' : 'RWA'}</span>
                        </td>
                        <td>{fmtUsd(a.marketCapUsd)}</td>
                        <td>{a.holdersCount === null ? '—' : fmtInt(a.holdersCount)}</td>
                        <td>{fmtUsd(a.dexLiquidityUsd)}</td>
                        <td>{fmtUsd(a.dexVolume24hUsd)}</td>
                        <td>{fmtInt(a.uniqueTraders24h)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="bs-source">*Pool-level: a wallet trading in two pools counts in both.</p>
            </section>
            <section>
              <h3>While the NYSE is closed (last 7 days)</h3>
              <div className="bs-table-wrap">
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>xStock</th>
                      <th>Hours NYSE closed</th>
                      <th>Price movement then</th>
                      <th>Solana volume then</th>
                      <th>7 d Solana volume</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.offHours.map((o) => (
                      <tr key={o.coinId}>
                        <td>{o.symbol}</td>
                        <td>{fmtPct(o.offHoursTimeSharePct)}</td>
                        <td>{fmtPct(o.offHoursMoveSharePct)}</td>
                        <td>{o.offHoursVolumeSharePct === undefined ? '—' : fmtPct(o.offHoursVolumeSharePct)}</td>
                        <td>{o.totalVolume7dUsd === undefined ? '—' : fmtUsd(o.totalVolume7dUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <section>
              <h3>Tokenized vs traditional markets</h3>
              <div className="bs-table-wrap">
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>Asset class</th>
                      <th>Tokenized</th>
                      <th>Traditional benchmark</th>
                      <th>Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.tradfiScale.map((t) => (
                      <tr key={t.id}>
                        <td>{t.label}</td>
                        <td>{fmtUsd(t.tokenizedUsd)}</td>
                        <td>{fmtUsd(t.tradfiUsd)}</td>
                        <td>{t.sharePct}%</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            {leadAsset && lead && (
              <section>
                <h3>Comparison with the underlying stock</h3>
                <EmptyState title="Not supported by the data.">
                  There is no exchange quote for {lead.name.replace(/ xStock$/i, '')} in the pipeline. The spread above is against CoinGecko’s cross-venue tokenized
                  reference price, not the stock exchange.
                </EmptyState>
              </section>
            )}
            <section>
              <h3>Method</h3>
              <p>{data.method}</p>
            </section>
          </SeeTheNumbers>
        )
      }
    />
  );
}

const fmtUsd2 = (v: number) => `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function StocksArt() {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }} aria-hidden>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 40 }}>
        <div style={{ textAlign: 'center', color: BIOME.mute, fontSize: 14 }}>
          <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4 }}>
            <Organism color={BIOME.violet} size={46} look={1} />
            <Organism color={BIOME.mint} size={38} alive={false} />
            <Organism color={BIOME.rose} size={42} alive={false} />
          </div>
          <p style={{ margin: '12px 0 0' }}>launches</p>
        </div>
        <div style={{ textAlign: 'center', color: BIOME.mute, fontSize: 14 }}>
          <Organism color={BIOME.sun} size={150} shell look={-0.6} />
          <p style={{ margin: '12px 0 0' }}>a tokenized stock</p>
        </div>
      </div>
    </div>
  );
}

function SpreadArt({ symbol, spread }: { symbol: string; spread: number }) {
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }} aria-hidden>
      <div>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 12 }}>
          <Organism color={BIOME.sun} size={110} shell look={1} />
          <Organism color={BIOME.sun} size={110} shell look={-1} breathe={false} />
        </div>
        <p style={{ margin: '18px 0 0', color: BIOME.mute }}>
          {symbol} on Solana vs CoinGecko’s tokenized reference
        </p>
        <p className="bs-big" style={{ marginTop: 6 }}>
          {spread >= 0 ? '+' : '−'}
          {Math.abs(spread).toFixed(2)}%
        </p>
      </div>
    </div>
  );
}

/** Area to scale: the big disc is the traditional market, the speck the tokenized share. */
function ScaleArt({ sharePct }: { sharePct: number }) {
  const R = 190;
  const r = Math.max(0.6, R * Math.sqrt(sharePct / 100));
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }} aria-hidden>
      <svg viewBox="0 0 480 450" width="100%" height="100%">
        <defs>
          <radialGradient id="bs-scale" cx="40%" cy="35%" r="75%">
            <stop offset="0" stopColor="#2a3478" />
            <stop offset="1" stopColor="#141b4d" />
          </radialGradient>
        </defs>
        <circle cx="240" cy="220" r={R} fill="url(#bs-scale)" stroke={BIOME.line} />
        <text x="240" y="220" textAnchor="middle" fill={BIOME.mute} fontSize="15" fontFamily="var(--bs-sans)">
          US equity market
        </text>
        <circle cx="300" cy="150" r={r + 6} fill={BIOME.mint} opacity="0.25" />
        <circle cx="300" cy="150" r={r} fill={BIOME.mint} />
        <path d="M306 144 L340 84" stroke={BIOME.mint} strokeWidth="1.2" />
        <text x="344" y="70" textAnchor="middle" fill={BIOME.paper} fontSize="14" fontFamily="var(--bs-sans)">
          tokenized stocks
        </text>
        <text x="344" y="54" textAnchor="middle" fill={BIOME.mint} fontSize="13" fontFamily="var(--bs-mono)">
          {sharePct}%
        </text>
        <text x="240" y="432" textAnchor="middle" fill={BIOME.faint} fontSize="12" fontFamily="var(--bs-sans)">
          areas to scale
        </text>
      </svg>
    </div>
  );
}

// --- e · You -------------------------------------------------------------------------------------

function Bridge({ onNavigate }: { onNavigate: (mode: AppMode) => void }) {
  return (
    <section id="you" className="bs-bridge" aria-labelledby="you-q">
      <div>
        <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 6 }} aria-hidden>
          <Organism color={BIOME.violet} size={54} alive={false} />
          <Organism color={BIOME.mint} size={96} look={0} />
          <Organism color={BIOME.sky} size={54} alive={false} />
        </div>
        <p className="bs-kicker" style={{ marginTop: 26 }}>
          Chapter 5 · You
        </p>
        <h2 id="you-q">How long did your tokens live?</h2>
        <p className="bs-lede">Paste any Solana address, read-only. Wallet Wrapped replays your last 12 months on Solana: what you traded, and what is still alive.</p>
        <button type="button" className="bs-cta" onClick={() => onNavigate('wallet')}>
          Open my Wallet Wrapped
          <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
            <path d="M3 8h10M8.5 3.5 13 8l-4.5 4.5" />
          </svg>
        </button>
      </div>
    </section>
  );
}
