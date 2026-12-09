// Ep 6's band: the desert-folk layer the engine's narrated score doesn't have (its plucks are mallets). A fingerpicked
// guitar ostinato on the eighths from the first bar; a second guitar and a shaker from July; a hand drum from July 29; a
// celesta from "Alpenglow", an arpeggio on each flash of the booths together, until the coast; and under "beta" one
// celesta note, left hanging into the title. The guitars are plucked strings (Karplus–Strong: a softened noise burst in
// a tuned, damped delay loop), each pitch rendered once into a buffer. The band ducks under the voice as the pad does,
// never to silence, and plays on steady through the near miss: only its chord changes (HARMONY: Esus4 held through the
// dark run, A on the relay clack). The frame drum and Ep 1's clock are the film's cues (film.ts).

import type { AudioSession, FilmAudio } from '../../engine/audio.ts';
import type { Narration } from '../../engine/narrated.ts';
import { BAND, BEAT, GRID0, HARMONY } from './film.ts';

const EIGHTH = BEAT / 2;
/** How far the band dips while the voice speaks (the pad's own duck is 0.38). */
const DUCK = 0.5;
/** The first guitar's eighths through a bar, as notes of the chord's guitar voicing (0 its root, low to high), and how
 *  hard each is picked: the root on one, the fifth on three, the treble walking between. */
const PICK = [0, 2, 3, 2, 1, 2, 4, 3] as const;
const PICK_LEVEL = [1, 0.62, 0.74, 0.6, 0.86, 0.6, 0.72, 0.62] as const;
/** The second guitar's answer, an octave up, on the eighths it plays. */
const ANSWER: readonly (readonly [number, number])[] = [
  [2, 4],
  [3, 3],
  [6, 4],
  [7, 2],
];
/** The celesta's arpeggio over Dmaj7 (D5, F#5, A5, C#6), and the note it leaves hanging under "beta" (E6, the D chord's
 *  ninth). */
const ARPEGGIO = [587.33, 739.99, 880, 1108.73] as const;
const HANG = 1318.51;

const guitarAt = (t: number) => {
  let v = HARMONY[0].guitar;
  for (const h of HARMONY) if (t >= h.at) v = h.guitar;
  return v;
};

// --- Voices ------------------------------------------------------------------------------------------------------------

const strings = new WeakMap<BaseAudioContext, Map<number, AudioBuffer>>();
/** A plucked string at f Hz, 2.2 s long, normalised: a seeded noise burst one period long, softened by `soft` (0..1,
 *  higher is darker) and centred, recirculating through a delay of one period that averages each pass (the string's
 *  damping), with a fractional delay so it plays in tune; lower strings ring longer. */
function stringAt(ctx: BaseAudioContext, f: number, soft: number): AudioBuffer {
  let cache = strings.get(ctx);
  if (!cache) strings.set(ctx, (cache = new Map()));
  const key = Math.round(f * 100) * 10 + Math.round(soft * 9);
  const hit = cache.get(key);
  if (hit) return hit;
  const sr = ctx.sampleRate;
  const n = Math.floor(sr * 2.2);
  const buf = ctx.createBuffer(1, n, sr);
  const y = buf.getChannelData(0);
  const period = sr / f - 0.5;
  const whole = Math.floor(period);
  const part = period - whole;
  const t60 = 1 + 140 / f;
  const loss = 10 ** (-3 / (f * t60));
  let seed = key % 2147483647 || 1;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 2 ** 32) * 2 - 1;
  };
  const burst = new Float32Array(whole);
  let lp = 0;
  for (let i = 0; i < whole; i++) burst[i] = lp += (rnd() - lp) * (1 - soft);
  const mean = burst.reduce((a, b) => a + b, 0) / Math.max(1, whole);
  const at = (i: number) => (i >= 0 ? y[i] : 0);
  for (let i = 0; i < n; i++) {
    const a = (1 - part) * at(i - whole) + part * at(i - whole - 1);
    const b = (1 - part) * at(i - whole - 1) + part * at(i - whole - 2);
    y[i] = (i < whole ? burst[i] - mean : 0) + loss * 0.5 * (a + b);
  }
  let peak = 0;
  for (let i = 0; i < n; i++) peak = Math.max(peak, Math.abs(y[i]));
  const fade = Math.floor(sr * 0.15);
  for (let i = 0; i < n; i++) y[i] = (y[i] / (peak || 1)) * Math.min(1, (n - i) / fade);
  cache.set(key, buf);
  return buf;
}
/** One plucked note, let ring a while and then damped. */
function pluck(audio: FilmAudio, out: AudioNode, at: number, f: number, peak: number, soft: number, ring: number): void {
  const ctx = audio.ctx;
  const src = ctx.createBufferSource();
  src.buffer = stringAt(ctx, f, soft);
  const g = ctx.createGain();
  g.gain.setValueAtTime(peak, at);
  g.gain.setTargetAtTime(0, at + ring, 0.12);
  src.connect(g).connect(out);
  src.start(at);
  src.stop(at + Math.min(src.buffer.duration, ring + 0.7));
}
/** A celesta note: a bell-like sine with a little of its octave and its bright fourth partial at the strike. */
function celesta(audio: FilmAudio, out: AudioNode, at: number, f: number, peak: number, decay: number): void {
  audio.tone(out, f, at, peak, decay);
  audio.tone(out, f * 2, at, peak * 0.2, decay * 0.35);
  audio.tone(out, f * 3.98, at, peak * 0.07, 0.18);
}

