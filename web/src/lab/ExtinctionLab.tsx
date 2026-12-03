// Origins Data Worlds (ExtinctionLab): a world you enter, in three spatial layers.
//
//   Layer 0  /lab                      the world map (BiomeWorldMap): two living territories and the
//                                      Weekly Data Brief outpost.
//   Layer 1A /lab?biome=launchpads     Token Launchpads & DEXs (HatcheryWorld): five DEX milestones.
//   Layer 1B /lab?biome=rwa            RWAs vs. Wall Street (FirstCitiesWorld): five milestones.
//   Deep links inside a world:         ?biome=rwa&board=stack|clock|plaza|hall|mint and
//                                      ?biome=launchpads&dex=orca&chart=venue&view=pools
//                                      (each world reads them on entry and rewrites them with replaceState).
//   /dispatch                          the map with the Weekly Data Brief drawer open.
//
// Entering a territory is a 550 ms camera dive into its island (zoom, then a feathered glow of the
// biome's sky with clouds parting); "← World Map" or Escape rises back out to the same island. Each
// move is a history entry, so Back and Forward walk the layers and a copied link reopens the same one.
// Reduced motion cuts instantly.

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import type { WorldData } from '../../../shared/types.ts';
import { sound } from '../anim/index.ts';
import { useViewport } from '../hooks/useViewport.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { ShortcutOverlay, isTypingTarget } from '../solana/ShortcutOverlay.tsx';
import { biomeById, isBiomeId, type BiomeId } from './biomes.ts';
import { BiomeWorldMap, mapAnchors, type Territory } from './BiomeWorldMap.tsx';
import { DispatchPanel } from './DispatchPanel.tsx';
import { FirstCitiesWorld } from './FirstCitiesWorld.tsx';
import { HatcheryWorld } from './HatcheryWorld.tsx';
import { useExtinctionLab } from './useExtinctionLab.ts';
import { LabDrawer } from './worldKit.tsx';
import '../styles/lab.css';

export { SurvivalBars } from './HatcheryWorld.tsx';

export interface ExtinctionLabProps {
  /** Solana's world (the Lab reads its own feeds; kept for the shared app shell). */
  world: WorldData;
  /** Visiting /dispatch: open the Weekly Data Brief drawer over the map. */
  focusDispatch?: boolean;
  onNavigate: (mode: AppMode) => void;
}

type View = 'map' | BiomeId;

const DIVE_MS = 550;

function viewFromUrl(): View {
  const q = new URLSearchParams(window.location.search).get('biome');
  return q === 'dex' ? 'launchpads' : isBiomeId(q) ? q : 'map';
}

function urlFor(view: View): string {
  return view === 'map' ? '/lab' : `/lab?biome=${view}`;
}

interface Motion {
  /** 'dive' zooms into an island; 'rise' pulls back out to the map. */
  kind: 'dive' | 'rise';
  x: number;
  y: number;
  /** The colour the iris closes in (the destination's sky). */
  tint: string;
}

