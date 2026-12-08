// Solana Stories Ep 1, The Christmas Dog: the narrated film.
//
// One idea: a coin given away for free became the first Solana memecoin worth $1B, because everyone who caught one had
// a reason to make it famous. Light is attention, as in every episode. Size is market cap on one scale for the whole film: a
// character's height grows with the square root of its value, so its area is the value, and $1B is 580 px tall.
// Every value comes from the live story (story.ts); the film is cut to its narration (narration.ts, from tools/narrate).
//
// One stage from FTX's fall to the phone: the white dog in the dashed outline of its 2021 self, the gift that lands
// beside it, a city behind them whose lights go out and come back, and a calendar in the corner that keeps the date.
// The news of the day drops in as phone alerts, and Sam Bankman-Fried rides FTX's tower down. The film opens and
// closes on the same gift box.

import { drawGrain } from '../../engine/assets.ts';
import { clamp, easeBack, easeInOut, easeOut, hash, lerp, prog, setFont } from '../../engine/kit.ts';
import { line } from '../../engine/narrated.ts';
import type { Cue } from '../../engine/score.ts';
import { STAGE_H as H, STAGE_W as W, type FilmAct, type FrameState } from '../../engine/types.ts';
import { EPISODES } from '../../episodes.ts';
import { drawNotices, type Notice } from '../../history/notice.ts';
import { drawFace, drawPerson } from '../../history/people.ts';
import * as T from '../../history/toon.ts';
import { NARRATION as N } from './narration.ts';
import { AIRDROP_DAY, NEWS, SAGA, type Story } from './story.ts';

type G = CanvasRenderingContext2D;
type Pt = T.Pt;
const { FLOOR, fmtUsd } = T;
const easeIn = (p: number) => p * p * p;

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
/** ...and when it has been said (its edges sit on the pauses in the voice). */
const ended = (id: string, prefix: string) => phrase(id, prefix).end;

const SCENES = [
  ['hook', 'A gift'],
  ['ftx', 'The crash'],
  ['christmas', 'Christmas 2022'],
  ['gift', 'The dog with the bat'],
  ['half', 'Given away'],
  ['why', 'Why it worked'],
  ['crown', 'Ten days'],
  ['lull', 'The lull'],
  ['billion', 'A billion'],
  ['phone', 'The phone'],
  ['title', 'The wrapping paper'],
] as const;
type SceneId = (typeof SCENES)[number][0];
/** A scene opens this long before its line. */
const LEAD = 0.45;

export const DURATION = N.duration;
export const ACTS: FilmAct[] = SCENES.map(([id, title], i) => ({ start: i === 0 ? 0 : at(id) - LEAD, title }));
const S = Object.fromEntries(SCENES.map(([id], i) => [id, ACTS[i].start])) as Record<SceneId, number>;
const sceneAt = (t: number): SceneId => {
  let s: SceneId = 'hook';
  for (const [id] of SCENES) if (t >= S[id]) s = id;
  return s;
};
const CAPTIONS = N.lines.flatMap((l) => l.chunks);
/** The title card comes up out of a dip to black, once the dog has outgrown its box. */
const TITLE_AT = done('title') + 1.3;
/** The little spotlight under the title clicks off here. */
const LIGHTS_OUT = DURATION - 0.8;
const NEXT = EPISODES.find((e) => e.number === 2)!;

/** The beats, each on the word it belongs to. */
const B = {
  hookLight: 0.45,
  hookCount: said('hook', 'Within'),
  hookBillion: said('hook', 'it was worth'),
  /** A spotlight finds Sam Bankman-Fried on FTX's roof as his name is said. */
  sbf: said('ftx', 'Sam'),
  /** "...exchange, FTX, collapsed.": its lights and his go out on "FTX", and the tower starts to tip once they are out. */
  ftxCollapse: ended('ftx', 'Sam') - 1.55,
  ftxFall: ended('ftx', 'Sam') - 1.19,
  /** The tower hits the ground just as "collapsed" ends, in the pause after it: dust, a flash, a shake, a boom. */
  ftxImpact: ended('ftx', 'Sam') + 0.05,
  backers: said('ftx', 'It was one'),
  ftxDrag: said('ftx', 'and it dragged'),
  xmas: at('christmas'),
  outline: said('christmas', 'Solana'),
  xmasTag: said('christmas', 'was worth'),
  chute: said('gift', 'someone'),
  land: said('gift', 'someone') + 1.05,
  open: said('gift', 'A dog'),
  named: said('gift', 'called'),
  disc: at('half'),
  split: at('half') + 0.55,
  give: said('half', 'was given'),
  devs: said('half', 'was given') + 1.0,
  artists: said('half', 'artists'),
  collectors: said('half', 'artists') + 0.55,
  free: at('why'),
  ask: said('why', 'be worth'),
  because: said('why', 'Because'),
  famous: said('why', 'had a reason'),
  tenDays: said('crown', 'Ten days'),
  crowned: said('crown', 'Bonk was'),
  moveOn: at('lull'),
  months: said('lull', 'Six months'),
  back: said('lull', 'the old king'),
  never: said('lull', 'and it was'),
  relight: at('billion'),
  birthday: said('billion', 'Just before'),
  coinbase: said('billion', 'Coinbase'),
  grow: said('billion', 'Bonk became'),
  oneB: said('billion', 'worth a billion'),
  nextDay: at('phone'),
  soldOut: said('phone', 'Solana'),
  stamp: said('phone', 'in the US'),
  cost: said('phone', 'It cost'),
  pile: said('phone', 'and came'),
  wrap: at('title'),
  reveal: said('title', 'The dog was'),
};
/** The calendar lands on BONK's crown back (Oct 26 2023), then on December, when the snow returns. */
const RETURN_AT = B.relight + 0.4;
const DECEMBER_AT = B.birthday + 0.4;
/** At the end the dog outgrows its box: the box bursts, and BONK grows to its value the day the phone sold out. */
const GROW_AT = B.reveal + 0.6;
const GROWN_AT = GROW_AT + 1.0;

// --- The news --------------------------------------------------------------------------------------------------------

/** The arrest's alert drops in partway through "It was one of Solana's biggest backers", and the calendar turns to it. */
const ARREST_AT = B.backers + 1.3;
const sbfFace = (g: G, cx: number, cy: number, r: number) => drawFace(g, 'sbf', cx, cy, r);
const bonkFace = (g: G, cx: number, cy: number, r: number) => T.drawHero(g, 'bonk', cx, cy + r * 1.4, r * 2.4, { shadow: false, mood: 'happy' });
/**
 * The news of the day as phone alerts, each as the story reaches its day, so they agree with the calendar. Both of
 * FTX's leave before Christmas; Coinbase's before BONK grows into the top of the frame; Binance's comes the next day.
 */
const NOTICES: Notice[] = [
  { at: B.ftxImpact + 0.3, until: B.xmas - 0.45, title: 'FTX files for bankruptcy', body: 'Sam Bankman-Fried steps down as CEO', date: T.fmtDate(NEWS.ftxBankrupt), avatar: sbfFace },
  { at: ARREST_AT, until: B.xmas - 0.45, title: 'Sam Bankman-Fried arrested', body: 'In the Bahamas, on US fraud charges', date: T.fmtDate(NEWS.sbfArrested), avatar: sbfFace },
  { at: B.coinbase + 0.05, until: B.grow - 0.1, title: 'Coinbase lists BONK', body: 'America’s biggest crypto exchange', date: T.fmtDate(NEWS.coinbase), avatar: bonkFace },
  { at: B.nextDay + 0.15, until: B.cost - 0.2, title: 'Binance lists BONK', body: 'The world’s biggest crypto exchange', date: T.fmtDate(NEWS.binance), avatar: bonkFace },
];

// --- The world -------------------------------------------------------------------------------------------------------

const SAMO_X = 380;
const BONK_X = 860;
/** Where the gift lands, beside the spot BONK will stand on. */
const BOX_X = 936;
const BOX = { w: 36, h: 52 };
/** The hook's gift, the wrapped phone at the end: the same box. */
const GIFT = { w: 80, h: 120 };
const FTX_X = 1040;
/** BONK this tall is worth $1B. Height grows with the square root of value, so area is value. */
const BILLION_H = 580;
/** A character's height for a value, so its silhouette's AREA is the value whatever its shape (fluffy SAMO is drawn shorter). */
const hOf = (usd: number, kind: 'bonk' | 'samo') => BILLION_H * Math.sqrt((usd / 1e9) * (T.heroArea('bonk') / T.heroArea(kind)));
const DISC = { x: BONK_X, y: 236, r: 88 };
const PEDESTAL = { w: 236, h: 56 };
const SCALE = { post: 250, arm: 190, drop: 122 };
/** BONK's crown sits lower and smaller than the kit's: base this far up its height, top level with its ear tips. */
const BONK_CROWN = { at: 0.923, w: 0.26 };

// Wide shots keep the floor at or above y 580 on screen, so name tags stay clear of the caption band (y 641 to 685).
// While SAMO's 2021 outline is away (the gift to the lull) they put the floor at y 520, so the small dogs and the crowd
// fill the frame instead of empty sky.
const HOOK_CAM: T.Cam = { x: 640, y: 470, zoom: 1.5 };
const HOOK_CAM2: T.Cam = { x: 640, y: 490, zoom: 1.72 };
const FTX_CAM: T.Cam = { x: 672, y: 365, zoom: 0.9 };
const FTX_CAM2: T.Cam = { x: 650, y: 372, zoom: 0.94 };
const XMAS_CAM: T.Cam = { x: 520, y: 392, zoom: 1.0 };
const GIFT_CAM: T.Cam = { x: 668, y: 482, zoom: 1.62 };
/** Close on the newborn: "A dog with a bat". */
const GIFT_CAM2: T.Cam = { x: 884, y: 540, zoom: 2.5 };
const HALF_CAM: T.Cam = { x: 650, y: 426, zoom: 0.9 };
const WHY_CAM: T.Cam = { x: 874, y: 546, zoom: 2.4 };
const WIDE_CAM: T.Cam = { x: 640, y: 444, zoom: 1.0 };
/** In on the two small dogs while the spotlight is away, so each still stands over 110 px tall. */
const LULL_CAM: T.Cam = { x: 620, y: 497, zoom: 1.5 };
const BILLION_CAM: T.Cam = { x: 700, y: 329, zoom: 0.8 };
const PHONE_CAM: T.Cam = { x: 640, y: 392, zoom: 1.04 };
const TITLE_CAM: T.Cam = { x: 640, y: 404, zoom: 1.12 };
/** Pulled back for the dog at its value the day the phone sold out, standing on the floor, its crown 64 px from the top. */
const REVEAL_CAM: T.Cam = { x: 640, y: 256, zoom: 0.66 };

const SPARK = '#ffc872';
const PAPER = '#ef5a63';
const PAPER_DARK = '#b63a4c';
const BONK_ORANGE = '#f08a3a';
const INK = '#15122a';

type Role = 'code' | 'art' | 'collect';
interface Recipient {
  c: T.Creature;
  parcel: T.Flight;
  /** When it starts talking about BONK. */
  talk: number;
  /** Where its speech bubble sits, if it gets one (world point, at the wide shot's zoom 1). */
  bubble?: Pt;
  /** When it sends BONK a spark of attention, ten days later: each time its parcel pops and glows. */
  sent: number[];
}
interface Page {
  at: number;
  year: string;
  day: string;
}
interface Tower {
  x: number;
  w: number;
  h: number;
  seed: number;
}

export interface Plan {
  story: Story;
  crowd: T.Creature[];
  /** The crowd with the middle of the floor clear, for the gift in the hook and the pedestal at the end. */
  openCrowd: T.Creature[];
  /** Every height in the film, from the story's values on one scale. */
  h: {
    samoPeak: number;
    beforeFtx: number;
    afterFtx: number;
    christmas: number;
    bonkBorn: number;
    crownBonk: number;
    crownSamo: number;
    lullBonk: number;
    lullSamo: number;
    returnBonk: number;
    returnSamo: number;
    billionSamo: number;
    phoneBonk: number;
  };
  recipients: Recipient[];
  roles: { c: T.Creature; kind: Role; at: number }[];
  crownSparks: T.Flight[];
  billionSparks: T.Flight[];
  phones: T.Flight[];
  pages: Page[];
  /** Two lines inside SAMO's 2021 outline. */
  samoPeakLabel: [string, string];
  xmasLabel: string;
  dataDate: string;
}

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
const dayOf = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
const pageDay = (iso: string) => `${MONTHS[dayOf(iso).getUTCMonth()]} ${dayOf(iso).getUTCDate()}`;
const pageYear = (iso: string) => String(dayOf(iso).getUTCFullYear());
/** The months strictly between two days, for the calendar to flip through. */
function between(a: string, b: string): { year: string; day: string }[] {
  const out: { year: string; day: string }[] = [];
  const d = dayOf(a);
  let y = d.getUTCFullYear();
  let m = d.getUTCMonth() + 1;
  const end = dayOf(b);
  while (y < end.getUTCFullYear() || (y === end.getUTCFullYear() && m < end.getUTCMonth())) {
    if (m > 11) {
      m = 0;
      y++;
      continue;
    }
    out.push({ year: String(y), day: MONTHS[m] });
    m++;
  }
  return out;
}

export function planFilm(story: Story): Plan {
  // The crowd, clear of the spots where the small characters stand, so nobody blocks them.
  const blocks = (c: T.Creature) => {
    const d = (x: number) => Math.abs(c.x - x);
    if (c.row === 2) return d(SAMO_X) < 110 || d(BONK_X) < 120 || d(BOX_X) < 60;
    if (c.row === 1) return d(SAMO_X) < 64 || d(BONK_X) < 70;
    return false;
  };
  const crowd = T.makeCrowd(31, [-9000, -9000]).filter((c) => !blocks(c));
  const rnd = T.rng(11);
  const near = crowd.filter((c) => c.row === 2);
  // Who can hold a parcel: anyone whose hands are above y 560 on screen in the wide shots, so no parcel sits in the
  // caption band.
  const holders = crowd.filter((c) => c.row > 0 && c.x > 20 && c.x < 1260 && T.toScreen(WIDE_CAM, { x: c.x, y: c.y + c.r * 0.2 }).y < 560);
  const nearest = (pool: T.Creature[], x: number) => pool.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  const code = nearest(holders.filter((c) => c.row === 2), 212);
  const art = nearest(holders.filter((c) => c.row === 2 && c !== code), 560);
  const roles = [
    { c: code, kind: 'code' as const, at: B.devs },
    { c: art, kind: 'art' as const, at: B.artists },
    { c: nearest(holders.filter((c) => c !== code && c !== art), 1026), kind: 'collect' as const, at: B.collectors },
  ];
  const chosen = holders.filter((c) => hash(c.seed * 13) < 0.5 || roles.some((r) => r.c === c)).sort((a, b) => hash(a.seed * 7) - hash(b.seed * 7));
  const recipients: Recipient[] = chosen.map((c, i) => ({
    c,
    parcel: { from: { x: DISC.x - 44, y: DISC.y }, to: { x: c.x, y: c.y - c.r * 0.3 }, t0: B.give + 0.08 + (i / chosen.length) * 1.25 + rnd() * 0.1, dur: 0.85 + rnd() * 0.35, r: 1 },
    talk: B.famous + 0.05 + rnd() * 1.2,
    sent: [],
  }));
  // Speech bubbles fill the sky over the crowd, from back-row speakers only, on one band: centred at y 320 on screen in
  // the wide shot, neighbours alternately 18 px higher and lower. In order of speaking, a bubble that would come within
  // 20 px of one already up (closer than 90 px in x, at its 1.15× pop) is left out. The near row still sends its rays.
  const talkers: Recipient[] = [];
  for (const r of [...recipients].sort((a, b) => a.talk - b.talk)) {
    const inFrame = r.c.x >= 80 && r.c.x <= W - 80;
    if (r.c.row === 1 && inFrame && talkers.every((o) => Math.abs(o.c.x - r.c.x) >= 90)) talkers.push(r);
  }
  const band = WIDE_CAM.y + (320 - H / 2) / WIDE_CAM.zoom;
  talkers.sort((a, b) => a.c.x - b.c.x).forEach((r, i) => (r.bubble = { x: r.c.x, y: band + (i % 2 ? 18 : -18) }));
  const eyes = (c: T.Creature) => T.eyesOf(c);
  const crownSparks: T.Flight[] = Array.from({ length: 16 }, (_, i) => {
    const r = recipients[Math.floor(rnd() * recipients.length)];
    const t0 = B.tenDays + 0.12 + i * 0.06;
    r.sent.push(t0);
    return { from: eyes(r.c), to: { x: BONK_X + (rnd() - 0.5) * 50, y: FLOOR - 18 - rnd() * 40 }, t0, dur: 0.7 + rnd() * 0.25, r: 2.4 + rnd() * 1.2 };
  });
  const lit = crowd.filter((c) => c.row > 0 && c.x > 30 && c.x < 1250);
  const billionSparks: T.Flight[] = Array.from({ length: 28 }, (_, i) => {
    const c = lit[Math.floor(rnd() * lit.length)];
    return { from: eyes(c), to: { x: BONK_X + (rnd() - 0.5) * 90, y: FLOOR - 24 - rnd() * 60 }, t0: B.grow + 0.05 + i * 0.065, dur: 0.75 + rnd() * 0.3, r: 2.6 + rnd() * 1.4 };
  });
  // The phones in the stack, top row first, each off to someone in the crowd.
  const stack = stackSpots();
  const takers = [near[0], near[near.length - 1], ...chosen.filter((c) => c.row === 1)].filter(Boolean);
  const phones: T.Flight[] = [3, 4, 0, 2, 1].map((k, i) => {
    const c = takers[(i * 3) % takers.length];
    // Quickly, one after another, so the pedestal is empty (the last box landed by about 56.5 s) when the stamp comes down.
    return { from: { x: stack[k].x, y: stack[k].y - 44 }, to: { x: c.x, y: c.y - c.r }, t0: B.soldOut + 0.17 + i * 0.15, dur: 0.6, r: 1 };
  });

  const s = story;
  const pages: Page[] = [
    { at: S.ftx + 0.4, year: '2022', day: 'NOV' },
    { at: ARREST_AT, year: pageYear(NEWS.sbfArrested), day: pageDay(NEWS.sbfArrested) },
    { at: B.xmas - 0.1, year: pageYear(AIRDROP_DAY), day: pageDay(AIRDROP_DAY) },
    { at: B.tenDays + 0.05, year: pageYear(s.crownDay), day: pageDay(s.crownDay) },
    ...between(s.crownDay, s.lullDay).map((p, i) => ({ ...p, at: B.months + 0.05 + i * 0.12 })),
    { at: B.months + 0.75, year: pageYear(s.lullDay), day: pageDay(s.lullDay) },
    ...between(s.lullDay, s.returnDay).map((p, i) => ({ ...p, at: B.relight + 0.05 + i * 0.12 })),
    { at: RETURN_AT, year: pageYear(s.returnDay), day: pageDay(s.returnDay) },
    ...between(s.returnDay, s.billionDay).map((p, i) => ({ ...p, at: B.birthday + 0.05 + i * 0.12 })),
    { at: DECEMBER_AT, year: pageYear(s.billionDay), day: pageDay(s.billionDay) },
    { at: B.nextDay + 0.1, year: pageYear(SAGA.soldOutDay), day: pageDay(SAGA.soldOutDay) },
  ];
  const peakDay = dayOf(s.samoPeakDay);
  const centre = (c: T.Creature) => (c.row === 1 && Math.abs(c.x - 640) < 100) || (c.row === 2 && Math.abs(c.x - 640) < 130);
  return {
    story,
    crowd,
    openCrowd: crowd.filter((c) => !centre(c)),
    h: {
      samoPeak: hOf(s.samoPeak, 'samo'),
      beforeFtx: hOf(s.beforeFtx, 'samo'),
      afterFtx: hOf(s.afterFtx, 'samo'),
      christmas: hOf(s.christmas, 'samo'),
      bonkBorn: hOf(s.bonkBorn, 'bonk'),
      crownBonk: hOf(s.crown.bonk, 'bonk'),
      crownSamo: hOf(s.crown.samo, 'samo'),
      lullBonk: hOf(s.lull.bonk, 'bonk'),
      lullSamo: hOf(s.lull.samo, 'samo'),
      returnBonk: hOf(s.returned.bonk, 'bonk'),
      returnSamo: hOf(s.returned.samo, 'samo'),
      billionSamo: hOf(s.billionSamo, 'samo'),
      phoneBonk: hOf(s.phoneDayBonk, 'bonk'),
    },
    recipients,
    roles,
    crownSparks,
    billionSparks,
    phones,
    pages,
    samoPeakLabel: ['SAMO at its peak', `${MONTHS[peakDay.getUTCMonth()][0]}${MONTHS[peakDay.getUTCMonth()].slice(1).toLowerCase()} ${peakDay.getUTCFullYear()} · ${fmtUsd(s.samoPeak)}`],
    xmasLabel: fmtUsd(s.christmas, 1),
    dataDate: T.fmtDate(s.dataDate),
  };
}

