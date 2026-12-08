// Solana Stories Ep 1, The Fastest Road: the narrated film.
//
// One idea: Solana was built as a road with a clock in it, so its cars never wait at a gate. Its first five years are
// that road opening, filling up, stopping and holding on. Its world (world.ts) is the California coast the road was
// named after, seen from the beach: a 4 a.m. kitchen, a pre-dawn sketch, a boomtown at noon, a storm and a night.
//
// Every number is from the live story (story.ts): SOL's daily market cap draws the gold line from its first day to the
// end of November 2022, and the hook's peak, the record after the 2021 halt and FTX's week are checked against it. The
// news comes as dated phone alerts. The film is cut to its narration (narration.ts, from tools/narrate). Real people
// are cartoons, named on screen for what they publicly did: Anatoly Yakovenko designed the road, and Sam Bankman-Fried
// cheered it on while his companies held over $1B of SOL.
//
// The road runs on its own clock (road time). It stops dead in the 2021 halt and stutters three times in 2022: road
// time stands still while film time runs on, so the cars, the stamp, the tower's hands, the sea, the clouds and the
// rain all freeze where they are.

import { drawGrain } from '../../engine/assets.ts';
import { clamp, easeBack, easeInOut, easeOut, hash, lerp, prog } from '../../engine/kit.ts';
import { line } from '../../engine/narrated.ts';
import type { Cue } from '../../engine/score.ts';
import { STAGE_H as H, STAGE_W as W, type FilmAct, type FrameState } from '../../engine/types.ts';
import { EPISODES } from '../../episodes.ts';
import { drawNotices, type Notice } from '../../history/notice.ts';
import { drawOpener, drawSeriesMap, OPENER_END } from '../../history/opener.ts';
import { drawPerson, type PersonPose } from '../../history/people.ts';
import * as T from '../../history/toon.ts';
import * as Rd from '../rushHour/world.ts';
import { NARRATION as N } from './narration.ts';
import { DROP_DAYS, NEWS, STORY_END, type Story } from './story.ts';
import * as Wd from './world.ts';

type G = CanvasRenderingContext2D;
type Pt = T.Pt;
type Coast = Wd.Coast;
const { ROAD, GROUND, TOWER, PLAQUE, BOOTH, FTX, KIOSKS, LIGHT, STAMP_X } = Wd;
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

const SCENES = [
  ['hook', 'Worth $77 billion'],
  ['idea', 'Four in the morning'],
  ['road', 'The gate'],
  ['clock', 'A clock in the road'],
  ['name', 'Solana Beach'],
  ['open', 'Beta'],
  ['traffic', 'The traffic came'],
  ['stall', 'Stopped dead'],
  ['record', 'A record anyway'],
  ['storm', '2022'],
  ['fan', 'The loudest fan'],
  ['fall', 'FTX'],
  ['turn', 'Still ticking'],
  ['week', 'This week'],
  ['title', 'The people who stayed'],
] as const;
type SceneId = (typeof SCENES)[number][0];
/** A scene opens this long before its line. */
const LEAD = 0.45;

/** A second past the voice track (whose tail is silence), so the keepers hold the frame before the title. */
export const DURATION = N.duration + 1;
export const ACTS: FilmAct[] = SCENES.map(([id, title], i) => ({ start: i === 0 ? 0 : at(id) - LEAD, title }));
const S = Object.fromEntries(SCENES.map(([id], i) => [id, ACTS[i].start])) as Record<SceneId, number>;
const CAPTIONS = N.lines.flatMap((l) => l.chunks);
const TITLE_AT = done('title') + 2.4;
/** The lamp on the end card clicks off here; the clock ticks on into the dark. */
const LIGHTS_OUT = DURATION - 1.4;
const NEXT = EPISODES.find((e) => e.number === 2)!;

/** The beats, each on the words it belongs to. */
const B = {
  hook: at('hook'),
  idea: at('idea'),
  coffees: said('idea', 'after two'),
  wait: said('road', 'They wait'),
  guards: said('road', 'the guards'),
  agree: said('road', 'to agree'),
  toly: at('clock'),
  build: said('clock', 'build'),
  stamp: said('clock', 'Stamp'),
  open: said('clock', 'and the gate'),
  called: at('name'),
  opened: at('open'),
  beta: said('open', 'under'),
  coin: said('open', 'Its coin'),
  gold: said('open', 'and the gold'),
  worth: said('open', 'what'),
  traffic: at('traffic'),
  dollars: said('traffic', 'digital'),
  apps: said('traffic', 'trading'),
  trip: said('traffic', 'each trip'),
  cent: said('traffic', 'of a cent'),
  bots: at('stall'),
  promised: said('stall', 'The road'),
  dead: said('stall', 'stopped'),
  hit: said('record', 'the gold'),
  y2022: at('storm'),
  three: said('storm', 'the road'),
  kidding: said('storm', 'The little'),
  sbf: said('fan', 'was Sam'),
  companies: said('fan', 'His companies'),
  fourDays: at('drop'),
  comeback: said('week', 'a comeback'),
  rush: said('week', 'rush'),
  wall: said('week', 'Wall'),
  question: said('week', 'and one'),
  built: at('title'),
  stayed: said('title', 'take'),
};

/** The hook's boomtown traffic, px a second: fast, with room between the cars, like the boom later on. */
const HOOK_SPEED = 430;
/** "Solana grew to be worth $77 billion": the line tops out on "77", 1.76 s into the line (Whisper's word times). */
const PEAK_AT = B.hook + 1.76;
/** The hook rewinds and dips to dark, and the kitchen comes up out of it. */
const REWIND = [7.55, 7.95] as const;
const KITCHEN_UP = 8.35;
/** PROOF OF HISTORY unrolls across the tower as it's named, and rolls up again while the beach is on: like the gold
 *  line, the words are up only while the voice says them. */
const BANNER = (t: number) => prog(t, 37.62, 38.3) * (1 - prog(t, WHIP_OUT[1], WHIP_OUT[1] + 0.4));
/** The lamp over the table clicks on as "idea" is said. */
const LAMP_ON = 9.95;
/** Into the notebook: the page fills the frame, and the world's road comes up under its sketch. */
const DIVE = [14.25, 15.1] as const;
/** A whip pan to Solana Beach and back. */
const WHIP_OUT = [39.08, 39.43] as const;
const WHIP_BACK = [43.2, 43.55] as const;
/** The ribbon is cut on "opened". The road's traffic starts out of shot just before, so its first car rolls into the
 *  shot as the ribbon falls and reaches the ribbon's place after it has gone. */
const SNIP = 44.5;
const MAIN_T0 = 43.0;
/** The BETA plaque comes down on "sign"; the coin goes into the toll booth's slot once "pays the tolls" is said. */
const PLAQUE_DOWN = 46.85;
const COIN = { pop: B.coin + 0.25, fly: 51.3, slot: 52.15 } as const;
/** A trip's toll, a crumb of SOL flicked from a passing car's window into the booth's slot as "a fraction" is said, in
 *  a close-up of the booth's front that cuts in on "each trip" and out once "cent" is said. */
const CRUMB = { fly: B.trip + 0.55, slot: B.trip + 0.95 } as const;
const TOLL_CUT = [B.trip, B.cent + 0.15] as const;
/** FTX's building cracks on "FTX" and goes over on "collapsed" (Whisper's word times: 96.28 and 97.16): it leans out
 *  and sinks behind the bluff, its founder and his sacks of SOL with it, and the sea throws up spray as it hits. The
 *  frame holds on the empty cliff, the dark clock beside it, and FTX's week falls in its sky. */
const FTX_CRACK = [96.3, 97.1] as const;
const FTX_FALL = 97.2;
const FTX_SINK = 1.1;
const IMPACT = FTX_FALL + 0.85;
/** The gold line comes up over the empty cliff as "In four days" begins: only FTX's week, falling where the building
 *  stood. */
const DROP_IN = [at('drop'), at('drop') + 0.7] as const;
/** A cut in on the clock as "But the clock kept ticking" begins. */
const TURN_CUT = at('turn') - 0.15;
/** The road is out of shot from FTX's fall to that cut, except that the drop's tilt would catch the booth's roof and
 *  the cars' in the caption band: none of the road is drawn then. */
const ROADLESS = [at('fall') + 0.1, TURN_CUT] as const;
/** The tower's clock, dark through the night after FTX, clicks on gold like the kitchen lamp as "kept" is said
 *  (Whisper: 105.02), and stays lit to the end. */
const TICKING = 105.0;
/** A keeper stands on a ledge beside the clock from the cut on "But", dark until its light finds them; their own lamp
 *  clicks on once it has. */
const KEEPER_LAMP = TICKING + 0.55;
/** The series map looks ahead to the week, its finale's question mark popping once "and one question" is said; then a
 *  dip to the plaque in close-up. */
const WEEK_IN = [107.4, 107.9] as const;
const MAP_Q = phrase('week', 'and one').end + 0.05;
const PLAQUE_CU = 114.1;

// --- Road time -------------------------------------------------------------------------------------------------------

/** When the road stands still, in film time. Each starts just after a beat, so the stamp freezes on its way down, and
 *  lasts whole beats. The halt holds through "stopped dead for seventeen hours" and a breath after it; the road is moving
 *  again before "Weeks later". */
const FREEZES: readonly (readonly [number, number])[] = [
  [69.05, 73.05],
  [80.55, 81.05],
  [81.55, 82.05],
  [82.55, 83.05],
];
const STALL = FREEZES[0];
const STUTTERS = FREEZES.slice(1);
const tau = (t: number) => FREEZES.reduce((r, [a, b]) => r - clamp(t - a, 0, b - a), t);
function untau(r: number): number {
  let t = r;
  for (const [a, b] of FREEZES) if (t >= a) t += b - a;
  return t;
}
const frozen = (t: number) => FREEZES.some(([a, b]) => t >= a && t < b);
/** The stamp and the tower's clock beat every half second of road time, from the first stamp, which lands on "car" in
 *  "Stamp every car with the time". */
const BEAT = 0.5;
const FIRST_STAMP = 33.0;
/** Once the tower has landed, its arm slides out over the road with the stamp on its end. */
const ARM_OUT = [31.75, 32.3] as const;
/** The stamp gives the two cars at the front their times in turn: the far lane's, which got to the gate first, then,
 *  sliding back along the arm, the near lane's, three quarters of a car behind it. Each time shows once the stamp is
 *  back up off its roof. The stamp slides home as the gate lifts. */
const FRONT = [
  { lane: 0, at: FIRST_STAMP, label: '4:00:00', dy: -9 },
  { lane: 1, at: FIRST_STAMP + BEAT, label: '4:00:01', dy: 10 },
] as const;
const SHOW = 0.2;
/** The camera cuts in on the stamp as "Stamp" is said, and pulls back out for "and the gate can stay open". */
const STAMP_CUT = B.stamp - 0.15;
const PULL = [B.open - 0.1, B.open + 0.85] as const;
/** Back in the wide shot, the guards have their answers: a tick each. */
const OK_AT = PULL[0] + 0.6;
/** The gate's arm lifts on "open" (Whisper: 35.92). */
const GATE_UP = [35.8, 36.2] as const;
/** The gate shot holds while the first cars roll through, until a cut up to the tower just before "Proof". */
const CALL_CUT = 37.55;
const BEAT0 = Math.round(tau(FIRST_STAMP) / BEAT);
/** Film times of the road's beats. */
const BEATS: number[] = [];
for (let n = BEAT0; untau(n * BEAT) < DURATION + 0.5; n++) BEATS.push(untau(n * BEAT));
/** The road's beat at or before t, as an index into BEATS, and how far past it the road is, in road seconds. */
function beatAt(t: number): { i: number; since: number } {
  const r = tau(t);
  const n = Math.floor(r / BEAT + 1e-9);
  return n < BEAT0 ? { i: -1, since: 0 } : { i: n - BEAT0, since: r - n * BEAT };
}
/** The hook's beats, on its own clock, from 0.5 s. */
function hookBeat(ht: number): { i: number; since: number } {
  const n = Math.floor(ht / BEAT + 1e-9);
  return n < 1 ? { i: -1, since: 0 } : { i: n - 1, since: ht - n * BEAT };
}
const HOOK_BEATS = Array.from({ length: 15 }, (_, i) => (i + 1) * BEAT);

// --- Keys ----------------------------------------------------------------------------------------------------------

type Keys = readonly (readonly [number, number])[];
function keyed(keys: Keys, ease: (p: number) => number = easeInOut): (t: number) => number {
  for (let i = 1; i < keys.length; i++) if (keys[i][0] < keys[i - 1][0]) throw new Error(`Keys out of order at ${keys[i][0]}.`);
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      const [t1, v1] = keys[i];
      if (t < t1) {
        const [t0, v0] = keys[i - 1];
        return lerp(v0, v1, ease((t - t0) / (t1 - t0)));
      }
    }
    return keys[keys.length - 1][1];
  };
}
const linear = (p: number) => p;

const DAY_MS = 86_400_000;
const dayMs = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const toDay = (ms: number) => new Date(Math.round(ms / DAY_MS) * DAY_MS);
const monthYear = (ms: number) => `${MONTHS[toDay(ms).getUTCMonth()]} ${toDay(ms).getUTCFullYear()}`;
const fmt = T.fmtDate;

