// Solana Stories Ep 7, Every King Falls: the narrated film, the season's recap.
//
// One idea: memecoins run on attention, and attention always moves on. Light is attention; size (area) is market cap.
// The film is cut to its narration (narration.ts, written by tools/narrate): each scene opens just before its line,
// and the clicks, hops and swells land on the words. Every number on screen comes from the live story (story.ts),
// except Solana's DEX volume, a sourced constant there.
//
// Two places, one camera: the stage with its crowd, and the night sky above it, where the race to $1B is drawn as
// lanes on one day scale. The camera tilts between them instead of cutting, so the gold coin can fall from its lane
// onto the stage. The news of the day drops in as phone alerts, and Donald Trump holds up his coin on its lane.

import { drawGrain, makeCanvas } from '../../engine/assets.ts';
import { clamp, easeBack, easeInOut, easeOut, hash, lerp, prog, setFont } from '../../engine/kit.ts';
import { line } from '../../engine/narrated.ts';
import type { Cue } from '../../engine/score.ts';
import { STAGE_H as H, STAGE_W as W, type FilmAct, type FrameState } from '../../engine/types.ts';
import { EPISODES } from '../../episodes.ts';
import { drawNotices, type Notice } from '../../history/notice.ts';
import { drawFace, drawPerson } from '../../history/people.ts';
import * as T from '../../history/toon.ts';
import { NARRATION as N } from './narration.ts';
import { DEX_VOLUME, NEWS, type Story } from './story.ts';

type G = CanvasRenderingContext2D;
type Pt = T.Pt;
const { FLOOR, fmtDate, fmtUsd } = T;

// --- Time ----------------------------------------------------------------------------------------------------------

const at = (id: string) => line(N, id).start;
const done = (id: string) => line(N, id).end;
/** When the phrase of line `id` that starts with `prefix` is spoken. */
function said(id: string, prefix: string): number {
  const c = line(N, id).chunks.find((x) => x.text.startsWith(prefix));
  if (!c) throw new Error(`The narration line "${id}" has no phrase starting "${prefix}".`);
  return c.start;
}
/**
 * When `word` in the phrase of line `id` that starts with `prefix` is spoken. narration.ts times phrases, not words, so
 * a word starts where its share of the phrase's letters falls: the rule tools/narrate times the phrases by.
 */
function saidWord(id: string, prefix: string, word: string): number {
  const c = line(N, id).chunks.find((x) => x.text.startsWith(prefix));
  const i = c ? c.text.indexOf(word) : -1;
  if (!c || i < 0) throw new Error(`The narration line "${id}" has no phrase starting "${prefix}" with "${word}" in it.`);
  const letters = (s: string) => s.replace(/[^A-Za-z]/g, '').length;
  return lerp(c.start, c.end, letters(c.text.slice(0, i)) / letters(c.text));
}

const SCENES = [
  ['hook', 'The kings'],
  ['memecoins', 'Jokes you can buy'],
  ['question', 'Why they fall'],
  ['attention', 'The loop'],
  ['faster', 'How fast it spins'],
  ['president', 'The top'],
  ['fall', 'The fall'],
  ['drought', 'Almost two years'],
  ['today', 'Today'],
  ['eyes', 'The crown'],
  ['title', 'Every king falls'],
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
/**
 * Every spoken phrase but the title's, which the end card says. The last one ("two of them are yours.") holds until the
 * title line starts, then fades in 0.1 s: drawCaption keeps a last phrase 0.8 s past its end.
 */
const CAPTIONS = N.lines
  .filter((l) => l.id !== 'title')
  .flatMap((l) => l.chunks)
  .map((c, i, all) => (i === all.length - 1 ? { ...c, end: at('title') + 0.1 - 0.8 } : c));
/**
 * "Every king falls": the crown's outer eyes have shut and its line art fades on "Every king", leaving the centre pair
 * alone, which shuts on "falls". narration.ts times phrases, not words, so FALLS is the word's onset (its "f") as
 * measured in the narration's waveform. The title then lands on black, just after the voice ends.
 */
const FALLS = at('title') + 0.56;
/**
 * "two of them are yours.": on "yours" the centre pair's eyes catch the light and every other head dims, so the viewer's
 * own attention is the film's last light.
 */
const YOURS = saidWord('eyes', 'two of them', 'yours');
/** The centre pair's lid is down: black from here until the title. */
const SHUT = FALLS + 0.15;
const TITLE_AT = done('title') + 0.14;
/** The hook's framing holds through "Jokes you can buy"; the pull-back opens the sky on "On Solana". */
const WIDE_AT = said('memecoins', 'On Solana') - 0.13;
/** The little spotlight on the fallen crown clicks off here. */
const LIGHTS_OUT = DURATION - 0.8;

/** The recap leads into the finale. */
const NEXT = EPISODES.find((e) => e.number === 8)!;

// --- The news --------------------------------------------------------------------------------------------------------

const wifFace = (g: G, cx: number, cy: number, r: number) => T.drawHero(g, 'wif', cx, cy + r * 1.4, r * 2.4, { shadow: false, mood: 'happy' });
const trumpFace = (g: G, cx: number, cy: number, r: number) => drawFace(g, 'trump', cx, cy, r);
const mileiFace = (g: G, cx: number, cy: number, r: number) => drawFace(g, 'milei', cx, cy, r);
/** MELANIA's face: the newcomer, moved and scaled so its face fills the avatar. */
function melaniaFace(g: G, cx: number, cy: number, r: number): void {
  const k = (2.2 * r) / NEWCOMER.h;
  g.save();
  g.translate(cx, cy);
  g.scale(k, k);
  g.translate(-NEW_FACE.x, -NEW_FACE.y);
  drawNewcomer(g, 1, 1, 0, NEW_FACE, k);
  g.restore();
}
/**
 * The news of the day as phone alerts, one at a time, each as the story reaches its day: WIF's Sphere fundraiser as the
 * dog in the hat is named, Trump's coin as he is, Melania's as she is, and LIBRA while Solana's trading falls.
 */
const NOTICES: Notice[] = [
  { at: said('hook', 'Then a dog in') + 0.5, until: at('memecoins') - 0.4, title: 'WIF fans raise $690K', body: 'To put the dog on the Las Vegas Sphere', date: fmtDate(NEWS.sphere), avatar: wifFace },
  { at: said('president', 'Donald Trump') + 0.15, until: said('president', 'It kept') + 0.2, title: 'Donald Trump launches $TRUMP', body: 'Posted on Truth Social and X', date: fmtDate(NEWS.trump), avatar: trumpFace },
  { at: said('fall', 'Melania') + 0.15, until: said('fall', 'The spotlight') + 0.8, title: 'Melania Trump launches $MELANIA', body: 'The night before the inauguration', date: fmtDate(NEWS.melania), avatar: melaniaFace },
  { at: said('fall', 'The spotlight') + 1.15, until: S.drought - 0.1, title: 'Javier Milei posts $LIBRA', body: 'Argentina’s president · −87% in about two hours', date: fmtDate(NEWS.libra), avatar: mileiFace },
];

// --- The world -------------------------------------------------------------------------------------------------------

const HERO = { samo: 380, wif: 640, bonk: 900 } as const;
const HOOK_SIZE = 150;
/**
 * A character out of the light: the kit's night look (drained to grey, then the night's blue at 70%), the one every
 * unlit character takes, so its face still reads.
 */
const UNLIT = 0.3;

const HOOK_CAM: T.Cam = { x: 640, y: 474, zoom: 1.15 };
const STAGE_CAM: T.Cam = { x: 640, y: 466, zoom: 1.21 };
/** "They're memecoins. Jokes you can buy.": a 4% push about this screen point, so the held shot keeps moving. */
const HOOK_PUSH = { at: { x: 640, y: 420 }, by: 1.04 } as const;
/** SAMO's spotlight clicks on here, on the film's first frames, with the crowd's eyes already open. */
const SAMO_LIGHT = 0.12;
const WIDE_CAM: T.Cam = { x: 640, y: 340, zoom: 0.86 };
const Q_CAM: T.Cam = { x: 690, y: 476, zoom: 1.12 };
const LOOP_CAM: T.Cam = { x: 640, y: 432, zoom: 1.0 };
const SKY_CAM: T.Cam = { x: 640, y: -470, zoom: 1 };
const TOP_CAM: T.Cam = { x: 640, y: 404, zoom: 0.96 };
/** The gold coin at its peak, and the fall: the peak shot. */
const PEAK_CAM: T.Cam = { x: 640, y: 392, zoom: 0.93 };

/**
 * The lanes in the sky: x0 is day 0; one day is DAY px (BONK's 354 days span the frame, its day count ending 67 px
 * short of the right edge).
 */
const LANE_X0 = 180;
const DAY = 880 / 354;
const MONTH = 365.25 / 12;
const LANE_Y = { bonk: -640, wif: -540, bome: -440, drought: -318 } as const;
/**
 * In the drought the day scale eases down to this many px per day, so the empty lane's whole run (about twice BONK's)
 * fits on screen and ends visibly short of the two-year mark.
 */
const DROUGHT_DAY = 1.3;
/** TRUMP's hairline sits just under BOME's 2-day stub, visible only when the camera has dived in. */
const TRUMP_LANE_Y = LANE_Y.bome + 1.4;
const DIVE = 100;
/** The dive takes at most this long; then it holds on the coin's lane while the line names who launched it. */
const DIVE_S = 2.6;
/** Dived in, BOME's lane starts at screen (300, 290) and TRUMP's at (300, 430). */
const DIVE_CAM: T.Cam = { x: LANE_X0 + 340 / DIVE, y: LANE_Y.bome + 70 / DIVE, zoom: DIVE };
/** Each lane's rider, in screen px; the gold coin pops up to COIN_RIDER on "A billion in under three hours". */
const RIDER = 54;
const COIN_RIDER = 72;
/**
 * "It kept going": the gold coin rises off its lane and out of the top right (RISE, while the camera pulls back out of
 * the dive), the camera whip-tilts down to the stage (WHIP), and the coin drops into the waiting spotlight (DROP).
 */
const RISE = 0.6;
const WHIP = 0.3;
const DROP = 0.25;
const LAND = RISE + WHIP + DROP;

const COLORS: Record<string, string> = {
  BOME: '#3ccf9c',
  WIF: '#e9ae6a',
  PNUT: '#d59a5c',
  GOAT: '#c9c0b0',
  MEW: '#f2a7c3',
  POPCAT: '#ffd76a',
  BONK: '#f08a3a',
  PENGU: '#6f8cff',
  TRUMP: '#ffc145',
  FARTCOIN: '#8fdc6a',
  MELANIA: '#c9a8ff',
};
const SAMO_WHITE = '#eef0ff';
/** The crowd's colour, for the money that flows between it and the kings. */
const SPARK = '#aab6ff';
/** Where each balloon floats in the wide shot (TRUMP's is cropped by the top of the frame on purpose). */
const BALLOON_AT: Record<string, Pt> = {
  TRUMP: { x: 640, y: -112 },
  WIF: { x: 640, y: 214 },
  BONK: { x: 906, y: 262 },
  PENGU: { x: 1136, y: 148 },
  FARTCOIN: { x: 1236, y: 352 },
  MELANIA: { x: 1066, y: 392 },
  MEW: { x: 822, y: 68 },
  PNUT: { x: 296, y: 184 },
  BOME: { x: 508, y: 352 },
  POPCAT: { x: 126, y: 300 },
  GOAT: { x: 186, y: 104 },
};
const SAMO_BALLOON: Pt = { x: 388, y: 362 };

interface Balloon {
  symbol: string;
  color: string;
  x: number;
  y: number;
  peakR: number;
  nowR: number;
  anchor: Pt | null;
  order: number;
}

export interface Plan {
  story: Story;
  crowd: T.Creature[];
  /**
   * The near-row seats that would stand between the camera and a king's loop (within 190 px of the king, centre at
   * screen y 500–600, in the loop's and the peak's framing), plus the one the fallen crown rolls up to, so it lies alone,
   * and the crowd without them, for the shots with a loop. They leave in the dark as the loop scene opens.
   */
  loopSeats: T.Creature[];
  loopCrowd: T.Creature[];
  balloons: Balloon[];
  /** The white dog's balloon (its peak, short of $1B) and the $1B ring around it. */
  samo: { r: number; ringR: number; anchor: Pt };
  /** Square px per dollar for every size in the film (WIF's peak is a 100 px radius). */
  k: number;
  trumpR: number;
  wifR: number;
  /** The gold coin's height at its peak and today, on the same scale. */
  trumpPeakSize: number;
  trumpNowSize: number;
  trumpNowUsd: number;
  inSparks: T.Flight[];
  outSparks: T.Flight[];
  dataDate: string;
  newestDay: string;
}

/** A circle's radius → the height of a coin hero with that radius (its body is a 50-unit circle in a 104-unit hero). */
const coinSize = (r: number) => (r / 50) * 104;

export function planFilm(story: Story): Plan {
  const crowd = T.makeCrowd(29, [520, 760]);
  const k = (Math.PI * 100 * 100) / story.wifPeak;
  const r = (usd: number) => Math.sqrt((usd * k) / Math.PI);
  const backRow = crowd.filter((c) => c.row === 1);
  const nearest = (x: number) => backRow.reduce((a, b) => (Math.abs(b.x - x) < Math.abs(a.x - x) ? b : a));
  const heroHead = (x: number): Pt => ({ x, y: FLOOR - HOOK_SIZE * 1.0 });
  const balloons: Balloon[] = story.club.map((c, i) => {
    const pos = BALLOON_AT[c.symbol] ?? { x: 100 + i * 100, y: 200 };
    let anchor: Pt | null;
    if (c.symbol === 'TRUMP') anchor = null;
    else if (c.symbol === 'WIF') anchor = heroHead(HERO.wif);
    else if (c.symbol === 'BONK') anchor = heroHead(HERO.bonk);
    else {
      const n = nearest(pos.x);
      anchor = { x: n.x, y: n.y - n.r * 2.1 };
    }
    return { symbol: c.symbol, color: COLORS[c.symbol] ?? T.GOLD, x: pos.x, y: pos.y, peakR: r(c.peakUsd), nowR: r(c.nowUsd), anchor, order: i };
  });

  const inFront = (cam: T.Cam) => (c: T.Creature) => {
    const p = T.toScreen(cam, { x: c.x, y: c.y - c.r * 1.05 });
    return c.row === 2 && Math.abs(p.x - T.toScreen(cam, { x: 640, y: 0 }).x) <= 190 && p.y >= 500 && p.y <= 600;
  };
  const crownSeat = (c: T.Creature) => c.row === 2 && Math.abs(c.x - 930) < 10 && Math.abs(c.y - 652) < 10;
  const loopSeats = crowd.filter((c) => inFront(LOOP_CAM)(c) || inFront(PEAK_CAM)(c) || crownSeat(c));
  const loopCrowd = crowd.filter((c) => !loopSeats.includes(c));

  // Buyers' money: sparks from the crowd into the dog's body (the loop), and back out of the gold coin (reversed). The
  // buyers' all land on "Buyers lift the price", before "And a rising price" (by 24.7 s), so the dog grows as they land.
  const rnd = T.rng(7);
  const buyers = loopCrowd.filter((c) => c.row > 0 && c.x > 40 && c.x < 1240);
  const inStart = said('attention', 'Buyers lift');
  const inSparks: T.Flight[] = Array.from({ length: 18 }, (_, i) => {
    const c = buyers[Math.floor(rnd() * buyers.length)];
    return { from: T.eyesOf(c), to: { x: HERO.wif + (rnd() - 0.5) * 70, y: FLOOR - 30 - rnd() * 50 }, t0: inStart + i * 0.044 + rnd() * 0.04, dur: 0.7 + rnd() * 0.15, r: 2.4 + rnd() * 1.4 };
  });
  const outStart = said('fall', 'and the loop');
  const outSparks: T.Flight[] = Array.from({ length: 22 }, (_, i) => {
    const c = buyers[Math.floor(rnd() * buyers.length)];
    return { from: { x: 640 + (rnd() - 0.5) * 120, y: FLOOR - 60 - rnd() * 60 }, to: T.eyesOf(c), t0: outStart - 0.1 + i * 0.07 + rnd() * 0.06, dur: 0.8 + rnd() * 0.3, r: 2.4 + rnd() * 1.4 };
  });

  const trumpNowUsd = story.today.kind === 'coin' ? story.today.usd : story.rival.usd;
  return {
    story,
    crowd,
    loopSeats,
    loopCrowd,
    balloons,
    samo: { r: r(story.samoPeak), ringR: r(1e9), anchor: heroHead(HERO.samo) },
    k,
    trumpR: r(story.trumpPeak),
    wifR: 100,
    trumpPeakSize: coinSize(r(story.trumpPeak)),
    trumpNowSize: coinSize(r(trumpNowUsd)),
    trumpNowUsd,
    inSparks,
    outSparks,
    dataDate: fmtDate(story.dataDate),
    newestDay: fmtDate(story.newestDay),
  };
}

// --- Drawing helpers ---------------------------------------------------------------------------------------------------

/** Zoom toward a point so it stays put on screen while it's pulled to the centre: no swing on a deep zoom. */
function camDive(a: T.Cam, b: T.Cam, p: number): T.Cam {
  const zoom = a.zoom * (b.zoom / a.zoom) ** p;
  // The screen offset of b's centre under camera a, shrinking to 0 in step with the zoom.
  const f = (zoom - a.zoom) / (b.zoom - a.zoom || 1);
  const ox = (b.x - a.x) * a.zoom * (1 - f);
  const oy = (b.y - a.y) * a.zoom * (1 - f);
  return { x: b.x - ox / zoom, y: b.y - oy / zoom, zoom };
}

/** The camera zoomed by `f` about a screen point, which stays put. */
function zoomAbout(cam: T.Cam, at: Pt, f: number): T.Cam {
  const k = 1 - 1 / f;
  return { x: cam.x + ((at.x - W / 2) / cam.zoom) * k, y: cam.y + ((at.y - H / 2) / cam.zoom) * k, zoom: cam.zoom * f };
}

/** Screen point → stage point under a camera. */
function toWorld(cam: T.Cam, p: Pt): Pt {
  return { x: cam.x + (p.x - W / 2) / cam.zoom, y: cam.y + (p.y - H / 2) / cam.zoom };
}

/** Piecewise-linear through (u, value) keys, held flat outside them. */
function keys(u: number, ks: readonly (readonly [number, number])[]): number {
  if (u <= ks[0][0]) return ks[0][1];
  for (let i = 1; i < ks.length; i++) if (u <= ks[i][0]) return lerp(ks[i - 1][1], ks[i][1], (u - ks[i - 1][0]) / (ks[i][0] - ks[i - 1][0]));
  return ks[ks.length - 1][1];
}

const TAU = Math.PI * 2;
const easeInOutSine = (p: number) => (1 - Math.cos(Math.PI * p)) / 2;

/** A world font size that lands at `size` px on the 1280×720 stage under this camera. */
const px = (cam: T.Cam, size: number) => size / cam.zoom;

/** Two '#rrggbb' colours mixed, at an alpha, as rgba(). */
function mixA(a: string, b: string, p: number, alpha = 1): string {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const m = (s: number) => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, p));
  return `rgba(${m(16)}, ${m(8)}, ${m(0)}, ${alpha})`;
}

/** The film's cream for numbers and references: a step under the captions', and never gold, which means light. */
const CREAM = '#f3e6c8';
/** The beams' gold (the kit's spotlight tint): light, the rays of attention, and whatever the light is on. */
const GOLD_LIGHT = '#ffc872';

/**
 * A dashed reference ring: what something was, at honest area. Every one in the film is drawn alike, 2 px of cream at
 * 50% in dashes of 10 and gaps of 8, all in screen px under a camera of zoom `z`.
 */
function refRing(g: G, x: number, y: number, r: number, alpha: number, t: number, z: number): void {
  if (alpha <= 0.01) return;
  g.save();
  g.strokeStyle = T.withAlpha(CREAM, 0.5 * clamp(alpha));
  g.lineWidth = 2 / z;
  g.setLineDash([10 / z, 8 / z]);
  g.lineDashOffset = (-t * 12) / z;
  g.beginPath();
  g.arc(x, y, r, 0, TAU);
  g.stroke();
  g.restore();
}

