// Consistent transparent top navigation bar across Origins:
// Top-left: Origins mark + wordmark (always returns Home) + CoinGecko credit.
// Top-center: Primary navigation (Home | Wrapped | Stories) with clear active state.
// Top-right: Shared wallet control and sound toggle.

import { useEffect, useState } from 'react';
import { sound } from '../anim/index.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { CloseIcon } from '../ui/icons.tsx';
import '../styles/shell.css';

export type Mode = 'home' | 'wrapped' | 'shorts';

export const shortAddress = (a: string) => `${a.slice(0, 4)}...${a.slice(-4)}`;

export interface TopBarProps {
  mode: Mode;
  onMode: (mode: Mode) => void;
  wallet: string | null;
  /** Open the wallet's pack in Wrapped, or the picker when there is no wallet yet. */
  onWallet: () => void;
  onClearWallet: () => void;
  /** Extra class for page-specific placement. */
  className?: string;
}

const NAV_ITEMS: ReadonlyArray<{ mode: Mode; label: string }> = [
  { mode: 'home', label: 'Home' },
  { mode: 'wrapped', label: 'Wrapped' },
  { mode: 'shorts', label: 'Stories' },
];

export function TopBar({
  mode,
  onMode,
  wallet,
  onWallet,
  onClearWallet,
  className,
}: TopBarProps) {
  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);

  return (
    <header className={`ob-bar${className ? ` ${className}` : ''}`}>
      <div className="ob-brand">
        <img src={markUrl} alt="" className="ob-mark" aria-hidden />
        <button
          type="button"
          className="ob-brand-btn"
          onClick={() => onMode('home')}
          aria-label="Origins Home"
        >
          Origins
        </button>
        <span className="ob-credit">
          <Attribution variant="compact" />
        </span>
      </div>

      <nav className="ob-nav" aria-label="Primary">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.mode}
            type="button"
            className="ob-nav-btn"
            aria-current={mode === item.mode ? 'page' : undefined}
            onClick={() => onMode(item.mode)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      <div className="ob-right">
        {wallet ? (
          <div className="ob-wallet is-active">
            <button type="button" className="ob-wallet-main" onClick={onWallet} title="Open your Wallet Pack">
              <span className="ob-wallet-addr">{shortAddress(wallet)}</span>
            </button>
            <button type="button" className="ob-wallet-clear" onClick={onClearWallet} aria-label="Clear wallet" title="Clear wallet">
              <CloseIcon />
            </button>
          </div>
        ) : (
          <button type="button" className="ob-wallet" onClick={onWallet} aria-label="Add a Solana wallet">
            <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round">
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
          <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor" stroke="none" />
            {muted ? <path d="M17 9l5 6M22 9l-5 6" /> : <path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12" />}
          </svg>
        </button>
      </div>
    </header>
  );
}
