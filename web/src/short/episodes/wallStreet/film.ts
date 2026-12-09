// Solana Stories Ep 5, Wall Street Moves In: the narrated film.
//
// One idea: Solana set out to outcompete Wall Street, and in 2025 Wall Street moved in. Companies on the stock market
// filled their vaults with SOL to keep it; when crypto had its worst crash none of the big vaults sold and new SOL funds
// opened; by December America's biggest bank was using the road itself. Its own world (world.ts) is a financial
// district through one year, April to December 2025, seen across the series' raised road. One rule of place: Wall
// Street stands beside the road, never on it, until one of Ep 4's parked sedans drives up JPMorgan's ramp, the film's
// only ramp. One picture rule: a name goes up when its tenant moves in (a mover swaps the FOR LEASE board by its door for
// its nameplate; no facade or window lights up on cue), and what arrives stays. No rain or snow falls in this film.
//
// Every number is from the live story (story.ts): the road's traffic on each scene's day is Solana's DEX volume over
// SOL's market cap (turnover) on Ep 4's scale, so the gale night's traffic doubles because Oct 10 traded twice a normal
// day; the vaults' stacks are the treasuries' SOL on one scale. The news comes as one dated phone alert. The film is cut
// to its narration (narration.ts, from tools/narrate), each beat on its word. Anatoly Yakovenko, the only real person,
// is a cartoon seen over his shoulder, named on screen, doing what he did.

import { drawGrain } from '../../engine/assets.ts';
import { clamp, easeInOut, easeOut, hash, lerp, prog, setFont } from '../../engine/kit.ts';
import { line } from '../../engine/narrated.ts';
import type { Cue } from '../../engine/score.ts';
import { STAGE_H as H, STAGE_W as W, type FilmAct, type FrameState } from '../../engine/types.ts';
import { EPISODES } from '../../episodes.ts';
import { drawNotices, type Notice } from '../../history/notice.ts';
import { drawOpener, OPENER_END } from '../../history/opener.ts';
import * as T from '../../history/toon.ts';
import { NARRATION as N } from './narration.ts';
import { NEWS, type Story } from './story.ts';
import * as Wd from './world.ts';

type G = CanvasRenderingContext2D;
type Pt = T.Pt;
type Street = Wd.Street;
type Box = Wd.Box;
type Keys = readonly (readonly [number, number])[];
const { ROAD, LIGHT, LANE, F } = Wd;
const TAU = Math.PI * 2;
const CREAM = '#fff3df';

// --- Time ----------------------------------------------------------------------------------------------------------

const at = (id: string) => line(N, id).start;
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
/** The k-th `text` of line `id`: its caption word, timed against the voice by tools/narrate. */
function wordOf(id: string, text: string, k = 0) {
  const hit = (line(N, id).words ?? []).filter((w) => norm(w.text) === norm(text))[k];
  if (!hit) throw new Error(`The narration line "${id}" has no word "${text}" (#${k}).`);
  return hit;
}
/** When the k-th `text` of line `id` is said. */
const word = (id: string, text: string, k = 0) => wordOf(id, text, k).start;

/** The scenes, each opening `lead` s before its line. The title's act changes only the score: the camera rides on from
 *  the bank into the close without a cut. */
const SCENES = [
  ['hook', 'The vaults', 0],
  ['anatoly', 'Outcompete', 0.1],
  ['tenant', 'The largest tenant', 0.115],
  ['crash', 'The crash', 0.15],
  ['funds', 'The funds', 0.2],
  ['bank', 'The bank', 0.2],
  ['title', 'Moved in', 0],
] as const;
type SceneId = (typeof SCENES)[number][0];

export const DURATION = N.duration;
export const ACTS: FilmAct[] = SCENES.map(([id, title, lead], i) => ({ start: i === 0 ? 0 : at(id) - lead, title }));
const S = Object.fromEntries(SCENES.map(([id], i) => [id, ACTS[i].start])) as Record<SceneId, number>;
const CAPTIONS = N.lines.flatMap((l) => l.chunks);
/** A hard cut to the title, 1.4 s after "moved in". */
const TITLE_AT = wordOf('title', 'in').end + 1.4;
const NEXT = EPISODES.find((e) => e.number === 6)!;

/** The beats, each on the word it belongs to. */
const B = {
  companies: word('hook', 'Companies'),
  stock: word('hook', 'stock'),
  market: word('hook', 'market'),
  filling: word('hook', 'filling'),
  vaults: word('hook', 'vaults'),
  sol: word('hook', 'SOL'),
  keep: word('hook', 'keep'),
  it: word('hook', 'it', 1),
  anatoly: word('anatoly', 'Anatoly'),
  wrote: word('anatoly', 'wrote'),
  outcompete: word('anatoly', 'outcompete'),
  nasdaq: word('anatoly', 'Nasdaq'),
  largest: word('tenant', 'largest'),
  september: word('tenant', 'September'),
  crashed: word('crash', 'crashed'),
  billion: word('crash', '$19'),
  bets: word('crash', 'bets'),
  forced: word('crash', 'force-closed'),
  day: word('crash', 'day'),
  none: word('funds', 'None'),
  sold: word('funds', 'sold'),
  before: word('funds', 'before'),
  out: word('funds', 'out'),
  newFunds: word('funds', 'new'),
  funds: word('funds', 'funds'),
  opened: word('funds', 'opened'),
  flowed: word('funds', 'in'),
  row: word('funds', 'row'),
  jpmorgan: word('bank', 'JPMorgan'),
  biggest: word('bank', 'biggest'),
  bank: word('bank', 'bank'),
  brought: word('bank', 'brought'),
  debt: word('bank', 'debt'),
  onto: word('bank', 'onto'),
  moved: word('title', 'moved'),
  movedIn: word('title', 'in'),
};

/** The hook, close on DeFi Development's dark doorway: its mover swaps the FOR LEASE board for the nameplate as
 *  "Companies" is said; a suit walks a coin in along the far pavement from behind the road's next pillar, reaching the
 *  door on "stock", which swings open for him and shuts behind him; the camera then tilts up after the coin to the
 *  vault, empty until the tilt settles. */
const SUIT_WALK = { from: OPENER_END - 0.3, x: 792 } as const;
const DOOR = { open: [B.stock - 0.28, B.stock], shut: [B.stock + 0.42, B.stock + 0.75] } as const;
/** On "filling" the camera tilts up from the doorway to the vault; in the caption break after "SOL" it cuts to the
 *  street, wide. */
const TILT = [B.filling - 0.1, B.vaults + 0.4] as const;
const CUT_WIDE = (wordOf('hook', 'SOL').end + word('hook', 'not')) / 2;
/** UPEXI's van pulls up just after the cut, braking evenly to a stop with its cab by UPEXI's door, clear of the last of
 *  the parked sedans in front of it and of Forward's board beyond it. */
const VAN_U = { stop: CUT_WIDE + 0.6, x: 1086, brake: 0.9, v: 320, long: 0.85 } as const;
/** FORWARD INDUSTRIES' van, the biggest yet: in at the right on "largest", slowing evenly to a stop with its cab by its
 *  door on "September". */
const VAN_F = { enter: B.largest + 0.03, stop: B.september + 0.02, x: 1418, d0: 330, long: 1.5 } as const;
/** Each tenant's swap: its mover takes the FOR LEASE board off its nail and puts the nameplate up in its place. */
const SWAP = { defi: B.companies + 0.25, upexi: VAN_U.stop + 0.75, forward: VAN_F.stop + 0.6, funds: B.funds - 0.1 } as const;
/** When each coin lands in its vault. DeFi Development's first drops onto the sill as the tilt settles on "vaults"
 *  (falling only once the vault is well down the frame, so no coin is ever level with the corner), the next on "SOL"
 *  and one more in the pause after it, each a whole fall after the last, the last on "keep"; UPEXI's first once its
 *  nameplate is up, the rest on "to keep it"; Forward's stack rises past every other once its nameplate is up, inside
 *  the hold. */
const DEFI_COINS = [TILT[1] + 0.03, B.sol + 0.14, B.sol + 0.6, B.keep + 0.05] as const;
const UPEXI_COINS = [SWAP.upexi + 0.62, B.keep + 0.12, B.it + 0.42] as const;
const FWD_STACK = [SWAP.forward + 0.3, SWAP.forward + 0.88] as const;
/** The bars slide shut over each vault window once its stack is in: kept, not traded. */
const BARS = {
  defi: [B.it + 0.3, B.it + 0.75],
  upexi: [B.it + 0.5, B.it + 0.95],
  forward: [FWD_STACK[1] + 0.02, FWD_STACK[1] + 0.3],
} as const;
/** Anatoly: named on "Anatoly", the card gone after "wrote"; he looks up at NASDAQ on "outcompete", then types on. */
const NAME_CARD = [B.anatoly - 0.1, B.anatoly + 0.25, B.wrote + 0.7, B.wrote + 1.0] as const;
const LOOK_UP = [B.outcompete - 0.05, B.outcompete + 0.45] as const;
const LOOK_DOWN = [B.nasdaq + 0.55, B.nasdaq + 0.95] as const;
/** The gale: it rolls in from the cut, sets the bets lying in the street skidding along it from "crashed", tears the
 *  first up off the street on "crashed", more on "$19 billion of bets" and the last on "force-closed", and drops away
 *  under "None of the big vaults sold". Each bet is swept out of the frame within SLIP_GONE s of lifting, so the street
 *  is bare by "in a day". */
const SLIP_WAVES = [
  [B.crashed + 0.02, 0.5],
  [B.billion + 0.1, 1.1],
  [B.forced + 0.02, 0.3],
] as const;
const SLIP_GONE = 1.0;
/** The bets still down skid along the street from just before "crashed", `v` px and `turn` radians a second. */
const SKID = { from: B.crashed - 0.3, v: 10, turn: 0.04 } as const;
const skidded = (t: number) => Math.max(0, t - SKID.from);
if (B.forced + 0.32 + SLIP_GONE > B.day) throw new Error('The gale’s last bets would still be in the street on “in a day”.');
/** The funds: as the camera eases back, the night lifts into a cold, clear Oct 28 over "and before the month was
 *  out"; the queue and the hall's mover are there by morning; the hall's doors open on "opened" and the queue files in. */
const DAWN = [B.before - 0.05, B.out + 0.25] as const;
const MORNING = [DAWN[0] + 0.45, DAWN[1] + 0.05] as const;
const HALL_OPEN = [B.opened, B.opened + 0.4] as const;
const FILE_IN = HALL_OPEN[1] - 0.05;
/** The cut in to the queue, in the captions' break after "opened". */
const QUEUE_CUT = (wordOf('funds', 'opened').end + wordOf('funds', 'money').start) / 2;
/** The bank: its garage opens on "JPMorgan"; the first of the parked sedans pulls out, drives left behind the ramp and
 *  turns into the garage during "biggest bank", turns round inside, comes out onto the ramp's foot on "brought" and
 *  climbs onto the road on "onto"; the camera eases onto it from the alert on and rides along. */
const GARAGE = [B.jpmorgan, B.jpmorgan + 0.75] as const;
const DRIVE = {
  pull: B.jpmorgan + 0.15,
  turnIn: [B.biggest - 0.1, B.bank + 0.2],
  turn: [B.bank + 0.3, B.bank + 0.7],
  out: [B.brought - 0.2, B.brought + 0.3],
} as const;
const MERGE = B.onto + 0.12;
const RIDE_IN = [B.debt + 0.15, MERGE] as const;
/** JPMorgan's carved name, with the frieze it's cut in, fades out as the alert that names the bank lands, before the
 *  ride's pan carries the frieze out past the frame's edge with the name still mid-frame. */
const NAME_OUT = [B.debt + 0.1, B.debt + 0.5] as const;

/** The corner date: OCT 28 on "and before the month was out", as the day breaks; NOV from the cut in to the queue, as
 *  the money flows in. */
const OCT28_AT = wordOf('funds', 'and').start;
const NOV_AT = QUEUE_CUT;
const CHIPS: readonly (readonly [number, string])[] = [
  [0, 'APR 2025'],
  [S.anatoly, 'MAY 2025'],
  [S.tenant, 'SEP 2025'],
  [S.crash, 'OCT 10, 2025'],
  [OCT28_AT, 'OCT 28, 2025'],
  [NOV_AT, 'NOV 2025'],
  [S.bank, 'DEC 2025'],
];

// --- The light and the weather ---------------------------------------------------------------------------------------

/** A pale, dry spring morning, a bright May morning, September's golden hour, a clear night for the gale, a cold, clear
 *  late autumn, and a clear, cold December evening: no rain and no snow anywhere. */
/** A clear sky: the street's cloud banks laid in the sky's own colour, so none shows. */
const clear = (s: Street): Street => ({ ...s, cloud: Wd.mix(s.top, s.mid, 0.55) });
const APRIL: Street = { ...Wd.mixLights(LIGHT.rain, LIGHT.may, 0.42), wet: 0, sunR: 0, lit: 0 };
const MAY: Street = Wd.streetAt(LIGHT.may);
const GOLDEN: Street = Wd.streetAt(LIGHT.golden);
const GALE_NIGHT: Street = clear({ ...Wd.streetAt(LIGHT.storm), wet: 0, stars: 0.8 });
const DECEMBER: Street = clear({ ...Wd.streetAt(LIGHT.december), wet: 0, cover: 0 });
function lightAt(t: number): Street {
  if (t < S.anatoly) return APRIL;
  if (t < S.tenant) return MAY;
  if (t < S.crash) return GOLDEN;
  if (t < S.funds) return GALE_NIGHT;
  if (t < S.bank) {
    const p = easeInOut(prog(t, DAWN[0], DAWN[1]));
    return clear({ ...Wd.mixLights(LIGHT.storm, LIGHT.cold, p), wet: 0, stars: lerp(0.8, 0, p), lit: lerp(1, 0.25, p) });
  }
  return DECEMBER;
}
/** How much it's night on the street, for the tenants' windows and the lamps: the gale, the funds until dawn, December. */
const nightAt = (t: number) => (t < S.crash ? 0 : t < S.bank ? 1 - easeInOut(prog(t, DAWN[0], DAWN[1])) : 1);

