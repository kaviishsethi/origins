// Narrated films: one recorded voice track aligned to film time 0, and a quiet score that steps aside for it.
//
// tools/narrate/narrate.py writes the track (public/stories/<slug>/narration.m4a) and the timing the film is cut to
// (narration.json: every line's start and end, and its captions). The score under the voice: a warm pad and a soft
// sub through a synthetic hall, sparse plucks on the chord's notes with an echo, all ducked while anyone speaks, plus
// the film's cues (engine/score.ts) at full level. A film can add a driving synth pulse on the eighths, act by act, and
// a small drum machine under it.

import type { AudioSession, FilmAudio } from './audio.ts';
import { hash } from './kit.ts';
import { playCue, type Cue } from './score.ts';
import type { FilmAct } from './types.ts';

export interface NarrationChunk {
  text: string;
  start: number;
  end: number;
}

export interface NarrationLine {
  id: string;
  start: number;
  end: number;
  caption: string;
  chunks: NarrationChunk[];
  /** Each caption word and when it's said, for a film's beats (narrations voiced before Dec 6, 2026 have none). */
  words?: NarrationChunk[];
}

export interface Narration {
  duration: number;
  lines: NarrationLine[];
}

/** Fetch and decode the voice once. An AudioBuffer plays in any AudioContext, so this needs no live context. */
export async function loadVoice(url: string): Promise<AudioBuffer> {
  const bytes = await fetch(url).then((r) => {
    if (!r.ok) throw new Error('Could not load the narration.');
    return r.arrayBuffer();
  });
  return new OfflineAudioContext(1, 1, 48_000).decodeAudioData(bytes);
}

/** A line by id; a film that names a missing line is a build error, not a silent gap. */
export function line(n: Narration, id: string): NarrationLine {
  const l = n.lines.find((x) => x.id === id);
  if (!l) throw new Error(`The narration has no line "${id}".`);
  return l;
}

export interface ScoreSpec {
  voice: AudioBuffer;
  narration: Narration;
  acts: readonly FilmAct[];
  /** One chord per act, in Hz, low to high. */
  chords: readonly (readonly number[])[];
  cues: readonly Cue[];
  /** Beats per minute of the plucks. */
  bpm: number;
  /** 0..1 pluck density per act (0 rests). */
  density: readonly number[];
  /** 0..1 level of a synth pulse on every eighth, on the chord's root: one per act, or a level at any time, for a pulse
   *  that cuts on a word rather than at an act (0 or absent: none). */
  pulse?: readonly number[] | ((t: number) => number);
  /** 0..1 level of a small drum machine on the same grid, a level at any time: a kick on every beat and a closed hat on
   *  every eighth (absent: none). */
  drums?: (t: number) => number;
  /** Moments the whole score stops dead: pad, sub, plucks, pulse and their hall cut out at `at` and swell back from
   *  `until`. The voice and the cues play on. */
  stops?: readonly { at: number; until: number }[];
}

/** The pulse's eighths, as multiples of the chord's root: root, root, octave, root, fifth, root, octave, fifth. */
const PULSE = [1, 1, 2, 1, 1.5, 1, 2, 1.5];

const DUCK = 0.38;
const PAD = 0.06;

interface Bed {
  mute: GainNode;
  pad: OscillatorNode[];
  bass: OscillatorNode;
  duck: GainNode;
  plucks: GainNode;
  pulse: GainNode;
  drums: GainNode;
}

