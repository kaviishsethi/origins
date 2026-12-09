// Solana Stories Ep 4, The Top: the narrated film.
//
// One idea: a top only shows once it's behind you. From the summer Solana first out-traded Ethereum for a month, the
// biggest crowd it had carried came on; the on-ramps that let people on buckled, but the road itself never stopped, and
// by March most of the crowd had gone home. Its own world (world.ts) is a seaside coast road through one season, July
// 2024 to April 2025; what arrives stays (the gull on the stage, the empty top car).
//
// Every number is from the live story (story.ts): how busy the road is on each scene's day is Solana's DEX volume over
// SOL's market cap (turnover), so SOL's price never fills the road, and July's far road carries Ethereum's trading
// against Solana's, counted on screen. The only figure on screen is the record price, spelled by a firework. The news
// comes as one dated phone alert. The film is cut to its narration (narration.ts, from tools/narrate), each beat on the
// word it belongs to. The one real person is a cartoon, named on screen for what he publicly did: Donald Trump launched
// his coin. The suits who close it are generic: they arrive in the picture only, with nothing said.

import { drawGrain } from '../../engine/assets.ts';
import type { AudioSession, FilmAudio } from '../../engine/audio.ts';
import { clamp, easeInOut, easeOut, hash, lerp, prog, setFont } from '../../engine/kit.ts';
import { line } from '../../engine/narrated.ts';
import type { Cue } from '../../engine/score.ts';
import { STAGE_H as H, STAGE_W as W, type FilmAct, type FrameState } from '../../engine/types.ts';
import { EPISODES } from '../../episodes.ts';
import { drawNotices, type Notice } from '../../history/notice.ts';
import { drawOpener, OPENER_END } from '../../history/opener.ts';
import { drawPerson } from '../../history/people.ts';
import * as T from '../../history/toon.ts';
import { NARRATION as N } from './narration.ts';
import { FLIP, NEWS, type Story } from './story.ts';
import * as Wd from './world.ts';

type G = CanvasRenderingContext2D;
type Pt = T.Pt;
type Coast = Wd.Coast;
type Keys = readonly (readonly [number, number])[];
const { ROAD, LIGHT, RAMPS, WHEEL, STAGE } = Wd;
const TAU = Math.PI * 2;

// --- Time ----------------------------------------------------------------------------------------------------------

const at = (id: string) => line(N, id).start;
const done = (id: string) => line(N, id).end;
function phrase(id: string, prefix: string) {
  const c = line(N, id).chunks.find((x) => x.text.startsWith(prefix));
  if (!c) throw new Error(`The narration line "${id}" has no phrase starting "${prefix}".`);
  return c;
}
/** When the phrase of line `id` that starts with `prefix` is spoken. */
const said = (id: string, prefix: string) => phrase(id, prefix).start;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** The k-th `text` of line `id`: its caption word, timed against the voice by tools/narrate. */
function spoken(id: string, text: string, k = 0) {
  const hit = (line(N, id).words ?? []).filter((w) => norm(w.text) === norm(text))[k];
  if (!hit) throw new Error(`The narration line "${id}" has no word "${text}" (#${k}).`);
  return hit;
}
const word = (id: string, text: string, k = 0) => spoken(id, text, k).start;
const wordEnd = (id: string, text: string, k = 0) => spoken(id, text, k).end;

/** The scenes, each from where it starts: July under the map; the election a second after "still to come"; the coin,
 *  the weekend and the dawn a breath before their lines, on the cut; the title on the cut to the top car as its line
 *  starts; the on-ramps and the road as the camera moves to them, so the band thins under "The on-ramps buckled" and
 *  comes back full under "The road itself never stopped", neither change on a word. */
const SCENES = [
  ['hook', 'July', 0],
  ['election', 'The election', wordEnd('hook', 'come') + 1],
  ['trump', 'The coin', at('trump') - 0.45],
  ['weekend', 'That weekend', at('weekend') - 0.45],
  ['ramps', 'The on-ramps', at('ramps') - 0.25],
  ['held', 'The road', at('held') - 0.1],
  ['gone', 'Gone home', at('gone') - 0.1],
  ['title', 'The top', at('title') - 0.05],
] as const;
type SceneId = (typeof SCENES)[number][0];

export const ACTS: FilmAct[] = SCENES.map(([, title, start]) => ({ start, title }));
const S = Object.fromEntries(SCENES.map(([id, , start]) => [id, start])) as Record<SceneId, number>;
/** The captions, phrase by phrase as voiced, but for two breaks moved onto better words: the coin's line breaks before
 *  "his", so "Donald Trump launched" leaves nothing hanging and "his own coin on Solana." reads whole; and "$293." comes
 *  up on its own word, as the firework writes it, not with "…all-time high:" three seconds before. */
const HIS = spoken('trump', 'his', 1);
const CAPTIONS = N.lines
  .flatMap((l) => l.chunks)
  .flatMap((c) => {
    if (c.text === 'Donald Trump launched his') return [{ ...c, text: 'Donald Trump launched', end: wordEnd('trump', 'launched') }];
    if (c.text === 'own coin on Solana.') return [{ ...c, text: 'his own coin on Solana.', start: HIS.start }];
    if (!c.text.endsWith('$293.')) return [c];
    const [high, usd] = [spoken('weekend', 'high'), spoken('weekend', '$293')];
    return [
      { ...c, text: c.text.slice(0, -'$293.'.length).trimEnd(), end: high.end },
      { ...c, text: '$293.', start: usd.start, end: usd.end },
    ];
  });
if (CAPTIONS.filter((c) => c.text === 'Donald Trump launched' || c.text === 'his own coin on Solana.').length !== 2) {
  throw new Error('The coin line is no longer chunked "Donald Trump launched his" / "own coin on Solana.": re-break it.');
}
const NEXT = EPISODES.find((e) => e.number === 5)!;

/** The beats, each on the word it belongs to. */
const B = {
  crowd: said('hook', 'The biggest crowd'),
  election: word('election', 'election'),
  launched: word('trump', 'launched'),
  came: said('weekend', 'the crowd came'),
  cameEnd: phrase('weekend', 'the crowd came').end,
  sols: word('weekend', "SOL's"),
  usd: word('weekend', '$293'),
  buckled: word('ramps', 'buckled'),
  never: word('held', 'never'),
  stopped: word('held', 'stopped'),
  most: word('gone', 'most'),
  home: word('gone', 'home'),
  once: word('title', 'once'),
};

/** July's first gate lifts as the map clears, WALLETS first (RAMPS order: EXCHANGES, WALLETS). */
const JULY_FIRST = [OPENER_END + 1.5, OPENER_END + 0.3] as const;
/** On "The biggest crowd" Ethereum's road fades (it led again in August), the road names with it, and then the camera
 *  goes over to the stage, so no name board reaches the frame's edge before it has gone. */
const ETH_OUT = [B.crowd, B.crowd + 0.6] as const;
const TO_STAGE = [B.crowd + 0.35, B.crowd + 1.85] as const;
/** Trump's coin: up as the scene opens; it flips into the air on "launched" and lands back in his hand. */
const COIN_UP = [S.trump + 0.25, S.trump + 0.85] as const;
const COIN_FLIGHT = [B.launched, B.launched + 1.1] as const;
const COIN_DOWN = [B.launched + 1.3, B.launched + 1.9] as const;
/** Out from Trump to the on-ramps as the coin comes down (pulling back before it pans: STAGED). */
const PULL = [B.launched + 0.35, B.launched + 1.6] as const;
/** The crowd pours down the on-ramps, their gates up, a moment after the coin goes up. */
const POUR = B.launched + 0.2;
/** In the captions' gap between "That weekend," and "the crowd came," a hard cut from the road to the wheel's red top
 *  car, which the camera follows over the top until the cut away on "SOL's"; the wheel turns so that car, the one left
 *  empty and rocking at dawn, crosses the top mid-hold, after "the crowd came". */
const RIDE_CUT = (phrase('weekend', 'That weekend').end + B.came) / 2;
const TOP_PASS = (B.cameEnd + B.sols) / 2;
/** One firework, bursting into the record on "$293". */
const FIREWORK = B.usd - 1.15;
/** The on-ramps' gates stick on "buckled". */
const BUCKLE = B.buckled;
/** The close: a hard cut to the red top car as the title line starts, in the captions' gap, so the whole line plays on
 *  the car it names, held still; a cut down to the promenade on "once it's behind you". Then nothing is said: April, and
 *  the suits' sedans, held 4.2 s after "behind you", the lead driver's look up held a second and a half. */
const TOP_CUT = S.title;
const ONCE_CUT = B.once;
const APRIL = done('title');
/** A hard cut to the title. */
const TITLE_AT = APRIL + 4.2;
/** The card's lamp goes out just before the end. */
export const DURATION = TITLE_AT + 4.7;
const LIGHTS_OUT = DURATION - 0.8;

/** The corner date, from the film's first frame. */
const CHIPS: readonly (readonly [number, string])[] = [
  [0, 'JUL 2024'],
  [S.election, 'NOV 2024'],
  [S.trump, 'JAN 2025'],
  [S.gone, 'MAR 2025'],
  [APRIL, 'APR 2025'],
];

// --- The light -------------------------------------------------------------------------------------------------------

/** The season: July's sun, the autumn's leaves turning to November's first cold on the same hill, the January night,
 *  March's dawn, and April's spring coming up in the last shot over a beach still empty (no umbrellas: the crowd hasn't
 *  come back). */
function lightAt(t: number): Coast {
  if (t < S.election) return Wd.coastAt(LIGHT.summer);
  if (t < B.election - 0.1) return Wd.coastAt(LIGHT.autumn);
  if (t < S.trump) return Wd.mixLights(LIGHT.autumn, LIGHT.cold, easeInOut(prog(t, B.election - 0.1, B.election + 1.1)));
  if (t < S.gone) return Wd.coastAt(LIGHT.night);
  if (t < APRIL) return Wd.coastAt(LIGHT.dawn);
  return { ...Wd.mixLights(LIGHT.dawn, LIGHT.spring, easeInOut(prog(t, APRIL, APRIL + 0.7))), beach: 0 };
}

