// Solana Stories Ep 2, The Builders Stayed: a narrated film cut from one live /api/stories/solana snapshot (SOL's market
// cap from CoinGecko, Solana's DEX volume from DeFiLlama). The script's claims are checked in story.ts, the film is drawn
// in film.ts on its own world (world.ts: an alpine valley through one year), and the voice (narration.ts, written by
// tools/narrate) plays over an E-major score with winter bells, cut in the freeze.

import type { SolanaHistoryData } from '../../../../../shared/types.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../../../components/Attribution.tsx';
import { narratedScore } from '../../engine/narrated.ts';
import type { FilmDefinition } from '../../engine/types.ts';
import { HistoryEpisode, SolanaInspect } from '../../history/HistoryEpisode.tsx';
import { ACTS, BPM, CHORDS, DENSITY, DURATION, PULSE, STOPS, buildCues, drawFrame, planFilm } from './film.ts';
import { NARRATION } from './narration.ts';
import { buildStory } from './story.ts';

function buildFilm(data: SolanaHistoryData, voice: AudioBuffer | null): FilmDefinition {
  if (!voice) throw new Error('The Builders Stayed needs its narration.');
  const story = buildStory(data);
  const plan = planFilm(story);
  return {
    id: 'the-builders-stayed',
    title: 'The Builders Stayed',
    durationSec: DURATION,
    acts: ACTS,
    renderFrame: (ctx, t, state) => drawFrame(ctx, plan, t, state),
    scheduleAudio: narratedScore({ voice, narration: NARRATION, acts: ACTS, chords: CHORDS, cues: buildCues(), bpm: BPM, density: DENSITY, pulse: PULSE, stops: STOPS }),
    exportFilename: 'solana-stories-ep2-the-builders-stayed',
    attribution: `${COINGECKO_ATTRIBUTION_TEXT} · DeFiLlama · News: Decrypt, Solana Status, The Block, TechCrunch, Visa, Blockworks, CoinDesk`,
    inspectContent: <SolanaInspect data={data} facts={story.inspect} />,
  };
}

export function BuildersStayedEpisode() {
  return <HistoryEpisode build={buildFilm} voice="/stories/the-builders-stayed/narration.m4a" source="/api/stories/solana" />;
}
