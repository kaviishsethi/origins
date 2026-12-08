// The Great Filter's soundtrack: the shared film score (engine/score.ts) with this film's chords. A warm pad changes
// chord each act, marimba ticks mark the day clock, a low thud and stone crackle land when eggs fossilise, a shimmer
// rises over the bridge and a resolving chord closes the verdict.

import { filmScore, type Cue } from '../../engine/score.ts';
import { ACTS } from './timeline.ts';

/** Pad voicings per act (Hz): A minor add9, F maj7, D minor 7, G sus, C maj7. */
const CHORDS = [
  [110, 164.81, 246.94, 261.63],
  [87.31, 130.81, 164.81, 220],
  [73.42, 110, 174.61, 261.63],
  [98, 146.83, 220, 261.63],
  [65.41, 130.81, 196, 329.63],
] as const;

export const greatFilterScore = (cues: readonly Cue[]) => filmScore(ACTS, CHORDS, cues);