// --- The close's sedans ----------------------------------------------------------------------------------------------
//
// April's black sedans come in from the town along the promenade, at street level and never on the road, and brake
// evenly into a row of bays beside it, the lead first: the suits came to hold, not to trade, and in Ep 5 Wall Street
// stays beside the road until JPMorgan's ramp. As the last one parks the camera pushes in on the lead, under the empty
// wheel, whose driver climbs out with a briefcase and looks up at it.

const SEDAN_K = 0.9;
const PARK_Y = 494;
const BAY = [812, 1268] as const;
/** The bays, the lead's first. */
const SEDAN_BAYS = [1220, 1100, 980, 860] as const;
const SEDAN_V = 440;
const SEDAN_BRAKE = 0.9;
const SEDAN_NOSE = 46 * SEDAN_K;
const SUIT_SKINS = ['#f1c9a5', '#8d5a3b', '#e0a878', '#5e3a28'];
/** The littered promenade, empty, and the bays; then, pushed in and up, the lead sedan and its driver, big enough to
 *  read on a phone, under the empty wheel: its lower half across the frame's top (its red top car at the top, out of
 *  frame), so the driver's look up lands on it, and the gull still on the stage. The frame's top runs just under the
 *  hub, so the cabins either side of it hang whole, and the corner is over the sky above the stage. */
const PROM_SHOT = { zoom: 2.35, x: 1040, y: 462 } as const;
const LEAD_SHOT = { zoom: 3.0, x: 1073, y: 391 } as const;
/** The lead's nose comes into the promenade shot just after the voice ends; each sedan behind stops a beat after it. */
const LEAD_STOP = (() => {
  const from = PROM_SHOT.x - W / 2 / PROM_SHOT.zoom - SEDAN_NOSE;
  const cruise = SEDAN_BAYS[0] - from - (SEDAN_V * SEDAN_BRAKE) / 2;
  return APRIL + 0.05 + cruise / SEDAN_V + SEDAN_BRAKE;
})();
const SEDANS = SEDAN_BAYS.map((x, k) => ({ x, stop: LEAD_STOP + 0.09 * k }));
const LAST_PARKED = SEDANS[SEDANS.length - 1].stop;
/** As the last parks, the push in; the lead's front door swings open, its driver straightens up out of the car, and
 *  looks up at the wheel as the push lands. */
const PUSH = [LAST_PARKED - 0.1, LAST_PARKED + 0.7] as const;
const DOOR = [LEAD_STOP + 0.12, LEAD_STOP + 0.32] as const;
const STEP = [DOOR[1] - 0.06, DOOR[1] + 0.4] as const;
const LOOK = [PUSH[1] - 0.2, PUSH[1] + 0.12] as const;
if (LOOK[1] > TITLE_AT - 0.6) throw new Error('The driver must look up well before the title.');

function sedanX(sd: { x: number; stop: number }, t: number): number {
  const left =
    t >= sd.stop ? 0 : t >= sd.stop - SEDAN_BRAKE ? (SEDAN_V / (2 * SEDAN_BRAKE)) * (sd.stop - t) ** 2 : (SEDAN_V * SEDAN_BRAKE) / 2 + SEDAN_V * (sd.stop - SEDAN_BRAKE - t);
  return sd.x - left;
}

// --- The camera ------------------------------------------------------------------------------------------------------
//
// Keys of zoom and focus, eased from one to the next (zoom geometrically). Two keys a hair apart are a cut.

interface Shot {
  zoom: number;
  focus: Pt;
}

/** The red top car, framed as the weekend's ride frames it (a little above the frame's middle, so the sky's clouds
 *  stay above the corner): still at dawn, the wheel stopped with it at the top. */
const TOP_CAR_DY = 30;
const TOP_CAR = (() => {
  const p = Wd.wheelCar(0, 0);
  return { x: p.x, y: p.y + TOP_CAR_DY };
})();
const RIDE_ZOOM = 5.5;
const CUT = 0.001;

const CAM: readonly (readonly [number, number, number, number])[] = [
  // July, close on the hill's two on-ramps and the coast road below them, the far shore across the bay; a slow push.
  [0, 2.12, 298, 444],
  [TO_STAGE[0], 2.22, 304, 442],
  // On "The biggest crowd" over to the pier's festival stage and in on it (STAGED), dark and empty in the sun, held into
  // the cut: the caption on its plinth, the frame's foot on the pier's deck, so the beach's umbrellas and lamps stay below
  // the frame.
  [TO_STAGE[1], 4.4, 912, 337],
  [S.election - CUT, 4.45, 912, 337],
  // November on the same ramps, wider for the road's traffic, pushing in slowly.
  [S.election, 1.8, 310, 448],
  [S.trump - CUT, 1.88, 318, 450],
  // January: Trump on the pier's stage, close, the promenade's two lit lamps low in the frame but above the caption band
  // (and the coin's flip below the frame's top); out to the on-ramps as the crowd pours down them (PULL).
  [S.trump, 3.6, 908, 368],
  [PULL[0], 3.5, 908, 366],
  [PULL[1], 1.15, 530, 420],
  [S.weekend - CUT, 1.17, 534, 420],
  // That weekend: close on the packed road by the festival; a cut to the wheel's top car before "the crowd came", which
  // rideShot follows over the top (TOP_CAR) mid-hold; a cut on "SOL's" to the wide for the wheel and the record, both
  // signs whole.
  [S.weekend, 1.5, 912, 470],
  [RIDE_CUT - CUT, 1.5, 945, 470],
  [RIDE_CUT, RIDE_ZOOM, TOP_CAR.x, TOP_CAR.y],
  [B.sols - CUT, RIDE_ZOOM, TOP_CAR.x, TOP_CAR.y],
  [B.sols, 1.0, 670, 340],
  [S.ramps, 1.0, 670, 340],
  // The on-ramps, framed as in the autumn; then down onto the road, WALLETS' stuck queue still in at the left.
  [B.buckled - 0.15, 1.8, 310, 448],
  [S.held, 1.8, 310, 448],
  [B.never - 0.1, 1.7, 696, 512],
  [S.gone - CUT, 1.72, 694, 512],
  // March's dawn, wide under a high sky (its drifting clouds clear of the corner); a cut in on the stage as the gull
  // flies in (the road below the frame, clear of the captions).
  [S.gone, 1.0, 668, 297],
  [B.most - CUT, 1.0, 676, 297],
  [B.most, 2.75, 931, 336],
  [TOP_CUT - CUT, 2.85, 937, 336],
  // "The top": the empty top car, still, no move.
  [TOP_CUT, RIDE_ZOOM, TOP_CAR.x, TOP_CAR.y],
  [ONCE_CUT - CUT, RIDE_ZOOM, TOP_CAR.x, TOP_CAR.y],
  // "once it's behind you": down to the promenade; as the last sedan parks, in on the lead and its driver, under the
  // wheel.
  [ONCE_CUT, PROM_SHOT.zoom, PROM_SHOT.x, PROM_SHOT.y],
  [PUSH[0], PROM_SHOT.zoom, PROM_SHOT.x, PROM_SHOT.y],
  [PUSH[1], LEAD_SHOT.zoom, LEAD_SHOT.x, LEAD_SHOT.y],
  [TITLE_AT, LEAD_SHOT.zoom, LEAD_SHOT.x, LEAD_SHOT.y],
];
for (let i = 1; i < CAM.length; i++) if (CAM[i][0] < CAM[i - 1][0]) throw new Error(`Camera keys out of order at ${CAM[i][0]}.`);
/** Every cut, for the captions: no phrase crosses one. */
const CUTS = [...CAM.flatMap(([t], i) => (i > 0 && t - CAM[i - 1][0] < 2 * CUT ? [t] : [])), TITLE_AT].sort((a, b) => a - b);

/** "The crowd came": the wheel's top car, packed too, followed over the top from the cut before the line to the cut to
 *  the wide on "SOL's". Framed as the close frames the same car, empty, under "That's the thing about the top". */
const rideShot = (t: number): Shot => {
  const p = Wd.wheelCar(0, wheelAt(t).rot);
  return { zoom: RIDE_ZOOM, focus: { x: p.x, y: p.y + TOP_CAR_DY } };
};

/** Two moves run their pan and their push (zoom and tilt) on stretches of their own, as fractions of the move, so the
 *  promenade's lamp posts cross the caption's width only above it: over to the stage, the pan first and then the push
 *  in; out from Trump, the pull back first and then the pan. */
const STAGED = [
  { move: TO_STAGE, pan: [0.05, 0.7], push: [0.45, 1] },
  { move: PULL, pan: [0.25, 1], push: [0, 1] },
] as const;
function shotAt(t: number): Shot {
  if (t >= RIDE_CUT && t < B.sols) return rideShot(t);
  for (const { move, pan, push } of STAGED) {
    if (t < move[0] || t >= move[1]) continue;
    const [from, to] = [camAt(move[0]), camAt(move[1])];
    const p = prog(t, move[0], move[1]);
    const [x, z] = [easeInOut(prog(p, pan[0], pan[1])), easeInOut(prog(p, push[0], push[1]))];
    return { zoom: from.zoom * (to.zoom / from.zoom) ** z, focus: { x: lerp(from.focus.x, to.focus.x, x), y: lerp(from.focus.y, to.focus.y, z) } };
  }
  return camAt(t);
}
function camAt(t: number): Shot {
  let i = 0;
  while (i < CAM.length - 1 && t >= CAM[i + 1][0]) i++;
  const [t0, z0, x0, y0] = CAM[i];
  const next = CAM[i + 1];
  if (!next) return { zoom: z0, focus: { x: x0, y: y0 } };
  const e = easeInOut(prog(t, t0, next[0]));
  return { zoom: z0 * (next[1] / z0) ** e, focus: { x: lerp(x0, next[2], e), y: lerp(y0, next[3], e) } };
}
function withShot(g: G, shot: Shot, draw: () => void): void {
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(shot.zoom, shot.zoom);
  g.translate(-shot.focus.x, -shot.focus.y);
  draw();
  g.restore();
}
/** The world x the shot sees, with a margin. */
const viewX = (sh: Shot): readonly [number, number] => [sh.focus.x - W / 2 / sh.zoom - 8, sh.focus.x + W / 2 / sh.zoom + 8];
const toScreen = (sh: Shot, x: number, y: number): Pt => ({ x: (x - sh.focus.x) * sh.zoom + W / 2, y: (y - sh.focus.y) * sh.zoom + H / 2 });

