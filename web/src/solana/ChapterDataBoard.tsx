// Origins ChapterDataBoard — the data behind one stop of Solana's life, on one screen over the world.
//
// Top to bottom: a one-row bar (the stop's date and news title, its place in the walk, View world and
// the steppers), one short conclusion drawn from the chapter's numbers, a hairline strip of four stats,
// the SOL price over a switchable second series (spot volume, onchain DEX volume or DeFi TVL) with a
// hover readout in its header, then two news lines beside the chapter's tokens and the credits.
// Prices and spot volume are CoinGecko's; TVL and DEX volume are DeFiLlama's.
//
// A modal: Tab stays inside it, Escape or D returns to the world, arrows step stops. On desktop it is
// sized to the viewport and never scrolls; under 760px wide it stacks and scrolls.

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { createPortal } from 'react-dom';
import type { DailyPoint, DetectedEra, EraUsageMetrics, WorldData } from '../../../shared/types.ts';
import { fmtCompactUsd, fmtDateStr, fmtPct, fmtUsd } from '../world/terrain.ts';
import { formatTicker, type CatalystId, type ChapterCatalyst } from '../world/cryptoMeta.ts';
import { ArrowIcon } from '../ui/icons.tsx';
import { Attribution } from '../components/Attribution.tsx';
import { exportEraFieldNotesPng } from '../export/mediaCards.ts';
import { saveLabel, useSave } from '../lab/share.ts';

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
  /** The stop's date ("9 Nov 2022") or year range ("2022–2023"). */
  when: string;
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
  onExplore: (biome: 'launchpads' | 'rwa') => void;
}

const FOCUSABLE = 'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])';
const tone = (v: number) => (v > 0 ? 'is-up' : v < 0 ? 'is-down' : '');
const wholePct = (v: number) => `${Math.round(Math.abs(v)).toLocaleString('en-US')}%`;

// --- Series ------------------------------------------------------------------------------------------

/** The chart's second series: CoinGecko spot volume, or DeFiLlama's Solana DEX volume or DeFi TVL. */
type ChartSeries = 'spot' | 'dex' | 'tvl';

const SERIES_TAB: Record<ChartSeries, string> = { spot: 'Spot Vol', dex: 'Onchain DEX Vol', tvl: 'DeFi TVL' };
const SERIES_NAME: Record<ChartSeries, string> = { spot: 'Spot vol', dex: 'DEX vol', tvl: 'DeFi TVL' };

/** Chapters whose story is onchain: the DEX-volume spike of the $TRUMP launch and today, the TVL collapse of 2022. */
const DEX_FIRST: ReadonlySet<CatalystId> = new Set<CatalystId>(['trump', 'today']);
const TVL_FIRST: ReadonlySet<CatalystId> = new Set<CatalystId>(['ftx', 'terra', 'crash']);

const seriesValue = (d: DailyPoint, s: ChartSeries): number => (s === 'spot' ? d.volume : s === 'dex' ? (d.dexVolumeUsd ?? 0) : (d.tvlUsd ?? 0));

/** The series the chapter's days carry: spot always, DEX volume from Sep 2022, TVL from Mar 2021. */
function availableSeries(daily: DailyPoint[]): ChartSeries[] {
  const out: ChartSeries[] = ['spot'];
  if (daily.some((d) => (d.dexVolumeUsd ?? 0) > 0)) out.push('dex');
  if (daily.some((d) => (d.tvlUsd ?? 0) > 0)) out.push('tvl');
  return out;
}

/** The onchain metric a chapter leads with: its story's own (above) when measured, else DEX volume, else TVL. */
function onchainFocus(id: CatalystId, u: EraUsageMetrics | undefined): 'dex' | 'tvl' | null {
  const dex = (u?.peakDailyDexVolumeUsd ?? 0) > 0;
  const tvl = (u?.endDefiTvlUsd ?? 0) > 0;
  if (DEX_FIRST.has(id) && dex) return 'dex';
  if (TVL_FIRST.has(id) && tvl) return 'tvl';
  return dex ? 'dex' : tvl ? 'tvl' : null;
}

/** TVL from the chapter's higher of start and peak to its end ($10.4B → $211M), when DeFiLlama covers it. */
function tvlFall(u: EraUsageMetrics): { from: number; to: number } | null {
  if (!u.endDefiTvlUsd || u.startDefiTvlUsd === undefined) return null;
  return { from: Math.max(u.startDefiTvlUsd, u.peakDefiTvlUsd ?? 0), to: u.endDefiTvlUsd };
}

