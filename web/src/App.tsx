// Origins: three clean destinations under one always-visible navigation bar.
//
//   /                 Home: instant-loading 4K parallax hub branching to Wrapped & Stories.
//                     Shared links carrying `?wallet=` or `?card=` route directly to `/wrapped`.
//   /wrapped          2026 Wrapped: lands straight in the 4K Cosmic Vault booster pack.
//                     Legacy `/wallet`, `/life`, and `/dispatch` links land here.
//   /stories[/<slug>] Solana Stories: lands straight in the Screening Observatory film player,
//                     scrolling cleanly into the 7-episode Season Program below.
//                     Legacy `/shorts`, `/short`, and `/lab` links land here.
//   /embed/*          bare iframe views for writers (no chrome).

import { Suspense, lazy, useCallback, useEffect, useState, type ReactNode } from 'react';
import { HomePage } from './home/HomePage.tsx';
import { SolanaWrapped } from './wrapped/SolanaWrapped.tsx';
import { EmbedView } from './embed/EmbedView.tsx';
import { readWalletFromUrl } from './wallet/walletConnect.ts';
import { useWorldData, type WorldDataState } from './hooks/useWorldData.ts';
import { sound } from './anim/index.ts';
import { AMBIENT_CHAPTER, FILM_CHAPTER } from './anim/soundEngine.ts';
import { ArtSprite } from './art/registry.ts';
import markUrl from './art/gecko/mark.svg';
import { Attribution } from './components/Attribution.tsx';
import { TopBar, type Mode } from './shell/TopBar.tsx';
import { EPISODES, episodeBySlug } from './short/episodes.ts';

const ShortsStudio = lazy(() => import('./short/ShortsStudio.tsx').then((m) => ({ default: m.ShortsStudio })));

interface Route {
  mode: Mode;
  /** The episode slug under /stories (null: the first episode). */
  slug: string | null;
  /** True when entering /stories directly at the Season Program index (`#episodes`). */
  archive?: boolean;
}

const clean = (path: string) => path.replace(/\/+$/, '') || '/';

function readRoute(): Route {
  const path = clean(window.location.pathname);
  const q = new URLSearchParams(window.location.search);
  const stories = /^\/(?:stories|shorts)(?:\/([^/]+))?$/.exec(path);
  if (stories) {
    return {
      mode: 'shorts',
      slug: EPISODES.some((e) => e.slug === stories[1]) ? stories[1] : null,
      archive: window.location.hash === '#episodes',
    };
  }
  if (path === '/short' || path === '/lab') return { mode: 'shorts', slug: null };
  if (path === '/wrapped' || path === '/wallet' || path === '/life' || path === '/dispatch') {
    return { mode: 'wrapped', slug: null };
  }
  // Preserve shared `/?wallet=...` and `/?card=...` deep links directly into Wrapped.
  if (q.has('wallet') || q.has('card')) return { mode: 'wrapped', slug: null };
  return { mode: 'home', slug: null };
}

const pathOf = (r: Route) =>
  r.mode === 'shorts'
    ? (r.slug ? `/stories/${r.slug}` : '/stories')
    : r.mode === 'wrapped'
      ? '/wrapped'
      : '/';

/** `search` with `?wallet=` set to `wallet` (or removed). */
function withWallet(search: string, wallet: string | null): string {
  const q = new URLSearchParams(search);
  if (wallet) q.set('wallet', wallet);
  else q.delete('wallet');
  const s = q.toString();
  return s ? `?${s}` : '';
}

/** Legacy paths settle cleanly onto `/`, `/wrapped`, or `/stories[/<slug>]`. */
function canonicalize(route: Route): void {
  const { pathname, search, hash } = window.location;
  const path = clean(pathname);
  const q = new URLSearchParams(search);
  const stale = q.has('stop') || q.has('biome');
  if (path === pathOf(route) && !stale) return;
  q.delete('stop');
  q.delete('biome');
  const s = q.toString();
  window.history.replaceState(window.history.state, '', `${pathOf(route)}${s ? `?${s}` : ''}${hash}`);
}

export function App() {
  if (window.location.pathname.startsWith('/embed/')) return <EmbedView />;
  return <Shell />;
}

