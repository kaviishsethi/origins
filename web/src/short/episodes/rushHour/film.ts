// Solana Stories Ep 3, Rush Hour: the narrated film.
//
// One idea: success jammed Solana, and even a jam full of robots shows the road goes somewhere. Its world (world.ts) is
// a raised highway seen over one day, Jan to Apr 2024, the time of day following the story. It opens on April's jam at
// sunset, nose to tail, then cuts high and wide to the same jam as one line of lights to the horizon. The day then runs
// forward from January's dawn, where pump.fun heaps its coins beside the road, through March's noon, the road at its
// busiest, to April's sunset, when it jams and crawls; the light shows most of the cars are bots, and they race for price
// gaps. Engineers patch the road, and the queue moves off into the last light, round a bend and away to the horizon.
//
// Solana's DEX volume (story.ts) sets how busy the road is each day, and the news comes as dated phone alerts. The film
// is cut to its narration (narration.ts, from tools/narrate). The one real person is Mert Mumtaz, a cartoon named on
// screen, holding up his phone while his alert quotes him.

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
/** The lamp on the end card clicks off here. */
const LIGHTS_OUT = DURATION - 0.8;
const NEXT = EPISODES.find((e) => e.number === 4)!;

/** The beats, each on the words it belongs to. */
const B = {
  april: at('hook'),
  jamSaid: ended('hook', 'Solana had'),
  good: said('hook', 'That was'),
  pumpFun: word('factory', 'pump.fun'),
  anyone: word('factory', 'let'),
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
  bots: said('twist', 'The bots'),
  back: word('twist', 'back,'),
  other: word('twist', 'other'),
  fix: word('fix', 'fix,'),
  moved: word('fix', 'moved'),
  somewhere: said('title', 'to roads'),
};
/** The hook's one cut, from the jam up close to the high wide, in the breath between its two sentences. */
const HOOK_CUT = (B.jamSaid + B.good) / 2;
/** Every cut, for the captions: no caption runs across one. Dawn comes up under a dip to dark at its scene's start. */
const CUTS = [HOOK_CUT, S.factory, S.fix];
/** The road starts to stop as "Rush hour came in April" begins, and stands bumper to bumper as it ends. */
const JAM = { at: B.rush, stood: B.rush + 1.7 } as const;
/** The light that shows who is inside the cars. */
const REVEAL = { t0: B.nobody + 0.25, t1: B.nobody + 1.55 } as const;
/** The bots' races, at the moment each price gap is taken: on "The bots were back", "racing each other" and "price gaps". */
const RACES = [B.back + 0.15, B.other + 0.15, ended('twist', 'for the same') - 0.08];
const GAPS: Pt[] = [
  { x: 820, y: 434 },
  { x: 600, y: 428 },
  { x: 930, y: 438 },
];
/** The race whose gap is named, as the voice says "price gaps". */
const NAMED_RACE = 2;
/** Once the fix lands the queue moves off on "moved", front to back: each car 0.12 s after the one ahead, easing up to
 *  speed. */
const RELEASE = { t0: B.moved - 0.15, stagger: 0.12, v: 480, ramp: 1.2 } as const;
/** The close: the camera tracks with the released queue and comes to rest, as "to roads that go somewhere" is said,
 *  with the road's bend this far in from the left, where it turns away and runs off to the horizon. */
const CLOSE = { stop: B.somewhere + 0.9, slow: 1.5, bend: 260 } as const;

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
  [CLOSE.stop, 4.6],
]);

/** How fast the camera tracks along the road, px a second: still at the factory until its heap stands, alongside the
 *  noon traffic (leaving the heap behind before "a hundredfold"), still for the jam, and with the released queue until
 *  it comes to rest on the bend. */