/** One short sentence drawn only from the chapter's numbers (≤ 14 words); the news lede before any market. */
function conclude(p: ChapterDataBoardProps, recordDex: number): string {
  const u = p.usage;
  if (!u || p.era.startIndex < 0 || u.avgDailyVolumeUsd <= 0) return p.catalyst.lede;
  const focus = onchainFocus(p.catalyst.id, u);
  const move = p.move ? `SOL ${p.move.pct < 0 ? 'fell' : 'rose'} ${wholePct(p.move.pct)}` : 'SOL traded';
  const fall = tvlFall(u);
  if (focus === 'tvl' && fall && fall.to < fall.from * 0.9) {
    return `${move} and Solana DeFi TVL collapsed ${fmtCompactUsd(fall.from)} to ${fmtCompactUsd(fall.to)}.`;
  }
  if (focus === 'dex' && u.peakDailyDexVolumeUsd && u.peakDailyDexVolumeDate) {
    const record = recordDex > 0 && u.peakDailyDexVolumeUsd >= recordDex;
    return `Solana DEXs traded ${fmtCompactUsd(u.peakDailyDexVolumeUsd)} on ${fmtDateStr(u.peakDailyDexVolumeDate)}${record ? ', a record day' : ''}.`;
  }
  return `${move} on ${fmtCompactUsd(u.avgDailyVolumeUsd)}/day of spot volume.`;
}

// --- The board ---------------------------------------------------------------------------------------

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

  const recordDex = useMemo(() => p.world.daily.reduce((m, d) => Math.max(m, d.dexVolumeUsd ?? 0), 0), [p.world.daily]);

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

  const { era, catalyst } = p;
  const premarket = era.startIndex < 0;

  return createPortal(
    <div className="board-scrim" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        className="board-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="board-title"
        aria-describedby="board-where"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={contain}
      >
        <header className="board-top">
          <p id="board-where" className="board-where">
            <span className="board-where-name">
              {/\b\d{4}\b/.test(catalyst.title) ? catalyst.title : `${p.when} · ${catalyst.title}`}
            </span>
            <span className="board-where-count">
              {p.index + 1} / {p.count}
            </span>
          </p>
          <div className="board-top-actions">
            <button type="button" className="board-btn" onClick={onClose} title="Back to the world (Esc)">
              View world
            </button>
            <button type="button" className="board-btn board-btn-icon" onClick={onPrev} disabled={p.index <= 0} aria-label="Previous stop">
              <ArrowIcon dir="left" />
            </button>
            <button type="button" className="board-btn board-btn-icon" onClick={onNext} disabled={p.index >= p.count - 1} aria-label="Next stop">
              <ArrowIcon />
            </button>
          </div>
        </header>

        <h2 id="board-title" className="board-headline">
          {conclude(p, recordDex)}
        </h2>

        <Stats {...p} premarket={premarket} />

        {premarket ? (
          <p className="board-empty">No market yet: SOL first trades on {fmtDateStr(p.world.daily[0]?.date ?? '')}. The chart starts with the next stop.</p>
        ) : (
          <DualChart key={`${era.startDate}-${catalyst.id}`} daily={p.world.daily.slice(era.startIndex, era.endIndex + 1)} marks={p.marks} catalystId={catalyst.id} />
        )}

        <BoardBottom {...p} />
      </div>
    </div>,
    document.body,
  );
}

// --- Stat strip: four typographic columns on hairlines ------------------------------------------------

type Stat = { label: string; value: string; sub?: string; subTone?: string };

/** The third column: the chapter's onchain story (DeFiLlama) when covered, else its peak spot-volume day. */
function onchainStat(id: CatalystId, u: EraUsageMetrics): Stat {
  const focus = onchainFocus(id, u);
  const fall = tvlFall(u);
  if (focus === 'tvl' && fall && u.endDefiTvlUsd) {
    const pct = fall.from > 0 ? ((fall.to - fall.from) / fall.from) * 100 : 0;
    return { label: 'DeFi TVL', value: fmtCompactUsd(u.endDefiTvlUsd), sub: `from ${fmtCompactUsd(fall.from)} · ${fmtPct(Math.round(pct))}`, subTone: tone(pct) };
  }
  if (focus === 'dex' && u.peakDailyDexVolumeUsd) {
    return { label: 'Peak DEX Vol', value: fmtCompactUsd(u.peakDailyDexVolumeUsd), sub: u.peakDailyDexVolumeDate ? fmtDateStr(u.peakDailyDexVolumeDate) : undefined };
  }
  return { label: 'Peak Vol', value: fmtCompactUsd(u.peakDailyVolumeUsd), sub: u.peakVolumeDate ? fmtDateStr(u.peakVolumeDate) : undefined };
}

