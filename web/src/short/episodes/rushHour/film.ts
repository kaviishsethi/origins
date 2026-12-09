// Solana Stories Ep 3, Rush Hour: the narrated film.
//
// One idea: success jammed Solana, and even a jam full of robots shows the road goes somewhere. Its world (world.ts) is
// a raised highway seen over one day, Jan to Apr 2024, the time of day following the story. It opens on April's jam at
// sunset, nose to tail, then cuts high and wide to the same jam as one line of lights to the horizon. The day then runs
// forward from January's dawn, where pump.fun's factory behind the road heaps its coins, through March's noon, the road
// at its busiest, to April's sunset, when it jams and crawls; the light shows most of the cars are bots, and they jump
// the queue for price gaps. Engineers patch the road, and the queue moves off into the last light, a human car leading
// it round a bend and away to the horizon.
//
// Solana's DEX volume (story.ts) sets how busy the road is each day, and the news comes as dated phone alerts. The film
// is cut to its narration (narration.ts, from tools/narrate). The one real person is Mert Mumtaz, a cartoon rising
// behind the road with his phone held up while his alert says what he found.

import { drawGrain } from '../../engine/assets.ts';
import { clamp, easeBack, easeInOut, easeOut, hash, lerp, prog, setFont } from '../../engine/kit.ts';
import { line } from '../../engine/narrated.ts';
import type { Cue } from '../../engine/score.ts';
import { STAGE_H as H, STAGE_W as W, type FilmAct, type FrameState } from '../../engine/types.ts';
import { EPISODES } from '../../episodes.ts';
import { drawNotices, type Notice } from '../../history/notice.ts';
import { drawOpener, OPENER_END } from '../../history/opener.ts';
import { drawFace, drawPerson } from '../../history/people.ts';
import * as T from '../../history/toon.ts';
import { NARRATION as N } from './narration.ts';
import { FAILED_SHARE, NEWS, type Story } from './story.ts';
import * as Wd from './world.ts';

type G = CanvasRenderingContext2D;
type Pt = T.Pt;
type Sky = Wd.Sky;
const { ROAD, GROUND } = Wd;

// --- Time ----------------------------------------------------------------------------------------------------------

const at = (id: string) => line(N, id).start;
const done = (id: string) => line(N, id).end;
function phrase(id: string, prefix: string) {
  const c = line(N, id).chunks.find((x) => x.text.startsWith(prefix));
  if (!c) throw new Error(`The narration line "${id}" has no phrase starting "${prefix}".`);
  return c;
}
/** When the phrase of line `id` that starts with `prefix` is spoken... */
const said = (id: string, prefix: string) => phrase(id, prefix).start;
/** ...and when it has been said. */
const ended = (id: string, prefix: string) => phrase(id, prefix).end;
/** When the word of line `id` spelt `text` (as captioned, with its punctuation) is spoken. */
function word(id: string, text: string): number {
  const w = line(N, id).words?.find((x) => x.text === text);
  if (!w) throw new Error(`The narration line "${id}" has no word "${text}".`);
  return w.start;
}

const SCENES = [
  ['hook', 'The good news'],
  ['factory', 'A coin in a few clicks'],
  ['record', 'Every lane full'],
  ['jam', 'Rush hour'],
  ['twist', 'Nobody inside'],
  ['fix', 'The queue moves'],
  ['title', 'Roads that go somewhere'],
] as const;
type SceneId = (typeof SCENES)[number][0];
/** A scene opens this long before its line. */
const LEAD = 0.45;

export const DURATION = N.duration;
export const ACTS: FilmAct[] = SCENES.map(([id, title], i) => ({ start: i === 0 ? 0 : at(id) - LEAD, title }));
const S = Object.fromEntries(SCENES.map(([id], i) => [id, ACTS[i].start])) as Record<SceneId, number>;
const CAPTIONS = N.lines.flatMap((l) => l.chunks);
const TITLE_AT = done('title') + 1.0;
const NEXT = EPISODES.find((e) => e.number === 4)!;

/** The beats, each on the words it belongs to. */
const B = {
  april: at('hook'),
  jamSaid: ended('hook', 'Solana had'),
  good: said('hook', 'That was'),
  pumpFun: word('factory', 'pump.fun'),
  make: word('factory', 'make'),
  few: word('factory', 'few'),
  clicks: said('factory', 'a coin in'),
  sixMonths: said('factory', 'Within'),
  over: said('factory', 'there were'),
  million: word('factory', 'million.'),
  hundred: word('record', 'hundredfold'),
  rush: at('jam'),
  aprilSaid: ended('jam', 'Rush hour'),
  oneDay: said('jam', 'One day'),
  three: said('jam', 'three'),
  nothing: said('jam', 'made the trip'),
  mert: at('twist'),
  pointed: said('twist', 'pointed'),
  nobody: word('twist', 'nobody'),
  inside: word('twist', 'inside.'),
  insideSaid: ended('twist', 'of those'),
  bots: said('twist', 'The bots'),
  back: word('twist', 'back,'),
  racing: word('twist', 'racing'),
  each: word('twist', 'each'),
  same: word('twist', 'same'),
  price: word('twist', 'price'),
  gaps: word('twist', 'gaps.'),
  fix: word('fix', 'fix,'),
  moved: word('fix', 'moved'),
  somewhere: said('title', 'to roads'),
};
/** The hook's one cut, from the jam up close to the high wide, in the breath between its two sentences. */
const HOOK_CUT = (B.jamSaid + B.good) / 2;
/** Every cut, for the captions: no caption runs across one. The cut back to dawn is straight, in the gap between the
 *  hook's last line and the factory's first; the date stamp's change from April to January carries the jump. */
const CUTS = [HOOK_CUT, S.factory, S.fix];
/** The road starts to stop as "Rush hour came in April" begins, and stands bumper to bumper as it ends. */
const JAM = { at: B.rush, stood: B.rush + 1.7 } as const;
/** The light that shows who is inside the cars: it leaves Mert's raised phone on "inside" and has run out across the
 *  jam, away from him, past the frame's left edge as the word ends. */
const REVEAL = { t0: B.inside, t1: B.insideSaid + 0.1 } as const;
/** The bots' two races, each for a price gap opening in the far lane just ahead of a slow human car (the one found
 *  nearest `near` as its gap starts to `open`; it stands open by `opened`): the queue ahead of it inches on while it
 *  stays put, one of pump.fun's coins hangs over the gap, and the bots behind it hop for the coin. The one right behind
 *  it hops over it and lands there first, on "each" and on "gaps"; the rest fall back into their places. The first race
 *  is right of the sun, over the cream car the close ends on, and the second left of it, so no hop crosses the sun. The
 *  second gap opens once the first race's marks are gone, so none rides up with the queue. */
const RACES = [
  { near: 730, open: B.back - 0.35, opened: B.back + 0.25, coin: B.back + 0.2, hop: B.racing, take: B.each + 0.1 },
  { near: 300, open: B.same - 0.15, opened: B.price - 0.12, coin: B.same - 0.1, hop: B.price - 0.1, take: B.gaps },
] as const;
/** When, after the races, the queue behind the last one closes up on it. */
const TIDY = { t0: S.fix + 0.3, t1: S.fix + 1.1 } as const;
/** The race whose gap is named, as the voice says "price gaps". */
const NAMED_RACE = 1;
/** Once the fix lands the queue moves off on "moved", the front of it in the frame first and then car by car, each
 *  easing up to speed, all at one speed: going, each lane's cars run one space apart (the road as busy as the trading
 *  that day), the near lane `stagger` of a space ahead of the far. The first to go uncovers the patch. */
const RELEASE = { t0: B.moved - 0.15, v: 446, ramp: 1.2, stagger: 0.4 } as const;
/** The close follows the cream car the bots first leapt over. It moves off in its turn and, `change` s on, pulls into
 *  the near lane, where a space is left for it: 1 + stagger spaces of road ahead of it there (a car length or two
 *  open), and more behind. The camera gets going with it, brings it back from where it stood to near a third in from the
 *  left, and eases to `rest` over the `ease` s before, as the traffic slows to `pace` of its speed, so "to roads that go
 *  somewhere" lands on the car, rolled on to a third of the frame. It leads the queue on into the road's bend, where the
 *  road turns away and runs off to the horizon: `past` px into it at the last frame before the title. */
const CLOSE = { change: 0.45, rest: B.somewhere - 0.5, ease: 1.5, pace: 0.3, end: TITLE_AT - 0.5, past: 110 } as const;

// --- The story's clock ---------------------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;
const dayMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const isoDay = (ms: number) => new Date(Math.round(ms / DAY_MS) * DAY_MS).toISOString().slice(0, 10);
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const monthOf = (day: string) => `${MONTHS[Number(day.slice(5, 7)) - 1]} ${day.slice(0, 4)}`;

/** A value eased between keyframes [t, v]. */
function keyed(keys: readonly (readonly [number, number])[]): (t: number) => number {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1] = keys[i];
      if (t < t1) {
        const [t0, v0] = keys[i - 1];
        return lerp(v0, v1, easeInOut((t - t0) / (t1 - t0)));
      }
    }
    return keys[keys.length - 1][1];
  };
}

/** The time of day in the world scenes: 1 dawn, 3 noon (the sun at its height on "a hundredfold"), 4 sunset, and the
 *  last light as the close comes to rest. */
const DAYLIGHT = keyed([
  [S.factory, 1.0],
  [B.over + 0.6, 1.75],
  [B.hundred, 3.0],
  [ended('record', 'than a'), 3.0],
  [B.aprilSaid, 4.0],
  [S.fix, 4.05],
  [CLOSE.rest, 4.6],
]);

/** How fast the camera tracks along the road, px a second: still at the factory until its heap stands, alongside the
 *  noon traffic (leaving the heap behind before "a hundredfold"), and still from the jam on. The close's camera, which
 *  follows the cream car, starts from it (closeCamera). */
const CAM_SPEED = keyed([
  [S.factory, 0],
  [B.million + 0.2, 0],
  [S.record + 0.8, 340],
  [JAM.at - 0.2, 340],
  [JAM.at + 1.4, 0],
]);
/** How fast the road's traffic drives, px a second: unhurried at dawn, fast at noon, stopping as the jam forms. Once the
 *  fix lands the queue moves off car by car (RELEASE). */
const CAR_SPEED = keyed([
  [S.factory, 300],
  [B.million + 0.2, 300],
  [S.record + 0.8, 780],
  [JAM.at, 780],
  [JAM.stood, 0],
]);
/** In the jam, glare covers every window: nobody can see who is in the cars until the light shows them. */
const TINT = (t: number) => easeInOut(prog(t, JAM.at - 0.4, JAM.stood));

const TICK = 1 / 120;
function sampleTab(tab: Float64Array, t0: number, t: number): number {
  const f = clamp((t - t0) / TICK, 0, tab.length - 1.001);
  const i = Math.floor(f);
  return lerp(tab[i], tab[i + 1], f - i);
}
/** The camera's x along the road, from dawn on. */
const CAMX = (() => {
  const out = new Float64Array(Math.ceil((DURATION - S.factory) / TICK) + 2);
  for (let i = 1; i < out.length; i++) out[i] = out[i - 1] + CAM_SPEED(S.factory + (i - 0.5) * TICK) * TICK;
  return out;
})();
const camXAt = (t: number) => sampleTab(CAMX, S.factory, t);

/** Where the set pieces stand along the road (world x). The camera is at 0 at dawn. pump.fun's factory stands on the
 *  ground behind the road, which hides its foot, with the chute its coins come out of on its side, and its heap grows
 *  beside it. */
const FACTORY = { x: 200, ground: 560 } as const;
const CHUTE: Pt = { x: FACTORY.x + 240, y: FACTORY.ground - 98 };
const HEAP = { x: 690, w: 290, h: 150 } as const;
const PATCH_X = camXAt(S.fix) + 880;

/** pump.fun's first coin, on "make": it pops out of the chute big, about a car's size, rises and hangs there through
 *  "a coin", right of the rising sun, then drops onto the ground beside the factory, the first of its heap. */
const HERO = { out: B.make, up: B.make + 0.45, drop: B.few - 0.05, land: B.few + 0.3, r: 30, at: { x: 700, y: 375 } } as const;
/** Then the rest: a coin now and then through "a few clicks", quicker and quicker from "Within six months" into a stream
 *  through "over a million", easing off as the camera leaves; each flies a short arc from the chute onto the heap. */
const LAUNCHES: number[] = (() => {
  const out: number[] = [];
  for (let t = HERO.land + 0.1; t < B.sixMonths; t += 0.36) out.push(t);
  const step = (t: number) => (t < B.over ? lerp(0.3, 0.04, easeInOut(prog(t, B.sixMonths, B.over))) : lerp(0.04, 0.22, easeInOut(prog(t, B.million, S.record + 0.6))));
  for (let t = B.sixMonths; t < S.record + 0.6; t += step(t)) out.push(t);
  return out;
})();
const FLIGHT = 0.6;

// --- The camera ----------------------------------------------------------------------------------------------------------
//
// Keys of zoom and the x it looks at, eased from one to the next. Two keys a hair apart are a cut. The camera always
// looks low enough that the ground the viaduct stands on is above the captions: the foot of the road's side stays at
// FOOT_AT in the frame, past the stage's bottom edge (more ground is drawn there), and the camera zooms about it.

const FOOT_AT = 492;
const CAM: readonly (readonly [number, number, number])[] = [
  [S.factory, 1, W / 2],
  // A slow push in on the factory as it makes its first coin, held through "a few clicks", and back out for the heap.
  [B.pumpFun - 0.6, 1, W / 2],
  [B.make, 1.2, 560],
  [B.sixMonths, 1.2, 560],
  [B.over + 0.4, 1, W / 2],
  // Still on the jam, then creeping in for the twist, closer for the light and the races (both in one still frame, the
  // sun between them), and cut out to the wide on "Engineers".
  [S.twist, 1, W / 2],
  [B.pointed, 1.2, 660],
  [B.nobody - 0.4, 1.2, 660],
  [B.nobody + 0.5, 1.3, 560],
  [S.fix - 0.002, 1.3, 560],
  [S.fix, 1, W / 2],
];