// --- Traffic -----------------------------------------------------------------------------------------------------------
//
// Every car on the road drives at its speed, so none closes on another: a car is on the road from x0 at t0. A lane's
// cars come a gap apart, the gap set by the day's turnover against the TRUMP weekend's busiest week, so the road is as
// busy as Solana's trading was; from the election on, Ep 3's grey bot boxes still drive among the traders. The traders
// get on down the town's two on-ramps, each with a gate: in July and the autumn they come down nose to tail and each gate
// lifts for each car; in January the crowd pours down them with the gates up; that weekend the gates lift as fast as
// they can, then stick. Each scene's road is built on its own, already full when the scene cuts in.

const V = 230;
/** Cars join the road here, off every shot's left edge, and leave it past the pier. */
const X_IN = -320;
const X_OUT = 2500;
const PREROLL = (X_OUT - X_IN) / V;
const TICK = 1 / 60;
const LANES = [
  { y: ROAD.far, s: 0.96 },
  { y: ROAD.near, s: 1.03 },
] as const;
const BODIES = ['#ff7a5c', '#5fd3c0', '#ffc145', '#b59cff', '#6cc3ff', '#f3e6c8', '#ff9fb2'];
const DRIVERS = ['#ffc145', '#b59cff', '#5fd3c0', '#ff9f7a', '#8fd0ff'];
const bodyOf = (id: number) => BODIES[Math.floor(hash(id * 5.3 + 11) * BODIES.length)];
const driverOf = (id: number) => DRIVERS[Math.floor(hash(id * 2.9 + 5) * DRIVERS.length)];
/** The gap between cars for a day's turnover: the TRUMP weekend's busiest week packs them PACK px apart. */
const PACK = 100;
const gapOf = (traffic: number, max: number) => clamp((PACK * max) / Math.max(traffic, 1e-9), PACK, 1600);
const isBot = (id: number, share: number) => hash(id * 1.93 + 0.27) < share;

/** A car on the road: at x0 when t0, so at x0 + V (t − t0). */
interface RoadCar {
  id: number;
  lane: 0 | 1;
  bot: boolean;
  x0: number;
  t0: number;
  /** The on-ramp it came down (RAMPS index), or −1. */
  ramp: number;
}
/** A trader's car on an on-ramp: it appears at the top at `ts`, rolls down to the gate and waits there until its arm
 *  lifts at `tg` (Infinity: the gate's stuck), and reaches the ramp's foot at `tm`, joining the road. With the gate up
 *  (`open`) it drives straight down at the road's speed. */
interface RampCar {
  id: number;
  ts: number;
  tg: number;
  tm: number;
  open: boolean;
}
type Kind = 'july' | 'pour' | 'weekend' | 'dawn';
interface Segment {
  kind: Kind;
  t0: number;
  t1: number;
  road: RoadCar[];
  /** Each on-ramp's cars (RAMPS order), in the order they come down. */
  ramps: RampCar[][];
  /** The speed lines behind the cars, 0..1. */
  speed: number;
}

const RAMP_S = 0.9;
/** Half a ramp car's length. */
const CAR_HALF = 36 * RAMP_S;
const APPROACH_V = 150;
/** Cars queue on a ramp this far apart, nose to tail. */
const SP = 72;
/** A ramp car's nose stops just short of its gate's arm. */
const stopX = (r: Wd.Ramp) => r.gate + 16 - CAR_HALF - 4;
/** Where a ramp car is when it's due at the top (`ts`), just over the crest; it comes along the town's street before
 *  that, out of sight behind the crest from here on. */
const spawnX = (r: Wd.Ramp) => r.xt + 6;
const hiddenX = (r: Wd.Ramp) => r.xt - CAR_HALF - 2;
/** A bush on the hill at each ramp's crest, which the cars come out from behind: its crowns, [dx from the crest, y, r],
 *  and how far past the crest it reaches. */
const BUSH = [
  [-28, 437, 16],
  [-6, 424.5, 25],
] as const;
const BUSH_REACH = 19;
/** Let go, a car speeds up evenly from the stop line to the road's speed at the ramp's foot. */
const exitT = (r: Wd.Ramp) => (2 * (r.xr - stopX(r))) / V;
const approachT = (r: Wd.Ramp) => (stopX(r) - spawnX(r)) / APPROACH_V;
/** With its gate up, a ramp takes a car from its top to its foot at the road's speed. */
const downT = (r: Wd.Ramp) => (r.xr - r.xt) / V;
const softmin = (a: number, b: number, k = 5) => Math.min(a, b) - k * Math.log1p(Math.exp(-Math.abs(a - b) / k));
/** In July and the autumn each car comes over the crest early enough to wait behind the one at its gate: about this
 *  many cars to a ramp, nose to tail, however often the gate lifts. */
const QUEUE = 2;
const waitAt = (r: Wd.Ramp, gap: number) => Math.max(0.45, (QUEUE * gap) / V - approachT(r) - exitT(r));

/** The gate's pace: how long its arm takes to lift before a car goes, how long it stays up, and how long it takes to
 *  drop. November's gates lift faster; that weekend's as fast as they can. */
interface Pace {
  lift: number;
  hold: number;
  drop: number;
}
const JULY_PACE: Pace = { lift: 0.3, hold: 0.7, drop: 0.3 };
const NOV_PACE: Pace = { lift: 0.18, hold: 0.62, drop: 0.2 };
const RUSH_PACE: Pace = { lift: 0.14, hold: 0.56, drop: 0.14 };
/** November's first crowd: three cars down each ramp at once, queueing at the gate, let through this far apart. */
const BURST_STEP = 0.8;

/** The times a lane's cars pass x = ref: one whenever the road has opened the moment's gap (jittered) since the last,
 *  so the stream thickens the moment the traffic does. */
function laneTimes(from: number, to: number, gap: (τ: number) => number, seed: number): number[] {
  const out: number[] = [];
  let last = from - (gap(from) / V) * hash(seed * 3.3 + 0.7);
  let k = 0;
  for (let τ = from; τ < to; τ += TICK) {
    if (V * (τ - last) < gap(τ) * (0.78 + 0.44 * hash(k * 7.13 + seed))) continue;
    out.push(τ);
    last = τ;
    k++;
  }
  return out;
}

/** Like laneTimes, with one car passing at `anchor` exactly and the rest jittered out from it both ways. */
function laneTimesAt(anchor: number, from: number, to: number, gap: (τ: number) => number, seed: number): number[] {
  const out = [anchor];
  let k = 0;
  for (let τ = anchor + TICK, last = anchor; τ < to; τ += TICK) {
    if (V * (τ - last) < gap(τ) * (0.78 + 0.44 * hash(k * 7.13 + seed))) continue;
    out.push(τ);
    last = τ;
    k++;
  }
  for (let τ = anchor - TICK, last = anchor; τ >= from; τ -= TICK) {
    if (V * (last - τ) < gap(τ) * (0.78 + 0.44 * hash(k * 7.13 + seed))) continue;
    out.unshift(τ);
    last = τ;
    k++;
  }
  return out;
}

const byTs = (a: RampCar, b: RampCar) => a.ts - b.ts;
/** Whether an EXCHANGES car merging across to the near lane at τ would hit a far-lane car that joined at X_IN at e. */
const crosses = (farE: readonly number[], τ: number, r: Wd.Ramp) => farE.some((e) => Math.abs(X_IN + V * (τ - e) - r.xr) < 110);

/** July, then November on the hill: July's traffic; then, until the traffic doubles after "election", October's (the
 *  month before the vote), and November's after it. The traders come down the ramps nose to tail (WALLETS to the far
 *  lane, EXCHANGES across to the near one), each gate lifting for each car; on "election" a burst queues at each gate
 *  and clears. */
function buildJuly(story: Story, max: number, id: () => number): Segment {
  const t0 = 0;
  const t1 = S.trump;
  const jul = gapOf(story.trafficMonth('2024-07'), max);
  const oct = gapOf(story.trafficMonth('2024-10'), max);
  const nov = gapOf(story.trafficMonth('2024-11'), max);
  const road: RoadCar[] = [];
  const ramps: RampCar[][] = [[], []];
  for (const L of [0, 1] as const) {
    const ri = L === 0 ? 1 : 0;
    const r = RAMPS[ri];
    const lag = (r.xr - X_IN) / V;
    const burst = [0, 1, 2].map((k) => B.election + 1.5 + 0.3 * ri + BURST_STEP * k);
    const quiet = [burst[0] - 0.45, burst[2] + 0.6];
    const gap = (τ: number) => (τ < S.election ? jul : τ < B.election + 1.2 ? oct : nov);
    const first = JULY_FIRST[ri] + exitT(r);
    const times = laneTimesAt(first, t0 - PREROLL, t1 + 2, gap, 11 + L * 7).filter((τ) => τ < quiet[0] || τ > quiet[1]);
    const all = [...times.map((τ) => ({ τ, k: -1 })), ...burst.map((τ, k) => ({ τ, k }))].sort((a, b) => a.τ - b.τ);
    let prev = -Infinity;
    let gaps = 0;
    for (const { τ, k } of all) {
      const n = id();
      const tg = τ - exitT(r);
      const ts = k >= 0 ? B.election - 0.25 + 0.35 * k + 0.3 * ri : tg - approachT(r) - waitAt(r, gap(τ));
      ramps[ri].push({ id: n, ts, tg, tm: τ, open: false });
      road.push({ id: n, lane: L, bot: false, x0: r.xr, t0: τ, ramp: ri });
      // From the election on, a grey bot box in every other wide gap of the near lane, driving through from along the
      // coast (July's shot compares trading only, and the bots never counted as trading); the far lane keeps none, so
      // nothing crosses the EXCHANGES cars as they merge.
      const bot = (prev + τ) / 2 - lag;
      if (L === 1 && k < 0 && Number.isFinite(prev) && τ - prev >= 2 && bot >= S.election - 1.2 && gaps++ % 2 === 0) road.push({ id: id(), lane: 1, bot: true, x0: X_IN, t0: bot, ramp: -1 });
      prev = τ;
    }
  }
  for (const list of ramps) list.sort(byTs);
  return { kind: 'july', t0, t1, road, ramps, speed: 0.2 };
}

