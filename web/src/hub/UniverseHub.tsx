// The Origins Universe (/): three living worlds floating in one Kurzgesagt sky.
//   West   · Solana's Life   — an island whose crest is the real SOL price mountain, gecko on the ridge
//   Centre · Solana Wrapped  — the collector vault, a levitating gold foil pack flanked by two cards
//   East   · Data Biome      — twin shelves: a launchpad volcano and the RWA glass towers
// Each world is a clickable island plus a real button (its plaque) with live numbers. Entering one
// hands App the island's screen position so the camera dives into it; App reuses `universeAnchors`
// to rise back out onto the same island. The Data Biome first opens its two-door threshold
// (BiomeDoors.tsx), and the chosen door is where the dive starts.

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import type { ExtinctionLabData, RwaBiomeData, WorldData } from '../../../shared/types.ts';
import { ArtSharedDefs, ArtSprite } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas, RiggedGecko, sound } from '../anim/index.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ATMOSPHERE_DEFS, createRng, filmFinish, wisp } from '../world/atmosphere.ts';
import { wrappedYearDaily, type WrappedDeck } from '../wrapped/wrappedDeck.ts';
import { fmtUsdShort } from '../lab/labData.ts';
import { useApi, useRwaData } from '../lab/useExtinctionLab.ts';
import { useElementSize } from '../lab/worldKit.tsx';
import { BiomeDoors, type DoorDive, type DoorId } from './BiomeDoors.tsx';
import '../styles/universe.css';

export type WorldId = 'solana' | 'wallet' | 'lab';

const WORLDS = ['solana', 'wallet', 'lab'] as const satisfies readonly WorldId[];

/** The destination sky each dive blooms into. */
export const WORLD_TINT: Record<WorldId, string> = { solana: '#245ec9', wallet: '#1b1444', lab: '#14296a' };
/** The Universe's own sky, for the rise back out. */
export const UNIVERSE_TINT = '#132158';

/** Cards in the Solana Wrapped pack (nine moments, the last a Holo). */
const PACK_SIZE = 9;

const f1 = (n: number) => n.toFixed(1);

export interface UniverseAnchors {
  portrait: boolean;
  /** Island radius in px. */
  r: number;
  solana: [number, number];
  wallet: [number, number];
  lab: [number, number];
}

/** The featured centre world floats a little larger on wide screens. */
export const worldRadius = (a: UniverseAnchors, id: WorldId): number => (id === 'wallet' && !a.portrait ? a.r * 1.1 : a.r);

/** Where the three worlds float for a given viewport. */
export function universeAnchors(w: number, h: number): UniverseAnchors {
  const portrait = w < 768 || h > w;
  if (portrait) {
    // Three rows under the hero: island on the left, plaque on the right.
    const top = Math.min(h * 0.2, 180);
    const rowH = (h - 44 - top) / 3;
    const r = Math.min(w * 0.2, rowH * 0.36);
    const x = w * 0.24;
    const row = (i: number): [number, number] => [x, top + rowH * (i + 0.5) + r * 0.15];
    return { portrait, r, solana: row(0), wallet: row(1), lab: row(2) };
  }
  const r = Math.min(w * 0.118, h * 0.195);
  return { portrait, r, solana: [w * 0.21, h * 0.51], wallet: [w * 0.5, h * 0.44], lab: [w * 0.79, h * 0.51] };
}

interface Plaque {
  title: string;
  /** Live figures; each stays on one line, lines break only between them. */
  stat: string[];
  cta: string;
}

