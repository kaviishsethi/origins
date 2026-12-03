// The launch story (/lab?biome=dex): how Solana tokens are born, die and survive, and who earns
// while they do. Plum-night theme.
//
//   1 Born       the launch-rate estimate and a dot field of the real sampled pools
//   2 Death      the dots fade at day 1, 7 and 30 (day 90 is not measured), then split by venue
//   3 Survivors  venue, graduation and first-two-days volume, each with its 95% Wilson interval
//   4 Economy    protocol-wide volume and fees per venue over 30 days and a year (DeFiLlama)
//   5 You        the bridge into Wallet Wrapped
//
// Only real numbers from /api/extinction-lab and the world's launch-rate estimate; anything the
// pipeline does not measure is an empty state that says so.

import type { ReactNode } from 'react';
import type { DexSurvivalReport, ExtinctionLabData, SurvivalCohort, WorldData } from '../../../../shared/types.ts';
import type { AppMode } from '../../components/ModeSwitch.tsx';
import { useViewport } from '../../hooks/useViewport.ts';
import { useApi, type Resource } from '../useExtinctionLab.ts';
import { LAUNCH_THEME, VENUE_COLOR, VENUE_ORDER, useStoryTheme } from './biomeTheme.ts';
import { Bars, EmptyState, IntervalChart, LineChart, fmtCi, fmtInt, fmtPct, fmtUsd, overlaps, type IntervalRow, type LineSeries } from './Charts.tsx';
import { DotField, type DotGroup } from './DotField.tsx';
import { Organism } from './Organism.tsx';
import { Bridge, Chapter, Cover, StoryShell, Unavailable } from './StoryShell.tsx';

const CHAPTERS = [
  { id: 'born', label: 'Born' },
  { id: 'death', label: 'Death' },
  { id: 'survivors', label: 'Survivors' },
  { id: 'economy', label: 'Economy' },
  { id: 'you', label: 'You' },
] as const;

const CHECKS = ['Day 1', 'Day 7', 'Day 30'] as const;
type Check = (typeof CHECKS)[number];

const fmtDay = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const share = (a: number, n: number) => (n > 0 ? (a / n) * 100 : 0);
const listOf = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : (xs[0] ?? ''));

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

/** Chains of rows whose intervals overlap their neighbour's, best first. */
function clusters(rows: IntervalRow[]): IntervalRow[][] {
  const out: IntervalRow[][] = [];
  for (const r of [...rows].sort((a, b) => b.pct - a.pct)) {
    const last = out[out.length - 1];
    if (last && last.some((x) => overlaps(x, r))) last.push(r);
    else out.push([r]);
  }
  return out;
}

export function LaunchStory({ world, onNavigate, onOtherStory }: { world: WorldData; onNavigate: (mode: AppMode) => void; onOtherStory: () => void }) {
  const { reducedMotion } = useViewport();
  const lab = useApi<ExtinctionLabData>('/api/extinction-lab');
  return (
    <StoryShell
      theme={LAUNCH_THEME}
      storyName="Launches"
      chapters={CHAPTERS}
      onNavigate={onNavigate}
      footer={
        <>
          Open data: <a href="/api/survival.csv">survival.csv</a> · <a href="/api/dex-economics.csv">dex-economics.csv</a>
        </>
      }
    >
      <Cover
        kicker="A natural history of Solana tokens"
        title="Most of them die young."
        lede={<>Thousands of tokens hatch on Solana every day. We followed {lab.data ? fmtInt(lab.data.totalSampledPools) : 'a sample of'} real pools from birth to today, to see which ones live.</>}
        art={<CoverArt />}
      />
      <Born lab={lab} world={world} reducedMotion={reducedMotion} />
      <Death lab={lab} reducedMotion={reducedMotion} />
      <Survivors lab={lab} />
      <Economy lab={lab} />
      <Bridge
        id="you"
        n={5}
        art={
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 6 }} aria-hidden>
            <Organism color={VENUE_COLOR['pump-fun']} size={54} alive={false} />
            <Organism color={VENUE_COLOR.pumpswap} size={96} />
            <Organism color={VENUE_COLOR.meteora} size={54} alive={false} />
          </div>
        }
        question="How long did your tokens live?"
        lede="Paste any Solana address, read-only. Wallet Wrapped replays your last 12 months on Solana: what you traded, and what is still alive."
        cta="Open my Wallet Wrapped"
        onCta={() => onNavigate('wallet')}
        alt={{ label: 'Or read the story of tokens backed by real assets', onClick: onOtherStory }}
      />
    </StoryShell>
  );
}