/** The gale dropping away under "None of the big vaults sold", the road's cars easing back to their pace with it. */
const CALM = [S.funds + 0.1, B.sold + 0.5] as const;
/** The gale, 0..1: rolling in from the cut, full from "crashed", then dropping away (CALM). */
function galeAt(t: number): number {
  if (t < S.crash || t >= S.bank) return 0;
  const rise = 0.4 * easeInOut(prog(t, S.crash + 0.2, B.crashed - 0.2)) + 0.6 * easeOut(prog(t, B.crashed - 0.2, B.crashed + 0.3));
  return rise * (1 - easeInOut(prog(t, CALM[0], CALM[1])));
}
interface Weather {
  clouds: number;
  lamps: number;
  gale: number;
}
function weatherAt(t: number): Weather {
  if (t < S.anatoly) return { clouds: 0.3, lamps: 0, gale: 0 };
  if (t < S.crash) return { clouds: 0.1, lamps: 0, gale: 0 };
  if (t < S.bank) return { clouds: 0, lamps: nightAt(t), gale: galeAt(t) };
  return { clouds: 0, lamps: 1, gale: 0 };
}

// --- The camera ------------------------------------------------------------------------------------------------------
//
// Keys of zoom and focus, eased from one to the next (zoom geometrically). Two keys a hair apart are a cut. Every frame
// keeps each name and sign whole or out, no traffic or lettering under the corner date and the series mark (the
// top-left 290 by 92 px), and the caption band (the bottom 90 px) clear: the street's lane under the road is the lowest
// thing that matters in any frame.

interface Shot {
  zoom: number;
  focus: Pt;
}
type Frame = readonly [number, number, number];
/** Close on DeFi Development's doorway and the board beside it, its mover with the nameplate in hand at the left, the
 *  vault's sill just in at the top, the far lane's roofs below the corner date, UPEXI's board at the right; then tilted
 *  straight up to the vault, the road's traffic just above the captions. The road's pillar right of the door stands
 *  clear of the captions' right end, so as the tilt carries its foot down through the band it never runs behind one. */
const HOOK_DOOR: Frame = [2.2, 660, 598];
const HOOK_VAULT: Frame = [2.2, 660, 430];
/** The street from DeFi Development's nameplate to the hall's FOR LEASE board, vault windows to the parked sedans: the
 *  corner over DeFi Development's plain brick, its roofline out past the top and JPMorgan's cornice out past the left
 *  edge, the sedans' wheels above the captions. Held still: a push in would take the signs at its edges out. */
const WIDE: Frame = [1.1, 1072, 524];
/** Behind Anatoly, under the café's awning: the world framed up on NASDAQ's tower, its dark name over his laptop's lid
 *  and its running ticker over the café table's far edge, the road below it hidden by the table; then pushed in on the
 *  name, steadily across the whole shot, the name drifting toward the middle and keeping clear of the lid. */
const NASDAQ_UP: Frame = [2.5, 1892, 376.6];
const NASDAQ_UP_IN: Frame = [2.95, 1906, 380.3];
/** UPEXI's vault and nameplate beside Forward's vault, door and board, its van's stop, the hall's board at the right:
 *  every vault's top below the corner, the van's wheels above the captions. */
const SEPT: Frame = [1.32, 1204, 540];
const SEPT_IN: Frame = [1.345, 1208, 541];
/** The gale and the funds are one shot, from the cut in to the crash to the cut in to the queue. The gale: the street
 *  from DeFi Development's nameplate to the hall's FOR LEASE board, as wide as the hook's, its three treasuries'
 *  vaults, the road, the bare street the bets lie in, two lamps; the corner on DeFi Development's plain brick with the
 *  vault's frame well below its date and JPMorgan out past the left edge (framed on both, the corner would have their
 *  walls' join behind it), the lamp posts' feet above the captions; pushed in a little through the crash, then held on
 *  through "None of the big vaults sold" as the gale drops. */
const GALE: Frame = [1.1, 1072, 558];
const GALE_IN: Frame = [1.12, 1066, 555];
/** Then from "sold" the camera eases back to take in the street out to the hall as the day breaks, at rest before SOL
 *  FUNDS goes up and the doors open. The corner stays on DeFi Development's plain brick the whole way (a drift along the
 *  street would carry each building's join behind it), JPMorgan's cornice out past the left edge (beside the date, it
 *  reads as a mark), the rooflines out past the top and the lamp posts' feet above the captions. */
const REVEAL: Frame = [1.03, 1112, 545];
const PULL = [wordOf('funds', 'sold').end, B.funds - 0.25] as const;
/** In the captions' break after "opened", a cut in close on the queue filing in at the hall's door, its coins' SOL
 *  legible, its feet above the captions, the corner on Forward's plain wall below its windows (out past the top) and
 *  above the road's traffic, clear of the gap past it and of Forward's doorway and its suit, out past the frame's left
 *  edge; the hall's wall bare of its upper windows, whose sills would stand level with the date. A push in from the
 *  street would carry the corner across Forward's windows and the hall's columns. */
const QUEUE: Frame = [2.2, 1622, 586.1];
const QUEUE_IN: Frame = [2.23, 1621, 584.3];
/** The bank, its carved name, its garage and its ramp, the parked sedans; the corner over the night sky above the empty
 *  lot beside it. */
const BANK: Frame = [1.25, 262, 590];
const BANK_IN: Frame = [1.27, 268, 590];
/** Riding along with the sedan on the road, level: the vaults' frames below the corner's date, the road, the feet of
 *  its pillars above the caption band, and every nameplate well clear above the captions, the sedan ahead of centre
 *  until the title line brings it back to the middle. The stacks' top coins, read up close in the hook, letter SOL a
 *  little under 22 px here (at coinText and up). */
const RIDE = { zoom: 1.44, y: 526, lead: 150, coinText: 18 } as const;
/** Over the hold after "moved in", the camera glides from the sedan's pace to rest at the title cut and lets the sedan
 *  drive on ahead, so the hall's roofline comes to rest over 100 px past the corner's end, never nearer. (At the road's
 *  pace a glide any shorter falls short of that, or stops with a jolt.) */
const SETTLE = [TITLE_AT - 1.2, TITLE_AT] as const;

const CUT = 0.001;
const CAM: readonly (readonly [number, ...Frame])[] = [
  [0, ...HOOK_DOOR],
  [TILT[0], ...HOOK_DOOR],
  [TILT[1], ...HOOK_VAULT],
  [CUT_WIDE - CUT, ...HOOK_VAULT],
  [CUT_WIDE, ...WIDE],
  [S.anatoly - CUT, ...WIDE],
  [S.anatoly, ...NASDAQ_UP],
  [S.tenant - CUT, ...NASDAQ_UP_IN],
  [S.tenant, ...SEPT],
  [S.crash - CUT, ...SEPT_IN],
  [S.crash, ...GALE],
  [S.funds, ...GALE_IN],
  [PULL[0], ...GALE_IN],
  [PULL[1], ...REVEAL],
  [QUEUE_CUT - CUT, ...REVEAL],
  [QUEUE_CUT, ...QUEUE],
  [S.bank - CUT, ...QUEUE_IN],
  [S.bank, ...BANK],
  [RIDE_IN[0], ...BANK_IN],
  // From RIDE_IN the camera eases onto the sedan and rides along with it to the title (rideShot).
];
for (let i = 1; i < CAM.length; i++) if (CAM[i][0] < CAM[i - 1][0]) throw new Error(`Camera keys out of order at ${CAM[i][0]}.`);
/** Every cut (two keys a hair apart, and the title's), so no caption carries into the next shot. */
const CUTS = [...CAM.flatMap(([at], i) => (i > 0 && at - CAM[i - 1][0] < 2 * CUT ? [at] : [])), TITLE_AT].sort((a, b) => a - b);

const shotOf = (f: Frame): Shot => ({ zoom: f[0], focus: { x: f[1], y: f[2] } });
function ease(a: Shot, b: Shot, e: number): Shot {
  return { zoom: a.zoom * (b.zoom / a.zoom) ** e, focus: { x: lerp(a.focus.x, b.focus.x, e), y: lerp(a.focus.y, b.focus.y, e) } };
}
/** Riding along with JPMorgan's sedan: ahead of it at first, so the road ahead shows, then on the title line easing back
 *  until it rests in the middle of the frame; then gliding to rest (SETTLE): its pace eased off by a smoothstep. */