/** A road of through traffic only: every car joins at X_IN, a gap apart at x = ref; `keep` can leave some out. */
function buildThrough(kind: Kind, t0: number, t1: number, gap: (τ: number) => number, bots: number, id: () => number, ref = 640, keep = (_L: number, _e: number) => true): Segment {
  const road: RoadCar[] = [];
  const lag = (ref - X_IN) / V;
  for (const L of [0, 1] as const) {
    for (const τ of laneTimes(t0 - PREROLL, t1 + 2, gap, 23 + L * 5 + t0)) {
      const e = τ - lag;
      if (!keep(L, e)) continue;
      const n = id();
      road.push({ id: n, lane: L, bot: isBot(n, bots), x0: X_IN, t0: e, ramp: -1 });
    }
  }
  return { kind, t0, t1, road, ramps: [[], []], speed: 0.2 };
}

/** The caption pill's rows (toon.ts draws it from y 642 to 686): nothing on the road is seen passing through them. */
const CAPTION_BAND = [642, 686] as const;
/** Whether the pull-out from Trump, bringing the road up from below the frame, would show this car or van (its wheels
 *  to its roof or aerial) passing through the caption band. */
function crossesCaption(c: RoadCar): boolean {
  for (let t = PULL[0]; t < PULL[1]; t += TICK) {
    const p = placeRoad(c, t);
    if (!p) continue;
    const sh = shotAt(t);
    const [a, b] = [toScreen(sh, p.x - 37 * p.s, p.y - (c.bot ? 58 : 48) * p.s), toScreen(sh, p.x + 37 * p.s, p.y)];
    if (b.x > 0 && a.x < W && b.y > CAPTION_BAND[0] && a.y < CAPTION_BAND[1]) return true;
  }
  return false;
}

/** January 17: the week before's traffic, all of it driving in along the coast; a moment after the coin goes up the
 *  gates lift and the crowd pours down both ramps at the launch day's turnover. The few the pull-out would show passing
 *  through the caption are left off the road, so vans and cars come into its shot only once the road is clear of it. */
function buildPour(story: Story, max: number, id: () => number): Segment {
  const t0 = S.trump;
  const t1 = S.weekend;
  const pre = gapOf(story.traffic('2025-01-12'), max);
  const pour = gapOf(story.traffic(NEWS.trump), max);
  const road: RoadCar[] = [];
  const ramps: RampCar[][] = [[], []];
  const farE: number[] = [];
  for (const L of [0, 1] as const) {
    const ri = L === 0 ? 1 : 0;
    const r = RAMPS[ri];
    const lag = (r.xr - X_IN) / V;
    const from = POUR + downT(r);
    for (const τ of laneTimes(t0 - PREROLL, t1 + 2, (τ) => (τ < from ? pre : pour), 31 + L * 5)) {
      const n = id();
      if (τ < from) {
        const c: RoadCar = { id: n, lane: L, bot: isBot(n, 0.15), x0: X_IN, t0: τ - lag, ramp: -1 };
        if (crossesCaption(c)) continue;
        road.push(c);
        if (L === 0) farE.push(c.t0);
        continue;
      }
      const c: RoadCar = { id: n, lane: L, bot: false, x0: r.xr, t0: τ, ramp: ri };
      if ((L === 1 && crosses(farE, τ, r)) || crossesCaption(c)) continue;
      ramps[ri].push({ id: n, ts: τ - downT(r), tg: -Infinity, tm: τ, open: true });
      road.push(c);
    }
  }
  for (const list of ramps) list.sort(byTs);
  return { kind: 'pour', t0, t1, road, ramps, speed: 0.35 };
}

/** That weekend, the busiest week's traffic: the near lane drives in along the coast; the far lane's traders come down
 *  the ramps through gates working flat out, until the gates stick on "buckled" and the cars queue back up the hill
 *  while the road keeps moving. */
function buildWeekend(story: Story, max: number, id: () => number): Segment {
  const t0 = S.weekend;
  const t1 = S.gone;
  const gap = gapOf(story.traffic(NEWS.ath), max);
  const road: RoadCar[] = [];
  const ramps: RampCar[][] = [[], []];
  const lastTg = [-Infinity, -Infinity];
  for (const L of [0, 1] as const) {
    let pref = 0;
    for (const e of laneTimes(t0 - PREROLL, t1 + 2, () => gap, 41 + L * 5)) {
      const n = id();
      const bot = isBot(n, 0.2);
      let ramp = -1;
      if (L === 0 && !bot) {
        for (const ri of [pref, 1 - pref]) {
          const r = RAMPS[ri];
          const tm = e + (r.xr - X_IN) / V;
          const tg = tm - exitT(r);
          if (tm > BUCKLE - 0.35 || tg - lastTg[ri] < 0.85) continue;
          ramps[ri].push({ id: n, ts: tg - approachT(r) - 0.25, tg, tm, open: false });
          road.push({ id: n, lane: 0, bot: false, x0: r.xr, t0: tm, ramp: ri });
          lastTg[ri] = tg;
          ramp = ri;
          pref = 1 - ri;
          break;
        }
      }
      if (ramp < 0) road.push({ id: n, lane: L, bot, x0: X_IN, t0: e, ramp: -1 });
    }
  }
  for (const [ri, r] of RAMPS.entries()) {
    for (let k = 0; ; k++) {
      const ts = BUCKLE + 0.1 - approachT(r) + 0.3 * k + 0.15 * ri;
      if (ts > t1) break;
      ramps[ri].push({ id: id(), ts, tg: Infinity, tm: Infinity, open: false });
    }
  }
  for (const list of ramps) list.sort(byTs);
  return { kind: 'weekend', t0, t1, road, ramps, speed: 0.45 };
}

/** Where each car on a ramp is at t, nose to tail behind the gate: x along the ramp (behind the crest it's still on the
 *  town's street, out of sight), and whether it's braking. */
interface OnRamp {
  id: number;
  x: number;
  brake: number;
}
function onRamp(cars: readonly RampCar[], r: Wd.Ramp, t: number): OnRamp[] {
  const out: OnRamp[] = [];
  const xs = stopX(r);
  const x0 = spawnX(r);
  const acc = (2 * (r.xr - xs)) / exitT(r) ** 2;
  // How long before `ts` each car is already on its way, still behind the crest: at the approach's speed, or with its
  // gate up at the road's.
  const behind = (c: RampCar) => (c.open ? (r.xt - hiddenX(r)) / V : (x0 - hiddenX(r)) / APPROACH_V);
  let ahead = Infinity;
  for (const c of cars) {
    if (t < c.ts - behind(c)) break;
    if (t >= c.tm) {
      ahead = Infinity;
      continue;
    }
    let x: number;
    let brake = 0;
    if (c.open) x = r.xr - V * (c.tm - t);
    else if (t >= c.tg) x = Math.min(xs + 0.5 * acc * (t - c.tg) ** 2, ahead - SP);
    else {
      const free = x0 + APPROACH_V * (t - c.ts);
      x = softmin(softmin(free, xs), ahead - SP);
      brake = free - x > 3 ? 1 : 0;
    }
    ahead = x;
    out.push({ id: c.id, x, brake });
  }
  return out;
}

/** A gate: its arm lifts for each car it lets go and drops behind it; up for the pour; jammed from "buckled". */
function gateAt(seg: Segment | undefined, ri: number, t: number): { open: number; stuck: number } {
  if (!seg) return { open: 0, stuck: 0 };
  if (seg.kind === 'pour') return { open: easeOut(prog(t, POUR - 0.35, POUR)), stuck: 0 };
  if (seg.kind === 'weekend' && t >= BUCKLE) return { open: 0.08, stuck: easeOut(prog(t, BUCKLE, BUCKLE + 0.15)) };
  if (seg.kind !== 'july' && seg.kind !== 'weekend') return { open: 0, stuck: 0 };
  let open = 0;
  for (const c of seg.ramps[ri]) {
    if (c.tg === Infinity || c.tg + 2 < t) continue;
    if (c.tg - 1 > t) break;
    const p = seg.kind === 'weekend' ? RUSH_PACE : c.tg < B.election ? JULY_PACE : NOV_PACE;
    open = Math.max(open, easeOut(prog(t, c.tg - p.lift, c.tg)) * (1 - easeInOut(prog(t, c.tg + p.hold, c.tg + p.hold + p.drop))));
  }
  return { open, stuck: 0 };
}

/** Where a road car is at t: on its lane, or still coming off its ramp's foot (EXCHANGES' across to the near lane). */
function placeRoad(c: RoadCar, t: number): { x: number; y: number; s: number } | null {
  if (t < c.t0) return null;
  const x = c.x0 + V * (t - c.t0);
  if (x > X_OUT) return null;
  const lane = LANES[c.lane];
  let y: number = lane.y;
  let s: number = lane.s;
  if (c.ramp >= 0) {
    const r = RAMPS[c.ramp];
    const p = c.lane === 1 ? easeInOut(prog(x, r.xr, r.xr + 130)) : easeOut(prog(x, r.xr, r.xr + 40));
    y = lerp(Wd.rampY(r, r.xr), lane.y, p);
    s = lerp(RAMP_S, lane.s, p);
  }
  return { x, y, s };
}

/** From "The on-ramps buckled" the picture is stuck against moving: the road's cars trail long speed lines, and every
 *  car queued on a ramp glows with its brake lights. */
const roadSpeed = (seg: Segment, t: number) => (seg.kind === 'weekend' ? lerp(seg.speed, 1, easeInOut(prog(t, S.ramps, S.ramps + 0.6))) : seg.speed);

type Item = { y: number; draw: () => void };
const byY = (a: Item, b: Item) => a.y - b.y;

/** A car's or van's headlight at night, a small gold glow off its lamp, as every light in the series is: the car is
 *  drawn with its own (cream, added) glow off, facing right with its wheels on (x, y) at scale k. */
