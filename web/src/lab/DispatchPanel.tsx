// The Weekly Data Brief: a deterministic note assembled server-side from computed CoinGecko facts,
// led by the DEX fee-share finding and its ready-to-copy X thread.

import { useState } from 'react';
import type { ExtinctionLabData, FieldDispatchData, OffHoursAsset, RwaBiomeData } from '../../../shared/types.ts';
import type { Resource } from './useExtinctionLab.ts';
import { numberedThread, useCopy } from './share.ts';
import { Attribution } from '../components/Attribution.tsx';
import { ChartTip, FONT, INK, METRIC, useChartSize } from './chartKit.tsx';
import { dexWindow, economicsHeadline, fmtUsdAxis, fmtUsdShort, humanDates, rankBy30d } from './labData.ts';

import { TimeChart } from './TimeChart.tsx';
import { activateOnKey } from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);

/** The dispatch as it reads inside the Lab's drawer (the drawer carries the title). */
export function DispatchPanel({ dispatch, lab, rwa }: { dispatch: Resource<FieldDispatchData>; lab?: Resource<ExtinctionLabData>; rwa?: Resource<RwaBiomeData> }) {
  const { copied, failed, copy } = useCopy();
  const d = dispatch.data;

  return (
    <section id="dispatch" className="lab-dispatch" aria-labelledby="lab-dispatch-title">
      {!d ? (
        dispatch.loading ? (
          <p className="lab-muted" role="status">
            Writing this week’s data brief…
          </p>
        ) : (
          <div className="lab-inline-error" role="alert">
            <p>{dispatch.error ?? 'The data brief is not ready yet.'}</p>
            <button type="button" className="origins-pill origins-pill-sm" onClick={dispatch.retry}>
              Try again
            </button>
          </div>
        )
      ) : (
        <DispatchBody d={d} lab={lab?.data ?? null} rwa={rwa?.data ?? null} copied={copied} failed={failed} copy={copy} />
      )}
    </section>
  );
}

function DispatchBody({
  d,
  lab,
  rwa,
  copied,
  failed,
  copy,
}: {
  d: FieldDispatchData;
  lab: ExtinctionLabData | null;
  rwa: RwaBiomeData | null;
  copied: string | null;
  failed: string | null;
  copy: (key: string, text: string) => void;
}) {
  const thread = numberedThread(d.xThread).map(humanDates);
  const lead = rwa?.offHours[0];
  return (
    <>
      <h2 id="lab-dispatch-title" className="lab-dispatch-headline">
        {lab ? economicsHeadline(lab) : d.headline}
      </h2>
      {lab && <ShareMini lab={lab} asOf={d.generatedAt} />}
      <button type="button" className="origins-btn origins-btn-primary lab-btn lab-dispatch-copy" onClick={() => copy('thread', thread.join('\n\n'))}>
        {copied === 'thread' ? 'Copied!' : failed === 'thread' ? 'Copy blocked' : 'Copy X thread'}
      </button>
      <details className="lab-dispatch-breakdown">
        <summary>Full breakdown &amp; exports</summary>
        {lead && <SessionMini a={lead} />}
        <p className="lab-dispatch-summary">{humanDates(d.summaryParagraph)}</p>
        <ul className="lab-dispatch-bullets">
          {d.bullets.map((raw) => {
            const b = humanDates(raw);
            const [head, ...rest] = b.split(': ');
            return (
              <li key={raw}>
                {rest.length ? (
                  <>
                    <strong>{head}:</strong> {rest.join(': ')}
                  </>
                ) : (
                  b
                )}
              </li>
            );
          })}
        </ul>

        <div className="lab-dispatch-downloads">
          <a className="origins-pill origins-pill-sm" href="/api/dex-economics.csv" download>
            DEX economics CSV
          </a>
          <a className="origins-pill origins-pill-sm" href="/api/survival.csv" download>
            Survival CSV
          </a>
          <a className="origins-pill origins-pill-sm" href="/api/rwa.csv" download>
            RWA CSV
          </a>
          <a className="origins-pill origins-pill-sm" href="/api/world.json" download>
            World JSON
          </a>
        </div>
        <p className="lab-footnote">
          <Attribution variant="footer" />
        </p>
      </details>
    </>
  );
}

