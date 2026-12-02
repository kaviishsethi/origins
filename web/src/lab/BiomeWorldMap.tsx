// Layer 0 · Solana Data Worlds map (/lab): an illustrated Kurzgesagt archipelago with the two live
// ecosystems joined by a lit trade route, and the Weekly Data Brief outpost in the south sea.
//   West Island · Token Launchpads & DEXs (five Solana venues)
//   East Island · RWAs vs. Wall Street (tokenized real-world assets)
//   South Outpost · Weekly Data Brief (opens the brief drawer)
// Each territory is a real button (its plaque) plus a clickable island; the plaque's numbers are live.
// Entering one hands the shell the island's screen position so the camera can dive into it.

import { useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { DexId, ExtinctionLabData, FieldDispatchData, RwaBiomeData } from '../../../shared/types.ts';
import { ArtSharedDefs, ArtSprite } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas, RiggedGecko } from '../anim/index.ts';
import { ATMOSPHERE_DEFS, createRng, filmFinish, plume, wisp } from '../world/atmosphere.ts';
import { FIRST_CITIES_PALETTE, PALETTES } from '../world/palettes.ts';
import { buildTowers, delay } from './BiomeBackdrop.tsx';
import type { BiomeId } from './biomes.ts';
import { dexEconomics, fmtShare, fmtUsdShort, pumpPairName, topHolder } from './labData.ts';
import type { Resource } from './useExtinctionLab.ts';
import { ArrowRightIcon } from './LabIcon.tsx';
import { GroupedTowerRow, useElementSize } from './worldKit.tsx';

const f1 = (n: number) => n.toFixed(1);

export type Territory = BiomeId | 'outpost';

const TERRITORIES = ['launchpads', 'rwa', 'outpost'] as const satisfies readonly Territory[];
/** The five venues, in the order the West Island card names them. */
const VENUE_IDS: readonly DexId[] = ['pump-fun', 'pumpswap', 'raydium', 'meteora', 'orca'];
const VENUES = ['Pump.fun', 'PumpSwap', 'Raydium', 'Meteora', 'Orca'];
/** Minimum clear space between stacked plaques on a phone. */
const PLAQUE_GAP = 16;

export interface MapAnchors {
  portrait: boolean;
  /** Island radius in px. */
  r: number;
  launchpads: [number, number];
  rwa: [number, number];
  outpost: [number, number];
}

/** Where the territories sit for a given viewport (the shell reuses this to rise back out of a biome). */
export function mapAnchors(w: number, h: number): MapAnchors {
  const portrait = w < 768 || h > w;
  if (portrait) {
    const r = Math.min(w * 0.22, h * 0.095);
    return { portrait, r, launchpads: [w * 0.5, h * 0.25], rwa: [w * 0.5, h * 0.56], outpost: [w * 0.3, h * 0.885] };
  }
  const r = Math.min(w * 0.15, h * 0.24);
  return { portrait, r, launchpads: [w * 0.28, h * 0.5], rwa: [w * 0.72, h * 0.47], outpost: [w * 0.5, h * 0.74] };
}

/** A soft, deterministic island outline: a noisy ellipse smoothed through its midpoints. */
function islandPath(cx: number, cy: number, rx: number, ry: number, seed: number): string {
  const rng = createRng(seed);
  const n = 16;
  const pts = Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    const k = 0.84 + rng() * 0.26;
    return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k] as const;
  });
  const mid = (i: number) => {
    const a = pts[i % n];
    const b = pts[(i + 1) % n];
    return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const;
  };
  let d = `M${f1(mid(0)[0])},${f1(mid(0)[1])}`;
  for (let i = 1; i <= n; i++) {
    const c = pts[i % n];
    const m = mid(i);
    d += ` Q${f1(c[0])},${f1(c[1])} ${f1(m[0])},${f1(m[1])}`;
  }
  return `${d}Z`;
}