function rideShot(plan: Plan, t: number): Shot {
  const along = (τ: number) => sedanAt(plan, τ).x + RIDE.lead * (1 - easeInOut(prog(τ, S.title, B.moved)));
  if (t < SETTLE[0]) return { zoom: RIDE.zoom, focus: { x: along(t), y: RIDE.y } };
  const d = SETTLE[1] - SETTLE[0];
  const v = (along(SETTLE[0] + 0.01) - along(SETTLE[0] - 0.01)) / 0.02;
  const u = clamp((t - SETTLE[0]) / d);
  return { zoom: RIDE.zoom, focus: { x: along(SETTLE[0]) + v * d * (u - u ** 3 + u ** 4 / 2), y: RIDE.y } };
}
function shotAt(plan: Plan, t: number): Shot {
  if (t >= RIDE_IN[0]) {
    const ride = rideShot(plan, t);
    return t < MERGE ? ease(shotOf(BANK_IN), ride, easeInOut(prog(t, RIDE_IN[0], MERGE))) : ride;
  }
  return keyedShot(t);
}
/** The camera before the ride: its keys and the café's steady push. */
function keyedShot(t: number): Shot {
  if (t >= S.anatoly && t < S.tenant) return ease(shotOf(NASDAQ_UP), shotOf(NASDAQ_UP_IN), prog(t, S.anatoly, S.tenant));
  let i = 0;
  while (i < CAM.length - 1 && t >= CAM[i + 1][0]) i++;
  const [t0, ...f0] = CAM[i];
  const next = CAM[i + 1];
  if (!next) return shotOf(f0);
  const [t1, ...f1] = next;
  // A cut is two keys a hair apart: hold the outgoing framing up to it, so no frame lands on an in-between one.
  if (t1 - t0 < 2 * CUT) return shotOf(f0);
  return ease(shotOf(f0), shotOf(f1), easeInOut(prog(t, t0, t1)));
}
/** The camera over the FADE s either side of t, held at the ends of t's shot, for the signs' fades over its moves. */
function sweepAt(plan: Plan, t: number): Wd.Sweep {
  const from = Math.max(0, ...CUTS.filter((c) => c <= t));
  const to = Math.min(DURATION, ...CUTS.filter((c) => c > t)) - CUT;
  const times = Array.from({ length: 2 * Wd.FADE_STEPS + 1 }, (_, i) => clamp(t + ((i - Wd.FADE_STEPS) / Wd.FADE_STEPS) * Wd.FADE, from, to));
  return { times, cams: times.map((τ) => shotAt(plan, τ)) };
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

// --- The street's fixtures -----------------------------------------------------------------------------------------------
//
// The road's pillars (Rush Hour's, about 300 px apart as on its own road) stand where they hide no door, no sign and no
// garage; the movers work at the kerb in front of them, so none hides what a mover carries. October's lamp posts each
// stand in front of a pillar, so a lamp hides nothing its pillar doesn't. JPMorgan's ramp, the film's only one, is a drive in the bank's stone from its garage up
// to the road's near lane, its deck spanning from the street to the road with no pier (one would stand in the near
// lane and run down through the captions as the ride frames up), so the street shows under it and nothing that drives
// along behind it is lost; it ends in front of the bank, leaving DeFi Development's nameplate whole. It's there all
// year; only its garage stays shut until December.

const PILLARS = [-110, 200, 410, 800, 1066, 1386, 1700, 2006, 2316] as const;
const PILLAR_HALF = 18;
/** The ramp's foot, in the street's near lane, and its top, where it meets the road's near lane; its deck's depth. */
const RAMP = { x0: 130, x1: 500, deck: 24 } as const;
/** The ramp's surface at x, where wheels on it touch. */
const rampY = (x: number) => lerp(LANE.near, ROAD.near, easeInOut(clamp((x - RAMP.x0) / (RAMP.x1 - RAMP.x0))));

/** The road over [x0, x1]: the world's deck, without the pillars it would stand every 300 px from 0, on ours. */
function drawRoad(g: G, s: Street, x0: number, x1: number): void {
  g.save();
  g.beginPath();
  g.rect(x0 - 10, ROAD.base - 4000, x1 - x0 + 20, 4000);
  g.clip();
  Wd.drawRoad(g, s, x0, x1);
  g.restore();
  for (const x of PILLARS) {
    if (x < x0 - 30 || x > x1 + 30) continue;
    g.fillStyle = s.deckLo;
    g.fillRect(x - PILLAR_HALF, ROAD.base, 2 * PILLAR_HALF, Wd.KERB + 8 - ROAD.base);
    g.fillStyle = 'rgba(8, 6, 30, 0.16)';
    g.fillRect(x + 4, ROAD.base, PILLAR_HALF - 4, Wd.KERB + 8 - ROAD.base);
    g.fillStyle = s.deck;
    g.fillRect(x - 24, ROAD.base, 48, 6);
  }
}
/** The ramp: its deck's side to us in the bank's stone (shaded as everything under the road is), its underside in
 *  shadow and its coping along the top; at its foot the deck meets the street. */
function drawRamp(g: G, s: Street): void {
  const ground = Wd.NEAR_KERB + 4;
  const top = (x: number) => rampY(x) - 2;
  const under = (x: number) => Math.min(ground, top(x) + RAMP.deck);
  const stone = Wd.mix(Wd.lit(s, s.stone), s.shade, 0.42 * (1 - 0.4 * s.dim));
  g.fillStyle = stone;
  g.beginPath();
  for (let x = RAMP.x0; x <= RAMP.x1; x += 5) g.lineTo(x, top(x));
  for (let x = RAMP.x1; x >= RAMP.x0; x -= 5) g.lineTo(x, under(x));
  g.closePath();
  g.fill();
  const edge = (y: (x: number) => number, from: number) => {
    g.beginPath();
    for (let x = from; x <= RAMP.x1; x += 5) g.lineTo(x, y(x));
    g.stroke();
  };
  let lift = RAMP.x0;
  while (under(lift) >= ground) lift += 5;
  g.strokeStyle = Wd.mix(stone, s.shade, 0.45);
  g.lineWidth = 4;
  edge((x) => under(x) - 2, lift);
  g.strokeStyle = Wd.lit(s, s.stone);
  g.lineWidth = 9;
  edge((x) => top(x) + 3, RAMP.x0);
}
// --- Traffic -----------------------------------------------------------------------------------------------------------
//
// The road's cars all move together, so none closes on another: every car on a scene's road covers the same distance
// D(t), and a car that joined at X_IN when the road had covered d0 is at X_IN + D(t) − d0. A lane's cars come a gap
// apart, the gap set by the day's turnover against Ep 4's TRUMP weekend, the busiest week the road has carried, so the
// road runs on from where Ep 4 left it. Both lanes' cars come as one stream, half the gap apart and never closer than
// CAR_ROOM, each mostly in the other lane from the one before it: the lanes are only 23 px apart, so a car beside one in
// the next lane covers it as surely as one too close behind it in its own, and this way no car's body ever overlaps
// another's. The gale's road speeds up on "crashed", and from then its cars come twice as close, streaming in from the
// left edge of the frame; they ease back to their pace as the gale drops and come as close on through the funds, the
// same shot, until November's come with the cut in to the queue. Each scene's road is built on its own, already full
// when the scene cuts in.

const V = 230;
const STORM_V = 340;
/** December's evening pace, so the sedan's ride runs the length of the street by the title. */
const DEC_V = 150;
const X_IN = -320;
const X_OUT = 2400;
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

/** The road's speed: v, then over each ramp in turn, from its a to its b, evenly up (or down) to its v. */
interface Flow {
  v: number;
  ramps: readonly { a: number; b: number; v: number }[];
}
const steady = (v: number): Flow => ({ v, ramps: [] });
/** The distance the road's cars have covered by t (0 at t = 0, before any change of speed). */
function dist(f: Flow, t: number): number {
  let d = 0;
  let from = 0;
  let v = f.v;
  for (const r of f.ramps) {
    if (t <= r.a) break;
    const e = Math.min(t, r.b) - r.a;
    d += v * (r.a - from) + v * e + ((r.v - v) * e * e) / (2 * (r.b - r.a));
    if (t < r.b) return d;
    from = r.b;
    v = r.v;
  }
  return d + v * (t - from);
}

/** A car on the road: at X_IN + D(t) − d0. */
interface RoadCar {
  id: number;
  lane: 0 | 1;
  d0: number;
}
type Kind = 'april' | 'may' | 'sept' | 'storm' | 'funds' | 'december';
interface Segment {
  kind: Kind;
  t0: number;
  t1: number;
  flow: Flow;
  road: RoadCar[];
}

/** No two of a road's cars come closer than this, middle to middle, in either lane (a car is about 77 px long). */
const CAR_ROOM = 92;

/** The times the road's cars pass x = ref: one whenever the road has covered the moment's gap (jittered, and never
 *  under CAR_ROOM) since the last. */
function passTimes(from: number, to: number, gap: (τ: number) => number, f: Flow, seed: number): number[] {
  const out: number[] = [];
  let last = dist(f, from) - gap(from) * hash(seed * 3.3 + 0.7);
  let k = 0;
  for (let τ = from; τ < to; τ += TICK) {
    const d = dist(f, τ);
    if (d - last < Math.max(CAR_ROOM, gap(τ) * (0.78 + 0.44 * hash(k * 7.13 + seed)))) continue;
    out.push(τ);
    last = d;
    k++;
  }
  return out;
}

/** A scene's road at a lane's gap: one stream, half that gap apart, three cars in four changing lane from the last. */
function buildRoad(kind: Kind, t0: number, t1: number, gap: (τ: number) => number, flow: Flow, id: () => number, ref = 700): Segment {
  const pre = (X_OUT - X_IN) / flow.v + 1;
  let lane: 0 | 1 = hash(t0 * 1.7 + 0.3) < 0.5 ? 0 : 1;
  const road = passTimes(t0 - pre, t1 + 2, (τ) => gap(τ) / 2, flow, 23 + t0).map((τ, k): RoadCar => {
    if (hash(k * 5.71 + t0) < 0.75) lane = lane === 0 ? 1 : 0;
    return { id: id(), lane, d0: dist(flow, τ) - (ref - X_IN) };
  });
  return { kind, t0, t1, flow, road };
}

const xOf = (seg: Segment, c: RoadCar, t: number) => X_IN + dist(seg.flow, t) - c.d0;
const segAt = (plan: Plan, t: number) => plan.segs.find((sg) => t >= sg.t0 && t < sg.t1);

/** The gale night and the funds after it, one shot: the road at a normal day's traffic until "crashed", then at Oct
 *  10's, twice as busy, and faster, easing back to its pace as the gale drops (CALM) and as busy on to the cut in to the
 *  queue. The denser cars are those that pass the frame's left edge from "crashed" on, so they stream in from the left. */
function buildStorm(story: Story, max: number, id: () => number): Segment {
  const dense = gapOf(story.trafficDay(NEWS.crash), max);
  const normal = gapOf(story.trafficNormal, max);
  const flow: Flow = { v: V, ramps: [{ a: B.crashed, b: B.crashed + 0.6, v: STORM_V }, { a: CALM[0], b: CALM[1], v: V }] };
  const left = GALE[1] - W / 2 / GALE[0];
  return buildRoad('storm', S.crash, NOV_AT, (τ) => (τ < B.crashed ? normal : dense), flow, id, left);
}

/** December: the sedan merges into a gap the road keeps for it, no car in either lane within SLOT of it (everything
 *  moves together, so it rides between the same two cars all the way to the title). */
const SLOT = 150;
function buildDecember(story: Story, max: number, id: () => number): Segment {
  const flow = steady(DEC_V);
  const seg = buildRoad('december', S.bank, DURATION + 1, () => gapOf(story.traffic(NEWS.jpm), max), flow, id);
  const dv = dist(flow, MERGE) - (RAMP.x1 - X_IN);
  seg.road = seg.road.filter((c) => Math.abs(c.d0 - dv) >= SLOT);
  return seg;
}

// --- The plan ----------------------------------------------------------------------------------------------------------

export interface Plan {
  segs: Segment[];
  /** Coins in each vault once its stack stops. */
  coins: { forward: number; defi: number; upexi: number };
  /** The gale's bets, lying in the street until it tears them up. */
  slips: Slip[];
}

export function planFilm(story: Story): Plan {
  const max = story.trafficMax;
  let n = 1;
  const id = () => n++;
  const apr = gapOf(story.trafficMonth('2025-04'), max);
  const may = gapOf(story.traffic(NEWS.essay), max);
  const sep = gapOf(story.traffic(NEWS.forward), max);
  const nov = gapOf(story.trafficMonth('2025-11'), max);
  // Each stack, its top coin's face included, has to fit its vault window, and each hook coin has its beat.
  for (const [k, c] of Object.entries(story.coins)) if (c * Wd.COIN.th + Wd.COIN.ry + 2 > Wd.STACK_ROOM) throw new Error(`The ${k} stack (${c} coins) overflows its vault window.`);
  if (story.coins.defi !== DEFI_COINS.length || story.coins.upexi !== UPEXI_COINS.length) throw new Error('The hook has a beat for each of DeFi Development’s and UPEXI’s coins; the stacks no longer match them.');
  return {
    coins: story.coins,
    slips: planSlips(),
    segs: [
      buildRoad('april', 0, S.anatoly, () => apr, steady(V), id),
      buildRoad('may', S.anatoly, S.tenant, () => may, steady(V), id),
      buildRoad('sept', S.tenant, S.crash, () => sep, steady(V), id),
      buildStorm(story, max, id),
      buildRoad('funds', NOV_AT, S.bank, () => nov, steady(V), id),
      buildDecember(story, max, id),
    ],
  };
}

// --- What has moved in -------------------------------------------------------------------------------------------------

/** The coins in a vault at t: the ones landed, and the next one falling in over its last 0.45 s. */
function coinsAt(lands: readonly number[], t: number): number {
  let n = 0;
  for (const l of lands) {
    if (t >= l) n++;
    else return n + clamp(1 - (l - t) / 0.45);
  }
  return n;
}
function fwdLands(plan: Plan): number[] {
  const n = plan.coins.forward;
  return Array.from({ length: n }, (_, k) => lerp(FWD_STACK[0], FWD_STACK[1], k / Math.max(1, n - 1)));
}

/** The street's state at t. No tenant's name lights and no window lights on its arrival (Ep 2's shops light up as they
 *  plug in): a moved-in tenant's windows and door are lit only at night, all scene long. JPMorgan's carved name never
 *  lights; its garage opens in December. */
function lookAt(plan: Plan, t: number): Wd.StreetLook {
  const night = nightAt(t);
  const tenant = (moved: boolean, lands: readonly number[], open = 0): Wd.Tenancy => ({ lit: moved ? night : 0, name: 0, lease: 0, coins: coinsAt(lands, t), door: moved ? night : 0, open });
  const swing = t < CUT_WIDE ? 0.9 * easeInOut(prog(t, DOOR.open[0], DOOR.open[1])) * (1 - easeInOut(prog(t, DOOR.shut[0], DOOR.shut[1]))) : 0;
  return {
    defi: tenant(true, DEFI_COINS, swing),
    upexi: tenant(true, UPEXI_COINS),
    forward: tenant(t >= S.tenant, fwdLands(plan)),
    funds: { ...tenant(t >= S.bank, []), day: 0, bare: t >= QUEUE_CUT && t < S.bank },
    // The bank's windows stay dark, as on October's night: only its garage lights, as it opens. (Lit, its arches would
    // pass under the corner's date as the ride sets off.)
    jpm: { name: 0, frieze: 1 - easeInOut(prog(t, NAME_OUT[0], NAME_OUT[1])), lit: 0, garage: easeInOut(prog(t, GARAGE[0], GARAGE[1])) },
  };
}

/** A treasury's vault window bars: a sliding gate of steel bars on rails, bunched at the window's right side until its
 *  stack is in, then slid shut across it (`shut` 0..1), evenly or with each bar's left edge at `at`. */
function vaultBars(g: G, s: Street, b: Box, shut: number, at?: readonly number[]): void {
  const steel = Wd.lit(s, '#8a92a4');
  const lo = Wd.mix(steel, '#0b0d24', 0.4);
  const n = at?.length ?? 7;
  const bw = 5;
  const e = easeInOut(clamp(shut));
  g.fillStyle = lo;
  g.fillRect(b.x - 3, b.y + 1, b.w + 6, 5);
  g.fillRect(b.x - 3, b.y + b.h - 6, b.w + 6, 5);
  for (let i = 0; i < n; i++) {
    const open = b.x + b.w - bw - 2 - (n - 1 - i) * 2.6;
    const closed = at?.[i] ?? b.x + 7 + (i * (b.w - 14 - bw)) / (n - 1);
    const x = lerp(open, closed, e);
    g.fillStyle = steel;
    g.fillRect(x, b.y + 2, bw, b.h - 4);
    g.fillStyle = T.withAlpha(s.rim, 0.32);
    g.fillRect(x, b.y + 2, 1.6, b.h - 4);
  }
}
const barsShut = (k: keyof typeof BARS, t: number) => prog(t, BARS[k][0], BARS[k][1]);

/** The columned hall's double doors swinging in on "opened" (world.ts draws them shut), onto its dim hall. */
function hallDoors(g: G, s: Street, t: number): void {
  const open = easeInOut(prog(t, HALL_OPEN[0], HALL_OPEN[1]));
  if (open <= 0.01 || t >= S.bank) return;
  const d = F.funds.door;
  g.fillStyle = Wd.mix(s.dark, '#7a6a58', 0.3);
  g.fillRect(d.x, d.y, d.w, d.h);
  const leaf = (d.w / 2) * (1 - 0.8 * open);
  g.fillStyle = Wd.lit(s, '#3a3242');
  g.fillRect(d.x, d.y, leaf, d.h);
  g.fillRect(d.x + d.w - leaf, d.y, leaf, d.h);
}

// --- The signs by the doors ----------------------------------------------------------------------------------------------
//
// Each building to let has a FOR LEASE board hung by its door, at a mover's reach; moving in, the mover takes it down
// and screws the tenant's nameplate up in its place, cream on dark slate, never lit. FORWARD INDUSTRIES', the largest
// tenant's, is the widest. Lettering is left off where it would be smaller than 22 px on the stage, and a sign shows
// whole, board and lettering together, or not at all: each fades out as one before a frame's edge or the caption band
// would cut it, and comes in only once whole. Carried, every sign is drawn big enough to read.

interface PlateSpec {
  lines: readonly string[];
  size: number;
  /** Lettering set this much condensed, to fit beside its door. */
  squeeze: number;
  side: 'left' | 'right';
}
const PLATES: Record<Wd.Tenant, PlateSpec> = {
  defi: { lines: ['DEFI', 'DEVELOPMENT'], size: 22, squeeze: 0.86, side: 'left' },
  upexi: { lines: ['UPEXI'], size: 24, squeeze: 1, side: 'left' },
  forward: { lines: ['FORWARD', 'INDUSTRIES'], size: 25, squeeze: 1, side: 'left' },
  funds: { lines: ['SOL', 'FUNDS'], size: 24, squeeze: 1, side: 'left' },
};
const TENANTS = ['defi', 'upexi', 'forward', 'funds'] as const;
/** The signs' middles, under the road at a mover's reach, and their clearance from the door's frame. */
const SIGN_Y = 640;
const SIGN_GAP = 12;
const BOARD = { w: 98, h: 64, size: 24 } as const;
const MIN_TEXT = 21.5;
const EDGE = 10;

interface Placard {
  box: Box;
  lines: readonly string[];
  size: number;
  squeeze: number;
  baselines: number[];
}
const placards = new Map<Wd.Tenant, { plate: Placard; board: Placard }>();
/** Each tenant's nameplate and board, sized to their lettering beside its door (measured once). */
function placardsOf(g: G, k: Wd.Tenant): { plate: Placard; board: Placard } {
  const have = placards.get(k);
  if (have) return have;
  const p = PLATES[k];
  const d = F[k].door;
  const make = (lines: readonly string[], size: number, squeeze: number, w0?: number): Placard => {
    setFont(g, size, 800, 0.5);
    const text = Math.max(...lines.map((ln) => g.measureText(ln).width)) * squeeze;
    const w = w0 ?? text + 0.8 * size;
    const lineH = size * 1.08;
    const h = (lines.length - 1) * lineH + 0.74 * size + 0.84 * size;
    const x = p.side === 'left' ? d.x - SIGN_GAP - w : d.x + d.w + SIGN_GAP;
    const y = SIGN_Y - h / 2;
    return { box: { x, y, w, h }, lines, size, squeeze, baselines: lines.map((_, i) => y + 0.42 * size + 0.74 * size + i * lineH) };
  };
  const plate = make(p.lines, p.size, p.squeeze);
  const board = make(['FOR', 'LEASE'], BOARD.size, 1, BOARD.w);
  // The board hangs where the plate goes, as near the door as the plate's middle allows.
  const mid = plate.box.x + plate.box.w / 2;
  const bx = p.side === 'left' ? Math.min(mid - BOARD.w / 2, d.x - SIGN_GAP - BOARD.w) : Math.max(mid - BOARD.w / 2, d.x + d.w + SIGN_GAP);
  board.box = { ...board.box, x: bx };
  const both = { plate, board };
  placards.set(k, both);
  return both;
}

/** What's over the stage this frame (the corner, the alert), for the signs. */
let covers: readonly Wd.Shield[] = [];
/** The top of the caption band, the bottom 90 px, which no sign enters. */
const BAND = H - 90;
/** How much of a sign to show: 1 while its box sits EDGE px or more inside the stage, above the caption band and clear
 *  of the covers, down to 0 at an edge or under one, and over a camera move eased over FADE s (as world.ts does for its
 *  own lettering); one carried has its middle at `moved` at a time. */
function wholeOnStage(g: G, b: Box, moved?: (t: number) => Pt): number {
  const m = g.getTransform();
  const k = g.canvas.width / W;
  const pts = [[b.x, b.y], [b.x + b.w, b.y], [b.x, b.y + b.h], [b.x + b.w, b.y + b.h]].map(([x, y]) => ({ x: (m.a * x + m.c * y + m.e) / k, y: (m.b * x + m.d * y + m.f) / k }));
  const inside = (ps: readonly Pt[]) => clamp(Math.min(...ps.map((p) => Math.min(p.x, W - p.x, p.y, BAND - p.y))) / EDGE);
  let show = Wd.swept(pts, inside, moved);
  const xs = pts.map((p) => p.x);
  const ys = pts.map((p) => p.y);
  const [x0, y0, x1, y1] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  for (const c of covers) {
    if (c.coinsOnly) continue;
    const gap = Math.max(c.x0 - x1, x0 - c.x1, c.y0 - y1, y0 - c.y1);
    show *= 1 - c.a * (1 - clamp(gap / EDGE));
  }
  return show;
}

/** A placard: dark slate with a cream rule and cream lettering, no light of its own; `screws` of its four corner screws
 *  in (a nameplate), or a board with its cord (hung from its nail, `nail`, until it's taken down). */
function drawPlacard(g: G, s: Street, p: Placard, a: number, kind: 'plate' | 'board', screws = 0, nail = false): void {
  if (a <= 0.01) return;
  const { x, y, w, h } = p.box;
  g.save();
  g.globalAlpha *= clamp(a);
  if (kind === 'board') {
    g.strokeStyle = T.withAlpha(s.rim, 0.5);
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(x + 12, y);
    g.lineTo(x + w / 2, y - 12);
    g.lineTo(x + w - 12, y);
    g.stroke();
    if (nail) {
      g.fillStyle = Wd.lit(s, '#5d6474');
      g.beginPath();
      g.arc(x + w / 2, y - 12, 2.4, 0, TAU);
      g.fill();
    }
  }
  g.fillStyle = Wd.mix(kind === 'plate' ? '#29303d' : '#2c3040', s.shade, s.dim * 0.4);
  g.beginPath();
  g.roundRect(x, y, w, h, 4);
  g.fill();
  g.strokeStyle = Wd.mix(CREAM, s.shade, 0.2);
  g.lineWidth = 1.6;
  g.beginPath();
  g.roundRect(x + 3, y + 3, w - 6, h - 6, 3);
  g.stroke();
  if (kind === 'plate') {
    g.fillStyle = Wd.lit(s, '#a3aaba');
    for (const [cx, cy] of [[x + 7, y + 7], [x + w - 7, y + 7], [x + 7, y + h - 7], [x + w - 7, y + h - 7]].slice(0, Math.floor(screws))) {
      g.beginPath();
      g.arc(cx, cy, 2.1, 0, TAU);
      g.fill();
    }
  }
  const px = Math.hypot(g.getTransform().a, g.getTransform().b) / (g.canvas.width / W);
  const big = clamp((p.size * px - MIN_TEXT) / 0.5);
  if (big > 0.01) {
    g.globalAlpha *= big;
    setFont(g, p.size, 800, 0.5);
    g.textAlign = 'center';
    g.textBaseline = 'alphabetic';
    g.fillStyle = Wd.mix(CREAM, s.shade, 0.12 + 0.2 * s.dim);
    p.lines.forEach((ln, i) => {
      g.save();
      g.translate(x + w / 2, 0);
      g.scale(p.squeeze, 1);
      g.fillText(ln, 0, p.baselines[i]);
      g.restore();
    });
  }
  g.restore();
}

/** A swap at `a` takes SWAP_T s: the board comes off its nail and down the lower lane into the mover's free hand while
 *  the nameplate goes up from it along the upper lane into the board's place, so neither ever covers the other; from
 *  a + 0.42 the plate's four screws go in, 0.08 s apart. */
const SWAP_T = 0.36;
const SCREWS = [0.42, 0.5, 0.58, 0.66] as const;
/** The signs on the walls: each board on its nail until its swap, each nameplate once it's up. (In between, and in the
 *  movers' hands, the movers draw them.) They hang in one row, so they're measured against the frame's top and bottom
 *  as the row's tallest sign is: a tilt fades the row out at the caption band together, not board by board. */
function signs(g: G, s: Street, t: number): void {
  const half = Math.max(...TENANTS.flatMap((k) => Object.values(placardsOf(g, k)).map((p) => p.box.h))) / 2;
  const inRow = (b: Box): Box => ({ ...b, y: SIGN_Y - half, h: 2 * half });
  for (const k of TENANTS) {
    const { plate, board } = placardsOf(g, k);
    const a = SWAP[k];
    if (t < a) drawPlacard(g, s, board, wholeOnStage(g, inRow(board.box)), 'board', 0, true);
    else if (t >= a + SWAP_T) drawPlacard(g, s, plate, wholeOnStage(g, inRow(plate.box)), 'plate', SCREWS.filter((d) => t >= a + d).length);
  }
}

/** A placard in someone's hands or in the air: drawn at `c` of its size, its middle at `at`. */
interface Carried {
  p: Placard;
  kind: 'plate' | 'board';
  c: number;
  at: Pt;
}
const midOf = (b: Box): Pt => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
function drawCarried(g: G, s: Street, it: Carried, moved: (t: number) => Pt): void {
  const mid = midOf(it.p.box);
  g.save();
  g.translate(it.at.x, it.at.y);
  g.scale(it.c, it.c);
  g.translate(-mid.x, -mid.y);
  drawPlacard(g, s, it.p, wholeOnStage(g, it.p.box, moved), it.kind);
  g.restore();
}

// --- The people and the vehicles ------------------------------------------------------------------------------------------

/** The far pavement, where people walk up to the doors. */
const FAR_WALK = 704;
interface Placed {
  y: number;
  draw: () => void;
}
const smooth = (p: number) => p * p * (3 - 2 * p);
/** A path of (t, x) keys, eased from one to the next; its x at t, and whether it's moving. */
function along(keys: Keys, t: number): { x: number; moving: boolean; dir: 1 | -1 } {
  let i = 0;
  while (i < keys.length - 1 && t >= keys[i + 1][0]) i++;
  const [t0, x0] = keys[i];
  const next = keys[i + 1];
  if (!next || t < t0) return { x: x0, moving: false, dir: 1 };
  const [t1, x1] = next;
  return { x: lerp(x0, x1, smooth(prog(t, t0, t1))), moving: t < t1 && Math.abs(x1 - x0) > 1, dir: x1 >= x0 ? 1 : -1 };
}
/** Something held in a person's free hand, kept facing the right way when they face left. */
const held = (face: 1 | -1, draw: (g: G) => void) => (g: G, x: number, y: number) => {
  g.save();
  g.translate(x, y);
  g.scale(face, 1);
  draw(g);
  g.restore();
};
/** A coin carried in, at x in the world: big enough in a hand to read as a coin from across the street, its SOL 22 px
 *  in the close shots (the hook's doorway, the queue). Its SOL shows only while the coin is clear of the road's pillars
 *  and of `edge` (the jamb a queue files in behind), so none is ever seen sliced by one. (drawSolCoin letters only a
 *  coin turned more than 0.45 toward us, so the coin squeezed to that and stretched back is the same coin, bare.) */
const COIN_R = 12.5;
function coinAt(x: number, edge = -Infinity): (g: G) => void {
  const clear = Math.min(clamp((x - COIN_R - edge) / EDGE), ...PILLARS.map((p) => clamp((Math.abs(x - p) - PILLAR_HALF - COIN_R) / EDGE)));
  return (g) => {
    if (clear < 1) {
      g.save();
      g.scale(1 / 0.45, 1);
      Wd.drawSolCoin(g, 0, 0, COIN_R, 0.45);
      g.restore();
    }
    if (clear > 0.01) {
      g.save();
      g.globalAlpha *= clear;
      Wd.drawSolCoin(g, 0, 0, COIN_R, 1);
      g.restore();
    }
  };
}

/** The movers: each stands at the kerb by its tenant's board, facing it, with the nameplate at their side, puts it up in
 *  the board's place and keeps the board. DeFi Development's is there from the start and walks off left with the board
 *  once the plate is screwed on; UPEXI's and Forward's climb out of their vans' cabs and, once the plate is up, walk
 *  back with the board and climb in again, before the hold (out of the wide frames on foot would take seconds); the
 *  hall's is there by the cold morning. They work at the kerb, in front of the road's pillars, so no pillar cuts what
 *  they carry. Nothing they carry ever covers their face: close by the board, the plate goes over their head and the
 *  board comes across in front of them from the chin down; standing back from it (`aside`), the two change places at
 *  their front, clear of them. */
interface Mover {
  look: Wd.PersonLook;
  path: Keys;
  /** In the street over this span, fading in over its first 0.2 s (out of their van's cab, or at the start). */
  show: readonly [number, number];
  /** Back into their van's cab as `show` ends, fading out over its last 0.2 s (otherwise a cut ends it). */
  cab?: boolean;
  /** Which way they face at the board. */
  face: 1 | -1;
  /** Standing a placard's width back from the board, holding what they carry on the board's side. */
  aside?: boolean;
}
const MOVER_A: Wd.PersonLook = { skin: '#c68a5e', coat: '#3e6a8a', hair: '#2a2024' };
const MOVER_B: Wd.PersonLook = { skin: '#f1c9a5', coat: '#35607e', hair: '#8a5a30' };
const MOVERS: Record<Wd.Tenant, Mover> = {
  // Standing aside: DeFi Development's a placard's width left of its board, so it walks off with the board behind it,
  // the two out of the frame together before the camera tilts up; UPEXI's by the van's cab, right of its board; the
  // hall's in front of the pillar left of its board, clear of Forward's doorway behind them, walking off left with the
  // board once the plate is up, gone by the cut in to the queue.
  defi: { look: MOVER_A, path: [[0, 450], [SWAP.defi + SWAP_T + 0.34, 450], [SWAP.defi + 2.35, 320]], show: [0, CUT_WIDE], face: 1, aside: true },
  upexi: { look: MOVER_B, path: [[VAN_U.stop + 0.05, 1036], [SWAP.upexi + 0.7, 1036], [SWAP.upexi + 0.95, 1052]], show: [VAN_U.stop + 0.05, SWAP.upexi + 1], face: -1, aside: true, cab: true },
  forward: { look: MOVER_A, path: [[VAN_F.stop + 0.02, 1350], [SWAP.forward - 0.05, 1284], [SWAP.forward + 0.46, 1284], [SWAP.forward + 1, 1350]], show: [VAN_F.stop + 0.02, SWAP.forward + 1.05], face: -1, cab: true },
  funds: { look: MOVER_B, path: [[MORNING[0], 1378], [SWAP.funds + SWAP_T + 0.2, 1378], [QUEUE_CUT + 1.5, 1230]], show: [MORNING[0], QUEUE_CUT], face: 1, aside: true },
};
const MOVER_K = 1;
const MOVER_Y = Wd.KERB;
/** What a mover carries rides at their side, its near edge NEAR px from their middle, its foot at CARRY_FOOT (clear of
 *  a van's box beside it): the nameplate before the swap and the board after, on the side behind them as they face the
 *  board (aside, on the board's side). It stays on that side when they turn, so it never jumps from hand to hand. */
const NEAR = 12;
const CARRY_FOOT = 670;
/** Carried, a placard is drawn as small as keeps its lettering LEGIBLE px on the stage in every frame it's carried in. */
const LEGIBLE = 22.5;
/** The least zoom over [t0, t1). */
function leastZoom(t0: number, t1: number): number {
  let z = Infinity;
  for (let t = t0; t < t1 - 0.005; t += 0.02) z = Math.min(z, keyedShot(t).zoom);
  return z;
}
const CARRY = Object.fromEntries(
  TENANTS.map((k) => {
    const m = MOVERS[k];
    return [k, { plate: Math.min(1, LEGIBLE / (PLATES[k].size * leastZoom(m.show[0], SWAP[k]))), board: Math.min(1, LEGIBLE / (BOARD.size * leastZoom(SWAP[k], m.show[1]))) }];
  }),
) as Record<Wd.Tenant, { plate: number; board: number }>;
/** The swap's two lanes: the plate's over the board's, LANE_GAP apart. Aside, both lie between the road's deck and the
 *  kerb; close by, the plate's clears the mover's hair and the board's starts at their chin, so their face shows. */
const LANE_TOP = 584;
const LANE_FOOT = 710;
const LANE_GAP = 6;
const HAIR = MOVER_Y - 72 * MOVER_K;
const CHIN = MOVER_Y - 53 * MOVER_K;
/** Where a mover at x carries a placard at c of its size, on `side`. */
const carriedAt = (x: number, side: number, p: Placard, c: number): Pt => ({ x: x + side * (NEAR + (p.box.w * c) / 2), y: CARRY_FOOT - (p.box.h * c) / 2 });
/** What a mover at x holds at t: the nameplate, the two in the swap, then the board. In the swap the board comes off
 *  its nail, shrinking to its carried size, and drops to the lower lane, the plate rises to the upper; only once both
 *  are in their lanes do they pass each other, then the board comes up into the hand and the plate settles into the
 *  board's place, growing to its own size. */
function carriedOf(g: G, k: Wd.Tenant, x: number, t: number): Carried[] {
  const { plate, board } = placardsOf(g, k);
  const m = MOVERS[k];
  const a = SWAP[k];
  const c = CARRY[k];
  const side = m.aside ? m.face : -m.face;
  if (t < a) return [{ p: plate, kind: 'plate', c: c.plate, at: carriedAt(x, side, plate, c.plate) }];
  if (t >= a + SWAP_T) return [{ p: board, kind: 'board', c: c.board, at: carriedAt(x, side, board, c.board) }];
  const u = prog(t, a, a + SWAP_T);
  const hp = plate.box.h * c.plate;
  const hb = board.box.h * c.board;
  const split = (LANE_TOP + hp + LANE_FOOT - hb) / 2;
  const hi = m.aside ? split - LANE_GAP / 2 - hp / 2 : HAIR - LANE_GAP / 2 - hp / 2;
  const lo = m.aside ? split + LANE_GAP / 2 + hb / 2 : CHIN + hb / 2;
  const across = smooth(clamp((u - 0.1) / 0.7));
  const off = smooth(clamp(u / 0.25));
  const on = smooth(clamp((u - 0.75) / 0.25));
  const lane = (from: number, at: number, to: number) => (u < 0.75 ? lerp(from, at, off) : lerp(at, to, on));
  const b0 = midOf(board.box);
  const b1 = carriedAt(x, side, board, c.board);
  const p0 = carriedAt(x, side, plate, c.plate);
  const p1 = midOf(plate.box);
  return [
    { p: board, kind: 'board', c: lerp(1, c.board, off), at: { x: lerp(b0.x, b1.x, across), y: lane(b0.y, lo, b1.y) } },
    { p: plate, kind: 'plate', c: lerp(c.plate, 1, on), at: { x: lerp(p0.x, p1.x, across), y: lane(p0.y, hi, p1.y) } },
  ];
}
function movers(g: G, s: Street, t: number, street: Placed[]): void {
  for (const k of TENANTS) {
    const m = MOVERS[k];
    if (t < m.show[0] || t >= m.show[1]) continue;
    const p = along(m.path, t);
    const face = p.moving ? p.dir : m.face;
    const fade = easeOut(prog(t, m.show[0], m.show[0] + 0.2)) * (m.cab ? 1 - smooth(prog(t, m.show[1] - 0.2, m.show[1])) : 1);
    const items = carriedOf(g, k, p.x, t);
    // The hand behind them holds what's on that side; turned round, the raised hand holds it.
    const behind = items.some((it) => (it.at.x - p.x) * face < 0);
    street.push({
      y: MOVER_Y,
      draw: () => {
        g.save();
        g.globalAlpha *= fade;
        Wd.drawPerson(g, s, p.x, MOVER_Y, MOVER_K, m.look, { face, open: 0, up: p.moving ? 0 : 0.25, walk: p.moving ? t * 9 + k.length : NaN, wind: 0, carry: behind ? () => {} : undefined }, t);
        // Where each is carried to at a time, so it fades as it's carried out of the frame (on its wall, off the mover).
        for (const it of items) drawCarried(g, s, it, (τ) => carriedOf(g, k, along(m.path, τ).x, τ).find((o) => o.p === it.p)?.at ?? midOf(it.p.box));
        g.restore();
      },
    });
  }
}

/** The hook's suit, walking his coin in to DeFi Development's door and through it. */
const SUIT_LOOK: Wd.PersonLook = { skin: '#f1c9a5', coat: '#2c3140', hair: '#3a2a20', tie: '#9a2a3a' };
function hookSuit(g: G, s: Street, t: number, far: Placed[]): void {
  if (t >= DOOR.shut[0] || t < SUIT_WALK.from) return;
  const door = F.defi.door.x + F.defi.door.w / 2;
  const u = prog(t, SUIT_WALK.from, B.stock);
  const x = lerp(SUIT_WALK.x, door, u);
  const gone = prog(t, B.stock, B.stock + 0.3);
  far.push({
    y: FAR_WALK,
    draw: () => {
      g.save();
      g.globalAlpha *= (1 - gone) * easeOut(prog(t, SUIT_WALK.from, SUIT_WALK.from + 0.3));
      Wd.drawPerson(g, s, x, FAR_WALK - 2 - 3 * gone, 1 - 0.06 * gone, SUIT_LOOK, { face: -1, open: 0, up: 0, walk: u < 1 ? t * 9 : NaN, wind: 0, carry: held(-1, coinAt(x + 22)) }, t);
      g.restore();
    },
  });
}

/** Ep 4's drivers, one stepping out into each treasury's doorway as the gale drops, on "None", "big" and "vaults", and
 *  standing there: none of the big vaults sold. */
const SUITS: readonly Wd.PersonLook[] = [
  { skin: '#8d5a3b', coat: '#232a3c', hair: '#141016', tie: '#3a5aa0' },
  { skin: '#e0a878', coat: '#36373f', hair: '#8a8a92', tie: '#6a3a7a' },
  { skin: '#f1c9a5', coat: '#2c3140', hair: '#3a2a20', tie: '#9a2a3a' },
];
const DOORWAYS = [F.defi.door, F.upexi.door, F.forward.door] as const;
const SUITS_OUT = [B.none, word('funds', 'big'), word('funds', 'vaults')] as const;
function doorwaySuits(g: G, s: Street, t: number, far: Placed[]): void {
  if (t < SUITS_OUT[0] || t >= S.bank) return;
  for (const [i, d] of DOORWAYS.entries()) {
    // Out of the dark inside onto the doorstep: the hook's suit going in at its door, the other way.
    const u = easeOut(prog(t, SUITS_OUT[i], SUITS_OUT[i] + 0.4));
    if (u <= 0) continue;
    far.push({
      y: FAR_WALK - 1,
      draw: () => {
        g.save();
        g.globalAlpha *= u;
        Wd.drawPerson(g, s, d.x + d.w / 2, FAR_WALK - 3 - 3 * (1 - u), 1 - 0.06 * (1 - u), SUITS[i], { face: i === 1 ? -1 : 1, open: 0, up: 0, walk: u < 1 ? t * 9 : NaN, wind: 0 }, t);
        g.restore();
      },
    });
  }
}

/** The funds' queue in winter coats and scarves along the far pavement, from the hall's door away to the right past
 *  the frame's edge, each with a coin in hand (a coin carried in is money moving in): waiting at the door by morning,
 *  then from its opening filing in one at a time, each stepping up into the doorway and on in behind its left jamb,
 *  while another joins the back, out of the frame. */
const QUEUE_LOOKS: readonly (Wd.PersonLook & { scarf: string })[] = [
  { skin: '#e0a878', coat: '#a8835a', hair: '#3a2a20', scarf: '#b8443c' },
  { skin: '#8d5a3b', coat: '#6c7080', hair: '#141016', scarf: '#e0b04a' },
  { skin: '#f1c9a5', coat: '#2f3a5c', hair: '#b0562e', scarf: '#5fb3a4' },
  { skin: '#5e3a28', coat: '#5c6046', hair: '#141016', scarf: '#d8d2c4' },
  { skin: '#f1c9a5', coat: '#6a3040', hair: '#d8c8a8', scarf: '#3d5a8a' },
  { skin: '#c68a5e', coat: '#3a3c46', hair: '#2a2024', scarf: '#c86a8a' },
];
const QUEUE_GAP = 58;
const QUEUE_EVERY = 0.7;
/** Enough people that the back of the queue stays out past the frame's right edge all scene. */
const QUEUE_LEN = 11;
function queue(g: G, s: Street, t: number, far: Placed[]): void {
  if (t < MORNING[0] || t >= S.bank) return;
  const fade = easeOut(prog(t, MORNING[0], MORNING[1]));
  const d = F.funds.door;
  const head = d.x + d.w / 2 + 12;
  const moved = Math.max(0, t - FILE_IN) * (QUEUE_GAP / QUEUE_EVERY);
  const walking = t > FILE_IN;
  const inside = Math.floor(moved / QUEUE_GAP);
  for (let j = Math.max(0, inside - 2); j < QUEUE_LEN + inside; j++) {
    const x = head + QUEUE_GAP * j - moved + 8 * (hash(j * 3.7 + 1) - 0.5);
    if (x + 40 < d.x) continue;
    const step = clamp((head - x) / 30);
    const look = QUEUE_LOOKS[Math.floor(hash(j * 7.31 + 2) * QUEUE_LOOKS.length)];
    far.push({
      y: FAR_WALK,
      draw: () => {
        g.save();
        g.globalAlpha *= fade;
        // Whoever steps in walks on behind the door's left jamb, coin and all.
        g.beginPath();
        g.rect(d.x, -1e4, 1e4, 2e4);
        g.clip();
        const y = FAR_WALK - 2 - 4 * step;
        const k = 1 - 0.06 * step;
        Wd.drawPerson(g, s, x, y, k, look, { face: -1, open: 0, up: 0, walk: walking ? t * 8 + j : NaN, wind: 0, carry: held(-1, coinAt(x + 22 * k, d.x)) }, t);
        // The scarf, round the neck and down the back.
        g.translate(x, y);
        g.scale(-k, k);
        g.fillStyle = Wd.lit(s, look.scarf);
        g.beginPath();
        g.roundRect(-10, -52, 20, 6, 3);
        g.roundRect(-11, -49, 5, 13, 2);
        g.fill();
        g.restore();
      },
    });
  }
}

/** A moving van's place: driving left along the far lane at v, braking evenly to a stop at `x` at `stop`. */
function vanX(stop: number, x: number, brake: number, v: number, t: number): number {
  const b = stop - brake;
  const half = (v * brake) / 2;
  if (t >= stop) return x;
  if (t >= b) return x + half * (1 - (t - b) / brake) ** 2;
  return x + half + v * (b - t);
}
/** Forward's van: in at the right edge on "largest", slowing evenly to its stop. */
function fwdVanX(t: number): number {
  const u = prog(t, VAN_F.enter, VAN_F.stop);
  const span = VAN_F.stop - VAN_F.enter;
  return VAN_F.x + VAN_F.d0 * (1 - u) ** 2 + (t < VAN_F.enter ? (2 * VAN_F.d0 * (VAN_F.enter - t)) / span : 0);
}
function movingVans(g: G, s: Street, t: number, street: Placed[]): void {
  const draw = (x: number, long: number) => () => {
    g.save();
    g.translate(x, 0);
    g.scale(-1, 1);
    Wd.drawMovingVan(g, s, 0, LANE.far, 1, long);
    g.restore();
  };
  if (t >= CUT_WIDE - 0.5 && t < S.anatoly) street.push({ y: LANE.far, draw: draw(vanX(VAN_U.stop, VAN_U.x, VAN_U.brake, VAN_U.v, t), VAN_U.long) });
  if (t >= S.tenant && t < S.crash) street.push({ y: LANE.far, draw: draw(fwdVanX(t), VAN_F.long) });
}

/** Ep 4's black sedans, parked in a row in the street's near lane as Ep 4 left them, facing the way they came in; they
 *  never drive on the road, until in December the first, its driver at the wheel all year, pulls out for JPMorgan's
 *  garage and ramp. Each month they're parked where its frames keep them whole above the captions or out of the frame
 *  altogether: none in the hook's close, September's frame or October's (the gale's bets blow off a bare street; over
 *  the sedans' roofs they'd read as parking tickets, and the funds are the same shot), and in December the
 *  rest of the row left of JPMorgan's garage, so the ride leaves them behind. */
const SEDANS = [650, 762, 874, 986] as const;
const SEDAN_K = 0.9;
const DRIVER_SKIN = '#5e3a28';
const parkedSkin = ['#f1c9a5', '#8d5a3b', '#e0a878'];
/** Where the row is parked from each time on, the first with its driver (none: out of the frame). */
const PARKED: readonly (readonly [number, readonly number[]])[] = [
  [0, []],
  [CUT_WIDE, SEDANS],
  [S.tenant, []],
  [S.bank, [SEDANS[0], -370, -258, -146]],
];
function sedans(g: G, s: Street, t: number, street: Placed[]): void {
  let row: readonly number[] = [];
  for (const [from, xs] of PARKED) if (t >= from) row = xs;
  for (const [k, x] of row.entries()) {
    if (k === 0 && t >= DRIVE.pull) continue;
    street.push({ y: LANE.near, draw: () => Wd.drawParkedSedan(g, s, x, LANE.near, SEDAN_K, k === 0 ? DRIVER_SKIN : parkedSkin[k - 1], k === 0) });
  }
}

/** JPMorgan's sedan, where it is at t: `face` 1 facing left as it was parked, −1 facing right, between as it turns. */
interface Car {
  x: number;
  y: number;
  k: number;
  rot: number;
  face: number;
  on: 'street' | 'garage' | 'ramp' | 'road';
}
const TURN_IN = { x: 232, y: LANE.far } as const;
const BAY = { x: F.jpm.door.x + F.jpm.door.w / 2, y: Wd.FOOT, k: 0.82 } as const;
const RAMP_FOOT = { x: 176, y: LANE.near } as const;
function sedanAt(plan: Plan, t: number): Car {
  const x0 = SEDANS[0];
  if (t < DRIVE.pull) return { x: x0, y: LANE.near, k: SEDAN_K, rot: 0, face: 1, on: 'street' };
  if (t < DRIVE.turnIn[0]) {
    // Out of its place into the far lane, and left behind the ramp.
    const u = prog(t, DRIVE.pull, DRIVE.turnIn[0]);
    return { x: lerp(x0, TURN_IN.x, smooth(u)), y: lerp(LANE.near, TURN_IN.y, smooth(prog(u, 0, 0.3))), k: SEDAN_K, rot: 0, face: 1, on: 'street' };
  }
  if (t < DRIVE.turnIn[1]) {
    const u = smooth(prog(t, DRIVE.turnIn[0], DRIVE.turnIn[1]));
    return { x: lerp(TURN_IN.x, BAY.x, u), y: lerp(TURN_IN.y, BAY.y, u), k: lerp(SEDAN_K, BAY.k, u), rot: 0.12 * Math.sin(Math.PI * u), face: 1, on: 'street' };
  }
  if (t < DRIVE.out[0]) {
    // In the bay: a little further in, turning round.
    const u = prog(t, DRIVE.turnIn[1], DRIVE.out[0]);
    return { x: BAY.x, y: BAY.y - 4 * Math.sin(Math.PI * u), k: BAY.k - 0.06 * Math.sin(Math.PI * u), rot: 0, face: Math.cos(Math.PI * smooth(prog(t, DRIVE.turn[0], DRIVE.turn[1]))), on: 'garage' };
  }
  if (t < DRIVE.out[1]) {
    const u = smooth(prog(t, DRIVE.out[0], DRIVE.out[1]));
    return { x: lerp(BAY.x, RAMP_FOOT.x, u), y: lerp(BAY.y, RAMP_FOOT.y, u), k: lerp(BAY.k, SEDAN_K, u), rot: -0.12 * Math.sin(Math.PI * u), face: -1, on: 'street' };
  }
  if (t < MERGE) {
    // Up the ramp, slowing so it meets the road's traffic at the road's pace.
    const T0 = MERGE - DRIVE.out[1];
    const D = RAMP.x1 - RAMP_FOOT.x;
    const c = 2 - (DEC_V * T0) / D;
    const u = prog(t, DRIVE.out[1], MERGE);
    const x = RAMP_FOOT.x + D * (c * u + (1 - c) * u * u);
    const slope = (rampY(x + 2) - rampY(x - 2)) / 4;
    return { x, y: rampY(x), k: lerp(SEDAN_K, 0.95, u), rot: Math.atan(slope), face: -1, on: 'ramp' };
  }
  const seg = plan.segs[plan.segs.length - 1];
  return { x: RAMP.x1 + dist(seg.flow, t) - dist(seg.flow, MERGE), y: ROAD.near, k: 0.95, rot: 0, face: -1, on: 'road' };
}
function drawSedan(g: G, s: Street, c: Car): void {
  g.save();
  g.translate(c.x, c.y);
  g.rotate(c.rot);
  g.scale((c.face < 0 ? -1 : 1) * Math.max(0.06, Math.abs(c.face)), 1);
  Wd.drawParkedSedan(g, s, 0, 0, c.k, DRIVER_SKIN, true);
  g.restore();
}

// --- The gale's bets ----------------------------------------------------------------------------------------------------

/** A bet lying in the street (most of the crash's bets were off Solana's road, so they blow off the street, not off
 *  it), a ticket big enough to read as a betting slip on a phone, skidding along in the gale until it's torn up at
 *  `lift` from (x0, y0), turned `rot`, and swept off to the right out of the frame within `gone` s along its lane of air
 *  (`fly`), standing up and tumbling end over end. None ever crosses a nameplate or the caption band. */
interface Slip {
  x0: number;
  y0: number;
  fly: number;
  lift: number;
  gone: number;
  rot: number;
  spin: number;
  phase: number;
}
/** How big a bet is drawn (80 by 52 in the gale's frame, reaching 47 across from its middle and 34 up or down, turned
 *  as far as it turns); the lanes the bets lie in and are blown along; and where they lie, a pair to each wave, right
 *  one first. They lie in the bare street's two lanes and stand up into the air, the far lane's at 724 and the near
 *  lane's at 742, each well under the lowest nameplate's foot, Forward's (673), and over the caption band. Each lies
 *  clear of the next and of the lamp posts until it lifts, skidding included; of each pair the right one is gone before
 *  the left, blown along after it, gets there. */
const SLIP_K = 2.25;
const SLIP_LANES = {
  far: { y: 731, fly: 724 },
  near: { y: 765, fly: 742 },
} as const;
const SLIP_RESTS = [
  [[1450, 'far'], [1300, 'near']],
  [[1190, 'far'], [940, 'near']],
  [[690, 'far'], [570, 'near']],
] as const;
/** How soon a bet is torn up into its lane of air, before the gale sweeps it off. */
const SLIP_RISE = 0.2;
/** Past the gale's frame on the right, where every bet has blown to by `gone`. */
const SLIP_OUT = 1700;
function planSlips(): Slip[] {
  return SLIP_WAVES.flatMap(([t0, span], w) =>
    SLIP_RESTS[w].map(([rest, lane], side) => {
      const i = 2 * w + side;
      const ln = SLIP_LANES[lane];
      const lift = t0 + (span * (0.5 + side)) / 2;
      // It lifts where it has skidded to from where it lay.
      const x0 = rest + SKID.v * skidded(lift);
      return {
        x0,
        y0: ln.y,
        fly: ln.fly,
        lift,
        gone: clamp((SLIP_OUT - x0) / 500, 0.7, SLIP_GONE),
        rot: (hash(i * 4.4) - 0.5) * 0.4,
        spin: hash(i * 6.1) < 0.5 ? -1 : 1,
        phase: hash(i * 8.3) * TAU,
      };
    }),
  );
}
/** The bets still lying in the street, laid flat on it, shivering as the gale rolls in, then skidding along to where
 *  they lift. */
function lyingSlips(g: G, plan: Plan, t: number): void {
  if (t < S.crash || t >= S.funds) return;
  const gale = galeAt(t);
  for (const sl of plan.slips) {
    if (t >= sl.lift) continue;
    const shiver = gale * Math.sin(t * 19 + sl.phase);
    const back = skidded(sl.lift) - skidded(t);
    Wd.drawSlip(g, sl.x0 - SKID.v * back + 1.5 * shiver, sl.y0, sl.rot - sl.spin * SKID.turn * back + 0.05 * shiver, 0, 1, SLIP_K, 1);
  }
}
/** The bets in the air, blown along the street (behind our kerb's lamp posts): each is torn up into its lane of air
 *  first, standing right up, then swept right, tumbling, faster and faster, out of the frame by its `gone`. */
function flyingSlips(g: G, plan: Plan, t: number): void {
  if (t < S.crash || t >= S.funds) return;
  for (const sl of plan.slips) {
    const u = t - sl.lift;
    if (u < 0 || u > sl.gone + 0.1) continue;
    const up = easeOut(clamp(u / SLIP_RISE));
    const x = sl.x0 + (SLIP_OUT - sl.x0) * (u / sl.gone) ** 2.2;
    const y = lerp(sl.y0, sl.fly, up) + 2 * up * Math.sin(sl.phase + 11 * u);
    const rot = lerp(sl.rot, 0.2 * Math.sin(sl.phase + 7 * u * sl.spin), up);
    Wd.drawSlip(g, x, y, rot, 1.25 + 9 * u, 1, SLIP_K, 1 - up);
  }
}

// --- The road's traffic ------------------------------------------------------------------------------------------------

function drawTraffic(g: G, plan: Plan, seg: Segment, t: number, s: Street, vx: readonly [number, number]): void {
  const items: Placed[] = [];
  for (const c of seg.road) {
    const x = xOf(seg, c, t);
    if (x < X_IN - 10 || x > X_OUT || x < vx[0] - 90 || x > vx[1] + 90) continue;
    const lane = LANES[c.lane];
    items.push({ y: lane.y, draw: () => Wd.drawCar(g, x, lane.y, lane.s, { color: bodyOf(c.id), driver: driverOf(c.id), lights: 0, look: 0.5 }, s) });
  }
  if (seg.kind === 'december' && t >= MERGE) {
    const c = sedanAt(plan, t);
    items.push({ y: c.y + 0.5, draw: () => drawSedan(g, s, c) });
  }
  items.sort((a, b) => a.y - b.y);
  for (const it of items) it.draw();
}

// --- The world -----------------------------------------------------------------------------------------------------------

/** October's two lamp posts on our kerb, either side of UPEXI's, shaking on their posts in the gale and settling as it
 *  drops. They stand only in October's shot, whose frames end them above the captions with no car parked in the
 *  street (the queue's frame is past them); elsewhere a post would run down into the captions or through a car, so
 *  there are none. */
const LAMP_POSTS = [800, 1066] as const;
/** They stand on the kerb stone, this far above where a post's foot is drawn, so every October frame ends them above
 *  the caption band. */
const LAMP_LIFT = 8;
function lamps(g: G, s: Street, w: Weather, t: number, x0: number, x1: number): void {
  if (t < S.crash || t >= S.bank) return;
  const foot = Wd.NEAR_KERB + 14 - LAMP_LIFT;
  for (const [i, x] of LAMP_POSTS.entries()) {
    if (x < x0 - 40 || x > x1 + 40) continue;
    const shake = w.gale * (0.032 * Math.sin(t * 14.5 + i * 2.1) + 0.016 * Math.sin(t * 31 + i * 4.7));
    g.save();
    g.translate(x, foot);
    g.rotate(shake);
    g.translate(-x, -foot - LAMP_LIFT);
    Wd.drawLampPost(g, s, x, w.lamps);
    g.restore();
  }
}

function drawWorld(g: G, plan: Plan, t: number, s: Street, sh: Shot): void {
  const [x0, x1] = viewX(sh);
  const w = weatherAt(t);
  const look = lookAt(plan, t);
  Wd.drawSky(g, s, t, x0, x1, w.clouds, 0);
  // The district's far skyline, its windows dark: a lit one passing under the corner would read as a stray mark beside
  // the date.
  Wd.drawSkyline(g, { ...s, lit: Math.min(s.lit, 0.5) }, x0, x1);
  // JPMorgan's sedan, in its garage's bay while it turns round.
  const car = t >= DRIVE.pull ? sedanAt(plan, t) : undefined;
  Wd.drawBuildings(g, s, t, look, sh.zoom, x0, x1, car?.on === 'garage' ? () => drawSedan(g, s, car) : undefined);
  vaultBars(g, s, F.defi.vault!, barsShut('defi', t));
  vaultBars(g, s, F.upexi.vault!, barsShut('upexi', t));
  vaultBars(g, s, F.forward.vault!, barsShut('forward', t));
  hallDoors(g, s, t);
  Wd.drawFarPavement(g, s, x0, x1);
  signs(g, s, t);
  // The far pavement's people, and the sedan at the garage's door, behind the road's pillars; the movers at the kerb.
  const far: Placed[] = [];
  const street: Placed[] = [];
  if (t < S.anatoly) hookSuit(g, s, t, far);
  movers(g, s, t, street);
  doorwaySuits(g, s, t, far);
  queue(g, s, t, far);
  if (car?.on === 'street') (car.y <= Wd.KERB ? far : street).push({ y: car.y, draw: () => drawSedan(g, s, car) });
  far.sort((a, b) => a.y - b.y);
  for (const it of far) it.draw();
  drawRoad(g, s, x0, x1);
  const seg = segAt(plan, t);
  if (seg) drawTraffic(g, plan, seg, t, s, [x0, x1]);
  // Under the road: the street and the bets lying in it and blowing along it, the movers, the vans and the sedans; then
  // the ramp.
  Wd.drawStreet(g, s, x0, x1);
  lyingSlips(g, plan, t);
  flyingSlips(g, plan, t);
  movingVans(g, s, t, street);
  sedans(g, s, t, street);
  street.sort((a, b) => a.y - b.y);
  for (const it of street) it.draw();
  drawRamp(g, s);
  if (car?.on === 'ramp') drawSedan(g, s, car);
  Wd.drawNearPavement(g, s, x0, x1);
  lamps(g, s, w, t, x0, x1);
}

// --- Anatoly, over his shoulder -----------------------------------------------------------------------------------------
//
// May: we sit low behind Anatoly at his café table, under the café's awning, his laptop on the table in front of him,
// its screen to him and to us, and beyond them across the street NASDAQ's tower, its name dark and its ticker running.
// The road is out of the shot, below the table's far edge. He, his table and the awning are drawn on the stage, in
// front of the world, and stay put as the camera pushes in on the tower. His hand on the keys and the laptop's deck
// stand above the caption band.

const CAFE_FG = { neck: { x: 300, y: 616 }, k: 1.18, laptop: { x: 905, y: 598 } } as const;
const TABLE_EDGE = (g: G) => {
  g.moveTo(-20, 578);
  g.quadraticCurveTo(640, 546, 1300, 578);
};
function cafeTable(g: G, s: Street): void {
  const shape = () => {
    g.beginPath();
    TABLE_EDGE(g);
    g.lineTo(1300, 740);
    g.lineTo(-20, 740);
    g.closePath();
  };
  g.fillStyle = Wd.lit(s, '#ece6d8');
  shape();
  g.fill();
  const near = g.createLinearGradient(0, 560, 0, 720);
  near.addColorStop(0, 'rgba(90, 60, 70, 0)');
  near.addColorStop(1, 'rgba(90, 60, 70, 0.24)');
  g.fillStyle = near;
  shape();
  g.fill();
  g.strokeStyle = 'rgba(255, 252, 240, 0.75)';
  g.lineWidth = 2.5;
  g.beginPath();
  TABLE_EDGE(g);
  g.stroke();
}
/** How long he's been typing by t: the shot so far, less the look up. */
const typedFor = (t: number) => t - S.anatoly - clamp(t - LOOK_UP[0], 0, LOOK_DOWN[1] - LOOK_UP[0]);
function laptop(g: G, s: Street, t: number): void {
  const { x, y } = CAFE_FG.laptop;
  const w = 268;
  const h = 170;
  T.drawGlow(g, '#dde8ff', x, y - h * 0.5, 230, 0.16);
  // The deck, toward him, its rows of keys.
  g.fillStyle = Wd.lit(s, '#b9bdc8');
  g.beginPath();
  g.moveTo(x - w / 2 - 6, y);
  g.lineTo(x + w / 2 + 6, y);
  g.lineTo(x + w / 2 + 22, y + 24);
  g.lineTo(x - w / 2 - 22, y + 24);
  g.closePath();
  g.fill();
  g.fillStyle = Wd.lit(s, '#9ca1ae');
  for (let r = 0; r < 3; r++) g.fillRect(x - w / 2 + 4 - 5 * r, y + 4 + 6 * r, w - 8 + 10 * r, 3);
  // The lid, and the essay on its screen, its last line growing as he types.
  g.fillStyle = '#23262e';
  g.beginPath();
  g.roundRect(x - w / 2, y - h, w, h, 9);
  g.fill();
  const sx = x - w / 2 + 9;
  const sy = y - h + 9;
  const sw = w - 18;
  g.fillStyle = '#f3f4f7';
  g.fillRect(sx, sy, sw, h - 20);
  g.fillStyle = '#55607c';
  g.fillRect(sx + 16, sy + 15, sw * 0.5, 9);
  g.fillStyle = '#a6adbd';
  const lines = 7;
  for (let i = 0; i < lines; i++) {
    const full = (sw - 34) * (0.62 + 0.36 * hash(i * 3.3 + 1));
    const len = i < lines - 1 ? full : Math.min(sw - 34, 16 + 24 * Math.max(0, typedFor(t)));
    g.fillRect(sx + 16, sy + 36 + i * 14, len, 5);
    if (i === lines - 1 && Math.sin(t * 9) > 0) g.fillRect(sx + 18 + len, sy + 32 + i * 14, 2, 12);
  }
}
/** Anatoly from behind and a little to his left: the dark overshirt, his near ear and the edge of his beard, short hair
 *  at the nape under his black cap, its bill showing past his head; his right hand on the keys. Looking up (`up`) tips
 *  his head back, the crown dropping toward us and the bill rising toward the tower, and lifts his hand off the keys;
 *  typing (`typing`) taps the hand. */
function tolyBack(g: G, s: Street, t: number, up: number, typing: number): void {
  const { neck, k, laptop: lap } = CAFE_FG;
  const skin = Wd.lit(s, '#ebb890');
  const skinLo = Wd.lit(s, '#d49c73');
  const shirt = Wd.lit(s, '#2f3632');
  const shirtLo = Wd.lit(s, '#232925');
  const sun = 'rgba(255, 241, 214, 0.38)';
  const hand = { x: (lap.x - 74 - neck.x) / k - 14 * up, y: (lap.y + 12 - neck.y) / k - 2.5 * typing * Math.abs(Math.sin(t * 17)) - 24 * up };
  g.save();
  g.translate(neck.x, neck.y);
  g.scale(k, k);
  // His right arm, forward to the keys, behind his shoulder.
  g.strokeStyle = shirt;
  g.lineCap = 'round';
  g.lineWidth = 56;
  g.beginPath();
  g.moveTo(196, 74);
  g.quadraticCurveTo(320, 42, hand.x - 20, hand.y + 4);
  g.stroke();
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(hand.x, hand.y, 22, 13, -0.12, 0, TAU);
  g.fill();
  // His back and shoulders, down past the frame.
  const back = () => {
    g.beginPath();
    g.moveTo(-300, 210);
    g.lineTo(-292, 112);
    g.bezierCurveTo(-278, 36, -170, 10, -64, 4);
    g.lineTo(64, 4);
    g.bezierCurveTo(172, 10, 268, 40, 292, 120);
    g.lineTo(300, 210);
    g.closePath();
  };
  g.fillStyle = shirt;
  back();
  g.fill();
  g.save();
  back();
  g.clip();
  const shade = g.createLinearGradient(-300, 0, 300, 0);
  shade.addColorStop(0, 'rgba(0, 0, 0, 0)');
  shade.addColorStop(1, T.withAlpha(shirtLo, 0.9));
  g.fillStyle = shade;
  g.fillRect(-300, 0, 600, 210);
  g.restore();
  g.strokeStyle = sun;
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-290, 118);
  g.bezierCurveTo(-276, 40, -170, 13, -66, 7);
  g.stroke();
  // His neck and the overshirt's collar.
  g.fillStyle = skinLo;
  g.fillRect(-28, -42, 56, 48);
  g.fillStyle = shirtLo;
  g.beginPath();
  g.roundRect(-66, -6, 132, 20, 9);
  g.fill();
  // His head, tipping back to look up at the tower: about the top of his neck, the crown back and down toward us.
  g.save();
  g.translate(0, -24);
  g.rotate(-0.2 * up);
  g.translate(0, 6 * up - 88);
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(-68, 6, 11, 17, 0, 0, TAU);
  g.fill();
  g.fillStyle = skinLo;
  g.beginPath();
  g.ellipse(-70, 6, 5, 10, 0, 0, TAU);
  g.fill();
  g.fillStyle = skin;
  g.beginPath();
  g.ellipse(0, 0, 70, 82, 0, 0, TAU);
  g.fill();
  // The edge of his beard along his near jaw; then his short hair over the back of his head, from under the cap down to
  // the nape, behind his near ear and jaw, so it reads as the back of a head.
  g.fillStyle = Wd.lit(s, '#5c4737');
  g.beginPath();
  g.moveTo(-67, 14);
  g.quadraticCurveTo(-66, 58, -36, 78);
  g.lineTo(-24, 71);
  g.quadraticCurveTo(-52, 50, -55, 14);
  g.closePath();
  g.fill();
  g.save();
  g.beginPath();
  g.ellipse(0, 0, 70, 82, 0, 0, TAU);
  g.clip();
  g.fillStyle = Wd.lit(s, '#4a3b2f');
  g.beginPath();
  g.moveTo(-54, -30);
  g.lineTo(80, -30);
  g.lineTo(80, 36);
  g.bezierCurveTo(56, 58, 30, 68, 4, 68);
  g.bezierCurveTo(-20, 68, -40, 56, -47, 32);
  g.quadraticCurveTo(-52, 8, -54, -30);
  g.closePath();
  g.fill();
  g.restore();
  // The cap: a black crown, its back strap, its seams and button, and the bill past his head.
  const cap = Wd.lit(s, '#1d1e22');
  g.fillStyle = cap;
  g.beginPath();
  g.moveTo(-75, -8);
  g.bezierCurveTo(-79, -70, -40, -97, 0, -97);
  g.bezierCurveTo(40, -97, 79, -70, 75, -8);
  g.quadraticCurveTo(0, 0, -75, -8);
  g.closePath();
  g.fill();
  g.fillStyle = '#0d0e11';
  g.beginPath();
  g.ellipse(0, -8, 17, 10, 0, Math.PI, 0);
  g.fill();
  g.fillStyle = '#2a2c33';
  g.fillRect(-18, -10, 36, 4);
  g.strokeStyle = '#131417';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(0, -95);
  g.lineTo(0, -20);
  g.moveTo(-34, -88);
  g.quadraticCurveTo(-58, -56, -60, -12);
  g.moveTo(34, -88);
  g.quadraticCurveTo(58, -56, 60, -12);
  g.stroke();
  g.fillStyle = '#34373e';
  g.beginPath();
  g.arc(0, -95, 5, 0, TAU);
  g.fill();
  g.save();
  g.translate(58, -28);
  g.rotate(-0.32 * up);
  g.fillStyle = Wd.lit(s, '#25272c');
  g.beginPath();
  g.moveTo(-6, -7);
  g.lineTo(54, -3);
  g.quadraticCurveTo(62, 7, 50, 12);
  g.lineTo(-4, 8);
  g.closePath();
  g.fill();
  g.restore();
  g.strokeStyle = sun;
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-74, -14);
  g.bezierCurveTo(-78, -70, -40, -95, -6, -96);
  g.stroke();
  g.restore();
  g.restore();
}
function cafeShot(g: G, s: Street, t: number): void {
  const up = easeInOut(prog(t, LOOK_UP[0], LOOK_UP[1])) * (1 - easeInOut(prog(t, LOOK_DOWN[0], LOOK_DOWN[1])));
  cafeTable(g, s);
  laptop(g, s, t);
  tolyBack(g, s, t, up, 1 - up);
}
/** The café's awning over us, seen from under it: plain canvas in shade across the top of the frame, a little lighter
 *  toward its hem where the morning comes through, the hem's scallops well under the corner, so the date and the series
 *  mark sit on the plain canvas; out of the sun, so it's drawn over May's warm light. */
