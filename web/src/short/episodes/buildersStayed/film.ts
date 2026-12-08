// Solana Stories Ep 2, The Builders Stayed: the narrated film.
//
// One idea: in the year after FTX, while the traders stayed away, the builders kept the road open and kept building on
// it; for ten months the road stayed quiet, and then it filled. Its own world (world.ts) is an alpine valley the road
// crosses on a viaduct, followed through one year; what arrives stays (the hotspots, the first shop's sign, the Saga
// shop, Visa's truck), so the valley fills up as the story goes.
//
// Every number is from the live story (story.ts): how busy the road is on each scene's day is Solana's DEX volume over
// SOL's market cap (turnover), so SOL's price never fills the road. The news comes as dated phone alerts. The film is
// cut to its narration (narration.ts, from tools/narrate), each beat on the word it belongs to. Real people are
// cartoons, named on screen for what they publicly did: Gary Gensler's SEC called SOL a security, and Anatoly
// Yakovenko unveiled the Saga phone.
//
// The road runs on its own clock (road time), which stands still while the road is frozen: its cars stop where they
// are, while the guards who restart it move in colour.

import { drawGrain } from '../../engine/assets.ts';
import { clamp, easeBack, easeInOut, easeOut, hash, lerp, prog } from '../../engine/kit.ts';
import { line } from '../../engine/narrated.ts';
import type { Cue } from '../../engine/score.ts';
import { STAGE_H as H, STAGE_W as W, type FilmAct, type FrameState } from '../../engine/types.ts';
import { EPISODES } from '../../episodes.ts';
import { drawNotices, type Notice } from '../../history/notice.ts';
import { drawOpener, OPENER_END } from '../../history/opener.ts';
import { drawFace, drawPerson } from '../../history/people.ts';
import * as T from '../../history/toon.ts';
import * as Fr from '../fastestRoad/world.ts';
import { NARRATION as N } from './narration.ts';
import { NEWS, SAGA, type Story } from './story.ts';
import * as Wd from './world.ts';

type G = CanvasRenderingContext2D;
type Pt = T.Pt;
type Valley = Wd.Valley;
const { ROAD, LIGHT } = Wd;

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
/** When the k-th `text` of line `id` is said: its caption word, timed against the voice by tools/narrate. */
function word(id: string, text: string, k = 0): number {
  const hit = (line(N, id).words ?? []).filter((w) => norm(w.text) === norm(text))[k];
  if (!hit) throw new Error(`The narration line "${id}" has no word "${text}" (#${k}).`);
  return hit.start;
}

const SCENES = [
  ['hook', 'The rush out'],
  ['gift', 'A present'],
  ['freeze', 'The freeze'],
  ['restart', 'Together'],
  ['helium', 'Spring'],
  ['sec', 'The storm'],
  ['shops', 'Summer'],
  ['visa', 'Visa'],
  ['quiet', 'Still quiet'],
  ['fill', 'It filled'],
  ['saga', 'The phone'],
  ['title', 'The builders stayed'],
] as const;
type SceneId = (typeof SCENES)[number][0];
/** A scene opens this long before its line. */
const LEAD = 0.45;

export const DURATION = N.duration;
export const ACTS: FilmAct[] = SCENES.map(([id, title], i) => ({ start: i === 0 ? 0 : at(id) - LEAD, title }));
const S = Object.fromEntries(SCENES.map(([id], i) => [id, ACTS[i].start])) as Record<SceneId, number>;
const CAPTIONS = N.lines.flatMap((l) => l.chunks);
/** A hard cut to the title, a breath after the last line. */
const TITLE_AT = done('title') + 1.3;
/** The builder under the title switches their lamp off just before the end. */
const LIGHTS_OUT = DURATION - 0.8;
const NEXT = EPISODES.find((e) => e.number === 3)!;

/** The beats, each on the word it belongs to. */
const B = {
  rushed: word('hook', 'rushed'),
  many: said('hook', 'Many'),
  builders: word('hook', 'builders'),
  kept: said('hook', 'and kept'),
  would: word('hook', 'Would'),
  crew: word('gift', 'builders'),
  artists: word('gift', 'artists'),
  collectors: word('gift', 'collectors'),
  present: word('gift', 'present'),
  bonk: word('gift', 'Bonk'),
  froze: word('freeze', 'froze'),
  guards: word('restart', 'guards'),
  together: word('restart', 'together'),
  helium: word('helium', 'Helium'),
  nearly: word('helium', 'nearly'),
  million: word('helium', 'million'),
  gary: word('sec', 'Gary'),
  security: word('sec', 'security'),
  robinhood: word('sec', 'Robinhood'),
  dropped: word('sec', 'dropped'),
  plugged: word('shops', 'plugged'),
  cards: said('shops', 'Cards'),
  bite: word('shops', 'bite'),
  speck: word('shops', 'speck'),
  visa: word('visa', 'Visa'),
  money: word('visa', 'money'),
  quiet: word('quiet', 'quiet'),
  filled: word('fill', 'filled'),
  toly: word('saga', "Anatoly's"),
  slowly: word('saga', 'slowly'),
  bonk2: word('saga', 'Bonk'),
  worth: word('saga', 'worth'),
  inUs: word('saga', 'In'),
  sold: word('saga', 'sold'),
  stayed: said('title', 'The builders'),
  now: word('title', 'Now'),
  everyone: word('title', 'everyone'),
  all: word('title', 'all'),
};

/** On "rushed", every trader's car on the road turns at once and races back out for the exit. */
const TURN = B.rushed - 0.05;
/** The cut to the snowy morning a month on, on "and kept the road open". */
const MORNING = B.kept - 0.1;
/** The road stands still while it's frozen: from "froze" until the guards throw their levers on "together". */
const FREEZE = [B.froze - 0.05, B.together + 0.12] as const;
/** The till's close-up, cut in on "Cards" and held past "speck". */
const TILL_SET = [B.cards - 0.12, S.visa] as const;
/** The cut in to the phone and the sack side by side, on "worth more than the phone"; back out on "In the US". */
const SAGA_SET = [B.worth - 0.15, B.inUs - 0.12] as const;
/** "The traders left": back to the hook's night, a year before, its frame and its story time running on: the red
 *  ribbon of tail lights climbing out over the pass above the empty road, gone by "left", the pass empty after. */
const REPRISE = [S.title, B.stayed - 0.1] as const;
/** The hook's story time where the reprise picks up: the road just emptied (the last car is off it 1.3 s after the
 *  turn), the last cars starting up the switchbacks. */
const REPRISE_OF = TURN + 1.34;
/** From here on, the cars joining the road come down over the pass. */
const POUR_FROM = at('title');

const frozen = (t: number) => t >= FREEZE[0] && t < FREEZE[1];
/** Road time: the world's clock, which stops dead while the road is frozen. */
const roadTime = (t: number) => (t < FREEZE[0] ? t : t < FREEZE[1] ? FREEZE[0] : t - (FREEZE[1] - FREEZE[0]));

// --- Keys and dates --------------------------------------------------------------------------------------------------

type Keys = readonly (readonly [number, number])[];