const CAM_SPEED = keyed([
  [S.factory, 0],
  [B.million + 0.2, 0],
  [S.record + 0.8, 340],
  [JAM.at - 0.2, 340],
  [JAM.at + 1.4, 0],
  [RELEASE.t0 + 0.3, 0],
  [RELEASE.t0 + 1.6, 470],
  [CLOSE.stop - CLOSE.slow, 470],
  [CLOSE.stop, 0],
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

/** Where the set pieces stand along the road (world x). The camera is at 0 at dawn. */
const FACTORY_X = 40;
const HEAP = { x: 700, w: 300, h: 150 } as const;
const PATCH_X = camXAt(S.fix) + 880;
const BEND_X = camXAt(CLOSE.stop) + CLOSE.bend;

/** pump.fun's button: one press on "pump.fun", a press now and then as anyone starts making coins, then quicker and
 *  quicker from "Within six months" into a stream through "over a million", easing off as the camera leaves. Each
 *  press makes one coin, which flies onto the heap. */
const PRESSES: number[] = (() => {
  const out = [B.pumpFun + 0.15];
  for (let t = B.anyone; t < B.clicks; t += 0.5) out.push(t);
  for (let t = B.clicks + 0.3; t < B.sixMonths; t += 0.36) out.push(t);
  const step = (t: number) => (t < B.over ? lerp(0.3, 0.04, easeInOut(prog(t, B.sixMonths, B.over))) : lerp(0.04, 0.22, easeInOut(prog(t, B.million, S.record + 0.6))));
  for (let t = B.sixMonths; t < S.record + 0.6; t += step(t)) out.push(t);
  return out;
})();
const FLIGHT = 0.95;

// --- The camera ----------------------------------------------------------------------------------------------------------
//
// Keys of zoom and focus, eased from one to the next. Two keys a hair apart are a cut.

const MID: Pt = { x: W / 2, y: H / 2 };
/** Closer on the jam, with its rail kept where it is in the frame (y 498) so the sky above it stays clear. */
const railFocus = (x: number, zoom: number): Pt => ({ x, y: ROAD.rail - (ROAD.rail - H / 2) / zoom });
const POINTED_FOCUS = railFocus(660, 1.2);
const RACE_FOCUS = railFocus(700, 1.45);
const CAM: readonly (readonly [number, number, Pt])[] = [
  [S.factory, 1, MID],
  // A slow push in on the factory as it starts making coins, and back out for the heap.
  [B.pumpFun - 0.6, 1, MID],
  [B.clicks, 1.08, { x: 600, y: 470 }],
  [B.sixMonths, 1.08, { x: 600, y: 470 }],
  [B.over + 0.4, 1, MID],
  // Still on the jam, then creeping in for the twist, closer for the light and the races, and cut out to the wide on
  // "Engineers".
  [S.twist, 1, MID],
  [B.pointed, 1.2, POINTED_FOCUS],
  [B.nobody - 0.4, 1.2, POINTED_FOCUS],
  [B.nobody + 0.5, 1.45, RACE_FOCUS],
  [S.fix - 0.002, 1.45, RACE_FOCUS],
  [S.fix, 1, MID],
];

/** The camera at t: its zoom and where it looks, kept so the frame never shows past the stage's edges. */
function shotAt(t: number): { zoom: number; focus: Pt } {
  let i = 0;
  while (i < CAM.length - 1 && t >= CAM[i + 1][0]) i++;
  const [t0, z0, a] = CAM[i];
  const next = CAM[i + 1];
  const e = next ? easeInOut(prog(t, t0, next[0])) : 0;
  const zoom = next ? lerp(z0, next[1], e) : z0;
  const b = next ? next[2] : a;
  return { zoom, focus: clampFocus(zoom, { x: lerp(a.x, b.x, e), y: lerp(a.y, b.y, e) }) };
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
  Wd.drawEngineer(g, cx, cy + 40 * s, s, 0, 0, 0);
}
const NOTICES: Notice[] = [
  { at: B.pumpFun - 0.05, until: B.sixMonths - 0.2, title: 'pump.fun launches', body: 'Make a coin in a few clicks', date: fmt(NEWS.pumpFun), avatar: coinAvatar },
  { at: B.pointed - 0.1, until: ended('twist', 'The bots'), title: 'Mert Mumtaz', body: '“About 95% of this entire graph is bots”', date: fmt(NEWS.failed), avatar: (g, cx, cy, r) => drawFace(g, 'mert', cx, cy, r) },
  { at: B.fix - 0.15, until: done('fix') + 0.35, title: 'Solana ships a congestion fix', body: 'Validators are asked to upgrade', date: fmt(NEWS.fix), avatar: hatAvatar },
];

// --- Traffic -----------------------------------------------------------------------------------------------------------
//
// Each lane is a stream of cars driving at one speed. Cars are laid along it by the traffic's density at the moment each
// stretch of road first comes into the frame (a car every `gap` px, jittered), so a busier day fills the road from the
// left without moving a car already on it.
// In the jam every gap behind a head car closes to bumper to bumper, but never past where a car already was; then the
// queue crawls stop-and-go, a car at a time from the front back, and is never frozen. When it is released the cars
// move off in turn from the front, each later than the one ahead, so gaps only open up and no car rolls backwards.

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
const CRAWL = { every: 2.2, step: 28, dur: 0.85, lag: 0.17 } as const;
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
}
interface Release {
  t0: number;
  stagger: number;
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
}
interface Car {
  id: number;
  m: number;
  lane: number;
  x: number;
  /** How fast it is going, px a second, and how brightly its brake lights show, 0 to 1. */
  v: number;
  brake: number;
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
    return { y, z, head, v0, late };
  });
  return { t0, cam, speed, j0, crawl0: queueAt + 0.3, release, lanes };
}

/** How far a released car has rolled, px, how fast it is going, and how far through moving off it is: up to speed over
 *  `ramp` s on a smoothstep, so the distance is its integral. */
function rollOf(r: Release, rate: number, since: number): { d: number; v: number; off: number } {
  if (since <= 0) return { d: 0, v: 0, off: 0 };
  const u = Math.min(1, since / r.ramp);
  const d = since < r.ramp ? r.v * r.ramp * (u ** 3 - u ** 4 / 2) : r.v * (since - r.ramp / 2);
  return { d: d * rate, v: r.v * rate * u * u * (3 - 2 * u), off: u };
}
/** When car m of a lane moves off: the cars ahead of the head together, the rest in turn behind it. */
const releaseAt = (st: Stream, ln: LaneCars, m: number) => st.release.t0 + st.release.stagger * Math.max(0, m - ln.head);
/** How long car m of a lane has driven on at cruising speed since the road started to stop. */
const lateOf = (st: Stream, ln: LaneCars, m: number, t: number) => (m < ln.head ? 0 : clamp(t - st.j0, 0, ln.late[m]));
/** How far car m has crawled in the jam, until the queue is released: the cars ahead of the head with it, keeping their
 *  gaps, and the rest in turn behind it. */
