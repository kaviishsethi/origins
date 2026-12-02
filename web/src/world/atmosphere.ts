// Origins atmosphere — Phase 2A.
//
// Deterministic PRNG + Kurzgesagt SVG environment builders matching docs/storyboards/walk-v2.html
// (the benchmark). Every builder returns a plain SVG string; Phase 2B assembles them inside the
// world <svg>. Gradients/filters use an "origins-" prefix so they never collide with asset ids
// (e.g. the flag's "gg-solg"). Cast shadows and vignette use ink (#15122a), never pure black.

import { INK } from './palettes.ts';

export type Rng = () => number;

/** Park–Miller LCG — the same generator walk-v2 uses (sd = sd * 16807 % 2147483647). */
export function createRng(seed: number): Rng {
  let s = (seed >>> 0) % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const f1 = (n: number) => n.toFixed(1);
const f2 = (n: number) => n.toFixed(2);
const f3 = (n: number) => n.toFixed(3);

// ---------------------------------------------------------------------------
// Shared gradients, film grain and vignette — mount once in the scene <defs>.
// ---------------------------------------------------------------------------

export const DEF_HOT =
  '<radialGradient id="origins-hot"><stop offset="0" stop-color="#fff1b0" stop-opacity=".95"/><stop offset=".35" stop-color="#ffb347" stop-opacity=".6"/><stop offset="1" stop-color="#ff5a1a" stop-opacity="0"/></radialGradient>';

export const DEF_SUN =
  '<radialGradient id="origins-sun"><stop offset="0" stop-color="#fffdf2"/><stop offset=".3" stop-color="#fff0b8"/><stop offset=".55" stop-color="#ffd27a" stop-opacity=".55"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>';

export const DEF_SOFT =
  '<radialGradient id="origins-soft"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>';

export const DEF_METEOR_TRAIL =
  '<linearGradient id="origins-mtr" x1="0" x2="1"><stop offset="0" stop-color="#ff6a2a" stop-opacity="0"/><stop offset=".7" stop-color="#ffb347" stop-opacity=".8"/><stop offset="1" stop-color="#fff6c8"/></linearGradient>';

export const DEF_SEAM =
  '<linearGradient id="origins-seam" x1="0" x2="1"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".5" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>';

export const DEF_VIGNETTE = `<radialGradient id="origins-vig" cx=".5" cy=".45" r=".75"><stop offset=".6" stop-color="${INK}" stop-opacity="0"/><stop offset="1" stop-color="${INK}" stop-opacity=".42"/></radialGradient>`;

/** Procedural film grain: fractal noise tinted toward ink, no canvas needed. */
export const DEF_GRAIN =
  '<filter id="origins-grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" result="n"/><feColorMatrix in="n" type="matrix" values="0 0 0 0 0.082  0 0 0 0 0.071  0 0 0 0 0.16  0 0 0 0.06 0"/></filter>';

/** Everything a scene needs, wrapped in <defs> and ready to drop in once. */
export const ATMOSPHERE_DEFS =
  `<defs>${DEF_HOT}${DEF_SUN}${DEF_SOFT}${DEF_METEOR_TRAIL}${DEF_SEAM}${DEF_VIGNETTE}${DEF_GRAIN}</defs>`;

// ---------------------------------------------------------------------------
// Builders — each returns SVG markup.
// ---------------------------------------------------------------------------

const STAR_COLS = ['#ffffff', '#ffe2b0', '#ffb07a', '#c8d2ff'];

/** Starfield with occasional soft-halo stars, across [x0, x1) and above y1. */
export function stars(rng: Rng, n: number, x0: number, x1: number, y1: number): string {
  let r = '';
  for (let i = 0; i < n; i++) {
    const x = x0 + rng() * (x1 - x0);
    const y = rng() * y1;
    const z = rng();
    r +=
      z > 0.97
        ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="9" fill="url(#origins-soft)" opacity=".5"/><circle cx="${f1(x)}" cy="${f1(y)}" r="2.2" fill="#fff"/>`
        : `<circle cx="${f1(x)}" cy="${f1(y)}" r="${(0.7 + z * 1.6).toFixed(1)}" fill="${STAR_COLS[i % 4]}" opacity="${f2(0.35 + rng() * 0.6)}"/>`;
  }
  return r;
}

/** One drifting stylized wisp cloud. */
export function wisp(x: number, y: number, w: number, h: number, c: string, o: number): string {
  return (
    `<g opacity="${o}">` +
    `<path d="M${f1(x)},${f1(y)} C${f1(x + w * 0.22)},${f1(y - h)} ${f1(x + w * 0.62)},${f1(y - h * 1.15)} ${f1(x + w)},${f1(y - h * 0.15)} C${f1(x + w * 0.78)},${f1(y + h * 0.28)} ${f1(x + w * 0.3)},${f1(y + h * 0.3)} ${f1(x)},${f1(y)}Z" fill="${c}"/>` +
    `<path d="M${f1(x + w * 0.12)},${f1(y - h * 0.35)} C${f1(x + w * 0.3)},${f1(y - h * 0.95)} ${f1(x + w * 0.6)},${f1(y - h * 1.02)} ${f1(x + w * 0.85)},${f1(y - h * 0.5)} C${f1(x + w * 0.6)},${f1(y - h * 0.7)} ${f1(x + w * 0.3)},${f1(y - h * 0.6)} ${f1(x + w * 0.12)},${f1(y - h * 0.35)}Z" fill="#fff" opacity=".45"/>` +
    `</g>`
  );
}

/** Volcanic smoke plume. */
export function plume(x: number, y: number, s: number, c: string): string {
  let r = '';
  for (let k = 0; k < 18; k++) {
    const u = k / 17;
    r += `<circle cx="${f1(x + Math.sin(k * 1.3) * 30 * s * u)}" cy="${f1(y - u * 320 * s)}" r="${f1((40 + u * 80) * s)}" fill="${c}" opacity="${f3(0.13 - u * 0.07)}"/>`;
  }
  return r;
}

/** Glowing meteor trail. */
export function meteor(x: number, y: number, len: number, ang: number, w: number): string {
  return (
    `<g transform="translate(${f1(x)},${f1(y)}) rotate(${ang})">` +
    `<circle r="${f1(w * 3)}" fill="url(#origins-hot)" opacity=".7"/>` +
    `<path d="M${-len},0 L0,${-w / 2} A${w / 2},${w / 2} 0 0 1 0,${w / 2}Z" fill="url(#origins-mtr)"/>` +
    `<circle r="${f1(w * 0.55)}" fill="#fffbe6"/>` +
    `</g>`
  );
}

/** Stylized flame. */
export function flame(x: number, y: number, s: number): string {
  return (
    `<ellipse cx="${x}" cy="${y - 40 * s}" rx="${110 * s}" ry="${120 * s}" fill="url(#origins-hot)" opacity=".75"/>` +
    `<g transform="translate(${f1(x)},${f1(y)}) scale(${s})">` +
    `<path d="M-34,0 C-46,-34 -16,-58 -8,-104 C10,-74 44,-58 34,-22 C44,-30 46,-8 34,0Z" fill="#ff4a1a"/>` +
    `<path d="M-24,0 C-30,-26 -8,-44 -2,-76 C12,-52 30,-40 24,-12 C30,-16 30,-4 24,0Z" fill="#ff8a1a"/>` +
    `<path d="M-13,0 C-16,-16 -2,-28 0,-46 C8,-32 17,-22 13,0Z" fill="#ffe24a"/>` +
    `</g>`
  );
}

/** Glowing sun disc + halo. */
export function sun(x: number, y: number, sc: number): string {
  return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(200 * sc)}" fill="url(#origins-sun)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(46 * sc)}" fill="#fffdf0"/>`;
}

/** Rising bubbles (ocean eras). */
export function bubbles(
  rng: Rng,
  n: number,
  x0: number,
  x1: number,
  yMax: number,
  sc: number,
): string {
  let r = '';
  for (let k = 0; k < n; k++) {
    const x = x0 + rng() * (x1 - x0);
    const y = rng() * yMax;
    const rr = (3 + rng() * 9) * sc;
    r += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="${f1(2 * sc)}"/><circle cx="${f1(x - rr * 0.3)}" cy="${f1(y - rr * 0.3)}" r="${f1(rr * 0.25)}" fill="#fff" opacity=".6"/>`;
  }
  return r;
}

/** Floating embers (Stone Age). */
export function embers(
  rng: Rng,
  n: number,
  x0: number,
  x1: number,
  yTop: number,
  sc: number,
): string {
  let r = '';
  for (let k = 0; k < n; k++) {
    const x = x0 + rng() * (x1 - x0);
    const y = yTop * 0.3 + rng() * yTop * 0.9;
    r += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1((1.5 + rng() * 2.5) * sc)}" fill="${rng() > 0.5 ? '#ffd27a' : '#ff7a3a'}" opacity="${f2(0.5 + rng() * 0.5)}"/>`;
  }
  return r;
}

/** Snowfall (Ice Age). */
export function snow(rng: Rng, n: number, x0: number, x1: number, yMax: number, sc: number): string {
  let r = '';
  for (let k = 0; k < n; k++) {
    const x = x0 + rng() * (x1 - x0);
    const y = rng() * yMax;
    const z = rng();
    r += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1((1.5 + z * 5) * sc)}" fill="#fff" opacity="${f2(z > 0.8 ? 0.35 : 0.85)}"/>`;
  }
  return r;
}

/** Underwater sun shafts. */
export function lightShafts(
  rng: Rng,
  id: string,
  n: number,
  x0: number,
  x1: number,
  H: number,
  sc: number,
): string {
  const defs =
    `<defs><linearGradient id="origins-shaft-${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e8fdff" stop-opacity=".32"/><stop offset=".8" stop-color="#e8fdff" stop-opacity="0"/></linearGradient></defs>`;
  let r = '';
  for (let k = 0; k < n; k++) {
    const x = x0 + rng() * (x1 - x0);
    const w = (14 + rng() * 46) * sc;
    const dx = H * 0.42;
    r += `<path d="M${f1(x)},0 L${f1(x + w)},0 L${f1(x + w * 2.2 + dx)},${f1(H * 0.85)} L${f1(x + dx)},${f1(H * 0.85)}Z" fill="url(#origins-shaft-${id})" opacity="${f2(0.45 + rng() * 0.55)}"/>`;
  }
  return defs + r;
}

/** First Cities skyline (backdrop behind the ridge). */
export function skyline(rng: Rng, n: number, x0: number, x1: number, yTop: number, sc: number): string {
  let r = '';
  for (let k = 0; k < n; k++) {
    const x = x0 + k * ((x1 - x0) / n);
    const bw = (18 + rng() * 30) * sc;
    const bh = (30 + rng() * 120) * sc;
    const by = yTop + 20 * sc;
    r += `<rect x="${f1(x)}" y="${f1(by - bh)}" width="${f1(bw)}" height="${f1(bh + 60)}" fill="#2a3a9a"/>`;
    for (let w = 0; w < 3; w++) {
      if (rng() > 0.4) {
        r += `<rect x="${f1(x + 4 + rng() * (bw - 10))}" y="${f1(by - bh + 8 + rng() * (bh - 16))}" width="4" height="6" fill="#ffd98a"/>`;
      }
    }
  }
  return r;
}

/** Glowing crust cracks following the ground ridge. */
export function cracks(
  rng: Rng,
  n: number,
  x0: number,
  x1: number,
  groundY: (x: number) => number,
  sc: number,
): string {
  let r = '';
  for (let k = 0; k < n; k++) {
    let x = x0 + rng() * (x1 - x0);
    const d0 = (30 + rng() * 90) * sc;
    const pts: string[] = [];
    for (let j = 0; j < 7; j++) {
      pts.push(`${f1(x)},${f1(groundY(x) + d0 + (j % 2 ? 14 : -6) * sc)}`);
      x += (26 + rng() * 26) * sc;
    }
    const d = pts.join(' ');
    r += `<polyline points="${d}" fill="none" stroke="#ff6a2a" stroke-width="${f1(12 * sc)}" stroke-opacity=".25" stroke-linejoin="round"/><polyline points="${d}" fill="none" stroke="#ffb347" stroke-width="${f1(3.5 * sc)}" stroke-linejoin="round"/>`;
  }
  return r;
}

/** Today fog edge (the wipe into the present). */
export function fogEdge(id: string, x: number, width: number, height: number): string {
  return (
    `<defs><linearGradient id="origins-fog-${id}" x1="0" x2="1">` +
    `<stop offset="0" stop-color="#eef0ff" stop-opacity="0"/>` +
    `<stop offset=".3" stop-color="#eef0ff" stop-opacity=".8"/>` +
    `<stop offset="1" stop-color="#eef0ff" stop-opacity=".97"/>` +
    `</linearGradient></defs>` +
    `<rect x="${f1(x)}" y="0" width="${f1(width)}" height="${f1(height)}" fill="url(#origins-fog-${id})"/>`
  );
}

/** Soft cast shadow (ink, never pure black). */
export function castShadow(x: number, y: number, rx: number, opacity = 0.25): string {
  return `<ellipse cx="${f1(x)}" cy="${f1(y + 2)}" rx="${f1(rx)}" ry="${f1(rx * 0.11)}" fill="${INK}" opacity="${opacity}"/>`;
}

/** Vignette + film grain overlays, drawn last (needs ATMOSPHERE_DEFS mounted). */
export function filmFinish(width: number, height: number, vignette = true, grain = true): string {
  let r = '';
  if (vignette) r += `<rect width="${f1(width)}" height="${f1(height)}" fill="url(#origins-vig)"/>`;
  if (grain) r += `<rect width="${f1(width)}" height="${f1(height)}" filter="url(#origins-grain)"/>`;
  return r;
}
