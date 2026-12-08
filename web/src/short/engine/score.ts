// The films' shared score on the FilmAudio stage: a warm pad that changes chord at each act, and a small set of cues a
// film fires on its own beats: chimes for new beats, pops, marimba ticks, a low thud with stone crackle, a rising
// relight, a whoosh, a shimmer, a resolving chord, a car horn and a clock's tick-tock. A film supplies its acts, its chords and its cue list.

import type { AudioSession, FilmAudio } from './audio.ts';
import { hash } from './kit.ts';
import type { FilmAct } from './types.ts';

export type CueKind = 'chime' | 'pop' | 'tick' | 'fossil' | 'relight' | 'whoosh' | 'shimmer' | 'resolve' | 'click' | 'boom' | 'riser' | 'horn' | 'clock';

export interface Cue {
  t: number;
  kind: CueKind;
  /** 0..1 loudness or density. */
  level: number;
  /** Which note of the cue's scale. */
  note: number;
}

/** A film's scheduleAudio: the pad for each session, retuned at each act, and every cue as its slice of time arrives. */
export function filmScore(
  acts: readonly FilmAct[],
  chords: readonly (readonly number[])[],
  cues: readonly Cue[],
): (audio: FilmAudio, prevT: number, nextT: number) => void {
  const pads = new WeakMap<AudioSession, OscillatorNode[]>();
  const chordOf = (act: number) => chords[act % chords.length];
  const actAt = (t: number) => {
    let a = 0;
    for (let i = 0; i < acts.length; i++) if (t >= acts[i].start) a = i;
    return a;
  };
  return (audio, prevT, nextT) => {
    const s = audio.session;
    if (!s) return;
    let pad = pads.get(s);
    if (!pad) {
      pad = startPad(audio, s, chordOf(actAt(Math.max(0, prevT))));
      pads.set(s, pad);
    }
    for (let i = 1; i < acts.length; i++) {
      const start = acts[i].start;
      if (start >= prevT && start < nextT) retune(pad, chordOf(i), s.at(start));
    }
    for (const cue of cues) if (cue.t >= prevT && cue.t < nextT) playCue(audio, cue, s.at(cue.t), s.out);
  };
}

/** Two slightly detuned voices per chord note, through a slowly breathing lowpass. */
function startPad(audio: FilmAudio, s: AudioSession, chord: readonly number[]): OscillatorNode[] {
  const ctx = audio.ctx;
  const now = ctx.currentTime;
  const pad = ctx.createGain();
  pad.gain.value = 0.07;
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = 950;
  lp.Q.value = 0.6;
  const lfo = ctx.createOscillator();
  const lfoAmt = ctx.createGain();
  lfo.frequency.value = 0.09;
  lfoAmt.gain.value = 320;
  lfo.connect(lfoAmt).connect(lp.frequency);
  pad.connect(lp).connect(s.out);
  lfo.start(now);
  s.own(lfo);
  const voices: OscillatorNode[] = [];
  chord.forEach((f) => {
    for (const [type, cents] of [['triangle', -7], ['sine', 6]] as const) {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      o.detune.value = cents;
      const v = ctx.createGain();
      v.gain.value = type === 'triangle' ? 0.5 : 0.7;
      o.connect(v).connect(pad);
      o.start(now);
      s.own(o);
      voices.push(o);
    }
  });
  return voices;
}

function retune(voices: OscillatorNode[], chord: readonly number[], at: number): void {
  voices.forEach((o, k) => o.frequency.setTargetAtTime(chord[Math.floor(k / 2) % chord.length], at, 0.5));
}

const CHIME = [784, 659.25, 880, 587.33, 523.25];
const TICK = [392, 440, 523.25, 587.33, 659.25];
const HORN = [349.23, 392, 415.3, 466.16, 370];

