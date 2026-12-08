// Solana Stories Ep 6, Busiest Ever: in 2026 Solana's road carried the most it ever had, came within a few points of
// losing its guards' agreement at its busiest, and by October no longer needed Ep 1's clock. A narrated film in a desert
// canyon the road crosses on a long suspension bridge, its narration voiced by tools/narrate, an A major score at 100 bpm
// (the engine's pad under a desert-folk band: band.ts), every claim checked against the pinned figures (story.ts).

import type { SolanaHistoryData } from '../../../../../shared/types.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../../../components/Attribution.tsx';
import { narratedScore } from '../../engine/narrated.ts';
import type { FilmDefinition } from '../../engine/types.ts';
import { HistoryEpisode, SolanaInspect } from '../../history/HistoryEpisode.tsx';
import { bandScore } from './band.ts';
import { ACTS, BPM, CHORDS, DURATION, SCORE_ACTS, buildCues, drawFrame, planFilm } from './film.ts';
import { NARRATION } from './narration.ts';
import { buildStory } from './story.ts';

function buildFilm(data: SolanaHistoryData, voice: AudioBuffer | null): FilmDefinition {
  if (!voice) throw new Error('Busiest Ever needs its narration.');
  const story = buildStory(data);
  const plan = planFilm(story);
  const pad = narratedScore({ voice, narration: NARRATION, acts: SCORE_ACTS, chords: CHORDS, cues: buildCues(plan), bpm: BPM, density: [0] });
  const band = bandScore(NARRATION);
  return {
    id: 'busiest-ever',
    title: 'Busiest Ever',
    durationSec: DURATION,
    acts: ACTS,
    renderFrame: (ctx, t, state) => drawFrame(ctx, plan, t, state),
    scheduleAudio: (audio, prevT, nextT) => {
      pad(audio, prevT, nextT);
      band(audio, prevT, nextT);
    },
    exportFilename: 'solana-stories-ep6-busiest-ever',
    attribution: `${COINGECKO_ATTRIBUTION_TEXT} · Blockworks · Solana Compass · News: The Block, Decrypt, Cointelegraph`,
    inspectContent: <SolanaInspect data={data} facts={story.inspect} />,
  };
}

export function BusiestEverEpisode() {
  return <HistoryEpisode build={buildFilm} voice="/stories/busiest-ever/narration.m4a" source="/api/stories/solana" />;
}
