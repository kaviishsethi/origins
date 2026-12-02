// Solana Wrapped — the collector pack opening, scoped to the last 12 months.
//
// Four stages over the living twilight world: the Pack Table (pick the Wallet Pack or the Solana pack),
// the sealed foil booster (drag across the perforation, or press Rip pack, to slice it open), the
// five-card reveal (01 → 04 flip in from their card backs; 05 arrives face-down and flips as the Holo
// boss pull, then its share rail) and the spread of all five. Every figure on a card comes from
// wrappedDeck.ts; this file only stages it. Motion is transform / opacity / clip-path only, and reduced
// motion renders every card face-up at once. Wallets are read-only: a public key at most, never a
// signature.

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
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
import { buildPriceSampler, computeLogBounds, eraAt } from '../world/terrain.ts';
import { WorldScene } from '../world/WorldScene.tsx';
import { downloadCollectorCard } from './exportCollectorCard.ts';
import {
  WRAPPED_YEAR_DAYS,
  buildSolanaWrappedDeck,
  buildWalletWrappedDeck,
  wrappedYearDaily,
  type CardAccent,
  type CardRarity,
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
/** A button rip slices the seam 0 → 1 in this long before the burst. */
const SWEEP_MS = 220;
/** Burst → Card 01: cap shear and sparks (beat 1), then the deck rising out of the pouch (beat 2). */
const RIP_MS = 700;
const RIP_MS_REDUCED = 120;
/** The seam sits this far down the pack. */
const SEAM = 0.17;
/** The outgoing card stays mounted this long while it is dealt off the table. */
const EXIT_MS = 340;
/** Card 05 waits face-down this long before it flips on its own. */
const SUSPENSE_MS = 460;
/** Boss flip: the face turns forward (chime, burst, data) at APEX; the rail follows at END. */
const BOSS_APEX_MS = 280;
const BOSS_END_MS = 700;
/** The apex burst's ring and stars are done 280 + 820 ms after the flip starts. */
const BURST_MS = 1150;
/** Cards 01–04 face forward about halfway through their 520 ms flip. */
const ENTER_FACE_MS = 240;
const COUNT_MS = 640;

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

/**
 * The Solana pack's one line, read off the same deck its Holo card shows (12-month DEX volume and peak
 * day) plus the live RWA catalog. A missing payload drops its clause, never invents one.
 */
function solanaPackLine(deck: WrappedDeck, rwa: RwaBiomeData | null): string {
  const stat = (label: string) => {
    const v = deck.cards[4].stats.find((s) => s.label === label)?.value;
    return v && v !== '—' ? v : null;
  };
  const dex = stat('12m DEX Vol');
  const peak = stat('Peak Day');
  const rwaCount = rwa?.solanaCatalog?.totalCount;
  const parts = [
    dex ? `${dex} DEX volume` : null,
    peak ? `${peak} peak day` : null,
    rwaCount ? `${rwaCount.toLocaleString('en-US')} RWAs` : null,
  ].filter((p): p is string => !!p);
  if (!parts.length) return 'The last 12 months of Solana in five live cards. No wallet needed.';
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} & ${parts[parts.length - 1]}` : parts[0];
  return `Last 12 months of Solana — ${list}.`;
}

const easeOutCubic = (p: number) => 1 - (1 - p) ** 3;
const easeInOutQuad = (p: number) => (p < 0.5 ? 2 * p * p : 1 - (-2 * p + 2) ** 2 / 2);

// ---------------------------------------------------------------------------
// Root
// ---------------------------------------------------------------------------

export function SolanaWrapped({ world, address, onPick, onAnotherWallet, onNavigate }: SolanaWrappedProps) {
  const { desktop, reducedMotion } = useViewport();
  const [stage, setStage] = useState<Stage>(address ? 'sealed' : 'select');
  const [packKind, setPackKind] = useState<WrappedPackKind | null>(address ? 'wallet' : null);
  const [cardIndex, setCardIndex] = useState(0);
  /** Furthest card reached in this pack: the story bars can jump back to any of them. */
  const [maxSeen, setMaxSeen] = useState(0);
  /** The Holo boss pull plays once per ripped pack. */
  const [holoRevealed, setHoloRevealed] = useState(false);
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

  // The Solana deck also writes the Pack Table's line and window label, so it is always built.
  const solanaDeck = useMemo(() => buildSolanaWrappedDeck(world, rwa, lab), [world, rwa, lab]);
  const deck = useMemo<WrappedDeck | null>(() => {
    if (packKind === 'solana') return solanaDeck;
    if (packKind === 'wallet' && life) return buildWalletWrappedDeck(life, world);
    return null;
  }, [packKind, solanaDeck, world, life]);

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
    setMaxSeen(0);
    setHoloRevealed(false);
    setStage('reveal');
  }, []);

  const goTo = useCallback(
    (index: number) => {
      if (!deck) return;
      const next = Math.max(0, Math.min(4, index));
      if (next === cardIndex) return;
      // The Holo's own flip sound plays when it turns over; 01–04 flick as they are dealt.
      if (next > cardIndex && next < 4) sound.playCardFlip(deck.cards[next].rarity === 'rare');
      setCardIndex(next);
      setMaxSeen((m) => Math.max(m, next));
    },
    [deck, cardIndex],
  );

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

  const solanaLine = useMemo(() => solanaPackLine(solanaDeck, rwa), [solanaDeck, rwa]);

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
            windowLabel={solanaDeck.windowLabel}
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
            maxSeen={maxSeen}
            holoRevealed={holoRevealed}
            onHoloRevealed={() => setHoloRevealed(true)}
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
  windowLabel,
}: {
  world: WorldData;
  solanaLine: string;
  windowLabel: string;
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
        <p>
          Your last 12 months on Solana, ripped as a 5-card collector pack · <span className="wr-tab wr-window">{windowLabel}</span>
        </p>
      </div>

      <div className="wr-table-packs">
        <div className="wr-panel wr-panel-wallet">
          <div className="wr-panel-title">
            <span className="wr-emblem" aria-hidden>
              <PackArt kind="wallet" title="Wallet" stamp="" />
            </span>
            <div>
              <h2>Your Wallet Pack</h2>
              <p>Your last 12 months on Solana — trades, top tokens, peak day &amp; species.</p>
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

// Beat 1 of the rip: 24 flat geometric shards (diamonds, 4-point stars, slivers) thrown off along the
// seam, mostly upward. Deterministic so every rip reads the same.
const SPARK_COLORS = ['#f4b942', '#f4f1ea', '#4fd1a5', '#6ea8fe'];
const SPARK_SHAPES = ['diamond', 'star', 'rect'] as const;
const SPARKS = Array.from({ length: 24 }, (_, i) => ({
  x: 6 + ((i * 37) % 88),
  angle: -172 + (i * 164) / 23 + (((i * 53) % 17) - 8),
  dist: 58 + ((i * 41) % 118),
  spin: ((i * 67) % 260) - 130,
  size: 6 + ((i * 13) % 9),
  delay: (i % 4) * 22,
  color: SPARK_COLORS[i % 4],
  shape: SPARK_SHAPES[i % 3],
}));

type RipPhase = 'idle' | 'sweep' | 'burst';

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
  const packRef = useRef<HTMLDivElement>(null);
  // Tear progress lives on the pack as --tear (no React render per pointer move or sweep frame).
  const tearRef = useRef(0);
  const busy = useRef(false);
  const [dragging, setDragging] = useState(false);
  const [phase, setPhase] = useState<RipPhase>('idle');
  const drag = useRef<{ x: number; w: number; id: number } | null>(null);
  const timer = useRef(0);
  const raf = useRef(0);
  const year = (world.latestDate || world.generatedAt).slice(0, 4);
  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
      cancelAnimationFrame(raf.current);
    },
    [],
  );

  const setTear = useCallback((t: number) => {
    tearRef.current = t;
    packRef.current?.style.setProperty('--tear', t.toFixed(4));
  }, []);

  const burst = useCallback(() => {
    setTear(1);
    setPhase('burst');
    timer.current = window.setTimeout(onRipped, reducedMotion ? RIP_MS_REDUCED : RIP_MS);
  }, [setTear, onRipped, reducedMotion]);

  /** Drag past the threshold, the button, Space or Enter: finish the slice along the seam, then burst. */
  const rip = useCallback(() => {
    if (!ready || busy.current) return;
    busy.current = true;
    drag.current = null;
    setDragging(false);
    sound.playPackRip();
    if (reducedMotion) {
      burst();
      return;
    }
    setPhase('sweep');
    const from = tearRef.current;
    const dur = Math.max(60, SWEEP_MS * (1 - from));
    let start = 0;
    const step = (now: number) => {
      if (!start) start = now;
      const p = Math.min(1, (now - start) / dur);
      setTear(from + (1 - from) * easeInOutQuad(p));
      if (p < 1) raf.current = requestAnimationFrame(step);
      else burst();
    };
    raf.current = requestAnimationFrame(step);
  }, [ready, reducedMotion, burst, setTear]);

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
    if (!ready || busy.current) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (e.clientY - rect.top > rect.height * 0.28) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, w: rect.width, id: e.pointerId };
    setDragging(true);
  };
  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId || busy.current) return;
    const p = Math.max(0, Math.min(1, (e.clientX - d.x) / (d.w * 0.9)));
    if (p > tearRef.current) setTear(p);
    if (p >= TEAR_THRESHOLD) rip();
  };
  const endDrag = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    setDragging(false);
    if (!busy.current) setTear(0); // an unfinished tear springs back
  };

  const title = kind === 'solana' ? `Solana ${year}` : 'Wallet Pack';
  const stamp = deck?.packStamp ?? (kind === 'solana' ? `EDITION ${year}` : '');
  const style = { '--seam': `${SEAM * 100}%` } as CSSProperties;
  const live = dragging || phase === 'sweep';

  return (
    <section className="wr-sealed" aria-label={`${title} booster pack`}>
      <button type="button" className="wr-back" onClick={onBack}>
        <ArrowIcon dir="left" /> Packs
      </button>

      <div
        ref={packRef}
        className={`wr-pack is-${kind}${loading ? ' is-charging' : ''}${live ? ' is-dragging' : ''}${phase === 'burst' ? ' is-ripping' : ''}${ready ? ' is-ready' : ''}`}
        style={style}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
      >
        <div className="wr-pack-inner" aria-hidden>
          {/* Beat 2: the five-card deck rises and fans out of the opened pouch. */}
          <div className="wr-pouch-cards">
            {[0, 1, 2, 3, 4].map((i) => (
              <i key={i} style={{ '--i': i, '--c': ['#6ea8fe', '#4fd1a5', '#f07167', '#f4f1ea', '#f4b942'][i] } as CSSProperties} />
            ))}
          </div>
          <div className="wr-pack-layer wr-pack-body">
            <PackArt kind={kind} title={title} stamp={stamp} />
          </div>
          {!reducedMotion && <span className="wr-rip-flare" />}
          <div className="wr-pack-layer wr-pack-cap">
            <PackArt kind={kind} title={title} stamp={stamp} />
          </div>
          {ready && (
            <div className="wr-seam">
              <span className="wr-tear-bloom" />
              <span className="wr-tear-beam" />
              <span className="wr-tear-track">
                <span className="wr-tear-tab" />
              </span>
            </div>
          )}
          {!reducedMotion && (
            <div className="wr-sparks">
              {SPARKS.map((s, i) => (
                <i
                  key={i}
                  className={`wr-spark is-${s.shape}`}
                  style={
                    {
                      '--x': `${s.x}%`,
                      '--a': `${s.angle}deg`,
                      '--d': `${s.dist}px`,
                      '--r': `${s.spin}deg`,
                      '--s': `${s.size}px`,
                      '--delay': `${s.delay}ms`,
                      background: s.color,
                    } as CSSProperties
                  }
                />
              ))}
            </div>
          )}
        </div>
        {ready && phase === 'idle' && (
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
          <button type="button" className="wr-btn wr-btn-primary wr-rip-btn" onClick={rip} disabled={!ready || phase !== 'idle'}>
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

/** The card's terrain window over the Wrapped year (the same trailing 365 days as the PNG export). */
function MiniTerrain({ world, days, sinceDate }: { world: WorldData; days: number; sinceDate?: string }) {
  const uid = useId().replace(/:/g, '');
  const paths = useMemo(() => {
    const daily = wrappedYearDaily(world, days);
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
  }, [world, days, sinceDate]);
  if (!paths) return null;
  return (
    <>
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
      </svg>
      {/* The ridge line draws itself left to right. The stretched viewBox needs a non-scaling stroke,
          which breaks dash lengths, so the draw-on is a clip-path wipe on this overlay instead. */}
      <svg className="wr-terrain wr-terrain-draw" viewBox="0 0 400 240" preserveAspectRatio="none" aria-hidden>
        <path d={paths.line} fill="none" stroke="#f4f1ea" strokeOpacity="0.62" strokeWidth="2" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {paths.trail && <path d={paths.trail} fill="none" stroke="#f4b942" strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      </svg>
    </>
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

/**
 * The hero figure's kinetic count-up: 0 → value over 640 ms (ease-out cubic) once `run` turns on, with
 * thousands separators and the hero's own prefix, decimals and suffix. The final frame shows `heroValue`
 * verbatim, so the card always lands on its exact text.
 */
function useCountUp(card: WrappedCard, run: boolean, delayMs: number): string {
  const target = card.heroValue;
  const cu = card.countUp;
  const format = useMemo(() => {
    if (!cu) return null;
    const d = cu.decimals ?? 0;
    const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
    return (n: number) => `${cu.prefix ?? ''}${nf.format(n)}${cu.suffix ?? ''}`;
  }, [cu]);
  const [text, setText] = useState(() => (run && format ? format(0) : target));
  useEffect(() => {
    if (!run || !cu || !format) {
      setText(target);
      return;
    }
    setText(format(0));
    let raf = 0;
    let start = 0;
    const step = (now: number) => {
      if (!start) start = now;
      const p = Math.min(1, (now - start) / COUNT_MS);
      if (p >= 1) {
        setText(target);
        return;
      }
      setText(format(cu.value * easeOutCubic(p)));
      raf = requestAnimationFrame(step);
    };
    const t = window.setTimeout(() => {
      raf = requestAnimationFrame(step);
    }, delayMs);
    return () => {
      window.clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, [run, cu, format, target, delayMs]);
  return text;
}

function HeroValue({ card, run, delayMs }: { card: WrappedCard; run: boolean; delayMs: number }) {
  const text = useCountUp(card, run, delayMs);
  return (
    <strong className="wr-tab" style={{ fontSize: heroSize(card.heroValue) }}>
      {text}
    </strong>
  );
}

/** 12 monthly bars, oldest first: the peak in gold with its value pill, the month to date hatched. */
function RhythmChart({ card, interactive }: { card: WrappedCard; interactive: boolean }) {
  const rhythm = card.rhythm ?? [];
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(0, ...rhythm.map((b) => b.value));
  // The deck marks a partial newest month in its caption ('· Dec to date'); style that bar to match.
  const partial = /\bto date\b/.test(card.rhythmCaption ?? '');
  const last = rhythm.length - 1;
  const caption =
    hover !== null && rhythm[hover]
      ? `${rhythm[hover].label}${partial && hover === last ? ' (to date)' : ''} · ${rhythm[hover].valueText}`
      : card.rhythmCaption;
  return (
    <div className="wr-visual is-rhythm">
      <div className="wr-rhythm" onPointerLeave={() => setHover(null)}>
        {rhythm.map((b, i) => {
          const pct = max > 0 ? (b.value / max) * 100 : 0;
          const h = b.value > 0 ? Math.max(3, pct) : 0;
          const anchor = i <= 1 ? ' is-left' : i >= last - 1 ? ' is-right' : '';
          return (
            <span
              key={`${b.label}-${i}`}
              className={`wr-rhythm-col${b.highlight ? ' is-peak' : ''}${partial && i === last ? ' is-partial' : ''}${hover === i ? ' is-hover' : ''}`}
              style={{ '--i': i } as CSSProperties}
              onPointerEnter={() => setHover(i)}
              onFocus={() => setHover(i)}
              onBlur={() => setHover(null)}
              tabIndex={interactive ? 0 : undefined}
              aria-label={interactive ? `${b.label}: ${b.valueText}` : undefined}
            >
              <span className="wr-rhythm-track">
                <span className="wr-rhythm-plot">
                  <span className="wr-rhythm-bar" style={{ height: `${h}%` }} />
                  {b.highlight && (
                    <span className={`wr-rhythm-pill wr-tab${anchor}`} style={{ bottom: `${h}%` }}>
                      {b.valueText}
                    </span>
                  )}
                </span>
              </span>
              <span className="wr-rhythm-label">{b.label}</span>
            </span>
          );
        })}
      </div>
      {caption && <p className="wr-rhythm-caption">{caption}</p>}
    </div>
  );
}

function CardVisual({
  card,
  world,
  seed,
  reducedMotion,
  interactive,
}: {
  card: WrappedCard;
  world: WorldData;
  seed: string;
  reducedMotion: boolean;
  interactive: boolean;
}) {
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
  if (card.rhythm?.length) return <RhythmChart card={card} interactive={interactive} />;
  if (card.bars && !card.showTerrain) {
    return (
      <div className="wr-visual is-bars">
        {card.bars.map((b, i) => (
          <div className="wr-bar" key={b.label} style={{ '--i': i } as CSSProperties}>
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
      <MiniTerrain world={world} days={card.terrainDays ?? WRAPPED_YEAR_DAYS} sinceDate={card.highlightSinceDate} />
      {card.creature && <CardCreature name={card.creature} seed={seed} reducedMotion={reducedMotion} />}
    </div>
  );
}

/** The Kurzgesagt card back: obsidian field, double hairline frame, compass-star ring and the Origins mark. */
function CardBack({ rarity }: { rarity: CardRarity }) {
  const uid = useId().replace(/:/g, '');
  const ticks = Array.from({ length: 24 }, (_, i) => i * 15);
  return (
    <div className={`wr-card-back is-${rarity}`} aria-hidden>
      <svg viewBox="0 0 250 350" aria-hidden>
        <defs>
          <pattern id={`l${uid}`} width="18" height="18" patternUnits="userSpaceOnUse" patternTransform="rotate(45 125 175)">
            <path d="M0 0H18M0 0V18" stroke="#f4f1ea" strokeOpacity="0.05" strokeWidth="1" fill="none" />
          </pattern>
        </defs>
        <rect x="16" y="16" width="218" height="318" rx="8" fill={`url(#l${uid})`} />
        <rect x="9.5" y="9.5" width="231" height="331" rx="12" fill="none" stroke="#f4f1ea" strokeOpacity="0.3" />
        <rect x="16" y="16" width="218" height="318" rx="8" fill="none" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="0.9" />
        {[
          [16, 16],
          [234, 16],
          [16, 334],
          [234, 334],
          [125, 16],
          [125, 334],
        ].map(([x, y]) => (
          <path key={`${x}-${y}`} d={`M${x} ${y - 5} L${x + 5} ${y} L${x} ${y + 5} L${x - 5} ${y}Z`} fill="var(--accent)" />
        ))}
        <circle cx="125" cy="160" r="74" fill="var(--accent)" opacity="0.07" />
        <circle cx="125" cy="160" r="64" fill="none" stroke="var(--accent)" strokeOpacity="0.55" strokeWidth="1" />
        {ticks.map((a) => (
          <line
            key={a}
            x1="125"
            y1={a % 90 === 0 ? 92 : 96}
            x2="125"
            y2="101"
            stroke="#f4f1ea"
            strokeOpacity={a % 90 === 0 ? 0.7 : 0.28}
            strokeWidth="1"
            transform={`rotate(${a} 125 160)`}
          />
        ))}
        <path d="M125 74 L134 151 L211 160 L134 169 L125 246 L116 169 L39 160 L116 151Z" fill="var(--accent)" fillOpacity="0.14" stroke="var(--accent)" strokeOpacity="0.6" strokeWidth="0.9" />
        <circle cx="125" cy="160" r="32" fill="#15122a" stroke="#f4b942" strokeWidth="1.4" />
        <svg x="102" y="145" width="46" height="30" viewBox="31 -54 53 35">
          <ArtSprite name="mark" />
        </svg>
        <text x="125" y="292" textAnchor="middle" className="wr-back-word" fill="#f4f1ea">
          ORIGINS
        </text>
        <text x="125" y="309" textAnchor="middle" className="wr-back-sub" fill="var(--accent)">
          SOLANA WRAPPED
        </text>
      </svg>
    </div>
  );
}