export function playCue(audio: FilmAudio, cue: Cue, at: number, out: AudioNode): void {
  const ctx = audio.ctx;
  const seed = hash(at * 100);
  switch (cue.kind) {
    case 'chime': {
      const f = CHIME[cue.note % CHIME.length];
      audio.tone(out, f, at, 0.16 * cue.level, 2.2);
      audio.tone(out, f * 2.76, at, 0.05 * cue.level, 1.2);
      audio.tone(out, f * 5.4, at, 0.022 * cue.level, 0.6);
      break;
    }
    case 'pop': {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      const f = 440 + cue.note * 70;
      o.frequency.setValueAtTime(f, at);
      o.frequency.exponentialRampToValueAtTime(f * 1.9, at + 0.08);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.09, at + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.16);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + 0.2);
      break;
    }
    case 'tick': {
      // Marimba: fundamental plus the bar's ~3.9× partial, and a soft mallet click.
      const f = TICK[cue.note % TICK.length];
      audio.tone(out, f, at, 0.22 * cue.level, 0.55);
      audio.tone(out, f * 3.93, at, 0.05 * cue.level, 0.12);
      audio.burst(out, at, 0.02, 0.05, 3000, 1.2, undefined, seed);
      break;
    }
    case 'fossil': {
      // Low thud, then stone crackle whose density follows the cue's level.
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(120, at);
      o.frequency.exponentialRampToValueAtTime(42, at + 0.4);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.18 + 0.3 * cue.level, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.55);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + 0.6);
      const grains = 5 + Math.round(cue.level * 22);
      for (let k = 0; k < grains; k++) {
        const dt = hash(cue.note * 50 + k) * 0.9;
        audio.burst(out, at + 0.05 + dt, 0.008 + hash(k + 7) * 0.018, 0.05 + hash(k + 9) * 0.08, 2400 + hash(k + 3) * 2400, 3, undefined, hash(k + 11));
      }
      break;
    }
    case 'relight':
      audio.burst(out, at, 0.7, 0.07 * cue.level, 400, 2, 3200, seed);
      for (let k = 0; k < 3; k++) audio.tone(out, [523.25, 659.25, 783.99][k], at + 0.12 + k * 0.08, 0.06 * cue.level, 0.9);
      break;
    case 'whoosh':
      audio.burst(out, at, 1.0, 0.1 * cue.level, 280, 0.8, 1400, seed);
      break;
    case 'shimmer':
      [392, 493.88, 587.33, 783.99, 987.77].forEach((f, k) => {
        audio.tone(out, f, at + k * 0.11, 0.07 * cue.level, 1.6);
        audio.tone(out, f * 2.76, at + k * 0.11, 0.015 * cue.level, 0.6);
      });
      break;
    case 'resolve':
      [261.63, 329.63, 392, 523.25, 659.25].forEach((f, k) => {
        audio.tone(out, f, at + k * 0.07, 0.16 * cue.level, 2.6);
        audio.tone(out, f * 3.93, at + k * 0.07, 0.025 * cue.level, 0.2);
      });
      audio.tone(out, 1046.5, at + 0.45, 0.06 * cue.level, 3, 'sine');
      break;
    case 'click': {
      // A stage light switching on: a dry snap, then the lamp's low thump.
      audio.burst(out, at, 0.03, 0.22 * cue.level, 2600, 2.5, undefined, seed);
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(110, at);
      o.frequency.exponentialRampToValueAtTime(55, at + 0.18);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.2 * cue.level, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.25);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + 0.3);
      break;
    }
    case 'boom': {
      // An impact: a falling sine with a noise tail.
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.setValueAtTime(90, at);
      o.frequency.exponentialRampToValueAtTime(32, at + 1.1);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.55 * cue.level, at + 0.01);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 1.4);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + 1.5);
      audio.burst(out, at, 0.9, 0.14 * cue.level, 500, 0.7, 120, seed);
      break;
    }
    case 'riser':
      // Rising air into a reveal; `note` is its length in tenths of a second.
      audio.burst(out, at, Math.max(0.6, cue.note / 10), 0.09 * cue.level, 300, 1.2, 4200, seed);
      break;
    case 'clock': {
      // A clock: a dry wooden knock, tick (even notes) a little higher than tock (odd notes).
      const f = cue.note % 2 === 0 ? 2240 : 1760;
      audio.tone(out, f, at, 0.045 * cue.level, 0.045);
      audio.tone(out, f * 0.5, at, 0.03 * cue.level, 0.03);
      audio.burst(out, at, 0.014, 0.1 * cue.level, f * 1.6, 3.5, undefined, seed);
      break;
    }
    case 'horn': {
      // A car horn: two square tones a major third apart, softened, sagging a little; `note` picks the car.
      const f = HORN[cue.note % HORN.length];
      const dur = 0.2 + 0.09 * (cue.note % 3);
      for (const [k, cents] of [[1, 0], [1.26, 7]] as const) {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.setValueAtTime(f * k, at);
        o.frequency.linearRampToValueAtTime(f * k * 0.985, at + dur);
        o.detune.value = cents;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1700;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, at);
        g.gain.linearRampToValueAtTime(0.04 * cue.level, at + 0.012);
        g.gain.setValueAtTime(0.04 * cue.level, at + dur - 0.04);
        g.gain.linearRampToValueAtTime(0, at + dur);
        o.connect(lp).connect(g).connect(out);
        o.start(at);
        o.stop(at + dur + 0.05);
      }
      break;
    }
  }
}
