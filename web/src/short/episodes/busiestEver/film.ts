// Solana Stories Ep 6, Busiest Ever: the narrated film.
//
// One idea: in 2026 Solana's road carried the most it ever had, came within a few points of losing its guards'
// agreement at its busiest, and by October no longer needed Ep 1's clock. Its world (world.ts) is a desert canyon the
// road crosses on a long suspension bridge, followed through 2026. One picture rule: the guards' booths along the
// railing flash as they vote on a trip, and once a trip is final a small turquoise ring closes round its vehicle (Ep 3
// owns ✓ and ✕): at the bridge's far end until October, mid-bridge after Alpenglow. Through the near miss's dark run the
// rings stay open, half drawn, and close in one wave as the lamps relight.
//
// Every count is from the story (story.ts): each scene's vehicles are its month's non-vote transactions, on one scale
// across the film (three lanes until July 29, five after), a share of them Ep 3's grey bot boxes for the failed trips the
// count includes. The news comes as three dated phone alerts. The film is cut to its narration (narration.ts, from
// tools/narrate): every scene, beat and hold is keyed to a word, so a new voicing re-times it. The close is Ep 7's world
// (stillOpen/world.ts) by day: Ep 1's clock tower folding its stamp arm away, then the BETA plaque on the gantry.

import { drawGrain } from '../../engine/assets.ts';
import { clamp, easeInOut, easeOut, hash, lerp, prog } from '../../engine/kit.ts';
import { line } from '../../engine/narrated.ts';
import type { Cue } from '../../engine/score.ts';
import { STAGE_H as H, STAGE_W as W, type FilmAct, type FrameState } from '../../engine/types.ts';
import { EPISODES } from '../../episodes.ts';
import { drawNotices, type Notice } from '../../history/notice.ts';
import { drawOpener, OPENER_END } from '../../history/opener.ts';
import * as T from '../../history/toon.ts';
import * as So from '../stillOpen/world.ts';
import { NARRATION as N } from './narration.ts';
import { NEWS, type Story } from './story.ts';
import * as Wd from './world.ts';

type G = CanvasRenderingContext2D;
type Pt = T.Pt;
const TAU = Math.PI * 2;
const { BOOTHS, BRIDGE, CAR_S, LIGHT } = Wd;

// --- Time ----------------------------------------------------------------------------------------------------------

const at = (id: string) => line(N, id).start;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** The k-th `text` of line `id`: its caption word, timed against the voice by tools/narrate. */
function spoken(id: string, text: string, k = 0) {
  const hit = (line(N, id).words ?? []).filter((w) => norm(w.text) === norm(text))[k];
  if (!hit) throw new Error(`The narration line "${id}" has no word "${text}" (#${k}).`);
  return hit;
}
/** When a word starts, and when it ends. */
const word = (id: string, text: string, k = 0) => spoken(id, text, k).start;
const wordEnd = (id: string, text: string, k = 0) => spoken(id, text, k).end;
/** When a line's last word ends: each hold is measured from it. */
function lastWord(id: string): number {
  const ws = line(N, id).words ?? [];
  if (!ws.length) throw new Error(`The narration line "${id}" has no words.`);
  return ws[ws.length - 1].end;
}

/** The scenes. Each cuts in as the hold after the last line's last word runs out; the near miss's cut back to the whole
 *  row of booths comes mid-gap, before "At the summer's peak". */
const SCENES = [
  ['hook', 'Digital dollars'],
  ['union', 'Western Union'],
  ['week', 'A billion a week'],
  ['wider', 'Wider'],
  ['rule', 'A third'],
  ['miss', 'The near miss'],
  ['glow', 'Alpenglow'],
  ['title', 'No longer needed'],
  ['beta', 'Still beta'],
] as const;
type SceneId = (typeof SCENES)[number][0];
const S: Record<SceneId, number> = {
  hook: 0,
  union: lastWord('hook') + 1,
  week: lastWord('union') + 0.8,
  wider: lastWord('week') + 0.8,
  rule: lastWord('wider') + 1,
  miss: (lastWord('rule') + at('miss')) / 2,
  glow: lastWord('miss') + 2.9,
  title: lastWord('glow') + 1,
  beta: lastWord('title') + 1,
};
for (const [id] of SCENES.slice(1)) if (S[id] >= at(id)) throw new Error(`Scene "${id}" would cut in after its line starts.`);

export const DURATION = N.duration;
export const ACTS: FilmAct[] = SCENES.map(([id, title]) => ({ start: S[id], title }));
const CAPTIONS = N.lines.flatMap((l) => l.chunks);
/** A hard cut to the title, 1.4 s after "beta". */
const TITLE_AT = lastWord('beta') + 1.4;
const NEXT = EPISODES.find((e) => e.number === 7)!;

/** A major at 100 bpm: a beat, a bar, and the grid, set so "Alpenglow" lands on a bar line. */
export const BPM = 100;
export const BEAT = 60 / BPM;
export const BAR = 4 * BEAT;
export const GRID0 = word('glow', 'Alpenglow') - BAR * Math.floor((word('glow', 'Alpenglow') - 2) / BAR);
/** The first beat at or after t. */
const beatAfter = (t: number) => GRID0 + BEAT * Math.ceil((t - GRID0) / BEAT - 1e-6);

/** The words the picture moves on. */
const B = {
  digital: word('hook', 'digital'),
  crossed: word('hook', 'crossed'),
  western: word('union', 'Western'),
  billion: word('week', 'billion'),
  got: word('wider', 'got'),
  grew: word('wider', 'grew'),
  third: word('rule', 'third'),
  missingEnd: wordEnd('rule', 'missing'),
  couldnt: word('rule', "couldn't"),
  glitch: word('miss', 'glitch'),
  glitchEnd: wordEnd('miss', 'glitch'),
  hosting: word('miss', 'hosting'),
  pct: word('miss', '29%'),
  alpenglow: word('glow', 'Alpenglow'),
  forty: word('glow', '40%'),
  no: word('title', 'no'),
  needed: wordEnd('title', 'needed'),
  beta: word('beta', 'beta'),
};

/** May: a cut in the caption gap after "Union", from the mint to the whole bridge; the mint's first stamp is on the
 *  beat after "Western". */
const UNION_CUT = (wordEnd('union', 'Union') + word('union', 'with')) / 2;
const STAMP0 = beatAfter(B.western);
/** July 29: on "got wider" the two new lanes slide out from under the deck's near edge, overshoot a little and lock;
 *  on "grew into it" the traffic spreads into them. */
const SLIDE = [B.got, B.got + 0.7] as const;
const LOCK = SLIDE[1] + 0.15;
const FILL = B.grew - 0.3;
/** August 12, the rule: the line after the eighth booth paints on under "a third"; then a push in on the far end;
 *  what reaches it from "couldn't agree on anything" until the cut back rolls off with its ring left open. */
const PAINT = [B.third - 0.05, B.third + 0.45] as const;
const RULE_PUSH = [PAINT[1] + 0.1, B.missingEnd] as const;
const NEVER = [B.couldnt, S.miss] as const;
/** The near miss: the rim hut flickers out on "glitch"; on the next beat the seven lamps it feeds go out together (one
 *  relay); the camera pushes in on them over "hosting company", in by "29%"; on a bar line in the hold after "a third"
 *  they relight together and every open ring closes in one wave. */
const LAMPS_OUT = beatAfter(B.glitchEnd);
const MISS_PUSH = [B.hosting, B.pct - 0.2] as const;
const RELIGHT = GRID0 + BAR * Math.ceil((lastWord('miss') + 0.9 - GRID0) / BAR);
if (RELIGHT > S.glow - 1) throw new Error('The lamps would relight too late in the near miss’s hold.');
/** October: from "Alpenglow" the booths flash together every two beats; on "40%" nine lamps dim. */
const PERIOD = 2 * BEAT;
/** The close: Ep 1's stamp arm swings up and folds against the shaft on "no longer needed". */
const FOLD = [B.no, B.needed] as const;