const AWNING = { hem: 118, scallop: 80, dip: 14 } as const;
function cafeAwning(g: G, s: Street): void {
  const shade = g.createLinearGradient(0, 0, 0, AWNING.hem + AWNING.dip);
  shade.addColorStop(0, Wd.lit(s, '#1f2f2a'));
  shade.addColorStop(1, Wd.lit(s, '#2f473f'));
  g.fillStyle = shade;
  g.beginPath();
  g.moveTo(0, 0);
  g.lineTo(W, 0);
  g.lineTo(W, AWNING.hem);
  for (let x = W; x > 0; x -= AWNING.scallop) g.quadraticCurveTo(x - AWNING.scallop / 2, AWNING.hem + 2 * AWNING.dip, x - AWNING.scallop, AWNING.hem);
  g.closePath();
  g.fill();
}

/** May's morning sun, up to the left over the street, warming the frame from its top left. */
function drawMaySun(g: G, t: number): void {
  if (t < S.anatoly || t >= S.tenant) return;
  const sun = g.createLinearGradient(0, 0, W * 0.7, H);
  sun.addColorStop(0, T.withAlpha('#ffdca0', 0.3));
  sun.addColorStop(1, T.withAlpha('#ffdca0', 0));
  g.fillStyle = sun;
  g.fillRect(0, 0, W, H);
}