/** The camera at t: its zoom and where it looks, never past the stage's sides. */
function shotAt(t: number): { zoom: number; focus: Pt } {
  let i = 0;
  while (i < CAM.length - 1 && t >= CAM[i + 1][0]) i++;
  const [t0, z0, a] = CAM[i];
  const next = CAM[i + 1];
  const e = next ? easeInOut(prog(t, t0, next[0])) : 0;
  const zoom = next ? lerp(z0, next[1], e) : z0;
  const hw = W / 2 / zoom;
  return { zoom, focus: { x: clamp(lerp(a, next ? next[2] : a, e), hw, W - hw), y: ROAD.base - (FOOT_AT - H / 2) / zoom } };
}
function clampFocus(zoom: number, f: Pt): Pt {
  const hw = W / 2 / zoom;
  const hh = H / 2 / zoom;
  return { x: clamp(f.x, hw, W - hw), y: clamp(f.y, hh, H - hh) };
}
function lookThrough(g: G, zoom: number, focus: Pt): void {
  g.translate(W / 2, H / 2);
  g.scale(zoom, zoom);
  g.translate(-focus.x, -focus.y);
}
/** Where a point of the frame is in the world, as the camera looks. */
const toWorld = (zoom: number, focus: Pt, p: Pt): Pt => ({ x: focus.x + (p.x - W / 2) / zoom, y: focus.y + (p.y - H / 2) / zoom });

// --- The news ----------------------------------------------------------------------------------------------------------

const fmt = T.fmtDate;
/** pump.fun's avatar: a plain coin with a plus on it. */
function coinAvatar(g: G, cx: number, cy: number, r: number): void {
  g.fillStyle = '#7dffb0';
  g.beginPath();
  g.arc(cx, cy, r * 0.78, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255, 255, 255, 0.55)';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(cx, cy, r * 0.6, 0, Math.PI * 2);
  g.stroke();
  setFont(g, r * 0.5, 800, 0);
  g.fillStyle = '#10142e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('+', cx, cy + 1);
}
function hatAvatar(g: G, cx: number, cy: number, r: number): void {
  const s = r / 16;
  drawEngineer(g, cx, cy + 40 * s, s, 0, 0, 0);
}
const NOTICES: Notice[] = [
  { at: B.pumpFun - 0.05, until: B.sixMonths - 0.2, title: 'pump.fun launches', body: 'Make a coin in a few clicks', date: fmt(NEWS.pumpFun), avatar: coinAvatar },
  { at: B.bots - 0.1, until: done('twist'), title: 'Mert Mumtaz', body: 'Says most of the failures are bots', date: fmt(NEWS.failed), avatar: (g, cx, cy, r) => drawFace(g, 'mert', cx, cy, r) },
  { at: B.fix - 0.15, until: done('fix') + 0.35, title: 'Solana ships a congestion fix', body: 'Validators are asked to upgrade', date: fmt(NEWS.fix), avatar: hatAvatar },
];

// --- Traffic -----------------------------------------------------------------------------------------------------------
//
// Each lane is a stream of cars driving at one speed. Cars are laid along it by the traffic's density at the moment each
// stretch of road first comes into the frame (a car every `gap` px, jittered), so a busier day fills the road from the
// left without moving a car already on it.
// In the jam every gap behind a head car closes to bumper to bumper, but never past where a car already was; then the
// queue crawls stop-and-go, a car at a time from the front back, and is never frozen. When it is released the cars
// move off from the front in the frame back, each when it must to run one space behind the car ahead once going, so no
// car rolls backwards or closes on the one ahead.

const LANES = [
  { y: ROAD.far, s: 0.96, rate: 0.93, offset: 0.5 },
  { y: ROAD.near, s: 1.03, rate: 1, offset: 0 },
] as const;
/** Cars are kept this far past the frame's edges. */
const EDGE = 150;
/** Bumper to bumper. */
const JAM_GAP = 84;
/** The jam's stop-and-go: every `every` s the queue inches on `step` px, the front first and each car `lag` s after the
 *  one ahead, so somewhere in the frame a car is always moving. */
const CRAWL = { every: 2.4, step: 36, dur: 0.8, lag: 0.17 } as const;
/** How far a car has inched after crawling for `since` s, and how much it is moving now, 0 to 1. */
function crawl(since: number): { d: number; moving: number } {
  if (since <= 0) return { d: 0, moving: 0 };
  const u = since / CRAWL.every;
  const n = Math.floor(u);
  const f = clamp(((u - n) * CRAWL.every) / CRAWL.dur);
  return { d: CRAWL.step * (n + f * f * (3 - 2 * f)), moving: Math.sin(Math.PI * f) };
}

interface LaneCars {
  /** How far the lane's cars have driven by each tick, px. */
  y: Float64Array;
  /** Car m's place behind the stream's head, px, growing with m. */
  z: Float64Array;
  /** The car at the head of the jam's queue. */
  head: number;
  /** The lane's cruising speed as the road starts to stop, and how long each car drives on at it before braking: the
   *  time it takes to close up on the car ahead. */
  v0: number;
  late: Float64Array;
  /** When each car moves off as the queue is released: none until the plan sets them (RELEASE). */
  go: Float64Array;
}
interface Release {
  t0: number;
  v: number;
  ramp: number;
}
interface Stream {
  t0: number;
  cam: (t: number) => number;
  speed: (t: number) => number;
  /** When the road starts to stop, and when its queue starts to crawl. */
  j0: number;
  crawl0: number;
  release: Release;
  lanes: LaneCars[];
  /** The races' changes to the queue, none until the plan adds them. */
  closeUps: readonly CloseUp[];
  jumps: readonly Jump[];
  lead?: Lead;
}
/** Car m of a lane pulling into the other lane over [t0, t1], and staying there. */
interface Lead {
  lane: number;
  m: number;
  t0: number;
  t1: number;
}
/** A stretch of a lane's queue closing up a car's length on the car ahead over [t0, t1]: cars lo < m < hi, but `skip`. */
interface CloseUp {
  lane: number;
  lo: number;
  hi: number;
  skip: number;
  t0: number;
  t1: number;
}
/** A bot jumping the queue: from its place it hops over the car ahead into the gap in front of that car, landing at
 *  `take`, and stays there between `ahead` and `behind`. */
interface Jump {
  lane: number;
  ahead: number;
  behind: number;
  winner: number;
  hop: number;
  take: number;
}
interface Car {
  id: number;
  m: number;
  lane: number;
  x: number;
  /** How fast it is going, px a second, and how brightly its brake lights show, 0 to 1. */
  v: number;
  brake: number;
  /** Its tail light, 0 to 1: on once it moves off as the queue is released. */
  tail?: number;
  /** Where it is across the road and how big, while it changes lanes; otherwise its lane's. */
  y?: number;
  s?: number;
}

/** A stream from t0 to t1; `behind` cars are kept queued behind the head, and `ahead` more at `aheadGap` lead the way
 *  out of sight (they fill the road to the horizon in the close). */
function buildStream(t0: number, t1: number, cam: (t: number) => number, speed: (t: number) => number, gap: (t: number) => number, j0: number, queueAt: number, release: Release, o: { behind: number; ahead: number; aheadGap: number }): Stream {
  const n = Math.ceil((t1 - t0) / TICK) + 2;
  const camTab = Float64Array.from({ length: n }, (_, i) => cam(t0 + i * TICK));
  const iq = clamp(Math.round((queueAt - t0) / TICK), 0, n - 1);
  const lanes = LANES.map((lane, L): LaneCars => {
    const y = new Float64Array(n);
    for (let i = 1; i < n; i++) y[i] = y[i - 1] + speed(t0 + (i - 0.5) * TICK) * lane.rate * TICK;
    let far = -Infinity;
    for (let i = 0; i < n; i++) far = Math.max(far, y[i] - camTab[i]);
    const zs: number[] = [];
    const STEP = 4;
    let at = y[0] - camTab[0] - W - EDGE - gap(t0) * lane.offset;
    let i = 0;
    let reach = y[0] - camTab[0];
    let owed = 0;
    while (at < far + EDGE + 4000) {
      if (owed <= 0) {
        zs.push(at);
        owed += 0.78 + 0.44 * hash(zs.length * 7.13 + L * 0.37);
      }
      while (i < n - 1 && reach + EDGE < at) {
        i++;
        reach = Math.max(reach, y[i] - camTab[i]);
      }
      owed -= STEP / gap(t0 + i * TICK);
      at += STEP;
    }
    for (let k = 0; k < o.ahead; k++) zs.unshift(zs[0] - o.aheadGap * (0.8 + 0.4 * hash(k * 5.9 + L * 0.71)));
    // The queue's head: the first car inside the frame's right edge when the road stops.
    let head = 0;
    while (head < zs.length - 1 && y[iq] - zs[head] - camTab[iq] > W + 30) head++;
    while (zs.length < head + o.behind) zs.push(zs[zs.length - 1] + gap(t1) * (0.78 + 0.44 * hash(zs.length * 7.13 + L * 0.37)));
    const z = Float64Array.from(zs);
    const q = Float64Array.from(zs);
    for (let m = head + 1; m < q.length; m++) q[m] = Math.min(z[m], q[m - 1] + JAM_GAP);
    const v0 = speed(j0) * lane.rate;
    const late = Float64Array.from(z, (zm, m) => (m < head ? 0 : (zm - q[m]) / v0));
    return { y, z, head, v0, late, go: new Float64Array(0) };
  });
  return { t0, cam, speed, j0, crawl0: queueAt + 0.3, release, lanes, closeUps: [], jumps: [] };
}

/** How far a released car has rolled, px, how fast it is going, and how far through moving off it is: up to speed over
 *  `ramp` s on a smoothstep, so the distance is its integral. Every lane goes at the one speed. */
function rollOf(r: Release, since: number): { d: number; v: number; off: number } {
  if (since <= 0) return { d: 0, v: 0, off: 0 };
  const u = Math.min(1, since / r.ramp);
  const d = since < r.ramp ? r.v * r.ramp * (u ** 3 - u ** 4 / 2) : r.v * (since - r.ramp / 2);
  return { d, v: r.v * u * u * (3 - 2 * u), off: u };
}
/** When car m of lane L moves off (releaseTimes); never, before the plan has set it. */
const releaseAt = (st: Stream, L: number, m: number) => st.lanes[L].go[m] ?? Infinity;
/** The released traffic's clock: the film's until the camera starts to come to rest, then slowing with it, by a
 *  smoothstep, to `pace` of the film's. A released car rolls on it, so the queue eases to a calmer pace together, every
 *  car keeping its distance to the next. */
const FLOW = { t0: CLOSE.rest - CLOSE.ease, t1: CLOSE.rest, pace: CLOSE.pace } as const;
function flowClock(t: number): number {
  if (t <= FLOW.t0) return t;
  const span = FLOW.t1 - FLOW.t0;
  const u = Math.min(1, (t - FLOW.t0) / span);
  return FLOW.t0 + span * (u - (1 - FLOW.pace) * (u ** 3 - u ** 4 / 2)) + FLOW.pace * Math.max(0, t - FLOW.t1);
}
const flowRate = (t: number) => {
  const u = prog(t, FLOW.t0, FLOW.t1);
  return 1 - (1 - FLOW.pace) * u * u * (3 - 2 * u);
};
/** How far a car released at `from` has rolled by t, on the traffic's clock, and how fast it is going. */
function rolled(st: Stream, from: number, t: number): { d: number; v: number; off: number } {
  const r = rollOf(st.release, flowClock(t) - flowClock(from));
  return { ...r, v: r.v * flowRate(t) };
}
/** How long car m of a lane has driven on at cruising speed since the road started to stop. */
const lateOf = (st: Stream, ln: LaneCars, m: number, t: number) => (m < ln.head ? 0 : clamp(t - st.j0, 0, ln.late[m]));
/** How far car m has crawled in the jam, until the queue is released: the cars ahead of the head with it, keeping their
 *  gaps, and the rest in turn behind it. */
const inchOf = (st: Stream, ln: LaneCars, m: number, t: number) => crawl(Math.min(t, st.release.t0) - st.crawl0 - Math.max(0, m - ln.head) * CRAWL.lag);

/** How far car m of lane L has closed up on the car ahead in the races. */
function closedUp(st: Stream, L: number, m: number, t: number): number {
  let d = 0;
  for (const u of st.closeUps) if (u.lane === L && m > u.lo && m < u.hi && m !== u.skip) d += JAM_GAP * easeInOut(prog(t, u.t0, u.t1));
  return d;
}
/** Lane L's car m on screen at t, as a function of m, until it moves off: driving on, closing up into the jam, crawling. */
function jamX(st: Stream, L: number, t: number): (m: number) => number {
  const ln = st.lanes[L];
  const c = st.cam(t);
  const yT = sampleTab(ln.y, st.t0, t);
  return (m) => {
    const late = lateOf(st, ln, m, t);
    const x = late > 0 ? sampleTab(ln.y, st.t0, t - late) + ln.v0 * late : yT;
    return x - ln.z[m] - c + inchOf(st, ln, m, t).d + closedUp(st, L, m, t);
  };
}
/** Lane L's car m on screen at t, as a function of m (decreasing in m: car m + 1 is always behind car m, but for a bot
 *  that has jumped the queue, which carsAt puts where it landed). */