const CHIPS: readonly (readonly [number, string])[] = [
  [0, 'FEB 2026'],
  [S.union, 'MAY 2026'],
  [S.week, 'JUL 2026'],
  [S.wider, 'JUL 29, 2026'],
  [S.rule, 'AUG 12, 2026'],
  [S.glow, 'OCT 21, 2026'],
  [S.title, '2026'],
];

// --- The light -------------------------------------------------------------------------------------------------------

const PALETTE = Object.values(LIGHT).map((d) => Wd.canyonAt(d));
/** February's noon, May's afternoon, July's haze, July 29's night, August 12's night, October's dusk. */
function lightAt(t: number): Wd.Canyon {
  if (t < S.union) return PALETTE[LIGHT.noon];
  if (t < S.week) return PALETTE[LIGHT.bloom];
  if (t < S.wider) return PALETTE[LIGHT.haze];
  if (t < S.rule) return PALETTE[LIGHT.sparks];
  if (t < S.glow) return PALETTE[LIGHT.miss];
  return PALETTE[LIGHT.dusk];
}

// --- The camera ------------------------------------------------------------------------------------------------------
//
// Framings of zoom and focus, each scene its own moves, every scene change a cut. Every frame keeps type whole or out,
// lands the corner's series mark and date (the top-left 300 by 100 px) on plain sky or rock, clear of traffic, the
// huts, their wires and the towers, and keeps the caption band (the bottom 90 px) clear of vehicles: the road sits above
// it, and the ground under it is left bare.

interface Shot {
  zoom: number;
  focus: Pt;
}
type Key = readonly [number, number, number];
const shotOf = (k: Key): Shot => ({ zoom: k[0], focus: { x: k[1], y: k[2] } });
/** From one framing toward another: the zoom geometric, zoom, x and y each on its own eased progress. */
function between(a: Key, b: Key, ez: number, ex = ez, ey = ez): Shot {
  return { zoom: a[0] * (b[0] / a[0]) ** ez, focus: { x: lerp(a[1], b[1], ex), y: lerp(a[2], b[2], ey) } };
}
/** A cubic from p0 to p1 over u 0..1, leaving at slope m0 and arriving at m1 (both per unit of u). */
function hermite(p0: number, p1: number, m0: number, m1: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * p0 + (u3 - 2 * u2 + u) * m0 + (3 * u2 - 2 * u3) * p1 + (u3 - u2) * m1;
}

/** The hook: the film opens moving, tracking right to left along the deck against February's traffic, the corner on the
 *  sky; from "digital" it eases out of the track into a push on the bridge's near end, level with the vans, and holds
 *  from "crossed". */
const HOOK_TRACK = { zoom: 1.5, y: 378, x0: 1040, x1: 300 } as const;
const HOOK_PUSH = [B.digital - 0.06, B.crossed] as const;
const HOOK_HOLD: Key = [2.6, 220, 500];
const HOOK_HELD: Key = [2.62, 219.5, 500];
const TRACK_V = (HOOK_TRACK.x1 - HOOK_TRACK.x0) / HOOK_PUSH[0];
function hookShot(t: number): Shot {
  if (t < HOOK_PUSH[0]) return { zoom: HOOK_TRACK.zoom, focus: { x: HOOK_TRACK.x0 + TRACK_V * t, y: HOOK_TRACK.y } };
  if (t < HOOK_PUSH[1]) {
    const D = HOOK_PUSH[1] - HOOK_PUSH[0];
    const u = (t - HOOK_PUSH[0]) / D;
    const e = easeInOut(u);
    return {
      zoom: HOOK_TRACK.zoom * (HOOK_HOLD[0] / HOOK_TRACK.zoom) ** e,
      focus: { x: hermite(HOOK_TRACK.x1, HOOK_HOLD[1], TRACK_V * D, 0, u), y: lerp(HOOK_TRACK.y, HOOK_HOLD[2], e) },
    };
  }
  return between(HOOK_HOLD, HOOK_HELD, easeInOut(prog(t, HOOK_PUSH[1], S.union)));
}
/** May: tight on the mint at the bridge's near end, the corner on the rock beside it; then, cut in the caption gap, the
 *  whole bridge with the corner on the sky. */
const MINT_SHOT: Key = [4, 70, 462];
const MINT_IN: Key = [4.06, 69.5, 462];
const SPAN: Key = [1.1, 590, 430];
const SPAN_ON: Key = [1.12, 598, 430];
/** July 29, night: tracking right to left along the deck at the height of its five lanes, the corner on the sky. */
const WIDER_TRACK = { zoom: 1.42, y: 380, x0: 760, x1: 420 } as const;
/** August 12: the whole row of booths, the huts and their dark wires, the corner on the sky; the far end at the cars'
 *  size in July's shot, the corner on the rock between two wires; the dark lamps and the line, the corner on the rock
 *  left of the near tower, the hut out of shot above. */
const ROW: Key = [1.22, 675, 400];
const ROW_ON: Key = [1.235, 671, 400];
const END: Key = [2.5, 1177, 446];
const END_IN: Key = [2.54, 1176.5, 446.5];
const DARK_MID: Pt = { x: 430, y: 396 };
const DARK: Key = [1.8, 315, 445];
const DARK_ON: Key = [1.83, 313, 445];
/** October, dusk: both towers and the rim's alpenglow, pushing in slowly. */
const GLOW: Key = [1.15, 660, 395];
const GLOW_IN: Key = [1.28, 660, 405];

function shotAt(t: number): Shot {
  if (t < S.union) return hookShot(t);
  if (t < S.week) return t < UNION_CUT ? between(MINT_SHOT, MINT_IN, easeInOut(prog(t, S.union, UNION_CUT))) : between(SPAN, SPAN_ON, easeInOut(prog(t, UNION_CUT, S.week)));
  if (t < S.rule) return { zoom: WIDER_TRACK.zoom, focus: { x: lerp(WIDER_TRACK.x0, WIDER_TRACK.x1, prog(t, S.wider, S.rule)), y: WIDER_TRACK.y } };
  if (t < S.miss) {
    if (t < RULE_PUSH[0]) return shotOf(ROW);
    if (t < RULE_PUSH[1]) return between(ROW, END, easeInOut(prog(t, RULE_PUSH[0], RULE_PUSH[1])));
    return between(END, END_IN, easeInOut(prog(t, RULE_PUSH[1], S.miss)));
  }
  if (t < S.glow) {
    if (t < MISS_PUSH[0]) return between(ROW, ROW_ON, easeInOut(prog(t, S.miss, MISS_PUSH[0])));
    if (t < MISS_PUSH[1]) {
      // In and down to the dark lamps along a curve through DARK_MID, so the corner keeps to the sky until it is clear of
      // the hut, then drops onto the rock left of the tower.
      const e = easeInOut(prog(t, MISS_PUSH[0], MISS_PUSH[1]));
      const c = { x: 2 * DARK_MID.x - (ROW_ON[1] + DARK[1]) / 2, y: 2 * DARK_MID.y - (ROW_ON[2] + DARK[2]) / 2 };
      const v = 1 - e;
      return {
        zoom: ROW_ON[0] * (DARK[0] / ROW_ON[0]) ** e,
        focus: { x: v * v * ROW_ON[1] + 2 * v * e * c.x + e * e * DARK[1], y: v * v * ROW_ON[2] + 2 * v * e * c.y + e * e * DARK[2] },
      };
    }
    return between(DARK, DARK_ON, easeInOut(prog(t, MISS_PUSH[1], S.glow)));
  }
  return between(GLOW, GLOW_IN, easeInOut(prog(t, S.glow, S.title)));
}
/** July: from the top of the bridge's east tower, looking down the deck, easing in until "a billion", then held. */
const TOWER_CAM = { X: 1134.56, Y: 180, Z: 49, hz: 120 } as const;
const towerCam = (t: number): Wd.TowerCam => ({ ...TOWER_CAM, f: lerp(760, 830, easeInOut(prog(t, S.week, B.billion))) });

