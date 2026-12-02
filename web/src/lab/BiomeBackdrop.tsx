// The living Kurzgesagt terrain behind the Extinction Lab, built from the same palettes, atmosphere
// builders and master art as Solana's life. Purely scenic (aria-hidden, no pointer events); the data
// sits on frosted cards above it.
//
// Motion comes from three layers: the ParticleCanvas (embers over the hatchery, twinkling stars over
// the city), a few CSS-animated SVG groups (the lava moon's glow, pulsing crust cracks, the plume's
// drift, rocking eggs, lit tower windows) and the AnimatedCreature cast. All of it holds still under
// reduced motion: the canvas draws one static frame and `.is-still` stops the CSS loops.

import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { ArtSharedDefs, ArtSprite, type FloraKey } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas } from '../anim/index.ts';
import { ATMOSPHERE_DEFS, cracks, createRng, filmFinish, plume, stars, wisp, type Rng } from '../world/atmosphere.ts';
import type { Biome } from './biomes.ts';

const f1 = (n: number) => n.toFixed(1);

/** Rolling ground, deterministic per biome. */
function groundFn(base: number, amp: number, seed: number) {
  return (x: number) => base + amp * Math.sin(x / 210 + seed) + amp * 0.45 * Math.sin(x / 83 + seed * 2.3);
}

function bandPath(y: (x: number) => number, W: number, H: number, dy: number): string {
  let d = `M-20,${f1(y(-20) + dy)}`;
  for (let x = 0; x <= W + 20; x += 20) d += ` L${x},${f1(y(x) + dy)}`;
  return `${d} L${W + 20},${H} L-20,${H}Z`;
}

const FLORA_SCALE: Partial<Record<FloraKey, number>> = { 'first-cities': 0.82 };

/** A staggered CSS loop: each element gets its own delay so nothing pulses in lockstep. */
const delay = (s: number): CSSProperties => ({ animationDelay: `${s.toFixed(2)}s` });

interface Tower {
  x: number;
  w: number;
  h: number;
  /** Lit windows, each with its own twinkle phase (null = a steady light). */
  windows: Array<{ x: number; y: number; phase: number | null }>;
  cap: 'flat' | 'dome' | 'spire';
}

/** First Cities towers: flat, rounded Kurzgesagt blocks with a grid of warm windows. */
function buildTowers(rng: Rng, W: number, baseY: number, sc: number, n: number): Tower[] {
  const out: Tower[] = [];
  for (let k = 0; k < n; k++) {
    const w = (38 + rng() * 46) * sc;
    const h = (90 + rng() * 230) * sc * (k % 3 === 1 ? 1.25 : 1);
    const x = (W / n) * k + rng() * (W / n - w);
    const cols = Math.max(2, Math.floor(w / (13 * sc)));
    const rows = Math.max(3, Math.floor(h / (19 * sc)));
    const windows: Tower['windows'] = [];
    for (let r = 1; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (rng() > 0.36) continue;
        windows.push({
          x: x + ((c + 0.5) / cols) * w - 2.5 * sc,
          y: baseY - h + r * 19 * sc,
          phase: rng() < 0.35 ? rng() * 9 : null,
        });
      }
    }
    out.push({ x, w, h, windows, cap: rng() < 0.2 ? 'spire' : rng() < 0.35 ? 'dome' : 'flat' });
  }
  return out;
}