/** The gold line's tip runs from FTX's last good day to four days later as "SOL lost 60%" is said. */
const DROP_FROM = said('drop', 'SOL');
const DROP_TO = DROP_FROM + 1.3;
/** USDC's alert is up until here, and the story's date holds on its day until it goes. */
const USDC_UNTIL = B.dollars + 2.2;
/** The cartoon apes' shop pops up on "apes", on the story's date of Solana's first big ape collection. */
const APES_AT = B.apps + 1.75;
/** The story's date from the opening on, which the corner chip and the gold line's tip follow. It holds through each
 *  stop: no day passes on a road that isn't moving. */
const DATE = keyed(
  [
    [S.open, dayMs(NEWS.mainnetBeta)],
    [B.gold, dayMs('2020-04-11')],
    [S.traffic, dayMs('2020-06-30')],
    [B.dollars, dayMs(NEWS.usdc)],
    [USDC_UNTIL, dayMs(NEWS.usdc)],
    [APES_AT, dayMs(NEWS.apes)],
    [done('traffic'), dayMs('2021-08-31')],
    [S.stall, dayMs('2021-09-01')],
    [B.dead, dayMs(NEWS.halt)],
    [STALL[1], dayMs(NEWS.halt)],
    [76.7, dayMs('2021-10-22')],
    [78.1, dayMs('2021-11-07')],
    [B.y2022, dayMs('2022-01-01')],
    [STUTTERS[0][0] - 0.05, dayMs(NEWS.halts2022[0])],
    [STUTTERS[0][1], dayMs(NEWS.halts2022[0])],
    [STUTTERS[1][0] - 0.05, dayMs(NEWS.halts2022[1])],
    [STUTTERS[1][1], dayMs(NEWS.halts2022[1])],
    [STUTTERS[2][0] - 0.05, dayMs(NEWS.halts2022[2])],
    [STUTTERS[2][1], dayMs(NEWS.halts2022[2])],
    [84.6, dayMs('2022-10-31')],
    [93.4, dayMs('2022-11-01')],
    [FTX_FALL, dayMs(DROP_DAYS[0])],
    [DROP_FROM, dayMs(DROP_DAYS[0])],
    [DROP_TO, dayMs(DROP_DAYS[1])],
    [103.9, dayMs(DROP_DAYS[1])],
    [106.8, dayMs(STORY_END)],
  ],
  linear,
);

/** The light in the world scenes (world.ts LIGHT): pre-dawn for the idea, dawn as the clock starts, morning for the
 *  opening, noon for the boom, the storm of 2022 and night for FTX's fall. */
const DAYLIGHT = keyed([
  [S.road, LIGHT.predawn],
  [B.build, LIGHT.predawn + 0.3],
  [FIRST_STAMP + 1, LIGHT.dawn],
  [WHIP_OUT[0], LIGHT.dawn + 0.3],
  [WHIP_BACK[1], LIGHT.morning - 0.3],
  [B.beta, LIGHT.morning],
  [B.gold, LIGHT.noon],
  [S.storm, LIGHT.noon],
  [B.three, LIGHT.storm],
  [S.fall, LIGHT.storm],
  [S.fall + 1.4, LIGHT.nightfall],
  [DURATION, LIGHT.nightfall],
]);
const stormAt = (t: number) => easeInOut(prog(t, S.storm + 0.1, S.storm + 1.3)) * (1 - easeInOut(prog(t, S.fall, S.fall + 1.3)));
const nightAt = (t: number) => prog(DAYLIGHT(t), LIGHT.storm + 0.3, LIGHT.nightfall);

/** How fast the road's cars drive, px a second (none while it stands still). In the boom they run fast with room
 *  between them, speed lines showing, so a busy road never reads as the gate's queue or the bots' jam: packed cars
 *  mean waiting. */
const SPEED = keyed([
  [MAIN_T0, 260],
  [S.traffic, 300],
  [B.apps, 430],
  [B.promised, 430],
  [STALL[0] - 0.05, 250],
  [STALL[1] + 0.9, 430],
  [B.y2022, 400],
  [B.three, 300],
  [S.fan, 280],
  [S.fall, 260],
  [S.turn, 240],
  [DURATION, 240],
]);
/** How far apart cars join the road, px, at the moment they join. The boom stays under 200, where cars stop being
 *  timed to the stamp's beats (one a second a lane would thin it out). */
const GAP = keyed([
  [MAIN_T0, 1000],
  [52, 700],
  [B.traffic, 320],
  [B.apps, 190],
  [62, 180],
  [S.stall, 180],
  [B.bots + 0.6, 88],
  [STALL[1], 88],
  [STALL[1] + 0.95, 180],
  [S.storm, 200],
  [S.fan, 240],
  [S.fall, 300],
  [S.turn, 360],
  [S.week, 480],
  // Busier again for the close, so cars keep rolling through the keepers' light while they hold.
  [S.title - 2, 300],
  [DURATION, 300],
]);
/** "So did the bots": the share of cars joining that are bots. */
const botShare = (e: number) => (e < B.bots ? 0 : e < STALL[1] ? 0.85 * easeOut(prog(e, B.bots, B.bots + 0.6)) : 0.04);

// --- The camera ----------------------------------------------------------------------------------------------------------
//
// Keys of zoom and focus, eased from one to the next. Two keys a hair apart are a cut.

interface Shot {
  zoom: number;
  focus: Pt;
}
const MID: Pt = { x: W / 2, y: H / 2 };
/** The plaque with the road under it, the road above the captions. */
const PLAQUE_AT: Pt = { x: PLAQUE.x, y: PLAQUE.y + 66 };
const ROOF_AT: Pt = { x: FTX.x - 40, y: 200 };
/** FTX's building big in the frame, the tower's clock still standing on the left, its founder clear of the alerts. */
const FALL_AT: Pt = { x: 990, y: 225 };
const FALL_Z = 1.9;
/** The camera tilts down to the bluff as "In four days" begins, so the week's line sits clear of the moon and the
 *  captions. */
const DROP_AT: Pt = { x: 1000, y: 300 };
/** The gold line in the sky with the road under it, above the captions. */
const VALUE: Pt = { x: 600, y: 345 };
const VALUE_Z = 1.08;
/** The road and the whole tower, with FTX out of shot to the right. */
const STORM_AT: Pt = { x: 540, y: 345 };
const CLOCK_AT: Pt = { x: TOWER.x, y: TOWER.face.y + 20 };
/** The whole machine in one shot: the clock, the stamp over the road, the gate, and the guards on the sand below the
 *  road, above the captions. */
const LOW: Pt = { x: 640, y: 455 };
/** The gate opening: the queue, the lifting arm, the stamp over the road and the three guards on the sand above the
 *  captions, close enough that the cars rolling through read, with the clock out of shot above. */
const GATE_OPEN: Pt = { x: 610, y: 530 };
/** The stamp up close as it gives the two cars at the front their times: the stamp, the cars and their times filling
 *  the frame, the arm running off to the tower and the shut gate beside them, the road above the captions. */
const STAMP_CU: Pt = { x: 620, y: 452 };
/** The coin and the booth's slot big in the frame, the road above the captions. */
const COIN_AT: Pt = { x: 752, y: 446 };
/** All three shops along the road and the road under the plaque, close enough that the shops read, the tower's foot in
 *  shot, low enough that an alert at the top covers only sky and sea. */
const SHOPS: Pt = { x: 520, y: 480 };
/** The closing shot: the BETA plaque over the booth, and the keepers close to the camera on either side of it, their
 *  lamps level with the road where its cars roll through, above the captions. */
const GATE_AT: Pt = { x: 730, y: 500 };
const CAM: readonly (readonly [number, number, Pt])[] = [
  // The road once the sketch has lifted off it, drifting down to the road and the sand.
  [S.road, 1, MID],
  [16.8, 1, MID],
  [B.wait - 0.3, 1.1, LOW],
  // "They wait at a gate": down and in on the gate and the guards on the sand, held while they phone each other.
  [B.wait + 0.7, 1.3, { x: 600, y: 506 }],
  [done('road') + 0.3, 1.3, { x: 600, y: 506 }],
  // Out for Anatoly; up for the tower as it rises, held while its arm reaches out; a cut in on the stamp as "Stamp" is
  // said, creeping closer while it gives the first car its time; then back out to the gate for "and the gate can stay
  // open": the guards have their answers, the gate lifts, and the queue rolls through, each car stamped as it passes.
  [B.toly + 0.6, 1.1, LOW],
  [B.build - 0.1, 1.1, LOW],
  [B.build + 1.1, 1, { x: 640, y: 410 }],
  [STAMP_CUT - 0.001, 1, { x: 640, y: 410 }],
  [STAMP_CUT, 2.5, STAMP_CU],
  [PULL[0], 2.6, STAMP_CU],
  [PULL[1], 1.5, GATE_OPEN],
  [CALL_CUT - 0.001, 1.5, GATE_OPEN],
  // "He called it Proof of History": a cut up to the tower as its banner unrolls, tight enough that the booth and the
  // raised gate stay out of shot under the captions (a tilt up dragged the guards and the gate's arm through them).
  // Cut back while the beach is on.
  [CALL_CUT, 1.85, { x: TOWER.x - 60, y: 195 }],
  [41, 1.95, { x: TOWER.x - 60, y: 195 }],
  // Cut in on the ribbon while the beach is on, so the whip lands on it; the plaque comes down into the same shot. Both
  // shots sit low enough that the clock is wholly out of shot above, under the alerts.
  [41.001, 1.45, { x: 740, y: 465 }],
  [PLAQUE_DOWN + 0.15, 1.45, { x: 740, y: 465 }],
  // In on the plaque; in again on the coin as it's named, close enough that it reads going into the booth's slot; then
  // out to the gold line.
  [PLAQUE_DOWN + 1.05, 1.6, { x: 700, y: 440 }],
  [B.coin - 0.15, 1.6, { x: 700, y: 440 }],
  [B.coin + 1.0, 2.3, COIN_AT],
  [B.gold - 0.25, 2.3, COIN_AT],
  [B.gold + 0.6, VALUE_Z, VALUE],
  [S.traffic - 0.1, VALUE_Z, VALUE],
  [S.traffic + 1.1, 1, MID],
  // A cut in on the shops as the trading apps and the cartoon apes pop up; back out to the road full of cheap trips;
  // then a cut back in as "So did the bots" is said, held through the jam and the stop.
  [B.apps - 0.001, 1, MID],
  [B.apps, 1.5, SHOPS],
  // "each trip costing a fraction of a cent" is its own close-up of the booth's slot (tollInsert); out of it, back on the
  // shops and out to the busy road.
  [TOLL_CUT[1], 1.5, SHOPS],
  [B.cent + 0.9, 1, MID],
  [B.bots - 0.001, 1, MID],
  [B.bots, 1.5, SHOPS],
  [at('record') - 0.2, 1.5, SHOPS],
  [B.hit + 0.6, VALUE_Z, VALUE],
  [S.storm + 0.3, VALUE_Z, VALUE],
  // 2022: across to the road and the whole tower, FTX out of shot, for the three stops, each freezing the frame. "The
  // little sign wasn't kidding": in on the plaque. Up and across to FTX's roof as its loudest fan is named, high enough
  // that the plaque is out of shot.
  [STUTTERS[0][0] - 0.25, 1.25, STORM_AT],
  [STUTTERS[2][1], 1.25, STORM_AT],
  [B.kidding + 0.8, 1.9, PLAQUE_AT],
  [S.fan - 0.1, 1.9, PLAQUE_AT],
  [S.fan + 1.0, 1.8, ROOF_AT],
  // "That November": in on the building, creeping closer since its founder was named, held still while it goes over,
  // and on the empty cliff after it while FTX's week falls in its sky.
  [at('fall') + 0.1, 1.95, ROOF_AT],
  [at('fall') + 1.6, FALL_Z, FALL_AT],
  [DROP_IN[0] - 0.2, FALL_Z, FALL_AT],
  [DROP_IN[1], FALL_Z, DROP_AT],
  // "But the clock kept ticking": a cut in on the clock and its keeper, lit once it's said, creeping closer until the
  // map.
  [TURN_CUT, FALL_Z, DROP_AT],
  [TURN_CUT + 0.001, 1.9, CLOCK_AT],
  [PLAQUE_CU - 0.001, 2.05, CLOCK_AT],
  // After the map: the plaque in close-up, easing back to the gate under it, where the keepers come up.
  [PLAQUE_CU, 2.3, PLAQUE_AT],
  [B.built, 2.3, PLAQUE_AT],
  [B.built + 2.4, 2.0, GATE_AT],
  [TITLE_AT, 2.05, GATE_AT],
];
for (let i = 1; i < CAM.length; i++) if (CAM[i][0] < CAM[i - 1][0]) throw new Error(`Camera keys out of order at ${CAM[i][0]}.`);

/** A jolt: a quick shake and punch-in as the tower lands, the road stops dead and FTX hits the sea. */
const JOLTS: readonly (readonly [number, number])[] = [
  [31.68, 4],
  [STALL[0], 7],
  [IMPACT, 9],
];