/** Every cut, so no caption carries into the next shot. */
const CUTS = [S.union, UNION_CUT, S.week, S.wider, S.rule, S.miss, S.glow, S.title, S.beta, TITLE_AT];

function withShot(g: G, sh: Shot, draw: () => void): void {
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(sh.zoom, sh.zoom);
  g.translate(-sh.focus.x, -sh.focus.y);
  draw();
  g.restore();
}
const toWorld = (sh: Shot, x: number, y: number): Pt => ({ x: sh.focus.x + (x - W / 2) / sh.zoom, y: sh.focus.y + (y - H / 2) / sh.zoom });
/** The world the shot sees, with the corner and any alert card as shields its type keeps clear of. */
function frameOf(sh: Shot, covers: readonly Cover[]): Wd.Frame {
  const a = toWorld(sh, 0, 0);
  const b = toWorld(sh, W, H);
  const shields = covers.map((c) => {
    const p = toWorld(sh, c.x0, c.y0);
    const q = toWorld(sh, c.x1, c.y1);
    return { x0: p.x, y0: p.y, x1: q.x, y1: q.y, a: c.a };
  });
  return { x0: a.x, x1: b.x, y0: a.y, y1: b.y, zoom: sh.zoom, shields };
}
/** The top of the caption band, in the world, for the shot: the ground below it is left bare. */
const bareBelow = (sh: Shot) => toWorld(sh, 0, H - 90).y;

// --- Traffic -----------------------------------------------------------------------------------------------------------
//
// A scene's road is a set of places along it: a vehicle in place `slot` is at slot + the distance the road's traffic has
// moved since the scene began, so none ever closes on another, and the near miss's dark run slows the whole road at
// once. A lane's places come a gap apart, the gap set by its month's count: K_GAP × lanes / billions, so the vehicles on
// the bridge are in proportion to the month's trips from scene to scene (February's three lanes to August's five: half
// again). Each scene's road is built on its own, already full when the scene cuts in.

const V = 110;
const X_IN = -260;
const X_OUT = 1620;
const K_GAP = 98;
const gapOf = (count: number, lanes: number) => (K_GAP * lanes) / (count / 1e9);
/** Where a trip goes final until Alpenglow (the bridge's far end), and mid-bridge, where it does after. */
const FINAL_X = 1118;
const MID_X = (BRIDGE.x0 + BRIDGE.x1) / 2;
/** The dark run's traffic, down to VS: the seven dark lamps' stretch of the bridge, whose cars' rings wait open. */
const VS = 15;
const PEND_X = [BRIDGE.x0, BOOTHS[6] + 20] as const;
/** The wave that closes the open rings as the lamps relight, left to right over the dark run's frame. */
const WAVE = 0.45;
const WAVE_X = DARK_ON[1] + W / 2 / DARK_ON[0];

type Kind = 'car' | 'van' | 'bot' | 'crate';
const HALF: Record<Kind, number> = { car: Wd.HALF.car, bot: Wd.HALF.car, van: Wd.HALF.van, crate: Wd.HALF.crate };
/** A ring's life: from when it starts drawing until it closes (`half`: it stops half drawn, waiting, until `close`),
 *  how long its closing takes, whether it stays once closed (after Alpenglow) and when it vanishes. */
interface Ring {
  from: number;
  close: number;
  sweep: number;
  half: boolean;
  breathe: boolean;
  stays: boolean;
  until: number;
}
interface Vehicle {
  id: number;
  lane: number;
  slot: number;
  kind: Kind;
  /** A lane change: to `to`, starting at `change`. */
  to?: number;
  change?: number;
  ring: Ring | null;
}
type SegId = 'hook' | 'union' | 'wider' | 'aug' | 'glow';
interface Segment {
  id: SegId;
  t0: number;
  t1: number;
  /** How far the road's traffic has moved since t0 (and, extended at its speed, before it). */
  dist: (t: number) => number;
  vehicles: Vehicle[];
  /** Those that are ever in the far lane, whose passing makes the booths flash. */
  far: Vehicle[];
}
const xOf = (seg: Segment, v: { slot: number }, t: number) => v.slot + seg.dist(t);
const laneOf = (v: Vehicle, t: number) => (v.to === undefined || v.change === undefined ? v.lane : lerp(v.lane, v.to, easeInOut(prog(t, v.change, v.change + 0.9))));
/** When a vehicle in `slot` reaches x. */
function timeAt(seg: Segment, slot: number, x: number): number {
  let [a, b] = [seg.t0 - 60, seg.t1 + 60];
  for (let i = 0; i < 48; i++) {
    const m = (a + b) / 2;
    if (slot + seg.dist(m) < x) a = m;
    else b = m;
  }
  return (a + b) / 2;
}

/** The road's distance with the dark run in it: V until the lamps go out, easing down to VS over a second, VS until
 *  the relight, easing back to V over a second and a half. */
function augDist(t: number): number {
  const ramp = (a: number, d: number, v0: number, v1: number, x: number) => {
    const u = clamp((x - a) / d);
    return v0 * d * u + (v1 - v0) * d * (u ** 3 - u ** 4 / 2);
  };
  const [A, DOWN, R, UP] = [LAMPS_OUT, 1, RELIGHT, 1.5];
  let d = V * (Math.min(t, A) - S.rule);
  if (t <= A) return d;
  d += ramp(A, DOWN, V, VS, t);
  if (t <= A + DOWN) return d;
  d += VS * (Math.min(t, R) - (A + DOWN));
  if (t <= R) return d;
  d += ramp(R, UP, VS, V, t);
  if (t <= R + UP) return d;
  return d + V * (t - (R + UP));
}

/** A lane's places over [lo, hi] (along the road at its scene's start), from the far end back, each the gap for its
 *  place (jittered) behind the one ahead. */
function slotsOf(lo: number, hi: number, gap: (slot: number) => number, seed: number): number[] {
  const out: number[] = [];
  let s = hi - gap(hi) * hash(seed * 3.3 + 0.7);
  for (let k = 0; s > lo; k++) {
    out.push(s);
    s -= gap(s) * (0.78 + 0.44 * hash(k * 7.13 + seed));
  }
  return out;
}
/** What a vehicle is: a van of digital dollars, a crate of Western Union's, or one of the rest, a share of them the bot
 *  boxes for the failed trips. */
function kindOf(id: number, vans: number, crates: number, bots: number): Kind {
  const h = hash(id * 4.13 + 0.5);
  if (h < vans) return 'van';
  if (h < vans + crates) return 'crate';
  return hash(id * 7.7 + 0.31) < bots ? 'bot' : 'car';
}
/** Drops any vehicle that would come nearer than its own half-length and the next's, and a little, to another in any
 *  lane it is in. */
function spaced<T extends { slot: number; lane: number; to?: number; kind: Kind }>(vs: T[]): T[] {
  const dropped = new Set<T>();
  for (let L = 0; L < 5; L++) {
    let ahead: T | null = null;
    for (const v of vs.filter((x) => x.lane === L || x.to === L).sort((a, b) => b.slot - a.slot)) {
      if (dropped.has(v)) continue;
      if (ahead && ahead.slot - v.slot < HALF[ahead.kind] + HALF[v.kind] + 6) {
        dropped.add(v);
        continue;
      }
      ahead = v;
    }
  }
  return vs.filter((v) => !dropped.has(v));
}
function segment(id: SegId, t0: number, t1: number, dist: (t: number) => number, vehicles: Vehicle[]): Segment {
  const vs = spaced(vehicles);
  return { id, t0, t1, dist, vehicles: vs, far: vs.filter((v) => v.lane === 0 || v.to === 0) };
}
/** The places for `lanes` over the whole scene, from the left of any frame to the right of any. */
function lanesOf(seg: { t0: number; t1: number; dist: (t: number) => number }, lanes: readonly number[], gap: (lane: number, slot: number) => number, next: () => number, kind: (id: number, slot: number) => Kind, keep: (lane: number, slot: number) => boolean = () => true): Vehicle[] {
  const out: Vehicle[] = [];
  for (const L of lanes) {
    for (const slot of slotsOf(X_IN - seg.dist(seg.t1), X_OUT - seg.dist(seg.t0), (s) => gap(L, s), 17 + L * 5.3 + seg.t0)) {
      if (!keep(L, slot)) continue;
      const n = next();
      out.push({ id: n, lane: L, slot, kind: kind(n, slot), ring: null });
    }
  }
  return out;
}