function CoverArt() {
  const row = [
    { c: VENUE_COLOR['pump-fun'], s: 48, alive: true, look: 1 },
    { c: VENUE_COLOR.pumpswap, s: 72, alive: true, look: 0.4 },
    { c: VENUE_COLOR.raydium, s: 104, alive: true, look: 0 },
    { c: VENUE_COLOR.meteora, s: 64, alive: false, look: 0 },
    { c: VENUE_COLOR.orca, s: 44, alive: false, look: 0 },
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

function Legend({ venues }: { venues: DexSurvivalReport[] }) {
  return (
    <div className="bs-legend" aria-hidden>
      {venues.map((d) => (
        <span key={d.dexId} style={{ color: VENUE_COLOR[d.dexId] }}>
          <i style={{ background: VENUE_COLOR[d.dexId] }} />
          <span style={{ color: 'var(--bs-mute)' }}>{d.name}</span>
        </span>
      ))}
    </div>
  );
}

const SAMPLING_PLAIN =
  'For each venue we took about 60 pools: the newest ones in four evenly spaced launch-hour slices of the window, never the most traded. ' +
  'Only indexed pools can be sampled, so the many Pump.fun tokens that fail before they are ever indexed are missing: Pump.fun’s real death rate is higher than shown. ' +
  'Sixty pools per venue is small, which is why every rate comes with a 95% interval.';

const labUnavailable = (lab: Resource<ExtinctionLabData>) => <Unavailable loading={lab.loading} error={lab.error} retry={lab.retry} what="survival data" />;

// --- 1 · Born ------------------------------------------------------------------------------------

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
        <p className="bs-fine">An estimate from the pace of the latest launches, not a count. Most are new tokens being born.</p>
      </>
    ) : (
      <EmptyState title="No launch-rate estimate right now.">The latest-launches feed did not answer, so we will not guess how many are born each day.</EmptyState>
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
      labUnavailable(lab)
    ),
    <p key="2">On day zero every one of them is alive: trading, with a price and someone on the other side. Keep scrolling and watch what happens to them.</p>,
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
          <>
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
            </section>
            <section>
              <p>
                Launch window {data.cohortLaunchedFrom} to {data.cohortLaunchedTo}. Launch rate: {world.survivalStudy?.newPoolsRateLabel ?? 'not available'}. “Established
                tokens” are pools for SOL, USDC, xStocks and similar, not new launches.
              </p>
            </section>
          </>
        )
      }
    />
  );
}

// --- 2 · Death -----------------------------------------------------------------------------------

function Death({ lab, reducedMotion }: { lab: Resource<ExtinctionLabData>; reducedMotion: boolean }) {
  const data = lab.data;
  const venues = data ? venuesOf(data) : [];
  const at = (age: string): DotGroup[] => venues.map((d) => ({ id: d.dexId, label: d.name, color: VENUE_COLOR[d.dexId], n: d.sampleSize, alive: cp(d, age)?.alivePools ?? 0 }));
  const p = Object.fromEntries(CHECKS.map((c) => [c, pooled(venues, c)])) as Record<Check, ReturnType<typeof pooled>>;
  const veteran = data?.cohortWaves?.find((w) => w.id === 'veteran-60d');
  const vet = veteran ? veteran.dexes.reduce((s, d) => ({ a: s.a + d.aliveToday, n: s.n + d.sampleSize }), { a: 0, n: 0 }) : null;
  const d30 = venues.map(day30Row).sort((a, b) => b.pct - a.pct);
  const best = d30[0];
  const worst = d30[d30.length - 1];
  const gone = (age: Check) => fmtPct(100 - p[age].pct);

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
          <span className="bs-kicker">Day 90</span>
          <EmptyState title="Not measured yet.">
            These pools are only 31–45 days old, so nobody can know their day 90. The oldest pools we sample are a separate group launched 60–75 days ago, checked only on
            whether they are alive today{vet && vet.n > 0 ? `: ${vet.a} of ${vet.n} (${fmtPct(share(vet.a, vet.n))}) are.` : '.'}
          </EmptyState>
        </>,
        <>
          <p>Split by launchpad, the same day-30 survivors look very different.</p>
          {best && worst && (
            <p>
              <span className="bs-hl" style={{ color: best.color }}>
                {best.label}
              </span>{' '}
              kept {fmtPct(best.pct)};{' '}
              <span className="bs-hl" style={{ color: worst.color }}>
                {worst.label}
              </span>{' '}
              kept {fmtPct(worst.pct)}.
            </p>
          )}
          <p className="bs-fine">Whether those gaps are real is the next chapter.</p>
        </>,
      ]
    : [labUnavailable(lab)];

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
          <>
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
                              {k && <span className="bs-ci-cell">({fmtCi(k.ciLowPct, k.ciHighPct)})</span>}
                            </td>
                          );
                          return i === 3
                            ? [
                                <td key="d90" className="bs-ci-cell">
                                  not measured
                                </td>,
                                cell,
                              ]
                            : [cell];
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
                      <td>
                        {(() => {
                          const t = pooled(venues, 'Today');
                          return `${fmtPct(t.pct)} (${t.alive}/${t.n})`;
                        })()}
                      </td>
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
          </>
        )
      }
    />
  );
}

