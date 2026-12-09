// Solana Stories Ep 7, Still Open: the narrated film, the run's finale.
//
// One idea: the little "beta" sign hung over every stop Solana's road ever made, and came down only once the road had
// stopped stopping: after its last halt, in February 2024, it ran a thousand days, and fourteen days later the sign
// came down. Then SOL's value fell to its lowest since 2023 in a frost over the whole coast, and the board on the
// gantry just added a day. The price is the weather; the people who stayed kept the road open. Its world (world.ts) is
// Ep 1's coast, where the road began, six years on, in its own winter: the gantry over the five lanes, the BETA plaque
// and the keepers' flip board, DAYS WITHOUT A STOP, and Ep 1's keepers in their hut.
//
// The board is honest at every frame: it counts the days since the last halt, climbs to each run's real count and
// clatters to 0 on each halt, reads 1000 on NOV 2, 1,031 to 1,032 in the crash days and the data date's count at the
// close, its flaps turning in 0.12 s. Traffic is trading: each scene's cars are Solana's DEX volume on its day, on one
// scale for the whole film (story.ts). The film is cut to its narration (narration.ts): every scene, beat and hold is
// keyed to a word, so a new voicing re-times it. Nothing comes up from under the frame: in the world's end-on views a
// car enters or leaves only at the horizon or a side (or a window's edge), never through the caption band.

import { drawGrain } from '../../engine/assets.ts';
import { clamp, easeInOut, easeOut, hash, lerp, prog } from '../../engine/kit.ts';
import { line, type NarrationChunk } from '../../engine/narrated.ts';
import type { Cue } from '../../engine/score.ts';
import { STAGE_H as H, STAGE_W as W, type FilmAct, type FrameState } from '../../engine/types.ts';
import { drawNotices, type Notice } from '../../history/notice.ts';
import { drawOpener, OPENER_END } from '../../history/opener.ts';
import * as T from '../../history/toon.ts';
import { NARRATION as N } from './narration.ts';
import { addDays, CRASH, daysBetween, NEWS, type Story } from './story.ts';
import * as So from './world.ts';

type G = CanvasRenderingContext2D;
type V3 = readonly [number, number, number];
const TAU = Math.PI * 2;
const { LIGHT, VIEW, LANE_DIR } = So;
const smooth = (p: number) => p * p * (3 - 2 * p);

// --- Time ----------------------------------------------------------------------------------------------------------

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

/** The words the picture moves on. The aligner puts a spoken number at its chunk's end, so "February 2024" is keyed to
 *  "February" and the hold after "2023" to the crash line's end. */
const B = {
  some: word('hook', 'Some'),
  bolts: word('hook', 'bolts'),
  take: word('hook', 'take'),
  years: word('hook', 'years'),
  yearsEnd: wordEnd('hook', 'years'),
  undo: word('hook', 'undo'),
  undoEnd: wordEnd('hook', 'undo'),
  early: word('stops', 'Early'),
  solanas: word('stops', "Solana's"),
  stoppingEnd: wordEnd('stops', 'stopping'),
  until: word('last', 'Until'),
  february: word('last', 'February'),
  after: word('going', 'After'),
  going: wordEnd('going', 'going'),
  a: word('days', 'A'),
  thousand: word('days', 'thousand'),
  fourteen: word('sign', 'Fourteen'),
  days2: word('sign', 'days'),
  later: wordEnd('sign', 'later'),
  the: word('sign', 'the'),
  sign: word('sign', 'sign'),
  came: word('sign', 'came'),
  down: wordEnd('sign', 'down'),
  inDec: word('crash', 'In'),
  fell: word('crash', 'fell'),
  board: word('board', 'The'),
  added: word('board', 'added'),
  day: wordEnd('board', 'day'),
  it: word('title', 'It'),
  morning: wordEnd('title', 'morning'),
  nine: word('title', 'Nine'),
  thanks: word('title', 'thanks'),
  stayed: word('title', 'stayed'),
  road: word('title', 'road'),
  still: word('title', 'still'),
  open: word('title', 'open'),
};

/** The shots. The stops cut in on "Early on", the hut once the count passes the old height just after "going" (the
 *  caption leaving on the cut), the hook's bolt again on "Fourteen days later" (this time it turns), the gantry in the
 *  gap after it for the sign coming down, the bolt holes a moment after the catch, the frost on "In December" (it
 *  drifts on through the hold after "2023"), the board close on "The board", the page 0.45 s after "day", the keepers
 *  on "Nine". */
const SCENES = [
  ['hook', 'Some bolts'],
  ['road', 'Kept stopping'],
  ['hut', 'A thousand days'],
  ['bolt', 'It turns'],
  ['sign', 'The sign'],
  ['holes', 'Came down'],
  ['crash', 'December'],
  ['board', 'Added a day'],
  ['page', 'An idea'],
  ['close', 'Still open'],
] as const;
type SceneId = (typeof SCENES)[number][0];
/** Lowered hand over hand from "sign", the plaque drops the last stretch on "came down" into the median keeper's hands
 *  (DROP, to the catch); they take it off its chains and tuck it under an arm (TUCK), and the shot stays on the tucked
 *  plaque CATCH_HOLD more; the bolt holes hold the rest of the caption gap after it, about 2.4 s. */
const DROP = [B.came, B.came + 0.57] as const;
const TUCK = [DROP[1], DROP[1] + 0.32] as const;
const CATCH_HOLD = 0.5;
/** The last halt, Feb 6 2024: the board counts from it; and the old height, FEB 2023 to FEB 2024's run (346 days). */
const LAST = NEWS.halts[NEWS.halts.length - 1];
const OLD_HEIGHT = daysBetween(NEWS.halts[NEWS.halts.length - 2], LAST);
/** One flap turn. */
const TURN = 0.12;
/** "After that": the brake lights go out and the traffic pulls away; the counter starts to run a beat later, passes the
 *  old height 0.55 s after the line ends and lands on 1000 as "thousand" is said, on one ease (smooth, raised to the
 *  power that times the passing). */
const GO = B.after;
const COUNT_FROM = GO + 0.25;
const LAND = B.thousand;
const PASS = line(N, 'going').end + 0.55;
const RACE_EASE = Math.log((OLD_HEIGHT + 0.5) / 1000) / Math.log(smooth(prog(PASS, COUNT_FROM, LAND)));
const raceDays = (t: number) => 1000 * smooth(prog(t, COUNT_FROM, LAND)) ** RACE_EASE;
/** The flap turn that takes the count past the old height: the first to land at or after PASS (they land every TURN,
 *  counted back from LAND). The wide stops there and the hut carries the rest of the climb. */
const PAST_OLD = LAND - Math.floor((LAND - PASS) / TURN) * TURN;
const S: Record<SceneId, number> = {
  hook: 0,
  road: B.early - 0.08,
  hut: PAST_OLD,
  bolt: B.fourteen - 0.05,
  sign: (B.later + B.the) / 2,
  holes: TUCK[1] + CATCH_HOLD,
  crash: B.inDec - 0.06,
  board: B.board - 0.04,
  page: B.day + 0.45,
  close: B.nine - 0.06,
};
/** A hard cut to the title, 1.5 s after "open". */
const TITLE_AT = lastWord('title') + 1.5;
for (let i = 1; i < SCENES.length; i++) if (S[SCENES[i][0]] <= S[SCENES[i - 1][0]]) throw new Error(`Scene "${SCENES[i][0]}" cuts in before the one before it.`);
if (S.hut <= line(N, 'going').end || S.hut >= B.a) throw new Error('The cut to the hut must fall between "going" and "A thousand days".');
if (S.close <= B.morning || S.close >= B.nine) throw new Error('The cut to the keepers must fall between "morning." and "Nine".');
if (S.holes <= line(N, 'sign').end) throw new Error('The cut to the bolt holes must come after "came down." ends.');

export const DURATION = N.duration;
export const ACTS: FilmAct[] = SCENES.map(([id, title]) => ({ start: S[id], title }));
/** The captions as voiced, each line's last phrase up as long as the voice (to the line's end, past where the aligner
 *  ends its last word), so "Until February 2024." hands straight to "After that,": every cut falls in a gap or at a
 *  chunk break. */
const CAPTIONS: NarrationChunk[] = N.lines.flatMap((l) => l.chunks.map((c, i) => (i === l.chunks.length - 1 ? { ...c, end: Math.max(c.end, l.end) } : c)));
const CUTS = [...SCENES.slice(1).map(([id]) => S[id]), TITLE_AT];

// --- The board and the date -------------------------------------------------------------------------------------------

/** At each early halt the board holds the run's count a moment, clatters to 0 in one turn and holds the 0 for two
 *  thirds of the halt, so each halt's 0 reads whole; the road stops with it. */
const PEAK = 0.06;
const DWELL = 0.54;
/** The early halts race by through "the road kept stopping" and the 1.5 s after it, the date running at one rate
 *  between them (no run shorter than one turn). */
const RACE = [B.solanas - 0.1, B.stoppingEnd + 1.5] as const;
interface Run {
  to: string;
  days: number;
  t0: number;
  t1: number;
}
const RUNS: Run[] = (() => {
  const days = NEWS.halts.slice(1, 6).map((d, i) => daysBetween(NEWS.halts[i], d));
  const running = RACE[1] - RACE[0] - days.length * DWELL;
  let [lo, hi] = [1, 1e5];
  for (let k = 0; k < 60; k++) {
    const rate = (lo + hi) / 2;
    if (days.reduce((a, d) => a + Math.max(TURN, d / rate), 0) > running) lo = rate;
    else hi = rate;
  }
  let t = RACE[0];
  return days.map((d, i) => {
    const t0 = t;
    const t1 = t0 + Math.max(TURN, d / hi);
    t = t1 + DWELL;
    return { to: NEWS.halts[i + 1], days: d, t0, t1 };
  });
})();
/** "Until February 2024": one unbroken climb from FEB 2023's 0 to 346, landing as the traffic stops dead under its
 *  brake lights, then the board's loudest clack, down to 0. */
const LAST_HALT = B.february + 0.18;
const CLIMB: Run = { to: LAST, days: OLD_HEIGHT, t0: RACE[1], t1: LAST_HALT };
const LAST_DROP = LAST_HALT + 0.24;
/** When the racing date passes Jul 29 2026, the day the road became five lanes (Ep 6): the widening has no beat of its
 *  own. */
const WIDE_DAY = daysBetween(LAST, '2026-07-29');
const WIDE_AT = (() => {
  let [lo, hi] = [COUNT_FROM, LAND];
  for (let k = 0; k < 50; k++) {
    const m = (lo + hi) / 2;
    if (raceDays(m) < WIDE_DAY) lo = m;
    else hi = m;
  }
  return hi;
})();
/** The crash days on the board: Dec 3 is day 1,031 and "added" turns it to Dec 4's 1,032. */
const DEC3 = daysBetween(LAST, CRASH.from);
const ADDED_DAY = daysBetween(LAST, CRASH.added);

/** A run's board: its flaps turn every TURN, counted back from its landing, each turn to the count at its end, so the
 *  landing count shows exactly when the run lands. */
function runBoard(value: (t: number) => number, t0: number, t1: number, t: number): So.BoardLook {
  if (t >= t1) return { count: Math.round(value(t1)) };
  if (t < t0) return { count: Math.round(value(t0)) };
  const j = Math.floor((t1 - t) / TURN);
  const end = t1 - j * TURN;
  const start = Math.max(t0, end - TURN);
  const from = Math.round(value(start));
  const to = Math.round(value(end));
  return from === to ? { count: to } : { count: to, from, flip: clamp((t - start) / (end - start)) };
}
const runValue = (r: Run) => (u: number) => (r.days * clamp((u - r.t0) / (r.t1 - r.t0)));