function laneX(st: Stream, L: number, t: number): (m: number) => number {
  const jam = jamX(st, L, t);
  return (m) => jam(m) + rolled(st, releaseAt(st, L, m), t).d;
}
/** Where a bot that jumps the queue lands, and stays: halfway between the cars either side of its gap. */
function jumpedX(st: Stream, j: Jump, t: number): number {
  const jam = jamX(st, j.lane, t);
  return (jam(j.ahead) + jam(j.behind)) / 2 + rolled(st, releaseAt(st, j.lane, j.winner), t).d;
}

/** The cars between the frame's left edge and `right` at t, a lane at a time, far lane first, each lane right to left;
 *  a car changing lanes is listed in the lane it is pulling into once it is halfway across. */
function carsAt(st: Stream, t: number, right = W + EDGE): Car[][] {
  const lanes = lanesAt(st, t, right);
  const p = st.lead;
  if (!p || t <= p.t0) return lanes;
  const k = lanes[p.lane].findIndex((c) => c.m === p.m);
  if (k < 0) return lanes;
  const c = lanes[p.lane][k];
  const [from, to] = [LANES[p.lane], LANES[1 - p.lane]];
  const u = prog(t, p.t0, p.t1);
  const across = u * u * (3 - 2 * u);
  Object.assign(c, { y: lerp(from.y, to.y, across), s: lerp(from.s, to.s, across) });
  if (across < 0.5) return lanes;
  lanes[p.lane].splice(k, 1);
  const into = lanes[1 - p.lane];
  const at = into.findIndex((d) => d.x < c.x);
  into.splice(at < 0 ? into.length : at, 0, c);
  return lanes;
}
function lanesAt(st: Stream, t: number, right: number): Car[][] {
  return st.lanes.map((ln, L) => {
    const xOf = laneX(st, L, t);
    let lo = 0;
    let hi = ln.z.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (xOf(mid) < right) hi = mid;
      else lo = mid + 1;
    }
    const out: Car[] = [];
    const rate = LANES[L].rate;
    for (let m = lo; m < ln.z.length; m++) {
      const jump = st.jumps.find((j) => j.lane === L && j.winner === m && t >= j.take);
      let x = xOf(m);
      if (x < -EDGE && !jump) break;
      if (jump) x = jumpedX(st, jump, t);
      // A bot that has jumped the queue goes in step with the car it landed in front of.
      const k = jump ? jump.behind : m;
      const rl = rolled(st, releaseAt(st, L, m), t);
      const inch = inchOf(st, ln, k, t);
      const late = lateOf(st, ln, k, t);
      const drive = t > st.j0 && late < ln.late[k] ? ln.v0 : st.speed(t - late) * rate;
      // Brake lights as it slows into the queue, a little less while it inches, and out as it moves off, when its tail
      // light comes on.
      const stop = t > st.j0 ? clamp((1 - drive / ln.v0) * 1.4 - 0.2) : 0;
      out.push({ id: m * 2 + L, m, lane: L, x, v: drive + rl.v, brake: stop * (1 - 0.5 * inch.moving) * (1 - rl.off), tail: rl.off });
    }
    return out;
  });
}

/** No gold among them: gold is light in this run, and the coins the bots race for. */
const BODIES = ['#ff7a5c', '#5fd3c0', '#86d17a', '#b59cff', '#6cc3ff', '#f3e6c8', '#ff9fb2'];
const DRIVERS = ['#ff9fcf', '#b59cff', '#5fd3c0', '#ff9f7a', '#8fd0ff'];
/** Three of every four cars in the jam make the trip for nothing (the lanes out of step). */
const failed = (c: { m: number; lane: number }) => (c.m + 2 * c.lane) % 4 !== 0;
/** Nearly all of the failures are bots, and some of the rest. */
const isBot = (c: { id: number; m: number; lane: number }) => hash(c.id * 3.71 + 0.5) < (failed(c) ? 0.95 : 0.5);
/** Before the light, the people whose faces show through clear windows. */
const hasDriver = (c: { id: number }) => hash(c.id * 1.37) < 0.45;

/** How low the sun is, 0 (overhead) to 1 (on the horizon), and so how long the shadows are; none once it has set. */
const sunLow = (sky: Sky) => clamp((sky.sunY - 110) / 330);
/** A car's shadow on the deck, cast away from the sun: long at dawn and sunset, at its shortest at noon. */
function castShadow(g: G, x: number, y: number, s: number, sky: Sky): void {
  const up = clamp(sky.sunR / 30);
  if (up < 0.02) return;
  const low = sunLow(sky);
  const len = (10 + 120 * low) * s;
  g.fillStyle = `rgba(6, 4, 24, ${0.2 * up})`;
  g.beginPath();
  g.ellipse(x + (Math.sign(x - sky.sunX) || 1) * len * 0.45, y + 1, 34 * s + len * 0.5, (3 + 2 * low) * s, 0, 0, Math.PI * 2);
  g.fill();
}

interface Look {
  sky: Sky;
  /** Glare over every window not yet seen into, 0..1. */
  tint: number;
  /** Cars right of this x show who is inside. */
  revealX: number;
  /** The car that leads the close, and how warm its headlights are, 0 to 1. */
  lead?: { id: number; warmth: number };
}

/** One car as it looks at t: once the light has passed it, a bot shows as one, and a person at the wheel shows. Its
 *  headlights are the film's, gold and small, as lit as the time of day; the lead car's warmest. */
function paintCar(g: G, c: Car, x: number, y: number, s: number, t: number, look: Look): void {
  const bot = isBot(c);
  const revealed = x > look.revealX;
  if (revealed && bot) {
    Wd.drawBot(g, x, y, s, { brake: c.brake, lights: 0, speed: clamp(c.v / 600), blink: hash(c.id + Math.floor(t * 2)) < 0.5 ? 1 : 0.25 }, look.sky);
  } else {
    const shows = revealed || (!bot && hasDriver(c));
    Wd.drawCar(
      g,
      x,
      y,
      s,
      {
        color: BODIES[Math.floor(hash(c.id * 5.3) * BODIES.length)],
        driver: shows ? DRIVERS[Math.floor(hash(c.id * 2.9) * DRIVERS.length)] : undefined,
        glare: revealed ? 0 : shows ? look.tint : 1,
        brake: c.brake,
        lights: 0,
        speed: clamp(c.v / 600),
        look: revealed ? -0.3 : 0.6,
      },
      look.sky,
    );
  }
  drawHeadlight(g, x, y, s, look.sky.lit, look.lead?.id === c.id ? look.lead.warmth : 0);
}
/** A car's headlight at its nose (where the world puts the lamp), lit `lit` (0 to 1): the lamp turns gold, in a small
 *  glow of the series' gold light, larger and stronger as `warm` goes to 1. */
function drawHeadlight(g: G, x: number, y: number, s: number, lit: number, warm: number): void {
  if (lit <= 0.02) return;
  const hx = x + 34 * s;
  const hy = y - 20 * s;
  g.fillStyle = T.withAlpha(T.GOLD_HI, clamp(lit * 1.6));
  g.beginPath();
  g.arc(hx, hy, 3.2 * s, 0, Math.PI * 2);
  g.fill();
  T.drawLightGlow(g, hx + 5 * s, hy, lerp(12, 34, warm) * s, lerp(0.45, 1, warm) * lit);
}
/** A moving car's tail light, `a` lit (0 to 1): a small warm dot over the lamp at its back, the same few px however far
 *  off it is, so a column of them reads up to the horizon, each on its own. */
const TAIL = { r: 1.8, color: '#ffab5e', x: -36, y: -20 } as const;
function drawTail(g: G, x: number, y: number, s: number, a: number): void {
  if (a <= 0.01) return;
  g.fillStyle = T.withAlpha(TAIL.color, a);
  g.beginPath();
  g.arc(x + TAIL.x * s, y + TAIL.y * s, TAIL.r, 0, Math.PI * 2);
  g.fill();
}

/** The road's traffic seen side on: each car with its shadow, a bot hopping for a price gap drawn over the rest, and the
 *  marks over the cars. */
function drawTraffic(g: G, plan: Plan, lanes: Car[][], t: number, look: Look): void {
  const air: (() => void)[] = [];
  for (const cars of lanes) {
    const above: (() => void)[] = [];
    for (const c of cars) {
      const ly = c.y ?? LANES[c.lane].y;
      const ls = c.s ?? LANES[c.lane].s;
      const leap = leapOf(plan, c, t);
      // Once the bots are back they rev in their places between races.
      const rev = isBot(c) && !leap ? easeOut(prog(t, B.bots - 0.3, B.bots + 0.2)) * (1 - prog(t, S.fix - 0.3, S.fix)) * 1.4 * Math.sin(t * 38 + c.id) : 0;
      const x = c.x + (leap?.dx ?? 0) + rev;
      const y = ly + Math.sin(t * 9 + c.id) * 0.6 * clamp(c.v / 600) + (leap?.dy ?? 0);
      castShadow(g, x, ly, ls * (1 - 0.4 * clamp(-(leap?.dy ?? 0) / 80)), look.sky);
      const draw = () => {
        paintCar(g, c, x, y, ls, t, look);
        drawTail(g, x, y, ls, c.tail ?? 0);
      };
      if (leap) air.push(draw);
      else draw();
      const mk = markOf(plan, c, t);
      // A near-lane car's mark sits on its door; a far-lane car's on its roof, clear of the near lane's cars.
      const my = y - (c.lane === 1 && !leap ? 20 : 54) * ls;
      const mark = () => (mk.win > 0.01 ? drawWin(g, x, my, ls * 1.2, mk.win) : Wd.drawMiss(g, x, my, ls * 1.1, mk.miss));
      if (mk.win > 0.01 || mk.miss > 0.01) (leap ? air : above).push(mark);
    }
    for (const draw of above) draw();
  }
  for (const draw of air) draw();
}

/** In the jam a sweep marks every car on "three out of every four": a ✕ on the three in four that made the trip for
 *  nothing, a ✓ on the one that got through, held until the bots are back. Each race ends with a ✓ on its winner, in
 *  the gap, and a ✕ on each of the rest as it lands back in its place, held until the next race's gap starts to open,
 *  or the cut to the fix. `miss` and `win` run 0 to 1 as each mark pops. */
function markOf(plan: Plan, c: Car, t: number): { miss: number; win: number } {
  if (t > B.three - 0.1 && t < B.bots) {
    const t0 = B.three + clamp(c.x / W) * 2.2;
    const a = prog(t, t0, t0 + 0.35) * (1 - prog(t, B.bots - 0.5, B.bots));
    return failed(c) ? { miss: a, win: 0 } : { miss: 0, win: a };
  }
  if (t >= S.fix) return { miss: 0, win: 0 };
  for (const [k, race] of plan.races.entries()) {
    const q = race.racers.find((r) => r.id === c.id);
    if (!q || t < q.back) continue;
    const next = plan.races[k + 1];
    const a = clamp((t - q.back) / 0.3) * (next ? 1 - prog(t, next.open - 0.25, next.open) : 1);
    return q.won ? { miss: 0, win: a } : { miss: a, win: 0 };
  }
  return { miss: 0, win: 0 };
}