// --- 3 · Survivors -------------------------------------------------------------------------------

function Survivors({ lab }: { lab: Resource<ExtinctionLabData> }) {
  const theme = useStoryTheme();
  const data = lab.data;
  const venues = data ? venuesOf(data) : [];
  const venueRows = venues.map(day30Row);
  const groups = clusters(venueRows);
  const pump = venues.find((d) => d.dexId === 'pump-fun');
  const swap = venues.find((d) => d.dexId === 'pumpswap');
  const gradRows = pump && swap ? [day30Row(pump), day30Row(swap)] : [];
  const cut = data?.launchDayCut;
  const bandColors = [theme.faint, VENUE_COLOR.meteora, VENUE_COLOR.pumpswap, VENUE_COLOR.raydium];
  const cutRows: IntervalRow[] = (cut ?? []).map((b, i) => ({ id: b.id, label: b.label, color: bandColors[i] ?? theme.mute, pct: b.day30Pct, lo: b.ciLowPct, hi: b.ciHighPct, count: `${b.day30Alive} / ${b.pools}` }));
  const cutSorted = (cut ?? []).map((b, i) => ({ ...cutRows[i], pools: b.pools })).filter((r) => r.pools > 0).sort((a, b) => b.pct - a.pct);
  const cutTop = cutSorted[0];
  const cutLow = cutSorted[cutSorted.length - 1];
  const midOverlap = cutTop ? cutSorted.slice(1, -1).filter((r) => overlaps(r, cutTop)).map((r) => r.label) : [];
  const established = [...venues].filter((d) => (d.establishedAssetPools ?? 0) > 0).sort((a, b) => (b.establishedAssetPools ?? 0) - (a.establishedAssetPools ?? 0));
  const axisMax = Math.max(20, ...venueRows.map((r) => Math.ceil((r.hi ?? 0) / 10) * 10));

  const steps: ReactNode[] = data
    ? [
        <>
          <p>At day 30, by venue:</p>
          {groups.map((g, i) => (
            <p key={i}>
              {g.length > 1 ? (
                <>
                  <span className="bs-hl">{listOf(g.map((r) => `${r.label} (${fmtPct(r.pct)})`))}</span>: {g.length === 2 ? 'their intervals overlap' : 'each interval overlaps the next'}, so
                  their order is <span className="bs-hl">not distinguishable</span> at this sample size.
                </>
              ) : (
                <>
                  <span className="bs-hl">{g[0].label}</span> ({fmtPct(g[0].pct)}) {i === 0 ? 'stands clear of the rest.' : 'is clearly apart from its neighbours.'}
                </>
              )}
            </p>
          ))}
          {groups.length > 1 && <p className="bs-fine">Groups that do not overlap each other are a real difference; inside a group, the order could be chance.</p>}
          {established[0] && (
            <p className="bs-fine">
              Caveat: {established[0].name}’s sample includes {established[0].establishedAssetPools} pools for established tokens (SOL, USDC, xStocks), which tend to live
              longer than new launches.
            </p>
          )}
        </>,
        gradRows.length ? (
          <>
            <p>Graduation: a Pump.fun token starts on a bonding curve and, if it sells enough, graduates to its own PumpSwap pool. Do graduates live longer?</p>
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
        ),
        <>
          <p>Does a token that starts with deep liquidity live longer?</p>
          <EmptyState title="Starting liquidity isn’t in the data.">
            We only know a pool’s liquidity today, not on the day it launched. The closest thing we can measure is how much traded in the first two days.
          </EmptyState>
        </>,
        cut && cutTop && cutLow ? (
          <>
            <p>By trading in the first two days (launch day and the next), all venues pooled:</p>
            <p>
              <span className="bs-hl">{cutTop.label}</span> kept {fmtPct(cutTop.pct)} at day 30; <span className="bs-hl">{cutLow.label}</span> kept {fmtPct(cutLow.pct)}.{' '}
              {overlaps(cutTop, cutLow) ? (
                <>
                  The intervals overlap, so even this gap is <span className="bs-hl">not distinguishable</span>.
                </>
              ) : (
                'Those two intervals do not overlap.'
              )}
              {midOverlap.length > 0 && ` ${listOf(midOverlap)} ${midOverlap.length > 1 ? 'overlap' : 'overlaps'} the top band, so the middle bands are not distinguishable from it.`}
            </p>
            <p className="bs-fine">Partly built in: a pool that barely traded at launch also has fewer active days to count toward day 30. And each band mixes venues differently.</p>
          </>
        ) : (
          <EmptyState title="The first-days cut isn’t built yet.">This snapshot of the survival data was made before the cut existed; it appears after the next refresh.</EmptyState>
        ),
      ]
    : [labUnavailable(lab)];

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
        if (step === 1 && gradRows.length) return <IntervalChart rows={gradRows} max={axisMax} title="Day 30 still trading: bonding curve vs graduated" />;
        if (step === 2) return <StartingLiquidityArt />;
        if (step >= 3 && cutRows.length) return <IntervalChart rows={cutRows} title="Day 30 still trading, by first-two-days volume" />;
        return <IntervalChart rows={venueRows} title="Day 30 still trading, by venue, with 95% intervals" />;
      }}
      numbers={
        data && (
          <>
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
              <EmptyState title="Not available.">There are no historical reserves; only today’s liquidity is known.</EmptyState>
            </section>
          </>
        )
      }
    />
  );
}