export function UniverseHub({
  world,
  reducedMotion,
  onEnter,
}: {
  world: WorldData;
  reducedMotion: boolean;
  onEnter: (id: WorldId, origin: { x: number; y: number }, opts?: { search?: string; tint?: string }) => void;
}) {
  const [ref, { w, h }] = useElementSize<HTMLDivElement>();
  const [hot, setHot] = useState<WorldId | null>(null);
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const raf = useRef(0);
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);

  // Live stats load beside the scene and never block it.
  const rwa = useRwaData();
  const lab = useApi<ExtinctionLabData>('/api/extinction-lab');
  const doorStats = useDoorStats(rwa.data, rwa.loading, lab.data, lab.loading);
  const plaques = usePlaques(world, doorStats.plaque);
  const [doors, setDoors] = useState(false);
  const labPlaque = useRef<HTMLButtonElement>(null);
  // Closing the threshold hands focus back to the Biome's plaque once it is visible again.
  const hadDoors = useRef(false);
  useEffect(() => {
    if (hadDoors.current && !doors) labPlaque.current?.focus({ preventScroll: true });
    hadDoors.current = doors;
  }, [doors]);

  const a = w && h ? universeAnchors(w, h) : null;

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.pointerType !== 'mouse' || !w) return;
    const x = (e.clientX / w) * 2 - 1;
    const y = (e.clientY / h) * 2 - 1;
    cancelAnimationFrame(raf.current);
    raf.current = requestAnimationFrame(() => setTilt({ x, y }));
  };
  const par = (depth: number) => ({ transform: `translate(${f1(-tilt.x * depth)}px, ${f1(-tilt.y * depth * 0.6)}px)` });

  const enter = (id: WorldId) => {
    if (!a) return;
    if (id === 'lab') {
      sound.playTap();
      setHot(null);
      setDoors(true);
      return;
    }
    const [x, y] = a[id];
    onEnter(id, { x, y });
  };
  const closeDoors = () => setDoors(false);
  const diveDoor = (origin: { x: number; y: number }, dive: DoorDive) => onEnter('lab', origin, dive);
  const hover = (id: WorldId | null) => () => setHot(id);

  const plaqueStyle = (id: WorldId) => {
    if (!a) return undefined;
    const [x, y] = a[id];
    if (a.portrait) {
      const left = x + a.r * 1.08;
      return { left: `${f1(left)}px`, top: `${f1(y - a.r * 0.15)}px`, width: `${f1(Math.min(340, w - left - 16))}px` };
    }
    const pw = Math.min(268, w * 0.27);
    const cx = Math.max(pw / 2 + 12, Math.min(w - pw / 2 - 12, x));
    return { left: `${f1(cx - pw / 2)}px`, top: `${f1(y + worldRadius(a, id) * 0.8)}px`, width: `${f1(pw)}px` };
  };

  return (
    <div ref={ref} className={`uni${a?.portrait ? ' is-portrait' : ''}${reducedMotion ? ' is-still' : ''}${doors ? ' has-doors' : ''}`} onPointerMove={onMove}>
      {a && <UniverseScene w={w} h={h} a={a} world={world} hot={hot} par={par} reducedMotion={reducedMotion} onEnter={enter} onHover={setHot} />}
      <ParticleCanvas mode="stars" intensity={0.42} scrollVelocity={0} reducedMotion={reducedMotion} showGrain />

      <header className="uni-top">
        <div className="origins-brand uni-brand">
          <img src={markUrl} alt="" className="origins-brand-mark" />
          <div className="origins-brand-text">
            <span className="origins-brand-name">Origins</span>
            <span className="origins-brand-src uni-brand-src">
              <Attribution variant="compact" />
            </span>
          </div>
        </div>
        <button
          type="button"
          className="origins-icon-btn origins-sound"
          onClick={() => sound.toggleMute()}
          aria-pressed={!muted}
          aria-label={muted ? 'Turn sound on' : 'Mute sound'}
          title={muted ? 'Sound off' : 'Sound on'}
        >
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
            {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
          </svg>
        </button>
      </header>

      <header className="uni-head">
        <h1 className="uni-title">Three Living Worlds of Solana</h1>
        <p className="uni-sub">Click any world to dive inside.</p>
      </header>

      {a && (
        <nav className="uni-plaques" aria-label="Origins worlds">
          {WORLDS.map((id) => {
            const p = plaques[id];
            return (
              <button
                key={id}
                ref={id === 'lab' ? labPlaque : undefined}
                type="button"
                className={`uni-plaque is-${id}${hot === id ? ' is-hot' : ''}`}
                style={plaqueStyle(id)}
                onClick={() => enter(id)}
                onPointerEnter={hover(id)}
                onPointerLeave={hover(null)}
                onFocus={hover(id)}
                onBlur={hover(null)}
              >
                <strong>{p.title}</strong>
                <span className="uni-stat">
                  {p.stat.map((part, i) => (
                    <span key={i}>
                      {i > 0 && ' · '}
                      <span className="uni-stat-part">{part}</span>
                    </span>
                  ))}
                </span>
                <span className="uni-cta">{p.cta}</span>
              </button>
            );
          })}
        </nav>
      )}

      <footer className="uni-foot">
        <Attribution variant="footer" /> · DeFiLlama
      </footer>

      {doors && <BiomeDoors stats={doorStats} reducedMotion={reducedMotion} onDive={diveDoor} onClose={closeDoors} />}
    </div>
  );
}

/** Live figures for the Biome's two worlds, shared by its plaque and its two doors. */
function useDoorStats(
  rwa: RwaBiomeData | null,
  rwaLoading: boolean,
  lab: ExtinctionLabData | null,
  labLoading: boolean,
): Record<DoorId, string[]> & { plaque: string[] } {
  return useMemo(() => {
    // Floors, never rounded up: "2,700+ Solana RWAs", "$591M+ TVL".
    const count = rwa?.solanaCatalog?.totalCount ?? 0;
    const tvl = rwa?.totalSolanaRwaTvlUsd ?? 0;
    const dexes = lab?.dexes.length ?? 0;
    const pools = lab?.totalSampledPools ?? 0;
    const rwaParts = [
      count > 0 ? `${count >= 20 ? `${(Math.floor(count / 10) * 10).toLocaleString('en-US')}+` : count} Solana RWAs` : '',
      tvl > 0 ? `${fmtUsdShort(Math.floor(tvl / 1e6) * 1e6)}+ TVL` : '',
    ].filter(Boolean);
    const dexCount = dexes > 0 ? `${dexes} live DEXs` : '';
    const dexParts = [dexCount, pools > 0 ? `${pools.toLocaleString('en-US')} pools sampled` : ''].filter(Boolean);
    const plaque = [...rwaParts, dexCount].filter(Boolean);
    return {
      plaque: plaque.length ? plaque : [rwaLoading || labLoading ? 'Reading live RWAs and DEXs…' : 'Tokenized RWAs and live Solana DEXs'],
      rwa: rwaParts.length ? rwaParts : [rwaLoading ? 'Reading live RWAs…' : 'Tokenized assets on Solana'],
      dex: dexParts.length ? dexParts : [labLoading ? 'Reading live DEXs…' : 'Live Solana DEXs'],
    };
  }, [rwa, rwaLoading, lab, labLoading]);
}

