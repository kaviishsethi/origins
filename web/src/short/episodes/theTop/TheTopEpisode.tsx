// Solana Stories Ep 4, The Top: a narrated film cut from one live /api/stories/solana snapshot (SOL's market cap from
// CoinGecko, Solana's DEX volume from DeFiLlama). The script's claims are checked in story.ts, the film is drawn in
// film.ts on its own world (world.ts: a seaside coast road through one season), and the voice (narration.ts, written by
// tools/narrate) plays over a B-flat major score at 112 bpm, its dawn a lone marimba the film strikes itself.

import type { SolanaHistoryData } from '../../../../../shared/types.ts';
import { COINGECKO_ATTRIBUTION_TEXT } from '../../../components/Attribution.tsx';
import { narratedScore } from '../../engine/narrated.ts';
import type { FilmDefinition } from '../../engine/types.ts';
import { HistoryEpisode, SolanaInspect } from '../../history/HistoryEpisode.tsx';
import { ACTS, BPM, CHORDS, DURATION, ENGINE_DENSITY, PULSE, STOPS, buildCues, dawnMarimba, drawFrame, planFilm } from './film.ts';
import { NARRATION } from './narration.ts';
import { buildStory } from './story.ts';

function buildFilm(data: SolanaHistoryData, voice: AudioBuffer | null): FilmDefinition {
  if (!voice) throw new Error('The Top needs its narration.');
  const story = buildStory(data);
  const plan = planFilm(story);
  const score = narratedScore({ voice, narration: NARRATION, acts: ACTS, chords: CHORDS, cues: buildCues(plan), bpm: BPM, density: ENGINE_DENSITY, pulse: PULSE, stops: STOPS });
  const marimba = dawnMarimba();
  return {
    id: 'the-top',
    title: 'The Top',
    durationSec: DURATION,
    acts: ACTS,
    renderFrame: (ctx, t, state) => drawFrame(ctx, plan, t, state),
    scheduleAudio: (audio, prevT, nextT) => {
      score(audio, prevT, nextT);
      marimba(audio, prevT, nextT);
    },
    exportFilename: 'solana-stories-ep4-the-top',
    attribution: `${COINGECKO_ATTRIBUTION_TEXT} · DeFiLlama · News: Cointelegraph, The Block, Solana Status, Decrypt, CryptoSlate`,
    inspectContent: <SolanaInspect data={data} facts={{ ...story.inspect, flipShot: plan.flip }} />,
  };
}

export function TheTopEpisode() {
  return <HistoryEpisode build={buildFilm} voice="/stories/the-top/narration.m4a" source="/api/stories/solana" />;
}