/** The ring a trip gets on reaching the far end, on the beat it arrives at (fading after a while). */
function farRing(arrive: number): Ring {
  const c = beatAfter(arrive);
  return { from: c - 0.3, close: c, sweep: 0.3, half: false, breathe: false, stays: false, until: c + 1.6 };
}

/** February: the vans come in among the cars, and from just before "650" a platoon of them fills every lane, its front
 *  past the right edge of the near end's frame as the camera holds on "crossed". */
const HOOK_FRONT = HOOK_HOLD[1] + W / 2 / HOOK_HOLD[0] + Wd.HALF.van + 8 - V * B.crossed;
function buildHook(story: Story, next: () => number): Segment {
  const base = { t0: 0, t1: S.union, dist: (t: number) => V * t };
  const vs = lanesOf(base, [0, 1, 2], () => gapOf(story.counts.feb, 3), next, (n, slot) => kindOf(n, slot < HOOK_FRONT ? 0.85 : 0.22, 0, story.botShare));
  for (const v of vs) v.ring = farRing(base.t0 + (FINAL_X - v.slot) / V);
  return segment('hook', base.t0, base.t1, base.dist, vs);
}

/** May: the mint stamps a crate on each beat from the first after "Western" (the close shot); the whole bridge, a while
 *  later, carries the stream it has stamped since, one every other beat. Each sits under the ram a moment, rolls out of
 *  the bay into the far lane and drives across. Only crates drive the far lane in May; the other two carry the rest of
 *  May's count. */
const BAY_X = (Wd.MINT.bay.x0 + Wd.MINT.bay.x1) / 2;
const OUT_X = BAY_X + 30;
const ROLL = { wait: 0.15, dur: 0.4 } as const;
const stampStep = (t: number) => (t < UNION_CUT ? BEAT : 2 * BEAT);
function stampsAt(t: number): number[] {
  if (t < S.union || t >= S.week) return [];
  const step = stampStep(t);
  const out: number[] = [];
  for (let ts = STAMP0 + step * Math.floor((t - STAMP0) / step); ; ts -= step) {
    if (t < UNION_CUT && ts < STAMP0) break;
    if (OUT_X + V * (t - ts - ROLL.wait - ROLL.dur) > X_OUT) break;
    out.push(ts);
  }
  return out;
}
function crateAt(ts: number, t: number): Pt {
  const u = (t - ts - ROLL.wait) / ROLL.dur;
  if (u <= 0) return { x: BAY_X, y: Wd.MINT.base };
  if (u < 1) return { x: hermite(BAY_X, OUT_X, 0, V * ROLL.dur, u), y: lerp(Wd.MINT.base, Wd.laneY(0), easeInOut(u)) };
  return { x: OUT_X + V * (t - ts - ROLL.wait - ROLL.dur), y: Wd.laneY(0) };
}
const crateRing = (ts: number) => farRing(ts + ROLL.wait + ROLL.dur + (FINAL_X - OUT_X) / V);
/** The ram, down onto each stamp and back up. */
function pressAt(t: number): number {
  if (t < STAMP0 - 0.15 || t >= S.week) return 0;
  const step = stampStep(t);
  const k = Math.round((t - STAMP0) / step);
  let p = 0;
  for (const kk of [k - 1, k, k + 1]) {
    if (t < UNION_CUT && kk < 0) continue;
    const ts = STAMP0 + kk * step;
    p = Math.max(p, prog(t, ts - 0.12, ts) * (1 - prog(t, ts + 0.05, ts + 0.3)));
  }
  return p;
}
function buildUnion(story: Story, next: () => number): Segment {
  const base = { t0: S.union, t1: S.week, dist: (t: number) => V * (t - S.union) };
  const crates = 1 / (2 * BEAT * V);
  const gap = 2 / (3 / gapOf(story.counts.may, 3) - crates);
  const vs = lanesOf(base, [1, 2], () => gap, next, (n) => kindOf(n, 0, 0, story.botShare));
  for (const v of vs) v.ring = farRing(base.t0 + (FINAL_X - v.slot) / V);
  return segment('union', base.t0, base.t1, base.dist, vs);
}

/** July, from the tower: three lanes at July's count. */
interface TowerCar {
  id: number;
  lane: number;
  slot: number;
  kind: Kind;
}
function buildTower(story: Story, next: () => number): TowerCar[] {
  const out: TowerCar[] = [];
  const dur = S.wider - S.week;
  for (const L of [0, 1, 2]) {
    for (const slot of slotsOf(60 - V * dur, 1120, () => gapOf(story.counts.jul, 3), 31 + L * 4.7)) {
      const n = next();
      out.push({ id: n, lane: L, slot, kind: kindOf(n, 0.12, 0.04, story.botShare) });
    }
  }
  return spaced(out);
}

/** July 29: three lanes at July's count until the traffic spreads into the new two on "grew into it"; from then the
 *  vehicles coming into the frame from its left edge come on five lanes at a count growing to August's, and some in
 *  the middle lane move over into the first new one. */
function buildWider(story: Story, next: () => number): Segment {
  const base = { t0: S.wider, t1: S.rule, dist: (t: number) => V * (t - S.wider) };
  const { jul, aug } = story.counts;
  const camV = (WIDER_TRACK.x0 - WIDER_TRACK.x1) / (S.rule - S.wider);
  const left0 = WIDER_TRACK.x0 - W / 2 / WIDER_TRACK.zoom;
  const enters = (slot: number) => S.wider + Math.max(0, (left0 - slot) / (V + camV));
  const gap = (slot: number) => {
    const te = enters(slot);
    return te < FILL ? gapOf(jul, 3) : gapOf(lerp(jul, aug, easeInOut(prog(te, FILL, FILL + 1.2))), 5);
  };
  const vs = lanesOf(base, [0, 1, 2, 3, 4], (_, s) => gap(s), next, (n) => kindOf(n, 0.12, 0.04, story.botShare), (L, slot) => L < 3 || enters(slot) >= FILL);
  const viewAt = (t: number) => {
    const fx = lerp(WIDER_TRACK.x0, WIDER_TRACK.x1, prog(t, S.wider, S.rule));
    return [fx - W / 2 / WIDER_TRACK.zoom, fx + W / 2 / WIDER_TRACK.zoom] as const;
  };
  const [l, r] = viewAt(FILL + 0.4);
  for (const v of vs) {
    const x = v.slot + base.dist(FILL + 0.4);
    if (v.lane !== 2 || x < l + 40 || x > r - 40 || hash(v.id * 3.7) > 0.5) continue;
    v.to = 3;
    v.change = FILL + 0.1 + 0.6 * hash(v.id * 5.9);
  }
  for (const v of vs) v.ring = farRing(base.t0 + (FINAL_X - v.slot) / V);
  return segment('wider', base.t0, base.t1, base.dist, vs);
}

/** August 12, the rule and the near miss on one road at August's count. The vehicles coming onto the bridge after the cut
 *  back thin out; the dark run slows everything (augDist). Rings: at the far end, on the beat; under "couldn't agree on
 *  anything" open, never closing, gone at the cut back; through the dark run, every vehicle on the dark lamps' stretch,
 *  or coming onto it, waits half drawn and dim until the wave at the relight (none leaves the frame before it). */