/** The world's beach runs on below the stage, so its shots may look this far past the stage's bottom edge: enough to
 *  lift people standing on the sand clear of the captions. */
const BELOW = 80;
/** A shot kept inside the stage (and `below` past its bottom), so the frame never shows past its edges. */
function framed(zoom: number, f: Pt, below = 0): Shot {
  const hw = W / 2 / zoom;
  const hh = H / 2 / zoom;
  return { zoom, focus: { x: clamp(f.x, hw, W - hw), y: clamp(f.y, hh, H + below - hh) } };
}

function shotAt(t: number): Shot {
  let i = 0;
  while (i < CAM.length - 1 && t >= CAM[i + 1][0]) i++;
  const [t0, z0, f0] = CAM[i];
  const next = CAM[i + 1];
  const e = next ? easeInOut(prog(t, t0, next[0])) : 0;
  let zoom = next ? lerp(z0, next[1], e) : z0;
  const f = next ? { x: lerp(f0.x, next[2].x, e), y: lerp(f0.y, next[2].y, e) } : f0;
  for (const [tj, amp] of JOLTS) {
    const u = t - tj;
    if (u < 0 || u > 0.45) continue;
    const k = (1 - u / 0.45) ** 2;
    zoom *= 1 + 0.035 * k;
    f.x += Math.sin(u * 70) * amp * k;
    f.y += Math.cos(u * 53) * amp * 0.6 * k;
  }
  return framed(zoom, f, BELOW);
}

function withShot(g: G, shot: Shot, draw: () => void): void {
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(shot.zoom, shot.zoom);
  g.translate(-shot.focus.x, -shot.focus.y);
  draw();
  g.restore();
}
const toScreen = (shot: Shot, p: Pt): Pt => ({ x: W / 2 + (p.x - shot.focus.x) * shot.zoom, y: H / 2 + (p.y - shot.focus.y) * shot.zoom });

// --- Traffic -----------------------------------------------------------------------------------------------------------
//
// A stream of cars per lane, all driving at the road's speed, so none ever closes on another. Each joins at the left
// edge `GAP` px behind the last; a car's x is how far the road has driven since it joined. In light traffic each car is
// timed to pass under the stamp on a beat of its own (lane 0 on even beats, lane 1 on odd), so every car is stamped.
// The first cars, in the idea, are a queue of their own: they drive up to the gate, wait, and roll off under the stamp.

const LANES = [
  { y: ROAD.far, s: 0.96 },
  { y: ROAD.near, s: 1.03 },
] as const;
/** Cars are kept this far past the frame's edges. */
const EDGE = 150;
const TICK = 1 / 120;
const BODIES = ['#ff7a5c', '#5fd3c0', '#ffc145', '#b59cff', '#6cc3ff', '#f3e6c8', '#ff9fb2'];
const DRIVERS = ['#ffc145', '#b59cff', '#5fd3c0', '#ff9f7a', '#8fd0ff'];
const bodyOf = (id: number) => (id === 0 ? '#ffc145' : BODIES[Math.floor(hash(id * 5.3 + 11) * BODIES.length)]);
const driverOf = (id: number) => DRIVERS[Math.floor(hash(id * 2.9 + 5) * DRIVERS.length)];
/** Where a car's roof is, by lane: where the stamp lands on it. */
const roofY = (lane: number) => LANES[lane].y - 42 * LANES[lane].s;

interface Entry {
  id: number;
  e: number;
  bot: boolean;
}
interface Stream {
  t0: number;
  /** How far the road has driven by each tick, px. */
  d: Float64Array;
  lanes: Entry[][];
}
interface CarNow {
  id: number;
  lane: number;
  x: number;
  v: number;
  brake: number;
  bot: boolean;
}

function sampleTab(tab: Float64Array, t0: number, t: number): number {
  const f = clamp((t - t0) / TICK, 0, tab.length - 1.001);
  const i = Math.floor(f);
  return lerp(tab[i], tab[i + 1], f - i);
}
const driven = (st: Stream, t: number) => sampleTab(st.d, st.t0, t);
/** The first moment the road has driven `v` px. */
function whenDriven(st: Stream, v: number): number {
  if (v <= st.d[0]) return st.t0;
  let lo = 1;
  let hi = st.d.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (st.d[mid] < v) lo = mid + 1;
    else hi = mid;
  }
  const a = st.d[lo - 1];
  const b = st.d[lo];
  return st.t0 + (lo - 1 + (b > a ? (v - a) / (b - a) : 0)) * TICK;
}

interface StreamSpec {
  t0: number;
  t1: number;
  speed: (t: number) => number;
  gap: (e: number) => number;
  bots: (e: number) => number;
  idBase: number;
  /** Time light traffic to the stamp's beats. */
  snap: boolean;
}
function buildStream(sp: StreamSpec): Stream {
  const n = Math.ceil((sp.t1 - sp.t0) / TICK) + 2;
  const d = new Float64Array(n);
  for (let i = 1; i < n; i++) d[i] = d[i - 1] + sp.speed(sp.t0 + (i - 0.5) * TICK) * TICK;
  const st: Stream = { t0: sp.t0, d, lanes: [[], []] };
  for (const L of [0, 1]) {
    let e = sp.t0 + L * 0.55;
    for (let k = 0; e < sp.t1 - 1; k++) {
      const fz = FREEZES.find(([a, b]) => e >= a && e < b);
      if (fz) e = fz[1];
      if (sp.snap && sp.gap(e) >= 200) {
        const pass = whenDriven(st, driven(st, e) + EDGE + STAMP_X);
        let nb = Math.ceil(tau(pass) / BEAT - 1e-6);
        if ((nb & 1) !== L) nb++;
        const tb = untau(nb * BEAT);
        if (tb < sp.t1 && driven(st, tb) >= EDGE + STAMP_X) e = whenDriven(st, driven(st, tb) - EDGE - STAMP_X);
      }
      const id = sp.idBase + k * 2 + L;
      st.lanes[L].push({ id, e, bot: hash(id * 3.71 + 0.5) < sp.bots(e) });
      e += (sp.gap(e) * (0.78 + 0.44 * hash(k * 7.13 + L * 0.37))) / Math.max(60, sp.speed(e));
    }
  }
  return st;
}

function streamCars(st: Stream, t: number, out: CarNow[][], v: number, brake: number): void {
  const dt = driven(st, t);
  for (const L of [0, 1])
    for (const en of st.lanes[L]) {
      if (en.e > t) break;
      const x = -EDGE + dt - driven(st, en.e);
      if (x <= W + EDGE) out[L].push({ id: en.id, lane: L, x, v, brake, bot: en.bot });
    }
}

/** The queue at the gate: car m of each lane drives up, brakes into its place behind the gate and waits. The two cars at
 *  the front are stamped where they wait; once the gate is up they roll off, and the rest pass under the stamp one a
 *  beat, far lane first, the last gone before the ribbon goes up. The near lane waits three quarters of a car back, so
 *  both front cars and their times show whole in the close-up. */
const Q = { front: 604, gap: 84, v: 300, brakeD: 110, t0: 16.9, every: 1.55, lag: 0.75, n: 5 } as const;
const ROLL = { v: 240, ramp: 0.6 } as const;
const queueSlot = (m: number, L: number) => Q.front - Q.gap * (m + 0.75 * L);
/** How far back along the arm the stamp slides, between the front cars' stamps and home again as the gate lifts. */
const SLIDE = STAMP_X - queueSlot(0, 1);
const slideAt = (t: number) =>
  SLIDE * (easeInOut(prog(t, FRONT[0].at + 0.26, FRONT[1].at - 0.04)) - easeInOut(prog(t, GATE_UP[0] + 0.2, GATE_UP[0] + 0.6)));
/** The first beat on which the far lane's second car can reach the stamp, once the front cars are away. */
const PASS0 = FIRST_STAMP + BEAT * Math.ceil((GATE_UP[1] + 0.75 - FIRST_STAMP) / BEAT - 1e-9);
/** When car m of lane L is stamped. */
const queueStamp = (m: number, L: number) => (m === 0 ? FRONT[L].at : PASS0 + BEAT * (2 * (m - 1) + L));
const queueRelease = (m: number, L: number) =>
  m === 0 ? GATE_UP[0] + 0.15 + 0.2 * L : queueStamp(m, L) - ROLL.ramp / 2 - (STAMP_X - queueSlot(m, L)) / ROLL.v;
/** How far a car moving off has rolled, how fast it goes, and how far through moving off it is: up to speed on a
 *  smoothstep over ROLL.ramp, so the distance is its integral. */
function rollOf(since: number): { d: number; v: number; off: number } {
  if (since <= 0) return { d: 0, v: 0, off: 0 };
  const u = Math.min(1, since / ROLL.ramp);
  const d = since < ROLL.ramp ? ROLL.v * ROLL.ramp * (u ** 3 - u ** 4 / 2) : ROLL.v * (since - ROLL.ramp / 2);
  return { d, v: ROLL.v * u * u * (3 - 2 * u), off: u };
}
function queueCar(m: number, L: number, t: number): { x: number; v: number; brake: number } | null {
  const q = queueSlot(m, L);
  const e = Q.t0 + Q.every * m + Q.lag * L;
  if (t < e) return null;
  const r = queueRelease(m, L);
  if (t >= r) {
    const rl = rollOf(t - r);
    return { x: q + rl.d, v: rl.v, brake: 1 - rl.off };
  }
  const brakeAt = e + Math.max(0, (q - Q.brakeD + EDGE) / Q.v);
  if (t < brakeAt) return { x: -EDGE + Q.v * (t - e), v: Q.v, brake: 0 };
  const u = Math.min(1, (t - brakeAt) / ((2 * Q.brakeD) / Q.v));
  return { x: q - Q.brakeD * (1 - u) ** 2, v: Q.v * (1 - u), brake: Math.min(1, u * 2) };
}
function queueCars(t: number, out: CarNow[][]): void {
  if (t < Q.t0 || t > MAIN_T0 + 2) return;
  for (let m = 0; m < Q.n; m++)
    for (const L of [0, 1]) {
      const c = queueCar(m, L, t);
      if (c && c.x > -EDGE && c.x < W + EDGE) out[L].push({ id: m * 2 + L, lane: L, x: c.x, v: c.v, brake: c.brake, bot: false });
    }
}

/** Brake lights as the road jams before the halt, and in each of 2022's stops. */
function brakeAt(t: number): number {
  const stall = prog(t, STALL[0] - 1.6, STALL[0] - 0.8) * (1 - prog(t, STALL[1], STALL[1] + 0.4));
  return Math.max(stall, STUTTERS.some(([a, b]) => t >= a && t < b) ? 1 : 0);
}

// --- The plan ----------------------------------------------------------------------------------------------------------

interface Target {
  lane: number;
  id: number;
}
export interface Plan {
  dataDate: string;
  story: Story;
  /** SOL's market cap a day, from its first day to the end of the story. */
  ms: Float64Array;
  usd: Float64Array;
  hookCars: Stream;
  cars: Stream;
  /** What the stamp comes down on at each beat: a car's lane and id, or lane -1 for the empty road. */
  stamps: Target[];
  hookStamps: Target[];
  /** The times stamped on the cars the close-up shows, when each shows, and how far it sits off the usual height. */
  pills: Map<number, { at: number; label: string; dy: number }>;
}

const NOBODY: Target = { lane: -1, id: -1 };
/** A beat on which the stamp stays up: while the queue is on the road it comes down only on a car. */
const HOLD: Target = { lane: -2, id: -1 };
/** The car under the stamp, the near lane's first. */
function under(cars: CarNow[][]): Target {
  for (const L of [1, 0]) for (const c of cars[L]) if (Math.abs(c.x - STAMP_X) < 26) return { lane: L, id: c.id };
  return NOBODY;
}

export function planFilm(story: Story): Plan {
  const ms = Float64Array.from(story.days, ([d]) => dayMs(d));
  const usd = Float64Array.from(story.days, ([, u]) => u);
  const hookCars = buildStream({ t0: -8, t1: 8.6, speed: () => HOOK_SPEED, gap: () => 180, bots: () => 0, idBase: 5000, snap: false });
  const cars = buildStream({ t0: MAIN_T0, t1: DURATION + 0.5, speed: (t) => (frozen(t) ? 0 : SPEED(t)), gap: GAP, bots: botShare, idBase: 1000, snap: true });
  const at = (st: Stream, t: number) => {
    const out: CarNow[][] = [[], []];
    streamCars(st, t, out, 0, 0);
    return out;
  };
  const stamps = BEATS.map((tb): Target => {
    if (tb < MAIN_T0) {
      for (let m = 0; m < Q.n; m++) for (const L of [0, 1]) if (Math.abs(queueStamp(m, L) - tb) < 1e-6) return { lane: L, id: m * 2 + L };
      return HOLD;
    }
    return under(at(cars, tb));
  });
  const hookStamps = HOOK_BEATS.map((tb) => under(at(hookCars, tb)));
  // The two cars stamped in close-up show the times they were given, the tower's on each beat, until the camera rises
  // to the banner. A front car's id is its lane.
  const pills = new Map(FRONT.map((f) => [f.lane as number, { at: f.at + SHOW, label: f.label, dy: f.dy as number }]));
  return { dataDate: story.dataDate, story, ms, usd, hookCars, cars, stamps, hookStamps, pills };
}

