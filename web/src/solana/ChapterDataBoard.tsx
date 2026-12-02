// Origins ChapterDataBoard — the data behind one stop of Solana's life, opened over the world.
//
// It leads with the stop's takeaway (the chapter's usage conclusion under its news headline), then
// four KPI cards (SOL price, average and peak daily spot volume, market-cap shift), a price line over
// daily spot-volume bars for the chapter with the news marked on it, and the chapter's events, tokens
// and (for the 2025 and today chapters) live onchain usage. Every number comes from the live
// CoinGecko series the world is drawn from; the catalyst copy carries names and dates only.
//
// A modal: Tab stays inside it, Escape or D returns to the world, arrows step stops.

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { DailyPoint, DetectedEra, EcosystemCreature, EraUsageMetrics, ExtinctionLabData, RwaBiomeData, WorldData } from '../../../shared/types.ts';
import { fmtCompactUsd, fmtDateStr, fmtPct, fmtUsd } from '../world/terrain.ts';
import { formatTicker, type ChapterCatalyst } from '../world/cryptoMeta.ts';
import { ArrowIcon } from '../ui/icons.tsx';
import { Attribution } from '../components/Attribution.tsx';
import { exportEraFieldNotesPng } from '../export/mediaCards.ts';
import { saveLabel, useSave } from '../lab/share.ts';
import { useApi } from '../lab/useExtinctionLab.ts';

/** A dated note drawn on the chart ('YYYY-MM-DD'). */
export interface ChartMark {
  date: string;
  label: string;
}

export interface ChapterDataBoardProps {
  open: boolean;
  world: WorldData;
  era: DetectedEra;
  usage: EraUsageMetrics | undefined;
  catalyst: ChapterCatalyst;
  /** The chapter's plain title ("2022 Terra & FTX Crash"). */
  chapterTitle: string;
  index: number;
  count: number;
  /** The stop's own SOL price; NaN before the first market. */
  price: number;
  /** The price move the stop is about ("−52.1% in 60 days"), or null before the first market. */
  move: { pct: number; label: string } | null;
  marks: ChartMark[];
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
  onFieldNotes: () => void;
  onExplore: (biome: 'launchpads' | 'rwa') => void;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
const pad2 = (n: number) => String(n).padStart(2, '0');
const signedUsd = (v: number) => (v > 0 ? `+${fmtCompactUsd(v)}` : fmtCompactUsd(v));
/** 4,012,345 → '4.0M'; 233,410 → '233K'. */
function fmtCount(n: number): string {
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(1)}M`;
  if (a >= 1e4) return `${Math.round(n / 1e3)}K`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(1)}K`;
  return String(Math.round(n));
}
const tone = (v: number) => (v > 0 ? 'is-up' : v < 0 ? 'is-down' : '');

