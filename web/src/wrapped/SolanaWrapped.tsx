// Solana Wrapped — the collector pack opening.
//
// Four stages over the living twilight world: the Pack Table (pick the Wallet Pack or the Solana pack),
// the sealed foil booster (drag across the perforation, or press Rip pack, to tear it), the five-card
// reveal (01 → 04, then the Holo finale with its share rail) and the spread of all five. Every figure on
// a card comes from wrappedDeck.ts; this file only stages it. Wallets are read-only: a public key at most,
// never a signature.

import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import type { ExtinctionLabData, RwaBiomeData, SampleWalletMeta, WorldData } from '../../../shared/types.ts';
import { AnimatedCreature, sound } from '../anim/index.ts';
import { ART, ArtSprite, type CreatureKey } from '../art/registry.ts';
import markUrl from '../art/gecko/mark.svg';
import { Attribution } from '../components/Attribution.tsx';
import { ModeSwitch, type AppMode } from '../components/ModeSwitch.tsx';
import { useViewport } from '../hooks/useViewport.ts';
import { ArrowIcon } from '../ui/icons.tsx';
import { WalletLedgerDrawer } from '../wallet/WalletLedgerDrawer.tsx';
import { prefetchShareFont } from '../wallet/exportCard.ts';
import { useWalletLife } from '../wallet/useWalletLife.ts';
import { connectWallet, getWalletOptions, isSolanaAddress, type WalletId } from '../wallet/walletConnect.ts';
import { buildPriceSampler, computeLogBounds, eraAt, fmtCompactUsd } from '../world/terrain.ts';
import { WorldScene } from '../world/WorldScene.tsx';
import { downloadCollectorCard } from './exportCollectorCard.ts';
import {
  buildSolanaWrappedDeck,
  buildWalletWrappedDeck,
  type CardAccent,
  type WrappedCard,
  type WrappedDeck,
  type WrappedPackKind,
} from './wrappedDeck.ts';
import '../styles/wrapped.css';

type Stage = 'select' | 'sealed' | 'reveal' | 'spread';

export interface SolanaWrappedProps {
  world: WorldData;
  address: string | null;
  onPick: (address: string) => void;
  onAnotherWallet: () => void;
  onNavigate: (mode: AppMode) => void;
}

const ACCENT: Record<CardAccent, string> = {
  amber: '#f4b942',
  gold: '#f4b942',
  teal: '#4fd1a5',
  sky: '#6ea8fe',
  coral: '#f07167',
};

/** Tear progress past which the foil gives way on its own. */
const TEAR_THRESHOLD = 0.68;
const RIP_MS = 520;
const RIP_MS_REDUCED = 120;
/** The seam sits this far down the pack. */
const SEAM = 0.17;

const pad2 = (n: number) => String(n).padStart(2, '0');

function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable;
}

function isControlTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.tagName === 'BUTTON' || el.tagName === 'A');
}