function headlight(g: G, x: number, y: number, k: number, on: number): void {
  T.drawLightGlow(g, x + 40 * k, y - 20 * k, 18 * k, 0.55 * on);
}

/** The on-ramps' cars. Each shows only past its ramp's crest, coming out from behind the bush there instead of
 *  appearing on the hill; on the upper slope, until its nose reaches the gate's booth (`upper`), it's drawn before the
 *  bushes and the gates, under their name boards, so no car ever crosses a name; the rest go in among the road's
 *  traffic. */
function rampItems(g: G, seg: Segment, t: number, s: Coast): { upper: Item[]; lower: Item[] } {
  const upper: Item[] = [];
  const lower: Item[] = [];
  const stuck = seg.kind === 'weekend' ? prog(t, BUCKLE, BUCKLE + 0.3) : 0;
  for (const [ri, r] of RAMPS.entries()) {
    for (const c of onRamp(seg.ramps[ri], r, t)) {
      if (c.x + CAR_HALF <= r.xt) continue;
      const y = Wd.rampY(r, c.x);
      (c.x + CAR_HALF < r.gate - 32 ? upper : lower).push({
        y: y - 0.5,
        draw: () => {
          const slope = (Wd.rampY(r, c.x + 2) - Wd.rampY(r, c.x - 2)) / 4;
          g.save();
          // Near the crest, nothing of it (its lights' glow included) shows on the hill behind.
          if (c.x - 80 < r.xt) {
            g.beginPath();
            g.rect(r.xt, y - 400, 2000, 800);
            g.clip();
          }
          g.translate(c.x, y);
          g.rotate(Math.atan(slope));
          Wd.drawCar(g, 0, 0, RAMP_S, { color: bodyOf(c.id), driver: driverOf(c.id), lights: 0, brake: c.brake, look: 0.5 }, s);
          headlight(g, 0, 0, RAMP_S, s.lit);
          if (stuck * c.brake > 0.01) T.drawGlow(g, '#ff2a3c', -34 * RAMP_S, -14 * RAMP_S, 46 * RAMP_S, 0.95 * stuck * c.brake);
          g.restore();
        },
      });
    }
  }
  return { upper: upper.sort(byY), lower };
}

/** The bush at a ramp's crest, in the colours of the trees along the hill's top, the morning on its crown. */
function crestBush(g: G, s: Coast, r: Wd.Ramp): void {
  g.fillStyle = Wd.lit(s, s.pine);
  for (const [dx, y, rr] of BUSH) {
    g.beginPath();
    g.arc(r.xt + dx, y, rr, 0, TAU);
    g.fill();
  }
  const [, [dx, y, rr]] = BUSH;
  g.strokeStyle = T.withAlpha(s.rim, 0.2);
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(r.xt + dx, y, rr - 2.5, Math.PI * 1.15, Math.PI * 1.6);
  g.stroke();
}

function drawTraffic(g: G, seg: Segment, t: number, s: Coast, vx: readonly [number, number], ramps: readonly Item[]): void {
  const items: Item[] = [...ramps];
  const speed = roadSpeed(seg, t);
  for (const c of seg.road) {
    const p = placeRoad(c, t);
    if (!p || p.x < vx[0] - 90 || p.x > vx[1] + 90) continue;
    items.push({
      y: p.y,
      draw: () => {
        if (c.bot) Wd.drawBot(g, p.x, p.y, p.s, { lights: 0, blink: hash(c.id + Math.floor(t * 2)) < 0.5 ? 1 : 0.3, speed }, s);
        else Wd.drawCar(g, p.x, p.y, p.s, { color: bodyOf(c.id), driver: driverOf(c.id), lights: 0, look: 0.5, speed }, s);
        headlight(g, p.x, p.y, p.s, s.lit);
      },
    });
  }
  if (seg.kind === 'dawn' && t >= APRIL) {
    for (const [k, sd] of SEDANS.entries()) {
      const x = sedanX(sd, t);
      if (x + 50 < vx[0] || x - 50 > vx[1]) continue;
      items.push({
        y: PARK_Y,
        draw: () => {
          Wd.drawSedan(g, s, x, PARK_Y, SEDAN_K, SUIT_SKINS[k], s.lit, DRIVER.tie);
          if (k === 0) leadDriver(g, s, x, t);
        },
      });
    }
  }
  items.sort(byY);
  for (const it of items) it.draw();
}

// --- The plan ----------------------------------------------------------------------------------------------------------

export interface Plan {
  segs: Segment[];
  /** Ethereum's July traffic across the bay: when each of its cars passes x = ETH_REF. */
  eth: number[];
  /** The hook's comparison as shown: Solana's traders and Ethereum's far cars on screen, each on average. */
  flip: { solanaOnScreen: number; ethereumOnScreen: number };
}

/** Ethereum's road carries July's trading against Solana's as the hook shows them: as many cars on screen, against
 *  Solana's traders on screen (on the road and its ramps; the bots never counted as trading), as its DEX volume was
 *  against Solana's that month, at the same speed. The hill hides the far road's left end, so its cars come closer
 *  together than Solana's. */
const ETH_REF = 470;
/** In the hook the far road shows from here to the shot's right edge. */
const FAR_SEEN_X0 = 200;
/** The stretch of the hook where both roads are shown whole, which the counts are averaged over. */
const FLIP_SHOT = [OPENER_END, ETH_OUT[0]] as const;
function solanaOnScreen(july: Segment, t: number): number {
  const sh = camAt(t);
  const x0 = sh.focus.x - W / 2 / sh.zoom;
  const x1 = sh.focus.x + W / 2 / sh.zoom;
  let n = 0;
  for (const c of july.road) {
    const p = placeRoad(c, t);
    if (p && !c.bot && p.x > x0 && p.x < x1) n++;
  }
  for (const [ri, r] of RAMPS.entries()) for (const c of onRamp(july.ramps[ri], r, t)) if (c.x > r.xt + BUSH_REACH && c.x > x0 && c.x < x1) n++;
  return n;
}
function buildEth(july: Segment): Pick<Plan, 'eth' | 'flip'> {
  let sol = 0;
  let far = 0;
  let frames = 0;
  for (let t = FLIP_SHOT[0]; t < FLIP_SHOT[1]; t += 0.1, frames++) {
    const sh = camAt(t);
    sol += solanaOnScreen(july, t);
    far += sh.focus.x + W / 2 / sh.zoom - Math.max(sh.focus.x - W / 2 / sh.zoom, FAR_SEEN_X0);
  }
  const gap = far / ((sol * FLIP.ethereumUsd) / FLIP.solanaUsd);
  const eth = laneTimes(-(ETH_REF - Wd.FAR.x0 + 2600) / V, S.election + 2, () => gap, 61);
  // Measured back, as shown.
  let shown = 0;
  for (let t = FLIP_SHOT[0]; t < FLIP_SHOT[1]; t += 0.1) {
    const sh = camAt(t);
    const x0 = Math.max(sh.focus.x - W / 2 / sh.zoom, FAR_SEEN_X0);
    const x1 = sh.focus.x + W / 2 / sh.zoom;
    for (const τ of eth) {
      const x = ETH_REF + V * (t - τ);
      if (x > x0 && x < x1) shown++;
    }
  }
  return { eth, flip: { solanaOnScreen: sol / frames, ethereumOnScreen: shown / frames } };
}

export function planFilm(story: Story): Plan {
  const max = story.trafficMax;
  let n = 1;
  const id = () => n++;
  const mar = gapOf(story.trafficMonth('2025-03'), max);
  const apr = gapOf(story.trafficMonth('2025-04'), max);
  // The close's far lane is kept clear, so nothing on the road passes in front of the sedans in their bays; and the near
  // lane from just before the driver looks up, so nothing crosses in front of him.
  const view = [Math.min(PROM_SHOT.x - W / 2 / PROM_SHOT.zoom, LEAD_SHOT.x - W / 2 / LEAD_SHOT.zoom) - 90, Math.max(PROM_SHOT.x + W / 2 / PROM_SHOT.zoom, LEAD_SHOT.x + W / 2 / LEAD_SHOT.zoom) + 90];
  const clear = [ONCE_CUT - (view[1] - X_IN) / V, TITLE_AT - (view[0] - X_IN) / V];
  const lead = [LEAD_SHOT.x - W / 2 / LEAD_SHOT.zoom - 90, LEAD_SHOT.x + W / 2 / LEAD_SHOT.zoom + 90];
  const clearNear = [LOOK[0] - 0.4 - (lead[1] - X_IN) / V, TITLE_AT - (lead[0] - X_IN) / V];
  const july = buildJuly(story, max, id);
  return {
    ...buildEth(july),
    segs: [
      july,
      buildPour(story, max, id),
      buildWeekend(story, max, id),
      buildThrough('dawn', S.gone, DURATION + 1, (τ) => (τ < APRIL ? mar : apr), 0.1, id, 1000, (L, e) => {
        const [a, b] = L === 0 ? clear : clearNear;
        return !(e > a && e < b);
      }),
    ],
  };
}

const segAt = (plan: Plan, t: number) => plan.segs.find((sg) => t >= sg.t0 && t < sg.t1);

// --- The people and the props ------------------------------------------------------------------------------------------

/** Trump on the pier's stage, holding up his coin; on "launched" it flips into the air and lands back in his hand. The
 *  coin is held clear of his face, above and beside his raised hand. */
const TRUMP = { x: 900, s: 0.22 } as const;
const COIN_R = 65;
const COIN_OFF = { x: 51, y: 16 } as const;
const FLIP_H = 52;
/** The coin's middle, held up, in the world. */
const COIN_HOME: Pt = { x: TRUMP.x + (82 + COIN_OFF.x) * TRUMP.s, y: STAGE.floor + (-232 + COIN_OFF.y) * TRUMP.s };
function trump(g: G, t: number): void {
  if (t < S.trump || t >= S.weekend) return;
  const raise = easeOut(prog(t, COIN_UP[0], COIN_UP[1])) * (1 - easeInOut(prog(t, COIN_DOWN[0], COIN_DOWN[1])));
  const flying = t >= COIN_FLIGHT[0] && t < COIN_FLIGHT[1];
  const r = COIN_R * lerp(0.45, 1, raise);
  drawPerson(g, 'trump', TRUMP.x, STAGE.floor, TRUMP.s, {
    t,
    raise,
    prop: flying ? undefined : (gg, x, y) => Wd.drawTrumpCoin(gg, x + COIN_OFF.x * raise, y + COIN_OFF.y * raise, r),
  });
  if (flying) {
    const u = prog(t, COIN_FLIGHT[0], COIN_FLIGHT[1]);
    Wd.drawTrumpCoin(g, COIN_HOME.x, COIN_HOME.y - 4 * FLIP_H * u * (1 - u), COIN_R * TRUMP.s, coinAngle(u));
  }
}
/** How far the coin has turned over through the toss (u 0 to 1): four half-turns, landing face up. Each speeds up from
 *  face on and skips the third around its edge, as a fast flip does between frames, so every frame reads TRUMP (on both
 *  faces), squashed at most to half, with its milled edge showing below or above. */