function buildAug(story: Story, next: () => number): Segment {
  const base = { t0: S.rule, t1: S.glow, dist: augDist };
  const thinFrom = augDist(S.miss + 0.3);
  const vs = lanesOf(base, [0, 1, 2, 3, 4], () => gapOf(story.counts.aug, 5), next, (n) => kindOf(n, 0.12, 0.04, story.botShare), (L, slot) => slot + thinFrom >= BRIDGE.x0 || hash(slot * 0.37 + L * 9.1) > 0.45);
  const seg = segment('aug', base.t0, base.t1, base.dist, vs);
  const waveEnd = RELIGHT + 0.05 + WAVE;
  for (const v of seg.vehicles) {
    const arrive = timeAt(seg, v.slot, FINAL_X);
    const xOut = xOf(seg, v, LAMPS_OUT);
    const onto = timeAt(seg, v.slot, PEND_X[0]);
    const pend = xOut >= PEND_X[0] && xOut <= PEND_X[1] ? LAMPS_OUT + 0.25 : onto > LAMPS_OUT && onto < RELIGHT - 0.4 ? onto : Infinity;
    if (pend < Infinity) {
      const close = RELIGHT + 0.05 + WAVE * clamp((xOf(seg, v, RELIGHT) - PEND_X[0]) / (WAVE_X - PEND_X[0]));
      v.ring = { from: pend, close, sweep: 0.2, half: true, breathe: true, stays: false, until: close + 1.8 };
    } else if (arrive >= NEVER[0] && arrive < NEVER[1]) {
      v.ring = { from: arrive - 0.1, close: Infinity, sweep: 0, half: true, breathe: false, stays: false, until: S.miss };
    } else if (arrive >= LAMPS_OUT && arrive < waveEnd) {
      v.ring = { from: waveEnd - 0.3, close: waveEnd, sweep: 0.3, half: false, breathe: false, stays: false, until: waveEnd + 1.6 };
    } else v.ring = farRing(arrive);
  }
  return seg;
}

/** October: before Alpenglow the far end's rings, fading; from "Alpenglow" each vehicle past mid-bridge gets its ring on
 *  the next flash of the booths together, and keeps it. */
function buildGlow(story: Story, next: () => number): Segment {
  const base = { t0: S.glow, t1: S.title, dist: (t: number) => V * (t - S.glow) };
  const vs = lanesOf(base, [0, 1, 2, 3, 4], () => gapOf(story.counts.oct, 5), next, (n) => kindOf(n, 0.12, 0.04, story.botShare));
  for (const v of vs) {
    const far = farRing(base.t0 + (FINAL_X - v.slot) / V);
    if (far.close < B.alpenglow) {
      v.ring = far;
      continue;
    }
    const cross = base.t0 + (MID_X - v.slot) / V;
    const f = B.alpenglow + PERIOD * Math.max(0, Math.ceil((cross - B.alpenglow) / PERIOD - 1e-6));
    v.ring = { from: f, close: f + 0.25, sweep: 0.25, half: false, breathe: false, stays: true, until: Infinity };
  }
  return segment('glow', base.t0, base.t1, base.dist, vs);
}

/** A ring's look at t, or none. */
function ringLook(r: Ring | null, t: number): Wd.RingLook | null {
  if (!r || t < r.from || t >= r.until) return null;
  const fade = r.stays ? 1 : 1 - prog(t, r.close + 1.1, r.close + 1.6);
  if (!r.half) return { sweep: easeInOut(prog(t, r.from, r.close)), bright: 1, a: fade };
  if (t < r.close) {
    const a = r.breathe ? 0.84 + 0.14 * Math.sin((TAU * (t - r.from)) / (2 * BEAT)) : 0.9;
    return { sweep: 0.5 * easeInOut(prog(t, r.from, r.from + 0.4)), bright: 0.1, a };
  }
  const u = prog(t, r.close, r.close + r.sweep);
  return { sweep: 0.5 + 0.5 * easeInOut(u), bright: u, a: fade };
}

/** Ep 7's coast road at the close, at October's count on the bridge's scale (the same share of each lane filled), in
 *  metres along the road at the close's first frame: the lanes running away from the camera carry only what is already
 *  past each framing's `near` as it cuts in, and the lanes coming toward the last framing only what won't pass it before
 *  the title, so nothing comes up from under the frame. */
interface CoastCar {
  lane: number;
  z0: number;
  kind: 'car' | 'bot';
  color: string;
  driver: string;
}
const COAST_V = 1.6;
const SKINS = ['#f1c9a5', '#e0a878', '#8d5a3b', '#c68e62', '#5e3a28'] as const;
function buildCoast(story: Story): CoastCar[] {
  const gapM = 72 * So.UNIT * (gapOf(story.counts.oct, 5) / (2 * Wd.HALF.car));
  const out: CoastCar[] = [];
  for (let L = 0; L < 5; L++) {
    let z = 80 - gapM * hash(L * 3.1 + 0.4);
    for (let k = 0; z > -700; k++) {
      const n = L * 1000 + k;
      out.push({
        lane: L,
        z0: z,
        kind: hash(n * 7.7 + 0.31) < story.botShare ? 'bot' : 'car',
        color: So.CAR_COLORS[Math.floor(hash(L * 13 + k * 2.3) * So.CAR_COLORS.length)],
        driver: SKINS[Math.floor(hash(L * 7 + k * 3.9) * SKINS.length)],
      });
      z -= gapM * (0.78 + 0.44 * hash(L * 11 + k * 1.7));
    }
  }
  return out;
}
const coastZ = (c: CoastCar, t: number) => c.z0 + So.LANE_DIR[c.lane] * COAST_V * (t - S.title);

// --- The plan ----------------------------------------------------------------------------------------------------------

export interface Plan {
  segs: Segment[];
  tower: TowerCar[];
  coast: CoastCar[];
  daysWithoutStop: number;
}

export function planFilm(story: Story): Plan {
  let n = 1;
  const next = () => n++;
  return {
    segs: [buildHook(story, next), buildUnion(story, next), buildWider(story, next), buildAug(story, next), buildGlow(story, next)],
    tower: buildTower(story, next),
    coast: buildCoast(story),
    daysWithoutStop: story.daysWithoutStop,
  };
}

const segAt = (plan: Plan, t: number) => plan.segs.find((sg) => t >= sg.t0 && t < sg.t1);

// --- The booths, the hut, the lanes and the line ---------------------------------------------------------------------------

/** A lamp's flash `dt` s after its moment: up fast, then a soft fall. */
const flashCurve = (dt: number) => (dt < -0.08 || dt > 0.42 ? 0 : dt < 0 ? 1 + dt / 0.08 : (1 - dt / 0.42) ** 2);

/** Each booth's flash at t before Alpenglow: on each beat, the booths a vehicle in the far lane has passed since the
 *  last beat flash together, so the wave runs along the row with the traffic, in step with the clock. `moves(b)` gives
 *  the far lane's vehicles' places a beat before b and at b. */
function waveFlashes(t: number, moves: (b: number) => (readonly [number, number])[]): Float32Array {
  const f = new Float32Array(BOOTHS.length);
  const b0 = GRID0 + BEAT * Math.floor((t - GRID0) / BEAT);
  for (const b of [b0, b0 + BEAT]) {
    const amp = flashCurve(t - b);
    if (amp <= 0) continue;
    for (const [xa, xb] of moves(b)) {
      if (xb < BOOTHS[0] || xa >= BOOTHS[BOOTHS.length - 1]) continue;
      for (let k = 0; k < BOOTHS.length; k++) if (BOOTHS[k] > xa && BOOTHS[k] <= xb) f[k] = Math.max(f[k], amp);
    }
  }
  return f;
}
/** The side view's flashes: the wave until "Alpenglow"; from it all together every PERIOD, but for the nine lamps that dim
 *  on "40%". */
