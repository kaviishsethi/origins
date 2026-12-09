// Ep 7's own layer of the score, the part the engine's narrated score doesn't have: a solo piano (struck partials and a
// soft hammer), the strings that rise to the sign coming down and resolve over the bolt holes, a high violin harmonic
// for the frost, the hut's kettle, and the flip board's flaps, which sound only when its digits turn. Everything is cued
// from film.ts (HARMONY, PIANO, NOTES, LAYERS and the plan's flap turns), so a new voicing re-times it. It ducks under
// the voice as the pad does, never to silence.

import type { AudioSession, FilmAudio } from '../../engine/audio.ts';
import type { Narration } from '../../engine/narrated.ts';
import { BEAT, HARMONY, LAYERS, NOTES, PIANO, type Plan } from './film.ts';

const EIGHTH = BEAT / 2;
/** How far the layer dips while the voice speaks (the pad's own duck is 0.38). */
const DUCK = 0.5;
/** The final chord, rolled on the title's cut and left to ring into the end card. */
const HOME_RING = 5;

const pianoAt = (t: number) => {
  let v = HARMONY[0].piano;
  for (const h of HARMONY) if (t >= h.at) v = h.piano;
  return v;
};

// --- Voices ------------------------------------------------------------------------------------------------------------

/** One piano note: its fundamental and three slightly sharp partials, the higher ones dying sooner, and the felt
 *  hammer's soft knock. `ring` is how long it sounds (s). */
function piano(audio: FilmAudio, out: AudioNode, at: number, f: number, peak: number, ring: number): void {
  audio.tone(out, f, at, peak, ring);
  audio.tone(out, f * 2.003, at, peak * 0.32, ring * 0.55);
  audio.tone(out, f * 3.011, at, peak * 0.11, ring * 0.3);
  audio.tone(out, f * 4.024, at, peak * 0.045, ring * 0.18);
  audio.burst(out, at, 0.022, peak * 0.12, Math.min(3800, f * 5), 1.1, undefined, (f * 0.0137) % 1);
}

/** One flap turning over: a dry card clack and the knock of its stop, `n` flaps a few ms apart. */
function flaps(audio: FilmAudio, out: AudioNode, at: number, n: number, level: number, seed: number): void {
  for (let i = 0; i < n; i++) {
    const t = at + i * 0.014;
    audio.burst(out, t, 0.028, 0.05 * level, 2300 + 260 * i, 2.4, 1500, (seed * 0.173 + i * 0.31) % 1);
    audio.tone(out, 172 - 12 * i, t + 0.004, 0.022 * level, 0.05, 'triangle');
  }
  // The last halt's reset lands hard: a low knock under it.
  if (level > 1.2) audio.tone(out, 82, at + 0.01, 0.06, 0.24, 'triangle');
}

const noises = new WeakMap<BaseAudioContext, AudioBuffer>();
/** Two seconds of seeded white noise, looped for the kettle's breath. */
function noise(ctx: BaseAudioContext): AudioBuffer {
  let b = noises.get(ctx);
  if (b) return b;
  const len = Math.floor(ctx.sampleRate * 2);
  b = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = b.getChannelData(0);
  let seed = 0x2545f491;
  for (let i = 0; i < len; i++) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    d[i] = (seed / 2 ** 32) * 2 - 1;
  }
  noises.set(ctx, b);
  return b;
}

const rooms = new WeakMap<BaseAudioContext, AudioBuffer>();
/** A wooden room for the piano: 1.6 s of decaying noise, different in each ear, seeded so every export sounds the
 *  same. */
function room(ctx: BaseAudioContext): AudioBuffer {
  let b = rooms.get(ctx);
  if (b) return b;
  const len = Math.floor(ctx.sampleRate * 1.6);
  b = ctx.createBuffer(2, len, ctx.sampleRate);
  let seed = 0x1b873593;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return (seed / 2 ** 32) * 2 - 1;
  };
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      lp += (rnd() - lp) * (0.6 - 0.45 * p);
      d[i] = lp * (1 - p) ** 3.2 * (i < 80 ? i / 80 : 1);
    }
  }
  rooms.set(ctx, b);
  return b;
}

interface Bus {
  duck: GainNode;
  piano: AudioNode;
  board: AudioNode;
  air: AudioNode;
  /** Which long voices this session has started. */
  started: Set<string>;
}
/** The layer's mix for a session: the piano a little warm and in the room, the board dry and a little right (it hangs
 *  right of the road), the strings, the harmonic and the kettle in the room. */
