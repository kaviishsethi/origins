// Solana Stories Ep 6, Busiest Ever: the narrated film.
//
// One idea: in 2026 Solana's road carried the most it ever had, came within a few points of losing its guards'
// agreement at its busiest, and by October no longer needed Ep 1's clock. Its world (world.ts) is a desert canyon the
// road crosses on a long suspension bridge, followed through 2026. One picture rule: the guards' booths along the
// railing flash as they vote on a trip, and once a trip is final a small turquoise ring closes round its vehicle (Ep 3
// owns ✓ and ✕): at the bridge's far end until October, mid-bridge after Alpenglow. Through the near miss's dark run the
// rings wait open, each a dim C with its gap toward the camera, and close in one wave as the lamps relight.
//
// Every count is from the story (story.ts): each scene's vehicles are its month's non-vote transactions, on one scale
// across the film (three lanes until July 29, five after), a share of them Ep 3's grey bot boxes for the failed trips the
// count includes. The news comes as three dated phone alerts. The film is cut to its narration (narration.ts, from
// tools/narrate): every scene, beat and hold is keyed to a word, so a new voicing re-times it. The close is Ep 7's world
// (stillOpen/world.ts) by day: Ep 1's clock tower folding its stamp arm away, then the BETA plaque on the gantry.

import { drawGrain } from '../../engine/assets.ts';
import { clamp, easeInOut, easeOut, hash, lerp, prog } from '../../engine/kit.ts';
import { line, type NarrationChunk } from '../../engine/narrated.ts';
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
/** The captions as voiced, but for the near miss's middle, split where the cut to the dark lamps falls: "a glitch at one
 *  hosting company" / "knocked out 29%:". */
const MISS_CHUNKS = ['a glitch at', 'one hosting company knocked out 29%:'];
const CAPTIONS: NarrationChunk[] = N.lines.flatMap((l) => {
  if (l.id !== 'miss') return l.chunks;
  const i = l.chunks.findIndex((c) => c.text === MISS_CHUNKS[0]);
  if (i < 0 || l.chunks[i + 1]?.text !== MISS_CHUNKS[1]) throw new Error('The near miss’s caption chunks have changed: re-split them.');
  const split = [
    { text: 'a glitch at one hosting company', start: l.chunks[i].start, end: wordEnd('miss', 'company') },
    { text: 'knocked out 29%:', start: word('miss', 'knocked'), end: l.chunks[i + 1].end },
  ];
  return [...l.chunks.slice(0, i), ...split, ...l.chunks.slice(i + 2)];
});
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
  and: word('wider', 'and'),
  grew: word('wider', 'grew'),
  third: word('rule', 'third'),
  went: word('rule', 'went'),
  missingEnd: wordEnd('rule', 'missing'),
  rest: word('rule', 'the', 1),
  glitch: word('miss', 'glitch'),
  glitchEnd: wordEnd('miss', 'glitch'),
  company: wordEnd('miss', 'company'),
  knocked: word('miss', 'knocked'),
  pct: word('miss', '29%'),
  alpenglow: word('glow', 'Alpenglow'),
  alpenglowEnd: wordEnd('glow', 'Alpenglow'),
  designed: word('glow', 'designed'),
  forty: word('glow', '40%'),
  no: word('title', 'no'),
  needed: wordEnd('title', 'needed'),
  beta: word('beta', 'beta'),
};

/** May: the mint's first stamp is on the beat after "Western", then one every other beat, on the frame drum. */
const STAMP0 = beatAfter(B.western);
const STAMP_STEP = 2 * BEAT;
/** July 29: on "got wider" the two new lanes slide out from under the deck's near edge, overshoot a little and lock;
 *  on "grew into it" the traffic spreads into them. The lamps stay idle through the whole scene: the packed lanes would
 *  flash nearly every booth on each beat, and the row's flash together is Alpenglow's alone. */
const SLIDE = [B.got, B.got + 0.7] as const;
const LOCK = SLIDE[1] + 0.15;
const FILL = B.grew - 0.3;
const QUIET_TO = S.rule;
/** The ring taught: under "and the traffic grew into it", on four beats from the first at its start, a full ring closes
 *  round a car mid-frame, in plain view, before the rule takes it away; the first and third round a car that keeps to the
 *  old lanes, so the ring reads as "final", not "used the new lane" (see buildWider). */
const TAUGHT = [0, 1, 2, 3].map((k) => beatAfter(B.and - 0.1) + k * BEAT);
/** The rule, a "But if…" (dated only "2026" in the corner): the line after the eighth booth paints on under "a third";
 *  on the beat in "went missing" the eight lamps up to it go out together (one relay), and from that beat no trip
 *  anywhere goes final. In the caption gap after it, a cut to the near miss's own framing (DARK: the tower, the eight
 *  dark lamps and the line), held, opening on the trips already final past the line, still wearing their rings as they
 *  drive out at the frame's right, while every car behind them crosses the line bare for the whole of "the rest
 *  couldn't agree on anything": the rings run out and none replace them (see buildAug). No ring is never; the dark run's
 *  dim C, a wait; a whole one, final. The cut back to the whole row finds the eight lit again and the rings closing; the
 *  near miss comes back to the same frame with seven dark. */
const PAINT = [B.third - 0.05, B.third + 0.45] as const;
const UP_TO_LINE = BOOTHS.filter((x) => x < Wd.LINE_X).length;
const RULE_OUT = beatAfter(B.went);
if (RULE_OUT >= B.missingEnd) throw new Error('The eight lamps would go out after "went missing".');
const RULE_CUT = (B.missingEnd + B.rest) / 2;
if (RULE_CUT < RULE_OUT + 0.4) throw new Error('The cut to the dark lamps must come after the eight lamps go out.');
const NEVER = [RULE_OUT, S.miss] as const;
/** The near miss: the rim hut flickers out on "glitch"; on the next beat the seven lamps it feeds go out together (one
 *  relay); in the caption gap after "hosting company" a cut to them and the line; on a bar line in the hold after "a
 *  third" they relight together and every open ring closes in one wave. */
const LAMPS_OUT = beatAfter(B.glitchEnd);
const MISS_CUT = (B.company + B.knocked) / 2;
const RELIGHT = GRID0 + BAR * Math.ceil((lastWord('miss') + 0.9 - GRID0) / BAR);
if (RELIGHT > S.glow - 1) throw new Error('The lamps would relight too late in the near miss’s hold.');
/** October: from "Alpenglow" the booths flash together every two beats; in the caption gap after it a cut to the near
 *  miss's framing moved three booths along the deck (PAST), dated only "2026" (nearly 40% is what Alpenglow was built to
 *  survive, not an event), where on "40%" (on the eighth nearest it) nine lamps go out together as the seven did, past
 *  the line, and the rings keep closing mid-frame on every flash, the first half a beat after the nine go dark (Anza's
 *  alert gone before they do). */
const PERIOD = 2 * BEAT;
const GLOW_CUT = (B.alpenglowEnd + B.designed) / 2;
const NINE_OUT = GRID0 + (BEAT / 2) * Math.round((B.forty - GRID0) / (BEAT / 2));
/** The close: Ep 1's stamp arm swings up and folds against the shaft on "no longer needed". */
const FOLD = [B.no, B.needed] as const;