/** Each venue's share of the five venues' 30-day volume (blue) beside its share of their fees (amber). */
function ShareMini({ lab, asOf }: { lab: ExtinctionLabData; asOf: string }) {
  const [hot, setHot] = useState<string | null>(null);
  const [ref, w] = useChartSize<HTMLDivElement>();
  const rows = rankBy30d(lab).map((x) => ({ x, ...dexWindow(x, '30d') }));
  const tv = rows.reduce((s, r) => s + (r.vol ?? 0), 0);
  const tf = rows.reduce((s, r) => s + (r.fees ?? 0), 0);
  if (!tv || !tf) return null;
  const share = rows.map((r) => ({ name: r.x.name, v: ((r.vol ?? 0) / tv) * 100, f: ((r.fees ?? 0) / tf) * 100 }));
  const top = Math.max(...share.map((s) => Math.max(s.v, s.f)));
  const labW = 74;
  const rowH = 44;
  const H = share.length * rowH;
  const active = share.find((s) => s.name === hot);
  const bar = (p: number) => Math.max(1, (p / top) * (w - labW - 40));
  return (
    <figure className="lab-brief-chart">
      <figcaption>
        <span>30 days through {humanDates(asOf.slice(0, 10))} UTC</span>
        <span><i style={{ background: METRIC.volume }} /> Volume share <i style={{ background: METRIC.fees }} /> Fee share</span>
      </figcaption>
      <div ref={ref}>
        {w > 0 && (
          <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} fontFamily={FONT} role="group" aria-label="Volume and fee share by venue">
            {share.map((s, k) => {
              const y = k * rowH + 10;
              return (
                <g key={s.name} role="button" tabIndex={0} aria-label={`${s.name}, ${s.v.toFixed(1)}% of volume, ${s.f.toFixed(1)}% of fees`}
                  onFocus={() => setHot(s.name)} onBlur={() => setHot(null)} onPointerEnter={() => setHot(s.name)} onPointerLeave={() => setHot(null)}
                  onClick={() => setHot(s.name)} onKeyDown={activateOnKey(() => setHot(s.name))}>
                  <rect x={0} y={k * rowH} width={w} height={rowH} rx={4} fill={hot === s.name ? 'rgba(255,255,255,.06)' : 'transparent'} />
                  <text x={0} y={y + 13} fontSize={12} fontWeight={600} fill={INK.text}>
                    {s.name}
                  </text>
                  <rect x={labW} y={y + 2} width={f1(bar(s.v))} height={8} rx={2} fill={METRIC.volume} />
                  <rect x={labW} y={y + 12} width={f1(bar(s.f))} height={8} rx={2} fill={METRIC.fees} />
                  <text x={f1(labW + bar(s.v) + 4)} y={y + 10} fontSize={10} fill={INK.axis}>
                    {Math.round(s.v)}%
                  </text>
                  <text x={f1(labW + bar(s.f) + 4)} y={y + 20} fontSize={10} fill={INK.axis}>
                    {Math.round(s.f)}%
                  </text>
                </g>
              );
            })}
          </svg>
        )}
        {active && <ChartTip title={active.name} side="r" rows={[
          { name: 'Volume share', value: `${active.v.toFixed(1)}%` },
          { name: 'Fee share', value: `${active.f.toFixed(1)}%` },
        ]} />}
      </div>
    </figure>
  );
}

/** A week of hourly onchain volume for the lead xStock, amber while the NYSE was open, blue while it was shut. */
function SessionMini({ a }: { a: OffHoursAsset }) {
  const pts = a.hourlyPoints;
  if (!pts.some((p) => (p.volumeUsd ?? 0) > 0)) return null;
  return (
    <figure className="lab-brief-chart">
      <figcaption>
        ${a.symbol} top-pool hourly volume · <i style={{ background: '#d28e05' }} /> NYSE open <i style={{ background: '#338ced' }} /> closed
      </figcaption>
      <TimeChart
        ts={pts.map((p) => p.ts)}
        series={[
          { id: 'open', name: 'NYSE open', color: '#d28e05', values: pts.map((p) => p.nyseOpen ? p.volumeUsd ?? null : null) },
          { id: 'closed', name: 'NYSE closed', color: '#338ced', values: pts.map((p) => !p.nyseOpen ? p.volumeUsd ?? null : null) },
        ]}
        kind="bars" height={150} yFmt={fmtUsdAxis} vFmt={(v) => fmtUsdShort(v)}
        title={(i) => `${new Date(pts[i].ts).toISOString().slice(0, 16).replace('T', ' ')} UTC`}
        label={`${a.symbol} hourly top-pool volume by NYSE session`}
      />
    </figure>
  );
}