// --- The sky -----------------------------------------------------------------------------------------------------------

/** How far up in the sky a camera is: 0 on the stage, 1 at the lanes and all through the dive. */
const skyA = (cam: T.Cam) => easeInOut(clamp((LOOP_CAM.y - cam.y) / (LOOP_CAM.y - SKY_CAM.y)));

interface Star {
  x: number;
  y: number;
  r: number;
  a: number;
  twinkle: boolean;
  ph: number;
  warm: boolean;
}
/** Stars at 1, 2 and 3.5 px across; 8% of them twinkle. Laid out on one 1280×720 tile that repeats. */
function makeStars(seed: number, n: number): Star[] {
  const r = T.rng(seed);
  return Array.from({ length: n }, () => {
    const k = r();
    return { x: r() * W, y: r() * H, r: k < 0.7 ? 0.5 : k < 0.94 ? 1 : 1.75, a: 0.45 + 0.5 * r(), twinkle: r() < 0.08, ph: r() * TAU, warm: r() < 0.12 };
  });
}
/** The sky's stars, and a second field the dive arrives in once the first has streamed out of frame. */
const STARS = makeStars(23, 220);
const STARS_DEEP = makeStars(41, 220);
/** Soft nebulae, placed in screen px as the sky camera frames them. */
const NEBULA = [
  { x: 330, y: 210, r: 440, color: '#6a3fa0', a: 0.14 },
  { x: 1010, y: 480, r: 390, color: '#2a7f9a', a: 0.12 },
  { x: 820, y: 20, r: 320, color: '#6a3fa0', a: 0.1 },
] as const;

/** A far layer's camera: it pans `k` as far as the world's camera and zooms by the power `k`, so it lags: depth. */
const farCam = (cam: T.Cam, k: number, zoom = 1): T.Cam => ({ x: SKY_CAM.x + (cam.x - SKY_CAM.x) * k, y: SKY_CAM.y + (cam.y - SKY_CAM.y) * k, zoom: cam.zoom ** k * zoom });
/** A layer's screen px (as the sky camera frames it) → its own world point. */
const layerPt = (x: number, y: number): Pt => ({ x: x + SKY_CAM.x - W / 2, y: y + SKY_CAM.y - H / 2 });

/** One star layer, tiled to fill any frame; with `prev` (the layer's camera a moment ago) each star streaks. */
function starLayer(g: G, stars: readonly Star[], fc: T.Cam, prev: T.Cam | null, t: number, a: number, fade: (y: number) => number): void {
  if (a <= 0.01) return;
  const TW = W + 60;
  const TH = H + 60;
  const hw = W / 2 / fc.zoom + 24;
  const hh = H / 2 / fc.zoom + 24;
  // Each star's alpha sits on top of the layer's (the sky fades out over the stage, its stars with it).
  const base = g.globalAlpha;
  g.save();
  g.lineCap = 'round';
  for (const s of stars) {
    const q0 = layerPt(s.x, s.y);
    const tw = s.twinkle ? 0.3 + 0.7 * (0.5 + 0.5 * Math.sin(t * 2.4 + s.ph)) : 1;
    g.fillStyle = g.strokeStyle = s.warm ? '#ffe9c4' : '#dfe4ff';
    for (let i = Math.ceil((fc.x - hw - q0.x) / TW); i <= Math.floor((fc.x + hw - q0.x) / TW); i++) {
      for (let j = Math.ceil((fc.y - hh - q0.y) / TH); j <= Math.floor((fc.y + hh - q0.y) / TH); j++) {
        const q = { x: q0.x + i * TW, y: q0.y + j * TH };
        const p = T.toScreen(fc, q);
        const al = base * a * s.a * tw * fade(p.y);
        if (al <= 0.01) continue;
        if (prev) {
          const pp = T.toScreen(prev, q);
          const len = Math.hypot(p.x - pp.x, p.y - pp.y);
          if (len > 1.5) {
            g.globalAlpha = al * Math.min(1, 0.35 + 6 / len);
            g.lineWidth = s.r * 2;
            g.beginPath();
            g.moveTo(pp.x, pp.y);
            g.lineTo(p.x, p.y);
            g.stroke();
            continue;
          }
        }
        g.globalAlpha = al;
        g.beginPath();
        g.arc(p.x, p.y, s.r, 0, TAU);
        g.fill();
      }
    }
  }
  g.restore();
}

/** How much a slow tilt streaks the stars: full-length streaks on a 1.3 s tilt read as falling rain. */
const PAN_STREAK = 0.2;
const SKY_TOP = '#10164a';
const SKY_MID = '#1a1a5c';
const SKY_LOW = '#3a2f78';
/**
 * The night sky above the stage, in front of the stage's own dark: an indigo-to-violet gradient, a warm horizon where
 * the stage's light rises from below the frame, nebulae at 0.3× parallax and stars at 0.5×. `prev` is the camera a
 * moment ago (the stars streak with the motion between them), `streak` stretches the streaks and `starA` dims the
 * stars. While the stage's floor is in frame, the sky ends just above it.
 */
function drawSky(g: G, cam: T.Cam, prev: T.Cam | null, t: number, a: number, streak = 1, starA = 1): void {
  if (a <= 0.01) return;
  const floorY = T.toScreen(cam, { x: 640, y: 540 }).y;
  const edge = floorY - 24;
  if (edge <= 0) return;
  const fade = (y: number) => clamp((edge - y) / 150);
  g.save();
  g.globalAlpha *= a;
  const color = (y: number, alpha: number) => (y < H * 0.5 ? mixA(SKY_TOP, SKY_MID, clamp(y / (H * 0.5)), alpha) : mixA(SKY_MID, SKY_LOW, clamp((y - H * 0.5) / (H * 0.5)), alpha));
  const lg = g.createLinearGradient(0, 0, 0, H);
  lg.addColorStop(0, SKY_TOP);
  lg.addColorStop(0.5, SKY_MID);
  lg.addColorStop(1, SKY_LOW);
  g.fillStyle = lg;
  const solid = Math.min(H, edge - 150);
  if (solid > 0) g.fillRect(0, 0, W, solid);
  if (solid < H) {
    // The soft lower edge above the stage, in the gradient's own colours.
    const y0 = Math.max(0, edge - 150);
    const y1 = Math.min(H, edge);
    const fg = g.createLinearGradient(0, edge - 150, 0, edge);
    fg.addColorStop(0, color(edge - 150, 1));
    fg.addColorStop(1, color(edge, 0));
    g.fillStyle = fg;
    if (y1 > y0) g.fillRect(0, y0, W, y1 - y0);
  }
  // Nebulae, far behind: a 100× dive moves them only 4×.
  const nc = farCam(cam, 0.3);
  for (const n of NEBULA) {
    const p = T.toScreen(nc, layerPt(n.x, n.y));
    const r = n.r * nc.zoom;
    const f = fade(Math.min(p.y, edge));
    if (f <= 0.01 || p.x + r < 0 || p.x - r > W || p.y + r < 0 || p.y - r > H) continue;
    const rg = g.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
    rg.addColorStop(0, T.withAlpha(n.color, n.a * f));
    rg.addColorStop(0.5, T.withAlpha(n.color, n.a * 0.55 * f));
    rg.addColorStop(1, T.withAlpha(n.color, 0));
    g.fillStyle = rg;
    g.fillRect(p.x - r, p.y - r, r * 2, r * 2);
  }
  // The warm horizon: the stage's light, rising from below the frame.
  const hz = clamp((floorY - H) / 160);
  if (hz > 0.01) {
    const hg = g.createRadialGradient(640, 780, 0, 640, 780, 700);
    hg.addColorStop(0, T.withAlpha('#ff9a5a', 0.22 * hz));
    hg.addColorStop(1, T.withAlpha('#ff9a5a', 0));
    g.fillStyle = hg;
    g.fillRect(0, 80, W, H - 80);
  }
  // The stars, and the deeper field the dive arrives in as the first streams out of frame.
  const stretch = (c: T.Cam | null, k: number, z = 1): T.Cam | null => {
    if (!c) return null;
    const now = farCam(cam, k, z);
    const was = farCam(c, k, z);
    return { x: now.x + (was.x - now.x) * streak, y: now.y + (was.y - now.y) * streak, zoom: now.zoom * (was.zoom / now.zoom) ** streak };
  };
  starLayer(g, STARS, farCam(cam, 0.5), stretch(prev, 0.5), t, starA, fade);
  const deep = prog(farCam(cam, 0.5).zoom, 4, 8) * starA;
  if (deep > 0.01) starLayer(g, STARS_DEEP, farCam(cam, 0.5, 0.1), stretch(prev, 0.5, 0.1), t, deep, fade);
  g.restore();
}

