// Origins App — a universe of three worlds.
//
// Routes: `/` the Universe (three clickable worlds) · `/life` Solana's life (`/?stop=<n>` links open it
// on that stop) · `/wrapped` the Solana Wrapped pack table · `/wrapped?wallet=<address>` that wallet's
// pack (old `/wallet` and `/?wallet=<address>` links land on Wrapped too) · `/lab` the Data Biome ·
// `/dispatch` the Biome opened on its Weekly Data Brief · `/embed/*` bare iframe views (no chrome).
// The mode lives in the URL, so a refresh or a shared link lands on the same view, and Back/Forward
// move between views.
//
// Moving between the Universe and a world is a 550 ms camera dive into that world's island (zoom,
// then a feathered glow of its sky with clouds parting); "← All Worlds" rises back out onto the same
// island. Back/Forward and reduced motion cut instantly.

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { SolanaLife } from './solana/SolanaLife.tsx';
import { SolanaWrapped } from './wrapped/SolanaWrapped.tsx';
import { ExtinctionLab } from './lab/ExtinctionLab.tsx';
import { EmbedView } from './embed/EmbedView.tsx';
import { UniverseHub, UNIVERSE_TINT, WORLD_TINT, universeAnchors, type WorldId } from './hub/UniverseHub.tsx';
import { readWalletFromUrl } from './wallet/walletConnect.ts';
import { useWorldData } from './hooks/useWorldData.ts';
import { useViewport } from './hooks/useViewport.ts';
import { sound } from './anim/index.ts';
import { ArtSprite } from './art/registry.ts';
import markUrl from './art/gecko/mark.svg';
import { Attribution } from './components/Attribution.tsx';
import type { AppMode } from './components/ModeSwitch.tsx';

interface Route {
  mode: AppMode;
  /** `/dispatch`: open the Lab on its dispatch. */
  dispatch: boolean;
}

const PATHS: Record<AppMode, string> = { hub: '/', solana: '/life', wallet: '/wrapped', lab: '/lab' };

const DIVE_MS = 550;

function readRoute(): Route {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/lab') return { mode: 'lab', dispatch: false };
  if (path === '/dispatch') return { mode: 'lab', dispatch: true };
  if (path === '/wrapped' || path === '/wallet' || readWalletFromUrl()) return { mode: 'wallet', dispatch: false };
  if (path === '/life' || new URLSearchParams(window.location.search).has('stop')) return { mode: 'solana', dispatch: false };
  return { mode: 'hub', dispatch: false };
}

/** Old root deep links (`/?stop=`, `/?wallet=`) move to their world's path, so `/` stays the Universe. */
function canonicalize(route: Route): void {
  const { pathname, search, hash } = window.location;
  if (pathname !== '/' || route.mode === 'hub' || route.mode === 'lab') return;
  window.history.replaceState(window.history.state, '', `${PATHS[route.mode]}${search}${hash}`);
}

interface Motion {
  /** 'dive' zooms into a world; 'rise' pulls back out to the Universe. */
  kind: 'dive' | 'rise';
  x: number;
  y: number;
  /** The colour the iris closes in (the destination's sky). */
  tint: string;
}

const isWorld = (m: AppMode): m is WorldId => m !== 'hub';

export function App() {
  if (window.location.pathname.startsWith('/embed/')) return <EmbedView />;
  return <FullApp />;
}

