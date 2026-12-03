// Origins Data Biome (ExtinctionLab): two full-bleed vertical data stories behind one sticky top bar.
//
//   /lab                RWAs vs. Wall Street (FirstCitiesWorld), immediately: no map, no dive, no delay.
//   /lab?biome=dex      Token Launchpads & DEXs (HatcheryWorld); the old ?biome=launchpads still works.
//   Chapter deep links: ?board=1…4 in both worlds, plus ?dex=orca, ?view=survival, ?chart=… in the DEX world.
//   /dispatch           the RWA world with the Weekly Data Brief drawer open.
//
// The top bar carries the brand and CoinGecko credit, "← All Worlds | Data Biome", the RWAs | DEXs
// switch, the Brief and the sound toggle. Switching worlds is a history entry (Back returns) and starts
// the new world at its first chapter.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { WorldData } from '../../../shared/types.ts';
import { sound } from '../anim/index.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { ShortcutOverlay, isTypingTarget } from '../solana/ShortcutOverlay.tsx';
import { biomeById, type BiomeId } from './biomes.ts';
import { DispatchPanel } from './DispatchPanel.tsx';
import { FirstCitiesWorld } from './FirstCitiesWorld.tsx';
import { HatcheryWorld } from './HatcheryWorld.tsx';
import { useExtinctionLab } from './useExtinctionLab.ts';
import { LabDrawer, useWide } from './worldKit.tsx';
import { useViewport } from '../hooks/useViewport.ts';
import '../styles/lab.css';

export { SurvivalBars } from './HatcheryWorld.tsx';

export interface ExtinctionLabProps {
  /** Solana's world (the Lab reads its own feeds; kept for the shared app shell). */
  world: WorldData;
  /** Visiting /dispatch: open the Weekly Data Brief drawer. */
  focusDispatch?: boolean;
  onNavigate: (mode: AppMode) => void;
}

function viewFromUrl(): BiomeId {
  const q = new URLSearchParams(window.location.search).get('biome');
  return q === 'dex' || q === 'launchpads' ? 'launchpads' : 'rwa';
}

const urlFor = (view: BiomeId) => (view === 'launchpads' ? '/lab?biome=dex' : '/lab');
const onDispatchPath = () => window.location.pathname.replace(/\/+$/, '') === '/dispatch';

export function ExtinctionLab({ focusDispatch = false, onNavigate }: ExtinctionLabProps) {
  const { reducedMotion } = useViewport();
  const wide = useWide();
  const { lab, dispatch, rwa } = useExtinctionLab();
  const [view, setView] = useState<BiomeId>(viewFromUrl);
  const [dispatchOpen, setDispatchOpen] = useState(focusDispatch);

  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);
  useEffect(() => sound.setChapter(biomeById(view).chapter), [view]);

  // Back / Forward between the two worlds (App re-reads the mode; the world is ours).
  useEffect(() => {
    const onPop = () => {
      setView(viewFromUrl());
      setDispatchOpen(onDispatchPath());
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (focusDispatch) setDispatchOpen(true);
  }, [focusDispatch]);

  const go = useCallback(
    (to: BiomeId) => {
      if (to === view) return;
      window.history.pushState(window.history.state, '', urlFor(to));
      setView(to);
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [view],
  );

  const briefButton = useRef<HTMLButtonElement>(null);
  const openDispatch = useCallback(() => setDispatchOpen(true), []);
  const closeDispatch = useCallback(() => {
    setDispatchOpen(false);
    if (onDispatchPath()) window.history.replaceState(window.history.state, '', urlFor(view));
    window.requestAnimationFrame(() => briefButton.current?.focus({ preventScroll: true }));
  }, [view]);

  // "?" opens the Field Guide controls. It stands down while a text field has focus or the Brief is open.
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const closeShortcuts = useCallback(() => setShortcutsOpen(false), []);
  useEffect(() => {
    if (shortcutsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target) || document.querySelector('.lab-drawer')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setShortcutsOpen(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shortcutsOpen]);

  const keysEnabled = !dispatchOpen && !shortcutsOpen;

  return (
    <div className="lab-app" data-view={view}>
      <header className="lab-topbar">
        <div className="origins-brand lab-brand">
          <img src={markUrl} alt="" className="origins-brand-mark" />
          <div className="origins-brand-text">
            <span className="origins-brand-name">Origins</span>
            <span className="origins-brand-src">
              <Attribution variant="compact" />
            </span>
          </div>
        </div>
        <ModeSwitch mode="lab" onNavigate={onNavigate} compact={!wide} />
        <div className="lab-topbar-end">
          <div className="lab-biome-switch" role="group" aria-label="Data world">
            {(
              [
                ['rwa', 'RWAs', 'RWAs vs. Wall Street'],
                ['launchpads', 'DEXs', 'Token Launchpads & DEXs'],
              ] as const
            ).map(([id, label, title]) => (
              <button key={id} type="button" aria-pressed={view === id} title={title} className={view === id ? 'is-on' : undefined} onClick={() => go(id)}>
                {label}
              </button>
            ))}
          </div>
          <button ref={briefButton} type="button" className="lab-brief-btn" aria-haspopup="dialog" onClick={openDispatch} title="Weekly Data Brief">
            Brief
          </button>
          <button
            type="button"
            className="origins-icon-btn origins-sound"
            onClick={() => sound.toggleMute()}
            aria-pressed={!muted}
            aria-label={muted ? 'Turn sound on' : 'Mute sound'}
            title={muted ? 'Sound off' : 'Sound on'}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
              {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
            </svg>
          </button>
        </div>
      </header>

      <main className="lab-view" key={view} inert={dispatchOpen || undefined}>
        {view === 'launchpads' ? (
          <HatcheryWorld lab={lab} reducedMotion={reducedMotion} keysEnabled={keysEnabled} onBack={() => go('rwa')} />
        ) : (
          <FirstCitiesWorld rwa={rwa} reducedMotion={reducedMotion} keysEnabled={keysEnabled} onNext={() => go('launchpads')} />
        )}
      </main>

      <ShortcutOverlay open={shortcutsOpen} onClose={closeShortcuts} />

      {dispatchOpen && (
        <LabDrawer title="Weekly Data Brief" onClose={closeDispatch}>
          <DispatchPanel dispatch={dispatch} lab={lab} rwa={rwa} />
        </LabDrawer>
      )}
    </div>
  );
}