// --- The gold line ---------------------------------------------------------------------------------------------------
//
// SOL's market value, drawn as light across the sky behind the road; its tip follows the story's date. It is up only
// while the voice talks about it: the hook's $77 billion, "what it's all worth", the record after the halt, and the four
// days after FTX, when only FTX's week is drawn, in the sky over the empty cliff. The road and its people carry the rest.

/** The whole story's line, across the sky behind the road. */
const CHART = { x0: 110, x1: 800, base: 330, top: 110 } as const;
/** FTX's week, on its own scale (the week's high at `top`), low over the bluff where the building stood: it starts just
 *  above the bluff's edge, lead in by the two days before the high so it shows as a line rather than a dot, and falls
 *  past the edge as the building did. The 60% fall spans `top` to 40% of the way from `base`, which is where zero
 *  would be. */
const WEEK = {
  x0: 1040,
  x1: 1196,
  base: 457,
  top: 314,
  from: dayMs(DROP_DAYS[0]) - 2 * DAY_MS,
  to: dayMs(DROP_DAYS[1]) + DAY_MS,
} as const;
const LINE_GOLD = '#ffd98a';
interface ChartView {
  /** The tip's date. */
  tip: number;
  /** Only FTX's week, over the cliff. */
  week: boolean;
  alpha: number;
  hook: boolean;
}
function chartFrame(plan: Plan, week: boolean) {
  const box = week ? WEEK : CHART;
  const from = week ? WEEK.from : plan.ms[0];
  const to = week ? WEEK.to : plan.ms[plan.ms.length - 1];
  const hi = plan.ms.findIndex((m) => Math.abs(m - dayMs(DROP_DAYS[0])) < DAY_MS / 2);
  const max = week ? plan.usd[hi] : 80e9;
  return {
    box,
    /** World px per stroke px: the week is seen through a closer camera, so its strokes are thinner to look the same. */
    px: week ? VALUE_Z / FALL_Z : 1,
    x: (m: number) => lerp(box.x0, box.x1, (m - from) / (to - from)),
    y: (u: number) => box.base - (box.base - box.top) * (u / max),
    from,
  };
}

/** The tip flares as the voice names what the line is worth: the hook's $77 billion, "what it's all worth", and "the
 *  gold line hit a record". */
const FLARES = [PEAK_AT, B.gold + 0.3, B.worth, B.hit] as const;
/** When the line is first named it is only a stub low on the left of the sky, so a ring runs out from its tip each time
 *  it flares then, to show where to look. */
const RINGS = [B.gold + 0.3, B.worth] as const;
const flareAt = (t: number) =>
  Math.max(0, ...FLARES.map((a) => easeOut(prog(t, a - 0.05, a + 0.15)) * (1 - easeInOut(prog(t, a + 0.15, a + 1.1)))));

function drawChart(g: G, plan: Plan, v: ChartView, t: number): void {
  if (v.alpha <= 0.01) return;
  const { ms, usd } = plan;
  const fr = chartFrame(plan, v.week);
  const { box, px } = fr;
  const pts: Pt[] = [];
  let i = 0;
  while (i < ms.length - 1 && ms[i] < fr.from) i++;
  for (; i < ms.length && ms[i] <= v.tip; i++) pts.push({ x: fr.x(ms[i]), y: fr.y(usd[i]) });
  if (i < ms.length && i > 0 && v.tip > ms[i - 1]) {
    const f = (v.tip - ms[i - 1]) / (ms[i] - ms[i - 1]);
    pts.push({ x: fr.x(lerp(ms[i - 1], ms[i], f)), y: fr.y(lerp(usd[i - 1], usd[i], f)) });
  }
  g.save();
  g.globalAlpha *= v.alpha;
  g.beginPath();
  // Room on the left and below for the tip's glow while the line is a stub at the start; the right edge still stops it.
  g.rect(box.x0 - 110, box.top - 70, box.x1 - box.x0 + 124, box.base - box.top + 180);
  g.clip();
  if (pts.length > 0) {
    const tip = pts[pts.length - 1];
    const flare = v.week ? 0 : flareAt(t);
    if (pts.length > 1) {
      const path = new Path2D();
      pts.forEach((p, k) => (k ? path.lineTo(p.x, p.y) : path.moveTo(p.x, p.y)));
      g.lineJoin = 'round';
      g.lineCap = 'round';
      // A dark edge under the light, so it reads on a bright sky as well as a night one.
      g.strokeStyle = 'rgba(12, 10, 34, 0.42)';
      g.lineWidth = 9 * px;
      g.stroke(path);
      g.strokeStyle = LINE_GOLD;
      g.lineWidth = 4 * px;
      g.shadowColor = T.withAlpha(LINE_GOLD, 0.75);
      g.shadowBlur = 14;
      g.stroke(path);
      g.shadowBlur = 0;
    }
    T.drawGlow(g, LINE_GOLD, tip.x, tip.y, (30 + 40 * flare) * px, 0.8);
    // FTX's week keeps its tip gold, so over the night sea it can't be taken for a star.
    g.fillStyle = v.week ? T.GOLD_HI : '#fff6e0';
    g.beginPath();
    g.arc(tip.x, tip.y, 6.5 * px * (1 + 0.4 * flare), 0, TAU);
    g.fill();
  }
  g.restore();
  if (pts.length > 0 && !v.week && !v.hook) tipRings(g, pts[pts.length - 1], v.alpha, t);
  recordFlash(g, plan, v, t, fr);
}

/** The rings that run out from the tip as the line is first named, drawn over the chart's clip so they stay whole. */
function tipRings(g: G, tip: Pt, alpha: number, t: number): void {
  for (const r0 of RINGS) {
    const u = prog(t, r0 - 0.05, r0 + 0.85);
    if (u <= 0 || u >= 1) continue;
    // A dark edge under the gold, so the ring reads on the bright sky low over the sea.
    const r = 10 + 70 * easeOut(u);
    g.save();
    g.globalAlpha *= alpha;
    g.strokeStyle = `rgba(12, 10, 34, ${0.45 * (1 - u)})`;
    g.lineWidth = 7 * (1 - u) + 2;
    g.beginPath();
    g.arc(tip.x, tip.y, r, 0, TAU);
    g.stroke();
    g.strokeStyle = T.withAlpha(LINE_GOLD, 0.95 * (1 - u));
    g.lineWidth = 4 * (1 - u) + 1.2;
    g.stroke();
    g.restore();
  }
}

/** A flash where the record falls, as the tip reaches it. The line carries no words: the voice and its captions say
 *  what it shows. */
function recordFlash(g: G, plan: Plan, v: ChartView, t: number, fr: ReturnType<typeof chartFrame>): void {
  const a = v.hook || v.week || t < 76.7 ? 0 : 0.8 * (1 - prog(t, 76.7, 77.5)) * v.alpha;
  if (a <= 0.01) return;
  const st = plan.story;
  T.onHud(g, () => T.drawGlow(g, '#fff1c4', fr.x(dayMs(st.record.day)), fr.y(st.record.usd), 90, a));
}

// --- The world ---------------------------------------------------------------------------------------------------------

interface View {
  sky: Coast;
  storm: number;
  /** Road time, for whatever moves with the road. */
  rt: number;
  tower?: Wd.TowerLook;
  stamp?: { y: number; flash: number; x?: number };
  plaque: { drop: number; swing: number };
  booth: { light: number; arm?: number };
  kiosks: readonly number[];
  kioskGlow: number;
  ftx: Wd.FtxLook;
  /** Sam Bankman-Fried on FTX's roof, 0..1, waving, and flailing as it goes. */
  sbf: number;
  flail: number;
  sacks: readonly number[];
  broken: number;
  splash: number;
  chart?: ChartView;
  /** The keeper on the clock's ledge: how lit (0.3 dark, 1 lit) and their lamp, 0..1. */
  keeper?: { lit: number; lamp: number };
  cars: CarNow[][];
}

const STAMP_REST = 436;
const stampDown = (since: number) => (since < 0.06 ? (since / 0.06) ** 2 : since < 0.1 ? 1 : 1 - easeOut(clamp((since - 0.1) / 0.16)));
function stampOf(target: Target, since: number): { y: number; flash: number } {
  if (target === HOLD) return { y: STAMP_REST, flash: 0 };
  const y = target.lane < 0 ? 470 : roofY(target.lane);
  const flash = target.lane >= 0 && since >= 0.06 ? 1 - prog(since, 0.06, 0.3) : 0;
  return { y: lerp(STAMP_REST, y, stampDown(since)), flash };
}

/** The sacks of SOL landing on FTX's roof, a beat apart, as "over a billion dollars" is said: two side by side, far
 *  enough apart that neither hides the other's label, and one on top. */
const SACKS = [
  { dx: 8, at: B.companies + 0.1, up: 0 },
  { dx: 50, at: B.companies + 0.45, up: 0 },
  { dx: 29, at: B.companies + 0.8, up: 33 },
] as const;
const SACK_FALL = 0.45;
const KIOSK_AT = [B.dollars + 0.35, B.apps + 0.6, APES_AT];

function mainView(plan: Plan, t: number): View {
  const sky = Wd.coastAt(DAYLIGHT(t));
  const storm = stormAt(t);
  const rt = tau(t);
  const night = nightAt(t);
  const bt = beatAt(t);
  const ticks = Math.max(0, bt.i);
  const target = bt.i >= 0 ? (plan.stamps[bt.i] ?? NOBODY) : NOBODY;
  // Through the explainer, the clock's face punches out each time the stamp lands on a car.
  const pulse = t < B.called + 0.3 && target.lane >= 0 && bt.since >= 0.06 ? 1 - prog(bt.since, 0.06, 0.45) : 0;
  const arm = easeOut(prog(t, ARM_OUT[0], ARM_OUT[1]));
  const reach = slideAt(t);
  const tower: Wd.TowerLook | undefined =
    t < 29.9
      ? undefined
      : { rise: easeBack(prog(t, 29.9, 31.6)), hours: 4 + ticks / 3600, seconds: ticks % 60, night, glow: night * T.switchOn(t, TICKING), arm, reach, banner: BANNER(t), pulse, ledge: t >= TURN_CUT };
  // The stamp rides out on the arm's end, and comes down from the first beat.
  const stamp =
    t < ARM_OUT[0] ? undefined : { ...(bt.i >= 0 ? stampOf(target, bt.since) : { y: STAMP_REST, flash: 0 }), x: Wd.armEnd(arm) + STAMP_X - Wd.ARM.x0 - reach };
  const settle = t - (PLAQUE_DOWN + 0.4);
  const rattle = t - 84.6;
  const swing =
    0.03 * Math.sin(rt * 1.3 + 0.5) +
    (settle > 0 ? 0.14 * Math.sin(settle * 6) * Math.exp(-settle * 1.5) : 0) +
    storm * 0.08 * Math.sin(t * 3.1) +
    (rattle > 0 ? 0.2 * Math.sin(rattle * 11) * Math.exp(-rattle * 2.2) : 0);
  const toll = prog(t, COIN.slot, COIN.slot + 0.12) * (1 - prog(t, COIN.slot + 0.5, COIN.slot + 0.8));
  const cars: CarNow[][] = [[], []];
  queueCars(t, cars);
  if (t >= MAIN_T0) streamCars(plan.cars, t, cars, frozen(t) ? 0 : SPEED(t), brakeAt(t));
  return {
    sky,
    storm,
    rt,
    tower,
    stamp,
    plaque: { drop: prog(t, PLAQUE_DOWN, PLAQUE_DOWN + 0.45), swing },
    booth: { light: toll, arm: t < 41 ? easeInOut(prog(t, GATE_UP[0], GATE_UP[1])) : undefined },
    kiosks: KIOSK_AT.map((a) => prog(t, a, a + 0.45)),
    kioskGlow: night,
    ftx: { rise: prog(t, 56.56, 57.4), crack: prog(t, FTX_CRACK[0], FTX_CRACK[1]), fall: prog(t, FTX_FALL, FTX_FALL + FTX_SINK) ** 2 },
    sbf: prog(t, 57.5, 57.95),
    flail: easeOut(prog(t, FTX_FALL, FTX_FALL + 0.3)),
    sacks: SACKS.map((s) => prog(t, s.at, s.at + SACK_FALL)),
    broken: easeOut(prog(t, FTX_FALL + 0.15, FTX_FALL + 0.75)),
    splash: prog(t, IMPACT, IMPACT + 1.05),
    chart: chartAt(t),
    keeper: t >= TURN_CUT ? { lit: 0.3 + 0.7 * easeOut(prog(t, TICKING + 0.05, TICKING + 0.45)), lamp: T.switchOn(t, KEEPER_LAMP) } : undefined,
    cars,
  };
}

/** The gold line in the story, up for its three lines and gone as each ends: "what it's all worth", "a record anyway"
 *  and "SOL lost 60%" (only FTX's week, over the empty cliff). */
