// Solana Stories Ep 5, Wall Street Moves In: a narrated film cut from one live /api/stories/solana snapshot (SOL's market
// cap from CoinGecko, Solana's DEX volume from DeFiLlama). The script's claims are checked in story.ts, the film is drawn
// in film.ts on its own world (world.ts: a financial district through one year, seen across the series' raised road),
// and the voice (narration.ts, written by tools/narrate) plays over an F minor score at 104 bpm.

import type { SolanaHistoryData } from '../../../../../shared/types.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../../../components/Attribution.tsx';
import { narratedScore } from '../../engine/narrated.ts';
import type { FilmDefinition } from '../../engine/types.ts';
import { HistoryEpisode, SolanaInspect } from '../../history/HistoryEpisode.tsx';
import { ACTS, BPM, CHORDS, DENSITY, DURATION, PULSE, STOPS, buildCues, drawFrame, planFilm } from './film.ts';
import { NARRATION } from './narration.ts';
import { buildStory } from './story.ts';

function buildFilm(data: SolanaHistoryData, voice: AudioBuffer | null): FilmDefinition {
  if (!voice) throw new Error('Wall Street Moves In needs its narration.');
  const story = buildStory(data);
  const plan = planFilm(story);
  return {
    id: 'wall-street-moves-in',
    title: 'Wall Street Moves In',
    durationSec: DURATION,
    acts: ACTS,
    renderFrame: (ctx, t, state) => drawFrame(ctx, plan, t, state),
    scheduleAudio: narratedScore({ voice, narration: NARRATION, acts: ACTS, chords: CHORDS, cues: buildCues(plan), bpm: BPM, density: DENSITY, pulse: PULSE, stops: STOPS }),
    exportFilename: 'solana-stories-ep5-wall-street-moves-in',
    attribution: `${COINGECKO_ATTRIBUTION_TEXT} · DeFiLlama · News: The Block, Decrypt, Anza, J.P. Morgan`,
    inspectContent: <SolanaInspect data={data} facts={story.inspect} />,
  };
}

export function WallStreetEpisode() {
  return <HistoryEpisode build={buildFilm} voice="/stories/wall-street-moves-in/narration.m4a" source="/api/stories/solana" />;
}
