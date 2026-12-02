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

/** A lobed outline over a flat base: round arcs through `crest` (fractions of w / h), left → right. */
function lobes(x: number, y: number, w: number, h: number, crest: ReadonlyArray<readonly [number, number]>): string {
  let d = `M${f1(x)},${f1(y)}`;
  let px = x;
  let py = y;
  for (const [fx, fy] of crest) {
    const nx = x + fx * w;
    const ny = y - fy * h;
    const r = Math.hypot(nx - px, ny - py) * 0.56;
    d += ` A${f1(r)},${f1(r)} 0 0 1 ${f1(nx)},${f1(ny)}`;
    px = nx;
    py = ny;
  }
  return `${d}Z`;
}

const CUMULUS = [[0.17, 0.5], [0.4, 0.96], [0.64, 0.82], [0.85, 0.42], [1, 0]] as const;
const CUMULUS_LIT = [[0.15, 0.56], [0.37, 0.9], [0.58, 0.62]] as const;

/**
 * One soft Kurzgesagt cumulus: a flat base under round lobes of different sizes, and a lit crown on
 * the sun side. `h` is the base thickness (the lobes rise ~1.8× it).
 */
export function wisp(x: number, y: number, w: number, h: number, c: string, o: number): string {
  const H = h * 1.8;
  return (
    `<g opacity="${o}">` +
    `<path d="${lobes(x, y, w, H, CUMULUS)}" fill="${c}"/>` +
    `<path d="${lobes(x + w * 0.16, y - H * 0.3, w * 0.5, H * 0.66, CUMULUS_LIT)}" fill="#fff" opacity=".4"/>` +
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

// ---------------------------------------------------------------------------
// Chapter landmarks (Milestone 2B-1). Flat-vector Kurzgesagt silhouettes, ink-tinted, never black.
// Each takes screen-space anchors the scene has already resolved on its own parallax layer.
// ---------------------------------------------------------------------------

/** Molten-moon radial fill + halo; mount once with the other scene defs. */
export const DEF_LAVA_MOON =
  '<radialGradient id="origins-moon" cx=".38" cy=".34" r=".75"><stop offset="0" stop-color="#fff3a8"/><stop offset=".35" stop-color="#ffc24a"/><stop offset=".75" stop-color="#ff7a24"/><stop offset="1" stop-color="#d8401c"/></radialGradient>' +
  '<radialGradient id="origins-moon-halo"><stop offset=".45" stop-color="#ff9a3a" stop-opacity=".55"/><stop offset=".7" stop-color="#ff5a2a" stop-opacity=".18"/><stop offset="1" stop-color="#ff3a2a" stop-opacity="0"/></radialGradient>' +
  '<linearGradient id="origins-city" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a3a9a"/><stop offset=".35" stop-color="#222e80"/><stop offset="1" stop-color="#171e5e"/></linearGradient>' +
  '<linearGradient id="origins-glacier" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#bfe4fa" stop-opacity=".55"/></linearGradient>';

/** Giant glowing lava moon (docs/references/kurzgesagt-intro/sheet2–3): halo, disc, cooler crust, craters. */
export function lavaMoon(cx: number, cy: number, r: number): string {
  const c = (dx: number, dy: number, rr: number, fill: string, o = 1) =>
    `<circle cx="${f1(cx + dx * r)}" cy="${f1(cy + dy * r)}" r="${f1(rr * r)}" fill="${fill}" opacity="${o}"/>`;
  return (
    `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r * 2.1)}" fill="url(#origins-moon-halo)"/>` +
    `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="${f1(r)}" fill="url(#origins-moon)"/>` +
    // cooled crust plates (darker orange) and glowing seams
    `<path d="M${f1(cx - r * 0.9)},${f1(cy + r * 0.1)} C${f1(cx - r * 0.5)},${f1(cy - r * 0.05)} ${f1(cx - r * 0.2)},${f1(cy + r * 0.35)} ${f1(cx + r * 0.3)},${f1(cy + r * 0.2)} C${f1(cx + r * 0.6)},${f1(cy + r * 0.1)} ${f1(cx + r * 0.8)},${f1(cy + r * 0.4)} ${f1(cx + r * 0.92)},${f1(cy + r * 0.3)} L${f1(cx + r * 0.7)},${f1(cy + r * 0.72)} C${f1(cx + r * 0.2)},${f1(cy + r)} ${f1(cx - r * 0.5)},${f1(cy + r * 0.9)} ${f1(cx - r * 0.86)},${f1(cy + r * 0.45)}Z" fill="#e0601a" opacity=".55"/>` +
    c(-0.32, -0.28, 0.17, '#e8742a', 0.75) +
    c(-0.3, -0.31, 0.11, '#ffd06a', 0.6) +
    c(0.36, -0.42, 0.1, '#e8742a', 0.7) +
    c(0.18, 0.12, 0.13, '#d8581c', 0.6) +
    c(-0.52, 0.42, 0.09, '#c8481a', 0.6) +
    c(0.55, 0.05, 0.07, '#e8742a', 0.7) +
    // specular catch-light
    `<ellipse cx="${f1(cx - r * 0.42)}" cy="${f1(cy - r * 0.5)}" rx="${f1(r * 0.16)}" ry="${f1(r * 0.09)}" fill="#fffbe0" opacity=".7" transform="rotate(-32 ${f1(cx - r * 0.42)} ${f1(cy - r * 0.5)})"/>`
  );
}

export interface Tower {
  x: number;
  /** Ground line of the tower (its body runs down past it so a ridge always hides its foot). */
  baseY: number;
  w: number;
  h: number;
  seed: number;
}

/**
 * First Cities skyline: deep-indigo towers (#171e5e/#222e80, never black) with crisp warm amber and
 * cyan windows and soft antenna beacons. Drawn between the far and mid ridges.
 */
export function citySkyline(towers: Tower[], sc: number): string {
  let body = '';
  let lit = '';
  let glow = '';
  for (const t of towers) {
    const rng = createRng(t.seed * 7919 + 13);
    const top = t.baseY - t.h;
    const roof = rng();
    body += `<rect x="${f1(t.x)}" y="${f1(top)}" width="${f1(t.w)}" height="${f1(t.h + 420 * sc)}" fill="url(#origins-city)"/>`;
    // a lighter left face edge so towers read as volumes, not cut paper
    body += `<rect x="${f1(t.x)}" y="${f1(top)}" width="${f1(Math.max(2, t.w * 0.18))}" height="${f1(t.h + 420 * sc)}" fill="#3a4cb0" opacity=".45"/>`;
    if (roof > 0.62) {
      const sw = t.w * 0.42;
      body += `<rect x="${f1(t.x + (t.w - sw) / 2)}" y="${f1(top - 16 * sc)}" width="${f1(sw)}" height="${f1(16 * sc)}" fill="#222e80"/>`;
      const ax = t.x + t.w / 2;
      body += `<rect x="${f1(ax - 1 * sc)}" y="${f1(top - 40 * sc)}" width="${f1(2 * sc)}" height="${f1(24 * sc)}" fill="#222e80"/>`;
      glow += `<circle cx="${f1(ax)}" cy="${f1(top - 40 * sc)}" r="${f1(7 * sc)}" fill="#ff8a8a" opacity=".35"/><circle cx="${f1(ax)}" cy="${f1(top - 40 * sc)}" r="${f1(2.4 * sc)}" fill="#ffd0d0"/>`;
    } else if (roof < 0.22) {
      body += `<path d="M${f1(t.x)},${f1(top)} L${f1(t.x + t.w / 2)},${f1(top - t.w * 0.55)} L${f1(t.x + t.w)},${f1(top)}Z" fill="#222e80"/>`;
    }
    const ww = 4.5 * sc;
    const wh = 6.5 * sc;
    const cols = Math.max(1, Math.floor((t.w - 6 * sc) / (10 * sc)));
    const rows = Math.max(1, Math.floor((t.h - 12 * sc) / (15 * sc)));
    const n = Math.min(cols * rows, 4 + Math.floor(rng() * 9));
    for (let k = 0; k < n; k++) {
      const cx = Math.floor(rng() * cols);
      const cy = Math.floor(rng() * rows);
      const wx = t.x + 5 * sc + cx * 10 * sc;
      const wy = top + 10 * sc + cy * 15 * sc;
      const col = rng() > 0.72 ? '#6df0ff' : '#ffd98a';
      glow += `<rect x="${f1(wx - 2.5 * sc)}" y="${f1(wy - 2.5 * sc)}" width="${f1(ww + 5 * sc)}" height="${f1(wh + 5 * sc)}" rx="${f1(2 * sc)}" fill="${col}" opacity=".22"/>`;
      lit += `<rect x="${f1(wx)}" y="${f1(wy)}" width="${f1(ww)}" height="${f1(wh)}" fill="${col}"/>`;
    }
  }
  return body + glow + lit;
}

/** Layered reef mounds on the mid seabed: turquoise and blue domes with polyp dots. */
export function reefMound(x: number, y: number, w: number, sc: number, seed: number): string {
  const rng = createRng(seed * 4099 + 7);
  const cols = ['#1f8fa8', '#2bb3b8', '#3a7fd0', '#46c9c0'];
  let r = '';
  const lobes = 3 + Math.floor(rng() * 3);
  for (let k = 0; k < lobes; k++) {
    const lx = x + (k / (lobes - 1) - 0.5) * w * 0.8 + (rng() - 0.5) * 20 * sc;
    const lw = w * (0.28 + rng() * 0.22);
    const lh = lw * (0.45 + rng() * 0.4);
    const c = cols[Math.floor(rng() * cols.length)];
    r += `<path d="M${f1(lx - lw / 2)},${f1(y + 30 * sc)} C${f1(lx - lw / 2)},${f1(y - lh)} ${f1(lx + lw / 2)},${f1(y - lh)} ${f1(lx + lw / 2)},${f1(y + 30 * sc)}Z" fill="${c}" opacity=".82"/>`;
    r += `<path d="M${f1(lx - lw * 0.3)},${f1(y - lh * 0.55)} C${f1(lx - lw * 0.1)},${f1(y - lh * 0.78)} ${f1(lx + lw * 0.15)},${f1(y - lh * 0.78)} ${f1(lx + lw * 0.3)},${f1(y - lh * 0.6)}" fill="none" stroke="#c8fff0" stroke-opacity=".45" stroke-width="${f1(3 * sc)}" stroke-linecap="round"/>`;
    for (let d = 0; d < 3; d++) {
      r += `<circle cx="${f1(lx + (rng() - 0.5) * lw * 0.6)}" cy="${f1(y - rng() * lh * 0.5)}" r="${f1((2 + rng() * 3) * sc)}" fill="#0f5a78" opacity=".45"/>`;
    }
  }
  return r;
}

/** A smoldering volcanic crater on the mid ridge: dark rim, glowing magma pool. */
export function ridgeCrater(x: number, y: number, w: number, sc: number): string {
  return (
    `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(w * 1.1)}" ry="${f1(w * 0.55)}" fill="url(#origins-hot)" opacity=".55"/>` +
    `<path d="M${f1(x - w)},${f1(y + 6 * sc)} L${f1(x - w * 0.55)},${f1(y - w * 0.32)} L${f1(x + w * 0.55)},${f1(y - w * 0.32)} L${f1(x + w)},${f1(y + 6 * sc)}Z" fill="#2a0c24"/>` +
    `<ellipse cx="${f1(x)}" cy="${f1(y - w * 0.3)}" rx="${f1(w * 0.56)}" ry="${f1(w * 0.12)}" fill="#ff7a2a"/>` +
    `<ellipse cx="${f1(x)}" cy="${f1(y - w * 0.31)}" rx="${f1(w * 0.3)}" ry="${f1(w * 0.06)}" fill="#fff1b0"/>`
  );
}

/** A rolling conifer treeline silhouette (one path) over the given ridge points. */
export function treeline(pts: Array<[number, number, number]>, fill: string): string {
  let d = '';
  for (const [x, y, h] of pts) {
    const w = h * 0.42;
    d += `M${f1(x - w)},${f1(y + 4)} L${f1(x - w * 0.45)},${f1(y - h * 0.45)} L${f1(x - w * 0.7)},${f1(y - h * 0.45)} L${f1(x)},${f1(y - h)} L${f1(x + w * 0.7)},${f1(y - h * 0.45)} L${f1(x + w * 0.45)},${f1(y - h * 0.45)} L${f1(x + w)},${f1(y + 4)}Z`;
  }
  return `<path d="${d}" fill="${fill}"/>`;
}

/** Faceted translucent glacial peak (light face, shade face, frost rim). */
export function glacier(x: number, y: number, w: number, h: number, sc: number): string {
  const px = x + w * 0.08;
  return (
    `<path d="M${f1(x - w / 2)},${f1(y + 40 * sc)} L${f1(px)},${f1(y - h)} L${f1(x + w / 2)},${f1(y + 40 * sc)}Z" fill="url(#origins-glacier)"/>` +
    `<path d="M${f1(px)},${f1(y - h)} L${f1(x + w / 2)},${f1(y + 40 * sc)} L${f1(x + w * 0.1)},${f1(y + 40 * sc)} L${f1(x + w * 0.02)},${f1(y - h * 0.35)}Z" fill="#8cc4ea" opacity=".55"/>` +
    `<path d="M${f1(px - w * 0.14)},${f1(y - h * 0.72)} L${f1(px)},${f1(y - h)} L${f1(px + w * 0.13)},${f1(y - h * 0.7)} L${f1(px + w * 0.04)},${f1(y - h * 0.78)} L${f1(px - w * 0.04)},${f1(y - h * 0.66)}Z" fill="#ffffff"/>`
  );
}