/** Background JSON with a null fallback: a slow or missing payload never blocks a pack. */
function useOptionalJson<T>(path: string): T | null {
  const [data, setData] = useState<T | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetch(path, { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? (r.json() as Promise<T>) : null))
      .then((body) => {
        if (!cancelled && body) setData(body);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [path]);
  return data;
}

function shareUrl(deck: WrappedDeck | null): string {
  const base = `${window.location.origin}/wrapped`;
  return deck?.kind === 'wallet' && deck.address ? `${base}?wallet=${encodeURIComponent(deck.address)}` : base;
}

/** The Solana pack's one line, from the same live inputs as its cards (a missing payload drops its clause). */
function solanaPackLine(world: WorldData, rwa: RwaBiomeData | null): string {
  const a = Date.parse(`${world.genesisDate}T00:00:00Z`);
  const b = Date.parse(`${world.latestDate}T00:00:00Z`);
  const years = Number.isFinite(a) && Number.isFinite(b) && b > a ? Math.floor(((b - a) / (365.25 * 86_400_000)) * 10) / 10 : null;
  let peak = 0;
  for (const d of world.daily) if (d.dexVolumeUsd && d.dexVolumeUsd > peak) peak = d.dexVolumeUsd;
  const rwaCount = rwa?.solanaCatalog?.totalCount;
  const parts = [
    years !== null ? `Solana’s ${years}-year run` : 'Solana’s whole run',
    peak > 0 ? `${fmtCompactUsd(peak)} DEX peak` : null,
    rwaCount ? `${rwaCount.toLocaleString('en-US')} RWAs` : null,
  ].filter((p): p is string => !!p);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}` : parts[0];
  return `No wallet needed. Rip 5 live cards from ${list}.`;
}

// ---------------------------------------------------------------------------
// Root
// ---------------------------------------------------------------------------

export function SolanaWrapped({ world, address, onPick, onAnotherWallet, onNavigate }: SolanaWrappedProps) {
  const { desktop, reducedMotion } = useViewport();
  const [stage, setStage] = useState<Stage>(address ? 'sealed' : 'select');
  const [packKind, setPackKind] = useState<WrappedPackKind | null>(address ? 'wallet' : null);
  const [cardIndex, setCardIndex] = useState(0);
  const [ledgerOpen, setLedgerOpen] = useState(false);
  const [focusAddress, setFocusAddress] = useState(false);
  const [muted, setMuted] = useState(sound.isMuted());
  useEffect(() => sound.onMuteChange(setMuted), []);

  const rwa = useOptionalJson<RwaBiomeData>('/api/rwa');
  const lab = useOptionalJson<ExtinctionLabData>('/api/extinction-lab');
  // Warm the embedded Outfit font so Save Card PNG is instant.
  useEffect(() => prefetchShareFont(), []);

  const wallet = useWalletLife(packKind === 'wallet' ? address : null);
  const { life } = wallet;

  // A picked wallet (paste, sample, connect, shared link or the ledger's Compare) opens its sealed pack.
  useEffect(() => {
    if (!address) return;
    setPackKind('wallet');
    setStage('sealed');
    setCardIndex(0);
    setLedgerOpen(false);
  }, [address]);

  const deck = useMemo<WrappedDeck | null>(() => {
    if (packKind === 'solana') return buildSolanaWrappedDeck(world, rwa, lab);
    if (packKind === 'wallet' && life) return buildWalletWrappedDeck(life, world);
    return null;
  }, [packKind, world, rwa, lab, life]);

  // A reveal or spread without a deck (the wallet was cleared) falls back to the table.
  useEffect(() => {
    if ((stage === 'reveal' || stage === 'spread') && !deck) setStage('select');
  }, [stage, deck]);

  const toTable = useCallback(
    (focusWallet = false) => {
      if (address) onAnotherWallet();
      setLedgerOpen(false);
      setPackKind(null);
      setCardIndex(0);
      setStage('select');
      setFocusAddress(focusWallet);
    },
    [address, onAnotherWallet],
  );

  const openSolanaPack = useCallback(() => {
    if (address) onAnotherWallet();
    setLedgerOpen(false);
    setPackKind('solana');
    setCardIndex(0);
    setStage('sealed');
  }, [address, onAnotherWallet]);

  const ripped = useCallback(() => {
    setCardIndex(0);
    setStage('reveal');
  }, []);

  const goTo = useCallback(
    (index: number) => {
      if (!deck) return;
      const next = Math.max(0, Math.min(4, index));
      if (next === cardIndex) return;
      if (next > cardIndex) sound.playCardFlip(deck.cards[next].rarity === 'rare');
      setCardIndex(next);
    },
    [deck, cardIndex],
  );

  // Holo arrival chime.
  useEffect(() => {
    if (stage === 'reveal' && cardIndex === 4) sound.playHoloReveal();
  }, [stage, cardIndex]);

  // Reveal keys: → / Space next, ← back, Escape closes the ledger.
  useEffect(() => {
    if (stage !== 'reveal') return;
    const onKey = (e: KeyboardEvent) => {
      if (ledgerOpen) {
        if (e.key === 'Escape') setLedgerOpen(false);
        return;
      }
      if (isTypingTarget(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === 'ArrowRight' || (e.key === ' ' && !isControlTarget(e.target))) {
        e.preventDefault();
        goTo(cardIndex + 1);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goTo(cardIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage, cardIndex, goTo, ledgerOpen]);

  const solanaLine = useMemo(() => solanaPackLine(world, rwa), [world, rwa]);

  const latestTs = world.daily.length ? world.daily[world.daily.length - 1].ts : Date.now();
  const focusTs = latestTs - 90 * 86_400_000;

  return (
    <div className={`wr-app is-${stage}`}>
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
        ariaLabel="Solana’s living ground behind Solana Wrapped"
      />
      <div className="wr-scrim" aria-hidden />

      <header className="wr-topbar">
        <div className="origins-brand wr-brand">
          <img src={markUrl} alt="" className="origins-brand-mark" />
          <div className="origins-brand-text">
            <span className="origins-brand-name">Origins</span>
            {desktop && (
              <span className="origins-brand-src">
                <Attribution variant="compact" />
              </span>
            )}
          </div>
        </div>
        <ModeSwitch mode="wallet" onNavigate={onNavigate} compact={!desktop} />
        <button
          type="button"
          className="origins-icon-btn origins-sound wr-sound"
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

      <main className="wr-stage">
        {stage === 'select' && (
          <PackTable
            world={world}
            focusAddress={focusAddress}
            onFocused={() => setFocusAddress(false)}
            onPick={onPick}
            onSolana={openSolanaPack}
            solanaLine={solanaLine}
          />
        )}

        {stage === 'sealed' && packKind && (
          <SealedStage
            kind={packKind}
            world={world}
            deck={deck}
            loading={packKind === 'wallet' && !life && !wallet.error}
            progress={wallet.progress}
            error={packKind === 'wallet' ? wallet.error : null}
            reducedMotion={reducedMotion}
            onRetry={wallet.reset}
            onBack={() => toTable()}
            onSolana={openSolanaPack}
            onRipped={ripped}
          />
        )}

        {stage === 'reveal' && deck && (
          <RevealStage
            deck={deck}
            world={world}
            index={cardIndex}
            desktop={desktop}
            reducedMotion={reducedMotion}
            canLedger={deck.kind === 'wallet' && !!life}
            onGo={goTo}
            onSpread={() => setStage('spread')}
            onLedger={() => setLedgerOpen(true)}
            onWalletPack={() => toTable(true)}
            onAnother={() => toTable()}
          />
        )}

        {stage === 'spread' && deck && (
          <SpreadStage
            deck={deck}
            world={world}
            reducedMotion={reducedMotion}
            canLedger={deck.kind === 'wallet' && !!life}
            onInspect={(i) => {
              setCardIndex(i);
              setStage('reveal');
            }}
            onLedger={() => setLedgerOpen(true)}
            onAnother={() => toTable()}
          />
        )}
      </main>

      {life && packKind === 'wallet' && (
        <WalletLedgerDrawer
          life={life}
          open={ledgerOpen}
          onClose={() => setLedgerOpen(false)}
          onWalk={(next) => {
            setLedgerOpen(false);
            onPick(next);
          }}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage 1 · Pack Table
// ---------------------------------------------------------------------------

function PackTable({
  world,
  focusAddress,
  onFocused,
  onPick,
  onSolana,
  solanaLine,
}: {
  world: WorldData;
  solanaLine: string;
  focusAddress: boolean;
  onFocused: () => void;
  onPick: (address: string) => void;
  onSolana: () => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [samples, setSamples] = useState<SampleWalletMeta[] | null>(null);
  const [connecting, setConnecting] = useState<WalletId | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const year = (world.latestDate || world.generatedAt).slice(0, 4);

  const walletOptions = useMemo(() => getWalletOptions().filter((o) => o.id !== 'injected'), []);

  useEffect(() => {
    let cancelled = false;
    fetch('/api/samples', { headers: { accept: 'application/json' } })
      .then((r) => (r.ok ? (r.json() as Promise<SampleWalletMeta[]>) : []))
      .then((body) => {
        if (!cancelled) setSamples(Array.isArray(body) ? body : []);
      })
      .catch(() => {
        if (!cancelled) setSamples([]);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!focusAddress) return;
    inputRef.current?.focus();
    onFocused();
  }, [focusAddress, onFocused]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const clean = value.trim();
    if (!isSolanaAddress(clean)) {
      setError('Paste a Solana address: base58, 32–44 characters.');
      inputRef.current?.focus();
      return;
    }
    setError(null);
    onPick(clean);
  };

  const connect = async (id: WalletId, name: string, installed: boolean) => {
    if (!installed) {
      setError(`${name} isn’t installed here. Paste an address or open a sample.`);
      return;
    }
    setConnecting(id);
    setError(null);
    try {
      onPick(await connectWallet(id));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not connect read-only.');
    } finally {
      setConnecting(null);
    }
  };

  return (
    <section className="wr-table" aria-labelledby="wr-title">
      <div className="wr-table-head">
        <h1 id="wr-title">Solana Wrapped</h1>
        <p>Rip open a 5-card collector pack built from live CoinGecko &amp; DeFiLlama data.</p>
      </div>

      <div className="wr-table-packs">
        <div className="wr-panel wr-panel-wallet">
          <div className="wr-panel-title">
            <span className="wr-emblem" aria-hidden>
              <PackArt kind="wallet" title="Wallet" stamp="" />
            </span>
            <div>
              <h2>Your Wallet Pack</h2>
              <p>5 cards from your onchain history, PnL, fossils &amp; Solana species.</p>
            </div>
          </div>

          <form className="wr-address" onSubmit={submit} noValidate>
            <label htmlFor="wr-address" className="wr-sr">
              Solana address
            </label>
            <input
              id="wr-address"
              ref={inputRef}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Paste any Solana address"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={!!error}
              aria-describedby={error ? 'wr-address-error' : undefined}
            />
            <button type="submit" className="wr-btn wr-btn-primary">
              Open pack
            </button>
          </form>
          {error && (
            <p className="wr-error" id="wr-address-error" role="alert">
              {error}
            </p>
          )}

          <div className="wr-row">
            <span className="wr-row-label">Sample packs</span>
            <div className="wr-samples">
              {samples === null && <span className="wr-muted">Warming three real wallets…</span>}
              {samples?.length === 0 && <span className="wr-muted">Samples are still warming up.</span>}
              {samples?.map((s) => (
                <button key={s.id} type="button" className="wr-sample" onClick={() => onPick(s.address)} title={s.blurb}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>

          <div className="wr-row">
            <span className="wr-row-label">Connect</span>
            <div className="wr-connect">
              {walletOptions.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className={`wr-link-btn${o.provider ? ' is-detected' : ''}`}
                  onClick={() => void connect(o.id, o.name, Boolean(o.provider))}
                  disabled={connecting !== null}
                >
                  {connecting === o.id ? 'Connecting…' : o.name}
                </button>
              ))}
            </div>
          </div>
          <p className="wr-note">Read-only · no signatures.</p>
        </div>

        <div className="wr-panel wr-panel-solana">
          <button type="button" className="wr-mini-pack" onClick={onSolana} aria-label={`Rip the Solana ${year} pack`} tabIndex={-1}>
            <PackArt kind="solana" title={`Solana ${year}`} stamp={`EDITION ${year}`} />
          </button>
          <h2>Solana {year} Pack</h2>
          <p>{solanaLine}</p>
          <button type="button" className="wr-btn wr-btn-gold" onClick={onSolana}>
            Rip Solana {year} Pack <ArrowIcon />
          </button>
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// The foil booster artwork
// ---------------------------------------------------------------------------

function crimp(y0: number, y1: number, teethDown: boolean): string {
  // A bar from y0 to y1 whose inner edge zigzags (the crimp teeth).
  const W = 286;
  const step = 11;
  const pts: string[] = [];
  const edge = teethDown ? y1 : y0;
  const out = teethDown ? 5 : -5;
  for (let x = W, k = 0; x >= 0; x -= step / 2, k++) pts.push(`${x.toFixed(1)},${(edge + (k % 2 ? out : 0)).toFixed(1)}`);
  return teethDown ? `M0,${y0} H${W} V${y1} L${pts.join(' L')} Z` : `M0,${y1} H${W} V${y0} L${pts.join(' L')} Z`;
}

function PackArt({ kind, title, stamp }: { kind: WrappedPackKind; title: string; stamp: string }) {
  const uid = useId().replace(/:/g, '');
  const accent = kind === 'solana' ? '#f4b942' : '#6ea8fe';
  const second = kind === 'solana' ? '#f4f1ea' : '#4fd1a5';
  const top = kind === 'solana' ? '#2a2158' : '#1d2b55';
  return (
    <svg className="wr-pack-svg" viewBox="0 0 286 416" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`b${uid}`} x1="0" y1="0" x2="0.35" y2="1">
          <stop offset="0" stopColor={top} />
          <stop offset="1" stopColor="#15122a" />
        </linearGradient>
        <clipPath id={`c${uid}`}>
          <rect width="286" height="416" rx="12" />
        </clipPath>
      </defs>
      <g clipPath={`url(#c${uid})`}>
        <rect width="286" height="416" fill={`url(#b${uid})`} />
        {/* Foil: flat ivory bands at low opacity. */}
        <path d="M-40 250 L180 -20 L230 -20 L10 250Z M60 430 L330 100 L350 100 L80 430Z" fill="#f4f1ea" opacity="0.06" />
        <circle cx="143" cy="196" r="86" fill={accent} opacity="0.12" />
        <circle cx="143" cy="196" r="58" fill={accent} />
        <path d="M40 258 L88 210 L112 228 L150 176 L186 214 L206 198 L250 258Z" fill="#15122a" />
        <path d="M40 258 L88 210 L112 228 L150 176 L186 214 L206 198 L250 258" fill="none" stroke={second} strokeWidth="2.4" strokeLinejoin="round" opacity="0.9" />
        <rect x="40" y="258" width="206" height="2" fill={second} opacity="0.5" />
        <svg x="112" y="112" width="62" height="41" viewBox="31 -54 53 35">
          <ArtSprite name="mark" />
        </svg>
        <text x="143" y="100" textAnchor="middle" className="wr-pack-kicker" fill={second}>
          SOLANA WRAPPED
        </text>
        <text x="143" y="310" textAnchor="middle" className="wr-pack-title" fill="#f4f1ea">
          {title}
        </text>
        <text x="143" y="334" textAnchor="middle" className="wr-pack-sub" fill={accent}>
          5 COLLECTOR CARDS
        </text>
        {stamp && (
          <text x="143" y="370" textAnchor="middle" className="wr-pack-stamp" fill="#f4f1ea" opacity="0.6">
            {stamp}
          </text>
        )}
        <path d={crimp(0, 26, true)} fill={accent} />
        <path d={crimp(390, 416, false)} fill={accent} />
        {Array.from({ length: 47 }, (_, i) => (
          <g key={i} opacity="0.22" fill="#15122a">
            <rect x={3 + i * 6} y="2" width="1.6" height="20" />
            <rect x={3 + i * 6} y="394" width="1.6" height="20" />
          </g>
        ))}
        <rect width="286" height="416" fill="none" stroke="#f4f1ea" strokeOpacity="0.14" strokeWidth="2" rx="12" />
      </g>
    </svg>
  );
}