function balloonDraw(g: G, x0: number, y0: number, r: number, color: string, alpha: number, t: number, seed: number, anchor: Pt | null, stringA: number): void {
  if (alpha <= 0.01 || r <= 0.3) return;
  const x = x0 + Math.sin(t * 0.9 + seed) * 4;
  const y = y0 + Math.cos(t * 0.7 + seed * 2) * 5;
  if (anchor && stringA > 0.01) {
    g.save();
    g.globalAlpha *= alpha * stringA;
    g.strokeStyle = 'rgba(220, 225, 255, 0.32)';
    g.lineWidth = 1.2;
    g.beginPath();
    g.moveTo(x, y + r);
    g.quadraticCurveTo(lerp(x, anchor.x, 0.5) + 14, lerp(y + r, anchor.y, 0.5), anchor.x, anchor.y);
    g.stroke();
    g.restore();
  }
  T.drawGlow(g, color, x, y, r * 1.7, 0.38 * alpha);
  g.save();
  g.globalAlpha *= alpha;
  const grad = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r);
  grad.addColorStop(0, T.mixHex(color, '#ffffff', 0.55));
  grad.addColorStop(0.55, color);
  grad.addColorStop(1, T.mixHex(color, '#15122a', 0.45));
  g.fillStyle = grad;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
  // The knot, and a highlight.
  g.fillStyle = T.mixHex(color, '#15122a', 0.3);
  g.beginPath();
  g.moveTo(x - 4, y + r + 5);
  g.lineTo(x + 4, y + r + 5);
  g.lineTo(x, y + r - 1);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255, 255, 255, 0.4)';
  g.beginPath();
  g.ellipse(x - r * 0.38, y - r * 0.42, r * 0.22, r * 0.12, -0.6, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// --- The loop ----------------------------------------------------------------------------------------------------------

type Sign = 'eye' | 'coin' | 'up';
/** The signs round the ring. As it turns they pass the front in the loop's order: the price, attention, buyers' money. */
const SIGNS: Sign[] = ['up', 'coin', 'eye'];
const LOOP_HOT = '#ffe9c4';
const LOOP_BACK = '#ff7a6b';
/** The back of the ring, behind the king. */
const BACK = Math.PI * 1.5;
/**
 * The signs cross the back of the ring fast and keep one even pace everywhere else, so no sign idles behind the king's
 * body: s (round the ring, even in time) → the angle on the ellipse. Inside ±WARP_W of the back a raised-cosine burst
 * of speed carries a sign through ±WARP_HIDE, wider than the body; π/2 (the front) maps to itself.
 */
const WARP_W = 0.32;
const WARP_HIDE = 0.8;
const WARP_C0 = (Math.PI - WARP_HIDE) / (Math.PI - WARP_W);
const WARP_C1 = (TAU * (1 - WARP_C0)) / WARP_W;
function warp(s: number): number {
  const x = ((((s - BACK + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
  const turns = s - BACK - x;
  const burst = Math.abs(x) < WARP_W ? (x + (WARP_W / Math.PI) * Math.sin((Math.PI * x) / WARP_W)) / 2 : (Math.sign(x) * WARP_W) / 2;
  return BACK + turns + WARP_C0 * x + WARP_C1 * burst;
}

/**
 * One sign of the loop on a 52 px dark disc with a 28 px glyph: attention (an eye), money (a coin), the price (an arrow).
 * Its glow is drawLoop's, laid down before the ring.
 */
function loopSign(g: G, sign: Sign, x: number, y: number, k: number, a: number, down: number): void {
  if (a <= 0.01 || k <= 0.02) return;
  g.save();
  g.globalAlpha *= a;
  g.translate(x, y);
  // Drawn in a 52-unit design; k is world px per unit.
  g.scale(k, k);
  g.fillStyle = 'rgba(18, 16, 44, 0.95)';
  g.beginPath();
  g.arc(0, 0, 26, 0, TAU);
  g.fill();
  g.strokeStyle = T.withAlpha(T.GOLD_HI, 0.95);
  g.lineWidth = 2.6;
  g.stroke();
  if (sign === 'eye') {
    g.fillStyle = '#fffaf2';
    g.beginPath();
    g.moveTo(-14, 0);
    g.quadraticCurveTo(0, -15, 14, 0);
    g.quadraticCurveTo(0, 15, -14, 0);
    g.fill();
    g.fillStyle = '#1b1430';
    g.beginPath();
    g.arc(0, 0, 5.4, 0, TAU);
    g.fill();
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.arc(1.8, -1.9, 1.7, 0, TAU);
    g.fill();
  } else if (sign === 'coin') {
    // Money, in the crowd's periwinkle, as its sparks are: gold is only ever light.
    g.fillStyle = SPARK;
    g.beginPath();
    g.arc(0, 0, 14, 0, TAU);
    g.fill();
    g.strokeStyle = '#6f7bd6';
    g.lineWidth = 1.6;
    g.stroke();
    setFont(g, 20, 900, 0);
    g.fillStyle = '#1b2160';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('$', 0, 1.2);
  } else {
    // The price: an arrow that turns over (a vertical flip) as the loop runs backwards.
    g.fillStyle = mixA('#86f5b4', '#ff8f7e', down);
    g.scale(1, Math.cos(Math.PI * down) || 0.001);
    g.beginPath();
    g.moveTo(0, -14);
    g.lineTo(11, -1);
    g.lineTo(4.5, -1);
    g.lineTo(4.5, 14);
    g.lineTo(-4.5, 14);
    g.lineTo(-4.5, -1);
    g.lineTo(-11, -1);
    g.closePath();
    g.fill();
  }
  g.restore();
}

interface Loop {
  cx: number;
  cy: number;
  rx: number;
  ry: number;
  /** Where the price's sign is round the ring (before the warp); π/2 is the front. */
  phase: number;
  alpha: number;
  /** 0..1 of the ring drawn on. */
  drawn: number;
  /** 0..1 the signs and arrowheads popping in. */
  pop: number;
  /** 0..1 coral: the loop running backwards. */
  back: number;
  /** 0..1 the arrowheads flipped to point the other way. */
  flip: number;
  /** 0..1 the price's arrow turned over to point down. */
  down: number;
  /** The camera's zoom: strokes, arrowheads and signs are sized in stage px. */
  zoom: number;
}

/**
 * The loop (attention → buyers → price → attention): a bold ring of light low round a king, carrying its three signs,
 * with arrowheads between them showing which way it turns. Drawn in two halves: the back behind the king (front =
 * false) and the front over it. Backwards, it turns coral, the arrowheads flip, and the price's arrow points down.
 */
function drawLoop(g: G, L: Loop, front: boolean): void {
  if (L.alpha <= 0.01 || L.drawn <= 0.005) return;
  const z = L.zoom;
  const dev = g.canvas.width / W;
  const color = (alpha: number) => mixA(LOOP_HOT, LOOP_BACK, L.back, alpha);
  // The ring: a 6 px stroke with a 14 px glow and a 2 px cream core, drawn on from the left.
  const start = Math.PI * 0.95;
  const end = start + TAU * L.drawn;
  const [h0, h1] = front ? [0, Math.PI] : [Math.PI, TAU];
  const arcs: [number, number][] = [];
  for (const off of [0, TAU, 2 * TAU]) {
    const s0 = Math.max(start, h0 + off);
    const s1 = Math.min(end, h1 + off);
    if (s1 > s0) arcs.push([s0, s1]);
  }
  const onSide = (th: number) => Math.sin(th) > 0 === front;
  // The signs on this half, a little smaller and dimmer round the back. Their gold glows go down first, so the ring's
  // hot core is painted over the added light instead of adding up past it.
  const signs = SIGNS.map((sign, i) => {
    const th = warp(L.phase + (i * TAU) / 3);
    const p = easeBack(clamp(L.pop * 1.6 - i * 0.3));
    const depth = 0.84 + 0.16 * Math.sin(th);
    return { sign, x: L.cx + Math.cos(th) * L.rx, y: L.cy + Math.sin(th) * L.ry, k: (depth * p) / z, a: L.alpha * (front ? 1 : 0.75) * clamp(p), show: L.pop > 0.01 && onSide(th) };
  }).filter((s) => s.show && s.a > 0.01 && s.k > 0.02);
  for (const s of signs) T.drawGlow(g, T.GOLD, s.x, s.y, 26 * s.k * 2.4, 0.42 * s.a);
  g.save();
  g.globalAlpha *= L.alpha * (front ? 1 : 0.8);
  g.lineCap = 'round';
  g.strokeStyle = color(1);
  g.lineWidth = 6 / z;
  g.shadowColor = color(0.85);
  g.shadowBlur = 14 * dev;
  for (const [a0, a1] of arcs) {
    g.beginPath();
    g.ellipse(L.cx, L.cy, L.rx, L.ry, 0, a0, a1);
    g.stroke();
  }
  g.shadowBlur = 0;
  // The hot core: the film's hottest light (cream, never white), pinking a little as the loop runs backwards.
  g.strokeStyle = mixA(T.LIGHT_HOT, '#ffd8cc', L.back);
  g.lineWidth = 2 / z;
  for (const [a0, a1] of arcs) {
    g.beginPath();
    g.ellipse(L.cx, L.cy, L.rx, L.ry, 0, a0, a1);
    g.stroke();
  }
  g.restore();
  if (L.pop <= 0.01) return;
  // Three solid arrowheads, 22×18 px, midway between the signs, pointing the way the ring turns.
  for (let i = 0; i < 3; i++) {
    const th = warp(L.phase + (i * TAU) / 3 + TAU / 6);
    if (!onSide(th)) continue;
    const p = easeOut(clamp(L.pop * 1.6 - 0.6));
    if (p <= 0.01) continue;
    g.save();
    g.globalAlpha *= L.alpha * p * (front ? 1 : 0.7);
    g.translate(L.cx + Math.cos(th) * L.rx, L.cy + Math.sin(th) * L.ry);
    g.rotate(Math.atan2(Math.cos(th) * L.ry, -Math.sin(th) * L.rx));
    g.scale(((1 - 2 * L.flip) * p) / z, p / z);
    g.fillStyle = color(1);
    g.shadowColor = color(0.8);
    g.shadowBlur = 10 * dev;
    g.beginPath();
    g.moveTo(11, 0);
    g.lineTo(-11, -9);
    g.lineTo(-6.5, 0);
    g.lineTo(-11, 9);
    g.closePath();
    g.fill();
    g.restore();
  }
  for (const s of signs) loopSign(g, s.sign, s.x, s.y, s.k, s.a, L.down);
}

/** A king's loop: the ring's half-width is the body's plus 90 px, its depth 0.3 of that, low on the body. */
function ringFor(size: number, bodyHalf: number): Pick<Loop, 'cx' | 'cy' | 'rx' | 'ry'> {
  const rx = (bodyHalf / 104) * size + 90;
  return { cx: 640, cy: FLOOR - size * 0.24, rx, ry: 0.3 * rx };
}

// --- The loop in the sky -------------------------------------------------------------------------------------------------
//
// "Watch how fast that loop can spin": as the camera tilts up off the stage the loop lifts off the dog, shrinks over the
// line, and lands on BONK's rider in the sky. Every rider wears one: it turns in proportion to how fast its coin got to
// $1B (BONK half a turn a second, the others as many times faster as they were), and too fast to see it is a blur.

/** The loop shrinks to a rider's size from "Watch how fast…" to here. */
const SHRINK_END = at('faster') + 0.87;
/** It lands on BONK's rider here, just after the camera comes to rest on the lanes (raceCam: S.faster + 1.4). */
const FLY_END = S.faster + 1.47;
/** On the stage the loop turns a third of a turn every 1.19 s; on BONK's rider, half a turn a second. */
const W_STAGE = TAU / 3 / 1.19;
const W_BONK = TAU * 0.5;
/** Past this many turns a second a loop's three dots would strobe: it is drawn as a blur. */
const BLUR_REV = 3;
/** Each rider's width as a fraction of its height (BONK's with its bat): its loop is 1.5× as wide. */
const RIDER_W = { bonk: 1.03, wif: 0.91, book: 0.77, coin: 0.96 } as const;

/** A rider's loop in screen px: 1.5× its width, 0.3 as deep, low on its body. */
function riderRing(kind: keyof typeof RIDER_W, x: number, feet: number, size: number): Pick<Loop, 'cx' | 'cy' | 'rx' | 'ry'> {
  const rx = 0.75 * RIDER_W[kind] * size;
  return { cx: x, cy: feet - 0.3 * size, rx, ry: 0.3 * rx };
}

/** The dog's size through the loop scene: the price rising, 1.00× to 1.12× as the buyers' money lands, a step a spark. */
function loopSize(plan: Plan, t: number): number {
  const landed = plan.inSparks.reduce((a, f) => a + clamp((t - f.t0 - f.dur) / 0.12), 0) / plan.inSparks.length;
  return 170 * (1 + 0.12 * landed);
}

/**
 * The light on the dog in the hat through the loop scene, 0..1: it only ever rises, a step on each line of the loop
 * (easeOutCubic each). It is the beam's power, which opens the beam like an iris, and the dog is lit by its beam.
 */
const LOOP_LIGHT: readonly (readonly [number, number])[] = [
  [at('attention'), 0],
  [said('attention', 'Attention brings'), 0.3],
  [said('attention', 'Buyers lift'), 0.55],
  [said('attention', 'And a rising'), 0.8],
  [said('attention', 'And a rising') + 0.59, 1],
];
function loopLight(t: number): number {
  for (let i = 1; i < LOOP_LIGHT.length; i++) {
    const [t1, v1] = LOOP_LIGHT[i];
    if (t < t1) return lerp(LOOP_LIGHT[i - 1][1], v1, easeOut(prog(t, LOOP_LIGHT[i - 1][0], t1)));
  }
  return 1;
}
/**
 * How lit the dog is through the loop scene, 0..1 of the way from unlit to lit: how much of it its beam's pool covers
 * (T.litUnder), through a curve. Covered in proportion, the light's edge crept down to the horizon line and rested on
 * it for a second and a half, so the dog's lower half looked sunk behind the floor. Through the curve it still only
 * rises with its beam, but its edge sweeps down from the hat, slips past the horizon in about a tenth of a second, and
 * rests across the muzzle, about 30 px below the horizon, until the next line of the loop lights the rest. Keys are
 * [covered, lit].
 */
const WIF_LIT: readonly (readonly [number, number])[] = [
  [0, 0],
  [0.22, 0.19],
  [0.32, 0.35],
  [0.39, 0.48],
  [0.44, 0.585],
  [0.48, 0.67],
  [0.52, 0.735],
  [0.55, 0.77],
  [0.59, 0.795],
  [0.68, 0.8],
  [1, 1],
];
function wifLight(beam: T.Beam, size: number): number {
  return keys((T.litUnder(beam, HERO.wif, (47.3 / 104) * size) - 0.3) / 0.7, WIF_LIT);
}
/**
 * Where that lit fraction puts the light's edge at a character's feet: T.drawHero bounds a character from 1.45 of its
 * size above its feet to 0.15 below, and T.drawLayered's edge runs from a grey band (4% of that) above the top to a
 * crisp edge (1%) past the bottom.
 */
const LIT_FEET = (1.45 / 1.6 + 0.05) / 1.05;
/** Where the crowd's gaze lands on the dog: behind its hat, so every ray climbs to it and ends out of sight. */
const hatOf = (size: number): Pt => ({ x: HERO.wif, y: FLOOR - size * 0.9 });

/**
 * The loop's turn, from the stage to BONK's rider: a third of a turn every 1.19 s on the stage, easing up to half a turn
 * a second over the flight, and BONK's half a turn a second from then on.
 */
function skyLoopPhase(t: number): number {
  const D = FLY_END - S.faster;
  const u = t - S.faster;
  const extra = u <= 0 ? 0 : u < D ? (u * u) / (2 * D) : D / 2 + (u - D);
  return Math.PI / 2 + W_STAGE * (t - said('attention', 'And a rising')) + (W_BONK - W_STAGE) * extra;
}

/**
 * As the camera tilts up off the stage, the stage's foreground leaves in the first third of a second, while the loop
 * still hides the move: its light goes out (0.5..1), then the dark shapes fade (0..0.5). It is gone by the time the
 * dog's face is 50 px lower on screen than where the tilt found it, long before anything on the stage could reach the
 * captions. Before the tilt it is all there (1).
 */
function stageFg(plan: Plan, t: number, cam: T.Cam): number {
  if (t < S.faster) return 1;
  const y0 = T.toScreen(LOOP_CAM, T.faceOf(HERO.wif, loopSize(plan, S.faster))).y;
  return clamp(1 - (T.toScreen(cam, T.faceOf(HERO.wif, loopSize(plan, t))).y - y0) / 50);
}

interface SkyLoop {
  /** In screen px. */
  ring: Pick<Loop, 'cx' | 'cy' | 'rx' | 'ry'>;
  /** The scale against the loop on the stage. */
  s: number;
  /** 0..1 how far it has become a rider's mini loop. */
  m: number;
  phase: number;
}
/** The loop on its way from the dog to BONK's rider (null outside the flight), in screen px. */
function skyLoop(plan: Plan, t: number): SkyLoop | null {
  if (t < S.faster || t >= FLY_END) return null;
  const big = ringFor(loopSize(plan, S.faster), 47.3);
  const from = T.toScreen(LOOP_CAM, { x: big.cx, y: big.cy });
  const a = T.toScreen(SKY_CAM, { x: LANE_X0, y: LANE_Y.bonk });
  const to = riderRing('bonk', a.x - RIDER * 0.18, a.y - 5, RIDER);
  // The camera carries it up while it rises on screen to BONK's height; then it slides left along BONK's lane onto the
  // rider, arriving as the camera comes to rest. That way it clears the other riders (which the tilt slides down past
  // BONK's spot) and the heading.
  const x = lerp(from.x, to.cx, easeInOut(prog(t, S.faster + 0.77, FLY_END)));
  const y = lerp(from.y, to.cy, easeInOut(prog(t, S.faster + 0.1, S.faster + 1.42)));
  const s = lerp(1, to.rx / big.rx, easeInOut(prog(t, at('faster'), SHRINK_END)));
  return { ring: { cx: x, cy: y, rx: big.rx * s, ry: big.ry * s }, s, m: easeInOut(prog(t, FLY_END - 0.4, FLY_END)), phase: skyLoopPhase(t) };
}
/** The flying loop as drawLoop draws it, scaled: strokes, arrowheads and signs shrink with it. */
function flyingLoop(F: SkyLoop): Loop {
  return { ...F.ring, phase: F.phase, alpha: 1 - F.m, drawn: 1, pop: 1, back: 0, flip: 0, down: 0, zoom: 1 / F.s };
}
/** A loop given in screen px, moved into the stage's coordinates under a camera. */
function loopInWorld(L: Loop, cam: T.Cam): Loop {
  const c = toWorld(cam, { x: L.cx, y: L.cy });
  return { ...L, cx: c.x, cy: c.y, rx: L.rx / cam.zoom, ry: L.ry / cam.zoom, zoom: L.zoom * cam.zoom };
}
/** Half of the flying loop: the stage's loop, cross-fading into a rider's mini loop over its last 0.4 s. */
function drawSkyLoop(g: G, F: SkyLoop, front: boolean): void {
  drawLoop(g, flyingLoop(F), front);
  drawMiniRing(g, { ...F.ring, phase: F.phase, blur: false, alpha: F.m }, front);
}

interface MiniRing extends Pick<Loop, 'cx' | 'cy' | 'rx' | 'ry' | 'phase' | 'alpha'> {
  /** Too fast to see: the dots smear into one band. */
  blur: boolean;
}
/**
 * Half of a rider's loop (the back behind the rider, the front over it), in screen px: a 2 px cream ring with three
 * 6 px gold dots; as a blur, the dots smeared into a soft gold band all the way round. Glows go down before the ring.
 */
function drawMiniRing(g: G, R: MiniRing, front: boolean): void {
  if (R.alpha <= 0.01 || R.rx < 1) return;
  const dev = g.canvas.width / W;
  const [a0, a1] = front ? [0, Math.PI] : [Math.PI, TAU];
  const depth = front ? 1 : 0.7;
  // The dots are the loop's three signs, shrunk: they keep the signs' places round the ring (the same warp).
  const dots = R.blur ? [] : [0, 1, 2].map((i) => warp(R.phase + (i * TAU) / 3)).filter((th) => Math.sin(th) > 0 === front);
  const at = (th: number): Pt => ({ x: R.cx + Math.cos(th) * R.rx, y: R.cy + Math.sin(th) * R.ry });
  for (const th of dots) T.drawGlow(g, T.GOLD, at(th).x, at(th).y, 11, 0.5 * R.alpha * depth);
  g.save();
  g.globalAlpha *= R.alpha * depth;
  g.lineCap = 'round';
  const arc = () => {
    g.beginPath();
    g.ellipse(R.cx, R.cy, R.rx, R.ry, 0, a0, a1);
    g.stroke();
  };
  if (R.blur) {
    g.strokeStyle = T.withAlpha(T.GOLD_HI, 0.42);
    g.lineWidth = 6;
    g.shadowColor = T.withAlpha(T.GOLD, 0.85);
    g.shadowBlur = 9 * dev;
    arc();
  }
  g.strokeStyle = LOOP_HOT;
  g.lineWidth = 2;
  g.shadowColor = T.withAlpha(LOOP_HOT, 0.7);
  g.shadowBlur = 5 * dev;
  arc();
  g.shadowBlur = 0;
  g.fillStyle = T.GOLD_HI;
  for (const th of dots) {
    g.beginPath();
    g.arc(at(th).x, at(th).y, 3, 0, TAU);
    g.fill();
  }
  g.restore();
}

let fadeCanvas: HTMLCanvasElement | null = null;
/** Paints `paint` at `alpha` as one piece, through a layer: for drawing (such as T.drawCreature) that sets its own alpha. */
function faded(g: G, alpha: number, paint: (m: G) => void): void {
  if (alpha <= 0.01) return;
  if (alpha >= 0.999) {
    paint(g);
    return;
  }
  const cw = g.canvas.width;
  const ch = g.canvas.height;
  if (!fadeCanvas || fadeCanvas.width !== cw || fadeCanvas.height !== ch) fadeCanvas = makeCanvas(cw, ch);
  const m = fadeCanvas.getContext('2d')!;
  m.setTransform(1, 0, 0, 1, 0, 0);
  m.globalAlpha = 1;
  m.globalCompositeOperation = 'source-over';
  m.clearRect(0, 0, cw, ch);
  m.setTransform(g.getTransform());
  paint(m);
  g.save();
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalAlpha *= alpha;
  g.drawImage(fadeCanvas, 0, 0);
  g.restore();
}

/** A tapered streak through screen points, head first: one continuous stroke of light. */
function streak(g: G, pts: Pt[], width: number, color: string, alpha: number): void {
  if (pts.length < 2 || alpha <= 0.01) return;
  const left: Pt[] = [];
  const right: Pt[] = [];
  pts.forEach((p, i) => {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(pts.length - 1, i + 1)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 1;
    const w = width * (1 - i / (pts.length - 1)) ** 1.2 + 0.5;
    left.push({ x: p.x - (dy / d) * w, y: p.y + (dx / d) * w });
    right.push({ x: p.x + (dy / d) * w, y: p.y - (dx / d) * w });
  });
  const tail = pts[pts.length - 1];
  const lg = g.createLinearGradient(pts[0].x, pts[0].y, tail.x, tail.y);
  lg.addColorStop(0, T.withAlpha(color, 0.85 * alpha));
  lg.addColorStop(1, T.withAlpha(color, 0));
  g.save();
  g.globalCompositeOperation = 'lighter';
  g.fillStyle = lg;
  g.beginPath();
  g.moveTo(left[0].x, left[0].y);
  for (const p of left.slice(1)) g.lineTo(p.x, p.y);
  for (const p of right.reverse()) g.lineTo(p.x, p.y);
  g.closePath();
  g.fill();
  g.restore();
}

interface Ray {
  from: Pt;
  to: Pt;
  /** 0..1 how strong. */
  a: number;
  /** In stage px. */
  width: number;
}
const SIN_8 = Math.sin((8 * Math.PI) / 180);
/**
 * A ray of attention is light, drawn in the spotlights' recipe (T.drawLightShapes), so it reads gold over the navy
 * night, never rose or mauve, and where rays cross or pile up they never add up past the light's own colour. Along
 * each, its strength ramps gently from the creature's eyes to its target: [where along it, strength] for a ray at full
 * strength.
 */
const THREAD: readonly (readonly [number, number])[] = [
  [0, 0.5],
  [1, 0.75],
];
/** A ray fades as it nears the horizontal (|sin θ| under sin 8°), where it would lie along the crowd's eye line. */
const level = (from: Pt, to: Pt) => Math.min(1, Math.abs(to.y - from.y) / (Math.hypot(to.x - from.x, to.y - from.y) || 1) / SIN_8);
/** A gradient from `from` to `to` in `color`, at strength(a × k) at each [where, k] stop: one pass of T.drawLightShapes. */
function lightAlong(m: G, from: Pt, to: Pt, color: string, strength: (a: number) => number, a: number, stops: readonly (readonly [number, number])[]): CanvasGradient {
  const lg = m.createLinearGradient(from.x, from.y, to.x, to.y);
  for (const [s, k] of stops) lg.addColorStop(s, T.withAlpha(color, strength(a * k)));
  return lg;
}

/** Rays of attention, from the creatures' eyes to their targets: points are the stage's, under g's current camera. */
function drawRays(g: G, rays: readonly Ray[]): void {
  const live = rays.map((r) => ({ ...r, a: r.a * level(r.from, r.to) })).filter((r) => r.a > 0.01);
  if (!live.length) return;
  T.drawLightShapes(g, (m, color, strength) => {
    m.lineCap = 'round';
    for (const r of live) {
      m.strokeStyle = lightAlong(m, r.from, r.to, color, strength, r.a, THREAD);
      m.lineWidth = r.width;
      m.beginPath();
      m.moveTo(r.from.x, r.from.y);
      m.lineTo(r.to.x, r.to.y);
      m.stroke();
    }
  });
}

interface Gaze {
  from: Pt;
  to: Pt;
  /** 0..1 how far it has reached from the creature toward its target. */
  reach: number;
  a: number;
}
/**
 * The gaze's thread and the dash at its head, in screen px: wide enough that a thread's centre is fully covered, since
 * part-covered pixels of the light go dusty. No glow around them: a blur in the multiply pass greys the navy between
 * threads (measured mauve, s 0.19).
 */
const GAZE_W = 2.2;
const DASH_W = 2.6;
const DASH_LEN = 24;
/** The dash's hot core, painted over the light: a step under the film's hottest light. */
const DASH_CORE = '#ffe2a8';
/**
 * The crowd's gaze in the loop scene, under g's camera (zoom `z`): each a thin ray of attention that draws on from the
 * creature to its target over 0.5 s, carrying a 24 px dash of the light at full strength at its head, with a 1 px hot
 * core.
 */
function drawGaze(g: G, rays: readonly Gaze[], z: number): void {
  const live = rays.map((r) => ({ ...r, a: r.a * level(r.from, r.to) })).filter((r) => r.a > 0.01 && r.reach > 0.001);
  if (!live.length) return;
  const head = (r: Gaze): Pt => ({ x: lerp(r.from.x, r.to.x, r.reach), y: lerp(r.from.y, r.to.y, r.reach) });
  /** The dash behind a ray's head, tail first. */
  const dash = (r: Gaze): [Pt, Pt] => {
    const p = head(r);
    const len = Math.hypot(r.to.x - r.from.x, r.to.y - r.from.y) || 1;
    const back = Math.min(r.reach * len, DASH_LEN / z);
    return [{ x: p.x - ((r.to.x - r.from.x) / len) * back, y: p.y - ((r.to.y - r.from.y) / len) * back }, p];
  };
  const moving = live.filter((r) => r.reach < 1);
  T.drawLightShapes(g, (m, color, strength) => {
    m.lineCap = 'round';
    m.lineWidth = GAZE_W / z;
    for (const r of live) {
      const p = head(r);
      m.strokeStyle = lightAlong(m, r.from, r.to, color, strength, r.a, THREAD);
      m.beginPath();
      m.moveTo(r.from.x, r.from.y);
      m.lineTo(p.x, p.y);
      m.stroke();
    }
    m.lineWidth = DASH_W / z;
    for (const r of moving) {
      const [q, p] = dash(r);
      m.strokeStyle = lightAlong(m, q, p, color, strength, r.a, [[0, 0], [0.35, 0.5], [1, 1]]);
      m.beginPath();
      m.moveTo(q.x, q.y);
      m.lineTo(p.x, p.y);
      m.stroke();
    }
  });
  g.save();
  g.lineCap = 'round';
  g.lineWidth = 1 / z;
  for (const r of moving) {
    const [q, p] = dash(r);
    const lg = g.createLinearGradient(q.x, q.y, p.x, p.y);
    lg.addColorStop(0, T.withAlpha(DASH_CORE, 0));
    lg.addColorStop(1, T.withAlpha(DASH_CORE, r.a));
    g.strokeStyle = lg;
    g.beginPath();
    g.moveTo(q.x, q.y);
    g.lineTo(p.x, p.y);
    g.stroke();
  }
  g.restore();
}

/**
 * Where the spotlight goes next: the next coin, MELANIA, at the edge of the stage. In the peak's framing it stands 96 px
 * tall with its feet at screen (1075, 566).
 */
const NEWCOMER = { ...toWorld(PEAK_CAM, { x: 1075, y: 566 }), h: 96 / PEAK_CAM.zoom };
/** Its face, for the crowd's eyes and rays. */
const NEW_FACE: Pt = { x: NEWCOMER.x, y: NEWCOMER.y - NEWCOMER.h * 0.55 };
/** The gumdrop every hero is built on (toon.ts), in hero units: feet at (0, 0), top at (0, -104). */
const GUMDROP = new Path2D('M-47.3 -3.9 C-50.4 -51.2 -34.1 -101.6 0 -103.9 C34.1 -101.6 50.4 -51.2 47.3 -3.9 C31 1.55 -31 1.55 -47.3 -3.9 Z');
/** The body nudged by (dx, dy) cut from itself: the crescent on the opposite edge, clipped to the body. */
function crescent(g: G, dx: number, dy: number, color: string, a: number): void {
  const p = new Path2D();
  p.addPath(GUMDROP);
  p.addPath(GUMDROP, new DOMMatrix().translateSelf(dx, dy));
  g.globalAlpha = a;
  g.fillStyle = color;
  g.fill(p, 'evenodd');
}
/**
 * The next coin, MELANIA: a gumdrop in its lavender, with the coin's face. It goes through the kit's light like every character: unlit, its
 * colour drains and it takes the night's blue with its face still readable; as the beam finds it (`lit` 0..1) the light
 * arrives from the top down, and it is rim-lit from above. `hop` 0..1 is the squash-hop it gives as the light lands; it
 * looks at `look`; `z` is the zoom.
 */
function drawNewcomer(g: G, a: number, lit: number, hop: number, look: Pt, z: number): void {
  if (a <= 0.01) return;
  const { x, y, h } = NEWCOMER;
  const s = h / 104;
  // A squat as the light hits, a stretch up off the floor, a squash on landing.
  const lift = Math.sin(Math.PI * clamp((hop - 0.12) / 0.7)) * 16;
  const sq = keys(hop, [[0, 1], [0.1, 0.86], [0.3, 1.1], [0.62, 1], [0.86, 0.9], [1, 1]]);
  g.save();
  g.globalAlpha *= a;
  g.fillStyle = 'rgba(6, 4, 14, 0.45)';
  g.beginPath();
  g.ellipse(x, y + 1, h * 0.5 * (1 - lift / 90), 5, 0, 0, TAU);
  g.fill();
  if (lit > 0.01) T.drawGlow(g, T.LIGHT, x, y - h * 0.5 - lift, h * 1.2, 0.22 * lit);
  g.restore();
  // Bounded as T.drawHero bounds a hero, so the light sweeps down it as it sweeps down the others.
  T.drawLayered(g, x - h * 0.95, y - h * 1.45, x + h * 0.95, y + h * 0.15, a, UNLIT + (1 - UNLIT) * lit, (m) => {
    m.save();
    m.translate(x, y - lift);
    m.scale(s / Math.sqrt(sq), s * sq);
    const body = m.createLinearGradient(0, -104, 0, 0);
    body.addColorStop(0, '#d6c0ff');
    body.addColorStop(1, '#9a76e0');
    m.fillStyle = body;
    m.fill(GUMDROP);
    if (lit > 0.01) {
      // The cream rim along the lit edge, about 4 px on screen.
      m.save();
      m.clip(GUMDROP);
      crescent(m, -3.5 / (z * s), 5 / (z * s), T.LIGHT_HOT, 0.92 * lit);
      m.restore();
    }
    // The coin's face: eyes with highlights, blush and a small smile that opens as the light lands.
    const local = { x: (look.x - x) / s, y: (look.y - (y - lift)) / s };
    for (const side of [-1, 1]) {
      const ex = side * 14;
      const ey = -57;
      m.fillStyle = '#fffaf2';
      m.beginPath();
      m.ellipse(ex, ey, 8, 9.5, 0, 0, TAU);
      m.fill();
      const d = Math.hypot(local.x - ex, local.y - ey) || 1;
      const px0 = ex + ((local.x - ex) / d) * 8 * 0.32;
      const py0 = ey + ((local.y - ey) / d) * 9.5 * 0.3;
      m.fillStyle = '#0d2a20';
      m.beginPath();
      m.ellipse(px0, py0, 5, 5.4, 0, 0, TAU);
      m.fill();
      m.fillStyle = '#ffffff';
      m.beginPath();
      m.arc(px0 + 2.2, py0 - 2.5, 1.9, 0, TAU);
      m.fill();
    }
    // Pink over mint greys out at the kit's usual 0.4, so the blush is laid on thicker.
    m.fillStyle = T.withAlpha('#ff8aa0', 0.7);
    m.beginPath();
    m.ellipse(-23, -44, 5.2, 3, 0, 0, TAU);
    m.ellipse(23, -44, 5.2, 3, 0, 0, TAU);
    m.fill();
    const open = 0.45 + 0.55 * lit;
    m.fillStyle = '#0d3a2a';
    m.beginPath();
    m.moveTo(-6.5, -41);
    m.quadraticCurveTo(0, -41 + 13 * 0.75 * open, 6.5, -41);
    m.quadraticCurveTo(0, -41 + 13 * 0.25 * open, -6.5, -41);
    m.fill();
    m.restore();
  });
}

/** The gold coin left in the dark once the spotlight has moved on: deeper than unlit, about the night's #545A91. */
const COIN_DARK = 0.25;
/**
 * The coin hero's worried brows (its eyes sit at (±14, -57) in hero units, as the kit draws them), at least 2 px wide on
 * screen, in the colour the kit's night tint gives them at `lit` (≤ 0.3: the coin is in the dark by now).
 */
function coinBrows(g: G, x: number, size: number, lit: number, z: number, worry: number): void {
  const s = size / 104;
  // `worry` 0..1 takes them from the kit's brows (which these cover) to 3 px and over twice as steep, once the coin is small.
  const tilt = lerp(2, 4.5, worry);
  g.save();
  g.strokeStyle = T.nightHex('#3a2306', Math.max(0.7, 1 - lit));
  g.lineWidth = Math.max(2 * s, lerp(2, 3, worry) / z);
  g.lineCap = 'round';
  g.beginPath();
  for (const sgn of [-1, 1]) {
    const ex = sgn * 14;
    g.moveTo(x + (ex - 7.2) * s, FLOOR + (-68.875 - tilt * sgn) * s);
    g.lineTo(x + (ex + 5.6) * s, FLOOR + (-68.875 + tilt * sgn) * s);
  }
  g.stroke();
  g.restore();
}

/**
 * A small disc ringed in the night's ink, so it stands clear of whatever is behind it: a 2 px outline and a 6 px halo
 * feathered out from it, in screen px under a camera of zoom `z`.
 */
function inkRing(g: G, x: number, y: number, r: number, z: number, alpha: number): void {
  if (alpha <= 0.01) return;
  const r1 = r + 2 / z;
  const r2 = r1 + 6 / z;
  const halo = g.createRadialGradient(x, y, r1, x, y, r2);
  halo.addColorStop(0, T.withAlpha(INK, 0.75));
  halo.addColorStop(0.45, T.withAlpha(INK, 0.32));
  halo.addColorStop(1, T.withAlpha(INK, 0));
  g.save();
  g.globalAlpha *= alpha;
  // Rings only, nothing inside the disc: a shape fading in over its own copy keeps its colour all the way.
  g.fillStyle = halo;
  g.beginPath();
  g.arc(x, y, r2, 0, TAU);
  g.arc(x, y, r1, 0, TAU, true);
  g.fill();
  g.fillStyle = INK;
  g.beginPath();
  g.arc(x, y, r1, 0, TAU);
  g.arc(x, y, Math.max(0, r - 0.5 / z), 0, TAU, true);
  g.fill();
  g.restore();
}
/** The night's ink: outlines that separate a small shape from the dark behind it. */
const INK = '#0a0d2c';

/**
 * Where the fallen crown comes to rest: on the open floor among the near row's feet, right of the dog in the hat and
 * outside its light even when that is at its widest (screen x 903–967 in the loop's framing), below and clear of every
 * creature, so nobody seems to have picked it up. The near seat it rolls up to leaves as the loop opens; it lies there
 * through the loop, and the end card finds it.
 */
const CROWN_REST: Pt = { x: 935, y: 670 };
/** The fallen crown's light once it lies in the dark: the night's blue, a step deeper than an unlit character. */
const CROWN_DARK = 0.26;
/**
 * The fallen crown on its way down and lying flat. `lit` is the kit crown's own (night-blue at CROWN_DARK, so it never
 * browns); `glow` is its glow while lit, which the kit takes away with the light.
 */
function fallenCrown(g: G, x: number, y: number, rot: number, squash: number, down: number, lit: number, glow: number): void {
  if (down > 0) {
    g.save();
    g.globalAlpha *= 0.5 * down;
    g.fillStyle = '#06040e';
    g.beginPath();
    g.ellipse(x, CROWN_REST.y - 2, HOOK_SIZE * 0.26, 6, 0, 0, TAU);
    g.fill();
    g.restore();
  }
  T.drawCrown(g, x, y, HOOK_SIZE * 0.42, { rot, squash, glow, lit });
}

// --- Scenes ------------------------------------------------------------------------------------------------------------

/** S1 to S3: three kings crowned, the wide shot of the eleven balloons, and the crown falling off. */
function kings(g: G, plan: Plan, t: number): void {
  const tSamo = at('hook') - 0.25;
  const tBonk = said('hook', 'Then another') - 0.25;
  const tWif = said('hook', 'Then a dog in') - 0.25;
  const tWorth = said('hook', 'worth');
  const tPull = S.memecoins;
  const tTags = said('memecoins', 'Jokes');
  const tRing = said('memecoins', 'On Solana');
  const tInflate = said('memecoins', 'eleven');
  const tShrink = said('memecoins', 'Every one');
  const tFall = at('question') + 0.3;
  // The price tags hang in the hook's framing; the pull-back opens the sky on "On Solana", where the $1B ring and the
  // balloons fill it at once.
  const tWide = WIDE_AT;

  // The push lands as the pull-back starts, both easing, so the two moves join without a bump.
  const pushed = (t: number) => zoomAbout(STAGE_CAM, HOOK_PUSH.at, lerp(1, HOOK_PUSH.by, easeInOutSine(prog(t, at('memecoins'), tWide))));
  let cam = t < at('memecoins') ? T.camLerp(HOOK_CAM, STAGE_CAM, prog(t, 0, tPull)) : pushed(t);
  if (t >= tWide) cam = T.camLerp(pushed(tWide), WIDE_CAM, easeInOut(prog(t, tWide, tWide + 1.2)));
  if (t >= S.question) cam = T.camLerp(WIDE_CAM, Q_CAM, easeInOut(prog(t, S.question, S.question + 1.5)));

  const holder: 'samo' | 'bonk' | 'wif' | null = t < SAMO_LIGHT ? null : t < tBonk ? 'samo' : t < tWif ? 'bonk' : 'wif';
  const onAt = holder === 'samo' ? SAMO_LIGHT : holder === 'bonk' ? tBonk : tWif;
  /** When the crown reached the holder: SAMO's light is on long before its crown drops on "crowned". */
  const crownedAt = holder === 'samo' ? tSamo : onAt;
  // As the crown falls off on the question, the king's light closes like an iris and the king drains, so the loop
  // opens in the dark and its light only rises.
  const dim = 1 - easeInOut(prog(t, tFall, tFall + 0.5));
  const power = holder ? T.switchOn(t, onAt) * dim : 0;
  const lightX = holder ? HERO[holder] : 640;
  const holderLit = 0.3 + 0.7 * power;

  // WIF swells by a third on "worth almost five billion dollars" and holds it, then settles on "They're memecoins".
  const swell = 1 + 0.3 * easeBack(prog(t, tWorth, tWorth + 0.6)) * (1 - easeInOut(prog(t, at('memecoins'), at('memecoins') + 0.4)));
  const sizeOf = (k: 'samo' | 'bonk' | 'wif') => (k === 'wif' ? lerp(HOOK_SIZE, 170, easeInOut(prog(t, at('question') + 0.3, S.attention))) * swell : HOOK_SIZE);
  // Out of the light the other two are unlit, the kit's night look with their faces still readable; they leave in 0.3 s
  // as the last eyes in the crowd shut.
  const fadeOthers = 1 - prog(t, S.attention - 0.3, S.attention);

  // The crown: drops onto SAMO, hops to BONK, then to WIF, then falls off on the question and lies flat.
  const head = (k: 'samo' | 'bonk' | 'wif') => T.crownSpot(k, HERO[k], sizeOf(k));
  const hop = (a: Pt, b: Pt, p: number): Pt => ({ x: lerp(a.x, b.x, easeInOut(p)), y: lerp(a.y, b.y, easeInOut(p)) - Math.sin(Math.PI * p) * 120 });
  let crown: { p: Pt; rot: number; squash: number; down: number; seat: number } | null = null;
  if (t >= tSamo + 0.12) {
    const drop = easeOut(prog(t, tSamo + 0.12, tSamo + 0.55));
    let p: Pt = { x: head('samo').x, y: lerp(head('samo').y - 300, head('samo').y, drop) };
    let rot = 0;
    let squash = 1;
    let down = 0;
    if (t >= tBonk + 0.08) p = hop(head('samo'), head('bonk'), prog(t, tBonk + 0.08, tBonk + 0.62));
    if (t >= tWif + 0.08) p = hop(head('bonk'), head('wif'), prog(t, tWif + 0.08, tWif + 0.62));
    if (t >= tFall) {
      // Off the head, a tumble to the floor in front of the kings with one bounce, then it rolls a little way and lies
      // flat; it is there, unlit, by the time the loop scene opens.
      const u = t - tFall;
      const from = head('wif');
      const floor = CROWN_REST.y - 4;
      const x = lerp(from.x, CROWN_REST.x, easeOut(clamp(u / 1.6)));
      const y = u < 0.42 ? lerp(from.y, floor, (u / 0.42) ** 2) : u < 0.78 ? floor - Math.sin(((u - 0.42) / 0.36) * Math.PI) * 26 : floor;
      down = easeOut(prog(u, 0.42, 1.5));
      p = { x, y };
      rot = u < 0.42 ? (u / 0.42) * 1.3 : lerp(1.3, 0.1, down) + Math.sin(u * 14) * 0.14 * (1 - down);
      squash = lerp(1, 0.45, down);
    }
    // Sitting on a head (not dropping, hopping or fallen), it shades the head under its band.
    const seat = t >= tFall || !holder ? 0 : clamp(1 - (head(holder).y - p.y) / 10);
    crown = { p, rot, squash, down, seat };
  }
  const crownGlow = 0.7 * (holder ? power : 0.3) + 0.2;

  // The balloons: the white dog's stops short of the $1B ring; the eleven sail past it, then shrivel inside their peaks.
  const ringA = easeOut(prog(t, tRing, tRing + 0.5));
  const samoOn = easeBack(prog(t, tRing + 0.35, tRing + 1.0));
  const balloonOn = (b: Balloon) => easeBack(prog(t, tInflate + b.order * 0.09, tInflate + b.order * 0.09 + 0.55));
  const shrink = easeInOut(prog(t, tShrink + 0.3, tShrink + 1.5));
  const gone = 1 - prog(t, S.question, S.question + 0.7);
  const crowdLook: Pt = t >= tFall && crown ? crown.p : t >= tRing && t < S.question ? { x: 640, y: 160 } : holder ? T.faceOf(HERO[holder], sizeOf(holder)) : { x: 640, y: 420 };
  // Eyes: open from the first frame; on the question they shut one by one.
  const eyes = (c: T.Creature) => 1 - clamp((t - (at('question') + 0.5 + hash(c.seed * 3) * 0.8)) / 0.3);

  T.drawStage(g, plan.crowd, t, {
    cam,
    ambient: 0.32 + 0.5 * prog(t, tWide, tWide + 1.5) * gone,
    look: () => crowdLook,
    light: holder ? { x: lightX, y: 0 } : null,
    power,
    eyes,
    beams: holder ? [T.beamAt(lightX, 150, power)] : [],
    heroes: (['samo', 'bonk', 'wif'] as const).map((k) => {
      const lit = holder === k ? holderLit : UNLIT;
      const size = sizeOf(k);
      const look = crown ? (holder === k && t < tFall ? { x: crown.p.x, y: crown.p.y - 40 } : crown.p) : T.faceOf(640, 120);
      return {
        kind: k,
        x: HERO[k],
        size,
        pose: {
          look,
          lit,
          light: holder === k ? { x: lightX + 70, y: -200 } : null,
          mood: t >= tFall && k === 'wif' ? 'worried' : 'happy',
          blink: 1 - T.blinkOpen(t, k.length * 17),
          alpha: k === 'wif' ? 1 : fadeOthers,
        },
      };
    }),
    mid: (g) => {
      // "Jokes you can buy": a price tag on each. BONK's hangs from the top of its bat, clear of the paw holding it
      // (the bat's barrel in hero units: from (33, -30), turned 0.36 rad, 66 up).
      const s = HOOK_SIZE / 104;
      const onBat: Pt = { x: HERO.bonk + s * (33 + 66 * Math.sin(0.36)), y: FLOOR - s * (30 + 66 * Math.cos(0.36)) };
      (['samo', 'bonk', 'wif'] as const).forEach((k, i) => {
        const a = easeBack(prog(t, tTags + i * 0.14, tTags + i * 0.14 + 0.4)) * (1 - prog(t, tRing - 0.2, tRing + 0.3));
        const hang = k === 'bonk' ? onBat : { x: HERO[k] + HOOK_SIZE * 0.36, y: FLOOR - HOOK_SIZE * 0.55 };
        T.drawPriceTag(g, hang.x, hang.y, `$${k.toUpperCase()}`, a, t, i, px(cam, 25));
      });
      if (gone > 0.01) {
        balloonDraw(g, SAMO_BALLOON.x, SAMO_BALLOON.y, plan.samo.r * samoOn, SAMO_WHITE, ringA * (1 - shrink) * gone, t, 0.4, plan.samo.anchor, 1);
        for (const b of plan.balloons) {
          const on = balloonOn(b);
          if (on <= 0) continue;
          // What each one was: its peak stays as a dashed reference ring while the balloon shrivels inside it.
          refRing(g, b.x, b.y, b.peakR, shrink * gone, t, cam.zoom);
          const r = lerp(b.peakR * on, b.nowR, shrink);
          balloonDraw(g, b.x, b.y, r, b.color, gone, t, b.order, b.anchor, 1 - shrink * 0.5);
          if (b.anchor) T.drawTag(g, b.symbol, b.x, b.y + Math.max(r, 8) + px(cam, 24), clamp(on) * gone, CREAM, px(cam, 19));
        }
        // The $1B ring, on top of the balloons, its label on the left where nothing floats.
        if (ringA > 0.01) {
          const a = ringA * gone;
          T.drawGhost(g, SAMO_BALLOON.x, SAMO_BALLOON.y, plan.samo.ringR, a * 0.9, t, T.GOLD_HI);
          T.drawLabel(g, '$1B', SAMO_BALLOON.x - plan.samo.ringR - 12, SAMO_BALLOON.y + 8, px(cam, 26), a, T.GOLD_HI, 'right', 800);
        }
      }
      if (crown && t < tFall) {
        T.drawCrown(g, crown.p.x, crown.p.y, HOOK_SIZE * 0.42, { rot: crown.rot, squash: crown.squash, glow: crownGlow, lit: holderLit, seat: crown.seat });
        // The year each king took the crown, beside it for a moment.
        const year = holder === 'samo' ? '2021' : holder === 'bonk' ? '2023' : '2024';
        const ya = easeOut(prog(t, crownedAt + 0.45, crownedAt + 0.75)) * (1 - prog(t, crownedAt + 1.2, crownedAt + 1.5));
        T.drawLabel(g, year, crown.p.x + 50, crown.p.y + 4, 24, ya, T.GOLD_HI, 'left', 800);
      }
      // WIF's peak, on "worth almost five billion dollars".
      const wa = easeOut(prog(t, tWorth + 0.1, tWorth + 0.5)) * (1 - prog(t, tPull, tPull + 0.5));
      if (wa > 0) {
        const face = T.faceOf(HERO.wif, sizeOf('wif'));
        T.drawGlow(g, T.GOLD, face.x, face.y, 170, 0.3 * wa);
        T.drawLabel(g, `${fmtUsd(plan.story.wifPeak)} at its peak`, HERO.wif, FLOOR - sizeOf('wif') * 1.06 - 58, 28, wa, T.GOLD_HI);
      }
    },
    // Fallen, the crown tumbles toward the camera and rolls to a stop on the floor among the near row, so it is drawn
    // in front of it. It leaves the dog's light in its first 80 px and lies night-blue in the dark.
    front: (g) => {
      if (crown && t >= tFall) fallenCrown(g, crown.p.x, crown.p.y, crown.rot, crown.squash, crown.down, lerp(holderLit, CROWN_DARK, easeInOut(clamp((crown.p.x - HERO.wif) / 80))), crownGlow);
    },
  });
}

/**
 * S4: eyes open and their attention becomes light; the gaze becomes a spotlight, money flies in, and the glow wakes more
 * eyes. Under the race's camera the loop has left the dog: `flying` is that loop's back half while it is still drawn
 * behind the dog (in the stage's coordinates), or null once the race draws all of it.
 */
function attention(g: G, plan: Plan, t: number, camOverride?: T.Cam, flying?: Loop | null): void {
  const tEyes = at('attention');
  const tRays = said('attention', 'Attention brings');
  const tMore = said('attention', 'And a rising');
  const more = easeInOut(prog(t, tMore, tMore + 1.6));
  const size = loopSize(plan, t);
  const face = T.faceOf(HERO.wif, size);
  const inner = (c: T.Creature) => Math.abs(c.x - 640) < 430;
  const eyes = (c: T.Creature) => (inner(c) ? clamp((t - tEyes - hash(c.seed) * 1.0) / 0.35) : clamp((t - tMore - hash(c.seed) * 1.4) / 0.4));
  // When a creature's gaze sets off for the dog: later the further it is; the edges wait for the glow and their eyes.
  const gazeAt = (c: T.Creature) => {
    const d = Math.abs(c.x - 640) / 640;
    return inner(c) ? tRays + d * 1.1 : Math.max(tMore + 0.2 + (d - 0.6) * 1.4, tMore + hash(c.seed) * 1.4 + 0.3);
  };
  const leave = 1 - prog(t, S.faster + 0.3, S.faster + 1.2);
  // Attention is light, and here it only rises: one value powers the dog's beam, and the beam lights the dog.
  const light = loopLight(t);
  const power = light * leave;
  const cam = camOverride ?? T.camLerp(Q_CAM, LOOP_CAM, easeInOut(prog(t, S.attention, done('attention'))));
  // The loop draws on as "Buyers lift the price" ends. The price's arrow crosses the front on "And a rising price"
  // and the eye on "more attention" (1.19 s later, a third of a turn).
  const loop: Loop = {
    ...ringFor(size, 47.3),
    phase: skyLoopPhase(t),
    alpha: 1,
    drawn: easeInOut(prog(t, tMore - 0.8, tMore - 0.25)),
    pop: prog(t, tMore - 0.5, tMore - 0.05),
    back: 0,
    flip: 0,
    down: 0,
    zoom: cam.zoom,
  };
  // Nobody may stand between the camera and the loop's signs: the near seats in front of it leave as the scene opens
  // in the dark, before an eye opens, and the loop's front is drawn over the whole crowd.
  const seatsA = 1 - prog(t, S.attention, S.attention + 0.4);
  // On the tilt up to the sky the light on the stage goes out, then its dark shapes fade (the crowd as one piece).
  const fg = stageFg(plan, t, cam);
  const lights = clamp(fg * 2 - 1);
  const shapes = clamp(fg * 2);
  // The dog's light is its beam's: the beam opens on it like an iris, and the dog lights from the top down as the
  // beam's pool covers it. The light comes down from above, so its pool on the floor waits until the light on the dog
  // reaches its feet, and then eases in.
  const beamOn = T.beamAt(640, lerp(120, 250, more), power * lights);
  const lit = wifLight(beamOn, size);
  const beam: T.Beam = { ...beamOn, pool: easeInOut(prog(lit, LIT_FEET, LIT_FEET + 0.04)) };
  const row = (m: G, n: number) => {
    for (const c of plan.loopCrowd) if (c.row === n) T.drawCreature(m, c, { at: face, light: { x: 640, y: 0 }, power }, t, { eyes: eyes(c), glow: 0.3 * eyes(c) });
  };
  T.drawStage(g, [], t, {
    cam,
    ambient: 0.3 + 0.4 * power,
    look: () => face,
    light: { x: 640, y: 0 },
    power,
    beams: [beam],
    // Leaving, the dog goes dark into the night's blue with its light, then the dark shape fades: no see-through dog.
    heroes: [{ kind: 'wif', x: HERO.wif, size, pose: { look: t < tRays ? { x: 640, y: 700 } : { x: 640, y: 320 }, lit: 0.3 + 0.7 * lit, light: { x: 710, y: -200 }, mood: t < tRays ? 'calm' : 'happy', alpha: shapes } }],
    back: (g) =>
      faded(g, shapes, (m) => {
        row(m, 0);
        row(m, 1);
      }),
    under: (g) => {
      // The rays climb from the eyes in focus (the back and near rows) to a point behind the hat, so they end out of
      // sight and the face stays clear; the hit shows as the dog's light and the pool.
      const hat = hatOf(size);
      const rays: Gaze[] = [];
      for (const c of plan.loopCrowd) if (c.row > 0) rays.push({ from: T.eyesOf(c), to: hat, reach: prog(t, gazeAt(c), gazeAt(c) + 0.5), a: leave * lights });
      drawGaze(g, rays, cam.zoom);
      if (flying === undefined) drawLoop(g, loop, false);
      else if (flying) drawLoop(g, flying, false);
    },
    mid: (g) => {
      if (seatsA > 0.01) {
        g.save();
        g.globalAlpha *= seatsA;
        for (const c of plan.loopSeats) T.drawCreature(g, c, { at: face, light: { x: 640, y: 0 }, power }, t, { eyes: eyes(c), glow: 0.3 * eyes(c) });
        g.restore();
      }
      // The crown that fell lies where it stopped, unlit, in front of the seat that is leaving: nobody is looking at it
      // now.
      g.save();
      g.globalAlpha *= shapes;
      fallenCrown(g, CROWN_REST.x, CROWN_REST.y - 4, 0.1, 0.45, 1, CROWN_DARK, 0);
      for (const f of plan.inSparks) T.drawSpark(g, f, t, SPARK);
      g.restore();
      faded(g, shapes, (m) => row(m, 2));
    },
    front: (g) => {
      if (flying === undefined) drawLoop(g, loop, true);
    },
  });
}

/** How far each lane has run: 0..1 filling, past 1 its day count fading in. */
interface Fill {
  bonk: number;
  wif: number;
  bome: number;
  trump: number;
  drought: number;
}
interface LaneLook {
  /** The heading: a big title at the top of the frame (0), shrunk in place into the header (1). */
  title: number;
  /** Fades the finished lanes back while the empty one runs. */
  dim?: number;
  /** Px per day. The drought eases it down so the empty lane's whole run fits on screen beside the others. */
  day?: number;
  /** The 3-, 6- and 9-month guides, faded once the scale compresses and they crowd together (1 by default). */
  months?: number;
  /** The two-year guide, faded in once the scale has compressed (0 by default). */
  twoYears?: number;
  /** BONK's and WIF's day counts, faded before the dive crops them. */
  counts?: number;
  /** The gold glint waiting at the start of BOME's lane: BOME's own teal glow steps back for it. */
  glint?: number;
  /** "under 3 hours", faded as the coin leaves its lane. */
  hours?: number;
  /** Each rider's loop, popping on as its line is said (none by default). */
  rings?: Partial<Record<'bonk' | 'wif' | 'bome', number>>;
  /** The dotted start line BOME's lane shares with the coin's (0 by default). */
  tick?: number;
}
/** The coin's lane: one warm gold, a step under the hottest light. */
const COIN_LANE = GOLD_LIGHT;
/** Where a finished lane's day count starts, right of its rider's loop. */
const DAY_LABEL_DX = 44;
/** A loop scaled about its centre. */
const scaleRing = <R extends Pick<Loop, 'rx' | 'ry'>>(r: R, k: number): R => ({ ...r, rx: r.rx * k, ry: r.ry * k });
/** The lanes in the sky, drawn in screen space so lines stay crisp at any zoom. */
function lanes(g: G, plan: Plan, t: number, cam: T.Cam, fill: Fill, alpha: number, o: LaneLook): void {
  if (alpha <= 0.01) return;
  const story = plan.story;
  const day = o.day ?? DAY;
  const sx = (x: number, y: number) => T.toScreen(cam, { x, y });
  const rows = [
    { key: 'bonk', y: LANE_Y.bonk, days: story.rush.bonkDays, label: story.calendarDays.bonk, kind: 'bonk', color: COLORS.BONK },
    { key: 'wif', y: LANE_Y.wif, days: story.rush.wifDays, label: story.calendarDays.wif, kind: 'wif', color: COLORS.WIF },
    { key: 'bome', y: LANE_Y.bome, days: story.rush.bomeDays, label: story.calendarDays.bome, kind: 'book', color: COLORS.BOME },
  ] as const;
  const flat = cam.zoom < 2 ? 1 : 0;
  const rowA = 1 - 0.65 * (o.dim ?? 0);
  g.save();
  g.globalAlpha *= alpha;
  // The heading rides in with the lanes, big, its cap top landing at y≈88 above every lane; then it shrinks in place
  // into the header.
  const big = sx(640, SKY_CAM.y + (88 + 40 * 0.7 - H / 2) / SKY_CAM.zoom);
  const head = sx(640, LANE_Y.bonk - 85);
  const tp = easeInOut(o.title);
  const size = lerp(40, 24, tp);
  T.drawLabel(g, 'TIME TO REACH $1 BILLION', 640, lerp(big.y, head.y, tp), size, 0.95 * flat, CREAM, 'center', 800);
  // The calendar: a guide every three months up to a year; in the drought, the months give way to two years.
  if (flat) {
    for (const [m, label] of [[3, '3 months'], [6, '6 months'], [9, '9 months'], [12, '1 year'], [24, '2 years']] as const) {
      const year = m % 12 === 0;
      const ga = m === 24 ? (o.twoYears ?? 0) : year ? 1 : (o.months ?? 1);
      if (ga <= 0.01) continue;
      const x = sx(LANE_X0 + m * MONTH * day, 0).x;
      const y0 = sx(0, LANE_Y.bonk - 46).y;
      const y1 = sx(0, LANE_Y.drought + 30).y;
      g.save();
      g.globalAlpha *= ga;
      g.strokeStyle = year ? T.withAlpha(CREAM, 0.55) : 'rgba(160, 170, 255, 0.22)';
      g.lineWidth = year ? 1.6 : 1;
      g.setLineDash([4, 7]);
      g.beginPath();
      g.moveTo(x, y0);
      g.lineTo(x, y1);
      g.stroke();
      g.setLineDash([]);
      T.drawLabel(g, label, x, y1 + 28, 24, year ? 0.95 : 0.75, year ? CREAM : T.CAPTION, 'center', 700);
      g.restore();
    }
  }
  for (const r of rows) {
    const f = fill[r.key];
    const a = sx(LANE_X0, r.y);
    const tip = sx(LANE_X0 + r.days * day * clamp(f), r.y);
    g.save();
    // A lane rising out of the top of the frame on a camera move fades first, clear of the series mark.
    g.globalAlpha *= rowA * clamp((a.y - 60) / 50);
    g.strokeStyle = 'rgba(140, 150, 255, 0.22)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(W + 40, a.y);
    g.stroke();
    if (f > 0) {
      T.drawGlow(g, r.color, tip.x, tip.y, 30, 0.6 * (r.key === 'bome' ? 1 - (o.glint ?? 0) : 1));
      const lg = g.createLinearGradient(a.x, 0, Math.max(a.x + 1, tip.x), 0);
      lg.addColorStop(0, T.withAlpha(r.color, 0.25));
      lg.addColorStop(1, r.color);
      g.strokeStyle = lg;
      g.lineWidth = 9;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(a.x, a.y);
      g.lineTo(Math.max(a.x + 0.5, tip.x), a.y);
      g.stroke();
    }
    // Each coin rides the front of its own run, wearing its loop: it turns as many times faster than BONK's half a turn
    // a second as the coin reached $1B faster; past BLUR_REV turns a second it is a blur.
    const onScreen = a.y > -80 && a.y < H + 80;
    const moving = f > 0 && f < 1;
    const x = tip.x - RIDER * 0.18;
    const feet = tip.y - 5 + (moving ? -Math.abs(Math.sin(t * 14)) * 4 : 0);
    const rp = onScreen ? (o.rings?.[r.key] ?? 0) : 0;
    const rev = (0.5 * story.rush.bonkDays) / r.days;
    const ring: MiniRing | null =
      rp > 0.01 ? { ...scaleRing(riderRing(r.kind, x, feet, RIDER), easeBack(rp)), phase: r.key === 'bonk' ? skyLoopPhase(t) : TAU * rev * t, blur: rev > BLUR_REV, alpha: clamp(rp * 3) } : null;
    if (ring) drawMiniRing(g, ring, false);
    if (onScreen) {
      // The rider fades through its own layer, as one piece: some characters' paint sets its own alpha.
      const inherited = g.globalAlpha;
      g.save();
      g.globalAlpha = 1;
      T.drawHero(g, r.kind, x, feet, RIDER, {
        lit: 1,
        light: { x: tip.x + 200, y: tip.y - 200 },
        shadow: false,
        lean: moving ? 0.12 : 0,
        mood: moving ? 'shock' : 'happy',
        look: { x: tip.x + 300, y: tip.y - 20 },
        alpha: inherited,
      });
      g.restore();
    }
    if (ring) drawMiniRing(g, ring, true);
    if (f >= 1) {
      const fa = easeOut(clamp((f - 1) * 4)) * (r.key === 'bome' ? 1 : (o.counts ?? 1));
      T.drawLabel(g, `${r.label} ${r.label === 1 ? 'day' : 'days'}`, tip.x + DAY_LABEL_DX, tip.y - 12, 26, fa, T.CAPTION, 'left', 800);
    }
    g.restore();
  }
  // The coin's lane, under BOME's, there only once the camera has dived in: both start on one dotted line, so its
  // stub reads against BOME's bar on the same scale. Square ends keep the stub exactly as long as three hours are; the
  // coin rides above its end (race), and its label sits clear of the coin's loop.
  const tick = o.tick ?? 0;
  if (tick > 0.01) {
    const top = sx(LANE_X0, LANE_Y.bome);
    const bottom = sx(LANE_X0, TRUMP_LANE_Y);
    g.save();
    g.globalAlpha *= tick;
    g.strokeStyle = T.withAlpha(T.CAPTION, 0.55);
    g.lineWidth = 2.5;
    g.lineCap = 'round';
    g.setLineDash([1, 6]);
    g.beginPath();
    g.moveTo(top.x, top.y - 16);
    g.lineTo(bottom.x, bottom.y + 14);
    g.stroke();
    g.restore();
  }
  if (fill.trump > 0) {
    const f = fill.trump;
    const a = sx(LANE_X0, TRUMP_LANE_Y);
    const tip = sx(LANE_X0 + (story.rush.trumpHours / 24) * day * clamp(f), TRUMP_LANE_Y);
    T.drawGlow(g, T.GOLD, tip.x, tip.y, 24, 0.6);
    g.strokeStyle = COIN_LANE;
    g.lineWidth = 6;
    g.lineCap = 'butt';
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(Math.max(a.x + 0.5, tip.x), a.y);
    g.stroke();
    if (f >= 1) T.drawLabel(g, 'under 3 hours', tip.x + 66, tip.y - 12, 32, easeOut(clamp((f - 1) * 4)) * (o.hours ?? 1), CREAM, 'left', 800);
  }
  // The next $1B memecoin: an empty lane whose clock is still running; its day count rides the front of the run.
  if (fill.drought > 0) {
    const a = sx(LANE_X0, LANE_Y.drought);
    const tip = sx(LANE_X0 + story.droughtDays * day * fill.drought, LANE_Y.drought);
    g.strokeStyle = 'rgba(255, 225, 160, 0.7)';
    g.lineWidth = 3;
    g.setLineDash([6, 9]);
    g.lineDashOffset = -t * 30;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(tip.x, a.y);
    g.stroke();
    g.setLineDash([]);
    T.drawGlow(g, T.LIGHT, tip.x, tip.y, 40, 0.6);
    const la = easeOut(clamp(fill.drought * 6));
    // Nobody to ride it: a dashed outline where a rider would stand.
    T.drawGhost(g, a.x - 6, a.y - 25, 22, la * 0.9, t, T.GOLD_HI);
    T.drawLabel(g, '?', a.x - 6, a.y - 15, 28, la, T.GOLD_HI, 'center', 800);
    // The caption says what the lane means; the lane says only since when, in cream, a step back.
    T.drawLabel(g, `since ${plan.newestDay}`, a.x + 34, a.y - 30, 24, la * 0.7, T.CAPTION, 'left', 800);
    // The count rides just behind the run's front, so the front itself shows where the run stops.
    const days = `${Math.round(story.droughtDays * fill.drought)} days`;
    setFont(g, 24, 800, 1.5);
    const w = g.measureText(days).width + 24 * 1.3;
    T.drawTag(g, days, Math.max(tip.x - w / 2, a.x + 120), tip.y + 1, la, T.CAPTION, 24);
  }
  g.restore();
}

/**
 * The race's camera at second t: up off the stage to the lanes; the dive into BOME's stub, which starts fast (the
 * stars streak) and eases into 100×; back out as the gold coin rises away; and a whip-tilt down to the stage.
 */
function raceCam(t: number): T.Cam {
  const tUp = S.faster;
  const tDive = at('president');
  const tTrump = said('president', 'A billion');
  const tOut = said('president', 'It kept');
  if (t >= tOut + RISE) return T.camLerp(SKY_CAM, TOP_CAM, easeOut(prog(t, tOut + RISE, tOut + RISE + WHIP)));
  if (t >= tOut) return camDive(SKY_CAM, DIVE_CAM, 1 - easeInOut(prog(t, tOut, tOut + RISE)));
  if (t >= tDive) return camDive(SKY_CAM, DIVE_CAM, easeOut(prog(t, tDive, Math.min(tTrump - 0.2, tDive + DIVE_S))));
  return T.camLerp(LOOP_CAM, SKY_CAM, easeInOut(prog(t, tUp, tUp + 1.4)));
}

/** Donald Trump's scale with the camera all the way in (about 186 px tall). */
const TRUMP_S = 0.62;

/**
 * Donald Trump pops up as his name is said, beside his coin's lane, his raised hand under the coin that waits at its
 * start; on "A billion in under three hours" it leaves his hand. He stands in the lanes' world, so the pull-back
 * shrinks him away with them.
 */
function drawTrump(g: G, t: number, cam: T.Cam): void {
  const named = said('president', 'Donald Trump');
  const pop = prog(t, named - 0.05, named + 0.35);
  if (pop <= 0) return;
  const start = T.toScreen(DIVE_CAM, { x: LANE_X0, y: TRUMP_LANE_Y });
  const r = (RIDER * 50) / 104;
  const hand = { x: start.x - 0.3 * r, y: start.y - 44 + 0.9 * r };
  const feet = T.toScreen(cam, toWorld(DIVE_CAM, { x: hand.x - 78 * TRUMP_S, y: hand.y + 206 * TRUMP_S }));
  const s = TRUMP_S * (cam.zoom / DIVE) * easeBack(pop);
  if (s < 0.01) return;
  T.drawLightGlow(g, feet.x + 20 * s, feet.y - 160 * s, 200 * s, 0.4);
  drawPerson(g, 'trump', feet.x, feet.y, s, { raise: true });
}

/** A cubic Bézier through four screen points. */
function bezier(p: readonly Pt[], u: number): Pt {
  const v = 1 - u;
  const k = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u];
  return { x: k.reduce((s, w, i) => s + w * p[i].x, 0), y: k.reduce((s, w, i) => s + w * p[i].y, 0) };
}

/** S5 and S6, first half: up to the sky, the lanes, the dive into BOME's stub, and the gold coin rising away. */
function race(g: G, plan: Plan, t: number): void {
  const tUp = S.faster;
  const tBonk = said('faster', 'The dog with');
  const tWif = said('faster', 'The dog in');
  const tBome = said('faster', 'A book');
  const tDive = at('president');
  const tTrump = said('president', 'A billion');
  const tOut = said('president', 'It kept');
  const tWhip = tOut + RISE;
  const tDrop = tWhip + WHIP;
  const tLand = tOut + LAND;
  const cam = raceCam(t);
  const trumpLen = (plan.story.rush.trumpHours / 24) * DAY;
  const run = (t0: number, t1: number, ease: (p: number) => number) => ease(prog(t, t0, t1)) + (t > t1 ? prog(t, t1, t1 + 0.3) : 0);
  const fill: Fill = {
    bonk: run(tBonk + 0.3, tBonk + 2.0, easeInOut),
    wif: run(tWif + 0.15, tWif + 0.9, easeInOut),
    bome: run(tBome + 0.1, tBome + 0.35, easeOut),
    trump: run(tTrump, tTrump + 0.22, easeOut),
    drought: 0,
  };
  // Below the sky: the stage we left, then the stage the coin drops to. The loop leaves the dog as the camera tilts up:
  // its back stays behind the dog while the dog is still there to hide it.
  const sky = skyA(cam);
  const stage = t < tUp + 1.4 ? 'loop' : t >= tOut && sky < 0.999 ? 'top' : null;
  const fly = skyLoop(plan, t);
  const flyBehindDog = fly !== null && stageFg(plan, t, cam) > 0.01;
  if (stage === 'loop') attention(g, plan, t, cam, fly && flyBehindDog ? loopInWorld(flyingLoop(fly), cam) : null);
  else if (stage === 'top') top(g, plan, t, cam);
  // The first half second of the dive streaks the stars out from where it aims; the pull-back under the rising coin
  // streaks them half as long, so the coin's own trail leads; the tilts barely streak them, and the whip down hides
  // them while it is fastest.
  const whip = t >= tWhip && t < tDrop ? 1 - prog(t, tWhip, tDrop) : 0;
  const streakK = t < tDive || whip > 0 ? PAN_STREAK : t < tDive + 0.5 ? lerp(2.4, 1, prog(t, tDive, tDive + 0.5)) : t >= tOut && t < tWhip ? 0.5 : 1;
  drawSky(g, cam, raceCam(t - 1 / 30), t, stage ? sky : 1, streakK, 1 - whip);
  const coinIn = t < tOut ? easeOut(prog(cam.zoom, 30, 70)) : 1;
  const glint = t < tOut ? easeOut(prog(t, tDive - 0.5, tDive - 0.2)) * (1 - coinIn) : 0;
  const leaving = 1 - prog(t, tOut, tOut + 0.2);
  if (fly && !flyBehindDog) drawSkyLoop(g, fly, false);
  lanes(g, plan, t, cam, fill, easeOut(prog(t, tUp + 0.6, tUp + 1.4)) * (1 - prog(t, tWhip, tWhip + 0.15)), {
    title: prog(t, tBonk - 0.2, tBonk + 0.5),
    counts: 1 - prog(t, tDive - 0.35, tDive + 0.05),
    glint,
    hours: leaving,
    rings: { bonk: t >= FLY_END ? 1 : 0, wif: prog(t, tWif, tWif + 0.35), bome: prog(t, tBome, tBome + 0.35) },
    tick: easeOut(prog(t, tTrump - 0.35, tTrump - 0.05)) * leaving,
  });
  if (fly) drawSkyLoop(g, fly, true);
  // How deep the camera is: a badge beside the end of BOME's bar and its day count.
  const za = (cam.zoom > 3 ? clamp((Math.log(cam.zoom) - Math.log(3)) / Math.log(4)) : 0) * leaving;
  if (za > 0.01) {
    const end = T.toScreen(cam, { x: LANE_X0 + plan.story.rush.bomeDays * DAY, y: LANE_Y.bome });
    setFont(g, 26, 800, 0);
    const count = g.measureText(`${plan.story.calendarDays.bome} days`).width;
    const label = `${Math.round(cam.zoom)}× zoom`;
    setFont(g, 26, 800, 1.5);
    const w = g.measureText(label).width + 26 * 1.3;
    T.drawTag(g, label, end.x + DAY_LABEL_DX + count + 24 + w / 2, end.y - 21, za, CREAM, 26);
  }

  if (t < tDive - 0.5 || t >= tLand) return;
  const size = RIDER + (COIN_RIDER - RIDER) * easeBack(prog(t, tTrump, tTrump + 0.35));
  /** Half of the coin's loop: a blur, since it reached $1B in under three hours. */
  const coinRing = (p: Pt, sz: number, k: number, a: number, front: boolean) =>
    drawMiniRing(g, { ...scaleRing(riderRing('coin', p.x, p.y, sz), k), phase: 0, blur: true, alpha: a }, front);
  if (t < tOut) {
    // The gold coin rides its hairline (under three hours). Before it can be seen, a gold glint marks where it waits,
    // just under the book's lane, so the dive aims at a light.
    const tip = T.toScreen(cam, { x: LANE_X0 + trumpLen * clamp(fill.trump), y: TRUMP_LANE_Y });
    if (glint > 0.01) {
      const gx = tip.x;
      const gy = tip.y + 14 / cam.zoom;
      const ping = (((t - tDive + 0.5) / 0.8) % 1 + 1) % 1;
      T.drawGlow(g, T.GOLD, gx, gy, 48, 0.95 * glint);
      g.save();
      g.strokeStyle = T.withAlpha(T.GOLD_HI, 0.9 * glint * (1 - ping));
      g.lineWidth = 2;
      g.beginPath();
      g.arc(gx, gy, 8 + 30 * easeOut(ping), 0, TAU);
      g.stroke();
      g.restore();
      T.drawSparkle(g, gx, gy, 18 * (0.82 + 0.18 * Math.sin((t - tDive) * 9)), glint, '#fff6cf');
    }
    // It rides above the end of its stub, its centre 44 px over the lane, so the whole stub shows under it.
    const p = { x: tip.x, y: tip.y - 44 + (size * 51) / 104 };
    drawTrump(g, t, cam);
    // "Under three hours": the coin pops up to full size inside a ring of light, wearing its loop.
    const rp = prog(t, tTrump, tTrump + 0.5);
    if (rp > 0 && rp < 1) {
      const cx = p.x;
      const cy = p.y - size * 0.5;
      const r = 90 * easeOut(rp);
      const a = (1 - rp) ** 1.4;
      T.drawGlow(g, T.GOLD, cx, cy, 80, 0.55 * a);
      g.save();
      g.strokeStyle = T.withAlpha(T.GOLD_HI, 0.95 * a);
      g.lineWidth = 2;
      g.beginPath();
      g.arc(cx, cy, r, 0, TAU);
      g.stroke();
      g.lineCap = 'round';
      g.lineWidth = 2.5;
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * TAU + Math.PI / 8;
        g.beginPath();
        g.moveTo(cx + Math.cos(ang) * (r + 7), cy + Math.sin(ang) * (r + 7));
        g.lineTo(cx + Math.cos(ang) * (r + 7 + 14 * (1 - rp)), cy + Math.sin(ang) * (r + 7 + 14 * (1 - rp)));
        g.stroke();
      }
      g.restore();
    }
    const moving = fill.trump > 0 && fill.trump < 1;
    const pop = prog(t, tTrump, tTrump + 0.35);
    coinRing(p, size, easeBack(pop), clamp(pop * 3) * coinIn, false);
    T.drawHero(g, 'coin', p.x, p.y, size, { lit: 1, mood: 'happy', shadow: false, lean: moving ? 0.12 : 0, light: { x: p.x + 100, y: p.y - 100 }, alpha: coinIn, look: { x: p.x + 300, y: p.y - 20 } });
    coinRing(p, size, easeBack(pop), clamp(pop * 3) * coinIn, true);
    return;
  }
  if (t < tWhip) {
    // "It kept going": up and over, off its lane and out of the top right, a streak of gold behind it.
    drawTrump(g, t, cam);
    const s0 = T.toScreen(DIVE_CAM, { x: LANE_X0 + trumpLen, y: TRUMP_LANE_Y });
    const P0 = { x: s0.x, y: s0.y - 44 + (COIN_RIDER * 51) / 104 };
    const path = [P0, { x: P0.x + 330, y: P0.y + 6 }, { x: 1070, y: 300 }, { x: 1310, y: -190 }];
    const rp = prog(t, tOut, tWhip);
    const u = rp ** 1.7;
    const sz = lerp(COIN_RIDER, 88, rp);
    const p = bezier(path, u);
    const pts: Pt[] = [];
    for (let k = 0; k < 16; k++) {
      const q = bezier(path, Math.max(0, u - k * 0.028));
      pts.push({ x: q.x, y: q.y - sz * 0.5 });
    }
    streak(g, pts, sz * 0.42, T.GOLD, 1);
    streak(g, pts.slice(0, 9), sz * 0.16, T.LIGHT_HOT, 0.9);
    const ahead = bezier(path, Math.min(1, u + 0.05));
    coinRing(p, sz, 1, leaving, false);
    T.drawHero(g, 'coin', p.x, p.y, sz, { lit: 1, mood: 'happy', shadow: false, lean: 0.2 + 0.3 * rp, light: { x: p.x + 100, y: p.y - 100 }, look: { x: ahead.x + (ahead.x - p.x) * 6, y: ahead.y + (ahead.y - p.y) * 6 - 40 } });
    coinRing(p, sz, 1, leaving, true);
    return;
  }
  if (t < tDrop) return;
  // After the whip, it drops into the stage's spotlight.
  const wy = (q: number) => lerp(FLOOR - 860, FLOOR, q);
  const q = prog(t, tDrop, tLand) ** 2;
  const sz = 64 * cam.zoom;
  const p = T.toScreen(cam, { x: 640, y: wy(q) });
  const pts: Pt[] = [];
  for (let k = 0; k < 14; k++) pts.push(T.toScreen(cam, { x: 640, y: wy(Math.max(0, q - k * 0.035)) - 32 }));
  streak(g, pts, sz * 0.42, T.GOLD, 1);
  streak(g, pts.slice(0, 8), sz * 0.16, T.LIGHT_HOT, 0.9);
  T.drawHero(g, 'coin', p.x, p.y, sz, { lit: 1, mood: 'happy', shadow: false, light: { x: p.x + 100, y: p.y - 100 }, look: { x: p.x, y: p.y + 300 } });
}

/** The coin's loop: fast at the peak, slowing as the light leaves, then turning back so the down arrow crosses the front. */
function coinLoopPhase(t: number, tLand: number, tMove: number, tBack: number): number {
  const fast = 3.2;
  const slow = 0.5;
  const back = 2.4;
  const turn = 0.35;
  const spun = (t: number) => {
    let s = fast * clamp(t - tLand, 0, tMove - tLand);
    if (t > tMove) {
      const u = Math.min(t, tBack) - tMove;
      s += fast * u - ((fast - slow) * u * u) / (2 * (tBack - tMove));
    }
    if (t > tBack) {
      const v = Math.min(t - tBack, turn);
      s += slow * v - ((slow + back) * v * v) / (2 * turn) - back * Math.max(0, t - tBack - turn);
    }
    return s;
  };
  // As it starts to turn back, the price's sign is just past the front, so the down arrow comes back across it.
  return Math.PI / 2 + 0.3 - spun(tBack) + spun(t);
}

/**
 * S6, second half, and S7: the gold coin drops into the spotlight and swells to its peak; the crowd turns to a
 * newcomer, the spotlight follows it, and the loop runs backwards while the coin deflates inside it.
 */
function top(g: G, plan: Plan, t: number, camOverride?: T.Cam): void {
  const tOut = said('president', 'It kept');
  const tLand = tOut + LAND;
  const tDrop = tLand - DROP;
  const tGrow = Math.max(said('president', 'to nearly'), tLand + 0.12);
  const tOld = at('fall');
  const tMove = said('fall', 'The spotlight');
  const tBack = said('fall', 'and the loop');
  const grow = easeOut(prog(t, tGrow, tGrow + 1.3));
  // "and the loop ran backwards": it deflates to its size today within a second and holds it there.
  const deflate = easeOut(prog(t, tBack + 0.08, tBack + 0.98));
  // The coin's size before it deflates: the loop keeps this size (frozen at its peak) while the coin shrinks inside it.
  const peak = lerp(64, plan.trumpPeakSize, grow);
  const size = lerp(peak, plan.trumpNowSize, deflate);
  const landed = t >= tLand;
  // "The spotlight moved on": the beam swings right and settles on the newcomer a second later; the coin is left in
  // the dark.
  const moved = easeInOut(prog(t, tMove + 0.1, tMove + 1.15));
  const beamX = lerp(640, NEWCOMER.x, moved);
  const tFound = tMove + 1.15;
  // As the beam leaves, the coin goes unlit within half a second; then, while the newcomer lights up, it drains on into
  // the dark, so the small lit newcomer is the brightest thing in the frame.
  const onCoin = 1 - easeInOut(prog(t, tMove + 0.1, tMove + 0.6));
  const coinLit = lerp(0.3 + 0.7 * onCoin, COIN_DARK, easeInOut(prog(t, tMove + 0.6, tFound)));
  // The stage's spotlight clicks on during the whip, so the coin drops into a waiting light.
  const beamPower = T.switchOn(t, tDrop - 0.12) * (landed ? 1 : 0.75) * (1 - 0.15 * moved);
  const tNew = said('fall', 'Melania');
  const newA = easeOut(prog(t, tNew - 0.15, tNew + 0.45));
  const newLit = easeOut(prog(t, tMove + 0.6, tFound));
  // On "jokes get old" a few eyes drift off anywhere else; on "Melania launched one too" most go to the newcomer.
  const toNew = (c: T.Creature) => hash(c.seed * 9) < 0.7;
  const away = (c: T.Creature) =>
    toNew(c) ? clamp((t - tNew - 0.1 - hash(c.seed) * 0.9) / 0.5) : clamp((t - tOld - 0.2 - hash(c.seed) * 1.8) / 0.6);
  const awayPt = (c: T.Creature): Pt => (toNew(c) ? NEW_FACE : { x: c.x + (hash(c.seed * 9) - 0.5) * 2600, y: -300 + hash(c.seed * 4) * 300 });
  const face = T.faceOf(640, size);
  const falling: Pt = { x: 640, y: Math.min(FLOOR - 60, lerp(FLOOR - 860, FLOOR, prog(t, tDrop, tLand) ** 2)) };
  const gazeIn = (c: T.Creature) => clamp((t - tGrow - (Math.abs(c.x - 640) / 640) * 0.7) / 0.4);
  const squash = landed ? 1 - 0.22 * Math.sin(clamp((t - tLand) / 0.3) * Math.PI) * (1 - grow) : 1;
  const shake = landed && t < tLand + 0.35 ? Math.sin((t - tLand) * 90) * 5 * (1 - (t - tLand) / 0.35) : 0;
  const cam = camOverride ?? { x: 640, y: lerp(TOP_CAM.y, PEAK_CAM.y, grow) + shake, zoom: lerp(TOP_CAM.zoom, PEAK_CAM.zoom, grow) };
  // The newcomer watches the king until the light finds it, then looks up into the light.
  const lightTop: Pt = { x: NEWCOMER.x + 70, y: -260 };
  const newLook: Pt = { x: lerp(640, lightTop.x, newLit), y: lerp(face.y, lightTop.y, newLit) };
  const ringFade = 1 - prog(t, tBack + 1.4, tBack + 2.2);
  // The ring steps back to 70% as the spotlight leaves, and holds there until it turns coral.
  const ringHold = 1 - 0.3 * easeInOut(prog(t, tMove + 0.1, tMove + 0.6)) * (1 - easeInOut(prog(t, tBack, tBack + 0.3)));
  const loop: Loop = {
    ...ringFor(peak, 50),
    phase: coinLoopPhase(t, tLand, tMove, tBack),
    alpha: grow * ringFade * ringHold,
    drawn: 1,
    pop: grow,
    back: easeInOut(prog(t, tBack, tBack + 0.3)),
    flip: easeInOut(prog(t, tBack, tBack + 0.25)),
    down: easeInOut(prog(t, tBack, tBack + 0.25)),
    zoom: cam.zoom,
  };
  const coinPose: T.Pose = { lit: coinLit, light: onCoin > 0.05 ? { x: 710, y: -200 } : null, mood: deflate > 0.25 ? 'worried' : grow > 0.25 ? 'happy' : 'shock', squash, look: moved > 0 ? { x: lerp(640, NEW_FACE.x, moved), y: lerp(300, NEW_FACE.y, moved) } : { x: 640, y: 300 } };
  // Deflated under a 40 px radius on screen, the coin is smaller than the ring's front and its signs,
  // so it comes in front of them, ringed in the night's ink against the far row, its brows steeper: its worried face is
  // the end of its story. It crosses over while its radius falls from 46 to 36 px, about three frames of its deflation.
  const coinR = (size / 104) * 50 * cam.zoom;
  const small = landed ? clamp((46 - coinR) / 10) : 0;
  T.drawStage(g, plan.loopCrowd, t, {
    cam,
    ambient: 0.3 + 0.45 * beamPower * (1 - 0.6 * moved),
    look: (c) => {
      if (!landed) return falling;
      const a = away(c);
      const p = awayPt(c);
      return { x: lerp(face.x, p.x, a), y: lerp(face.y, p.y, a) };
    },
    light: { x: beamX, y: 0 },
    power: beamPower,
    eyes: (c) => (toNew(c) ? 1 : 1 - clamp((t - tMove - 0.3 - hash(c.seed * 2) * 1.8) / 0.4) * 0.9),
    beams: beamPower > 0 ? [T.beamAt(beamX, lerp(240 * (0.6 + 0.4 * grow), 64, moved), beamPower)] : [],
    heroes: landed ? [{ kind: 'coin', x: 640, size, pose: coinPose }] : [],
    back: (g) => {
      // WIF's peak beside it, for scale, while the gold coin is at its biggest. Its label is drawn over the light, as
      // every reference label is, except under the drought's sky, which fades in over this picture.
      const ga = grow * (1 - prog(t, tOld, tOld + 0.6));
      if (ga > 0.01) {
        refRing(g, 1060, FLOOR - plan.wifR, plan.wifR, ga, t, cam.zoom);
        const label = () => T.drawLabel(g, 'the dog in the hat, at its peak', 1060, FLOOR - plan.wifR * 2 - 18, px(cam, 24), ga * 0.95, T.CAPTION, 'center', 700);
        if (camOverride) label();
        else T.onHud(g, label);
      }
      // As the coin deflates its peak stays behind as a dashed ring, as the balloons' did.
      refRing(g, 640, FLOOR - plan.trumpPeakSize * (51 / 104), plan.trumpR, deflate * (1 - prog(t, S.drought + 0.3, S.drought + 0.9)), t, cam.zoom);
    },
    under: (g) => {
      // The crowd's gaze swings onto the coin as it swells, then breaks off one creature at a time, and most of it
      // gathers on the newcomer. Every head turns, but rays come only from the eyes in focus (the back and near rows,
      // as in the loop), and only the near row's rays to the newcomer are drawn: the back row's eyes sit on the
      // newcomer's own eye line, and their rays would lie along the horizon.
      const rays: Ray[] = [];
      for (const c of plan.loopCrowd) {
        if (c.row === 0) continue;
        const w = 1;
        const width = c.row === 2 ? 2.4 : 2;
        const eye = T.eyesOf(c);
        const a = gazeIn(c) * (1 - away(c));
        if (a > 0.01) rays.push({ from: eye, to: face, a: a * w, width });
        const near = T.toScreen(cam, eye).y > 540;
        const b = toNew(c) && near ? away(c) * newA : 0;
        if (b > 0.01) rays.push({ from: eye, to: NEW_FACE, a: b * w, width: width * 1.2 });
      }
      drawRays(g, rays);
      drawLoop(g, loop, false);
    },
    mid: (g) => {
      if (landed && t < tLand + 0.9) {
        const u = (t - tLand) / 0.9;
        g.save();
        g.strokeStyle = `rgba(255, 220, 150, ${0.55 * (1 - u)})`;
        g.lineWidth = 3;
        g.beginPath();
        g.ellipse(640, FLOOR, 60 + u * 440, 10 + u * 52, 0, 0, Math.PI * 2);
        g.stroke();
        g.restore();
        T.drawGlow(g, T.GOLD, 640, FLOOR - 30, 280 * (1 - u * 0.5), 0.9 * (1 - u));
      }
      const la = grow * (1 - prog(t, tOld, tOld + 0.5));
      if (la > 0.01) T.drawLabel(g, `${fmtUsd(plan.story.trumpPeak)} at its peak`, 640, FLOOR - size * 1.02 - 26, 40, la, T.GOLD_HI);
      drawNewcomer(g, newA, newLit, prog(t, tFound, tFound + 0.25), newLook, cam.zoom);
      // Its ticker, like every coin's, on the HUD so the near row never covers it.
      if (newA > 0.01) T.onHud(g, () => T.drawTag(g, 'MELANIA', NEWCOMER.x, NEWCOMER.y + px(cam, 24), newA, CREAM, px(cam, 19)));
      // At its size today the kit's worried brows are under a pixel wide: these keep them at least 2 px, so the face
      // reads. Once the coin comes in front of the ring, its brows come with it.
      if (landed && deflate > 0.25 && small < 0.5) coinBrows(g, 640, size, coinLit, cam.zoom, small);
      for (const f of plan.outSparks) T.drawSpark(g, f, t, SPARK);
      // Solana's DEX volume: it docks left of the ring (screen x 90–372, y 297–387) as the coin goes dark,
      // the whole panel at once, its arrow in the backward loop's coral, so the month's fall is never read without its
      // unit. It holds at full strength into the drought's tilt and is gone before the lanes come down.
      const da = easeOut(prog(t, tMove + 0.4, tMove + 0.6)) * (1 - prog(t, S.drought + 0.28, S.drought + 0.73));
      if (da > 0.01) {
        const dex = () => {
          const at = (sx: number, sy: number) => toWorld(PEAK_CAM, { x: sx, y: sy });
          const usd = (v: number) => `$${(v / 1e9).toFixed(1)}B`;
          const head = at(90, 314);
          T.drawLabel(g, 'SOLANA DEX TRADING', head.x, head.y, px(cam, 24), da, CREAM, 'left', 800);
          const nums = at(90, 352);
          let x = nums.x;
          x += T.drawLabel(g, usd(DEX_VOLUME.fromUsd), x, nums.y, px(cam, 30), da, CREAM, 'left', 800);
          x += T.drawLabel(g, ' → ', x, nums.y, px(cam, 30), da, LOOP_BACK, 'left', 800);
          x += T.drawLabel(g, usd(DEX_VOLUME.toUsd), x, nums.y, px(cam, 30), da, CREAM, 'left', 800);
          T.drawLabel(g, ' a day', x, nums.y, px(cam, 24), da * 0.75, CREAM, 'left', 700);
          // Both days are in one year: it's said once.
          const from = fmtDate(DEX_VOLUME.fromDay);
          const sameYear = DEX_VOLUME.fromDay.slice(0, 4) === DEX_VOLUME.toDay.slice(0, 4);
          const dates = at(90, 382);
          T.drawLabel(g, `${sameYear ? from.slice(0, from.lastIndexOf(',')) : from} → ${fmtDate(DEX_VOLUME.toDay)}`, dates.x, dates.y, px(cam, 24), da * 0.85, T.CAPTION, 'left', 700);
        };
        // At the screen's left edge, so on the HUD over the vignette; but in place under the drought's sky, which
        // fades in over this picture.
        if (camOverride) dex();
        else T.onHud(g, dex);
      }
    },
    front: (g) => {
      drawLoop(g, loop, true);
      if (small > 0.01) {
        inkRing(g, 640, FLOOR - size * (51 / 104), (size / 104) * 50, cam.zoom, small);
        T.drawHero(g, 'coin', 640, FLOOR, size, { ...coinPose, shadow: false, alpha: small });
        if (small >= 0.5) coinBrows(g, 640, size, coinLit, cam.zoom, small);
      }
    },
  });
}

/**
 * S8: back up to the lanes; the fifth lane is empty, and its clock runs on past BONK's year. Then the day scale eases
 * down (the ruler slides in) so the whole run fits, twice the length of BONK's, while the clock keeps moving; the
 * months give way to a two-year mark, and the run stops just short of it.
 */
function drought(g: G, plan: Plan, t: number): void {
  const story = plan.story;
  const tUp = S.drought;
  const camAt = (t: number) => T.camLerp(PEAK_CAM, SKY_CAM, easeInOut(prog(t, tUp, tUp + 1.3)));
  const cam = camAt(t);
  const sky = skyA(cam);
  if (sky < 0.999) top(g, plan, t, cam);
  drawSky(g, cam, camAt(t - 1 / 30), t, sky < 0.999 ? sky : 1, PAN_STREAK);
  // The run's front moves on screen along one easing; the day count is wherever that is on the scale of the moment.
  const t0 = at('drought') + 0.3;
  const tFit = said('drought', 'no new') + 0.88;
  const tFitted = tFit + 1.6;
  const end = LANE_X0 + story.droughtDays * DROUGHT_DAY;
  const day = lerp(DAY, DROUGHT_DAY, easeInOut(prog(t, tFit, tFitted)));
  const x = LANE_X0 + (end - LANE_X0) * (1 - (1 - prog(t, t0, tFitted)) ** 2.2);
  const days = (x - LANE_X0) / day;
  const dim = easeOut(prog(t, at('drought') + 0.2, at('drought') + 0.8));
  lanes(g, plan, t, cam, { bonk: 2, wif: 2, bome: 2, trump: 0, drought: days / story.droughtDays }, easeOut(prog(t, tUp + 0.5, tUp + 1.3)), {
    title: 1,
    dim,
    day,
    months: 1 - prog(t, tFit, tFit + 0.8),
    twoYears: easeOut(prog(t, tFitted - 0.6, tFitted)),
    rings: { bonk: 1, wif: 1, bome: 1 },
  });
}

/** The peak shot's framing, where today's scene opens, and the push in on today's two. */
const TODAY_OPEN: T.Cam = { x: 700, y: 400, zoom: 0.93 };
const TODAY_CLOSE: T.Cam = { x: 712, y: 452, zoom: 1.36 };
/** On "take turns wearing the crown", a second push of 1.6× about a screen point, so the hop and the tie can be read. */
const TODAY_PUSH = { at: { x: 530, y: 600 }, by: 1.6, dur: 0.75 } as const;
/** Where the peak's label settles on screen, inside the ring, as the second push carries the ring past it. */
const GHOST_LABEL: Pt = { x: 724, y: 257 };

/**
 * A value pill under one of today's two, in T.drawTag's shape and type. `wear` 0..1 is how much that one wears the
 * crown: its text and edge in the light's gold while it does, otherwise in cream at 60%.
 */
function valuePill(g: G, s: string, x: number, y: number, alpha: number, wear: number, size: number): void {
  if (alpha <= 0.01) return;
  g.save();
  g.globalAlpha *= alpha;
  setFont(g, size, 800, 1.5);
  const w = g.measureText(s).width + size * 1.3;
  const h = size * 1.75;
  g.fillStyle = 'rgba(10, 10, 32, 0.72)';
  g.beginPath();
  g.roundRect(x - w / 2, y - h / 2, w, h, h / 2);
  g.fill();
  const a = lerp(0.6, 1, wear);
  g.strokeStyle = mixA(CREAM, GOLD_LIGHT, wear, 0.45 * a);
  g.lineWidth = 1;
  g.stroke();
  g.fillStyle = mixA(CREAM, GOLD_LIGHT, wear, a);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(s, x + 0.75, y + 1);
  g.restore();
}

let todayAreas: Record<'penguin' | 'coin', number> | null = null;
/**
 * The penguin's and the coin's silhouette areas at one height, as the kit draws them (the penguin's flippers and feet
 * included), measured once by filling them on a canvas and counting pixels.
 */
function silhouetteArea(kind: 'penguin' | 'coin'): number {
  if (!todayAreas) {
    const K = 4;
    const c = makeCanvas(160 * K, 140 * K);
    const m = c.getContext('2d', { willReadFrequently: true })!;
    const area = (k: 'penguin' | 'coin') => {
      m.setTransform(1, 0, 0, 1, 0, 0);
      m.clearRect(0, 0, c.width, c.height);
      m.setTransform(K, 0, 0, K, 80 * K, 125 * K);
      T.drawHero(m, k, 0, 0, 104, { shadow: false });
      const d = m.getImageData(0, 0, c.width, c.height).data;
      let n = 0;
      for (let i = 3; i < d.length; i += 4) n += d[i] / 255;
      return n / (K * K);
    };
    todayAreas = { penguin: area('penguin'), coin: area('coin') };
  }
  return todayAreas[kind];
}

/** S9 to S11: today's two kings inside the ghost of the gold coin's peak; the crown made of eyes. */
function today(g: G, plan: Plan, t: number): void {
  const story = plan.story;
  const tIn = S.today;
  const tHop = said('today', 'take turns');
  const tEyes = at('eyes');
  const tYours = said('eyes', 'two of them');
  const king = story.today.kind;
  const v = (k: 'penguin' | 'coin') => (king === k ? story.today : story.rival);
  // One area scale with the peak shot: today's two are the size their market caps make them there, and the peak's
  // ghost is the size the coin was. The penguin's height makes its whole silhouette, flippers and all, the coin's area
  // times their values' ratio. The camera opens on that shot's framing, then pushes in twice: the zoom is visible as
  // the crowd and the floor grow with them.
  const size = plan.trumpNowSize;
  const sizes = { coin: size, penguin: size * Math.sqrt((v('penguin').usd / v('coin').usd) * (silhouetteArea('coin') / silhouetteArea('penguin'))) };
  const xs = { penguin: 540, coin: 720 } as const;
  const push0 = tIn + 0.55;
  const open = T.camLerp(TODAY_OPEN, TODAY_CLOSE, easeInOut(prog(t, push0, tIn + 2.3)));
  const push2 = easeInOut(prog(t, tHop, tHop + TODAY_PUSH.dur));
  const close = zoomAbout(open, TODAY_PUSH.at, TODAY_PUSH.by ** push2);
  // The crown hops between them, starting on today's king.
  const period = 1.15;
  const hopN = Math.max(0, Math.floor((t - tHop) / period));
  const hopU = t < tHop ? 0 : ((t - tHop) % period) / period;
  const order: ('penguin' | 'coin')[] = [king, king === 'penguin' ? 'coin' : 'penguin'];
  const from = order[hopN % 2];
  const to = order[(hopN + 1) % 2];
  const spot = (k: 'penguin' | 'coin') => T.crownSpot(k, xs[k], sizes[k]);
  const inHop = t >= tHop && hopU > 0.55;
  const hp = easeInOut(prog(hopU, 0.55, 1));
  const crownP: Pt = !inHop ? spot(from) : { x: lerp(spot(from).x, spot(to).x, hp), y: lerp(spot(from).y, spot(to).y, hp) - Math.sin(Math.PI * hp) * 46 };
  const wearer = !inHop ? from : hp > 0.5 ? to : from;
  // How much each one wears the crown, 0..1: it changes heads halfway through a hop (hopU 0.775), and their light and
  // their pills swap over the 0.2 s around that.
  const swap = t < tHop ? 0 : easeInOut(clamp((t - tHop - (hopN + 0.775) * period + 0.1) / 0.2));
  const wear = (k: 'penguin' | 'coin') => (k === from ? 1 - swap : swap);
  // "It's made of nothing but eyes": the crown rises and grows, and its gold gives way to the crowd's heads and eyes.
  const rise = easeInOut(prog(t, tEyes - 0.2, tEyes + 1.2));
  const crownAt: Pt = { x: lerp(crownP.x, 640, rise), y: lerp(crownP.y, 360, rise) };
  const crownW = lerp(size * 0.42, 380, rise);
  const eyesIn = prog(t, tEyes + 0.5, tEyes + 1.5);
  const turn = easeInOut(prog(t, tYours, tYours + 0.5));
  // Then a slow push in on the centre pair, the last to close.
  const push = easeInOut(prog(t, tYours, at('title')));
  const cam: T.Cam = T.camLerp(T.camLerp(close, { x: 640, y: 330, zoom: 1.0 }, rise), { x: 640, y: 255, zoom: 1.25 }, push);
  const fadeIn = prog(t, tIn, tIn + 0.6);
  const ghostA = 1 - prog(t, tEyes - 0.4, tEyes + 0.16);
  const dark = rise;
  // The wearer's light closes like an iris as the crown lifts off its head, in half a second, so no thread of it is
  // left crossing the crown on its way up; the wearer's light goes with it.
  const shut = easeInOut(prog(t, tEyes - 0.2, tEyes + 0.3));
  const ghost = { x: xs.coin, y: FLOOR - plan.trumpPeakSize * (51 / 104), r: plan.trumpR };
  // The crowd, drawn here row by row (drawStage's order) so the two nearest rows can fade: pushed in, they loom behind
  // today's two and their numbers, so they drop to 30% as the numbers arrive (and the near row goes out of focus on the
  // second push); the far row keeps its eyes.
  const look = (c: T.Creature): Pt => (hash(c.seed * 5) < 0.6 ? { x: c.x + (hash(c.seed * 9) - 0.5) * 2000, y: 100 } : crownAt);
  const crowdLight: Pt = { x: xs[wearer], y: 0 };
  const power = 0.6 * (1 - dark);
  const nearA = 1 - 0.7 * Math.max(push2, easeInOut(prog(t, push0 + 0.5, push0 + 1.2)));
  const row = (m: G, n: 0 | 1 | 2) => {
    for (const c of plan.crowd) {
      if (c.row !== n) continue;
      T.drawCreature(m, c, { at: look(c), light: crowdLight, power }, t, { eyes: (hash(c.seed * 7) < 0.45 ? 0 : 0.9) * (1 - dark), defocus: n === 2 ? push2 * (1 - rise) : 0 });
    }
  };

  T.drawStage(g, [], t, {
    cam,
    ambient: 0.35 * (1 - dark),
    look,
    light: crowdLight,
    power,
    beams: [T.beamAt(lerp(xs[from], xs[to], inHop ? hp : 0), 44, 0.8 * (1 - shut))],
    heroes: (['penguin', 'coin'] as const).map((k) => ({
      kind: k,
      x: xs[k],
      size: sizes[k],
      pose: { lit: (0.5 + 0.5 * wear(k) * (1 - shut)) * (1 - dark * 0.7), light: { x: xs[k] + 60, y: -200 }, look: crownAt, mood: 'calm' as const, blink: 1 - T.blinkOpen(t, k === 'coin' ? 11 : 23) },
    })),
    back: (g) => {
      // The gold coin at its peak: its dashed outline round today's coin, the same coin on the same scale.
      const a = ghostA * fadeIn;
      refRing(g, ghost.x, ghost.y, ghost.r, a, t, cam.zoom);
      // The label rides the ring through the first push; through the second it keeps its size and settles at a spot
      // pinned on screen, still inside the ring. It is drawn over the light, so the spotlight crossing it never turns
      // part of it gold: the old peak is a reference, not today's crown.
      const ride = T.toScreen(open, { x: ghost.x, y: ghost.y - ghost.r * 0.3 });
      const p = toWorld(cam, { x: lerp(ride.x, GHOST_LABEL.x, push2), y: lerp(ride.y, GHOST_LABEL.y, push2) });
      T.onHud(g, () => {
        T.drawLabel(g, 'the gold coin at its peak', p.x, p.y, px(cam, 24), a * 0.95, CREAM, 'center', 700);
        T.drawLabel(g, fmtUsd(story.trumpPeak), p.x, p.y + px(cam, 34), px(cam, 28), a * 0.95, CREAM, 'center', 800);
      });
      row(g, 0);
      faded(g, nearA, (m) => row(m, 1));
    },
    mid: (g) => faded(g, nearA, (m) => row(m, 2)),
    front: (g) => {
      // Neck and neck: one decimal, because today they round to the same million. On the floor under each; 19 px
      // through the first push, then they grow with the second. They are gone before the pull-back carries them
      // down into the caption. The crown's wearer's number is in the light's gold, the other's in cream.
      const ta = easeOut(prog(t, push0 + 0.7, push0 + 1.2)) * (1 - prog(t, tEyes - 0.2, tEyes + 0.25));
      const y = FLOOR + px(open, 30);
      valuePill(g, `${v('penguin').symbol} · ${fmtUsd(v('penguin').usd, 1)}`, xs.penguin - px(open, 26), y, ta, wear('penguin'), px(open, 19));
      valuePill(g, `${v('coin').symbol} · ${fmtUsd(v('coin').usd, 1)}`, xs.coin + px(open, 26), y, ta, wear('coin'), px(open, 19));
    },
  });

  // Over the stage: the dark, then the crown. Its gold fades as the heads pop in from the centre out; the dark deepens
  // to black, so the last pair is alone on black on "falls".
  T.veil(g, dark * 0.75 + 0.25 * prog(t, FALLS - 0.5, FALLS));
  T.withCam(g, cam, () => {
    T.drawCrown(g, crownAt.x, crownAt.y, crownW, { glow: 0.7, alpha: 1 - easeInOut(clamp(eyesIn / 0.4)) });
    if (t >= tEyes) drawCrownOfEyes(g, crownAt, crownW, t, eyesIn, turn, cam);
  });
}

// --- The crown made of eyes ----------------------------------------------------------------------------------------------
//
// "It's made of nothing but eyes": the crown's gold gives way to the crowd itself, over a hundred of the audience's
// navy heads packed inside its silhouette (its points, ball tips and band), each with a lit pair of eyes, under a warm
// gold rim on the outer edge and along the band. They
// turn to the viewer on "two of them are yours"; before "Every king falls" they dim from the outside in, heads and eyes
// together, until only the centre pair is left; it shuts on "falls" with a 150 ms lid.

/**
 * The crown's silhouette in the kit's crown units (27 wide, base centre at 0, 0), the kit crown's own: its points, the
 * three balls on their tips and the band under them, so the crown of eyes is the crown that hopped between the dogs.
 */
const CROWN_POLY: readonly Pt[] = [
  { x: -11, y: 0 }, { x: -12.5, y: -11 }, { x: -5.5, y: -4.5 }, { x: 0, y: -14 }, { x: 5.5, y: -4.5 }, { x: 12.5, y: -11 }, { x: 11, y: 0 },
];
const CROWN_BALLS: readonly { x: number; y: number; r: number }[] = [
  { x: -12.5, y: -12, r: 2 },
  { x: 0, y: -15.2, r: 2.3 },
  { x: 12.5, y: -12, r: 2 },
];
/** The band: x ±11, from the points' base (y 0, its top line) down to y 5. */
const BAND_X = 11;
const BAND_Y = 5;
/** The whole silhouette as one path (every part wound the same way, so it fills and clips as their union). */
function crownSilhouette(g: G): void {
  g.beginPath();
  CROWN_POLY.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y)));
  g.closePath();
  g.rect(-BAND_X, -0.6, 2 * BAND_X, BAND_Y + 0.6);
  for (const b of CROWN_BALLS) {
    g.moveTo(b.x + b.r, b.y);
    g.arc(b.x, b.y, b.r, 0, TAU);
  }
}
/** The dark between the heads, so no gap shows through. */
const CROWN_DEEP = '#0b0e30';
/** The rim: the one warm gold. */
const CROWN_RIM = GOLD_LIGHT;
const RIPPLE = at('title') - 0.5;