function FullApp() {
  const { world, loading, error, retry } = useWorldData();
  const { reducedMotion } = useViewport();
  const [route, setRoute] = useState<Route>(() => {
    const r = readRoute();
    canonicalize(r);
    return r;
  });
  const [address, setAddress] = useState<string | null>(() => readWalletFromUrl());
  // Arriving at Solana's life from another view skips the intro film.
  const [returning, setReturning] = useState(false);
  const [leaving, setLeaving] = useState<Motion | null>(null);
  const [arriving, setArriving] = useState<Motion | null>(null);
  const timer = useRef(0);
  const moving = useRef(false);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  useEffect(() => {
    const onPop = () => {
      // Back / Forward cut straight to the view.
      window.clearTimeout(timer.current);
      moving.current = false;
      setLeaving(null);
      setArriving(null);
      setRoute(readRoute());
      setAddress(readWalletFromUrl());
      setReturning(true);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback(
    (mode: AppMode, origin?: { x: number; y: number }, opts?: { search?: string; tint?: string }) => {
      if (moving.current || mode === route.mode) return;
      // `search` picks a view inside the world (`?biome=dex`); `tint` overrides its dive sky.
      const next = `${PATHS[mode]}${opts?.search ?? ''}`;
      if (`${window.location.pathname}${window.location.search}` !== next) window.history.pushState(null, '', next);
      const swap = () => {
        window.scrollTo(0, 0);
        setAddress(null);
        setReturning(true);
        setRoute({ mode, dispatch: false });
      };
      if (reducedMotion) {
        swap();
        return;
      }
      const W = window.innerWidth;
      const H = window.innerHeight;
      const anchors = universeAnchors(W, H);
      let motion: Motion;
      if (mode === 'hub') {
        // Rising out lands on the island we came from.
        const from = isWorld(route.mode) ? anchors[route.mode] : [W / 2, H / 2];
        motion = { kind: 'rise', x: from[0], y: from[1], tint: UNIVERSE_TINT };
      } else {
        const at = origin ?? (route.mode === 'hub' ? { x: anchors[mode][0], y: anchors[mode][1] } : { x: W / 2, y: H / 2 });
        motion = { kind: 'dive', x: at.x, y: at.y, tint: opts?.tint ?? WORLD_TINT[mode] };
      }
      moving.current = true;
      sound.playWhoosh();
      setLeaving(motion);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => {
        swap();
        setLeaving(null);
        setArriving(motion);
        timer.current = window.setTimeout(() => {
          moving.current = false;
          setArriving(null);
        }, DIVE_MS);
      }, DIVE_MS);
    },
    [route.mode, reducedMotion],
  );
  const navigateMode = useCallback((mode: AppMode) => navigate(mode), [navigate]);

  const pickWallet = useCallback((next: string) => {
    // A wallet's pack is a shareable `/wrapped?wallet=` link.
    window.history.replaceState(null, '', `${PATHS.wallet}?wallet=${encodeURIComponent(next)}`);
    setAddress(next);
  }, []);
  const anotherWallet = useCallback(() => {
    window.history.replaceState(null, '', PATHS.wallet);
    setAddress(null);
  }, []);

  if (loading) return <Incubating />;
  if (error || !world) return <WorldError error={error} retry={retry} />;

  let view;
  if (route.mode === 'hub') view = <UniverseHub world={world} reducedMotion={reducedMotion} onEnter={navigate} />;
  else if (route.mode === 'lab') view = <ExtinctionLab world={world} focusDispatch={route.dispatch} onNavigate={navigateMode} />;
  else if (route.mode === 'wallet') {
    view = <SolanaWrapped world={world} address={address} onPick={pickWallet} onAnotherWallet={anotherWallet} onNavigate={navigateMode} />;
  } else view = <SolanaLife world={world} onNavigate={navigateMode} skipIntro={returning} />;

  const motionStyle = (m: Motion | null): CSSProperties | undefined =>
    m ? ({ transformOrigin: `${m.x}px ${m.y}px`, ['--iris-x' as string]: `${m.x}px`, ['--iris-y' as string]: `${m.y}px`, ['--iris-tint' as string]: m.tint } as CSSProperties) : undefined;
  const iris = leaving ?? arriving;

  // The wrapper only takes a transform while moving, so each world's fixed layers behave as before.
  return (
    <>
      <div
        key={route.mode}
        className={`uni-stage${leaving ? ` is-leaving is-${leaving.kind}` : ''}${arriving ? ` is-arriving is-${arriving.kind}` : ''}`}
        style={motionStyle(iris)}
        aria-hidden={leaving ? true : undefined}
      >
        {view}
      </div>
      {iris && (
        <div className={`uni-iris ${leaving ? 'is-closing' : 'is-opening'}`} style={motionStyle(iris)} aria-hidden>
          <i className="uni-iris-glow" />
          <DiveCloud side="a" />
          <DiveCloud side="b" />
        </div>
      )}
    </>
  );
}

// One flat cumulus silhouette (flat bottom, five bumps), drawn three times: a sky-tinted shadow shelf,
// the body lifted off it, and an inset highlight, with a smaller bank behind for depth.
const CLOUD = 'M20,92 A22,22 0 0 1 34,52 A30,30 0 0 1 86,34 A40,40 0 0 1 160,30 A28,28 0 0 1 206,52 A22,22 0 0 1 222,92 Z';

function DiveCloud({ side }: { side: 'a' | 'b' }) {
  return (
    <svg className={`uni-iris-cloud is-${side}`} viewBox="0 0 240 110" preserveAspectRatio="xMidYMid meet">
      <g transform="translate(118 -6) scale(0.55)">
        <path className="uni-cloud-far" d={CLOUD} />
      </g>
      <path className="uni-cloud-shelf" d={CLOUD} transform="translate(0 6)" />
      <path className="uni-cloud-body" d={CLOUD} transform="translate(0 -6)" />
      <path className="uni-cloud-hi" d={CLOUD} transform="translate(46 4) scale(0.62)" />
    </svg>
  );
}

/** Deep-indigo cosmic incubating scene while /api/world warms up (docs/VISION.md §6). */
function Incubating() {
  return (
    <div className="origins-incubating" role="status" aria-live="polite">
      <svg className="origins-incubating-egg" viewBox="-85 -136.8 170 170" aria-hidden>
        <defs>
          <radialGradient id="inc-glow">
            <stop offset="0" stopColor="#f4b942" stopOpacity=".7" />
            <stop offset="1" stopColor="#f07167" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cy="-51.8" r="70" fill="url(#inc-glow)" />
        <ArtSprite name="egg" scale={1.4} />
      </svg>
      <p className="origins-incubating-text">Incubating Solana's world…</p>
      <p className="origins-incubating-sub"><Attribution variant="pill" /></p>
    </div>
  );
}

function WorldError({ error, retry }: { error: string | null; retry: () => void }) {
  return (
    <div className="origins-incubating" role="alert">
      <img src={markUrl} alt="" className="origins-brand-mark" />
      <p className="origins-incubating-text">The world is still warming up.</p>
      <p className="origins-incubating-sub">{error ?? 'Could not reach CoinGecko.'}</p>
      <button className="origins-btn origins-btn-primary" onClick={retry}>
        Try again
      </button>
    </div>
  );
}
