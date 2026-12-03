// The Pump.fun door of the Biome (/lab?biome=dex): the descent, inside the shared story frame.

import type { AppMode } from '../../components/ModeSwitch.tsx';
import { LAUNCH_THEME } from './biomeTheme.ts';
import { PumpDescent } from './PumpDescent.tsx';
import { StoryShell } from './StoryShell.tsx';

const CHAPTERS = [
  { id: 'hatch', label: 'Hatch' },
  { id: 'week', label: 'First week' },
  { id: 'month', label: 'Day 30' },
  { id: 'deep', label: 'Day 90+' },
  { id: 'fees', label: 'Fees' },
  { id: 'you', label: 'You' },
] as const;

export function PumpStory({ onNavigate, onOtherStory }: { onNavigate: (mode: AppMode) => void; onOtherStory: () => void }) {
  return (
    <StoryShell
      theme={LAUNCH_THEME}
      storyName="Pump.fun"
      chapters={CHAPTERS}
      onNavigate={onNavigate}
      scenery={false}
      footer={
        <>
          Open data: <a href="/api/survival.csv">survival.csv</a>
        </>
      }
    >
      <PumpDescent onWallet={() => onNavigate('wallet')} onOtherStory={onOtherStory} />
    </StoryShell>
  );
}