const CHIPS: readonly (readonly [number, string])[] = [
  [0, 'FEB 2026'],
  [S.union, 'MAY 2026'],
  [S.week, 'JUL 2026'],
  [S.wider, 'JUL 29, 2026'],
  [S.rule, '2026'],
  [S.miss, 'AUG 12, 2026'],
  [S.glow, 'OCT 21, 2026'],
  [GLOW_CUT, '2026'],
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
// lands the corner's series mark and date (stage x 40..300, y 30..100) on plain sky or rock: nothing behind them or
// level with them (no mesa, rim, hut, wire, cable, hanger or tower), and nothing at their height within 100 px of the
// mark's end (x 375). It keeps the caption band (the bottom 90 px) clear of vehicles: the road sits above it, and the
// ground under it is left bare.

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
 *  sky over the mesas (the road's near edge just above the caption band, and the tall butte left out, which would cross
 *  it); from "digital" it eases out of the track into a push on the bridge's near end, level with the vans, and holds
 *  from "crossed", the corner on the rock left of the near tower's backstay. */
const HOOK_TRACK = { zoom: 1.42, y: 348.5, x0: 1040, x1: 300 } as const;
const HOOK_PUSH = [B.digital - 0.06, B.crossed] as const;
const HOOK_HOLD: Key = [2.6, 217, 500];
const HOOK_HELD: Key = [2.62, 216.5, 500];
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
/** May: tight on the mint at the bridge's near end all through, the corner on the rock beside it (no cut back to a wide,
 *  which would repeat the hook's framing). */
const MINT_SHOT: Key = [4, 70, 462];
const MINT_IN: Key = [4.06, 69.5, 462];
/** July 29, night: low and tight on the deck's near edge, the wall cropped so the deck from its railing down, its pale
 *  edge strip and the new lanes fill the lower half, the strip's foot just over the caption band once they lock;
 *  tracking right to left from the far tower to short of mid-span (the end frame shares about a third of the start's),
 *  kept to the stretch where the main cable hangs low enough to pass under the corner, which sits on the canyon wall
 *  above it, the wires left out (see wiresAt). */
const WIDER_TRACK = { zoom: 2.75, y: 469.5, x0: 930, x1: 630 } as const;
/** August 12: the whole row of booths, the huts and their dark wires, the corner on the sky above the buttes; and the
 *  dark lamps and the line pushed in from the first booth to two past the line, as far as the corner allows, on the
 *  rock left of the near tower (which stands 100 px past the mark's end), the hut out of shot above: the rule's eight
 *  dark held in it, and then the summer's seven from the same frame, so the two read side by side. */
const ROW: Key = [1.22, 675, 360];
const ROW_ON: Key = [1.235, 671, 360];
const DARK: Key = [2.1, 258.8, 456.4];
const DARK_ON: Key = [2.14, 257.8, 458.2];
/** October 21, from "designed": the near miss's tight framing moved three booths along the deck, the old line a third of
 *  the way across, so the dark run ends left of mid-frame and the rings keep closing round the middle (AGREE_X); the
 *  corner on the rock above the main cable, the wires left out. */
const PAST: Key = [2.0, 595, 434];
const PAST_ON: Key = [2.03, 590.3, 436];
/** October, dusk: both towers and the rim's alpenglow, pushing in slowly, the river below the frame, the corner on the
 *  sky above the tall butte. */
const GLOW: Key = [1.15, 660, 378];
const GLOW_IN: Key = [1.28, 660, 361];

function shotAt(t: number): Shot {
  if (t < S.union) return hookShot(t);
  if (t < S.week) return between(MINT_SHOT, MINT_IN, easeInOut(prog(t, S.union, S.week)));
  if (t < S.rule) return { zoom: WIDER_TRACK.zoom, focus: { x: lerp(WIDER_TRACK.x0, WIDER_TRACK.x1, prog(t, S.wider, S.rule)), y: WIDER_TRACK.y } };
  if (t < S.miss) return shotOf(t < RULE_CUT ? ROW : DARK);
  // The near miss's dark lamps and October's nine, each cut to in a caption gap.
  if (t < S.glow) return t < MISS_CUT ? between(ROW, ROW_ON, easeInOut(prog(t, S.miss, MISS_CUT))) : between(DARK, DARK_ON, easeInOut(prog(t, MISS_CUT, S.glow)));
  return t < GLOW_CUT ? between(GLOW, GLOW_IN, easeInOut(prog(t, S.glow, GLOW_CUT))) : between(PAST, PAST_ON, easeInOut(prog(t, GLOW_CUT, S.title)));
}
/** July: from the top of the bridge's east tower, looking down the deck, easing in until "a billion", then held. */
const TOWER_CAM = { X: 1134.56, Y: 180, Z: 49, hz: 120 } as const;
const towerCam = (t: number): Wd.TowerCam => ({ ...TOWER_CAM, f: lerp(760, 830, easeInOut(prog(t, S.week, B.billion))) });

/** Every cut, so no caption carries into the next shot. */
const CUTS = [S.union, S.week, S.wider, S.rule, RULE_CUT, S.miss, MISS_CUT, S.glow, GLOW_CUT, S.title, S.beta, TITLE_AT];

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
/** Where a trip goes final until Alpenglow (the bridge's far end); and after it, short of mid-bridge: each flash of the
 *  booths together closes the rings of the trips that passed AGREE_X since the last, a quarter-second later, all inside
 *  the middle third of October's framing along the deck (PAST_ON), just past its nine dark lamps; the first flash after
 *  they go dark comes within half a beat. */
const FINAL_X = 1118;
const AGREE_X = 497;
{
  const [l, r] = [PAST_ON[1] - W / 6 / PAST_ON[0], PAST_ON[1] + W / 6 / PAST_ON[0]];
  const ring = Wd.HALF.van + 8;
  if (AGREE_X + 0.25 * V - ring < l || AGREE_X + (0.25 + PERIOD) * V + ring > r) throw new Error('October’s rings would close outside the middle third of the framing along the deck.');
  const flash = B.alpenglow + PERIOD * Math.ceil((NINE_OUT - B.alpenglow) / PERIOD + 1e-6);
  if (flash - NINE_OUT > BEAT / 2 + 0.01) throw new Error('October’s rings would pause after the nine lamps go dark.');
}
/** The dark run's traffic, down to VS; and the seven dark lamps' stretch of the bridge, up to the seventh, whose cars'
 *  rings wait open: slow enough, and short enough, that every C the dark framing sees stays in it until it closes. */
const VS = 10;
const PEND_X = [BRIDGE.x0, BOOTHS[6]] as const;
/** The wave that closes the open rings as the lamps relight, left to right over the dark run's frame. */
const WAVE = 0.45;
const WAVE_X = DARK_ON[1] + W / 2 / DARK_ON[0];

type Kind = 'car' | 'van' | 'bot' | 'crate';
const HALF: Record<Kind, number> = { car: Wd.HALF.car, bot: Wd.HALF.car, van: Wd.HALF.van, crate: Wd.HALF.crate };
/** A ring's life: from when it starts drawing until it closes (`half`: it waits open, a C, until `close`),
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

/** The road's distance with the dark run in it: V until the lamps go out, easing down to VS over half a second, VS
 *  until the relight's wave has closed every C, easing back to V over a second and a half, so the Cs nearest the frame's
 *  right edge, which close last, close inside it. */
function augDist(t: number): number {
  const ramp = (a: number, d: number, v0: number, v1: number, x: number) => {
    const u = clamp((x - a) / d);
    return v0 * d * u + (v1 - v0) * d * (u ** 3 - u ** 4 / 2);
  };
  const [A, DOWN, R, UP] = [LAMPS_OUT, 0.5, RELIGHT + 0.05 + WAVE + 0.4, 1.5];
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
 *  boxes for the failed trips, spread evenly down each lane (a golden-ratio sequence over the ids, which run along a
 *  lane) so that even a close shot's handful shows about the share. */
function kindOf(id: number, vans: number, crates: number, bots: number): Kind {
  const h = hash(id * 4.13 + 0.5);
  if (h < vans) return 'van';
  if (h < vans + crates) return 'crate';
  const g = (id * 0.6180339887 + 0.137) % 1;
  return g < bots ? 'bot' : 'car';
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

/** A whole ring closing at c (drawn over the 0.3 s before, fading after a while). */
const ringAt = (c: number): Ring => ({ from: c - 0.3, close: c, sweep: 0.3, half: false, breathe: false, stays: false, until: c + 1.6 });
/** The ring a trip gets on reaching the far end, on the beat it arrives at. */
const farRing = (arrive: number) => ringAt(beatAfter(arrive));

/** February: the vans come in among the cars, and from just before "650" a platoon of them fills every lane, its front
 *  past the right edge of the near end's frame as the camera holds on "crossed". */
const HOOK_FRONT = HOOK_HOLD[1] + W / 2 / HOOK_HOLD[0] + Wd.HALF.van + 8 - V * B.crossed;
function buildHook(story: Story, next: () => number): Segment {
  const base = { t0: 0, t1: S.union, dist: (t: number) => V * t };
  const vs = lanesOf(base, [0, 1, 2], () => gapOf(story.counts.feb, 3), next, (n, slot) => kindOf(n, slot < HOOK_FRONT ? 0.85 : 0.22, 0, story.botShare));
  for (const v of vs) v.ring = farRing(base.t0 + (FINAL_X - v.slot) / V);
  return segment('hook', base.t0, base.t1, base.dist, vs);
}

/** May, all of it tight on the mint: from the first beat after "Western" it stamps a crate every other beat; each sits
 *  under the ram a moment, rolls out of the bay into the far lane and drives across. Close in, the road's own speed would
 *  carry each crate out of the shot in about a second, so May's road runs at half of it (MAY_V) and every crate stays in
 *  shot for about three, under a whole phrase. Only crates drive the far lane in May; the other two carry the rest of
 *  May's count. */
const MAY_V = V / 2;
const BAY_X = (Wd.MINT.bay.x0 + Wd.MINT.bay.x1) / 2;
const OUT_X = BAY_X + 30;
const ROLL = { wait: 0.15, dur: 0.4 } as const;
function stampsAt(t: number): number[] {
  if (t < STAMP0 || t >= S.week) return [];
  const out: number[] = [];
  for (let ts = STAMP0 + STAMP_STEP * Math.floor((t - STAMP0) / STAMP_STEP); ts >= STAMP0 - 1e-6; ts -= STAMP_STEP) {
    if (OUT_X + MAY_V * (t - ts - ROLL.wait - ROLL.dur) > X_OUT) break;
    out.push(ts);
  }
  return out;
}
function crateAt(ts: number, t: number): Pt {
  const u = (t - ts - ROLL.wait) / ROLL.dur;
  if (u <= 0) return { x: BAY_X, y: Wd.MINT.base };
  if (u < 1) return { x: hermite(BAY_X, OUT_X, 0, MAY_V * ROLL.dur, u), y: lerp(Wd.MINT.base, Wd.laneY(0), easeInOut(u)) };
  return { x: OUT_X + MAY_V * (t - ts - ROLL.wait - ROLL.dur), y: Wd.laneY(0) };
}
const crateRing = (ts: number) => farRing(ts + ROLL.wait + ROLL.dur + (FINAL_X - OUT_X) / MAY_V);
/** The ram, down onto each stamp and back up. */
function pressAt(t: number): number {
  if (t < STAMP0 - 0.15 || t >= S.week) return 0;
  const k = Math.round((t - STAMP0) / STAMP_STEP);
  let p = 0;
  for (const kk of [k - 1, k, k + 1]) {
    if (kk < 0) continue;
    const ts = STAMP0 + kk * STAMP_STEP;
    p = Math.max(p, prog(t, ts - 0.12, ts) * (1 - prog(t, ts + 0.05, ts + 0.3)));
  }
  return p;
}
function buildUnion(story: Story, next: () => number): Segment {
  const base = { t0: S.union, t1: S.week, dist: (t: number) => MAY_V * (t - S.union) };
  const crates = 1 / (STAMP_STEP * MAY_V);
  const gap = 2 / (3 / gapOf(story.counts.may, 3) - crates);
  // Nothing in the middle lane is ever alongside a crate, as it rolls out or drives off, so none seems to ride on a roof.
  const clear = (slot: number) => {
    for (let t = STAMP0; t < S.week; t += 0.04) {
      for (const ts of stampsAt(t)) if (Math.abs(slot + base.dist(t) - crateAt(ts, t).x) < HALF.car + HALF.crate + 8) return false;
    }
    return true;
  };
  const vs = lanesOf(base, [1, 2], () => gap, next, (n) => kindOf(n, 0, 0, story.botShare), (L, slot) => L !== 1 || clear(slot));
  for (const v of vs) v.ring = farRing(base.t0 + (FINAL_X - v.slot) / MAY_V);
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

/** Where in July 29's frame a taught ring closes (from its left edge, as a share of its width): left of the middle, so
 *  that from its start to its fade the ring, drifting right with the traffic against the track, stays mid-frame. */
const TAUGHT_AT = 0.39;
/** What covers vehicle v's ring from its start until its fade, for a ring closing at c: every vehicle overlapping its ring
 *  (which runs 8 past its ends) in its own lane or in front of it as far as a body reaches up to the ring's near edge: a
 *  lane for a car, two for a van. */
function ringCovers(seg: Segment, v: Vehicle, c: number): Vehicle[] {
  const out = new Set<Vehicle>();
  for (let t = c - 0.3; t <= c + 1.1; t += 0.1) {
    const lane = laneOf(v, t);
    const x = xOf(seg, v, t);
    for (const o of seg.vehicles) {
      const dl = laneOf(o, t) - lane;
      if (o === v || dl <= -0.6 || dl >= (o.kind === 'van' ? 2.5 : 2)) continue;
      if (Math.abs(xOf(seg, o, t) - x) < HALF[v.kind] + 8 + HALF[o.kind]) out.add(o);
    }
  }
  return [...out];
}

/** July 29: three lanes at July's count until the traffic spreads into the new two on "grew into it"; from then the
 *  vehicles coming into the frame from its left edge come on five lanes at a count growing to August's, and some in
 *  the middle lane move over into the first new one. Its rings are taught here, and only these show: on each TAUGHT
 *  beat one closes round a car or van near TAUGHT_AT with nothing covering its ring. On the first and third it is one in
 *  the old lanes' far two (which never change lane), where the traffic runs nearly abreast, so the one or two at its side
 *  in front of it, never a car changing lane, are left off the road to clear the lesson; on the second and fourth, one
 *  moving into the new lane where there is one, in the lanes above the newest (whose rings would reach down to the
 *  caption band). */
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
  const seg = segment('wider', base.t0, base.t1, base.dist, vs);
  for (const v of seg.vehicles) v.ring = farRing(base.t0 + (FINAL_X - v.slot) / V);
  const taught = new Set<Vehicle>();
  for (const [k, c] of TAUGHT.entries()) {
    const old = k % 2 === 0;
    const [l0, r0] = viewAt(c);
    const at = lerp(l0, r0, TAUGHT_AT);
    let best: Vehicle | null = null;
    let cleared: Vehicle[] = [];
    let score = Infinity;
    for (const v of seg.vehicles) {
      if ((v.kind !== 'car' && v.kind !== 'van') || taught.has(v) || (old ? v.lane > 1 : laneOf(v, c) > 3.05)) continue;
      const d = Math.abs(xOf(seg, v, c) - at) - (!old && v.to === 3 ? 30 : 0);
      if (d > 90) continue;
      const covers = ringCovers(seg, v, c);
      if (old ? covers.length > 2 || covers.some((o) => taught.has(o) || o.to !== undefined) : covers.length) continue;
      const sc = d + 45 * covers.length;
      if (sc >= score) continue;
      best = v;
      cleared = covers;
      score = sc;
    }
    if (!best) throw new Error(`No clear ${old ? 'car in the old lanes' : 'car'} mid-frame for July 29's taught ring at ${c.toFixed(2)} s.`);
    best.ring = ringAt(c);
    taught.add(best);
    seg.vehicles = seg.vehicles.filter((o) => !cleared.includes(o));
    seg.far = seg.far.filter((o) => !cleared.includes(o));
  }
  // The taught rings are the shot's only ones: the far end's, at the frame's right edge as the track leaves it, would be
  // specks beside the lesson.
  const seen = (v: Vehicle, r: Ring) => {
    for (let t = Math.max(r.from, base.t0); t < Math.min(r.until, base.t1); t += 0.05) {
      const [vl, vr] = viewAt(t);
      if (Math.abs(xOf(seg, v, t) - (vl + vr) / 2) < (vr - vl) / 2 + HALF[v.kind] + 8) return true;
    }
    return false;
  };
  for (const v of seg.vehicles) if (v.ring && !taught.has(v) && seen(v, v.ring)) v.ring = null;
  return seg;
}

/** August 12, the rule and the near miss on one road at August's count, as dense in the near miss as in the rule (only
 *  the lamps and the rings change between them); the dark run slows everything (augDist). Rings: at the far end, on the beat; none for a trip whose beat
 *  there is the one the rule's eight lamps go out on or later, until the cut back, but the trips past the line as the
 *  rule cuts to the dark lamps wear whole ones, final already, until they drive out of that frame; through the dark run,
 *  every vehicle on the dark lamps' stretch, or coming onto it, waits open and dim until the wave at the relight (none
 *  leaves the frame before it). */
function buildAug(story: Story, next: () => number): Segment {
  const base = { t0: S.rule, t1: S.glow, dist: augDist };
  const vs = lanesOf(base, [0, 1, 2, 3, 4], () => gapOf(story.counts.aug, 5), next, (n) => kindOf(n, 0.12, 0.04, story.botShare));
  const seg = segment('aug', base.t0, base.t1, base.dist, vs);
  const waveEnd = RELIGHT + 0.05 + WAVE;
  for (const v of seg.vehicles) {
    const arrive = timeAt(seg, v.slot, FINAL_X);
    const xOut = xOf(seg, v, LAMPS_OUT);
    const onto = timeAt(seg, v.slot, PEND_X[0]);
    const pend = xOut >= PEND_X[0] && xOut <= PEND_X[1] ? LAMPS_OUT + 0.25 : onto > LAMPS_OUT && onto < RELIGHT - 0.4 ? onto : Infinity;
    if (pend < Infinity) {
      const close = RELIGHT + 0.05 + WAVE * clamp((xOf(seg, v, RELIGHT) - PEND_X[0]) / (WAVE_X - PEND_X[0]));
      v.ring = { from: pend, close, sweep: 0.4, half: true, breathe: true, stays: false, until: close + 1.8 };
    } else if (beatAfter(arrive) > NEVER[0] - 0.01 && arrive < NEVER[1]) {
      v.ring = null;
    } else if (arrive >= LAMPS_OUT && arrive < waveEnd) {
      v.ring = { from: waveEnd - 0.3, close: waveEnd, sweep: 0.3, half: false, breathe: false, stays: false, until: waveEnd + 1.6 };
    } else v.ring = farRing(arrive);
  }
  // The rule's run-out: in the dark lamps' frame from the cut, each trip past the line wears its whole ring until the
  // ring leaves the frame's right edge (the road at V until the near miss). The lanes run nearly abreast, and their kinds
  // with them, so the run-out could be all bots: past the road's share of them, each (the last first) trades kinds with
  // the nearest car behind it in its lane, which keeps the share on the road.
  const right = DARK[1] + W / 2 / DARK[0];
  const runOut: Vehicle[] = [];
  for (const v of seg.vehicles) {
    const x = xOf(seg, v, RULE_CUT);
    const reach = HALF[v.kind] + 8;
    if (x < Wd.LINE_X || x - reach >= right) continue;
    v.ring = { from: RULE_CUT, close: RULE_CUT, sweep: 0, half: false, breathe: false, stays: true, until: RULE_CUT + (right + reach - x) / V };
    runOut.push(v);
  }
  const bots = runOut.filter((v) => v.kind === 'bot').sort((a, b) => a.slot - b.slot);
  let excess = bots.length - Math.floor(story.botShare * runOut.length);
  for (const b of bots) {
    if (excess <= 0) break;
    const car = seg.vehicles.filter((o) => o.lane === b.lane && o.kind === 'car' && o.slot < b.slot && !runOut.includes(o)).sort((p, q) => q.slot - p.slot)[0];
    if (!car) continue;
    b.kind = 'car';
    car.kind = 'bot';
    excess--;
  }
  return seg;
}

/** October: before Alpenglow the far end's rings, fading; from "Alpenglow" each vehicle past AGREE_X gets its ring on
 *  the next flash of the booths together, and keeps it. The ninth dark lamp is the whole proof that the dark run reaches
 *  past the line, so from just before "40%" to the cut no van in the far lane, whose box would cover a booth's window,
 *  passes under the line or the ninth booth: any there is a car instead, which stays below the window. */
function buildGlow(story: Story, next: () => number): Segment {
  const base = { t0: S.glow, t1: S.title, dist: (t: number) => V * (t - S.glow) };
  const vs = lanesOf(base, [0, 1, 2, 3, 4], () => gapOf(story.counts.oct, 5), next, (n) => kindOf(n, 0.12, 0.04, story.botShare));
  const [clearL, clearR] = [Wd.LINE_X - 8, BOOTHS[8] + Wd.BOOTH.w / 2 + 4];
  for (const v of vs) {
    if (v.lane !== 0 || v.kind !== 'van') continue;
    if (v.slot + base.dist(S.title) + HALF.van > clearL && v.slot + base.dist(NINE_OUT - 0.4) - HALF.van < clearR) v.kind = 'car';
  }
  for (const v of vs) {
    const far = farRing(base.t0 + (FINAL_X - v.slot) / V);
    if (far.close < B.alpenglow) {
      v.ring = far;
      continue;
    }
    const cross = base.t0 + (AGREE_X - v.slot) / V;
    const f = B.alpenglow + PERIOD * Math.max(0, Math.ceil((cross - B.alpenglow) / PERIOD - 1e-6));
    v.ring = { from: f, close: f + 0.25, sweep: 0.25, half: false, breathe: false, stays: true, until: Infinity };
  }
  return segment('glow', base.t0, base.t1, base.dist, vs);
}

/** How much of an open ring its C draws: all but a quarter of the ring, the gap centred below the vehicle on the side
 *  nearest the camera (world.ts drawRing), its cut ends out past the wheels of a car, a van or a crate, so both show
 *  clear of them on a phone (a short notch sat behind the wheels and read as a full ring), and well short of the whole
 *  near side (which leaves two hooks). */
const OPEN = 0.75;
/** How bright a waiting C is (a closed ring is 1): dim, at a closed ring's stroke (world.ts drawRing), bright enough
 *  that the C and its gap read at phone size, still well short of a final ring. */
const WAITING = 0.45;
/** A ring's look at t, or none. An open one grows both ways into its C, waits dim, and on its close runs both ends round
 *  to meet in its gap as it brightens; one that closes as it starts is whole from the first. */
function ringLook(r: Ring | null, t: number): Wd.RingLook | null {
  if (!r || t < r.from || t >= r.until) return null;
  const fade = r.stays ? 1 : 1 - prog(t, r.close + 1.1, r.close + 1.6);
  if (!r.half) return { sweep: r.close <= r.from ? 1 : easeInOut(prog(t, r.from, r.close)), bright: 1, a: fade };
  if (t < r.close) {
    const a = r.breathe ? 0.84 + 0.14 * Math.sin((TAU * (t - r.from)) / (2 * BEAT)) : 0.9;
    return { sweep: OPEN * easeInOut(prog(t, r.from, r.from + 0.4)), bright: WAITING, a, open: true };
  }
  const u = prog(t, r.close, r.close + r.sweep);
  return { sweep: OPEN + (1 - OPEN) * easeInOut(u), bright: lerp(WAITING, 1, u), a: fade, open: true };
}

/** The tower's framing: the Ep 7 world builder's lower camera, at a 1.9 m eye 6.5 m nearer the median than EP6_TOWER,
 *  its horizon moved with it, so the arm out crosses open sky instead of melting into the tan city wall, on a lens wide
 *  enough to keep Ep 1's steep roof whole, its point 38 px under the frame's top. The road's vanishing point sits right
 *  of centre, as far as lets the second lane coming toward the camera still leave the frame by its left edge above the
 *  caption band, a van's shadow too (checked in buildCoast), with the city's roofs 16 px under the series mark's corner:
 *  the lane coming nearest then fills the lower left, and the median's pale wedge, which a camera this low beside it
 *  can't lose, sits under the caption instead. Written out whole, since EP6_TOWER is still being reworked. */
const TOWER_VIEW = { light: So.EP6_TOWER.light, camera: { x: -2.1, y: 1.9, z: -8, yaw: Math.PI, f: 470, cx: 680, hz: 455 } } as const;
/** The last framing: Ep 7's EP6_LAST brought up the road to 3.6 m short of the gantry, 1.75 m off the median's middle
 *  and up to 6.3 m, on a wide lens, still static, turned so the road's vanishing point sits near the centre: the packed
 *  lanes fill the lower half under the plaque, the city's bluff a wedge at the left. The gantry beam's plain face fills
 *  the top of the frame, its lower edge 16 px below the corner, so the series mark and date sit on steel; the BETA
 *  plaque hangs under it just left of the vanishing point, its word readable on a phone; Ep 1's tower stands whole right
 *  of it, its clock and folded arm in view, its roof's point 24 px under the beam. The point clears the beam only from
 *  under the line through it and the beam's far lower edge, which climbs 0.41 m a metre toward the camera: further back
 *  the beam comes down over the tower, and lower the beam's edge rises into the corner unless the horizon drops into the
 *  lanes. So this near, the beam's underside shows deep above the plaque. The board hangs 4.2 m from the plaque's edge,
 *  so with the plaque this near the middle and the board out of frame the gantry needs over 100 px a metre. A prototype
 *  of what EP6_LAST is asked to become; until it does, this film uses it in its place. */
const LAST_VIEW = { light: So.EP6_LAST.light, camera: { ...So.EP6_LAST.camera, x: -1.75, y: 6.3, z: 3.6, f: 452, cx: 700, hz: 389 } } as const;
/** The caption band's top on the stage: no vehicle, nor its shadow, comes below it. */
const BAND_TOP = 630;
/** The nearest a vehicle's end may come to a framing's camera (its z): its shadow, 0.25 m past that end, 4 px above the
 *  caption band. */
const nearEnd = (c: So.Camera) => c.z - ((c.f * c.y) / (BAND_TOP - 4 - c.hz) + 0.25);

/** Ep 7's coast road at the close, packed as the Alpenglow deck it cuts from and still moving. Each framing has its own
 *  traffic (no car shows in both, so each is set where its framing needs it): in each lane one vehicle after another,
 *  COAST_GAP (jittered) from one's end to the next's, a share of them Ep 3's bot boxes and, at the deck's share, the
 *  green vans of digital dollars (Ep 7's `union`). In the tower's framing the lanes running away from the camera, and
 *  the lane coming nearest it on the left, cross the bottom of the frame, so they crawl (TOWER_V[0]), those running
 *  away led from just above the caption band as the shot cuts in, the one coming toward it reaching there as the shot
 *  ends, so all three stay full down to near it; the two beyond leave the frame by its left edge, so they stream past
 *  (TOWER_V[1]). There the vans near the camera read: the nearer lane running away and the lane crawling toward the
 *  camera are each led by one, its $ big on its doors or its front, and in the nearer streaming lane each vehicle whose
 *  front passes READ_D from the camera is one, its $ on its front big enough to read there; the lane under the stamp
 *  carries only cars within UNDER_STAMP of the camera, since a van's box, or a bot box's flat roof, would rise into or
 *  touch the stamp hanging over it. In the last
 *  framing every lane crawls (LAST_V), those running away led from just above the band at the cut, those coming
 *  toward it reaching there at the title: a row along the band. A vehicle that would come too near a lamp post that
 *  reads (meetsPost), so the post would rise out of its roof or seem to stand on it, drops back a little until it
 *  clears (DROP_BACK), or else goes as a bot box, lower, and otherwise the lane has a gap there. */
type CoastKind = 'car' | 'bot' | 'union';
interface CoastCar {
  lane: number;
  /** The shot it shows in (0 the tower's, 1 the last), where its middle is along the road as that shot cuts in
   *  (metres) and its speed, its lane's way (m/s). */
  shot: 0 | 1;
  z0: number;
  v: number;
  kind: CoastKind;
  color: string;
  driver: string;
}
const TOWER_V = [0.2, 2] as const;
const LAST_V = 0.6;
const COAST_GAP = 1.6;
const READ_D = 9;
const UNDER_STAMP = 40;
/** Ep 7's SPEC for each kind (metres): its length, width and height. */
const COAST_SIZE: Record<CoastKind, { len: number; wide: number; tall: number }> = {
  car: { len: 3.6, wide: 2.0, tall: 2.45 },
  bot: { len: 3.7, wide: 1.9, tall: 2.15 },
  union: { len: 6.8, wide: 2.2, tall: 3.1 },
};
/** Whether vans coming toward a framing's camera in a lane leave the stage by its left edge above the caption band:
 *  where the band's top meets the road, a van's shadow in that lane is already off the stage. */
const leavesLeft = (c: So.Camera, lane: number) => c.cx + ((c.x - (So.laneX(lane) - COAST_SIZE.union.wide / 2 - 0.2)) * (BAND_TOP - c.hz)) / c.y < 0;
const VAN_SHARE = 0.12;
/** A lamp post reads from 2 px wide on the stage; one behind a vehicle keeps its foot 8 px clear of the vehicle's
 *  outline, so it neither rises out of the roof nor seems to stand on it. A vehicle too near one drops back up to 3 m. */
const POST_READS = 2;
/** A thinner post still shows from 1 px wide, a line rising from whatever it stands behind; under that it's a speck by
 *  the vanishing point. */
const POST_SHOWS = 1;
const POST_CLEAR = 8;
const DROP_BACK = 3;
/** Ep 7's street lamps (its LAMP_Z and LAMP_X, but none on the sea's verge within 50 m of the tower and none on the
 *  city's in the 20 m past the gantry), each a post 0.2 m wide up to 9.2 m. */
const POSTS = So.LAMP_Z.flatMap((z) => So.LAMP_X.filter((x) => (x > 0 ? z < 0 || z > 20 : Math.abs(z - So.TOWER.z) > 50)).map((x) => ({ x, z })));
/** Whether a lamp post reads on the stage in a framing: in front of the camera, `wide` px wide or more (POST_READS
 *  unless asked), its shaft on it. */
function postReads(c: So.Camera, p: { x: number; z: number }, wide = POST_READS): boolean {
  const foot = So.project(c, p.x, 0, p.z);
  const w = (0.2 * c.f) / foot.d;
  return foot.d > So.NEAR && w >= wide && foot.x + w / 2 > 0 && foot.x - w / 2 < W;
}
/** The street lamps each framing leaves out (Ep 7's `noLamps`). In the tower's: the city verge's that read there, which
 *  the lanes coming toward the camera would keep passing in front of, and the sea verge's six standing on the stage
 *  just behind the stamp, so it hangs against clear sky (as Ep 7's world builder measured them). In the last: any whose
 *  foot would stand in the caption band, and any that shows (POST_SHOWS) but is too thin for the traffic to keep clear
 *  of (under POST_READS): on that wide lens the city verge's second and third, whose feet the lanes coming toward the
 *  camera never leave. */
const TOWER_NO_LAMPS: readonly (readonly [number, number])[] = [
  ...POSTS.filter((p) => p.x > 0 && postReads(TOWER_VIEW.camera, p)).map((p) => [p.x, p.z] as const),
  ...[-255, -225, -195, -165, -135, -105].map((z) => [So.LAMP_X[0], z] as const),
];
const LAST_NO_LAMPS = POSTS.filter((p) => {
  const c = LAST_VIEW.camera;
  return postReads(c, p, POST_SHOWS) && (!postReads(c, p) || So.project(c, p.x, 0, p.z).y > BAND_TOP - 4);
}).map((p) => [p.x, p.z] as const);
const standing = (drop: readonly (readonly [number, number])[]) => POSTS.filter((p) => !drop.some(([x, z]) => x === p.x && z === p.z));
/** The convex outline of points on the stage, anticlockwise in the stage's numbers. */
function hullOf(ps: readonly Pt[]): Pt[] {
  const pts = [...ps].sort((a, b) => a.x - b.x || a.y - b.y);
  const turn = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const half = (list: Pt[]) => {
    const out: Pt[] = [];
    for (const p of list) {
      while (out.length >= 2 && turn(out[out.length - 2], out[out.length - 1], p) <= 0) out.pop();
      out.push(p);
    }
    return out.slice(0, -1);
  };
  return [...half(pts), ...half(pts.reverse())];
}
/** How far q lies outside a convex outline from hullOf (0 inside it). */
function outside(hull: readonly Pt[], q: Pt): number {
  let inside = true;
  let best = Infinity;
  for (const [i, a] of hull.entries()) {
    const b = hull[(i + 1) % hull.length];
    const [ex, ey] = [b.x - a.x, b.y - a.y];
    if (ex * (q.y - a.y) - ey * (q.x - a.x) < 0) inside = false;
    const u = clamp(((q.x - a.x) * ex + (q.y - a.y) * ey) / (ex * ex + ey * ey || 1));
    best = Math.min(best, Math.hypot(a.x + u * ex - q.x, a.y + u * ey - q.y));
  }
  return inside ? 0 : best;
}
/** Whether a vehicle of `kind` in `lane`, its end toward the camera at zEnd, comes too near one of the lamp `posts` that
 *  read on the stage (postReads): a post behind it with its foot inside its outline on the stage or within POST_CLEAR of
 *  it, or a post in front of it across it. */
function meetsPost(c: So.Camera, posts: readonly { x: number; z: number }[], lane: number, kind: CoastKind, zEnd: number): boolean {
  const sz = COAST_SIZE[kind];
  const x = So.laneX(lane);
  const corners = [x - sz.wide / 2, x + sz.wide / 2].flatMap((px) => [0, sz.tall].flatMap((py) => [zEnd, zEnd - sz.len].map((pz) => So.project(c, px, py, pz))));
  if (corners.some((p) => p.d <= So.NEAR)) return false;
  const hull = hullOf(corners);
  const nearD = Math.min(...corners.map((p) => p.d));
  const [l, r] = [Math.min(...corners.map((p) => p.x)), Math.max(...corners.map((p) => p.x))];
  const [top, bottom] = [Math.min(...corners.map((p) => p.y)), Math.max(...corners.map((p) => p.y))];
  for (const p of posts) {
    if (!postReads(c, p)) continue;
    const foot = So.project(c, p.x, 0, p.z);
    const w = (0.2 * c.f) / foot.d;
    if (foot.x + w / 2 < l - POST_CLEAR || foot.x - w / 2 > r + POST_CLEAR) continue;
    if (foot.d > nearD ? outside(hull, foot) < POST_CLEAR + w / 2 : foot.x + w / 2 > l && foot.x - w / 2 < r && So.project(c, p.x, 9.2, p.z).y < bottom && foot.y > top) return true;
  }
  return false;
}
const SKINS = ['#f1c9a5', '#e0a878', '#8d5a3b', '#c68e62', '#5e3a28'] as const;
const coastZ = (c: CoastCar, t: number) => c.z0 + So.LANE_DIR[c.lane] * c.v * (t - (c.shot ? S.beta : S.title));
function buildCoast(story: Story): CoastCar[] {
  const tc = TOWER_VIEW.camera;
  // In the tower's framing the lane coming nearest on the left (2) crosses the bottom of the frame, and the next (3), and
  // so the last, leave it by its left edge above the caption band.
  if (leavesLeft(tc, 2) || !leavesLeft(tc, 3)) throw new Error('The tower’s framing must bring lane 2 onto the bottom of the frame and let lane 3 leave by its left edge above the band.');
  if (nearEnd(tc) - TOWER_V[0] * (S.beta - S.title) < So.TOWER.z) throw new Error('The stream under the arm would thin in the tower’s shot.');
  const out: CoastCar[] = [];
  const shots = [
    { view: TOWER_VIEW, t0: S.title, t1: S.beta, posts: standing(TOWER_NO_LAMPS), crawl: TOWER_V[0] },
    { view: LAST_VIEW, t0: S.beta, t1: TITLE_AT, posts: standing(LAST_NO_LAMPS), crawl: LAST_V },
  ] as const;
  for (const [i, { view, t0, t1, posts, crawl }] of shots.entries()) {
    const c = view.camera;
    const limit = nearEnd(c);
    for (let L = 0; L < 5; L++) {
      const dir = So.LANE_DIR[L];
      const away = dir < 0;
      const streams = i === 0 && L >= 3;
      const v = streams ? TOWER_V[1] : crawl;
      const run = v * (t1 - t0);
      // Its nearest end as the shot cuts in: running away, at the limit; streaming toward the camera, behind it; crawling
      // toward it, where it reaches the limit as the shot ends.
      let end = away ? limit : streams ? c.z + 1 : limit - run;
      for (let k = 0; end > -700; k++) {
        const n = i * 5000 + L * 1000 + k;
        const d0 = c.z - end;
        const forced: CoastKind | null =
          i > 0 ? null : (L === 0 || L === 2) && k === 0 ? 'union' : L === 1 && d0 < UNDER_STAMP ? 'car' : L === 3 && d0 - run <= READ_D && READ_D <= d0 ? 'union' : null;
        const kind: CoastKind = forced ?? (hash(n * 4.13 + 0.5) < VAN_SHARE ? 'union' : hash(n * 7.7 + 0.31) < story.botShare ? 'bot' : 'car');
        // Where a vehicle of `as` ending at `e` is as the shot cuts in, and whether it comes too near a post in it.
        const place = (as: CoastKind, e: number) => {
          const { len } = COAST_SIZE[as];
          const steps = Math.ceil(run / 0.25);
          let blocked = false;
          for (let j = 0; j <= steps && !blocked; j++) blocked = meetsPost(c, posts, L, as, e + dir * run * (j / Math.max(1, steps)));
          return { kind: as, len, z0: e - len / 2, blocked };
        };
        // One too near a post drops back a quarter metre at a time until it clears, as itself and then as a bot box.
        let p = place(kind, end);
        for (const as of forced || kind === 'bot' ? [kind] : [kind, 'bot' as const]) {
          for (let back = 0; p.blocked && back <= DROP_BACK; back += 0.25) {
            const q = place(as, end - back);
            if (!q.blocked) p = q;
          }
        }
        if (!p.blocked) {
          out.push({
            lane: L,
            shot: i === 0 ? 0 : 1,
            z0: p.z0,
            v,
            kind: p.kind,
            color: So.CAR_COLORS[Math.floor(hash(n * 2.3 + 0.7) * So.CAR_COLORS.length)],
            driver: SKINS[Math.floor(hash(n * 3.9 + 0.2) * SKINS.length)],
          });
        }
        end = p.z0 - p.len / 2 - COAST_GAP * (0.6 + 0.8 * hash(n * 1.7 + 0.9));
      }
    }
  }
  return out;
}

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
/** The side view's flashes: the wave until "Alpenglow" (none on July 29 before QUIET_TO); from it all together every
 *  PERIOD (a dark lamp has none: see lampOn). */
function flashes(seg: Segment | undefined, t: number): Float32Array {
  if (seg?.id === 'glow' && t >= B.alpenglow - 0.08) {
    const k = Math.floor((t - B.alpenglow) / PERIOD);
    const amp = Math.max(flashCurve(t - (B.alpenglow + k * PERIOD)), flashCurve(t - (B.alpenglow + (k + 1) * PERIOD)));
    return new Float32Array(BOOTHS.length).fill(amp);
  }
  if (!seg) return new Float32Array(BOOTHS.length);
  return waveFlashes(t, (b) => {
    const out: (readonly [number, number])[] = [];
    if (seg.id === 'wider' && b < QUIET_TO - 0.01) return out;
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

/** The three dark runs, each lamp in it fully out, all at once on one relay (nothing runs along the wires): the rule's
 *  eight up to the line, from the beat in "went missing" until the cut back; the seven the first hut feeds, from the beat
 *  after the glitch until the relight; and October's nine, past the line, from "40%" to the end of the scene. */
function lampOn(k: number, t: number): number {
  const out = (from: number) => 1 - prog(t, from, from + 0.06);
  if (k < UP_TO_LINE && t >= RULE_OUT && t < S.miss) return out(RULE_OUT);
  if (k < Wd.HUTS[0].count && t >= LAMPS_OUT && t < S.glow) return t < RELIGHT ? out(LAMPS_OUT) : prog(t, RELIGHT, RELIGHT + 0.06);
  if (k < 9 && t >= NINE_OUT && t < S.title) return out(NINE_OUT);
  return 1;
}
/** The first hut's light flickers out on "glitch" and stays out until the relight. */
const FLICKER = [1, 0.35, 0.9, 0.2, 0.75, 0.1, 0.5, 0] as const;
function hutPower(h: number, t: number): number {
  if (h !== 0 || t < B.glitch || t >= RELIGHT || t >= S.glow) return 1;
  if (t >= B.glitchEnd) return 0;
  return FLICKER[Math.floor(prog(t, B.glitch, B.glitchEnd) * FLICKER.length)] ?? 0;
}
/** The wires down the rock, left out of the two tight shots where they would run behind the corner's stamp and their
 *  huts are out of shot above: July 29's track and October's framing along the deck. */
const wiresAt = (t: number) => !((t >= S.wider && t < S.rule) || (t >= GLOW_CUT && t < S.title));
/** The painted line: painted up from the curb under "a third"; still there in October. */
const paintAt = (t: number) => (t < S.rule || t >= S.title ? 0 : t >= S.glow ? 1 : easeInOut(prog(t, PAINT[0], PAINT[1])));
/** The deck's lanes: three until July 29; on "got wider" the new two slide out, overshoot a hair and lock. */
function lanesAt(t: number): number {
  if (t < S.wider) return 3;
  if (t >= S.rule) return 5;
  if (t < SLIDE[1]) return 3 + 2.08 * easeInOut(prog(t, SLIDE[0], SLIDE[1]));
  return 5.08 - 0.08 * easeOut(prog(t, SLIDE[1], LOCK));
}
/** From July 29 the new lanes' outer edge carries the deck's pale kerb, in its colour by day, so the slide reads against
 *  the night canyon: the kerb comes out from under the old edge as the lanes slide. */
const KERB = { color: PALETTE[LIGHT.noon].deck, h: 5 } as const;
function drawNewEdge(g: G, s: Wd.Canyon, x0: number, x1: number, lanes: number): void {
  if (lanes <= 3) return;
  const lip = Wd.lipY(lanes);
  g.fillStyle = Wd.lit(s, KERB.color);
  g.fillRect(x0, lip, x1 - x0, Math.min(KERB.h, lip - Wd.lipY(3)));
}

/** Light is gold: the idle lamps' gold, which every flash keeps to, and a flash's reach, a disc about a booth wide. */
const GOLD = '#ffd98a';
const FLASH_R = 13;
/** A disc of `color` round (x, y), r across its edge, at strength f: laid over rather than added, so where discs meet
 *  they stay their colour instead of summing to white. */
function goldDisc(g: G, x: number, y: number, r: number, f: number, color: string): void {
  const disc = g.createRadialGradient(x, y, 0, x, y, r);
  disc.addColorStop(0, T.withAlpha(color, 0.95 * f));
  disc.addColorStop(0.5, T.withAlpha(color, 0.75 * f));
  disc.addColorStop(1, T.withAlpha(color, 0));
  g.fillStyle = disc;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.fill();
}
/** The side view's flashes, over the booths as the world draws them unflashed: each flashing lamp's disc, then its bulb
 *  and cap again on top. By day a flash is a little fainter. */
function lampFlashes(g: G, s: Wd.Canyon, on: (k: number) => number, flash: (k: number) => number, x0: number, x1: number): void {
  const { y, r } = Wd.LAMP;
  for (let k = 0; k < BOOTHS.length; k++) {
    const x = BOOTHS[k];
    const f = clamp(flash(k));
    if (f <= 0.01 || x < x0 - 40 || x > x1 + 40) continue;
    goldDisc(g, x, y, FLASH_R, f * (0.7 + 0.3 * s.lit), GOLD);
    g.fillStyle = Wd.mix(Wd.lit(s, '#6a6784'), GOLD, clamp(on(k)));
    g.beginPath();
    g.arc(x, y, r, 0, TAU);
    g.fill();
    g.fillStyle = Wd.lit(s, '#3a3650');
    g.beginPath();
    g.arc(x, y - r * 0.35, r + 1, Math.PI * 1.08, Math.PI * 1.92);
    g.closePath();
    g.fill();
  }
}
/** The moon without the world's halo: a flat pale disc and its craters, drawn over the sky and its faint night clouds. */
function drawMoon(g: G, s: Wd.Canyon): void {
  g.save();
  g.globalAlpha *= s.moon;
  g.fillStyle = '#f3f5ff';
  g.beginPath();
  g.arc(s.sunX, s.sunY, 22, 0, TAU);
  g.fill();
  g.fillStyle = T.withAlpha('#c9cfee', 0.6);
  for (const [dx, dy, r] of [[-7, -5, 5.5], [6, 5, 4], [-2, 9, 3]] as const) {
    g.beginPath();
    g.arc(s.sunX + dx, s.sunY + dy, r, 0, TAU);
    g.fill();
  }
  g.restore();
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
  Wd.drawSky(g, s.moon > 0.01 ? { ...s, moon: 0 } : s, t, x0, x1, fr);
  if (s.moon > 0.01) drawMoon(g, s);
  Wd.drawMesas(g, s, x0, x1, t < S.union ? Wd.TALL_BUTTE : undefined);
  Wd.drawWall(g, s, x0, x1);
  Wd.drawHuts(g, s, (h) => hutPower(h, t), x0, x1);
  if (wiresAt(t)) Wd.drawWires(g, s, x0, x1);
  Wd.drawLand(g, s, x0, x1, bare);
  Wd.drawHaze(g, s, x0, x1);
  Wd.drawBridge(g, s, x0, x1);
  Wd.drawDeck(g, s, x0, x1, lanes);
  drawNewEdge(g, s, x0, x1, lanes);
  // Western Union's mint stands at the near end in May's shot, the only one close enough for its name to read: left out
  // of the shots after, where it would stand blank (and at night a cream block pulling the eye off the dark run).
  if (t >= S.union && t < S.week && x0 < Wd.MINT.x1 + 6 && x1 > Wd.MINT.x0 - 6) Wd.drawMint(g, s, pressAt(t), fr);
  const fl = flashes(seg, t);
  Wd.drawBooths(g, s, t, (k) => lampOn(k, t), () => 0, x0, x1, paintAt(t));
  lampFlashes(g, s, (k) => lampOn(k, t), (k) => fl[k] * lampOn(k, t), x0, x1);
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
  const s = PALETTE[LIGHT.haze];
  const cam = towerCam(t);
  Wd.drawTowerView(g, s, cam, traffic, () => 0, () => 0, frame);
  towerLamps(g, s, cam, fl);
}

/** The heat haze over the tower view's distance (world.ts's own ochre). */
const HAZE_OCHRE = '#f4dcac';
/** The week's lamps, over the tower view (which draws them unlit): each a gold bulb in a small glow, its flash a gold
 *  disc about a booth wide, all laid over rather than added and paling into the heat haze with distance as the world's
 *  colours do, far to near. Where the row crowds together at the deck's far end they gather into a warm haze, never a
 *  white glare. */
function towerLamps(g: G, s: Wd.Canyon, c: Wd.TowerCam, fl: Float32Array): void {
  const Z = Wd.TV.walk / 2;
  const Y = Wd.BOOTH.h + 15;
  const at = (k: number) => {
    const d = c.X - BOOTHS[k];
    return { x: W / 2 + (c.f * (c.Z - Z)) / d, y: c.hz + (c.f * (c.Y - Y)) / d, d, k: c.f / d };
  };
  // Nothing over the beam underfoot (its far edge as the world finds it).
  const edge = c.hz + (c.f * (c.Y - Wd.TV.beam[1])) / (c.X - (Wd.TOWER.x[1] - 8));
  g.save();
  g.beginPath();
  g.rect(0, 0, W, edge);
  g.clip();
  const end = at(0);
  goldDisc(g, end.x, end.y, 80 * end.k, 0.42, Wd.mix(GOLD, HAZE_OCHRE, 0.4));
  for (let k = 0; k < BOOTHS.length; k++) {
    const p = at(k);
    if (p.d < 30) continue;
    const gold = Wd.mix(GOLD, HAZE_OCHRE, clamp((p.d - 260) / 1100) * 0.55 * s.haze);
    goldDisc(g, p.x, p.y, 9 * p.k, 0.32, gold);
    if (fl[k] > 0.01) goldDisc(g, p.x, p.y, 10 * p.k, 0.9 * fl[k], gold);
    g.fillStyle = gold;
    g.beginPath();
    g.arc(p.x, p.y, Math.max(1.2, Wd.LAMP.r * p.k), 0, TAU);
    g.fill();
  }
  g.restore();
}

// --- The coast, where it began ---------------------------------------------------------------------------------------------

const COAST = So.mileAt(So.EP6_TOWER.light);
/** Ep 7's coast on an October afternoon: Ep 1's clock tower beside the five lanes, its stamp arm out until "no longer
 *  needed", then folded; then the wide from the road short of the gantry (LAST_VIEW), the BETA plaque on its beam over
 *  the packed lanes and the tower right of it. The board stays out of frame in both. */
function drawCoast(g: G, plan: Plan, t: number): void {
  const last = t >= S.beta;
  const view = last ? LAST_VIEW : TOWER_VIEW;
  const traffic: So.Vehicle[] = [];
  for (const c of plan.coast) {
    if (c.shot !== (last ? 1 : 0)) continue;
    const z = coastZ(c, t);
    if (z < view.camera.z) traffic.push({ kind: c.kind, lane: c.lane, z, color: c.color, driver: c.driver });
  }
  So.drawBackdrop(g, COAST, view.camera);
  So.drawStreet(g, COAST, view.camera, {
    board: { count: plan.daysWithoutStop },
    plaque: { swing: 0.05 * Math.sin(t * 1.4) + 0.02 * Math.sin(t * 3.1) },
    traffic,
    arm: last ? 0 : 1 - prog(t, FOLD[0], FOLD[1]),
    t,
    noLamps: last ? LAST_NO_LAMPS : TOWER_NO_LAMPS,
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
/** The fault's alert lands on "29%", once the hut is out of shot, and is gone before the lamps relight; Anza's lands on
 *  "Alpenglow" and is gone before the nine go dark, so the dark run under "2026" reads as what it survives, not news. */
const NOTICES: Notice[] = [
  { at: B.western, until: S.week - 0.45, title: 'Western Union', body: 'Its stablecoin, USDPT, goes live on Solana', date: T.fmtDate(NEWS.westernUnion), avatar: dollarAvatar },
  { at: B.pct, until: lastWord('miss'), title: 'Solana', body: 'A routing fault at one host takes validators offline', date: T.fmtDate(NEWS.glitch), avatar: hutAvatar },
  { at: B.alpenglow, until: NINE_OUT - 0.45, title: 'Anza', body: 'Alpenglow replaces Solana’s consensus on mainnet', date: T.fmtDate(NEWS.alpenglow), avatar: peakAvatar },
];
if (lastWord('miss') + 0.3 >= RELIGHT) throw new Error('The fault’s alert would still be up as the lamps relight.');
if (NINE_OUT - 0.45 - B.alpenglow < 3) throw new Error('Anza’s alert would leave too soon to read.');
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
  Wd.drawBooths(g, END_LIGHT, t, () => 1, () => 0, bx - 1, bx + 1, 0);
  lampFlashes(g, END_LIGHT, () => 1, () => flashCurve(t - (TITLE_AT + 1.7)), bx - 1, bx + 1);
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
// softly on every beat until "Alpenglow" (the cues), and the frame drum is the cues' click on beats one and three: the
// engine's `drums` (a kick and hats on its own grid, which starts at 0 s) would land 0.113 s off this film's beats, which
// start at GRID0 so that "Alpenglow" and the relight fall on bar lines.
//
// Scene by scene, all at 100 bpm:
//   Digital dollars    A              pad; guitar 1's eighths from the first bar; frame drum; the clock's tick
//   Western Union      Dmaj7          the same, with the mint's press on its beats
//   A billion a week   E              + guitar 2's answer and a shaker
//   Wider              A              + a hand drum on the "and" of two and four
//   A third            F#m            all of it, steady
//   The near miss      D, Esus4, A    the band plays on unchanged; Esus4 from the lamps going out, A on the relay clack
//   Alpenglow          Bm7, Dmaj7     on "Alpenglow" the tick drops out and a celesta arpeggio joins each flash
//   No longer needed   A              the band without the celesta
//   Still beta         D              percussion and guitar 2 stop at the cut; guitar 1 on quarters, its last note
//                                     before "beta" left to ring; one celesta E6 hangs from "beta" into the title
// Nothing drops to 0 on a word: the pad ducks to 0.38 and the band to 0.5 under the voice and swell back after it, and
// the only layers that end, end on the cut to the last shot, in the caption gap between two lines.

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
  // May: the press, close, on each stamp.
  for (let ts = STAMP0; ts < S.week; ts += STAMP_STEP) cue(ts, 'click', 0.22);
  // July 29: the new lanes sliding out from under the deck and locking.
  cue(SLIDE[0], 'whoosh', 0.12);
  cue(SLIDE[1], 'click', 0.3);
  // The dark runs, each one relay out (a clack and a low thud) and one back: the rule's eight, out in "went missing" and
  // back at the cut back; the near miss's seven, after the hut's power flickers out; October's nine on "40%", which stay.
  const relayOut = (tt: number) => {
    cue(tt, 'click', 0.45);
    cue(tt + 0.02, 'boom', 0.14);
  };
  relayOut(RULE_OUT);
  cue(S.miss, 'click', 0.5);
  for (let i = 1; i < FLICKER.length; i += 2) cue(B.glitch + (i * (B.glitchEnd - B.glitch)) / FLICKER.length, 'click', 0.07);
  relayOut(LAMPS_OUT);
  cue(RELIGHT, 'click', 0.5);
  relayOut(NINE_OUT);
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
