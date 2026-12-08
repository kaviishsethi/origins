// The films' shared sound stage, synthesised live (no audio files).
//
// Graph: per-playback session → bus → compressor ─┬→ monitor gain → speakers (mute lives here)
//                                                  └→ MediaStreamDestination (the video export's track)
// Muting only closes the monitor, so an export always carries the soundtrack.
//
// A session is one stretch of uninterrupted playback. Each frame the engine hands the film the next
// slice of film time, [prevT, nextT), a short lookahead ahead of the picture, so cues land on the frame
// they belong to. Pausing or seeking ends the session (its gain fades, its voices stop) and the next
// playing frame starts a fresh one at the new time.

import type { FilmDefinition } from './types.ts';

const LOOKAHEAD = 0.25;
const MASTER = 0.8;

export interface AudioSession {
  /** Connect the session's voices here; it fades out when the session ends. */
  readonly out: GainNode;
  /** Audio-clock time of film time 0 in this session. */
  readonly offset: number;
  /** Film time → audio-clock time, never in the past. */
  at(filmT: number): number;
  /** Long-lived voices (pads, drones) that must stop when the session ends. */
  own(node: AudioScheduledSourceNode): void;
}

interface Session extends AudioSession {
  offset: number;
  /** Film time scheduled up to. */
  horizon: number;
  nodes: AudioScheduledSourceNode[];
}

export class FilmAudio {
  readonly ctx: AudioContext;
  readonly stream: MediaStream;
  private bus: GainNode;
  private monitor: GainNode;
  private noise: AudioBuffer;
  private live: Session | null = null;

  constructor(muted: boolean) {
    this.ctx = new AudioContext();
    const ctx = this.ctx;
    this.bus = ctx.createGain();
    this.bus.gain.value = MASTER;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.25;
    this.monitor = ctx.createGain();
    this.monitor.gain.value = muted ? 0 : 1;
    const rec = ctx.createMediaStreamDestination();
    this.bus.connect(comp);
    comp.connect(this.monitor);
    this.monitor.connect(ctx.destination);
    comp.connect(rec);
    this.stream = rec.stream;
    this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }

  /** The playing session, or null while paused. */
  get session(): AudioSession | null {
    return this.live;
  }

  resume(): Promise<void> {
    return this.ctx.state === 'suspended' ? this.ctx.resume() : Promise.resolve();
  }

  setMuted(muted: boolean): void {
    this.monitor.gain.setTargetAtTime(muted ? 0 : 1, this.ctx.currentTime, 0.06);
  }

  /** Call every frame with the film's time and whether it is playing. */
  update(film: FilmDefinition, t: number, playing: boolean): void {
    if (this.ctx.state !== 'running' || !film.scheduleAudio) return;
    if (!playing) {
      this.end();
      return;
    }
    const now = this.ctx.currentTime;
    // A seek (or a long stall) puts the film off the audio clock: start over at the new time.
    if (this.live && Math.abs(now - this.live.offset - t) > 0.2) this.end();
    if (!this.live) this.live = this.begin(t);
    const s = this.live;
    const next = t + LOOKAHEAD;
    if (next <= s.horizon) return;
    const prev = s.horizon;
    s.horizon = next;
    film.scheduleAudio(this, prev, next);
  }

  /** Stop the current session; the next playing frame starts a new one. */
  resync(): void {
    this.end();
  }

  close(): void {
    this.end();
    void this.ctx.close();
  }

  private begin(t: number): Session {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, now);
    out.gain.linearRampToValueAtTime(1, now + 0.6);
    out.connect(this.bus);
    const offset = now - t;
    const nodes: AudioScheduledSourceNode[] = [];
    return {
      out,
      offset,
      // Cues a hair behind the playhead still sound when playback starts on them.
      horizon: t - 0.05,
      nodes,
      at: (filmT) => Math.max(ctx.currentTime, offset + filmT),
      own: (node) => nodes.push(node),
    };
  }

  private end(): void {
    const s = this.live;
    if (!s) return;
    this.live = null;
    const now = this.ctx.currentTime;
    s.out.gain.cancelScheduledValues(now);
    s.out.gain.setValueAtTime(s.out.gain.value, now);
    s.out.gain.linearRampToValueAtTime(0, now + 0.18);
    s.nodes.forEach((n) => n.stop(now + 0.25));
    window.setTimeout(() => s.out.disconnect(), 400);
  }

  // --- voices ----------------------------------------------------------------------------------------

  /** A struck tone: fast attack, exponential decay. */
  tone(out: AudioNode, f: number, at: number, peak: number, decay: number, type: OscillatorType = 'sine'): void {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.value = f;
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + decay + 0.05);
  }

  /** Band-passed noise, optionally sweeping to `sweepTo` Hz. `seed` (0–1) picks where in the noise it starts. */
  burst(out: AudioNode, at: number, dur: number, peak: number, hz: number, q: number, sweepTo?: number, seed = 0): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.noise;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(hz, at);
    if (sweepTo) bp.frequency.exponentialRampToValueAtTime(sweepTo, at + dur);
    bp.Q.value = q;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(peak, at + Math.min(0.01, dur / 3));
    g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    src.connect(bp).connect(g).connect(out);
    src.start(at, seed * 0.5);
    src.stop(at + dur + 0.02);
  }
}
