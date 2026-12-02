// Shared Kurzgesagt scenery for the Lab's three layers (the world map, the Hatchery and First Cities):
// a sky with its horizon glow and stars, a breathing moon, rolling ridge bands and the First Cities
// tower row with its own lit windows. Drawn in px (1 unit = 1 CSS px) from the era palettes; the master
// art is placed by the worlds themselves through <ArtSprite> / <AnimatedCreature> / <RiggedGecko>.
//
// Every loop is CSS, so `.is-still` (reduced motion) freezes the lot.

import type { CSSProperties } from 'react';
import { createRng, stars, type Rng } from '../world/atmosphere.ts';
import type { EraPalette } from '../world/palettes.ts';

const f1 = (n: number) => n.toFixed(1);

/** A staggered CSS loop: each element gets its own delay so nothing pulses in lockstep. */
export const delay = (s: number): CSSProperties => ({ animationDelay: `${s.toFixed(2)}s` });

/** Rolling ridge height, deterministic per seed. */
export function ridgeFn(base: number, amp: number, seed: number) {
  return (x: number) => base + amp * Math.sin(x / 210 + seed) + amp * 0.45 * Math.sin(x / 83 + seed * 2.3);
}

/** Filled band under a ridge function across [x0, x1]. */
export function ridgeBand(y: (x: number) => number, x0: number, x1: number, bottom: number): string {
  let d = `M${f1(x0)},${f1(y(x0))}`;
  for (let x = x0 + 20; x <= x1; x += 20) d += ` L${f1(x)},${f1(y(x))}`;
  return `${d} L${f1(x1)},${f1(bottom)} L${f1(x0)},${f1(bottom)}Z`;
}

/** Sky gradient, horizon glow and a deterministic star field. `id` keeps gradient ids unique per scene. */
export function SkyLayer({ id, pal, w, h, horizon, starCount = 70 }: { id: string; pal: EraPalette; w: number; h: number; horizon: number; starCount?: number }) {
  const starSvg = stars(createRng(id.length * 977 + starCount), starCount, 0, w, horizon);
  return (
    <g>
      <defs>
        <linearGradient id={`${id}-sky`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={pal.sky[0]} />
          <stop offset=".62" stopColor={pal.sky[1]} />
          <stop offset="1" stopColor={pal.sky[2]} />
        </linearGradient>
        <radialGradient id={`${id}-glow`}>
          <stop offset="0" stopColor={pal.glow} stopOpacity=".55" />
          <stop offset="1" stopColor={pal.glow} stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill={`url(#${id}-sky)`} />
      <ellipse cx={w * 0.55} cy={horizon} rx={w * 0.6} ry={h * 0.26} fill={`url(#${id}-glow)`} />
      <g className="lab-sky-stars" dangerouslySetInnerHTML={{ __html: starSvg }} />
    </g>
  );
}

/** A moon with a breathing halo: molten over the Hatchery, a pale crescent over the city. */
export function Moon({ id, cx, cy, r, kind, crescentFill }: { id: string; cx: number; cy: number; r: number; kind: 'lava' | 'pale'; crescentFill?: string }) {
  const lava = kind === 'lava';
  return (
    <g>
      <defs>
        <radialGradient id={`${id}-moon`} cx=".38" cy=".36" r=".7">
          {lava ? (
            <>
              <stop offset="0" stopColor="#fff1c4" />
              <stop offset=".45" stopColor="#ffb347" />
              <stop offset="1" stopColor="#ff5a2a" />
            </>
          ) : (
            <>
              <stop offset="0" stopColor="#ffffff" />
              <stop offset=".6" stopColor="#dfe5ff" />
              <stop offset="1" stopColor="#a9b6ff" />
            </>
          )}
        </radialGradient>
        <radialGradient id={`${id}-halo`}>
          <stop offset="0" stopColor={lava ? '#ff8a3a' : '#c0ccff'} stopOpacity=".55" />
          <stop offset="1" stopColor={lava ? '#ff8a3a' : '#c0ccff'} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle className="lab-bd-halo" cx={cx} cy={cy} r={r * 3.2} fill={`url(#${id}-halo)`} />
      <circle cx={cx} cy={cy} r={r} fill={`url(#${id}-moon)`} />
      {lava ? (
        <g fill="#c8401e" opacity=".35">
          <circle cx={cx + r * 0.3} cy={cy + r * 0.2} r={r * 0.22} />
          <circle cx={cx - r * 0.35} cy={cy - r * 0.25} r={r * 0.14} />
          <circle cx={cx - r * 0.1} cy={cy + r * 0.5} r={r * 0.1} />
        </g>
      ) : (
        crescentFill && <circle cx={cx + r * 0.42} cy={cy - r * 0.18} r={r * 0.86} fill={crescentFill} opacity=".9" />
      )}
    </g>
  );
}

export interface Tower {
  x: number;
  w: number;
  h: number;
  /** Lit windows, each with its own twinkle phase (null = a steady light). */
  windows: Array<{ x: number; y: number; phase: number | null }>;
  cap: 'flat' | 'dome' | 'spire';
}

/** First Cities towers: flat, rounded Kurzgesagt blocks with a grid of warm windows. */
export function buildTowers(rng: Rng, x0: number, x1: number, baseY: number, sc: number, n: number): Tower[] {
  const out: Tower[] = [];
  const span = (x1 - x0) / n;
  for (let k = 0; k < n; k++) {
    const w = (38 + rng() * 46) * sc;
    const h = (90 + rng() * 230) * sc * (k % 3 === 1 ? 1.25 : 1);
    const x = x0 + span * k + rng() * Math.max(0, span - w);
    const cols = Math.max(2, Math.floor(w / (13 * sc)));
    const rows = Math.max(3, Math.floor(h / (19 * sc)));
    const windows: Tower['windows'] = [];
    for (let r = 1; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rng() > 0.36) continue;
        windows.push({ x: x + ((c + 0.5) / cols) * w - 2.5 * sc, y: baseY - h + r * 19 * sc, phase: rng() < 0.35 ? rng() * 9 : null });
      }
    }
    out.push({ x, w, h, windows, cap: rng() < 0.2 ? 'spire' : rng() < 0.35 ? 'dome' : 'flat' });
  }
  return out;
}

