// Solana Stories Ep 7, Still Open, the finale: early on Solana's road kept stopping, until February 2024; then it ran a
// thousand days without a stop, and fourteen days later the little "beta" sign Ep 1 asked about finally came down. A
// narrated film on Ep 1's coast, six years on, in its own winter, its narration voiced by tools/narrate, a C major score
// at 84 bpm (the engine's pad under a solo piano, strings, the frost's harmonic and the hut's kettle: piano.ts), every
// claim checked against the pinned figures (story.ts).

import type { SolanaHistoryData } from '../../../../../shared/types.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../../../components/Attribution.tsx';
import { narratedScore } from '../../engine/narrated.ts';
import type { FilmDefinition } from '../../engine/types.ts';
import { HistoryEpisode, SolanaInspect } from '../../history/HistoryEpisode.tsx';
import { ACTS, BPM, CHORDS, DURATION, SCORE_ACTS, buildCues, drawFrame, planFilm } from './film.ts';
import { NARRATION } from './narration.ts';
import { pianoScore } from './piano.ts';
import { buildStory } from './story.ts';

function buildFilm(data: SolanaHistoryData, voice: AudioBuffer | null): FilmDefinition {
  if (!voice) throw new Error('Still Open needs its narration.');
  const story = buildStory(data);
  const plan = planFilm(story);
  const pad = narratedScore({ voice, narration: NARRATION, acts: SCORE_ACTS, chords: CHORDS, cues: buildCues(plan), bpm: BPM, density: [0] });
  const layer = pianoScore(NARRATION, plan);
  return {
    id: 'still-open',
    title: 'Still Open',
    durationSec: DURATION,
    acts: ACTS,
    renderFrame: (ctx, t, state) => drawFrame(ctx, plan, t, state),
    scheduleAudio: (audio, prevT, nextT) => {
      pad(audio, prevT, nextT);
      layer(audio, prevT, nextT);
    },
    exportFilename: 'solana-stories-ep7-still-open',
    attribution: `${COINGECKO_ATTRIBUTION_TEXT} · DeFiLlama · News: Solana Status, The Block, Decrypt`,
    inspectContent: <SolanaInspect data={data} facts={story.inspect} />,
  };
}

export function StillOpenEpisode() {
  return <HistoryEpisode build={buildFilm} voice="/stories/still-open/narration.m4a" source="/api/stories/solana" />;
}
