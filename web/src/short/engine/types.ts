// The contract every Origins film plugs into. A film is a pure function of time: `renderFrame(ctx, t)`
// paints the whole stage for second t, so playback, scrubbing, replay and the video export all land on
// the same frame. The player (FilmPlayer.tsx) owns only the clock, the controls and the recorder.

import type { ReactNode } from 'react';
import type { FilmAudio } from './audio.ts';

/** Films are drawn in this 16:9 design space; the player scales it onto the canvas. */
export const STAGE_W = 1280;
export const STAGE_H = 720;

export interface FilmAct {
  /** Seconds from the film's start. */
  start: number;
  title: string;
}

export interface FrameState {
  /** True while the video recorder is running: films drop per-frame noise so the file stays small. */
  exporting: boolean;
}

export interface FilmDefinition {
  id: string;
  /** The canvas's accessible name. */
  title: string;
  durationSec: number;
  acts: readonly FilmAct[];
  /** Paint frame t. The context's transform already maps STAGE_W × STAGE_H onto the canvas. */
  renderFrame(ctx: CanvasRenderingContext2D, t: number, state: FrameState): void;
  /**
   * Schedule the soundtrack for film time [prevT, nextT). Called every frame while playing with a
   * window that runs a short lookahead ahead of the picture; `audio.session` is the live session.
   */
  scheduleAudio?(audio: FilmAudio, prevT: number, nextT: number): void;
  /** File stem for the export; the player appends the date and the container's extension. */
  exportFilename: string;
  /** The body of the "Inspect data" panel. */
  inspectContent: ReactNode;
  /** One line crediting the data, shown in the Inspect panel. */
  attribution: string;
}