// --- The news, the name and the date ----------------------------------------------------------------------------------------

/** JPMorgan's alert: a small stone bank, its columns and pediment, in cream. */
function bankAvatar(g: G, cx: number, cy: number, r: number): void {
  g.fillStyle = '#efe5d0';
  g.beginPath();
  g.moveTo(cx - r * 0.62, cy - r * 0.22);
  g.lineTo(cx, cy - r * 0.58);
  g.lineTo(cx + r * 0.62, cy - r * 0.22);
  g.closePath();
  g.fill();
  g.fillRect(cx - r * 0.58, cy - r * 0.2, r * 1.16, r * 0.12);
  for (let k = 0; k < 4; k++) g.fillRect(cx - r * 0.48 + k * r * 0.3, cy - r * 0.04, r * 0.14, r * 0.5);
  g.fillRect(cx - r * 0.64, cy + r * 0.46, r * 1.28, r * 0.14);
}
const NOTICES: Notice[] = [
  { at: B.debt, until: S.title - 0.1, title: 'JPMorgan', body: 'Commercial paper for Galaxy, issued on Solana', date: T.fmtDate(NEWS.jpm), avatar: bankAvatar },
];
/** Where the alert card covers the stage at t, as history/notice.ts drops it in and lifts it out (its card at 310, 24,
 *  660 by 92; in over 0.35 s, out over 0.3 s), so no lettering in the street shows sliced by it. One alert at a time. */
