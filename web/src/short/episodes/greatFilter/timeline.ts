// The film's clock: act boundaries, beat times, easing, and the sound cues those beats fire.
// Everything the renderer and the soundtrack do is a pure function of time t, so scrubbing, replay and
// export all land on the same frame.

import { clamp, hash } from '../../engine/kit.ts';
import type { Cue } from '../../engine/score.ts';
import type { Story } from './story.ts';

export const DURATION = 38;

export const ACTS = [
  { start: 0, title: 'The Hatchery' },
  { start: 6, title: 'The Extinction Cascade' },
  { start: 17, title: 'Best vs. Worst' },
  { start: 24, title: 'The Graduation Bridge' },
  { start: 31, title: 'The Verdict' },
] as const;

/** When each stage lands: Launch, Day 1, Day 7, Day 30, Today. */
export const STAGE_T = [6.9, 8.5, 10.7, 12.9, 15.1] as const;
/** Act 3 rewinds the focus venues to their day-30 state. */
export const REWIND_T = 17.7;
/** Act 1: the basalt pillars rise, then eggs pop onto them. */
export const RISE_T = 1.0;
export const POP_T = 1.9;
/** Pans between the three places in the world. */
export const PAN_B = 24.0;
export const PAN_C = 31.0;
export const PAN_S = 1.5;
/** Act 4's bridge build and Act 5's bars. */
export const BRIDGE_T = 24.9;
export const BARS_T = 32.2;

export { clamp, easeBack, easeInOut, easeOut, hash, lerp, prog } from '../../engine/kit.ts';

/** The moment an egg reacts after its stage lands; spread so a venue cracks as a ripple, not a blink. */
export const eggDelay = (venue: number, rank: number) => 0.15 + hash(venue * 997 + rank * 13) * 0.6;

export type { Cue, CueKind } from '../../engine/score.ts';

export function buildCues(story: Story): Cue[] {
  const cues: Cue[] = [];
  ACTS.forEach((a, i) => cues.push({ t: a.start + 0.12, kind: 'chime', level: i === 0 ? 1 : 0.7, note: i }));
  story.venues.forEach((_, i) => cues.push({ t: POP_T + 0.25 + i * 0.3, kind: 'pop', level: 0.8, note: i }));
  cues.push({ t: STAGE_T[0], kind: 'tick', level: 0.7, note: 0 });
  for (let k = 1; k < 5; k++) {
    let died = 0;
    let revived = 0;
    for (const v of story.venues) {
      died += Math.max(0, v.alive[k - 1] - v.alive[k]);
      revived += Math.max(0, v.alive[k] - v.alive[k - 1]);
    }
    cues.push({ t: STAGE_T[k], kind: 'tick', level: 0.9, note: k });
    if (died > 0) cues.push({ t: STAGE_T[k] + 0.35, kind: 'fossil', level: clamp(died / (story.total * 0.35)), note: k });
    if (revived > 0) cues.push({ t: STAGE_T[k] + 0.35, kind: 'relight', level: 0.4, note: k });
  }
  cues.push({ t: REWIND_T, kind: 'relight', level: 1, note: 0 });
  cues.push({ t: PAN_B, kind: 'whoosh', level: 1, note: 0 });
  cues.push({ t: BRIDGE_T + 0.9, kind: 'shimmer', level: 1, note: 0 });
  cues.push({ t: PAN_C, kind: 'whoosh', level: 0.8, note: 1 });
  cues.push({ t: BARS_T, kind: 'resolve', level: 1, note: 0 });
  return cues.sort((a, b) => a.t - b.t);
}