const DAY_MS = 86_400_000;
const dayMs = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`);
const toDay = (ms: number) => new Date(Math.round(ms / DAY_MS) * DAY_MS);
const isoOf = (ms: number) => toDay(ms).toISOString().slice(0, 10);
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const monthYear = (ms: number) => `${MONTHS[toDay(ms).getUTCMonth()]} ${toDay(ms).getUTCFullYear()}`;

/** The story's day: each scene sits on its own, and the fill runs from November 1 into December 2023 (`run`), the
 *  busiest month yet, reaching the Saga shop's December 15 as the road fills up. The road's traffic follows it, so the
 *  reprise's year-old pass is the corner's alone (see chip). */
const DATES: readonly { t: number; day: string; run?: boolean }[] = [
  { t: 0, day: '2022-11-08' },
  { t: MORNING, day: '2022-12-10' },
  { t: S.gift, day: NEWS.bonk },
  { t: S.freeze, day: NEWS.outage },
  { t: S.helium, day: NEWS.helium },
  { t: S.sec, day: NEWS.sec },
  { t: B.robinhood, day: NEWS.robinhood },
  { t: S.shops, day: NEWS.shopify },
  { t: S.visa, day: NEWS.visa },
  { t: S.quiet, day: '2023-10-15' },
  { t: S.fill, day: '2023-11-01', run: true },
  { t: B.filled, day: NEWS.saga },
  { t: REPRISE[1], day: '2023-12-20' },
  { t: TITLE_AT, day: '2023-12-31' },
];
for (let i = 1; i < DATES.length; i++) if (DATES[i].t < DATES[i - 1].t) throw new Error(`Dates out of order at ${DATES[i].t}.`);
function DATE(t: number): number {
  let i = 0;
  while (i < DATES.length - 1 && t >= DATES[i + 1].t) i++;
  const a = DATES[i];
  const b = DATES[i + 1];
  return a.run && b ? lerp(dayMs(a.day), dayMs(b.day), prog(t, a.t, b.t)) : dayMs(a.day);
}

// --- The light and the weather -----------------------------------------------------------------------------------------
//
// All of story time `ts`: the reprise shows a moment of the hook while film time runs on.

function lightAt(ts: number): Valley {
  if (ts < MORNING) return Wd.valleyAt(LIGHT.xmas);
  if (ts < S.gift) return Wd.valleyAt(LIGHT.winter);
  if (ts < S.freeze) return Wd.valleyAt(LIGHT.xmas);
  // February: a cloudless day, so the freeze has all its colour to drain.
  if (ts < S.helium) return Wd.valleyAt(LIGHT.clear);
  if (ts < S.sec) return Wd.mixLights(LIGHT.clear, LIGHT.spring, easeInOut(prog(ts, S.helium, S.helium + 1.6)));
  if (ts < S.shops) return Wd.valleyAt(LIGHT.storm);
  if (ts < S.visa) return Wd.valleyAt(LIGHT.summer);
  // September's first turned leaves, then October.
  if (ts < S.quiet) return Wd.mixLights(LIGHT.summer, LIGHT.autumn, 0.55);
  return Wd.mixLights(LIGHT.autumn, LIGHT.december, easeInOut(prog(ts, B.filled, B.filled + 2.2)));
}

const snowAt = (ts: number) =>
  ts < MORNING ? 0.3 * prog(ts, 6.6, 8.2) : ts < S.gift ? 0.55 : ts < S.freeze ? 0.25 : ts < S.fill ? 0 : 0.4 * prog(ts, B.filled + 1, B.filled + 2.2);
const rainAt = (ts: number) => (ts >= S.sec && ts < S.shops ? easeOut(prog(ts, S.sec, S.sec + 0.4)) : 0);
const stormAt = (ts: number) => (ts >= S.sec && ts < S.shops ? 1 : 0);
const leavesAt = (ts: number) => (ts < S.visa ? 0 : ts < S.quiet ? 0.5 : 1 - prog(ts, B.filled + 0.8, B.filled + 2));
/** The festoon: on for Christmas, down by February, back on as the road fills in December. */
const festoonAt = (ts: number) =>
  ts >= S.gift && ts < S.freeze ? easeOut(prog(ts, S.gift + 0.25, S.gift + 1.25)) : easeOut(prog(ts, B.filled + 1.4, B.filled + 2.4));

/** The builders' plough on the snowy morning, clearing the road ahead of them as they shovel behind it. */
const PLOUGH = [MORNING, B.would + 1.4] as const;
const ploughX = (ts: number) => lerp(660, 1360, prog(ts, PLOUGH[0], PLOUGH[1]));

/** Snow lying on the road, and the stretch the plough has cleared. */
function roadSnowAt(ts: number): { depth: number; x0: number; x1: number } {
  if (ts < MORNING) return { depth: 0.5 * prog(ts, 7.0, 9.6), x0: 0, x1: 0 };
  if (ts < S.gift) return { depth: 1, x0: 290, x1: ploughX(ts) + 34 };
  if (ts < S.freeze) return { depth: 0.45, x0: 0, x1: 0 };
  // February's dusting, gone with the thaw.
  if (ts < S.sec) return { depth: 0.25 * (1 - prog(ts, S.helium + 0.2, S.helium + 1.5)), x0: 0, x1: 0 };
  return { depth: ts < S.fill ? 0 : 0.3 * prog(ts, B.filled + 1.2, B.filled + 2.6), x0: 0, x1: 0 };
}

/** Helium's hotspots: the first three light one by one as it moves in, and the rest flood on with "nearly a million",
 *  in a wave out from the first three, the chalets' antennas rising with them. A spot's `at` (0..1) is its turn in the
 *  wave; this is how long it has been lit. */
const FIRST_AT = [B.helium + 0.15, B.helium + 0.55, B.helium + 0.95] as const;
const FLOOD = 1.6;
const spotAge = (ts: number, at: number) => ts - (B.million - 0.1 + at * FLOOD);
const heliumAt = (ts: number) => easeInOut(prog(ts, B.million - 0.1, B.million - 0.1 + FLOOD));
/** The road's lamps come on after dark. */
const lampsAt = (s: Valley) => prog(s.lit, 0.4, 0.8);

// --- The camera ----------------------------------------------------------------------------------------------------------
//
// Keys of zoom and focus, eased from one to the next. Two keys a hair apart are a cut.

interface Shot {
  zoom: number;
  focus: Pt;
}
/** The world runs on below the stage, so shots may look this far past its bottom edge, to lift the road and the people
 *  on the verge clear of the captions. */
const BELOW = 70;
function framed(zoom: number, f: Pt): Shot {
  const hw = W / 2 / zoom;
  const hh = H / 2 / zoom;
  return { zoom, focus: { x: clamp(f.x, hw, W - hw), y: clamp(f.y, hh, H + BELOW - hh) } };
}

/** The whole valley, the road above the captions. */
const WIDE: Pt = { x: 640, y: 392 };
/** After the rush: the switchbacks in the left third, the ribbon of tail lights climbing to the pass, the road empty,
 *  Robinhood's kiosk just out past the right edge. The reprise and the close come back to this very frame. */
const RUSH_SHOT: Pt = { x: 470, y: 385 };
const RUSH_ZOOM = 1.36;
/** The builders on the road at night. */
const CREW: Pt = { x: 640, y: 492 };
/** The pass and its switchbacks, high on the left: empty on "Would anyone come back?", pouring at the end. */
const PASS_SHOT: Pt = { x: 400, y: 410 };
/** Christmas, close: the builders, the artist and the collector together, and the present landing among them. */
const GIFT_AT: Pt = { x: 655, y: 466 };
const GIFT_ZOOM = 2.1;
const FREEZE_AT: Pt = { x: 640, y: 440 };
/** The guards at their levers on the verge, the plain shops across the road behind them. */
const LEVER_AT: Pt = { x: 540, y: 560 };
/** Helium's first three hotspots, close, in open ground past the third shop, framed a little to their left so
 *  Robinhood's kiosk stays out until the pull-back; then halfway out over the valley, the first three in the middle,
 *  for the flood. */
const HELIUM_AT: Pt = { x: Wd.HELIUM.x - 65, y: 452 };
const FLOOD_AT: Pt = { x: Wd.HELIUM.x - 40, y: 440 };
const FLOOD_ZOOM = 1.7;
/** Gensler and the coin on the verge, then pushed in on the kiosk across the road, a third of the frame wide. */
const STAMP_AT: Pt = { x: 366, y: 560 };
const KIOSK_AT: Pt = { x: 1000, y: 458 };
const KIOSK_ZOOM = 3.4;
/** The builder plugging in the first shop, tight on them and the socket; then all three shops. */
const PLUG_AT: Pt = { x: 268, y: 470 };
const PLUG_ZOOM = 3.6;
const SHOPS_AT: Pt = { x: 470, y: 452 };
/** "Even Visa": a mid-shot tracking the truck, a third of the frame wide and framed low, so the shop signs stay above
 *  the top edge; as it brakes, a push in on it stopped between the Saga shop and the kiosk, against the chalets and the
 *  trees, the builder who waves it in at its cab. */
const VISA_ZOOM = 3.4;
const VISA_Y = 524;
const VISA_SETTLE = { zoom: 4.2, x: 796, y: 506 } as const;
function visaShot(t: number): Shot {
  const settle = easeInOut(prog(t, TRUCK.stop - TRUCK.brake, TRUCK.stop));
  return framed(lerp(VISA_ZOOM, VISA_SETTLE.zoom, settle), {
    x: lerp(truckX(t) + 30, VISA_SETTLE.x, settle),
    y: lerp(VISA_Y, VISA_SETTLE.y, settle),
  });
}
/** One builder at the foot of the viaduct, their back to us, watching the road above them. */
const LOOKOUT: Pt = { x: 480, y: 540 };
const WATCHER = { x: 410, y: 668, s: 1.8 } as const;
/** The Saga shop, the third along: its sign up and its boxes in a deep display window from the summer on, its door
 *  open and lit in December. */
const SAGA_SHOP = Wd.SHOPS[2].x;
const SAGA_WIN = Wd.shopWindow(SAGA_SHOP);
const SAGA_SHOW = { x: SAGA_WIN.x - 4, y: SAGA_WIN.y, w: SAGA_WIN.w + 8, h: 36 } as const;
const SAGA_DOOR = { x: SAGA_SHOP + 18, y: SAGA_WIN.y, w: 20, h: ROAD.rail + 2 - SAGA_WIN.y } as const;
/** The shop's front, close: the window on the left, Anatoly in the door with his name beside him, the sign above, and
 *  the far lane's headlight beams sweeping across its front. Visa's truck is parked further on, out of the shot. */
const SAGA_AT: Pt = { x: SAGA_SHOP + 6, y: 462 };
const SAGA_ZOOM = 4.6;
/** "The builders stayed": the four of them and their plough out in the snow in front of the viaduct, framed under its
 *  deck, so nothing shows but them, the plough and the pillars: no road, no traffic, no signs. (The world is drawn
 *  far enough below the stage for this one shot, which looks past `framed`'s limit.) */
const PORTRAIT = { zoom: 2.3, focus: { x: 622, y: 742 } } as const;
const CLOSE_CREW = { x: [556, 642, 742, 828], y: 818, s: 1.9 } as const;
const CLOSE_PLOUGH = { x: 440, y: 818, s: 1.45 } as const;
/** On "Now everyone" the camera pulls back and up to the hook's own frame, so the headlights' gold ribbon comes down
 *  the very switchbacks the red one climbed; held there through "all at once" to the cut. */
const PULL = [B.now, B.now + 2.2] as const;
/** The rise off the portrait takes this long, so the builders leave through the caption band in a moment. */
const RISE = 1.2;
function closeShot(t: number): Shot {
  const hook = framed(RUSH_ZOOM * (1 + 0.012 * prog(t, PULL[1], TITLE_AT)), RUSH_SHOT);
  const e = easeInOut(prog(t, PULL[0], PULL[1]));
  const up = easeInOut(prog(t, PULL[0], PULL[0] + RISE));
  const zoom = PORTRAIT.zoom * (1 + 0.012 * prog(t, REPRISE[1], PULL[0]));
  return {
    zoom: lerp(zoom, hook.zoom, e),
    focus: { x: lerp(PORTRAIT.focus.x, hook.focus.x, e), y: lerp(PORTRAIT.focus.y, hook.focus.y, up) },
  };
}

const CAM: readonly (readonly [number, number, Pt])[] = [
  // The traders' cars drive into the valley; on "rushed" they all turn and race out over the pass, the camera drifting
  // after them to the switchbacks, held on the ribbon of tail lights over the empty road before the cut.
  [0, 1.0, WIDE],
  [TURN, 1.0, WIDE],
  [TURN + 1.35, RUSH_ZOOM, RUSH_SHOT],
  [B.many - 0.001, RUSH_ZOOM * 1.008, RUSH_SHOT],
  // "Many of its builders stayed anyway": a cut in on them on the dark road, lamps clicking on.
  [B.many, 2.1, CREW],
  [MORNING - 0.001, 2.16, CREW],
  // "and kept the road open": the snowy morning, along the road with the plough; up to the empty pass on "Would".
  [MORNING, 1.45, { x: 560, y: 470 }],
  [B.would, 1.45, { x: 700, y: 470 }],
  [B.would + 1.1, 1.3, PASS_SHOT],
  [S.gift - 0.001, 1.3, PASS_SHOT],
  // Christmas: the valley, then in close on all of them, held while the present lands.
  [S.gift, 1.0, WIDE],
  [B.crew - 1.3, 1.0, WIDE],
  [B.crew - 0.1, GIFT_ZOOM, GIFT_AT],
  // A cut to February's clear day over the road; a cut to the guards at their levers on "guards".
  [S.freeze - 0.001, GIFT_ZOOM, GIFT_AT],
  [S.freeze, 1.15, FREEZE_AT],
  [B.guards - 0.001, 1.15, FREEZE_AT],
  [B.guards, 2.0, LEVER_AT],
  [S.helium - 0.001, 2.04, LEVER_AT],
  // Spring: in tight on Helium's first hotspot as its mast goes up and its signal rings out, then the two beside it;
  // halfway out on "nearly a million", close enough that the rest read as rings rippling out across the valley.
  [S.helium, 3.0, HELIUM_AT],
  [B.nearly - 0.1, 2.9, HELIUM_AT],
  [B.million + 0.9, FLOOD_ZOOM, FLOOD_AT],
  [S.sec - 0.001, FLOOD_ZOOM * 1.02, FLOOD_AT],
  // The storm: Gensler and the coin; across and in to the kiosk, landing before Robinhood's shutter drops on SOL.
  [S.sec, 1.75, STAMP_AT],
  [B.robinhood - 0.55, 1.75, STAMP_AT],
  [B.robinhood + 0.35, KIOSK_ZOOM, KIOSK_AT],
  [S.shops - 0.001, KIOSK_ZOOM * 1.02, KIOSK_AT],
  // Summer at the shops: in close on the builder plugging the first one in, out to all three as its sign drops (the
  // till is a set of its own); Visa's truck along the road.
  [S.shops, PLUG_ZOOM, PLUG_AT],
  [B.plugged + 0.3, PLUG_ZOOM * 1.02, PLUG_AT],
  [B.plugged + 1.3, 1.75, SHOPS_AT],
  [TILL_SET[0], 1.78, SHOPS_AT],
  // (Visa's truck is a tracking shot of its own: see `visaShot`.)
  // The quiet and the fill, over one builder's shoulder; a cut across the full road to the Saga shop's front on "Saga",
  // held, drifting in, to the end of the line. (The cut in to the phone and the sack, and the reprise, are sets of
  // their own.)
  [S.quiet, 1.8, LOOKOUT],
  [S.saga - 0.001, 1.84, LOOKOUT],
  [S.saga, SAGA_ZOOM, SAGA_AT],
  [S.title - 0.001, SAGA_ZOOM * 1.04, SAGA_AT],
  // (The reprise is the hook's frame, and the close a shot of its own: see `closeShot`.)
];
for (let i = 1; i < CAM.length; i++) if (CAM[i][0] < CAM[i - 1][0]) throw new Error(`Camera keys out of order at ${CAM[i][0]}.`);

function shotAt(t: number): Shot {
  if (t >= S.visa && t < S.quiet) return visaShot(t);
  if (t >= REPRISE[1]) return closeShot(t);
  let i = 0;
  while (i < CAM.length - 1 && t >= CAM[i + 1][0]) i++;
  const [t0, z0, f0] = CAM[i];
  const next = CAM[i + 1];
  const e = next ? easeInOut(prog(t, t0, next[0])) : 0;
  const zoom = next ? lerp(z0, next[1], e) : z0;
  const f = next ? { x: lerp(f0.x, next[2].x, e), y: lerp(f0.y, next[2].y, e) } : f0;
  return framed(zoom, f);
}
function withShot(g: G, shot: Shot, draw: () => void): void {
  g.save();
  g.translate(W / 2, H / 2);
  g.scale(shot.zoom, shot.zoom);
  g.translate(-shot.focus.x, -shot.focus.y);
  draw();
  g.restore();
}

// --- Traffic -----------------------------------------------------------------------------------------------------------
//
// A stream of cars per lane, all at the road's speed, so none closes on another: each joins at an edge `gap` px behind
// the last, and its x is how far the road has driven since. The gap is the day's turnover against December 2023's
// busiest week, so the road is as busy as Solana's trading was. In the hook the traders' cars all turn round at once
// and race back out over the pass; at the end the cars joining the road come down over it.

const LANES = [
  { y: ROAD.far, s: 0.96 },
  { y: ROAD.near, s: 1.03 },
] as const;
/** Cars are kept this far past the frame's edges. */
const EDGE = 150;
const TICK = 1 / 120;
const V = 230;
const BODIES = ['#ff7a5c', '#5fd3c0', '#ffc145', '#b59cff', '#6cc3ff', '#f3e6c8', '#ff9fb2'];
const DRIVERS = ['#ffc145', '#b59cff', '#5fd3c0', '#ff9f7a', '#8fd0ff'];
const bodyOf = (id: number) => BODIES[Math.floor(hash(id * 5.3 + 11) * BODIES.length)];
const driverOf = (id: number) => DRIVERS[Math.floor(hash(id * 2.9 + 5) * DRIVERS.length)];
/** The gap between cars for a day's turnover: December 2023's busiest week packs them a car and a half apart. */
const gapOf = (traffic: number, max: number) => clamp((125 * max) / Math.max(traffic, 1e-9), 125, 1400);
/** "All at once": the last cars join bumper to bumper. */
const PACKED = 84;
/** A car joining off the left edge comes into view about this long after, so it's spaced for the day it's seen. */
const IN_VIEW = 1.5;
/** From the lookout, where the quiet and the fill are watched, a car takes this long to reach the middle of the frame. */
const TO_MIDDLE = (LOOKOUT.x + EDGE) / V;
const seenAfter = (e: number) => (e >= S.quiet && e < S.saga ? TO_MIDDLE : IN_VIEW);

interface Entry {
  id: number;
  e: number;
}
interface Stream {
  t0: number;
  /** How far the road has driven by each tick, px. */
  d: Float64Array;
  lanes: Entry[][];
}
interface CarNow {
  id: number;
  x: number;
}

function sampleTab(tab: Float64Array, t0: number, t: number): number {
  const f = clamp((t - t0) / TICK, 0, tab.length - 1.001);
  const i = Math.floor(f);
  return lerp(tab[i], tab[i + 1], f - i);
}
const driven = (st: Stream, t: number) => sampleTab(st.d, st.t0, t);

interface StreamSpec {
  t0: number;
  t1: number;
  speed: (t: number) => number;
  gap: (e: number) => number;
  /** Whether a car may join this lane at this moment (the gap's rhythm runs on either way). */
  joins: (lane: number, e: number) => boolean;
  idBase: number;
}
function buildStream(sp: StreamSpec): Stream {
  const n = Math.ceil((sp.t1 - sp.t0) / TICK) + 2;
  const d = new Float64Array(n);
  for (let i = 1; i < n; i++) d[i] = d[i - 1] + sp.speed(sp.t0 + (i - 0.5) * TICK) * TICK;
  const st: Stream = { t0: sp.t0, d, lanes: [[], []] };
  // A car joins as soon as the road has opened the moment's gap behind the last one, so the stream thickens the moment
  // the traffic does, however long the gap before it was.
  for (const L of [0, 1]) {
    let k = 0;
    let last = -Infinity;
    for (let i = Math.round((L * 0.55) / TICK); i < n; i++) {
      const e = sp.t0 + i * TICK;
      if (e >= sp.t1) break;
      if (frozen(e) || d[i] - last < sp.gap(e) * (0.78 + 0.44 * hash(k * 7.13 + L * 0.37 + sp.idBase))) continue;
      if (sp.joins(L, e)) st.lanes[L].push({ id: sp.idBase + k * 2 + L, e });
      last = d[i];
      k++;
    }
  }
  return st;
}

/** The hook's traders drive into the valley at the road's speed until TURN. Then every car in sight turns on the spot
 *  (FLIP s) and races back for the exit, flat out after RUSH.ramp s; one past the right edge is gone for good. A car
 *  leaves the road here, off the left edge, and climbs the switchbacks to the pass in CLIMB s. */
const FLIP = 0.14;
const RUSH = { v: 1400, ramp: 0.4 } as const;
const EXIT_X = -40;
const CLIMB = 1.3;
/** How far the cars have raced back by `t`, and when they had raced `d`. */
function rushedFor(t: number): number {
  const u = t - TURN - FLIP;
  if (u <= 0) return 0;
  return u < RUSH.ramp ? (RUSH.v * u * u) / (2 * RUSH.ramp) : RUSH.v * (u - RUSH.ramp / 2);
}
function rushedBy(d: number): number {
  const d0 = (RUSH.v * RUSH.ramp) / 2;
  return TURN + FLIP + (d <= 0 ? 0 : d < d0 ? Math.sqrt((2 * RUSH.ramp * d) / RUSH.v) : RUSH.ramp + (d - d0) / RUSH.v);
}
/** At the end, a car comes down the switchbacks in DESCEND s and joins the road. */
const DESCEND = 3.0;
const DESC_RATE = 1 / (DESCEND - 0.15);
/** "All at once": the road is packed past the foot of the switchbacks, so from JAM no car coming down gets on. They
 *  stop nose to tail, the queue growing up the mountain as more come over the pass; from "everyone" they come over
 *  thicker than any road could take them. The switchbacks' lowest legs are hidden by the hills, so the queue's front is
 *  the first hairpin in sight, where the ribbon is seen to stop. */
const JAM = B.all - 0.05;
const QUEUE = { front: 0.6, gap: 0.017, soft: 0.012 } as const;
const RUSH_IN = { from: B.everyone - 0.3, every: 0.2, id: 9000 } as const;

/** No car crosses a character, a name or a payoff while its line plays. A car joins at the left edge and is in view
 *  about 0.7 s on, so a car joining at `e` is behind the Christmas group (x 350–960) 2.2–4.8 s later. The road stays
 *  empty from the morning, so "Would anyone come back?" is asked over an empty road, through Christmas, until cars can
 *  reach the freeze without passing behind the group; empty from the thaw through the storm, so none crosses Helium's
 *  hotspots, Gensler, his name, the coin or the kiosk (April and June were quiet months); clear around the builder
 *  plugging in the first shop; and clear while Visa's truck drives in. The near lane stays clear for the builders until
 *  the freeze. */
const QUIET_CLEAR = [MORNING, S.freeze - 2.4] as const;
const SPRING_CLEAR = [FREEZE[1], B.robinhood - 1.1] as const;
const PLUG_CLEAR = [S.shops - 2.7, B.plugged + 0.3] as const;
const VISA_CLEAR = [S.visa - 6.5, S.quiet - 1.5] as const;
const CLEAR = [QUIET_CLEAR, SPRING_CLEAR, PLUG_CLEAR, VISA_CLEAR] as const;
const clearAt = (e: number) => CLEAR.some(([a, b]) => e >= a && e < b);
const joinsMain = (L: number, e: number) => !(L === 1 && e < S.freeze) && !clearAt(e);
/** The road: stopped dead in the freeze; lurching back to life as the guards throw their levers, so the one car that
 *  was stuck is away before Helium's close-up; crawling as it packs up at the very end. */
const THAW_SURGE = 1.8;
const mainSpeed = (t: number) =>
  frozen(t)
    ? 0
    : V * (1 + THAW_SURGE * Math.sin(Math.PI * prog(t, FREEZE[1], S.helium))) * lerp(1, 0.5, easeInOut(prog(t, B.all - 0.3, B.all + 1.2)));
const brakeAt = (t: number) => (frozen(t) ? 1 : prog(t, B.all - 0.3, B.all + 0.2));

// --- The plan ----------------------------------------------------------------------------------------------------------

/** A car coming down the switchbacks at the end: over the pass at `a`; it gets onto the road at `merge`, or, when the
 *  road is packed, never, and waits in the queue at the bottom. */
interface Pour {
  id: number;
  a: number;
  merge: number | null;
}

export interface Plan {
  hook: Stream;
  main: Stream;
  pour: Pour[];
}

export function planFilm(story: Story): Plan {
  const hookGap = gapOf(story.traffic('2022-11-08'), story.trafficMax);
  const hook = buildStream({ t0: -8, t1: TURN, speed: () => V, gap: () => hookGap, joins: () => true, idBase: 5000 });
  const gap = (e: number) => (e >= B.all - 0.6 ? PACKED : gapOf(story.traffic(isoOf(DATE(e + seenAfter(e)))), story.trafficMax));
  const main = buildStream({ t0: MORNING, t1: DURATION + 0.5, speed: mainSpeed, gap, joins: joinsMain, idBase: 1000 });
  return { hook, main, pour: pourOf(main) };
}

/** Until the jam, each car joining the road came down over the pass first; from "everyone" more pour over than the road
 *  takes. A car already past the queue's front when the jam comes gets on; the rest wait. In the order they come over,
 *  which is the queue's order. */
function pourOf(main: Stream): Pour[] {
  const out: Pour[] = [];
  const getsOn = (a: number) => a + (1 - QUEUE.front) / DESC_RATE < JAM;
  for (const L of [0, 1])
    for (const en of main.lanes[L]) {
      if (en.e < POUR_FROM) continue;
      const a = en.e - DESCEND;
      if (a >= JAM) break;
      out.push({ id: en.id, a, merge: en.e < JAM || getsOn(a) ? en.e - 0.15 : null });
    }
  for (let k = 0; RUSH_IN.from + k * RUSH_IN.every < DURATION; k++) {
    const a = RUSH_IN.from + k * RUSH_IN.every;
    out.push({ id: RUSH_IN.id + k, a, merge: getsOn(a) ? a + 1 / DESC_RATE : null });
  }
  return out.sort((p, q) => p.a - q.a);
}

function mainCars(st: Stream, t: number): CarNow[][] {
  const out: CarNow[][] = [[], []];
  const dt = driven(st, t);
  for (const L of [0, 1])
    for (const en of st.lanes[L]) {
      if (en.e > t) break;
      const x = -EDGE + dt - driven(st, en.e);
      if (x <= W + EDGE) out[L].push({ id: en.id, x });
    }
  return out;
}

interface HookCar extends CarNow {
  /** Which way it faces: 1 right, -1 left, between while it turns. */
  face: number;
  speed: number;
}
/** The traders' cars on the road, and those climbing to the pass (u 0..1) once the rush has taken them off it. */
function hookCars(st: Stream, t: number): { road: HookCar[][]; climbing: { id: number; u: number }[] } {
  const road: HookCar[][] = [[], []];
  const climbing: { id: number; u: number }[] = [];
  const t0 = Math.min(t, TURN);
  const dt = driven(st, t0);
  const back = rushedFor(t);
  const face = Math.cos(Math.PI * prog(t, TURN, TURN + FLIP));
  const speed = prog(t, TURN + FLIP, TURN + FLIP + RUSH.ramp);
  for (const L of [0, 1])
    for (const en of st.lanes[L]) {
      if (en.e > t0) break;
      const x0 = -EDGE + dt - driven(st, en.e);
      if (t < TURN) {
        if (x0 <= W + EDGE) road[L].push({ id: en.id, x: x0, face: 1, speed: 0 });
        continue;
      }
      if (x0 - 40 > W) continue;
      const out = x0 - EXIT_X;
      if (back < out) {
        road[L].push({ id: en.id, x: x0 - back, face, speed });
        continue;
      }
      const u = (t - rushedBy(out)) / CLIMB;
      if (u >= 0 && u < 1) climbing.push({ id: en.id, u });
    }
  return { road, climbing };
}

/** The smooth larger of two, `w` wide: a car easing to a stop at its place in the queue. */
const softMax = (a: number, b: number, w: number) => (a + b + Math.sqrt((a - b) ** 2 + w * w)) / 2;

/** The cars coming down over the pass at the end: each gets onto the road when its turn in the stream comes, until the
 *  jam; after it they stop nose to tail, each in its place in the queue, brake lights on (`stop`). */
function descending(pour: readonly Pour[], t: number): { id: number; u: number; stop: number }[] {
  const out: { id: number; u: number; stop: number }[] = [];
  let place = 0;
  for (const p of pour) {
    if (p.a > t) break;
    const free = 1 - (t - p.a) * DESC_RATE;
    if (p.merge !== null) {
      if (t < p.merge) out.push({ id: p.id, u: free, stop: 0 });
      continue;
    }
    const spot = QUEUE.front + place * QUEUE.gap;
    const u = softMax(free, spot, QUEUE.soft);
    out.push({ id: p.id, u, stop: clamp(1 - (u - spot) / 0.02) });
    place++;
  }
  return out;
}

/** A stream on the switchbacks as one ribbon of light, from its last car to its first: tail lights climbing out (red),
 *  headlights coming down (gold). It stops short of the pass, where each car fades. */
/** The switchbacks from u0 to u1, just above the road surface. */
function passPath(g: G, u0: number, u1: number): void {
  g.beginPath();
  for (let u = u0; ; u = Math.min(u1, u + 0.005)) {
    const p = Wd.passPoint(u);
    if (u === u0) g.moveTo(p.x, p.y - 2);
    else g.lineTo(p.x, p.y - 2);
    if (u >= u1) break;
  }
}
/** The highest point of the switchbacks the ribbons reach, below the pass's notch. */
const RIBBON_TOP = 0.92;
/** Coming home, the switchbacks show as dark road on the snow, so the headlights read on it and a stretch the cars have
 *  left shows empty. */
function passBed(g: G, a: number): void {
  if (a <= 0.01) return;
  passPath(g, 0.3, RIBBON_TOP);
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = `rgba(14, 16, 44, ${0.62 * a})`;
  g.lineWidth = 30;
  g.stroke();
  g.restore();
}
/** The traders' tail lights climbing away, one red ribbon; or the headlights coming home, amber, one ribbon to each run
 *  of cars close together, so when the front stops the road below it shows dark and the cars bunch behind it. */
function passRibbon(g: G, us: readonly number[], up: boolean, s: Valley): void {
  if (us.length === 0) return;
  const runs: [number, number][] = [];
  for (const u of [...us].sort((p, q) => p - q)) {
    const last = runs[runs.length - 1];
    if (last && (up || u - last[1] <= 0.1)) last[1] = u;
    else runs.push([u, u]);
  }
  const color = up ? '#ff3b4e' : '#ffae2b';
  const a = Math.max(0.45, s.lit);
  g.save();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  for (const [r0, r1] of runs) {
    const u0 = clamp(r0 - (up ? 0 : 0.012));
    const u1 = Math.min(RIBBON_TOP, r1 + (up ? 0 : 0.012));
    if (u1 <= u0) continue;
    passPath(g, u0, u1);
    g.strokeStyle = T.withAlpha(color, 0.3 * a);
    g.lineWidth = 26;
    g.stroke();
    g.strokeStyle = T.withAlpha(color, 0.95 * a);
    g.lineWidth = 7;
    g.stroke();
    if (!up) {
      g.strokeStyle = T.withAlpha('#fff1c4', 0.9 * a);
      g.lineWidth = 2.2;
      g.stroke();
    }
  }
  g.restore();
}

/** A small car on the switchbacks: climbing (tail lights) or coming down (headlights), its brake lights on as it stops
 *  in the queue. */
function passCar(g: G, id: number, u: number, up: boolean, s: Valley, stop = 0): void {
  const p = Wd.passPoint(u);
  const face = up ? p.dir : -p.dir;
  const a = 1 - prog(u, 0.9, 1);
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  g.translate(p.x, p.y);
  g.scale(face, 1);
  Wd.drawCar(g, 0, 0, p.s, { color: bodyOf(id), lights: up ? 0 : 1 }, s);
  g.restore();
  if (up) T.drawGlow(g, '#ff3b4e', p.x - face * 34 * p.s, p.y - 14 * p.s, 6 + 30 * p.s, 0.75 * a * Math.max(0.35, s.lit));
  else T.drawGlow(g, '#fff1c4', p.x + face * 36 * p.s, p.y - 14 * p.s, 8 + 34 * p.s, 0.8 * a * Math.max(0.35, s.lit));
  if (!up && stop > 0.01) T.drawGlow(g, '#ff2a3c', p.x - face * 34 * p.s, p.y - 12 * p.s, 9 + 44 * p.s, 0.95 * stop * a * Math.max(0.35, s.lit));
}

// --- The people ----------------------------------------------------------------------------------------------------------

/** Ep 1's four keepers, now in winter gear. */
const LOOKS: readonly Wd.BuilderLook[] = [
  { skin: '#8d5a3b', wide: 1.18, hair: 'beard', hairColor: '#1c1416', scarf: '#e2574c' },
  { skin: '#f1c9a5', wide: 0.9, hair: 'bun', hairColor: '#b0562e', glasses: true, scarf: '#3e9e8f' },
  { skin: '#e0a878', wide: 1.05, hair: 'none', hairColor: '#2a1c18', scarf: '#e8a33c' },
  { skin: '#5e3a28', wide: 0.95, hair: 'curls', hairColor: '#120c0e', scarf: '#8f7cff' },
];
/** Where a builder's hat lamp is, from their feet, at s = 1. */
const LAMP_Y = 53;
const NEAR = ROAD.near + 6;

function builder(g: G, k: number, x: number, y: number, s: number, rt: number, lamp: number, sky: Valley, tool: 'shovel' | 'lean' | 'none', face: 1 | -1, back = false, halo = 40 * s): void {
  Wd.drawBuilder(g, x, y, s, rt, k, lamp, sky, LOOKS[k], tool, face, back);
  if (lamp > 0.01) T.drawLightGlow(g, x, y - LAMP_Y * s, halo, 0.38 * lamp);
}

const NIGHT_CREW = [520, 600, 690, 770];
const MORNING_CREW = [330, 420, 510, 600];
const GIFT_CREW = [430, 495, 560, 625];
const PAIRS: readonly (1 | -1)[] = [1, 1, -1, -1];
const PARCEL_X = 690;
const ARTIST_X = 762;
const COLLECTOR_X = 880;
/** Bonk's coins fly from the parcel to each of them, builders first. */
const COIN_T0 = B.bonk + 0.1;
const COIN_FLY = 0.5;
const COIN_ARC = 180;
const COIN_TO: readonly Pt[] = [...GIFT_CREW.map((x) => ({ x, y: NEAR - 40 })), { x: ARTIST_X, y: NEAR - 42 }, { x: COLLECTOR_X, y: NEAR - 46 }];

/** The guards on the verge, each at a lever, in colour while the frozen road is drained. */
const GUARD_X = [380, 480, 580, 680];
const GUARD_Y = 690;
const GUARD_SKY = Fr.coastAt(Fr.LIGHT.noon);

/** Gensler, already by the coin: he lifts the label as he's named, slaps it across the coin's lower third, under SOL,
 *  on "security", keeps his finger on its end until "Robinhood", then lowers his arm and stays. The label is longer
 *  than its word, so his finger leaves SECURITY whole. */
const SLAP = B.security + 0.03;
const COIN = { x: 478, y: 583, r: 63 } as const;
const LABEL = { x: 482, y: 620, rot: -0.1, w: 108, h: 31 } as const;
const GENSLER = { x: 336, floor: 700, s: 0.9 } as const;
/** His arm's aim on the label: the fingertip on its left end. */
const SLAP_AIM = -0.77;
const ARM_DOWN = [B.robinhood - 0.65, B.robinhood - 0.2] as const;
const genslerAim = (ts: number) =>
  ts < B.security - 0.25
    ? lerp(-1.2, 0.95, easeInOut(prog(ts, B.gary + 0.1, B.gary + 0.9)))
    : ts < ARM_DOWN[0]
      ? lerp(0.95, SLAP_AIM, easeInOut(prog(ts, B.security - 0.25, SLAP)))
      : lerp(SLAP_AIM, -1.2, easeInOut(prog(ts, ARM_DOWN[0], ARM_DOWN[1])));

/** Visa's truck: rolling in along the far lane at a steady speed, braking evenly to a stop past the Saga shop, where a
 *  builder on the near lane waves it in with a flag. Slow enough for the camera to track it. From October it stands
 *  parked off the road further on, by the chalets, out of the Saga shop's close shot. */
const TRUCK = { x1: 800, stop: B.money + 0.55, v: 150, brake: 1.5 } as const;
const VISA_FLAG_X = 885;
const PARKED_X = 1130;
function truckX(ts: number): number {
  const { x1, stop, v, brake } = TRUCK;
  if (ts >= stop) return x1;
  const b = stop - brake;
  if (ts >= b) return x1 - ((v * brake) / 2) * (1 - (ts - b) / brake) ** 2;
  return x1 - (v * brake) / 2 - v * (b - ts);
}

/** The first shop's plug: a cable from the lamp post to the builder's hand, into the socket on "plugged". */
const PLUG_POST: Pt = { x: Wd.ROAD_LAMPS[0], y: ROAD.rail - 8 };
const SOCKET: Pt = { x: 281, y: 480 };
const PLUGGER = { x: 252, y: ROAD.rail, s: 0.95 } as const;

// --- The world -------------------------------------------------------------------------------------------------------------

function drawWorld(g: G, plan: Plan, t: number, ts: number, rt: number, s: Valley, cars: boolean, zoom: number): void {
  Wd.drawSky(g, s, rt, stormAt(ts));
  // Summer's close shots leave the mountain out of frame, so its switchbacks are left out with it.
  Wd.drawMountains(g, s, !(ts >= S.shops && ts < S.quiet));
  // The switchbacks: the traders' tail lights climbing away (again in the reprise, at the hook's story time), and at
  // the end the headlights coming down.
  if (ts < MORNING) {
    const up = hookCars(plan.hook, ts).climbing;
    passRibbon(g, up.map((c) => c.u), true, s);
    for (const c of up) passCar(g, c.id, c.u, true, s);
  }
  if (cars) {
    const down = descending(plan.pour, t);
    passBed(g, prog(t, PULL[0], PULL[0] + 0.6));
    passRibbon(g, down.map((c) => c.u), false, s);
    for (const c of down) passCar(g, c.id, c.u, false, s, c.stop);
  }
  Wd.drawHills(g, s, rt, heliumAt(ts));
  // Tight on the builder plugging in the first shop, the hotspots in the field behind recede (they're still there),
  // and come back as the camera pulls out on the sign.
  g.save();
  g.globalAlpha *= ts >= S.shops && ts < B.plugged + 1.3 ? lerp(0.25, 1, easeInOut(prog(ts, B.plugged + 0.3, B.plugged + 1.3))) : 1;
  Wd.drawHotspots(g, s, (at) => spotAge(ts, at), (k) => ts - FIRST_AT[k], zoom);
  g.restore();
  behindTheRail(g, ts, rt, s);
  Wd.drawRoad(g, s, 0);
  const snow = roadSnowAt(ts);
  Wd.drawRoadSnow(g, s, snow.depth, snow.x0, snow.x1);
  Wd.drawFestoon(g, rt, festoonAt(ts));
  Wd.drawRoadLamps(g, s, () => lampsAt(s));
  const hook = ts < MORNING ? hookCars(plan.hook, ts).road : [[], []];
  const main = cars ? mainCars(plan.main, t) : [[], []];
  for (const L of [0, 1]) {
    drawHookLane(g, hook[L], L, s);
    drawMainLane(g, main[L], L, s, t);
    if (L === 0) farLane(g, ts, rt, s);
  }
  nearLane(g, ts, rt, s, cars);
  Wd.drawVerge(g, s);
  verge(g, ts, rt, s);
}

function drawHookLane(g: G, cars: readonly HookCar[], lane: number, s: Valley): void {
  const L = LANES[lane];
  for (const c of cars) {
    g.save();
    g.translate(c.x, L.y);
    g.scale(c.face, 1);
    Wd.drawCar(g, 0, 0, L.s, { color: bodyOf(c.id), driver: driverOf(c.id), lights: s.lit, speed: c.speed }, s);
    g.restore();
  }
}

function drawMainLane(g: G, cars: readonly CarNow[], lane: number, s: Valley, t: number): void {
  const L = LANES[lane];
  const br = brakeAt(t);
  // Looking across the road at the lit Saga shop, the traffic is only its headlight beams sweeping across the shop
  // front: the cars' bodies would pass under the captions, so the shot leaves them out.
  const dark = t >= S.saga && t < S.title;
  if (dark && lane === 1) return;
  for (const c of cars) {
    if (dark) {
      headlightSweep(g, c.x + 34 * L.s, L.s);
      continue;
    }
    const brake = frozen(t) ? 1 : br * (0.6 + 0.4 * Math.sin(t * 9 + c.id * 1.7));
    Wd.drawCar(g, c.x, L.y, L.s, { color: bodyOf(c.id), driver: driverOf(c.id), lights: s.lit, brake }, s);
  }
}

/** A far-lane car passing between the camera and the lit Saga shop at night, seen only as its headlight beam: a pool
 *  of light sweeping along the shop's foot just ahead of the car at `x`, and a fainter wash up its front. */
function headlightSweep(g: G, x: number, s: number): void {
  g.save();
  g.translate(x + 26 * s, ROAD.rail + 4);
  g.scale(1, 0.32);
  T.drawGlow(g, '#fff1c4', 0, 0, 46 * s, 0.42);
  g.restore();
  g.save();
  g.translate(x + 34 * s, ROAD.rail - 22);
  g.scale(0.7, 1);
  T.drawGlow(g, '#fff1c4', 0, 0, 30 * s, 0.14);
  g.restore();
}

/** Behind the rail: the shops, Robinhood's kiosk, the builder plugging in the first shop, and Visa's truck once
 *  it's parked. */
function behindTheRail(g: G, ts: number, rt: number, s: Valley): void {
  const open0 = ts >= B.plugged ? easeOut(prog(ts, B.plugged + 0.1, B.plugged + 0.45)) : 0;
  const sign0 = ts >= B.plugged ? easeOut(prog(ts, B.plugged + 0.35, B.plugged + 0.8)) : 0;
  for (const [i, shop] of Wd.SHOPS.entries()) Wd.drawShop(g, s, shop.x, shop.awning, i === 0 ? open0 : 1, i === 0 ? sign0 : 0, rt);
  if (ts >= S.shops) {
    Wd.drawShopSign(g, s, SAGA_SHOP, 'SAGA', 16.5);
    sagaFront(g, ts, rt, s);
  }
  Wd.drawKiosk(g, s, 1000, ts >= B.dropped - 0.06 ? prog(ts, B.dropped - 0.06, B.dropped + 0.06) ** 2 : 0);
  if (ts >= S.quiet) Wd.drawTruck(g, PARKED_X, ROAD.rail + 2, 0.85, s, rt, 1);
  if (ts >= S.shops && ts < TILL_SET[0]) {
    // The socket on the shop's wall, the cable from the lamp post, and the light along it into the shop.
    g.fillStyle = Wd.lit(s, '#3a3f60');
    g.fillRect(SOCKET.x - 3, SOCKET.y - 6, 7, 12);
    const p = Math.min(1, prog(ts, B.plugged - 0.25, B.plugged));
    const hand = { x: PLUGGER.x + 17 * PLUGGER.s, y: PLUGGER.y - 24 * PLUGGER.s };
    const plug = { x: lerp(hand.x, SOCKET.x, p), y: lerp(hand.y, SOCKET.y, p) };
    Wd.drawCable(g, PLUG_POST, plug, 1, s);
    g.fillStyle = '#2a2e4a';
    g.fillRect(plug.x - 4, plug.y - 3, 7, 6);
    builder(g, 3, PLUGGER.x + 6 * p, PLUGGER.y, PLUGGER.s, rt, 0, s, 'none', 1);
    const run = prog(ts, B.plugged, B.plugged + 0.25);
    if (run > 0 && run < 1) T.drawGlow(g, Wd.HOTSPOT, lerp(PLUG_POST.x, SOCKET.x, run), lerp(PLUG_POST.y, SOCKET.y, run) + 6 * Math.sin(run * Math.PI), 16, 0.9);
    if (ts >= B.plugged) T.drawGlow(g, '#fff1c4', SOCKET.x, SOCKET.y, 20, 0.7 * (1 - prog(ts, B.plugged, B.plugged + 0.5)));
  }
}

/** The Saga shop's front: a deep display window of four unsold boxes on a raised shelf (clear of the far lane's roofs)
 *  from the summer on. In December its door stands open and lit and Anatoly holds up the phone in it until the story
 *  moves on; the sold box is carried out of the window on "selling slowly", Bonk leaps out of another on "Bonk" and his
 *  sack lands where the sold box stood, and on "sold out" the window empties under a SOLD OUT sign, which stays. */
const SAGA_SHELF = SAGA_SHOW.y + 28;
const SAGA_BOXES = [0, 1, 2, 3].map((k) => SAGA_SHOW.x + 11 + k * 11.5);
const SAGA_BOX_H = 20;
const TOLY_AT = { x: SAGA_DOOR.x + SAGA_DOOR.w / 2, floor: ROAD.rail + 2, s: 0.15 } as const;
function sagaFront(g: G, ts: number, rt: number, s: Valley): void {
  const { x, y, w, h } = SAGA_SHOW;
  const foot = SAGA_SHELF;
  g.fillStyle = Wd.mix(Wd.lit(s, s.glassLo), s.window, 0.85);
  g.fillRect(x, y, w, h);
  g.fillStyle = Wd.lit(s, '#8a5a3c');
  g.fillRect(x - 2, foot, w + 4, 3);
  const december = ts >= S.saga;
  const gone = (k: number) => (december ? easeInOut(prog(ts, B.sold + k * 0.07, B.sold + 0.3 + k * 0.07)) : 0);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  for (const [k, bx] of SAGA_BOXES.entries()) {
    const sold = k === 3 ? easeInOut(prog(ts, B.slowly - 0.05, B.slowly + 0.6)) : 0;
    const out = gone(k);
    if (out >= 0.99 || sold >= 0.99) continue;
    g.save();
    g.globalAlpha *= 1 - out;
    g.translate(30 * sold, -6 * out - 4 * Math.sin(Math.PI * sold));
    Wd.drawSagaBox(g, bx, foot, SAGA_BOX_H, k === 1 ? easeOut(prog(ts, B.bonk2 - 0.3, B.bonk2 - 0.05)) : 0);
    g.restore();
  }
  const hop = prog(ts, B.bonk2 - 0.15, B.bonk2 + 0.25);
  if (hop > 0) {
    const u = easeInOut(hop);
    g.save();
    g.globalAlpha *= 1 - gone(0);
    const dx = lerp(SAGA_BOXES[1], SAGA_BOXES[0] + 1, u);
    const dy = lerp(foot - SAGA_BOX_H + 6, foot, u) - 14 * Math.sin(Math.PI * u);
    T.drawHero(g, 'bonk', dx, dy, 20 * easeBack(clamp(hop * 2)), { mood: 'happy', lit: 0.95 });
    g.restore();
  }
  const sack = easeBack(prog(ts, B.bonk2 + 0.05, B.bonk2 + 0.35)) * (1 - gone(3));
  if (sack > 0.01) Wd.drawBonkSack(g, SAGA_BOXES[3], foot, 0.4 * sack);
  g.restore();
  if (ts >= B.sold) {
    g.save();
    g.translate(x + w / 2, y + h / 2 - 3);
    g.scale(0.2, 0.2);
    Wd.drawSoldOut(g, 0, 0, prog(ts, B.sold + 0.15, B.sold + 0.5));
    g.restore();
  }
  if (!december) return;
  // The door swings open onto the lit shop, and Anatoly stands in it.
  const d = SAGA_DOOR;
  const open = easeOut(prog(ts, S.saga + 0.1, S.saga + 0.6));
  g.fillStyle = Wd.mix(Wd.lit(s, '#8a5a3c'), '#ffe2b0', open);
  g.fillRect(d.x, d.y, d.w, d.h);
  g.fillStyle = Wd.lit(s, '#6e4630');
  g.fillRect(d.x, d.y, lerp(d.w, 3, open), d.h);
  T.drawGlow(g, '#ffd9a0', d.x + d.w / 2, d.y + d.h / 2, 34, 0.5 * open);
  // His act is over once the story moves on: he's gone back inside by the close.
  if (ts >= S.title) return;
  // The phone held up as he's named, brought down to his chest while it's "selling slowly", up again on "sold out".
  const up = easeOut(prog(ts, B.toly - 0.25, B.toly + 0.35));
  const chest = easeInOut(prog(ts, B.slowly - 0.15, B.slowly + 0.4));
  const again = easeOut(prog(ts, B.sold - 0.1, B.sold + 0.3));
  const raise = up * lerp(lerp(1, 0.42, chest), 1, again);
  g.save();
  g.globalAlpha *= easeOut(prog(ts, S.saga + 0.3, S.saga + 0.8));
  drawPerson(g, 'toly', TOLY_AT.x, TOLY_AT.floor, TOLY_AT.s, { t: rt, raise, prop: (gg, px, py) => Wd.drawPhone(gg, px, py - 30, 130, 1) });
  g.restore();
}

/** The far lane's own traffic: Visa's truck rolling in and stopping by the shops. */
function farLane(g: G, ts: number, rt: number, s: Valley): void {
  if (ts < S.visa - 0.5 || ts >= S.quiet) return;
  const hazard = prog(ts, TRUCK.stop + 0.3, TRUCK.stop + 0.5);
  Wd.drawTruck(g, truckX(ts), ROAD.far + 1, 0.95, s, rt, hazard);
}

/** The near lane: the builders at night, the morning's plough and shovels, Christmas, the flag. The reprise (`live`
 *  false) replays the hook's empty road without the builders, who come in on their own line. */
function nearLane(g: G, ts: number, rt: number, s: Valley, live: boolean): void {
  if (live && ts >= B.many && ts < MORNING) {
    for (const [k, x] of NIGHT_CREW.entries()) builder(g, k, x, NEAR, 1.0, rt, T.switchOn(ts, B.builders + 0.1 + k * 0.25), s, 'none', PAIRS[k]);
  } else if (ts >= MORNING && ts < S.gift) {
    for (const [k, x] of MORNING_CREW.entries()) builder(g, k, x, NEAR, 1.0, rt, 0, s, 'shovel', 1);
    Wd.drawPlough(g, ploughX(ts), ROAD.near + 4, 1.0, s, rt, 1);
  } else if (ts >= S.gift && ts < S.freeze) {
    christmas(g, ts, rt, s);
  }
  if (ts >= S.visa && ts < S.quiet) {
    const x = VISA_FLAG_X;
    builder(g, 1, x, NEAR, 1.0, rt, 0, s, 'none', -1);
    Wd.drawFlag(g, x - 17, NEAR - 24, 1.0, rt, 1 - 0.7 * prog(ts, TRUCK.stop, TRUCK.stop + 0.6));
  }
}

/** Christmas night on the road: one light, on the builders as they're named, widening over the artist and the
 *  collector until it holds all of them; the present lands among them; Bonk pops out of it, and his coins fly to each.
 *  The light is a warm pool on the road at their feet, drawn under them, and a rim along the builders' hats, so it
 *  lights them without recolouring them. */
function christmas(g: G, ts: number, rt: number, s: Valley): void {
  const on = easeOut(prog(ts, B.crew - 0.1, B.crew + 0.25));
  if (on > 0.01) {
    const wide = easeInOut(prog(ts, B.artists - 0.15, B.collectors + 0.3));
    g.save();
    g.translate(lerp((GIFT_CREW[0] + GIFT_CREW[3]) / 2, (GIFT_CREW[0] + COLLECTOR_X) / 2, wide), NEAR - 8);
    g.scale(1, 0.2);
    T.drawLightGlow(g, 0, 0, lerp(140, 300, wide), on * lerp(0.6, 0.45, prog(ts, B.collectors + 0.5, B.collectors + 1.3)));
    g.restore();
  }
  for (const [k, x] of GIFT_CREW.entries()) builder(g, k, x, NEAR, 1.0, rt, 1, s, 'none', 1);
  Wd.drawArtist(g, ARTIST_X, NEAR, 0.95, rt, s);
  Wd.drawCollector(g, COLLECTOR_X, NEAR, 0.95, rt, s, easeOut(prog(ts, B.collectors - 0.1, B.collectors + 0.35)));
  if (on > 0.01) {
    g.save();
    g.strokeStyle = T.withAlpha('#fff0c8', 0.85 * on);
    g.lineWidth = 2;
    g.lineCap = 'round';
    for (const [k, x] of GIFT_CREW.entries()) {
      // Each hat's dome, as the builder draws it (they bob a little while they stand).
      const y = NEAR - Math.abs(Math.sin(rt * 2.2 + k)) * 1.2 - 44;
      g.beginPath();
      g.arc(x, y, 13.6, Math.PI * 1.12, Math.PI * 1.88);
      g.stroke();
    }
    g.restore();
  }
  // The present floats down on its chute and lands on "present".
  const land = B.present + 0.2;
  if (ts >= land - 1.1) {
    const y = lerp(-80, NEAR, prog(ts, land - 1.1, land));
    Wd.drawParcel(g, PARCEL_X, y, 1.4, 1 - easeOut(prog(ts, land, land + 0.35)), '#e2574c', s);
  }
  const pop = prog(ts, B.bonk - 0.05, B.bonk + 0.3);
  if (pop > 0) T.drawHero(g, 'bonk', PARCEL_X, NEAR - 36 + 10 * (1 - pop), 50 * easeBack(pop), { mood: 'happy', lit: 0.95 });
  for (const [k, to] of COIN_TO.entries()) {
    const t0 = COIN_T0 + k * 0.05;
    const u = (ts - t0) / COIN_FLY;
    if (u > 0 && u < 1) {
      // High over the shops' awnings, through the dark sky, and down onto each of them.
      const from = { x: PARCEL_X, y: NEAR - 64 };
      Wd.drawBonkCoin(g, lerp(from.x, to.x, u), lerp(from.y, to.y, u) - COIN_ARC * 4 * u * (1 - u), 9);
    } else if (u >= 1) {
      const glint = 1 - prog(ts, t0 + COIN_FLY, t0 + COIN_FLY + 0.45);
      if (glint > 0.01) T.drawGlow(g, '#ffb877', to.x, to.y, 20, 0.7 * glint);
    }
  }
}

/** In front of the road: Gensler and the coin in the storm, one builder in the quiet and the fill, and the four of
 *  them at the end with their plough. (The guards are drawn on their own, in colour.) */
function verge(g: G, ts: number, rt: number, s: Valley): void {
  if (ts >= S.sec && ts < S.shops) storm(g, ts, rt, s);
  if (ts >= S.quiet && ts < S.title) {
    // Their back to us, leaning on the shovel, watching the empty road above them, then the cars come; their lamp
    // clicks on as December's dark comes down.
    const lamp = easeOut(prog(ts, B.filled + 1.2, B.filled + 1.5));
    builder(g, 1, WATCHER.x, WATCHER.y, WATCHER.s, rt, lamp, s, 'lean', 1, true);
  }
  if (ts >= REPRISE[1]) {
    Wd.drawPlough(g, CLOSE_PLOUGH.x, CLOSE_PLOUGH.y, CLOSE_PLOUGH.s, s, rt, 0);
    // Each lamp's glow kept to its own head, so the four don't run together this close.
    for (const [k, x] of CLOSE_CREW.x.entries()) builder(g, k, x, CLOSE_CREW.y, CLOSE_CREW.s, rt, 1, s, 'lean', PAIRS[k], false, 40);
  }
}

/** The storm: Gensler slaps the SEC's label on the coin, then lowers his arm and stays. */
function storm(g: G, ts: number, rt: number, s: Valley): void {
  // The coin on its plinth.
  g.fillStyle = Wd.lit(s, '#5a4a6a');
  g.fillRect(COIN.x - 34, COIN.y + COIN.r, 68, GENSLER.floor - COIN.y - COIN.r);
  g.fillStyle = Wd.lit(s, '#76678a');
  g.fillRect(COIN.x - 40, COIN.y + COIN.r - 2, 80, 8);
  Wd.drawSolCoin(g, COIN.x, COIN.y, COIN.r);
  if (ts >= SLAP) {
    const sq = ts < SLAP + 0.18 ? Math.sin(Math.PI * prog(ts, SLAP, SLAP + 0.18)) : 0;
    Wd.drawSecurityLabel(g, LABEL.x, LABEL.y, LABEL.w, LABEL.rot, sq, LABEL.h);
  }
  const x = GENSLER.x;
  const aim = genslerAim(ts);
  const pointing = ts < ARM_DOWN[1];
  drawPerson(g, 'gensler', x, GENSLER.floor, GENSLER.s, { t: rt, ...(pointing ? { point: 1 as const, aim } : {}) });
  if (ts < SLAP) {
    // The label held by its left end at his fingertip, turning flat to the coin as he slaps it on.
    const hx = x + GENSLER.s * (44 + 90 * Math.cos(aim));
    const hy = GENSLER.floor + GENSLER.s * (-146 - 90 * Math.sin(aim));
    const rot = lerp(-0.5 * aim, LABEL.rot, easeInOut(prog(ts, B.security - 0.25, SLAP)));
    const r = LABEL.w / 2 - 6;
    Wd.drawSecurityLabel(g, hx + r * Math.cos(rot), hy + r * Math.sin(rot), LABEL.w, rot, 0, LABEL.h);
  }
}

/** The guards and their levers, drawn after the drain so they move in colour on the frozen road. */
function drawGuards(g: G, t: number, ts: number, s: Valley): void {
  const thrown = prog(ts, B.together - 0.02, B.together + 0.12) ** 2;
  for (const [i, x] of GUARD_X.entries()) {
    Fr.drawGuard(g, x, GUARD_Y, 1.5, t, i, 0, GUARD_SKY);
    Wd.drawLever(g, x + 36, GUARD_Y, 1.35, thrown, s);
  }
}

/** Snow, rain and leaves, over the frame: they stand still with the road. */
function weather(g: G, ts: number, rt: number, s: Valley): void {
  Wd.drawSnowfall(g, rt, snowAt(ts), 0.2);
  Fr.drawRain(g, rt, rainAt(ts));
  Wd.drawLeaves(g, rt, leavesAt(ts), s.leaf);
}

const drainAt = (t: number) => 0.85 * prog(t, FREEZE[0], FREEZE[0] + 0.12) * (1 - prog(t, FREEZE[1], FREEZE[1] + 0.35));
const frostAt = (t: number) => easeOut(prog(t, FREEZE[0], FREEZE[0] + 0.8)) * (1 - prog(t, FREEZE[1], FREEZE[1] + 0.3));
function drain(g: G, a: number): void {
  if (a <= 0.01) return;
  g.save();
  g.globalCompositeOperation = 'saturation';
  g.globalAlpha = a;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, W, H);
  g.restore();
}

/** The valley at story time `ts` through `shot`: the world, its weather, and in the freeze the drain, the frost, the
 *  guards in colour and the ice cracking on "together". */
function scene(g: G, plan: Plan, t: number, ts: number, shot: Shot, cars: boolean): void {
  const s = lightAt(ts);
  const rt = roadTime(t);
  withShot(g, shot, () => drawWorld(g, plan, t, ts, rt, s, cars, shot.zoom));
  weather(g, ts, rt, s);
  drain(g, drainAt(t));
  Wd.drawFrost(g, frostAt(t));
  if (ts >= B.guards && ts < S.helium) withShot(g, shot, () => drawGuards(g, t, ts, s));
  if (t >= B.together) T.veil(g, 0.5 * (1 - prog(t, B.together, B.together + 0.3)), '#f4f8ff');
}

// --- The sets --------------------------------------------------------------------------------------------------------------

const SUMMER = Wd.valleyAt(LIGHT.summer);
const DECEMBER = Wd.valleyAt(LIGHT.december);

/** The till, close up: two sales of 100 coins, one in plain dollars paid by card and one in USDC; the card's bite of
 *  the first, Solana's speck of the other and the magnifier that finds it. */
function tillSet(g: G, t: number): void {
  Wd.drawTill(g, SUMMER, t, {
    stack: easeOut(prog(t, TILL_SET[0] + 0.1, TILL_SET[0] + 0.9)),
    card: easeInOut(prog(t, B.bite - 0.25, B.bite + 0.7)),
    sol: easeInOut(prog(t, B.speck - 0.2, B.speck + 0.6)),
    mag: easeOut(prog(t, B.speck + 0.25, B.speck + 0.7)),
  });
}

// The cut in on "worth more than the phone": the phone and Bonk's sack side by side in the shop's window, filling the
// frame, the sack growing to its honest size against the phone: 30M BONK at up to $990 against the $599 phone, as
// areas (the phone's face is 0.49 as wide as it is tall). The full road behind the camera shows in the glass.
const LEDGE = 566;
const PHONE = { x: 390, h: 340 } as const;
const SACK_X = 840;
const SACK_S1 = Math.sqrt((PHONE.h ** 2 * 0.49 * (SAGA.bonkUsd / SAGA.usd)) / Wd.SACK_AREA);
const SACK_S0 = SACK_S1 * 0.35;

function sagaSet(g: G, t: number): void {
  const wall = g.createLinearGradient(0, 0, 0, LEDGE);
  wall.addColorStop(0, '#f1d6aa');
  wall.addColorStop(1, '#ddb783');
  g.fillStyle = wall;
  g.fillRect(0, 0, W, LEDGE);
  // The display ledge, and the phone on its stand.
  g.fillStyle = '#8a5a3c';
  g.fillRect(0, LEDGE, W, H - LEDGE);
  g.fillStyle = '#b07a52';
  g.fillRect(0, LEDGE - 8, W, 12);
  g.fillStyle = '#6e4630';
  g.fillRect(0, LEDGE + 4, W, 4);
  g.fillStyle = '#5a3a2a';
  g.beginPath();
  g.moveTo(PHONE.x - 52, LEDGE - 6);
  g.lineTo(PHONE.x + 52, LEDGE - 6);
  g.lineTo(PHONE.x + 32, LEDGE - 26);
  g.lineTo(PHONE.x - 32, LEDGE - 26);
  g.closePath();
  g.fill();
  Wd.drawPhone(g, PHONE.x, LEDGE - 20 - PHONE.h / 2, PHONE.h, 1);
  Wd.drawBonkSack(g, SACK_X, LEDGE - 4, lerp(SACK_S0, SACK_S1, easeInOut(prog(t, B.worth - 0.05, B.worth + 0.65))));
  // In the glass: the headlights of the full road sliding past behind the camera, and the snow falling outside.
  g.save();
  g.globalCompositeOperation = 'screen';
  for (let k = 0; k < 5; k++) T.drawGlow(g, k % 2 ? '#fff1c4' : '#ffd0a0', ((t * 560 + k * 397) % (W + 700)) - 350, 150 + k * 68, 120, 0.1);
  g.restore();
  g.fillStyle = T.withAlpha('#ffffff', 0.75);
  for (let k = 0; k < 60; k++) {
    const fx = (hash(k * 3.1) * W + t * 14 * (0.5 + hash(k))) % W;
    const fy = (hash(k * 7.7) * H + t * 46 * (0.6 + hash(k * 1.3))) % H;
    g.fillRect(fx, fy, 3.2, 3.2);
  }
  // The window's frame at the edges of the shot.
  g.fillStyle = '#5a3a2a';
  g.fillRect(0, 0, 26, H);
  g.fillRect(W - 26, 0, 26, H);
  g.fillRect(0, 0, W, 22);
}

// --- The news, the names and the date --------------------------------------------------------------------------------------

const solAvatar = (g: G, cx: number, cy: number, r: number) => Wd.drawSolCoin(g, cx, cy, r * 0.72);
function genslerAvatar(g: G, cx: number, cy: number, r: number): void {
  g.fillStyle = '#c8d4ea';
  g.fillRect(cx - r, cy - r, r * 2, r * 2);
  drawFace(g, 'gensler', cx, cy + r * 0.1, r * 0.95);
}
/** Two alerts, each adding what the caption doesn't say (Helium, Robinhood, Shopify, Visa and Saga are shown, not
 *  alerted). The SEC's drops in as the label goes on. */
const NOTICES: Notice[] = [
  { at: B.froze + 0.4, until: B.guards - 0.3, title: 'Solana halts', body: 'Every trade and payment stops', date: T.fmtDate(NEWS.outage), avatar: solAvatar },
  { at: B.security + 0.1, until: S.shops - 0.3, title: 'The SEC sues Binance', body: 'SOL among the coins it names', date: T.fmtDate(NEWS.sec), avatar: genslerAvatar },
];

function nameTag(g: G, name: string, role: string, x: number, y: number, a: number, align: CanvasTextAlign): void {
  if (a <= 0.01) return;
  T.drawLabel(g, name, x, y, 26, a, '#fff6e6', align, 800);
  T.drawLabel(g, role, x, y + 28, 22, a * 0.9, '#f3e6c8', align, 600);
}
/** Each real person's name, on screen while they act: left of Gensler's head, and up to the right of Anatoly, on the
 *  dark sky past the shop's roof, where the camera holds on its door. */
function nameTags(g: G, t: number): void {
  if (t >= S.sec && t < B.robinhood) nameTag(g, 'Gary Gensler', 'SEC chair', 455, 236, easeOut(prog(t, B.gary, B.gary + 0.3)) * (1 - prog(t, B.robinhood - 0.75, B.robinhood - 0.45)), 'right');
  if (t >= S.saga && t < SAGA_SET[0]) {
    const sh = shotAt(t);
    const x = (TOLY_AT.x + 31 - sh.focus.x) * sh.zoom + W / 2;
    const y = (TOLY_AT.floor - 82 - sh.focus.y) * sh.zoom + H / 2;
    nameTag(g, 'Anatoly Yakovenko', 'co-founder of Solana', x, y, easeOut(prog(t, B.toly, B.toly + 0.3)) * (1 - prog(t, B.toly + 3.6, B.toly + 4.0)), 'left');
  }
}

/** The corner date: the story's month, and the year-old one over the reprise. */
function chip(t: number): { text: string; a: number } | null {
  if (t < OPENER_END || t >= TITLE_AT) return null;
  const a = easeOut(prog(t, OPENER_END, OPENER_END + 0.5)) * (1 - prog(t, TITLE_AT - 0.3, TITLE_AT));
  return { text: t >= REPRISE[0] && t < REPRISE[1] ? monthYear(DATE(0)) : monthYear(DATE(t)), a };
}

// --- The end card ----------------------------------------------------------------------------------------------------------

/** Under the title: one builder leaning on their shovel, hat lamp lit, which clicks off at the end. */
function endCardStage(g: G, t: number): void {
  const a = easeOut(prog(t, TITLE_AT + 0.8, TITLE_AT + 1.4));
  if (a <= 0.01) return;
  const lamp = T.switchOn(t, TITLE_AT + 1.0) * (t < LIGHTS_OUT ? 1 : t < LIGHTS_OUT + 0.08 ? 0.4 : 0);
  g.save();
  g.globalAlpha *= a;
  builder(g, 0, 640, 590, 1.5, t, lamp, DECEMBER, 'lean', 1);
  g.restore();
}

// --- The frame -------------------------------------------------------------------------------------------------------------

export function drawFrame(g: G, plan: Plan, t: number, state: FrameState): void {
  if (t >= TILL_SET[0] && t < TILL_SET[1]) tillSet(g, t);
  else if (t >= SAGA_SET[0] && t < SAGA_SET[1]) sagaSet(g, t);
  else if (t >= REPRISE[0] && t < REPRISE[1]) scene(g, plan, t, REPRISE_OF + (t - REPRISE[0]), framed(RUSH_ZOOM, RUSH_SHOT), false);
  else scene(g, plan, t, t, shotAt(t), true);
  T.drawVignette(g);
  T.drawHud();
  nameTags(g, t);
  // The series map opens the film, pushing in on this episode's stretch of the road as the hook comes up under it.
  if (t < OPENER_END) {
    const oa = 1 - prog(t, OPENER_END - 0.6, OPENER_END);
    drawOpener(g, t, 2, oa);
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
  T.drawEndCard(g, t, TITLE_AT, 'THE BUILDERS STAYED', `Next · Ep ${NEXT.number}: ${NEXT.title}`, `Data: CoinGecko, DeFiLlama · News: Solana Status, The Block, TechCrunch, Decrypt, Visa`);
  T.drawCaption(g, CAPTIONS, t);
  T.drawSeriesMark(g, 'SOLANA STORIES · EP 2', easeOut(prog(t, OPENER_END, OPENER_END + 0.6)) * (1 - prog(t, TITLE_AT, TITLE_AT + 0.6)));
  drawGrain(g, t, state, W, H);
}

// --- Sound ------------------------------------------------------------------------------------------------------------

const P = { Fs2: 92.5, Gs2: 103.83, A2: 110.0, B2: 123.47, Cs3: 138.59, E3: 164.81, Fs3: 185.0, Gs3: 207.65, A3: 220.0, B3: 246.94, Cs4: 277.18, Ds4: 311.13, E4: 329.63, Fs4: 369.99, Gs4: 415.3 };
export const BPM = 96;
/** E major, a chord a scene: the rush out (C#m), Christmas (E), the freeze (C#m7), together (B), spring (E/G#), the
 *  storm (F#m), summer (A), Visa (B), the quiet (C#m), the fill (B), the phone (E), the title (Eadd9). */
export const CHORDS: readonly (readonly number[])[] = [
  [P.Cs3, P.Gs3, P.Cs4, P.E4],
  [P.E3, P.B3, P.E4, P.Gs4],
  [P.Cs3, P.Gs3, P.B3, P.E4],
  [P.B2, P.Fs3, P.B3, P.Ds4],
  [P.Gs2, P.E3, P.B3, P.E4],
  [P.Fs2, P.Cs3, P.Fs3, P.A3],
  [P.A2, P.E3, P.A3, P.Cs4],
  [P.B2, P.Fs3, P.B3, P.Ds4],
  [P.Cs3, P.Gs3, P.Cs4, P.E4],
  [P.B2, P.Fs3, P.B3, P.Ds4],
  [P.E3, P.B3, P.E4, P.Gs4],
  [P.E3, P.B3, P.Fs4, P.Gs4],
];
export const DENSITY = [0.3, 0.4, 0.05, 0.3, 0.45, 0.3, 0.55, 0.5, 0.12, 0.45, 0.5, 0.45];
/** The score stops dead with the road. */
export const STOPS: readonly { at: number; until: number }[] = [{ at: FREEZE[0], until: FREEZE[1] }];
/** A pulse under the rush, soft under the builders, gone in the freeze, full through the summer, almost gone in the
 *  quiet, back with the fill and strongest as everyone pours back. */
const PULSE_FROM: Keys = [
  [0, 0.3],
  [B.many, 0.1],
  [S.gift, 0.2],
  [S.freeze, 0],
  [S.helium, 0.3],
  [S.sec, 0.2],
  [S.shops, 0.5],
  [S.visa, 0.55],
  [S.quiet, 0.05],
  [B.filled, 0.6],
  [S.saga, 0.3],
  [S.title, 0.15],
  [REPRISE[1], 0.4],
  [B.everyone, 0.85],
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
  // The map opens the film; the traders' cars rush for the pass.
  cue(0.1, 'shimmer', 0.35);
  cue(1.1, 'chime', 0.35, 0);
  cue(B.rushed - 0.05, 'whoosh', 0.45);
  // The builders' lamps, one by one; the morning; the empty pass.
  for (let k = 0; k < 4; k++) cue(B.builders + 0.1 + k * 0.25, 'click', 0.32);
  cue(MORNING, 'whoosh', 0.25);
  cue(B.would + 0.1, 'shimmer', 0.25);
  // Christmas: the festoon, the light coming on, the present landing, Bonk and his coins.
  cue(S.gift + 0.3, 'chime', 0.3, 2);
  cue(B.crew - 0.05, 'shimmer', 0.25);
  cue(B.present + 0.2, 'boom', 0.22);
  cue(B.bonk, 'pop', 0.45, 4);
  for (let k = 0; k < COIN_TO.length; k++) cue(COIN_T0 + k * 0.05 + COIN_FLY, 'tick', 0.16, k);
  // The freeze is the score's silence; the levers thrown together, and the ice cracking.
  cue(B.froze, 'click', 0.3);
  cue(B.together + 0.02, 'boom', 0.55);
  cue(B.together + 0.06, 'shimmer', 0.4);
  // Spring: the first three hotspots, then the flood of them.
  FIRST_AT.forEach((t0, k) => cue(t0 + 0.05, 'chime', 0.22, 3 + 2 * k));
  cue(B.million - 0.05, 'shimmer', 0.4);
  // The storm: the label slapped on, the shutter slammed.
  cue(S.sec + 0.05, 'whoosh', 0.35);
  cue(SLAP, 'boom', 0.4);
  cue(B.dropped, 'click', 0.45);
  cue(B.dropped + 0.03, 'boom', 0.25);
  // Summer: the plug, the sign, the till's coins, the bite, the speck and the magnifier.
  cue(B.plugged + 0.02, 'click', 0.4);
  cue(B.plugged + 0.75, 'chime', 0.32, 4);
  for (let k = 0; k < 5; k++) cue(TILL_SET[0] + 0.15 + k * 0.12, 'tick', 0.16, k);
  cue(B.bite + 0.1, 'pop', 0.3, 1);
  cue(B.speck + 0.05, 'tick', 0.3, 6);
  cue(B.speck + 0.5, 'chime', 0.3, 5);
  // Visa's truck.
  cue(B.visa + 0.1, 'horn', 0.3, 0);
  // The fill.
  cue(B.filled - 0.6, 'riser', 0.3, 20);
  [0, 0.4, 0.75].forEach((d, k) => cue(B.filled + 1.0 + d, 'horn', 0.16, k));
  // The Saga shop: its door's bell; Bonk pops out, the sack grows, SOLD OUT.
  cue(S.saga + 0.15, 'chime', 0.22, 5);
  cue(B.bonk2 - 0.15, 'pop', 0.42, 3);
  cue(B.worth - 0.1, 'riser', 0.25, 7);
  cue(B.sold, 'chime', 0.45, 4);
  // The close: the empty pass, the builders, everyone at once.
  cue(REPRISE[0] + 0.02, 'whoosh', 0.3);
  cue(REPRISE[1] + 0.02, 'click', 0.3);
  [0, 0.12, 0.25, 0.4].forEach((d, k) => cue(B.all + d, 'horn', 0.4 - k * 0.06, k));
  // Each alert, a soft ping.
  for (const n of NOTICES) cue(n.at, 'tick', 0.3, 4);
  // The title, and the builder's lamp on and off.
  cue(TITLE_AT, 'shimmer', 0.6);
  cue(TITLE_AT + 0.2, 'chime', 0.8, 0);
  cue(TITLE_AT + 1.0, 'click', 0.6);
  cue(LIGHTS_OUT, 'click', 0.5);
  return c.sort((a, b) => a.t - b.t);
}
