// Origins StoryStepper — the bottom-left "where am I" control both lives share, and the one-shot clock
// that plays a set piece (hatch, impact, summit) when the walk arrives on a stop.
//
//   ←  04 / 11 · Cambrian explosion  →
//      • • • ● • • • • • • •
//
// Arrows and dots jump between stops; `useWheelStep` makes one wheel or trackpad gesture walk one stop.
// The rest of the walk (scroll snap, keys, taps) lives in each life.

import { useEffect, useRef, useState, type RefObject } from 'react';
import { sound } from '../anim/index.ts';
import type { WorldMomentEffect } from './WorldScene.tsx';

const pad2 = (n: number) => String(n).padStart(2, '0');

export interface StoryStepperProps {
  index: number;
  count: number;
  /** The current stop's short name ("Cambrian explosion", "Eras you lived"). */
  label: string;
  /** Names for each dot's tooltip and accessible label. */
  names: string[];
  onGo: (index: number) => void;
}

export function StoryStepper({ index, count, label, names, onGo }: StoryStepperProps) {
  return (
    <nav className="story-stepper" aria-label="Stops">
      <button
        type="button"
        className="story-stepper-arrow"
        onClick={() => onGo(index - 1)}
        disabled={index <= 0}
        aria-label="Previous stop"
      >
        <Chevron dir={-1} />
      </button>
      <div className="story-stepper-body">
        <p className="story-stepper-label" aria-live="polite">
          <span className="story-stepper-count">
            {pad2(index + 1)} / {pad2(count)}
          </span>
          <span className="story-stepper-name">{label}</span>
        </p>
        <ol className="story-stepper-dots">
          {Array.from({ length: count }, (_, i) => (
            <li key={i}>
              <button
                type="button"
                className={i === index ? 'is-active' : i < index ? 'is-past' : undefined}
                onClick={() => onGo(i)}
                aria-current={i === index ? 'step' : undefined}
                aria-label={`${pad2(i + 1)}: ${names[i] ?? ''}`}
                title={names[i]}
              />
            </li>
          ))}
        </ol>
      </div>
      <button
        type="button"
        className="story-stepper-arrow"
        onClick={() => onGo(index + 1)}
        disabled={index >= count - 1}
        aria-label="Next stop"
      >
        <Chevron dir={1} />
      </button>
    </nav>
  );
}

function Chevron({ dir }: { dir: 1 | -1 }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
      <path d={dir > 0 ? 'M5 12h13M13 6l6 6-6 6' : 'M19 12H6M11 6l-6 6 6 6'} />
    </svg>
  );
}

/**
 * Set-piece lengths (ms). The impact is the longest beat (streak, flash, shockwave, smoldering crater);
 * the hatch falls, squashes, wobbles, cracks and steps out; the summit plants the flag and cranes up.
 */
const MOMENT_MS: Record<WorldMomentEffect['kind'], number> = { hatch: 3600, impact: 3800, summit: 3200 };
/** Where in the hatch the shell cracks (RiggedGecko's HatchSet). */
const HATCH_CRACK_AT = 0.45;

/**
 * A one-shot clock for a set piece: runs 0 → 1 each time `key` changes to a new non-null value, and
 * plays its sound. Returns 0 on the very frame the key changes, so a replay never flashes its end.
 */
export function useMomentClock(key: string | null, kind: WorldMomentEffect['kind'] | null, reducedMotion: boolean): number {
  const [state, setState] = useState<{ key: string | null; p: number }>({ key: null, p: 1 });

  useEffect(() => {
    if (!key || !kind) return;
    if (kind === 'impact') sound.playImpact();
    else if (kind === 'summit') sound.playSummit();
    if (reducedMotion) {
      if (kind === 'hatch') sound.playEggCrack();
      setState({ key, p: 1 });
      return;
    }
    const duration = MOMENT_MS[kind];
    const start = performance.now();
    let cracked = false;
    let raf = 0;
    const tick = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      if (kind === 'hatch' && !cracked && p >= HATCH_CRACK_AT) {
        cracked = true;
        sound.playEggCrack();
      }
      setState({ key, p });
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    setState({ key, p: 0 });
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [key, kind, reducedMotion]);

  if (!key) return 1;
  return state.key === key ? state.p : 0;
}

/** A new gesture starts after this much wheel silence; shorter gaps are one gesture's inertia tail. */
const WHEEL_GESTURE_GAP_MS = 220;
/** The least time between two steps, so a fast flick never skips a stop. */
const WHEEL_MIN_STEP_MS = 450;
/** Pixels a gesture must travel before it counts (ignores a trackpad's resting jitter). */
const WHEEL_THRESHOLD_PX = 24;

/**
 * One wheel or trackpad gesture walks exactly one stop. Native mandatory snap only advances once
 * half a screen has been scrolled, so a single notch or a short flick would snap back.
 */
export function useWheelStep(ref: RefObject<HTMLElement | null>, onStep: (dir: 1 | -1) => void, enabled: boolean): void {
  const stepRef = useRef(onStep);
  stepRef.current = onStep;

  useEffect(() => {
    const el = ref.current;
    if (!el || !enabled) return;
    let acc = 0;
    let last = 0;
    let lockedAt = -Infinity;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey) return; // pinch-zoom
      e.preventDefault();
      const now = performance.now();
      const gap = now - last;
      last = now;
      const newGesture = gap > WHEEL_GESTURE_GAP_MS;
      if (now - lockedAt < WHEEL_MIN_STEP_MS || (lockedAt > 0 && !newGesture)) return;
      lockedAt = 0;
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight : 1;
      const d = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) * unit;
      acc = newGesture ? d : acc + d;
      if (Math.abs(acc) < WHEEL_THRESHOLD_PX) return;
      lockedAt = now;
      const dir = acc > 0 ? 1 : -1;
      acc = 0;
      stepRef.current(dir);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [ref, enabled]);
}