function drawWin(g: G, x: number, y: number, s: number, a: number): void {
  const k = s * (a < 0.6 ? lerp(0.4, 1.2, a / 0.6) : lerp(1.2, 1, (a - 0.6) / 0.4));
  g.save();
  g.translate(x, y);
  g.scale(k, k);
  g.fillStyle = '#3fd18a';
  g.beginPath();
  g.arc(0, 0, 11, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#fff6ee';
  g.lineWidth = 3.4;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(-5, 0);
  g.lineTo(-1.5, 4);
  g.lineTo(5.5, -4.5);
  g.stroke();
  g.restore();
}

// --- The far road ----------------------------------------------------------------------------------------------------
//
// Where the road bends away from the camera and runs off to the horizon. Up to the bend it is side on (k = 1); past it
// the road's heading turns away by `turn` over `len` px, and every height of the side view shrinks toward the horizon
// with the depth, k = z0 / depth. `row` maps the side view's heights to the view's own at the bend, which the view puts
// at screen x `bend`.

interface View {
  hz: number;
  row: (y: number) => number;
  z0: number;
  bend: number;
  /** The side view's height the road's pillars stand on. */
  foot: number;
  px: Float64Array;
  pz: Float64Array;
}
const PATH_STEP = 8;
const PATH_MAX = 36000;
function makeView(hz: number, row: (y: number) => number, z0: number, len: number, turn: number, bend: number, foot: number): View {
  const n = Math.ceil(PATH_MAX / PATH_STEP) + 2;
  const px = new Float64Array(n);
  const pz = new Float64Array(n);
  pz[0] = z0;
  for (let i = 1; i < n; i++) {
    const u = clamp(((i - 0.5) * PATH_STEP) / len);
    const heading = turn * u * u * (3 - 2 * u);
    px[i] = px[i - 1] + Math.cos(heading) * PATH_STEP;
    pz[i] = pz[i - 1] + Math.sin(heading) * PATH_STEP;
  }
  return { hz, row, z0, bend, foot, px, pz };
}
/** The close's far road, past the bend, carries on the queue the cream car leads, both lanes of it, one space apart as
 *  on the near road. Each car shows whole until `whole` px past the bend (the cream car never gets that far), then
 *  dwindles into its tail light, opaque, by `gone` px, as the road turns away: never see-through, and always `clear`
 *  px short of the car ahead. The lights run on up to the horizon, each at least `gap` px from the next on screen: deep
 *  in, only every second car's shows, then every fourth's, and so on; and the far lane's give way to the near lane's
 *  (between depths `lane1` and `lane0`) where the two lanes would run together. */
const FAR = { whole: 115, gone: 360, clear: 10, gap: 7, lane0: 0.28, lane1: 0.36 } as const;
/** A car's half length, px, at scale 1: past the bend once its back is. */
const HALF_CAR = 40;
/** The cream car's speed once it is going, px a second, before the traffic slows. */
const LEAD_V = RELEASE.v;
/** Where the close's bend is in the frame with the camera at rest: the car, a third in from the left as it comes to
 *  rest, rolls on at the traffic's pace to `CLOSE.past` px past it by the last frame. */
const BEND_AT = W / 3 + LEAD_V * CLOSE.pace * (CLOSE.end - CLOSE.rest) - CLOSE.past;
/** The close's bend, seen from beside the road, as the camera comes to rest: it turns away within a few car lengths,
 *  so the road runs off to the horizon over the right of the frame, not up a wall at its edge. */
const LOW_VIEW = makeView(Wd.HORIZON, (y) => y, 700, 260, 0.9, BEND_AT, H);
/** The hook's wide: a bend like it, seen from high up, so the horizon sits high and the road low in the frame, though
 *  clear of the near ridge (HIGH_LIFT) that its near pillars stand on; its far pillars stand on the side view's ground. */
const HIGH_VIEW = makeView(282, (y) => 532 + (y - 534.5) * 1.15, 520, 600, 0.9, 40, GROUND - 26);
/** Where the hook's sun sets. */
const HIGH_SUN_X = 760;

interface OnRoad {
  x: number;
  y: number;
  k: number;
}
/** The point `d` px along the road past the bend, at the side view's height y, with the bend `slide` px right of where
 *  the view puts it. As the camera brings the bend in, the road slides in with it, its far end more slowly than its
 *  near end, like the hills behind: it never doubles back, as a true perspective would while the bend passes under its
 *  vanishing point. */
function onRoad(v: View, slide: number, d: number, y: number): OnRoad {
  if (d <= 0) return { x: v.bend + slide + d, y: v.row(y), k: 1 };
  const f = Math.min(d / PATH_STEP, v.px.length - 1.001);
  const i = Math.floor(f);
  const k = v.z0 / lerp(v.pz[i], v.pz[i + 1], f - i);
  const x = W / 2 + (v.bend + lerp(v.px[i], v.px[i + 1], f - i) - W / 2) * k + slide * (0.6 + 0.4 * k);
  return { x, y: v.hz + (v.row(y) - v.hz) * k, k };
}

/** The road from `from` px past the bend to the horizon: its pillars, far rail, surface, edge lines, lane dashes and
 *  side, hazier the farther it runs. `bendWorld` keeps the pillars and dashes in step with the side view's. */
function drawRibbon(g: G, v: View, slide: number, bendWorld: number, sky: Sky, from = 0): void {
  const haze = (c: string, k: number) => Wd.mix(c, sky.low, 0.85 * clamp(1 - k) ** 1.3);
  const quad = (a: number, b: number, y0: number, y1: number, color: string) => {
    const p0 = onRoad(v, slide, a, y0);
    const p1 = onRoad(v, slide, b, y0);
    const p2 = onRoad(v, slide, b, y1);
    const p3 = onRoad(v, slide, a, y1);
    g.fillStyle = haze(color, p0.k);
    g.beginPath();
    g.moveTo(p0.x, p0.y);
    g.lineTo(p1.x, p1.y);
    g.lineTo(p2.x, p2.y);
    g.lineTo(p3.x, p3.y);
    g.closePath();
    g.fill();
  };
  const ds: number[] = [];
  for (let d = from; d < 480; d += 24) ds.push(d);
  for (let d = Math.max(480, from); d < PATH_MAX; d *= 1.06) ds.push(d);
  ds.push(PATH_MAX);
  // The pillars, far to near.
  const first = (step: number) => ((((step - (bendWorld % step)) % step) + step) % step) + Math.floor(from / step) * step;
  const pillars: number[] = [];
  for (let d = first(300); d < PATH_MAX; d += 300) if (d >= from) pillars.push(d);
  for (const d of pillars.reverse()) {
    const top = onRoad(v, slide, d, ROAD.base - 2);
    if (top.k < 0.04) continue;
    const foot = onRoad(v, slide, d, v.foot);
    g.fillStyle = haze(sky.deckLo, top.k);
    g.fillRect(top.x - 18 * top.k, top.y, 36 * top.k, foot.y - top.y);
    g.fillStyle = 'rgba(8, 6, 30, 0.16)';
    g.fillRect(top.x + 4 * top.k, top.y, 14 * top.k, foot.y - top.y);
    g.fillStyle = haze(sky.deck, top.k);
    g.fillRect(top.x - 24 * top.k, top.y, 48 * top.k, 8 * top.k);
  }
  // The deck, far to near, each piece reaching a little into the farther one so no seam shows.
  for (let j = ds.length - 2; j >= 0; j--) {
    const a = ds[j];
    const b = ds[j + 1] + (ds[j + 1] - a) * 0.15;
    quad(a, b, ROAD.rail - 10, ROAD.rail - 6, sky.deckLo);
    quad(a, b, ROAD.rail, ROAD.lip, sky.asphalt);
    quad(a, b, ROAD.lip, ROAD.base, sky.deck);
    quad(a, b, ROAD.lip, ROAD.lip + 2, Wd.mix(sky.deck, sky.rim, 0.55));
    quad(a, b, ROAD.base - 6, ROAD.base, sky.deckLo);
    if (onRoad(v, slide, a, ROAD.rail).k > 0.1) {
      const edge = Wd.mix(sky.asphalt, sky.line, 0.45);
      quad(a, b, ROAD.rail + 4, ROAD.rail + 6, edge);
      quad(a, b, ROAD.lip - 5, ROAD.lip - 3, edge);
    }
  }
  const mid = (ROAD.far + ROAD.near) / 2 - 3;
  for (let d = first(64); d < PATH_MAX; d += 64) {
    if (onRoad(v, slide, d, mid).k < 0.14) break;
    if (d >= from) quad(d, d + 34, mid, mid + 3, Wd.mix(sky.asphalt, sky.line, 0.85));
  }
  // The far rail's posts, while they are big enough to see.
  for (let d = first(46); d < PATH_MAX; d += 46) {
    const top = onRoad(v, slide, d, ROAD.rail - 10);
    if (top.k < 0.3) break;
    if (d < from) continue;
    g.fillStyle = haze(sky.deckLo, top.k);
    g.fillRect(top.x, top.y, 3 * top.k, onRoad(v, slide, d, ROAD.rail).y - top.y);
  }
}

/** A car of the hook's stopped line out on the far road: its body while it is big enough to see, and its brake lights,
 *  which carry all the way to the horizon (from behind, its headlights don't show). Deep red, so a thousand of them on
 *  top of each other near the horizon still read as red light, not white. */
function drawFarCar(g: G, c: Car, p: OnRoad, s: number, t: number, look: Look): void {
  const body = s > 0.2;
  if (body) paintCar(g, c, p.x, p.y, s, t, look);
  const tail = (0.45 + 0.35 * c.brake) * clamp(p.k * 3) ** 0.8;
  T.drawGlow(g, '#ff2a1c', body ? p.x - 36 * s : p.x, p.y - 18 * s, Math.max(2.6, 24 * s), tail);
}
/** A car of the close's queue out past the bend (FAR), `d` px into it: whole while near, then only its tail light, which
 *  shows while it keeps its distance on screen from the next one shown. */
function drawPastBend(g: G, plan: Plan, c: Car, L: number, d: number, slide: number, t: number, look: Look): void {
  const y = c.y ?? LANES[L].y;
  const s = c.s ?? LANES[L].s;
  const p = onRoad(LOW_VIEW, slide, d, y);
  const q = onRoad(LOW_VIEW, slide, d + plan.space, y);
  // The car shrinks toward its back at half its light's height, so it stays on its lane and its light stays on it; and
  // while the bend slides in, crowding the road on screen, it is never so long that it reaches `FAR.clear` px short of
  // where the next car in its lane is.
  const k = s * p.k;
  const fits = (q.x - p.x - TAIL.x * k - HALF_CAR * s * q.k - FAR.clear) / ((HALF_CAR - TAIL.x) * k);
  const body = clamp(Math.min(1 - prog(d, FAR.whole, FAR.gone), fits));
  const x = p.x + TAIL.x * k * (1 - body);
  const at = p.y + (TAIL.y / 2) * k * (1 - body);
  if (body > 0.01) paintCar(g, c, x, at, k * body, t, look);
  // How far apart this lane's lights are on screen here, with the camera at rest, and so how many halvings they need.
  const a = onRoad(LOW_VIEW, 0, d - plan.space / 2, y);
  const b = onRoad(LOW_VIEW, 0, d + plan.space / 2, y);
  const need = Math.log2(FAR.gap / Math.hypot(b.x - a.x, b.y - a.y));
  // This car's light lasts as many halvings as there are twos in m.
  let keep = 0;
  for (let n = c.m; keep < 12 && n % 2 === 0; n /= 2) keep++;
  const thin = 1 - easeInOut(clamp((need - keep) / 0.25 + 1));
  const lane = L === 0 ? easeInOut(prog(p.k, FAR.lane0, FAR.lane1)) : 1;
  drawTail(g, x, at, k * body, (c.tail ?? 0) * thin * lane);
}

// --- The hook: April's jam, ahead of time ---------------------------------------------------------------------------------

const HOOK_SKY = Wd.skyAt(4);
/** The hook's sky up close: the sun half-sunk on the far hills about 60% across, where the wide has it, so the corner's
 *  mark and date sit on plain sky and the cut to the wide leaves it in place; as big as the wide's at this zoom. */
const HOOK_TIGHT_SKY: Sky = { ...HOOK_SKY, sunX: 700, sunY: 440, sunR: 44 };
/** The hook's jam, a lane at a time: each car's place along its road, from the front of the queue near the horizon back
 *  past the frame's left edge. */
const HOOK_LANES: Float64Array[] = LANES.map((_, L) => {
  const xs: number[] = [];
  let x = PATH_MAX - 200 - L * 44;
  for (let m = 0; x > -700; m++) {
    xs.push(x);
    x -= JAM_GAP + 14 * hash(m * 3.7 + L * 1.3);
  }
  return Float64Array.from(xs);
});
/** Car m of the hook's lane L at t: where it is along the road, crawling stop-and-go, and its brake lights. */
function hookCar(L: number, m: number, t: number): Car {
  const phase = 120 - m * CRAWL.lag;
  const c = crawl(t + phase);
  return { id: m * 2 + L, m, lane: L, x: HOOK_LANES[L][m] + c.d - crawl(phase).d, v: 0, brake: 1 - 0.5 * c.moving };
}

/** The world's near ground with its ridge `lift` px higher, filled down to the stage's bottom edge. */
function drawRaisedGround(g: G, sky: Sky, camX: number, lift: number): void {
  g.save();
  g.translate(0, -lift);
  Wd.drawForeground(g, sky, camX);
  g.restore();
  g.fillStyle = sky.ground;
  g.fillRect(0, H - lift - 1, W, lift + 1);
}

/** The hook's ground, this much higher than the world's, so the viaduct stands on it above the captions up this close. */
const HOOK_LIFT = 55;
/** Up close at sunset: the jam nose to tail, every window glared over, brake lights on, the camera easing in. */
function hookTight(g: G, t: number): void {
  const sky = HOOK_TIGHT_SKY;
  const zoom = lerp(2.0, 2.2, easeInOut(prog(t, 0, HOOK_CUT)));
  const camX = -10 * t;
  const look: Look = { sky, tint: 1, revealX: Infinity };
  g.save();
  lookThrough(g, zoom, clampFocus(zoom, { x: 640, y: 506 }));
  Wd.drawSky(g, sky, t, camX, false);
  Wd.drawHills(g, sky, camX);
  Wd.drawRoad(g, sky, camX);
  for (const [L, lane] of LANES.entries()) {
    for (let m = 0; m < HOOK_LANES[L].length; m++) {
      const c = hookCar(L, m, t);
      const x = c.x - camX;
      if (x > W + EDGE || x < -EDGE) continue;
      castShadow(g, x, lane.y, lane.s, sky);
      paintCar(g, c, x, lane.y, lane.s, t, look);
    }
  }
  drawRaisedGround(g, sky, camX, HOOK_LIFT);
  g.restore();
}

/** The wide's near ridge, this much higher than the world's: the hillside the road comes off, its near pillars
 *  standing on it above the captions. */
const HIGH_LIFT = 62;

/** High and wide, still: the same jam as one long line of lights, round a bend and away to the horizon. */
function hookWide(g: G, t: number): void {
  const sky = HOOK_SKY;
  drawHighLand(g, sky);
  drawRibbon(g, HIGH_VIEW, 0, 0, sky, -HIGH_VIEW.bend - 60);
  drawRaisedGround(g, sky, 0, HIGH_LIFT);
  const look: Look = { sky, tint: 1, revealX: Infinity };
  for (const [L, lane] of LANES.entries()) {
    for (let m = 0; m < HOOK_LANES[L].length; m++) {
      const c = hookCar(L, m, t);
      if (c.x < -HIGH_VIEW.bend - 80) break;
      const p = onRoad(HIGH_VIEW, 0, c.x, lane.y);
      drawFarCar(g, c, p, lane.s * p.k, t, look);
    }
  }
}

const ridgeY = (x: number, base: number, amp: number, seed: number) =>
  base - amp * (0.55 * Math.sin(x * 0.0041 + seed) + 0.3 * Math.sin(x * 0.0107 + seed * 2.3) + 0.15 * Math.sin(x * 0.026 + seed * 4.1));
/** A band of hills from its ridge down, `freq` times as rolling as a near one. */
function hills(g: G, base: number, amp: number, seed: number, freq: number, color: string): void {
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, H);
  for (let x = 0; x <= W + 8; x += 8) g.lineTo(x, ridgeY(x * freq, base, amp, seed));
  g.lineTo(W, H);
  g.closePath();
  g.fill();
}
/** The country under the hook's wide: the sunset sky, the sun on the far hills, and bands of hills nearer and nearer. */
function drawHighLand(g: G, sky: Sky): void {
  const hz = HIGH_VIEW.hz;
  const lg = g.createLinearGradient(0, 0, 0, hz);
  lg.addColorStop(0, sky.top);
  lg.addColorStop(0.62, sky.mid);
  lg.addColorStop(1, sky.low);
  g.fillStyle = lg;
  g.fillRect(0, 0, W, H);
  T.drawGlow(g, sky.sun, HIGH_SUN_X, hz - 6, 320, 0.55);
  g.fillStyle = sky.sun;
  g.beginPath();
  g.arc(HIGH_SUN_X, hz - 6, 44, 0, Math.PI * 2);
  g.fill();
  hills(g, hz + 2, 5, 1.3, 2.4, Wd.mix(sky.far, sky.low, 0.5));
  hills(g, hz + 16, 8, 4.1, 1.8, Wd.mix(sky.far, sky.low, 0.25));
  hills(g, hz + 44, 12, 2.2, 1.3, sky.far);
  hills(g, hz + 100, 18, 7.7, 1, Wd.mix(sky.far, sky.hill, 0.6));
  hills(g, hz + 200, 26, 5.3, 0.8, sky.hill);
  hills(g, hz + 340, 34, 3.1, 0.6, Wd.mix(sky.hill, sky.near, 0.7));
  const hg = g.createLinearGradient(0, hz - 30, 0, hz + 60);
  hg.addColorStop(0, T.withAlpha(sky.low, 0));
  hg.addColorStop(0.5, T.withAlpha(sky.low, 0.35));
  hg.addColorStop(1, T.withAlpha(sky.low, 0));
  g.fillStyle = hg;
  g.fillRect(0, hz - 30, W, 90);
}