interface CrownHead {
  /** Its eyes' midpoint, in crown units. */
  x: number;
  y: number;
  r: number;
  fill: string;
  ears: 'pointy' | 'round' | null;
  seed: number;
  centre: boolean;
  /** When it pops in, 0..1 through the crown's turn to eyes: from the centre out. */
  pop: number;
  /** When it dims in the ripple, s after RIPPLE: from the outside in. */
  dim: number;
}

/** The eleven bigger heads where the crown's eleven eye pairs were; the first is the centre pair, the last to close. */
const CROWN_HEROES: readonly (readonly [number, number, number])[] = [
  [0, -8.8, 1.19], [-10.4, -6.3, 1.07], [10.4, -6.3, 1.07], [-2.8, -5.4, 1.07], [2.8, -5.4, 1.07], [-7.2, -2.8, 1.11],
  [7.2, -2.8, 1.11], [-9.6, -1.2, 1.06], [9.6, -1.2, 1.06], [-3.3, -1.3, 1.13], [3.3, -1.3, 1.13],
];

/**
 * The heads, back to front: the heroes, then smaller heads dropped in wherever they fit among the points, then the
 * band's own, then one in each ball (seeded, so every frame and every render is the same crown). A head's eyes sit at
 * least 0.62 of its radius inside its part of the silhouette, so no eye is cut by the rim or the band's top line; heads
 * may overlap, the lower in front.
 */