/** A film's scheduleAudio for a narrated film. */
export function narratedScore(spec: ScoreSpec): (audio: FilmAudio, prevT: number, nextT: number) => void {
  const beds = new WeakMap<AudioSession, Bed>();
  const { acts, chords, narration } = spec;
  const actAt = (t: number) => {
    let a = 0;
    for (let i = 0; i < acts.length; i++) if (t >= acts[i].start) a = i;
    return a;
  };
  const chordOf = (a: number) => chords[a % chords.length];
  const step = 60 / spec.bpm / 2;
  // When the voice is speaking: each line, bridged across short breaths so the music doesn't pump between them.
  const speech: [number, number][] = [];
  for (const l of narration.lines) {
    const last = speech[speech.length - 1];
    if (last && l.start - last[1] < 1.1) last[1] = l.end;
    else speech.push([l.start, l.end]);
  }
  const speaking = (t: number) => speech.some(([a, b]) => t >= a - 0.2 && t <= b + 0.25);

  return (audio, prevT, nextT) => {
    const s = audio.session;
    if (!s) return;
    let bed = beds.get(s);
    if (!bed) {
      const t0 = Math.max(0, prevT);
      bed = startBed(audio, s, chordOf(actAt(t0)), speaking(t0), (spec.stops ?? []).some((x) => t0 >= x.at && t0 < x.until));
      beds.set(s, bed);
      startVoice(audio, s, spec.voice, prevT);
    }
    for (let i = 1; i < acts.length; i++) {
      const start = acts[i].start;
      if (start >= prevT && start < nextT) retune(bed, chordOf(i), s.at(start));
    }
    for (const x of spec.stops ?? []) {
      if (x.at >= prevT && x.at < nextT) bed.mute.gain.setTargetAtTime(0, s.at(x.at), 0.012);
      if (x.until >= prevT && x.until < nextT) bed.mute.gain.setTargetAtTime(1, s.at(x.until), 0.25);
    }
    for (const [a, b] of speech) {
      if (a - 0.2 >= prevT && a - 0.2 < nextT) bed.duck.gain.setTargetAtTime(DUCK, s.at(a - 0.2), 0.08);
      if (b + 0.25 >= prevT && b + 0.25 < nextT) bed.duck.gain.setTargetAtTime(1, s.at(b + 0.25), 0.35);
    }
    // Plucks on the eighth-note grid, sparse and seeded, so every playthrough plays the same tune; the pulse on every one.
    for (let k = Math.ceil(prevT / step); k * step < nextT; k++) {
      const t = k * step;
      if (t < 0) continue;
      const a = actAt(t);
      const chord = chordOf(a);
      const drive = typeof spec.pulse === 'function' ? spec.pulse(t) : (spec.pulse?.[a % spec.pulse.length] ?? 0);
      if (drive > 0) audio.tone(bed.pulse, chord[0] * PULSE[k % PULSE.length], s.at(t), (k % 2 === 0 ? 0.07 : 0.05) * drive, 0.22, 'sawtooth');
      const kit = spec.drums?.(t) ?? 0;
      if (kit > 0) {
        if (k % 2 === 0) kick(audio, bed.drums, s.at(t), 0.22 * kit);
        audio.burst(bed.drums, s.at(t), 0.035, (k % 2 === 0 ? 0.03 : 0.045) * kit, 8200, 1.4, undefined, hash(k * 0.37));
      }
      const dens = spec.density[a % spec.density.length] ?? 0;
      const strong = k % 4 === 0;
      if (hash(k * 13.7) > dens * (strong ? 1 : 0.55)) continue;
      const idx = Math.floor(hash(k * 3.3) * chord.length);
      const f = chord[idx] * (hash(k * 7.1) < 0.6 ? 2 : 4);
      pluck(audio, bed.plucks, s.at(t), f, strong ? 0.05 : 0.032);
    }
    for (const cue of spec.cues) if (cue.t >= prevT && cue.t < nextT) playCue(audio, cue, s.at(cue.t), s.out);
  };
}

/** The voice, once per session, from wherever the session starts. */
function startVoice(audio: FilmAudio, s: AudioSession, voice: AudioBuffer, prevT: number): void {
  const when = s.at(Math.max(0, prevT));
  const from = when - s.offset;
  if (from >= voice.duration) return;
  const src = audio.ctx.createBufferSource();
  src.buffer = voice;
  src.connect(s.out);
  src.start(Math.max(when, s.offset), Math.max(0, from));
  s.own(src);
}

const halls = new WeakMap<BaseAudioContext, AudioBuffer>();
/** A 2.6 s stereo hall: decaying, slightly darkening noise, different in each ear. */
function hall(ctx: BaseAudioContext): AudioBuffer {
  let b = halls.get(ctx);
  if (b) return b;
  const len = Math.floor(ctx.sampleRate * 2.6);
  b = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      const p = i / len;
      const n = Math.random() * 2 - 1;
      lp += (n - lp) * (0.9 - 0.75 * p);
      d[i] = lp * (1 - p) ** 2.4 * (i < 90 ? i / 90 : 1);
    }
  }
  halls.set(ctx, b);
  return b;
}