// --- The plan ----------------------------------------------------------------------------------------------------------

interface Racer {
  id: number;
  /** When it hops, gets as far as it gets, and is back down: the winner in the gap as it takes the coin, the rest in
   *  their places. */
  t0: number;
  arrive: number;
  back: number;
  /** How high it hops, as a share of HOP. */
  height: number;
  won: boolean;
}
interface Race {
  jump: Jump;
  /** When its gap starts to open, clearing the race before's marks. */
  open: number;
  /** When its coin shows over the gap. */
  coin: number;
  racers: Racer[];
}
export interface Plan {
  story: Story;
  /** The story's date at t, in the world scenes. */
  dateAt: (t: number) => string;
  cars: Stream;
  races: Race[];
  /** The camera's x along the road at t, from dawn on, and the close's bend's. */
  cam: (t: number) => number;
  bendX: number;
  /** How far apart the released cars run in each lane, px. */
  space: number;
}

export function planFilm(story: Story): Plan {
  // January from dawn, pump.fun's day on its alert; March at noon, at its busiest on "a hundredfold"; April's jam, its
  // failures' day, and the fix's.
  const date = keyed([
    [S.factory, dayMs('2024-01-01')],
    [B.pumpFun, dayMs(NEWS.pumpFun)],
    [S.record, dayMs(NEWS.pumpFun)],
    [S.record + 0.4, dayMs('2024-03-01')],
    [B.hundred + 0.4, dayMs(story.busiest.day)],
    [ended('record', 'than a'), dayMs(story.busiest.day)],
    [S.jam + 0.3, dayMs('2024-04-01')],
    [B.oneDay, dayMs(NEWS.failed)],
    [S.fix, dayMs(NEWS.failed)],
    [S.fix + 1.5, dayMs(NEWS.fix)],
  ]);
  const dateAt = (t: number) => isoDay(date(t));
  // The road is as busy as Solana's DEX trading that day, against its busiest week; at dawn it wakes up to it.
  const wake = (t: number) => (t < S.record ? lerp(0.25, 1, easeInOut(prog(t, S.factory, B.clicks))) : 1);
  const gap = (t: number) => (W + 200) / (1 + 14 * (clamp(story.traffic(dateAt(t)) / story.busiest.usd) * wake(t)) ** 0.7);
  const free = buildStream(S.factory, DURATION, camXAt, CAR_SPEED, gap, JAM.at, JAM.stood, RELEASE, { behind: 90, ahead: 220, aheadGap: 124 });
  const { races, closeUps, jumps } = planRaces(free);
  const raced: Stream = { ...free, closeUps, jumps };
  // Once going, the cars run as far apart as the road's traffic that day has them.
  const space = gap(RELEASE.t0);
  const jump = races[0]?.jump;
  const goes = releaseTimes(raced, jump && { lane: jump.lane, m: jump.behind }, space);
  const timed: Stream = { ...raced, lanes: raced.lanes.map((ln, L) => ({ ...ln, go: goes[L] })) };
  const lead = leadOf(timed, jump);
  // From here the traffic is placed in the frame of the close's camera.
  const cam = lead ? closeCamera(timed, lead) : camXAt;
  const cars: Stream = { ...timed, lead, cam };
  return { story, dateAt, cars, races, cam, bendX: cam(CLOSE.end) + BEND_AT, space };
}

/** When each car moves off (RELEASE). Each lane's cars, front to back as they stand when the queue moves off (a bot that
 *  jumped the queue where it landed), are given places in a column one `space` apart, the other lane `stagger` of a
 *  space ahead of the cream car's (`hero`), and each moves off when it has to, to be in its place once up to speed. The
 *  cream car keeps its place in its lane, and the other lane, which it pulls into, leaves it room: no car of that lane
 *  is nearer it than 1 + stagger spaces ahead or 2 - stagger behind. The first car in the frame moves off at RELEASE.t0;
 *  none of the cars ahead of it, out of sight, before the road has stopped. */
function releaseTimes(st: Stream, hero: { lane: number; m: number } | undefined, space: number): Float64Array[] {
  const t0 = RELEASE.t0;
  const cam0 = st.cam(t0);
  const lanes = st.lanes.map((ln, L) => {
    const x = jamX(st, L, t0);
    const at = Float64Array.from(ln.z, (_, m) => x(m) + cam0);
    for (const j of st.jumps) if (j.lane === L) at[j.winner] = (at[j.ahead] + at[j.behind]) / 2;
    return { at, order: Array.from(ln.z, (_, m) => m).sort((a, b) => at[b] - at[a]) };
  });
  const own = hero?.lane ?? 0;
  const anchor = hero?.m ?? lanes[own].order.find((m) => lanes[own].at[m] - cam0 <= W)!;
  const x0 = lanes[own].at[anchor];
  const skip = hero ? 1 : 0;
  const places = lanes.map(({ at, order }, L) => {
    const place = new Float64Array(at.length);
    if (L === own) {
      const i0 = order.indexOf(anchor);
      order.forEach((m, i) => (place[m] = x0 - (i - i0) * space));
      return place;
    }
    // Nearest first, ahead of the cream car's place as the queue moves off, and level with it or behind.
    const ahead = order.filter((m) => at[m] > x0 + JAM_GAP / 2).reverse();
    const behind = order.filter((m) => at[m] <= x0 + JAM_GAP / 2);
    ahead.forEach((m, j) => (place[m] = x0 + (j + skip + RELEASE.stagger) * space));
    behind.forEach((m, j) => (place[m] = x0 - (j + skip + 1 - RELEASE.stagger) * space));
    return place;
  });
  // A car is in place once up to speed if it moves off (at - place) / v later than the column's clock, which starts
  // as the first car in the frame moves off.
  const lag = (L: number, m: number) => (lanes[L].at[m] - places[L][m]) / RELEASE.v;
  let first = Infinity;
  for (const [L, { at }] of lanes.entries()) for (let m = 0; m < at.length; m++) if (at[m] - cam0 + 20 * LANES[L].s <= W) first = Math.min(first, lag(L, m));
  return lanes.map(({ at }, L) => Float64Array.from(at, (_, m) => Math.max(JAM.stood, t0 - first + lag(L, m))));
}

/** The races, in the far lane: for each, the human car nearest where its gap is to open, with a bot right behind it,
 *  which wins, and the bots below and behind that one, which lose. The queue ahead of the human closes up
 *  on the car ahead, leaving the gap in front of it, and once the races are done the queue behind the last one closes
 *  up too. */
function planRaces(st: Stream): { races: Race[]; closeUps: CloseUp[]; jumps: Jump[] } {
  const races: Race[] = [];
  const closeUps: CloseUp[] = [];
  const jumps: Jump[] = [];
  const used = new Set<number>();
  // The stretch of the far lane that closes up next: behind the last race's human car, but its winner, which has gone.
  let lo = -1;
  let skip = -1;
  for (const [k, r] of RACES.entries()) {
    const [far, near] = carsAt(st, r.open);
    const human = far
      .filter((c, i) => i > 0 && i + 1 < far.length && c.m >= lo + 3 && !isBot(c) && isBot(far[i + 1]))
      .sort((a, b) => Math.abs(a.x - r.near) - Math.abs(b.x - r.near))[0];
    if (!human) continue;
    const winner = far.find((c) => c.m === human.m + 1)!;
    const jump: Jump = { lane: 0, ahead: human.m - 1, behind: human.m, winner: winner.m, hop: r.hop, take: r.take };
    closeUps.push({ lane: 0, lo, hi: human.m, skip, t0: r.open, t1: r.opened });
    jumps.push(jump);
    lo = human.m;
    skip = winner.m;
    // Its rivals, nose to tail with it below its place and behind it: they hop as it does, but boxed in, they only come
    // down where they were, clear of the human car.
    const rest = [near.find((c) => Math.abs(c.x - winner.x) < JAM_GAP / 2), far.find((c) => c.m === winner.m + 1)].filter(
      (c): c is Car => !!c && isBot(c) && !used.has(c.id),
    );
    const racers: Racer[] = [
      { id: winner.id, t0: r.hop, arrive: r.take, back: r.take, height: 1, won: true },
      ...rest.map((c, i) => {
        const t0 = r.hop + 0.1 + 0.08 * i;
        return { id: c.id, t0, arrive: t0 + RIVAL_HOP, back: t0 + 2 * RIVAL_HOP, height: 0.6 + 0.2 * hash(c.id * 2.3 + k), won: false };
      }),
    ];
    for (const q of racers) used.add(q.id);
    races.push({ jump, open: r.open, coin: r.coin, racers });
  }
  closeUps.push({ lane: 0, lo, hi: Infinity, skip, t0: TIDY.t0, t1: TIDY.t1 });
  return { races, closeUps, jumps };
}

/** The close ends on the human car the bots first leapt over, leading the queue into the bend: it pulls into the near
 *  lane, into the room left for it there, `CLOSE.change` s after it moves off, once clear of the car beside it. */
function leadOf(st: Stream, jump: Jump | undefined): Lead | undefined {
  if (!jump) return undefined;
  const t0 = releaseAt(st, jump.lane, jump.behind) + CLOSE.change;
  return { lane: jump.lane, m: jump.behind, t0, t1: t0 + 0.8 };
}
/** The close's camera, x along the road: the world scenes' until the cream car moves off; then with it, and a little
 *  faster, so the car comes back from where it stood to `follow` in the frame, whole, by the time the traffic starts to
 *  slow; then it eases to rest as the traffic slows, the car rolling on ahead of it to a third of the frame. */
function closeCamera(st: Stream, lead: Lead): (t: number) => number {
  const go = releaseAt(st, lead.lane, lead.m);
  const v = RELEASE.v;
  const follow = W / 3 - (v * CLOSE.pace * CLOSE.ease) / 2;
  const back = laneX(st, lead.lane, go)(lead.m) - follow;
  const e0 = CLOSE.rest - CLOSE.ease;
  const smooth = (u: number) => u * u * (3 - 2 * u);
  const track = (t: number) => rolled(st, go, t).d + back * smooth(prog(t, go, e0));
  const at0 = track(e0);
  return (t) => {
    if (t <= e0) return camXAt(t) + track(t);
    const u = Math.min(1, (t - e0) / CLOSE.ease);
    return camXAt(t) + at0 + v * CLOSE.ease * (u - (u ** 3 - u ** 4 / 2));
  };
}

/** How high a racing bot hops: over the car ahead, and no higher. */
const HOP = 56;
/** A rival's hop takes this long up, and as long down. */
const RIVAL_HOP = 0.26;
/** How far a rival leans toward the gap as it hops: the jam leaves it no more room than this. */
const LEAN = 6;
/** A racing bot's way from its place at t: the winner in a low arc over the car ahead, landing in the gap as it takes
 *  the coin; its rivals hop where they are, toward the gap's lane, and drop back into their places. */
function leapOf(plan: Plan, c: Car, t: number): { dx: number; dy: number } | undefined {
  for (const race of plan.races) {
    const q = race.racers.find((r) => r.id === c.id);
    if (!q || t < q.t0 || t >= q.back) continue;
    const toLane = LANES[race.jump.lane].y - LANES[c.lane].y;
    if (q.won) {
      const u = prog(t, q.t0, q.back);
      const s = easeInOut(u);
      return { dx: (jumpedX(plan.cars, race.jump, t) - c.x) * s, dy: toLane * s - HOP * q.height * Math.sin(Math.PI * u) };
    }
    const out = t < q.arrive;
    const u = out ? prog(t, q.t0, q.arrive) : prog(t, q.arrive, q.back);
    const s = out ? easeOut(u) : 1 - easeInOut(u);
    const lift = HOP * q.height * (out ? Math.sin((Math.PI / 2) * u) : Math.cos((Math.PI / 2) * u));
    return { dx: LEAN * s, dy: (toLane / 2) * s - lift };
  }
  return undefined;
}

// --- The world scenes ------------------------------------------------------------------------------------------------------

/** The sun's height at noon, and the height below which it counts as low over the hills (the sunset's is 404). */
const SUN_TOP = Wd.skyAt(3).sunY;
const SUN_LOW = Wd.HORIZON - 50;
/** The world's sky, with the sun drawn here: its butter-gold disc in a warm bloom, half as wide as the world's own, by
 *  day (no light in the series is white), turning into the sunset's own gold and bloom as the day goes to it. The camera
 *  looks `down` px below the stage's middle; a sun high in the sky is drawn that much lower too, so it stays where it
 *  was in the frame, clear of its top, while one low over the hills stays on them. */