function usePlaques(world: WorldData, biome: string[]): Record<WorldId, Plaque> {
  const life = useMemo(() => {
    const years = (Date.parse(world.latestDate) - Date.parse(world.genesisDate)) / (365.25 * 864e5);
    return [`SOL $${world.livePrice.usd.toFixed(2)}`, Number.isFinite(years) ? `${years.toFixed(1)} years` : '', world.eras.length ? `${world.eras.length} market eras` : '']
      .filter(Boolean);
  }, [world]);

  const wrapped = useMemo(() => {
    const year = wrappedYearDaily(world);
    const last = year[year.length - 1]?.date ?? world.latestDate;
    const dex = year.reduce((s, d) => s + (d.dexVolumeUsd !== undefined && Number.isFinite(d.dexVolumeUsd) ? d.dexVolumeUsd : 0), 0);
    return [`${last.slice(0, 4)} Wrapped`, dex > 0 ? `${fmtUsdShort(dex, 2)} DEX year` : '', `${PACK_SIZE}-card pack`].filter(Boolean);
  }, [world]);

  return {
    solana: { title: 'Solana’s Life', stat: life, cta: 'Dive into history →' },
    wallet: { title: 'Solana Wrapped', stat: wrapped, cta: 'Rip a pack →' },
    lab: { title: 'Data Biome', stat: biome, cta: 'Enter the biome →' },
  };
}

// --- The illustrated universe -----------------------------------------------------------------

const ACCENT: Record<WorldId, string> = { solana: '#58b947', wallet: '#f4b942', lab: '#4fd1a5' };