const inchOf = (st: Stream, ln: LaneCars, m: number, t: number) => crawl(Math.min(t, st.release.t0) - st.crawl0 - Math.max(0, m - ln.head) * CRAWL.lag);

/** Lane L's car m on screen at t, as a function of m (decreasing in m: car m + 1 is always behind car m). */
function laneX(st: Stream, L: number, t: number): (m: number) => number {
  const ln = st.lanes[L];
  const c = st.cam(t);
  const yT = sampleTab(ln.y, st.t0, t);
  const rate = LANES[L].rate;
  return (m) => {
    const late = lateOf(st, ln, m, t);
    const x = late > 0 ? sampleTab(ln.y, st.t0, t - late) + ln.v0 * late : yT;
    return x - ln.z[m] - c + inchOf(st, ln, m, t).d + rollOf(st.release, rate, t - releaseAt(st, ln, m)).d;
  };
}
/** Car `id`'s x at t, in frame or not. */
function carX(st: Stream, id: number, t: number): number {
  const L = id % 2;
  return laneX(st, L, t)((id - L) / 2);
}

/** The cars between the frame's left edge and `right` at t, a lane at a time, far lane first, each lane right to left. */
function carsAt(st: Stream, t: number, right = W + EDGE): Car[][] {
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
      const x = xOf(m);
      if (x < -EDGE) break;
      const rl = rollOf(st.release, rate, t - releaseAt(st, ln, m));
      const inch = inchOf(st, ln, m, t);
      const late = lateOf(st, ln, m, t);
      const drive = t > st.j0 && late < ln.late[m] ? ln.v0 : st.speed(t - late) * rate;
      // Brake lights as it slows into the queue, a little less while it inches, and out as it moves off.
      const stop = t > st.j0 ? clamp((1 - drive / ln.v0) * 1.4 - 0.2) : 0;
      out.push({ id: m * 2 + L, m, lane: L, x, v: drive + rl.v, brake: stop * (1 - 0.5 * inch.moving) * (1 - rl.off) });
    }
    return out;
  });
}

const BODIES = ['#ff7a5c', '#5fd3c0', '#ffc145', '#b59cff', '#6cc3ff', '#f3e6c8', '#ff9fb2'];
const DRIVERS = ['#ffc145', '#b59cff', '#5fd3c0', '#ff9f7a', '#8fd0ff'];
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
  /** Cars left of this x show who is inside. */
  revealX: number;
}

/** One car as it looks at t: once the light has passed it, a bot shows as one, and a person at the wheel shows. */
function paintCar(g: G, c: Car, x: number, y: number, s: number, t: number, look: Look): void {
  const bot = isBot(c);
  const revealed = x < look.revealX;
  if (revealed && bot) {
    Wd.drawBot(g, x, y, s, { brake: c.brake, speed: clamp(c.v / 600), blink: hash(c.id + Math.floor(t * 2)) < 0.5 ? 1 : 0.25 }, look.sky);
    return;
  }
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
      speed: clamp(c.v / 600),
      look: revealed ? -0.3 : 0.6,
    },
    look.sky,
  );
}

/** The road's traffic seen side on: each car with its shadow, a bot leaping for a price gap drawn over the rest, and the
 *  marks over the cars. */
function drawTraffic(g: G, plan: Plan, lanes: Car[][], t: number, look: Look): void {
  const air: (() => void)[] = [];
  for (const cars of lanes) {
    const above: (() => void)[] = [];
    for (const c of cars) {
      const lane = LANES[c.lane];
      const leap = leapOf(plan, c, t);
      // Once the bots are back they rev in their places between races.
      const rev = isBot(c) && !leap ? easeOut(prog(t, B.bots - 0.3, B.bots + 0.2)) * (1 - prog(t, S.fix - 0.3, S.fix)) * 1.4 * Math.sin(t * 38 + c.id) : 0;
      const x = c.x + (leap?.dx ?? 0) + rev;
      const y = lane.y + Math.sin(t * 9 + c.id) * 0.6 * clamp(c.v / 600) + (leap?.dy ?? 0);
      castShadow(g, c.x, lane.y, lane.s * (1 - 0.4 * clamp(-(leap?.dy ?? 0) / 80)), look.sky);
      const draw = () => paintCar(g, c, x, y, lane.s, t, look);
      if (leap) air.push(draw);
      else draw();
      const mk = markOf(plan, c, t);
      // A near-lane car's mark sits on its door; a far-lane car's on its roof, clear of the near lane's cars.
      const my = y - (c.lane === 1 && !leap ? 20 : 54) * lane.s;
      const mark = () => (mk.win > 0.01 ? drawWin(g, x, my, lane.s * 1.2, mk.win) : Wd.drawMiss(g, x, my, lane.s * 1.1, mk.miss));
      if (mk.win > 0.01 || mk.miss > 0.01) (leap ? air : above).push(mark);
    }
    for (const draw of above) draw();
  }
  for (const draw of air) draw();
}