function chartAt(t: number): ChartView | undefined {
  const up = (a: number, b: number, c: number, d: number) => easeOut(prog(t, a, b)) * (1 - prog(t, c, d));
  const alpha = Math.max(
    up(B.gold - 0.1, B.gold + 0.5, done('open') + 0.1, done('open') + 0.6),
    up(at('record') - 0.1, at('record') + 0.5, done('record') + 0.1, done('record') + 0.6),
    up(DROP_IN[0], DROP_IN[1], done('drop') + 0.15, done('drop') + 0.75),
  );
  return alpha > 0.01 ? { tip: DATE(t), week: t > S.fan, alpha, hook: false } : undefined;
}

/** The boomtown at noon, at the top of 2021, for the hook (on its own clock, ht). */
function hookView(plan: Plan, ht: number): View {
  const st = plan.story;
  const bt = hookBeat(ht);
  const cars: CarNow[][] = [[], []];
  streamCars(plan.hookCars, ht, cars, HOOK_SPEED, 0);
  const tip = lerp(plan.ms[0], dayMs(st.peak.day), easeInOut(prog(ht, B.hook, PEAK_AT)));
  return {
    sky: Wd.coastAt(LIGHT.noon),
    storm: 0,
    rt: ht,
    tower: { rise: 1, hours: 4.35 + ht / 3600, seconds: Math.max(0, bt.i) % 60, glow: 0, arm: 1, banner: 0 },
    stamp: bt.i >= 0 ? stampOf(plan.hookStamps[bt.i] ?? NOBODY, bt.since) : { y: STAMP_REST, flash: 0 },
    plaque: { drop: 1, swing: 0.03 * Math.sin(ht * 1.3) },
    booth: { light: 0 },
    kiosks: [1, 1, 1],
    kioskGlow: 0,
    ftx: { rise: 1, crack: 0, fall: 0 },
    sbf: 1,
    flail: 0,
    sacks: [],
    broken: 0,
    splash: 0,
    chart: { tip, week: false, alpha: 1, hook: true },
    cars,
  };
}

interface Props {
  /** Drawn behind the road, in front of what stands beside it. */
  behind?: () => void;
  /** Drawn on the beach, in front of everything. */
  front?: () => void;
  /** Stamped cars show their time. */
  pills?: (id: number) => { label: string; a: number; dy: number } | null;
}

function drawWorld(g: G, plan: Plan, v: View, t: number, p: Props = {}): void {
  const s = v.sky;
  // The sky, the sea and the palms move on road time, so the whole coast holds still while the road does.
  Wd.drawCoastSky(g, s, v.rt, v.storm);
  Wd.drawSea(g, s);
  drawFtxScene(g, s, v, t);
  if (v.splash > 0 && v.splash < 1) drawSplash(g, v.splash);
  Wd.drawBluffs(g, s, v.rt, v.broken, v.storm);
  if (v.chart) drawChart(g, plan, v.chart, t);
  if (v.tower) Wd.drawTower(g, s, v.tower);
  if (v.keeper) drawLedgeKeeper(g, v.keeper, t);
  if (t < ROADLESS[0] || t >= ROADLESS[1]) {
    KIOSKS.forEach((k, i) => Wd.drawKiosk(g, s, k.kind, k.x, v.kiosks[i] ?? 0, v.kioskGlow, v.rt));
    Wd.drawBooth(g, s, v.booth.light, v.booth.arm);
    Wd.drawPlaque(g, s, v.plaque.drop, v.plaque.swing);
    p.behind?.();
    Wd.drawRoad(g, s, 0);
    drawLane(g, v.cars[0], s, v.rt);
    if (v.stamp) Wd.drawStamp(g, s, v.stamp.y, v.stamp.flash, v.stamp.x);
    drawLane(g, v.cars[1], s, v.rt);
    Wd.drawBeach(g, s);
  }
  p.front?.();
  const pills = p.pills;
  if (pills)
    T.onHud(g, () => {
      for (const lane of v.cars)
        for (const c of lane) {
          const pl = pills(c.id);
          if (pl) Wd.drawPill(g, c.x, roofY(c.lane) - 16 + pl.dy, pl.label, pl.a);
        }
    });
}

function drawLane(g: G, cars: readonly CarNow[], sky: Coast, rt: number): void {
  for (const c of cars) {
    const ln = LANES[c.lane];
    const speed = clamp(c.v / 600);
    const y = ln.y + Math.sin(rt * 9 + c.id) * 0.6 * speed;
    if (c.bot) Wd.drawBot(g, c.x, y, ln.s, { brake: c.brake, speed, blink: hash(c.id + Math.floor(rt * 2)) < 0.5 ? 1 : 0.25 }, sky);
    else Wd.drawCar(g, c.x, y, ln.s, { color: bodyOf(c.id), driver: driverOf(c.id), brake: c.brake, speed, look: 0.6 }, sky);
  }
}

/** FTX's building on the bluff, its founder on the roof and the sacks of SOL beside him; all of it tips with the roof
 *  when it goes over, behind the bluff and into the sea. */
function drawFtxScene(g: G, s: Coast, v: View, t: number): void {
  if (v.ftx.rise <= 0.001 || v.ftx.fall >= 1) return;
  Wd.drawFtx(g, s, v.ftx, t);
  const roof = Wd.ftxRoof(v.ftx);
  g.save();
  g.translate(roof.x, roof.y);
  g.rotate(roof.angle);
  for (const [k, sk] of SACKS.entries()) {
    const u = v.sacks[k] ?? 0;
    if (u <= 0) continue;
    const y = lerp(-440, -8 - sk.up, u * u);
    const squash = u >= 1 ? 1 - 0.14 * Math.max(0, 1 - (t - sk.at - SACK_FALL) / 0.14) : 1;
    g.save();
    g.translate(sk.dx, y);
    g.scale(1 / Math.sqrt(squash), squash);
    Wd.drawSack(g, 0, 0, 0.9, s);
    g.restore();
  }
  if (v.sbf > 0.001) {
    // He waves from the boom on; on "loudest" the wave becomes a megaphone at his mouth, up until the fall.
    const loud = easeOut(prog(t, LOUD - 0.15, LOUD + 0.2));
    const pose: PersonPose =
      v.flail > 0.01
        ? { t, flail: v.flail }
        : { t, raise: lerp(0.85 + 0.15 * Math.sin(t * 5), 0.6, loud), prop: loud > 0.01 ? (pg, px, py) => drawMegaphone(pg, px, py, loud, t) : undefined };
    drawPerson(g, 'sbf', -34, -8, 0.36 * easeBack(clamp(v.sbf)), pose);
  }
  g.restore();
}

/** "One of Solana's loudest fans" (Whisper: "loudest" at 86.44). */
const LOUD = 86.44;
/** A megaphone at Bankman-Fried's mouth, tipped up toward the crowd and clear of the sacks, in his drawing's units: the
 *  prop point is just above his raised hand. Its sound pulses out until the sacks start landing. */
function drawMegaphone(g: G, x: number, y: number, k: number, t: number): void {
  g.save();
  g.translate(x - 30, y - 12);
  g.rotate(-0.5);
  g.scale(k, k);
  g.fillStyle = '#2a2238';
  g.fillRect(26, 4, 8, 26);
  g.fillStyle = '#f3ead8';
  g.beginPath();
  g.moveTo(0, -7);
  g.lineTo(62, -24);
  g.lineTo(62, 24);
  g.lineTo(0, 7);
  g.closePath();
  g.fill();
  g.fillStyle = '#d9cfbc';
  g.beginPath();
  g.moveTo(0, 2);
  g.lineTo(62, 9);
  g.lineTo(62, 24);
  g.lineTo(0, 7);
  g.closePath();
  g.fill();
  g.fillStyle = '#e8604c';
  g.fillRect(58, -26, 9, 52);
  g.fillStyle = '#2a2238';
  g.fillRect(-8, -8, 10, 16);
  const sound = 1 - prog(t, B.companies - 0.3, B.companies + 0.1);
  if (sound > 0.01) {
    const a0 = g.globalAlpha;
    g.strokeStyle = '#fff6e6';
    g.lineWidth = 6;
    g.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const u = (t * 1.6 + i / 3) % 1;
      g.globalAlpha = a0 * sound * Math.sin(Math.PI * u);
      g.beginPath();
      g.arc(70, 0, 16 + u * 46, -0.6, 0.6);
      g.stroke();
    }
  }
  g.restore();
}

/** Spray thrown up behind the bluff as the building hits the water. */
function drawSplash(g: G, u: number): void {
  g.save();
  g.globalAlpha *= 1 - u;
  g.fillStyle = '#e6eeff';
  for (let k = 0; k < 18; k++) {
    const a = -Math.PI / 2 + (hash(k * 3.1) - 0.5) * 1.6;
    const sp = 300 + hash(k * 1.7) * 260;
    const x = 1172 + Math.cos(a) * sp * u;
    const y = 430 + Math.sin(a) * sp * u + 420 * u * u;
    g.beginPath();
    g.arc(x, y, 5 + hash(k) * 7, 0, TAU);
    g.fill();
  }
  g.restore();
}

// --- People and props ------------------------------------------------------------------------------------------------

function nameTag(g: G, name: string, role: string, x: number, y: number, a: number, align: CanvasTextAlign = 'left'): void {
  if (a <= 0.01) return;
  T.drawLabel(g, name, x, y, 26, a, '#fff6e6', align, 800);
  T.drawLabel(g, role, x, y + 28, 22, a * 0.9, '#f3e6c8', align, 600);
}

/** The guards on the sand below the road, each on the phone to the next, asking who came first. They stand low enough
 *  that their bubbles stay under the cars, and every shot of them looks down far enough to keep them off the captions. */
const GUARD_X = [380, 640, 900];
const GUARD_Y = 690;
const GUARD_S = 1.35;
function drawGuards(g: G, t: number, sky: Coast): void {
  // They hang up while the camera is in on the stamp, with them out of shot below; back in the wide shot each has a
  // tick, and they stay at their posts, phones down: the clock settles the order, it doesn't replace them. The camera
  // leaves them below as it rises to the banner, and they aren't drawn again.
  if (t < B.guards - 0.6 || t >= WHIP_OUT[0]) return;
  const calling = t < STAMP_CUT ? 1 : 0;
  const calls = easeOut(prog(t, B.guards + 0.4, B.guards + 0.8)) * calling;
  if (calls > 0.01) {
    g.save();
    g.globalAlpha *= calls;
    g.strokeStyle = 'rgba(255, 246, 230, 0.8)';
    g.lineWidth = 2.5;
    g.setLineDash([6, 8]);
    g.lineDashOffset = -t * 40;
    for (let i = 0; i < GUARD_X.length - 1; i++) {
      const x0 = GUARD_X[i] + 18;
      const x1 = GUARD_X[i + 1] - 18;
      g.beginPath();
      g.moveTo(x0, 640);
      g.quadraticCurveTo((x0 + x1) / 2, 560, x1, 640);
      g.stroke();
    }
    g.restore();
  }
  for (const [i, x] of GUARD_X.entries()) {
    const up = easeBack(prog(t, B.guards - 0.6 + i * 0.12, B.guards - 0.1 + i * 0.12));
    if (up <= 0.001) continue;
    const feet = GUARD_Y + (1 - up) * 140;
    const phone = prog(t, B.guards + 0.1 + i * 0.1, B.guards + 0.4 + i * 0.1) * calling;
    Wd.drawGuard(g, x, feet, GUARD_S, t, i, phone, sky);
    // "?" while they call, "1st?" as they try to agree, and a tick once the clock has settled it.
    const q = B.guards + 0.3 + i * 0.2;
    const first = B.agree + i * 0.12;
    const ok = OK_AT + i * 0.12;
    const by = feet - 55 * GUARD_S;
    T.onHud(g, () => {
      if (t >= ok) bubbleCheck(g, x + 4, by, prog(t, ok, ok + 0.3));
      else if (calling && t >= first) Wd.drawBubble(g, x + 4, by, '1st?', prog(t, first, first + 0.3));
      else if (calling && t >= q) Wd.drawBubble(g, x + 4, by, '?', prog(t, q, q + 0.3));
    });
  }
}
function bubbleCheck(g: G, x: number, y: number, a: number): void {
  if (a <= 0.01) return;
  Wd.drawBubble(g, x, y, ' ', a);
  const k = easeBack(clamp(a * 1.5));
  g.save();
  g.globalAlpha *= clamp(a * 2);
  g.translate(x, y - 38 * k);
  g.scale(k, k);
  g.strokeStyle = '#1f9a7c';
  g.lineWidth = 4.5;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  g.moveTo(-8, 0);
  g.lineTo(-2, 6);
  g.lineTo(9, -7);
  g.stroke();
  g.restore();
}

/** An arm swinging up from the side to point at `aim` radians above level from `from`, overshooting a touch. */
function reach(t: number, from: number, aim: number, until?: number): PersonPose {
  const lower = until === undefined ? 0 : easeInOut(prog(t, until, until + 0.3));
  const k = easeBack(prog(t, from, from + 0.3)) * (1 - lower);
  return k > 0.01 ? { t, point: 1, aim: lerp(-1.38, aim, k) } : { t };
}
/** Anatoly at the left of the frame, presenting the clock: pointing along the road, then up as the tower rises; he
 *  leaves the stage to it as its arm reaches out, gone before the cut in on the stamp. */
