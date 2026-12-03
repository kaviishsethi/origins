// Origins Data Biome (/lab, /dispatch): two separate scroll stories in one shared styling.
//   /lab, /lab?biome=rwa          tokens backed by real-world assets (story/RwaStory.tsx)
//   /lab?biome=dex | launchpads   the Pump.fun descent: every token from launch to day 90+ (story/PumpStory.tsx)
// The home doors link to each; each story ends with a link to the other.

import { useEffect, useState } from 'react';
import type { WorldData } from '../../../shared/types.ts';
import type { AppMode } from '../components/ModeSwitch.tsx';
import { PumpStory } from './story/PumpStory.tsx';
import { RwaStory } from './story/RwaStory.tsx';

export interface ExtinctionLabProps {
  /** Solana's world (passed by the app shell; the stories fetch their own data). */
  world: WorldData;
  /** Visiting /dispatch (kept for the app shell; the stories have no separate dispatch view). */
  focusDispatch?: boolean;
  onNavigate: (mode: AppMode) => void;
}

type Story = 'launch' | 'rwa';

const readStory = (): Story => {
  const b = new URLSearchParams(window.location.search).get('biome');
  return b === 'dex' || b === 'launchpads' ? 'launch' : 'rwa';
};

export function ExtinctionLab({ onNavigate }: ExtinctionLabProps) {
  const [story, setStory] = useState<Story>(readStory);
  useEffect(() => {
    const onPop = () => setStory(readStory());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const open = (next: Story) => {
    window.history.pushState(null, '', next === 'launch' ? '/lab?biome=dex' : '/lab');
    setStory(next);
  };
  return story === 'launch' ? (
    <PumpStory onNavigate={onNavigate} onOtherStory={() => open('rwa')} />
  ) : (
    <RwaStory onNavigate={onNavigate} onOtherStory={() => open('launch')} />
  );
}