function cardAt(t: number): Wd.Shield | null {
  const n = NOTICES.find((m) => t >= m.at && t < m.until + 0.3);
  if (!n) return null;
  const drop = easeOut(prog(t, n.at, n.at + 0.35));
  const leave = prog(t, n.until, n.until + 0.3);
  const y = 24 + lerp(-110, 0, drop) - 40 * leave * leave;
  return { x0: 310, y0: y, x1: 970, y1: y + 92, a: Math.min(clamp(drop * 3), 1 - leave) };
}
/** The series mark's fade in after the opener and out under the title. */
const markAlpha = (t: number) => easeOut(prog(t, OPENER_END, OPENER_END + 0.6)) * (1 - prog(t, TITLE_AT, TITLE_AT + 0.6));
/** The corner the series mark (18 px at 52, 56) and the date chip (22 px at 52, 88) sit in, from the frame's corner to
 *  the ends of their ink, in stage px: no coin's SOL shows in it, where it would read as part of the mark. */
const CORNER = { x0: 0, y0: 0, x1: 290, y1: 92, coinsOnly: true } as const;

/** Anatoly's name, over the hall's stone above his cap, while he's named. */
function labels(g: G, t: number): void {
  if (t < S.anatoly || t >= S.tenant) return;
  const a = easeOut(prog(t, NAME_CARD[0], NAME_CARD[1])) * (1 - prog(t, NAME_CARD[2], NAME_CARD[3]));
  if (a > 0.01) T.drawLabel(g, 'Anatoly Yakovenko', 64, 352, 28, a, '#fff6e6', 'left', 800);
}