function UniverseScene({
  w,
  h,
  a,
  world,
  hot,
  par,
  reducedMotion,
  onEnter,
  onHover,
}: {
  w: number;
  h: number;
  a: UniverseAnchors;
  world: WorldData;
  hot: WorldId | null;
  par: (depth: number) => { transform: string };
  reducedMotion: boolean;
  onEnter: (id: WorldId) => void;
  onHover: (id: WorldId | null) => void;
}) {
  const scene = useMemo(() => {
    const cx = w / 2;
    const cy = a.portrait ? h * 0.56 : h * 0.55;
    const rings = [0.36, 0.52, 0.7].map((k) => ({ rx: w * k * (a.portrait ? 1.6 : 1), ry: w * k * (a.portrait ? 1.1 : 0.27) }));
    const backClouds =
      wisp(w * 0.02, h * 0.3, Math.min(360, w * 0.3), 40, '#c8d2ff', 0.08) + wisp(w * 0.7, h * 0.2, Math.min(420, w * 0.34), 46, '#c8d2ff', 0.07);
    const frontClouds =
      wisp(-w * 0.04, h * 0.95, Math.min(420, w * 0.4), 44, '#c8d2ff', 0.12) + wisp(w * 0.66, h * 0.99, Math.min(460, w * 0.4), 48, '#c8d2ff', 0.1);
    // Constellation arcs linking the worlds, each a quadratic with beads along it.
    const link = (p: [number, number], q: [number, number]) => {
      const lift = a.r * (a.portrait ? 0 : 1.05);
      const p0: [number, number] = a.portrait ? [p[0] - a.r * 0.9, p[1] + a.r * 0.2] : [p[0] + a.r * 0.95, p[1] - a.r * 0.55];
      const p2: [number, number] = a.portrait ? [q[0] - a.r * 0.9, q[1] - a.r * 0.5] : [q[0] - a.r * 0.95, q[1] - a.r * 0.55];
      const c: [number, number] = a.portrait ? [Math.max(8, p[0] - a.r * 1.5), (p0[1] + p2[1]) / 2] : [(p0[0] + p2[0]) / 2, Math.min(p0[1], p2[1]) - lift];
      const at = (t: number): [number, number] => [
        (1 - t) ** 2 * p0[0] + 2 * (1 - t) * t * c[0] + t ** 2 * p2[0],
        (1 - t) ** 2 * p0[1] + 2 * (1 - t) * t * c[1] + t ** 2 * p2[1],
      ];
      return {
        d: `M${f1(p0[0])},${f1(p0[1])} Q${f1(c[0])},${f1(c[1])} ${f1(p2[0])},${f1(p2[1])}`,
        beads: [0.12, 0.26, 0.4, 0.54, 0.68, 0.82].map(at),
        ends: [p0, p2],
      };
    };
    const links = [link(a.solana, a.wallet), link(a.wallet, a.lab)];
    return { cx, cy, rings, backClouds, frontClouds, links };
  }, [w, h, a]);

  const props = (id: WorldId) => ({
    className: `uni-world is-${id}${hot === id ? ' is-hot' : ''}`,
    onClick: () => onEnter(id),
    onPointerEnter: () => onHover(id),
    onPointerLeave: () => onHover(null),
  });

  return (
    <svg className="uni-svg" viewBox={`0 0 ${w} ${h}`} width={w} height={h} aria-hidden>
      <g dangerouslySetInnerHTML={{ __html: ATMOSPHERE_DEFS }} />
      <ArtSharedDefs />
      <defs>
        <radialGradient id="uni-sky" cx=".5" cy=".46" r=".78">
          <stop offset="0" stopColor="#1c357c" />
          <stop offset=".55" stopColor="#14235e" />
          <stop offset="1" stopColor="#0a0d2b" />
        </radialGradient>
        {WORLDS.map((id) => (
          <radialGradient key={id} id={`uni-glow-${id}`}>
            <stop offset=".2" stopColor={ACCENT[id]} stopOpacity=".32" />
            <stop offset="1" stopColor={ACCENT[id]} stopOpacity="0" />
          </radialGradient>
        ))}
        <radialGradient id="uni-neb-teal">
          <stop offset="0" stopColor="#4fd1a5" stopOpacity=".14" />
          <stop offset="1" stopColor="#4fd1a5" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="uni-neb-coral">
          <stop offset="0" stopColor="#f07167" stopOpacity=".1" />
          <stop offset="1" stopColor="#f07167" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="uni-neb-sky">
          <stop offset="0" stopColor="#6ea8fe" stopOpacity=".12" />
          <stop offset="1" stopColor="#6ea8fe" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="uni-sun">
          <stop offset=".45" stopColor="#f4b942" stopOpacity=".55" />
          <stop offset="1" stopColor="#f4b942" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width={w} height={h} fill="url(#uni-sky)" />

      {/* Deep layer: nebulae, latitude lines and the great orbital rings. */}
      <g className="uni-layer" style={par(3)}>
        <circle cx={w * 0.12} cy={h * 0.22} r={Math.max(w, h) * 0.34} fill="url(#uni-neb-teal)" />
        <circle cx={w * 0.9} cy={h * 0.86} r={Math.max(w, h) * 0.32} fill="url(#uni-neb-coral)" />
        <circle cx={w * 0.55} cy={h * 0.4} r={Math.max(w, h) * 0.4} fill="url(#uni-neb-sky)" />
        <g className="uni-grid">
          {[0.2, 0.4, 0.6, 0.8].map((f) => (
            <line key={f} x1={0} x2={w} y1={h * f} y2={h * f} />
          ))}
        </g>
        <g className="uni-rings">
          {scene.rings.map((rg, i) => (
            <ellipse key={i} cx={scene.cx} cy={scene.cy} rx={rg.rx} ry={rg.ry} />
          ))}
        </g>
        <g className="uni-drift" dangerouslySetInnerHTML={{ __html: scene.backClouds }} />
      </g>

      {/* Trade arcs between the worlds: a faint path with a run of beads lighting in turn. */}
      <g className="uni-layer" style={par(8)}>
        {scene.links.map((l, i) => (
          <g key={i} className="uni-link">
            <path d={l.d} className="uni-link-glow" />
            <path d={l.d} className="uni-link-line" />
            {l.beads.map(([x, y], j) => (
              <circle key={j} cx={x} cy={y} r={2} className="uni-bead" style={{ animationDelay: `${(j * 0.28 + i * 0.9).toFixed(2)}s` }} />
            ))}
            {l.ends.map(([x, y], j) => (
              <circle key={`e${j}`} cx={x} cy={y} r={3.2} className="uni-node" />
            ))}
          </g>
        ))}
      </g>

      <g className="uni-layer" style={par(12)}>
        <g {...props('solana')}>
          <LifeWorld cx={a.solana[0]} cy={a.solana[1]} r={a.r} world={world} portrait={a.portrait} reducedMotion={reducedMotion} />
        </g>
        <g {...props('wallet')}>
          <WrappedWorld cx={a.wallet[0]} cy={a.wallet[1]} r={worldRadius(a, 'wallet')} year={world.latestDate.slice(0, 4)} />
        </g>
        <g {...props('lab')}>
          <BiomeWorld cx={a.lab[0]} cy={a.lab[1]} r={a.r} />
        </g>
      </g>

      <g className="uni-layer" style={par(22)}>
        <g className="uni-drift is-front" dangerouslySetInnerHTML={{ __html: scene.frontClouds }} />
      </g>
      <g pointerEvents="none" dangerouslySetInnerHTML={{ __html: filmFinish(w, h, true, false) }} />
    </svg>
  );
}

// --- Shared island parts ----------------------------------------------------------------------

/** The jagged underside of a floating island, sunk `k` of the way to its tip; same seed, same facets. */
function underside(cx: number, cy: number, rx: number, ry: number, depth: number, seed: number, k: number): string {
  const rng = createRng(seed);
  const n = 10;
  let d = `M${f1(cx - rx)},${f1(cy)}`;
  for (let i = 1; i < n; i++) {
    const t = -1 + (2 * i) / n;
    const jitter = 0.78 + rng() * 0.44;
    const lip = ry * Math.sqrt(1 - t * t);
    const y = cy + Math.max(lip + ry * 0.22, depth * k * Math.pow(1 - Math.abs(t), 1.25) * jitter);
    d += ` L${f1(cx + t * rx * (0.97 + rng() * 0.03))},${f1(y)}`;
  }
  return `${d} L${f1(cx + rx)},${f1(cy)}Z`;
}