// --- The cast's sizes and the crown ----------------------------------------------------------------------------------

function samoH(plan: Plan, t: number): number {
  const p = plan.h;
  let h = lerp(p.beforeFtx, p.afterFtx, easeInOut(prog(t, B.ftxDrag + 0.15, B.ftxDrag + 1.15)));
  h = lerp(h, p.christmas, easeInOut(prog(t, B.xmas, B.xmas + 0.8)));
  h = lerp(h, p.crownSamo, easeInOut(prog(t, B.tenDays, B.tenDays + 0.8)));
  h = lerp(h, p.lullSamo, easeInOut(prog(t, B.months + 0.1, B.months + 1.0)));
  h = lerp(h, p.returnSamo, easeInOut(prog(t, B.relight + 0.1, RETURN_AT + 0.4)));
  return lerp(h, p.billionSamo, easeInOut(prog(t, B.grow + 0.1, B.grow + 2.0)));
}

function bonkH(plan: Plan, t: number): number {
  const p = plan.h;
  let h = lerp(p.bonkBorn, p.crownBonk, easeOut(prog(t, B.tenDays + 0.25, B.tenDays + 1.35)));
  h = lerp(h, p.lullBonk, easeInOut(prog(t, B.months + 0.1, B.months + 1.0)));
  h = lerp(h, p.returnBonk, easeInOut(prog(t, B.relight + 0.1, RETURN_AT + 0.4)));
  return lerp(h, BILLION_H, easeInOut(prog(t, B.grow + 0.1, B.grow + 2.0)));
}

type Who = 'samo' | 'bonk';
/**
 * The crown: SAMO's, then BONK's on "Bonk was Solana's biggest", SAMO's again on "had its crown back", and BONK's
 * again once the calendar reaches the day it took #1 back (Oct 26 2023), never under an earlier date.
 */
const HOPS: [number, Who, Who][] = [
  [B.crowned + 0.15, 'samo', 'bonk'],
  [B.back + 0.3, 'bonk', 'samo'],
  [RETURN_AT + 0.15, 'samo', 'bonk'],
];
/**
 * Where the crown is, how wide, how far it is from SAMO (0) to BONK (1) for whose light it takes, and how high in its
 * flight (0 worn .. 1 at the top of a hop). A hop arcs up against the sky, to y 150 on screen or higher, growing 1.6×
 * on the way, and pops as it lands.
 */
function crownOf(plan: Plan, t: number, cam: T.Cam): { p: Pt; w: number; holder: Who; onBonk: number; flight: number } {
  const spot = (k: Who): Pt => (k === 'samo' ? T.crownSpot('samo', SAMO_X, samoH(plan, t)) : { x: BONK_X, y: FLOOR - bonkH(plan, t) * BONK_CROWN.at });
  const width = (k: Who) => (k === 'samo' ? samoH(plan, t) * 0.42 : bonkH(plan, t) * BONK_CROWN.w);
  let holder: Who = 'samo';
  let landed = -1;
  for (const [t0, from, to] of HOPS) {
    if (t < t0) break;
    const p = prog(t, t0, t0 + 0.55);
    if (p < 1) {
      const a = spot(from);
      const b = spot(to);
      const mid = lerp(a.y, b.y, 0.5);
      const top = Math.min(mid - 110, cam.y + (150 - H / 2) / cam.zoom);
      const arc = Math.sin(Math.PI * p);
      return {
        p: { x: lerp(a.x, b.x, easeInOut(p)), y: lerp(a.y, b.y, easeInOut(p)) - arc * (mid - top) },
        w: lerp(width(from), width(to), p) * (1 + 0.6 * arc),
        holder: p > 0.5 ? to : from,
        onBonk: to === 'bonk' ? p : 1 - p,
        flight: arc,
      };
    }
    holder = to;
    landed = t0 + 0.55;
  }
  const pop = landed > 0 ? Math.sin(Math.PI * prog(t, landed, landed + 0.2)) : 0;
  return { p: spot(holder), w: width(holder) * (1 + 0.25 * pop), holder, onBonk: holder === 'bonk' ? 1 : 0, flight: 0 };
}

// --- Props -----------------------------------------------------------------------------------------------------------

interface BoxStyle {
  /** 0 closed .. 1 the lid has popped off and landed on the floor to the right. */
  lid?: number;
  /** Light inside, leaking out of the seam and, once the lid is off, out of the top. */
  glow?: number;
  alpha?: number;
  rot?: number;
  bow?: number;
  /** 0 standing .. 1 burst: its front has fallen open flat, as something grows out of it. */
  fall?: number;
  /** One part only, so a character can stand between them: the light (behind it), the lid, or the box itself. */
  only?: 'light' | 'lid' | 'box';
}
/** The wrapping paper's pattern: soft pale dots on a staggered grid, scaled to the box, clipped to the paper. */
function paperDots(g: G, x0: number, y0: number, w: number, h: number, size: number): void {
  const s = size * 0.19;
  const r = size * 0.026;
  g.save();
  g.beginPath();
  g.rect(x0, y0, w, h);
  g.clip();
  g.fillStyle = 'rgba(255, 214, 216, 0.42)';
  g.beginPath();
  for (let j = 0, y = y0 + s * 0.45; y < y0 + h + r; j++, y += s * 0.75) {
    for (let x = x0 + s * (j % 2 ? 0.75 : 0.25); x < x0 + w + r; x += s) {
      g.moveTo(x + r, y);
      g.arc(x, y, r, 0, Math.PI * 2);
    }
  }
  g.fill();
  g.restore();
}

/** A gift box with its base centred on (x, base): coral paper, a gold ribbon and bow. */
function drawGiftBox(g: G, x: number, base: number, w: number, h: number, o: BoxStyle = {}): void {
  const a = o.alpha ?? 1;
  if (a <= 0.01 || w < 1) return;
  const lidH = h * 0.2;
  const top = base - h + lidH;
  const glow = o.glow ?? 0;
  const part = (p: BoxStyle['only']) => !o.only || o.only === p;
  g.save();
  g.globalAlpha *= a;
  if (o.rot) {
    g.translate(x, base - h / 2);
    g.rotate(o.rot);
    g.translate(-x, -(base - h / 2));
  }
  const u = clamp(o.lid ?? 0);
  // Open, the added light is kept low and its core is painted on top, so where the lights stack it stays warm.
  if (part('light') && glow > 0) T.drawGlow(g, T.LIGHT, x, top, w * 1.9, glow * lerp(0.8, 0.35, clamp(u * 4)));
  if (part('box')) {
    g.save();
    const f = easeIn(clamp(o.fall ?? 0));
    if (f > 0) {
      g.translate(x, base);
      g.scale(1 + 0.3 * f, 1 - 0.9 * f);
      g.translate(-x, -base);
    }
    const bg = g.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
    bg.addColorStop(0, '#ff7a80');
    bg.addColorStop(0.55, PAPER);
    bg.addColorStop(1, PAPER_DARK);
    g.fillStyle = bg;
    g.beginPath();
    g.roundRect(x - w / 2, top, w, base - top, Math.min(4, w * 0.06));
    g.fill();
    if (w >= 44) paperDots(g, x - w / 2, top, w, base - top, w);
    g.fillStyle = T.GOLD;
    g.fillRect(x - w * 0.08, top, w * 0.16, base - top);
    g.fillStyle = 'rgba(255, 255, 255, 0.16)';
    g.fillRect(x - w / 2 + w * 0.08, top + 2, w * 0.06, base - top - 4);
    g.restore();
    if (glow > 0 && u <= 0.02) {
      g.fillStyle = T.withAlpha(T.LIGHT_HOT, clamp(glow));
      g.fillRect(x - w / 2, top - 1.5, w, 3);
    }
  }
  // The lid: on, or popping off in an arc to land on its edge, leaning on the box's right side with its bow outward,
  // so it reads as the lid rather than a second, flat gift.
  const lean = Math.PI / 2 - 0.25;
  const lx = lerp(x, x + w / 2 + w * 0.56 * Math.cos(lean), easeOut(u)) + Math.sin(Math.PI * u) * w * 0.35;
  const ly = lerp(top, base - w * 0.56 * Math.sin(lean), easeIn(u)) - Math.sin(Math.PI * u) * h * 0.9;
  const lr = lean * easeInOut(u) + Math.sin(Math.PI * u) * 0.9;
  if (part('light') && glow > 0 && u > 0.02) {
    // Light pouring up out of the open box.
    g.save();
    g.globalCompositeOperation = 'lighter';
    const lg = g.createLinearGradient(0, top, 0, top - h * 2.2);
    lg.addColorStop(0, T.withAlpha(T.LIGHT, 0.22 * glow));
    lg.addColorStop(1, T.withAlpha(T.LIGHT, 0));
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(x - w * 0.46, top);
    g.lineTo(x + w * 0.46, top);
    g.lineTo(x + w * 0.95, top - h * 2.2);
    g.lineTo(x - w * 0.95, top - h * 2.2);
    g.closePath();
    g.fill();
    g.restore();
    // The hot core, painted over: it can never get whiter than the light itself.
    const core = g.createRadialGradient(x, top, 0, x, top, w * 1.05);
    core.addColorStop(0, T.withAlpha(T.LIGHT_HOT, 0.95 * clamp(glow)));
    core.addColorStop(0.35, T.withAlpha(T.LIGHT_HOT, 0.5 * clamp(glow)));
    core.addColorStop(1, T.withAlpha(T.LIGHT_HOT, 0));
    g.fillStyle = core;
    g.beginPath();
    g.arc(x, top, w * 1.05, 0, Math.PI * 2);
    g.fill();
  }
  if (!part('lid')) {
    g.restore();
    return;
  }
  g.save();
  g.translate(lx, ly);
  g.rotate(lr);
  const lg = g.createLinearGradient(-w * 0.56, 0, w * 0.56, 0);
  lg.addColorStop(0, '#ff8a8f');
  lg.addColorStop(0.55, '#f2646c');
  lg.addColorStop(1, PAPER_DARK);
  g.fillStyle = lg;
  g.beginPath();
  g.roundRect(-w * 0.56, -lidH, w * 1.12, lidH, Math.min(3, w * 0.05));
  g.fill();
  g.fillStyle = T.GOLD_HI;
  g.fillRect(-w * 0.08, -lidH, w * 0.16, lidH);
  // The bow.
  const bow = o.bow ?? 1;
  if (bow > 0.01) {
    g.save();
    g.translate(0, -lidH);
    g.scale(bow, bow);
    g.fillStyle = T.GOLD;
    g.strokeStyle = T.GOLD_LO;
    g.lineWidth = Math.max(0.8, w * 0.025);
    for (const s of [-1, 1]) {
      g.beginPath();
      g.ellipse(s * w * 0.17, -w * 0.09, w * 0.17, w * 0.1, s * 0.45, 0, Math.PI * 2);
      g.fill();
      g.stroke();
    }
    g.beginPath();
    g.arc(0, -w * 0.03, w * 0.07, 0, Math.PI * 2);
    g.fill();
    g.stroke();
    g.restore();
  }
  g.restore();
  g.restore();
}

/** A parachute over a parcel hanging from (x, y), the top of the parcel; `furl` 0 open .. 1 collapsed. */
function drawParachute(g: G, x: number, y: number, w: number, a: number, furl: number, t: number): void {
  if (a <= 0.01) return;
  // Landed, it collapses: the canopy flattens to 15% of its height and falls onto the parcel, tipping to one side, and
  // its lines go slack.
  const cy = y - w * 0.95 + furl * w * 0.8;
  const cx = x + furl * w * 0.2;
  const open = 1 - furl;
  const cw = w * (1 - 0.15 * furl);
  const ch = w * 0.42 * (0.15 + 0.85 * open);
  const sway = Math.sin(t * 2.6) * 0.06 * open + 0.3 * furl;
  g.save();
  g.globalAlpha *= a;
  g.translate(x, y);
  g.rotate(sway);
  g.translate(-x, -y);
  g.strokeStyle = 'rgba(255, 243, 223, 0.6)';
  g.lineWidth = 1.1;
  g.beginPath();
  for (const s of [-1, -0.35, 0.35, 1]) {
    const x0 = cx + (s * cw) / 2;
    const x1 = x + s * w * 0.14;
    g.moveTo(x0, cy);
    g.quadraticCurveTo((x0 + x1) / 2 + s * w * 0.12 * furl, (cy + y) / 2 + w * 0.12 * furl, x1, y);
  }
  g.stroke();
  // The canopy: four panels, coral and cream.
  for (let i = 0; i < 4; i++) {
    const a0 = Math.PI + (i * Math.PI) / 4;
    const a1 = a0 + Math.PI / 4;
    g.fillStyle = i % 2 ? '#fff3df' : PAPER;
    g.beginPath();
    g.moveTo(cx, cy);
    g.ellipse(cx, cy, cw / 2, ch, 0, a0, a1);
    g.closePath();
    g.fill();
  }
  g.fillStyle = 'rgba(21, 18, 42, 0.18)';
  g.beginPath();
  g.ellipse(cx, cy, cw / 2, ch * 0.22, 0, 0, Math.PI);
  g.fill();
  g.restore();
}