function drawSky(g: G, sky: Sky, daylight: number, t: number, camX: number, down: number): void {
  Wd.drawSky(g, { ...sky, sunR: 0 }, t, camX, false);
  if (sky.sunR <= 0.5) return;
  const high = clamp((SUN_LOW - sky.sunY) / (SUN_LOW - SUN_TOP));
  const { sunX: x, sunR: r } = sky;
  const y = sky.sunY + down * high;
  const dusk = clamp(daylight - 3);
  T.drawGlow(g, sky.sun, x, y, r * 6, 0.5 * dusk);
  if (dusk < 1) {
    const bloom = g.createRadialGradient(x, y, r * 0.95, x, y, r * 3);
    bloom.addColorStop(0, T.withAlpha(T.GOLD_HI, 0.7 * (1 - dusk)));
    bloom.addColorStop(0.35, T.withAlpha(T.GOLD, 0.28 * (1 - dusk)));
    bloom.addColorStop(1, T.withAlpha(T.GOLD, 0));
    g.fillStyle = bloom;
    g.beginPath();
    g.arc(x, y, r * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = Wd.mix(sky.sun, T.GOLD_HI, 0.85 * (1 - dusk));
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function world(g: G, plan: Plan, t: number): void {
  const daylight = DAYLIGHT(t);
  const sky = Wd.skyAt(daylight);
  const camX = plan.cam(t);
  const { zoom, focus } = shotAt(t);
  const lead = plan.cars.lead;
  const look: Look = {
    sky,
    tint: TINT(t),
    revealX: revealX(t, zoom, focus),
    lead: lead && { id: lead.m * 2 + lead.lane, warmth: easeInOut(prog(t, lead.t0, lead.t1 + 1)) },
  };
  // Past the bend, once it is near enough to show, the road turns away to the horizon.
  const bend = plan.bendX - camX;
  const far = bend < W + 200;
  const slide = bend - LOW_VIEW.bend;
  const lanes = carsAt(plan.cars, t, far ? bend + PATH_MAX : W + EDGE);
  g.save();
  lookThrough(g, zoom, focus);
  drawSky(g, sky, daylight, t, camX, focus.y - H / 2);
  Wd.drawHills(g, sky, camX);
  // Behind the road: pump.fun's factory, its heap and the coins coming out of it, and Mert.
  drawPumpFun(g, t, sky, camX, zoom, focus);
  drawHeap(g, t, camX);
  drawCoins(g, t, camX);
  drawMert(g, t, zoom, focus);
  let near = lanes;
  if (far) {
    drawRibbon(g, LOW_VIEW, slide, plan.bendX, sky, -24);
    // Out there, the queue the cream car leads (FAR), each car once its back is past the bend, the farthest first.
    const past = (c: Car) => c.x - HALF_CAR * (c.s ?? LANES[c.lane].s) > bend;
    const out = lanes.flatMap((cars, L) => cars.filter(past).map((c) => ({ c, L })));
    out.sort((a, b) => b.c.x - a.c.x || a.L - b.L);
    for (const { c, L } of out) drawPastBend(g, plan, c, L, c.x - bend, slide, t, look);
    near = lanes.map((cars) => cars.filter((c) => !past(c)));
    g.save();
    g.beginPath();
    g.rect(-W, 0, bend + W, H);
    g.clip();
  }
  Wd.drawRoad(g, sky, camX);
  if (far) g.restore();
  drawPatch(g, t, sky, camX);
  drawTraffic(g, plan, near, t, look);
  drawScan(g, t, zoom, focus);
  drawRace(g, plan, t);
  Wd.drawForeground(g, sky, camX);
  // Past the stage's bottom edge, where the camera looks: more of the same ground.
  g.fillStyle = sky.ground;
  g.fillRect(0, H - 1, W, focus.y + H / 2 / zoom - H + 2);
  drawEngineers(g, t, camX);
  drawJamStats(g, t);
  g.restore();
  drawDateChip(g, t, plan);
}

/** The light, a point the size of the one on Mert's phone, in a tight glow (px in the frame), and the height of the
 *  cars' windows it runs along. */
const SCAN = { r: 5, glow: 18, y: 500 } as const;
/** Where the light is at t (world), on "nobody inside": it leaves Mert's raised phone, drops onto the jam beside him
 *  in its first quarter, picking up speed, and runs out along the windows, away from him, at an even pace until it is
 *  past the frame's left edge. */
function scanAt(t: number, zoom: number, focus: Pt): Pt {
  const u = prog(t, REVEAL.t0, REVEAL.t1);
  const from = toWorld(zoom, focus, mertLamp(zoom, focus));
  const to = toWorld(zoom, focus, { x: -SCAN.glow, y: 0 }).x;
  const pick = 0.25;
  const run = u < pick ? (u * u) / (2 * pick) : u - pick / 2;
  const drop = Math.min(1, u / pick);
  return { x: lerp(from.x, to, run / (1 - pick / 2)), y: lerp(from.y, SCAN.y, drop * drop * (3 - 2 * drop)) };
}
/** Cars right of this x show who is inside: none before the light, those it has passed, and all of them after, as
 *  what it shows stays (the fix cleared the jam, not the bots). */
function revealX(t: number, zoom: number, focus: Pt): number {
  if (t < REVEAL.t0) return Infinity;
  if (t > REVEAL.t1) return -Infinity;
  return scanAt(t, zoom, focus).x;
}
/** Before it drops, the light shows as a point on Mert's phone for this long, so it is seen to come from there. */
const SPARK = 0.3;
/** The light: that point on the phone, and then the same point on its way, the front of what it shows, so each car
 *  turns as it passes. */
function drawScan(g: G, t: number, zoom: number, focus: Pt): void {
  if (t < REVEAL.t0 - SPARK || t > REVEAL.t1 + 0.2) return;
  const p = t < REVEAL.t0 ? toWorld(zoom, focus, mertLamp(zoom, focus)) : scanAt(t, zoom, focus);
  const a = easeOut(prog(t, REVEAL.t0 - SPARK, REVEAL.t0 - SPARK + 0.1)) * (1 - prog(t, REVEAL.t1, REVEAL.t1 + 0.2));
  T.drawLightGlow(g, p.x, p.y, SCAN.glow / zoom, 0.9 * a);
  g.fillStyle = T.withAlpha(T.GOLD_HI, a);
  g.beginPath();
  g.arc(p.x, p.y, SCAN.r / zoom, 0, Math.PI * 2);
  g.fill();
}

/** How far over its coin the named gap's tag hangs: clear of the top of the winner's hop. */
const TAG_UP = 100;
/** The price gaps the bots race for: one of pump.fun's coins hanging low over each gap, gone in a flash of light as the
 *  winner lands on it. */
function drawRace(g: G, plan: Plan, t: number): void {
  for (const [k, race] of plan.races.entries()) {
    const take = race.jump.take;
    if (t < race.coin || t > take + 0.35) continue;
    const x = jumpedX(plan.cars, race.jump, t);
    const y = LANES[race.jump.lane].y - 40 + Math.sin(t * 3 + k) * 2;
    if (t < take) {
      const a = clamp(easeBack(prog(t, race.coin, race.coin + 0.3)), 0, 1.15);
      drawPrize(g, x, y, 16 * a, clamp(a), 0.8 + 0.2 * Math.cos(t * 5 + k));
      if (k === NAMED_RACE) T.onHud(g, () => T.drawTag(g, 'a price gap', x, y - TAG_UP, clamp(a), '#fff6e6', 22));
    } else {
      const u = prog(t, take, take + 0.35);
      if (k === NAMED_RACE) T.onHud(g, () => T.drawTag(g, 'a price gap', x, y - TAG_UP, 1 - u, '#fff6e6', 22));
      T.drawLightGlow(g, x, y, 40 + 40 * u, 0.8 * (1 - u));
      T.drawSparkle(g, x, y - 4, 22 * (1 - 0.5 * u), 1 - u, T.GOLD_HI);
    }
  }
}

/** The jam's day, and the share of the cars that made the trip for nothing. */
function drawJamStats(g: G, t: number): void {
  const a = easeOut(prog(t, B.oneDay - 0.1, B.oneDay + 0.4)) * (1 - prog(t, B.mert - 0.3, B.mert + 0.2));
  if (a <= 0.01) return;
  const b = easeBack(prog(t, B.nothing - 0.1, B.nothing + 0.35));
  T.onHud(g, () => {
    T.drawLabel(g, fmt(NEWS.failed), 640, 236, 26, a, '#fff6e6', 'center', 800);
    if (b <= 0.01) return;
    const label = `${Math.round(FAILED_SHARE * 100)}% failed`;
    setFont(g, 52, 800, 0);
    const w = g.measureText(label).width;
    T.drawLabel(g, label, 664, 300, 52 * clamp(b, 0, 1.15), clamp(b) * a, '#fff6e6', 'center', 800);
    Wd.drawMiss(g, 664 - w / 2 - 36, 282, 1.6, clamp(b) * a);
  });
}

// --- Dawn: pump.fun's factory and its heap -------------------------------------------------------------------------------

/** How much of pump.fun's heap is on it at t, 0 to 1, from the first coin's landing: a small pile by "Within six
 *  months", and a heap by "over a million". */
const HEAP_GROWTH = keyed([
  [HERO.land, 0],
  [B.sixMonths, 0.1],
  [B.million + 0.2, 0.93],
  [S.record + 1, 1],
]);
const heapAt = (t: number) => (t < HERO.land ? 0 : Math.max(0.004, HEAP_GROWTH(t)));
/** The heap's half width and height when `grown` of its coins are on it: a pile keeps its shape as it grows. */
const heapSize = (grown: number) => ({ hw: HEAP.w * Math.sqrt(grown), h: HEAP.h * Math.sqrt(grown) });
/** The top of the heap at world x when it is `grown` of the way up, or the road's rail beyond it: a mound with a few
 *  lumps in it, as a pile has. */
function heapTop(x: number, grown: number): number {
  const { hw, h } = heapSize(grown);
  const u = (x - HEAP.x) / hw;
  if (Math.abs(u) >= 1) return ROAD.rail;
  return ROAD.rail - h * (1 - u * u) ** 1.25 * (1 + 0.07 * Math.sin(u * 8.3) - 0.045 * Math.sin(u * 19.1));
}
/** Coins of every colour, a new coin each: none of them gold, which is light in this run. */
const COIN_COLORS = ['#ff7a5c', '#5fd3c0', '#b59cff', '#6cc3ff', '#ff9fb2', '#7dffb0', '#f3e6c8'];
/** The heap's coins are a little darker the lower they lie on it, in the road's shade at its foot: each colour's face
 *  and the edge under it, a shade at a time, and the ring on each face, fainter the lower it lies. */
const HEAP_SHADES = [0, 0.07, 0.14, 0.21, 0.28, 0.35];
const COIN_SHADES = COIN_COLORS.map((c) =>
  HEAP_SHADES.map((k) => {
    const face = Wd.mix(c, '#1a1030', k);
    return { face, under: Wd.mix(face, '#1a1030', 0.3) };
  }),
);
const HEAP_RINGS = HEAP_SHADES.map((_, i) => `rgba(255, 248, 232, ${0.4 - 0.05 * i})`);
interface HeapCoin {
  x: number;
  y: number;
  r: number;
  color: number;
  /** How wide it shows, turned a little away, 0 to 1, and how grown the heap is once it shows. */
  tilt: number;
  at: number;
}
/** How far over the heap's outline a coin on its top may stand, a share of its radius: its top is lumpy at the coins'
 *  own size too. */
const HEAP_POKE = 0.7;
/** The heap is all coins, overlapping: one in each cell of a loose brick pattern under its fullest outline (world x,
 *  y), each showing once the heap has grown out and up to it, over the ones that showed before it. */
const HEAP_COINS: HeapCoin[] = (() => {
  const out: HeapCoin[] = [];
  const shows = (x: number, y: number, r: number, grown: number) => Math.abs(x - HEAP.x) < heapSize(grown).hw && y >= heapTop(x, grown) - HEAP_POKE * r;
  let i = 0;
  for (let row = 0; row < 26; row++) {
    for (let x0 = HEAP.x - HEAP.w + (row % 2) * 4; x0 <= HEAP.x + HEAP.w; x0 += 8, i++) {
      const x = x0 + (hash(i * 3.1 + 0.2) - 0.5) * 5;
      const y = ROAD.rail + 6 - row * 7 + (hash(i * 5.3 + 0.7) - 0.5) * 4;
      const r = 5.8 + 2.6 * hash(i * 2.3 + 0.1);
      if (!shows(x, y, r, 1)) continue;
      let lo = 0;
      let hi = 1;
      for (let k = 0; k < 24; k++) {
        const mid = (lo + hi) / 2;
        if (shows(x, y, r, mid)) hi = mid;
        else lo = mid;
      }
      out.push({ x, y, r, color: Math.floor(hash(i * 6.7 + 0.4) * COIN_COLORS.length), tilt: 0.6 + 0.4 * hash(i * 9.1 + 0.3), at: hi });
    }
  }
  return out.sort((a, b) => a.at - b.at);
})();
/** A few coins spilled at its foot, standing where they rolled to (world x), each there once the heap has spread out
 *  near it. */
const SPILLED = [-1.13, -1.05, 1.04, 1.1, 1.17, 1.25].map((u, k) => ({
  x: HEAP.x + u * HEAP.w,
  r: 6 + 2 * hash(k * 4.7 + 0.3),
  color: Math.floor(hash(k * 8.3 + 0.6) * COIN_COLORS.length),
  tilt: k % 3 === 1 ? 0.35 : 0.75 + 0.25 * hash(k * 2.9 + 0.5),
}));
/** One of the heap's coins: the edge under it, its face and the ring on it. */
function heapCoin(g: G, x: number, y: number, r: number, tilt: number, color: number, shade: number): void {
  const s = COIN_SHADES[color][shade];
  g.fillStyle = s.under;
  g.beginPath();
  g.ellipse(x, y + Math.max(0.9, r * 0.12), r * tilt, r, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = s.face;
  g.beginPath();
  g.ellipse(x, y, r * tilt, r, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = HEAP_RINGS[shade];
  g.beginPath();
  g.ellipse(x, y, r * tilt * 0.62, r * 0.62, 0, 0, Math.PI * 2);
  g.stroke();
}

function drawToken(g: G, x: number, y: number, r: number, color: string, squash = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(Math.max(0.15, squash), 1);
  g.fillStyle = Wd.mix(color, '#1a1030', 0.3);
  g.beginPath();
  g.arc(0, Math.max(0.9, r * 0.1), r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255, 248, 232, 0.7)';
  g.lineWidth = Math.max(0.8, r * 0.18);
  g.beginPath();
  g.arc(0, 0, r * 0.62, 0, Math.PI * 2);
  g.stroke();
  g.restore();
}

/** The heap of pump.fun's coins behind the road: nothing but its coins, the lower ones in the road's shade, and a few
 *  spilled at its foot. */
function drawHeap(g: G, t: number, camX: number): void {
  const grown = heapAt(t);
  if (grown <= 0) return;
  const { hw, h } = heapSize(grown);
  const cx = HEAP.x - camX;
  if (cx + HEAP.w * 1.3 < -20 || cx - HEAP.w * 1.3 > W + 20) return;
  // How low a coin lies on the heap as it stands, 0 (its top) to 1 (its foot), as a shade.
  const top = ROAD.rail - h;
  const shadeAt = (y: number) => Math.min(HEAP_SHADES.length - 1, Math.floor(clamp((y - top) / (ROAD.rail + 8 - top)) * HEAP_SHADES.length));
  g.lineWidth = 1.1;
  for (const c of HEAP_COINS) {
    if (c.at > grown) break;
    heapCoin(g, c.x - camX, c.y, c.r, c.tilt, c.color, shadeAt(c.y));
  }
  for (const c of SPILLED) {
    const d = Math.abs(c.x - HEAP.x);
    const a = clamp((hw - 0.88 * d) / (0.08 * d));
    if (a <= 0.01) continue;
    const r = c.r * clamp(easeBack(a), 0, 1.15);
    heapCoin(g, c.x - camX, ROAD.rail - 0.85 * c.r, r, c.tilt, c.color, 3);
  }
}

/** One of pump.fun's coins, held up big: its own green, with a soft glow and a shine. */
function drawPrize(g: G, x: number, y: number, r: number, a: number, squash = 1): void {
  if (a <= 0.01 || r <= 0.5) return;
  g.save();
  g.globalAlpha *= a;
  T.drawGlow(g, '#7dffb0', x, y, r * 2.8, 0.32);
  drawToken(g, x, y, r, '#7dffb0', squash);
  g.fillStyle = 'rgba(255, 255, 255, 0.6)';
  g.beginPath();
  g.ellipse(x - r * 0.34 * squash, y - r * 0.36, r * 0.15 * squash, r * 0.15, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** pump.fun's coin factory behind the road, the deck hiding its foot (and the button the world draws out front), with
 *  the chute on its side its coins come out of. */
function drawPumpFun(g: G, t: number, sky: Sky, camX: number, zoom: number, focus: Pt): void {
  const x = FACTORY.x - camX;
  if (x < -300 || x > W + 40) return;
  const y = FACTORY.ground;
  g.save();
  g.beginPath();
  g.rect(x - 40, 0, 262, ROAD.rail + 2);
  // Less the empty sign the world draws for no word, and its post down to the roof: the film draws the sign.
  g.moveTo(x + 91, y - 231);
  g.lineTo(x + 129, y - 231);
  g.lineTo(x + 129, y - 189);
  g.lineTo(x + 117, y - 189);
  g.lineTo(x + 117, y - 168);
  g.lineTo(x + 110, y - 168);
  g.lineTo(x + 110, y - 165.5);
  g.lineTo(x + 103, y - 165.5);
  g.lineTo(x + 103, y - 189);
  g.lineTo(x + 91, y - 189);
  g.closePath();
  g.clip('evenodd');
  Wd.drawFactory(g, x, y, sky, t, 0, '', '');
  g.restore();
  drawFactorySign(g, x, y, zoom, focus);
  const cx = CHUTE.x - camX;
  g.fillStyle = Wd.mix('#2f8f68', sky.rim, 0.12);
  g.beginPath();
  g.roundRect(x + 214, CHUTE.y - 12, cx - x - 214, 24, [0, 6, 6, 0]);
  g.fill();
  g.fillStyle = '#10142e';
  g.beginPath();
  g.ellipse(cx, CHUTE.y, 4, 9, 0, 0, Math.PI * 2);
  g.fill();
}

/** pump.fun's sign over the factory, where the world puts it: its board and post, and the name in cream, as idle text
 *  is. As the camera leaves the factory behind, board and name fade out together before the frame's edge reaches them. */
function drawFactorySign(g: G, x: number, y: number, zoom: number, focus: Pt): void {
  setFont(g, 26, 800, 1);
  const w = g.measureText('pump.fun').width + 36;
  const left = (x + 110 - w / 2 - focus.x) * zoom + W / 2;
  const a = clamp((left - 10) / 100);
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = '#1b2045';
  g.beginPath();
  g.roundRect(x + 110 - w / 2, y - 230, w, 40, 10);
  g.fill();
  g.fillRect(x + 104, y - 192, 12, 26);
  g.fillStyle = '#fff6e6';
  g.textAlign = 'center';
  g.textBaseline = 'alphabetic';
  g.fillText('pump.fun', x + 110, y - 201);
  g.restore();
}

/** The coins coming out of the chute: the first, big, on "make", and then the stream, each in a short arc onto the heap
 *  as the heap stands when it gets there. */
function drawCoins(g: G, t: number, camX: number): void {
  const from: Pt = { x: CHUTE.x - camX, y: CHUTE.y };
  if (from.x < -400 || from.x > W + 900) return;
  for (const [k, p] of LAUNCHES.entries()) {
    const u = (t - p) / FLIGHT;
    if (u < 0 || u > 1) continue;
    const grown = heapAt(p + FLIGHT);
    const lx = HEAP.x + (hash(k * 1.7) * 2 - 1) * heapSize(grown).hw * 0.85;
    const to: Pt = { x: lx - camX, y: heapTop(lx, grown) - 4 };
    const arc = 50 + 30 * hash(k * 2.3);
    const cx = lerp(from.x, to.x, u);
    const cy = lerp(from.y, to.y, u) - arc * 4 * u * (1 - u);
    drawToken(g, cx, cy, 8, COIN_COLORS[k % COIN_COLORS.length], Math.abs(Math.cos(u * Math.PI * 2 + k)));
  }
  if (t < HERO.out || t > HERO.land) return;
  // Out of the chute level and then up, under the low dawn sun, growing to full size; a slow turn while it hangs
  // there; then down onto the ground beside the factory, shrinking to one of the heap's own.
  const hang = { x: HERO.at.x - camX, y: HERO.at.y + 3 * Math.sin((t - HERO.up) * 3) };
  const land: Pt = { x: HEAP.x - camX, y: ROAD.rail - 8 };
  let p: Pt;
  let r: number;
  if (t < HERO.up) {
    const u = prog(t, HERO.out, HERO.up);
    p = { x: lerp(from.x, hang.x, easeOut(u)), y: lerp(from.y, hang.y, u * u) };
    r = HERO.r * clamp(easeBack(prog(t, HERO.out, HERO.out + 0.35)), 0, 1.15);
  } else if (t < HERO.drop) {
    p = hang;
    r = HERO.r;
  } else {
    const u = prog(t, HERO.drop, HERO.land);
    p = { x: lerp(hang.x, land.x, easeInOut(u)), y: lerp(hang.y, land.y, u * u) - 30 * Math.sin(Math.PI * u) };
    r = lerp(HERO.r, 8, easeInOut(u));
  }
  drawPrize(g, p.x, p.y, r, 1, 0.82 + 0.18 * Math.cos((t - HERO.out) * 2.6));
}

// --- The fix ------------------------------------------------------------------------------------------------------------

/** The fix: a fresh stretch of road laid on the deck under the front of the queue, on "fix", in a quick wipe along it
 *  from the engineers' end, the right: its top and the deck's face above them turn to new asphalt, opaque, matte and a
 *  little darker than the old, the top's edge line freshly painted mint and the face's top edge a mint `band` thick
 *  enough to read on a phone (no glow), so the work shows on its word while the cars still cover the top. It shows
 *  between and under the cars, and stays where it was laid. */
const PATCH = { w: 360, t0: B.fix - 0.05, t1: B.fix + 0.35, band: 9 } as const;
const PATCH_EDGE = '#62e6a0';
function drawPatch(g: G, t: number, sky: Sky, camX: number): void {
  const laid = easeInOut(prog(t, PATCH.t0, PATCH.t1));
  if (laid <= 0.001) return;
  const w = PATCH.w * laid;
  const x = PATCH_X - camX + PATCH.w - w;
  if (x > W + 60 || x + w < -60) return;
  const fresh = Wd.mix(sky.asphalt, '#0a0c22', 0.3);
  g.fillStyle = fresh;
  g.fillRect(x, ROAD.rail, w, ROAD.base - ROAD.rail);
  g.fillStyle = Wd.mix(fresh, '#05060f', 0.35);
  g.fillRect(x, ROAD.base - 6, w, 6);
  g.fillStyle = PATCH_EDGE;
  g.fillRect(x, ROAD.rail + 4, w, 3);
  g.fillRect(x, ROAD.lip, w, PATCH.band);
  g.fillStyle = T.withAlpha(sky.line, 0.95);
  const mid = (ROAD.far + ROAD.near) / 2 - 3;
  for (let wx = Math.floor((x + camX) / 64) * 64; wx < x + camX + w; wx += 64) {
    const a = Math.max(wx, x + camX);
    const b = Math.min(wx + 34, x + camX + w);
    if (b > a) g.fillRect(a - camX, mid, b - a, 3);
  }
}

/** The engineers rush in from the right just after the cut to the wide, run to their places along the patch and work;
 *  as the queue moves off they throw their wrenches up and hold them up, watching, where they stand under the new
 *  stretch: fixed to the bridge, so the camera, setting off after the cream car, leaves them behind with the pillars. */
function drawEngineers(g: G, t: number, camX: number): void {
  const t0 = S.fix + 0.05;
  if (t < t0) return;
  const fixCam = camXAt(S.fix);
  for (let k = 0; k < 3; k++) {
    const run = easeOut(prog(t, t0 + k * 0.08, t0 + 0.6 + k * 0.08));
    const work = 0.5 + 0.5 * Math.sin(t * 6 + k * 2);
    const cheer = easeOut(prog(t, RELEASE.t0 + 0.1 + k * 0.1, RELEASE.t0 + 0.4 + k * 0.1));
    const x = lerp(W + 80 + k * 90, PATCH_X - fixCam + 70 + k * 115, run) + fixCam - camX;
    if (x < -80 || x > W + 80) continue;
    drawEngineer(g, x, GROUND + 2, 2.1, t, lerp(lerp(0.15, work, run), 1, cheer), k);
  }
}

/** A little engineer, as the world draws them but in a white hard hat (gold is light in this run, and pump.fun's coins
 *  are green): a round body in overalls, the hat, a wrench held up `lift` (0 to 1). Feet at (x, y). */
function drawEngineer(g: G, x: number, y: number, s: number, t: number, lift: number, seed: number): void {
  g.save();
  g.translate(x, y - Math.abs(Math.sin(t * 7 + seed)) * 2 * s);
  g.scale(s, s);
  g.fillStyle = 'rgba(6, 4, 24, 0.25)';
  g.beginPath();
  g.ellipse(0, 1, 14, 3, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3d5bd8';
  g.beginPath();
  g.roundRect(-13, -30, 26, 30, [10, 10, 6, 6]);
  g.fill();
  g.fillStyle = '#ffd3a8';
  g.beginPath();
  g.arc(0, -38, 12, 0, Math.PI * 2);
  g.fill();
  for (const ex of [-4.5, 4.5]) {
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.arc(ex, -38, 3.4, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#0b0d24';
    g.beginPath();
    g.arc(ex + 1, -37.6, 1.8, 0, Math.PI * 2);
    g.fill();
  }
  g.fillStyle = '#f4f1e8';
  g.beginPath();
  g.arc(0, -44, 13, Math.PI, 0);
  g.fill();
  g.fillStyle = '#d6d0c2';
  g.fillRect(-16, -45, 32, 4);
  // The wrench.
  g.save();
  g.translate(12, -20);
  g.rotate(-0.4 - lift * 1.6);
  g.fillStyle = '#c9cede';
  g.fillRect(-2, -22, 4, 22);
  g.beginPath();
  g.arc(0, -24, 6, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#3d5bd8';
  g.fillRect(-2, -32, 4, 7);
  g.restore();
  g.restore();
}

// --- People ------------------------------------------------------------------------------------------------------------

/** Mert's phone, showing one red ✕: the failures he found. */
function phone(g: G, x: number, y: number): void {
  g.fillStyle = '#15172a';
  g.beginPath();
  g.roundRect(x - 16, y - 28, 32, 54, 6);
  g.fill();
  g.fillStyle = '#f5f1ea';
  g.beginPath();
  g.roundRect(x - 13, y - 24, 26, 44, 4);
  g.fill();
  Wd.drawMiss(g, x, y - 2, 0.95, 1);
}
/** Mert Mumtaz rises from behind the road at the right as the narrator names him, holds up his phone, from which the
 *  light that shows who is inside comes, until his alert has landed on "The bots were back" (after the grey wave, as
 *  its dated confirmation: any earlier, its words would give the light away), and sinks back behind the road before the
 *  first race's coin shows. He stands in the frame, not the world, so the push in on the jam leaves him be; the deck
 *  and the cars hide him from the chest down. */
const MERT = { x: 1120, belowRail: 80, in: B.mert - 0.15, out: B.back - 0.2 } as const;
/** Where he stands in the frame: his feet just under the deck's top, wherever the camera has the road. */
const mertFeet = (zoom: number, focus: Pt) => (ROAD.rail - focus.y) * zoom + H / 2 + MERT.belowRail;
/** The top of his phone's screen, held up, in the frame (as drawPerson holds a prop with the arm up), over its ✕:
 *  where the light that shows who is inside comes from. */
const mertLamp = (zoom: number, focus: Pt): Pt => ({ x: MERT.x + 82, y: mertFeet(zoom, focus) - 250 });
function drawMert(g: G, t: number, zoom: number, focus: Pt): void {
  if (t < MERT.in || t > MERT.out + 0.6) return;
  const up = easeBack(prog(t, MERT.in, MERT.in + 0.6)) * (1 - easeInOut(prog(t, MERT.out, MERT.out + 0.5)));
  const raise = easeBack(prog(t, B.pointed - 0.3, B.pointed)) * (1 - easeInOut(prog(t, MERT.out - 0.35, MERT.out)));
  g.save();
  g.translate(focus.x, focus.y);
  g.scale(1 / zoom, 1 / zoom);
  g.translate(-W / 2, -H / 2);
  // Nothing of him below the deck's top, where he rises from.
  g.beginPath();
  g.rect(0, 0, W, (ROAD.lip - focus.y) * zoom + H / 2);
  g.clip();
  // The phone only once he lifts it, so it never peeks over the jam from his side.
  drawPerson(g, 'mert', MERT.x, mertFeet(zoom, focus) + (1 - up) * 320, 1, { t, raise, prop: raise > 0.02 ? phone : undefined });
  g.restore();
}

/** The month the story is in, top left under the series mark; only the year from "Within", while the voice looks six
 *  months ahead, until the story is in March on the cut to noon. */
function drawDateChip(g: G, t: number, plan: Plan): void {
  const a = easeOut(prog(t, OPENER_END, OPENER_END + 0.6)) * (1 - prog(t, TITLE_AT - 1, TITLE_AT - 0.4));
  if (a <= 0.01) return;
  const day = t < S.factory ? NEWS.failed : plan.dateAt(t);
  const label = t >= B.sixMonths && day < '2024-03' ? day.slice(0, 4) : monthOf(day);
  T.onHud(g, () => T.drawLabel(g, label, 52, 88, 22, a * 0.85, '#fff6e6', 'left', 800));
}

// --- The end card ------------------------------------------------------------------------------------------------------------

/** Under the title, a tiny jam: three cars nose to tail, the front one first. */
const END_JAM = [
  { x: 712, color: '#ff7a5c', driver: '#8fd0ff' },
  { x: 640, color: '#f3e6c8', driver: '#b59cff' },
  { x: 568, color: '#6cc3ff', driver: '#ff9f7a' },
] as const;
/** Their brake lights flick on from the front car back, and glow to the end. */
const BRAKES_ON = TITLE_AT + 1.4;
const BRAKE_STEP = 0.14;
function endCardStage(g: G, t: number): void {
  const a = easeOut(prog(t, TITLE_AT + 1.2, TITLE_AT + 1.8));
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  // From the back, so each car's brake light glows over the nose of the car behind it.
  for (let k = END_JAM.length - 1; k >= 0; k--) {
    const c = END_JAM[k];
    const brake = T.switchOn(t, BRAKES_ON + k * BRAKE_STEP);
    Wd.drawCar(g, c.x, 562, 0.85, { color: c.color, driver: c.driver, brake, lights: 0, look: 0.6 }, Wd.skyAt(0));
  }
  g.restore();
}

// --- The frame -------------------------------------------------------------------------------------------------------------

export function drawFrame(g: G, plan: Plan, t: number, state: FrameState): void {
  if (t < HOOK_CUT) hookTight(g, t);
  else if (t < S.factory) hookWide(g, t);
  else world(g, plan, t);
  if (t < S.factory) drawDateChip(g, t, plan);
  T.drawVignette(g);
  T.drawHud();
  // The series map opens the film, pushing in on this episode's stretch of the road as the hook comes up under it.
  if (t < OPENER_END) {
    const oa = 1 - prog(t, OPENER_END - 0.6, OPENER_END);
    drawOpener(g, t, 3, oa);
    g.save();
    g.globalAlpha = oa;
    T.drawVignette(g);
    g.restore();
  }
  drawNotices(g, NOTICES, t);
  // A dip to dark down to the title.
  T.veil(g, easeInOut(prog(t, TITLE_AT - 0.5, TITLE_AT)));
  endCardStage(g, t);
  T.drawEndCard(g, t, TITLE_AT, 'RUSH HOUR', `Next · Ep ${NEXT.number}: ${NEXT.title}`, 'Data: DeFiLlama · News: Wikipedia, The Defiant, Cointelegraph, The Block');
  T.drawCaption(g, CAPTIONS, t, CUTS);
  T.drawSeriesMark(g, 'SOLANA STORIES · EP 3', easeOut(prog(t, OPENER_END, OPENER_END + 0.6)) * (1 - prog(t, TITLE_AT, TITLE_AT + 0.6)));
  drawGrain(g, t, state, W, H);
}

// --- Sound ------------------------------------------------------------------------------------------------------------
//
// G major at 128 bpm: a bright arpeggio (the pulse on the chord's root, and plucks over it) on a drum machine's kick and
// closed hat. The hook idles on the jam's chord and lifts on "That was the good news"; from dawn it builds with the
// traffic and drives through "Rush hour came in April"; then it sticks: one bar of the arpeggio on one chord, at full
// level, round and round through the races and the fix, until it unsticks on "moved again" and carries on to the end.
// Nothing in it stops, and nothing drops to nothing.

export const BPM = 128;
const BAR = (60 / BPM) * 4;
/** The bar line at or after t, and at or before it. */
const barAfter = (t: number) => Math.ceil(t / BAR - 1e-6) * BAR;
const barBefore = (t: number) => Math.floor(t / BAR + 1e-6) * BAR;
/** The chord lifts at the bar line just before "That was the good news"; the score sticks at the bar line after
 *  "April.", and unsticks at the bar line on "moved". */
const LIFT = barBefore(B.good);
const STICK = barAfter(B.aprilSaid);
const UNSTICK = barAfter(B.moved);

const P = { G2: 98.0, C3: 130.81, D3: 146.83, E3: 164.81, G3: 196.0, A3: 220.0, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.0 };
/** The jam's chord, D7sus4: the one bar the score sticks on, heard first under the hook's jam. */
const STUCK = [P.D3, P.G3, P.A3, P.C4];
const G_MAJOR = [P.G2, P.D3, P.G3, P.B3];
/** The score's sections: when each starts (on a bar line, by its scene), its chord and how thick its plucks are. */
const SECTIONS: readonly (readonly [number, string, readonly number[], number])[] = [
  [0, 'The jam, ahead of time', STUCK, 0.3],
  [LIFT, 'The good news', G_MAJOR, 0.45],
  [barBefore(S.factory), 'Dawn', [P.C3, P.G3, P.D4, P.E4], 0.45],
  [barAfter(S.record), 'Noon', [P.D3, P.A3, P.D4, P.Fs4], 0.6],
  [barAfter(S.jam), 'Rush hour', [P.E3, P.B3, P.D4, P.G4], 0.6],
  [STICK, 'Stuck', STUCK, 0.6],
  [UNSTICK, 'Moving again', G_MAJOR, 0.6],
  [barAfter(S.title), 'Roads that go somewhere', [P.C3, P.G3, P.B3, P.E4], 0.5],
  [barAfter(TITLE_AT), 'Home', G_MAJOR, 0.4],
];
export const SCORE: FilmAct[] = SECTIONS.map(([start, title]) => ({ start, title }));
export const CHORDS = SECTIONS.map(([, , chord]) => chord);
export const DENSITY = SECTIONS.map(([, , , density]) => density);

/** A level that runs in straight lines between keyframes [t, v]. */
function ramp(keys: readonly (readonly [number, number])[]): (t: number) => number {
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) if (t < keys[i][0]) return lerp(keys[i - 1][1], keys[i][1], (t - keys[i - 1][0]) / (keys[i][0] - keys[i - 1][0]));
    return keys[keys.length - 1][1];
  };
}
/** The pulse: idling under the hook, up a step on the good news, building through dawn and noon to full on "a
 *  hundredfold", held there through the jam, the stuck bar and the release, and easing for the end card. */
export const PULSE = ramp([
  [0, 0.35],
  [B.april, 0.45],
  [LIFT - 0.01, 0.45],
  [LIFT, 0.55],
  [S.factory, 0.5],
  [B.over, 0.8],
  [S.record, 0.85],
  [B.hundred, 1],
  [S.title, 1],
  [TITLE_AT, 0.75],
  [DURATION, 0.6],
]);
/** The drum machine, in step with the pulse. */
export const DRUMS = ramp([
  [0, 0.2],
  [B.april, 0.3],
  [LIFT - 0.01, 0.3],
  [LIFT, 0.45],
  [S.factory, 0.4],
  [B.over, 0.75],
  [S.record, 0.8],
  [B.hundred, 1],
  [S.title, 1],
  [TITLE_AT, 0.7],
  [DURATION, 0.55],
]);

const WORDS = N.lines.flatMap((l) => l.words ?? l.chunks);
/** Whether a word is being said at t. */
const onWord = (t: number) => WORDS.some((w) => t >= w.start - 0.05 && t <= w.end + 0.05);

export function buildCues(): Cue[] {
  const c: Cue[] = [];
  const cue = (t: number, kind: Cue['kind'], level = 1, note = 0) => c.push({ t, kind, level, note });
  // The map opens the film.
  cue(0.1, 'shimmer', 0.35);
  cue(1.1, 'chime', 0.35, 0);
  // The hook: a soft horn as the jam shows under the map; the loud ones once "traffic jam" has been said, done before
  // "That was the good news", which comes up on a shimmer.
  cue(OPENER_END - 0.45, 'horn', 0.22, 2);
  [0, 0.13, 0.25].forEach((d, k) => cue(B.jamSaid + 0.04 + d, 'horn', 0.75 - k * 0.12, [0, 1, 3][k]));
  cue(LIFT, 'shimmer', 0.3);
  // Dawn: the first coin pops out of the factory on "make"; each one after it clicks out, but not under "a coin in a
  // few clicks", which the voice needs to itself; and the stream rises into "over a million".
  cue(S.factory + 0.2, 'shimmer', 0.3);
  cue(HERO.out + 0.05, 'pop', 0.45, 2);
  const fewClicks = phrase('factory', 'a coin in');
  for (const t of LAUNCHES) if (t < B.sixMonths && (t < fewClicks.start - 0.1 || t > fewClicks.end)) cue(t, 'click', 0.35);
  cue(B.sixMonths, 'riser', 0.55, 18);
  cue(ended('factory', 'there were') + 0.05, 'chime', 0.4, 1);
  // Noon: the traffic rushes in on "a hundredfold".
  cue(B.hundred - 1.4, 'riser', 0.5, 14);
  cue(B.hundred + 0.2, 'whoosh', 0.6);
  cue(ended('record', 'than a') + 0.05, 'chime', 0.4, 3);
  // Sunset: soft horns as the road stops, three loud ones once "April" has been said, done before "One day".
  cue(JAM.at + 0.6, 'horn', 0.25, 0);
  cue(JAM.at + 1.2, 'horn', 0.22, 2);
  [0, 0.14, 0.26].forEach((d, k) => cue(B.aprilSaid + 0.04 + d, 'horn', 0.7 - k * 0.12, [0, 1, 3][k]));
  cue(B.oneDay, 'tick', 0.5, 0);
  for (let k = 0; k < 6; k++) cue(B.three + 0.2 + k * 0.38, 'tick', 0.22, 2);
  // The twist: Mert comes up, the light sweeps the jam, and each race is a pop for its coin, a chime for its winner and
  // a soft tick as the rest land back, kept quiet under the voice.
  cue(B.mert - 0.1, 'pop', 0.6, 3);
  cue(REVEAL.t0, 'shimmer', 0.6);
  for (const [k, r] of RACES.entries()) {
    cue(r.coin, 'pop', 0.28, 2 + k);
    cue(r.take, 'chime', 0.3, 3);
    cue(r.take + 0.5, 'tick', 0.12, k);
  }
  // The fix: the cut to the wide, the engineers at work, the patch, and the queue moving off.
  cue(S.fix, 'whoosh', 0.45);
  cue(S.fix + 0.6, 'tick', 0.5, 1);
  cue(S.fix + 1.0, 'tick', 0.5, 3);
  cue(RELEASE.t0, 'chime', 0.45, 1);
  cue(RELEASE.t0 + 0.5, 'whoosh', 0.6);
  // Each alert, a soft two-note chime, at half on a word.
  for (const n of NOTICES) {
    const level = onWord(n.at) ? 0.15 : 0.3;
    cue(n.at, 'tick', level, 2);
    cue(n.at + 0.12, 'tick', level, 4);
  }
  // The close: the lights coming on all the way to the horizon.
  cue(B.somewhere + 0.3, 'shimmer', 0.35);
  // The title, and the tiny jam's brake lights flicking on, a soft tick each.
  cue(TITLE_AT, 'shimmer', 0.6);
  cue(TITLE_AT + 0.2, 'chime', 0.8, 0);
  END_JAM.forEach((_, k) => cue(BRAKES_ON + k * BRAKE_STEP, 'tick', 0.22, 3 - k));
  return c;
}