const TOLY = { x: 150, in: S.clock - 0.05, out: STAMP_CUT - 0.6 } as const;
function drawTolyPresents(g: G, t: number): void {
  if (t < TOLY.in || t > TOLY.out + 0.6) return;
  const up = easeBack(prog(t, TOLY.in, TOLY.in + 0.6)) * (1 - easeInOut(prog(t, TOLY.out, TOLY.out + 0.5)));
  const feet = GROUND + 10 + (1 - up) * 340;
  const pose = reach(t, B.toly + 0.5, lerp(0.3, 0.62, easeInOut(prog(t, B.build, B.build + 0.6))));
  drawPerson(g, 'toly', TOLY.x, feet, 1.06, pose);
  const a = easeOut(prog(t, B.toly, B.toly + 0.4)) * (1 - prog(t, B.build + 0.4, B.build + 0.9)) * clamp(up);
  // Beside his head, above the road's far rail in every shot he's in.
  T.onHud(g, () => nameTag(g, 'Anatoly Yakovenko', 'co-founder of Solana', TOLY.x + 86, feet - 380, a));
}

/** The keepers of the road, each with a lamp on the hard hat, coming up onto the beach as "the people who stayed": of
 *  different heights, wrenches at different angles, turned in toward the middle, so they read as people, not copies. */
const KEEPERS: readonly { x: number; at: number; s: number; lift: number; face: 1 | -1; look: Wd.KeeperLook }[] = [
  { x: 548, at: B.stayed + 0.1, s: 2.05, lift: -0.6, face: 1, look: { skin: '#8d5a3b', wide: 1.18, hair: 'beard', hairColor: '#1c1416' } },
  { x: 628, at: B.stayed + 0.3, s: 1.8, lift: -0.95, face: 1, look: { skin: '#f1c9a5', wide: 0.9, hair: 'bun', hairColor: '#b0562e', glasses: true } },
  { x: 832, at: B.stayed + 0.5, s: 2.15, lift: -0.95, face: -1, look: { skin: '#e0a878', wide: 1.05, hair: 'none', hairColor: '#2a1c18' } },
  { x: 912, at: B.stayed + 0.7, s: 1.86, lift: -0.6, face: -1, look: { skin: '#5e3a28', wide: 0.95, hair: 'curls', hairColor: '#120c0e' } },
];
/** Where the keepers stand: on the sand just under the road, close to the camera, so their lamps sit level with the
 *  road and the booth stands in the gap they face, with the plaque above and the captions clear below. */
const KEEPER_Y = 640;
/** The gap the keepers face: the booth, under the plaque, where the road's cars roll through their light. */
const GAP_X = (KEEPERS[1].x + KEEPERS[2].x) / 2;
function drawKeepers(g: G, t: number): void {
  const now = KEEPERS.flatMap((kp, k) =>
    t < kp.at ? [] : [{ ...kp, k, feet: KEEPER_Y + (1 - easeBack(prog(t, kp.at, kp.at + 0.5))) * 260, on: T.switchOn(t, kp.at + 0.35) }],
  );
  // As each one's lamp clicks on, the clock's gold halo, back since "kept ticking", blooms behind them, all behind all,
  // and the lamp throws its light across the road in front of the booth.
  for (const p of now) T.drawLightGlow(g, p.x, p.feet - 36.5 * p.s, 100, 0.6 * p.on);
  for (const p of now) lampBeam(g, { x: p.x, y: p.feet - 53 * p.s }, { x: GAP_X, y: ROAD.near - 18 }, p.on);
  for (const p of now) Wd.drawKeeper(g, p.x, p.feet, p.s, t, p.k, p.on, p.lift, p.face, p.look);
}

/** A hard-hat lamp's light thrown across to the road: a soft warm wedge that brightens toward the cars it lands on. */
function lampBeam(g: G, from: Pt, to: Pt, on: number): void {
  if (on <= 0.02) return;
  const ang = Math.atan2(to.y - from.y, to.x - from.x);
  const len = Math.hypot(to.x - from.x, to.y - from.y) + 60;
  g.save();
  g.translate(from.x, from.y);
  g.rotate(ang);
  const lg = g.createLinearGradient(0, 0, len, 0);
  lg.addColorStop(0, T.withAlpha('#fff1c4', 0.32 * on));
  lg.addColorStop(1, T.withAlpha('#fff1c4', 0));
  g.fillStyle = lg;
  g.globalCompositeOperation = 'lighter';
  g.beginPath();
  g.moveTo(0, -3);
  g.lineTo(len, -46);
  g.lineTo(len, 46);
  g.lineTo(0, 3);
  g.closePath();
  g.fill();
  g.restore();
}

/** The keeper on the clock's ledge, wrench up at the clock: in the night's blue until its light finds them, from the
 *  top down, then their own lamp clicks on. */
const LEDGE_S = 0.8;
function drawLedgeKeeper(g: G, k: { lit: number; lamp: number }, t: number): void {
  const x = Wd.LEDGE.keeper;
  const y = Wd.LEDGE.y;
  T.drawLayered(g, x - 16, y - 50, x + 30, y + 4, 1, k.lit, (lg) => Wd.drawEngineer(lg, x, y, LEDGE_S, t, -0.6, 7));
  Wd.drawKeeperLamp(g, x, y, LEDGE_S, t, 7, k.lamp);
}

function drawScissors(g: G, x: number, y: number, open: number, a: number): void {
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  g.translate(x, y);
  g.rotate(-0.55);
  for (const side of [-1, 1]) {
    g.save();
    g.rotate(side * open * 0.42);
    g.fillStyle = '#e6ecf5';
    g.beginPath();
    g.moveTo(-2, -3);
    g.lineTo(36, 0);
    g.lineTo(-2, 3);
    g.closePath();
    g.fill();
    g.strokeStyle = '#e8394d';
    g.lineWidth = 4.5;
    g.beginPath();
    g.arc(-17, side * 8, 7.5, 0, TAU);
    g.stroke();
    g.restore();
  }
  g.fillStyle = '#5b4a54';
  g.beginPath();
  g.arc(0, 0, 3, 0, TAU);
  g.fill();
  g.restore();
}

// --- The scenes ------------------------------------------------------------------------------------------------------

const hookTime = (t: number) => (t < REWIND[0] ? t : REWIND[0] - 12 * (t - REWIND[0]));

function hook(g: G, plan: Plan, t: number): void {
  const ht = hookTime(t);
  const v = hookView(plan, ht);
  // A slow push, centred so FTX's building on the right stays in shot.
  withShot(g, framed(1 + 0.08 * easeInOut(prog(t, 0, REWIND[0])), { x: 640, y: 340 }), () => drawWorld(g, plan, v, ht));
}

function kitchen(g: G, t: number): void {
  const lamp = T.switchOn(t, LAMP_ON);
  const o: Wd.KitchenLook = {
    lamp,
    hours: 4 + Math.max(0, t - REWIND[1]) / 3600,
    seconds: Math.floor(Math.max(0, t - REWIND[1])) % 60,
    coffee: prog(t, B.coffees + 0.6, B.coffees + 1.0),
    beer: prog(t, B.coffees + 1.9, B.coffees + 2.25),
  };
  // A slow push in, then a dive into the notebook, faster and faster.
  const push = 1 + 0.06 * easeInOut(prog(t, REWIND[1], DIVE[0]));
  const k = prog(t, DIVE[0], DIVE[1]);
  const zoom = push * (9 / push) ** (k * k);
  const f = easeInOut(Math.min(1, k * 1.4));
  const shot: Shot = { zoom, focus: { x: lerp(700, 583, f), y: lerp(420, 525, f) } };
  withShot(g, shot, () => {
    Wd.drawKitchenBack(g, o);
    drawPerson(g, 'toly', 806, 700, 1.3, { t });
    Wd.drawKitchenTable(g, o, t);
    // Dark until the lamp comes on.
    T.veil(g, 0.42 * (1 - lamp), '#05071c');
    const a = easeOut(prog(t, LAMP_ON + 0.35, LAMP_ON + 0.75)) * (1 - prog(t, DIVE[0] - 0.4, DIVE[0]));
    T.onHud(g, () => nameTag(g, 'Anatoly Yakovenko', 'co-founder of Solana', 900, 352, a));
  });
  Wd.drawSketch(g, easeOut(prog(t, DIVE[1] - 0.3, DIVE[1])) ** 2, prog(t, DIVE[1] - 0.25, DIVE[1]));
}

function beach(g: G, t: number): void {
  const s = Wd.coastAt(LIGHT.dawn + 0.7);
  const z = 1 + 0.05 * easeInOut(prog(t, WHIP_OUT[0], WHIP_BACK[1]));
  // Low enough that the sand, and Anatoly's feet on it, sit above the captions.
  withShot(g, framed(z, { x: 640, y: 450 }, BELOW), () => {
    Wd.drawCoastSky(g, s, t, 0);
    Wd.drawSea(g, s);
    Wd.drawBluffs(g, s, t, 0, 0.2);
    Wd.drawBeach(g, s);
    Wd.drawSurf(g, s, t, Wd.SHORE + 2);
    Wd.drawSurfboard(g, 1010, 696);
    // "minus the beach": BEACH unhooks, swings and drops to the sand.
    Wd.drawTownSign(g, 560, 650, prog(t, 42.42, 42.95), t);
    drawPerson(g, 'toly', 860, 696, 0.8, { t, point: -1, aim: 0.3 });
  });
}

/** The world from the road scene to the end. */
function world(g: G, plan: Plan, t: number): void {
  const v = mainView(plan, t);
  const shot = shotAt(t);
  const sky = v.sky;
  const pills = (id: number) => {
    const p = plan.pills.get(id);
    if (!p || t < p.at) return null;
    const a = prog(t, p.at + 0.04, p.at + 0.3) * (1 - prog(t, CALL_CUT, CALL_CUT + 0.4));
    return a > 0.01 ? { label: p.label, a, dy: p.dy } : null;
  };
  const props: Props = {
    behind: () => {
      // The opening: a ribbon across the road, cut on "opened".
      const ribbon = 1 - prog(t, SNIP + 1.3, SNIP + 1.9);
      if (t > WHIP_BACK[0] - 0.2 && ribbon > 0.01) {
        g.save();
        g.globalAlpha *= ribbon;
        Wd.drawRibbon(g, 680, 820, 470, prog(t, SNIP, SNIP + 0.5));
        g.restore();
        const sc = easeOut(prog(t, SNIP - 0.6, SNIP - 0.2));
        drawScissors(g, lerp(800, 752, sc), lerp(426, 466, sc), 1 - prog(t, SNIP - 0.08, SNIP + 0.02), sc * (1 - prog(t, SNIP + 0.15, SNIP + 0.45)));
      }
    },
    front: () => {
      drawGuards(g, t, sky);
      drawKeepers(g, t);
      drawCoin(g, t);
      roadTags(g, t, v);
    },
    pills,
  };
  withShot(g, shot, () => {
    drawWorld(g, plan, v, t, props);
    // The notebook's sketch over the road it becomes.
    if (t < 17) Wd.drawSketch(g, 1 - easeInOut(prog(t, 15.5, 16.4)), 1 - prog(t, 16.0, 16.9));
  });
  drawTolyPresents(g, t);
  sbfName(g, t, v, shot);
  drain(g, drainAt(t));
  // The rain hangs in the air while the road stands still.
  Wd.drawRain(g, v.rt, stormAt(t) * lerp(1, 0.55, prog(t, S.fan, S.fan + 1)));
}

/** SOL, the coin: it pops up over the booth on "Its coin, SOL", and drops into the slot once "pays the tolls" is said. */
function drawCoin(g: G, t: number): void {
  if (t < COIN.pop || t > COIN.slot + 0.05) return;
  const pop = clamp(easeBack(prog(t, COIN.pop, COIN.pop + 0.35)), 0, 1.15);
  const u = easeInOut(prog(t, COIN.fly, COIN.slot));
  const x = lerp(760, BOOTH.x + 19, u);
  const y = lerp(398 + Math.sin(t * 3) * 4, ROAD.rail - 20, u) - Math.sin(Math.PI * u) * 46;
  T.drawGlow(g, '#ffe08a', x, y, 46, 0.6 * pop * (1 - u));
  Wd.drawSolCoin(g, x, y, lerp(22, 7, u * u) * pop, t * 3.2, clamp(pop));
}

/** The toll close-up's layout, in stage px: the slot on the booth's front, its green lamp, and the car in the booth's
 *  own lane at the booth's scale, wheels and all above the captions, its window reaching the slot as the crumb flies. */
const TOLL = { slot: { x: 600, y: 352 }, lamp: { x: 930, y: 206 }, car: { y: 624, s: 2.64, v: 280, hand: 26 }, rail: 506 } as const;
const tollCarX = (t: number) => TOLL.slot.x - TOLL.car.hand + TOLL.car.v * (t - CRUMB.fly);