/** In the jam a sweep marks every car on "three out of every four": a ✕ on the three in four that made the trip for
 *  nothing, a ✓ on the one that got through, held until the bots are back. In the races each racer shows how its last
 *  race went from when it lands back in its place, until it leaps again or the cut to the fix. `miss` and `win` run 0 to
 *  1 as each mark pops. */
function markOf(plan: Plan, c: Car, t: number): { miss: number; win: number } {
  if (t > B.three - 0.1 && t < B.bots) {
    const t0 = B.three + clamp(c.x / W) * 2.2;
    const a = prog(t, t0, t0 + 0.35) * (1 - prog(t, B.bots - 0.5, B.bots));
    return failed(c) ? { miss: a, win: 0 } : { miss: 0, win: a };
  }
  if (t >= S.fix) return { miss: 0, win: 0 };
  let mark = { miss: 0, win: 0 };
  for (const race of plan.races) {
    const q = race.racers.find((r) => r.id === c.id);
    if (!q) continue;
    if (t >= q.t0) mark = { miss: 0, win: 0 };
    const landed = q.back + 0.45;
    if (t >= landed) {
      const a = clamp((t - landed) / 0.3);
      mark = q.won ? { miss: 0, win: a } : { miss: a, win: 0 };
    }
  }
  return mark;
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
  px: Float64Array;
  pz: Float64Array;
}
const PATH_STEP = 8;
const PATH_MAX = 36000;
function makeView(hz: number, row: (y: number) => number, z0: number, len: number, turn: number, bend: number): View {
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
  return { hz, row, z0, bend, px, pz };
}
/** The close's bend, seen from beside the road, as the camera comes to rest. */
const LOW_VIEW = makeView(Wd.HORIZON, (y) => y, 700, 600, 0.95, CLOSE.bend);
/** The hook's wide: a bend like it, seen from high up, so the horizon sits high and the road low in the frame. */
const HIGH_VIEW = makeView(282, (y) => 612 + (y - 534.5) * 1.15, 520, 600, 0.9, 40);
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
    const foot = onRoad(v, slide, d, H);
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

/** A car out on the far road, driving away: its body while it is big enough to see, and its tail lights, which carry
 *  all the way to the horizon (from behind, its headlights don't show). Deep red, so a thousand of them on top of each
 *  other near the horizon still read as red light, not white. */
function drawFarCar(g: G, c: Car, p: OnRoad, s: number, t: number, look: Look): void {
  const body = s > 0.2;
  if (body) paintCar(g, c, p.x, p.y, s, t, look);
  const tail = (0.45 + 0.35 * c.brake) * clamp(p.k * 3) ** 0.8;
  T.drawGlow(g, '#ff2a1c', body ? p.x - 36 * s : p.x, p.y - 18 * s, Math.max(2.6, 24 * s), tail);
}

// --- The hook: April's jam, ahead of time ---------------------------------------------------------------------------------

const HOOK_SKY = Wd.skyAt(4);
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

/** Up close at sunset: the jam nose to tail, every window glared over, brake lights on, the camera easing in. */
function hookTight(g: G, t: number): void {
  const sky = HOOK_SKY;
  const zoom = lerp(2.0, 2.2, easeInOut(prog(t, 0, HOOK_CUT)));
  const camX = -10 * t;
  const look: Look = { sky, tint: 1, revealX: -Infinity };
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
  Wd.drawForeground(g, sky, camX);
  g.restore();
}

/** High and wide, still: the same jam as one long line of lights, round a bend and away to the horizon. */
function hookWide(g: G, t: number): void {
  const sky = HOOK_SKY;
  drawHighLand(g, sky);
  drawRibbon(g, HIGH_VIEW, 0, 0, sky, -HIGH_VIEW.bend - 60);
  const look: Look = { sky, tint: 1, revealX: -Infinity };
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
  /** When it leaps, reaches the farthest it gets, and starts back down to its place. */
  t0: number;
  arrive: number;
  back: number;
  /** How far toward the gap it gets, 0 to 1, and where it aims: the gap, so a car that inches on mid-leap still lands
   *  on it. */
  reach: number;
  aim: Pt;
  won: boolean;
}
interface Race {
  r: number;
  gap: Pt;
  racers: Racer[];
}
export interface Plan {
  story: Story;
  /** The story's date at t, in the world scenes. */
  dateAt: (t: number) => string;
  cars: Stream;
  races: Race[];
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
  const cars = buildStream(S.factory, DURATION, camXAt, CAR_SPEED, gap, JAM.at, JAM.stood, RELEASE, { behind: 90, ahead: 220, aheadGap: 124 });