/** The board from DEC 2020 to the thousandth day. */
function raceBoard(t: number): So.BoardLook {
  const runs = [...RUNS, CLIMB];
  if (t < runs[0].t0) return { count: 0 };
  for (let i = 0; i < runs.length; i++) {
    const r = runs[i];
    if (t < r.t1) return runBoard(runValue(r), r.t0, r.t1, t);
    const drop = i < RUNS.length ? r.t1 + PEAK : LAST_DROP;
    if (t < drop) return { count: r.days };
    if (t < drop + TURN) return { count: 0, from: r.days, flip: (t - drop) / TURN };
    const next = runs[i + 1];
    if (next ? t < next.t0 : t < COUNT_FROM) return { count: 0 };
  }
  return runBoard(raceDays, COUNT_FROM, LAND, t);
}

/** Every flap turn the board makes, for its sound: when, how many flaps turn, and how hard (the resets louder, the last
 *  one loudest). */
export interface Flap {
  t: number;
  flaps: number;
  level: number;
}
const digitsOf = (n: number) => String(n).padStart(4, ' ');
const turned = (a: number, b: number) => [...digitsOf(a)].filter((ch, i) => ch !== digitsOf(b)[i]).length;
function flapsOf(): Flap[] {
  const out: Flap[] = [];
  const grid = (value: (t: number) => number, t0: number, t1: number, level: number) => {
    for (let j = 0; t1 - j * TURN > t0 + 1e-6; j++) {
      const end = t1 - j * TURN;
      const start = Math.max(t0, end - TURN);
      const [a, b] = [Math.round(value(start)), Math.round(value(end))];
      if (a !== b) out.push({ t: start, flaps: turned(a, b), level });
    }
  };
  for (const r of RUNS) {
    grid(runValue(r), r.t0, r.t1, 0.55);
    out.push({ t: r.t1 + PEAK, flaps: turned(r.days, 0), level: 0.8 });
  }
  grid(runValue(CLIMB), CLIMB.t0, CLIMB.t1, 0.55);
  out.push({ t: LAST_DROP, flaps: turned(CLIMB.days, 0), level: 1.6 });
  grid(raceDays, COUNT_FROM, LAND, 0.5);
  out.push({ t: B.added, flaps: turned(DEC3, ADDED_DAY), level: 0.85 });
  return out.sort((a, b) => a.t - b.t);
}