function startBed(audio: FilmAudio, s: AudioSession, chord: readonly number[], ducked: boolean, stopped: boolean): Bed {
  const ctx = audio.ctx;
  const now = ctx.currentTime;
  const mute = ctx.createGain();
  mute.gain.value = stopped ? 0 : 1;
  mute.connect(s.out);
  const duck = ctx.createGain();
  duck.gain.value = ducked ? DUCK : 1;
  duck.connect(mute);
  const verb = ctx.createConvolver();
  verb.buffer = hall(ctx);
  const wet = ctx.createGain();
  wet.gain.value = 0.42;
  verb.connect(wet).connect(duck);

  // Pad: two slightly detuned voices per note through a slowly breathing lowpass.
  const pad = ctx.createGain();
  pad.gain.value = PAD;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 900;
  lp.Q.value = 0.5;
  const lfo = ctx.createOscillator();
  const lfoAmt = ctx.createGain();
  lfo.frequency.value = 0.07;
  lfoAmt.gain.value = 260;
  lfo.connect(lfoAmt).connect(lp.frequency);
  pad.connect(lp);
  lp.connect(duck);
  lp.connect(verb);
  lfo.start(now);
  s.own(lfo);
  const voices: OscillatorNode[] = [];
  chord.forEach((f) => {
    for (const [type, cents, level] of [['triangle', -6, 0.45], ['sine', 7, 0.7]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = cents;
      const v = ctx.createGain();
      v.gain.value = level;
      o.connect(v).connect(pad);
      o.start(now);
      s.own(o);
      voices.push(o);
    }
  });

  // Sub: the chord's root an octave down, felt more than heard.
  const bass = ctx.createOscillator();
  bass.type = 'sine';
  bass.frequency.value = chord[0] / 2;
  const bassGain = ctx.createGain();
  bassGain.gain.value = 0.09;
  bass.connect(bassGain).connect(duck);
  bass.start(now);
  s.own(bass);

  // Plucks: dry, plus a dotted-eighth echo, plus the hall.
  const plucks = ctx.createGain();
  plucks.gain.value = 1;
  const echo = ctx.createDelay(1.5);
  echo.delayTime.value = 0.49;
  const fb = ctx.createGain();
  fb.gain.value = 0.32;
  const echoTone = ctx.createBiquadFilter();
  echoTone.type = 'lowpass';
  echoTone.frequency.value = 2400;
  plucks.connect(duck);
  plucks.connect(verb);
  plucks.connect(echo);
  echo.connect(echoTone).connect(fb).connect(echo);
  echoTone.connect(duck);
  echoTone.connect(verb);

  // Pulse: sawtooth eighths through a warm lowpass, mostly dry.
  const pulse = ctx.createGain();
  const pulseTone = ctx.createBiquadFilter();
  pulseTone.type = 'lowpass';
  pulseTone.frequency.value = 900;
  pulseTone.Q.value = 1.2;
  pulse.connect(pulseTone);
  pulseTone.connect(duck);
  const pulseWet = ctx.createGain();
  pulseWet.gain.value = 0.25;
  pulseTone.connect(pulseWet).connect(verb);

  // Drums: dry.
  const drums = ctx.createGain();
  drums.connect(duck);
  return { mute, pad: voices, bass, duck, plucks, pulse, drums };
}

function retune(bed: Bed, chord: readonly number[], at: number): void {
  bed.pad.forEach((o, k) => o.frequency.setTargetAtTime(chord[Math.floor(k / 2) % chord.length], at, 0.6));
  bed.bass.frequency.setTargetAtTime(chord[0] / 2, at, 0.4);
}

/** A drum machine's kick: a sine dropping from 140 Hz to 45 Hz in under a tenth of a second. */
function kick(audio: FilmAudio, out: AudioNode, at: number, peak: number): void {
  const o = audio.ctx.createOscillator();
  const g = audio.ctx.createGain();
  o.frequency.setValueAtTime(140, at);
  o.frequency.exponentialRampToValueAtTime(45, at + 0.09);
  g.gain.setValueAtTime(0, at);
  g.gain.linearRampToValueAtTime(peak, at + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
  o.connect(g).connect(out);
  o.start(at);
  o.stop(at + 0.3);
}

/** A soft mallet note: a sine with a quiet bell partial. */
function pluck(audio: FilmAudio, out: AudioNode, at: number, f: number, peak: number): void {
  audio.tone(out, f, at, peak, 1.4);
  audio.tone(out, f * 3, at, peak * 0.12, 0.35);
}