const COIN_HALF_TURNS = 4;
function coinAngle(u: number): number {
  const h = COIN_HALF_TURNS * u;
  const k = Math.floor(h);
  const x = h - k;
  return Math.PI * (k + (x < 0.5 ? (2 * x) ** 2 / 3 : 1 - (2 * (1 - x)) ** 2 / 3));
}

/** At dawn, as "home" is said, a gull flies in over the water from beyond the frame's right edge, slowing as it glides
 *  down onto the empty stage, and touches down a breath before the cut to the top car: the hold after the line is its
 *  flight. It stays there. */
const GULL = { x: 930, k: 1.4, from: { x: 1215, y: 228 }, fly: [B.home - 0.2, TOP_CUT - 0.4] } as const;
function gull(g: G, t: number, s: Coast): void {
  const [t0, land] = GULL.fly;
  if (t < t0) return;
  const u = prog(t, t0, land);
  const x = lerp(GULL.from.x, GULL.x, 1 - (1 - u) ** 2);
  const y = lerp(GULL.from.y, STAGE.floor, u * u * (3 - 2 * u)) - 12 * Math.sin(Math.PI * u);
  const flap = u < 1 ? 1 : 1 - prog(t, land, land + 0.3);
  Wd.drawGull(g, s, x, y, GULL.k, t, flap, -1);
}

/** The night's litter left on the promenade's paving, from March to the end: nobody sweeps it up. */
const PROM_LITTER = Array.from({ length: 16 }, (_, i) => ({ x: 718 + i * 37 + hash(i * 3.7) * 22, y: 483 + hash(i * 5.3) * 9, kind: i % 3, rot: hash(i * 1.3) * 6 }));
function litterBit(g: G, s: Coast, x: number, y: number, kind: number, rot: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  if (kind === 0) {
    g.fillStyle = Wd.lit(s, '#ff6b6b');
    g.fillRect(-2.5, -3.5, 5, 7);
    g.fillStyle = Wd.lit(s, '#ffffff');
    g.fillRect(-2.5, -3.5, 5, 1.6);
  } else if (kind === 1) {
    g.fillStyle = Wd.lit(s, '#f2f0ea');
    g.fillRect(-4, -2.5, 8, 5);
  } else {
    g.fillStyle = Wd.lit(s, '#6ee7a8');
    g.fillRect(-3.5, -1.2, 7, 2.4);
  }
  g.restore();
}

/** The lead sedan's driver: a generic banker, about 56 px tall, drawn as the series draws people (a big round head, the
 *  eyes on the side they face), in a slate suit with a deep green tie (a red one would be Trump's outfit, the drivers'
 *  at their windows too) and a briefcase in hand. They climb out of the front door, bent and with the head bowed,
 *  straighten up beside the car, and lift their head to look up at the wheel. */
const DRIVER = { k: 0.85, x: 4, suit: '#56628c', tie: '#1e5b47', hair: '#3a3640' } as const;
/** The briefcase, its handle in the hand at (x, y), hanging straight down: `tilt` undoes the body's lean. */
function briefcase(g: G, s: Coast, x: number, y: number, tilt: number): void {
  g.save();
  g.translate(x, y);
  g.rotate(tilt);
  g.fillStyle = Wd.lit(s, '#3a2416');
  g.beginPath();
  g.roundRect(-3.5, -1.5, 7, 4.5, 1.5);
  g.fill();
  g.fillStyle = Wd.lit(s, '#6e4526');
  g.beginPath();
  g.roundRect(-8.5, 2.5, 17, 12, 1.8);
  g.fill();
  // The flap's edge, its clasp, and the morning along the top.
  g.fillStyle = Wd.lit(s, '#4a2d19');
  g.fillRect(-8.5, 5.5, 17, 1.2);
  g.fillStyle = Wd.lit(s, '#a9aec0');
  g.fillRect(-1.3, 5, 2.6, 2.4);
  g.fillStyle = T.withAlpha(s.rim, 0.5);
  g.fillRect(-7.5, 2.5, 15, 1);
  g.restore();
}
/** The front door, in the sedan's own units (world.ts draws it facing right, wheels at y = 0): hinged at its front. */
const DOOR_SHAPE: readonly (readonly [number, number])[] = [
  [-1, -8],
  [-1, -39],
  [16, -39],
  [27, -25],
  [28, -8],
];
const DOOR_HINGE = 28;
function doorPath(g: G, swing: number): void {
  const c = Math.cos(swing * 1.2);
  g.beginPath();
  for (const [i, [x, y]] of DOOR_SHAPE.entries()) {
    const d = DOOR_HINGE - x;
    const px = DOOR_HINGE - d * c;
    const py = y + 5 * Math.sin(swing * 1.2) * (d / 29);
    if (i === 0) g.moveTo(px, py);
    else g.lineTo(px, py);
  }
  g.closePath();
}
function leadDriver(g: G, s: Coast, sx: number, t: number): void {
  const open = easeInOut(prog(t, DOOR[0], DOOR[1]));
  if (open <= 0) return;
  const rise = easeOut(prog(t, STEP[0], STEP[1]));
  const out = prog(t, STEP[0], STEP[0] + 0.1);
  g.save();
  g.translate(sx, PARK_Y);
  g.scale(SEDAN_K, SEDAN_K);
  // The doorway: the cab's dark inside, and once they're out, the empty seat where the driver sat at the window.
  g.fillStyle = '#0b0b14';
  doorPath(g, 0);
  g.fill();
  if (out < 1) {
    g.save();
    g.globalAlpha *= 1 - out;
    g.beginPath();
    g.rect(2, -39, 24, 13);
    g.clip();
    g.fillStyle = '#23263a';
    g.beginPath();
    g.roundRect(5, -30, 16, 8, 3);
    g.fill();
    g.fillStyle = SUIT_SKINS[0];
    g.beginPath();
    g.arc(13, -34, 4.4, 0, TAU);
    g.fill();
    g.restore();
  }
  g.restore();
  if (out > 0) drawDriver(g, s, sx + DRIVER.x * SEDAN_K, PARK_Y + 4, rise, easeInOut(prog(t, LOOK[0], LOOK[1])), t, out);
  // The door, swung out towards us on its front hinge: its panel, its window, the chrome along it.
  g.save();
  g.translate(sx, PARK_Y);
  g.scale(SEDAN_K, SEDAN_K);
  doorPath(g, open);
  g.fillStyle = '#1b1b26';
  g.fill();
  g.strokeStyle = T.withAlpha(s.rim, 0.45);
  g.lineWidth = 1.2;
  g.stroke();
  g.restore();
}
function drawDriver(g: G, s: Coast, x: number, y: number, rise: number, look: number, t: number, alpha: number): void {
  const suit = Wd.lit(s, DRIVER.suit);
  const suitLo = Wd.mix(suit, '#0b0d24', 0.35);
  const skin = SUIT_SKINS[0];
  const bend = 1 - rise;
  g.save();
  g.globalAlpha *= alpha;
  g.translate(x, y);
  // Facing left, along the road towards the town they came from.
  g.scale(-DRIVER.k, DRIVER.k);
  for (const side of [-1, 1]) {
    g.fillStyle = Wd.mix(suit, '#0b0d24', 0.2);
    g.beginPath();
    g.roundRect(side * 4 - 3.5, -22, 7, 22, 3);
    g.fill();
    g.fillStyle = '#15151e';
    g.beginPath();
    g.roundRect(side * 4 - 3, -4, 10, 5, 2.5);
    g.fill();
  }
  // From the hips up, bent forward as they climb out, and leaning back a little as they look up.
  g.translate(0, -20);
  g.rotate(0.55 * bend - 0.1 * look);
  g.fillStyle = suit;
  g.beginPath();
  g.roundRect(-11, -28, 22, 30, [9, 9, 5, 5]);
  g.fill();
  g.fillStyle = suitLo;
  g.fillRect(-10, -26, 5, 27);
  g.fillStyle = '#f4f2ec';
  g.beginPath();
  g.moveTo(-4, -28);
  g.lineTo(1, -18);
  g.lineTo(6, -28);
  g.closePath();
  g.fill();
  g.fillStyle = DRIVER.tie;
  g.fillRect(-0.3, -26, 2.6, 12);
  // The near arm at their side, the briefcase in its hand.
  g.strokeStyle = suit;
  g.lineWidth = 6;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-6, -23);
  g.lineTo(-7, -8);
  g.stroke();
  briefcase(g, s, -7, -6, -0.55 * bend + 0.1 * look);
  g.fillStyle = skin;
  g.beginPath();
  g.arc(-7, -6, 3.2, 0, TAU);
  g.fill();
  // The morning on their shoulders.
  g.strokeStyle = T.withAlpha(s.rim, 0.6);
  g.lineWidth = 1.6;
  g.beginPath();
  g.arc(0, -18, 10.5, Math.PI * 1.12, Math.PI * 1.88);
  g.stroke();
  // The head: bowed as they climb out, tipped back to look up at the road.
  g.translate(0, -30);
  g.rotate(0.3 * bend - 0.5 * look);
  g.fillStyle = skin;
  g.beginPath();
  g.arc(0, -8, 9, 0, TAU);
  g.fill();
  g.fillStyle = DRIVER.hair;
  g.beginPath();
  g.arc(0, -10.5, 9.2, Math.PI * 1.02, Math.PI * 1.98);
  g.fill();
  const blink = T.blinkOpen(t, 4.2);
  for (const ex of [1.5, 6.5]) {
    const ey = -8 - 1.6 * look;
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.ellipse(ex, ey, 2.6, 2.6 * blink, 0, 0, TAU);
    g.fill();
    if (blink > 0.35) {
      g.fillStyle = '#0b0d24';
      g.beginPath();
      g.arc(ex + 0.9, ey - 0.4 - 1.0 * look + 0.9 * bend, 1.35, 0, TAU);
      g.fill();
    }
  }
  g.restore();
}