export function ChapterDataBoard(p: ChapterDataBoardProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const { open, onClose, onPrev, onNext } = p;

  // The board owns the keyboard while open: Escape or D back to the world, arrows step stops.
  useEffect(() => {
    if (!open) return;
    const restore = document.activeElement as HTMLElement | null;
    panelRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return;
      const k = e.key.toLowerCase();
      if (k === 'escape' || k === 'd') {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if ((e.target as HTMLElement | null)?.closest('.board-chart')) return; // the chart scrubs with arrows
        e.preventDefault();
        e.stopImmediatePropagation();
        (e.key === 'ArrowLeft' ? onPrev : onNext)();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      restore?.focus?.({ preventScroll: true });
    };
  }, [open, onClose, onPrev, onNext]);

  if (!open) return null;

  const contain = (e: ReactKeyboardEvent) => {
    e.stopPropagation();
    if (e.key !== 'Tab' || !panelRef.current) return;
    const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent !== null);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (!first) e.preventDefault();
    else if (e.shiftKey && (active === first || active === panelRef.current)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && active === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const { era, usage, catalyst } = p;
  const premarket = era.startIndex < 0;
  const headline = usage?.conclusion || catalyst.lede;

  return createPortal(
    <div className="board-scrim" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="board-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-title"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={contain}
      >
        <header className="board-top">
          <span className="board-stop-pill">
            {pad2(p.index + 1)} / {pad2(p.count)} · {catalyst.title}
          </span>
          <div className="board-top-actions">
            <button type="button" className="origins-pill origins-pill-sm board-world-btn" onClick={onClose} title="Back to the world (Esc)">
              <ArrowIcon dir="left" /> View world
            </button>
            <span className="board-steppers" role="group" aria-label="Step stops">
              <button type="button" className="origins-pill origins-pill-sm" onClick={onPrev} disabled={p.index <= 0} aria-label="Previous stop">
                <ArrowIcon dir="left" /> Prev
              </button>
              <button type="button" className="origins-pill origins-pill-sm" onClick={onNext} disabled={p.index >= p.count - 1} aria-label="Next stop">
                Next <ArrowIcon />
              </button>
            </span>
          </div>
        </header>

        <section className="board-banner">
          <p className="board-kicker">
            {p.chapterTitle} · <span className="board-nowrap">{fmtDateStr(era.startDate)}</span> to <span className="board-nowrap">{fmtDateStr(era.endDate)}</span>
          </p>
          <h2 id="board-title" className="board-headline">
            {headline}
          </h2>
          {headline !== catalyst.lede && <p className="board-dek">{catalyst.lede}</p>}
        </section>

        <Kpis {...p} premarket={premarket} />

        {premarket ? (
          <p className="board-empty">No market yet: SOL first trades on {fmtDateStr(p.world.daily[0]?.date ?? '')}. The chart starts with the next stop.</p>
        ) : (
          <DualChart daily={p.world.daily.slice(era.startIndex, era.endIndex + 1)} marks={p.marks} peakDate={usage?.peakVolumeDate ?? ''} />
        )}

        <div className="board-grid">
          <section className="board-col" aria-labelledby="board-events">
            <h3 id="board-events" className="board-h3">
              Key events &amp; why they mattered
            </h3>
            <ul className="board-events">
              {catalyst.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </section>
          <section className="board-col" aria-labelledby="board-eco">
            <h3 id="board-eco" className="board-h3">
              Ecosystem &amp; usage proof
            </h3>
            <ChapterTokens world={p.world} era={era} usage={usage} />
            {catalyst.liveProof && <LiveProof onExplore={p.onExplore} />}
          </section>
        </div>

        <BoardFooter era={era} world={p.world} onFieldNotes={p.onFieldNotes} />
      </div>
    </div>,
    document.body,
  );
}

function Kpis(p: ChapterDataBoardProps & { premarket: boolean }) {
  const u = p.usage;
  const volChange = u?.volumeChangeVsPrevPct ?? null;
  const cards: Array<{ label: string; value: string; chip?: { text: string; cls: string }; sub?: string }> = p.premarket || !u
    ? [
        { label: 'SOL price', value: '—', sub: 'No market yet' },
        { label: 'Avg daily spot volume', value: '—', sub: 'No trading yet' },
        { label: 'Peak daily volume', value: '—', sub: 'No trading yet' },
        { label: 'Market cap shift', value: '—', sub: 'No market cap yet' },
      ]
    : [
        {
          label: 'SOL price',
          value: fmtUsd(p.price),
          chip: p.move ? { text: `${fmtPct(p.move.pct)} ${p.move.label}`, cls: tone(p.move.pct) } : undefined,
        },
        {
          label: 'Avg daily spot volume',
          value: `${fmtCompactUsd(u.avgDailyVolumeUsd)}/day`,
          chip: volChange === null ? undefined : { text: `${fmtPct(volChange)} vs prior chapter`, cls: tone(volChange) },
          sub: volChange === null ? 'First trading chapter' : undefined,
        },
        { label: 'Peak daily volume', value: fmtCompactUsd(u.peakDailyVolumeUsd), sub: u.peakVolumeDate ? `on ${fmtDateStr(u.peakVolumeDate)}` : undefined },
        {
          label: 'Market cap shift',
          value: `${fmtCompactUsd(u.startMarketCapUsd)} to ${fmtCompactUsd(u.endMarketCapUsd)}`,
          chip: { text: signedUsd(u.marketCapDeltaUsd), cls: tone(u.marketCapDeltaUsd) },
          sub: `${u.avgTurnoverPct.toLocaleString('en-US', { maximumFractionDigits: 1 })}% avg daily turnover`,
        },
      ];
  return (
    <dl className="board-kpis">
      {cards.map((c) => (
        <div className="board-kpi" key={c.label}>
          <dt>{c.label}</dt>
          <dd className="board-kpi-value">{c.value}</dd>
          {c.chip && <dd className={`board-chip ${c.chip.cls}`}>{c.chip.text}</dd>}
          {c.sub && <dd className="board-kpi-sub">{c.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

// --- The chart: SOL price over daily spot volume ---------------------------------------------------

const CH = { top: 46, right: 58, bottom: 26, left: 10 } as const;

function useWidth(): [number, (el: HTMLDivElement | null) => void] {
  const [w, setW] = useState(0);
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    if (!el) return;
    setW(el.clientWidth);
    ro.current = new ResizeObserver(() => setW(el.clientWidth));
    ro.current.observe(el);
  }, []);
  return [w, ref];
}

function DualChart({ daily, marks, peakDate }: { daily: DailyPoint[]; marks: ChartMark[]; peakDate: string }) {
  const [W, wrapRef] = useWidth();
  const H = W < 520 ? 220 : 270;
  const [cursor, setCursor] = useState<number | null>(null);
  const n = daily.length;

  const geo = useMemo(() => {
    if (n === 0 || W === 0) return null;
    const prices = daily.map((d) => d.price).filter((v) => v > 0);
    const lo = Math.min(...prices);
    const hi = Math.max(...prices);
    const log = hi / lo > 6;
    const f = (v: number) => (log ? Math.log(v) : v);
    const plotW = W - CH.left - CH.right;
    const plotH = H - CH.top - CH.bottom;
    const priceH = plotH * 0.72;
    const x = (i: number) => CH.left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    const y = (v: number) => CH.top + (hi === lo ? priceH / 2 : (1 - (f(v) - f(lo)) / (f(hi) - f(lo))) * priceH);
    const vMax = Math.max(1, ...daily.map((d) => d.volume || 0));
    const volTop = CH.top + plotH * 0.42;
    const volH = CH.top + plotH - volTop;
    const barW = Math.max(1, plotW / n - (plotW / n > 3 ? 1 : 0));
    const line = daily.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(Math.max(d.price, lo)).toFixed(1)}`).join('');
    const ticks = log ? [lo, Math.sqrt(lo * hi), hi] : [lo, (lo + hi) / 2, hi];
    return { x, y, line, vMax, volTop, volH, barW, ticks, plotW, bottom: CH.top + plotH };
  }, [daily, n, W, H]);

  const idxOfDate = (date: string) => daily.findIndex((d) => d.date >= date);
  const placed = useMemo(() => {
    if (!geo) return [];
    const inRange = marks
      .map((m) => ({ ...m, i: idxOfDate(m.date) }))
      .filter((m) => m.i >= 0 && m.date <= daily[n - 1].date)
      .sort((a, b) => a.i - b.i);
    // Two notes within ~110px of each other stack on two rows.
    let lastX = -Infinity;
    let row = 0;
    return inRange.map((m) => {
      const x = geo.x(m.i);
      row = x - lastX < 110 ? 1 - row : 0;
      lastX = x;
      return { ...m, x, row };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [geo, marks, daily, n]);

  if (n === 0) return null;
  const peakIdx = peakDate ? daily.findIndex((d) => d.date === peakDate) : -1;

  const onMove = (e: ReactPointerEvent<SVGRectElement>) => {
    if (!geo) return;
    const r = e.currentTarget.getBoundingClientRect();
    const t = (e.clientX - r.left) / Math.max(1, r.width);
    setCursor(Math.round(Math.min(1, Math.max(0, t)) * (n - 1)));
  };
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'Home' && e.key !== 'End') return;
    e.preventDefault();
    e.stopPropagation();
    const step = e.shiftKey ? Math.max(1, Math.round(n / 20)) : 1;
    setCursor((c) => {
      const cur = c ?? n - 1;
      if (e.key === 'Home') return 0;
      if (e.key === 'End') return n - 1;
      return Math.min(n - 1, Math.max(0, cur + (e.key === 'ArrowLeft' ? -step : step)));
    });
  };
  const c = cursor !== null ? daily[cursor] : null;
  const cx = geo && cursor !== null ? geo.x(cursor) : 0;

  return (
    <figure className="board-chart-wrap">
      <figcaption className="board-chart-legend">
        <span className="board-legend-price">SOL price{geo && geo.ticks[2] / geo.ticks[0] > 6 ? ' (log scale)' : ''}</span>
        <span className="board-legend-vol">Daily spot volume</span>
      </figcaption>
      <div
        ref={wrapRef}
        className="board-chart"
        tabIndex={0}
        role="img"
        aria-label={`SOL price and daily spot volume from ${fmtDateStr(daily[0].date)} to ${fmtDateStr(daily[n - 1].date)}. Use the arrow keys to read each day.`}
        onKeyDown={onKey}
        onBlur={() => setCursor(null)}
      >
        {geo && (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
            <defs>
              <linearGradient id="board-line" x1="0" x2="1" y1="0" y2="0">
                <stop offset="0" stopColor="#c39bff" />
                <stop offset="1" stopColor="#5ff5c0" />
              </linearGradient>
            </defs>
            {geo.ticks.map((t, k) => (
              <g key={k}>
                <line x1={CH.left} x2={CH.left + geo.plotW} y1={geo.y(t)} y2={geo.y(t)} className="board-grid-line" />
                <text x={W - CH.right + 8} y={geo.y(t) + 4} className="board-axis">
                  {fmtUsd(t, t >= 100 ? 0 : 2)}
                </text>
              </g>
            ))}
            {daily.map((d, i) =>
              d.volume > 0 ? (
                <rect
                  key={d.date}
                  x={geo.x(i) - geo.barW / 2}
                  y={geo.bottom - (d.volume / geo.vMax) * geo.volH}
                  width={geo.barW}
                  height={(d.volume / geo.vMax) * geo.volH}
                  className={i === peakIdx ? 'board-bar is-peak' : 'board-bar'}
                />
              ) : null,
            )}
            <path d={geo.line} className="board-price" stroke="url(#board-line)" />
            {placed.map((m) => (
              <g key={`${m.date}-${m.label}`} className="board-mark">
                <line x1={m.x} x2={m.x} y1={CH.top - 18 + m.row * 18} y2={geo.bottom} />
                <text
                  x={m.x}
                  y={CH.top - 24 + m.row * 18}
                  textAnchor={m.x < 80 ? 'start' : m.x > W - CH.right - 40 ? 'end' : 'middle'}
                >
                  {m.label}
                </text>
              </g>
            ))}
            <text x={CH.left} y={H - 8} className="board-axis">
              {fmtDateStr(daily[0].date)}
            </text>
            <text x={CH.left + geo.plotW} y={H - 8} textAnchor="end" className="board-axis">
              {fmtDateStr(daily[n - 1].date)}
            </text>
            {c && (
              <g className="board-cross">
                <line x1={cx} x2={cx} y1={CH.top - 4} y2={geo.bottom} />
                <circle cx={cx} cy={geo.y(Math.max(c.price, geo.ticks[0]))} r={4.5} />
              </g>
            )}
            <rect
              x={CH.left}
              y={0}
              width={geo.plotW}
              height={H}
              fill="transparent"
              onPointerMove={onMove}
              onPointerDown={onMove}
              onPointerLeave={(e) => e.pointerType === 'mouse' && setCursor(null)}
            />
          </svg>
        )}
        {c && geo && (
          <div className="board-tip" style={{ left: Math.min(Math.max(cx, 84), W - 84) }} aria-hidden>
            <strong>{fmtDateStr(c.date)}</strong>
            <span>
              SOL <b>{fmtUsd(c.price)}</b>
            </span>
            <span>
              Spot volume <b>{fmtCompactUsd(c.volume)}</b>
            </span>
            <span>
              Market cap <b>{fmtCompactUsd(c.marketCap)}</b>
            </span>
          </div>
        )}
      </div>
    </figure>
  );
}

// --- Ecosystem: tokens born in the chapter, and live usage -----------------------------------------

function ChapterTokens({ world, era, usage }: { world: WorldData; era: DetectedEra; usage: EraUsageMetrics | undefined }) {
  const [picked, setPicked] = useState<string | null>(null);
  const born = useMemo(
    () =>
      world.creatures
        .filter((c) => c.bornDate && c.bornDate >= era.startDate && c.bornDate <= era.endDate)
        .sort((a, b) => b.marketCapUsd - a.marketCapUsd)
        .slice(0, 6),
    [world.creatures, era.startDate, era.endDate],
  );
  const sel: EcosystemCreature | undefined = born.find((c) => c.id === picked);
  const total = usage?.tokensBorn ?? born.length;
  const alive = usage?.tokensAliveToday ?? born.filter((c) => !c.isFossil).length;

  if (born.length === 0) return <p className="board-muted">No tracked ecosystem token was first priced in this chapter.</p>;
  return (
    <>
      <p className="board-muted">
        {total} tracked {total === 1 ? 'token' : 'tokens'} born here · {alive} still {alive === 1 ? 'trades' : 'trade'} today
      </p>
      <ul className="board-tokens">
        {born.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              className={`board-token${picked === c.id ? ' is-on' : ''}${c.isFossil ? ' is-fossil' : ''}`}
              aria-expanded={picked === c.id}
              onClick={() => setPicked((id) => (id === c.id ? null : c.id))}
            >
              <span className="board-token-sym">{formatTicker(c.symbol.toUpperCase())}</span>
              <span className="board-token-cap">{c.isFossil ? 'fossil' : fmtCompactUsd(c.marketCapUsd)}</span>
            </button>
          </li>
        ))}
      </ul>
      {sel && (
        <dl className="board-token-detail" aria-live="polite">
          <div>
            <dt>{sel.name}</dt>
            <dd>
              {fmtUsd(sel.priceUsd, 4)} · <span className={tone(sel.priceChange24hPct)}>{fmtPct(sel.priceChange24hPct)} 24h</span>
            </dd>
          </div>
          <div>
            <dt>Market cap</dt>
            <dd>{fmtCompactUsd(sel.marketCapUsd)}</dd>
          </div>
          <div>
            <dt>From its ATH</dt>
            <dd>{fmtPct(sel.athChangePct)}</dd>
          </div>
          <div>
            <dt>First priced</dt>
            <dd>{fmtDateStr(sel.bornDate ?? '')}</dd>
          </div>
        </dl>
      )}
    </>
  );
}

/** Live onchain usage today: swaps across the tracked DEXs and the most-held tokenized stock. */
function LiveProof({ onExplore }: { onExplore: (biome: 'launchpads' | 'rwa') => void }) {
  const lab = useApi<ExtinctionLabData>('/api/extinction-lab');
  const rwa = useApi<RwaBiomeData>('/api/rwa');
  const measured = lab.data?.dexes.filter((d) => d.usage24h) ?? [];
  const swaps = measured.reduce((s, d) => s + (d.usage24h?.swaps24h ?? 0), 0);
  const stock = [...(rwa.data?.solanaAssets ?? [])]
    .filter((a) => a.kind === 'xstock' && a.holdersCount)
    .sort((a, b) => (b.holdersCount ?? 0) - (a.holdersCount ?? 0))[0];

  return (
    <div className="board-proof" aria-label="Live onchain usage">
      <p className="board-proof-title">
        <span className="board-live-dot" aria-hidden /> Live onchain usage
      </p>
      <div className="board-proof-row">
        <p className="board-proof-stat">
          {lab.loading ? (
            <span className="board-muted">Loading DEX activity…</span>
          ) : swaps > 0 ? (
            <>
              <b>{fmtCount(swaps)}+</b> swaps in 24h across {measured.length} Solana DEXs
            </>
          ) : (
            <span className="board-muted">DEX activity is unavailable right now.</span>
          )}
        </p>
        <button type="button" className="origins-pill origins-pill-sm" onClick={() => onExplore('launchpads')}>
          Explore DEXs <ArrowIcon />
        </button>
      </div>
      <div className="board-proof-row">
        <p className="board-proof-stat">
          {rwa.loading ? (
            <span className="board-muted">Loading tokenized stocks…</span>
          ) : stock ? (
            <>
              <b>{fmtCount(stock.holdersCount ?? 0)}+</b> {formatTicker(stock.symbol)} holders trading 24/7
            </>
          ) : (
            <span className="board-muted">Tokenized-stock data is unavailable right now.</span>
          )}
        </p>
        <button type="button" className="origins-pill origins-pill-sm" onClick={() => onExplore('rwa')}>
          Explore RWAs <ArrowIcon />
        </button>
      </div>
    </div>
  );
}

function BoardFooter({ era, world, onFieldNotes }: { era: DetectedEra; world: WorldData; onFieldNotes: () => void }) {
  const save = useSave();
  return (
    <footer className="board-foot">
      <span className="board-foot-credit">
        <Attribution variant="footer" />
      </span>
      <span className="board-foot-actions">
        <button type="button" className="origins-pill origins-pill-sm" onClick={() => save.run(() => exportEraFieldNotesPng(era, world))} disabled={save.state === 'busy'}>
          {saveLabel(save.state)}
        </button>
        <button type="button" className="origins-pill origins-pill-sm" onClick={onFieldNotes}>
          Field notes
        </button>
      </span>
    </footer>
  );
}