/** A small badge for who got the gift: developers, artists, collectors. */
function drawRole(g: G, kind: Role, x: number, y: number, r: number, a: number): void {
  if (a <= 0.01) return;
  T.drawGlow(g, T.GOLD, x, y, r * 2.4, 0.35 * a);
  g.save();
  g.globalAlpha *= a;
  g.translate(x, y);
  g.fillStyle = 'rgba(18, 16, 44, 0.94)';
  g.beginPath();
  g.arc(0, 0, r, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = T.withAlpha(T.GOLD_HI, 0.9);
  g.lineWidth = 2;
  g.stroke();
  if (kind === 'code') {
    setFont(g, r * 0.78, 900, 0);
    g.fillStyle = '#86f5b4';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('</>', 0, r * 0.04);
  } else if (kind === 'art') {
    g.fillStyle = '#fff3df';
    g.beginPath();
    g.ellipse(0, 0, r * 0.66, r * 0.52, -0.2, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(18, 16, 44, 0.94)';
    g.beginPath();
    g.arc(r * 0.26, r * 0.2, r * 0.12, 0, Math.PI * 2);
    g.fill();
    for (const [dx, dy, c] of [[-0.32, -0.12, PAPER], [-0.02, -0.28, T.GOLD], [0.3, -0.12, '#6f8cff'], [-0.26, 0.2, '#86f5b4']] as const) {
      g.fillStyle = c;
      g.beginPath();
      g.arc(dx * r, dy * r, r * 0.11, 0, Math.PI * 2);
      g.fill();
    }
  } else {
    g.fillStyle = T.GOLD;
    g.fillRect(-r * 0.58, -r * 0.5, r * 1.16, r * 1.0);
    g.fillStyle = '#25305e';
    g.fillRect(-r * 0.44, -r * 0.36, r * 0.88, r * 0.72);
    g.fillStyle = '#86f5b4';
    g.beginPath();
    g.moveTo(-r * 0.44, r * 0.36);
    g.lineTo(-r * 0.1, -r * 0.06);
    g.lineTo(r * 0.12, r * 0.16);
    g.lineTo(r * 0.26, r * 0.02);
    g.lineTo(r * 0.44, r * 0.36);
    g.closePath();
    g.fill();
    g.fillStyle = T.GOLD_HI;
    g.beginPath();
    g.arc(r * 0.22, -r * 0.18, r * 0.09, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

/**
 * A speech bubble with BONK's face in it, `r` tall from its centre (2.4r × 2r): someone telling someone else. A short
 * tail points down at the speaker, `to`.
 */
function drawBubble(g: G, x: number, y: number, r: number, a: number, to: Pt): void {
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = '#fff6e6';
  const dx = to.x - x;
  const dy = to.y - y;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const reach = Math.min(r * 1.8, len - r * 0.7);
  const tip = { x: x + (dx / len) * reach, y: y + (dy / len) * reach };
  g.beginPath();
  g.moveTo(x + nx * r * 0.3, y + ny * r * 0.3);
  g.lineTo(tip.x, tip.y);
  g.lineTo(x - nx * r * 0.3, y - ny * r * 0.3);
  g.closePath();
  g.fill();
  g.beginPath();
  g.ellipse(x, y, r * 1.2, r, 0, 0, Math.PI * 2);
  g.fill();
  // BONK, in a few strokes, big enough to read in a feed.
  const k = r * 0.75;
  g.fillStyle = BONK_ORANGE;
  g.beginPath();
  g.moveTo(x - k * 0.82, y - k * 0.2);
  g.lineTo(x - k * 0.62, y - k * 1.05);
  g.lineTo(x - k * 0.18, y - k * 0.62);
  g.moveTo(x + k * 0.82, y - k * 0.2);
  g.lineTo(x + k * 0.62, y - k * 1.05);
  g.lineTo(x + k * 0.18, y - k * 0.62);
  g.fill();
  g.beginPath();
  g.arc(x, y, k * 0.78, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#fff1d6';
  g.beginPath();
  g.ellipse(x, y + k * 0.26, k * 0.46, k * 0.36, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = INK;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(x + s * k * 0.3, y - k * 0.12, Math.max(0.8, k * 0.11), 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

const RAY = '#ffd27a';
/** Names and marks that are not light: cream, since gold means light. */
const NAME_INK = '#fff6e8';
/** The scale's numbers sit a step below the billion's gold. */
const PRICE_INK = '#e6dfd3';
const BONK_INK = '#f0cb78';
/** Every block's second line ("the phone", "the first"), a step below its number, at full strength. */
const SECOND_INK = '#cbbfa9';
/** How long a pulse of attention takes to run from someone's eyes to BONK. */
const PULSE = 0.6;
/**
 * A dark scrim under a block of numbers, so they read over lit windows: its flat core covers the text box plus 36 px
 * on screen and feathers out over about 40 px; inside it the city dims to about a quarter.
 */
function drawScrim(g: G, x0: number, y0: number, x1: number, y1: number, a: number, fz: number): void {
  if (a <= 0.01) return;
  const m = 36 * fz;
  g.save();
  g.filter = `blur(${(20 * g.canvas.width) / W}px)`;
  g.fillStyle = `rgba(6, 8, 28, ${(0.75 * a).toFixed(3)})`;
  g.beginPath();
  g.roundRect(x0 - m, y0 - m, x1 - x0 + 2 * m, y1 - y0 + 2 * m, m);
  g.fill();
  g.restore();
}
/** A number's warm halo: the text once more beneath itself, blurred, in gold. */
function glowLabel(g: G, s: string, x: number, y: number, size: number, a: number, align: CanvasTextAlign): void {
  if (a <= 0.01) return;
  // Its own light, added under the sharp text: a wide 20 px glow at 60% and a tight 6 px bloom at 70%.
  for (const [blur, k] of [[20, 0.6], [6, 0.7]] as const) {
    g.save();
    g.globalAlpha *= k * a;
    g.globalCompositeOperation = 'lighter';
    g.filter = `blur(${(blur * g.canvas.width) / W}px)`;
    setFont(g, size, 900, 0);
    g.textAlign = align;
    g.textBaseline = 'alphabetic';
    g.fillStyle = RAY;
    g.fillText(s, x, y);
    g.restore();
  }
}

/** Attention as a ray of light from someone's eyes to what they look at: a 3 px line in a soft glow, brightest where it lands. */
function drawAttention(g: G, from: Pt, to: Pt, a: number, fz: number, gap?: [number, number]): void {
  if (a <= 0.01) return;
  const along = (u: number): Pt => ({ x: lerp(from.x, to.x, u), y: lerp(from.y, to.y, u) });
  // Painted over, not added: where many rays cross they stay gold instead of burning to white.
  g.save();
  g.lineCap = 'round';
  const stroke = (alpha: number, width: number) => {
    const lg = g.createLinearGradient(from.x, from.y, to.x, to.y);
    lg.addColorStop(0, T.withAlpha(RAY, alpha * 0.5));
    lg.addColorStop(1, T.withAlpha(RAY, alpha));
    g.strokeStyle = lg;
    g.lineWidth = width * fz;
    g.beginPath();
    g.moveTo(from.x, from.y);
    if (gap) {
      const [p, q] = [along(gap[0]), along(gap[1])];
      g.lineTo(p.x, p.y);
      g.moveTo(q.x, q.y);
    }
    g.lineTo(to.x, to.y);
    g.stroke();
  };
  stroke(0.06 * a, 14);
  stroke(0.3 * a, 6);
  stroke(0.9 * a, 2.5);
  g.restore();
}
/** A pulse running along a ray of attention, `u` 0 at the eyes .. 1 where it lands. */
function drawPulse(g: G, from: Pt, to: Pt, u: number, fz: number): void {
  if (u <= 0 || u >= 1) return;
  const x = lerp(from.x, to.x, u);
  const y = lerp(from.y, to.y, u);
  const a = Math.min(1, u * 6, (1 - u) * 6);
  T.drawGlow(g, RAY, x, y, 18 * fz, 0.9 * a);
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = '#fff6dc';
  g.beginPath();
  g.arc(x, y, 3.2 * fz, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

/** The supply of BONK as one coin that splits in two; the given half bursts into parcels. */
function drawDisc(g: G, t: number, zoomFix: number): void {
  const appear = easeBack(prog(t, B.disc, B.disc + 0.5));
  if (appear <= 0.01) return;
  const split = easeInOut(prog(t, B.split, B.split + 0.35));
  const burst = prog(t, B.give, B.give + 0.4);
  const gone = 1 - prog(t, B.collectors + 0.5, S.why);
  const r = DISC.r * appear;
  if (gone <= 0.01) return;
  // One round glow behind both halves (inside a half's clip it would show the clip's square edges).
  T.drawGlow(g, BONK_ORANGE, DISC.x, DISC.y, r * 1.5, 0.35 * gone * (1 - 0.5 * burst));
  const half = (side: -1 | 1) => {
    const kept = side === 1;
    const a = (kept ? 1 : 1 - burst) * gone;
    if (a <= 0.01) return;
    const k = kept ? 1 : 1 - 0.7 * easeIn(burst);
    const cx = DISC.x + side * 20 * split;
    g.save();
    g.globalAlpha *= a;
    g.beginPath();
    g.rect(side === -1 ? cx - r - 4 : cx, DISC.y - r - 4, r + 4, r * 2 + 8);
    g.clip();
    g.translate(cx, DISC.y);
    g.scale(k, k);
    const fill = g.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r);
    fill.addColorStop(0, '#ffc27a');
    fill.addColorStop(0.6, BONK_ORANGE);
    fill.addColorStop(1, '#b85a1e');
    g.fillStyle = fill;
    g.beginPath();
    g.arc(0, 0, r, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = 'rgba(255, 232, 190, 0.7)';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(0, 0, r * 0.8, 0, Math.PI * 2);
    g.stroke();
    g.restore();
  };
  half(-1);
  half(1);
  const la = appear * gone;
  // Cream over a 3 px brown stroke, so the words hold on the orange and in the light.
  const word = (s: string, x: number, size: number, a: number) => {
    if (a <= 0.01) return;
    g.save();
    g.globalAlpha *= a;
    setFont(g, size * zoomFix, 900, 0);
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.lineJoin = 'round';
    g.lineWidth = 3 * zoomFix;
    g.strokeStyle = 'rgba(122, 58, 16, 0.5)';
    g.strokeText(s, x, DISC.y + 9.5 * zoomFix);
    g.fillStyle = NAME_INK;
    g.fillText(s, x, DISC.y + 9.5 * zoomFix);
    g.restore();
  };
  word('ALL BONK', DISC.x, 26, la * (1 - split));
  word('50%', DISC.x - 20 * split - r * 0.48, 28, la * split * (1 - burst));
  word('50%', DISC.x + 20 * split + r * 0.48, 28, la * split);
  if (burst > 0 && burst < 1) T.drawGlow(g, T.LIGHT_HOT, DISC.x - r * 0.5, DISC.y, r * 1.8, 0.8 * (1 - burst));
}

/** The calendar in the corner, flipping to each date the story reaches. */
function drawCalendar(g: G, plan: Plan, t: number): void {
  // It steps out of the gift's close-up.
  const away = prog(t, at('gift') + 0.1, at('gift') + 0.4) * (1 - prog(t, S.half, S.half + 0.3));
  const a = easeOut(prog(t, S.ftx + 0.3, S.ftx + 0.7)) * (1 - prog(t, S.title, S.title + 0.4)) * (1 - away);
  if (a <= 0.01) return;
  let i = -1;
  for (let k = 0; k < plan.pages.length; k++) if (t >= plan.pages[k].at) i = k;
  if (i < 0) return;
  const cur = plan.pages[i];
  const prev = plan.pages[i - 1];
  const flip = prog(t, cur.at, cur.at + 0.16);
  const x = 1086;
  const y = 34;
  const w = 152;
  const hh = 36;
  const bh = 72;
  // Full size and strength for a moment around each flip; smaller and dimmer in between, anchored at its top right.
  let e = 0;
  for (const p of plan.pages) e = Math.max(e, easeInOut(prog(t, p.at - 0.3, p.at)) * (1 - easeInOut(prog(t, p.at + 1.2, p.at + 1.5))));
  const dim = 0.7 + 0.3 * e;
  const page = (p: { year: string; day: string }, sy: number, shade: number) => {
    g.save();
    g.translate(x, y);
    g.scale(1, sy);
    g.fillStyle = PAPER_DARK;
    g.beginPath();
    g.roundRect(0, 0, w, hh, [10, 10, 0, 0]);
    g.fill();
    // At rest its paper sinks back to 45% and its day turns cream, so it doesn't pull the eye from the story; for each
    // flip it is full paper with dark ink.
    const ga = g.globalAlpha;
    g.globalAlpha = ga * Math.min(1, lerp(0.45, 1, e) / dim);
    g.fillStyle = '#fff3df';
    g.beginPath();
    g.roundRect(0, hh, w, bh, [0, 0, 10, 10]);
    g.fill();
    // The year is the only cue that 2022 has become 2023, so it keeps full strength while the card rests dimmed.
    g.globalAlpha = Math.min(1, ga / dim);
    setFont(g, 23, 800, 2);
    g.fillStyle = '#fff6e8';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(p.year, w / 2 + 1, hh / 2 + 1);
    setFont(g, 36, 900, 0.5);
    g.fillStyle = T.mixHex('#f3e6c8', INK, e);
    g.fillText(p.day, w / 2, hh + bh / 2 + 2);
    g.globalAlpha = ga;
    if (shade > 0) {
      g.fillStyle = `rgba(10, 8, 30, ${shade})`;
      g.fillRect(0, 0, w, hh + bh);
    }
    g.restore();
  };
  const k = 0.8 + 0.2 * e;
  g.save();
  g.globalAlpha *= a * dim;
  g.translate(x + w, y);
  g.scale(k, k);
  g.translate(-(x + w), -y);
  g.fillStyle = 'rgba(2, 3, 13, 0.4)';
  g.beginPath();
  g.roundRect(x + 4, y + 6, w, hh + bh, 10);
  g.fill();
  page(cur, 1, 0);
  if (prev && flip < 1) page(prev, 1 - easeIn(flip), 0.35 * flip);
  g.fillStyle = '#2a1a33';
  for (const dx of [w * 0.28, w * 0.72]) {
    g.beginPath();
    g.arc(x + dx, y + 2, 5, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

const FLAKES = (() => {
  const r = T.rng(41);
  return Array.from({ length: 150 }, () => ({ x: r() * (W + 80) - 40, y: r() * (H + 40), d: 0.2 + r() * 0.8, s: r() * 6.28 }));
})();
/** Snow, in front of the lens: near flakes big and quick, far ones small and slow. */
function drawSnow(g: G, t: number, a: number): void {
  if (a <= 0.01) return;
  g.save();
  g.fillStyle = '#eef1ff';
  for (const f of FLAKES) {
    const y = ((f.y + t * (16 + 44 * f.d)) % (H + 40)) - 20;
    const x = f.x + Math.sin(t * (0.5 + f.d * 0.4) + f.s) * 12 * f.d;
    g.globalAlpha = a * (0.22 + 0.55 * f.d);
    g.beginPath();
    g.arc(x, y, 0.7 + 2.2 * f.d, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
/** Winter: the hook, Christmas to January, and December again once the calendar reaches it. */
function snowAt(t: number): number {
  const hookSnow = 0.85 * (1 - prog(t, S.ftx - 0.3, S.ftx));
  const winter = prog(t, B.xmas - 0.2, B.xmas + 1.0) * (1 - prog(t, B.months, B.months + 0.8));
  const december = prog(t, DECEMBER_AT - 0.2, DECEMBER_AT + 0.8);
  return t < S.ftx ? hookSnow : Math.max(winter, december * (t >= TITLE_AT ? 0.7 : 1));
}
/** Snow lying on the floor: it settles over the first seconds of a snowfall and melts as the months pass. */
function coverAt(t: number): number {
  if (t < S.ftx) return 0.9;
  const winter = prog(t, B.xmas, B.xmas + 2.5) * (1 - prog(t, B.months, B.months + 1.2));
  return Math.max(winter, prog(t, DECEMBER_AT, DECEMBER_AT + 2.5));
}
/** The floor under snow: a pale sheen thickest at the far edge, soft drifts, and a bright rim where it meets the sky. */
function drawSnowCover(g: G, a: number): void {
  if (a <= 0.01) return;
  g.save();
  const edge = () => {
    g.moveTo(-W * 3, 574);
    g.quadraticCurveTo(640, 518, W * 4, 574);
  };
  g.beginPath();
  edge();
  g.lineTo(W * 4, H * 5);
  g.lineTo(-W * 3, H * 5);
  g.closePath();
  g.clip();
  const sg = g.createLinearGradient(0, HORIZON, 0, H + 160);
  sg.addColorStop(0, T.withAlpha('#c3cbff', 0.15 * a));
  sg.addColorStop(0.25, T.withAlpha('#a6b0f0', 0.075 * a));
  sg.addColorStop(1, T.withAlpha('#8d96e0', 0.03 * a));
  g.fillStyle = sg;
  g.fillRect(-W * 3, HORIZON - 30, W * 8, H * 5);
  for (let i = 0; i < 14; i++) {
    const x = -260 + hash(i * 3.7 + 0.5) * 1800;
    const y = T.floorY(x) + 14 + hash(i * 5.1 + 0.2) ** 1.6 * 180;
    const rx = 70 + hash(i * 2.3 + 0.9) * 140;
    g.fillStyle = T.withAlpha('#d6dcff', (0.025 + 0.025 * hash(i * 9.1)) * a);
    g.beginPath();
    g.ellipse(x, y, rx, rx * 0.08, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
  g.save();
  g.strokeStyle = T.withAlpha('#e4e8ff', 0.3 * a);
  g.lineWidth = 2;
  g.beginPath();
  edge();
  g.stroke();
  g.restore();
}

const FTX_TOWER: Tower = { x: FTX_X, w: 118, h: 392, seed: 7 };
const TOWERS: Tower[] = (() => {
  const r = T.rng(23);
  const out: Tower[] = [];
  let x = -280;
  while (x < 1580) {
    const w = 58 + r() * 60;
    const cx = x + w / 2;
    const h = 110 + r() * 190 - (Math.abs(cx - 640) < 260 ? 40 : 0);
    if (Math.abs(cx - FTX_X) > (w + FTX_TOWER.w) / 2 + 10) out.push({ x: cx, w, h, seed: r() * 1000 });
    x += w + 8 + r() * 24;
  }
  return out;
})();
/** A second skyline farther back, hazier and slower, so the city has depth. */
const FAR_TOWERS: Tower[] = (() => {
  const r = T.rng(57);
  const out: Tower[] = [];
  let x = -700;
  while (x < 2000) {
    const w = 36 + r() * 54;
    out.push({ x: x + w / 2, w, h: 150 + r() * 230, seed: r() * 1000 });
    x += w + 3 + r() * 12;
  }
  return out;
})();
/** Where the city meets the stage: the far edge of the floor, in stage space. */
const HORIZON = 546;
/** The towers run on this far below the horizon, behind the floor, so their bases never show a gap. */
const SINK = 40;
const TOWER_INK = '#171d5a';

function drawTower(g: G, tw: Tower, t: number, lit: (f: number) => number, ftx: boolean): void {
  const ground = T.floorY(tw.x) + 8;
  const top = ground - tw.h;
  const x0 = tw.x - tw.w / 2;
  const lg = g.createLinearGradient(0, top, 0, ground);
  lg.addColorStop(0, ftx ? '#1d2468' : TOWER_INK);
  lg.addColorStop(1, '#0b0f36');
  g.fillStyle = lg;
  g.fillRect(x0, top, tw.w, tw.h + SINK);
  // Rooflines: flat, a setback, a slope or a mast.
  const roof = ftx ? 0 : Math.floor(hash(tw.seed * 1.7) * 4);
  const rise = 16 + hash(tw.seed * 2.3) * 18;
  g.fillStyle = TOWER_INK;
  if (roof === 1) g.fillRect(tw.x - tw.w * 0.3, top - rise, tw.w * 0.6, rise + 1);
  if (roof === 2) {
    g.beginPath();
    g.moveTo(x0, top + 1);
    g.lineTo(x0 + tw.w, top - rise);
    g.lineTo(x0 + tw.w, top + 1);
    g.closePath();
    g.fill();
  }
  if (roof === 3) {
    const mx = tw.x + (hash(tw.seed * 3.1) - 0.5) * tw.w * 0.4;
    g.fillRect(mx - 1.5, top - rise - 14, 3, rise + 15);
    T.drawGlow(g, '#aab6ff', mx, top - rise - 15, 7, 0.35 * lit(0));
  }
  g.fillStyle = 'rgba(130, 140, 255, 0.2)';
  g.fillRect(x0, top, 2, tw.h);
  g.fillRect(x0, top, tw.w, 2);
  // Each tower has windows of its own kind (a grid, tall strips, office floors or wide pairs) and its own share of
  // lights. Office floors light up a floor at a time.
  const kind = ftx ? 0 : Math.floor(hash(tw.seed * 4.7) * 4);
  const [ww, wh, step, rowH] = ([[5, 8, 13, 17], [3, 13, 8, 20], [10, 4, 15, 11], [8, 7, 17, 19]] as const)[kind];
  const share = ftx ? 0.55 : 0.3 + 0.45 * hash(tw.seed * 5.9);
  const cols = Math.max(1, Math.floor((tw.w - 9 - ww) / step) + 1);
  const head = ftx ? 70 : 16;
  const rows = Math.floor((tw.h - head - 10) / rowH);
  const ox = tw.x - ((cols - 1) * step) / 2 - ww / 2;
  for (let j = 0; j < rows; j++) {
    const wy = top + head + j * rowH;
    const l = lit((wy - top) / tw.h);
    const floor = hash(tw.seed * 0.37 + j * 13.3);
    for (let i = 0; i < cols; i++) {
      const own = hash(tw.seed + i * 7.1 + j * 13.3);
      const k = kind === 2 ? 0.75 * floor + 0.25 * own : own;
      const wx = ox + i * step;
      // Every window is dark glass, so a city with its lights out still reads as a city; some of them light up.
      g.globalAlpha = 0.5;
      g.fillStyle = '#29317f';
      g.fillRect(wx, wy, ww, wh);
      if (k < 1 - share || l <= 0.02) continue;
      g.globalAlpha = l * (0.5 + 0.4 * own);
      g.fillStyle = own > 0.94 ? '#bfe3ff' : '#ffd98a';
      g.fillRect(wx, wy, ww, wh);
    }
  }
  g.globalAlpha = 1;
  if (ftx) {
    // Its name stays readable, and its beacon keeps blinking, all the way down.
    T.drawLabel(g, 'FTX', tw.x, top + 46, 34, 0.95, '#f2f3fa', 'center', 900);
    g.strokeStyle = '#3a4290';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(tw.x, top);
    g.lineTo(tw.x, top - 40);
    g.stroke();
    T.drawGlow(g, '#ff5a5a', tw.x, top - 42, 14, 0.8 * (Math.sin(t * 4) > 0.2 ? 1 : 0.25));
  }
}

/** A tower of the far skyline: a flat silhouette with a few lit windows. */
function drawFarTower(g: G, tw: Tower, l: number): void {
  const top = HORIZON + 4 - tw.h;
  const x0 = tw.x - tw.w / 2;
  g.fillStyle = '#121850';
  g.fillRect(x0, top, tw.w, tw.h + SINK);
  if (l <= 0.02) return;
  g.fillStyle = '#ffd98a';
  for (let j = 0; top + 12 + j * 14 < HORIZON - 8; j++) {
    for (let i = 0; 6 + i * 9 + 3 < tw.w - 4; i++) {
      if (hash(tw.seed + i * 5.3 + j * 11.9) < 0.82) continue;
      g.globalAlpha = l * 0.4;
      g.fillRect(x0 + 6 + i * 9, top + 12 + j * 14, 3, 5);
    }
  }
  g.globalAlpha = 1;
}

/**
 * Draws part of the city behind the stage, from inside the stage camera. Being far away, it pans by `pan` and zooms by
 * `zoom` of what the stage does, and its base stays pinned to the stage's horizon.
 */
function cityLayer(g: G, cam: T.Cam, pan: number, zoom: number, draw: () => void): void {
  g.save();
  // Back out of the stage camera, to the screen...
  g.translate(cam.x, cam.y);
  g.scale(1 / cam.zoom, 1 / cam.zoom);
  g.translate(-W / 2, -H / 2);
  // ...and into this layer's own, with its base where the horizon is on screen.
  const z = 1 + (cam.zoom - 1) * zoom;
  g.translate(W / 2, H / 2 + (HORIZON - cam.y) * cam.zoom);
  g.scale(z, z);
  g.translate(-(640 + (cam.x - 640) * pan), -HORIZON);
  draw();
  g.restore();
}

/** Props out of the light take a deeper night than the characters, so a dark parcel never outshines a dark dog. */
const PROP_NIGHT = 0.9;

/** FTX's dust, in three flat tones: its base, its billow, and where it is lit from above. */
const DUST_LO = '#4f4b7c';
const DUST = '#6c6994';
const DUST_HI = '#7b78a3';
/** A puff's lit edge: a pale crescent on its top-left, toward the light, so the cloud has volume. */
let minusLayer: HTMLCanvasElement | null = null;
/** Fills `a` minus `b` in `color`, through a layer: a union of circles can't be cut from another with a clip. */
function fillMinus(g: G, a: Path2D, b: Path2D, color: string): void {
  const c = (minusLayer ??= document.createElement('canvas'));
  if (c.width !== g.canvas.width || c.height !== g.canvas.height) {
    c.width = g.canvas.width;
    c.height = g.canvas.height;
  }
  const lg = c.getContext('2d')!;
  lg.setTransform(1, 0, 0, 1, 0, 0);
  lg.globalCompositeOperation = 'source-over';
  lg.clearRect(0, 0, c.width, c.height);
  lg.setTransform(g.getTransform());
  lg.fillStyle = color;
  lg.fill(a);
  lg.globalCompositeOperation = 'destination-out';
  lg.fill(b);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.drawImage(c, 0, 0);
  g.restore();
}

/**
 * FTX's tower tips over its right foot, sinking as it goes, and hits the ground on the beat: a cloud of dust bursts out
 * and up, chips of it arc away, and under the dust the rest of it goes down.
 */
function drawFtxFall(g: G, t: number, lit: (f: number) => number): void {
  const base = T.floorY(FTX_X) + 8;
  const tip = prog(t, B.ftxFall, B.ftxImpact - 0.09);
  const under = prog(t, B.ftxImpact + 0.08, B.ftxImpact + 0.4);
  ftxChips(g, t, true);
  if (under < 1) {
    const pivot = { x: FTX_X + FTX_TOWER.w / 2, y: base };
    g.save();
    g.beginPath();
    g.rect(-3000, -3000, 8000, 3000 + base - 10);
    g.clip();
    g.translate(pivot.x, pivot.y + FTX_TOWER.h * (0.6 * tip ** 3 + 0.5 * under));
    g.rotate((Math.PI / 9) * tip * tip + 0.1 * under);
    g.translate(-pivot.x, -pivot.y);
    drawTower(g, FTX_TOWER, t, lit, true);
    drawSbf(g, t, base - FTX_TOWER.h);
    g.restore();
  }
  const dust = ftxDust(t);
  if (!dust) return;
  const { cx, size, a, puffs } = dust;
  // Hard-edged and toon-shaded in three tones, each one merged shape so it reads as one cloud, not a pile of balls: the
  // dark base, the body over it (inset 8%, lifted a little, so the base shows along the bottom), and the lit top on
  // the cloud's upper 40%; a lit crescent on the five highest puffs only. Painted as one layer, so as it fades no tone
  // shows through another. Its light from below and the flash go over the vignette (impactLight).
  T.drawLayered(g, cx - 340, base - 240, cx + 340, base + 10, a, 1, (lg) => {
    lg.fillStyle = DUST_LO;
    lg.fill(puffShape(puffs, 0, 0));
    // The body, each puff grown 4 px so no dark notch shows between them.
    const body = puffShape(puffs, 0.08, 0.06, 4);
    lg.fillStyle = DUST;
    lg.fill(body);
    // The lit top: the body minus itself moved down, so a cap of light follows every billow.
    fillMinus(lg, body, shifted(body, 0, 24 * size), DUST_HI);
    // A pale rim along the whole cloud's upper-left edge: the body minus itself moved (6, 8).
    fillMinus(lg, body, shifted(body, 6, 8), T.withAlpha('#b4b0d6', 0.5));
  });
  ftxChips(g, t, false);
}

/** Sam Bankman-Fried on FTX's roof, left of its mast, at this scale (about 105 px tall on screen). */
const SBF = { dx: -26, s: 0.38 };

/**
 * Sam Bankman-Fried stands on FTX's roof (`roof` its top), in the dark until a spotlight finds him as his name is said,
 * named beside him. On "FTX" his light clicks off with the tower's, and he rides it down, arms up, into the dust.
 */
function drawSbf(g: G, t: number, roof: number): void {
  const x = FTX_X + SBF.dx;
  const on = t < B.ftxCollapse ? T.switchOn(t, B.sbf) : 0;
  if (on > 0) T.drawBeam(g, { x: x + 60, y: -330 }, { x, y: roof + 2 }, 46, on, t);
  const flail = easeOut(prog(t, B.ftxFall, B.ftxFall + 0.35));
  T.drawLayered(g, x - 45, roof - 125, x + 45, roof + 4, 1, 0.3 + 0.7 * on, (lg) => drawPerson(lg, 'sbf', x, roof, SBF.s, { flail }));
  const name = easeOut(prog(t, B.sbf + 0.1, B.sbf + 0.4)) * (1 - prog(t, B.ftxCollapse - 0.25, B.ftxCollapse + 0.05));
  // Level with his face, clear of his curls.
  if (name > 0.01) T.onHud(g, () => T.drawLabel(g, 'Sam Bankman-Fried', x - 32, roof - 200 * SBF.s, 24, name, T.CAPTION, 'right', 800));
}

interface Puff {
  x: number;
  y: number;
  r: number;
}
/** FTX's dust at t, in the city layer: its puffs, their scale and the cloud's opacity; null before the impact and once it has cleared. */
function ftxDust(t: number): { cx: number; size: number; a: number; puffs: Puff[] } | null {
  const u = prog(t, B.ftxImpact, B.ftxImpact + 1.16);
  if (u <= 0 || u >= 1) return null;
  const base = T.floorY(FTX_X) + 8;
  const burst = easeOut(prog(t, B.ftxImpact, B.ftxImpact + 0.45));
  // Opaque while it is thick, so nothing shows through; then it thins out and fades as one cloud.
  const a = 1 - easeInOut(prog(u, 0.6, 1));
  const cx = FTX_X + 70;
  const size = (0.55 + 0.45 * burst) * (1 + 0.15 * u);
  const rise = lerp(0.55, 1, easeOut(u));
  // A dome: seven puffs rolling out along the ground, five billowing up in the middle, only once the sinking tower has
  // taken its name down out of their way.
  const billow = easeOut(prog(t, B.ftxImpact + 0.16, B.ftxImpact + 0.5));
  const puffs = [
    ...[-1, -0.67, -0.33, 0, 0.33, 0.67, 1].map((s, i) => ({
      x: cx + s * 230 * burst,
      y: base - 14 - 20 * (1 - Math.abs(s)) * rise,
      r: lerp(30, 52, 1 - Math.abs(s)) * (0.85 + 0.15 * hash(i * 2.9)) * size,
    })),
    ...[-0.5, -0.25, 0, 0.25, 0.5].map((s, i) => ({
      x: cx + s * 190 * burst + (hash(i * 3.7) - 0.5) * 16,
      y: base - 40 - 60 * (1 - Math.abs(s) * 1.1) * rise * billow,
      r: lerp(40, 56, 1 - 2 * Math.abs(s)) * (0.85 + 0.15 * hash(i * 5.1)) * size * billow,
    })),
  ];
  // Each puff thins on its own, but only to about half its size, so the cloud never breaks into separate balls.
  return { cx, size, a, puffs: puffs.map((p, i) => ({ x: p.x, y: p.y, r: p.r * (1 - 0.45 * easeIn(prog(u, 0.45 + 0.15 * hash(i * 6.3), 1))) })) };
}
/** Puffs merged into one shape: each shrunk by `inset` of its radius, lifted by `lift` of it, and grown by `grow`. */
function puffShape(puffs: Puff[], inset: number, lift: number, grow = 0): Path2D {
  const path = new Path2D();
  for (const p of puffs) {
    const r = p.r * (1 - inset) + grow;
    path.moveTo(p.x + r, p.y - p.r * lift);
    path.arc(p.x, p.y - p.r * lift, r, 0, Math.PI * 2);
  }
  return path;
}
/** A shape moved by (dx, dy). */
function shifted(path: Path2D, dx: number, dy: number): Path2D {
  const m = new Path2D();
  m.addPath(path, new DOMMatrix().translateSelf(dx, dy));
  return m;
}

/**
 * The impact's light: the flash where the tower lands, and a band of light under its dust. It goes over the vignette,
 * which shaded the flash like a planet lit from one side, but only in the sky above the floor's far edge, so the crowd
 * stays in front of it. The flash opens to 120 px in 0.06 s and closes like an iris by 0.2 s, round a hot core that
 * closes 0.05 s sooner; the band runs 18 px deep along the dust's underside and narrows to nothing in half a second.
 */
function impactLight(g: G, t: number): void {
  const since = t - B.ftxImpact;
  if (since < 0 || since >= 0.5) return;
  const cam = storyCam(t);
  T.withCam(g, cam, () => {
    g.save();
    skyClip(g);
    cityLayer(g, cam, 0.5, 0.35, () => {
      const dust = ftxDust(t);
      const lip = 18 * (1 - easeIn(since / 0.5));
      if (dust && lip > 0.5) {
        const outline = puffShape(dust.puffs, 0, 0);
        g.save();
        g.globalAlpha *= dust.a;
        fillMinus(g, outline, shifted(outline, 0, -lip), LIGHT_GOLD);
        g.restore();
      }
      const iris = (close: number) => (since < 0.06 ? easeOut(since / 0.06) : 1 - easeIn(clamp((since - 0.06) / (close - 0.06))));
      const x = FTX_X + 70;
      const y = T.floorY(FTX_X) + 8 - 30;
      if (since < 0.2) lightDisc(g, x, y, 120 * iris(0.2));
      if (since < 0.15) hotDisc(g, x, y, 0.45 * 120 * iris(0.15));
    });
    g.restore();
  });
}

/** The light's own gold, as in the spotlights. */
const LIGHT_GOLD = '#ffc872';
/** The hottest light (#FFF2CF) as a disc `r` px across on screen with a 3 px feather, painted on: it caps at that colour. */
function hotDisc(g: G, x: number, y: number, r: number): void {
  if (r <= 0.5) return;
  const px = g.canvas.width / W / (Math.abs(g.getTransform().d) || 1);
  const outer = r * px;
  const disc = g.createRadialGradient(x, y, Math.max(0, outer - 3 * px), x, y, outer);
  disc.addColorStop(0, T.withAlpha(T.LIGHT_HOT, 1));
  disc.addColorStop(1, T.withAlpha(T.LIGHT_HOT, 0));
  g.fillStyle = disc;
  g.beginPath();
  g.arc(x, y, outer, 0, Math.PI * 2);
  g.fill();
}
/**
 * A flash of light, `r` px across on screen: a solid disc with a 6 px feather, made the way the spotlights are (amber
 * multiplied in, gold screened on), so it is light at full strength everywhere but its rim. A soft warm glow over the
 * night goes brown.
 */
function lightDisc(g: G, x: number, y: number, r: number): void {
  if (r <= 0.5) return;
  T.drawLightShapes(g, (m, color, strength) => {
    const px = m.canvas.width / W / (Math.abs(m.getTransform().d) || 1);
    const outer = r * px;
    const inner = Math.max(0, outer - 6 * px);
    const disc = m.createRadialGradient(x, y, inner, x, y, outer);
    for (const u of [0, 0.25, 0.5, 0.75, 1]) disc.addColorStop(u, T.withAlpha(color, strength(1 - u)));
    m.fillStyle = disc;
    m.beginPath();
    m.arc(x, y, outer, 0, Math.PI * 2);
    m.fill();
  });
}

/**
 * Chips of FTX's tower arc up and out, clear of the cloud, some with a window still lit. For their first 0.15 s they
 * fly behind the tower (`behind`, drawn before it), so none covers its name as it goes down.
 */
function ftxChips(g: G, t: number, behind: boolean): void {
  const since = t - B.ftxImpact;
  if (since < 0 || behind !== since < 0.15) return;
  const base = T.floorY(FTX_X) + 8;
  const cx = FTX_X + 70;
  for (let i = 0; i < 6; i++) {
    const v = prog(t, B.ftxImpact, B.ftxImpact + 0.85 + hash(i * 7.7) * 0.3);
    if (v >= 1) continue;
    const side = i % 2 ? 1 : -1;
    const x = cx + side * lerp(230, 420, hash(i * 4.3)) * v;
    const y = lerp(base - 60, base + 20, v) - lerp(270, 340, hash(i * 6.1)) * 4 * v * (1 - v);
    // Pieces of a building: about 28 px, a lit top face, a window, tumbling at about 400°/s.
    const s = lerp(25, 31, hash(i * 9.2));
    g.save();
    g.translate(x, y);
    g.rotate(hash(i * 1.3) * 6 + side * 7 * since);
    g.fillStyle = '#2b3175';
    g.fillRect(-s / 2, -s * 0.35, s, s * 0.7);
    g.fillStyle = '#8d8fd0';
    g.fillRect(-s / 2, -s * 0.35, s, s * 0.17);
    if (i % 3 !== 2) {
      g.fillStyle = '#ffc872';
      g.fillRect(-s * 0.2, -s * 0.08, s * 0.26, s * 0.3);
    }
    g.restore();
  }
}

const HORIZON_GLOW = '#3b2f7e';
/** Clips to the sky: above the far edge of the floor (the curve the city is cut at), in stage coordinates. */
function skyClip(g: G): void {
  g.beginPath();
  g.moveTo(-W * 3, 574);
  g.quadraticCurveTo(640, 518, W * 4, 574);
  g.lineTo(W * 4, -H * 6);
  g.lineTo(-W * 3, -H * 6);
  g.closePath();
  g.clip();
}
/** The city behind the stage: FTX's tower goes dark and falls; the dark rolls out from it; the light returns with BONK's. */
function drawCity(g: G, t: number, cam: T.Cam): void {
  const ftxLit = (f: number) => 1 - clamp((t - B.ftxCollapse - f * 0.45) / 0.12);
  const cityLit = (x: number) => {
    const out = clamp((t - B.ftxDrag - 0.1 - Math.abs(FTX_X - x) / 1500) / 0.3);
    const back = clamp((t - B.relight - 0.3 - Math.abs(BONK_X - x) / 1400) / 0.4) * 0.6;
    return Math.max(1 - out, back);
  };
  g.save();
  skyClip(g);
  cityLayer(g, cam, 0.25, 0.15, () => {
    for (const tw of FAR_TOWERS) drawFarTower(g, tw, cityLit(tw.x));
    // Haze, thicker toward the ground, pushes the far skyline back.
    const hz = g.createLinearGradient(0, HORIZON - 420, 0, HORIZON);
    hz.addColorStop(0, T.withAlpha(T.NIGHT_MID, 0.2));
    hz.addColorStop(1, T.withAlpha(T.NIGHT_MID, 0.6));
    g.fillStyle = hz;
    g.fillRect(-1400, HORIZON - 420, 4100, 420 + SINK);
    // A low glow along the horizon, so the near skyline stands out against it.
    const hg = g.createLinearGradient(0, HORIZON, 0, HORIZON - 240);
    hg.addColorStop(0, T.withAlpha(HORIZON_GLOW, 0.35));
    hg.addColorStop(1, T.withAlpha(HORIZON_GLOW, 0));
    g.fillStyle = hg;
    g.fillRect(-1400, HORIZON - 240, 4100, 240 + SINK);
  });
  cityLayer(g, cam, 0.5, 0.35, () => {
    for (const tw of TOWERS) drawTower(g, tw, t, () => cityLit(tw.x), false);
    drawFtxFall(g, t, ftxLit);
  });
  // Out of focus while the camera is in close.
  const haze = 0.4 * clamp((cam.zoom - 1.5) / 1);
  if (haze > 0) {
    g.fillStyle = T.withAlpha(T.NIGHT_MID, haze);
    g.fillRect(-W * 3, -H * 6, W * 8, H * 7);
  }
  g.restore();
}

/** The phone in its box (no logo): a box face with a phone drawn on it. */
function drawPhoneBox(g: G, x: number, base: number, w: number, h: number, a = 1, rot = 0): void {
  if (a <= 0.01 || w < 1) return;
  g.save();
  g.globalAlpha *= a;
  g.translate(x, base - h / 2);
  g.rotate(rot);
  const bg = g.createLinearGradient(-w / 2, 0, w / 2, 0);
  bg.addColorStop(0, '#fbfaff');
  bg.addColorStop(0.6, '#e9e5fb');
  bg.addColorStop(1, '#bdb5e2');
  g.fillStyle = bg;
  g.beginPath();
  g.roundRect(-w / 2, -h / 2, w, h, Math.min(6, w * 0.08));
  g.fill();
  const pw = w * 0.5;
  const ph = h * 0.7;
  g.fillStyle = '#1a1635';
  g.beginPath();
  g.roundRect(-pw / 2, -ph / 2 - h * 0.04, pw, ph, pw * 0.16);
  g.fill();
  const sg = g.createLinearGradient(0, -ph / 2, 0, ph / 2);
  sg.addColorStop(0, '#9b5cff');
  sg.addColorStop(1, '#22e3a5');
  g.fillStyle = sg;
  g.beginPath();
  g.roundRect(-pw / 2 + pw * 0.08, -ph / 2 - h * 0.04 + pw * 0.08, pw * 0.84, ph - pw * 0.16, pw * 0.1);
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.25)';
  g.fillRect(-w / 2 + 3, -h / 2 + 3, w * 0.08, h - 6);
  g.restore();
}

/**
 * The SOLD OUT stamp on the pedestal centred at x, its bottom edge on `bottom`, 28 px wider than the pedestal on each
 * side. It comes down from `k` times its size with its right end up `tilt` (1 = 8°), lands on the pedestal's top-left
 * corner, and slaps flat about it.
 */
function drawStamp(g: G, x: number, bottom: number, a: number, k: number, tilt: number): void {
  if (a <= 0.01) return;
  g.save();
  g.globalAlpha *= a;
  setFont(g, 54, 900, 4);
  const tw = g.measureText('SOLD OUT').width;
  const corner = x - PEDESTAL.w / 2;
  g.translate(corner, bottom);
  g.rotate(-0.14 * tilt);
  g.translate(x - corner, 0);
  g.scale((PEDESTAL.w + 56) / (tw + 52), (PEDESTAL.w + 56) / (tw + 52));
  g.scale(k, k);
  g.translate(0, -44);
  // Once down, a hard shadow under it, 4 px.
  const down = clamp((1.7 - k) / 0.7) ** 2;
  if (down > 0.01) {
    g.fillStyle = `rgba(7, 9, 32, ${0.5 * down})`;
    g.beginPath();
    g.roundRect(-tw / 2 - 29, -41, tw + 58, 92, 12);
    g.fill();
  }
  g.strokeStyle = '#ff6b6b';
  g.lineWidth = 6;
  g.beginPath();
  g.roundRect(-tw / 2 - 26, -44, tw + 52, 88, 12);
  g.stroke();
  // Solid, so nothing behind it shows through the plate.
  g.fillStyle = '#2a0f22';
  g.fill();
  g.fillStyle = '#ff6b6b';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('SOLD OUT', 2, 3);
  g.restore();
}

/** The stamp's right end slaps down 0.17–0.27 s after its cue, from 8° to flat. */
const stampTilt = (t: number) => 1 - easeIn(prog(t, B.stamp + 0.17, B.stamp + 0.27));
/** As it slaps flat, a 3 px jolt that settles in 0.15 s. */
const slamShake = (t: number) => {
  const u = prog(t, B.stamp + 0.27, B.stamp + 0.42);
  return u > 0 && u < 1 ? 3 * Math.sin(u * Math.PI * 3) * (1 - u) : 0;
};

/** Where the five phone boxes stand on the pedestal: three below, two on top. */
function stackSpots(): Pt[] {
  const y0 = FLOOR - PEDESTAL.h;
  return [
    { x: 640 - 64, y: y0 },
    { x: 640, y: y0 },
    { x: 640 + 64, y: y0 },
    { x: 640 - 32, y: y0 - 90 },
    { x: 640 + 32, y: y0 - 90 },
  ];
}

/**
 * Where a spark of attention meets BONK (it flies in behind BONK), a glint on BONK's edge for 0.15 s. The edge is taken
 * as an ellipse about its body; the spark meets it at the first point of its flight inside that ellipse.
 */
function sparkGlint(g: G, f: T.Flight, t: number, size: number, fz: number): void {
  if (t < f.t0 || t > f.t0 + f.dur + 0.15) return;
  const cx = BONK_X;
  const cy = FLOOR - size * 0.5;
  const inside = (p: Pt) => ((p.x - cx) / (size * 0.47)) ** 2 + ((p.y - cy) / (size * 0.5)) ** 2 <= 1;
  for (let i = 0; i <= 24; i++) {
    const at = f.t0 + (f.dur * i) / 24;
    const s = T.flightAt(f, at);
    if (!s || !inside(s.p)) continue;
    const u = (t - at) / 0.15;
    if (u < 0 || u > 1) return;
    T.drawLightGlow(g, s.p.x, s.p.y, 12 * fz, 0.9 * (1 - u));
    g.fillStyle = T.withAlpha(T.LIGHT_HOT, 0.9 * (1 - u));
    g.beginPath();
    g.arc(s.p.x, s.p.y, 2 * fz, 0, Math.PI * 2);
    g.fill();
    return;
  }
}

// --- Scenes ------------------------------------------------------------------------------------------------------------

/** World-space text sizes times this keep their on-screen size whatever the camera's zoom. */
const fit = (cam: T.Cam) => 1 / cam.zoom;

/** S1: a gift in a spotlight; its tag counts from $0 to a billion. */
function hook(g: G, plan: Plan, t: number): void {
  // It opens close on the gift (the frame a feed autoplays), then eases back by the time the tag starts to count,
  // zooming about the gift so it stays put on screen.
  const base = T.camLerp(HOOK_CAM, HOOK_CAM2, easeInOut(prog(t, 0, S.ftx)));
  const m = lerp(1.35, 1, easeInOut(prog(t, 1.4, B.hookCount)));
  const gy = FLOOR - GIFT.h / 2;
  const cam: T.Cam = { x: base.x, y: gy + (base.y - gy) / m, zoom: base.zoom * m };
  const on = T.switchOn(t, B.hookLight);
  const count = prog(t, B.hookCount + 0.05, B.hookBillion + 0.85);
  const eyes = (c: T.Creature) => clamp((t - B.hookLight - 0.1 - hash(c.seed) * 0.45) / 0.25);
  T.drawStage(g, plan.openCrowd, t, {
    cam,
    ambient: 0.22 + 0.2 * on,
    look: () => ({ x: 640, y: FLOOR - 60 }),
    light: { x: 640, y: 0 },
    power: on,
    eyes,
    glow: (c) => 0.25 * eyes(c),
    beams: [T.beamAt(640, 120, on)],
    heroes: [],
    defocus: defocusFor(cam),
    sky: 0.4,
    back: (g) => drawSnowCover(g, coverAt(t) * (0.4 + 0.6 * on)),
    mid: (g) => {
      // The gift waits in the dark, night blue, until the light clicks on; then it lights from the top down.
      const gift = (lg: G) => drawGiftBox(lg, 640, FLOOR, GIFT.w, GIFT.h, { glow: on * (0.25 + 0.75 * count) });
      const giftLit = 0.3 + 0.7 * easeOut(prog(t, B.hookLight, B.hookLight + 0.25));
      if (giftLit > 0.98) gift(g);
      else T.drawLayered(g, 640 - GIFT.w, FLOOR - GIFT.h - 48, 640 + GIFT.w, FLOOR + 12, 1, giftLit, gift, PROP_NIGHT);
      // From $0 to the billion a zero is added at a time ($1, $10, $100 …), so every frame shows a round figure.
      const label = count <= 0 ? '$0' : `$${(10 ** Math.floor(9 * count + 1e-9)).toLocaleString('en-US')}`;
      // Words go on the HUD, above the snow.
      T.onHud(g, () => T.drawPriceTag(g, 640 + GIFT.w * 0.24, FLOOR - GIFT.h - 4, label, easeBack(prog(t, at('hook') + 0.15, at('hook') + 0.55)), t, 0, 19));
      const flash = prog(t, B.hookBillion + 0.85, B.hookBillion + 1.5);
      if (flash > 0 && flash < 1) T.drawGlow(g, T.GOLD, 700, FLOOR - GIFT.h + 10, 150, 0.8 * (1 - flash));
    },
  });
}

function storyCam(t: number): T.Cam {
  let cam = storyPath(t);
  // As FTX tips, a slight push in on it (1.06×, about the tower on screen), let go once the dust has burst.
  const push = easeInOut(prog(t, B.ftxFall, B.ftxImpact)) * (1 - easeInOut(prog(t, B.ftxImpact + 0.15, B.ftxDrag)));
  if (push > 0) {
    const on = { x: cam.x + (1060 - W / 2) / cam.zoom, y: cam.y + (420 - H / 2) / cam.zoom };
    const zoom = cam.zoom * (1 + 0.06 * push);
    cam = { x: on.x + ((cam.x - on.x) * cam.zoom) / zoom, y: on.y + ((cam.y - on.y) * cam.zoom) / zoom, zoom };
  }
  // The tower hits the ground: a short shake, about 6 px on screen.
  const shake = t >= B.ftxImpact ? 1 - prog(t, B.ftxImpact, B.ftxImpact + 0.3) : 0;
  if (shake <= 0) return cam;
  const d = (6 * shake) / cam.zoom;
  return { ...cam, x: cam.x + Math.sin(t * 97) * d, y: cam.y + Math.sin(t * 71 + 1.3) * d };
}

function storyPath(t: number): T.Cam {
  const k = (a: T.Cam, b: T.Cam, t0: number, t1: number) => T.camLerp(a, b, easeInOut(prog(t, t0, t1)));
  if (t < B.xmas - 0.4) return k(FTX_CAM, FTX_CAM2, S.ftx, B.xmas - 0.4);
  if (t < S.gift) return k(FTX_CAM2, XMAS_CAM, B.xmas - 0.4, B.xmas + 1.2);
  if (t < B.open - 0.1) return k(XMAS_CAM, GIFT_CAM, at('gift') - 0.2, B.land + 0.2);
  if (t < S.half) return k(GIFT_CAM, GIFT_CAM2, B.open - 0.1, B.open + 0.9);
  if (t < S.why) return k(GIFT_CAM2, HALF_CAM, S.half, at('half') + 0.8);
  if (t < B.because - 0.2) return k(HALF_CAM, WHY_CAM, S.why, at('why') + 0.7);
  if (t < S.lull) return k(WHY_CAM, WIDE_CAM, B.because - 0.2, B.because + 1.0);
  // Wide while the spotlight leaves, so the rays and the crowd show where attention goes; then in on the two small dogs
  // as the months pass; back out as SAMO's 2021 outline returns.
  if (t < B.never) return k(WIDE_CAM, LULL_CAM, B.months, B.months + 1.3);
  if (t < S.billion) return k(LULL_CAM, XMAS_CAM, B.never, B.never + 1.2);
  return k(XMAS_CAM, BILLION_CAM, B.grow, B.grow + 2.0);
}

/** On "everyone who caught one", each parcel someone holds pops: in a wave out from BONK, as the camera pulls back. */
const popAt = (r: Recipient) => B.because + 0.1 + (Math.abs(r.c.x - BONK_X) / 840) * 1.3;

/** On "But spotlights move on", when each creature's attention leaves BONK: all within 0.38 s, before the light goes. */
const leaveAt = (c: T.Creature) => B.moveOn + hash(c.seed * 2.7) * 0.38;

/**
 * Out of focus, so the eye stays on the subject: anyone taller than 140 px on screen, and anyone in the near row whose
 * feet are down in the caption band. They frame the shot, soft and dark, instead of competing with it.
 */
const defocusFor = (cam: T.Cam) => (c: T.Creature) => {
  const tall = clamp((c.r * 2.1 * cam.zoom - 140) / 40);
  return c.row === 2 ? Math.max(tall, clamp((T.toScreen(cam, c).y - 590) / 20)) : tall;
};

/** S2 to S9: one stage from FTX's fall to BONK's billion. */
function story(g: G, plan: Plan, t: number): void {
  const cam = storyCam(t);
  const fz = fit(cam);
  const defocus = defocusFor(cam);
  const sH = samoH(plan, t);
  const bH = bonkH(plan, t);
  const crown = crownOf(plan, t, cam);
  // The billion's block beside BONK: where it stands, how wide its words are, and how far in it has come.
  const billionBlock = (g: G): { x: number; y: number; w: number; a: number } | null => {
    const a = clamp(easeBack(prog(t, B.oneB + 0.1, B.oneB + 0.5)));
    if (a <= 0.01) return null;
    const x = BONK_X + BILLION_H * 0.63;
    const y = FLOOR - BILLION_H * 0.6;
    const w = Math.max(T.drawLabel(g, '$1B', x, y, 77 * fz, 0, T.GOLD_HI, 'left', 900), 4 + T.drawLabel(g, 'the first', x + 4, y + 41 * fz, 29 * fz, 0, T.CAPTION, 'left', 700));
    return { x, y, w, a };
  };
  const samoFace = T.faceOf(SAMO_X, sH);
  const bonkFace = T.faceOf(BONK_X, bH);
  const boxTop = FLOOR - BOX.h;

  // The gift: down on a parachute, then open, and BONK jumps out.
  const chute = prog(t, B.chute, B.land);
  const chutePos: Pt = { x: BOX_X + Math.sin((t - B.chute) * 2.6) * 18 * (1 - chute), y: lerp(170, FLOOR, chute) };
  const lid = prog(t, B.open, B.open + 0.6);
  const bonkIn = t >= B.open + 0.06;
  const jump = prog(t, B.open + 0.06, B.open + 0.56);
  const bonkAt: Pt = { x: lerp(BOX_X, BONK_X, easeInOut(jump)), y: lerp(boxTop + 30, FLOOR, jump) - Math.sin(Math.PI * jump) * 46 };
  // The opened box fades as the months pass, before the camera's push-in would cut it at the frame's edge.
  const boxGone = 1 - prog(t, B.tenDays, B.tenDays + 0.56);
  // The gift is in the dark on its way down, like the opening gift, until the light clicks on as it lands; then it lights
  // from the top down.
  const giftLit = 0.3 + 0.7 * easeOut(prog(t, B.land + 0.12, B.land + 0.37));

  // Light: on SAMO, the king, until the crash dims it, dimmer again once BONK has the room; it narrows to nothing as the
  // crown leaves SAMO, clicks back on as the crown lands on it again, and goes when the crown leaves for good. On the
  // gift, then BONK; off BONK as the spotlight moves on; back on BONK with the light.
  const drag = prog(t, B.ftxDrag, B.ftxDrag + 1.0);
  let samoBeam = t < B.ftxDrag ? 1 : lerp(1, 0.42, easeInOut(drag)) * (drag > 0.1 && drag < 0.18 ? 0.5 : 1);
  samoBeam = lerp(samoBeam, 0.26, prog(t, B.disc, B.disc + 0.8));
  // How much of SAMO's cone is left: it closes like an iris, narrowing to nothing at full strength (a fading cone
  // leaves a grey column in the night).
  let samoOpen = 1;
  const [leaves, returns, leavesAgain] = HOPS.map(([t0]) => t0);
  if (t >= leaves) samoOpen = 1 - easeIn(prog(t, leaves, leaves + 0.3));
  if (t >= returns + 0.55) {
    samoBeam = 0.45 * T.switchOn(t, returns + 0.55);
    samoOpen = 1;
  }
  if (t >= leavesAgain) samoOpen = 1 - easeIn(prog(t, leavesAgain, leavesAgain + 0.3));
  // Attention leaves first: each ray snaps and each gaze turns away in 38.07–38.45 s. Then the light slides off.
  const moved = easeIn(prog(t, B.moveOn + 0.38, B.moveOn + 1.53));
  const relit = T.switchOn(t, B.relight + 0.08);
  const famous = easeInOut(prog(t, B.famous, B.famous + 1.4));
  // Each pulse of attention that reaches BONK widens its light a little, up to 60% wider.
  const arrived = plan.recipients.reduce((s, r) => s + prog(t, r.talk + PULSE, r.talk + PULSE + 0.25), 0) / plan.recipients.length;
  let bonkBeam = T.switchOn(t, B.land + 0.12) * (0.78 + 0.22 * arrived);
  if (t >= B.relight) bonkBeam = relit;
  const bonkBeamX = t >= B.relight ? BONK_X + 10 : lerp(lerp(BOX_X, BONK_X + 26, easeInOut(prog(t, B.open, B.open + 0.6))), 1760, moved);
  const bonkHalf = Math.max(66 * (1 + 0.6 * arrived), bH * 0.56);
  const samoLight = T.beamAt(SAMO_X, Math.max(52, sH * 0.75) * samoOpen, samoOpen > 0.01 ? samoBeam : 0);
  // Up close on the newborn, its light is brighter, so the part of the cone in frame still reads gold.
  const bonkLight = T.beamAt(bonkBeamX, bonkHalf, bonkBeam * (1 + clamp((cam.zoom - 1.5) / 1)));
  // How lit each dog is: by its own cone, where that cone actually is. The crown takes its wearer's light, so on a dog
  // out of the spotlight it goes dark too.
  const samoLit = T.litUnder(samoLight, SAMO_X, 0.45 * sH);
  const bonkLit = T.litUnder(bonkLight, jump < 1 ? bonkAt.x : BONK_X, 0.45 * bH);
  // While its light slides off (38.45–39.6 s), BONK is lit exactly as far as the cone still covers it: its light edge
  // follows the cone's trailing edge across it, instead of draining from the top down (that is for clicks and irises).
  const bonkSweep = moved > 0 && moved < 1 ? T.beamEdge(bonkLight, -1, FLOOR - 1.45 * bH, FLOOR + 0.15 * bH) : undefined;

  // The crowd: all eyes on the king; the crash shuts most of them; the gift wakes everyone; the lull loses them.
  const sleepy = (c: T.Creature) => hash(c.seed * 3) < 0.65;
  const eyesAt = (c: T.Creature) => {
    let e = 1;
    if (sleepy(c)) {
      e = 1 - clamp((t - (B.ftxDrag + 0.25 + Math.abs(FTX_X - c.x) / 1500 + hash(c.seed) * 0.3)) / 0.3);
      if (t >= B.chute) e = clamp((t - B.chute - 0.1 - Math.abs(BOX_X - c.x) / 1600) / 0.3);
    }
    if (t >= B.moveOn && hash(c.seed * 5) < 0.7) e *= 1 - clamp((t - B.moveOn - 0.4 - hash(c.seed * 2) * 1.6) / 0.4);
    if (t >= B.relight) e = Math.max(e, clamp((t - B.relight - 0.1 - hash(c.seed) * 0.4) / 0.25));
    return e;
  };
  const awayPt = (c: T.Creature): Pt => ({ x: c.x + (hash(c.seed * 9) - 0.5) * 2600, y: -300 + hash(c.seed * 4) * 300 });
  const look = (c: T.Creature): Pt => {
    if (t < B.ftxCollapse) return samoFace;
    if (t < B.ftxDrag + 0.6) return { x: FTX_X, y: 330 + 220 * prog(t, B.ftxFall, B.ftxFall + 1.2) };
    if (t < B.chute) return { x: c.x + (hash(c.seed * 9) - 0.5) * 300, y: 760 };
    if (t < B.land) return chutePos;
    if (t < B.disc) return bonkIn ? bonkFace : { x: BOX_X, y: boxTop };
    if (t < B.give + 0.4) return DISC;
    if (t < leaveAt(c)) return bonkFace;
    if (t < B.relight + 0.1) return awayPt(c);
    return bonkFace;
  };

  // Who caught a parcel, and when they start telling others.
  const held = (r: Recipient) => (t > r.parcel.t0 + r.parcel.dur ? 1 - prog(t, B.never, B.never + 0.8) : 0);
  const parcelGlow = 0.5 * prog(t, B.because, B.because + 0.5) * (1 - prog(t, B.moveOn, B.moveOn + 1));
  /**
   * A parcel someone holds, in their hands. On "everyone who caught one" it pops in a halo of light. When its holder's
   * spark of attention leaves for the crown it pops again and keeps a smaller halo until the spotlight moves on: the
   * gift paid back as attention.
   */
  // A speaker hops as its bubble pops, so the bubble reads as theirs: a quick squash, a 6 px hop that stretches it,
  // and a small squash as it lands, 0.26 s in all. What it holds hops with it.
  const talks = new Map(plan.recipients.flatMap((r) => (r.bubble ? [[r.c, r.talk] as const] : [])));
  const hopOf = (c: T.Creature) => {
    const t0 = talks.get(c);
    if (t0 === undefined) return null;
    const p = (t - t0) / 0.26;
    if (p <= 0 || p >= 1) return null;
    const air = clamp((p - 0.15) / 0.7);
    const stretch = p < 0.15 ? 1 - 0.1 * Math.sin((Math.PI * p) / 0.15) : p < 0.85 ? 1 + 0.1 * Math.abs(Math.cos(Math.PI * air)) : 1 - 0.06 * Math.sin((Math.PI * (p - 0.85)) / 0.15);
    return { lift: 6 * fz * Math.sin(Math.PI * air), stretch };
  };
  const heldParcel = (g: G, r: Recipient, dx: number, dy: number, kw: number, kh: number) => {
    const a = held(r);
    if (a <= 0.01) return;
    // At least 20 px wide on screen: the parcel is an icon of the gift, not a value.
    const up = Math.max(1, (20 * fz) / (r.c.r * kw));
    const w = r.c.r * kw * up;
    const h = r.c.r * kh * up;
    const x = r.c.x + r.c.r * dx;
    const base = r.c.y + r.c.r * dy - (hopOf(r.c)?.lift ?? 0);
    const cy = base - h / 2;
    const t0 = popAt(r);
    const wave = easeOut(prog(t, t0, t0 + 0.12)) * (1 - prog(t, B.famous + 0.2, B.famous + 1.0));
    const away = leaveAt(r.c);
    const sent = r.sent.length ? prog(t, r.sent[0], r.sent[0] + 0.15) * (1 - easeOut(prog(t, away, away + 0.25))) : 0;
    T.drawLightGlow(g, x, cy, w * 1.6, Math.max(0.55 * wave, 0.35 * sent) * a);
    let k = 1 + 0.3 * Math.sin(Math.PI * prog(t, t0, t0 + 0.25));
    for (const s of r.sent) k = Math.max(k, 1 + 0.3 * Math.sin(Math.PI * prog(t, s, s + 0.25)));
    const soft = defocus(r.c);
    // When its holder's attention leaves, the parcel goes out of the light with it over 0.3 s: lit from the top only,
    // then night blue, like everything unlit.
    const parcelLit = 1 - 0.7 * easeInOut(prog(t, away, away + 0.3));
    g.save();
    if (soft > 0) g.filter = `blur(${(3 * soft * g.canvas.width) / W}px)`;
    g.translate(x, cy);
    g.scale(k, k);
    g.translate(-x, -cy);
    if (parcelLit > 0.98) drawGiftBox(g, x, base, w, h, { alpha: a, glow: parcelGlow });
    else T.drawLayered(g, x - w * 1.2, base - h * 1.8, x + w * 1.2, base + 2, a, parcelLit, (lg) => drawGiftBox(lg, x, base, w, h, { glow: parcelGlow }), PROP_NIGHT);
    g.restore();
  };
  const rayA = (r: Recipient) => prog(t, r.talk, r.talk + 0.4) * (1 - easeOut(prog(t, leaveAt(r.c), leaveAt(r.c) + 0.25)));
  /** Where a leaving ray breaks: a gap opening at a point 30–70% along it. */
  const snapAt = (r: Recipient) => 0.3 + 0.4 * hash(r.c.seed * 4.1);
  const rayGap = (r: Recipient): [number, number] | undefined => {
    const k = easeOut(prog(t, leaveAt(r.c), leaveAt(r.c) + 0.25));
    if (k <= 0) return undefined;
    return [snapAt(r) - 0.14 * k, snapAt(r) + 0.14 * k];
  };
  const billionRay = (c: T.Creature) => prog(t, B.relight + 0.4 + Math.abs(c.x - BONK_X) / 1400, B.relight + 0.9 + Math.abs(c.x - BONK_X) / 1400);
  const ambient = lerp(0.5, 0.2, prog(t, B.ftxDrag, B.ftxDrag + 1.2)) + 0.14 * prog(t, B.land, B.land + 0.6) + 0.12 * famous - 0.12 * moved + 0.3 * relit * (t >= B.relight ? 1 : 0);

  const samoMood: T.Pose['mood'] = t >= B.grow ? 'shock' : t >= B.back + 0.85 ? 'happy' : t >= B.crowned + 0.4 ? 'worried' : t >= B.land ? 'calm' : t >= B.ftxDrag + 0.3 ? 'worried' : 'happy';
  const samoLook: Pt =
    t < B.ftxCollapse ? { x: 640, y: 560 } : t < B.ftxDrag + 1 ? { x: FTX_X, y: 300 } : t < B.chute ? { x: SAMO_X + 60, y: FLOOR + 80 } : t < B.land ? chutePos : bonkFace;
  // SAMO's 2021 outline: on Christmas, and back on "had never happened", once the camera is mostly out.
  const outlineA = Math.max(easeOut(prog(t, B.outline, B.outline + 0.7)) * (1 - prog(t, S.gift + 0.2, S.gift + 0.8)), easeOut(prog(t, B.never + 0.6, B.never + 1.2)));

  T.drawStage(g, plan.crowd, t, {
    cam,
    ambient,
    look,
    light: crown.holder === 'samo' && t < B.disc ? { x: SAMO_X, y: 0 } : { x: bonkBeamX, y: 0 },
    power: Math.max(samoBeam * 0.8, bonkBeam),
    eyes: eyesAt,
    glow: (c) => (t >= B.relight ? 0.3 * eyesAt(c) : 0),
    defocus,
    hop: hopOf,
    beams: [samoLight, bonkLight],
    heroes: [{ kind: 'samo', x: SAMO_X, size: sH, pose: { lit: samoLit, light: { x: SAMO_X + 70, y: -200 }, mood: samoMood, look: samoLook, blink: 1 - T.blinkOpen(t, 17) } }],
    back: (g) => {
      drawCity(g, t, cam);
      drawSnowCover(g, coverAt(t));
    },
    under: (g) => {
      // SAMO at its 2021 peak, in dashes: what the king used to be. Once the billion is up it steps back, so "$1B" is
      // the brightest thing on screen; its label, on its own scrim, also dims while the crown flies past it.
      const stepBack = 1 - 0.55 * easeInOut(prog(t, B.oneB + 0.1, B.oneB + 0.5));
      T.drawBodyGhost(g, SAMO_X, FLOOR, plan.h.samoPeak, outlineA * stepBack, t, '#dfe4ff', 'samo');
      if (outlineA > 0.01) {
        // In the outline's left lobe (about (360, 300) on screen in the Christmas shot), clear of SAMO's beam and of the
        // crown's flights.
        const lx = SAMO_X - plan.h.samoPeak * 0.315;
        const ly = FLOOR - plan.h.samoPeak * 0.626;
        const half = Math.max(T.drawLabel(g, plan.samoPeakLabel[0], lx, ly, 24 * fz, 0, T.CAPTION, 'center', 800), T.drawLabel(g, plan.samoPeakLabel[1], lx, ly, 23 * fz, 0, T.CAPTION, 'center', 700)) / 2;
        drawScrim(g, lx - half, ly - 22 * fz, lx + half, ly + 37 * fz, outlineA * stepBack, fz);
        const la = outlineA * stepBack * (1 - 0.6 * crown.flight);
        T.onHud(g, () => {
          T.drawLabel(g, plan.samoPeakLabel[0], lx, ly, 24 * fz, la * 0.95, T.CAPTION, 'center', 800);
          T.drawLabel(g, plan.samoPeakLabel[1], lx, ly + 31 * fz, 23 * fz, la * 0.9, T.CAPTION, 'center', 700);
        });
      }
      // The gift box BONK came in, until it's as if Christmas had never happened.
      // Its burst of light settles fast, so the newborn reads against it.
      const boxGlow = lid > 0 ? 1 - 0.7 * easeOut(prog(t, B.open + 0.15, B.open + 0.9)) - 0.3 * prog(t, B.open + 0.9, B.open + 2.2) : 0;
      // Once BONK is out, its box steps aside, smaller and out of the light, so the newborn owns its pool of light: it
      // goes unlit as it leaves the pool.
      const aside = easeInOut(prog(t, B.open + 0.6, B.open + 1.2));
      if (t >= B.land && boxGone > 0.01) {
        const bk = 1 - 0.25 * aside;
        const box = (lg: G) => drawGiftBox(lg, BOX_X + 120 * aside, FLOOR, BOX.w * bk, BOX.h * bk, { lid, glow: boxGlow, bow: 1 });
        const boxLit = lerp(giftLit, 0.3, aside);
        if (boxLit > 0.98 && boxGone > 0.99) box(g);
        else T.drawLayered(g, BOX_X - 70, FLOOR - 260, BOX_X + 270, FLOOR + 12, boxGone, boxLit, box, PROP_NIGHT);
      }
      // Parcels held by the back row.
      for (const r of plan.recipients) if (r.c.row === 1) heldParcel(g, r, 0.1, 0.15, 0.9, 1.0);
      // Attention: from everyone who caught one, each with a pulse as they start talking, then from everyone once the
      // light is back. Only from creatures in focus, and never down into the caption band.
      g.save();
      g.beginPath();
      g.rect(-1e5, -1e5, 2e5, 1e5 + cam.y + (610 - H / 2) / cam.zoom);
      g.clip();
      for (const r of plan.recipients) {
        const a = rayA(r);
        if (a <= 0.01 || defocus(r.c) > 0.05) continue;
        const e = T.eyesOf(r.c);
        drawAttention(g, e, bonkFace, a * (r.c.row === 2 ? 1 : 0.7), fz, rayGap(r));
        drawPulse(g, e, bonkFace, prog(t, r.talk, r.talk + PULSE), fz);
        // Where it breaks, a spark: the break is an event, not a fade.
        const snap = prog(t, leaveAt(r.c), leaveAt(r.c) + 0.18);
        if (snap > 0 && snap < 1) {
          const p = { x: lerp(e.x, bonkFace.x, snapAt(r)), y: lerp(e.y, bonkFace.y, snapAt(r)) };
          const s = 1.4 * Math.sin(Math.PI * snap);
          T.drawGlow(g, RAY, p.x, p.y, 16 * s * fz, 0.55);
          g.fillStyle = T.LIGHT_HOT;
          g.beginPath();
          g.arc(p.x, p.y, 3 * s * fz, 0, Math.PI * 2);
          g.fill();
        }
      }
      if (t >= B.relight) {
        // The near row and a third of the back row, and no ray that runs almost level: those would merge into one line.
        for (const c of plan.crowd) {
          if (c.row === 0 || (c.row === 1 && hash(c.seed * 11) > 0.33) || defocus(c) > 0.05) continue;
          const e = T.eyesOf(c);
          const steep = clamp((Math.abs(bonkFace.y - e.y) / Math.max(1, Math.abs(bonkFace.x - e.x)) - 0.12) / 0.1);
          const a = billionRay(c) * eyesAt(c) * steep;
          if (a > 0.01) drawAttention(g, e, bonkFace, a * (c.row === 2 ? 0.8 : 0.5), fz);
        }
      }
      g.restore();
    },
    mid: (g) => {
      // The parachute and its parcel, dark until the light clicks on as they land.
      if (t >= B.chute - 0.05 && t < B.land + 0.9) {
        const furl = easeOut(prog(t, B.land, B.land + 0.3));
        const px = chutePos.x;
        const py = (t < B.land ? chutePos.y : FLOOR) - BOX.h - 4;
        const drop = (lg: G) => {
          if (t < B.land) drawGiftBox(lg, chutePos.x, chutePos.y, BOX.w, BOX.h, { rot: Math.sin((t - B.chute) * 2.6) * 0.08 });
          drawParachute(lg, px, py, 96, 1 - prog(t, B.land + 0.2, B.open + 0.02), furl, t);
        };
        if (giftLit > 0.98) drop(g);
        else T.drawLayered(g, chutePos.x - 90, py - 150, chutePos.x + 150, Math.max(chutePos.y, FLOOR) + 12, 1, giftLit, drop, PROP_NIGHT);
      }
      // Sparks of attention fly into BONK from behind it, so none crosses its face; each lands with a glint on its edge.
      for (const f of plan.crownSparks) T.drawSpark(g, f, t, SPARK);
      for (const f of plan.billionSparks) T.drawSpark(g, f, t, SPARK);
      // The billion's dark scrim goes behind BONK, so the dog stays whole in front of it; the words go on the HUD.
      const billion = billionBlock(g);
      if (billion) drawScrim(g, billion.x, billion.y - 56 * fz, billion.x + billion.w, billion.y + 48 * fz, billion.a, fz);
      // BONK: out of the box with a hop, then its size is its value.
      if (bonkIn) {
        const landed = jump >= 1;
        const squash = landed ? 1 - 0.2 * Math.sin(clamp((t - B.open - 0.56) / 0.22) * Math.PI) : 1.08;
        const lean = !landed ? 0.15 : t >= B.named && t < B.named + 0.6 ? Math.sin((t - B.named) * 10) * 0.12 : 0;
        const bonkMood: T.Pose['mood'] = t >= B.relight ? 'happy' : t >= B.back + 0.4 ? 'worried' : t >= B.moveOn + 1 ? 'calm' : 'happy';
        T.drawHero(g, 'bonk', landed ? BONK_X : bonkAt.x, landed ? FLOOR : bonkAt.y, bH, {
          lit: bonkSweep ? 0.3 : bonkLit,
          sweep: bonkSweep,
          light: { x: BONK_X + 80, y: -200 },
          mood: bonkMood,
          squash,
          lean,
          shadow: landed,
          look: t < B.disc ? { x: 640, y: 700 } : t < B.give + 0.4 ? DISC : t < B.moveOn + 1 ? { x: 640, y: 520 } : { x: 300, y: 300 },
          blink: 1 - T.blinkOpen(t, 29),
        });
      }
      // The crown. Worn, it takes its wearer's light; in flight, between owners, it carries its own, with a dark edge
      // so it reads against the sky.
      if (t >= S.ftx) {
        const worn = lerp(samoLit, bonkLit, crown.onBonk);
        if (crown.flight > 0.01) {
          // Between owners it flies on the HUD: in front of SAMO's peak label (which steps back for it) and the snow.
          T.onHud(g, () => {
            T.drawGlow(g, RAY, crown.p.x, crown.p.y - crown.w * 0.35, crown.w * 1.2, 0.45 * crown.flight);
            T.drawCrown(g, crown.p.x, crown.p.y, crown.w, { glow: 0.5, lit: lerp(worn, 1, crown.flight), ink: crown.flight, seat: 1 - crown.flight });
          });
        } else {
          // Worn, it turns lit or unlit exactly where its wearer's light edge crosses it.
          const edge = crown.onBonk > 0.5 ? (bonkSweep ?? T.heroEdgeY(g, jump >= 1 ? FLOOR : bonkAt.y, bH, bonkLit)) : T.heroEdgeY(g, FLOOR, sH, samoLit);
          T.drawCrown(g, crown.p.x, crown.p.y, crown.w, { glow: 0.5, lit: worn, seat: 1, edge });
        }
      }
      if (bonkIn && jump >= 1) for (const f of [...plan.crownSparks, ...plan.billionSparks]) sparkGlint(g, f, t, bH, fz);
      drawDisc(g, t, fz);
      // Parcels in flight from the given half.
      for (const r of plan.recipients) {
        const s = T.flightAt(r.parcel, t, 170);
        if (!s) continue;
        const w = lerp(16, r.c.r * 1.0, s.u);
        drawGiftBox(g, s.p.x, s.p.y + w * 0.6, w, w * 1.2, { rot: (s.u - 0.5) * 2.4 });
      }
    },
    front: (g) => {
      // Parcels held by the near row (low, so faces stay clear), their badges, and everyone talking.
      for (const r of plan.recipients) if (r.c.row === 2) heldParcel(g, r, 0.15, 0.2, 0.85, 0.95);
      for (const role of plan.roles) {
        const a = easeBack(prog(t, role.at, role.at + 0.35)) * (1 - prog(t, S.why, S.why + 0.35));
        drawRole(g, role.kind, role.c.x, role.c.y - role.c.r * 2.1 - 34, 26, a);
      }
      // The bubbles are icons, not on the value scale: a fixed 60×50 px on screen, popping in to 1.15× and back.
      for (const r of plan.recipients) {
        if (!r.bubble) continue;
        const u = prog(t, r.talk, r.talk + 0.2);
        const a = clamp(u * 3) * (1 - prog(t, r.talk + 1.5, r.talk + 1.8));
        const pop = u < 0.6 ? 1.15 * easeOut(u / 0.6) : lerp(1.15, 1, easeInOut((u - 0.6) / 0.4));
        if (a > 0.01 && pop > 0.01) drawBubble(g, r.bubble.x, r.bubble.y, 25 * fz * pop, a, { x: r.c.x, y: r.c.y - r.c.r * 2.1 });
      }
      // Names and values, at fixed sizes on screen. BONK's name steps aside while the camera is in close on "why", and
      // comes back once the FREE tag has gone.
      const nameA = (t0: number) => easeOut(prog(t, t0, t0 + 0.4));
      const whyClose = prog(t, S.why, S.why + 0.3) * (1 - prog(t, B.because + 0.5, B.because + 0.9));
      // Cream names; a pill's ring is gold only while its dog is in the light.
      const ring = (lit: number) => (lit > 0.65 ? T.GOLD : '#5c66c4');
      // Price tags hang beside the dogs, not over them: from the shoulder on a short string, swung out away from the
      // body (and, for BONK, away from the bat).
      const tagA = easeBack(prog(t, B.xmasTag, B.xmasTag + 0.4)) * (1 - prog(t, S.gift, S.gift + 0.4));
      const freeA = easeBack(prog(t, B.free, B.free + 0.4)) * (1 - prog(t, B.because + 0.2, B.because + 0.6));
      const qa = easeBack(prog(t, B.ask, B.ask + 0.35)) * (1 - prog(t, B.because + 0.2, B.because + 0.6));
      // Words go on the HUD, above the snow: a flake on a letter misreads it.
      T.onHud(g, () => {
        T.drawTag(g, 'SAMO', SAMO_X, FLOOR + 24 * fz, nameA(B.outline) * 0.95, NAME_INK, 22 * fz, ring(samoLit));
        if (bonkIn) T.drawTag(g, 'BONK', BONK_X, FLOOR + 24 * fz, nameA(B.named) * 0.95 * (1 - whyClose), NAME_INK, 22 * fz, ring(bonkLit));
        T.drawPriceTag(g, SAMO_X + sH * 0.46, FLOOR - sH * 0.92, plan.xmasLabel, tagA, t, 1, 22 * fz, { string: 22 * fz, lean: -0.48 });
        T.drawPriceTag(g, BONK_X - bH * 0.46, FLOOR - bH * 0.8, 'FREE', freeA, t, 3, 28 * fz, { side: -1, string: 22 * fz, lean: -0.48 });
        if (qa > 0.01) T.drawLabel(g, '?', BONK_X, FLOOR - bH - 14 * fz + Math.sin(t * 3) * 4 * fz, 76 * fz, qa, NAME_INK, 'center', 900);
      });
      // A billion dollars: the film's brightest number, with a warm halo, on its scrim (drawn behind BONK).
      const billion = billionBlock(g);
      if (billion) {
        const { x, y, a } = billion;
        T.onHud(g, () => {
          glowLabel(g, '$1B', x, y, 77 * fz, a, 'left');
          T.drawLabel(g, '$1B', x, y, 77 * fz, a, '#ffffff', 'left', 900);
          T.drawLabel(g, 'the first', x + 4, y + 41 * fz, 29 * fz, a, SECOND_INK, 'left', 700);
        });
      }
    },
  });
}

/** The pedestal's scale: once the dog outgrows its box, the pedestal shrinks away and the dog stands on the floor. */
const pedestalAt = (t: number) => 1 - easeInOut(prog(t, GROW_AT, GROW_AT + 0.35));

/** BONK out of the gift at the end: up out of the box, then down to the floor, grown to its value the day the phone sold out. */
function revealBonk(plan: Plan, t: number, boxTop: number): { feet: number; size: number } {
  const small = 118;
  const rise = easeOut(prog(t, B.reveal + 0.1, GROW_AT));
  const feet = lerp(boxTop + small + 10, boxTop + small * 0.5, rise);
  return {
    feet: lerp(feet, FLOOR - PEDESTAL.h * pedestalAt(t), easeOut(prog(t, GROW_AT, GROW_AT + 0.35))),
    size: lerp(small, plan.h.phoneBonk, easeInOut(prog(t, GROW_AT, GROWN_AT))),
  };
}

/** S10 and S11: the phone sells out, the scale weighs it against its BONK, and the phone is wrapped as the gift. */
function finale(g: G, plan: Plan, t: number): void {
  // The camera leads the growth a little, so the dog never outgrows the frame.
  const wrapCam = T.camLerp(PHONE_CAM, TITLE_CAM, easeInOut(prog(t, S.title, B.wrap + 0.9)));
  const cam = T.camLerp(wrapCam, REVEAL_CAM, easeInOut(prog(t, GROW_AT - 0.25, GROW_AT + 0.95)));
  const stack = stackSpots();
  const flown = (i: number) => t >= plan.phones[i].t0;
  const order = [3, 4, 0, 2, 1];
  const stampA = easeOut(prog(t, B.stamp + 0.05, B.stamp + 0.17)) * (1 - prog(t, B.cost - 0.4, B.cost - 0.1));
  const stampK = lerp(1.7, 1, easeOut(prog(t, B.stamp + 0.05, B.stamp + 0.17)));
  // The scale: the phone's $599 on the left, its BONK on the right. The phone alone tips it left; the heavier BONK tips
  // it all the way back, as far the other way, with a small overshoot.
  const scaleA = easeOut(prog(t, B.cost - 0.25, B.cost + 0.15)) * (1 - prog(t, S.title + 0.1, S.title + 0.5));
  const tilt = -0.3 * easeBack(prog(t, B.cost + 0.45, B.cost + 0.95)) + 0.6 * easeBack(prog(t, B.pile + 0.6, B.pile + 1.1));
  const pivot: Pt = { x: 640, y: FLOOR - PEDESTAL.h - SCALE.post };
  const end = (s: -1 | 1): Pt => ({ x: pivot.x + s * SCALE.arm * Math.cos(tilt), y: pivot.y + s * SCALE.arm * Math.sin(tilt) });
  const pan = (s: -1 | 1): Pt => ({ x: end(s).x, y: end(s).y + SCALE.drop });
  // The wrap: the phone box moves to the pedestal and grows into the gift.
  const move = easeInOut(prog(t, S.title + 0.05, B.wrap + 0.6));
  const giftK = 1.5;
  const phoneFrom: Pt = { x: pan(-1).x, y: pan(-1).y - 4 };
  const phonePos: Pt = { x: lerp(phoneFrom.x, 640, move), y: lerp(phoneFrom.y, FLOOR - PEDESTAL.h * pedestalAt(t), move) };
  const pw = lerp(58, GIFT.w * giftK, move);
  const ph = lerp(88, GIFT.h * giftK, move);
  const wrap = easeInOut(prog(t, B.wrap + 0.65, B.wrap + 1.15));
  const ribbon = easeInOut(prog(t, B.wrap + 1.15, B.wrap + 1.35));
  const boxed = t >= B.wrap + 1.35;
  const bow = easeBack(prog(t, B.wrap + 1.35, B.wrap + 1.6));
  const lid = prog(t, B.reveal, B.reveal + 0.55);
  const giftTop = FLOOR - PEDESTAL.h - GIFT.h * giftK * 0.8;
  const dog = revealBonk(plan, t, giftTop);
  const focus: Pt =
    t < B.cost ? { x: 640, y: FLOOR - 140 } : t < S.title ? { x: 640, y: pivot.y + 60 } : t < B.reveal + 0.3 ? { x: 640, y: giftTop } : { x: 640, y: dog.feet - dog.size * 0.62 };

  T.drawStage(g, plan.openCrowd, t, {
    cam,
    ambient: 0.5,
    look: () => focus,
    light: { x: 640, y: 0 },
    power: 1,
    eyes: (c) => (hash(c.seed * 5) < 0.15 ? 0.2 : 1),
    glow: () => 0.2,
    defocus: defocusFor(cam),
    // From high above, so its top stays out of frame when the camera pulls back; it widens with the dog.
    beams: [{ top: { x: 700, y: -1000 }, foot: { x: 640, y: FLOOR + 4 }, half: Math.max(170, dog.size * 0.6), power: 0.9 }],
    heroes: [],
    back: (g) => {
      drawCity(g, t, cam);
      drawSnowCover(g, coverAt(t));
    },
    under: (g) => {
      // The pedestal, until the dog outgrows its box: a soft contact shadow, a shaded front, and a top face lit
      // warm in the middle by the light above, with a thin gold lip.
      const k = pedestalAt(t);
      if (k <= 0.01) return;
      g.save();
      g.globalAlpha *= k;
      g.translate(0, slamShake(t));
      g.translate(640, FLOOR);
      g.scale(k, k);
      g.translate(-640, -FLOOR);
      const x0 = 640 - PEDESTAL.w / 2;
      const top = FLOOR - PEDESTAL.h;
      const rx = PEDESTAL.w * 0.62;
      g.save();
      g.translate(640, FLOOR);
      g.scale(1, 14 / rx);
      const sg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
      sg.addColorStop(0, 'rgba(7, 9, 32, 0.55)');
      sg.addColorStop(1, 'rgba(7, 9, 32, 0)');
      g.fillStyle = sg;
      g.beginPath();
      g.arc(0, 0, rx, 0, Math.PI * 2);
      g.fill();
      g.restore();
      const front = g.createLinearGradient(0, top, 0, FLOOR);
      front.addColorStop(0, '#262c6e');
      front.addColorStop(1, '#14183f');
      g.fillStyle = front;
      g.beginPath();
      g.roundRect(x0, top, PEDESTAL.w, PEDESTAL.h, [0, 0, 6, 6]);
      g.fill();
      const face = g.createLinearGradient(x0, 0, x0 + PEDESTAL.w, 0);
      face.addColorStop(0, '#3a4190');
      face.addColorStop(0.5, '#8a7656');
      face.addColorStop(1, '#3a4190');
      g.fillStyle = face;
      g.beginPath();
      g.roundRect(x0, top - 12, PEDESTAL.w, 12, [6, 6, 0, 0]);
      g.fill();
      g.fillStyle = T.withAlpha(T.GOLD, 0.8);
      g.fillRect(x0, top - 1, PEDESTAL.w, 2);
      g.restore();
    },
    mid: (g) => {
      // The stack, until each box flies off to someone.
      order.forEach((k, i) => {
        if (!flown(i)) drawPhoneBox(g, stack[k].x, stack[k].y, 58, 88);
      });
      for (const f of plan.phones) {
        const s = T.flightAt(f, t, 140);
        if (s) drawPhoneBox(g, s.p.x, s.p.y + 30, lerp(58, 24, s.u), lerp(88, 36, s.u), 1, (s.u - 0.5) * 2);
      }
      // On the HUD, with the words, above the snow.
      T.onHud(g, () => drawStamp(g, 640, FLOOR - PEDESTAL.h + 2 + slamShake(t), stampA, stampK, stampTilt(t)));
      // The scale.
      if (scaleA > 0.01) {
        // What each side is worth, beside its pan, high above the crowd, each block on a dark scrim.
        const la = easeOut(prog(t, B.cost + 0.5, B.cost + 0.8)) * scaleA;
        const ra = easeOut(prog(t, B.pile + 1.1, B.pile + 1.4)) * scaleA;
        const lx = pan(-1).x - 92;
        const rx = pan(1).x + 92;
        const lw = Math.max(T.drawLabel(g, `$${SAGA.priceUsd}`, 0, 0, 42, 0, T.CAPTION, 'right', 900), T.drawLabel(g, 'the phone', 0, 0, 22, 0, T.CAPTION, 'right', 700));
        const rw = Math.max(
          T.drawLabel(g, `$${SAGA.bonkUsd}`, 0, 0, 42, 0, T.GOLD_HI, 'left', 900),
          T.drawLabel(g, 'the BONK inside', 0, 0, 22, 0, T.GOLD_HI, 'left', 700),
          T.drawLabel(g, 'at the day’s peak', 0, 0, 22, 0, '#c9c3e6', 'left', 700),
        );
        drawScrim(g, lx - lw, pan(-1).y - 43, lx, pan(-1).y + 22, la, 1);
        drawScrim(g, rx, pan(1).y - 65, rx + rw, pan(1).y + 26, ra, 1);
        // A solid brass scale with some weight to it, beside the gumdrop characters, shaded darker than either price: a
        // 9 px pole on a foot, an 11 px beam with a darker underside, a 16 px pivot, 2 px strings and two bowls with a
        // shadowed inside, and a 2 px highlight along its top edges.
        // Darker brass, so its only gold is the highlights: gold is the light's colour.
        const BRASS = '#8f611f';
        const BRASS_HI = '#ffd27a';
        const BRASS_LO = '#5f3f14';
        g.save();
        g.globalAlpha *= scaleA;
        const base = FLOOR - PEDESTAL.h;
        g.fillStyle = BRASS_LO;
        g.beginPath();
        g.roundRect(620, base - 10, 40, 10, 4);
        g.fill();
        g.fillStyle = BRASS;
        g.beginPath();
        g.roundRect(620, base - 10, 40, 6, 3);
        g.fill();
        g.fillStyle = BRASS_HI;
        g.fillRect(623, base - 10, 34, 2);
        g.strokeStyle = BRASS;
        g.lineCap = 'round';
        g.lineWidth = 9;
        g.beginPath();
        g.moveTo(640, base - 8);
        g.lineTo(640, pivot.y);
        g.stroke();
        g.lineWidth = 11;
        g.beginPath();
        g.moveTo(end(-1).x, end(-1).y);
        g.lineTo(end(1).x, end(1).y);
        g.stroke();
        // The underside, 3 px along the beam's lower edge, and the highlight, 2 px along its top.
        const nx = -Math.sin(tilt) * 4;
        const ny = Math.cos(tilt) * 4;
        g.strokeStyle = BRASS_LO;
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(end(-1).x + nx, end(-1).y + ny);
        g.lineTo(end(1).x + nx, end(1).y + ny);
        g.stroke();
        g.strokeStyle = BRASS_HI;
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(end(-1).x - nx, end(-1).y - ny);
        g.lineTo(end(1).x - nx, end(1).y - ny);
        g.stroke();
        g.fillStyle = BRASS;
        g.beginPath();
        g.arc(pivot.x, pivot.y, 8, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = BRASS_HI;
        g.beginPath();
        g.arc(pivot.x - 2.5, pivot.y - 2.5, 3, 0, Math.PI * 2);
        g.fill();
        for (const s of [-1, 1] as const) {
          const e = end(s);
          const p = pan(s);
          g.strokeStyle = BRASS;
          g.lineWidth = 2;
          g.beginPath();
          g.moveTo(e.x, e.y);
          g.lineTo(p.x - 76, p.y);
          g.moveTo(e.x, e.y);
          g.lineTo(p.x + 76, p.y);
          g.stroke();
          // The bowl: its body below the rim, shading down to brass; then the rim, 160×18, and its shadowed inside.
          const body = g.createLinearGradient(0, p.y, 0, p.y + 20);
          body.addColorStop(0, BRASS);
          body.addColorStop(1, BRASS_LO);
          g.fillStyle = body;
          g.beginPath();
          g.ellipse(p.x, p.y, 80, 20, 0, 0, Math.PI);
          g.closePath();
          g.fill();
          g.fillStyle = BRASS_HI;
          g.beginPath();
          g.ellipse(p.x, p.y, 80, 9, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = BRASS_LO;
          g.beginPath();
          g.ellipse(p.x, p.y + 0.5, 72, 6.5, 0, 0, Math.PI * 2);
          g.fill();
        }
        // The phone drops onto the left pan; BONK coins rain onto the right.
        const drop = easeIn(prog(t, B.cost + 0.1, B.cost + 0.45));
        if (t >= B.cost + 0.1 && t < S.title + 0.1) {
          const p = pan(-1);
          drawPhoneBox(g, p.x, lerp(p.y - 260, p.y - 4, drop), 58, 88);
        }
        for (let i = 0; i < 18; i++) {
          const t0 = B.pile + 0.15 + i * 0.05;
          if (t < t0) continue;
          const row = i < 6 ? 0 : i < 11 ? 1 : i < 15 ? 2 : i < 17 ? 3 : 4;
          const inRow = [6, 5, 4, 2, 1][row];
          const idx = i - [0, 6, 11, 15, 17][row];
          const p = pan(1);
          const tx = p.x + (idx - (inRow - 1) / 2) * 22;
          const ty = p.y - 7 - row * 9;
          const f = easeIn(prog(t, t0, t0 + 0.3));
          const y = lerp(ty - 240, ty, f);
          g.fillStyle = '#b85a1e';
          g.beginPath();
          g.ellipse(tx, y + 2.5, 13, 5.5, 0, 0, Math.PI * 2);
          g.fill();
          g.fillStyle = BONK_ORANGE;
          g.beginPath();
          g.ellipse(tx, y, 13, 5.5, 0, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = 'rgba(255, 220, 170, 0.8)';
          g.lineWidth = 1.2;
          g.beginPath();
          g.ellipse(tx, y, 8.5, 3.2, 0, 0, Math.PI * 2);
          g.stroke();
        }
        g.restore();
        // A step below the billion: the price in warm grey, the BONK inside in a softer gold.
        const ly = pan(-1).y;
        const ry = pan(1).y;
        T.onHud(g, () => {
          T.drawLabel(g, `$${SAGA.priceUsd}`, lx, ly - 12, 42, la, PRICE_INK, 'right', 900);
          T.drawLabel(g, 'the phone', lx, ly + 16, 22, la, SECOND_INK, 'right', 700);
          T.drawLabel(g, `$${SAGA.bonkUsd}`, rx, ry - 34, 42, ra, BONK_INK, 'left', 900);
          T.drawLabel(g, 'the BONK inside', rx, ry - 6, 22, ra * 0.9, BONK_INK, 'left', 700);
          // $971 is the 30M BONK at that day's peak hour (story.ts).
          T.drawLabel(g, 'at the day’s peak', rx, ry + 20, 22, ra, SECOND_INK, 'left', 700);
        });
      }
      // The wrap: paper closes over the phone box from both sides, a ribbon runs down it, a bow pops on.
      if (t >= S.title + 0.05) {
        const x = phonePos.x;
        const base = phonePos.y;
        if (!boxed) {
          drawPhoneBox(g, x, base, pw, ph);
          if (wrap > 0) {
            g.save();
            g.beginPath();
            g.rect(x - pw / 2, base - ph, (pw / 2) * wrap, ph);
            g.rect(x + pw / 2 - (pw / 2) * wrap, base - ph, (pw / 2) * wrap, ph);
            g.clip();
            const bg = g.createLinearGradient(x - pw / 2, 0, x + pw / 2, 0);
            bg.addColorStop(0, '#ff7a80');
            bg.addColorStop(0.55, PAPER);
            bg.addColorStop(1, PAPER_DARK);
            g.fillStyle = bg;
            g.fillRect(x - pw / 2, base - ph, pw, ph);
            paperDots(g, x - pw / 2, base - ph, pw, ph, pw);
            // Its leading edges, folded, catch the light.
            g.fillStyle = 'rgba(255, 236, 236, 0.5)';
            g.fillRect(x - pw / 2 + (pw / 2) * wrap - 2, base - ph, 2, ph);
            g.fillStyle = 'rgba(120, 24, 40, 0.45)';
            g.fillRect(x + pw / 2 - (pw / 2) * wrap, base - ph, 2, ph);
            g.restore();
          }
          if (ribbon > 0) {
            g.fillStyle = T.GOLD;
            g.fillRect(x - pw * 0.08, base - ph, pw * 0.16, ph * ribbon);
          }
        } else {
          // The gift. On "The dog was the gift" its lid pops in a burst of light that settles, and BONK, crowned, comes
          // up out of it. Then it outgrows it: the box bursts open and the dog grows to its value the day the phone sold
          // out, on the film's one scale. The light stays behind the dog, so it frames it instead of washing it out.
          const gw = GIFT.w * giftK;
          const gh = GIFT.h * giftK;
          const top = base - gh * 0.8;
          const burst = lid > 0 ? 1 - 0.65 * easeOut(prog(t, B.reveal + 0.15, B.reveal + 0.9)) : 0.3;
          const box: BoxStyle = { lid, glow: burst * (1 - prog(t, GROW_AT, GROW_AT + 0.4)), bow, fall: prog(t, GROW_AT, GROW_AT + 0.25) };
          // The rays go under the box's light, whose painted core keeps where they meet from burning to white.
          if (lid > 0) {
            for (let i = 0; i < 9; i++) {
              const ang = -Math.PI / 2 + (i - 4) * 0.3 + Math.sin(t * 0.8 + i) * 0.04;
              const len = (150 + hash(i) * 110) * (0.6 + 0.4 * lid);
              g.save();
              g.globalCompositeOperation = 'lighter';
              const lg = g.createLinearGradient(x, top, x + Math.cos(ang) * len, top + Math.sin(ang) * len);
              lg.addColorStop(0, T.withAlpha(T.LIGHT, 0.25 * lid * burst));
              lg.addColorStop(1, T.withAlpha(T.LIGHT, 0));
              g.strokeStyle = lg;
              g.lineWidth = 6;
              g.beginPath();
              g.moveTo(x, top);
              g.lineTo(x + Math.cos(ang) * len, top + Math.sin(ang) * len);
              g.stroke();
              g.restore();
            }
          }
          drawGiftBox(g, x, base, gw, gh, { ...box, only: 'light' });
          drawGiftBox(g, x, base, gw, gh, { ...box, only: 'lid', alpha: pedestalAt(t) });
          if (t >= B.reveal + 0.1) {
            const { feet, size } = dog;
            const grown = prog(t, GROW_AT, GROWN_AT);
            T.drawGlow(g, T.LIGHT, x, feet - size * 0.55, size * 1.1, 0.32 * easeOut(grown));
            // Its shadow, once it stands on the floor.
            const shade = prog(t, GROW_AT + 0.2, GROW_AT + 0.45);
            if (shade > 0) {
              g.save();
              g.globalAlpha *= shade;
              T.heroShadow(g, x, feet, size);
              // And a tight contact shadow right under its base, darker than the pool of light around it, so the giant
              // stands on the floor instead of floating in its light: 0.9× the base wide, 22 px tall on screen.
              const zf = 1 / cam.zoom;
              const rx = size * 0.41;
              g.translate(x, feet + 4 * zf);
              g.scale(1, (11 * zf) / rx);
              const cg = g.createRadialGradient(0, 0, 0, 0, 0, rx);
              cg.addColorStop(0, 'rgba(7, 9, 32, 0.7)');
              cg.addColorStop(0.6, 'rgba(7, 9, 32, 0.45)');
              cg.addColorStop(1, 'rgba(7, 9, 32, 0)');
              g.fillStyle = cg;
              g.beginPath();
              g.arc(0, 0, rx, 0, Math.PI * 2);
              g.fill();
              g.restore();
            }
            g.save();
            // Inside the box until it bursts, then in front of everything but the box's fallen front.
            if (t < GROW_AT) {
              g.beginPath();
              g.rect(x - 400, top - 600, 800, 600);
              g.clip();
            }
            // Lit from above and to the left, so its warm rim runs along the top-left of its outline.
            T.drawHero(g, 'bonk', x, feet, size, { lit: 1, light: { x: x - size * 0.7, y: feet - size * 2.4 }, mood: 'happy', shadow: false, look: { x: 640, y: 520 }, blink: 1 - T.blinkOpen(t, 5) });
            T.drawCrown(g, x, feet - size * BONK_CROWN.at, size * BONK_CROWN.w, { alpha: easeOut(prog(t, B.reveal + 0.1, B.reveal + 0.5)), glow: 0.35, seat: 1 });
            g.restore();
          }
          // The box's front falls open flat, then is flung out toward us.
          const fling = easeOut(prog(t, GROW_AT + 0.15, GROW_AT + 0.45));
          if (fling < 1) {
            g.save();
            g.translate(x, base + 60 * fling);
            g.scale(1 + 0.7 * fling, 1 + 0.7 * fling);
            g.translate(-x, -base);
            drawGiftBox(g, x, base, gw, gh, { ...box, only: 'box', alpha: 1 - fling });
            g.restore();
          }
        }
      }
    },
  });
}

let beamLayer: HTMLCanvasElement | null = null;
/** A short spotlight whose top fades in over `fade` px, so it has no hard edge where it starts. */
function softBeam(g: G, top: Pt, foot: Pt, half: number, power: number, t: number, fade = 64): void {
  const m = g.getTransform();
  const cw = g.canvas.width;
  const ch = g.canvas.height;
  beamLayer ??= document.createElement('canvas');
  if (beamLayer.width !== cw || beamLayer.height !== ch) {
    beamLayer.width = cw;
    beamLayer.height = ch;
  }
  const b = beamLayer.getContext('2d')!;
  b.setTransform(1, 0, 0, 1, 0, 0);
  b.globalCompositeOperation = 'source-over';
  b.globalAlpha = 1;
  b.clearRect(0, 0, cw, ch);
  b.setTransform(m);
  T.drawBeam(b, top, foot, half, power, t, false);
  b.globalCompositeOperation = 'destination-out';
  const fg = b.createLinearGradient(0, top.y, 0, top.y + fade);
  fg.addColorStop(0, 'rgba(0, 0, 0, 1)');
  fg.addColorStop(1, 'rgba(0, 0, 0, 0)');
  b.fillStyle = fg;
  b.fillRect(top.x - half * 3, top.y - 20, half * 6, fade + 20);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'screen';
  g.drawImage(beamLayer, 0, 0);
  g.restore();
}

/** The title card; under it, the gift in a small spotlight that clicks off. */
/** The end card's little stage: a gift in a soft spotlight that clicks off at the end, leaving it in the dark, unlit. */
function endCardStage(g: G, t: number): void {
  if (t < TITLE_AT) return;
  const seen = T.switchOn(t, TITLE_AT + 1.4);
  const on = seen * (t < LIGHTS_OUT ? 1 : t < LIGHTS_OUT + 0.08 ? 0.4 : 0);
  if (on > 0) {
    softBeam(g, { x: 640, y: 436 }, { x: 640, y: 552 }, 70, on * 0.9, t);
    g.save();
    g.globalAlpha *= 0.55 * on;
    g.fillStyle = '#06040e';
    g.beginPath();
    g.ellipse(640, 552, 30, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  }
  const lit = lerp(0.3, 1, on);
  if (lit > 0.98) drawGiftBox(g, 640, 552, 40, 60, { alpha: seen, glow: 0.3 * on });
  else T.drawLayered(g, 560, 440, 720, 570, seen, lit, (lg) => drawGiftBox(lg, 640, 552, 40, 60, { glow: 0.3 * on }), PROP_NIGHT);
}

// --- The frame -------------------------------------------------------------------------------------------------------

export function drawFrame(g: G, plan: Plan, t: number, state: FrameState): void {
  const scene = sceneAt(t);
  if (scene === 'hook') hook(g, plan, t);
  else if (scene === 'phone' || scene === 'title') finale(g, plan, t);
  else story(g, plan, t);
  // The vignette darkens the world's corners only; the HUD goes over it at full strength: the number blocks (which
  // still dip with the world), the calendar, the end card's words, the captions and the series mark.
  T.drawVignette(g);
  // The impact's light goes over the vignette (which shaded it like a planet), behind the crowd.
  impactLight(g, t);
  // Snow falls in front of the world and behind every word on the HUD: a flake on a letter misreads it.
  const toTitle = easeInOut(prog(t, TITLE_AT - 0.4, TITLE_AT));
  drawSnow(g, t, snowAt(t) * (1 - toTitle));
  T.drawHud();
  // A dip to dark where the film changes place: out of the hook, into the phone, and down to the title.
  T.veil(g, Math.max(0, 1 - Math.abs(t - S.ftx) / 0.45));
  T.veil(g, Math.max(0, 1 - Math.abs(t - S.phone) / 0.4));
  drawCalendar(g, plan, t);
  drawNotices(g, NOTICES, t);
  T.veil(g, toTitle);
  endCardStage(g, t);
  // On the end card it falls in front of the gift and behind the words.
  drawSnow(g, t, snowAt(t) * toTitle);
  T.drawEndCard(g, t, TITLE_AT, 'THE CHRISTMAS DOG', `Next · Ep ${NEXT.number}: ${NEXT.title}`, `Data: CoinGecko API · The phone: The Block, Decrypt · as of ${plan.dataDate}`);
  T.drawCaption(g, CAPTIONS, t);
  T.drawSeriesMark(g, 'SOLANA STORIES · EP 1', 1 - prog(t, TITLE_AT, TITLE_AT + 0.6));
  drawGrain(g, t, state, W, H);
}

// --- Sound ------------------------------------------------------------------------------------------------------------

const D = { B2: 123.47, D3: 146.83, E3: 164.81, Fs3: 185.0, G3: 196.0, A3: 220.0, B3: 246.94, Cs4: 277.18, D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440.0 };
/** One chord per scene: wonder, the crash, a cold Christmas, the gift, giving, the question, the crown, the lull, the rise, the phone, home. */
export const CHORDS: readonly (readonly number[])[] = [
  [D.D3, D.A3, D.E4, D.Fs4],
  [D.B2, D.Fs3, D.A3, D.D4],
  [D.E3, D.G3, D.B3, D.D4],
  [D.G3, D.B3, D.D4, D.A4],
  [D.D3, D.A3, D.Cs4, D.Fs4],
  [D.B2, D.Fs3, D.B3, D.D4],
  [D.A3, D.Cs4, D.E4, D.A4],
  [D.Fs3, D.A3, D.Cs4, D.E4],
  [D.G3, D.B3, D.D4, D.Fs4],
  [D.D3, D.Fs3, D.A3, D.E4],
  [D.D3, D.A3, D.D4, D.Fs4],
];
export const DENSITY = [0.25, 0.35, 0.12, 0.45, 0.55, 0.4, 0.75, 0.22, 0.85, 0.6, 0.15];

export function buildCues(plan: Plan): Cue[] {
  const c: Cue[] = [];
  const cue = (t: number, kind: Cue['kind'], level = 1, note = 0) => c.push({ t, kind, level, note });
  cue(B.hookLight, 'click', 1);
  cue(B.hookCount + 0.05, 'shimmer', 0.5);
  // A soft tick, rising, on every second zero the price tag adds; the chime lands on the billion.
  for (let k = 2; k < 9; k += 2) cue(lerp(B.hookCount + 0.05, B.hookBillion + 0.85, k / 9), 'tick', 0.3, k / 2 - 1);
  cue(B.hookBillion + 0.85, 'chime', 0.9, 4);
  cue(S.ftx + 0.1, 'whoosh', 0.5);
  cue(B.sbf + 0.05, 'click', 0.8);
  cue(B.ftxCollapse, 'tick', 0.6, 0);
  cue(B.ftxImpact, 'boom', 1);
  cue(B.ftxDrag + 0.1, 'whoosh', 0.55);
  cue(B.xmas, 'shimmer', 0.55);
  cue(B.outline, 'tick', 0.6, 1);
  cue(B.xmasTag + 0.1, 'tick', 0.6, 0);
  cue(B.chute, 'whoosh', 0.45);
  cue(B.land, 'pop', 0.7, 2);
  cue(B.land + 0.12, 'click', 0.8);
  cue(B.open, 'pop', 0.9, 4);
  cue(B.open + 0.1, 'chime', 0.8, 3);
  cue(B.named, 'tick', 0.6, 3);
  cue(B.disc, 'shimmer', 0.5);
  cue(B.split, 'tick', 0.8, 1);
  for (const r of plan.recipients.filter((_, i) => i % 2 === 0)) cue(r.parcel.t0 + r.parcel.dur, 'pop', 0.3, r.c.row);
  for (const role of plan.roles) cue(role.at, 'chime', 0.5, 2);
  cue(B.ask, 'tick', 0.7, 4);
  for (const r of plan.recipients.filter((_, i) => i % 3 === 1)) cue(popAt(r), 'pop', 0.18, 4);
  for (const r of plan.recipients.filter((_, i) => i % 3 === 0)) cue(r.talk, 'pop', 0.25, 5);
  cue(B.famous + 0.3, 'relight', 0.8);
  cue(B.tenDays + 0.05, 'tick', 0.7, 2);
  for (const f of plan.crownSparks.filter((_, i) => i % 2 === 0)) cue(f.t0 + f.dur, 'pop', 0.3, 3);
  cue(HOPS[0][0] + 0.55, 'chime', 1, 4);
  cue(B.moveOn + 0.4, 'whoosh', 0.55);
  for (let i = 0; i < 6; i++) cue(B.months + 0.05 + i * 0.12, 'tick', 0.35, i);
  cue(HOPS[1][0] + 0.55, 'chime', 0.6, 1);
  cue(B.relight + 0.08, 'click', 1);
  cue(HOPS[2][0] + 0.55, 'chime', 0.8, 3);
  for (let i = 0; i < 5; i++) cue(B.birthday + 0.05 + i * 0.12, 'tick', 0.35, i + 2);
  cue(B.grow, 'riser', 0.9, 20);
  for (const f of plan.billionSparks.filter((_, i) => i % 3 === 0)) cue(f.t0 + f.dur, 'pop', 0.25, 4);
  cue(B.oneB + 0.1, 'shimmer', 1);
  cue(B.oneB + 0.15, 'chime', 1, 5);
  cue(S.phone + 0.1, 'whoosh', 0.5);
  cue(B.nextDay + 0.1, 'tick', 0.6, 2);
  for (const f of plan.phones) cue(f.t0, 'pop', 0.5, 3);
  cue(B.stamp + 0.1, 'boom', 0.55);
  cue(B.cost + 0.45, 'tick', 0.8, 1);
  for (let i = 0; i < 18; i += 2) cue(B.pile + 0.45 + i * 0.05, 'pop', 0.3, 4);
  cue(B.pile + 1.0, 'chime', 0.7, 2);
  cue(B.wrap + 0.7, 'whoosh', 0.4);
  cue(B.wrap + 1.4, 'pop', 0.8, 5);
  cue(B.reveal, 'pop', 0.9, 4);
  cue(B.reveal + 0.1, 'shimmer', 0.9);
  cue(B.reveal + 0.2, 'chime', 1, 5);
  cue(GROW_AT, 'whoosh', 0.6);
  // Each alert arrives with a soft two-note ding.
  for (const n of NOTICES) {
    cue(n.at + 0.05, 'tick', 0.4, 4);
    cue(n.at + 0.17, 'tick', 0.35, 2);
  }
  cue(TITLE_AT + 0.1, 'resolve', 0.9);
  cue(TITLE_AT + 1.4, 'click', 0.7);
  cue(LIGHTS_OUT, 'click', 0.8);
  return c;
}