  // Each race: the bots nearest the gap leap for it, the nearest of them that hasn't won yet gets there first, and the
  // rest fall short and drop back into their places.
  const races: Race[] = [];
  const winners = new Set<number>();
  for (const [k, r] of RACES.entries()) {
    const gapAt = GAPS[k];
    const t0 = r - 0.5;
    const bots = carsAt(cars, t0)
      .flat()
      .filter((c) => isBot(c) && c.x > gapAt.x - 470 && c.x < gapAt.x + 40)
      .sort((a, b) => Math.abs(a.x - gapAt.x) - Math.abs(b.x - gapAt.x))
      .slice(0, 5);
    const winner = bots.find((c) => !winners.has(c.id)) ?? bots[0];
    if (winner) winners.add(winner.id);
    races.push({
      r,
      gap: gapAt,
      racers: bots.map((c) => {
        const won = c.id === winner?.id;
        const leap = t0 + 0.1 * hash(c.id * 0.53 + k);
        const arrive = won ? r : r + 0.03 + 0.12 * hash(c.id * 1.7 + k);
        return { id: c.id, t0: leap, arrive, back: arrive + (won ? 0.12 : 0.08), reach: won ? 1 : 0.45 + 0.35 * hash(c.id * 2.3 + k), aim: { x: gapAt.x, y: gapAt.y + 30 }, won };
      }),
    });
  }
  return { story, dateAt, cars, races };
}

/** A racing bot's way from its place at t: out in an arc toward the gap, a moment there, and back down into its place. */
function leapOf(plan: Plan, c: Car, t: number): { dx: number; dy: number } | undefined {
  for (const race of plan.races) {
    const q = race.racers.find((r) => r.id === c.id);
    if (!q || t < q.t0 || t > q.back + 0.45) continue;
    let s: number;
    let lift: number;
    if (t < q.arrive) {
      const u = prog(t, q.t0, q.arrive);
      s = easeOut(u);
      lift = 34 * Math.sin(Math.PI * u);
    } else if (t < q.back) {
      s = 1;
      lift = 0;
    } else {
      const u = prog(t, q.back, q.back + 0.45);
      s = 1 - easeInOut(u);
      lift = 12 * Math.sin(Math.PI * u);
    }
    return { dx: (q.aim.x - c.x) * q.reach * s, dy: (q.aim.y - LANES[c.lane].y) * q.reach * s - lift };
  }
  return undefined;
}

// --- The world scenes ------------------------------------------------------------------------------------------------------

function world(g: G, plan: Plan, t: number): void {
  const sky = Wd.skyAt(DAYLIGHT(t));
  const camX = camXAt(t);
  const shot = shotAt(t);
  const look: Look = { sky, tint: TINT(t), revealX: revealX(t) };
  // Past the bend, once it is near enough to show, the road turns away to the horizon.
  const bend = BEND_X - camX;
  const far = bend < W + 200;
  const slide = bend - LOW_VIEW.bend;
  const lanes = carsAt(plan.cars, t, far ? bend + PATH_MAX : W + EDGE);
  g.save();
  lookThrough(g, shot.zoom, shot.focus);
  Wd.drawSky(g, sky, t, camX, false);
  Wd.drawHills(g, sky, camX);
  drawHeap(g, t, sky, camX);
  let near = lanes;
  if (far) {
    drawRibbon(g, LOW_VIEW, slide, BEND_X, sky, -24);
    for (const [L, cars] of lanes.entries()) {
      for (const c of cars) {
        if (c.x <= bend) continue;
        const p = onRoad(LOW_VIEW, slide, c.x - bend, LANES[L].y);
        drawFarCar(g, c, p, LANES[L].s * p.k, t, look);
      }
    }
    near = lanes.map((cars) => cars.filter((c) => c.x <= bend));
    g.save();
    g.beginPath();
    g.rect(-W, 0, bend + W, H);
    g.clip();
  }
  Wd.drawRoad(g, sky, camX);
  if (far) g.restore();
  drawPatch(g, t, camX);
  drawTraffic(g, plan, near, t, look);
  drawScan(g, t);
  drawRace(g, plan, t);
  Wd.drawForeground(g, sky, camX);
  drawFactoryScene(g, t, sky, camX);
  drawEngineers(g, t, camX);
  drawJamStats(g, t);
  g.restore();
  drawMert(g, t);
  drawDateChip(g, t, plan);
}

/** The light sweeps left to right across the jam on "nobody inside", and what it shows stays: the fix cleared the jam,
 *  not the bots. */
function revealX(t: number): number {
  if (t < REVEAL.t0) return -Infinity;
  if (t > REVEAL.t1) return Infinity;
  return lerp(-80, W + 200, easeInOut(prog(t, REVEAL.t0, REVEAL.t1)));
}

/** The sweep's light: a soft warm glow moving across the cars' windows, just ahead of what it has shown. */
function drawScan(g: G, t: number): void {
  if (t < REVEAL.t0 || t > REVEAL.t1 + 0.3) return;
  const x = lerp(-80, W + 200, easeInOut(prog(t, REVEAL.t0, REVEAL.t1))) - 30;
  const a = 1 - prog(t, REVEAL.t1 - 0.1, REVEAL.t1 + 0.3);
  T.drawGlow(g, T.LIGHT, x, 512, 190, 0.6 * a);
  T.drawGlow(g, T.LIGHT_HOT, x, 506, 85, 0.5 * a);
}

