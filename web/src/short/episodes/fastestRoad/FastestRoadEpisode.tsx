// Solana Stories Ep 1, The Fastest Road: a narrated film cut from one live /api/stories/solana snapshot (SOL's daily
// market cap from CoinGecko). The script's claims are checked in story.ts, the film is drawn in film.ts on its own
// world (world.ts), and the voice (narration.ts, written by tools/narrate) plays over a D-major score whose pulse and
// pad stop dead with the road.

import type { SolanaHistoryData } from '../../../../../shared/types.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../../../components/Attribution.tsx';
import { narratedScore } from '../../engine/narrated.ts';
import type { FilmDefinition } from '../../engine/types.ts';
import { HistoryEpisode, SolanaInspect } from '../../history/HistoryEpisode.tsx';
import { ACTS, CHORDS, DENSITY, DURATION, PULSE, STOPS, buildCues, drawFrame, planFilm } from './film.ts';
import { NARRATION } from './narration.ts';
import { buildStory } from './story.ts';

function buildFilm(data: SolanaHistoryData, voice: AudioBuffer | null): FilmDefinition {
  if (!voice) throw new Error('The Fastest Road needs its narration.');
  const story = buildStory(data);
  const plan = planFilm(story);
  return {
    id: 'the-fastest-road',
    title: 'The Fastest Road',
    durationSec: DURATION,
    acts: ACTS,
    renderFrame: (ctx, t, state) => drawFrame(ctx, plan, t, state),
    scheduleAudio: narratedScore({ voice, narration: NARRATION, acts: ACTS, chords: CHORDS, cues: buildCues(), bpm: 120, density: DENSITY, pulse: PULSE, stops: STOPS }),
    exportFilename: 'solana-stories-ep1-the-fastest-road',
    attribution: `${COINGECKO_ATTRIBUTION_TEXT} · News: Solana Foundation, The Block, Decrypt, CoinDesk`,
    inspectContent: <SolanaInspect data={data} facts={story.inspect} />,
  };
}

export function FastestRoadEpisode() {
  return <HistoryEpisode build={buildFilm} voice="/stories/the-fastest-road/narration.m4a" source="/api/stories/solana" />;
}
