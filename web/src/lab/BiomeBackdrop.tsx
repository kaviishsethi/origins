// The Kurzgesagt terrain behind the Extinction Lab: one still landscape per sector biome, built from
// the same palettes, atmosphere builders and master art as Solana's life. Purely scenic (aria-hidden,
// no pointer events); the data sits on frosted cards above it.

import { useMemo, type ReactNode } from 'react';
import { ArtSharedDefs, ArtSprite, type FloraKey } from '../art/registry.ts';
import { AnimatedCreature, ParticleCanvas } from '../anim/index.ts';
import { ATMOSPHERE_DEFS, createRng, filmFinish, lightShafts, plume, skyline, stars, wisp } from '../world/atmosphere.ts';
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

const FLORA_SCALE: Partial<Record<FloraKey, number>> = { conifer: 0.62, 'first-cities': 0.82, reef: 0.8, fern: 0.9 };

export function BiomeBackdrop({ biome, desktop, reducedMotion }: { biome: Biome; desktop: boolean; reducedMotion: boolean }) {
  const W = desktop ? 1600 : 900;
  const H = desktop ? 900 : 1600;
  const sc = desktop ? 1 : 1.35;
  const pal = biome.palette;
  const base = H * (desktop ? 0.8 : 0.84);

  const scene = useMemo(() => {
    const seed = biome.id.length * 1.7;
    const rng = createRng(biome.id.charCodeAt(0) * 977 + biome.id.length);
    const ground = groundFn(base, 22 * sc, seed);
    const far = groundFn(base - 150 * sc, 46 * sc, seed + 1.1);
    const mid = groundFn(base - 70 * sc, 34 * sc, seed + 2.6);

    let sky = '';
    if (pal.particles === 'stars' || biome.scenery === 'plume') sky += stars(rng, desktop ? 70 : 90, 0, W, base - 200 * sc);
    if (pal.cloud) {
      sky += wisp(W * 0.08, H * 0.2, 340 * sc, 46 * sc, pal.cloud, 0.32);
      sky += wisp(W * 0.6, H * 0.13, 420 * sc, 54 * sc, pal.cloud, 0.24);
    }
    if (biome.scenery === 'shafts') sky += lightShafts(rng, `lab-${biome.id}`, 7, 0, W, H, sc);
    let back = '';
    if (biome.scenery === 'skyline') back += skyline(rng, desktop ? 44 : 30, 0, W, base - 130 * sc, sc);
    if (biome.scenery === 'plume' && pal.smoke) back += plume(W * 0.84, base - 150 * sc, 1.6 * sc, pal.smoke);

    // Flora in two loose rows along the ground; creatures between them.
    const flora: ReactNode[] = [];
    const n = desktop ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const key = biome.flora[i % biome.flora.length];
      const x = (W / n) * (i + 0.2 + rng() * 0.6);
      const s = (FLORA_SCALE[key] ?? 1) * sc * (0.7 + rng() * 0.45);
      flora.push(<ArtSprite key={`f${i}`} name={key} x={x} y={ground(x) + 6 * sc} scale={s} flipX={rng() > 0.5} />);
    }

    const props: ReactNode[] = [];
    if (biome.id === 'launchpads') {
      // The hatchery: eggs on the lava and dead launches buried in the strata.
      for (const [fx, s] of [[0.66, 1.3], [0.71, 1.05], [0.29, 0.95]] as const) {
        const x = W * fx;
        props.push(<ArtSprite key={`e${fx}`} name="egg" x={x} y={ground(x) + 3 * sc} scale={s * sc} shadow={26 * s * sc} />);
      }
      for (let i = 0; i < (desktop ? 9 : 6); i++) {
        const x = (W / (desktop ? 9 : 6)) * (i + 0.5);
        props.push(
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

    return { sky, back, ground, far, mid, flora, props };
  }, [biome, desktop, W, H, sc, base, pal]);

  const creatures = biome.creatures.map((name, i) => {
    const x = W * (desktop ? 0.2 + i * 0.5 : 0.25 + i * 0.45);
    const swimmer = name === 'jellyfish';
    const y = swimmer ? H * 0.52 : scene.ground(x) + 2 * sc;
    const s = (name === 'grazer' ? 0.9 : swimmer ? 1.1 : 1.15) * sc;
    return (
      <AnimatedCreature
        key={name}
        name={name}
        x={x}
        y={y}
        scale={s}
        flipX={i % 2 === 1}
        depthPlane={name === 'grazer' ? 'mid' : 'ground'}
        phaseSeed={`${biome.id}-${name}`}
        reducedMotion={reducedMotion}
      />
    );
  });
  // A second, farther jellyfish keeps the reef from feeling empty.
  if (biome.id === 'defi') {
    creatures.push(
      <AnimatedCreature key="jelly-far" name="jellyfish" x={W * 0.78} y={H * 0.36} scale={0.7 * sc} depthPlane="far" phaseSeed="defi-far" reducedMotion={reducedMotion} />,
    );
  }

  return (
    <div className="lab-backdrop" aria-hidden>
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
        </defs>
        <g dangerouslySetInnerHTML={{ __html: ATMOSPHERE_DEFS }} />
        <ArtSharedDefs />
        <rect width={W} height={H} fill={`url(#lab-sky-${biome.id})`} />
        <ellipse cx={W * 0.62} cy={base - 60 * sc} rx={W * 0.55} ry={220 * sc} fill={`url(#lab-glow-${biome.id})`} />
        {pal.sun && <circle cx={W * 0.8} cy={H * 0.2} r={120 * sc} fill="url(#origins-sun)" />}
        <g dangerouslySetInnerHTML={{ __html: scene.sky }} />
        <path d={bandPath(scene.far, W, H, 0)} fill={pal.far} />
        <g dangerouslySetInnerHTML={{ __html: scene.back }} />
        <path d={bandPath(scene.mid, W, H, 0)} fill={pal.mid} />
        {pal.ground.map((c, i) => (
          <path key={i} d={bandPath(scene.ground, W, H, [0, 11, 62, 140, 250][i] * sc)} fill={c} />
        ))}
        {scene.props}
        {creatures}
        {scene.flora}
        <g dangerouslySetInnerHTML={{ __html: filmFinish(W, H, true, false) }} />
      </svg>
      <ParticleCanvas mode={biome.particles} intensity={0.45} scrollVelocity={0} reducedMotion={reducedMotion} showGrain />
      <div className="lab-backdrop-shade" />
    </div>
  );
}
