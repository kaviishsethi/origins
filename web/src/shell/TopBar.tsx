// The one top bar across Origins: brand and CoinGecko credit on the left, the two modes (2026 Wrapped ·
// Live Shorts) in the middle, the shared wallet and sound toggle on the right.

import { useEffect, useState } from 'react';
import { sound } from '../anim/index.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { CloseIcon } from '../ui/icons.tsx';
import '../styles/shell.css';

export type Mode = 'wrapped' | 'shorts';

const MODES: ReadonlyArray<readonly [Mode, string, string]> = [
  ['wrapped', '2026 Wrapped', 'Wrapped'],
  ['shorts', 'Live Shorts', 'Shorts'],
];

export const shortAddress = (a: string) => `${a.slice(0, 4)}…${a.slice(-4)}`;

export interface TopBarProps {
  mode: Mode;
  onMode: (mode: Mode) => void;
  wallet: string | null;
  /** Open the wallet's pack in Wrapped, or the picker when there is no wallet yet. */
  onWallet: () => void;
  onClearWallet: () => void;
  /** Extra class for the page's own placement (Wrapped's grid row). */
  className?: string;
}

export function TopBar({ mode, onMode, wallet, onWallet, onClearWallet, className }: TopBarProps) {
  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);

  return (
    <header className={`ob-bar${className ? ` ${className}` : ''}`}>
      <div className="ob-brand">
        <img src={markUrl} alt="" className="ob-mark" />
        <span className="ob-brand-text">
          <span className="ob-name">Origins</span>
          <span className="ob-credit">
            <Attribution variant="compact" />
          </span>
        </span>
      </div>

      <nav className="ob-center" aria-label="Origins">
        <div className="ob-modes">
          {MODES.map(([id, label, short]) => (
            <button key={id} type="button" className="ob-mode" aria-current={mode === id ? 'page' : undefined} onClick={() => mode !== id && onMode(id)}>
              <span className="ob-long">{label}</span>
              <span className="ob-short" aria-hidden>
                {short}
              </span>
            </button>
          ))}
        </div>
      </nav>

      <div className="ob-right">
        {wallet ? (
          <div className="ob-wallet is-active">
            <button type="button" className="ob-wallet-main" onClick={onWallet} title="Open your Wallet Pack">
              <span className="ob-wallet-dot" aria-hidden />
              <span className="ob-wallet-addr">{shortAddress(wallet)}</span>
            </button>
            <button type="button" className="ob-wallet-clear" onClick={onClearWallet} aria-label="Clear wallet" title="Clear wallet">
              <CloseIcon />
            </button>
          </div>
        ) : (
          <button type="button" className="ob-wallet" onClick={onWallet} aria-label="Add a Solana wallet">
            <svg viewBox="0 0 20 20" width="16" height="16" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
              <path d="M3.5 6.5h13v9h-13z" />
              <path d="M3.5 6.5l9-3v3M13 11h1.5" strokeLinecap="round" />
            </svg>
            <span className="ob-long">Add wallet</span>
          </button>
        )}
        <button
          type="button"
          className="ob-icon"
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
  );
}