export function BiomeBackdrop({ biome, desktop, reducedMotion }: { biome: Biome; desktop: boolean; reducedMotion: boolean }) {
  const W = desktop ? 1600 : 900;
  const H = desktop ? 900 : 1600;
  const sc = desktop ? 1 : 1.35;
  const pal = biome.palette;
  const base = H * (desktop ? 0.8 : 0.84);
  const hatchery = biome.scenery === 'hatchery';

  const scene = useMemo(() => {
    const seed = biome.id.length * 1.7;
    const rng = createRng(biome.id.charCodeAt(0) * 977 + biome.id.length);
    const ground = groundFn(base, 22 * sc, seed);
    const far = groundFn(base - 150 * sc, 46 * sc, seed + 1.1);
    const mid = groundFn(base - 70 * sc, 34 * sc, seed + 2.6);

    let sky = stars(rng, desktop ? 70 : 90, 0, W, base - 200 * sc);
    if (pal.cloud) {
      sky += wisp(W * 0.08, H * 0.2, 340 * sc, 46 * sc, pal.cloud, 0.32);
      sky += wisp(W * 0.6, H * 0.13, 420 * sc, 54 * sc, pal.cloud, 0.24);
    }
    const plumeSvg = hatchery && pal.smoke ? plume(W * 0.84, base - 150 * sc, 1.6 * sc, pal.smoke) : '';
    const crackSvg = hatchery ? cracks(rng, desktop ? 6 : 4, 0, W, ground, sc) : '';
    const towers = hatchery ? [] : buildTowers(rng, W, base - 40 * sc, sc, desktop ? 15 : 9);

    // Flora along the ground.
    const flora: ReactNode[] = [];
    const n = desktop ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const key = biome.flora[i % biome.flora.length];
      const x = (W / n) * (i + 0.2 + rng() * 0.6);
      const s = (FLORA_SCALE[key] ?? 1) * sc * (0.7 + rng() * 0.45);
      flora.push(<ArtSprite key={`f${i}`} name={key} x={x} y={ground(x) + 6 * sc} scale={s} flipX={rng() > 0.5} />);
    }

    // The hatchery: eggs rocking on the lava and dead launches buried in the strata.
    const eggs: ReactNode[] = [];
    const buried: ReactNode[] = [];
    if (hatchery) {
      ([[0.66, 1.3], [0.71, 1.05], [0.29, 0.95]] as const).forEach(([fx, s], i) => {
        const x = W * fx;
        const y = ground(x) + 3 * sc;
        eggs.push(
          <g key={`e${fx}`} className="lab-bd-egg" style={{ ...delay(i * 1.3), transformOrigin: `${f1(x)}px ${f1(y)}px` }}>
            <ArtSprite name="egg" x={x} y={y} scale={s * sc} shadow={26 * s * sc} />
          </g>,
        );
      });
      for (let i = 0; i < (desktop ? 9 : 6); i++) {
        const x = (W / (desktop ? 9 : 6)) * (i + 0.5);
        buried.push(
          <ArtSprite
            key={`b${i}`}
            name={i % 2 ? 'ammonite' : 'bone'}
            x={x}
            y={ground(x) + (70 + rng() * 80) * sc}
            scale={(0.7 + rng() * 0.4) * sc}
            rotate={-30 + rng() * 60}
          />,
        );
      }
    }

    return { sky, plumeSvg, crackSvg, towers, ground, far, mid, flora, eggs, buried };
  }, [biome, desktop, W, H, sc, base, pal, hatchery]);

  const creatures = biome.creatures.map((name, i) => {
    const x = W * (desktop ? 0.2 + i * 0.5 : 0.25 + i * 0.45);
    return (
      <AnimatedCreature
        key={name}
        name={name}
        x={x}
        y={scene.ground(x) + 2 * sc}
        scale={1.15 * sc}
        flipX={i % 2 === 1}
        depthPlane="ground"
        phaseSeed={`${biome.id}-${name}`}
        reducedMotion={reducedMotion}
      />
    );
  });
  // A second, smaller shellback farther off keeps the city streets from feeling empty.
  if (!hatchery) {
    creatures.push(
      <AnimatedCreature
        key="shellback-far"
        name="shellback"
        x={W * (desktop ? 0.74 : 0.78)}
        y={scene.ground(W * 0.76) - 4 * sc}
        scale={0.72 * sc}
        flipX
        depthPlane="mid"
        phaseSeed="rwa-far"
        reducedMotion={reducedMotion}
      />,
    );
  }

  const moon = hatchery ? { cx: W * 0.2, cy: H * (desktop ? 0.2 : 0.14), r: 62 * sc } : { cx: W * 0.78, cy: H * (desktop ? 0.17 : 0.12), r: 48 * sc };

  return (
    <div className={`lab-backdrop${reducedMotion ? ' is-still' : ''}`} aria-hidden>
      <svg className="lab-backdrop-svg" viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice">
        <defs>
          <linearGradient id={`lab-sky-${biome.id}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={pal.sky[0]} />
            <stop offset=".62" stopColor={pal.sky[1]} />
            <stop offset="1" stopColor={pal.sky[2]} />
          </linearGradient>
          <radialGradient id={`lab-glow-${biome.id}`}>
            <stop offset="0" stopColor={pal.glow} stopOpacity=".55" />
            <stop offset="1" stopColor={pal.glow} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`lab-moon-${biome.id}`} cx=".38" cy=".36" r=".7">
            {hatchery ? (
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
          <radialGradient id={`lab-halo-${biome.id}`}>
            <stop offset="0" stopColor={hatchery ? '#ff8a3a' : '#c0ccff'} stopOpacity=".55" />
            <stop offset="1" stopColor={hatchery ? '#ff8a3a' : '#c0ccff'} stopOpacity="0" />
          </radialGradient>
          <linearGradient id="lab-tower" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3a4cb4" />
            <stop offset="1" stopColor="#1f2c7c" />
          </linearGradient>
        </defs>
        <g dangerouslySetInnerHTML={{ __html: ATMOSPHERE_DEFS }} />
        <ArtSharedDefs />
        <rect width={W} height={H} fill={`url(#lab-sky-${biome.id})`} />
        <ellipse cx={W * 0.62} cy={base - 60 * sc} rx={W * 0.55} ry={220 * sc} fill={`url(#lab-glow-${biome.id})`} />
        <g dangerouslySetInnerHTML={{ __html: scene.sky }} />

        {/* The lava moon over the hatchery, a pale moon over the city: a halo that breathes. */}
        <circle className="lab-bd-halo" cx={moon.cx} cy={moon.cy} r={moon.r * 3.2} fill={`url(#lab-halo-${biome.id})`} />
        <circle cx={moon.cx} cy={moon.cy} r={moon.r} fill={`url(#lab-moon-${biome.id})`} />
        {hatchery ? (
          <g fill="#c8401e" opacity=".35">
            <circle cx={moon.cx + moon.r * 0.3} cy={moon.cy + moon.r * 0.2} r={moon.r * 0.22} />
            <circle cx={moon.cx - moon.r * 0.35} cy={moon.cy - moon.r * 0.25} r={moon.r * 0.14} />
            <circle cx={moon.cx - moon.r * 0.1} cy={moon.cy + moon.r * 0.5} r={moon.r * 0.1} />
          </g>
        ) : (
          <circle cx={moon.cx + moon.r * 0.42} cy={moon.cy - moon.r * 0.18} r={moon.r * 0.86} fill={pal.sky[0]} opacity=".9" />
        )}

        <path d={bandPath(scene.far, W, H, 0)} fill={pal.far} />
        {scene.plumeSvg && <g className="lab-bd-plume" dangerouslySetInnerHTML={{ __html: scene.plumeSvg }} />}
        {scene.towers.map((t, i) => (
          <g key={`t${i}`}>
            {t.cap === 'spire' && (
              <path d={`M${f1(t.x + t.w / 2 - 3 * sc)},${f1(base - 40 * sc - t.h)} L${f1(t.x + t.w / 2)},${f1(base - 40 * sc - t.h - 46 * sc)} L${f1(t.x + t.w / 2 + 3 * sc)},${f1(base - 40 * sc - t.h)}Z`} fill="#3a4cb4" />
            )}
            {t.cap === 'dome' && <circle cx={t.x + t.w / 2} cy={base - 40 * sc - t.h} r={t.w * 0.42} fill="#3a4cb4" />}
            <rect x={t.x} y={base - 40 * sc - t.h} width={t.w} height={t.h + 120 * sc} rx={7 * sc} fill="url(#lab-tower)" />
            <rect x={t.x} y={base - 40 * sc - t.h} width={t.w * 0.28} height={t.h + 120 * sc} rx={7 * sc} fill="#fff" opacity=".05" />
            {t.windows.map((w, j) => (
              <rect
                key={j}
                className={w.phase === null ? undefined : 'lab-bd-window'}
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
        ))}
        <path d={bandPath(scene.mid, W, H, 0)} fill={pal.mid} />
        {pal.ground.map((c, i) => (
          <path key={i} d={bandPath(scene.ground, W, H, [0, 11, 62, 140, 250][i] * sc)} fill={c} />
        ))}
        {scene.crackSvg && <g className="lab-bd-cracks" dangerouslySetInnerHTML={{ __html: scene.crackSvg }} />}
        {scene.buried}
        {scene.eggs}
        {creatures}
        {scene.flora}
        <g dangerouslySetInnerHTML={{ __html: filmFinish(W, H, true, false) }} />
      </svg>
      <ParticleCanvas mode={biome.particles} intensity={hatchery ? 0.85 : 0.7} scrollVelocity={0} reducedMotion={reducedMotion} showGrain />
      <div className="lab-backdrop-shade" />
    </div>
  );
}