export function BiomeWorldMap({
  lab,
  rwa,
  dispatch,
  reducedMotion,
  onEnter,
}: {
  lab: Resource<ExtinctionLabData>;
  rwa: Resource<RwaBiomeData>;
  dispatch: Resource<FieldDispatchData>;
  reducedMotion: boolean;
  onEnter: (t: Territory, origin: { x: number; y: number }) => void;
}) {
  const [ref, { w, h }] = useElementSize<HTMLDivElement>();
  const [hot, setHot] = useState<Territory | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const raf = useRef(0);

  const a = w && h ? mapAnchors(w, h) : null;
  const plaques = usePlaques(lab, rwa, dispatch);

  // Plaques are HTML, so their heights are only known after layout (live stats wrap differently). On
  // phones they stack in one column: measure them, then push each one down until it clears the one
  // above by PLAQUE_GAP, and keep the last one inside the screen.
  const plaqueRefs = useRef<Partial<Record<Territory, HTMLButtonElement | null>>>({});
  const [heights, setHeights] = useState<Partial<Record<Territory, number>>>({});
  useLayoutEffect(() => {
    const next: Partial<Record<Territory, number>> = {};
    for (const t of TERRITORIES) next[t] = plaqueRefs.current[t]?.offsetHeight ?? 0;
    setHeights((prev) => (TERRITORIES.every((t) => prev[t] === next[t]) ? prev : next));
  }, [w, h, plaques]);
  const tops: Partial<Record<Territory, number>> = {};
  if (a) {
    let floor = -Infinity;
    for (const t of TERRITORIES) {
      const below = t === 'outpost' ? (a.portrait ? -a.r * 0.55 : a.r * 0.32) : a.r * (a.portrait ? 0.72 : 0.78);
      let top = a[t][1] + below;
      if (a.portrait) {
        top = Math.max(top, floor + PLAQUE_GAP);
        if (t === 'outpost') top = Math.min(top, h - (heights[t] ?? 0) - 12);
        floor = top + (heights[t] ?? 0);
      }
      tops[t] = top;
    }
  }

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.pointerType !== 'mouse' || !w) return;
    const x = (e.clientX / w) * 2 - 1;
    const y = (e.clientY / h) * 2 - 1;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => setTilt({ x, y }));
  };
  const par = (depth: number) => ({ transform: `translate(${f1(-tilt.x * depth)}px, ${f1(-tilt.y * depth * 0.6)}px)` });

  const enter = (t: Territory) => {
    if (!a) return;
    const [x, y] = a[t];
    onEnter(t, { x, y });
  };
  const hover = (t: Territory | null) => () => setHot(t);

  return (
    <div ref={ref} className={`lab-map${reducedMotion ? ' is-still' : ''}`} onPointerMove={onMove}>
      {a && <MapScene w={w} h={h} a={a} hot={hot} par={par} reducedMotion={reducedMotion} onEnter={enter} onHover={setHot} />}
      <ParticleCanvas mode="stars" intensity={0.35} scrollVelocity={0} reducedMotion={reducedMotion} showGrain />

      <header className="lab-map-head">
        <h1 className="lab-world-title">Solana Data Worlds</h1>
        <p className="lab-map-sub">Pick a live ecosystem to enter. Walk to any milestone to open its Data Board.</p>
      </header>

      {a &&
        TERRITORIES.map((t) => {
          const [x] = a[t];
          const p = plaques[t];
          const px = t === 'outpost' && a.portrait ? Math.min(w - 126, x + a.r * 0.5 + 112) : Math.max(150, Math.min(w - 150, x));
          return (
            <button
              key={t}
              ref={(el) => {
                plaqueRefs.current[t] = el;
              }}
              type="button"
              className={`lab-map-plaque is-${t}${p.featured ? ' is-featured' : ''}${hot === t ? ' is-hot' : ''}`}
              style={{ left: `${f1(px)}px`, top: `${f1(tops[t] ?? 0)}px` }}
              onClick={() => enter(t)}
              onPointerEnter={hover(t)}
              onPointerLeave={hover(null)}
              onFocus={hover(t)}
              onBlur={hover(null)}
            >
              <strong>{p.title}</strong>
              <span className="lab-map-stat">{p.stat}</span>
              <span className="lab-map-cta">
                {p.cta}
                <ArrowRightIcon />
              </span>
            </button>
          );
        })}
    </div>
  );
}

