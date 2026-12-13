// soundEngine — procedural Web Audio for Origins. No files, no fetches.
//
// Muted by default. The AudioContext is created only when the user unmutes (a user gesture), so the
// page never trips autoplay rules. While muted, every call is a cheap no-op apart from remembering the
// chapter, so the right bed fades in the moment sound is turned on.
//
// Graph: beds + wind + SFX → master gain → compressor → destination.

import type { EraId } from '../../../shared/eras.ts';

interface BedSpec {
  /** Fundamental in Hz. */
  root: number;
  /** Partials as frequency ratios of the root. */
  ratios: number[];
  wave: OscillatorType;
  /** Lowpass cutoff for the harmonic drone. */
  cutoff: number;
  /** Noise texture level (0..1) and band centre (wind / ocean / rumble). */
  noise: number;
  noiseHz: number;
  /** Optional high shimmer partial (underwater sparkle), Hz. */
  shimmer?: number;
}

const BEDS: Record<string, BedSpec> = {
  hadean: { root: 41.2, ratios: [1, 1.5, 2], wave: 'sine', cutoff: 220, noise: 0.25, noiseHz: 260 },
  'first-life': { root: 55, ratios: [1, 1.5, 2.25], wave: 'triangle', cutoff: 500, noise: 0.18, noiseHz: 500 },
  cambrian: { root: 110, ratios: [1, 1.5, 2, 3], wave: 'sine', cutoff: 1400, noise: 0.18, noiseHz: 380, shimmer: 1760 },
  devonian: { root: 73.42, ratios: [1, 1.2, 1.5], wave: 'triangle', cutoff: 700, noise: 0.15, noiseHz: 800 },
  giants: { root: 98, ratios: [1, 1.25, 1.5, 2], wave: 'triangle', cutoff: 1200, noise: 0.08, noiseHz: 900 },
  asteroid: { root: 36.71, ratios: [1, 1.06, 1.5], wave: 'triangle', cutoff: 260, noise: 0.3, noiseHz: 220 },
  mammals: { root: 87.31, ratios: [1, 1.25, 1.5, 1.875], wave: 'triangle', cutoff: 1000, noise: 0.1, noiseHz: 1200 },
  summit: { root: 130.81, ratios: [1, 1.25, 1.5, 2], wave: 'triangle', cutoff: 1800, noise: 0.06, noiseHz: 1400 },
  'first-cities': { root: 130.81, ratios: [1, 1.25, 1.5, 2], wave: 'triangle', cutoff: 1800, noise: 0.06, noiseHz: 1400 },
  'ice-age': { root: 65.41, ratios: [1, 1.5, 2.25], wave: 'sine', cutoff: 600, noise: 0.32, noiseHz: 1800 },
};
const DEFAULT_BED = 'giants';

const MASTER_LEVEL = 0.5;
const BED_LEVEL = 0.22;
const CROSSFADE_S = 2.5;
const MUTE_FADE_S = 0.25;

interface Bed {
  gain: GainNode;
  stop: (when: number) => void;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noiseBuf: AudioBuffer | null = null;
let windGain: GainNode | null = null;
let windFilter: BiquadFilterNode | null = null;
let bed: Bed | null = null;
let muted = true;
let chapter: string = DEFAULT_BED;
let suspendTimer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<(muted: boolean) => void>();

/** 4 s of looping pink noise (Paul Kellet's filter). */
function pinkNoise(ac: AudioContext): AudioBuffer {
  const len = ac.sampleRate * 4;
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    b0 = 0.99886 * b0 + w * 0.0555179;
    b1 = 0.99332 * b1 + w * 0.0750759;
    b2 = 0.969 * b2 + w * 0.153852;
    b3 = 0.8665 * b3 + w * 0.3104856;
    b4 = 0.55 * b4 + w * 0.5329522;
    b5 = -0.7616 * b5 - w * 0.016898;
    d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
    b6 = w * 0.115926;
  }
  return buf;
}

function noiseSource(ac: AudioContext): AudioBufferSourceNode {
  const src = ac.createBufferSource();
  src.buffer = noiseBuf;
  src.loop = true;
  src.loopStart = Math.random() * 3;
  return src;
}