/** The tower row. Windows carry `.lab-fc-window`, so the day/night sky can dim them as one. */
export function TowerRow({ towers, baseY, sc, fill = '#2a3a9a', cap = '#3a4cb4' }: { towers: Tower[]; baseY: number; sc: number; fill?: string; cap?: string }) {
  return (
    <g>
      {towers.map((t, i) => {
        const top = baseY - t.h;
        return (
          <g key={i}>
            {t.cap === 'spire' && <path d={`M${f1(t.x + t.w / 2 - 3 * sc)},${f1(top)} L${f1(t.x + t.w / 2)},${f1(top - 46 * sc)} L${f1(t.x + t.w / 2 + 3 * sc)},${f1(top)}Z`} fill={cap} />}
            {t.cap === 'dome' && <circle cx={t.x + t.w / 2} cy={top} r={t.w * 0.42} fill={cap} />}
            <rect x={t.x} y={top} width={t.w} height={t.h + 400 * sc} rx={7 * sc} fill={fill} />
            <rect x={t.x} y={top} width={t.w * 0.28} height={t.h + 400 * sc} rx={7 * sc} fill="#fff" opacity=".06" />
            <g className="lab-fc-windows">
              {t.windows.map((w, j) => (
                <rect
                  key={j}
                  className={w.phase === null ? 'lab-fc-window' : 'lab-fc-window lab-bd-window'}
                  style={w.phase === null ? undefined : delay(w.phase)}
                  x={f1(w.x)}
                  y={f1(w.y)}
                  width={5 * sc}
                  height={8 * sc}
                  rx={1.5 * sc}
                  fill="#ffd98a"
                />
              ))}
            </g>
          </g>
        );
      })}
    </g>
  );
}