function flashes(seg: Segment | undefined, t: number): Float32Array {
  if (seg?.id === 'glow' && t >= B.alpenglow - 0.08) {
    const f = new Float32Array(BOOTHS.length);
    const k = Math.floor((t - B.alpenglow) / PERIOD);
    const amp = Math.max(flashCurve(t - (B.alpenglow + k * PERIOD)), flashCurve(t - (B.alpenglow + (k + 1) * PERIOD)));
    const out = easeOut(prog(t, B.forty, B.forty + 0.15));
    for (let i = 0; i < f.length; i++) f[i] = amp * (i < 9 ? 1 - out : 1);
    return f;
  }
  if (!seg) return new Float32Array(BOOTHS.length);
  return waveFlashes(t, (b) => {
    const out: (readonly [number, number])[] = [];
    for (const v of seg.far) if (laneOf(v, b) < 0.5) out.push([xOf(seg, v, b - BEAT), xOf(seg, v, b)]);
    if (seg.id === 'union') {
      for (const ts of stampsAt(b)) {
        if (b - BEAT < ts + ROLL.wait + ROLL.dur) continue;
        out.push([crateAt(ts, b - BEAT).x, crateAt(ts, b).x]);
      }
    }
    return out;
  });
}

/** The seven lamps hung from the first hut: out together on the beat after the glitch, back together on the relight.
 *  In October, from "40%", nine lamps dim. */
function lampOn(k: number, t: number): number {
  if (k < 7 && t >= S.rule && t < S.glow) {
    if (t < LAMPS_OUT) return 1;
    if (t < RELIGHT) return 1 - prog(t, LAMPS_OUT, LAMPS_OUT + 0.06);
    return prog(t, RELIGHT, RELIGHT + 0.06);
  }
  if (k < 9 && t >= S.glow && t < S.title) return 1 - 0.75 * easeOut(prog(t, B.forty, B.forty + 0.15));
  return 1;
}
/** The first hut's light flickers out on "glitch" and stays out until the relight. */
const FLICKER = [1, 0.35, 0.9, 0.2, 0.75, 0.1, 0.5, 0] as const;
function hutPower(h: number, t: number): number {
  if (h !== 0 || t < B.glitch || t >= RELIGHT || t >= S.glow) return 1;
  if (t >= B.glitchEnd) return 0;
  return FLICKER[Math.floor(prog(t, B.glitch, B.glitchEnd) * FLICKER.length)] ?? 0;
}
/** The painted line: painted up from the deck's near edge under "a third"; still there in October. */
const paintAt = (t: number) => (t < S.rule || t >= S.title ? 0 : t >= S.glow ? 1 : easeInOut(prog(t, PAINT[0], PAINT[1])));
/** The deck's lanes: three until July 29; on "got wider" the new two slide out, overshoot a hair and lock. */
function lanesAt(t: number): number {
  if (t < S.wider) return 3;
  if (t >= S.rule) return 5;
  if (t < SLIDE[1]) return 3 + 2.08 * easeInOut(prog(t, SLIDE[0], SLIDE[1]));
  return 5.08 - 0.08 * easeOut(prog(t, SLIDE[1], LOCK));
}

// --- The canyon --------------------------------------------------------------------------------------------------------

interface Placed {
  y: number;
  draw: () => void;
}
const BODIES = ['#d9645a', '#4fa69a', '#5b7fd6', '#8a6fd1', '#d8d2c4', '#6c7896', '#e07a9a', '#47a3c9'];
const bodyOf = (id: number) => BODIES[Math.floor(hash(id * 5.3 + 11) * BODIES.length)];
const driverOf = (id: number) => SKINS[Math.floor(hash(id * 2.9 + 5) * SKINS.length)];

function drawVehicle(g: G, kind: Kind, id: number, x: number, y: number, t: number, s: Wd.Canyon, fr: Wd.Frame): void {
  if (kind === 'van') return Wd.drawDollarVan(g, x, y, CAR_S, s, fr, driverOf(id));
  if (kind === 'crate') return Wd.drawCrate(g, x, y, CAR_S, s, fr);
  if (kind === 'bot') {
    Wd.drawBot(g, x, y, CAR_S, { lights: 0, blink: 0.5 + 0.5 * Math.sin(t * 5 + id), speed: 0 }, s);
    return Wd.drawHeadlamp(g, x + 34 * CAR_S, y - 20 * CAR_S, CAR_S, s.lit);
  }
  // The car's own lamp without its cream bloom, warmed over by an amber one.
  Wd.drawCar(g, x, y, CAR_S, { color: bodyOf(id), driver: driverOf(id), lights: 0, look: 0.4, speed: 0 }, s);
  Wd.drawHeadlamp(g, x + 34 * CAR_S, y - 20 * CAR_S, CAR_S, s.lit);
}