function startBus(audio: FilmAudio, s: AudioSession, ducked: boolean): Bus {
  const ctx = audio.ctx;
  const duck = ctx.createGain();
  duck.gain.value = ducked ? DUCK : 1;
  duck.connect(s.out);
  const verb = ctx.createConvolver();
  verb.buffer = room(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.3;
  verb.connect(wet).connect(duck);
  const top = ctx.createBiquadFilter();
  top.type = 'lowpass';
  top.frequency.value = 4200;
  top.Q.value = 0.4;
  top.connect(duck);
  top.connect(verb);
  const board = ctx.createStereoPanner();
  board.pan.value = 0.22;
  board.connect(duck);
  const air = ctx.createGain();
  air.connect(duck);
  air.connect(verb);
  return { duck, piano: top, board, air, started: new Set() };
}

/** A long voice's gain shape as points [film time, level]; laid from `from` on (a session may start part way in). */
function envelope(gain: AudioParam, s: AudioSession, pts: readonly (readonly [number, number])[], from: number): void {
  const at = (t: number) => s.at(t);
  const level = (t: number) => {
    if (t <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) if (t <= pts[i][0]) return pts[i - 1][1] + ((pts[i][1] - pts[i - 1][1]) * (t - pts[i - 1][0])) / (pts[i][0] - pts[i - 1][0]);
    return pts[pts.length - 1][1];
  };
  gain.setValueAtTime(0, at(from));
  gain.linearRampToValueAtTime(level(from + 0.03), at(from + 0.03));
  for (const [t, v] of pts) if (t > from + 0.03) gain.linearRampToValueAtTime(v, at(t));
}

/** The strings: four voices of two detuned saws each, through a lowpass that opens as they swell; the sign's F, then
 *  on "came down" G, then over the bolt holes home to C, and gone before the frost. */
function strings(audio: FilmAudio, bus: Bus, s: AudioSession, from: number): void {
  const L = LAYERS.strings;
  const ctx = audio.ctx;
  const g = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.6;
  lp.frequency.setValueAtTime(700, s.at(from));
  lp.frequency.linearRampToValueAtTime(2300, s.at(Math.max(from, L.peak)));
  lp.frequency.linearRampToValueAtTime(1500, s.at(L.end));
  lp.connect(g).connect(bus.air);
  envelope(g.gain, s, [[L.from, 0], [L.peak, 0.032], [L.resolve, 0.036], [L.resolve + 1.2, 0.03], [L.end, 0]], from);
  const stop = s.at(L.end + 0.1);
  L.rise.forEach((f0, i) => {
    for (const cents of [-7, 6]) {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.detune.value = cents;
      const pitch = (t: number) => (t >= L.resolve ? L.home[i] : t >= L.peak ? L.top[i] : f0);
      o.frequency.setValueAtTime(pitch(from), s.at(from));
      for (const [t, f] of [[L.peak, L.top[i]], [L.resolve, L.home[i]]] as const) if (t > from) o.frequency.setTargetAtTime(f, s.at(t), 0.06);
      const v = ctx.createGain();
      v.gain.value = i === 0 ? 0.32 : 0.24;
      o.connect(v).connect(lp);
      o.start(s.at(from));
      o.stop(stop);
      s.own(o);
    }
  });
}

/** The frost's high violin harmonic: a pure tone with a slow vibrato, drawn in slowly and let go into the hut. */
function harmonic(audio: FilmAudio, bus: Bus, s: AudioSession, from: number): void {
  const L = LAYERS.harmonic;
  const ctx = audio.ctx;
  const o = ctx.createOscillator();
  o.frequency.value = L.f;
  const vib = ctx.createOscillator();
  vib.frequency.value = 5.5;
  const depth = ctx.createGain();
  depth.gain.value = L.f * 0.0035;
  vib.connect(depth).connect(o.frequency);
  const g = ctx.createGain();
  o.connect(g).connect(bus.air);
  envelope(g.gain, s, [[L.from, 0], [L.from + 1.1, 0.011], [L.to - 0.4, 0.01], [L.to + 0.5, 0]], from);
  for (const n of [o, vib]) {
    n.start(s.at(from));
    n.stop(s.at(L.to + 0.6));
    s.own(n);
  }
}

/** The kettle on the stove: two close whistles beating against each other over a breath of steam, its pitch rising as
 *  it comes to the boil, soft under the voice, and taken off the heat before the notebook page. */
function kettle(audio: FilmAudio, bus: Bus, s: AudioSession, from: number): void {
  const L = LAYERS.kettle;
  const ctx = audio.ctx;
  const g = ctx.createGain();
  g.connect(bus.air);
  envelope(g.gain, s, [[L.from, 0], [L.from + 0.9, 0.012], [L.to - 0.5, 0.013], [L.to, 0]], from);
  const end = s.at(L.to + 0.1);
  for (const [f, k] of [[2090, 1], [2103, 0.7], [4180, 0.12]] as const) {
    const o = ctx.createOscillator();
    o.frequency.setValueAtTime(f * (from > L.from + 0.8 ? 1 : 0.82), s.at(from));
    o.frequency.setTargetAtTime(f, s.at(Math.max(from, L.from)), 0.3);
    const v = ctx.createGain();
    v.gain.value = k;
    o.connect(v).connect(g);
    o.start(s.at(from));
    o.stop(end);
    s.own(o);
  }
  const steam = ctx.createBufferSource();
  steam.buffer = noise(ctx);
  steam.loop = true;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2400;
  bp.Q.value = 1.6;
  const v = ctx.createGain();
  v.gain.value = 0.6;
  steam.connect(bp).connect(v).connect(g);
  steam.start(s.at(from));
  steam.stop(end);
  s.own(steam);
}

// --- The layer ---------------------------------------------------------------------------------------------------------

/** The layer's scheduleAudio, to run alongside narratedScore's. */
export function pianoScore(narration: Narration, plan: Plan): (audio: FilmAudio, prevT: number, nextT: number) => void {
  const buses = new WeakMap<AudioSession, Bus>();
  // When the voice is speaking: each line, bridged across short breaths, as the pad's duck does.
  const speech: [number, number][] = [];
  for (const l of narration.lines) {
    const last = speech[speech.length - 1];
    if (last && l.start - last[1] < 1.1) last[1] = l.end;
    else speech.push([l.start, l.end]);
  }
  const speaking = (t: number) => speech.some(([a, b]) => t >= a - 0.2 && t <= b + 0.25);
  const within = (t: number, a: number, b: number) => t >= a && t < b;
  // Every note the patterns play, laid out once: [time, Hz, peak, ring].
  const notes: [number, number, number, number][] = NOTES.map(([t, f, level, ring]) => [t, f, 0.075 * level, ring]);
  for (const sec of PIANO) {
    const step = sec.pattern === 'quarters' ? BEAT : EIGHTH;
    let last: readonly number[] | null = null;
    for (let k = 0, t = sec.from; t < sec.to - 0.02; k++, t = sec.from + k * step) {
      const chord = pianoAt(t);
      if (sec.pattern === 'eighths') {
        const order = [0, 2, 3, 4, 3, 2, 1, 2];
        const lift = [1, 0.62, 0.76, 0.66, 0.7, 0.6, 0.8, 0.6];
        const i = k % 8;
        notes.push([t, chord[order[i]], 0.05 * sec.level * lift[i], i === 0 ? 2.2 : 1.2]);
      } else if (sec.pattern === 'quarters') {
        const order = [0, 3, 2, 4];
        const i = k % 4;
        notes.push([t, chord[order[i]], 0.055 * sec.level * (i === 0 ? 1 : 0.72), i === 0 ? 2.6 : 1.6]);
      } else if (sec.pattern === 'theme') {
        if (chord !== last) {
          // Ep 1's progression: each chord rolled where it comes in.
          chord.forEach((f, n) => notes.push([t + n * 0.03, f, 0.06 * sec.level * (n === 0 ? 1 : 0.8), 2.8]));
          last = chord;
        } else {
          const order = [2, 3, 4, 3];
          notes.push([t, chord[order[k % 4]], 0.034 * sec.level, 1.1]);
        }
      }
    }
  }
  // Home: the title's C, rolled, left to ring into the end card.
  const home = HARMONY[HARMONY.length - 1];
  home.piano.forEach((f, n) => notes.push([home.at + n * 0.045, f, 0.07 * (n === 0 ? 1 : 0.78), HOME_RING]));
  notes.sort((a, b) => a[0] - b[0]);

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
    for (const [t, f, peak, ring] of notes) if (within(t, prevT, nextT)) piano(audio, bus.piano, s.at(t), f, peak, ring);
    plan.flaps.forEach((fl, i) => {
      if (within(fl.t, prevT, nextT)) flaps(audio, bus.board, s.at(fl.t), fl.flaps, fl.level, i);
    });
    // The long voices start when their time comes, or straight away if the session starts part way through them.
    const long: [string, number, number, (a: FilmAudio, b: Bus, s: AudioSession, from: number) => void][] = [
      ['strings', LAYERS.strings.from, LAYERS.strings.end, strings],
      ['harmonic', LAYERS.harmonic.from, LAYERS.harmonic.to, harmonic],
      ['kettle', LAYERS.kettle.from, LAYERS.kettle.to, kettle],
    ];
    for (const [name, from, to, start] of long) {
      if (bus.started.has(name) || nextT <= from || prevT >= to - 0.2) continue;
      bus.started.add(name);
      start(audio, bus, s, Math.max(from, prevT));
    }
  };
}