// ---------------------------------------------------------------------------
// Stage 2 · The sealed pack and the rip
// ---------------------------------------------------------------------------

const SPARKS = Array.from({ length: 12 }, (_, i) => ({
  angle: -165 + (i * 150) / 11 + (i % 2 ? 6 : -4),
  dist: 70 + ((i * 37) % 60),
  color: ['#f4b942', '#f4f1ea', '#4fd1a5'][i % 3],
  shape: i % 2 ? 'diamond' : 'dot',
}));

function SealedStage({
  kind,
  world,
  deck,
  loading,
  progress,
  error,
  reducedMotion,
  onRetry,
  onBack,
  onSolana,
  onRipped,
}: {
  kind: WrappedPackKind;
  world: WorldData;
  deck: WrappedDeck | null;
  loading: boolean;
  progress: { percent: number; message: string } | null;
  error: string | null;
  reducedMotion: boolean;
  onRetry: () => void;
  onBack: () => void;
  onSolana: () => void;
  onRipped: () => void;
}) {
  const ready = !!deck;
  const [tear, setTear] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [ripping, setRipping] = useState(false);
  const drag = useRef<{ x: number; w: number; id: number } | null>(null);
  const timer = useRef(0);
  const year = (world.latestDate || world.generatedAt).slice(0, 4);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const rip = useCallback(() => {
    if (!ready || ripping) return;
    drag.current = null;
    setDragging(false);
    setRipping(true);
    setTear(1);
    sound.playPackRip();
    timer.current = window.setTimeout(onRipped, reducedMotion ? RIP_MS_REDUCED : RIP_MS);
  }, [ready, ripping, onRipped, reducedMotion]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || isControlTarget(e.target)) return;
      if (e.key === ' ' || e.key === 'Enter') {
        e.preventDefault();
        rip();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rip]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!ready || ripping) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientY - rect.top > rect.height * 0.28) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, w: rect.width, id: e.pointerId };
    setDragging(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const p = Math.max(0, Math.min(1, (e.clientX - d.x) / (d.w * 0.9)));
    setTear((t) => Math.max(t, p));
    if (p >= TEAR_THRESHOLD) rip();
  };
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (!ripping) setTear(0); // an unfinished tear springs back
  };

  const title = kind === 'solana' ? `Solana ${year}` : 'Wallet Pack';
  const stamp = deck?.packStamp ?? (kind === 'solana' ? `EDITION ${year}` : '');
  const style = { '--tear': tear, '--seam': `${SEAM * 100}%` } as CSSProperties;

  return (
    <section className="wr-sealed" aria-label={`${title} booster pack`}>
      <button type="button" className="wr-back" onClick={onBack}>
        <ArrowIcon dir="left" /> Packs
      </button>

      <div
        className={`wr-pack is-${kind}${loading ? ' is-charging' : ''}${dragging ? ' is-dragging' : ''}${ripping ? ' is-ripping' : ''}${ready ? ' is-ready' : ''}`}
        style={style}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="wr-pack-inner" aria-hidden>
          <div className="wr-pack-cards">
            <i />
            <i />
            <i />
          </div>
          <div className="wr-pack-layer wr-pack-body">
            <PackArt kind={kind} title={title} stamp={stamp} />
          </div>
          <div className="wr-pack-layer wr-pack-cap">
            <PackArt kind={kind} title={title} stamp={stamp} />
          </div>
          {ready && (
            <div className="wr-seam">
              <span className="wr-seam-lit" />
              <span className="wr-tear-tab" />
            </div>
          )}
          {!reducedMotion && (
            <div className="wr-sparks">
              {SPARKS.map((s, i) => (
                <i
                  key={i}
                  className={`wr-spark is-${s.shape}`}
                  style={{ '--a': `${s.angle}deg`, '--d': `${s.dist}px`, background: s.color } as CSSProperties}
                />
              ))}
            </div>
          )}
        </div>
        {ready && !ripping && (
          <span className="wr-tear-hint" aria-hidden>
            Drag across to tear <ArrowIcon />
          </span>
        )}
      </div>

      <div className="wr-sealed-foot">
        {error ? (
          <div className="wr-sealed-error" role="alert">
            <p>{error}</p>
            <div className="wr-actions-row">
              <button type="button" className="wr-btn wr-btn-primary" onClick={onRetry}>
                Try again
              </button>
              <button type="button" className="wr-btn wr-btn-ghost" onClick={onBack}>
                Pick another pack
              </button>
              <button type="button" className="wr-btn wr-btn-ghost" onClick={onSolana}>
                Rip Solana {year} Pack
              </button>
            </div>
          </div>
        ) : loading ? (
          <div className="wr-progress" role="status" aria-live="polite">
            <div className="wr-progress-track">
              <span style={{ width: `${Math.max(4, Math.min(100, progress?.percent ?? 4))}%` }} />
            </div>
            <p>
              <span className="wr-tab">{Math.round(progress?.percent ?? 4)}%</span> {progress?.message ?? 'Reading this wallet…'}
            </p>
          </div>
        ) : (
          <button type="button" className="wr-btn wr-btn-primary wr-rip-btn" onClick={rip} disabled={!ready || ripping}>
            Rip pack
          </button>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// The collector card
// ---------------------------------------------------------------------------

function MiniTerrain({ world, sinceDate }: { world: WorldData; sinceDate?: string }) {
  const uid = useId().replace(/:/g, '');
  const paths = useMemo(() => {
    const daily = world.daily;
    if (daily.length < 2) return null;
    const firstTs = daily[0].ts;
    const lastTs = daily[daily.length - 1].ts;
    const sinceTs = sinceDate ? Date.parse(`${sinceDate}T00:00:00Z`) : NaN;
    const { lo, hi } = computeLogBounds(daily);
    const priceAt = buildPriceSampler(daily);
    const W = 400;
    const H = 240;
    const top = 40;
    const bottom = H - 30;
    const X = (ts: number) => ((ts - firstTs) / Math.max(1, lastTs - firstTs)) * W;
    const Y = (p: number) => bottom - ((Math.log(Math.max(1e-6, p)) - lo) / Math.max(1e-6, hi - lo)) * (bottom - top);
    const pts: Array<[number, number, number]> = [];
    const N = 110;
    for (let i = 0; i <= N; i++) {
      const ts = firstTs + ((lastTs - firstTs) * i) / N;
      pts.push([X(ts), Y(priceAt(ts)), ts]);
    }
    const ridge = (dy: number) => `M${pts.map(([x, y]) => `${x.toFixed(1)},${(y + dy).toFixed(1)}`).join(' L')} L${W},${H} L0,${H}Z`;
    const line = (p: Array<[number, number, number]>) => (p.length > 1 ? `M${p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L')}` : '');
    return {
      strata: [ridge(0), ridge(10), ridge(26)],
      line: line(pts),
      trail: Number.isFinite(sinceTs) ? line(pts.filter(([, , ts]) => ts >= sinceTs)) : '',
    };
  }, [world, sinceDate]);
  if (!paths) return null;
  return (
    <svg className="wr-terrain" viewBox="0 0 400 240" preserveAspectRatio="none" aria-hidden>
      <defs>
        <linearGradient id={`s${uid}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#15122a" />
          <stop offset="0.6" stopColor="#2a2f6e" />
          <stop offset="1" stopColor="#4b5aa0" />
        </linearGradient>
      </defs>
      <rect width="400" height="240" fill={`url(#s${uid})`} />
      <circle cx="320" cy="70" r="46" fill="#f4b942" opacity="0.16" />
      <circle cx="320" cy="70" r="22" fill="#f4b942" opacity="0.75" />
      <path d={paths.strata[0]} fill="#4b5aa0" />
      <path d={paths.strata[1]} fill="#36427e" />
      <path d={paths.strata[2]} fill="#1c183c" />
      <path d={paths.line} fill="none" stroke="#f4f1ea" strokeOpacity="0.5" strokeWidth="2" vectorEffect="non-scaling-stroke" />
      {paths.trail && <path d={paths.trail} fill="none" stroke="#f4b942" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
    </svg>
  );
}

const CREATURE_KEYS = new Set<string>([
  'ancient-one',
  'survivor',
  'fossil-collector',
  'hatchling-hunter',
  'fire-starter',
  'grazer',
  'shellback',
  'mayfly',
  'jellyfish',
  'trilobite',
  'shrew',
]);

function CardCreature({ name, seed, reducedMotion }: { name: string; seed: string; reducedMotion: boolean }) {
  const isCreature = CREATURE_KEYS.has(name);
  const asset = ART[isCreature ? (name as CreatureKey) : 'cheer'];
  return (
    <svg className={`wr-creature${isCreature ? '' : ' is-gecko'}`} viewBox={asset.viewBox} preserveAspectRatio="xMidYMax meet" aria-hidden>
      {isCreature ? (
        <AnimatedCreature name={name as CreatureKey} phaseSeed={seed} reducedMotion={reducedMotion} />
      ) : (
        <ArtSprite name="cheer" />
      )}
    </svg>
  );
}

function heroSize(text: string): string {
  // Shrink long hero values so they never wrap: ~0.58em per glyph inside ~88% of the card width.
  return `${Math.min(12.5, 88 / Math.max(1, text.length * 0.6)).toFixed(2)}cqw`;
}

function CardVisual({ card, world, seed, reducedMotion }: { card: WrappedCard; world: WorldData; seed: string; reducedMotion: boolean }) {
  if (card.split) {
    const side = (s: NonNullable<WrappedCard['split']>['left']) => (
      <div className={`wr-split-side is-${s.tone ?? 'default'}`}>
        <span className="wr-split-label">{s.label}</span>
        <strong className="wr-tab" style={{ fontSize: `${Math.min(9, 40 / Math.max(1, s.value.length * 0.6)).toFixed(2)}cqw` }}>
          {s.value}
        </strong>
        {s.sub && <span className="wr-split-sub">{s.sub}</span>}
      </div>
    );
    return (
      <div className="wr-visual is-split">
        {side(card.split.left)}
        {side(card.split.right)}
      </div>
    );
  }
  if (card.bars && !card.showTerrain) {
    return (
      <div className="wr-visual is-bars">
        {card.bars.map((b) => (
          <div className="wr-bar" key={b.label}>
            <div className="wr-bar-row">
              <span>{b.label}</span>
              <span className="wr-tab">{b.valueText}</span>
            </div>
            <div className="wr-bar-track">
              <span style={{ width: `${Math.max(2, b.pct)}%`, background: ACCENT[b.accent] }} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  // Terrain: the card's own, or the honest fallback when a card has no breakdown.
  return (
    <div className="wr-visual is-terrain">
      <MiniTerrain world={world} sinceDate={card.highlightSinceDate} />
      {card.creature && <CardCreature name={card.creature} seed={seed} reducedMotion={reducedMotion} />}
    </div>
  );
}

function CollectorCard({
  card,
  deck,
  world,
  reducedMotion,
  tilt,
  onActivate,
  label,
  className = '',
}: {
  card: WrappedCard;
  deck: WrappedDeck;
  world: WorldData;
  reducedMotion: boolean;
  tilt: boolean;
  onActivate?: () => void;
  label?: string;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const holo = card.rarity === 'holo';
  const canTilt = tilt && !reducedMotion;

  const onMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el || !canTilt || e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.classList.remove('is-settling');
    el.style.setProperty('--ry', `${((px - 0.5) * 14).toFixed(2)}deg`);
    el.style.setProperty('--rx', `${((0.5 - py) * 12).toFixed(2)}deg`);
    el.style.setProperty('--mx', `${(px * 100).toFixed(1)}%`);
    el.style.setProperty('--my', `${(py * 100).toFixed(1)}%`);
  };
  const onLeave = () => {
    const el = ref.current;
    if (!el || !canTilt) return;
    el.classList.add('is-settling');
    el.style.setProperty('--ry', '0deg');
    el.style.setProperty('--rx', '0deg');
    el.style.setProperty('--mx', '50%');
    el.style.setProperty('--my', '50%');
  };

  const accent = ACCENT[card.accent];
  return (
    <div
      ref={ref}
      className={`wr-card is-${card.rarity}${onActivate ? ' is-clickable' : ''} ${className}`}
      style={{ '--accent': accent } as CSSProperties}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={onActivate}
      role={onActivate ? 'button' : undefined}
      aria-label={label}
    >
      <div className="wr-card-face">
        <div className="wr-card-head">
          <span className="wr-card-serial">
            <img src={markUrl} alt="" />
            <span className="wr-tab">{card.serial}</span>
          </span>
          <span className={`wr-rarity is-${card.rarity}`}>{card.rarityLabel}</span>
        </div>
        {/* A holo whose title is its hero value names the edition instead of saying it twice. */}
        <h3 className="wr-card-title">{card.title === card.heroValue ? deck.packEdition : card.title}</h3>
        <CardVisual card={card} world={world} seed={deck.address ?? deck.packStamp} reducedMotion={reducedMotion} />
        <div className="wr-card-hero">
          <strong className="wr-tab" style={{ fontSize: heroSize(card.heroValue) }}>
            {card.heroValue}
          </strong>
          <span>{card.heroSub}</span>
        </div>
        {holo ? (
          card.traits && (
            <div className="wr-traits">
              {card.traits.map((t) => (
                <span key={t}>{t}</span>
              ))}
            </div>
          )
        ) : (
          <p className="wr-card-note">{card.note}</p>
        )}
        <dl className={`wr-card-stats${holo ? ' is-grid' : ''}`}>
          {card.stats.map((s) => (
            <div key={s.label} className={`is-${s.tone ?? 'default'}`}>
              <dt>{s.label}</dt>
              <dd className="wr-tab">{s.value}</dd>
            </div>
          ))}
        </dl>
        <p className="wr-card-source">{card.source}</p>
      </div>
      {(card.rarity === 'rare' || holo) && !reducedMotion && <div className="wr-card-foil" aria-hidden />}
      {holo && reducedMotion && <div className="wr-card-foil is-static" aria-hidden />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Stage 3 · The reveal
// ---------------------------------------------------------------------------

function useShareActions(deck: WrappedDeck, world: WorldData) {
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const copyTimer = useRef(0);
  useEffect(() => () => window.clearTimeout(copyTimer.current), []);

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await downloadCollectorCard(deck, world);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save the card.');
    } finally {
      setSaving(false);
    }
  };
  const shareX = () => {
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(deck.shareText)}&url=${encodeURIComponent(shareUrl(deck))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };
  const copy = async () => {
    const link = shareUrl(deck);
    try {
      if (navigator.clipboard?.writeText) await navigator.clipboard.writeText(link);
      else {
        const t = document.createElement('textarea');
        t.value = link;
        t.style.position = 'fixed';
        t.style.opacity = '0';
        document.body.appendChild(t);
        t.select();
        document.execCommand('copy');
        t.remove();
      }
      setCopied(true);
      window.clearTimeout(copyTimer.current);
      copyTimer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };
  return { saving, copied, saveError, save, shareX, copy };
}

function Dots({ index, onGo }: { index: number; onGo: (i: number) => void }) {
  return (
    <div className="wr-dots">
      <span className="wr-tab wr-count">
        {pad2(index + 1)} / 05
      </span>
      <span className="wr-dot-row">
        {[0, 1, 2, 3, 4].map((i) => (
          <button
            key={i}
            type="button"
            className={i === index ? 'is-on' : i < index ? 'is-seen' : undefined}
            onClick={() => onGo(i)}
            aria-label={`Card ${pad2(i + 1)}`}
            aria-current={i === index ? 'step' : undefined}
          />
        ))}
      </span>
    </div>
  );
}

function RevealStage({
  deck,
  world,
  index,
  desktop,
  reducedMotion,
  canLedger,
  onGo,
  onSpread,
  onLedger,
  onWalletPack,
  onAnother,
}: {
  deck: WrappedDeck;
  world: WorldData;
  index: number;
  desktop: boolean;
  reducedMotion: boolean;
  canLedger: boolean;
  onGo: (i: number) => void;
  onSpread: () => void;
  onLedger: () => void;
  onWalletPack: () => void;
  onAnother: () => void;
}) {
  const card = deck.cards[index];
  const finale = index === 4;
  const share = useShareActions(deck, world);
  const remaining = 4 - index;

  return (
    <section className={`wr-reveal${finale ? ' is-finale' : ''}${desktop ? ' is-desktop' : ''}`} aria-label={`${deck.packTitle}, card ${index + 1} of 5`}>
      <div className="wr-reveal-card">
        <div className="wr-deck">
          {remaining > 0 && <i className="wr-deck-edge is-2" aria-hidden />}
          {remaining > 1 && <i className="wr-deck-edge is-1" aria-hidden />}
          <CollectorCard
            key={card.id}
            card={card}
            deck={deck}
            world={world}
            reducedMotion={reducedMotion}
            tilt
            className={finale ? 'is-arriving' : 'is-entering'}
            onActivate={finale ? undefined : () => onGo(index + 1)}
            label={finale ? undefined : `${card.title}. Next card`}
          />
        </div>
      </div>

      {finale ? (
        <div className="wr-rail">
          <h2>
            You pulled <span className="wr-gold">{deck.holoTier}</span>
          </h2>
          <p className="wr-rail-line">{deck.packSubtitle}</p>
          <div className="wr-rail-actions">
            <button type="button" className="wr-btn wr-btn-primary wr-span" onClick={() => void share.save()} disabled={share.saving}>
              {share.saving ? 'Saving…' : 'Save Card PNG'}
            </button>
            <button type="button" className="wr-btn wr-btn-ghost" onClick={share.shareX}>
              Share on X
            </button>
            <button type="button" className="wr-btn wr-btn-ghost" onClick={() => void share.copy()}>
              {share.copied ? 'Copied!' : 'Copy Link'}
            </button>
            <button type="button" className="wr-btn wr-btn-ghost" onClick={onSpread}>
              View All 5 Cards
            </button>
            {deck.kind === 'wallet' ? (
              canLedger && (
                <button type="button" className="wr-btn wr-btn-ghost" onClick={onLedger}>
                  Full Ledger
                </button>
              )
            ) : (
              <button type="button" className="wr-btn wr-btn-ghost" onClick={onWalletPack}>
                Rip Your Wallet Pack <ArrowIcon />
              </button>
            )}
          </div>
          {share.saveError && (
            <p className="wr-error" role="alert">
              {share.saveError}
            </p>
          )}
          <div className="wr-rail-foot">
            <button type="button" className="wr-icon-step" onClick={() => onGo(index - 1)} aria-label="Previous card">
              <ArrowIcon dir="left" />
            </button>
            <Dots index={index} onGo={onGo} />
            <button type="button" className="wr-text-btn" onClick={onAnother}>
              Rip Another Pack
            </button>
          </div>
        </div>
      ) : (
        <div className="wr-controls">
          <button type="button" className="wr-icon-step" onClick={() => onGo(index - 1)} disabled={index === 0} aria-label="Previous card">
            <ArrowIcon dir="left" />
          </button>
          <Dots index={index} onGo={onGo} />
          <button type="button" className="wr-btn wr-btn-primary wr-next" onClick={() => onGo(index + 1)}>
            Next card <ArrowIcon />
          </button>
          <button type="button" className="wr-text-btn wr-skip" onClick={() => onGo(4)}>
            Skip to Holo
          </button>
        </div>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// Stage 4 · The spread
// ---------------------------------------------------------------------------

function SpreadStage({
  deck,
  world,
  reducedMotion,
  canLedger,
  onInspect,
  onLedger,
  onAnother,
}: {
  deck: WrappedDeck;
  world: WorldData;
  reducedMotion: boolean;
  canLedger: boolean;
  onInspect: (i: number) => void;
  onLedger: () => void;
  onAnother: () => void;
}) {
  const share = useShareActions(deck, world);
  return (
    <section className="wr-spread" aria-label={`${deck.packTitle}: all five cards`}>
      <h2 className="wr-spread-title">
        {deck.packTitle} <span className="wr-muted">· {deck.packSubtitle}</span>
      </h2>
      <div className="wr-spread-row">
        {deck.cards.map((c, i) => (
          <button key={c.id} type="button" className="wr-spread-slot" onClick={() => onInspect(i)} aria-label={`Inspect card ${pad2(i + 1)}: ${c.title}`}>
            <CollectorCard card={c} deck={deck} world={world} reducedMotion={reducedMotion} tilt={false} />
          </button>
        ))}
      </div>
      <div className="wr-actions-row wr-spread-actions">
        <button type="button" className="wr-btn wr-btn-primary" onClick={() => void share.save()} disabled={share.saving}>
          {share.saving ? 'Saving…' : 'Save Holo Card PNG'}
        </button>
        <button type="button" className="wr-btn wr-btn-ghost" onClick={share.shareX}>
          Share on X
        </button>
        {canLedger && (
          <button type="button" className="wr-btn wr-btn-ghost" onClick={onLedger}>
            Full Ledger
          </button>
        )}
        <button type="button" className="wr-btn wr-btn-ghost" onClick={onAnother}>
          Rip Another Pack
        </button>
      </div>
      {share.saveError && (
        <p className="wr-error" role="alert">
          {share.saveError}
        </p>
      )}
    </section>
  );
}
