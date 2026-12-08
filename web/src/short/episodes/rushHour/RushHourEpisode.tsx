// Solana Stories Ep 3, Rush Hour: a narrated film cut from one live /api/stories/solana snapshot (Solana's DEX volume
// from DeFiLlama). The script's claims are checked in story.ts, the film is drawn in film.ts on its own world (world.ts),
// and the voice (narration.ts, written by tools/narrate) plays over a bright G-major arpeggio and drum machine at 128 bpm
// that sticks on one bar through the jam and moves on with the queue.

import type { SolanaHistoryData } from '../../../../../shared/types.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../../../components/Attribution.tsx';
import { narratedScore } from '../../engine/narrated.ts';
import type { FilmDefinition } from '../../engine/types.ts';
import { HistoryEpisode, SolanaInspect } from '../../history/HistoryEpisode.tsx';
import { ACTS, BPM, CHORDS, DENSITY, DRUMS, DURATION, PULSE, SCORE, buildCues, drawFrame, planFilm } from './film.ts';
import { NARRATION } from './narration.ts';
import { buildStory } from './story.ts';

function buildFilm(data: SolanaHistoryData, voice: AudioBuffer | null): FilmDefinition {
  if (!voice) throw new Error('Rush Hour needs its narration.');
  const story = buildStory(data);
  const plan = planFilm(story);
  return {
    id: 'rush-hour',
    title: 'Rush Hour',
    durationSec: DURATION,
    acts: ACTS,
    renderFrame: (ctx, t, state) => drawFrame(ctx, plan, t, state),
    scheduleAudio: narratedScore({ voice, narration: NARRATION, acts: SCORE, chords: CHORDS, cues: buildCues(), bpm: BPM, density: DENSITY, pulse: PULSE, drums: DRUMS }),
    exportFilename: 'solana-stories-ep3-rush-hour',
    attribution: `${COINGECKO_ATTRIBUTION_TEXT} · DeFiLlama · The phone: Wikipedia, The Defiant, Cointelegraph, The Block`,
    inspectContent: <SolanaInspect data={data} facts={story.inspect} />,
  };
}

export function RushHourEpisode() {
  return <HistoryEpisode build={buildFilm} voice="/stories/rush-hour/narration.m4a" source="/api/stories/solana" />;
}
