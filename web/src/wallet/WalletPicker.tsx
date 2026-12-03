// Origins WalletPicker.
//
// The landing overlay for your wallet's life: paste any base58 address, open one of the three
// pre-warmed sample wallets (/api/samples), or connect read-only through Phantom, Solflare or
// Backpack. The picker floats over Solana's living world (today's era, the gecko walking) so the
// first screen already feels like Origins, not a form page.

import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type { SampleWalletMeta, WorldData } from '../../../shared/types.ts';
import { useViewport } from '../hooks/useViewport.ts';
import { eraAt } from '../world/terrain.ts';
import { WorldScene } from '../world/WorldScene.tsx';
import { connectWallet, getWalletOptions, isSolanaAddress, type WalletId } from './walletConnect.ts';
import markUrl from '../art/gecko/mark.svg';
import '../styles/wallet.css';
import { Attribution } from '../components/Attribution.tsx';

export interface WalletPickerProps {
  world: WorldData;
  desktop: boolean;
  onPick: (address: string) => void;
  onBack: () => void;
}

export function WalletPicker({ world, desktop, onPick, onBack }: WalletPickerProps) {
  const [address, setAddress] = useState('');
  const [samples, setSamples] = useState<SampleWalletMeta[]>([]);
  const [samplesError, setSamplesError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [connecting, setConnecting] = useState<WalletId | null>(null);

  const { reducedMotion } = useViewport();
  const latestTs = world.daily.length ? world.daily[world.daily.length - 1].ts : Date.now();
  const focusTs = latestTs - 90 * 86_400_000;
  // The three named wallets always show (detected or not); a generic injected wallet joins only
  // when it is a provider none of them already is.
  const walletOptions = useMemo(() => {
    const all = getWalletOptions();
    const named = all.filter((o) => o.id !== 'injected');
    const injected = all.find((o) => o.id === 'injected');
    const known = new Set(named.map((o) => o.provider).filter(Boolean));
    return injected?.provider && !known.has(injected.provider) ? [...named, injected] : named;
  }, []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/samples', { headers: { accept: 'application/json' } })
      .then((response) => {
        if (!response.ok) throw new Error('Samples are still warming up.');
        return response.json() as Promise<SampleWalletMeta[]>;
      })
      .then((body) => {
        if (!cancelled) setSamples(body);
      })
      .catch((err: unknown) => {
        if (!cancelled) setSamplesError(err instanceof Error ? err.message : 'Could not load samples.');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = (event?: FormEvent) => {
    event?.preventDefault();
    const clean = address.trim();
    if (!isSolanaAddress(clean)) {
      setError('Paste a Solana address: base58, 32–44 characters.');
      return;
    }
    setError(null);
    onPick(clean);
  };

  const connect = async (id: WalletId, name: string, installed: boolean) => {
    if (!installed) {
      setError(`${name} isn't installed in this browser. Paste an address instead, or open a sample.`);
      return;
    }
    setConnecting(id);
    setError(null);
    try {
      const connected = await connectWallet(id);
      onPick(connected);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect read-only.');
    } finally {
      setConnecting(null);
    }
  };

  return (
    <div className="wallet-picker">
      <WorldScene
        daily={world.daily}
        eras={world.eras}
        focusTs={focusTs}
        spanDays={320}
        desktop={desktop}
        activeEraId={eraAt(focusTs, world.eras)?.id}
        geckoPose="walk"
        showTodayFog
        reducedMotion={reducedMotion}
        className="origins-world"
        ariaLabel="Solana’s living ground behind the wallet picker"
      />

      <div className="wallet-picker-shell">
        <button type="button" className="wallet-picker-close" onClick={onBack} aria-label="Back to Solana’s life">
          ×
        </button>
        <div className="wallet-picker-brand">
          <span className="wallet-picker-mark"><img src={markUrl} alt="" /></span>
          <span>Origins</span>
        </div>
        <p className="wallet-picker-kicker">Your wallet's life</p>
        <h1>Where did your gecko hatch?</h1>
        <p className="wallet-picker-lede">
          Paste an address, open a sample wallet, or connect read-only. Nothing is signed.
        </p>

        <form className="wallet-address-form" onSubmit={submit} noValidate>
          <label htmlFor="wallet-address">Solana address</label>
          <div className="wallet-address-row">
            <input
              id="wallet-address"
              value={address}
              onChange={(event) => {
                setAddress(event.target.value);
                if (error) setError(null);
              }}
              placeholder="Paste a base58 address"
              autoComplete="off"
              spellCheck={false}
              inputMode="text"
            />
            <button type="submit" className="origins-btn origins-btn-primary">
              Walk it
            </button>
          </div>
        </form>
        {error && <p className="wallet-picker-error" role="alert">{error}</p>}

        <div className="wallet-picker-section">
          <span className="wallet-picker-label">Sample wallets</span>
          <div className="wallet-sample-list">
            {samples.map((sample) => (
              <button key={sample.id} type="button" className="wallet-sample" onClick={() => onPick(sample.address)}>
                <strong>{sample.label}</strong>
                <span>{sample.blurb}</span>
              </button>
            ))}
            {samples.length === 0 && !samplesError && <p className="wallet-picker-note">Finding three real wallets…</p>}
            {samplesError && <p className="wallet-picker-note">{samplesError}</p>}
          </div>
        </div>

        <div className="wallet-picker-section wallet-connect-section">
          <span className="wallet-picker-label">Read-only connect</span>
          <div className="wallet-connect-row">
            {walletOptions.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`origins-btn origins-btn-ghost wallet-connect-btn${option.provider ? ' is-detected' : ''}`}
                onClick={() => void connect(option.id, option.name, Boolean(option.provider))}
                disabled={connecting !== null}
                title={option.provider ? `Connect ${option.name} read-only` : `${option.name} not detected`}
              >
                {connecting === option.id ? 'Connecting…' : option.name}
              </button>
            ))}
          </div>
          <p className="wallet-picker-note">Read-only: Origins never asks for a signature.</p>
        </div>

        <p className="wallet-picker-attribution"><Attribution variant="footer" /></p>
      </div>
    </div>
  );
}