const MON = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const monthLabel = (iso: string) => `${MON[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;
const dayLabel = (iso: string) => T.fmtDate(iso).toUpperCase();
/** The corner date: NOV 2026 for the hook; DEC 2020 and each halt's month as the board resets; FEB 2024; the race's
 *  months; NOV 2 as the count lands; NOV 16 for the sign; DEC 2026, with no day, for the frost and the board; 2017, the
 *  idea's year as Ep 1 has it, on the notebook page; DEC 2026 again from "Nine years later". */
function chipText(t: number): string {
  if (t < S.road) return 'NOV 2026';
  if (t < GO) {
    let label = 'DEC 2020';
    for (const r of RUNS) if (t >= r.t1) label = monthLabel(r.to);
    return t >= LAST_HALT ? monthLabel(LAST) : label;
  }
  if (t < S.bolt) {
    const d = Math.round(raceDays(t));
    return d >= 1000 ? dayLabel(NEWS.thousand) : monthLabel(addDays(LAST, d));
  }
  if (t < S.crash) return dayLabel(NEWS.betaDropped);
  if (t >= S.page && t < S.close) return NEWS.idea;
  return 'DEC 2026';
}

// --- Traffic -------------------------------------------------------------------------------------------------------------

/** One scale for the whole film: a lane carries a car every `pitch` metres, PEAK_PITCH at the heaviest month (heavy but
 *  free: a car and a half between cars, still moving), farther apart in proportion as the day trades less. */
const PEAK_PITCH = 9;
const pitchOf = (story: Story, usd: number) => (PEAK_PITCH * story.trade.peak.usd) / usd;
const SKINS = ['#f1c9a5', '#e0a878', '#8d5a3b', '#c68e62', '#5e3a28'] as const;
const CAR = { half: 1.8, wide: 2.0, tall: 2.45 } as const;
/** The caption band's top, and the corner the series mark and the date sit in. */
const BAND = H - 90;
const CORNER = { x0: 40, y0: 0, x1: 300, y1: 112 } as const;

interface Car {
  lane: number;
  z0: number;
  color: string;
  driver: string;
}
const carOf = (lane: number, z0: number, id: number): Car => ({
  lane,
  z0,
  color: So.CAR_COLORS[Math.floor(hash(id * 5.31 + 0.7) * So.CAR_COLORS.length)],
  driver: SKINS[Math.floor(hash(id * 2.97 + 0.4) * SKINS.length)],
});
/** Cars along a lane from `from` outward, one every `pitch` metres give or take a quarter, the first within a pitch. */
function seedLane(lane: number, from: number, to: number, pitch: number, seed: number): Car[] {
  const out: Car[] = [];
  let z = from + pitch * hash(seed * 7.7 + lane * 1.3);
  for (let k = 0; z < to; k++) {
    out.push(carOf(lane, z, seed * 1000 + lane * 100 + k));
    z += Math.max(CAR.half * 4 + 0.4, pitch * (0.75 + 0.5 * hash(seed * 3.3 + lane * 17 + k * 1.9)));
  }
  return out;
}
/** A shot's moving traffic: each car's place at the shot's start, and how far the traffic has driven by t (its lane's
 *  way, LANE_DIR). */
interface Stream {
  cars: Car[];
  dist: (t: number) => number;
}
const zOf = (st: Stream, c: Car, t: number) => c.z0 + LANE_DIR[c.lane] * st.dist(t);
const vehiclesOf = (st: Stream, t: number, brake = 0): So.Vehicle[] => st.cars.map((c) => ({ lane: c.lane, z: zOf(st, c, t), color: c.color, driver: c.driver, brake }));

interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
/** A car's box on the stage (null when any of it is behind the camera). */
function carBox(c: So.Camera, lane: number, z: number): Box | null {
  const x = So.laneX(lane);
  const ps = [x - CAR.wide / 2, x + CAR.wide / 2].flatMap((px) => [0, CAR.tall].flatMap((py) => [z - CAR.half, z + CAR.half].map((pz) => So.project(c, px, py, pz))));
  if (ps.some((p) => p.d <= So.NEAR + 0.05)) return null;
  return { x0: Math.min(...ps.map((p) => p.x)), y0: Math.min(...ps.map((p) => p.y)), x1: Math.max(...ps.map((p) => p.x)), y1: Math.max(...ps.map((p) => p.y)) };
}
const meets = (a: Box, b: Box, pad = 0) => a.x0 < b.x1 + pad && a.x1 > b.x0 - pad && a.y0 < b.y1 + pad && a.y1 > b.y0 - pad;
/** A box to keep traffic clear of while `from`..`to` (a character, a name or a payoff during its line). */
interface Clear extends Box {
  from: number;
  to: number;
}
/** How a shot keeps its traffic: `clear`, boxes to keep it out of while they're kept clear; `window`, the pane it's
 *  seen through (it may come and go at the pane's edges); `solo`, a close framing, where no car may meet another; and
 *  `opens`, lanes that open during the shot, each with when (no car shows in it before). */
interface Keep {
  clear?: readonly Clear[];
  window?: Box;
  solo?: boolean;
  opens?: Readonly<Record<number, number>>;
}
const clip = (a: Box, b: Box): Box | null => {
  const r = { x0: Math.max(a.x0, b.x0), y0: Math.max(a.y0, b.y0), x1: Math.min(a.x1, b.x1), y1: Math.min(a.y1, b.y1) };
  return r.x0 < r.x1 && r.y0 < r.y1 ? r : null;
};
/** A shot's camera: fixed, or moving with film time. */
type Lens = So.Camera | ((t: number) => So.Camera);
const lensAt = (c: Lens, t: number) => (typeof c === 'function' ? c(t) : c);
/** The traffic a shot keeps: a car shows for the whole shot or not at all, and not if, anywhere in it, any of it on the
 *  stage (or in the pane it's seen through) dips into the caption band or the corner, or meets a box while it's to be
 *  kept clear, or (`solo`) another kept car. A moving camera is checked where it is at each moment. */
function keepCars(c: Lens, st: Stream, t0: number, t1: number, o: Keep = {}): Stream {
  const kept: Car[] = [];
  const steps = Math.max(2, Math.ceil((t1 - t0) / 0.04));
  const view: Box = o.window ?? { x0: 0, y0: 0, x1: W, y1: H };
  const boxesOf = (car: Car) => Array.from({ length: steps + 1 }, (_, i) => {
    const t = lerp(t0, t1, i / steps);
    const raw = carBox(lensAt(c, t), car.lane, zOf(st, car, t));
    const b = raw && clip(raw, view);
    return b ? { t, b } : null;
  });
  const keptBoxes: ({ t: number; b: Box } | null)[][] = [];
  for (const car of st.cars) {
    const bs = boxesOf(car);
    const opens = o.opens?.[car.lane];
    const bad = bs.some((s) => {
      if (!s) return false;
      if (opens !== undefined && s.t < opens) return true;
      if (s.b.y1 > BAND || meets(s.b, CORNER)) return true;
      return (o.clear ?? []).some((k) => s.t >= k.from && s.t <= k.to && meets(s.b, k));
    });
    if (bad) continue;
    if (o.solo && keptBoxes.some((ob) => ob.some((s, i) => s && bs[i] && meets(s.b, bs[i]!.b, 2)))) continue;
    kept.push(car);
    keptBoxes.push(bs);
  }
  return { cars: kept, dist: st.dist };
}

// --- The lamp posts ---------------------------------------------------------------------------------------------------

/** A lamp post's place, [x, z]: one of So.LAMP_X by one of So.LAMP_Z, where the world stands one. */
type Post = readonly [number, number];
const POSTS: readonly Post[] = So.LAMP_Z.flatMap((z) => So.LAMP_X.map((x) => [x, z] as const)).filter(([x, z]) => So.lampHere(x, z));
/** Points up a post's pole from its foot (the first), fine enough that no band of 90 px falls between two on the
 *  stage, then out along its arm to both ends of its lamp head. */
const POLE = 33;
function postPoints([x, z]: Post): V3[] {
  const hx = x + (x < 0 ? 1 : -1) * So.LAMP.arm;
  const pole = Array.from({ length: POLE }, (_, k): V3 => [x, (So.LAMP.y * k) / (POLE - 1), z]);
  const arm = Array.from({ length: 4 }, (_, k): V3 => [lerp(x, hx, (k + 1) / 4), So.LAMP.y, z]);
  return [...pole, ...arm, [hx - 0.42, So.LAMP.y, z], [hx + 0.42, So.LAMP.y, z]];
}
/** Where a shot's car is at a moment. */
interface Spot {
  lane: number;
  z: number;
}
const spotsOf = (st: Stream) => (t: number): Spot[] => st.cars.map((c) => ({ lane: c.lane, z: zOf(st, c, t) }));
/** How a shot keeps its lamp posts: the cars it shows at each moment, the pane it's seen through, and boxes no post
 *  may enter (the close's keepers and the sun's dome, with the sky between them). */
interface PostKeep {
  cars?: (t: number) => readonly Spot[];
  window?: Box;
  clear?: readonly Box[];
}
/** The gap a post's foot keeps from every car's whole silhouette on the stage. */
const FOOT_CLEAR = 6;
/** The lamp posts a shot leaves out: any that at some moment of it has its pole or foot in the caption band, stands by
 *  the corner's stamp (within 420 by 130 of the stage's corner), has a car's silhouette within FOOT_CLEAR of its foot,
 *  or enters one of `clear` (all as seen through its pane, if it has one). A moving camera is checked where it is at
 *  each moment. Each verge's row then keeps only its longest unbroken run of the posts it shows, and none if that's a
 *  single post, so no row stops and starts again or leaves one post standing alone. */
function postsOut(lens: Lens, t0: number, t1: number, o: PostKeep = {}): Post[] {
  const view: Box = o.window ?? { x0: 0, y0: 0, x1: W, y1: H };
  const steps = Math.max(1, Math.ceil((t1 - t0) / 0.04));
  const inView = (x: number, y: number, pad = 0) => x > view.x0 - pad && x < view.x1 + pad && y > view.y0 - pad && y < view.y1 + pad;
  const points = POSTS.map(postPoints);
  const out = new Set<number>();
  const seen = new Set<number>();
  for (let i = 0; i <= steps; i++) {
    const t = lerp(t0, t1, i / steps);
    const c = lensAt(lens, t);
    let cars: Box[] | null = null;
    POSTS.forEach((_, j) => {
      if (out.has(j)) return;
      const ps = points[j].map((p) => So.project(c, p[0], p[1], p[2]));
      const hit = ps.some((p, k) => {
        if (p.d <= So.NEAR + 0.05) return false;
        const hw = (0.1 * c.f) / p.d;
        if (k < POLE && p.y > BAND && p.y < Math.min(H, view.y1) + 2 && p.x + hw > view.x0 && p.x - hw < view.x1) return true;
        if (!inView(p.x, p.y)) return false;
        if (p.x > -20 && p.x < 420 && p.y > -20 && p.y < 130) return true;
        return (o.clear ?? []).some((b) => p.x + hw > b.x0 && p.x - hw < b.x1 && p.y > b.y0 && p.y < b.y1);
      });
      const foot = ps[0];
      if (ps.some((p) => p.d > So.NEAR + 0.05 && inView(p.x, p.y))) seen.add(j);
      if (hit) out.add(j);
      else if (o.cars && foot.d > So.NEAR + 0.05 && inView(foot.x, foot.y, FOOT_CLEAR)) {
        cars ??= o.cars(t).flatMap((car) => {
          const raw = carBox(c, car.lane, car.z);
          const b = raw && clip(raw, view);
          return b ? [b] : [];
        });
        const hw = (0.1 * c.f) / foot.d;
        const fb: Box = { x0: foot.x - hw, y0: foot.y - 1, x1: foot.x + hw, y1: foot.y + 1 };
        if (cars.some((b) => meets(fb, b, FOOT_CLEAR))) out.add(j);
      }
    });
  }
  for (const vx of So.LAMP_X) {
    const row = POSTS.flatMap((p, j) => (p[0] === vx && (seen.has(j) || out.has(j)) ? [j] : [])).sort((a, b) => POSTS[a][1] - POSTS[b][1]);
    let best: number[] = [];
    let run: number[] = [];
    for (const j of [...row, -1]) {
      if (j >= 0 && !out.has(j)) run.push(j);
      else {
        if (run.length > best.length) best = run;
        run = [];
      }
    }
    for (const j of row) if (best.length < 2 || !best.includes(j)) out.add(j);
  }
  return POSTS.filter((_, j) => out.has(j));
}

/** A distance curve from a speed curve, integrated on a fine grid from t0 to t1. */
function distanceOf(speed: (t: number) => number, t0: number, t1: number): (t: number) => number {
  const dt = 1 / 240;
  const n = Math.ceil((t1 - t0) / dt) + 1;
  const d = new Float64Array(n);
  for (let i = 1; i < n; i++) d[i] = d[i - 1] + 0.5 * (speed(t0 + (i - 1) * dt) + speed(t0 + i * dt)) * dt;
  return (t) => {
    const u = clamp((t - t0) / dt, 0, n - 1);
    const i = Math.min(n - 2, Math.floor(u));
    return lerp(d[i], d[i + 1], u - i);
  };
}

// --- The hook ------------------------------------------------------------------------------------------------------

/** The hook's traffic, November's average day, small and spaced far below, driving on slowly in the city side's three
 *  lanes past the plaque's right (the sea side's two run behind the plaque, and nothing crosses it during the line),
 *  laid out as the line starts over the road the beam leaves in view (it hides the road past about z 49). */
const HOOK_V = 3;
const HOOK_SEEN = OPENER_END - 0.6;
const HOOK_LANES = [4, 2, 3] as const;
const HOOK_FAR = 49;
/** The high view's traffic from `from` (the hook's, then NOV 16's under the bolt that turns): laid out from `near` as
 *  the shot first shows it. Under the opener the hook's cars wait where it first shows them (keepCars checks them from
 *  there). */
function buildHigh(story: Story, usd: number, from: number, to: number, seed: number): Stream {
  const pitch = pitchOf(story, usd);
  const dist = (t: number) => HOOK_V * (Math.max(t, from) - from);
  const near = VIEW.hook.near + 0.5;
  const count = Math.max(1, Math.round((HOOK_LANES.length * (HOOK_FAR - near)) / pitch));
  const cars = So.spacedTraffic({ count, lanes: HOOK_LANES, z0: near, z1: HOOK_FAR, seed, gap: 13 }).map((v, i) => ({ ...carOf(v.lane, v.z, 900 + seed * 10 + i), color: v.color!, driver: v.driver! }));
  return keepCars(VIEW.hook.camera, { cars, dist }, from, to);
}
/** The keeper's hand: in from the top right to fit the wrench on "Some bolts"; it leans on it through "take years", the
 *  bolt holding fast on "years"; on "undo" it eases off and draws back. */
const reachAt = (t: number) => easeInOut(prog(t, B.some - 0.4, B.bolts + 0.12)) * (1 - easeInOut(prog(t, B.undo + 0.05, B.undoEnd + 0.6)));
function strainAt(t: number): number {
  const lean = easeInOut(prog(t, B.take - 0.12, B.years)) * (1 - easeInOut(prog(t, B.undo - 0.25, B.undo + 0.12)));
  // The bolt holds: a hair of tremor in the heave while it's hardest.
  const hold = easeOut(prog(t, B.years - 0.1, B.years + 0.1)) * (1 - prog(t, B.yearsEnd + 0.2, B.undo));
  return clamp(lean + 0.06 * hold * Math.sin(t * 47));
}
/** The plaque in the wind, a little, and a touch more as the hand lets go of the bracket. */
const swingAt = (t: number) => 0.045 * Math.sin(t * 1.25 + 0.4) + 0.018 * Math.sin(t * 2.9) + 0.03 * Math.sin((t - B.undo) * 3.1) * easeOut(prog(t, B.undo, B.undo + 0.3)) * (1 - prog(t, B.undo + 0.3, B.undo + 2.2));

const NIGHT = So.mileAt(LIGHT.night);
/** NOV 16, the hook's bolt again: the hand on it as the shot opens, and on "days later" the wrench swings round, the bolt
 *  giving at last; the hand draws back with it in the jaw, its hole left dark, the plaque swinging as it goes. */
const TURN_OUT = [B.days2, B.later - 0.15] as const;
const undoneAt = (t: number) => easeInOut(prog(t, TURN_OUT[0], TURN_OUT[1]));
const boltReach = (t: number) => 1 - easeInOut(prog(t, TURN_OUT[1] + 0.05, S.sign - 0.03));
function drawBolt(g: G, plan: Plan, t: number): void {
  const c = VIEW.hook.camera;
  const give = 0.05 * Math.sin((t - TURN_OUT[1]) * 3.4) * easeOut(prog(t, TURN_OUT[1], TURN_OUT[1] + 0.25));
  So.drawBackdrop(g, NIGHT, c, plan.posts.bolt);
  So.drawStreet(g, NIGHT, c, {
    board: { count: daysBetween(LAST, NEWS.betaDropped) },
    plaque: { swing: swingAt(t) + give, undone: undoneAt(t) },
    traffic: vehiclesOf(plan.bolt, t),
    reach: boltReach(t),
    strain: 0,
    noLamps: plan.posts.bolt,
    t,
  });
}
function drawHook(g: G, plan: Plan, t: number): void {
  const c = VIEW.hook.camera;
  So.drawBackdrop(g, NIGHT, c, plan.posts.hook);
  So.drawStreet(g, NIGHT, c, {
    board: { count: daysBetween(LAST, '2026-11-13') },
    plaque: { swing: swingAt(t) },
    traffic: vehiclesOf(plan.hook, t),
    reach: reachAt(t),
    strain: strainAt(t),
    noLamps: plan.posts.hook,
    t,
  });
}

// --- The stops, the last halt, and the race --------------------------------------------------------------------------

/** How fast the road's traffic moves through the stops: driving between halts, braking to a stop at each, stopped dead
 *  at the last until "After that", then pulling away. */
const RUN_V = 16;
const GO_V = 15;
function roadSpeed(t: number): number {
  if (t < RACE[0]) return 0;
  let m = easeInOut(prog(t, RACE[0], RACE[0] + 0.25));
  for (const r of RUNS) {
    const stop = r.t1;
    const end = r.t1 + DWELL;
    if (t > stop - 0.18 && t < end + 0.22) m = Math.min(m, t < stop ? 1 - easeInOut(prog(t, stop - 0.18, stop)) : t < end - 0.06 ? 0 : easeInOut(prog(t, end - 0.06, end + 0.22)));
  }
  if (t >= CLIMB.t0 - 0.3) m = Math.min(m, 1 - easeInOut(prog(t, LAST_HALT - 0.3, LAST_HALT)));
  if (t < GO) return RUN_V * m;
  return GO_V * easeInOut(prog(t, GO, GO + 1.8));
}
/** The brake lights: on at DEC 2020's halt; at each later halt a flicker, then on while the road is stopped; on and
 *  steady red as it stops dead at the last; out on "After that". */
const FLICKER = [0.06, 0.05, 0.06, 0.04] as const;
function roadBrake(t: number): number {
  if (t < RACE[0] + 0.12) return 1;
  for (const r of RUNS) {
    const from = r.t1 - 0.2;
    if (t >= from && t < r.t1 + DWELL - 0.02) {
      let u = t - from;
      for (let i = 0; i < FLICKER.length; i++) {
        if (u < FLICKER[i]) return i % 2 === 0 ? 1 : 0.1;
        u -= FLICKER[i];
      }
      return 1;
    }
  }
  if (t >= LAST_HALT - 0.32 && t < GO) return 1;
  if (t >= GO && t < GO + 0.08) return 1 - (t - GO) / 0.08;
  return 0;
}

/** The road's cars through the stops: each halt shows as many as its day's trading over the lanes in view, out to
 *  ROAD_FAR (before Sep 14, 2022 there's no series: a sparse trickle, two a lane). The trickle's cars drive on through
 *  the early halts; the halts of SEP 2022 and FEB 2023 traded less (FEB 2023 too little for a car on this scale: it
 *  keeps one, so its brake lights read), so the rest dissolve out as the date runs past them, a time-lapse of months;
 *  through the climb to FEB 2024 its new traffic dissolves in, braking into place. Nothing appears or leaves near the
 *  camera's end of the road but by dissolving. */
const ROAD_FAR = 700;
/** Through the halts the camera pushes slowly in toward the board, ROAD_PUSH in all, zoomed about ROAD_PIVOT (by the
 *  board's right edge, over the railing), which keeps the board whole at the right, the lanes in frame and the
 *  walkway's railing below the corner's stamp: from the cut at one steady creep (eased in over ROAD_EASE[0]), arriving
 *  close for February 2024's zero and still creeping through the hold until "After that," (only the cars stop), then
 *  easing to rest over ROAD_EASE[1] and held through the race. */
const ROAD_PUSH = 1.25;
const ROAD_PIVOT = { x: 1200, y: 170 } as const;
const ROAD_EASE = [0.8, 0.6] as const;
/** How far the push has come by t, 0..1: its steady pace eased in at the cut and out after "After that,", run up. */
function roadPushed(t: number): number {
  const [e0, e1] = ROAD_EASE;
  const run = (u: number) => {
    if (u <= S.road) return 0;
    if (u <= S.road + e0) return (u - S.road) ** 2 / (2 * e0);
    if (u <= GO) return e0 / 2 + (u - S.road - e0);
    const v = Math.min(u, GO + e1) - GO;
    return e0 / 2 + (GO - S.road - e0) + v - (v * v) / (2 * e1);
  };
  return run(t) / run(Infinity);
}
const roadZoom = (t: number) => 1 + (ROAD_PUSH - 1) * roadPushed(t);
/** A camera zoomed `k` times about a point of the stage. */
const zoomed = (c: So.Camera, k: number, about: { x: number; y: number }): So.Camera => ({ ...c, f: c.f * k, cx: about.x + k * (c.cx - about.x), hz: about.y + k * (c.hz - about.y) });
const roadCam = (t: number) => zoomed(VIEW.road.camera, roadZoom(t), ROAD_PIVOT);
/** The nearest a car's middle comes in the road's lanes: its whole box above the caption band at the push's closest
 *  (the band reaches further up the road as it goes in), and a metre more. */
const ROAD_NEAR = (() => {
  const c = roadCam(Infinity);
  let z = VIEW.road.near;
  for (let b = carBox(c, 1, z); !b || b.y1 > BAND; b = carBox(c, 1, z)) z += 0.25;
  return z + 1;
})();
/** The three lanes the younger road had (lanes 1 to 3; it became five in July 2026). Lane 4 stays empty here: from this
 *  eye a lamp post's foot would meet its cars. */
const YOUNG_LANES = [2, 3, 1] as const;
interface RoadCar extends Car {
  /** Film times it fades in over and out over (none: always there). */
  fadeIn?: readonly [number, number];
  fadeOut?: readonly [number, number];
}
interface Road {
  cars: RoadCar[];
  dist: (t: number) => number;
  /** The race's traffic over FEB 2024's: RACE_LAYERS interleaved sets of cars, the first k of them together a lane's
   *  traffic at k/RACE_LAYERS of the way from FEB 2024's day to the heaviest month's. */
  layers: Car[][];
  /** How far layer k shows at t, 0..1. */
  shown: (k: number, t: number) => number;
}
/** The race is a time-lapse of months: each month's traffic dissolves in over FEB 2024's and out again as the date runs
 *  on (no car comes up from under the frame), a layer at a time, out to RACE_TO, where a car is a few px wide. A layer
 *  comes in once the racing month's trading passes its share (and goes once it falls back past it), each change a
 *  DISSOLVE long, so no car lingers half there. */
const RACE_LAYERS = 4;
const RACE_TO = 330;
const DISSOLVE = 0.28;
/** Where in each run of RACE_LAYERS pitches each layer's car sits, so the first k layers spread evenly. */
const LAYER_SLOT = [0, 2, 1, 3] as const;
function layout(count: number, lanes: readonly number[], z0: number, z1: number, seed: number): { lane: number; z: number }[] {
  const share = (z1 - z0) / Math.max(1, count);
  return Array.from({ length: count }, (_, i) => ({ lane: lanes[i % lanes.length], z: z0 + share * (i + 0.15 + 0.3 * hash(seed * 4.1 + i * 2.7)) }));
}
function buildRoad(story: Story): Road {
  const dist = distanceOf(roadSpeed, S.road, S.hut);
  const total = dist(S.hut);
  const lanesIn = YOUNG_LANES.length;
  const countOf = (usd: number) => ((ROAD_FAR - ROAD_NEAR) * lanesIn) / pitchOf(story, usd);
  // The toward lane's cars must stay past `near` until the cut; the others only drive away.
  const placeable = (lane: number, z: number, when: number) => (LANE_DIR[lane] > 0 ? z >= ROAD_NEAR : z - (total - dist(when)) >= ROAD_NEAR);
  const at0 = (lane: number, z: number, when: number) => z - LANE_DIR[lane] * dist(when);
  // DEC 2020: the trickle, two a lane, the nearest in the lanes running away so its brake lights lead.
  const trickle = layout(2 * lanesIn, YOUNG_LANES, ROAD_NEAR, ROAD_FAR, 3).map((p, i) => {
    let z = p.z;
    while (!placeable(p.lane, z, S.road)) z += 12;
    return carOf(p.lane, at0(p.lane, z, S.road), 70 + i);
  });
  const nSep = Math.max(1, Math.round(countOf(story.trade.halts['2022-09-30'])));
  const nFeb23 = Math.max(1, Math.round(countOf(story.trade.halts['2023-02-25'])));
  const nFeb24 = Math.max(nFeb23 + 1, Math.round(countOf(story.trade.halts[LAST])));
  const cars: RoadCar[] = [];
  const sepRun = RUNS[3];
  const febRun = RUNS[4];
  trickle.forEach((c, i) => {
    if (i < nFeb23) cars.push(c);
    else if (i < nSep) cars.push({ ...c, fadeOut: [febRun.t0, febRun.t1 + 0.06] });
    else cars.push({ ...c, fadeOut: [sepRun.t0 - 0.05, sepRun.t1 + 0.08] });
  });
  // FEB 2024: the new traffic, where it stops dead, kept a car's length and more from the ones already there.
  const stays = cars.filter((c) => !c.fadeOut);
  const fresh = layout(nFeb24 - stays.length, [3, 1, 2], ROAD_NEAR + 16, ROAD_FAR, 9);
  fresh.forEach((p, i) => {
    let z = p.z;
    for (let k = 0; k < 40; k++) {
      const clash = stays.some((o) => o.lane === p.lane && Math.abs(o.z0 + LANE_DIR[o.lane] * dist(LAST_HALT) - z) < 14);
      if (!clash && placeable(p.lane, z, LAST_HALT) && z - dist(LAST_HALT) + dist(CLIMB.t0) >= ROAD_NEAR) break;
      z += 9;
    }
    cars.push({ ...carOf(p.lane, at0(p.lane, z, LAST_HALT), 300 + i), fadeIn: [CLIMB.t0 + 0.04, LAST_HALT - 0.28] });
  });
  // The race's layers: in each lane a slot every PEAK_PITCH (give or take), dealt round the layers, placed where they are
  // as the road moves off: past `near` in the lanes running away, past it and the race's drive in the lane coming
  // toward the gantry, and a car's length and more clear of FEB 2024's cars, which drive on among them.
  const travel = total - dist(GO);
  const run = RACE_LAYERS * PEAK_PITCH;
  const layers: Car[][] = Array.from({ length: RACE_LAYERS }, () => []);
  for (const lane of YOUNG_LANES) {
    const from = ROAD_NEAR + 2 + (LANE_DIR[lane] > 0 ? 0 : travel);
    for (let j = 0; from + j * run < RACE_TO + (LANE_DIR[lane] > 0 ? 0 : travel); j++) {
      LAYER_SLOT.forEach((slot, k) => {
        const z = from + hash(lane * 5.7) * run * 0.25 + j * run + slot * PEAK_PITCH + 2.2 * (hash(lane * 17 + j * 3.1 + k * 0.7) - 0.5);
        if (z < from) return;
        const clash = cars.some((o) => o.lane === lane && !(o.fadeOut && o.fadeOut[1] <= GO) && Math.abs(o.z0 + LANE_DIR[lane] * dist(GO) - z) < 8.5);
        if (!clash) layers[k].push(carOf(lane, at0(lane, z, GO), 600 + lane * 100 + j * 4 + k));
      });
    }
  }
  // How far each racing month's trading is from FEB 2024's day to the heaviest month, smoothed a little; each layer on
  // once it passes the layer's share by a margin and off once it falls back past it by one, sampled every STEP from GO.
  const months = story.trade.months;
  const base = story.trade.halts[LAST];
  const swell = (t: number) => {
    let sum = 0;
    const dts = [-0.24, -0.12, 0, 0.12, 0.24];
    for (const dt of dts) sum += clamp(((months[addDays(LAST, Math.round(raceDays(t + dt))).slice(0, 7)] ?? story.trade.thousand) - base) / (story.trade.peak.usd - base));
    return sum / dts.length;
  };
  const STEP = 1 / 60;
  const n = Math.ceil((S.hut - GO) / STEP) + 1;
  const on = layers.map((_, k) => {
    const row = new Uint8Array(n);
    let state = 0;
    for (let i = 0; i < n; i++) {
      const v = swell(GO + i * STEP) * RACE_LAYERS - k;
      if (state === 0 && v > 0.62) state = 1;
      else if (state === 1 && v < 0.38) state = 0;
      row[i] = state;
    }
    return row;
  });
  const span = Math.round(DISSOLVE / STEP);
  const shown = (k: number, t: number) => {
    if (t < GO) return 0;
    const i1 = Math.min(n - 1, Math.floor((t - GO) / STEP));
    let sum = 0;
    for (let j = 0; j < span; j++) sum += on[k][Math.max(0, i1 - j)];
    return easeInOut(sum / span);
  };
  return { cars, dist, layers, shown };
}

/** The road's cars drawn at t, as drawRoad draws them: the halts' and the race's, steady or part way through a
 *  dissolve. */
function roadSpots(road: Road, t: number): Spot[] {
  const at = (car: Car): Spot => ({ lane: car.lane, z: car.z0 + LANE_DIR[car.lane] * road.dist(t) });
  const out = road.cars.filter((car) => !(car.fadeOut && t >= car.fadeOut[1]) && !(car.fadeIn && t < car.fadeIn[0])).map(at);
  if (t >= GO) road.layers.forEach((cars, k) => road.shown(k, t) > 0.004 && out.push(...cars.map(at)));
  return out;
}

/** The younger place, 1 in the stops: the road three lanes wide until it widens as the date passes JUL 2026, the city
 *  darker and the plaque new until the race brings both to now. One knob in the world moves the road's width with the
 *  city and the plaque, so the race draws what stands above the horizon a second time, at the place's own age. */
const roadYoung = (t: number) => (t < GO ? 1 : 1 - easeInOut(prog(t, WIDE_AT, WIDE_AT + 0.35)));
const cityYoung = (t: number) => (t < GO ? 1 : 1 - raceDays(t) / 1000);

let layer: { canvas: HTMLCanvasElement; g: G } | null = null;
/** An offscreen copy of the frame's canvas, its transform matched, cleared. */
function offscreen(g: G): G {
  const cv = g.canvas as HTMLCanvasElement;
  if (!layer || layer.canvas.width !== cv.width || layer.canvas.height !== cv.height) {
    const canvas = document.createElement('canvas');
    canvas.width = cv.width;
    canvas.height = cv.height;
    layer = { canvas, g: canvas.getContext('2d')! };
  }
  const o = layer.g;
  o.setTransform(1, 0, 0, 1, 0, 0);
  o.globalAlpha = 1;
  o.clearRect(0, 0, cv.width, cv.height);
  o.setTransform(g.getTransform());
  return o;
}
/** Lays an offscreen layer over the frame, `alpha` of it, clipped to `clip` on the stage if given. */
function lay(g: G, o: G, alpha: number, clip?: Box): void {
  g.save();
  if (clip) {
    g.beginPath();
    g.rect(clip.x0, clip.y0, clip.x1 - clip.x0, clip.y1 - clip.y0);
    g.clip();
  }
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha = alpha;
  g.drawImage(o.canvas, 0, 0);
  g.restore();
}

function drawRoad(g: G, plan: Plan, t: number): void {
  const c = roadCam(t);
  const road = plan.road;
  const brake = roadBrake(t);
  const s: So.Mile = { ...NIGHT, young: roadYoung(t) };
  const steady: So.Vehicle[] = [];
  /** The cars part way through a dissolve, in groups that share one (the halts' groups take turns; two of the race's
   *  layers rarely overlap). */
  const fading: { cars: So.Vehicle[]; alpha: number }[] = [];
  const at = (car: Car): So.Vehicle => ({ lane: car.lane, z: car.z0 + LANE_DIR[car.lane] * road.dist(t), color: car.color, driver: car.driver, brake });
  const halts: So.Vehicle[] = [];
  let haltAlpha = 0;
  for (const car of road.cars) {
    const v = at(car);
    if (car.fadeOut && t >= car.fadeOut[1]) continue;
    if (car.fadeIn && t < car.fadeIn[0]) continue;
    if (car.fadeOut && t >= car.fadeOut[0]) {
      halts.push(v);
      haltAlpha = 1 - easeInOut(prog(t, car.fadeOut[0], car.fadeOut[1]));
    } else if (car.fadeIn && t < car.fadeIn[1]) {
      halts.push(v);
      haltAlpha = easeInOut(prog(t, car.fadeIn[0], car.fadeIn[1]));
    } else steady.push(v);
  }
  if (halts.length) fading.push({ cars: halts, alpha: haltAlpha });
  // In the race, each month's traffic over FEB 2024's, a layer at a time.
  if (t >= GO)
    road.layers.forEach((cars, k) => {
      const a = road.shown(k, t);
      if (a >= 0.996) steady.push(...cars.map(at));
      else if (a > 0.004) fading.push({ cars: cars.map(at), alpha: a });
    });
  const scene = (traffic: So.Vehicle[]): So.Scene => ({ board: raceBoard(t), plaque: { swing: 0.04 * Math.sin(t * 1.2 + 0.4) + 0.015 * Math.sin(t * 2.7) }, traffic, noLamps: plan.posts.road, t });
  const draw = (gg: G, ss: So.Mile, traffic: So.Vehicle[]) => {
    So.drawBackdrop(gg, ss, c, plan.posts.road);
    So.drawStreet(gg, ss, c, scene(traffic));
  };
  draw(g, s, steady);
  for (const f of fading) {
    if (f.alpha <= 0.004) continue;
    const o = offscreen(g);
    draw(o, s, [...steady, ...f.cars]);
    lay(g, o, f.alpha);
  }
  // The city on its bluff and the plaque at the place's own age through the race: everything above the horizon (no
  // car reaches up there, and the lanes' paint stays below it).
  const cy = cityYoung(t);
  if (t >= GO && Math.abs(cy - s.young) > 0.01) {
    const o = offscreen(g);
    draw(o, { ...s, young: cy }, []);
    lay(g, o, 1, { x0: 0, y0: 0, x1: W, y1: c.hz + 1 });
  }
}

// --- The hut: the thousandth day, and the crash days ---------------------------------------------------------------------

/** The hut's two framings (the world's HUT_IN): the camera the road is seen through the window with, the window's pane
 *  on the stage, and where the keepers stand in the room. */
type HutView = (typeof So.HUT_IN)['room' | 'close'];
const ROOM = So.HUT_IN.room;
const BOARD_CLOSE = So.HUT_IN.close;
const area = (b: Box) => (b.x1 - b.x0) * (b.y1 - b.y0);
/** A stream through the hut's window at a day's trading, coming and going at the pane's edges: a car every `pitch`
 *  metres in each lane, the lane's cars set along it where they show best between the keepers' heads through `focus`
 *  (the lanes taken in turn, each filling the moments the ones before leave emptiest). Only the road's far lanes show
 *  over the sill, so a day's few cars are placed to be seen rather than left to chance. */
const HUT_V = 9;
function buildPane(story: Story, usd: number, lanes: readonly number[], t0: number, t1: number, view: HutView, focus: readonly [number, number], seed: number, opens?: Keep['opens']): Stream {
  const pitch = pitchOf(story, usd);
  const dist = (t: number) => HUT_V * (t - t0);
  const hide: Box[] = [view.keeper, ...view.others].map((k) => ({ x0: k.x - 20 * k.s, y0: k.y - 64 * k.s, x1: k.x + 20 * k.s, y1: H }));
  const seen = (lane: number, z: number) => {
    const raw = carBox(view.cam, lane, z);
    const b = raw && clip(raw, view.pane);
    if (!b) return 0;
    return Math.max(0, hide.reduce((a, h) => a - area(clip(b, h) ?? { x0: 0, y0: 0, x1: 0, y1: 0 }), area(b)));
  };
  const n = Math.max(2, Math.ceil((focus[1] - focus[0]) / 0.1));
  const steps = Array.from({ length: n + 1 }, (_, i) => lerp(focus[0], focus[1], i / n));
  const cover = steps.map(() => 0);
  const cars: Car[] = [];
  for (const lane of lanes) {
    const along = (phase: number) => {
      const zs: number[] = [];
      for (let z = -160 + phase; z < 120; z += pitch) zs.push(z);
      return zs;
    };
    // Before its lane opens, none of its cars may show.
    const early = (zs: number[]) => opens?.[lane] !== undefined && zs.some((z) => Array.from({ length: 12 }, (_, i) => lerp(t0, opens[lane], i / 11)).some((t) => seen(lane, z + LANE_DIR[lane] * dist(t)) > 0));
    let best = { score: -1, zs: along(0) };
    for (let k = 0; k < 32; k++) {
      const zs = along((k / 32) * pitch);
      if (early(zs)) continue;
      const score = steps.reduce((a, t, i) => a + Math.sqrt(cover[i] + zs.reduce((b, z) => b + seen(lane, z + LANE_DIR[lane] * dist(t)), 0)), 0);
      if (score > best.score) best = { score, zs };
    }
    steps.forEach((t, i) => (cover[i] += best.zs.reduce((b, z) => b + seen(lane, z + LANE_DIR[lane] * dist(t)), 0)));
    best.zs.forEach((z, i) => cars.push(carOf(lane, z, seed * 1000 + lane * 100 + i)));
  }
  return keepCars(view.cam, { cars, dist }, t0, t1, { window: view.pane, opens });
}

/** Through the hut's window, from the cut (mid JAN 2025, the heaviest month) to the thousandth day and on: NOV 2's
 *  traffic, the road's two new lanes taking it once the date has passed JUL 2026, and with it each racing month's
 *  extra: a car every PEAK_PITCH in each lane (give or take, a car's length and more clear of NOV 2's), each with a
 *  share of the way from NOV 2's trading to the heaviest month's (SPREAD round its lane), on the road if the month it
 *  comes into view in traded that much more. In so small a pane the months show in how many cars come by, so no car
 *  fades in or out in view. */
const SPREAD = [0, 4, 2, 6, 1, 5, 3, 7] as const;
function buildHutPane(story: Story): Stream {
  const { months, thousand, peak } = story.trade;
  const opens = { 0: WIDE_AT + 0.35, 4: WIDE_AT + 0.35 };
  const lanes = [0, 1, 2, 3, 4];
  const base = buildPane(story, thousand, lanes, S.hut, S.bolt, ROOM, [LAND - 0.3, S.bolt], 61, opens);
  const dense = buildPane(story, peak.usd, lanes, S.hut, S.bolt, ROOM, [S.hut, LAND], 62, opens);
  const share = (t: number) => clamp(((months[addDays(LAST, Math.round(raceDays(t))).slice(0, 7)] ?? thousand) - thousand) / (peak.usd - thousand));
  const seenAt = (car: Car) => {
    for (let t = S.hut; t < S.bolt; t += 0.02) {
      const b = carBox(ROOM.cam, car.lane, zOf(base, car, t));
      if (b && clip(b, ROOM.pane)) return t;
    }
    return null;
  };
  const extra = lanes.flatMap((lane) =>
    dense.cars
      .filter((c) => c.lane === lane && !base.cars.some((o) => o.lane === lane && Math.abs(o.z0 - c.z0) < 8.5))
      .sort((a, b) => a.z0 - b.z0)
      .filter((c, j) => {
        const t = seenAt(c);
        return t !== null && share(t) > (SPREAD[j % SPREAD.length] + 0.5) / SPREAD.length;
      }),
  );
  return { cars: [...base.cars, ...extra], dist: base.dist };
}
/** The race's last stretch in the hut: the board counting on through the window, the keeper at the glass watching it
 *  climb while the others see to their tea, and on "thousand" all four looking up at it. */
function drawHut(g: G, plan: Plan, t: number): void {
  So.drawHutInside(g, { ...NIGHT, young: roadYoung(t) }, {
    board: raceBoard(t),
    traffic: vehiclesOf(plan.hut, t),
    plaque: {},
    glance: 1,
    up: easeInOut(prog(t, LAND - 0.05, LAND + 0.65)),
    noLamps: plan.posts.hut,
    t,
  });
}

const FROST = So.mileAt(LIGHT.frost);
/** "The board just added a day": its flap turns over on "added"; the window keeper glances up, then back to the tea
 *  before the cut to the page. */
function drawBoardClose(g: G, plan: Plan, t: number): void {
  const board: So.BoardLook = t < B.added ? { count: DEC3 } : { count: ADDED_DAY, from: DEC3, flip: prog(t, B.added, B.added + TURN) };
  const glance = easeInOut(prog(t, B.added - 0.12, B.added + 0.3)) * (1 - easeInOut(prog(t, B.day - 0.15, B.day + 0.35)));
  So.drawHutInside(g, FROST, { board, traffic: vehiclesOf(plan.boardClose, t), plaque: { gone: true }, glance, close: true, noLamps: plan.posts.boardClose, t });
}

// --- The sign comes down ---------------------------------------------------------------------------------------------

/** NOV 16. The bolts came out in the last shot: as this one opens the plaque settles on its two ropes, one from each of
 *  the bracket's top corners up to a keeper kneeling at the walkway's edge with both hands on it, their wrenches put
 *  away (raised wrenches read as a toast). From "sign" they lower it hand over hand, `strokes` strokes of `stroke`
 *  (metres), each glove in turn going down with the rope as the other comes back up off it; on "came down" they let it
 *  run the last stretch (DROP) to the third keeper on the median below, who catches it by its edge and tucks it under
 *  an arm (TUCK). Their lamps are on from the night's work. `top` is where the gloves take the rope (at the beam's top
 *  edge, below their chins, so each hand reads on the rope), `z` how far out over the edge; `settle`, how far it sinks onto the ropes as the shot opens, and
 *  `ramp`, how long the hands take to come up to pace. */
const SIGN_HAND = { settle: 0.05, ramp: 0.16, stroke: 0.3, strokes: 3, top: 9.33, z: -0.47 } as const;
/** The pace they lower it at, so the strokes are done as the drop starts. */
const HAND_V = (SIGN_HAND.strokes * SIGN_HAND.stroke) / (DROP[0] - B.sign - SIGN_HAND.ramp / 2);
/** How much rope they have paid out by hand since "sign" (metres), up to the drop. */
function paidOut(t: number): number {
  const u = clamp(t, B.sign, DROP[0]) - B.sign;
  const { ramp } = SIGN_HAND;
  return u < ramp ? (HAND_V * u * u) / (2 * ramp) : HAND_V * (u - ramp / 2);
}
/** The whole way down: from where it hung bolted to the median keeper's hands. */
const SIGN_LOW = So.BRACKET.y1 - So.bracketTop(1);
/** How far the plaque has come down from where it hung bolted (metres): its settle onto the ropes as the shot opens (a
 *  damped bob), hand over hand from "sign", and the drop, falling faster and faster from the pace the hands lowered it
 *  at until the median keeper's hands take it, stopping it over its last fifth. */
function lowered(t: number): number {
  const { settle } = SIGN_HAND;
  if (t < B.sign) {
    const u = Math.max(0, t - S.sign);
    return settle * (1 - Math.exp(-u / 0.09) * Math.cos((u * TAU) / 0.34));
  }
  const a = settle + paidOut(t);
  if (t < DROP[0]) return a;
  const T = DROP[1] - DROP[0];
  const u = prog(t, DROP[0], DROP[1]);
  // In the drop's own units (its length, its time): from the hands' pace v0, speeding up to `brake`, then stopped.
  const v0 = (HAND_V * T) / (SIGN_LOW - a);
  const brake = 0.78;
  const k = (1 - v0 * (brake + (1 - brake) / 2)) / brake;
  const stop = (v0 + 2 * k * brake) / (2 * (1 - brake));
  return a + (SIGN_LOW - a) * (u < brake ? v0 * u + k * u * u : 1 - stop * (1 - u) ** 2);
}
/** The plaque's middle, how high it hangs at t. */
const plaqueMid = (t: number) => So.BRACKET.y1 - lowered(t) - (So.BRACKET.y1 - So.BRACKET.y0) - So.PLAQUE.chain - So.PLAQUE.h / 2;
/** A gantry keeper's gloves on their rope at x (the stage's left hand first), hand over hand: each in turn grips at
 *  the top and goes down a stroke with the rope while the other comes back up, off it and out to its own side; both
 *  are on it before they start and once they let it run. */
function signGrips(x: number, t: number): V3[] {
  const { top, stroke, z } = SIGN_HAND;
  const done = paidOut(t) / stroke;
  return [0, 1].map((k): V3 => {
    const side = k ? 1 : -1;
    const ph = (done + k) % 2;
    if (ph < 1) return [x + side * 0.03, top - ph * stroke, z];
    const out = Math.sin(Math.PI * (ph - 1));
    return [x + side * (0.03 + 0.15 * out), top - stroke + smooth(ph - 1) * stroke, z + 0.06 * out];
  });
}
/** Where the median keeper's hands take the plaque, in its own plane (So.onTucked's: metres to the stage's right and
 *  down from its middle): both on its edge nearest them as they catch it, the stage's left hand above. As they tuck it
 *  under that arm, that hand comes down onto its face by the near end (`tucked`), the arm over it and the word clear,
 *  and the other lets go to hang at their side (`rest`, metres across and up from their feet). Up and ready a hand out
 *  from the edge as it comes down (`ready`, metres out and up), they close on it as it lands. */
const CATCH_GRIP = {
  edge: [[0.74, -0.2], [0.74, 0.22]],
  tucked: [0.7, 0],
  rest: [0.43, 0.3],
  ready: [0.2, 0.1],
} as const;
function medianHands(k: So.KeeperSpot, t: number): V3[] {
  const p = prog(t, TUCK[0], TUCK[1]);
  const u = easeInOut(p);
  const open = 1 - smooth(prog(t, DROP[1] - 0.16, DROP[1]));
  const ready = ([x, y, z]: V3): V3 => [x + open * CATCH_GRIP.ready[0], y + open * CATCH_GRIP.ready[1], z - 0.03];
  const [[ax, ay], [bx, by]] = CATCH_GRIP.edge;
  const [tx, ty] = CATCH_GRIP.tucked;
  const [hx, hy, hz] = So.onTucked(k, p, bx, by);
  const [rx, ry] = CATCH_GRIP.rest;
  const free: V3 = [lerp(hx, k.x + rx, u), lerp(hy, So.ROAD.kerb + ry, u), lerp(hz, k.z, u)];
  return [ready(So.onTucked(k, p, lerp(ax, tx, u), lerp(ay, ty, u))), ready(free)];
}
/** The three keepers: the two up on the walkway, each over the rope at the bracket's corner on their side, and the one
 *  on the median beside the plaque's way down, turned a little toward it; all facing the camera, their wrenches away.
 *  `top`, how high the bracket's top is. */
function signKeepers(t: number, top: number): So.KeeperSpot[] {
  const facing = (x: number, z: number) => Math.atan2(SIGN_EYE.x - x, SIGN_EYE.z - z);
  const up = (who: number, x: number, rx: number): So.KeeperSpot => ({
    who,
    x,
    z: -0.05,
    y: So.GANTRY.y1,
    heading: facing(x, -0.05),
    on: 1,
    stowed: true,
    edge: true,
    hands: signGrips(rx, t),
    rope: [[rx, SIGN_HAND.top + 0.1, SIGN_HAND.z], [rx, top - 0.05, So.PLAQUE.z + 0.02]],
  });
  const median: So.KeeperSpot = { who: 1, x: 1.25, z: -0.6, heading: facing(1.25, -0.6) + 0.4, on: 1, stowed: true };
  return [up(0, -0.72, -0.7), up(2, 0.72, 0.7), { ...median, hands: medianHands(median, t) }];
}
/** The sign close: from 1.6 m up over the median 7 m short of the gantry, the plaque a little under a quarter of the
 *  frame wide as it hangs and wider as it comes down (nearer), every keeper's hands on its ropes readable. It opens looking up at the
 *  keepers kneeling at the walkway's edge, their hats just under the frame's top and the plaque below them (the
 *  corner's stamp on clear sky over the railing). While they lower it the camera tilts down after it, a quarter of the
 *  way, so their hands stay in; then it drops with it, the plaque held in frame, onto the median keeper's hands and the
 *  tucked plaque, with no cut, and eases in a little on them (SIGN_PUSH) until the cut. SIGN_AIM: the height where the
 *  line of sight crosses the plaque's plane as the shot opens, as the drop starts and at the catch (the gantry
 *  keepers' hats at y 28, the plaque's foot at y 595, the median keeper's feet at y 600), and where across the road it
 *  looks, panning over the drop's first `pan` s toward the sea so the median keeper rises into the frame right of the
 *  caption's end (and the beam's seams pass either side of the corner's stamp). The board stays out past the frame's
 *  right edge (its count would outshine the plaque). */
const SIGN_EYE = { x: 1.0, y: 1.6, z: -7.0, f: 1500, cx: 640, hz: 360 } as const;
const SIGN_AIM = { open: 8.07, drop: 7.86, end: 1.13, x: [0.1, -0.4], pan: 0.45 } as const;
const SIGN_PUSH = 1.04;
/** How far ahead of the plaque the camera runs on the drop (s): it gains SIGN_LEAD over the drop's first quarter and
 *  gives it back over its second half, so the beam has swept past the corner's stamp by the drop's middle, never
 *  stopping on it, and the plaque falls the last of the way into the catch from above. */
const SIGN_LEAD = 0.047;
function signCam(t: number): So.Camera {
  const { open, drop, end, x, pan } = SIGN_AIM;
  const { settle } = SIGN_HAND;
  const lead = SIGN_LEAD * (smooth(prog(t, DROP[0], DROP[0] + 0.14)) - smooth(prog(t, DROP[0] + 0.34, DROP[1])));
  const u = t + lead;
  const w = smooth(prog(u, DROP[0], DROP[1]));
  const aim = u < DROP[0] ? lerp(open, drop, clamp((lowered(u) - settle) / (lowered(DROP[0]) - settle))) : plaqueMid(u) + lerp(drop - plaqueMid(DROP[0]), end - plaqueMid(DROP[1]), w);
  const { x: ex, y: ey, z: ez, f, cx, hz } = SIGN_EYE;
  const [dx, dz] = [lerp(x[0], x[1], smooth(prog(u, DROP[0], DROP[0] + pan))) - ex, So.PLAQUE.z - ez];
  const yaw = Math.atan2(dx, dz);
  const d = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return { x: ex, y: ey, z: ez, yaw, f: f * lerp(1, SIGN_PUSH, easeInOut(prog(t, DROP[1], S.holes))), cx, hz, pitch: -Math.atan2(aim - ey, d) };
}
/** NOV 16's traffic: laid out down the road, kept only where it never meets the caption band. The tilt brings the road
 *  up into the frame from under it, so in practice the road it ends on is clear: the plaque and the keepers carry the
 *  beat. */
function buildSign(story: Story): Stream {
  const pitch = pitchOf(story, story.trade.sign);
  const dist = (t: number) => SIGN_V * (t - S.sign);
  const cars: Car[] = [];
  for (let lane = 0; lane < 5; lane++) cars.push(...seedLane(lane, 30 + (LANE_DIR[lane] > 0 ? 0 : SIGN_V * (S.holes - S.sign)), 500, pitch, 21));
  return keepCars(signCam, { cars, dist }, S.sign, S.holes, { solo: true });
}
const SIGN_V = 12;
function drawSign(g: G, plan: Plan, t: number): void {
  const c = signCam(t);
  const L = lowered(t);
  const caught = t >= TUCK[0];
  // Its swing on its chains while it comes down, settling into the catch; jolted as it comes off them, the empty chains
  // sway on.
  const since = t - TUCK[0];
  const swing = caught ? 0.05 * Math.sin(since * 7) * Math.exp(-since / 0.5) : 0.025 * Math.sin(t * 2.3) * (1 - smooth(prog(t, DROP[1] - 0.3, DROP[1])));
  So.drawBackdrop(g, NIGHT, c, plan.posts.sign);
  So.drawStreet(g, NIGHT, c, {
    board: { count: daysBetween(LAST, NEWS.betaDropped) },
    plaque: caught ? { drop: 1, unhooked: true, swing } : { swing, drop: Math.max(1e-4, 1 - Math.cbrt(1 - clamp(L / SIGN_LOW))) },
    traffic: vehiclesOf(plan.sign, t),
    keepers: signKeepers(t, So.BRACKET.y1 - L),
    tucked: caught ? 2 : undefined,
    tuck: prog(t, TUCK[0], TUCK[1]),
    noLamps: plan.posts.sign,
    t,
  });
}

/** The hold on the four empty bolt holes, the strings resolving: a slow push up at them, as far in as leaves the
 *  walkway's railing below the sky the alert sits on (VIEW.holes). */
const HOLES_PUSH = [1, 1.25] as const;
const holesCam = (t: number): So.Camera => ({ ...VIEW.holes.camera, f: VIEW.holes.camera.f * lerp(HOLES_PUSH[0], HOLES_PUSH[1], easeInOut(prog(t, S.holes, S.crash))) });
function drawHoles(g: G, plan: Plan, t: number): void {
  const c = holesCam(t);
  So.drawBackdrop(g, NIGHT, c, plan.posts.holes);
  So.drawStreet(g, NIGHT, c, { board: { count: daysBetween(LAST, NEWS.betaDropped) }, plaque: { gone: true }, noLamps: plan.posts.holes, t });
}

// --- The frost --------------------------------------------------------------------------------------------------------

/** DEC 2026: from above the bluff (VIEW.frost), the coast under a clear black sky, its roofs still bare, the road and
 *  the gantry dry and the traffic running; from "fell" the rime's coat runs in down the coast over the roofs' tops and
 *  the walls' tops, the far roofs first and each from its far edge, set by "2023": the dark road the one strip left
 *  bare. The camera drifts on along the coast through the line and the hold after it. */
const CRASH_V = 13;
const rimeAt = (t: number) => smooth(prog(t, B.fell, lastWord('crash')));
const CRASH_DRIFT = 1;
const crashCam = (t: number): So.Camera => ({ ...VIEW.frost.camera, z: VIEW.frost.camera.z + CRASH_DRIFT * (t - S.crash) });
function buildCrash(story: Story): Stream {
  const pitch = pitchOf(story, story.trade.crash);
  const dist = (t: number) => CRASH_V * (t - S.crash);
  // The lanes coming toward the camera start a shot's drive further out, so they stay clear of the band.
  const run = (CRASH_V + CRASH_DRIFT) * (S.board - S.crash);
  const cars: Car[] = [];
  for (let lane = 0; lane < 5; lane++) cars.push(...seedLane(lane, VIEW.frost.near + (LANE_DIR[lane] < 0 ? run : 0), 700 + run, pitch, 41));
  return keepCars(crashCam, { cars, dist }, S.crash, S.board);
}
function drawCrash(g: G, plan: Plan, t: number): void {
  const c = crashCam(t);
  const s: So.Mile = { ...FROST, rime: rimeAt(t) };
  So.drawBackdrop(g, s, c, plan.posts.crash);
  So.drawStreet(g, s, c, { board: { count: DEC3 }, plaque: { gone: true }, traffic: vehiclesOf(plan.crash, t), noLamps: plan.posts.crash, t });
}

// --- The idea, and the people who stayed ------------------------------------------------------------------------------

const BLUE = So.mileAt(LIGHT.blue);
/** Ep 1's notebook page inside the hut's frosted window: the push in (So.drawHutPage) under way from the cut and easing
 *  all the way, so the pause before "It started" moves; it lands on the drawn car and its clock as "morning" ends and
 *  eases on in to the cut. */
const PAGE_EASE = 2.2;
const PAGE_LAND = 1 / (1 - (1 - prog(B.morning, S.page, S.close)) ** PAGE_EASE);
const drawPage = (g: G, t: number) => So.drawHutPage(g, BLUE, PAGE_LAND * (1 - (1 - prog(t, S.page, S.close)) ** PAGE_EASE));

/** Ep 1's keepers low and close behind, on the median under the bare gantry, all three looking down the five lanes in
 *  the blue hour (no one looks back up at the bolt holes, a few px from here: the holes had their own push-in); on
 *  "still" the sun's first rim, in the clear sky beyond the far keeper with sky between them, and no post among them
 *  or behind their heads (closePosts). No camera move. */
const CLOSE_KEEPERS: So.KeeperSpot[] = [
  { who: 0, x: 1.4, z: -7.71, heading: 0.1, on: 1 },
  { who: 2, x: 1.0, z: -4.87, heading: 0.12, on: 1 },
  { who: 1, x: 0.65, z: -1.02, heading: -0.1, on: 1 },
];
/** Where the gantry's legs stand in the close (Scene.legs): wider than the road's own (So.GANTRY), the sea one on the
 *  verge by the sea wall, so it comes down in the sky well clear of the front keeper's hat, and the city one out past
 *  the frame's right edge. */
const CLOSE_LEGS = [-11.8, 14.0] as const;
/** The close's city lanes: no car nearer than `near` (so none outweighs the keepers) and none past its lane's clear z,
 *  the furthest a car's middle may get and stay 16 px wide of the sun's dome (So.sunBox), so the lanes' last stretch is
 *  clear and the dome reads; the traffic drives off between the two, as fast as that leaves room for. */
const CLOSE_NEAR = VIEW.close.near;
const CLOSE_LANES = [4, 3] as const;
const CLOSE_CLEAR: Readonly<Record<number, number>> = (() => {
  const c = VIEW.close.camera;
  const sun = So.sunBox(c);
  if (!sun) throw new Error('The close must see the sun come up.');
  const out: Record<number, number> = {};
  for (const lane of CLOSE_LANES) {
    let z = CLOSE_NEAR;
    for (let b = carBox(c, lane, z + 0.25); z < 400 && !(b && meets(b, sun, 16)); b = carBox(c, lane, z + 0.25)) z += 0.25;
    out[lane] = z;
  }
  return out;
})();
const CLOSE_V = (CLOSE_CLEAR[4] - 0.5 - CLOSE_NEAR) / (TITLE_AT - S.close);
/** The room each keeper takes on the stage at the close: a metre and a half wide and 2.3 m tall over their feet. */
const CLOSE_ROOM: Box[] = CLOSE_KEEPERS.map((k) => {
  const c = VIEW.close.camera;
  const foot = So.project(c, k.x, 0.15, k.z);
  const s = c.f / foot.d;
  return { x0: foot.x - 0.75 * s, y0: foot.y - 2.3 * s, x1: foot.x + 0.75 * s, y1: foot.y + 4 };
});
/** No pale paint at the close: the keepers carry its last line. */
const PALE = new Set(['#d8d2c4', '#6c7896']);
function buildClose(story: Story): Stream {
  const pitch = pitchOf(story, story.trade.today);
  const dist = (t: number) => CLOSE_V * (t - S.close);
  const span = CLOSE_V * (TITLE_AT - S.close);
  const cars: Car[] = [];
  CLOSE_LANES.forEach((lane, i) => {
    const room = CLOSE_CLEAR[lane] - 0.5 - span - CLOSE_NEAR;
    if (room < 0) return;
    // The day's share of the stretch the lane leaves, at least the one car.
    const n = Math.max(i === 0 ? 1 : 0, Math.round((room + span) / pitch));
    for (let k = 0; k < n; k++) {
      let id = 500 + lane * 10 + k;
      while (PALE.has(carOf(lane, 0, id).color)) id += 37;
      cars.push(carOf(lane, CLOSE_NEAR + (n > 1 ? (room * k) / (n - 1) : 0), id));
    }
  });
  const keepers = CLOSE_ROOM.map((b) => ({ ...b, from: S.close, to: TITLE_AT }));
  return keepCars(VIEW.close.camera, { cars, dist }, S.close, TITLE_AT, { clear: keepers, solo: true });
}
/** The posts the close leaves out besides the usual (postsOut): any among the keepers or behind their heads, or over
 *  the sky between the far keeper and the sun's dome, or the dome itself, so the road's end is clear sky. */
function closePosts(st: Stream): Post[] {
  const sun = So.sunBox(VIEW.close.camera)!;
  const pad = FOOT_CLEAR;
  const among: Box = { x0: Math.min(...CLOSE_ROOM.map((b) => b.x0)) - pad, y0: 0, x1: sun.x1 + pad, y1: Math.max(sun.y1, ...CLOSE_ROOM.map((b) => b.y1)) + pad };
  return postsOut(VIEW.close.camera, S.close, TITLE_AT, { cars: spotsOf(st), clear: [among] });
}
function drawClose(g: G, plan: Plan, t: number): void {
  const c = VIEW.close.camera;
  const s = So.mixLights(LIGHT.blue, LIGHT.rim, easeOut(prog(t, B.still - 0.05, B.still + 0.9)));
  So.drawBackdrop(g, s, c, plan.posts.close);
  So.drawStreet(g, s, c, { board: { count: plan.boardToday }, plaque: { gone: true }, traffic: vehiclesOf(plan.close, t), keepers: CLOSE_KEEPERS, legs: CLOSE_LEGS, noLamps: plan.posts.close, t });
}

// --- The plan -----------------------------------------------------------------------------------------------------------

export interface Plan {
  hook: Stream;
  road: Road;
  hut: Stream;
  bolt: Stream;
  sign: Stream;
  crash: Stream;
  boardClose: Stream;
  close: Stream;
  /** Each shot's lamp posts left out (postsOut), each with its pool of light on the road. */
  posts: Record<'hook' | 'road' | 'hut' | 'bolt' | 'sign' | 'holes' | 'crash' | 'boardClose' | 'close', Post[]>;
  flaps: Flap[];
  boardToday: number;
}
export function planFilm(story: Story): Plan {
  // Through the hut's window the traffic passes behind the keepers: they're inside, it's out on the road, below the
  // board (nothing crosses the count).
  const hook = buildHigh(story, story.trade.hook, HOOK_SEEN, S.road, 5);
  const road = buildRoad(story);
  const hut = buildHutPane(story);
  const bolt = buildHigh(story, story.trade.sign, S.bolt, S.sign, 8);
  const sign = buildSign(story);
  const crash = buildCrash(story);
  const boardClose = buildPane(story, story.trade.crash, [0, 1, 2, 3, 4], S.board, S.page, BOARD_CLOSE, [S.board, S.page], 81);
  const close = buildClose(story);
  // The bolt comes back to the hook's framing, so the two leave out the same posts and none comes and goes between them.
  const high = [...postsOut(VIEW.hook.camera, 0, S.road, { cars: spotsOf(hook) }), ...postsOut(VIEW.hook.camera, S.bolt, S.sign, { cars: spotsOf(bolt) })];
  const highOut = POSTS.filter((p) => high.includes(p));
  const posts = {
    hook: highOut,
    road: postsOut(roadCam, S.road, S.hut, { cars: (t) => roadSpots(road, t) }),
    hut: postsOut(ROOM.cam, S.hut, S.bolt, { cars: spotsOf(hut), window: ROOM.pane }),
    bolt: highOut,
    sign: postsOut(signCam, S.sign, S.holes, { cars: spotsOf(sign) }),
    holes: postsOut(holesCam, S.holes, S.crash),
    crash: postsOut(crashCam, S.crash, S.board, { cars: spotsOf(crash) }),
    boardClose: postsOut(BOARD_CLOSE.cam, S.board, S.page, { cars: spotsOf(boardClose), window: BOARD_CLOSE.pane }),
    close: closePosts(close),
  };
  return { hook, road, hut, bolt, sign, crash, boardClose, close, posts, flaps: flapsOf(), boardToday: story.boardToday };
}

// --- The news and the date ------------------------------------------------------------------------------------------------

/** The Foundation's alert: the bracket's pale patch on the beam, its four bolt holes empty. */
function holesAvatar(g: G, cx: number, cy: number, r: number): void {
  g.fillStyle = '#4f5c80';
  g.fillRect(cx - r, cy - r, r * 2, r * 2);
  g.fillStyle = '#9aa6c6';
  g.beginPath();
  g.roundRect(cx - r * 0.72, cy - r * 0.26, r * 1.44, r * 0.52, r * 0.08);
  g.fill();
  g.fillStyle = '#070a1c';
  for (const k of [-0.48, -0.16, 0.16, 0.48]) {
    g.beginPath();
    g.arc(cx + k * r, cy, r * 0.085, 0, TAU);
    g.fill();
  }
}
/** It lands once the plaque is tucked away, over the sky above the catch, and stays up through the hold on the bolt
 *  holes. */
const NOTICES: Notice[] = [
  { at: TUCK[1] + 0.05, until: S.crash - 0.32, title: 'Solana Foundation', body: 'Drops “mainnet beta”, credits Alpenglow and Firedancer', date: T.fmtDate(NEWS.betaDropped), avatar: holesAvatar },
];
/** The series mark's fade in after the opener and out under the title. */
const markAlpha = (t: number) => easeOut(prog(t, OPENER_END, OPENER_END + 0.6)) * (1 - prog(t, TITLE_AT, TITLE_AT + 0.6));
function chip(t: number): { text: string; a: number } | null {
  if (t < OPENER_END || t >= TITLE_AT) return null;
  return { text: chipText(t), a: easeOut(prog(t, OPENER_END, OPENER_END + 0.5)) * (1 - prog(t, TITLE_AT - 0.3, TITLE_AT)) };
}

// --- The frame -------------------------------------------------------------------------------------------------------------

export function drawFrame(g: G, plan: Plan, t: number, state: FrameState): void {
  if (t < S.road) drawHook(g, plan, t);
  else if (t < S.hut) drawRoad(g, plan, t);
  else if (t < S.bolt) drawHut(g, plan, t);
  else if (t < S.sign) drawBolt(g, plan, t);
  else if (t < S.holes) drawSign(g, plan, t);
  else if (t < S.crash) drawHoles(g, plan, t);
  else if (t < S.board) drawCrash(g, plan, t);
  else if (t < S.page) drawBoardClose(g, plan, t);
  else if (t < S.close) drawPage(g, t);
  else if (t < TITLE_AT) drawClose(g, plan, t);
  T.drawVignette(g);
  T.drawHud();
  // The series map opens the film, pushing in on this episode's stretch of the road as the hook comes up under it.
  if (t < OPENER_END) {
    const oa = 1 - prog(t, OPENER_END - 0.6, OPENER_END);
    drawOpener(g, t, 7, oa);
    g.save();
    g.globalAlpha = oa;
    T.drawVignette(g);
    g.restore();
  }
  drawNotices(g, NOTICES, t);
  const c = chip(t);
  if (c && c.a > 0.01) T.drawLabel(g, c.text, 52, 88, 22, c.a * 0.85, '#fff6e6', 'left', 800);
  // A hard cut to the end card: the finale has no next episode.
  T.veil(g, t >= TITLE_AT ? 1 : 0);
  T.drawEndCard(g, t, TITLE_AT, 'STILL OPEN', 'Solana Stories · 7 of 7', 'Data: CoinGecko, DeFiLlama · News: Solana Status, The Block, Decrypt');
  T.drawCaption(g, CAPTIONS, t, CUTS);
  T.drawSeriesMark(g, 'SOLANA STORIES · EP 7', markAlpha(t));
  drawGrain(g, t, state, W, H);
}

// --- Sound ------------------------------------------------------------------------------------------------------------
//
// C major at 84 bpm, a solo piano (piano.ts) over the engine's pad (one chord an act: narratedScore, with no plucks, no
// pulse, no drums and no stops), and no tick under any of it: the board sounds only when its digits turn. Scene by scene:
//   Some bolts        Am         the piano alone, a few notes on the words; the wrench seats on the bolt
//   Kept stopping     F, Dm      the piano's eighths; a clatter on each run of the counter and each reset
//   February 2024     Am         the board's loudest clack over a low held piano note; no dead stop
//   Kept going        C, G       the piano moving again as the road moves off; the counter's long clatter
//   A thousand days   C          on "thousand" a soft chord as the keepers look up
//   The sign          F, G       strings rising to the drop
//   Came down         C          the strings resolving over the bolt holes; the alert's two-note chime
//   December          Am         a hush, and a high violin harmonic for the frost
//   The board         Em         the kettle's whistle; on "added" only the flap's clack and the kettle, no swell
//   An idea           F          one soft piano note on the notebook page
//   Still open        C Am Dm7 G F, then C   Ep 1's theme, its opening progression in C, once, resolving home on the title
// Nothing drops to silence on a word: the pad ducks to 0.38 under the voice and the piano dips with it.

const P = {
  F1: 43.65, A1: 55, C2: 65.41, D2: 73.42, E2: 82.41, F2: 87.31, G2: 98, A2: 110, B2: 123.47, C3: 130.81, D3: 146.83, E3: 164.81, F3: 174.61, G3: 196,
  A3: 220, B3: 246.94, C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392, A4: 440, B4: 493.88, C5: 523.25, D5: 587.33, E5: 659.25, G5: 783.99,
};
export const BPM = 84;
export const BEAT = 60 / BPM;
/** The harmony: where each chord comes in, its pad voicing (narratedScore) and its piano voicing, low to high. */
export const HARMONY: readonly { at: number; name: string; pad: readonly number[]; piano: readonly number[] }[] = [
  { at: 0, name: 'C', pad: [P.C3, P.G3, P.C4, P.E4], piano: [P.C3, P.G3, P.C4, P.E4, P.G4] },
  { at: OPENER_END - 0.4, name: 'Am', pad: [P.A2, P.E3, P.A3, P.C4], piano: [P.A2, P.E3, P.A3, P.C4, P.E4] },
  { at: S.road, name: 'F', pad: [P.F2, P.C3, P.F3, P.A3], piano: [P.F2, P.C3, P.A3, P.C4, P.F4] },
  { at: B.until, name: 'Dm', pad: [P.D3, P.A3, P.D4, P.F4], piano: [P.D3, P.A3, P.D4, P.F4, P.A4] },
  { at: LAST_DROP, name: 'Am', pad: [P.A2, P.E3, P.A3, P.C4], piano: [P.A1, P.A2, P.E3, P.A3, P.C4] },
  { at: GO, name: 'C', pad: [P.C3, P.G3, P.C4, P.E4], piano: [P.C3, P.G3, P.C4, P.E4, P.G4] },
  { at: GO + 4 * BEAT, name: 'G', pad: [P.G2, P.D3, P.G3, P.B3], piano: [P.G2, P.D3, P.B3, P.D4, P.G4] },
  { at: S.hut, name: 'Am', pad: [P.A2, P.E3, P.A3, P.C4], piano: [P.A2, P.E3, P.A3, P.C4, P.E4] },
  { at: LAND, name: 'C', pad: [P.C3, P.G3, P.C4, P.E4], piano: [P.C3, P.G3, P.C4, P.E4, P.G4] },
  { at: S.bolt, name: 'F', pad: [P.F2, P.C3, P.F3, P.A3], piano: [P.F2, P.C3, P.A3, P.C4, P.F4] },
  { at: B.came, name: 'G', pad: [P.G2, P.D3, P.G3, P.B3], piano: [P.G2, P.D3, P.B3, P.D4, P.G4] },
  { at: S.holes, name: 'C', pad: [P.C3, P.G3, P.C4, P.E4], piano: [P.C3, P.G3, P.C4, P.E4, P.G4] },
  { at: S.crash, name: 'Am', pad: [P.A2, P.E3, P.A3, P.C4], piano: [P.A2, P.E3, P.A3, P.C4, P.E4] },
  { at: S.board, name: 'Em', pad: [P.E3, P.B3, P.E4, P.G4], piano: [P.E2, P.B2, P.E3, P.G3, P.B3] },
  { at: S.page, name: 'F', pad: [P.F2, P.C3, P.F3, P.A3], piano: [P.F2, P.C3, P.A3, P.C4, P.F4] },
  // Ep 1's theme, its opening progression (D, Bm, Em7, A, G, D) moved to C, on the close's words.
  { at: B.nine, name: 'C', pad: [P.C3, P.G3, P.C4, P.E4], piano: [P.C3, P.G3, P.C4, P.E4, P.G4] },
  { at: B.thanks, name: 'Am', pad: [P.A2, P.E3, P.A3, P.C4], piano: [P.A2, P.E3, P.A3, P.C4, P.E4] },
  { at: B.stayed, name: 'Dm7', pad: [P.D3, P.A3, P.C4, P.F4], piano: [P.D3, P.A3, P.C4, P.F4, P.A4] },
  { at: B.road, name: 'G', pad: [P.G2, P.D3, P.G3, P.B3], piano: [P.G2, P.D3, P.B3, P.D4, P.G4] },
  { at: B.open, name: 'F', pad: [P.F2, P.C3, P.A3, P.C4], piano: [P.F2, P.C3, P.A3, P.C4, P.F4] },
  { at: TITLE_AT, name: 'C', pad: [P.C3, P.G3, P.C4, P.E4], piano: [P.C2, P.C3, P.G3, P.C4, P.E4, P.G4, P.C5] },
];
export const SCORE_ACTS: FilmAct[] = HARMONY.map((h) => ({ start: h.at, title: h.name }));
export const CHORDS = HARMONY.map((h) => h.pad);
/** The piano's part, a section at a time: `pattern` 'eighths' (an arpeggio on the eighth notes), 'quarters', 'words'
 *  (only the notes in `notes`), 'theme' (each chord rolled where it comes in, then its tones on the eighths) or 'rest'. */
export const PIANO: readonly { from: number; to: number; pattern: 'eighths' | 'quarters' | 'theme' | 'rest'; level: number }[] = [
  { from: S.road + 0.2, to: LAST_HALT - 0.1, pattern: 'eighths', level: 0.7 },
  { from: GO + 0.15, to: S.hut, pattern: 'quarters', level: 0.75 },
  { from: S.hut, to: S.bolt, pattern: 'eighths', level: 0.65 },
  { from: S.bolt, to: B.came, pattern: 'quarters', level: 0.5 },
  { from: B.nine, to: TITLE_AT, pattern: 'theme', level: 0.95 },
];
/** Single piano notes on words and cuts: [time, Hz, level, ring (s)]. */
export const NOTES: readonly (readonly [number, number, number, number])[] = [
  [B.some, P.A3, 0.6, 2.4],
  [B.bolts + 0.1, P.E4, 0.45, 2],
  [B.years, P.C4, 0.55, 2.4],
  [B.years + 0.02, P.A2, 0.4, 3],
  [B.undo, P.B3, 0.5, 2.6],
  [B.undoEnd + 0.4, P.E3, 0.35, 3],
  // The last halt: a low held note under the board's loudest clack.
  [LAST_DROP, P.A1, 0.9, 6],
  [LAST_DROP + 0.01, P.A2, 0.55, 5],
  // The thousandth day, as the keepers look up.
  [LAND + 0.05, P.C4, 0.45, 3],
  [LAND + 0.13, P.E4, 0.4, 3],
  [LAND + 0.21, P.G4, 0.38, 3],
  // One soft note on the notebook page.
  [S.page + 0.45, P.E4, 0.5, 4],
];
/** When the film-local layers play (piano.ts): the strings rise from the sign's cut to the drop and resolve over the
 *  bolt holes; the violin's harmonic through the frost; the kettle through the board's line in the hut. */
export const LAYERS = {
  strings: { from: S.bolt + 0.1, peak: B.came, resolve: S.holes + 0.1, end: S.crash - 0.15, rise: [P.F3, P.A3, P.C4, P.F4], top: [P.G3, P.B3, P.D4, P.G4], home: [P.C3, P.G3, P.C4, P.E4] },
  harmonic: { from: S.crash + 0.05, to: S.board + 0.1, f: P.E5 * 2 },
  kettle: { from: S.board + 0.15, to: S.page - 0.25 },
} as const;

export function buildCues(plan: Plan): Cue[] {
  const c: Cue[] = [];
  const cue = (t: number, kind: Cue['kind'], level = 1, note = 0) => c.push({ t, kind, level, note });
  // The map opens the film.
  cue(0.1, 'shimmer', 0.35);
  cue(1.1, 'chime', 0.35, 0);
  // The hook: the wrench's jaw seats on the bolt, and the bolt holds.
  cue(B.bolts + 0.12, 'click', 0.16);
  cue(B.years, 'click', 0.08);
  // The sign: the hook's bolt giving and coming free, the plaque on its rope, caught below.
  cue(TURN_OUT[0] + 0.04, 'click', 0.14);
  cue(TURN_OUT[1], 'click', 0.08);
  cue(DROP[0], 'whoosh', 0.07);
  cue(DROP[1], 'click', 0.12);
  // The alert's soft two-note chime.
  for (const n of NOTICES) {
    cue(n.at, 'chime', 0.28, 1);
    cue(n.at + 0.12, 'chime', 0.28, 2);
  }
  void plan;
  return c.sort((a, b) => a.t - b.t);
}
