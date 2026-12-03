// Origins Data Biome (/lab, /dispatch): one chaptered scroll story about how Solana tokens are born,
// die and survive, and how tokenized stocks live differently (story/BiomeStory.tsx). Old links keep
// working: `?biome=rwa` opens on the tokenized-equity chapter; any other `?biome=` starts at the top.

import type { WorldData } from '../../../shared/types.ts';
import type { AppMode } from '../components/ModeSwitch.tsx';
import { BiomeStory } from './story/BiomeStory.tsx';

export interface ExtinctionLabProps {
  /** Solana's world: the story reads the launch-rate estimate from it. */
  world: WorldData;
  /** Visiting /dispatch (kept for the app shell; the story has no separate dispatch view). */
  focusDispatch?: boolean;
  onNavigate: (mode: AppMode) => void;
}

export function ExtinctionLab({ world, onNavigate }: ExtinctionLabProps) {
  return <BiomeStory world={world} onNavigate={onNavigate} />;
}
