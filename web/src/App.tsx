// Origins App — one world, three views.
//
// Routes: `/` Solana's life · `/lab` the Extinction Lab · `/dispatch` the Lab opened on its Weekly
// Field Dispatch · `/wallet` the wallet picker · `/?wallet=<address>` that wallet's walk ·
// `/embed/*` bare iframe views (no world, no chrome). The mode lives in the URL, so a refresh or a
// shared link lands on the same view, and Back/Forward move between views.

import { useCallback, useEffect, useState } from 'react';
import { SolanaLife } from './solana/SolanaLife.tsx';
import { WalletLife } from './wallet/WalletLife.tsx';
import { ExtinctionLab } from './lab/ExtinctionLab.tsx';
import { EmbedView } from './embed/EmbedView.tsx';
import { readWalletFromUrl, writeWalletToUrl } from './wallet/walletConnect.ts';
import { useWorldData } from './hooks/useWorldData.ts';
import { ArtSprite } from './art/registry.ts';
import markUrl from './art/gecko/mark.svg';
import { Attribution } from './components/Attribution.tsx';
import type { AppMode } from './components/ModeSwitch.tsx';

interface Route {
  mode: AppMode;
  /** `/dispatch`: open the Lab on its dispatch. */
  dispatch: boolean;
}

function readRoute(): Route {
  const path = window.location.pathname.replace(/\/+$/, '') || '/';
  if (path === '/lab') return { mode: 'lab', dispatch: false };
  if (path === '/dispatch') return { mode: 'lab', dispatch: true };
  if (path === '/wallet' || readWalletFromUrl()) return { mode: 'wallet', dispatch: false };
  return { mode: 'solana', dispatch: false };
}

const PATHS: Record<AppMode, string> = { solana: '/', lab: '/lab', wallet: '/wallet' };

export function App() {
  if (window.location.pathname.startsWith('/embed/')) return <EmbedView />;
  return <FullApp />;
}

function FullApp() {
  const { world, loading, error, retry } = useWorldData();
  const [route, setRoute] = useState<Route>(readRoute);
  const [address, setAddress] = useState<string | null>(() => readWalletFromUrl());
  // Arriving at Solana's life from another view skips the intro film.
  const [returning, setReturning] = useState(false);

  useEffect(() => {
    const onPop = () => {
      setRoute(readRoute());
      setAddress(readWalletFromUrl());
      setReturning(true);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const navigate = useCallback((mode: AppMode) => {
    const next = PATHS[mode];
    if (window.location.pathname !== next || window.location.search) window.history.pushState(null, '', next);
    window.scrollTo(0, 0);
    setAddress(null);
    setReturning(true);
    setRoute({ mode, dispatch: false });
  }, []);

  const pickWallet = useCallback((next: string) => {
    // A walked wallet is a shareable `/?wallet=` link.
    window.history.replaceState(null, '', '/');
    writeWalletToUrl(next);
    setAddress(next);
  }, []);
  const anotherWallet = useCallback(() => {
    window.history.replaceState(null, '', PATHS.wallet);
    setAddress(null);
  }, []);
  const toSolana = useCallback(() => navigate('solana'), [navigate]);

  if (loading) return <Incubating />;
  if (error || !world) return <WorldError error={error} retry={retry} />;

  if (route.mode === 'lab') return <ExtinctionLab world={world} focusDispatch={route.dispatch} onNavigate={navigate} />;
  if (route.mode === 'wallet') {
    return (
      <WalletLife
        world={world}
        address={address}
        onPick={pickWallet}
        onAnotherWallet={anotherWallet}
        onSolana={toSolana}
        onNavigate={navigate}
      />
    );
  }
  return <SolanaLife world={world} onNavigate={navigate} skipIntro={returning} />;
}

/** Deep-indigo cosmic incubating scene while /api/world warms up (docs/VISION.md §6). */
function Incubating() {
  return (
    <div className="origins-incubating" role="status" aria-live="polite">
      <svg className="origins-incubating-egg" viewBox="-80 -90 160 170" aria-hidden>
        <defs>
          <radialGradient id="inc-glow">
            <stop offset="0" stopColor="#14f195" stopOpacity=".8" />
            <stop offset="1" stopColor="#9945ff" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle r="70" fill="url(#inc-glow)" />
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