/**
 * How a card arrives: 'enter' flips 01–04 in from their backs, 'suspense' holds the Holo face-down,
 * 'boss' is the Holo's cinematic flip, 'none' renders face-up and still (spread, reduced motion).
 */
type FlipMode = 'none' | 'enter' | 'suspense' | 'boss';

function CollectorCard({
  card,
  deck,
  world,
  reducedMotion,
  tilt,
  flip = 'none',
  kinetic = false,
  kineticDelay = 0,
  interactive = false,
  onActivate,
  label,
  className = '',
}: {
  card: WrappedCard;
  deck: WrappedDeck;
  world: WorldData;
  reducedMotion: boolean;
  tilt: boolean;
  flip?: FlipMode;
  /** Run the data animations (count-up, bars, terrain draw, stats) starting `kineticDelay` ms in. */
  kinetic?: boolean;
  kineticDelay?: number;
  interactive?: boolean;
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
  const run = kinetic && !reducedMotion;
  return (
    <div
      ref={ref}
      className={`wr-card is-${card.rarity}${flip !== 'none' ? ` is-flip-${flip}` : ''}${run ? ' is-kinetic' : ''}${onActivate ? ' is-clickable' : ''} ${className}`}
      style={{ '--accent': accent, '--kd': `${kineticDelay}ms` } as CSSProperties}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={onActivate}
      role={onActivate ? 'button' : undefined}
      aria-label={label}
    >
      <div className="wr-card-tilt">
        <div className="wr-card-spin">
          <div className="wr-card-front">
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
              <CardVisual card={card} world={world} seed={deck.address ?? deck.packStamp} reducedMotion={reducedMotion} interactive={interactive} />
              <div className="wr-card-hero">
                <HeroValue card={card} run={run} delayMs={kineticDelay} />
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
                {card.stats.map((s, i) => (
                  <div key={s.label} className={`is-${s.tone ?? 'default'}`} style={{ '--i': i } as CSSProperties}>
                    <dt>{s.label}</dt>
                    <dd className="wr-tab">{s.value}</dd>
                  </div>
                ))}
              </dl>
              <p className="wr-card-source">{card.source}</p>
            </div>
            {(card.rarity === 'rare' || holo) && !reducedMotion && <div className="wr-card-foil" aria-hidden />}
            {holo && !reducedMotion && <div className="wr-card-lattice" aria-hidden />}
            {holo && reducedMotion && <div className="wr-card-foil is-static" aria-hidden />}
            {holo && run && (
              <div className="wr-holo-autosweep" aria-hidden>
                <i />
                <i />
              </div>
            )}
          </div>
          {flip !== 'none' && <CardBack rarity={card.rarity} />}
        </div>
      </div>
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

/** Spotify-style story strip: one hairline per card, visited ones filled, the current one in its accent. */
function StoryBars({ deck, index, maxSeen, onGo }: { deck: WrappedDeck; index: number; maxSeen: number; onGo: (i: number) => void }) {
  return (
    <nav className="wr-story-bars" aria-label="Cards in this pack">
      {deck.cards.map((c, i) => (
        <button
          key={c.id}
          type="button"
          className={`wr-story-bar${i === index ? ' is-on' : i <= maxSeen ? ' is-seen' : ''}`}
          style={{ '--accent': ACCENT[c.accent] } as CSSProperties}
          onClick={() => onGo(i)}
          disabled={i > maxSeen}
          aria-label={`Card ${pad2(i + 1)}: ${c.title}`}
          aria-current={i === index ? 'step' : undefined}
        />
      ))}
    </nav>
  );
}

function Count({ index }: { index: number }) {
  return (
    <span className="wr-tab wr-count" aria-hidden>
      {pad2(index + 1)} / 05
    </span>
  );
}

// The Holo's apex burst: 16 flat stars thrown out behind the card as its face turns forward.
const BURST = Array.from({ length: 16 }, (_, i) => ({
  angle: i * 22.5 + ((i * 29) % 11) - 5,
  dist: 0.56 + ((i * 17) % 9) / 22,
  size: 8 + ((i * 7) % 8),
  color: ['#f4b942', '#f4f1ea', '#4fd1a5', '#6ea8fe'][i % 4],
  shape: i % 2 ? 'star' : 'diamond',
}));

type BossPhase = null | 'suspense' | 'flip' | 'done';

function RevealStage({
  deck,
  world,
  index,
  maxSeen,
  holoRevealed,
  onHoloRevealed,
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
  maxSeen: number;
  holoRevealed: boolean;
  onHoloRevealed: () => void;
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

  // Deal-off: the outgoing card stays mounted as a ghost while it flies off the table.
  const prevIndex = useRef(index);
  const ghostTimer = useRef(0);
  const [ghost, setGhost] = useState<{ card: WrappedCard; dir: 'next' | 'prev'; n: number } | null>(null);
  useEffect(() => () => window.clearTimeout(ghostTimer.current), []);
  useLayoutEffect(() => {
    const prev = prevIndex.current;
    prevIndex.current = index;
    if (prev === index || reducedMotion) return;
    setGhost((g) => ({ card: deck.cards[prev], dir: index > prev ? 'next' : 'prev', n: (g?.n ?? 0) + 1 }));
    window.clearTimeout(ghostTimer.current);
    ghostTimer.current = window.setTimeout(() => setGhost(null), EXIT_MS);
  }, [index, deck, reducedMotion]);

  // The boss pull: the first arrival at Card 05 in a pack waits face-down, then flips.
  const [boss, setBoss] = useState<BossPhase>(null);
  useLayoutEffect(() => {
    if (!finale) {
      setBoss(null);
      return;
    }
    if (!holoRevealed && !reducedMotion) {
      setBoss('suspense');
      sound.playAnticipationPulse();
    } else {
      setBoss(null);
      sound.playHoloReveal();
    }
    if (!holoRevealed) onHoloRevealed();
    // Only an arrival at (or departure from) the finale restages it.
  }, [finale]);

  // The apex burst unmounts once its last star fades, so its scaled ring never lingers as overflow.
  const [burst, setBurst] = useState(false);
  const flipNow = useCallback(() => setBoss((b) => (b === 'suspense' ? 'flip' : b)), []);
  useEffect(() => {
    if (!burst) return;
    const t = window.setTimeout(() => setBurst(false), BURST_MS);
    return () => window.clearTimeout(t);
  }, [burst]);
  useEffect(() => {
    if (boss === 'suspense') {
      const t = window.setTimeout(flipNow, SUSPENSE_MS);
      return () => window.clearTimeout(t);
    }
    if (boss === 'flip') {
      sound.playCardFlip(true);
      setBurst(true);
      const apex = window.setTimeout(() => sound.playHoloReveal(), BOSS_APEX_MS);
      const end = window.setTimeout(() => setBoss('done'), BOSS_END_MS);
      return () => {
        window.clearTimeout(apex);
        window.clearTimeout(end);
      };
    }
    if (boss === null) setBurst(false);
    return undefined;
  }, [boss, flipNow]);

  // Face-down: Space, Enter or → snaps the flip.
  useEffect(() => {
    if (boss !== 'suspense') return;
    const onKey = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      if (e.key === 'ArrowRight' || ((e.key === ' ' || e.key === 'Enter') && !isControlTarget(e.target))) {
        e.preventDefault();
        flipNow();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [boss, flipNow]);

  const flip: FlipMode = reducedMotion ? 'none' : boss === 'suspense' ? 'suspense' : boss ? 'boss' : 'enter';
  const kinetic = !reducedMotion && boss !== 'suspense';
  const railWaiting = boss === 'suspense' || boss === 'flip';

  return (
    <section className={`wr-reveal${finale ? ' is-finale' : ''}${desktop ? ' is-desktop' : ''}`} aria-label={`${deck.packTitle}, card ${index + 1} of 5`}>
      <StoryBars deck={deck} index={index} maxSeen={maxSeen} onGo={onGo} />
      <div className="wr-reveal-body">
        <div className="wr-reveal-card">
          <div className="wr-stage-glow" aria-hidden>
            {deck.cards.map((c, i) => (
              <i key={c.id} className={`is-${c.rarity === 'holo' ? 'holo' : c.accent}${i === index ? ' is-on' : ''}`} />
            ))}
          </div>
          <div className="wr-deck">
            {remaining > 0 && <i className="wr-deck-edge is-2" aria-hidden />}
            {remaining > 1 && <i className="wr-deck-edge is-1" aria-hidden />}
            {(boss === 'suspense' || boss === 'flip') && <i className={`wr-card-aura${boss === 'flip' ? ' is-fading' : ''}`} aria-hidden />}
            {burst && (
              <div className="wr-holo-burst" aria-hidden>
                <i className="wr-burst-ring" />
                <i className="wr-burst-ring is-2" />
                {BURST.map((s, i) => (
                  <i
                    key={i}
                    className={`wr-burst-star is-${s.shape}`}
                    style={{ '--a': `${s.angle}deg`, '--k': s.dist, '--s': `${s.size}px`, background: s.color } as CSSProperties}
                  />
                ))}
              </div>
            )}
            <CollectorCard
              key={card.id}
              card={card}
              deck={deck}
              world={world}
              reducedMotion={reducedMotion}
              tilt={boss !== 'suspense'}
              flip={flip}
              kinetic={kinetic}
              kineticDelay={boss ? BOSS_APEX_MS : ENTER_FACE_MS}
              interactive
              onActivate={boss === 'suspense' ? flipNow : finale ? undefined : () => onGo(index + 1)}
              label={boss === 'suspense' ? 'Flip the Holo card' : finale ? undefined : `${card.title}. Next card`}
            />
            {ghost && (
              <CollectorCard
                key={`ghost-${ghost.n}`}
                card={ghost.card}
                deck={deck}
                world={world}
                reducedMotion={reducedMotion}
                tilt={false}
                className={`is-ghost wr-card-exit-${ghost.dir}`}
              />
            )}
          </div>
        </div>

        {finale ? (
          <div className={`wr-rail${railWaiting ? ' is-waiting' : boss === 'done' ? ' is-entering' : ''}`} aria-hidden={railWaiting || undefined}>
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
              <Count index={index} />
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
            <Count index={index} />
            <button type="button" className="wr-btn wr-btn-primary wr-next" onClick={() => onGo(index + 1)}>
              Next card <ArrowIcon />
            </button>
            <button type="button" className="wr-text-btn wr-skip" onClick={() => onGo(4)}>
              Skip to Holo
            </button>
          </div>
        )}
      </div>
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
          <button
            key={c.id}
            type="button"
            className={`wr-spread-slot${c.rarity === 'holo' ? ' is-holo' : ''}`}
            style={{ '--i': i } as CSSProperties}
            onClick={() => onInspect(i)}
            aria-label={`Inspect card ${pad2(i + 1)}: ${c.title}`}
          >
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
