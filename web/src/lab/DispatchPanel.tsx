// The Weekly Data Brief: a deterministic note assembled server-side from computed CoinGecko facts,
// led by two mini charts from the same feeds the worlds read (30-day volume vs. fee share across the
// five venues, and $NVDAx's week of hourly onchain volume by NYSE session), with its X thread to copy.

import type { ExtinctionLabData, FieldDispatchData, OffHoursAsset, RwaBiomeData } from '../../../shared/types.ts';
import type { Resource } from './useExtinctionLab.ts';
import { numberedThread, useCopy } from './share.ts';
import { Attribution } from '../components/Attribution.tsx';
import { FONT, INK, METRIC, useChartSize } from './chartKit.tsx';
import { dexWindow, economicsHeadline, fmtUsdShort, humanDates, rankBy30d } from './labData.ts';

const f1 = (n: number) => n.toFixed(1);

/** The dispatch as it reads inside the Lab's drawer (the drawer carries the title). */
export function DispatchPanel({ dispatch, lab, rwa }: { dispatch: Resource<FieldDispatchData>; lab?: Resource<ExtinctionLabData>; rwa?: Resource<RwaBiomeData> }) {
  const { copied, failed, copy } = useCopy();
  const d = dispatch.data;

  return (
    <section id="dispatch" className="lab-dispatch" aria-labelledby="lab-dispatch-title">
      {d && <p className="lab-kicker">{humanDates(d.weekLabel)}</p>}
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
      {(lab || lead) && (
        <div className="lab-brief-charts">
          {lab && <ShareMini lab={lab} />}
          {lead && <SessionMini a={lead} />}
        </div>
      )}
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

      <div className="lab-thread-head">
        <h3>X thread · {thread.length} posts</h3>
        <button type="button" className="origins-btn origins-btn-primary lab-btn" onClick={() => copy('thread', thread.join('\n\n'))}>
          {copied === 'thread' ? 'Copied!' : failed === 'thread' ? 'Copy blocked' : `Copy X thread (${thread.length} posts)`}
        </button>
      </div>
      <ol className="lab-thread">
        {thread.map((post, i) => (
          <li key={i}>
            <p>{post}</p>
            <span className="lab-thread-count">{post.length} / 280</span>
          </li>
        ))}
      </ol>
      <p className="lab-footnote">
        Every sentence is assembled from computed numbers, no model writes it. <Attribution variant="footer" />
      </p>
    </>
  );
}

/** Each venue's share of the five venues' 30-day volume (blue) beside its share of their fees (amber). */
function ShareMini({ lab }: { lab: ExtinctionLabData }) {
  const [ref, w] = useChartSize<HTMLDivElement>();
  const rows = rankBy30d(lab).map((x) => ({ x, ...dexWindow(x, '30d') }));
  const tv = rows.reduce((s, r) => s + (r.vol ?? 0), 0);
  const tf = rows.reduce((s, r) => s + (r.fees ?? 0), 0);
  if (!tv || !tf) return null;
  const share = rows.map((r) => ({ name: r.x.name, v: ((r.vol ?? 0) / tv) * 100, f: ((r.fees ?? 0) / tf) * 100 }));
  const top = Math.max(...share.map((s) => Math.max(s.v, s.f)));
  const labW = 74;
  const H = share.length * 26 + 6;
  const bar = (p: number) => Math.max(1, (p / top) * (w - labW - 40));
  return (
    <figure className="lab-brief-chart">
      <figcaption>
        30d volume <i style={{ background: METRIC.volume }} /> vs. fee share <i style={{ background: METRIC.fees }} />
      </figcaption>
      <div ref={ref}>
        {w > 0 && (
          <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} fontFamily={FONT} role="img" aria-label={share.map((s) => `${s.name} ${Math.round(s.v)}% of volume, ${Math.round(s.f)}% of fees`).join('; ')}>
            {share.map((s, k) => {
              const y = 4 + k * 26;
              return (
                <g key={s.name}>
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
      </div>
    </figure>
  );
}

/** A week of hourly onchain volume for the lead xStock, amber while the NYSE was open, blue while it was shut. */
function SessionMini({ a }: { a: OffHoursAsset }) {
  const [ref, w] = useChartSize<HTMLDivElement>();
  const pts = a.hourlyPoints;
  const vols = pts.map((p) => p.volumeUsd ?? 0);
  const max = Math.max(...vols);
  if (!max) return null;
  const H = 110;
  const slot = w / Math.max(1, pts.length);
  return (
    <figure className="lab-brief-chart">
      <figcaption>
        ${a.symbol} hourly volume, 7d · <i style={{ background: '#d28e05' }} /> NYSE open <i style={{ background: '#338ced' }} /> closed
      </figcaption>
      <div ref={ref}>
        {w > 0 && (
          <svg width={w} height={H} viewBox={`0 0 ${w} ${H}`} fontFamily={FONT} role="img" aria-label={`$${a.symbol} traded ${fmtUsdShort(a.totalVolume7dUsd ?? 0)} onchain over 7 days, ${Math.round(a.offHoursVolumeSharePct ?? 0)}% while the NYSE was closed`}>
            <line x1={0} x2={w} y1={H - 18} y2={H - 18} stroke={INK.base} />
            {vols.map((v, k) => {
              const h = (v / max) * (H - 24);
              return h > 0.2 ? <rect key={k} x={f1(k * slot)} y={f1(H - 18 - h)} width={f1(Math.max(1, slot - 0.5))} height={f1(h)} fill={pts[k].nyseOpen ? '#d28e05' : '#338ced'} /> : null;
            })}
            <text x={0} y={H - 4} fontSize={11} fill={INK.axis}>
              {a.offHoursVolumeSharePct !== undefined ? `${Math.round(a.offHoursVolumeSharePct)}% of ${fmtUsdShort(a.totalVolume7dUsd ?? 0)} traded while the NYSE was closed` : ''}
            </text>
          </svg>
        )}
      </div>
    </figure>
  );
}