export function ExtinctionLab({ focusDispatch = false, onNavigate }: ExtinctionLabProps) {
  const { desktop, reducedMotion } = useViewport();
  const { lab, dispatch, rwa } = useExtinctionLab();
  const [view, setView] = useState<View>(() => (focusDispatch ? 'map' : viewFromUrl()));
  const [leaving, setLeaving] = useState<Motion | null>(null);
  const [arriving, setArriving] = useState<Motion | null>(null);
  const [dispatchOpen, setDispatchOpen] = useState(focusDispatch);
  const timer = useRef(0);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);
  useEffect(() => sound.setChapter(view === 'map' ? 'asteroid' : biomeById(view).chapter), [view]);

  // Back / Forward between layers (App re-reads the mode; the layer is ours).
  useEffect(() => {
    const onPop = () => {
      window.clearTimeout(timer.current);
      setLeaving(null);
      setArriving(null);
      setView(viewFromUrl());
      setDispatchOpen(window.location.pathname.replace(/\/+$/, '') === '/dispatch');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  useEffect(() => {
    if (focusDispatch) setDispatchOpen(true);
  }, [focusDispatch]);

  const go = useCallback(
    (to: View, origin?: { x: number; y: number }) => {
      if (to === view || leaving) return;
      const next = urlFor(to);
      if (window.location.pathname + window.location.search !== next) window.history.pushState(window.history.state, '', next);
      const W = window.innerWidth;
      const H = window.innerHeight;
      // Rising out lands on the island we came from.
      const anchor = to === 'map' && view !== 'map' ? mapAnchors(W, H)[view] : null;
      const at = origin ?? (anchor ? { x: anchor[0], y: anchor[1] } : { x: W / 2, y: H / 2 });
      const motion: Motion = { kind: to === 'map' ? 'rise' : 'dive', x: at.x, y: at.y, tint: to === 'map' ? '#14296a' : biomeById(to).palette.sky[1] };
      if (reducedMotion) {
        setView(to);
        return;
      }
      sound.playWhoosh();
      setLeaving(motion);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        setView(to);
        setLeaving(null);
        setArriving(motion);
        timer.current = window.setTimeout(() => setArriving(null), DIVE_MS);
      }, DIVE_MS);
    },
    [view, leaving, reducedMotion],
  );

  const dispatchTrigger = useRef<HTMLElement | SVGElement | null>(null);
  const openDispatch = useCallback(() => {
    const active = document.activeElement;
    dispatchTrigger.current = active instanceof HTMLElement || active instanceof SVGElement ? active : null;
    setDispatchOpen(true);
  }, []);
  const closeDispatch = useCallback(() => {
    setDispatchOpen(false);
    const trigger = dispatchTrigger.current;
    dispatchTrigger.current = null;
    window.requestAnimationFrame(() => {
      const fallback = document.querySelector<HTMLElement>('.lab-map-plaque.is-outpost');
      (trigger?.isConnected && trigger !== document.body ? trigger : fallback)?.focus({ preventScroll: true });
    });
    if (window.location.pathname.replace(/\/+$/, '') === '/dispatch') window.history.replaceState(window.history.state, '', urlFor(view));
  }, [view]);

  const onEnter = useCallback(
    (t: Territory, origin: { x: number; y: number }) => {
      if (t === 'outpost') openDispatch();
      else go(t, origin);
    },
    [go, openDispatch],
  );

  // "?" opens the Field Guide controls, on every layer. It stands down while a text field has focus or any
  // Lab drawer (the Dispatch here, or a world's own Compare drawer) owns the keyboard.
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const closeShortcuts = useCallback(() => setShortcutsOpen(false), []);
  useEffect(() => {
    if (shortcutsOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.altKey || e.ctrlKey || e.metaKey || isTypingTarget(e.target) || document.querySelector('.lab-drawer, .obs-details[open]')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      setShortcutsOpen(true);
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [shortcutsOpen]);

  const keysEnabled = !dispatchOpen && !leaving && !shortcutsOpen;
  const split = !desktop;
  const toMap = useCallback(() => go('map'), [go]);
  const motionStyle = (m: Motion | null): CSSProperties | undefined =>
    m ? ({ transformOrigin: `${m.x}px ${m.y}px`, ['--iris-x' as string]: `${m.x}px`, ['--iris-y' as string]: `${m.y}px`, ['--iris-tint' as string]: m.tint } as CSSProperties) : undefined;

  const iris = leaving ?? arriving;

  return (
    <div className="lab-app" data-view={view}>
      <div
        key={view}
        className={`lab-view${leaving ? ` is-leaving is-${leaving.kind}` : ''}${arriving ? ` is-arriving is-${arriving.kind}` : ''}`}
        style={motionStyle(leaving ?? arriving)}
        inert={dispatchOpen || undefined}
        aria-hidden={Boolean(leaving) || dispatchOpen || undefined}
      >
        {view === 'map' && <BiomeWorldMap lab={lab} rwa={rwa} dispatch={dispatch} reducedMotion={reducedMotion} onEnter={onEnter} />}
        {view === 'launchpads' && (
          <HatcheryWorld lab={lab} split={split} reducedMotion={reducedMotion} keysEnabled={keysEnabled} onMap={toMap} onFirstCities={() => go('rwa')} onDispatch={openDispatch} />
        )}
        {view === 'rwa' && (
          <FirstCitiesWorld rwa={rwa} split={split} reducedMotion={reducedMotion} keysEnabled={keysEnabled} onMap={toMap} onHatchery={() => go('launchpads')} onDispatch={openDispatch} />
        )}
      </div>
      {iris && (
        // The camera dive: a feathered glow of the destination's sky blooms from the island while two
        // flat cumulus banks part outward past the edges; on arrival the glow thins away over the new layer.
        <div className={`lab-iris is-${iris.kind} ${leaving ? 'is-closing' : 'is-opening'}`} style={motionStyle(iris)} aria-hidden>
          <i className="lab-iris-glow" />
          <DiveCloud side="a" />
          <DiveCloud side="b" />
        </div>
      )}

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
        <ModeSwitch mode="lab" onNavigate={onNavigate} compact={!desktop} />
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
      </header>

      <ShortcutOverlay open={shortcutsOpen} onClose={closeShortcuts} />

      {dispatchOpen && (
        <LabDrawer title="Weekly Data Brief" onClose={closeDispatch}>
          <DispatchPanel dispatch={dispatch} lab={lab} rwa={rwa} />
        </LabDrawer>
      )}
    </div>
  );
}

// One cumulus silhouette (flat bottom, five bumps), drawn three times: a biome-tinted shadow shelf, the
// flat body lifted off it, and an inset highlight. A smaller bank sits behind for depth. No blur, no strokes.
const CLOUD = 'M20,92 A22,22 0 0 1 34,52 A30,30 0 0 1 86,34 A40,40 0 0 1 160,30 A28,28 0 0 1 206,52 A22,22 0 0 1 222,92 Z';

function DiveCloud({ side }: { side: 'a' | 'b' }) {
  return (
    <svg className={`lab-iris-cloud is-${side}`} viewBox="0 0 240 110" preserveAspectRatio="xMidYMid meet">
      <g transform="translate(118 -6) scale(0.55)">
        <path className="lab-cloud-far" d={CLOUD} />
      </g>
      <path className="lab-cloud-shelf" d={CLOUD} transform="translate(0 6)" />
      <path className="lab-cloud-body" d={CLOUD} transform="translate(0 -6)" />
      <path className="lab-cloud-hi" d={CLOUD} transform="translate(46 4) scale(0.62)" />
    </svg>
  );
}