function chip(t: number): { text: string; a: number } | null {
  if (t < OPENER_END || t >= TITLE_AT) return null;
  const a = easeOut(prog(t, OPENER_END, OPENER_END + 0.5)) * (1 - prog(t, TITLE_AT - 0.3, TITLE_AT));
  let text = CHIPS[0][1];
  for (const [from, label] of CHIPS) if (t >= from) text = label;
  return { text, a };
}

// --- The end card --------------------------------------------------------------------------------------------------------

/** Under the title, the film's emblem: one of its vault windows on a clear December night, lit, its stack kept behind
 *  its bars and the last coin coming down onto it face on, its SOL clear between the two middle bars. It fades in with
 *  the card and is otherwise still. The window's box, its frame's foot at 0; and the bars' left edges, from its middle. */
const EMBLEM = { x: 640, foot: 602, k: 1.16, box: { x: -56, y: -131, w: 112, h: 124 }, coins: 4.7, bars: [-49, -32, 27, 44] } as const;
function endCardStage(g: G, t: number): void {
  const a = easeOut(prog(t, TITLE_AT + 0.8, TITLE_AT + 1.4));
  if (a <= 0.01) return;
  const b = EMBLEM.box;
  g.save();
  g.globalAlpha *= a;
  g.translate(EMBLEM.x, EMBLEM.foot);
  g.scale(EMBLEM.k, EMBLEM.k);
  Wd.vaultWindow(g, DECEMBER, b, { lit: 1, name: 0, lease: 0, coins: EMBLEM.coins, door: 0, open: 0 }, EMBLEM.k);
  vaultBars(g, DECEMBER, b, 1, EMBLEM.bars.map((x) => b.x + b.w / 2 + x));
  g.restore();
}