/** A floating rock: three strata bands under a flat top with a lit rim. */
function FloatingRock({
  cx,
  cy,
  rx,
  ry,
  depth,
  seed,
  bands,
  top,
  rim,
}: {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  depth: number;
  seed: number;
  bands: [string, string, string];
  top: string;
  rim: string;
}) {
  return (
    <g>
      {[1, 0.66, 0.34].map((k, i) => (
        <path key={k} d={underside(cx, cy, rx * (1 - i * 0.015), ry, depth, seed, k)} fill={bands[i]} />
      ))}
      <ellipse cx={cx} cy={cy} rx={rx} ry={ry} fill={rim} />
      <ellipse cx={cx} cy={cy - ry * 0.1} rx={rx * 0.97} ry={ry * 0.86} fill={top} />
    </g>
  );
}

/** A tilted orbit ring: the back arc sits behind the island, the front arc crosses in front of it. */
function OrbitRing({ cx, cy, rx, ry, color, half }: { cx: number; cy: number; rx: number; ry: number; color: string; half: 'back' | 'front' }) {
  const d =
    half === 'back'
      ? `M${f1(cx - rx)},${f1(cy)} A${f1(rx)},${f1(ry)} 0 0 1 ${f1(cx + rx)},${f1(cy)}`
      : `M${f1(cx - rx)},${f1(cy)} A${f1(rx)},${f1(ry)} 0 0 0 ${f1(cx + rx)},${f1(cy)}`;
  return (
    <g className={`uni-orbit is-${half}`} style={{ color }}>
      <path d={d} className="uni-orbit-glow" />
      <path d={d} className="uni-orbit-line" />
    </g>
  );
}

/** A soft island glow and the slow bob every world shares. */
function Halo({ id, cx, cy, r }: { id: WorldId; cx: number; cy: number; r: number }) {
  return <circle cx={cx} cy={cy} r={r * 1.6} fill={`url(#uni-glow-${id})`} className="uni-halo" />;
}

/** A four-point sparkle. */
function sparkle(x: number, y: number, s: number): string {
  return `M${f1(x)},${f1(y - s)} Q${f1(x + s * 0.18)},${f1(y - s * 0.18)} ${f1(x + s)},${f1(y)} Q${f1(x + s * 0.18)},${f1(y + s * 0.18)} ${f1(x)},${f1(y + s)} Q${f1(x - s * 0.18)},${f1(y + s * 0.18)} ${f1(x - s)},${f1(y)} Q${f1(x - s * 0.18)},${f1(y - s * 0.18)} ${f1(x)},${f1(y - s)}Z`;
}

// --- World 1 · Solana's Life -----------------------------------------------------------------

function LifeWorld({ cx, cy, r, world, portrait, reducedMotion }: { cx: number; cy: number; r: number; world: WorldData; portrait: boolean; reducedMotion: boolean }) {
  const rx = r;
  const ry = r * 0.3;
  const sc = r / 200;
  // The crest is SOL's real price history: bucket maxima across the whole life, left to right.
  const ridge = useMemo(() => {
    const prices = world.daily.map((d) => d.price).filter((p) => Number.isFinite(p) && p > 0);
    const n = 30;
    const raw = Array.from({ length: n }, (_, i) => {
      const s = prices.slice(Math.floor((i * prices.length) / n), Math.max(Math.floor(((i + 1) * prices.length) / n), Math.floor((i * prices.length) / n) + 1));
      return s.length ? Math.max(...s) : 0;
    });
    // A light 3-tap blur turns daily noise into ridgelines while keeping every peak where it happened.
    const buckets = raw.map((p, i) => (raw[Math.max(0, i - 1)] + 2 * p + raw[Math.min(n - 1, i + 1)]) / 4);
    const max = Math.max(1, ...buckets);
    const x0 = cx - rx * 0.84;
    const x1 = cx + rx * 0.84;
    const base = cy + r * 0.04;
    // The range rises out of the plateau and sinks back into it at both ends.
    const taper = (i: number) => Math.min(1, Math.sin((Math.PI * (i + 0.5)) / n) * 2.2);
    const pts = buckets.map((p, i) => [x0 + ((x1 - x0) * i) / (n - 1), base - (r * 0.1 + r * 0.6 * (p / max)) * taper(i)] as const);
    const poly = (k: number) => `M${f1(x0)},${f1(base)} ${pts.map(([x, y]) => `L${f1(x)},${f1(base - (base - y) * k)}`).join(' ')} L${f1(x1)},${f1(base)}Z`;
    const g = Math.round(n * 0.64);
    const [gx, gy] = pts[g];
    const slope = (Math.atan2(pts[g + 1][1] - pts[g - 1][1], pts[g + 1][0] - pts[g - 1][0]) * 180) / Math.PI;
    return { main: poly(1), foot: poly(0.36), far: poly(1.12), gx, gy, slope };
  }, [world.daily, cx, cy, r, rx]);

  return (
    <g>
      <Halo id="solana" cx={cx} cy={cy} r={r} />
      <OrbitRing cx={cx} cy={cy + r * 0.05} rx={r * 1.3} ry={r * 0.3} color="#58b947" half="back" />
      <g className="uni-bob">
        {/* Golden sunrise disc behind the peaks. */}
        <circle cx={cx + r * 0.3} cy={cy - r * 0.56} r={r * 0.46} fill="url(#uni-sun)" className="uni-sun-halo" />
        <circle cx={cx + r * 0.3} cy={cy - r * 0.56} r={r * 0.24} fill="#f4b942" />
        <circle cx={cx + r * 0.26} cy={cy - r * 0.6} r={r * 0.16} fill="#f8cf6a" opacity=".6" />
        <FloatingRock cx={cx} cy={cy} rx={rx} ry={ry} depth={r * 0.72} seed={7} bands={['#2a2a6e', '#5a4a7e', '#b9875a']} top="#d9a35a" rim="#f0d9a8" />
        {/* Far range in haze, the price crest, then bright foothills in front. */}
        <g transform={`translate(${f1(-r * 0.07)} 0)`}>
          <path d={ridge.far} fill="#3a5bb0" opacity=".85" />
        </g>
        <path d={ridge.main} fill="#2f7d40" />
        <path d={ridge.foot} fill="#58b947" />
        {/* Meadow lip along the front edge. */}
        <path
          d={`M${f1(cx - rx * 0.97)},${f1(cy - ry * 0.1)} A${f1(rx * 0.97)},${f1(ry * 0.86)} 0 0 0 ${f1(cx + rx * 0.97)},${f1(cy - ry * 0.1)} A${f1(rx * 0.97)},${f1(ry * 0.3)} 0 0 1 ${f1(cx - rx * 0.97)},${f1(cy - ry * 0.1)}Z`}
          fill="#7cc95a"
        />
        <RiggedGecko x={ridge.gx} y={ridge.gy} scale={sc * 0.3} slopeDeg={ridge.slope} pose="walk" reducedMotion={reducedMotion} />
      </g>
      <OrbitRing cx={cx} cy={cy + r * 0.05} rx={r * 1.3} ry={r * 0.3} color="#58b947" half="front" />
      <g className="uni-creature">
        <AnimatedCreature name="jellyfish" x={cx - r * (portrait ? 0.86 : 1.12)} y={cy - r * (portrait ? 0.78 : 0.62)} scale={sc * (portrait ? 0.4 : 0.5)} depthPlane="mid" phaseSeed="uni-life" reducedMotion={reducedMotion} />
      </g>
    </g>
  );
}