// --- The world -------------------------------------------------------------------------------------------------------------

const BURST_Y = 92;

/** The wheel: still in the summer and the autumn; turning at night, half full for the launch and packed that weekend,
 *  its car 0 over the top as "the crowd came"; stopped and empty at dawn, that car at the top, rocking. */
function wheelAt(t: number): Wd.WheelLook {
  if (t >= S.gone) return { rot: 0, riders: 0, swing: 0.14 * Math.sin((t - S.gone) * 2.3) };
  if (t >= S.trump) return { rot: 0.2 * (t - TOP_PASS), riders: t >= S.weekend ? 1 : 0.5 };
  return { rot: 0.3, riders: 0.5 };
}
/** The stage's lights come on for Trump, its first use, and stay on through the night. */
const stageOn = (t: number) => (t >= S.trump && t < S.gone ? T.switchOn(t, S.trump + 0.1) : 0);

/** Ethereum's July traffic across the bay, as shown: its cars where they are at t. */
function ethCars(plan: Plan, t: number): { x: number; id: number }[] {
  return plan.eth.map((τ, id) => ({ x: ETH_REF + V * (t - τ), id }));
}
const ethShown = (t: number) => (t < S.election ? 1 - prog(t, ETH_OUT[0], ETH_OUT[1]) : 0);
/** A ramp's name board (post, board and name together) where a move carries it past the frame's edge: out with
 *  Ethereum's name on "The biggest crowd", before the camera leaves for the stage; up as the pull-out from Trump lands,
 *  EXCHANGES already well inside the frame; EXCHANGES out as the camera starts down onto the road, before it nears the
 *  edge. world.ts hides a board the frame still cuts, so none ever shows cut. */
const BOARDS_IN = [PULL[1] - 0.25, PULL[1] + 0.05] as const;
const EXCHANGES_OUT = [S.held + 0.05, S.held + 0.35] as const;
function boardShown(ri: number, t: number): number {
  if (t < S.election) return ethShown(t);
  if (t >= S.trump && t < S.weekend) return easeInOut(prog(t, BOARDS_IN[0], BOARDS_IN[1]));
  if (ri === 0 && t >= S.held && t < S.gone) return 1 - prog(t, EXCHANGES_OUT[0], EXCHANGES_OUT[1]);
  return 1;
}

function drawWorld(g: G, plan: Plan, t: number, s: Coast, sh: Shot): void {
  const [x0, x1] = viewX(sh);
  const frame: Wd.Frame = { x0: sh.focus.x - W / 2 / sh.zoom, x1: sh.focus.x + W / 2 / sh.zoom, y0: sh.focus.y - H / 2 / sh.zoom, y1: sh.focus.y + H / 2 / sh.zoom, zoom: sh.zoom };
  const litter = t >= S.gone ? 1 : 0;
  Wd.drawSky(g, s, t, x0, x1);
  Wd.drawSea(g, s, x0, x1);
  Wd.drawFarShore(g, s, x0, x1);
  if (t < S.election) Wd.drawFarRoad(g, s, x0, x1, ethShown(t), ethCars(plan, t));
  else Wd.drawFarRoad(g, s, x0, x1, 0, []);
  if (t >= FIREWORK && t < FIREWORK + 5) Wd.drawFirework(g, t, FIREWORK, WHEEL.x, Wd.PIER.water, BURST_Y, '$293', 112);
  Wd.drawPier(g, s, t, x0, x1);
  Wd.drawWheel(g, s, t, wheelAt(t));
  Wd.drawStage(g, s, t, stageOn(t));
  trump(g, t);
  gull(g, t, s);
  Wd.drawBeach(g, s, t, x0, x1, litter);
  Wd.drawTown(g, s, x0, x1);
  Wd.drawPromenade(g, s, x0, x1);
  if (litter > 0) for (const b of PROM_LITTER) if (b.x > x0 - 10 && b.x < x1 + 10) litterBit(g, s, b.x, b.y, b.kind, b.rot);
  const lamps = prog(s.lit, 0.4, 0.8);
  for (const x of Wd.PROM_LAMPS) Wd.drawPromLamp(g, s, x, lamps);
  Wd.drawStall(g, s);
  for (const r of RAMPS) Wd.drawRamp(g, s, r);
  Wd.drawSeaWall(g, s, x0, x1);
  Wd.drawCoastRoad(g, s, x0, x1);
  if (t >= ONCE_CUT) Wd.drawBay(g, s, BAY[0], BAY[1]);
  const seg = segAt(plan, t);
  const ramps = seg ? rampItems(g, seg, t, s) : { upper: [], lower: [] };
  for (const it of ramps.upper) it.draw();
  for (const r of RAMPS) crestBush(g, s, r);
  for (const [ri, r] of RAMPS.entries()) {
    const gate = gateAt(seg, ri, t);
    Wd.drawGate(g, s, r, t, gate.open, gate.stuck, frame, boardShown(ri, t));
  }
  if (seg) drawTraffic(g, seg, t, s, [x0, x1], ramps.lower);
  Wd.drawLawn(g, s, x0, x1);
}

// --- The news, the names and the date --------------------------------------------------------------------------------------

/** Coinbase's alert: a gate booth with its arm down and its red light on. */
function gateAvatar(g: G, cx: number, cy: number, r: number): void {
  g.fillStyle = '#e9e4f0';
  g.fillRect(cx - r * 0.62, cy - r * 0.3, r * 0.52, r * 0.86);
  g.fillStyle = '#9fc3ea';
  g.fillRect(cx - r * 0.54, cy - r * 0.18, r * 0.36, r * 0.24);
  g.fillStyle = '#c3bccf';
  g.fillRect(cx - r * 0.68, cy - r * 0.4, r * 0.64, r * 0.12);
  g.fillStyle = '#fff3e6';
  g.fillRect(cx - r * 0.1, cy + r * 0.12, r * 0.95, r * 0.16);
  g.fillStyle = '#e8394d';
  for (let k = 0; k < 3; k++) g.fillRect(cx + r * (0.02 + k * 0.3), cy + r * 0.12, r * 0.15, r * 0.16);
  T.drawGlow(g, '#ff4d5e', cx - r * 0.36, cy - r * 0.56, r * 0.7, 0.9);
  g.fillStyle = '#ff4d5e';
  g.beginPath();
  g.arc(cx - r * 0.36, cy - r * 0.56, r * 0.12, 0, Math.PI * 2);
  g.fill();
}
/** One alert, which states the mechanism and leaves "never stopped" to the voice: from "buckled" through "stopped". */
const NOTICES: Notice[] = [
  { at: B.buckled, until: B.stopped + 0.5, title: 'Coinbase delays Solana transfers', body: 'On its own systems', date: T.fmtDate(NEWS.strain), avatar: gateAvatar },
];

/** A road's name on a board, as the on-ramps' are: cream on navy, centred at (x, y). */
function roadBoard(g: G, text: string, p: Pt, a: number): void {
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  setFont(g, 28, 800, 1);
  const w = g.measureText(text).width + 30;
  g.fillStyle = '#1f3a6e';
  g.beginPath();
  g.roundRect(p.x - w / 2, p.y - 22, w, 44, 8);
  g.fill();
  g.strokeStyle = T.withAlpha('#ffffff', 0.8);
  g.lineWidth = 2;
  g.beginPath();
  g.roundRect(p.x - w / 2 + 4, p.y - 18, w - 8, 36, 5);
  g.stroke();
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, p.x, p.y + 1);
  g.restore();
}
function nameTag(g: G, name: string, role: string, x: number, y: number, a: number, align: CanvasTextAlign): void {
  if (a <= 0.01) return;
  T.drawLabel(g, name, x, y, 26, a, '#fff6e6', align, 800);
  T.drawLabel(g, role, x, y + 28, 22, a * 0.9, '#f3e6c8', align, 600);
}
/** Ethereum's road named across the bay while it's shown; Trump's name while he acts, left of the stage's shell, over
 *  the night sea. */
function labels(g: G, t: number, sh: Shot): void {
  if (t < S.election) roadBoard(g, 'ETHEREUM', toScreen(sh, 470, 338), ethShown(t));
  if (t >= S.trump && t < S.weekend) {
    const a = easeOut(prog(t, S.trump + 0.4, S.trump + 0.8)) * (1 - prog(t, B.launched + 0.1, B.launched + 0.4));
    nameTag(g, 'Donald Trump', 'president-elect', 360, 300, a, 'right');
  }
}

function chip(t: number): { text: string; a: number } | null {
  if (t < OPENER_END || t >= TITLE_AT) return null;
  const a = easeOut(prog(t, OPENER_END, OPENER_END + 0.5)) * (1 - prog(t, TITLE_AT - 0.3, TITLE_AT));
  let text = CHIPS[0][1];
  for (const [from, label] of CHIPS) if (t >= from) text = label;
  return { text, a };
}

// --- The end card ----------------------------------------------------------------------------------------------------------

const END_SKY = Wd.coastAt(LIGHT.night);
/** Under the title: one promenade lamp, lit, which goes out at the end. */
function endCardStage(g: G, t: number): void {
  const a = easeOut(prog(t, TITLE_AT + 0.8, TITLE_AT + 1.4));
  if (a <= 0.01) return;
  const on = T.switchOn(t, TITLE_AT + 1.0) * (t < LIGHTS_OUT ? 1 : t < LIGHTS_OUT + 0.08 ? 0.4 : 0);
  g.save();
  g.globalAlpha *= a;
  g.translate(640, 590);
  g.scale(1.5, 1.5);
  g.translate(-640, -(ROAD.rail - 6));
  Wd.drawPromLamp(g, END_SKY, 640, on);
  g.restore();
}

