// Real people in the Solana Stories cast, as cartoons in the films' flat style. Each is told apart by two or three
// signature traits (Trump's blond swoop and long red tie, Sam Bankman-Fried's mop of curls and grey T-shirt, Javier
// Milei's wild mane and sideburns, Anatoly Yakovenko's black cap and short beard, Mert Mumtaz's shaved head and big
// dark beard, Gary Gensler's grey-ringed dome and wide smile), never by likeness detail, and is always named on screen.
// Drawn from public photos (Commons: TechCrunch, the SEC; a Cointelegraph illustration for Mert). Origin at the feet;
// `s` scales a figure about 250 px tall.

type G = CanvasRenderingContext2D;

export type Who = 'trump' | 'sbf' | 'milei' | 'toly' | 'mert' | 'gensler';

export interface PersonPose {
  /** One arm raised, holding up `prop` (drawn at the hand); a number from 0 (hanging) to 1 (up) swings it there.
   *  Trump, Sam Bankman-Fried, Anatoly, Mert and Gensler. */
  raise?: boolean | number;
  prop?: (g: G, x: number, y: number) => void;
  /** Both arms thrown up, as when falling. */
  flail?: number;
  /** One arm held out to that side, as when showing something. Anatoly, Mert and Gensler. */
  point?: -1 | 1;
  /** How far above level the pointing arm aims, in radians (absent: held out a little above level). */
  aim?: number;
  /** Both arms held open, out and up to the sides, 0 to 1 (absent: hanging). */
  open?: number;
  /** Both hands forward on a keyboard below the chest, 0 to 1, as when typing; at 1 the fingers tap, given `t` (absent:
   *  hanging). */
  type?: number;
  /** Where Anatoly's eyes look, x right and y down, −1 to 1; looking up lifts his heavy lids (absent: his sideways look). */
  look?: readonly [number, number];
  /** Anatoly's head tipped back to look up, 0 to 1: it rolls a little about his neck toward where his eyes look and his
   *  face lifts under the cap's bill (absent: level). */
  tilt?: number;
  /** The film's clock: given, the figure breathes and blinks (absent: it holds still). */
  t?: number;
  /** Walking: how far along its stride, in steps (both feet down at each whole step); each foot in turn lifts and sets
   *  down, and the body rides up a little as it swings through (absent: standing). */
  step?: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** How far up the raised arm is, 0 to 1 (a little past 1 as it overshoots). */
const raised = (pose: PersonPose) => (pose.raise === true ? 1 : pose.raise || 0);
/** The raised hand, from hanging at the side (0) to up beside the head (1). */
const raisedHand = (pose: PersonPose): [number, number] => [58 + 20 * raised(pose), -74 - 132 * raised(pose)];
/** A raised prop, held just above the hand. */
function holdProp(g: G, pose: PersonPose): void {
  if (pose.raise === undefined || pose.raise === false || !pose.prop) return;
  const [hx, hy] = raisedHand(pose);
  pose.prop(g, hx + 4, hy - 26);
}

/** How far a blink has shut the eyes of the figure being drawn, 0 to 1. */
let blinkNow = 0;
/** The stride of the figure being drawn, if it's walking (PersonPose.step). */
let stepNow: number | undefined;
/** How high a walking figure's foot on that side (−1 left, 1 right) is off the ground. */
const footLift = (side: -1 | 1) => (stepNow === undefined ? 0 : 12 * Math.max(0, side * Math.sin(stepNow * Math.PI)));
/** A blink every 2.8 to 4 s, each 0.1 s long. */
function blinkAt(t: number): number {
  const k = Math.floor(t / 3.4);
  const start = k * 3.4 + ((k * 0.618) % 1) * 0.6;
  const u = (t - start) / 0.1;
  return u < 0 || u > 1 ? 0 : 1 - Math.abs(u * 2 - 1);
}

const INK = '#0b0d24';

type Seg = [number, number] | [number, number, number, number] | [number, number, number, number, number, number];

function path(g: G, pts: Seg[]): void {
  g.beginPath();
  g.moveTo(pts[0][0], pts[0][1]);
  for (const p of pts.slice(1)) {
    if (p.length === 2) g.lineTo(p[0], p[1]);
    else if (p.length === 4) g.quadraticCurveTo(p[0], p[1], p[2], p[3]);
    else g.bezierCurveTo(p[0], p[1], p[2], p[3], p[4], p[5]);
  }
  g.closePath();
}

function rr(g: G, x: number, y: number, w: number, h: number, r: number | number[]): void {
  g.beginPath();
  g.roundRect(x, y, w, h, r);
}

/** Toon shade: the shape minus a copy of itself moved by (dx, dy), in `color`. */
function shade(g: G, shape: () => void, color: string, dx: number, dy: number): void {
  g.save();
  shape();
  g.clip();
  g.translate(dx, dy);
  shape();
  g.rect(-600, -600, 1200, 1200);
  g.fillStyle = color;
  g.fill('evenodd');
  g.restore();
}

function eye(g: G, x: number, y: number, r: number, look: [number, number], lid = 0, lidColor = '#d9946a'): void {
  lid = Math.max(lid, blinkNow);
  g.fillStyle = '#fffaf2';
  g.beginPath();
  g.ellipse(x, y, r, r * 1.1, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = INK;
  g.beginPath();
  g.arc(x + look[0] * r * 0.35, y + look[1] * r * 0.35, r * 0.55, 0, Math.PI * 2);
  g.fill();
  if (lid <= 0) return;
  // An upper lid down over the eye, in the skin's shade, with a dark lash line.
  const edge = y - r * 1.25 + r * 2.6 * lid;
  g.save();
  g.beginPath();
  g.ellipse(x, y, r * 1.08, r * 1.18, 0, 0, Math.PI * 2);
  g.clip();
  g.fillStyle = lidColor;
  g.fillRect(x - r * 1.2, y - r * 1.3, r * 2.4, edge - (y - r * 1.3));
  g.restore();
  g.strokeStyle = 'rgba(11, 13, 36, 0.55)';
  g.lineWidth = r * 0.22;
  g.beginPath();
  g.moveTo(x - r * 1.05, edge);
  g.lineTo(x + r * 1.05, edge);
  g.stroke();
}

function limb(g: G, x0: number, y0: number, x1: number, y1: number, w: number, color: string, hand?: string): void {
  g.strokeStyle = color;
  g.lineCap = 'round';
  g.lineWidth = w;
  g.beginPath();
  g.moveTo(x0, y0);
  g.lineTo(x1, y1);
  g.stroke();
  if (!hand) return;
  g.fillStyle = hand;
  g.beginPath();
  g.arc(x1, y1, w * 0.62, 0, Math.PI * 2);
  g.fill();
}

interface Body {
  skinLo: string;
  top: string;
  topLo: string;
  legs: string;
  shoes: string;
  shorts?: string;
}

/** Legs, shoes, torso and neck: what the three share. */
function body(g: G, b: Body): void {
  g.fillStyle = b.legs;
  rr(g, -30, -64, 26, 60 - footLift(-1), 10);
  g.fill();
  rr(g, 4, -64, 26, 60 - footLift(1), 10);
  g.fill();
  g.fillStyle = b.shoes;
  rr(g, -36, -12 - footLift(-1), 36, 14, 7);
  g.fill();
  rr(g, 0, -12 - footLift(1), 36, 14, 7);
  g.fill();
  if (b.shorts) {
    g.fillStyle = b.shorts;
    rr(g, -40, -84, 80, 40, 12);
    g.fill();
  }
  const torso = () => rr(g, -50, -160, 100, 104, [34, 34, 18, 18]);
  g.fillStyle = b.top;
  torso();
  g.fill();
  shade(g, torso, b.topLo, 10, 0);
  g.fillStyle = b.skinLo;
  rr(g, -13, -172, 26, 20, 6);
  g.fill();
}

/** Two arms, hanging (flail 0) or thrown up (flail 1), in their sleeve colour with hands. */
function arms(g: G, sleeve: string, skin: string, flail: number, w = 24): void {
  for (const side of [-1, 1]) {
    const hx = side * (58 + 18 * flail);
    const hy = -74 - 150 * flail;
    limb(g, side * 44, -146, hx, hy, w, sleeve, skin);
  }
}

function trump(g: G, pose: PersonPose): void {
  const skin = '#f2a76a';
  const skinLo = '#dd8d55';
  const suit = '#1f2d63';
  body(g, { skinLo, top: suit, topLo: '#18234f', legs: '#1a2552', shoes: '#0d1230' });
  // The shirt, and the tie that runs past the belt.
  g.fillStyle = '#f4f1ea';
  path(g, [[-22, -160], [0, -112], [22, -160]]);
  g.fill();
  g.fillStyle = '#d7263d';
  path(g, [[-7, -156], [7, -156], [10, -146], [6, -58], [0, -50], [-6, -58], [-10, -146]]);
  g.fill();
  g.fillStyle = '#b81d32';
  path(g, [[-7, -156], [7, -156], [5, -148], [-5, -148]]);
  g.fill();
  g.fillStyle = '#18234f';
  path(g, [[-24, -160], [-4, -116], [-16, -112], [-34, -150]]);
  g.fill();
  path(g, [[24, -160], [4, -116], [16, -112], [34, -150]]);
  g.fill();
  if (pose.raise) {
    limb(g, -44, -146, -58, -74, 24, suit, skin);
    limb(g, 44, -146, 78, -206, 24, suit, skin);
  } else arms(g, suit, skin, pose.flail ?? 0);
  // The head, wide at the jaw.
  const head = () =>
    path(g, [[-40, -222], [-42, -260, -20, -276, 0, -276], [20, -276, 42, -260, 40, -222], [44, -186, 26, -168, 0, -168], [-26, -168, -44, -186, -40, -222]]);
  g.fillStyle = skin;
  head();
  g.fill();
  shade(g, head, skinLo, 9, 3);
  // Thick pale brows, squinting eyes, pursed lips.
  g.fillStyle = '#f6e6b4';
  rr(g, -30, -238, 22, 6, 3);
  g.fill();
  rr(g, 8, -238, 22, 6, 3);
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-27, -226);
  g.quadraticCurveTo(-19, -231, -11, -226);
  g.stroke();
  g.beginPath();
  g.moveTo(11, -226);
  g.quadraticCurveTo(19, -231, 27, -226);
  g.stroke();
  g.fillStyle = '#b4513f';
  g.beginPath();
  g.ellipse(0, -190, 8, 6, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#7d2f25';
  g.beginPath();
  g.ellipse(0, -190, 3.5, 2.5, 0, 0, Math.PI * 2);
  g.fill();
  // The hair: high and full at the back, swept forward over the top, its front curling down past the brow on the right.
  const hair = () =>
    path(g, [
      [-43, -228], [-50, -246, -50, -268, -36, -282], [-22, -296, 8, -300, 32, -292],
      [52, -286, 66, -268, 64, -250], [63, -240, 58, -230, 50, -228], [46, -228, 44, -234, 42, -238],
      [30, -250, 12, -252, -2, -248], [-16, -244, -26, -250, -34, -242], [-38, -238, -40, -232, -43, -228],
    ]);
  g.fillStyle = '#f7d37a';
  hair();
  g.fill();
  shade(g, hair, '#e0ae4a', -2, 7);
  g.strokeStyle = '#fbe6a6';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(-34, -270);
  g.quadraticCurveTo(8, -298, 52, -268);
  g.stroke();
  g.strokeStyle = '#e6b955';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(-38, -254);
  g.quadraticCurveTo(10, -284, 56, -250);
  g.stroke();
  g.beginPath();
  g.moveTo(-26, -248);
  g.quadraticCurveTo(14, -268, 48, -240);
  g.stroke();
  holdProp(g, pose);
}

/** Sam Bankman-Fried's curls: a ring around the crown and a few on top, wider than the head. */
const CURLS: [number, number, number][] = (() => {
  const out: [number, number, number][] = [];
  for (let i = 0; i <= 12; i++) {
    const a = Math.PI * (0.98 + (1.04 * i) / 12);
    out.push([Math.cos(a) * 46, -226 + Math.sin(a) * 50, 15 + (i % 2) * 2]);
  }
  out.push([-44, -206, 13], [44, -206, 13], [-30, -246, 14], [0, -252, 15], [30, -246, 14], [-14, -240, 12], [14, -240, 12]);
  return out;
})();

function sbf(g: G, pose: PersonPose): void {
  const skin = '#f2cdab';
  const skinLo = '#ddb08b';
  const tee = '#7b808d';
  body(g, { skinLo, top: tee, topLo: '#676c79', legs: skin, shoes: '#dfe1e6', shorts: '#a8915f' });
  g.strokeStyle = '#676c79';
  g.lineWidth = 5;
  g.beginPath();
  g.arc(0, -162, 16, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  // Short sleeves, then bare arms; the right one raised to wave when `raise` is set.
  const flail = pose.flail ?? 0;
  for (const side of [-1, 1]) {
    let [hx, hy] = [side * (58 + 16 * flail), -78 - 152 * flail];
    let [ex, ey] = [side * (52 + 10 * flail), -104 - 78 * flail];
    if (side === 1 && pose.raise) {
      [hx, hy] = raisedHand(pose);
      [ex, ey] = [46 + (hx - 46) * 0.5 + 12 * raised(pose), -150 + (hy + 150) * 0.5];
    }
    limb(g, side * 46, -150, ex, ey, 22, tee);
    limb(g, ex, ey, hx, hy, 18, skin, skin);
  }
  holdProp(g, pose);
  const head = () => {
    g.beginPath();
    g.ellipse(0, -214, 40, 44, 0, 0, Math.PI * 2);
  };
  g.fillStyle = skin;
  head();
  g.fill();
  shade(g, head, skinLo, 8, 3);
  // Sleepy half-lidded eyes looking off to the side (wide open when falling), a small flat mouth.
  const lid = 0.5 * (1 - flail);
  eye(g, -15, -214, 7, [0.6, 0.2], lid, skinLo);
  eye(g, 15, -214, 7, [0.6, 0.2], lid, skinLo);
  g.strokeStyle = '#8a4a3c';
  g.lineWidth = 3.5;
  g.lineCap = 'round';
  if (flail > 0.5) {
    g.fillStyle = '#5a1d38';
    g.beginPath();
    g.ellipse(0, -190, 6, 7, 0, 0, Math.PI * 2);
    g.fill();
  } else {
    g.beginPath();
    g.moveTo(-7, -190);
    g.lineTo(7, -191);
    g.stroke();
  }
  const hair = () => {
    g.beginPath();
    for (const [cx, cy, r] of CURLS) {
      g.moveTo(cx + r, cy);
      g.arc(cx, cy, r, 0, Math.PI * 2);
    }
  };
  g.fillStyle = '#2b1c15';
  hair();
  g.fill();
  shade(g, hair, '#1d120d', 0, 5);
  g.strokeStyle = '#47302a';
  g.lineWidth = 2.2;
  for (const [cx, cy, r] of CURLS) {
    g.beginPath();
    g.arc(cx - r * 0.15, cy - r * 0.1, r * 0.55, Math.PI * 1.1, Math.PI * 1.9);
    g.stroke();
  }
}

/** Milei's mane: long messy locks swept up and out from the crown, each leaning away from the middle. */
const MANE_C = { x: 0, y: -236 };
const MANE_N = 9;
const maneAt = (deg: number, r: number): [number, number] => [MANE_C.x + Math.cos((deg * Math.PI) / 180) * r, MANE_C.y + Math.sin((deg * Math.PI) / 180) * r];

function milei(g: G, pose: PersonPose): void {
  const skin = '#e7b187';
  const skinLo = '#cf966d';
  const jacket = '#1c1c22';
  body(g, { skinLo, top: jacket, topLo: '#121216', legs: '#23232b', shoes: '#0c0c10' });
  g.fillStyle = '#2c2c36';
  path(g, [[-20, -160], [0, -124], [20, -160]]);
  g.fill();
  g.fillStyle = '#2a2a32';
  path(g, [[-22, -162], [-6, -126], [-26, -132], [-40, -156]]);
  g.fill();
  path(g, [[22, -162], [6, -126], [26, -132], [40, -156]]);
  g.fill();
  arms(g, jacket, skin, pose.flail ?? 0);
  const head = () =>
    path(g, [[-36, -224], [-38, -262, -18, -276, 0, -276], [18, -276, 38, -262, 36, -224], [38, -188, 22, -166, 0, -166], [-22, -166, -38, -188, -36, -224]]);
  g.fillStyle = skin;
  head();
  g.fill();
  shade(g, head, skinLo, 8, 3);
  const mane = () => {
    g.beginPath();
    const a0 = -178;
    const a1 = -2;
    g.moveTo(...maneAt(a0, 44));
    for (let i = 0; i < MANE_N; i++) {
      const deg = a0 + ((a1 - a0) * (i + 0.5)) / MANE_N;
      const lean = deg < -90 ? -16 : 16;
      const r = 70 + ((i * 7) % 3) * 6;
      const [c1x, c1y] = maneAt(deg - 6, r * 0.72);
      const [tx, ty] = maneAt(deg + lean, r);
      g.quadraticCurveTo(c1x, c1y, tx, ty);
      const [c2x, c2y] = maneAt(deg + lean * 0.4, r * 0.62);
      const [nx, ny] = maneAt(a0 + ((a1 - a0) * (i + 1)) / MANE_N, 46);
      g.quadraticCurveTo(c2x, c2y, nx, ny);
    }
    g.lineTo(...maneAt(-2, 30));
    g.lineTo(...maneAt(-178, 30));
    g.closePath();
  };
  g.fillStyle = '#3a2416';
  mane();
  g.fill();
  shade(g, mane, '#26170d', 0, 8);
  g.strokeStyle = '#6a4930';
  g.lineWidth = 2.6;
  g.lineCap = 'round';
  for (let i = 0; i < MANE_N; i++) {
    const deg = -178 + (176 * (i + 0.5)) / MANE_N;
    const lean = deg < -90 ? -14 : 14;
    g.beginPath();
    g.moveTo(...maneAt(deg, 40));
    g.quadraticCurveTo(...maneAt(deg + lean * 0.3, 54), ...maneAt(deg + lean * 0.8, 62));
    g.stroke();
  }
  // The forehead under the mane, then long thick sideburns down to the jaw.
  g.fillStyle = skin;
  path(g, [[-30, -246], [-14, -256, 14, -256, 30, -246], [30, -236], [-30, -236]]);
  g.fill();
  g.fillStyle = '#3a2416';
  path(g, [[-40, -246], [-28, -246], [-26, -200], [-31, -186], [-38, -192], [-42, -214]]);
  g.fill();
  path(g, [[40, -246], [28, -246], [26, -200], [31, -186], [38, -192], [42, -214]]);
  g.fill();
  // Heavy brows angled to the middle, an intense stare, a firm mouth.
  g.fillStyle = '#2a1a10';
  path(g, [[-28, -240], [-8, -234], [-8, -229], [-28, -233]]);
  g.fill();
  path(g, [[28, -240], [8, -234], [8, -229], [28, -233]]);
  g.fill();
  eye(g, -17, -222, 6.5, [0, 0]);
  eye(g, 17, -222, 6.5, [0, 0]);
  g.strokeStyle = '#7d3a2c';
  g.lineWidth = 3.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-10, -186);
  g.quadraticCurveTo(0, -189, 10, -186);
  g.stroke();
}

/** The arms for a pose: hanging, thrown up (`flail`), one raised to hold a prop, or one held out to a side. Short
 *  sleeves end a third of the way down, with bare forearms below. */
function posedArms(g: G, pose: PersonPose, sleeve: string, skin: string, short = false): void {
  const flail = pose.flail ?? 0;
  for (const side of [-1, 1] as const) {
    let hx = side * (58 + 18 * flail);
    let hy = -74 - 150 * flail;
    const open = pose.open ?? 0;
    if (open > 0) [hx, hy] = [hx + (side * 104 - hx) * open, hy + (-196 - hy) * open];
    const type = pose.type ?? 0;
    if (type > 0) {
      // Each hand taps on its own beat while the hands are all the way on the keys.
      const tap = pose.t === undefined ? 0 : 4 * clamp01((type - 0.8) / 0.2) * Math.max(0, Math.sin(pose.t * 17 + side * 1.9));
      [hx, hy] = [hx + (side * 26 - hx) * type, hy + (-90 - tap - hy) * type];
    }
    const [sx, sy] = [side * 44, -146];
    const aim = pose.aim;
    if (pose.raise && side === 1) [hx, hy] = raisedHand(pose);
    else if (pose.point === side) [hx, hy] = aim === undefined ? [side * 108, -170] : [sx + side * 68 * Math.cos(aim), sy - 68 * Math.sin(aim)];
    if (!short) {
      limb(g, sx, sy, hx, hy, 24, sleeve, skin);
    } else {
      const ex = sx + (hx - sx) * 0.36;
      const ey = sy + (hy - sy) * 0.36;
      limb(g, ex, ey, hx, hy, 19, skin, skin);
      limb(g, sx, sy, ex, ey, 25, sleeve);
    }
    if (pose.point === side && !(pose.raise && side === 1)) {
      // The index finger, out past the hand.
      g.strokeStyle = skin;
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(hx, hy);
      if (aim === undefined) g.lineTo(hx + side * 22, hy - 3);
      else g.lineTo(hx + side * 22 * Math.cos(aim), hy - 22 * Math.sin(aim));
      g.stroke();
    }
  }
}

function ears(g: G, x: number, y: number, rx: number, ry: number, skin: string, skinLo: string): void {
  for (const side of [-1, 1]) {
    g.fillStyle = skin;
    g.beginPath();
    g.ellipse(side * x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = skinLo;
    g.beginPath();
    g.ellipse(side * (x + rx * 0.15), y, rx * 0.5, ry * 0.6, 0, 0, Math.PI * 2);
    g.fill();
  }
}

/** Anatoly Yakovenko: a black cap, a short brown beard going grey, heavy-lidded eyes, a dark overshirt open on a tee. */
function toly(g: G, pose: PersonPose): void {
  const skin = '#ebb890';
  const skinLo = '#d49c73';
  const shirt = '#2f3632';
  body(g, { skinLo, top: shirt, topLo: '#232925', legs: '#474a53', shoes: '#141518' });
  // The tee down the open front, its round neck, and the overshirt's collar points.
  g.fillStyle = '#b3b8a1';
  path(g, [[-19, -160], [19, -160], [12, -57], [-12, -57]]);
  g.fill();
  g.strokeStyle = '#989d86';
  g.lineWidth = 4;
  g.beginPath();
  g.arc(0, -164, 14, 0.12 * Math.PI, 0.88 * Math.PI);
  g.stroke();
  g.fillStyle = '#242a26';
  path(g, [[-15, -164], [-5, -146], [-20, -136], [-34, -156]]);
  g.fill();
  path(g, [[15, -164], [5, -146], [20, -136], [34, -156]]);
  g.fill();
  posedArms(g, pose, shirt, skin);
  // Looking up (`tilt`): the head rolls about the neck toward the look, and the face lifts under the bill.
  const tilt = pose.tilt ?? 0;
  g.save();
  if (tilt) {
    g.translate(0, -166);
    g.rotate(0.18 * tilt * Math.sign(pose.look?.[0] || 1));
    g.translate(0, 166);
  }
  ears(g, 39, -218, 7, 10, skin, skinLo);
  const head = () =>
    path(g, [[-38, -220], [-40, -258, -20, -272, 0, -272], [20, -272, 40, -258, 38, -220], [40, -186, 24, -166, 0, -166], [-24, -166, -40, -186, -38, -220]]);
  g.fillStyle = skin;
  head();
  g.fill();
  shade(g, head, skinLo, 8, 3);
  // Short dark hair at the temples, under the cap.
  g.fillStyle = '#4a3b2f';
  path(g, [[-40, -246], [-31, -247], [-31, -232], [-37, -224], [-41, -232]]);
  g.fill();
  path(g, [[40, -246], [31, -247], [31, -232], [37, -224], [41, -232]]);
  g.fill();
  g.save();
  g.translate(0, -8 * tilt);
  // A short full beard along the jaw and over the chin, with a moustache and a few grey hairs.
  const beard = () =>
    path(g, [
      [-39, -228], [-41, -196, -30, -162, 0, -158], [30, -162, 41, -196, 39, -228], [33, -228],
      [31, -208, 22, -197, 11, -198], [5, -201, -5, -201, -11, -198], [-22, -197, -31, -208, -33, -228],
    ]);
  g.fillStyle = '#5c4737';
  beard();
  g.fill();
  shade(g, beard, '#47372b', 0, 5);
  g.fillStyle = '#5c4737';
  path(g, [[-15, -199], [-7, -206, 0, -203], [7, -206, 15, -199], [8, -197, 0, -199], [-8, -197, -15, -199]]);
  g.fill();
  g.strokeStyle = '#a3978b';
  g.lineWidth = 2;
  g.lineCap = 'round';
  for (const [x0, y0, x1, y1] of [[-8, -172, -4, -165], [5, -174, 9, -167], [-22, -182, -19, -175], [20, -184, 23, -177]]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
  // Mid-sentence: a small open mouth in the beard.
  g.fillStyle = '#6e2f2a';
  g.beginPath();
  g.ellipse(0, -190, 6.5, 3.8, 0, 0, Math.PI * 2);
  g.fill();
  // Heavy lids, a sideways look, straight dark brows.
  const look: [number, number] = pose.look ? [pose.look[0], pose.look[1]] : [0.45, 0.15];
  const lid = 0.4 - 0.28 * Math.max(0, -look[1]);
  eye(g, -15, -224, 6.5, look, lid, skinLo);
  eye(g, 15, -224, 6.5, look, lid, skinLo);
  g.fillStyle = '#3a2b20';
  path(g, [[-28, -236], [-7, -239], [-7, -233.5], [-28, -231]]);
  g.fill();
  path(g, [[28, -236], [7, -239], [7, -233.5], [28, -231]]);
  g.fill();
  g.restore();
  // The cap: a low black crown with a button on top, and the bill curving out over the brows.
  const crown = () => path(g, [[-42, -249], [-44, -274, -22, -285, 0, -285], [22, -285, 44, -274, 42, -249], [20, -252, -20, -252, -42, -249]]);
  g.fillStyle = '#1d1e22';
  crown();
  g.fill();
  shade(g, crown, '#131417', 7, 2);
  g.fillStyle = '#34373e';
  g.beginPath();
  g.arc(0, -284, 4, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#25272c';
  path(g, [[-50, -250], [-34, -258, 34, -258, 50, -250], [36, -237, -36, -237, -50, -250]]);
  g.fill();
  g.strokeStyle = '#3b3e46';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(-46, -252);
  g.quadraticCurveTo(0, -260, 46, -252);
  g.stroke();
  g.restore();
  holdProp(g, pose);
}

/** Mert Mumtaz: a shaved head, a big dark beard, thick brows and a grin, in a blue tee. */
function mert(g: G, pose: PersonPose): void {
  const skin = '#e2a882';
  const skinLo = '#c98e68';
  const tee = '#3e5fdd';
  const teeLo = '#2f4ab5';
  body(g, { skinLo, top: tee, topLo: teeLo, legs: '#2c3452', shoes: '#ecebf0' });
  g.strokeStyle = teeLo;
  g.lineWidth = 5;
  g.beginPath();
  g.arc(0, -162, 16, 0.15 * Math.PI, 0.85 * Math.PI);
  g.stroke();
  posedArms(g, pose, tee, skin, true);
  ears(g, 40, -220, 7.5, 10.5, skin, skinLo);
  const head = () =>
    path(g, [[-38, -222], [-40, -265, -20, -283, 0, -283], [20, -283, 40, -265, 38, -222], [40, -188, 24, -168, 0, -168], [-24, -168, -40, -188, -38, -222]]);
  g.fillStyle = skin;
  head();
  g.fill();
  shade(g, head, skinLo, 8, 3);
  // A shaved head catches the light.
  g.fillStyle = 'rgba(255, 244, 228, 0.34)';
  g.beginPath();
  g.ellipse(-13, -267, 13, 6, -0.35, 0, Math.PI * 2);
  g.fill();
  // The beard: full and dark, ear to ear and well past the chin, with a moustache.
  const beard = () =>
    path(g, [
      [-39, -228], [-45, -190, -34, -146, 0, -140], [34, -146, 45, -190, 39, -228], [33, -228],
      [31, -205, 21, -195, 10, -197], [4, -199, -4, -199, -10, -197], [-21, -195, -31, -205, -33, -228],
    ]);
  g.fillStyle = '#2a1b13';
  beard();
  g.fill();
  shade(g, beard, '#1b110b', 0, 6);
  g.fillStyle = '#2a1b13';
  path(g, [[-17, -198], [-8, -207, 0, -204], [8, -207, 17, -198], [8, -195, 0, -197], [-8, -195, -17, -198]]);
  g.fill();
  g.strokeStyle = '#4a3427';
  g.lineWidth = 2.2;
  g.lineCap = 'round';
  for (const [x0, y0, x1, y1] of [[-24, -176, -20, -166], [-8, -160, -5, -151], [8, -162, 6, -152], [24, -178, 21, -168], [-30, -198, -29, -188], [30, -198, 29, -188]]) {
    g.beginPath();
    g.moveTo(x0, y0);
    g.lineTo(x1, y1);
    g.stroke();
  }
  // A grin in the beard.
  g.fillStyle = '#fffaf2';
  path(g, [[-11, -192], [0, -190.5, 11, -192], [8, -184, 0, -183], [-8, -184, -11, -192]]);
  g.fill();
  // Eyes looking straight out, under thick level brows.
  eye(g, -15, -225, 6.5, [0, 0.1]);
  eye(g, 15, -225, 6.5, [0, 0.1]);
  g.fillStyle = '#21150e';
  path(g, [[-29, -237], [-18, -243, -7, -240], [-7, -234], [-18, -237, -29, -232]]);
  g.fill();
  path(g, [[29, -237], [18, -243, 7, -240], [7, -234], [18, -237, 29, -232]]);
  g.fill();
  holdProp(g, pose);
}

/** Gary Gensler: a bald dome ringed with grey, big ears, a wide closed-lip smile, a dark suit and a checked blue tie. */
function gensler(g: G, pose: PersonPose): void {
  const skin = '#f0bd9d';
  const skinLo = '#d9a082';
  const suit = '#2b2f3b';
  const suitLo = '#21242e';
  body(g, { skinLo, top: suit, topLo: suitLo, legs: '#262a35', shoes: '#0f1117' });
  g.fillStyle = '#a9d0ee';
  path(g, [[-22, -160], [0, -112], [22, -160]]);
  g.fill();
  const tie = () => path(g, [[-7, -156], [7, -156], [10, -146], [7, -86], [0, -78], [-7, -86], [-10, -146]]);
  g.fillStyle = '#1e3c8c';
  tie();
  g.fill();
  g.save();
  tie();
  g.clip();
  g.fillStyle = '#dfe8ff';
  for (let y = -150; y < -78; y += 7) for (let x = -12 + (((y + 150) / 7) % 2) * 3.5; x < 12; x += 7) g.fillRect(x, y, 2.6, 2.6);
  g.restore();
  g.fillStyle = '#162f70';
  path(g, [[-7, -156], [7, -156], [5, -148], [-5, -148]]);
  g.fill();
  g.fillStyle = suitLo;
  path(g, [[-24, -160], [-4, -116], [-16, -112], [-34, -150]]);
  g.fill();
  path(g, [[24, -160], [4, -116], [16, -112], [34, -150]]);
  g.fill();
  posedArms(g, pose, suit, skin);
  ears(g, 39, -216, 9, 13, skin, skinLo);
  const head = () =>
    path(g, [[-37, -222], [-39, -267, -20, -285, 0, -285], [20, -285, 39, -267, 37, -222], [38, -186, 22, -164, 0, -164], [-22, -164, -38, -186, -37, -222]]);
  g.fillStyle = skin;
  head();
  g.fill();
  shade(g, head, skinLo, 8, 3);
  g.fillStyle = 'rgba(255, 246, 232, 0.42)';
  g.beginPath();
  g.ellipse(-12, -270, 14, 6.5, -0.3, 0, Math.PI * 2);
  g.fill();
  // The grey fringe: from the temples, round the sides above the ears.
  g.fillStyle = '#c3c1bc';
  path(g, [[-40, -254], [-31, -252], [-31, -233], [-35, -214], [-40, -217], [-42, -238]]);
  g.fill();
  path(g, [[40, -254], [31, -252], [31, -233], [35, -214], [40, -217], [42, -238]]);
  g.fill();
  // Smiling eyes: lids a little down, cheeks pushing up beneath, short laugh lines.
  eye(g, -15, -224, 6, [0, 0], 0.3, skinLo);
  eye(g, 15, -224, 6, [0, 0], 0.3, skinLo);
  g.strokeStyle = skinLo;
  g.lineWidth = 2.5;
  g.lineCap = 'round';
  for (const side of [-1, 1]) {
    g.beginPath();
    g.moveTo(side * 9, -214);
    g.quadraticCurveTo(side * 15, -211, side * 21, -214);
    g.moveTo(side * 26, -222);
    g.lineTo(side * 31, -219);
    g.stroke();
  }
  g.strokeStyle = '#6f6660';
  g.lineWidth = 3.5;
  g.beginPath();
  g.moveTo(-26, -235);
  g.quadraticCurveTo(-17, -240, -8, -236);
  g.moveTo(26, -235);
  g.quadraticCurveTo(17, -240, 8, -236);
  g.stroke();
  // The wide, closed smile, its corners tucked up.
  g.strokeStyle = '#9b4b3d';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(-19, -196);
  g.quadraticCurveTo(0, -183, 19, -196);
  g.stroke();
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(-21, -199);
  g.quadraticCurveTo(-20, -195, -17, -194);
  g.moveTo(21, -199);
  g.quadraticCurveTo(20, -195, 17, -194);
  g.stroke();
  holdProp(g, pose);
}

const DRAW: Record<Who, (g: G, pose: PersonPose) => void> = { trump, sbf, milei, toly, mert, gensler };
/** Each person's face: its centre above the feet and a radius that frames head and hair, at s = 1. */
const FACE: Record<Who, { y: number; r: number }> = {
  trump: { y: -238, r: 68 },
  sbf: { y: -222, r: 68 },
  milei: { y: -244, r: 76 },
  toly: { y: -222, r: 70 },
  mert: { y: -214, r: 72 },
  gensler: { y: -226, r: 66 },
};
/** A figure's height at s = 1, hair included. */
export const PERSON_H = 300;

/** A person standing with their feet at (x, floor), about 250 px tall at s = 1. */
export function drawPerson(g: G, who: Who, x: number, floor: number, s: number, pose: PersonPose = {}): void {
  g.save();
  g.translate(x, floor);
  g.scale(s, s);
  if (pose.t !== undefined) {
    // Breathing: a slow rise and fall of about 1.5 px from the feet, and a blink now and then, out of step per person.
    const phase = PHASE[who];
    g.scale(1, 1 + 0.0055 * Math.sin((pose.t + phase) * Math.PI * 0.6));
    blinkNow = blinkAt(pose.t + phase * 1.7);
  }
  if (pose.step !== undefined) {
    g.translate(0, -3 * Math.abs(Math.sin(pose.step * Math.PI)));
    stepNow = pose.step;
  }
  DRAW[who](g, pose);
  blinkNow = 0;
  stepNow = undefined;
  g.restore();
}
const PHASE: Record<Who, number> = { trump: 0, sbf: 0.9, milei: 1.7, toly: 0.4, mert: 2.1, gensler: 1.3 };

/** A person's face filling a circle of radius r at (cx, cy), for an avatar. The caller clips. */
export function drawFace(g: G, who: Who, cx: number, cy: number, r: number): void {
  const k = r / FACE[who].r;
  drawPerson(g, who, cx, cy - FACE[who].y * k, k);
}