/** "each trip costing a fraction of a cent", close up on the toll booth's front: the BETA plaque is above the frame and
 *  the stamp out of it. A car passing close in front flicks a crumb of SOL, a third of the opening coin's size, up from
 *  its window into the slot, and the green lamp on the booth's front lights and stays lit. */
function tollInsert(g: G, t: number): void {
  const s = Wd.coastAt(DAYLIGHT(t));
  const sg = g.createLinearGradient(0, 0, 0, TOLL.rail);
  sg.addColorStop(0, s.top);
  sg.addColorStop(1, s.low);
  g.fillStyle = sg;
  g.fillRect(0, 0, W, H);
  // The sea past the booth's left edge.
  g.fillStyle = s.sea;
  g.fillRect(0, 404, 320, TOLL.rail - 404);
  // The booth's front: its red roof band, the cream wall and its shaded side.
  g.fillStyle = Wd.lit(s, '#cf5f4b');
  g.fillRect(286, 24, W - 286, 64);
  g.fillStyle = Wd.lit(s, '#a94a3a');
  g.fillRect(286, 82, W - 286, 6);
  g.fillStyle = Wd.lit(s, '#f2e6d4');
  g.fillRect(310, 88, W - 310, TOLL.rail - 88);
  g.fillStyle = Wd.lit(s, '#d6c5ae');
  g.fillRect(1150, 88, W - 1150, TOLL.rail - 88);
  // The window.
  const on = prog(t, CRUMB.slot, CRUMB.slot + 0.08);
  g.fillStyle = Wd.lit(s, '#c9b9a0');
  g.fillRect(392, 128, 360, 150);
  g.fillStyle = Wd.lit(s, s.glass);
  g.fillRect(402, 138, 340, 130);
  g.fillStyle = T.withAlpha('#ffffff', 0.35);
  g.beginPath();
  g.moveTo(452, 138);
  g.lineTo(512, 138);
  g.lineTo(442, 268);
  g.lineTo(402, 268);
  g.lineTo(402, 236);
  g.closePath();
  g.fill();
  // The green lamp: a dark bezel, the lens dark green until the toll lands, then lit.
  const { lamp, slot } = TOLL;
  g.fillStyle = '#3a2f3a';
  g.beginPath();
  g.arc(lamp.x, lamp.y, 46, 0, TAU);
  g.fill();
  g.fillStyle = Rd.mix('#2c5a43', '#3ee08a', on);
  g.beginPath();
  g.arc(lamp.x, lamp.y, 34, 0, TAU);
  g.fill();
  g.fillStyle = T.withAlpha('#ffffff', 0.25 + 0.3 * on);
  g.beginPath();
  g.arc(lamp.x - 11, lamp.y - 12, 9, 0, TAU);
  g.fill();
  // The glow stays within twice the lamp's width, so the lamp still reads green.
  if (on > 0.01) T.drawGlow(g, '#3ee08a', lamp.x, lamp.y, 92, 0.55 * on);
  // The slot in its metal plate, marked TOLL.
  g.fillStyle = Wd.lit(s, '#b9b3c6');
  g.beginPath();
  g.roundRect(slot.x - 120, slot.y - 52, 240, 104, 16);
  g.fill();
  g.fillStyle = Wd.lit(s, '#8f88a0');
  g.fillRect(slot.x - 120, slot.y + 44, 240, 8);
  g.fillStyle = '#241c2a';
  g.beginPath();
  g.roundRect(slot.x - 78, slot.y - 11, 156, 22, 11);
  g.fill();
  T.drawLabel(g, 'TOLL', slot.x, slot.y - 66, 30, 1, Wd.lit(s, '#5b4a54'), 'center', 800);
  // The far rail the booth stands behind, and the road.
  g.fillStyle = s.asphalt;
  g.fillRect(0, TOLL.rail + 18, W, H - TOLL.rail - 18);
  g.fillStyle = s.deckLo;
  g.fillRect(0, TOLL.rail, W, 18);
  for (let x = 20; x < W; x += 120) g.fillRect(x, TOLL.rail - 26, 12, 30);
  // The car in the booth's lane, its driver at the window.
  Rd.drawCar(g, tollCarX(t), TOLL.car.y, TOLL.car.s, { color: '#5fd3c0', driver: '#ffc145', look: 0.8 }, s);
  // The crumb: up from the window, over and down into the slot, shrinking into it.
  if (t >= CRUMB.fly && t < CRUMB.slot) {
    const u = easeInOut(prog(t, CRUMB.fly, CRUMB.slot));
    const x = lerp(slot.x, slot.x + 6, u);
    const y = lerp(TOLL.car.y - 35 * TOLL.car.s, slot.y, u) - Math.sin(Math.PI * u) * 70;
    const r = 16 * (1 - 0.45 * prog(u, 0.75, 1));
    T.drawGlow(g, '#ffe08a', x, y, 52, 0.9);
    Wd.drawSolCoin(g, x, y, r, t * 9, 1);
  }
}

/** The road's first tags: what the road and a car stand for. */
function roadTags(g: G, t: number, v: View): void {
  const chain = prog(t, 16.3, 16.6) * (1 - prog(t, 18.4, 18.7));
  const pay = prog(t, 18.7, 19.0) * (1 - prog(t, 20.6, 20.9));
  T.onHud(g, () => {
    if (chain > 0.01) Wd.drawPill(g, 980, roofY(0) - 16, 'a blockchain', chain);
    const first = v.cars[0].find((c) => c.id === 0);
    if (pay > 0.01 && first) Wd.drawPill(g, first.x, roofY(0) - 16, 'a payment', pay);
  });
}

/** Sam Bankman-Fried's name, beside his head on the roof and above the tower's roof line, in screen space at a fixed
 *  size. */
function sbfName(g: G, t: number, v: View, shot: Shot): void {
  const a = easeOut(prog(t, B.sbf, B.sbf + 0.4)) * (1 - prog(t, B.companies + 1.6, B.companies + 2.0));
  if (a <= 0.01) return;
  const roof = Wd.ftxRoof(v.ftx);
  const p = toScreen(shot, { x: roof.x - 82, y: roof.y - 128 });
  T.onHud(g, () => nameTag(g, 'Sam Bankman-Fried', 'founder of FTX', p.x, p.y, a, 'right'));
}

/** The road stopped dead: colour drains out of the world while it stands still, as far in each of 2022's stops as in
 *  2021's, so the three can be counted. */
function drainAt(t: number): number {
  const stall = 0.55 * prog(t, STALL[0], STALL[0] + 0.12) * (1 - prog(t, STALL[1], STALL[1] + 0.35));
  return Math.max(stall, ...STUTTERS.map(([a, b]) => 0.55 * prog(t, a, a + 0.05) * (1 - prog(t, b, b + 0.08))));
}
function drain(g: G, a: number): void {
  if (a <= 0.01) return;
  g.save();
  g.globalCompositeOperation = 'saturation';
  g.globalAlpha = a;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, W, H);
  g.restore();
}

/** A whip pan from one scene to the next, each kept to its own frame, with streaks of speed across it. */
function whip(g: G, t: number, [a, b]: readonly [number, number], from: () => void, to: () => void): void {
  const p = easeInOut(prog(t, a, b));
  for (const [dx, draw] of [[-p * W, from], [(1 - p) * W, to]] as const) {
    g.save();
    g.translate(dx, 0);
    g.beginPath();
    g.rect(0, 0, W, H);
    g.clip();
    draw();
    g.restore();
  }
  const s = Math.sin(Math.PI * p);
  g.save();
  g.globalAlpha = 0.3 * s;
  g.fillStyle = '#fff6e6';
  for (let k = 0; k < 16; k++) {
    const len = 260 + hash(k * 2.3) * 520;
    const x = (((hash(k * 5.1) * 2 - p * 3) * W) % (2 * W)) - W / 2;
    g.fillRect(x, hash(k * 3.3) * H, len, 2 + hash(k) * 2);
  }
  g.restore();
}

/** The week ahead on the series map: the road lights up stop by stop to the finale, which gets a question mark. */
const MAP_LIT = keyed([
  [WEEK_IN[0], 1],
  [B.comeback - 0.2, 1],
  [B.comeback + 0.35, 2],
  [B.rush - 0.2, 2],
  [B.rush + 0.35, 3],
  [B.wall - 0.6, 3],
  [B.wall + 0.35, 5],
  [B.question, 5],
  [B.question + 0.8, 6.6],
]);
function weekMap(g: G, t: number): void {
  const k = easeInOut(prog(t, WEEK_IN[0], PLAQUE_CU));
  withShot(g, { zoom: lerp(1, 1.12, k), focus: { x: lerp(640, 720, k), y: lerp(360, 380, k) } }, () =>
    drawSeriesMap(g, t, { drawn: 7, lit: [0, MAP_LIT(t)], shown: () => 1, current: 1, question: easeOut(prog(t, MAP_Q, MAP_Q + 0.35)), heading: 1 }),
  );
}

// --- The HUD -----------------------------------------------------------------------------------------------------------

/** The story's month, top left under the series mark: the hook's at the peak, then from the kitchen on; away for the
 *  map and title. */
function chip(plan: Plan, t: number): { text: string; a: number } | null {
  const fade = (a: number, b: number) => easeOut(prog(t, a, a + 0.4)) * (1 - prog(t, b - 0.3, b));
  if (t < REWIND[1]) return { text: monthYear(dayMs(plan.story.peak.day)), a: fade(OPENER_END, REWIND[0]) };
  if (t < DIVE[1]) return { text: 'NOV 2017', a: fade(KITCHEN_UP - 0.2, DIVE[1] - 0.2) };
  if (t < WHIP_OUT[1]) return { text: '2017', a: fade(DIVE[1] + 1, WHIP_OUT[0] + 0.2) };
  if (t < WHIP_BACK[1]) return { text: '2018', a: fade(WHIP_OUT[1], WHIP_BACK[0] + 0.2) };
  return { text: monthYear(DATE(t)), a: fade(WHIP_BACK[1], WEEK_IN[0]) };
}

// --- The news ----------------------------------------------------------------------------------------------------------

function coinAvatar(label: string, color: string) {
  return (g: G, cx: number, cy: number, r: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(cx, cy, r * 0.78, 0, TAU);
    g.fill();
    T.drawLabel(g, label, cx, cy + r * 0.24, r * 0.7, 1, '#0f2a24', 'center', 800);
  };
}
function textAvatar(label: string) {
  return (g: G, cx: number, cy: number, r: number) => {
    g.fillStyle = '#16204a';
    g.fillRect(cx - r, cy - r, r * 2, r * 2);
    T.drawLabel(g, label, cx, cy + r * 0.2, r * 0.56, 1, '#e8f0ff', 'center', 800);
  };
}
const solAvatar = (g: G, cx: number, cy: number, r: number) => Wd.drawSolCoin(g, cx, cy, r * 0.72);
const botAvatar = (g: G, cx: number, cy: number, r: number) => Wd.drawBot(g, cx + 3, cy + r * 0.42, r / 36, { blink: 1 }, Wd.coastAt(LIGHT.noon));
const NOTICES: Notice[] = [
  { at: B.opened + 0.4, until: B.coin - 0.3, title: 'Solana’s mainnet beta goes live', body: 'The network opens, still labelled beta', date: fmt(NEWS.mainnetBeta), avatar: solAvatar },
  { at: B.dollars + 0.1, until: USDC_UNTIL, title: 'USDC comes to Solana', body: 'Circle’s digital dollar launches on Solana', date: fmt(NEWS.usdc), avatar: coinAvatar('$', '#2fb59a') },
  { at: STALL[0] + 1.4, until: STALL[1] - 0.3, title: 'Solana halts for 17 hours', body: 'Bots flooded a token sale', date: fmt(NEWS.halt), avatar: botAvatar },
  { at: at('fall') + 0.1, until: FTX_CRACK[0] - 0.1, title: 'FTX halts withdrawals', body: 'Customers can’t take their money out', date: fmt(NEWS.withdrawals), avatar: textAvatar('FTX') },
];

// --- The end card ------------------------------------------------------------------------------------------------------

/** Under the title: the BETA plaque on a bracket under a street lamp, which clicks off at the end. */
function endCardStage(g: G, t: number): void {
  const a = easeOut(prog(t, TITLE_AT + 0.8, TITLE_AT + 1.4));
  if (a <= 0.01) return;
  const on = T.switchOn(t, TITLE_AT + 1.0) * (t < LIGHTS_OUT ? 1 : t < LIGHTS_OUT + 0.08 ? 0.4 : 0);
  const sky = Wd.coastAt(LIGHT.night);
  g.save();
  g.globalAlpha *= a;
  g.translate(560, 604);
  g.scale(0.75, 0.75);
  if (on > 0.01) T.drawLightGlow(g, 130, -72, 130, 0.5 * on);
  Rd.drawLamp(g, 0, 0, on);
  g.fillStyle = '#2a2e55';
  g.fillRect(0, -124, 152, 6);
  g.translate(130 - PLAQUE.x, -120 - PLAQUE.y);
  Wd.drawPlaque(g, sky, 1, 0.05 * Math.sin(t * 1.2));
  g.restore();
}

