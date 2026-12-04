// The Great Filter's soundtrack on the shared FilmAudio stage: a warm pad that changes chord each act,
// marimba ticks on the day clock, a low thud and stone crackle when eggs fossilise, a shimmer over the
// bridge and a resolving chord on the verdict.

import type { AudioSession, FilmAudio } from '../../engine/audio.ts';
import { ACTS, actAt, hash, type Cue } from './timeline.ts';

/** Pad voicings per act (Hz): A minor add9, F maj7, D minor 7, G sus, C maj7. */
const CHORDS: number[][] = [
  [110, 164.81, 246.94, 261.63],
  [87.31, 130.81, 164.81, 220],
  [73.42, 110, 174.61, 261.63],
  [98, 146.83, 220, 261.63],
  [65.41, 130.81, 196, 329.63],
];

/** The film's scheduleAudio: the pad for each session, and every cue as its slice of time arrives. */
export function greatFilterScore(cues: readonly Cue[]): (audio: FilmAudio, prevT: number, nextT: number) => void {
  const pads = new WeakMap<AudioSession, OscillatorNode[]>();
  return (audio, prevT, nextT) => {
    const s = audio.session;
    if (!s) return;
    let pad = pads.get(s);
    if (!pad) {
      pad = startPad(audio, s, actAt(Math.max(0, prevT)));
      pads.set(s, pad);
    }
    for (let i = 1; i < ACTS.length; i++) {
      const start = ACTS[i].start;
      if (start >= prevT && start < nextT) retune(pad, i, s.at(start));
    }
    for (const cue of cues) if (cue.t >= prevT && cue.t < nextT) play(audio, cue, s.at(cue.t), s.out);
  };
}

/** Two slightly detuned voices per chord note, through a slowly breathing lowpass. */
function startPad(audio: FilmAudio, s: AudioSession, act: number): OscillatorNode[] {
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
  CHORDS[act].forEach((f) => {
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

function retune(voices: OscillatorNode[], act: number, at: number): void {
  const chord = CHORDS[act];
  voices.forEach((o, k) => o.frequency.setTargetAtTime(chord[Math.floor(k / 2)], at, 0.5));
}

function play(audio: FilmAudio, cue: Cue, at: number, out: AudioNode): void {
  const ctx = audio.ctx;
  const seed = hash(at * 100);
  switch (cue.kind) {
    case 'chime': {
      const f = [784, 659.25, 880, 587.33, 523.25][cue.note % ACTS.length];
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
      const f = [392, 440, 523.25, 587.33, 659.25][cue.note];
      audio.tone(out, f, at, 0.22 * cue.level, 0.55);
      audio.tone(out, f * 3.93, at, 0.05 * cue.level, 0.12);
      audio.burst(out, at, 0.02, 0.05, 3000, 1.2, undefined, seed);
      break;
    }
    case 'fossil': {
      // Low thud, then stone crackle whose density follows how many eggs died.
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
        audio.tone(out, f, at + k * 0.11, 0.07, 1.6);
        audio.tone(out, f * 2.76, at + k * 0.11, 0.015, 0.6);
      });
      break;
    case 'resolve':
      [261.63, 329.63, 392, 523.25, 659.25].forEach((f, k) => {
        audio.tone(out, f, at + k * 0.07, 0.16, 2.6);
        audio.tone(out, f * 3.93, at + k * 0.07, 0.025, 0.2);
      });
      audio.tone(out, 1046.5, at + 0.45, 0.06, 3, 'sine');
      break;
  }
}