/** The price gaps the bots race for: a gold coin of light hanging over the road, gone in a flash as the winner takes it. */
function drawRace(g: G, plan: Plan, t: number): void {
  for (const [k, race] of plan.races.entries()) {
    const r = race.r;
    if (t < r - 0.7 || t > r + 0.35) continue;
    const x = race.gap.x;
    const y = race.gap.y + Math.sin(t * 3 + k) * 3;
    if (t < r) {
      const a = clamp(easeBack(prog(t, r - 0.7, r - 0.45)), 0, 1.15);
      T.drawGlow(g, '#ffe08a', x, y, 54, 0.7 * clamp(a));
      T.drawCoin(g, x, y, 14 * a, 0, 0, clamp(a));
      if (k === NAMED_RACE) T.onHud(g, () => T.drawTag(g, 'a price gap', x, y - 42, clamp(a), '#fff6e6', 22));
    } else {
      const u = prog(t, r, r + 0.35);
      if (k === NAMED_RACE) T.onHud(g, () => T.drawTag(g, 'a price gap', x, y - 42, 1 - u, '#fff6e6', 22));
      T.drawGlow(g, '#fff1c4', x, y, 60 + 60 * u, 0.9 * (1 - u));
      T.drawSparkle(g, x, y - 4, 22 * (1 - 0.5 * u), 1 - u, '#ffe08a');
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
  [PRESSES[0] + FLIGHT, 0],
  [B.sixMonths, 0.1],
  [B.million + 0.2, 0.93],
  [S.record + 1, 1],
]);
const heapAt = (t: number) => (t < PRESSES[0] + FLIGHT ? 0 : Math.max(0.004, HEAP_GROWTH(t)));
/** The heap's half width and height when `grown` of its coins are on it: a pile keeps its shape as it grows. */
const heapSize = (grown: number) => ({ hw: HEAP.w * Math.sqrt(grown), h: HEAP.h * Math.sqrt(grown) });
/** The top of the heap at world x when it is `grown` of the way up, or the road's rail beyond it. */
function heapTop(x: number, grown: number): number {
  const { hw, h } = heapSize(grown);
  const u = (x - HEAP.x) / hw;
  return Math.abs(u) >= 1 ? ROAD.rail : ROAD.rail - h * (1 - u * u) ** 1.25;
}
/** Coins of every colour, a new coin each: none of them gold, which is light in this run. */
const COIN_COLORS = ['#ff7a5c', '#5fd3c0', '#b59cff', '#6cc3ff', '#ff9fb2', '#7dffb0', '#f3e6c8'];
/** The heap's coins, where each lies once the heap has grown over it (world x, y). */
const HEAP_COINS = Array.from({ length: 560 }, (_, i) => {
  const u = hash(i * 4.1 + 0.3) * 2 - 1;
  const v = hash(i * 7.7 + 0.9);
  return { x: HEAP.x + u * HEAP.w, y: ROAD.rail + 6 - v * (HEAP.h + 6) * (1 - u * u) ** 1.25, r: 5.5 + 2.5 * hash(i * 2.3), color: COIN_COLORS[i % COIN_COLORS.length], tilt: hash(i * 9.1) };
});

function drawToken(g: G, x: number, y: number, r: number, color: string, squash = 1): void {
  g.save();
  g.translate(x, y);
  g.scale(Math.max(0.15, squash), 1);
  g.fillStyle = Wd.mix(color, '#1a1030', 0.3);
  g.beginPath();
  g.arc(0, 0.9, r, 0, Math.PI * 2);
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

/** The heap of pump.fun's coins behind the road, catching the morning light on its top. */
function drawHeap(g: G, t: number, sky: Sky, camX: number): void {
  const grown = heapAt(t);
  if (grown <= 0) return;
  const { hw } = heapSize(grown);
  const cx = HEAP.x - camX;
  if (cx + hw < -20 || cx - hw > W + 20) return;
  const outline = new Path2D();
  outline.moveTo(cx - hw, ROAD.rail + 8);
  for (let x = -hw; x <= hw; x += 6) outline.lineTo(cx + x, heapTop(HEAP.x + x, grown));
  outline.lineTo(cx + hw, ROAD.rail + 8);
  outline.closePath();
  g.save();
  g.fillStyle = Wd.mix('#8a6aa8', sky.far, 0.35);
  g.fill(outline);
  g.clip(outline);
  for (const c of HEAP_COINS) {
    const x = c.x - camX;
    if (c.y < heapTop(c.x, grown) - c.r) continue;
    drawToken(g, x, c.y, c.r, c.color, 0.55 + 0.45 * c.tilt);
  }
  // Lit from above, in the shade of the road at its foot.
  const lg = g.createLinearGradient(0, ROAD.rail - HEAP.h, 0, ROAD.rail + 8);
  lg.addColorStop(0, T.withAlpha(sky.rim, 0.22));
  lg.addColorStop(0.55, T.withAlpha(sky.rim, 0));
  lg.addColorStop(1, 'rgba(12, 8, 34, 0.35)');
  g.fillStyle = lg;
  g.fillRect(cx - hw, ROAD.rail - HEAP.h - 10, hw * 2, HEAP.h + 20);
  g.restore();
  g.save();
  g.strokeStyle = T.withAlpha(sky.rim, 0.65);
  g.lineWidth = 2.5;
  g.beginPath();
  for (let x = -hw * 0.92; x <= hw * 0.92; x += 6) g.lineTo(cx + x, heapTop(HEAP.x + x, grown) + 1);
  g.stroke();
  g.restore();
}

/** pump.fun's coin factory by the road: a press of its button, a coin; then quicker presses, and a stream of coins
 *  arcing over the road onto the heap. */
function drawFactoryScene(g: G, t: number, sky: Sky, camX: number): void {
  const x = FACTORY_X - camX;
  if (x < -420 || x > W + 40) return;
  const ground = GROUND - 14;
  let last = -Infinity;
  for (const p of PRESSES) if (p <= t) last = p;
  const press = (1 - clamp((t - last) / 0.22)) ** 2;
  Wd.drawFactory(g, x, ground, sky, t, press, 'pump.fun', '');
  const from: Pt = { x: x + 251, y: ground - 70 };
  for (const [k, p] of PRESSES.entries()) {
    const u = (t - p) / FLIGHT;
    if (u < 0 || u > 1) continue;
    // Where it lands: somewhere on the heap as the heap stands when it gets there.
    const grown = heapAt(p + FLIGHT);
    const lx = HEAP.x + (hash(k * 1.7) * 2 - 1) * heapSize(grown).hw * 0.85;
    const to: Pt = { x: lx - camX, y: heapTop(lx, grown) - 4 };
    const arc = 150 + 60 * hash(k * 2.3);
    const cx = lerp(from.x, to.x, u);
    const cy = lerp(from.y, to.y, u) - arc * 4 * u * (1 - u);
    drawToken(g, cx, cy, 8, COIN_COLORS[k % COIN_COLORS.length], Math.abs(Math.cos(u * Math.PI * 3 + k)));
  }
}

// --- The fix ------------------------------------------------------------------------------------------------------------

/** The fix: a fresh green stretch of road laid under the front of the queue, from the front back, while the engineers
 *  work. It flashes as the queue moves off over it, and stays where it was laid. */
function drawPatch(g: G, t: number, camX: number): void {
  const laid = easeInOut(prog(t, S.fix + 0.5, B.fix + 0.4));
  if (laid <= 0.001) return;
  const w = 360 * laid;
  const x = PATCH_X - camX + 360 - w;
  if (x > W + 60 || x + w < -60) return;
  const flash = Math.max(0, 1 - Math.abs(t - RELEASE.t0) / 0.4);
  g.save();
  g.fillStyle = T.withAlpha('#7dffb0', 0.9);
  g.fillRect(x, ROAD.rail + 2, w, ROAD.lip - ROAD.rail - 2);
  g.strokeStyle = '#e6fff0';
  g.lineWidth = 2;
  g.setLineDash([8, 6]);
  g.strokeRect(x + 1, ROAD.rail + 3, w - 2, ROAD.lip - ROAD.rail - 4);
  // And down the road's side, which no car covers.
  g.fillRect(x, ROAD.lip, w, ROAD.base - ROAD.lip);
  g.strokeRect(x + 1, ROAD.lip + 1, w - 2, ROAD.base - ROAD.lip - 2);
  g.restore();
  T.drawGlow(g, '#b8ffd2', x + w / 2, (ROAD.rail + ROAD.lip) / 2, 230 + 120 * flash, (0.3 + 0.7 * flash) * laid);
}

/** The engineers rush in from the right just after the cut to the wide, run to their places along the patch and work;
 *  as the queue moves off they throw their wrenches up, then rush off ahead to the right, faster than the camera ever
 *  tracks, so it never carries them under the captions. */
const ENGINEERS_AWAY = 700;
function drawEngineers(g: G, t: number, camX: number): void {
  const t0 = S.fix + 0.05;
  if (t < t0) return;
  const fixCam = camXAt(S.fix);
  for (let k = 0; k < 3; k++) {
    const run = easeOut(prog(t, t0 + k * 0.08, t0 + 0.6 + k * 0.08));
    const work = 0.5 + 0.5 * Math.sin(t * 6 + k * 2);
    const cheer = easeOut(prog(t, RELEASE.t0 + 0.1 + k * 0.1, RELEASE.t0 + 0.4 + k * 0.1));
    // Off again a beat after the cheer, up to speed in 0.35 s.
    const since = t - (RELEASE.t0 + 0.55 + k * 0.08);
    const away = since <= 0 ? 0 : since < 0.35 ? (ENGINEERS_AWAY * since * since) / 0.7 : ENGINEERS_AWAY * (since - 0.175);
    const x = lerp(W + 80 + k * 90, PATCH_X - fixCam + 70 + k * 115, run) + fixCam - camX + away;
    if (x > W + 80) continue;
    Wd.drawEngineer(g, x, GROUND + 2, 2.1, t, lerp(lerp(0.15, work, run), 1, cheer), k);
  }
}

// --- People ------------------------------------------------------------------------------------------------------------

/** Mert's phone, showing the failures' graph. */
function phone(g: G, x: number, y: number): void {
  g.fillStyle = '#15172a';
  g.beginPath();
  g.roundRect(x - 15, y - 26, 30, 50, 5);
  g.fill();
  g.fillStyle = '#f5f1ea';
  g.beginPath();
  g.roundRect(x - 12, y - 22, 24, 40, 3);
  g.fill();
  g.fillStyle = '#ff4d5e';
  [8, 14, 22, 30].forEach((h, k) => g.fillRect(x - 10 + k * 6, y + 14 - h, 4, h));
}
/** Mert Mumtaz rises in at the right as the narrator names him, holds up his phone while his alert quotes him, and
 *  lowers it and leaves as the alert goes. His name sits in the sky beside his head, clear of the road. */
const MERT = { x: 1100, in: B.mert - 0.15, out: NOTICES[1].until + 0.1, nameOut: B.nobody - 0.9, nameY: 380 } as const;
function drawMert(g: G, t: number): void {
  if (t < MERT.in || t > MERT.out + 0.6) return;
  const up = easeBack(prog(t, MERT.in, MERT.in + 0.6)) * (1 - easeInOut(prog(t, MERT.out, MERT.out + 0.5)));
  const feet = GROUND + 10 + (1 - up) * 340;
  const raise = easeBack(prog(t, B.pointed - 0.3, B.pointed)) * (1 - easeInOut(prog(t, MERT.out - 0.35, MERT.out)));
  drawPerson(g, 'mert', MERT.x, feet, 1.06, { t, raise, prop: phone });
  const a = easeOut(prog(t, B.mert + 0.1, B.mert + 0.5)) * (1 - prog(t, MERT.nameOut, MERT.nameOut + 0.5)) * clamp(up);
  if (a <= 0.01) return;
  T.onHud(g, () => {
    T.drawLabel(g, 'Mert Mumtaz', MERT.x - 70, feet - MERT.nameY, 26, a, '#fff6e6', 'right', 800);
    T.drawLabel(g, 'runs Helius, a Solana company', MERT.x - 70, feet - MERT.nameY + 28, 22, a * 0.9, '#f3e6c8', 'right', 600);
  });
}

/** The month the story is in, top left under the series mark; away while the voice looks six months ahead. */
function drawDateChip(g: G, t: number, plan: Plan): void {
  const ahead = prog(t, B.sixMonths - 0.25, B.sixMonths) * (1 - prog(t, S.record, S.record + 0.5));
  const a = easeOut(prog(t, OPENER_END, OPENER_END + 0.6)) * (1 - prog(t, TITLE_AT - 1, TITLE_AT - 0.4)) * (1 - ahead);
  if (a <= 0.01) return;
  const label = monthOf(t < S.factory ? NEWS.failed : plan.dateAt(t));
  T.onHud(g, () => T.drawLabel(g, label, 52, 88, 22, a * 0.85, '#fff6e6', 'left', 800));
}

// --- The end card ------------------------------------------------------------------------------------------------------------

/** Under the title: one car under a street lamp, which clicks off at the end. */
function endCardStage(g: G, t: number): void {
  const a = easeOut(prog(t, TITLE_AT + 1.2, TITLE_AT + 1.8));
  if (a <= 0.01) return;
  const on = T.switchOn(t, TITLE_AT + 1.4) * (t < LIGHTS_OUT ? 1 : t < LIGHTS_OUT + 0.08 ? 0.4 : 0);
  g.save();
  g.globalAlpha *= a;
  if (on > 0) {
    const pool = g.createRadialGradient(612, 562, 0, 612, 562, 110);
    pool.addColorStop(0, `rgba(255, 241, 196, ${0.3 * on})`);
    pool.addColorStop(1, 'rgba(255, 241, 196, 0)');
    g.fillStyle = pool;
    g.beginPath();
    g.ellipse(612, 562, 110, 22, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.save();
  g.translate(574, 562);
  g.scale(0.62, 0.62);
  Wd.drawLamp(g, 0, 0, on);
  g.restore();
  Wd.drawCar(g, 650, 562, 0.85, { color: '#ffc145', driver: '#5fd3c0', lights: on, look: 0.6 }, Wd.skyAt(0));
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
  // A dip to dark out of the hook, onto dawn; and down to the title.
  T.veil(g, Math.max(0, 1 - Math.abs(t - S.factory) / 0.45));
  drawNotices(g, NOTICES, t);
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
  // Dawn: the factory's button clicks, but not under "a coin in a few clicks", which the voice needs to itself; the
  // first coin pops out on "pump.fun", and the stream rises into "over a million".
  cue(S.factory + 0.2, 'shimmer', 0.3);
  const fewClicks = phrase('factory', 'a coin in');
  for (const t of PRESSES) if (t < B.sixMonths && (t < fewClicks.start - 0.1 || t > fewClicks.end)) cue(t, 'click', 0.35);
  cue(PRESSES[0] + 0.05, 'pop', 0.45, 2);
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
  // The twist: Mert comes up, the light sweeps the jam, and each race is a pop for its gap, a chime for its winner and
  // a soft tick for those who miss, kept quiet under the voice.
  cue(B.mert - 0.1, 'pop', 0.6, 3);
  cue(REVEAL.t0, 'shimmer', 0.6);
  for (const [k, r] of RACES.entries()) {
    cue(r - 0.7, 'pop', 0.28, 2 + k);
    cue(r, 'chime', 0.3, 3);
    cue(r + 0.2, 'tick', 0.12, k);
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
  // The title, and the lamp on and off.
  cue(TITLE_AT, 'shimmer', 0.6);
  cue(TITLE_AT + 0.2, 'chime', 0.8, 0);
  cue(TITLE_AT + 1.4, 'click', 0.6);
  cue(LIGHTS_OUT, 'click', 0.5);
  return c;
}