function Stats(p: ChapterDataBoardProps & { premarket: boolean }) {
  const u = p.usage;
  const stats: Stat[] =
    p.premarket || !u
      ? [
          { label: 'SOL Price', value: '—', sub: 'No market yet' },
          { label: 'Spot Vol / Day', value: '—' },
          { label: 'Peak Vol', value: '—' },
          { label: 'Market Cap', value: '—' },
        ]
      : [
          { label: 'SOL Price', value: fmtUsd(p.price), sub: p.move ? `${fmtPct(p.move.pct)} ${p.move.label}` : undefined, subTone: p.move ? tone(p.move.pct) : undefined },
          { label: 'Spot Vol / Day', value: fmtCompactUsd(u.avgDailyVolumeUsd), sub: 'chapter average' },
          onchainStat(p.catalyst.id, u),
          {
            label: 'Market Cap',
            value: fmtCompactUsd(u.endMarketCapUsd),
            sub: `from ${fmtCompactUsd(u.startMarketCapUsd)}`,
          },
        ];
  return (
    <dl className="board-stats">
      {stats.map((s) => (
        <div className="board-stat" key={s.label}>
          <dt>{s.label}</dt>
          <dd className="board-stat-value">{s.value}</dd>
          {s.sub && <dd className={`board-stat-sub ${s.subTone ?? ''}`}>{s.sub}</dd>}
        </div>
      ))}
    </dl>
  );
}

// --- The chart: SOL price over spot volume, onchain DEX volume or DeFi TVL ----------------------------

const CH = { top: 26, right: 56, bottom: 22, left: 4 } as const;

/** The element's content box, kept current by a ResizeObserver. */
function useSize(): [{ w: number; h: number }, (el: HTMLDivElement | null) => void] {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const ro = useRef<ResizeObserver | null>(null);
  const ref = useCallback((el: HTMLDivElement | null) => {
    ro.current?.disconnect();
    if (!el) return;
    const read = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    read();
    ro.current = new ResizeObserver(read);
    ro.current.observe(el);
  }, []);
  return [size, ref];
}