function usePlaques(lab: Resource<ExtinctionLabData>, rwa: Resource<RwaBiomeData>, dispatch: Resource<FieldDispatchData>) {
  return useMemo(() => {
    let hatch = lab.loading ? 'Reading 24h volume and fees across five venues…' : VENUES.join(', ');
    if (lab.data) {
      // Protocol-wide volume and fees (DeFiLlama) only: never a survival rate on the map.
      const e = dexEconomics(lab.data);
      const names = VENUE_IDS.map((id) => lab.data?.dexes.find((d) => d.dexId === id)?.name).filter(Boolean);
      hatch = [
        e.totalVolume24hUsd > 0 ? `${fmtUsdShort(e.totalVolume24hUsd)} 24h DEX vol${e.protocolWide ? '' : ' (top pools)'}` : '',
        e.totalFees24hUsd ? `${fmtUsdShort(e.totalFees24hUsd)}/day fees` : '',
        e.pumpFeeSharePct !== null ? `${pumpPairName(e)} = ${Math.round(e.pumpFeeSharePct)}% of fees` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      if (!hatch) hatch = (names.length ? names : VENUES).join(', ');
    }
    let city = rwa.loading ? 'Reading tokenized markets…' : 'Tokenized stocks, gold and dollars';
    if (rwa.data) {
      // Floors, never rounded up: "120+ live Solana RWAs", "$582M+ TVL".
      const count = rwa.data.solanaCatalog?.totalCount ?? 0;
      const tvl = rwa.data.totalSolanaRwaTvlUsd ?? 0;
      const top = topHolder(rwa.data);
      const eq = rwa.data.tradfiScale.find((s) => s.id === 'equities');
      city = [
        count > 0 ? `${count >= 20 ? `${Math.floor(count / 10) * 10}+` : count} live Solana RWAs` : eq ? `${fmtShare(eq.sharePct)} of US stocks onchain` : '',
        tvl > 0 ? `${fmtUsdShort(Math.floor(tvl / 1e6) * 1e6)}+ TVL` : '',
        top ? `24/7 $${top.symbol}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
    }
    return {
      launchpads: { title: 'Token Launchpads & DEXs', stat: hatch, cta: 'Explore DEXs', featured: false },
      rwa: { title: 'RWAs vs. Wall Street', stat: city, cta: 'Explore RWAs', featured: true },
      outpost: {
        title: 'Weekly Data Brief',
        stat: dispatch.data ? `${dispatch.data.weekLabel} · X thread · CSV/JSON` : 'X thread · CSV/JSON',
        cta: 'Open Brief',
        featured: false,
      },
    };
  }, [lab.data, lab.loading, rwa.data, rwa.loading, dispatch.data]);
}

// --- The illustrated map ----------------------------------------------------------------------

function MapScene({
  w,
  h,
  a,
  hot,
  par,
  reducedMotion,
  onEnter,
  onHover,
}: {
  w: number;
  h: number;
  a: MapAnchors;
  hot: Territory | null;
  par: (depth: number) => { transform: string };
  reducedMotion: boolean;
  onEnter: (t: Territory) => void;
  onHover: (t: Territory | null) => void;
}) {
  const scene = useMemo(() => {
    const rng = createRng(1209);
    const waves: string[] = [];
    for (let i = 0; i < Math.round((w * h) / 26000); i++) {
      const x = rng() * w;
      const y = rng() * h;
      const s = 10 + rng() * 16;
      waves.push(`M${f1(x - s)},${f1(y)} q${f1(s / 2)},${f1(-s * 0.45)} ${f1(s)},0 q${f1(s / 2)},${f1(s * 0.45)} ${f1(s)},0`);
    }
    const clouds =
      wisp(w * 0.06, h * 0.16, Math.min(380, w * 0.3), 46, '#c8d2ff', 0.14) +
      wisp(w * 0.62, h * 0.08, Math.min(440, w * 0.34), 52, '#c8d2ff', 0.12) +
      wisp(w * 0.3, h * 0.93, Math.min(360, w * 0.3), 40, '#c8d2ff', 0.1);
    const [wx, wy] = a.launchpads;
    const [ex, ey] = a.rwa;
    const [ox, oy] = a.outpost;
    const route = a.portrait
      ? `M${f1(wx + a.r * 0.5)},${f1(wy + a.r * 0.3)} C${f1(w * 0.98)},${f1(wy + a.r)} ${f1(w * 0.98)},${f1(ey - a.r)} ${f1(ex + a.r * 0.55)},${f1(ey - a.r * 0.25)}`
      : `M${f1(wx + a.r * 0.7)},${f1(wy - a.r * 0.35)} Q${f1((wx + ex) / 2)},${f1(Math.min(wy, ey) - a.r * 1.35)} ${f1(ex - a.r * 0.7)},${f1(ey - a.r * 0.35)}`;
    const branch = `M${f1(ox)},${f1(oy - a.r * 0.18)} Q${f1(ox + (a.portrait ? a.r : 0))},${f1((oy + Math.max(wy, ey)) / 2)} ${f1(a.portrait ? ex - a.r * 0.4 : (wx + ex) / 2)},${f1(a.portrait ? ey + a.r * 0.6 : Math.max(wy, ey) + a.r * 0.4)}`;
    const towers = buildTowers(createRng(77), ex - a.r * 0.62, ex + a.r * 0.62, ey + a.r * 0.08, a.r / 260, 7);
    return { waves: waves.join(' '), clouds, route, branch, towers };
  }, [w, h, a]);

  const hatch = PALETTES.asteroid;
  const city = FIRST_CITIES_PALETTE;
  const [wx, wy] = a.launchpads;
  const [ex, ey] = a.rwa;
  const [ox, oy] = a.outpost;
  const r = a.r;
  const sc = r / 200;
  const props = (t: Territory) => ({
    className: `lab-map-island is-${t}${hot === t ? ' is-hot' : ''}`,
    onClick: () => onEnter(t),
    onPointerEnter: () => onHover(t),
    onPointerLeave: () => onHover(null),
  });

  return (
    <svg className="lab-map-svg" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden>
      <g dangerouslySetInnerHTML={{ __html: ATMOSPHERE_DEFS }} />
      <ArtSharedDefs />
      <defs>
        <radialGradient id="map-ocean" cx=".5" cy=".42" r=".8">
          <stop offset="0" stopColor="#1d3f8f" />
          <stop offset=".6" stopColor="#14296a" />
          <stop offset="1" stopColor="#0b1440" />
        </radialGradient>
        <radialGradient id="map-shallow-hot">
          <stop offset=".55" stopColor="#ff8a3a" stopOpacity=".3" />
          <stop offset="1" stopColor="#ff8a3a" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="map-shallow-cool">
          <stop offset=".55" stopColor="#7a92ff" stopOpacity=".34" />
          <stop offset="1" stopColor="#7a92ff" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="map-lh-beam" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#fff1b0" stopOpacity=".75" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
        </linearGradient>
        <radialGradient id="map-lh-halo">
          <stop offset="0" stopColor="#fff1b0" stopOpacity=".9" />
          <stop offset=".35" stopColor="#ffb347" stopOpacity=".35" />
          <stop offset="1" stopColor="#ffb347" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="map-shallow-mint">
          <stop offset=".3" stopColor="#4fd1a5" stopOpacity=".3" />
          <stop offset="1" stopColor="#4fd1a5" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill="url(#map-ocean)" />

      {/* Latitude lines and edge ticks: an atlas, quietly. */}
      <g className="lab-map-grid">
        {[0.2, 0.4, 0.6, 0.8].map((f, i) => (
          <g key={f}>
            <line x1={0} x2={w} y1={h * f} y2={h * f} />
            <text x={w - 12} y={h * f - 6} textAnchor="end">
              {[40, 20, 0, 20][i]}°{i < 2 ? 'N' : i === 2 ? '' : 'S'}
            </text>
          </g>
        ))}
        {[0.25, 0.5, 0.75].map((f) => (
          <line key={f} x1={w * f} x2={w * f} y1={0} y2={h} />
        ))}
      </g>

      <g className="lab-map-layer" style={par(6)}>
        <path className="lab-map-waves" d={scene.waves} />
      </g>

      <g className="lab-map-layer" style={par(10)}>
        {/* Trade route between the two living territories, and the outpost's supply line. */}
        <path d={scene.route} className="lab-map-route-glow" />
        <path d={scene.route} className="lab-map-route" />
        <path d={scene.branch} className="lab-map-branch" />

        {/* WEST ISLAND · Volcanic Hatchery */}
        <g {...props('launchpads')}>
          <circle cx={wx} cy={wy} r={r * 1.55} fill="url(#map-shallow-hot)" className="lab-map-shallow" />
          <Bathymetry cx={wx} cy={wy + r * 0.18} rx={r * 1.02} ry={r * 0.6} seed={11} />
          <circle cx={wx} cy={wy + r * 0.1} r={r * 1.05} className="lab-map-beacon" style={delay(0)} />
          <Cliffs cx={wx} cy={wy + r * 0.14} rx={r * 1.02} ry={r * 0.6} r={r} seed={11} bands={[hatch.ground[4], hatch.ground[3], '#b9875a']} />
          <Foam cx={wx} cy={wy + r * 0.14} rx={r * 1.02} ry={r * 0.6} seed={11} />
          <path d={islandPath(wx, wy + r * 0.14, r * 1.02, r * 0.6, 11)} fill="#f0d9a8" opacity=".9" />
          <path d={islandPath(wx, wy + r * 0.08, r * 0.94, r * 0.54, 11)} fill={hatch.ground[1]} />
          <path d={islandPath(wx, wy - r * 0.02, r * 0.78, r * 0.42, 23)} fill={hatch.ground[2]} />
          <path d={islandPath(wx + r * 0.06, wy - r * 0.12, r * 0.5, r * 0.28, 31)} fill={hatch.far} />
          <ellipse cx={wx + r * 0.08} cy={wy - r * 0.2} rx={r * 0.3} ry={r * 0.12} fill="url(#origins-hot)" className="lab-map-caldera" />
          <ellipse cx={wx + r * 0.08} cy={wy - r * 0.2} rx={r * 0.16} ry={r * 0.05} fill="#ffb347" />
          <g className="lab-bd-cracks">
            <path d={`M${f1(wx + r * 0.1)},${f1(wy - r * 0.16)} q${f1(-r * 0.12)},${f1(r * 0.12)} ${f1(-r * 0.34)},${f1(r * 0.2)} t${f1(-r * 0.2)},${f1(r * 0.1)}`} className="lab-map-vein" />
            <path d={`M${f1(wx + r * 0.16)},${f1(wy - r * 0.15)} q${f1(r * 0.14)},${f1(r * 0.1)} ${f1(r * 0.3)},${f1(r * 0.24)}`} className="lab-map-vein" />
          </g>
          {hatch.smoke && <g className="lab-bd-plume" dangerouslySetInnerHTML={{ __html: plume(wx + r * 0.08, wy - r * 0.24, sc * 0.2, hatch.smoke) }} />}
          <ArtSprite name="lava-rocks" x={wx - r * 0.42} y={wy + r * 0.12} scale={sc * 0.55} />
          {[-0.12, 0.08].map((dx, i) => (
            <g key={dx} className="lab-bd-egg" style={{ ...delay(i * 1.4), transformOrigin: `${f1(wx + r * (0.34 + dx))}px ${f1(wy + r * 0.2)}px` }}>
              <ArtSprite name="egg" x={wx + r * (0.34 + dx)} y={wy + r * 0.2} scale={sc * (0.7 - i * 0.12)} shadow={18 * sc} />
            </g>
          ))}
          <RiggedGecko x={wx - r * 0.08} y={wy + r * 0.02} scale={sc * 0.5} pose="walk" reducedMotion={reducedMotion} />
        </g>

        {/* EAST METROPOLIS · First Cities */}
        <g {...props('rwa')}>
          <circle cx={ex} cy={ey} r={r * 1.55} fill="url(#map-shallow-cool)" className="lab-map-shallow" />
          <Bathymetry cx={ex} cy={ey + r * 0.2} rx={r * 1.0} ry={r * 0.58} seed={41} />
          <circle cx={ex} cy={ey + r * 0.1} r={r * 1.05} className="lab-map-beacon is-cool" style={delay(1.1)} />
          <Cliffs cx={ex} cy={ey + r * 0.16} rx={r * 1.0} ry={r * 0.58} r={r} seed={41} bands={[city.ground[4], city.ground[3], '#8f9ad8']} />
          <Foam cx={ex} cy={ey + r * 0.16} rx={r * 1.0} ry={r * 0.58} seed={41} />
          <path d={islandPath(ex, ey + r * 0.16, r * 1.0, r * 0.58, 41)} fill="#dfe5ff" opacity=".85" />
          <path d={islandPath(ex, ey + r * 0.1, r * 0.92, r * 0.52, 41)} fill={city.ground[1]} />
          <clipPath id="map-city-clip">
            <rect x={ex - r * 1.2} y={ey - r * 2} width={r * 2.4} height={r * 2.2} />
          </clipPath>
          <g className="lab-map-skyline" clipPath="url(#map-city-clip)">
            <GroupedTowerRow towers={scene.towers} baseY={ey + r * 0.08} sc={r / 260} />
          </g>
          <path d={islandPath(ex, ey + r * 0.26, r * 0.86, r * 0.34, 53)} fill={city.ground[2]} />
          <ArtSprite name="first-cities" x={ex + r * 0.42} y={ey + r * 0.3} scale={sc * 0.42} />
          <AnimatedCreature name="shellback" x={ex - r * 0.36} y={ey + r * 0.32} scale={sc * 0.42} phaseSeed="map-city" reducedMotion={reducedMotion} />
          <g className="lab-map-moon">
            <circle cx={ex + r * 0.62} cy={ey - r * 0.86} r={r * 0.13} fill="#eef1ff" />
            <circle cx={ex + r * 0.68} cy={ey - r * 0.89} r={r * 0.11} fill="#14296a" />
          </g>
        </g>

        {/* SOUTH OUTPOST · Field Dispatch beacon */}
        <g {...props('outpost')}>
          <circle cx={ox} cy={oy} r={r * 0.62} fill="url(#map-shallow-mint)" className="lab-map-shallow" />
          <circle cx={ox} cy={oy} r={r * 0.34} className="lab-map-beacon is-mint" style={delay(0.6)} />
          <Outpost x={ox} y={oy} r={r} rock={hatch.ground[2]} cliff={hatch.ground[4]} />
        </g>
      </g>

      <g className="lab-map-layer lab-map-clouds" style={par(18)} dangerouslySetInnerHTML={{ __html: scene.clouds }} />
      <Compass x={a.portrait ? w - 32 : w - 64} y={a.portrait ? h * 0.47 : h - 74} />
      <g pointerEvents="none" dangerouslySetInnerHTML={{ __html: filmFinish(w, h, true, false) }} />
    </svg>
  );
}

/** Concentric depth rings around an island: the shelf falling away into the deep. */
function Bathymetry({ cx, cy, rx, ry, seed }: { cx: number; cy: number; rx: number; ry: number; seed: number }) {
  return (
    <g className="lab-map-depth" aria-hidden>
      {[1.2, 1.42, 1.7].map((k, i) => (
        <path key={k} d={islandPath(cx, cy, rx * k, ry * k, seed)} style={{ opacity: 0.32 - i * 0.09 }} />
      ))}
    </g>
  );
}

/**
 * The island's sculpted underside: the same coastline dropped in steps, darkest at the bottom, so its
 * edge reads as layered rock strata and a cliff face above the sea rather than a flat plate.
 */
function Cliffs({ cx, cy, rx, ry, r, seed, bands }: { cx: number; cy: number; rx: number; ry: number; r: number; seed: number; bands: [string, string, string] }) {
  return (
    <g aria-hidden>
      <ellipse cx={cx} cy={cy + r * 0.34} rx={rx * 1.02} ry={ry * 0.62} fill="#0b1440" opacity=".45" />
      {[0.24, 0.16, 0.08].map((dy, i) => (
        <path key={dy} d={islandPath(cx, cy + r * dy, rx * (0.97 + i * 0.01), ry * (0.96 + i * 0.01), seed)} fill={bands[i]} />
      ))}
      {/* Strata lines across the cliff face. */}
      <path d={islandPath(cx, cy + r * 0.2, rx * 0.975, ry * 0.965, seed)} fill="none" stroke="#fff" strokeOpacity=".08" strokeWidth={Math.max(1, r * 0.01)} />
    </g>
  );
}

/** Two broken rings of surf drifting around the shore. */
function Foam({ cx, cy, rx, ry, seed }: { cx: number; cy: number; rx: number; ry: number; seed: number }) {
  return (
    <g className="lab-map-foam" aria-hidden>
      <path d={islandPath(cx, cy + ry * 0.12, rx * 1.07, ry * 1.1, seed)} />
      <path d={islandPath(cx, cy + ry * 0.16, rx * 1.15, ry * 1.2, seed)} className="is-outer" />
    </g>
  );
}

/** The Field Dispatch outpost: a rock, a wooden dock with the dispatch flag, and a striped lighthouse. */
function Outpost({ x, y, r, rock, cliff }: { x: number; y: number; r: number; rock: string; cliff: string }) {
  const lx = x - r * 0.06;
  const base = y - r * 0.01;
  const hgt = r * 0.5;
  const top = base - hgt;
  const wb = r * 0.075;
  const wt = r * 0.05;
  const half = (yy: number) => wt + (wb - wt) * ((yy - top) / hgt);
  const band = (y0: number, y1: number) => `M${f1(lx - half(y1))},${f1(y1)} L${f1(lx - half(y0))},${f1(y0)} L${f1(lx + half(y0))},${f1(y0)} L${f1(lx + half(y1))},${f1(y1)}Z`;
  const stripes = [0, 1, 2, 3, 4].map((i) => [top + (hgt * i) / 5, top + (hgt * (i + 1)) / 5] as const);
  const lantern = top - r * 0.05;
  const plankY = y + r * 0.05;
  const dock0 = x + r * 0.14;
  const dock1 = x + r * 0.56;
  const beam = r * 1.1;
  return (
    <g>
      <path d={islandPath(x, y + r * 0.1, r * 0.27, r * 0.12, 61)} fill={cliff} />
      <path d={islandPath(x, y + r * 0.04, r * 0.26, r * 0.11, 61)} fill={rock} />
      {/* Dock: posts, deck, plank seams. */}
      {[0.2, 0.34, 0.48].map((f) => (
        <rect key={f} x={x + r * f} y={plankY} width={r * 0.022} height={r * 0.1} rx={r * 0.006} fill="#5a3a22" />
      ))}
      <rect x={dock0} y={plankY - r * 0.02} width={dock1 - dock0} height={r * 0.045} rx={r * 0.01} fill="#a8723f" />
      <rect x={dock0} y={plankY - r * 0.02} width={dock1 - dock0} height={r * 0.012} rx={r * 0.006} fill="#d9a066" />
      {[0.22, 0.3, 0.38, 0.46].map((f) => (
        <line key={f} x1={x + r * f} x2={x + r * f} y1={plankY - r * 0.018} y2={plankY + r * 0.024} stroke="#5a3a22" strokeOpacity=".6" strokeWidth={Math.max(0.6, r * 0.005)} />
      ))}
      <ArtSprite name="flag" x={dock1 - r * 0.05} y={plankY - r * 0.02} scale={(r / 200) * 0.34} />
      {/* Lighthouse: the soft sweeping beam behind, then the tower. */}
      <g transform={`translate(${f1(lx)} ${f1(lantern)})`}>
        <circle r={r * 0.26} fill="url(#map-lh-halo)" className="lab-map-lh-halo" />
        <g className="lab-map-lh-beam">
          <path d={`M0,0 L${f1(beam)},${f1(-r * 0.1)} L${f1(beam)},${f1(r * 0.1)}Z`} fill="url(#map-lh-beam)" />
          <path d={`M0,0 L${f1(-beam)},${f1(-r * 0.1)} L${f1(-beam)},${f1(r * 0.1)}Z`} fill="url(#map-lh-beam)" />
        </g>
      </g>
      <ellipse cx={lx} cy={base + r * 0.01} rx={wb * 1.6} ry={r * 0.02} fill="#0b0a24" opacity=".35" />
      {stripes.map(([y0, y1], i) => (
        <path key={i} d={band(y0, y1)} fill={i % 2 === 0 ? '#e0484f' : '#f2f0fa'} />
      ))}
      <rect x={lx - wt} y={top} width={wt * 0.55} height={hgt} fill="#fff" opacity=".14" />
      <rect x={lx - wt * 1.5} y={top - r * 0.018} width={wt * 3} height={r * 0.022} rx={r * 0.006} fill="#2a2342" />
      <rect x={lx - wt * 0.8} y={lantern - r * 0.03} width={wt * 1.6} height={r * 0.05} rx={r * 0.008} fill="#ffd98a" />
      <path d={`M${f1(lx - wt * 1.05)},${f1(lantern - r * 0.03)} Q${f1(lx)},${f1(lantern - r * 0.1)} ${f1(lx + wt * 1.05)},${f1(lantern - r * 0.03)}Z`} fill="#e0484f" />
    </g>
  );
}

function Compass({ x, y }: { x: number; y: number }) {
  return (
    <g className="lab-map-compass" transform={`translate(${f1(x)} ${f1(y)})`}>
      <circle r={22} />
      <path d="M0,-18 L5,0 L0,18 L-5,0Z" />
      <path d="M-18,0 L0,4 L18,0 L0,-4Z" opacity=".5" />
      <text y={-26} textAnchor="middle">
        N
      </text>
    </g>
  );
}