// --- The frame -------------------------------------------------------------------------------------------------------------

export function drawFrame(g: G, plan: Plan, t: number, state: FrameState): void {
  const sh = shotAt(t);
  const s = lightAt(t);
  withShot(g, sh, () => drawWorld(g, plan, t, s, sh));
  T.drawVignette(g);
  T.drawHud();
  labels(g, t, sh);
  // The series map opens the film, pushing in on this episode's stretch of the road as the hook comes up under it.
  if (t < OPENER_END) {
    const oa = 1 - prog(t, OPENER_END - 0.6, OPENER_END);
    drawOpener(g, t, 4, oa);
    g.save();
    g.globalAlpha = oa;
    T.drawVignette(g);
    g.restore();
  }
  drawNotices(g, NOTICES, t);
  const c = chip(t);
  if (c && c.a > 0.01) T.drawLabel(g, c.text, 52, 88, 22, c.a * 0.85, '#fff6e6', 'left', 800);
  // A cut to the end card.
  T.veil(g, t >= TITLE_AT ? 1 : 0);
  endCardStage(g, t);
  T.drawEndCard(g, t, TITLE_AT, 'THE TOP', `Next · Ep ${NEXT.number}: ${NEXT.title}`, `Data: CoinGecko, DeFiLlama · News: Cointelegraph, CryptoSlate, The Block, Decrypt, Solana Status`);
  T.drawCaption(g, CAPTIONS, t, CUTS);
  T.drawSeriesMark(g, 'SOLANA STORIES · EP 4', easeOut(prog(t, OPENER_END, OPENER_END + 0.6)) * (1 - prog(t, TITLE_AT, TITLE_AT + 0.6)));
  drawGrain(g, t, state, W, H);
}

// --- Sound ------------------------------------------------------------------------------------------------------------

const P = { F2: 87.31, G2: 98.0, Bb2: 116.54, C3: 130.81, D3: 146.83, Eb3: 155.56, F3: 174.61, G3: 196.0, A3: 220.0, Bb3: 233.08, C4: 261.63, D4: 293.66, Eb4: 311.13, F4: 349.23, G4: 392.0 };
export const BPM = 112;
const EIGHTH = 60 / BPM / 2;
/** B-flat major, a chord a scene: July (Bb), the election (Eb), the coin (F), the weekend (Bb), the on-ramps (Gm), the
 *  road (Bb/D), dawn (Cm), the title (Ebmaj7). */
export const CHORDS: readonly (readonly number[])[] = [
  [P.Bb2, P.F3, P.Bb3, P.D4],
  [P.Eb3, P.Bb3, P.Eb4, P.G4],
  [P.F2, P.C3, P.F3, P.A3],
  [P.Bb2, P.F3, P.D4, P.F4],
  [P.G2, P.D3, P.Bb3, P.D4],
  [P.D3, P.F3, P.Bb3, P.D4],
  [P.C3, P.G3, P.C4, P.Eb4],
  [P.Eb3, P.Bb3, P.D4, P.G4],
];
/** The marimba a scene: the summer's groove, the autumn, thinner for the coin, full for the festival, none under the
 *  buckling on-ramps (bass and hats), full again under the road, and a lone marimba at dawn. */
export const DENSITY = [0.55, 0.5, 0.35, 0.65, 0, 0.65, 0.18, 0.25];
/** From dawn the film strikes the marimba itself (dawnMarimba), dry and short, so the engine's plucks (a longer, softer
 *  mallet that reads as a piano when sparse) rest there. */
const DAWN = SCENES.findIndex(([id]) => id === 'gone');
export const ENGINE_DENSITY = DENSITY.map((d, i) => (i < DAWN ? d : 0));
export const STOPS: readonly { at: number; until: number }[] = [];
/** The bass pulse: the summer's groove, thickening through the autumn, driving the festival from the launch, down to
 *  bass and hats under the buckling on-ramps and back full under the road, fading out under dawn's first phrase, and
 *  back low (the brass) as the suits arrive. */
const PULSE_FROM: Keys = [
  [0, 0.35],
  [B.election, 0.55],
  [S.trump, 0.3],
  [B.launched, 0.7],
  [S.weekend, 0.85],
  [S.ramps, 0.4],
  [S.held, 0.85],
  [APRIL, 0.25],
  [TITLE_AT, 0],
];
const PULSE_FADE = [S.gone, S.gone + 1.2] as const;
export const PULSE = (t: number): number => {
  let v = 0;
  for (const [from, level] of PULSE_FROM) if (t >= from) v = level;
  return t >= PULSE_FADE[0] && t < APRIL ? v * (1 - prog(t, PULSE_FADE[0], PULSE_FADE[1])) : v;
};

export function buildCues(plan: Plan): Cue[] {
  const c: Cue[] = [];
  const cue = (t: number, kind: Cue['kind'], level = 1, note = 0) => c.push({ t, kind, level, note });
  // The map opens the film.
  cue(0.1, 'shimmer', 0.35);
  cue(1.1, 'chime', 0.35, 0);
  // July and November: each gate's arm while the ramps are in shot (the date changes on the cut, like every other).
  const seen = (tt: number) => (tt > OPENER_END - 0.4 && tt < TO_STAGE[0] + 0.3) || (tt > S.election && tt < S.trump);
  const july = plan.segs.find((sg) => sg.kind === 'july');
  for (const list of july?.ramps ?? []) for (const rc of list) if (seen(rc.tg)) cue(rc.tg - 0.2, 'click', 0.16);
  cue(S.election, 'whoosh', 0.2);
  // January: the stage's lights, the coin, the pour.
  cue(S.trump + 0.1, 'click', 0.4);
  cue(S.trump + 0.12, 'shimmer', 0.25);
  cue(B.launched, 'pop', 0.45, 5);
  cue(POUR + 0.1, 'riser', 0.25, 10);
  [0.9, 1.3, 1.7].forEach((d, k) => cue(POUR + d, 'horn', 0.22, k));
  // The weekend: the cut, the firework and its burst.
  cue(S.weekend, 'whoosh', 0.3);
  cue(FIREWORK, 'riser', 0.3, 11);
  cue(FIREWORK + 1.1, 'boom', 0.45);
  cue(FIREWORK + 1.15, 'shimmer', 0.45);
  // The on-ramps buckle; hats on the eighths from the thinning to dawn.
  cue(BUCKLE, 'boom', 0.35);
  for (let k = Math.ceil(S.ramps / EIGHTH); k * EIGHTH < S.gone; k++) cue(k * EIGHTH, 'tick', 0.1, 7);
  // Dawn: the gull lands.
  cue(S.gone, 'whoosh', 0.2);
  cue(GULL.fly[1], 'pop', 0.18, 2);
  // The top car; the lead sedan's door.
  cue(TOP_CUT, 'shimmer', 0.3);
  cue(DOOR[0], 'click', 0.2);
  // The alert, a soft ping.
  for (const n of NOTICES) cue(n.at, 'tick', 0.3, 4);
  // The title, and the lamp on and off.
  cue(TITLE_AT, 'shimmer', 0.6);
  cue(TITLE_AT + 0.2, 'chime', 0.8, 0);
  cue(TITLE_AT + 1.0, 'click', 0.6);
  cue(LIGHTS_OUT, 'click', 0.5);
  return c.sort((a, b) => a.t - b.t);
}

/** Dawn's lone marimba: from "The crowd did" the engine's seeded notes for those scenes (the same grid, density and
 *  chord, so the same tune), struck as marimba bars, ducked under the voice as the engine's bed is. */
const MARIMBA_DUCK = 0.38;
export function dawnMarimba(): (audio: FilmAudio, prevT: number, nextT: number) => void {
  const outs = new WeakMap<AudioSession, GainNode>();
  const speech: [number, number][] = [];
  for (const l of N.lines) {
    const last = speech[speech.length - 1];
    if (last && l.start - last[1] < 1.1) last[1] = l.end;
    else speech.push([l.start, l.end]);
  }
  const speaking = (t: number) => speech.some(([a, b]) => t >= a - 0.2 && t <= b + 0.25);
  const actAt = (t: number) => {
    let a = 0;
    for (let i = 0; i < ACTS.length; i++) if (t >= ACTS[i].start) a = i;
    return a;
  };
  return (audio, prevT, nextT) => {
    const s = audio.session;
    if (!s || nextT < ACTS[DAWN].start) return;
    let out = outs.get(s);
    if (!out) {
      out = audio.ctx.createGain();
      out.gain.value = speaking(Math.max(0, prevT)) ? MARIMBA_DUCK : 1;
      out.connect(s.out);
      outs.set(s, out);
    }
    for (const [a, b] of speech) {
      if (a - 0.2 >= prevT && a - 0.2 < nextT) out.gain.setTargetAtTime(MARIMBA_DUCK, s.at(a - 0.2), 0.08);
      if (b + 0.25 >= prevT && b + 0.25 < nextT) out.gain.setTargetAtTime(1, s.at(b + 0.25), 0.35);
    }
    for (let k = Math.ceil(prevT / EIGHTH); k * EIGHTH < nextT; k++) {
      const t = k * EIGHTH;
      const a = actAt(t);
      if (a < DAWN) continue;
      const strong = k % 4 === 0;
      if (hash(k * 13.7) > DENSITY[a] * (strong ? 1 : 0.55)) continue;
      const chord = CHORDS[a];
      const f = chord[Math.floor(hash(k * 3.3) * chord.length)] * (hash(k * 7.1) < 0.6 ? 2 : 4);
      marimba(audio, out, s.at(t), f, strong ? 0.06 : 0.038);
    }
  };
}
/** A marimba bar, as the film's 'tick' cue strikes one: a short fundamental (the low bars ring longer), the bar's tuned
 *  overtone near two octaves up, and the mallet's knock. */
function marimba(audio: FilmAudio, out: AudioNode, at: number, f: number, peak: number): void {
  audio.tone(out, f, at, peak, clamp(0.3 + 110 / f, 0.35, 0.75));
  audio.tone(out, f * 3.93, at, peak * 0.23, 0.12);
  audio.burst(out, at, 0.02, peak * 0.5, 2800, 1.2, undefined, hash(at * 37.1));
}