function ensureContext(): AudioContext | null {
  if (ctx) return ctx;
  const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  ctx = new Ctor();
  noiseBuf = pinkNoise(ctx);

  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.ratio.value = 4;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = 0;
  master.connect(comp);

  // Scroll wind: one always-running noise band whose level follows scroll speed.
  windFilter = ctx.createBiquadFilter();
  windFilter.type = 'bandpass';
  windFilter.frequency.value = 600;
  windFilter.Q.value = 0.8;
  windGain = ctx.createGain();
  windGain.gain.value = 0;
  const wind = noiseSource(ctx);
  wind.connect(windFilter).connect(windGain).connect(master);
  wind.start();

  document.addEventListener('visibilitychange', onVisibility);
  return ctx;
}

function onVisibility(): void {
  if (!ctx || muted) return;
  if (document.hidden) void ctx.suspend();
  else void ctx.resume();
}

function buildBed(ac: AudioContext, spec: BedSpec): Bed {
  const out = ac.createGain();
  out.gain.value = 0;
  out.connect(master as GainNode);
  const nodes: (OscillatorNode | AudioBufferSourceNode)[] = [];

  // Harmonic drone: each partial is a slightly detuned pair for warmth, through one breathing lowpass.
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = spec.cutoff;
  lp.Q.value = 0.5;
  lp.connect(out);
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoDepth = ac.createGain();
  lfoDepth.gain.value = spec.cutoff * 0.25;
  lfo.connect(lfoDepth).connect(lp.frequency);
  nodes.push(lfo);

  spec.ratios.forEach((ratio, i) => {
    const g = ac.createGain();
    g.gain.value = 0.5 / (i + 1);
    g.connect(lp);
    for (const cents of [-4, 4]) {
      const o = ac.createOscillator();
      o.type = spec.wave;
      o.frequency.value = spec.root * ratio;
      o.detune.value = cents;
      o.connect(g);
      nodes.push(o);
    }
  });

  if (spec.shimmer) {
    const o = ac.createOscillator();
    o.frequency.value = spec.shimmer;
    const g = ac.createGain();
    g.gain.value = 0;
    const trem = ac.createOscillator();
    trem.frequency.value = 0.3;
    const tremDepth = ac.createGain();
    tremDepth.gain.value = 0.03;
    trem.connect(tremDepth).connect(g.gain);
    o.connect(g).connect(out);
    nodes.push(o, trem);
  }

  // Texture: pink noise through a band, swelling slowly like wind or surf.
  const n = noiseSource(ac);
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = spec.noiseHz;
  bp.Q.value = 0.7;
  const ng = ac.createGain();
  ng.gain.value = spec.noise;
  const swell = ac.createOscillator();
  swell.frequency.value = 0.09;
  const swellDepth = ac.createGain();
  swellDepth.gain.value = spec.noise * 0.5;
  swell.connect(swellDepth).connect(ng.gain);
  n.connect(bp).connect(ng).connect(out);
  nodes.push(n, swell);

  const t = ac.currentTime;
  nodes.forEach((node) => node.start(t));
  return {
    gain: out,
    stop: (when) => {
      nodes.forEach((node) => node.stop(when));
      setTimeout(() => out.disconnect(), Math.max(0, (when - ac.currentTime) * 1000) + 100);
    },
  };
}

function crossfadeTo(id: string): void {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  if (bed) {
    const old = bed;
    old.gain.gain.cancelScheduledValues(t);
    old.gain.gain.setValueAtTime(old.gain.gain.value, t);
    old.gain.gain.linearRampToValueAtTime(0, t + CROSSFADE_S);
    old.stop(t + CROSSFADE_S + 0.1);
  }
  if (id === FILM_CHAPTER) {
    bed = null;
    return;
  }
  const spec = BEDS[id] ?? BEDS[DEFAULT_BED];
  bed = buildBed(ctx, spec);
  bed.gain.gain.linearRampToValueAtTime(BED_LEVEL, t + CROSSFADE_S);
}

