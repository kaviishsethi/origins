// The world behind a story: three flat-vector landscape layers that pan sideways as you read (near
// layers faster than far ones) under a sky whose tint follows the current chapter. Purely
// decorative: aria-hidden, no data, still under reduced motion.

import { useEffect, useRef } from 'react';
import type { StoryTheme } from './biomeTheme.ts';

/** Deterministic pseudo-random in [0, 1) so the skyline is the same on every visit. */
function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** A soft ridge across the 3000-wide strip: a sum of sines, closed to the bottom. */
function ridge(base: number, amp: number, seed: number): string {
  const r = rng(seed);
  const waves = [0, 1, 2].map(() => ({ f: 0.6 + r() * 2.4, ph: r() * Math.PI * 2, a: 0.4 + r() * 0.6 }));
  let d = `M0 400 L0 ${base}`;
  for (let x = 0; x <= 3000; x += 30) {
    const y = base - amp * waves.reduce((s, w) => s + w.a * Math.sin((x / 3000) * Math.PI * 2 * w.f + w.ph), 0) / 2;
    d += ` L${x} ${y.toFixed(1)}`;
  }
  return `${d} L3000 400 Z`;
}

function Skyline({ color, lit }: { color: string; lit: string }) {
  const r = rng(7);
  const towers: Array<{ x: number; w: number; h: number }> = [];
  for (let x = 20; x < 3000; ) {
    const w = 40 + r() * 70;
    towers.push({ x, w, h: 70 + r() * (r() > 0.85 ? 210 : 120) });
    x += w + 6 + r() * 30;
  }
  return (
    <g>
      {towers.map((t, i) => (
        <g key={i}>
          <rect x={t.x} y={330 - t.h} width={t.w} height={t.h + 70} rx={3} fill={color} />
          {Array.from({ length: Math.floor(t.h / 26) }, (_, row) =>
            Array.from({ length: Math.max(1, Math.floor(t.w / 18)) }, (_, col) =>
              (row * 7 + col * 3 + i) % 9 === 0 ? (
                <rect key={`${row}-${col}`} x={t.x + 7 + col * 18} y={330 - t.h + 12 + row * 26} width={6} height={9} rx={1} fill={lit} opacity={0.22} />
              ) : null,
            ),
          )}
        </g>
      ))}
    </g>
  );
}

/** A colonnaded exchange: the one landmark the real-asset world revolves around. */
function Exchange({ x, color, lit }: { x: number; color: string; lit: string }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M0 214 L150 168 L300 214 Z" fill={color} />
      <rect x={12} y={214} width={276} height={14} fill={color} />
      {Array.from({ length: 7 }, (_, i) => (
        <rect key={i} x={26 + i * 38} y={232} width={16} height={86} rx={3} fill={color} />
      ))}
      <rect x={0} y={318} width={300} height={90} fill={color} />
      <circle cx={150} cy={196} r={7} fill={lit} opacity={0.8} />
    </g>
  );
}

function Eggs({ seed, y, color, glow }: { seed: number; y: number; color: string; glow: string }) {
  const r = rng(seed);
  const eggs = Array.from({ length: 22 }, () => ({ x: r() * 3000, s: 0.35 + r() * 0.4, lit: r() > 0.7 }));
  return (
    <g>
      {eggs.map((e, i) => (
        <g key={i} transform={`translate(${e.x.toFixed(0)} ${y}) scale(${e.s.toFixed(2)})`}>
          {e.lit && <ellipse cx={0} cy={-18} rx={34} ry={40} fill={glow} opacity={0.1} />}
          <path d="M0 -44 C16 -44 24 -20 24 -8 C24 6 13 12 0 12 C-13 12 -24 6 -24 -8 C-24 -20 -16 -44 0 -44 Z" fill={e.lit ? glow : color} opacity={e.lit ? 0.38 : 1} />
          <path d="M-10 -30 C-7 -36 -3 -38 0 -38" stroke="#fff" strokeOpacity={e.lit ? 0.3 : 0.1} strokeWidth={3} strokeLinecap="round" fill="none" />
        </g>
      ))}
    </g>
  );
}

export function Scenery({ theme, scroller, tint }: { theme: StoryTheme; scroller: React.RefObject<HTMLElement | null>; tint: string }) {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroller.current;
    const node = root.current;
    if (!el || !node) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const max = el.scrollHeight - el.clientHeight;
        node.style.setProperty('--bs-p', String(max > 0 ? el.scrollTop / max : 0));
      });
    };
    onScroll();
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      el.removeEventListener('scroll', onScroll);
    };
  }, [scroller]);

  const rwa = theme.id === 'rwa';
  const far = rwa ? '#0d2a5e' : '#2a1858';
  const mid = rwa ? '#0a2149' : '#221247';
  const near = rwa ? '#071836' : '#170c33';
  return (
    <div ref={root} className="bs-scenery" style={{ ['--bs-tint' as string]: tint }} aria-hidden>
      <div className="bs-sky" />
      <svg className="bs-layer bs-layer--far" viewBox="0 0 3000 400" preserveAspectRatio="xMidYMax slice">
        <path d={ridge(250, 90, 3)} fill={far} />
        {rwa && <Skyline color={mid} lit={theme.accentA} />}
      </svg>
      <svg className="bs-layer bs-layer--mid" viewBox="0 0 3000 400" preserveAspectRatio="xMidYMax slice">
        <path d={ridge(300, 60, 11)} fill={mid} />
        {rwa ? (
          <>
            <Exchange x={620} color={near} lit={theme.accentA} />
            <Exchange x={2140} color={near} lit={theme.accentA} />
          </>
        ) : (
          <Eggs seed={5} y={318} color={near} glow={theme.accentA} />
        )}
      </svg>
      <svg className="bs-layer bs-layer--near" viewBox="0 0 3000 400" preserveAspectRatio="xMidYMax slice">
        <path d={ridge(352, 34, 23)} fill={near} />
        {!rwa && <Eggs seed={9} y={372} color={theme.space0} glow={theme.accentB} />}
      </svg>
    </div>
  );
}