const CROWN_HEADS: readonly CrownHead[] = (() => {
  const inside = (x: number, y: number) => {
    let c = false;
    for (let i = 0, j = CROWN_POLY.length - 1; i < CROWN_POLY.length; j = i++) {
      const a = CROWN_POLY[i];
      const b = CROWN_POLY[j];
      if (a.y > y !== b.y > y && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  const edge = (x: number, y: number) =>
    Math.min(
      ...CROWN_POLY.map((a, i) => {
        const b = CROWN_POLY[(i + 1) % CROWN_POLY.length];
        const u = clamp(((x - a.x) * (b.x - a.x) + (y - a.y) * (b.y - a.y)) / ((b.x - a.x) ** 2 + (b.y - a.y) ** 2));
        return Math.hypot(x - a.x - u * (b.x - a.x), y - a.y - u * (b.y - a.y));
      }),
    );
  const spots: { x: number; y: number; r: number }[] = CROWN_HEROES.map(([x, y, r]) => ({ x, y, r }));
  for (let i = 0; i < 6000 && spots.length < 80; i++) {
    const x = lerp(-12.6, 12.6, hash(i * 1.37 + 0.11));
    const y = lerp(-14, 0.3, hash(i * 2.71 + 0.53));
    const r = lerp(0.645, 0.94, hash(i * 3.93 + 0.29) ** 1.3);
    if (!inside(x, y) || edge(x, y) < 0.62 * r) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < 0.76 * (s.r + r))) continue;
    spots.push({ x, y, r });
  }
  // The band's heads: their eyes clear of its sides and foot, and a little more of the line along its top.
  const points = spots.length;
  for (let i = 0; i < 4000 && spots.length < points + 40; i++) {
    const x = lerp(-10.6, 10.6, hash(i * 1.91 + 0.37));
    const y = lerp(0.4, 4.6, hash(i * 3.17 + 0.71));
    const r = lerp(0.645, 0.94, hash(i * 4.31 + 0.13) ** 1.3);
    if (Math.abs(x) + 0.62 * r > BAND_X || y + 0.62 * r > BAND_Y || y < 0.75 * r) continue;
    if (spots.some((s) => Math.hypot(s.x - x, s.y - y) < 0.76 * (s.r + r))) continue;
    spots.push({ x, y, r });
  }
  for (const b of CROWN_BALLS) spots.push({ x: b.x, y: b.y + 0.15, r: b.r * 0.46 });
  const far = Math.max(...spots.map((s) => Math.hypot(s.x, s.y - CROWN_HEROES[0][1])));
  const heads = spots.map((s, i): CrownHead => {
    const d = Math.hypot(s.x, s.y - CROWN_HEROES[0][1]) / far;
    const v = lerp(-0.3, 0.12, hash(i * 5.17 + 0.4)) + (i < CROWN_HEROES.length ? 0.06 : 0);
    const navy = T.CROWD[Math.floor(hash(i * 7.3 + 0.2) * T.CROWD.length)];
    const e = hash(i * 9.1 + 0.6);
    return {
      ...s,
      fill: v > 0 ? mixA(navy, '#323a84', v) : mixA(navy, '#05061a', -v),
      ears: e < 0.22 ? 'pointy' : e < 0.4 ? 'round' : null,
      seed: hash(i * 11.9 + 0.8) * 1000,
      centre: i === 0,
      pop: 0.4 * d + 0.15 * hash(i * 13.3 + 0.1),
      dim: 0.42 * (1 - d) + 0.02 * hash(i * 2.9 + 0.5),
    };
  });
  // Back to front: the lower a head stands on the crown, the nearer it is.
  return heads.sort((a, b) => a.y + 1.26 * a.r - (b.y + 1.26 * b.r));
})();

/**
 * One head of the crowd in the crown, in crown units, feet at (0, 0): ears, body, a cool rim on top, lit eyes. `warm`
 * 0..1 makes it yours: its catchlights turn the light's gold, 3 px in radius at `unit` screen px per crown unit, and
 * its halo grows to twice as wide.
 */
function crownHead(g: G, h: CrownHead, open: number, look: Pt, eyeK: number, glow: number, body: number, warm = 0, unit = 1): void {
  const r = h.r;
  const hh = r * 2.1;
  const shape = (dy = 0) => {
    g.beginPath();
    g.moveTo(-r, dy);
    g.bezierCurveTo(-r, dy - hh * 0.62, -r * 0.62, dy - hh, 0, dy - hh);
    g.bezierCurveTo(r * 0.62, dy - hh, r, dy - hh * 0.62, r, dy);
    g.closePath();
  };
  if (body > 0.01) {
    g.save();
    g.globalAlpha *= body;
    g.fillStyle = h.fill;
    if (h.ears === 'pointy') {
      g.beginPath();
      g.moveTo(-r * 0.78, -hh * 0.78);
      g.lineTo(-r * 0.6, -hh * 1.2);
      g.lineTo(-r * 0.18, -hh * 0.92);
      g.moveTo(r * 0.78, -hh * 0.78);
      g.lineTo(r * 0.6, -hh * 1.2);
      g.lineTo(r * 0.18, -hh * 0.92);
      g.fill();
    } else if (h.ears === 'round') {
      g.beginPath();
      g.arc(-r * 0.62, -hh * 0.9, r * 0.3, 0, TAU);
      g.arc(r * 0.62, -hh * 0.9, r * 0.3, 0, TAU);
      g.fill();
    }
    shape();
    g.fill();
    // The night's cool rim along the top, so each head stands clear of the one behind it.
    g.save();
    shape();
    g.clip();
    g.globalAlpha *= 0.24;
    g.fillStyle = '#8f9cff';
    shape();
    g.fill();
    g.globalAlpha /= 0.24;
    g.fillStyle = h.fill;
    shape(r * 0.14);
    g.fill();
    g.restore();
    g.restore();
  }
  if (open <= 0.02) return;
  const ey = -hh * 0.6;
  const er = r * eyeK;
  T.drawGlow(g, '#9aa6ff', 0, ey, er * 2.4 * (1 + warm), glow * open);
  const d = Math.hypot(look.x, look.y) || 1;
  for (const s of [-1, 1]) {
    const ex = s * er * 0.36;
    const white = () => {
      g.beginPath();
      g.ellipse(ex, ey, er * 0.27, er * 0.32 * open, 0, 0, TAU);
    };
    g.save();
    g.globalAlpha *= 0.92;
    g.fillStyle = T.EYE;
    white();
    g.fill();
    g.restore();
    if (open > 0.35) {
      // Pupil and catchlight inside the eye, so a closing lid covers them.
      g.save();
      white();
      g.clip();
      const px = ex + (look.x / d) * er * 0.1;
      const py = ey + (look.y / d) * er * 0.1 * open;
      g.fillStyle = T.PUPIL;
      g.beginPath();
      g.arc(px, py, er * 0.15, 0, TAU);
      g.fill();
      const cr = lerp(er * 0.05, Math.max(er * 0.05, 3 / unit), warm);
      g.fillStyle = warm > 0 ? mixA('#ffffff', GOLD_LIGHT, warm) : '#ffffff';
      g.beginPath();
      g.arc(px + er * 0.05 + cr * 0.3, py - er * 0.06 - cr * 0.3, cr, 0, TAU);
      g.fill();
      g.restore();
    }
  }
}

let rimCanvas: HTMLCanvasElement | null = null;
/** The crown of eyes at `at0` (its base centre), `w` px wide, under the camera `cam`. */
function drawCrownOfEyes(g: G, at0: Pt, w: number, t: number, appear: number, turn: number, cam: T.Cam): void {
  if (appear <= 0.01) return;
  const k = w / 27;
  const dev = g.canvas.width / W;
  // The dark between the heads and the rim come in as the gold goes (drawn by today()); in the ripple they go with
  // the heads, so the centre pair is alone by RIPPLE + 0.6.
  const inA = clamp(appear / 0.4);
  const deep = inA * (1 - prog(t, RIPPLE + 0.1, RIPPLE + 0.55));
  const rim = inA * (1 - easeInOut(prog(t, RIPPLE + 0.15, RIPPLE + 0.58)));
  g.save();
  g.translate(at0.x, at0.y);
  g.scale(k, k);
  g.save();
  crownSilhouette(g);
  g.clip();
  if (deep > 0.01) {
    g.save();
    g.globalAlpha *= deep;
    g.fillStyle = CROWN_DEEP;
    crownSilhouette(g);
    g.fill();
    g.restore();
  }
  // "yours": over 0.3 s every other head dims to 45% and the centre pair becomes yours (gold catchlights, a halo twice
  // as wide), so even on a phone the viewer finds their own pair at once, and their attention is the last light in the
  // film; the lid on "falls" puts it out.
  const mine = easeInOut(prog(t, YOURS, YOURS + 0.3));
  let centre: (() => void) | null = null;
  for (const h of CROWN_HEADS) {
    const show = clamp((appear - h.pop) / 0.3);
    if (show <= 0.01) continue;
    // The centre pair holds through the ripple and grows as it is left alone; it shuts on "falls".
    const dim = h.centre ? 1 - prog(t, RIPPLE + 0.3, RIPPLE + 0.6) : 1 - clamp((t - RIPPLE - h.dim) / 0.18);
    const lid = h.centre ? 1 - clamp((t - FALLS) / 0.15) : dim;
    const blink = t < RIPPLE ? T.blinkOpen(t, h.seed) : 1;
    const open = clamp(show * 1.5) * lid * blink;
    if (dim <= 0.01 && open <= 0.02) continue;
    // Before "two of them are yours" each looks its own way; then they all turn to the viewer.
    const wander = { x: Math.sin(t * 0.7 + h.seed), y: 0.45 + 0.35 * Math.cos(t * 0.5 + h.seed * 1.3) };
    const look = { x: wander.x * (1 - turn), y: wander.y * (1 - turn) };
    const bob = Math.sin(t * (1.3 + hash(h.seed) * 0.9) + h.seed) * 0.08 * h.r;
    const grow = h.centre ? lerp(1, 2.15, easeInOut(prog(t, RIPPLE, RIPPLE + 0.6))) : 1;
    // Each pair's own glow is faint, so seventy of them don't wash the crowd out; the centre pair, yours, glows.
    const glow = h.centre ? 0.3 + 0.4 * turn : (0.06 + 0.05 * hash(h.seed * 3)) * dim;
    const paint = (eyes: boolean) => {
      g.save();
      g.translate(h.x, h.y + 1.26 * h.r + bob);
      const s = 0.6 + 0.4 * easeBack(show);
      g.scale(s, s);
      if (!h.centre) g.globalAlpha *= 1 - 0.55 * mine;
      crownHead(g, h, eyes ? open : 0, look, grow, glow, eyes && h.centre ? 0 : clamp(show * 2) * dim, h.centre ? mine : 0, k * s * cam.zoom);
      g.restore();
    };
    paint(!h.centre);
    // The centre pair's eyes go on last, outside the silhouette's clip, so their glow stays round when they are alone.
    if (h.centre) centre = () => paint(true);
  }
  g.restore();
  centre?.();
  // The rim: a 3 px line of the warm gold round the outside of the silhouette (the points, the balls on their tips, the
  // band) and along the band's top, as the kit crown's groove, with its glow.
  if (rim > 0.01) {
    const cw = g.canvas.width;
    const ch = g.canvas.height;
    if (!rimCanvas || rimCanvas.width !== cw || rimCanvas.height !== ch) rimCanvas = makeCanvas(cw, ch);
    const m = rimCanvas.getContext('2d')!;
    m.setTransform(1, 0, 0, 1, 0, 0);
    m.clearRect(0, 0, cw, ch);
    m.setTransform(g.getTransform());
    m.lineJoin = 'round';
    m.strokeStyle = CROWN_RIM;
    m.lineWidth = px(cam, 3) / k;
    const balls = () => {
      for (const b of CROWN_BALLS) {
        m.moveTo(b.x + b.r, b.y);
        m.arc(b.x, b.y, b.r, 0, TAU);
      }
    };
    // The points' outline, up from the band and back down to it, where it is not inside a ball.
    m.save();
    m.beginPath();
    m.rect(-40, -40, 80, 80);
    balls();
    m.clip('evenodd');
    m.beginPath();
    CROWN_POLY.forEach((p, i) => (i ? m.lineTo(p.x, p.y) : m.moveTo(p.x, p.y)));
    m.stroke();
    m.restore();
    // The balls, where they stand out of the points.
    m.save();
    m.beginPath();
    m.rect(-40, -40, 80, 80);
    CROWN_POLY.forEach((p, i) => (i ? m.lineTo(p.x, p.y) : m.moveTo(p.x, p.y)));
    m.closePath();
    m.clip('evenodd');
    m.beginPath();
    balls();
    m.stroke();
    m.restore();
    // The band, its top line included.
    m.strokeRect(-BAND_X, 0, 2 * BAND_X, BAND_Y);
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalAlpha *= rim;
    g.shadowColor = T.withAlpha(CROWN_RIM, 0.9);
    g.shadowBlur = 9 * dev;
    g.drawImage(rimCanvas, 0, 0);
    g.restore();
  }
  g.restore();
}

/**
 * The end card's little spotlight on the fallen crown: the stage's own light (T.drawBeam, gold down its whole body),
 * about 30 px wide at its top and 150 px at the floor, its top `rise` px easing out of the card's night so no edge sits
 * under the subtitle. Its visible top starts about 30 px under the subtitle's descenders, and its pool ends about 28 px
 * above the credit's capitals.
 */
const END_LIGHT = { top: 449, floor: 579, half: 75, rise: 44 } as const;

/** The title, on black; under it, the crown that fell in the first minute lies in a small spotlight that clicks off. */
function endCard(g: G, plan: Plan, t: number): void {
  if (t < TITLE_AT) return;
  const tOn = TITLE_AT + 1.4;
  // Like every light in the film it opens from a thread and closes to one (its power narrows it); it clicks off at
  // LIGHTS_OUT, after one flicker.
  const on = T.switchOn(t, tOn) * (t < LIGHTS_OUT ? 1 : t < LIGHTS_OUT + 0.08 ? 0.4 : 0);
  if (on > 0) {
    const { top, floor, half, rise } = END_LIGHT;
    T.drawBeam(g, { x: 646, y: top }, { x: 640, y: floor }, half, on, t, false);
    // The card's own night laid over the cone's top, thinning as a smoothstep, so the light eases out of the dark.
    const night = g.createLinearGradient(0, top, 0, top + rise);
    for (let i = 0; i <= 8; i++) night.addColorStop(i / 8, T.withAlpha(T.NIGHT_TOP, 1 - easeInOutSine(i / 8)));
    g.save();
    g.fillStyle = night;
    g.fillRect(640 - half, top - 2, half * 2, rise + 2);
    g.globalAlpha *= 0.55 * on;
    g.fillStyle = '#06040e';
    g.beginPath();
    g.ellipse(640, floor - 3, 34, 5, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
    T.drawCrown(g, 640, floor - 5, 66, { rot: 0.1, squash: 0.45, alpha: on, glow: 0.35 * on });
  }
  T.drawEndCard(g, t, TITLE_AT, 'EVERY KING FALLS', `Next · The finale: ${NEXT.title}`, `Data: CoinGecko API · Solana DEX volume: DeFiLlama · as of ${plan.dataDate}`);
}

// --- The frame -------------------------------------------------------------------------------------------------------

export function drawFrame(g: G, plan: Plan, t: number, state: FrameState): void {
  switch (sceneAt(t)) {
    case 'hook':
    case 'memecoins':
    case 'question':
      kings(g, plan, t);
      break;
    case 'attention':
      attention(g, plan, t);
      break;
    case 'faster':
    case 'president':
      if (t < said('president', 'It kept') + LAND) race(g, plan, t);
      else top(g, plan, t);
      break;
    case 'fall':
      top(g, plan, t);
      break;
    case 'drought':
      drought(g, plan, t);
      break;
    case 'today':
    case 'eyes':
    case 'title':
      if (t < SHUT) today(g, plan, t);
      break;
  }
  // The vignette darkens the world's corners only; the HUD goes over it at full strength: the DEX numbers (which still
  // dip with the world), the end card's words, the captions and the series mark.
  T.drawVignette(g);
  T.drawHud();
  // A dip to dark where the film changes place (quick on the way down, so the drought's last picture holds); then
  // black once the last eyes have shut, and the end card on it.
  T.veil(g, t < S.today ? prog(t, S.today - 0.3, S.today) : 1 - prog(t, S.today, S.today + 0.45));
  if (t >= SHUT) T.veil(g, 1);
  drawNotices(g, NOTICES, t);
  endCard(g, plan, t);

  T.drawCaption(g, CAPTIONS, t);
  T.drawSeriesMark(g, 'SOLANA STORIES · EP 7', 1 - prog(t, FALLS - 0.5, FALLS));
  drawGrain(g, t, state, W, H);
}

// --- Sound ------------------------------------------------------------------------------------------------------------

const D = { B2: 123.47, D3: 146.83, E3: 164.81, Fs3: 185.0, G3: 196.0, A3: 220.0, B3: 246.94, Cs4: 277.18, D4: 293.66, E4: 329.63, Fs4: 369.99, A4: 440.0 };
/** One chord per scene: wonder, warmth, a question, a build, a rise, the top, a wistful fall, the drought, today, the turn, home. */
export const CHORDS: readonly (readonly number[])[] = [
  [D.D3, D.A3, D.Cs4, D.E4],
  [D.G3, D.B3, D.D4, D.Fs4],
  [D.B2, D.Fs3, D.A3, D.D4],
  [D.D3, D.A3, D.Cs4, D.Fs4],
  [D.E3, D.B3, D.D4, D.Fs4],
  [D.A3, D.Cs4, D.E4, D.A4],
  [D.Fs3, D.A3, D.Cs4, D.E4],
  [D.B2, D.Fs3, D.B3, D.Cs4],
  [D.E3, D.G3, D.B3, D.D4],
  [D.G3, D.B3, D.Cs4, D.Fs4],
  [D.D3, D.A3, D.E4, D.A4],
];
export const DENSITY = [0.3, 0.45, 0.1, 0.55, 0.75, 0.85, 0.3, 0.2, 0.45, 0.2, 0.08];

export function buildCues(plan: Plan): Cue[] {
  const c: Cue[] = [];
  const cue = (t: number, kind: Cue['kind'], level = 1, note = 0) => c.push({ t, kind, level, note });
  const tSamo = at('hook') - 0.25;
  const tBonk = said('hook', 'Then another') - 0.25;
  const tWif = said('hook', 'Then a dog in') - 0.25;
  cue(SAMO_LIGHT, 'click', 1);
  cue(tBonk, 'click', 1);
  cue(tWif, 'click', 1);
  cue(tSamo + 0.55, 'chime', 0.8, 0);
  cue(tBonk + 0.62, 'chime', 0.8, 1);
  cue(tWif + 0.62, 'chime', 0.9, 2);
  cue(said('hook', 'worth') + 0.05, 'shimmer', 0.6);
  cue(WIDE_AT + 0.1, 'whoosh', 0.6);
  cue(said('memecoins', 'Jokes'), 'tick', 0.6, 2);
  cue(said('memecoins', 'On Solana') + 0.4, 'pop', 0.6, 4);
  for (const b of plan.balloons) cue(said('memecoins', 'eleven') + b.order * 0.09 + 0.12, 'pop', 0.7, b.order);
  cue(said('memecoins', 'Every one') + 0.3, 'whoosh', 0.45);
  cue(at('question') + 0.3, 'tick', 0.9, 0);
  cue(at('question') + 0.72, 'tick', 0.6, 1);
  cue(at('attention'), 'shimmer', 0.6);
  for (const f of plan.inSparks.filter((_, i) => i % 2 === 0)) cue(f.t0 + f.dur, 'pop', 0.3, 3);
  cue(said('attention', 'And a rising'), 'relight', 0.9);
  cue(S.faster + 0.1, 'whoosh', 0.8);
  cue(said('faster', 'The dog with') + 2.0, 'tick', 0.8, 2);
  cue(said('faster', 'The dog in') + 0.9, 'tick', 0.8, 3);
  cue(said('faster', 'A book') + 0.35, 'tick', 0.8, 4);
  cue(at('president') + 0.1, 'riser', 0.8, 30);
  cue(said('president', 'A billion'), 'pop', 0.7, 5);
  cue(said('president', 'A billion') + 0.22, 'chime', 1, 4);
  cue(said('president', 'It kept'), 'whoosh', 1);
  cue(said('president', 'It kept') + RISE, 'whoosh', 0.7);
  cue(said('president', 'It kept') + LAND - DROP - 0.12, 'click', 0.7);
  cue(said('president', 'It kept') + LAND, 'boom', 1);
  cue(said('president', 'to nearly') + 0.1, 'shimmer', 0.9);
  cue(said('fall', 'The spotlight') + 0.1, 'whoosh', 0.6);
  for (const f of plan.outSparks.filter((_, i) => i % 3 === 0)) cue(f.t0 + 0.05, 'pop', 0.22, 1);
  cue(S.drought + 0.1, 'whoosh', 0.6);
  const hop0 = said('today', 'take turns');
  for (let i = 0; i < 2; i++) cue(hop0 + 1.15 * (i + 1), 'chime', 0.45, 1 + i);
  cue(at('eyes'), 'shimmer', 0.7);
  cue(said('eyes', 'two of them'), 'chime', 0.6, 3);
  // Each alert arrives with a soft two-note ding.
  for (const n of NOTICES) {
    cue(n.at + 0.05, 'tick', 0.4, 4);
    cue(n.at + 0.17, 'tick', 0.35, 2);
  }
  cue(TITLE_AT, 'resolve', 0.9);
  cue(TITLE_AT + 1.4, 'click', 0.7);
  cue(LIGHTS_OUT, 'click', 0.8);
  return c;
}