function DualChart({ daily, marks, catalystId }: { daily: DailyPoint[]; marks: ChartMark[]; catalystId: CatalystId }) {
  const [{ w: W, h: boxH }, wrapRef] = useSize();
  const H = Math.max(160, boxH);
  const [cursor, setCursor] = useState<number | null>(null);
  const n = daily.length;
  const options = useMemo(() => availableSeries(daily), [daily]);
  const [picked, setPicked] = useState<ChartSeries>(() => {
    const want: ChartSeries = DEX_FIRST.has(catalystId) ? 'dex' : TVL_FIRST.has(catalystId) ? 'tvl' : 'spot';
    return options.includes(want) ? want : 'spot';
  });
  const series: ChartSeries = options.includes(picked) ? picked : 'spot';

  const geo = useMemo(() => {
    if (n === 0 || W === 0) return null;
    const prices = daily.map((d) => d.price).filter((v) => v > 0);
    const lo = Math.min(...prices);
    const hi = Math.max(...prices);
    const log = hi / lo > 6;
    const f = (v: number) => (log ? Math.log(v) : v);
    const plotW = W - CH.left - CH.right;
    const plotH = H - CH.top - CH.bottom;
    const priceH = plotH * 0.68;
    const x = (i: number) => CH.left + (n === 1 ? plotW / 2 : (i / (n - 1)) * plotW);
    const y = (v: number) => CH.top + (hi === lo ? priceH / 2 : (1 - (f(v) - f(lo)) / (f(hi) - f(lo))) * priceH);
    const vMax = Math.max(1, ...daily.map((d) => seriesValue(d, series)));
    const volTop = CH.top + plotH * 0.4;
    const bottom = CH.top + plotH;
    const volH = bottom - volTop;
    const barW = Math.max(1, plotW / n - (plotW / n > 3 ? 1 : 0));
    const line = daily.map((d, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(Math.max(d.price, lo)).toFixed(1)}`).join('');
    // TVL is a level, not a flow: an area over the covered days (DeFiLlama starts on 2021-03-17).
    let area = '';
    if (series === 'tvl') {
      const pts = daily.map((d, i) => [i, d.tvlUsd ?? 0] as const).filter(([, v]) => v > 0);
      if (pts.length) {
        const top = pts.map(([i, v]) => `L${x(i).toFixed(1)},${(bottom - (v / vMax) * volH).toFixed(1)}`).join('');
        area = `M${x(pts[0][0]).toFixed(1)},${bottom.toFixed(1)}${top}L${x(pts[pts.length - 1][0]).toFixed(1)},${bottom.toFixed(1)}Z`;
      }
    }
    const ticks = log ? [lo, Math.sqrt(lo * hi), hi] : [lo, (lo + hi) / 2, hi];
    return { x, y, line, vMax, volH, barW, ticks, plotW, bottom, area, log };
  }, [daily, n, W, H, series]);

  const placed = useMemo(() => {
    if (!geo) return [];
    const inRange = marks
      .map((m) => ({ ...m, i: daily.findIndex((d) => d.date >= m.date) }))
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
  }, [geo, marks, daily, n]);

  if (n === 0) return null;
  // The series' own peak day carries its value (the $38.6B DEX day, the TVL top).
  let peakIdx = -1;
  if (series !== 'spot') {
    let best = 0;
    daily.forEach((d, i) => {
      const v = seriesValue(d, series);
      if (v > best) {
        best = v;
        peakIdx = i;
      }
    });
  }
  const peak = peakIdx >= 0 ? daily[peakIdx] : null;

  const onMove = (e: ReactPointerEvent<SVGRectElement>) => {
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
  // The header readout shows the hovered day, else the last day of the chapter.
  const shown = daily[cursor ?? n - 1];
  const sv = seriesValue(shown, series);
  const cx = geo && cursor !== null ? geo.x(cursor) : 0;
  const peakX = geo && peak ? geo.x(peakIdx) : 0;
  const peakY = geo && peak ? geo.bottom - (seriesValue(peak, series) / geo.vMax) * geo.volH : 0;

  return (
    <figure className="board-chart-wrap">
      <figcaption className="board-chart-head">
        {options.length > 1 ? (
          <span className="board-series" role="radiogroup" aria-label="Chart series">
            {options.map((s) => (
              <button key={s} type="button" role="radio" aria-checked={series === s} className={series === s ? 'is-on' : undefined} onClick={() => setPicked(s)}>
                {SERIES_TAB[s]}
              </button>
            ))}
          </span>
        ) : (
          <span className="board-series-one">{SERIES_TAB.spot}</span>
        )}
        <span className="board-readout" aria-live="off">
          <span>{fmtDateStr(shown.date)}</span>
          <span>
            <i className="board-key-price" aria-hidden />
            SOL <b>{fmtUsd(shown.price)}</b>
            {geo?.log ? <small> log</small> : null}
          </span>
          <span>
            <i className={`board-key-${series}`} aria-hidden />
            {SERIES_NAME[series]} <b>{sv > 0 ? fmtCompactUsd(sv) : '—'}</b>
          </span>
        </span>
      </figcaption>
      <div
        ref={wrapRef}
        className="board-chart"
        tabIndex={0}
        role="img"
        aria-label={`SOL price and ${SERIES_NAME[series].toLowerCase()} from ${fmtDateStr(daily[0].date)} to ${fmtDateStr(daily[n - 1].date)}. Use the arrow keys to read each day.`}
        onKeyDown={onKey}
        onBlur={() => setCursor(null)}
      >
        {geo && (
          <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} aria-hidden>
            {geo.ticks.map((t, k) => (
              <g key={k}>
                <line x1={CH.left} x2={CH.left + geo.plotW} y1={geo.y(t)} y2={geo.y(t)} className="board-grid-line" />
                <text x={W - CH.right + 8} y={geo.y(t) + 4} className="board-axis">
                  {fmtUsd(t, t >= 100 ? 0 : 2)}
                </text>
              </g>
            ))}
            {series === 'tvl' ? (
              <path d={geo.area} className="board-tvl" />
            ) : (
              daily.map((d, i) => {
                const v = seriesValue(d, series);
                return v > 0 ? (
                  <rect
                    key={d.date}
                    x={geo.x(i) - geo.barW / 2}
                    y={geo.bottom - (v / geo.vMax) * geo.volH}
                    width={geo.barW}
                    height={(v / geo.vMax) * geo.volH}
                    className={`board-bar is-${series}${i === peakIdx ? ' is-peak' : ''}`}
                  />
                ) : null;
              })
            )}
            <path d={geo.line} className="board-price" />
            {placed.map((m) => (
              <g key={`${m.date}-${m.label}`} className="board-mark">
                <line x1={m.x} x2={m.x} y1={CH.top - 10 + m.row * 14} y2={geo.bottom} />
                <text x={m.x} y={CH.top - 14 + m.row * 14} textAnchor={m.x < 80 ? 'start' : m.x > W - CH.right - 40 ? 'end' : 'middle'}>
                  {m.label}
                </text>
              </g>
            ))}
            {peak && (
              <g className={`board-peak is-${series}`}>
                <circle cx={peakX} cy={peakY} r={3.5} />
                <text x={peakX} y={peakY - 8} textAnchor={peakX < 70 ? 'start' : peakX > W - CH.right - 50 ? 'end' : 'middle'}>
                  {fmtCompactUsd(seriesValue(peak, series))}
                </text>
              </g>
            )}
            <text x={CH.left} y={H - 5} className="board-axis">
              {fmtDateStr(daily[0].date)}
            </text>
            <text x={CH.left + geo.plotW} y={H - 5} textAnchor="end" className="board-axis">
              {fmtDateStr(daily[n - 1].date)}
            </text>
            {cursor !== null && (
              <g className="board-cross">
                <line x1={cx} x2={cx} y1={CH.top - 4} y2={geo.bottom} />
                <circle cx={cx} cy={geo.y(Math.max(shown.price, geo.ticks[0]))} r={4} />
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
      </div>
    </figure>
  );
}

// --- Bottom strip: two news lines, the chapter's tokens, credits and Save PNG --------------------------

function BoardBottom(p: ChapterDataBoardProps) {
  const save = useSave();
  const { world, era, catalyst } = p;
  const born = useMemo(
    () =>
      world.creatures
        .filter((c) => c.bornDate && c.bornDate >= era.startDate && c.bornDate <= era.endDate)
        .sort((a, b) => b.marketCapUsd - a.marketCapUsd)
        .slice(0, 5),
    [world.creatures, era.startDate, era.endDate],
  );
  return (
    <footer className="board-bottom">
      <ul className="board-news">
        {catalyst.bullets.slice(0, 2).map((b) => (
          <li key={b}>{b}</li>
        ))}
      </ul>
      <div className="board-side">
        {born.length > 0 && (
          <ul className="board-tokens" aria-label="Tokens first priced in this chapter">
            {born.map((c) =>
              c.isFossil ? (
                <li key={c.id}>
                  <span className="board-token is-fossil" title={`${c.name}: no longer trades`}>
                    {formatTicker(c.symbol.toUpperCase())}
                  </span>
                </li>
              ) : (
                <li key={c.id}>
                  <a
                    className="board-token"
                    href={`https://www.coingecko.com/en/coins/${encodeURIComponent(c.id)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={`${c.name} · ${fmtCompactUsd(c.marketCapUsd)} market cap on CoinGecko`}
                  >
                    {formatTicker(c.symbol.toUpperCase())}
                  </a>
                </li>
              ),
            )}
          </ul>
        )}
        <p className="board-credit">
          <Attribution variant="footer" /> ·{' '}
          <a href="https://defillama.com/chain/solana" target="_blank" rel="noopener noreferrer">
            DeFiLlama
          </a>
          {catalyst.liveProof && (
            <>
              {' · '}
              <button type="button" className="board-link" onClick={() => p.onExplore('launchpads')}>
                DEXs today
              </button>
              {' · '}
              <button type="button" className="board-link" onClick={() => p.onExplore('rwa')}>
                RWAs today
              </button>
            </>
          )}
          <button type="button" className="board-btn board-save" onClick={() => save.run(() => exportEraFieldNotesPng(era, world))} disabled={save.state === 'busy'}>
            {saveLabel(save.state)}
          </button>
        </p>
      </div>
    </footer>
  );
}