function StartingLiquidityArt() {
  const t = useStoryTheme();
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center' }} aria-hidden>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 28, opacity: 0.9 }}>
        <Organism color={VENUE_COLOR.meteora} size={90} look={1} />
        <svg width="140" height="90" viewBox="0 0 140 90">
          <path d="M6 45 H120" stroke={t.mute} strokeWidth="2" strokeDasharray="4 7" strokeLinecap="round" />
          <path d="M112 36 L124 45 L112 54" stroke={t.mute} strokeWidth="2" fill="none" strokeLinecap="round" />
          <text x="70" y="28" textAnchor="middle" fontSize="13" fontFamily="var(--bs-sans)" style={{ fill: t.faint }}>
            day 0 liquidity: unknown
          </text>
        </svg>
        <Organism color={VENUE_COLOR.meteora} size={90} alive={false} />
      </div>
    </div>
  );
}

// --- 4 · Economy ---------------------------------------------------------------------------------

interface VenueMoney {
  d: DexSurvivalReport;
  vol24: number | undefined;
  vol30: number;
  fee30: number;
  /** 30-day fees ÷ 30-day volume, in percent. */
  rate: number;
  day30: number;
}

function Economy({ lab }: { lab: Resource<ExtinctionLabData> }) {
  const theme = useStoryTheme();
  const data = lab.data;
  const venues = data ? venuesOf(data) : [];
  const money: VenueMoney[] = venues
    .map((d) => {
      const u = d.usage24h;
      const vol30 = u?.protocolVolume30dUsd;
      const fee30 = u?.protocolFees30dUsd;
      if (!vol30 || fee30 === undefined) return null;
      return { d, vol24: u?.protocolVolume24hUsd, vol30, fee30, rate: (fee30 / vol30) * 100, day30: cp(d, 'Day 30')?.survivalRatePct ?? 0 };
    })
    .filter((m): m is VenueMoney => m !== null);
  const totalVol = money.reduce((s, m) => s + m.vol30, 0);
  const totalFee = money.reduce((s, m) => s + m.fee30, 0);
  const pumpSide = money.filter((m) => m.d.dexId === 'pump-fun' || m.d.dexId === 'pumpswap');
  const pumpFeeShare = share(pumpSide.reduce((s, m) => s + m.fee30, 0), totalFee);
  const pumpVolShare = share(pumpSide.reduce((s, m) => s + m.vol30, 0), totalVol);
  const byRate = [...money].sort((a, b) => b.rate - a.rate);
  const bySurvival = [...money].sort((a, b) => a.day30 - b.day30);
  const topTwoFees = byRate.slice(0, 2).map((m) => m.d.dexId);
  const pricedOut = money.length >= 4 && bySurvival.slice(0, 2).every((m) => topTwoFees.includes(m.d.dexId));

  // A year of daily fees per venue, as a 7-day average so the line reads as a trend.
  const series = data?.dailyVenueSeries ?? [];
  const lines: LineSeries[] = venues.map((d) => {
    const pts: Array<{ ts: number; v: number }> = [];
    for (let i = 6; i < series.length; i++) {
      const win = series.slice(i - 6, i + 1).map((p) => p.feesByDex[d.dexId]);
      if (win.some((v) => v === null || v === undefined)) continue;
      pts.push({ ts: Date.parse(`${series[i].date}T00:00:00Z`), v: (win as number[]).reduce((a, b) => a + b, 0) / 7 });
    }
    return { id: d.dexId, label: d.name, color: VENUE_COLOR[d.dexId], points: pts };
  });
  const yearFees = venues
    .map((d) => ({ d, sum: series.reduce((s, p) => s + (p.feesByDex[d.dexId] ?? 0), 0) }))
    .sort((a, b) => b.sum - a.sum);
  const yearTotal = yearFees.reduce((s, x) => s + x.sum, 0);

  const steps: ReactNode[] = !data
    ? [labUnavailable(lab)]
    : money.length === 0
      ? [<EmptyState key="x" title="No venue totals right now.">The protocol-wide volume and fee feed did not answer.</EmptyState>]
      : [
          <>
            <span className="bs-big">{fmtUsd(totalVol)}</span>
            <p>traded across these {money.length} venues in the last 30 days, counting every pool, not only the launches we followed.</p>
          </>,
          <>
            <p>
              Dying tokens still pay to trade. {pumpSide.length === 2 && (
                <>
                  <span className="bs-hl">Pump.fun and PumpSwap</span> earned <span className="bs-hl">{fmtPct(pumpFeeShare)}</span> of the fees on{' '}
                  <span className="bs-hl">{fmtPct(pumpVolShare)}</span> of the volume.
                </>
              )}
            </p>
            <p>
              Each $100 traded paid about <span className="bs-hl">${byRate[0].rate.toFixed(2)}</span> on {byRate[0].d.name} and{' '}
              <span className="bs-hl">${byRate[byRate.length - 1].rate.toFixed(2)}</span> on {byRate[byRate.length - 1].d.name}.
            </p>
            <p className="bs-fine">30-day fees divided by 30-day volume.</p>
          </>,
          lines.some((l) => l.points.length > 1) ? (
            <>
              <p>
                Over the past year the five earned <span className="bs-hl">{fmtUsd(yearTotal)}</span> in fees; <span className="bs-hl">{yearFees[0].d.name}</span> alone earned{' '}
                {fmtUsd(yearFees[0].sum)}.
              </p>
              <p className="bs-fine">Daily fees, 7-day average.</p>
            </>
          ) : (
            <EmptyState title="No daily history right now.">The year of daily fees did not load.</EmptyState>
          ),
          <>
            <p>Put fees beside survival.</p>
            <p>
              {pricedOut
                ? 'The two venues that charge the most per trade kept the fewest launches alive to day 30.'
                : 'Fees and survival do not line up neatly across venues.'}
            </p>
            <p className="bs-fine">Five venues is too few to call this a rule, and each venue hosts different kinds of tokens.</p>
          </>,
        ];

  return (
    <Chapter
      id="economy"
      n={4}
      kicker="Economy"
      question="Who earns while they die?"
      stepKey={!!data && money.length}
      steps={steps}
      graphic={(step) => {
        if (!money.length) return null;
        if (step === 1) return <Bars rows={money.map((m) => ({ id: m.d.dexId, label: m.d.name, value: m.fee30, color: VENUE_COLOR[m.d.dexId], note: `${m.rate.toFixed(2)}%` }))} title="30-day fees by venue" />;
        if (step === 2 && lines.some((l) => l.points.length > 1)) return <LineChart series={lines} title="Daily fees per venue over a year, 7-day average" />;
        if (step === 3) return <FeeSurvivalScatter money={money} paper={theme.paper} mute={theme.mute} line={theme.line} />;
        return <Bars rows={money.map((m) => ({ id: m.d.dexId, label: m.d.name, value: m.vol30, color: VENUE_COLOR[m.d.dexId] }))} title="30-day volume by venue" />;
      }}
      numbers={
        money.length > 0 && (
          <>
            <section>
              <h3>Venue totals</h3>
              <p>Protocol-wide: every pool on each venue, not only the sampled launches.</p>
              <div className="bs-table-wrap">
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>Venue</th>
                      <th>24 h volume</th>
                      <th>30 d volume</th>
                      <th>30 d fees</th>
                      <th>Fee per $100</th>
                      <th>Day 30 survival</th>
                    </tr>
                  </thead>
                  <tbody>
                    {money.map((m) => (
                      <tr key={m.d.dexId}>
                        <td>
                          <i className="bs-swatch" style={{ background: VENUE_COLOR[m.d.dexId] }} />
                          {m.d.name}
                        </td>
                        <td>{m.vol24 === undefined ? '—' : fmtUsd(m.vol24)}</td>
                        <td>{fmtUsd(m.vol30)}</td>
                        <td>{fmtUsd(m.fee30)}</td>
                        <td>${m.rate.toFixed(2)}</td>
                        <td>{fmtPct(m.day30)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            {series.length > 0 && (
              <section>
                <h3>The year</h3>
                <p>
                  {series.length} complete days, {series[0].date} to {series[series.length - 1].date}.
                </p>
                <div className="bs-table-wrap">
                  <table className="bs-table">
                    <thead>
                      <tr>
                        <th>Venue</th>
                        <th>Fees over the year</th>
                      </tr>
                    </thead>
                    <tbody>
                      {yearFees.map((x) => (
                        <tr key={x.d.dexId}>
                          <td>{x.d.name}</td>
                          <td>{fmtUsd(x.sum)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )
      }
    />
  );
}

/** x: day-30 survival, y: fee per $100 traded; one organism per venue. */
function FeeSurvivalScatter({ money, paper, mute, line }: { money: VenueMoney[]; paper: string; mute: string; line: string }) {
  const W = 640;
  const H = 420;
  const P = { l: 56, r: 30, t: 20, b: 56 };
  const xMax = Math.max(10, Math.ceil(Math.max(...money.map((m) => m.day30)) / 10) * 10);
  const yMax = Math.max(0.5, Math.ceil(Math.max(...money.map((m) => m.rate)) * 2) / 2);
  const x = (v: number) => P.l + (v / xMax) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - v / yMax) * (H - P.t - P.b);
  return (
    <svg className="bs-ci" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Fee per $100 traded against day-30 survival, one point per venue">
      <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke={line} />
      <line x1={P.l} x2={P.l} y1={P.t} y2={y(0)} stroke={line} />
      <text x={P.l} y={H - 18}>
        0%
      </text>
      <text x={W - P.r} y={H - 18} textAnchor="end">
        {xMax}% still trading at day 30 →
      </text>
      <text x={P.l - 8} y={y(yMax) + 4} textAnchor="end">
        ${yMax.toFixed(2)}
      </text>
      <text x={P.l - 8} y={y(0) + 4} textAnchor="end">
        $0
      </text>
      <text x={P.l + 6} y={P.t + 4} style={{ fill: mute }}>
        ↑ fee per $100
      </text>
      {money.map((m) => (
        <g key={m.d.dexId} transform={`translate(${x(m.day30)}, ${y(m.rate)})`}>
          <circle r={18} fill={VENUE_COLOR[m.d.dexId]} opacity={0.18} />
          <circle r={9} fill={VENUE_COLOR[m.d.dexId]} />
          <text y={-16} textAnchor="middle" style={{ fill: paper, fontSize: 13 }}>
            {m.d.name}
          </text>
        </g>
      ))}
    </svg>
  );
}
