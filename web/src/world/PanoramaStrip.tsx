// Origins PanoramaStrip — Phase 2B.
//
// The miniature chapter-coloured full-history strip at the bottom of the screen (walk-v2's
// `drawPano`). Genesis → Today, each chapter's sky and ground strata at true time scale, a readable
// label per chapter (shortened, or dropped only when it truly cannot fit), the current chapter lit,
// and a draggable viewport window. Click or drag anywhere on the strip to seek.

import { useEffect, useRef, useState } from 'react';
import { PALETTES } from './palettes.ts';
import { computeLogBounds, DAY_MS } from './terrain.ts';
import type { DailyPoint, DetectedEra } from '../../../shared/types.ts';

export interface PanoramaStripProps {
  daily: DailyPoint[];
  eras: DetectedEra[];
  genesisTs: number;
  latestTs: number;
  focusTs: number;
  spanDays: number;
  desktop: boolean;
  onSeek: (ts: number) => void;
  /** A wallet's walk, drawn as the lime trail over Solana's ground (walk-v2 panorama). */
  trail?: { fromTs: number; toTs: number };
  /** Numbered stop pins on the trail ('01' … '10'). */
  pins?: Array<{ ts: number; label: string; active?: boolean }>;
  className?: string;
}

const H = 64;
const LABEL_PX = 11;
/** Rough Outfit 600 advance at LABEL_PX, enough to keep labels from colliding. */
const textWidth = (t: string) => t.length * LABEL_PX * 0.56;
const SHORT: Partial<Record<string, string>> = {
  hadean: 'Hadean',
  'first-life': 'Life',
  cambrian: 'Cambrian',
  giants: 'Giants',
  asteroid: 'Asteroid',
  mammals: 'Mammals',
  'first-cities': 'Cities',
  'ice-age': 'Ice age',
};