// --- The frame -------------------------------------------------------------------------------------------------------------

export function drawFrame(g: G, plan: Plan, t: number, state: FrameState): void {
  const sh = shotAt(plan, t);
  const s = lightAt(t);
  const card = cardAt(t);
  covers = [{ ...CORNER, a: markAlpha(t) }, ...(card ? [card] : [])];
  Wd.shielded(covers, () => withShot(g, sh, () => drawWorld(g, plan, t, s, sh)), t >= RIDE_IN[0] ? RIDE.coinText : undefined, sweepAt(plan, t));
  if (t >= S.anatoly && t < S.tenant) cafeShot(g, s, t);
  drawMaySun(g, t);
  if (t >= S.anatoly && t < S.tenant) cafeAwning(g, s);
  T.drawVignette(g);
  T.drawHud();
  labels(g, t);
  // The series map opens the film, pushing in on this episode's stretch of the road as the hook comes up under it.
  if (t < OPENER_END) {
    const oa = 1 - prog(t, OPENER_END - 0.6, OPENER_END);
    drawOpener(g, t, 5, oa);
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
  T.drawEndCard(g, t, TITLE_AT, 'WALL STREET MOVES IN', `Next · Ep ${NEXT.number}: ${NEXT.title}`, `Data: CoinGecko, DeFiLlama · News: The Block, Decrypt, Anza, J.P. Morgan`);
  T.drawCaption(g, CAPTIONS, t, CUTS);
  T.drawSeriesMark(g, 'SOLANA STORIES · EP 5', markAlpha(t));
  drawGrain(g, t, state, W, H);
}

// --- Sound ------------------------------------------------------------------------------------------------------------
//
// A walking-bass jazz trio in F minor at 104 bpm: the walking bass (the pulse), brushes on the backbeat and the piano
// (the plucks), unbroken from the hook to the title. September adds a brass swell; the gale adds timpani and wind over
// the trio, which walks straight on through it, and they blow out under "None of the big vaults sold"; December turns to
// F major with a small brass chorale.

const P = { F2: 87.31, Ab2: 103.83, Bb2: 116.54, C3: 130.81, Db3: 138.59, D3: 146.83, Eb3: 155.56, E3: 164.81, F3: 174.61, G3: 196.0, Ab3: 207.65, A3: 220.0, Bb3: 233.08, C4: 261.63, Db4: 277.18, D4: 293.66, E4: 329.63, F4: 349.23 };
export const BPM = 104;
/** A chord a scene: April (Fm7), May (Dbmaj7), the largest tenant (C, the brass swell's), the gale (Fm), the funds (Bbm),
 *  then F major for December: the bank (F) and the close (Bbmaj7). */
export const CHORDS: readonly (readonly number[])[] = [
  [P.F2, P.C3, P.Eb3, P.Ab3],
  [P.Db3, P.Ab3, P.C4, P.F4],
  [P.C3, P.G3, P.C4, P.E4],
  [P.F2, P.C3, P.F3, P.Ab3],
  [P.Bb2, P.F3, P.Bb3, P.Db4],
  [P.F2, P.C3, P.F3, P.A3],
  [P.Bb2, P.F3, P.A3, P.D4],
];
/** The piano, a scene at a time: no lower in the gale than in September before it. */
export const DENSITY = [0.3, 0.42, 0.46, 0.46, 0.44, 0.38, 0.32];
/** The score never stops: the gale strips nothing (Ep 4 thins its band under its crisis, Ep 7 hushes its own). */
export const STOPS: readonly { at: number; until: number }[] = [];
/** The walking bass: in under the hook, a little stronger from September, never breaking stride in the gale, a touch
 *  softer for December's close. */
const PULSE_FROM: Keys = [
  [0, 0],
  [OPENER_END - 0.3, 0.3],
  [S.anatoly, 0.32],
  [S.tenant, 0.38],
  [S.crash, 0.38],
  [S.funds, 0.38],
  [S.bank, 0.34],
  [S.title, 0.3],
  [TITLE_AT, 0],
];
export const PULSE = (t: number): number => {
  let v = 0;
  for (const [from, level] of PULSE_FROM) if (t >= from) v = level;
  return v;
};

export function buildCues(plan: Plan): Cue[] {
  const c: Cue[] = [];
  const cue = (t: number, kind: Cue['kind'], level = 1, note = 0) => c.push({ t, kind, level, note });
  const beat = 60 / BPM;
  const onBeat = (t: number) => Math.round(t / beat) * beat;
  // The map opens the film.
  cue(0.1, 'shimmer', 0.35);
  cue(1.1, 'chime', 0.35, 0);
  // The trio's brushes, on every backbeat from the hook to the title, straight through the gale.
  for (let k = Math.ceil(OPENER_END / beat); k * beat < TITLE_AT; k++) if (k % 2 === 1) cue(k * beat, 'clock', k * beat < S.bank ? 0.26 : 0.22, 1);
  // Each swap: the board off its nail, the plate's screws going in.
  for (const k of TENANTS) {
    cue(SWAP[k], 'pop', 0.12, 0);
    for (const d of SCREWS) cue(SWAP[k] + d, 'tick', 0.15, 3);
  }
  // The hook: the door for the suit, the coins dropping in, the van at the cut, the bars sliding shut.
  cue(DOOR.open[0], 'click', 0.16);
  cue(DOOR.shut[1], 'click', 0.12);
  for (const l of [...DEFI_COINS, ...UPEXI_COINS]) cue(l, 'tick', 0.22, 2);
  cue(CUT_WIDE, 'whoosh', 0.14);
  for (const k of ['defi', 'upexi', 'forward'] as const) {
    cue(BARS[k][0], 'whoosh', 0.07);
    cue(BARS[k][1], 'click', 0.24);
  }
  // May: the cut, his keys, quiet while he looks up.
  cue(S.anatoly, 'whoosh', 0.1);
  for (let tt = S.anatoly + 0.2; tt < S.tenant - 0.1; tt += 0.11 + 0.14 * hash(tt * 13)) if (tt < LOOK_UP[0] || tt > LOOK_DOWN[1] - 0.1) cue(tt, 'clock', 0.08, 0);
  // September: the van, then the brass swell under the nameplate and the stack, resolving as the stack tops out.
  cue(VAN_F.enter + 0.4, 'whoosh', 0.2);
  cue(SWAP.forward - 0.45, 'riser', 0.32, 16);
  for (const l of fwdLands(plan)) cue(l, 'tick', 0.14, 2);
  cue(FWD_STACK[1] + 0.02, 'resolve', 0.34);
  // The gale: wind rolling in over the trio and timpani on the beat, from "crashed" through "force-closed", blowing out
  // under "None of the big vaults sold". No rain and no thunder.
  for (let tt = S.crash + 0.3; tt < B.sold; tt += 0.9) {
    const level = tt < B.crashed ? lerp(0.1, 0.28, prog(tt, S.crash, B.crashed)) : tt < S.funds ? 0.3 : lerp(0.24, 0.06, prog(tt, S.funds, B.sold));
    cue(tt, 'whoosh', level);
  }
  for (const [tt, level] of [[B.crashed, 0.3], [B.billion, 0.22], [B.forced, 0.26]] as const) cue(tt - 0.1, 'riser', level, 14);
  for (const [tt, level] of [[B.crashed - 3 * beat, 0.12], [B.crashed - 2 * beat, 0.16], [B.crashed - beat, 0.22], [B.crashed, 0.7], [B.billion, 0.42], [B.bets, 0.32], [B.forced, 0.46], [B.day, 0.26], [B.none, 0.18]] as const) cue(onBeat(tt), 'boom', level);
  // The funds: the morning coming up, the hall's doors.
  cue(DAWN[0], 'riser', 0.12, 12);
  cue(HALL_OPEN[0], 'click', 0.22);
  // December: the cut, the brass chorale, the garage going up, the sedan pulling out and onto the road.
  cue(S.bank, 'whoosh', 0.14);
  cue(S.bank + 0.3, 'resolve', 0.22);
  cue(GARAGE[0], 'riser', 0.16, 8);
  cue(GARAGE[1], 'click', 0.2);
  cue(DRIVE.pull, 'whoosh', 0.1);
  cue(MERGE, 'resolve', 0.3);
  // The alert: a soft two-note chime.
  for (const n of NOTICES) {
    cue(n.at, 'tick', 0.3, 2);
    cue(n.at + 0.12, 'tick', 0.3, 4);
  }
  // The close: "Wall Street moved in".
  cue(B.moved, 'chime', 0.26, 3);
  cue(B.movedIn + 0.12, 'chime', 0.22, 2);
  // The title.
  cue(TITLE_AT, 'shimmer', 0.6);
  cue(TITLE_AT + 0.2, 'chime', 0.8, 0);
  return c.sort((a, b) => a.t - b.t);
}