function emit(): void {
  listeners.forEach((fn) => fn(muted));
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

export function isMuted(): boolean {
  return muted;
}

/** Call from a user gesture (a click on the speaker toggle) the first time it unmutes. */
export function setMuted(next: boolean): void {
  if (next === muted) return;
  if (!next) {
    const ac = ensureContext();
    if (!ac || !master) return;
    clearTimeout(suspendTimer);
    muted = false;
    void ac.resume();
    const t = ac.currentTime;
    master.gain.cancelScheduledValues(t);
    master.gain.setValueAtTime(master.gain.value, t);
    master.gain.linearRampToValueAtTime(MASTER_LEVEL, t + MUTE_FADE_S);
    crossfadeTo(chapter);
  } else {
    muted = true;
    if (ctx && master) {
      const t = ctx.currentTime;
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(master.gain.value, t);
      master.gain.linearRampToValueAtTime(0, t + MUTE_FADE_S);
      const ac = ctx;
      suspendTimer = setTimeout(() => {
        if (muted) {
          bed?.stop(ac.currentTime);
          bed = null;
          void ac.suspend();
        }
      }, MUTE_FADE_S * 1000 + 50);
    }
  }
  emit();
}

export function toggleMute(): boolean {
  setMuted(!muted);
  return muted;
}

/** Subscribe to mute changes (for the speaker toggle). Returns an unsubscribe function. */
export function onMuteChange(fn: (muted: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** The chapter for a page whose film plays its own score: the ambient bed fades out under it. */
export const FILM_CHAPTER = 'film';
/** The ambient bed everywhere else. */
export const AMBIENT_CHAPTER = DEFAULT_BED;

/** Crossfade the ambient bed to a chapter. Unknown ids fall back to the warm pad. */
export function setChapter(id: EraId | (string & {})): void {
  if (id === chapter) return;
  chapter = id;
  crossfadeTo(id);
}

/** Wind swell from scroll motion: 0 = still, 1 = fast fling (values are clamped). */
export function setScrollSpeed(speed: number): void {
  if (!ctx || muted || !windGain || !windFilter) return;
  const v = Math.min(1, Math.abs(speed));
  const t = ctx.currentTime;
  windGain.gain.setTargetAtTime(0.14 * v * v, t, 0.15);
  windFilter.frequency.setTargetAtTime(600 + 1400 * v, t, 0.2);
}

/** Context and start time for a one-shot, or null while muted. */
function sfx(): { ac: AudioContext; t: number; out: GainNode } | null {
  if (!ctx || muted || !master) return null;
  return { ac: ctx, t: ctx.currentTime + 0.005, out: master };
}

function env(ac: AudioContext, out: AudioNode, t: number, peak: number, attack: number, decay: number): GainNode {
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(peak, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  g.connect(out);
  return g;
}

function tone(ac: AudioContext, out: AudioNode, t: number, hz: number, peak: number, decay: number, type: OscillatorType = 'sine'): void {
  const o = ac.createOscillator();
  o.type = type;
  o.frequency.value = hz;
  o.connect(env(ac, out, t, peak, 0.004, decay));
  o.start(t);
  o.stop(t + decay + 0.05);
  o.onended = () => o.disconnect();
}

function noiseBurst(ac: AudioContext, out: AudioNode, t: number, dur: number): AudioBufferSourceNode {
  const n = noiseSource(ac);
  n.connect(out);
  n.start(t);
  n.stop(t + dur);
  n.onended = () => n.disconnect();
  return n;
}

/** Warm woody pop and a bright harmonic chime. */
export function playEggCrack(): void {
  const s = sfx();
  if (!s) return;
  const { ac, t, out } = s;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 1800;
  bp.Q.value = 3;
  bp.connect(env(ac, out, t, 0.6, 0.002, 0.06));
  noiseBurst(ac, bp, t, 0.1);
  const knock = ac.createOscillator();
  knock.frequency.setValueAtTime(220, t);
  knock.frequency.exponentialRampToValueAtTime(140, t + 0.05);
  knock.connect(env(ac, out, t, 0.5, 0.002, 0.09));
  knock.start(t);
  knock.stop(t + 0.15);
  tone(ac, out, t + 0.04, 1318.5, 0.16, 1.2);
  tone(ac, out, t + 0.04, 1975.5, 0.07, 0.9);
}

/** Deep sub-bass boom with a filtered rumble (the asteroid). */
export function playImpact(): void {
  const s = sfx();
  if (!s) return;
  const { ac, t, out } = s;
  const boom = ac.createOscillator();
  boom.frequency.setValueAtTime(70, t);
  boom.frequency.exponentialRampToValueAtTime(32, t + 1.2);
  boom.connect(env(ac, out, t, 0.9, 0.01, 2));
  boom.start(t);
  boom.stop(t + 2.1);
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.setValueAtTime(400, t);
  lp.frequency.exponentialRampToValueAtTime(80, t + 2.5);
  lp.connect(env(ac, out, t, 0.7, 0.02, 2.5));
  noiseBurst(ac, lp, t, 2.6);
}

/** Ascending major-seventh bell arpeggio (the summit / all-time high). */
export function playSummit(): void {
  const s = sfx();
  if (!s) return;
  const { ac, t, out } = s;
  [523.25, 659.25, 783.99, 987.77, 1046.5].forEach((hz, i) => {
    const at = t + i * 0.11;
    tone(ac, out, at, hz, 0.18, 1.6);
    tone(ac, out, at, hz * 2.76, 0.05, 0.7); // inharmonic bell partials
    tone(ac, out, at, hz * 5.4, 0.02, 0.35);
  });
}

const TAP_NOTES = [659.25, 783.99, 880, 1046.5, 1174.66];

/** Gentle marimba blip (tapping a creature). */
export function playTap(): void {
  const s = sfx();
  if (!s) return;
  const { ac, t, out } = s;
  const hz = TAP_NOTES[Math.floor(Math.random() * TAP_NOTES.length)];
  tone(ac, out, t, hz, 0.22, 0.25);
  tone(ac, out, t, hz * 4, 0.04, 0.08);
}

/** Soft filtered swipe (chapter change). */
export function playWhoosh(): void {
  const s = sfx();
  if (!s) return;
  const { ac, t, out } = s;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.2;
  bp.frequency.setValueAtTime(300, t);
  bp.frequency.exponentialRampToValueAtTime(2400, t + 0.35);
  bp.frequency.exponentialRampToValueAtTime(600, t + 0.7);
  const pan = ac.createStereoPanner();
  pan.pan.setValueAtTime(-0.6, t);
  pan.pan.linearRampToValueAtTime(0.6, t + 0.7);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.35, t + 0.3);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.75);
  bp.connect(pan).connect(g).connect(out);
  noiseBurst(ac, bp, t, 0.8);
}

/** Metallic foil booster tear: a band-passed noise sweep (900 → 3400 Hz) and a bright snap. */
export function playPackRip(sweepSeconds: number): void {
  if (muted || !ctx || !master) return;
  const ac = ctx;
  const out = master;
  const t = ac.currentTime + 0.005;
  const snap = t + sweepSeconds;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 2.4;
  bp.frequency.setValueAtTime(900, t);
  bp.frequency.exponentialRampToValueAtTime(3400, snap);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.42, t + 0.03);
  g.gain.setValueAtTime(0.42, snap - 0.03);
  g.gain.exponentialRampToValueAtTime(0.0001, snap + 0.03);
  bp.connect(g).connect(out);
  noiseBurst(ac, bp, t, sweepSeconds + 0.05);
  // The snap as the foil gives way.
  const hp = ac.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 4200;
  hp.connect(env(ac, out, snap, 0.5, 0.001, 0.035));
  noiseBurst(ac, hp, snap, 0.05);
  tone(ac, out, snap, 2637, 0.05, 0.12, 'triangle');
}

/** Card flick: a short filtered paper burst and a woody tap; a rare card adds a warm shimmer. */
export function playCardFlip(rare = false): void {
  if (muted || !ctx || !master) return;
  const ac = ctx;
  const out = master;
  const t = ac.currentTime + 0.005;
  const bp = ac.createBiquadFilter();
  bp.type = 'bandpass';
  bp.Q.value = 1.6;
  bp.frequency.setValueAtTime(2600, t);
  bp.frequency.exponentialRampToValueAtTime(1500, t + 0.065);
  bp.connect(env(ac, out, t, 0.32, 0.003, 0.06));
  noiseBurst(ac, bp, t, 0.07);
  const tap = ac.createOscillator();
  tap.frequency.setValueAtTime(320, t + 0.03);
  tap.frequency.exponentialRampToValueAtTime(190, t + 0.08);
  tap.connect(env(ac, out, t + 0.03, 0.22, 0.002, 0.06));
  tap.start(t + 0.03);
  tap.stop(t + 0.12);
  tap.onended = () => tap.disconnect();
  if (rare) {
    tone(ac, out, t + 0.06, 523.25, 0.08, 0.7, 'triangle');
    tone(ac, out, t + 0.1, 659.25, 0.07, 0.8, 'triangle');
  }
}

/** Face-down holo suspense: a soft low swell (G2 + D3) that rises into the flip. */
export function playAnticipationPulse(): void {
  if (muted || !ctx || !master) return;
  const ac = ctx;
  const out = master;
  const t = ac.currentTime + 0.005;
  [98, 146.83].forEach((hz, i) => {
    const o = ac.createOscillator();
    o.type = 'sine';
    o.frequency.setValueAtTime(hz, t);
    o.frequency.exponentialRampToValueAtTime(hz * 1.06, t + 0.42);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(i ? 0.06 : 0.1, t + 0.32);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + 0.55);
    o.onended = () => o.disconnect();
  });
}