export function PanoramaStrip(props: PanoramaStripProps) {
  const { daily, eras, genesisTs, latestTs, focusTs, spanDays, desktop, onSeek, trail, pins, className } = props;

  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const dragging = useRef(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width ?? 0;
      setWidth(w);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  if (daily.length === 0 || eras.length === 0) return null;

  const bounds = computeLogBounds(daily);
  const { lo, hi } = bounds;
  const range = Math.max(1, latestTs - genesisTs);
  const X = (ts: number) => ((ts - genesisTs) / range) * width;
  const top = 20;
  const bot = H - 8;
  const Y = (p: number) => bot - ((Math.log(Math.max(1e-6, p)) - lo) / (hi - lo)) * (bot - top);

  const focusFrac = desktop ? 0.6 : 0.55;
  const spanMs = Math.max(DAY_MS, spanDays * DAY_MS);
  const t0 = focusTs - spanMs * focusFrac;
  const t1 = focusTs + spanMs * (1 - focusFrac);
  const winX0 = Math.max(0, X(t0));
  const winX1 = Math.min(width, X(t1));

  // One deterministic ridge point list (sampled) for the whole history.
  const N = Math.max(40, Math.min(360, Math.round(width / 2)));
  const pts: Array<[number, number]> = [];
  for (let i = 0; i <= N; i++) {
    const ts = genesisTs + (range * i) / N;
    pts.push([X(ts), Y(samplePrice(ts, daily))]);
  }
  const ridge = (dy: number) =>
    `M${pts.map(([x, y]) => `${x.toFixed(1)},${(y + dy).toFixed(1)}`).join(' L')} L${width},${H} L0,${H}Z`;

  const seekFromEvent = (clientX: number) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const fx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    onSeek(genesisTs + fx * range);
  };

  const activeIdx = eras.findIndex((e, i) => focusTs >= e.startTs && focusTs < (eras[i + 1]?.startTs ?? Infinity));
  // Labels: full name if it fits, else the short form, else nothing; never overlapping a neighbour.
  const labels: Array<{ x: number; text: string; active: boolean }> = [];
  let lastEnd = -Infinity;
  eras.forEach((e, k) => {
    const x0 = Math.max(0, X(e.startTs));
    const x1 = Math.min(width, X(eras[k + 1]?.startTs ?? e.endTs));
    const room = x1 - x0 - 8;
    const full = e.earthEra;
    const short = SHORT[e.id] ?? full.split(' ')[0];
    const text = textWidth(full) <= room ? full : textWidth(short) <= Math.max(room, 30) ? short : '';
    if (!text) return;
    const lx = Math.max(x0 + 4, lastEnd + 6);
    if (lx + textWidth(text) > Math.min(width - 2, x1 + 26)) return;
    labels.push({ x: lx, text, active: k === activeIdx });
    lastEnd = lx + textWidth(text);
  });

  return (
    <div
      ref={ref}
      className={`origins-pano${className ? ` ${className}` : ''}`}
      role="slider"
      aria-label="Solana’s chapters, Genesis to today"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(((focusTs - genesisTs) / range) * 100)}
      aria-valuetext={eras[activeIdx]?.earthEra}
      style={{ height: H }}
      onPointerDown={(e) => {
        dragging.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        seekFromEvent(e.clientX);
      }}
      onPointerMove={(e) => {
        if (dragging.current) seekFromEvent(e.clientX);
      }}
      onPointerUp={() => {
        dragging.current = false;
      }}
      onPointerCancel={() => {
        dragging.current = false;
      }}
    >
      {width > 0 && (
        <svg
          width={width}
          height={H}
          viewBox={`0 0 ${width} ${H}`}
          aria-hidden
        >
          {eras.map((e, k) => {
            const x0 = Math.max(0, X(e.startTs));
            const x1 = Math.min(width, X(eras[k + 1]?.startTs ?? e.endTs));
            if (x1 - x0 < 0.5) return null;
            const p = PALETTES[e.id];
            return (
              <g key={e.startTs}>
                <defs>
                  <linearGradient id={`pan-sky-${k}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor={p.sky[0]} />
                    <stop offset=".6" stopColor={p.sky[1]} />
                    <stop offset="1" stopColor={p.sky[2]} />
                  </linearGradient>
                  <clipPath id={`pan-c-${k}`}>
                    <rect x={x0} y="0" width={x1 - x0} height={H} />
                  </clipPath>
                </defs>
                <g clipPath={`url(#pan-c-${k})`}>
                  <rect x={x0} y="0" width={x1 - x0} height={H} fill={`url(#pan-sky-${k})`} />
                  {[0, 4, 16, 34].map((o, j) => (
                    <path key={j} d={ridge(o)} fill={p.ground[j]} />
                  ))}
                </g>
                {k > 0 && <line x1={x0} y1={0} x2={x0} y2={H} stroke="#fff" strokeOpacity=".35" strokeWidth="1" />}
                {k === activeIdx && (
                  <rect x={x0} y={0} width={x1 - x0} height={3} fill="#fff" opacity=".9" />
                )}
              </g>
            );
          })}

          {/* chapter labels */}
          <g pointerEvents="none">
            {labels.map((l) => (
              <text
                key={l.text}
                x={l.x}
                y={16}
                style={{
                  fontSize: LABEL_PX,
                  fill: '#fff',
                  fillOpacity: l.active ? 1 : 0.72,
                  fontFamily: 'Outfit',
                  fontWeight: l.active ? 700 : 600,
                  paintOrder: 'stroke',
                  stroke: 'rgba(21,18,42,.55)',
                  strokeWidth: 3,
                }}
              >
                {l.text}
              </text>
            ))}
          </g>

          {/* price line */}
          <path
            d={`M${pts.map(([x, y]) => `${x.toFixed(1)},${(y - 1).toFixed(1)}`).join(' L')}`}
            fill="none"
            stroke="#fff"
            strokeOpacity=".55"
            strokeWidth="2"
          />

          {/* the wallet's walk + stop pins */}
          {trail &&
            (() => {
              const x0 = X(trail.fromTs);
              const x1 = X(Math.min(trail.toTs, latestTs));
              const run = pts.filter(([x]) => x >= x0 && x <= x1);
              if (run.length < 2) return null;
              const d = `M${run.map(([x, y]) => `${x.toFixed(1)},${(y - 2).toFixed(1)}`).join(' L')}`;
              return (
                <g>
                  <path d={d} fill="none" stroke="#15122a" strokeOpacity=".4" strokeWidth="5" strokeLinejoin="round" />
                  <path d={d} fill="none" stroke="#c4f07a" strokeWidth="2.5" strokeLinejoin="round" />
                </g>
              );
            })()}
          {pins?.map((pin) => {
            // Every stop is a dot on the trail; only the active one carries its number.
            const x = X(pin.ts);
            const gy = Y(samplePrice(pin.ts, daily)) - 2;
            if (!pin.active) return <circle key={pin.label} cx={x} cy={gy} r={2.5} fill="#fff" pointerEvents="none" />;
            const px = Math.max(10, Math.min(width - 10, x));
            const py = Math.max(10, gy - 16);
            return (
              <g key={pin.label} pointerEvents="none">
                <line x1={x} y1={gy} x2={px} y2={py} stroke="#fff" strokeWidth="1.5" />
                <circle cx={x} cy={gy} r={3} fill="#fff" />
                <circle cx={px} cy={py} r={9} fill="#c4f07a" stroke="#15122a" strokeOpacity=".5" strokeWidth="1.5" />
                <text
                  x={px}
                  y={py + 3.4}
                  textAnchor="middle"
                  style={{ fontSize: 10, fill: '#15122a', fontFamily: 'Outfit', fontWeight: 700 }}
                >
                  {pin.label}
                </text>
              </g>
            );
          })}

          {/* viewport window */}
          {winX1 > winX0 && (
            <g style={{ cursor: 'ew-resize' }}>
              <rect
                x={winX0}
                y={-1}
                width={Math.max(6, winX1 - winX0)}
                height={H + 2}
                rx={4}
                fill="#fff"
                opacity=".22"
                stroke="#fff"
                strokeOpacity=".85"
                strokeWidth="1.5"
              />
              <circle cx={winX0 + (winX1 - winX0) / 2} cy={H / 2} r={2.5} fill="#fff" />
            </g>
          )}
        </svg>
      )}
    </div>
  );
}

function samplePrice(ts: number, daily: DailyPoint[]): number {
  const n = daily.length;
  if (n === 0) return 1;
  if (ts <= daily[0].ts) return daily[0].price;
  if (ts >= daily[n - 1].ts) return daily[n - 1].price;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (daily[mid].ts <= ts) lo = mid;
    else hi = mid;
  }
  const a = daily[lo];
  const b = daily[hi];
  if (a.ts === b.ts) return a.price;
  const f = (ts - a.ts) / (b.ts - a.ts);
  return Math.exp(Math.log(a.price) + (Math.log(b.price) - Math.log(a.price)) * f);
}