// --- World 2 · Solana Wrapped ----------------------------------------------------------------

function WrappedWorld({ cx, cy, r, year }: { cx: number; cy: number; r: number; year: string }) {
  const rx = r;
  const ry = r * 0.3;
  const pw = r * 0.5;
  const ph = r * 0.7;
  const px = cx;
  const py = cy - r * 0.6;
  const x0 = px - pw / 2;
  const y0 = py - ph / 2;
  const crimp = r * 0.07;
  const teeth = 9;
  const zig = (y: number, dir: 1 | -1) =>
    Array.from({ length: teeth * 2 + 1 }, (_, i) => `L${f1(x0 + (pw * i) / (teeth * 2))},${f1(y + (i % 2 ? dir * r * 0.02 : 0))}`).join(' ');
  const cw = r * 0.36;
  const ch = r * 0.52;
  const card = (side: 'l' | 'r', face: string) => (
    <g className={`uni-card is-${side}`}>
      <rect x={px - cw / 2} y={py + ph / 2 - ch - r * 0.02} width={cw} height={ch} rx={r * 0.035} fill="#f4f1ea" />
      <rect x={px - cw / 2 + r * 0.03} y={py + ph / 2 - ch + r * 0.01} width={cw - r * 0.06} height={ch * 0.56} rx={r * 0.02} fill={face} />
      <rect x={px - cw / 2 + r * 0.03} y={py + ph / 2 - ch * 0.36} width={cw * 0.6} height={r * 0.025} rx={r * 0.012} fill="#132158" opacity=".35" />
      <rect x={px - cw / 2 + r * 0.03} y={py + ph / 2 - ch * 0.26} width={cw * 0.4} height={r * 0.025} rx={r * 0.012} fill="#132158" opacity=".2" />
    </g>
  );
  const ms = (r * 0.2) / 53;
  const sparkles: Array<[number, number, number, string]> = [
    [cx - r * 0.62, cy - r * 0.98, r * 0.07, '#f4b942'],
    [cx + r * 0.66, cy - r * 0.82, r * 0.06, '#f4f1ea'],
    [cx + r * 0.84, cy - r * 0.3, r * 0.045, '#4fd1a5'],
    [cx - r * 0.86, cy - r * 0.36, r * 0.05, '#f4f1ea'],
    [cx + r * 0.22, cy - r * 1.22, r * 0.05, '#4fd1a5'],
  ];
  return (
    <g>
      <Halo id="wallet" cx={cx} cy={cy - r * 0.2} r={r * 1.08} />
      <OrbitRing cx={cx} cy={cy + r * 0.02} rx={r * 1.36} ry={r * 0.32} color="#f4b942" half="back" />
      <g className="uni-bob">
        <FloatingRock cx={cx} cy={cy} rx={rx} ry={ry} depth={r * 0.78} seed={19} bands={['#0e0a2a', '#1f1852', '#2c2470']} top="#3b3290" rim="#5a4fb8" />
        {/* The vault's gold inlay. */}
        <ellipse cx={cx} cy={cy - ry * 0.1} rx={rx * 0.66} ry={ry * 0.56} fill="none" stroke="#f4b942" strokeOpacity=".55" strokeWidth={Math.max(1, r * 0.012)} />
        <ellipse cx={cx} cy={cy - ry * 0.1} rx={rx * 0.42} ry={ry * 0.34} fill="#2c2470" />
        <ellipse cx={px} cy={cy - ry * 0.1} rx={pw * 0.58} ry={ry * 0.2} fill="#090d2c" opacity=".5" className="uni-pack-shadow" />
        <g className="uni-pack">
          {card('l', '#4fd1a5')}
          {card('r', '#6ea8fe')}
          {/* The crimped gold foil pack. */}
          <rect x={x0} y={y0} width={pw} height={ph} rx={r * 0.02} fill="#f4b942" />
          <rect x={x0 + pw * 0.68} y={y0} width={pw * 0.32} height={ph} fill="#d99a2b" opacity=".55" />
          <path d={`M${f1(x0)},${f1(y0 + crimp)} ${zig(y0, -1)} L${f1(x0 + pw)},${f1(y0 + crimp)}Z`} fill="#c98a22" />
          <path d={`M${f1(x0)},${f1(y0 + ph - crimp)} ${zig(y0 + ph, 1)} L${f1(x0 + pw)},${f1(y0 + ph - crimp)}Z`} fill="#c98a22" />
          {/* Gloss sweep. */}
          <path d={`M${f1(x0 + pw * 0.1)},${f1(y0 + crimp)} L${f1(x0 + pw * 0.34)},${f1(y0 + crimp)} L${f1(x0 + pw * 0.12)},${f1(y0 + ph - crimp)} L${f1(x0)},${f1(y0 + ph - crimp)} L${f1(x0)},${f1(y0 + crimp + pw * 0.2)}Z`} fill="#fff" opacity=".2" />
          {/* Gecko sun emblem. */}
          <g>
            {Array.from({ length: 8 }, (_, i) => {
              const ang = (i / 8) * Math.PI * 2;
              const r0 = r * 0.12;
              const r1 = r * 0.17;
              return (
                <line
                  key={i}
                  x1={px + Math.cos(ang) * r0}
                  y1={py - r * 0.04 + Math.sin(ang) * r0}
                  x2={px + Math.cos(ang) * r1}
                  y2={py - r * 0.04 + Math.sin(ang) * r1}
                  stroke="#fff1c4"
                  strokeWidth={Math.max(1, r * 0.018)}
                  strokeLinecap="round"
                />
              );
            })}
            <circle cx={px} cy={py - r * 0.04} r={r * 0.1} fill="#fff1c4" />
            <ArtSprite name="mark" x={px - 57.5 * ms} y={py - r * 0.04 + 36.5 * ms} scale={ms} />
          </g>
          {r >= 90 && (
            <text x={px} y={y0 + ph - crimp - r * 0.05} textAnchor="middle" className="uni-pack-year" style={{ fontSize: `${f1(r * 0.075)}px` }}>
              {year}
            </text>
          )}
        </g>
      </g>
      <OrbitRing cx={cx} cy={cy + r * 0.02} rx={r * 1.36} ry={r * 0.32} color="#f4b942" half="front" />
      {/* A gold moonlet riding the halo: a spinning circle squashed onto the ring's ellipse. */}
      <g transform={`translate(${f1(cx)} ${f1(cy + r * 0.02)}) scale(1 ${(0.32 / 1.36).toFixed(3)})`}>
        <g className="uni-orbiter">
          <circle cx={r * 1.36} cy={0} r={r * 0.05} fill="#f4b942" />
        </g>
      </g>
      {sparkles.map(([x, y, s, c], i) => (
        <path key={i} d={sparkle(x, y, s)} fill={c} className="uni-sparkle" style={{ animationDelay: `${(i * 0.7).toFixed(1)}s` }} />
      ))}
    </g>
  );
}

