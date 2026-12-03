// The real-world-asset story (/lab): tokens backed by stocks, treasuries, credit and gold. Deep-blue
// city theme, same styling as the launch story.
//
//   1 Scale     each tokenized asset class against its traditional market, areas to scale
//   2 Solana    what of it lives on Solana: registry counts, protocol TVL, Solana-scoped market cap
//   3 Holders   how many hold them, how concentrated, how much trades
//   4 Clock     tokenized stocks while the NYSE is closed; the one price comparison we can make
//   5 Gold      a year of tokenized gold: ounces against price
//   6 You       the bridge into the launch story
//
// Only real numbers from /api/rwa; what the pipeline does not measure is an empty state.

import type { ReactNode } from 'react';
import type { RwaBiomeData, TradFiScaleItem } from '../../../../shared/types.ts';
import type { AppMode } from '../../components/ModeSwitch.tsx';
import { useRwaData, type Resource } from '../useExtinctionLab.ts';
import { RWA_THEME, useStoryTheme } from './biomeTheme.ts';
import { Bars, EmptyState, LineChart, NightDayLine, ShareBars, fmtInt, fmtPct, fmtUsd, fmtUsd2, type BarRow } from './Charts.tsx';
import { Organism } from './Organism.tsx';
import { Bridge, Chapter, Cover, StoryShell, Unavailable } from './StoryShell.tsx';

const CHAPTERS = [
  { id: 'scale', label: 'Scale' },
  { id: 'solana', label: 'Solana' },
  { id: 'holders', label: 'Holders' },
  { id: 'clock', label: 'Clock' },
  { id: 'gold', label: 'Gold' },
  { id: 'you', label: 'You' },
] as const;

/** One colour per asset class, the same in every chapter. */
const CLASS_COLOR: Record<TradFiScaleItem['id'], string> = {
  stablecoins: '#3fd8c8',
  'private-credit': '#c7b8ff',
  treasuries: '#7aa7ff',
  gold: '#ffc65c',
  equities: '#ff8f7a',
};
const KIND_COLOR = { xstock: CLASS_COLOR.equities, rwa: CLASS_COLOR.treasuries } as const;

const unavailable = (rwa: Resource<RwaBiomeData>) => <Unavailable loading={rwa.loading} error={rwa.error} retry={rwa.retry} what="tokenized asset data" />;
const stockName = (name: string) => name.replace(/ xStock$/i, '');
const fmtOz = (v: number) => (v >= 1e6 ? `${(v / 1e6).toFixed(2)}M oz` : `${Math.round(v / 1e3)}k oz`);
const fmtShare = (p: number) => `${p}%`;
const change = (a: number, b: number) => (a > 0 ? ((b - a) / a) * 100 : 0);

export function RwaStory({ onNavigate, onOtherStory }: { onNavigate: (mode: AppMode) => void; onOtherStory: () => void }) {
  const rwa = useRwaData();
  const scaled = rwa.data?.tradfiScale.reduce((s, t) => s + t.tokenizedUsd, 0);
  return (
    <StoryShell
      theme={RWA_THEME}
      storyName="RWAs"
      chapters={CHAPTERS}
      onNavigate={onNavigate}
      footer={
        <>
          Open data: <a href="/api/rwa.csv">rwa.csv</a>
        </>
      }
    >
      <Cover
        kicker="Tokens backed by real things"
        title="The old world, moving in."
        lede={
          <>
            Some tokens are claims on dollars, treasuries, loans, shares and gold{scaled ? <>: {fmtUsd(scaled)} of them across the classes we track</> : null}. How big
            is that next to the real markets, and how much of it lives on Solana?
          </>
        }
        art={<CoverArt />}
      />
      <Scale rwa={rwa} />
      <OnSolana rwa={rwa} />
      <Holders rwa={rwa} />
      <Clock rwa={rwa} />
      <Gold rwa={rwa} />
      <Bridge
        id="you"
        n={6}
        art={
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 10 }} aria-hidden>
            <Organism color={CLASS_COLOR.equities} size={84} shell look={1} />
            <Organism color="#9945ff" size={54} alive={false} />
            <Organism color="#14f195" size={62} look={-1} />
          </div>
        }
        question="And the tokens with nothing behind them?"
        lede="Thousands of new tokens launch on Solana every day with no asset behind them. Follow a sample of them from birth to day 30, and see which ones live."
        cta="Read the launch story"
        onCta={onOtherStory}
        alt={{ label: 'Or open my Wallet Wrapped', onClick: () => onNavigate('wallet') }}
      />
    </StoryShell>
  );
}