/** Holo reveal: a warm ascending major-9th bell arpeggio (C5 E5 G5 B5 D6 over ~480 ms). */
export function playHoloReveal(): void {
  if (muted || !ctx || !master) return;
  const ac = ctx;
  const out = master;
  const t = ac.currentTime + 0.005;
  [523.25, 659.25, 783.99, 987.77, 1174.66].forEach((hz, i) => {
    const at = t + i * 0.12;
    tone(ac, out, at, hz, 0.14, 1.5, 'triangle');
    tone(ac, out, at, hz * 2, 0.04, 0.9); // soft octave shimmer
    tone(ac, out, at, hz * 3, 0.015, 0.45);
  });
}

/** Soft wooden detent for rolling digit reels. */
export function playOdometerTick(): void {
  const s = sfx();
  if (!s) return;
  const { ac, t, out } = s;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 1250;
  filter.Q.value = 2.2;
  const gain = env(ac, out, t, 0.06, 0.001, 0.024);
  filter.connect(gain);
  noiseBurst(ac, filter, t, 0.025).addEventListener('ended', () => {
    filter.disconnect();
    gain.disconnect();
  });
  tone(ac, out, t, 2800, 0.009, 0.015);
}

/** Rising marimba chirp for a hop along the ridge. */
export function playGeckoHop(): void {
  const s = sfx();
  if (!s) return;
  const { ac, t, out } = s;
  const hop = ac.createOscillator();
  hop.frequency.setValueAtTime(520, t);
  hop.frequency.exponentialRampToValueAtTime(780, t + 0.09);
  const gain = env(ac, out, t, 0.15, 0.005, 0.11);
  hop.connect(gain);
  hop.start(t);
  hop.stop(t + 0.12);
  hop.onended = () => {
    hop.disconnect();
    gain.disconnect();
  };
  tone(ac, out, t, 1560, 0.023, 0.045);
}

/** Crystalline two-tone ping for Alpenglow. */
export function playAlpenglowPulse(): void {
  const s = sfx();
  if (!s) return;
  const { ac, t, out } = s;
  tone(ac, out, t, 880, 0.13, 0.15);
  tone(ac, out, t + 0.008, 1318.5, 0.08, 0.15);
}

/** Tear everything down and return to the muted, context-free initial state. */
export function dispose(): void {
  clearTimeout(suspendTimer);
  document.removeEventListener('visibilitychange', onVisibility);
  if (ctx) void ctx.close();
  ctx = master = windGain = windFilter = null;
  noiseBuf = null;
  bed = null;
  const wasMuted = muted;
  muted = true;
  chapter = DEFAULT_BED;
  if (!wasMuted) emit();
  listeners.clear();
}