const rooms = new WeakMap<BaseAudioContext, AudioBuffer>();
/** A small room for the band: 1.3 s of decaying noise, different in each ear, seeded so every export sounds the same. */
function room(ctx: BaseAudioContext): AudioBuffer {
  let b = rooms.get(ctx);
  if (b) return b;
  const len = Math.floor(ctx.sampleRate * 1.3);
  b = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 0x6b8b4567;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 2 ** 32) * 2 - 1;
  };
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      lp += (rnd() - lp) * (0.75 - 0.5 * p);
      d[i] = lp * (1 - p) ** 3 * (i < 60 ? i / 60 : 1);
    }
  }
  rooms.set(ctx, b);
  return b;
}

interface Bus {
  duck: GainNode;
  first: AudioNode;
  second: AudioNode;
  hands: AudioNode;
  bell: AudioNode;
}
/** The band's mix for a session: each voice into the duck and the room, the guitars through a body resonance and a
 *  gentle top cut, the first a little left of centre and the second right. */
function startBus(audio: FilmAudio, s: AudioSession, ducked: boolean): Bus {
  const ctx = audio.ctx;
  const duck = ctx.createGain();
  duck.gain.value = ducked ? DUCK : 1;
  duck.connect(s.out);
  const verb = ctx.createConvolver();
  verb.buffer = room(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.24;
  verb.connect(wet).connect(duck);
  const guitar = (pan: number) => {
    const body = ctx.createBiquadFilter();
    body.type = 'peaking';
    body.frequency.value = 190;
    body.Q.value = 0.9;
    body.gain.value = 3;
    const top = ctx.createBiquadFilter();
    top.type = 'lowpass';
    top.frequency.value = 3400;
    top.Q.value = 0.5;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    body.connect(top).connect(p);
    p.connect(duck);
    p.connect(verb);
    return body;
  };
  const send = (pan: number) => {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(duck);
    p.connect(verb);
    return p;
  };
  return { duck, first: guitar(-0.18), second: guitar(0.32), hands: send(0.12), bell: send(0) };
}

// --- The band --------------------------------------------------------------------------------------------------------------

/** The band's scheduleAudio, to run alongside narratedScore's. */
export function bandScore(narration: Narration): (audio: FilmAudio, prevT: number, nextT: number) => void {
  const buses = new WeakMap<AudioSession, Bus>();
  // When the voice is speaking: each line, bridged across short breaths, as the pad's duck does.
  const speech: [number, number][] = [];
  for (const l of narration.lines) {
    const last = speech[speech.length - 1];
    if (last && l.start - last[1] < 1.1) last[1] = l.end;
    else speech.push([l.start, l.end]);
  }
  const speaking = (t: number) => speech.some(([a, b]) => t >= a - 0.2 && t <= b + 0.25);
  const flashes: number[] = [];
  for (let t = BAND.alpenglow; t < BAND.flashes - 0.05; t += 2 * BEAT) flashes.push(t);
  const within = (t: number, a: number, b: number) => t >= a && t < b;

  return (audio, prevT, nextT) => {
    const s = audio.session;
    if (!s) return;
    let bus = buses.get(s);
    if (!bus) {
      bus = startBus(audio, s, speaking(Math.max(0, prevT)));
      buses.set(s, bus);
    }
    for (const [a, b] of speech) {
      if (within(a - 0.2, prevT, nextT)) bus.duck.gain.setTargetAtTime(DUCK, s.at(a - 0.2), 0.08);
      if (within(b + 0.25, prevT, nextT)) bus.duck.gain.setTargetAtTime(1, s.at(b + 0.25), 0.35);
    }
    for (let k = Math.ceil((prevT - GRID0) / EIGHTH - 1e-9); GRID0 + k * EIGHTH < nextT; k++) {
      const t = GRID0 + k * EIGHTH;
      if (t < prevT || t < BAND.from) continue;
      const when = s.at(t);
      const i = ((k % 8) + 8) % 8;
      const chord = guitarAt(t);
      // The first guitar: the ostinato on every eighth until the last shot, then on the beats only, until "beta".
      const last = t >= BAND.last;
      if (!last || (i % 2 === 0 && t < BAND.beta - 0.35)) pluck(audio, bus.first, when, chord[PICK[i]], 0.085 * PICK_LEVEL[i] * (last ? 0.8 : 1), 0.5, last ? 1.1 : 0.85);
      if (last) continue;
      // From July: the second guitar's answer and the shaker; from July 29, the hand drum on the "and" of two and four.
      if (t >= BAND.summer) {
        for (const [e, note] of ANSWER) if (e === i) pluck(audio, bus.second, when, chord[note] * 2, 0.045, 0.25, 0.5);
        audio.burst(bus.hands, when, 0.055, i % 2 === 1 ? 0.024 : 0.014, 7000, 1.4, undefined, (k * 0.137) % 1);
      }
      if (t >= BAND.wider && (i === 3 || i === 7)) {
        audio.burst(bus.hands, when, 0.05, 0.05, 1900, 4, undefined, (k * 0.271) % 1);
        audio.tone(bus.hands, 410, when, 0.03, 0.09);
      }
    }
    // The celesta: an arpeggio on each flash of the booths together, the first on "Alpenglow" itself.
    flashes.forEach((f, j) => {
      ARPEGGIO.forEach((note, n) => {
        const t = f + n * 0.07;
        if (within(t, prevT, nextT)) celesta(audio, bus.bell, s.at(t), note, j === 0 ? 0.065 : 0.032, 1.6);
      });
    });
    // Under "beta", one note, unresolved, ringing on into the title.
    if (within(BAND.beta, prevT, nextT)) celesta(audio, bus.bell, s.at(BAND.beta), HANG, 0.07, 5);
  };
}