// --- The frame -------------------------------------------------------------------------------------------------------------

export function drawFrame(g: G, plan: Plan, t: number, state: FrameState): void {
  if (t < REWIND[1]) hook(g, plan, t);
  else if (t < DIVE[1]) kitchen(g, t);
  else if (t < WHIP_OUT[0]) world(g, plan, t);
  else if (t < WHIP_OUT[1]) whip(g, t, WHIP_OUT, () => world(g, plan, t), () => beach(g, t));
  else if (t < WHIP_BACK[0]) beach(g, t);
  else if (t < WHIP_BACK[1]) whip(g, t, WHIP_BACK, () => beach(g, t), () => world(g, plan, t));
  else if (t >= TOLL_CUT[0] && t < TOLL_CUT[1]) tollInsert(g, t);
  else if (t < WEEK_IN[0]) world(g, plan, t);
  else if (t < WEEK_IN[1]) {
    // A dip through the map's night: the world goes dark, and the map comes up out of it.
    const u = prog(t, WEEK_IN[0], WEEK_IN[1]);
    if (u < 0.5) world(g, plan, t);
    else weekMap(g, t);
    T.veil(g, easeInOut(1 - Math.abs(2 * u - 1)), '#0b1234');
  } else if (t < PLAQUE_CU) weekMap(g, t);
  else world(g, plan, t);
  T.drawVignette(g);
  T.drawHud();
  // The series map opens the film, pushing in on this episode's stretch of the road as the hook comes up under it.
  if (t < OPENER_END) {
    const oa = 1 - prog(t, OPENER_END - 0.6, OPENER_END);
    drawOpener(g, t, 1, oa);
    g.save();
    g.globalAlpha = oa;
    T.drawVignette(g);
    g.restore();
  }
  // A rewind into the dark out of the hook, and the kitchen up out of it; a dip to the plaque after the map.
  T.veil(g, t < REWIND[1] ? easeInOut(prog(t, REWIND[0], REWIND[1])) : 1 - easeOut(prog(t, REWIND[1], KITCHEN_UP)));
  T.veil(g, prog(t, PLAQUE_CU - 0.25, PLAQUE_CU) * (1 - prog(t, PLAQUE_CU, PLAQUE_CU + 0.3)));
  drawNotices(g, NOTICES, t);
  const c = chip(plan, t);
  if (c && c.a > 0.01) T.drawLabel(g, c.text, 52, 88, 22, c.a * 0.85, '#fff6e6', 'left', 800);
  // A cut to the end card, so the keepers stay lit to the last frame of the road.
  T.veil(g, t >= TITLE_AT ? 1 : 0);
  endCardStage(g, t);
  T.drawEndCard(g, t, TITLE_AT, 'THE FASTEST ROAD', `Next · Ep ${NEXT.number}: ${NEXT.title}`, `Data: CoinGecko API · News: Solana Foundation, The Block, Decrypt, CoinDesk · as of ${plan.dataDate}`);
  T.drawCaption(g, CAPTIONS, t);
  T.drawSeriesMark(g, 'SOLANA STORIES · EP 1', easeOut(prog(t, OPENER_END, OPENER_END + 0.6)) * (1 - prog(t, TITLE_AT, TITLE_AT + 0.6)));
  drawGrain(g, t, state, W, H);
}

// --- Sound ------------------------------------------------------------------------------------------------------------

const P = { G2: 98.0, A2: 110.0, B2: 123.47, D3: 146.83, E3: 164.81, Fs3: 185.0, G3: 196.0, A3: 220.0, B3: 246.94, Cs4: 277.18, D4: 293.66, E4: 329.63, Fs4: 369.99, G4: 392.0, A4: 440.0 };
/** D major, a chord a scene: the summit, the kitchen, the gate, the clock, the name, the opening, the boom, the stop,
 *  the record, the storm, the fan, the fall (left hanging), the clock ticking on, the week ahead, home. */
export const CHORDS: readonly (readonly number[])[] = [
  [P.D3, P.A3, P.D4, P.Fs4],
  [P.B2, P.Fs3, P.B3, P.D4],
  [P.E3, P.B3, P.D4, P.G4],
  [P.A2, P.E3, P.A3, P.Cs4],
  [P.G2, P.D3, P.B3, P.D4],
  [P.D3, P.A3, P.D4, P.Fs4],
  [P.D3, P.A3, P.E4, P.Fs4],
  [P.E3, P.B3, P.E4, P.G4],
  [P.A2, P.E3, P.A3, P.Cs4],
  [P.B2, P.Fs3, P.B3, P.D4],
  [P.G2, P.D3, P.B3, P.D4],
  [P.Fs3, P.Cs4, P.Fs4, P.A4],
  [P.B2, P.Fs3, P.B3, P.D4],
  [P.G2, P.D3, P.G3, P.B3],
  [P.D3, P.A3, P.D4, P.Fs4],
];
export const DENSITY = [0.5, 0.12, 0.2, 0.35, 0.45, 0.4, 0.6, 0.35, 0.55, 0.3, 0.3, 0.2, 0.1, 0.45, 0.4];
/** The score stops dead with the road: in 2021, in each of 2022's three stops, and as FTX goes over, until the week
 *  ahead. */
export const STOPS: readonly { at: number; until: number }[] = [
  { at: STALL[0], until: STALL[1] },
  ...STUTTERS.map(([a, b]) => ({ at: a, until: b })),
  { at: FTX_FALL, until: WEEK_IN[0] - 0.15 },
];
/** The pulse drives the hook and the boom, rests in the kitchen, comes in as the tower lands, and drops out after FTX. */
const PULSE_FROM: Keys = [
  [0, 0.55],
  [S.idea, 0],
  [31.7, 0.3],
  [S.name, 0.35],
  [S.open, 0.45],
  [S.traffic, 0.85],
  [S.stall, 0.75],
  [S.storm, 0.45],
  [S.fan, 0.5],
  [S.fall, 0.25],
  [FTX_FALL, 0],
  [S.week, 0.5],
  [S.title, 0.3],
  [TITLE_AT, 0],
];
export const PULSE = (t: number): number => {
  let v = 0;
  for (const [from, level] of PULSE_FROM) if (t >= from) v = level;
  return v;
};

export function buildCues(): Cue[] {
  const c: Cue[] = [];
  const cue = (t: number, kind: Cue['kind'], level = 1, note = 0) => c.push({ t, kind, level, note });
  // The map opens the film; the hook climbs to the summit; the rewind.
  cue(0.1, 'shimmer', 0.35);
  cue(1.1, 'chime', 0.35, 0);
  cue(B.hook + 0.1, 'riser', 0.3, Math.round((PEAK_AT - B.hook) * 10));
  cue(PEAK_AT + 0.05, 'pop', 0.35, 2);
  for (const tb of HOOK_BEATS) if (tb >= OPENER_END - 0.6) cue(tb, 'clock', 0.2, Math.round(tb / BEAT));
  cue(REWIND[0], 'whoosh', 0.6);
  // The kitchen: its wall clock, the lamp, the mugs and the beer, and the dive into the notebook.
  for (let t = REWIND[1] + 0.05; t < DIVE[0] + 0.3; t += 1) cue(t, 'clock', 0.36, Math.round(t));
  cue(LAMP_ON, 'click', 0.5);
  cue(B.coffees + 0.6, 'pop', 0.22, 1);
  cue(B.coffees + 1.9, 'pop', 0.22, 3);
  cue(DIVE[0] + 0.05, 'whoosh', 0.5);
  // The gate: the page lifts off the road, the tags, the guards, and horns once "who came first" has been said.
  cue(15.45, 'shimmer', 0.3);
  cue(16.3, 'pop', 0.3, 1);
  cue(18.7, 'pop', 0.3, 2);
  cue(B.guards - 0.5, 'pop', 0.3, 0);
  [0, 0.14, 0.27].forEach((d, k) => cue(done('road') + 0.04 + d, 'horn', 0.6 - k * 0.1, k));
  // The clock: the tower rises and lands once its line is said, the arm reaches out, and the stamp starts.
  cue(B.build, 'riser', 0.45, 17);
  cue(31.7, 'boom', 0.5);
  cue(31.8, 'whoosh', 0.3);
  for (const f of FRONT) cue(f.at + SHOW + 0.04, 'pop', 0.35, 3 + f.lane);
  cue(OK_AT, 'pop', 0.28, 4);
  cue(GATE_UP[0], 'click', 0.4);
  cue(done('clock') + 0.05, 'chime', 0.4, 2);
  // The name, the beach and back.
  cue(37.65, 'shimmer', 0.45);
  cue(WHIP_OUT[0], 'whoosh', 0.55);
  cue(42.97, 'boom', 0.3);
  cue(WHIP_BACK[0], 'whoosh', 0.55);
  // The opening: the snip, the plaque, the coin into the slot, the gold line.
  cue(SNIP, 'click', 0.5);
  cue(PLAQUE_DOWN + 0.4, 'pop', 0.45, 3);
  for (let k = 0; k < 3; k++) cue(PLAQUE_DOWN + 0.5 + k * 0.11, 'tick', 0.18, k);
  cue(COIN.pop, 'chime', 0.3, 4);
  cue(COIN.slot, 'pop', 0.4, 4);
  cue(B.gold + 0.06, 'shimmer', 0.4);
  // The traffic: FTX rises with its founder on top; the stops pop up along the road.
  cue(56.4, 'riser', 0.3, 10);
  cue(57.55, 'pop', 0.3, 0);
  KIOSK_AT.forEach((a, k) => cue(a + 0.05, 'pop', 0.4, k + 1));
  // A trip's toll: the crumb's tiny tick into the slot.
  cue(CRUMB.slot, 'tick', 0.22, 6);
  // The bots pour in; horns as it jams; then the stop is silence, the score cut and the clock gone quiet.
  for (let k = 0; k < 6; k++) cue(B.bots + 0.1 + k * 0.3, 'click', 0.16);
  cue(STALL[0] - 0.7, 'horn', 0.25, 0);
  cue(STALL[0] - 0.45, 'horn', 0.22, 2);
  // The road starts again and the gold line climbs to a record, chiming once "a record anyway" is said.
  cue(STALL[1], 'shimmer', 0.35);
  cue(done('record') + 0.05, 'chime', 0.5, 4);
  // The storm, its three stops, and the plaque rattling once "wasn't kidding" is said.
  cue(S.storm + 0.3, 'whoosh', 0.45);
  for (const [a] of STUTTERS) cue(a, 'click', 0.3);
  for (let k = 0; k < 4; k++) cue(84.6 + k * 0.1, 'tick', 0.22, k);
  // The fan, and the sacks landing on his roof.
  cue(LOUD, 'pop', 0.25, 1);
  cue(B.sbf - 0.05, 'pop', 0.3, 2);
  for (const s of SACKS) cue(s.at + SACK_FALL, 'boom', 0.18);
  // The fall: cracks on "FTX", a rush as it goes over, and the crash as it hits the sea, after the word.
  cue(FTX_CRACK[0] + 0.25, 'click', 0.22);
  cue(FTX_CRACK[0] + 0.6, 'click', 0.22);
  cue(FTX_FALL + 0.4, 'whoosh', 0.45);
  cue(IMPACT, 'boom', 0.8);
  // The clock clicks on, like the kitchen lamp.
  cue(TICKING, 'click', 0.5);
  cue(KEEPER_LAMP, 'click', 0.25);
  cue(TICKING + 0.1, 'shimmer', 0.3);
  // The week ahead, stop by stop, and its question.
  cue(WEEK_IN[0] + 0.25, 'shimmer', 0.4);
  [B.comeback, B.rush, B.wall, B.question].forEach((a, k) => cue(a + 0.5, 'chime', 0.32, k + 1));
  cue(MAP_Q, 'pop', 0.4, 4);
  cue(PLAQUE_CU - 0.25, 'whoosh', 0.3);
  // The keepers' lamps.
  for (const kp of KEEPERS) cue(kp.at + 0.35, 'click', 0.3);
  // Each alert, a soft ping.
  for (const n of NOTICES) cue(n.at, 'tick', 0.3, 4);
  // The title, and the lamp.
  cue(TITLE_AT, 'shimmer', 0.6);
  cue(TITLE_AT + 0.2, 'chime', 0.8, 0);
  cue(TITLE_AT + 1.0, 'click', 0.6);
  cue(LIGHTS_OUT, 'click', 0.5);
  // The road's clock, beat by beat, wherever the road is running: quiet over the beach, up while the score is stopped
  // after FTX, softer under the week and the title, and on into the dark after the lamp.
  for (const tb of BEATS) {
    if (tb >= DURATION - 0.05) break;
    const beachy = tb > WHIP_OUT[0] && tb < WHIP_BACK[1];
    const hush = tb > FTX_FALL && tb < WEEK_IN[0] - 0.15;
    const level = beachy ? 0.14 : hush ? 0.42 : tb > WEEK_IN[0] ? 0.24 : 0.26;
    cue(tb, 'clock', level, Math.round(tau(tb) / BEAT));
  }
  return c.sort((a, b) => a.t - b.t);
}
