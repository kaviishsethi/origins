// Solana Stories Ep 1, Every King Falls: a narrated film cut from one live /api/stories/history snapshot. The script's
// claims are checked in story.ts, the film is drawn in film.ts, and the voice (narration.ts, written by tools/narrate)
// plays over a quiet score that steps aside for it.

import type { MemeHistoryData } from '../../../../../shared/types.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../../../components/Attribution.tsx';
import { narratedScore } from '../../engine/narrated.ts';
import type { FilmDefinition } from '../../engine/types.ts';
import { HistoryEpisode, HistoryInspect } from '../../history/HistoryEpisode.tsx';
import { ACTS, CHORDS, DENSITY, DURATION, buildCues, drawFrame, planFilm } from './film.ts';
import { NARRATION } from './narration.ts';
import { buildStory } from './story.ts';

function buildFilm(history: MemeHistoryData, voice: AudioBuffer | null): FilmDefinition {
  if (!voice) throw new Error('Every King Falls needs its narration.');
  const story = buildStory(history);
  const plan = planFilm(story);
  return {
    id: 'every-king-falls',
    title: 'Every King Falls',
    durationSec: DURATION,
    acts: ACTS,
    renderFrame: (ctx, t, state) => drawFrame(ctx, plan, t, state),
    scheduleAudio: narratedScore({ voice, narration: NARRATION, acts: ACTS, chords: CHORDS, cues: buildCues(plan), bpm: 92, density: DENSITY }),
    exportFilename: 'solana-stories-ep7-every-king-falls',
    attribution: `${COINGECKO_ATTRIBUTION_TEXT} · Solana DEX volume: DeFiLlama`,
    inspectContent: <HistoryInspect history={history} facts={story.inspect} />,
  };
}

export function EveryKingFallsEpisode() {
  return <HistoryEpisode build={buildFilm} voice="/stories/every-king-falls/narration.m4a" />;
}