// --- World 3 · Data Biome --------------------------------------------------------------------

const TOWERS: Array<[number, number]> = [
  [0.1, 0.5],
  [0.25, 0.8],
  [0.4, 0.62],
  [0.55, 0.98],
  [0.7, 0.46],
];

function BiomeWorld({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  const rx = r;
  const ry = r * 0.3;
  const vx = cx - r * 0.46;
  const vTop = cy - r * 0.5;
  const base = cy + r * 0.04;
  const tw = r * 0.12;
  const towers = TOWERS.map(([fx, fh]) => ({ x: cx + r * 0.02 + r * 0.8 * fx, h: r * 0.78 * fh }));
  const tall = towers[3];
  const arcFrom: [number, number] = [vx, vTop - r * 0.04];
  const arcTo: [number, number] = [tall.x + tw / 2, base - tall.h - r * 0.06];
  const ctl: [number, number] = [(arcFrom[0] + arcTo[0]) / 2, Math.min(arcFrom[1], arcTo[1]) - r * 0.38];
  const at = (t: number) => [
    (1 - t) ** 2 * arcFrom[0] + 2 * (1 - t) * t * ctl[0] + t ** 2 * arcTo[0],
    (1 - t) ** 2 * arcFrom[1] + 2 * (1 - t) * t * ctl[1] + t ** 2 * arcTo[1],
  ];
  const sparks = [-0.08, 0.04, -0.02, 0.09, -0.11, 0.0];
  return (
    <g>
      <Halo id="lab" cx={cx} cy={cy} r={r} />
      <OrbitRing cx={cx} cy={cy + r * 0.05} rx={r * 1.3} ry={r * 0.3} color="#4fd1a5" half="back" />
      <g className="uni-bob">
        <FloatingRock cx={cx} cy={cy} rx={rx} ry={ry} depth={r * 0.74} seed={31} bands={['#0d1f4a', '#16336e', '#2a4f8e']} top="#24608c" rim="#4fd1a5" />
        {/* The warm volcanic shelf on the west half of the top. */}
        <path
          d={`M${f1(cx - r * 0.02)},${f1(cy - ry * 0.95)} A${f1(rx * 0.97)},${f1(ry * 0.86)} 0 0 0 ${f1(cx - r * 0.02)},${f1(cy + ry * 0.76)} Q${f1(cx + r * 0.08)},${f1(cy)} ${f1(cx - r * 0.02)},${f1(cy - ry * 0.95)}Z`}
          fill="#7a4a3a"
        />
        {/* Volcanic launchpad cone. */}
        <path d={`M${f1(vx - r * 0.34)},${f1(base + r * 0.03)} L${f1(vx - r * 0.07)},${f1(vTop)} L${f1(vx + r * 0.07)},${f1(vTop)} L${f1(vx + r * 0.34)},${f1(base + r * 0.03)}Z`} fill="#8a4a36" />
        <path d={`M${f1(vx + r * 0.02)},${f1(vTop)} L${f1(vx + r * 0.07)},${f1(vTop)} L${f1(vx + r * 0.34)},${f1(base + r * 0.03)} L${f1(vx + r * 0.1)},${f1(base + r * 0.03)}Z`} fill="#a85c40" />
        <path d={`M${f1(vx - r * 0.02)},${f1(vTop + r * 0.02)} L${f1(vx - r * 0.09)},${f1(vTop + r * 0.22)} L${f1(vx - r * 0.04)},${f1(vTop + r * 0.34)}`} fill="none" stroke="#f07167" strokeWidth={Math.max(1.2, r * 0.025)} strokeLinecap="round" strokeLinejoin="round" />
        <ellipse cx={vx} cy={vTop} rx={r * 0.07} ry={r * 0.022} fill="#f4b942" className="uni-caldera" />
        {sparks.map((dx, i) => (
          <circle
            key={i}
            cx={vx + r * dx}
            cy={vTop - r * 0.04}
            r={Math.max(1.2, r * (0.014 + (i % 3) * 0.005))}
            fill={i % 2 ? '#f07167' : '#f4b942'}
            className="uni-spark"
            style={{ animationDelay: `${(i * 0.42).toFixed(2)}s`, ['--rise' as string]: `${f1(-r * (0.32 + (i % 3) * 0.08))}px` }}
          />
        ))}
        {/* RWA glass vault towers. */}
        {towers.map((t, i) => (
          <g key={i}>
            <rect x={t.x} y={base - t.h} width={tw} height={t.h} rx={r * 0.015} fill={i % 2 ? '#1f4fa0' : '#2a64b8'} />
            <rect x={t.x + tw * 0.62} y={base - t.h} width={tw * 0.38} height={t.h} fill="#173f86" opacity=".7" />
            <rect x={t.x + tw * 0.14} y={base - t.h + r * 0.03} width={tw * 0.16} height={t.h - r * 0.06} rx={tw * 0.08} fill="#6ea8fe" opacity=".35" />
            {Array.from({ length: Math.floor(t.h / (r * 0.12)) }, (_, j) => (
              <rect key={j} x={t.x + tw * 0.38} y={base - t.h + r * 0.07 + j * r * 0.12} width={tw * 0.16} height={r * 0.03} fill="#ffd98a" opacity=".7" />
            ))}
            <circle cx={t.x + tw / 2} cy={base - t.h - r * 0.03} r={Math.max(1.6, r * 0.022)} fill={i % 2 ? '#4fd1a5' : '#f4b942'} className="uni-beacon" style={{ animationDelay: `${(i * 0.5).toFixed(1)}s` }} />
          </g>
        ))}
        {/* Trade arc from the launchpad to Wall Street onchain. */}
        <path d={`M${f1(arcFrom[0])},${f1(arcFrom[1])} Q${f1(ctl[0])},${f1(ctl[1])} ${f1(arcTo[0])},${f1(arcTo[1])}`} className="uni-trade" />
        {[0.2, 0.4, 0.6, 0.8].map((t, i) => {
          const [x, y] = at(t);
          return <circle key={t} cx={x} cy={y} r={Math.max(1.4, r * 0.016)} className="uni-bead is-trade" style={{ animationDelay: `${(i * 0.3).toFixed(1)}s` }} />;
        })}
      </g>
      <OrbitRing cx={cx} cy={cy + r * 0.05} rx={r * 1.3} ry={r * 0.3} color="#4fd1a5" half="front" />
    </g>
  );
}