function CoverArt() {
  const row = [
    { c: CLASS_COLOR.treasuries, s: 48, look: 1 },
    { c: CLASS_COLOR.gold, s: 76, look: 0.5 },
    { c: CLASS_COLOR.stablecoins, s: 104, look: 0 },
    { c: CLASS_COLOR.equities, s: 70, look: -0.5 },
    { c: CLASS_COLOR['private-credit'], s: 46, look: -1 },
  ];
  return (
    <div aria-hidden style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 8, height: 150, marginBottom: 28 }}>
      <div style={{ position: 'absolute', left: '10%', right: '10%', bottom: -6, height: 40, borderRadius: '50%', background: 'radial-gradient(closest-side, rgba(255,198,92,0.28), transparent)' }} />
      {row.map((o, i) => (
        <Organism key={i} color={o.c} size={o.s} shell look={o.look} />
      ))}
    </div>
  );
}

// --- 1 · Scale -----------------------------------------------------------------------------------

function Scale({ rwa }: { rwa: Resource<RwaBiomeData> }) {
  const classes = [...(rwa.data?.tradfiScale ?? [])].sort((a, b) => b.sharePct - a.sharePct);
  const steps: ReactNode[] = classes.length
    ? classes.map((t, i) => (
        <>
          <span className="bs-kicker" style={{ color: CLASS_COLOR[t.id] }}>
            {t.label}
          </span>
          <span className="bs-big">{fmtUsd(t.tokenizedUsd)}</span>
          <p>
            {i === 0 ? 'is the biggest slice: ' : ''}
            <span className="bs-hl">{fmtShare(t.sharePct)}</span> of the {/^[A-Z][a-z]/.test(t.tradfiLabel) ? t.tradfiLabel.charAt(0).toLowerCase() + t.tradfiLabel.slice(1) : t.tradfiLabel} ({fmtUsd(t.tradfiUsd)}).
          </p>
          {i === classes.length - 1 && <p className="bs-fine">The real market is still about {fmtInt(t.headroomMultiple)} times bigger.</p>}
        </>
      ))
    : [unavailable(rwa)];
  return (
    <Chapter
      id="scale"
      n={1}
      kicker="Scale"
      question="How big is the tokenized world next to the real one?"
      stepKey={classes.length}
      steps={steps}
      graphic={(step) => {
        const t = classes[Math.min(step, classes.length - 1)];
        return t ? <ScaleArt item={t} /> : null;
      }}
      numbers={
        classes.length > 0 && (
          <section>
            <h3>Tokenized vs traditional markets</h3>
            <p>Tokenized side: all chains, not only Solana. “Turnover” is a day’s trading as a share of the tokenized total.</p>
            <div className="bs-table-wrap">
              <table className="bs-table">
                <thead>
                  <tr>
                    <th>Asset class</th>
                    <th>Tokenized</th>
                    <th>Traditional market</th>
                    <th>Share</th>
                    <th>Daily turnover</th>
                    <th>Benchmark source</th>
                  </tr>
                </thead>
                <tbody>
                  {classes.map((t) => (
                    <tr key={t.id}>
                      <td>
                        <i className="bs-swatch" style={{ background: CLASS_COLOR[t.id] }} />
                        {t.label}
                      </td>
                      <td>{fmtUsd(t.tokenizedUsd)}</td>
                      <td>{fmtUsd(t.tradfiUsd)}</td>
                      <td>{fmtShare(t.sharePct)}</td>
                      <td>{t.dailyTurnoverPct === undefined ? '—' : `${t.dailyTurnoverPct}%`}</td>
                      <td style={{ fontFamily: 'var(--bs-sans)' }}>{t.sourceCitation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      }
    />
  );
}

/**
 * Area to scale: the big disc is the traditional market, the small one the tokenized share, nested
 * at the disc's lower edge. Labels sit outside both rings so nothing crosses a line.
 */
function ScaleArt({ item }: { item: TradFiScaleItem }) {
  const t = useStoryTheme();
  const R = 170;
  const cy = 250;
  const r = Math.max(1.2, R * Math.sqrt(item.sharePct / 100));
  const c = CLASS_COLOR[item.id];
  const sy = cy + R - r - 14;
  const name = item.label.toLowerCase().startsWith('tokenized') ? item.label : `${item.label} (tokenized dollars)`;
  return (
    <svg className="bs-ci" viewBox="0 0 560 470" role="img" aria-label={`${name}: ${item.sharePct}% of the ${item.tradfiLabel}`}>
      <defs>
        <radialGradient id="bs-scale" cx="40%" cy="30%" r="80%">
          <stop offset="0" stopColor={t.space1} />
          <stop offset="1" stopColor={t.space0} />
        </radialGradient>
      </defs>
      <text x="280" y="34" textAnchor="middle" style={{ fill: t.mute, fontSize: 15 }}>
        {item.tradfiLabel} · {fmtUsd(item.tradfiUsd)}
      </text>
      <circle className="bs-pop" cx="280" cy={cy} r={R} fill="url(#bs-scale)" stroke={t.line} strokeWidth={1.5} />
      <g key={item.id}>
        <circle className="bs-pop" cx="280" cy={sy} r={r + 8} fill={c} opacity="0.2" style={{ animationDelay: '0.5s' }} />
        <circle className="bs-pop" cx="280" cy={sy} r={r} fill={c} style={{ animationDelay: '0.5s' }} />
        <path d={`M${280 + r + 4} ${sy} H 470`} stroke={c} strokeWidth="1.2" strokeDasharray="3 4" />
        <text x="476" y={sy - 6} style={{ fill: c, fontSize: 15, fontFamily: 'var(--bs-mono)' }}>
          {fmtShare(item.sharePct)}
        </text>
        <text x="476" y={sy + 14} style={{ fill: t.paper, fontSize: 13 }}>
          tokenized
        </text>
      </g>
      <text x="280" y="460" textAnchor="middle" style={{ fill: t.faint, fontSize: 12 }}>
        areas to scale
      </text>
    </svg>
  );
}

// --- 2 · On Solana -------------------------------------------------------------------------------

function OnSolana({ rwa }: { rwa: Resource<RwaBiomeData> }) {
  const t = useStoryTheme();
  const data = rwa.data;
  const cat = data?.solanaCatalog;
  const protocols = data?.solanaProtocols ?? [];
  const tvl = data?.totalSolanaRwaTvlUsd;
  const countRows: BarRow[] = cat
    ? [
        { id: 'treasuries', label: 'Treasuries', value: cat.countsByBucket.treasuries, color: CLASS_COLOR.treasuries },
        { id: 'stocks', label: 'Stocks', value: cat.countsByBucket.stocks, color: CLASS_COLOR.equities },
        { id: 'credit', label: 'Credit & funds', value: cat.countsByBucket.creditFunds, color: CLASS_COLOR['private-credit'] },
        { id: 'gold', label: 'Gold', value: cat.countsByBucket.gold, color: CLASS_COLOR.gold },
      ].sort((a, b) => b.value - a.value)
    : [];
  const protoRows: BarRow[] = protocols.slice(0, 6).map((p, i) => ({ id: p.slug, label: p.name, value: p.solanaTvlUsd, color: t.accents[i % t.accents.length] }));
  const topTwo = protocols.slice(0, 2);
  const topTwoShare = tvl ? (topTwo.reduce((s, p) => s + p.solanaTvlUsd, 0) / tvl) * 100 : 0;

  const steps: ReactNode[] = data
    ? [
        cat ? (
          <>
            <span className="bs-big">{fmtInt(cat.totalCount)}</span>
            <p>
              real-world-asset tokens are registered on Solana, most of them tokenized treasuries ({fmtInt(cat.countsByBucket.treasuries)}) and stocks (
              {fmtInt(cat.countsByBucket.stocks)}).
            </p>
          </>
        ) : (
          <EmptyState title="No Solana registry right now.">The list of Solana real-world-asset tokens did not load.</EmptyState>
        ),
        tvl && protocols.length ? (
          <>
            <span className="bs-big">{fmtUsd(tvl)}</span>
            <p>is locked in real-world-asset protocols on Solana.</p>
            {topTwo.length === 2 && (
              <p>
                Two of them, <span className="bs-hl">{topTwo[0].name}</span> and <span className="bs-hl">{topTwo[1].name}</span>, hold{' '}
                <span className="bs-hl">{fmtPct(topTwoShare)}</span> of it.
              </p>
            )}
            <p className="bs-fine">Protocols with at least $100k on Solana.</p>
          </>
        ) : (
          <EmptyState title="No protocol totals right now.">The protocol TVL feed did not answer.</EmptyState>
        ),
        cat?.solanaMarketCapTotalUsd ? (
          <>
            <p>Counting the tokens themselves rather than the protocols:</p>
            <span className="bs-big">{fmtUsd(cat.solanaMarketCapTotalUsd)}</span>
            <p>
              of market cap sits on Solana, across the {fmtInt(cat.solanaScopedCount ?? 0)} tokens whose Solana supply we could measure.
            </p>
            <p className="bs-fine">Tokens minted on Solana only; the same assets on other chains are not counted.</p>
          </>
        ) : (
          <EmptyState title="No Solana-only market cap.">The Solana supply of these tokens could not be measured, and the all-chain figure would overstate it.</EmptyState>
        ),
      ]
    : [unavailable(rwa)];

  return (
    <Chapter
      id="solana"
      n={2}
      kicker="On Solana"
      question="How much of it lives on Solana?"
      stepKey={!!data}
      steps={steps}
      graphic={(step) => {
        if (!data) return null;
        if (step === 1 && protoRows.length) return <Bars rows={protoRows} title="Real-world-asset protocols on Solana, by value locked" log />;
        if (step === 2 && cat?.solanaMarketCapTotalUsd) return <SolanaShareArt solanaUsd={cat.solanaMarketCapTotalUsd} classes={data.tradfiScale} />;
        return countRows.length ? <Bars rows={countRows} title="Real-world-asset tokens registered on Solana" format={fmtInt} /> : null;
      }}
      numbers={
        data && (
          <>
            {protocols.length > 0 && (
              <section>
                <h3>Protocols on Solana</h3>
                <p>Value locked on Solana, and what share of each protocol’s total that is.</p>
                <div className="bs-table-wrap">
                  <table className="bs-table">
                    <thead>
                      <tr>
                        <th>Protocol</th>
                        <th>On Solana</th>
                        <th>All chains</th>
                        <th>Solana share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {protocols.map((p) => (
                        <tr key={p.slug}>
                          <td>{p.name}</td>
                          <td>{fmtUsd(p.solanaTvlUsd)}</td>
                          <td>{fmtUsd(p.totalTvlUsd)}</td>
                          <td>{p.solanaSharePct}%</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
            {cat && (
              <section>
                <h3>Largest registered tokens</h3>
                <p>{cat.note}</p>
                <div className="bs-table-wrap">
                  <table className="bs-table">
                    <thead>
                      <tr>
                        <th>Token</th>
                        <th>Kind</th>
                        <th>Market cap</th>
                        <th>Measured on</th>
                        <th>24 h volume</th>
                      </tr>
                    </thead>
                    <tbody>
                      {cat.items.slice(0, 15).map((it) => (
                        <tr key={it.id}>
                          <td>{it.symbol}</td>
                          <td style={{ fontFamily: 'var(--bs-sans)' }}>{it.bucket}</td>
                          <td>{fmtUsd(it.marketCapUsd)}</td>
                          <td>{it.marketCapScope === 'solana' ? 'Solana' : 'all chains'}</td>
                          <td>{fmtUsd(it.solanaVolume24hUsd ?? it.volume24hUsd)}</td>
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

/** Solana-scoped market cap nested in the all-chain tokenized total (stablecoins left out), areas to scale. */
function SolanaShareArt({ solanaUsd, classes }: { solanaUsd: number; classes: TradFiScaleItem[] }) {
  const t = useStoryTheme();
  const allChains = classes.filter((c) => c.id !== 'stablecoins').reduce((s, c) => s + c.tokenizedUsd, 0);
  if (!(allChains > solanaUsd)) return null;
  const R = 170;
  const cy = 250;
  const r = R * Math.sqrt(solanaUsd / allChains);
  const sy = cy + R - r - 14;
  const inside = r > 46;
  return (
    <svg className="bs-ci" viewBox="0 0 560 470" role="img" aria-label={`On Solana ${fmtUsd(solanaUsd)} of ${fmtUsd(allChains)} tokenized assets on all chains`}>
      <text x="280" y="34" textAnchor="middle" style={{ fill: t.mute, fontSize: 15 }}>
        Tokenized assets on all chains, stablecoins aside · {fmtUsd(allChains)}
      </text>
      <circle className="bs-pop" cx="280" cy={cy} r={R} fill={t.space1} stroke={t.line} strokeWidth={1.5} />
      <circle className="bs-pop" cx="280" cy={sy} r={r + 8} fill={t.accentB} opacity="0.2" style={{ animationDelay: '0.5s' }} />
      <circle className="bs-pop" cx="280" cy={sy} r={r} fill={t.accentB} style={{ animationDelay: '0.5s' }} />
      {inside ? (
        <>
          <text x="280" y={sy - 4} textAnchor="middle" style={{ fill: t.space0, fontSize: 13, fontWeight: 600 }}>
            on Solana
          </text>
          <text x="280" y={sy + 18} textAnchor="middle" style={{ fill: t.space0, fontSize: 18, fontWeight: 700 }}>
            {fmtUsd(solanaUsd)}
          </text>
        </>
      ) : (
        <text x={280 + r + 12} y={sy + 5} style={{ fill: t.paper, fontSize: 14 }}>
          on Solana {fmtUsd(solanaUsd)}
        </text>
      )}
      <text x="280" y="460" textAnchor="middle" style={{ fill: t.faint, fontSize: 12 }}>
        areas to scale
      </text>
    </svg>
  );
}

// --- 3 · Holders ---------------------------------------------------------------------------------

function Holders({ rwa }: { rwa: Resource<RwaBiomeData> }) {
  const data = rwa.data;
  const assets = data?.solanaAssets ?? [];
  const held = assets.filter((a) => a.holdersCount !== null).sort((a, b) => (b.holdersCount ?? 0) - (a.holdersCount ?? 0));
  const conc = assets.filter((a) => a.top10Pct !== null).sort((a, b) => (b.top10Pct ?? 0) - (a.top10Pct ?? 0));
  const traded = [...assets].sort((a, b) => b.dexVolume24hUsd - a.dexVolume24hUsd);
  const top = held[0];
  const minTop10 = conc.length ? Math.min(...conc.map((a) => a.top10Pct ?? 100)) : null;

  const steps: ReactNode[] = !data
    ? [unavailable(rwa)]
    : assets.length === 0
      ? [<EmptyState key="x" title="No assets right now.">The largest Solana tokenized assets did not load.</EmptyState>]
      : [
          top ? (
            <>
              <p>The largest tokenized assets on Solana, by holders:</p>
              <p>
                <span className="bs-hl">{top.symbol}</span>
                {top.kind === 'xstock' ? ` (${stockName(top.name)})` : ''} has <span className="bs-hl">{fmtInt(top.holdersCount ?? 0)}</span> holders
                {held[1] ? (
                  <>
                    ; the next, {held[1].symbol}, has {fmtInt(held[1].holdersCount ?? 0)}
                  </>
                ) : null}
                .
              </p>
            </>
          ) : (
            <EmptyState title="Holder counts aren’t indexed yet.">None of these tokens has holder data right now.</EmptyState>
          ),
          conc.length && minTop10 !== null ? (
            <>
              <p>
                But a few wallets hold most of each. The top 10 holders own at least <span className="bs-hl">{fmtPct(minTop10)}</span> of every one of these tokens, and{' '}
                <span className="bs-hl">{fmtPct(conc[0].top10Pct ?? 0)}</span> of {conc[0].symbol}.
              </p>
              <p className="bs-fine">Those wallets include issuers, custodians and pools, not only people.</p>
            </>
          ) : (
            <EmptyState title="No concentration data.">Top-holder shares are not indexed for these tokens.</EmptyState>
          ),
          <>
            <p>
              In the last 24 hours <span className="bs-hl">{traded[0].symbol}</span> traded {fmtUsd(traded[0].dexVolume24hUsd)} on Solana, from{' '}
              {fmtInt(traded[0].uniqueTraders24h)} traders.
            </p>
            <p className="bs-fine">Traders are counted per pool, so a wallet in two pools counts twice.</p>
          </>,
        ];

  return (
    <Chapter
      id="holders"
      n={3}
      kicker="Holders"
      question="Who holds them?"
      stepKey={!!data}
      steps={steps}
      graphic={(step) => {
        if (!assets.length) return null;
        if (step === 1 && conc.length)
          return (
            <Bars
              rows={conc.map((a) => ({ id: a.coinId, label: a.symbol, value: a.top10Pct ?? 0, color: KIND_COLOR[a.kind] }))}
              title="Share owned by the top 10 holders"
              format={(v) => fmtPct(v)}
            />
          );
        if (step === 2) return <Bars rows={traded.map((a) => ({ id: a.coinId, label: a.symbol, value: a.dexVolume24hUsd, color: KIND_COLOR[a.kind] }))} title="24-hour volume on Solana" log />;
        return held.length ? <Bars rows={held.map((a) => ({ id: a.coinId, label: a.symbol, value: a.holdersCount ?? 0, color: KIND_COLOR[a.kind] }))} title="Holders on Solana" format={fmtInt} /> : null;
      }}
      numbers={
        assets.length > 0 && (
          <section>
            <h3>Tokenized assets on Solana</h3>
            <div className="bs-table-wrap">
              <table className="bs-table">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Market cap</th>
                    <th>Holders</th>
                    <th>Top 10 own</th>
                    <th>Solana liquidity</th>
                    <th>24 h volume</th>
                    <th>24 h traders</th>
                  </tr>
                </thead>
                <tbody>
                  {assets.map((a) => (
                    <tr key={a.coinId}>
                      <td>
                        <i className="bs-swatch" style={{ background: KIND_COLOR[a.kind] }} />
                        {a.symbol} <span className="bs-ci-cell">{a.kind === 'xstock' ? 'stock' : 'RWA'}</span>
                      </td>
                      <td>{fmtUsd(a.marketCapUsd)}</td>
                      <td>{a.holdersCount === null ? '—' : fmtInt(a.holdersCount)}</td>
                      <td>{a.top10Pct === null ? '—' : fmtPct(a.top10Pct)}</td>
                      <td>{fmtUsd(a.dexLiquidityUsd)}</td>
                      <td>{fmtUsd(a.dexVolume24hUsd)}</td>
                      <td>{fmtInt(a.uniqueTraders24h)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>Liquidity, volume and traders sum each token’s top Solana pools.</p>
          </section>
        )
      }
    />
  );
}

// --- 4 · Clock -----------------------------------------------------------------------------------

function Clock({ rwa }: { rwa: Resource<RwaBiomeData> }) {
  const t = useStoryTheme();
  const data = rwa.data;
  const off = data?.offHours ?? [];
  const lead = off[0];
  const spread = data?.spotSpread;
  const below = off.filter((o) => o.offHoursMoveSharePct < o.offHoursTimeSharePct).length;

  const steps: ReactNode[] = !data
    ? [unavailable(rwa)]
    : !lead
      ? [<EmptyState key="x" title="No hourly prices right now.">The hourly prices of tokenized stocks did not load.</EmptyState>]
      : [
          <>
            <p>A tokenized stock trades on Solana around the clock. The stock exchange does not.</p>
            <p>
              Over the last 7 days the NYSE was closed <span className="bs-hl">{fmtPct(lead.offHoursTimeSharePct)}</span> of the hours. {lead.symbol} (
              {stockName(lead.name)}) kept moving the whole time.
            </p>
          </>,
          <>
            <p>
              {lead.symbol} made <span className="bs-hl">{fmtPct(lead.offHoursMoveSharePct)}</span> of its price movement while the NYSE was closed
              {lead.offHoursVolumeSharePct !== undefined ? (
                <>
                  , and <span className="bs-hl">{fmtPct(lead.offHoursVolumeSharePct)}</span> of its Solana volume
                </>
              ) : null}
              .
            </p>
            <p>
              {below === off.length
                ? 'For every stock here that is less than the closed share of time: quieter hours, but far from asleep.'
                : below === 0
                  ? 'For every stock here that is more than the closed share of time.'
                  : `${below} of ${off.length} moved less than the closed share of time.`}
            </p>
          </>,
          <>
            <p>Does the token track the real share?</p>
            <EmptyState title="We can’t compare with the exchange price.">There is no stock-exchange quote in our data, so a token-versus-stock chart would be invented.</EmptyState>
            {spread ? (
              <p style={{ marginTop: 12 }}>
                What we can compare: {spread.symbol} on Solana at <span className="bs-hl">{fmtUsd2(spread.onchainPriceUsd)}</span> against {fmtUsd2(spread.referencePriceUsd)}{' '}
                across all venues where the token trades, a <span className="bs-hl">{Math.abs(spread.spreadPct).toFixed(2)}%</span>{' '}
                {spread.spreadPct >= 0 ? 'premium' : 'discount'}.
              </p>
            ) : null}
          </>,
        ];

  return (
    <Chapter
      id="clock"
      n={4}
      kicker="Clock"
      question="What happens when Wall Street sleeps?"
      stepKey={!!lead}
      steps={steps}
      graphic={(step) => {
        if (!lead) return null;
        if (step === 1)
          return (
            <ShareBars
              rows={off.map((o) => ({ id: o.coinId, label: o.symbol, value: o.offHoursMoveSharePct, tick: o.offHoursTimeSharePct, color: t.accentA }))}
              title="Share of price movement while the NYSE was closed, last 7 days"
              barLabel="price movement while closed"
              tickLabel="share of hours closed"
            />
          );
        if (step === 2 && spread) return <SpreadArt symbol={spread.symbol} spread={spread.spreadPct} />;
        return <NightDayLine points={lead.hourlyPoints} title={`${lead.symbol} hourly price over the last 7 days, NYSE hours shaded`} />;
      }}
      numbers={
        off.length > 0 && (
          <>
            <section>
              <h3>While the NYSE is closed, last 7 days</h3>
              <div className="bs-table-wrap">
                <table className="bs-table">
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Hours closed</th>
                      <th>Price movement then</th>
                      <th>Volume then</th>
                      <th>Biggest closed-hours move</th>
                      <th>7 d volume</th>
                    </tr>
                  </thead>
                  <tbody>
                    {off.map((o) => (
                      <tr key={o.coinId}>
                        <td>{o.symbol}</td>
                        <td>{fmtPct(o.offHoursTimeSharePct)}</td>
                        <td>{fmtPct(o.offHoursMoveSharePct)}</td>
                        <td>{o.offHoursVolumeSharePct === undefined ? '—' : fmtPct(o.offHoursVolumeSharePct)}</td>
                        <td>
                          {o.biggestOffHoursMovePct >= 0 ? '+' : '−'}
                          {Math.abs(o.biggestOffHoursMovePct).toFixed(2)}%
                        </td>
                        <td>{o.totalVolume7dUsd === undefined ? '—' : fmtUsd(o.totalVolume7dUsd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p>Price movement is the sum of absolute hourly returns. Volume is from each token’s top Solana pool.</p>
            </section>
            <section>
              <h3>Against the underlying stock</h3>
              <EmptyState title="Not supported by the data.">There is no exchange quote for the underlying shares. The spread is against the token’s own cross-venue price.</EmptyState>
            </section>
            {data && (
              <section>
                <h3>Method</h3>
                <p>{data.method}</p>
              </section>
            )}
          </>
        )
      }
    />
  );
}

function SpreadArt({ symbol, spread }: { symbol: string; spread: number }) {
  const t = useStoryTheme();
  return (
    <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }} aria-hidden>
      <div>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 12 }}>
          <Organism color={CLASS_COLOR.equities} size={110} shell look={1} />
          <Organism color={CLASS_COLOR.equities} size={110} shell look={-1} breathe={false} />
        </div>
        <p style={{ margin: '18px 0 0', color: t.mute }}>{symbol} on Solana vs everywhere it trades</p>
        <p className="bs-big" style={{ marginTop: 6 }}>
          {spread >= 0 ? '+' : '−'}
          {Math.abs(spread).toFixed(2)}%
        </p>
      </div>
    </div>
  );
}

// --- 5 · Gold ------------------------------------------------------------------------------------

function Gold({ rwa }: { rwa: Resource<RwaBiomeData> }) {
  const data = rwa.data;
  const hist = data?.goldHistory365d ?? data?.goldHistory90d ?? [];
  const oz = hist.filter((p) => p.impliedSupplyOz !== undefined);
  const priced = hist.filter((p) => p.priceUsd !== undefined);
  const first = hist[0];
  const last = hist[hist.length - 1];
  const ozChange = oz.length > 1 ? change(oz[0].impliedSupplyOz!, oz[oz.length - 1].impliedSupplyOz!) : null;
  const priceChange = priced.length > 1 ? change(priced[0].priceUsd!, priced[priced.length - 1].priceUsd!) : null;
  const capChange = first && last ? change(first.marketCapUsd, last.marketCapUsd) : null;
  const days = hist.length;
  const sign = (v: number) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(0)}%`;
  const ts = (d: string) => Date.parse(`${d}T00:00:00Z`);

  const steps: ReactNode[] = !data
    ? [unavailable(rwa)]
    : days < 2
      ? [<EmptyState key="x" title="No gold history right now.">The daily tokenized-gold series did not load.</EmptyState>]
      : [
          <>
            <span className="bs-big">{fmtUsd(last.marketCapUsd)}</span>
            <p>
              of gold is tokenized today, {capChange !== null && <>{sign(capChange)} over the last {days} days.</>}
            </p>
          </>,
          ozChange !== null && priceChange !== null ? (
            <>
              <p>Is that more gold, or just a higher price?</p>
              <p>
                The price of an ounce moved <span className="bs-hl">{sign(priceChange)}</span>. The ounces behind the tokens moved{' '}
                <span className="bs-hl">{sign(ozChange)}</span>, to about {fmtOz(oz[oz.length - 1].impliedSupplyOz!)}.
              </p>
              <p>
                {ozChange > 0 && priceChange < 0
                  ? 'More gold was tokenized even as its price fell.'
                  : ozChange > priceChange
                    ? 'Most of the growth is new gold, not price.'
                    : 'Most of the change is price, not new gold.'}
              </p>
              <p className="bs-fine">Ounces are market cap divided by price.</p>
            </>
          ) : (
            <EmptyState title="No price series.">Without a daily price, we can’t tell new gold from a price move.</EmptyState>
          ),
        ];

  return (
    <Chapter
      id="gold"
      n={5}
      kicker="Gold"
      question="Is more gold moving onchain?"
      stepKey={days}
      steps={steps}
      graphic={(step) => {
        if (days < 2) return null;
        if (step >= 1 && oz.length > 1)
          return (
            <LineChart
              series={[{ id: 'oz', label: 'Ounces behind tokenized gold', color: CLASS_COLOR.gold, points: oz.map((p) => ({ ts: ts(p.date), v: p.impliedSupplyOz! })) }]}
              title="Troy ounces behind tokenized gold, daily"
              format={fmtOz}
            />
          );
        return (
          <LineChart
            series={[{ id: 'cap', label: 'Tokenized gold market cap', color: CLASS_COLOR.gold, points: hist.map((p) => ({ ts: ts(p.date), v: p.marketCapUsd })) }]}
            title="Tokenized gold market cap, daily"
          />
        );
      }}
      numbers={
        days > 1 && (
          <section>
            <h3>Tokenized gold, monthly</h3>
            <p>
              Daily closes {first.date} to {last.date}, all chains; every 30th day shown.
            </p>
            <div className="bs-table-wrap">
              <table className="bs-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Market cap</th>
                    <th>Price per ounce</th>
                    <th>Ounces</th>
                  </tr>
                </thead>
                <tbody>
                  {hist
                    .filter((_, i) => (hist.length - 1 - i) % 30 === 0)
                    .map((p) => (
                      <tr key={p.date}>
                        <td>{p.date}</td>
                        <td>{fmtUsd(p.marketCapUsd)}</td>
                        <td>{p.priceUsd === undefined ? '—' : fmtUsd2(p.priceUsd)}</td>
                        <td>{p.impliedSupplyOz === undefined ? '—' : fmtInt(p.impliedSupplyOz)}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        )
      }
    />
  );
}