function Shell() {
  // Loaded once for the session, so switching modes never re-incubates Wrapped.
  const worldData = useWorldData();
  const [route, setRoute] = useState<Route>(() => {
    const r = readRoute();
    canonicalize(r);
    return r;
  });
  const [wallet, setWallet] = useState<string | null>(() => readWalletFromUrl());
  const [walletRequest, setWalletRequest] = useState(0);
  const [topRequest, setTopRequest] = useState(0);

  useEffect(() => {
    const onPop = () => {
      setRoute(readRoute());
      setWallet(readWalletFromUrl());
      setWalletRequest(0);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Films carry their own score, so the ambient bed rests in Solana Stories.
  useEffect(() => sound.setChapter(route.mode === 'shorts' ? FILM_CHAPTER : AMBIENT_CHAPTER), [route.mode]);

  const go = useCallback(
    (next: Route) => {
      const hash = next.mode === 'shorts' && next.archive ? '#episodes' : '';
      const url = `${pathOf(next)}${withWallet('', wallet)}${hash}`;
      if (`${window.location.pathname}${window.location.search}${window.location.hash}` !== url) {
        window.history.pushState(null, '', url);
      }
      setRoute(next);
      window.scrollTo(0, 0);
    },
    [wallet],
  );

  const onMode = useCallback(
    (mode: Mode) => {
      setWalletRequest(0);
      if (mode === route.mode && mode === 'home') {
        setTopRequest((n) => n + 1);
        return;
      }
      go({ mode, slug: null, archive: false });
    },
    [go, route.mode],
  );

  const pickWallet = useCallback((next: string) => {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${withWallet(window.location.search, next)}`);
    setWallet(next);
  }, []);

  const clearWallet = useCallback(() => {
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${withWallet(window.location.search, null)}`);
    setWallet(null);
  }, []);

  /** The wallet pill: that wallet's pack (or the picker) in Wrapped. */
  const openWallet = useCallback(() => {
    if (route.mode !== 'wrapped') go({ mode: 'wrapped', slug: null });
    setWalletRequest((n) => n + 1);
  }, [go, route.mode]);

  const topBar = (
    <TopBar
      mode={route.mode}
      onMode={onMode}
      wallet={wallet}
      onWallet={openWallet}
      onClearWallet={clearWallet}
      className={route.mode === 'wrapped' ? 'wr-topbar' : undefined}
    />
  );

  if (route.mode === 'home') {
    return (
      <>
        {topBar}
        <HomePage
          world={worldData.world}
          topRequest={topRequest}
          onWrapped={() => onMode('wrapped')}
          onWallet={openWallet}
          onStories={(openArchive) => go({ mode: 'shorts', slug: null, archive: Boolean(openArchive) })}
        />
      </>
    );
  }

  if (route.mode === 'wrapped') {
    return (
      <WrappedMode
        data={worldData}
        topBar={topBar}
        wallet={wallet}
        onPick={pickWallet}
        walletRequest={walletRequest}
        onShorts={() => onMode('shorts')}
      />
    );
  }

  return (
    <div className="st-shell">
      {topBar}
      <Suspense fallback={null}>
        <ShortsStudio
          episode={episodeBySlug(route.slug)}
          initialArchive={Boolean(route.archive)}
          onSelect={(slug) => go({ mode: 'shorts', slug, archive: false })}
          onWrapped={() => onMode('wrapped')}
        />
      </Suspense>
    </div>
  );
}

/** 2026 Wrapped waits on Solana's world (/api/world); Home and Stories never do. */
function WrappedMode({
  data,
  topBar,
  wallet,
  onPick,
  walletRequest,
  onShorts,
}: {
  data: WorldDataState;
  topBar: ReactNode;
  wallet: string | null;
  onPick: (address: string) => void;
  walletRequest: number;
  onShorts: () => void;
}) {
  const { world, loading, error, retry } = data;
  if (loading) {
    return (
      <>
        {topBar}
        <Incubating />
      </>
    );
  }
  if (error || !world) {
    return (
      <>
        {topBar}
        <WorldError error={error} retry={retry} />
      </>
    );
  }
  return (
    <SolanaWrapped
      world={world}
      address={wallet}
      onPick={onPick}
      topBar={topBar}
      walletRequest={walletRequest}
      onShorts={onShorts}
    />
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
      <p className="origins-incubating-text">Incubating Solana&apos;s world…</p>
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