function drawCanyon(g: G, plan: Plan, t: number, s: Wd.Canyon, sh: Shot, covers: readonly Cover[]): void {
  const fr = frameOf(sh, covers);
  const [x0, x1] = [fr.x0 - 8, fr.x1 + 8];
  const bare = bareBelow(sh);
  const seg = segAt(plan, t);
  const lanes = lanesAt(t);
  Wd.drawSky(g, s, t, x0, x1);
  Wd.drawMesas(g, s, x0, x1);
  Wd.drawWall(g, s, x0, x1);
  Wd.drawHuts(g, s, (h) => hutPower(h, t), x0, x1);
  Wd.drawWires(g, s, x0, x1);
  Wd.drawLand(g, s, x0, x1, bare);
  Wd.drawHaze(g, s, x0, x1);
  Wd.drawBridge(g, s, x0, x1);
  Wd.drawDeck(g, s, x0, x1, lanes);
  // Western Union's mint stands at the near end from May.
  if (t >= S.union && x0 < Wd.MINT.x1 + 6 && x1 > Wd.MINT.x0 - 6) Wd.drawMint(g, s, pressAt(t), fr);
  const fl = flashes(seg, t);
  Wd.drawBooths(g, s, t, (k) => lampOn(k, t), (k) => fl[k] * lampOn(k, t), x0, x1, paintAt(t), 5);
  Wd.drawForeground(g, s, x0, x1, lanes, bare);

  // The traffic, far lane first, its headlights on the road under it; each ring's far half under its vehicle and its
  // near half over it.
  const lw = clamp(5.5 / sh.zoom, 2, 3.5);
  const items: Placed[] = [];
  const place = (kind: Kind, id: number, x: number, y: number, ring: Wd.RingLook | null) => {
    if (kind !== 'crate') Wd.drawBeam(g, s, x, y, CAR_S, kind === 'van' ? 'van' : 'car');
    items.push({
      y,
      draw: () => {
        if (ring) Wd.drawRing(g, x, y, HALF[kind], ring, 'back', lw);
        drawVehicle(g, kind, id, x, y, t, s, fr);
        if (ring) Wd.drawRing(g, x, y, HALF[kind], ring, 'front', lw);
      },
    });
  };
  if (seg) {
    for (const v of seg.vehicles) {
      const x = xOf(seg, v, t);
      if (x < x0 - 40 || x > x1 + 40) continue;
      place(v.kind, v.id, x, Wd.laneY(laneOf(v, t)), ringLook(v.ring, t));
    }
  }
  for (const ts of stampsAt(t)) {
    if (t < ts) continue;
    const p = crateAt(ts, t);
    if (p.x < x0 - 30 || p.x > x1 + 30) continue;
    place('crate', Math.round(ts * 100), p.x, p.y, ringLook(crateRing(ts), t));
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
}

/** July: the whole view from the tower, the traffic on its three lanes, the booths' wave running toward the camera. */
function drawTowerShot(g: G, plan: Plan, t: number, covers: readonly Cover[]): void {
  const X = (c: TowerCar, tt: number) => c.slot + V * (tt - S.week);
  const traffic: Wd.TowerVehicle[] = plan.tower.map((c) => ({ X: X(c, t), lane: c.lane, kind: c.kind, paint: bodyOf(c.id), seed: c.id }));
  const fl = waveFlashes(t, (b) => plan.tower.filter((c) => c.lane === 0).map((c) => [X(c, b - BEAT), X(c, b)] as const));
  const frame: Wd.Frame = { x0: 0, x1: W, y0: 0, y1: H, zoom: 1, shields: covers };
  Wd.drawTowerView(g, PALETTE[LIGHT.haze], towerCam(t), traffic, () => 1, (k) => fl[k], frame);
}

// --- The coast, where it began ---------------------------------------------------------------------------------------------

const COAST = So.mileAt(So.EP6_TOWER.light);
/** Ep 7's coast on an October afternoon: Ep 1's clock tower beside the five lanes, its stamp arm out until "no longer
 *  needed", then folded; then the wide from the road beyond the gantry, the tower and the gantry in one frame, the BETA
 *  plaque small on its beam. The board stays out of frame in both. */
function drawCoast(g: G, plan: Plan, t: number): void {
  const last = t >= S.beta;
  const view = last ? So.EP6_LAST : So.EP6_TOWER;
  const traffic: So.Vehicle[] = [];
  for (const c of plan.coast) {
    const z = coastZ(c, t);
    const away = So.LANE_DIR[c.lane] < 0;
    const show = last ? (away ? coastZ(c, S.beta) <= view.near : coastZ(c, TITLE_AT) <= view.near) : !away || coastZ(c, S.title) <= view.near;
    if (show && z < view.camera.z) traffic.push({ kind: c.kind, lane: c.lane, z, color: c.color, driver: c.driver });
  }
  So.drawBackdrop(g, COAST, view.camera);
  So.drawStreet(g, COAST, view.camera, {
    board: { count: plan.daysWithoutStop },
    plaque: { swing: 0.05 * Math.sin(t * 1.4) + 0.02 * Math.sin(t * 3.1) },
    traffic,
    arm: last ? 0 : 1 - prog(t, FOLD[0], FOLD[1]),
    t,
  });
}

// --- The news and the date ------------------------------------------------------------------------------------------------

/** Western Union's alert: a digital dollar, a green coin with a cream $. */
function dollarAvatar(g: G, cx: number, cy: number, r: number): void {
  g.fillStyle = '#3fb860';
  g.beginPath();
  g.arc(cx, cy, r * 0.62, 0, TAU);
  g.fill();
  g.fillStyle = '#fff3df';
  g.font = `900 ${Math.round(r * 0.8)}px ${T.FONT}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('$', cx, cy + r * 0.04);
}
/** The routing fault's: a hut on the rim, its windows dark. */
function hutAvatar(g: G, cx: number, cy: number, r: number): void {
  g.fillStyle = '#5e4a66';
  g.fillRect(cx - r * 0.55, cy - r * 0.22, r * 1.1, r * 0.52);
  g.fillStyle = '#3d2f48';
  g.fillRect(cx - r * 0.62, cy - r * 0.32, r * 1.24, r * 0.12);
  g.fillStyle = '#1a1430';
  for (let k = 0; k < 4; k++) g.fillRect(cx - r * 0.45 + k * r * 0.25, cy - r * 0.1, r * 0.15, r * 0.24);
  g.fillStyle = '#4c2a3a';
  g.fillRect(cx - r, cy + r * 0.3, r * 2, r * 0.7);
}
/** Alpenglow's: a peak lit rose at dusk. */
function peakAvatar(g: G, cx: number, cy: number, r: number): void {
  g.fillStyle = '#563862';
  g.beginPath();
  g.moveTo(cx - r, cy + r * 0.55);
  g.lineTo(cx - r * 0.1, cy - r * 0.45);
  g.lineTo(cx + r, cy + r * 0.55);
  g.closePath();
  g.fill();
  g.fillStyle = '#ff9eb0';
  g.beginPath();
  g.moveTo(cx - r * 0.38, cy - r * 0.13);
  g.lineTo(cx - r * 0.1, cy - r * 0.45);
  g.lineTo(cx + r * 0.2, cy - r * 0.1);
  g.closePath();
  g.fill();
}
/** The fault's alert lands on "29%", once the hut is out of shot, and is gone before the lamps relight. */
const NOTICES: Notice[] = [
  { at: B.western, until: S.week - 0.45, title: 'Western Union', body: 'Its stablecoin, USDPT, goes live on Solana', date: T.fmtDate(NEWS.westernUnion), avatar: dollarAvatar },
  { at: B.pct, until: lastWord('miss'), title: 'Solana', body: 'A routing fault at one host takes validators offline', date: T.fmtDate(NEWS.glitch), avatar: hutAvatar },
  { at: B.alpenglow, until: S.title - 0.4, title: 'Anza', body: 'Alpenglow replaces Solana’s consensus on mainnet', date: T.fmtDate(NEWS.alpenglow), avatar: peakAvatar },
];
if (lastWord('miss') + 0.3 >= RELIGHT) throw new Error('The fault’s alert would still be up as the lamps relight.');
/** A box laid over the stage, in stage px, and how opaque it is. */
interface Cover {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  a: number;
}
/** Where an alert card covers the stage at t, as history/notice.ts drops it in and lifts it out (its card at 310, 24,
 *  660 by 92; in over 0.35 s, out over 0.3 s). */
function cardAt(t: number): Cover | null {
  const n = NOTICES.find((m) => t >= m.at && t < m.until + 0.3);
  if (!n) return null;
  const drop = easeOut(prog(t, n.at, n.at + 0.35));
  const leave = prog(t, n.until, n.until + 0.3);
  const y = 24 + lerp(-110, 0, drop) - 40 * leave * leave;
  return { x0: 310, y0: y, x1: 970, y1: y + 92, a: Math.min(clamp(drop * 3), 1 - leave) };
}
/** The series mark's fade in after the opener and out under the title. */
const markAlpha = (t: number) => easeOut(prog(t, OPENER_END, OPENER_END + 0.6)) * (1 - prog(t, TITLE_AT, TITLE_AT + 0.6));
/** The corner the series mark (18 px at 52, 56) and the date chip (22 px at 52, 88) sit in. */
const CORNER = { x0: 0, y0: 0, x1: 300, y1: 100 } as const;

function chip(t: number): { text: string; a: number } | null {
  if (t < OPENER_END || t >= TITLE_AT) return null;
  const a = easeOut(prog(t, OPENER_END, OPENER_END + 0.5)) * (1 - prog(t, TITLE_AT - 0.3, TITLE_AT));
  let text = CHIPS[0][1];
  for (const [from, label] of CHIPS) if (t >= from) text = label;
  return { text, a };
}

// --- The end card --------------------------------------------------------------------------------------------------------

const END_LIGHT = PALETTE[LIGHT.night];
/** Under the title: one of the booths, its guard at the window and its lamp lit, flashing once. */
function endCardStage(g: G, t: number): void {
  const a = easeOut(prog(t, TITLE_AT + 0.8, TITLE_AT + 1.4));
  if (a <= 0.01) return;
  const k = 11;
  const bx = BOOTHS[k];
  g.save();
  g.globalAlpha *= a;
  g.translate(640, 604);
  g.scale(2.3, 2.3);
  g.translate(-bx, -Wd.DECK.rail);
  g.beginPath();
  g.rect(bx - 20, Wd.LAMP.y - 40, 40, Wd.DECK.rail - Wd.LAMP.y + 44);
  g.clip();
  Wd.drawBooths(g, END_LIGHT, t, () => 1, () => flashCurve(t - (TITLE_AT + 1.7)), bx - 1, bx + 1, 0);
  g.restore();
}

// --- The frame -------------------------------------------------------------------------------------------------------------

export function drawFrame(g: G, plan: Plan, t: number, state: FrameState): void {
  const card = cardAt(t);
  const covers: Cover[] = [{ ...CORNER, a: markAlpha(t) }, ...(card ? [card] : [])];
  if (t >= S.week && t < S.wider) drawTowerShot(g, plan, t, covers);
  else if (t < S.title) {
    const sh = shotAt(t);
    const s = lightAt(t);
    withShot(g, sh, () => drawCanyon(g, plan, t, s, sh, covers));
  } else if (t < TITLE_AT) drawCoast(g, plan, t);
  T.drawVignette(g);
  T.drawHud();
  // The series map opens the film, pushing in on this episode's stretch of the road as the hook comes up under it.
  if (t < OPENER_END) {
    const oa = 1 - prog(t, OPENER_END - 0.6, OPENER_END);
    drawOpener(g, t, 6, oa);
    g.save();
    g.globalAlpha = oa;
    T.drawVignette(g);
    g.restore();
  }
  drawNotices(g, NOTICES, t);
  const c = chip(t);
  if (c && c.a > 0.01) T.drawLabel(g, c.text, 52, 88, 22, c.a * 0.85, '#fff6e6', 'left', 800);
  // A hard cut to the end card.
  T.veil(g, t >= TITLE_AT ? 1 : 0);
  endCardStage(g, t);
  T.drawEndCard(g, t, TITLE_AT, 'BUSIEST EVER', `Next · Ep ${NEXT.number}: ${NEXT.title}`, `Data: CoinGecko, Blockworks, Solana Compass · News: The Block, Decrypt, Cointelegraph`);
  T.drawCaption(g, CAPTIONS, t, CUTS);
  T.drawSeriesMark(g, 'SOLANA STORIES · EP 6', markAlpha(t));
  drawGrain(g, t, state, W, H);
}

// --- Sound ------------------------------------------------------------------------------------------------------------
//
// A major at 100 bpm, its harmony one table for the engine's pad (one chord an act: narratedScore, with no marimba, no
// pulse and no stops) and the band (band.ts: the guitars, the hand percussion and the celesta). The near miss holds Esus4
// through the dark run, unresolved, and resolves to A on the relay clack that relights the lamps. Ep 1's clock ticks
// softly on every beat until "Alpenglow" (the cues), and the frame drum is the cues' click on beats one and three.

const P = {
  E2: 82.41, Fs2: 92.5, A2: 110, B2: 123.47, Cs3: 138.59, D3: 146.83, E3: 164.81, Fs3: 185, Gs3: 207.65, A3: 220, B3: 246.94,
  Cs4: 277.18, D4: 293.66, E4: 329.63, Fs4: 369.99, Gs4: 415.3, A4: 440,
};
/** The harmony: where each chord comes in, its pad voicing (narratedScore) and its guitar voicing, low to high (band.ts). */
export const HARMONY: readonly { at: number; name: string; pad: readonly number[]; guitar: readonly number[] }[] = [
  { at: 0, name: 'A', pad: [P.A2, P.E3, P.A3, P.Cs4], guitar: [P.A2, P.E3, P.A3, P.Cs4, P.E4] },
  { at: S.union, name: 'Dmaj7', pad: [P.D3, P.Fs3, P.A3, P.Cs4], guitar: [P.D3, P.A3, P.Cs4, P.Fs4, P.A4] },
  { at: S.week, name: 'E', pad: [P.E3, P.B3, P.E4, P.Gs4], guitar: [P.E2, P.B2, P.E3, P.Gs3, P.B3] },
  { at: S.wider, name: 'A', pad: [P.A2, P.E3, P.Cs4, P.E4], guitar: [P.A2, P.E3, P.A3, P.Cs4, P.E4] },
  { at: S.rule, name: 'F#m', pad: [P.Fs2, P.Cs3, P.Fs3, P.A3], guitar: [P.Fs2, P.Cs3, P.Fs3, P.A3, P.Cs4] },
  { at: S.miss, name: 'D', pad: [P.D3, P.A3, P.D4, P.Fs4], guitar: [P.D3, P.A3, P.D4, P.Fs4, P.A4] },
  { at: LAMPS_OUT, name: 'Esus4', pad: [P.E3, P.A3, P.B3, P.E4], guitar: [P.E2, P.B2, P.E3, P.A3, P.B3] },
  { at: RELIGHT, name: 'A', pad: [P.A2, P.E3, P.A3, P.Cs4], guitar: [P.A2, P.E3, P.A3, P.Cs4, P.E4] },
  { at: S.glow, name: 'Bm7', pad: [P.B2, P.Fs3, P.A3, P.D4], guitar: [P.B2, P.Fs3, P.A3, P.D4, P.Fs4] },
  { at: B.alpenglow, name: 'Dmaj7', pad: [P.D3, P.A3, P.Cs4, P.Fs4], guitar: [P.D3, P.A3, P.Cs4, P.Fs4, P.A4] },
  { at: S.title, name: 'A', pad: [P.A2, P.E3, P.A3, P.Cs4], guitar: [P.A2, P.E3, P.A3, P.Cs4, P.E4] },
  { at: S.beta, name: 'D', pad: [P.D3, P.A3, P.D4, P.Fs4], guitar: [P.D3, P.A3, P.D4, P.Fs4, P.A4] },
];
/** The pad's acts and chords, from the harmony. */
export const SCORE_ACTS: FilmAct[] = HARMONY.map((h) => ({ start: h.at, title: h.name }));
export const CHORDS = HARMONY.map((h) => h.pad);
/** When the band's layers come and go (band.ts): the guitar and drum from the first bar; a second guitar and a shaker
 *  from July; a hand drum from July 29; the celesta from "Alpenglow" until the coast; at the coast's last shot the
 *  percussion and second guitar stop, the first guitar thins to quarters and stops before "beta", where one celesta
 *  note hangs into the title. */
export const BAND = {
  from: GRID0,
  summer: S.week,
  wider: S.wider,
  alpenglow: B.alpenglow,
  flashes: S.title,
  last: S.beta,
  beta: B.beta,
  end: TITLE_AT,
} as const;

export function buildCues(plan: Plan): Cue[] {
  const c: Cue[] = [];
  const cue = (t: number, kind: Cue['kind'], level = 1, note = 0) => c.push({ t, kind, level, note });
  // The map opens the film.
  cue(0.1, 'shimmer', 0.35);
  cue(1.1, 'chime', 0.35, 0);
  // Ep 1's clock, soft and low, on every beat while the booths pass each trip along; it drops out on "Alpenglow".
  for (let k = 0; GRID0 + k * BEAT < B.alpenglow - 0.01; k++) cue(GRID0 + k * BEAT, 'clock', 0.42, k);
  // The frame drum on beats one and three, steady through the near miss, until the coast's last shot.
  for (let k = 0; GRID0 + 2 * k * BEAT < S.beta - 0.05; k++) cue(GRID0 + 2 * k * BEAT, 'click', k % 2 === 0 ? 0.11 : 0.08);
  for (const tt of [S.union, S.week, S.wider, S.rule, S.glow, S.title]) cue(tt, 'whoosh', 0.08);
  // May: the press, close on each stamp in the first shot, far off after.
  for (let ts = STAMP0; ts < UNION_CUT; ts += BEAT) cue(ts, 'click', 0.22);
  for (let ts = STAMP0 + 2 * BEAT * Math.ceil((UNION_CUT - STAMP0) / (2 * BEAT)); ts < S.week; ts += 2 * BEAT) cue(ts, 'click', 0.06);
  // July 29: the new lanes sliding out from under the deck and locking.
  cue(SLIDE[0], 'whoosh', 0.12);
  cue(SLIDE[1], 'click', 0.3);
  // The near miss: the hut's power flickering out, the seven lamps' one relay out, and their one relay back.
  for (let i = 1; i < FLICKER.length; i += 2) cue(B.glitch + (i * (B.glitchEnd - B.glitch)) / FLICKER.length, 'click', 0.07);
  cue(LAMPS_OUT, 'click', 0.45);
  cue(LAMPS_OUT + 0.02, 'boom', 0.14);
  cue(RELIGHT, 'click', 0.5);
  // The alerts' soft two-note chime (Alpenglow's after the celesta's first arpeggio).
  for (const n of NOTICES) {
    const tt = n.at + (n.at === B.alpenglow ? 0.4 : 0);
    cue(tt, 'chime', 0.3, 1);
    cue(tt + 0.12, 'chime', 0.3, 2);
  }
  // The title.
  cue(TITLE_AT, 'shimmer', 0.5);
  cue(TITLE_AT + 0.2, 'chime', 0.7, 0);
  void plan;
  return c.sort((a, b) => a.t - b.t);
}
